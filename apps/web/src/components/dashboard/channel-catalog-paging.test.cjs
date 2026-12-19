const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
const { evalTypeScriptModule, installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const catalogRefresh = require("./channel-catalog-refresh.ts");
const { createRealtimeCollection } = require("./realtime-collection.ts");
const { createViewerReads, readAskedNow } = require("./channel-message-summary.ts");
const { extractFunctionSource } = require("./workspace-shell-source-fixture.cjs");

const pagingSource = fs.readFileSync(path.join(__dirname, "use-channel-catalog-paging.ts"), "utf8").replace(/\r\n/g, "\n");
const refreshSource = fs.readFileSync(path.join(__dirname, "channel-catalog-refresh.ts"), "utf8");

const SESSION = "xmatrix\u0000hub\u0000user";
const PREFIX = ["xmatrix", "hub", "user", "channels", "space"];
const COUNTS_KEY = [...PREFIX, "catalog-counts"];
const FLAT_ALL = [...PREFIX, "catalog", "flat", "all", null, ""];
const FLAT_UNREAD = [...PREFIX, "catalog", "flat", "unread", null, ""];
const resolveKeyFor = (channelIds) => [...PREFIX, "resolve", channelIds, null, true];
const flushImmediate = () => new Promise((resolve) => setImmediate(resolve));
const catalogRow = (id, at) => ({ channel: { id, spaceId: "space" }, ownActivityAt: at });
const unknownMessage = (channelId) => ({ kind: "message", channelId, at: "2026-10-06T05:00:00.000Z" });
const resolvePayload = (channels, pathsByChannelId = {}) => ({ protocolVersion: 1, pathsByChannelId, channels });

function createQueryClient(extraQueries = {}) {
  return new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, ...extraQueries } } });
}

async function withClient(fn, extraQueries = {}) {
  const client = createQueryClient(extraQueries);
  try {
    return await fn(client);
  } finally {
    client.clear();
  }
}

function catalogPage(rows, extra = {}) {
  return { protocolVersion: 1, catalogRevision: 4, rows, nextCursor: null, counts: null, ...extra };
}

function pageData(pages) {
  return { pages, pageParams: pages.map((_, index) => (index ? `cursor-${index}` : null)) };
}

function spaceArgs(client, extra = {}) {
  return { client, spaceId: "space", prefix: PREFIX, countsKey: COUNTS_KEY, ...extra };
}

function openMessageRefresh() {
  const client = createQueryClient();
  const fetched = [];
  const page = (rows, nextCursor = null) => catalogPage(rows, { nextCursor });
  const hold = (key, pages) => client.fetchQuery({
    queryKey: key,
    queryFn: async () => {
      fetched.push(`${key[6]}:${key[7]}`);
      return pageData(pages);
    },
  });
  /** A window's messages against the Channels the entity table holds; gives back what was sent to resolve. */
  const arrive = (entities, details) => {
    const resolved = [];
    catalogRefresh.refreshSpaceCatalogForMessages(spaceArgs(client, {
      viewerId: "user",
      details,
      hasChannel: (id) => entities.has(id),
      channel: (id) => entities.get(id),
      resolveChannel: (...args) => resolved.push(args),
    }));
    return resolved;
  };
  return { client, fetched, page, hold, arrive };
}

test("message activity refreshes unloaded flat rows and inactive filtered lists within its Space", async () => {
  await withClient(async (client) => {
    const fetched = [];
    const resolved = [];
    const keys = [
      FLAT_ALL,
      FLAT_UNREAD,
      [...PREFIX, "catalog", "tree", "all", "unrelated-parent", ""],
      ["xmatrix", "hub", "other-user", "channels", "space", "catalog", "flat", "all", null, ""],
    ];
    for (const [index, queryKey] of keys.entries()) {
      await client.fetchQuery({
        queryKey,
        queryFn: async () => {
          fetched.push(index);
          return pageData([{ rows: [] }]);
        },
      });
    }
    fetched.length = 0;
    catalogRefresh.refreshSpaceCatalogForEvent(spaceArgs(client, {
      detail: { kind: "message", channelId: "unloaded" },
      hasChannel: () => false,
      resolveChannel: (...args) => resolved.push(args),
    }));
    await flushImmediate();
    assert.deepEqual(fetched.sort(), [0, 1]);
    assert.deepEqual(resolved, [["space", "unloaded"]]);
  });
});

test("message activity promotes a loaded flat row and refetches only the lists that lack it", async () => {
  await withClient(async (client) => {
    const fetched = [];
    const row = (id, at) => ({ channel: { id }, ownActivityAt: at });
    client.setQueryData(
      FLAT_ALL,
      pageData([catalogPage([row("other", "2026-10-06T00:00:00.000Z"), row("known", "2026-10-05T00:00:00.000Z")], { catalogRevision: 1 })]),
    );
    await client.fetchQuery({
      queryKey: FLAT_UNREAD,
      queryFn: async () => {
        fetched.push("unread");
        return pageData([catalogPage([], { catalogRevision: 1 })]);
      },
    });
    await client.fetchQuery({
      queryKey: COUNTS_KEY,
      queryFn: async () => {
        fetched.push("counts");
        return { active: 2 };
      },
    });
    fetched.length = 0;
    const resolved = [];
    catalogRefresh.refreshSpaceCatalogForEvent(spaceArgs(client, {
      detail: { kind: "message", channelId: "known", at: "2026-10-06T01:00:00.000Z" },
      hasChannel: () => true,
      resolveChannel: (...args) => resolved.push(args),
    }));
    await flushImmediate();
    assert.deepEqual(fetched, ["unread"]);
    assert.equal(client.getQueryState(COUNTS_KEY).isInvalidated, true);
    assert.deepEqual(resolved, []);
    const rows = client.getQueryData(FLAT_ALL).pages[0].rows;
    assert.deepEqual(rows.map((item) => item.channel.id), ["known", "other"]);
    assert.equal(rows[0].ownActivityAt, "2026-10-06T01:00:00.000Z");
  });
});

test("a window's messages bring known conversations into the list without reading it again", async () => {
  const t = openMessageRefresh();
  try {
    await t.hold(FLAT_ALL, [
      t.page([catalogRow("first", "2026-10-06T00:00:00.000Z")], "cursor-1"),
      t.page([catalogRow("paged", "2026-10-01T00:00:00.000Z")]),
    ]);
    await t.hold(FLAT_UNREAD, [t.page([])]);
    t.fetched.length = 0;
    const entities = new Map([
      ["quiet", { id: "quiet", spaceId: "space", updatedAt: "2026-10-02T00:00:00.000Z" }],
      ["paged", { id: "paged", spaceId: "space" }],
    ]);
    const resolved = t.arrive(entities, [
      { kind: "message", channelId: "quiet", at: "2026-10-06T02:00:00.000Z" },
      { kind: "message", channelId: "paged", at: "2026-10-06T03:00:00.000Z" },
    ]);
    await flushImmediate();
    const data = t.client.getQueryData(FLAT_ALL);
    // Newest first, each Channel once, and every page keeps its own cursor.
    assert.deepEqual(data.pages.map((item) => item.rows.map((row) => row.channel.id)), [["paged", "quiet", "first"], []]);
    assert.deepEqual(data.pages.map((item) => item.nextCursor), ["cursor-1", null]);
    assert.equal(data.pages[0].rows[1].channel, entities.get("quiet"));
    assert.equal(data.pages[0].rows[1].ownActivityAt, "2026-10-06T02:00:00.000Z");
    // The list a filter chose its rows for cannot be told who belongs: it is
    // read again, once for the window rather than once per message.
    assert.deepEqual(t.fetched, ["flat:unread"]);
    assert.deepEqual(resolved, []);
  } finally {
    t.client.clear();
  }
});

test("a burst moves each Flow once, keeps its newest activity and leaves unrelated pages intact", async () => {
  await withClient(async (client) => {
    const first = catalogRow("a", "2026-10-06T01:00:00Z");
    const second = catalogRow("b", "2026-10-06T02:00:00Z");
    const untouched = catalogPage([catalogRow("d", "2026-10-06T00:00:00Z")]);
    await client.fetchQuery({
      queryKey: FLAT_ALL,
      structuralSharing: catalogRefresh.shareCatalogRows,
      queryFn: async () => pageData([
        catalogPage([first], { nextCursor: "cursor-1" }),
        catalogPage([second, catalogRow("c", "2026-10-06T00:00:00Z")], { nextCursor: "cursor-2" }),
        untouched,
      ]),
    });
    const message = (channelId, hour) => ({ kind: "message", channelId, at: `2026-10-06T0${hour}:00:00Z` });
    catalogRefresh.refreshSpaceCatalogForMessages(spaceArgs(client, {
      details: [message("b", 3), message("a", 4), message("b", 5), message("a", 2)],
      hasChannel: () => true,
      resolveChannel: () => assert.fail("already loaded"),
    }));
    const { pages } = client.getQueryData(FLAT_ALL);
    assert.deepEqual(pages.map(page => page.rows.map(row => row.channel.id)), [["b", "a"], ["c"], ["d"]]);
    assert.deepEqual(pages[0].rows.map(row => row.ownActivityAt), ["2026-10-06T05:00:00Z", "2026-10-06T04:00:00Z"]);
    assert.equal(pages[2], untouched);
  });
});

test("a conversation the reader's list cannot hold is not put into it", async () => {
  const t = openMessageRefresh();
  try {
    await t.hold(FLAT_ALL, [t.page([catalogRow("first", "2026-10-06T00:00:00.000Z")])]);
    t.fetched.length = 0;
    const entities = new Map([
      ["theirs", { id: "theirs", spaceId: "space", metadata: { intakeOf: "someone-else" } }],
      ["mine", { id: "mine", spaceId: "space", metadata: { intakeOf: "user" } }],
      ["elsewhere", { id: "elsewhere", spaceId: "other-space" }],
    ]);
    const resolved = t.arrive(
      entities,
      ["theirs", "mine", "elsewhere", "unknown"].map((channelId) => ({ kind: "message", channelId })),
    );
    // Only the reader's own intake is theirs to list. What the list lacks is
    // answered by the Hub: one read for the three it could not place.
    assert.deepEqual(t.client.getQueryData(FLAT_ALL).pages[0].rows.map((row) => row.channel.id), ["mine", "first"]);
    await flushImmediate();
    assert.deepEqual(t.fetched, ["flat:all"]);
    // A Channel nobody here knows is the Hub's to show this reader, or not.
    assert.deepEqual(resolved, [["space", "unknown"]]);
  } finally {
    t.client.clear();
  }
});

test("Channels nobody here knows wait for the Hub's one answer instead of a read of the whole list", async () => {
  const t = openMessageRefresh();
  try {
    await t.hold(FLAT_ALL, [t.page([catalogRow("first", "2026-10-06T00:00:00.000Z")])]);
    await t.hold(FLAT_UNREAD, [t.page([])]);
    t.fetched.length = 0;
    const entities = new Map();
    const asked = [];
    const window = ["far", "farther", "hidden"].map((channelId, index) => ({
      kind: "message",
      channelId,
      at: `2026-10-06T0${index + 1}:00:00.000Z`,
    }));
    const lists = spaceArgs(t.client, {
      viewerId: "user",
      resolveChannel: () => assert.fail("a window's unknown Channels are one read"),
    });
    catalogRefresh.refreshSpaceCatalogForMessages({
      ...lists,
      details: window,
      hasChannel: (id) => entities.has(id),
      channel: (id) => entities.get(id),
      resolveMessageChannels: (...args) => asked.push(args),
    });
    await flushImmediate();
    // One question for the window; the conversation list is not read again for it.
    assert.deepEqual(asked, [["space", window]]);
    assert.deepEqual(t.fetched, ["flat:unread"]);
    assert.deepEqual(t.client.getQueryData(FLAT_ALL).pages[0].rows.map((row) => row.channel.id), ["first"]);

    // The Hub shows this reader two of the three: those join the list, newest first.
    entities.set("far", { id: "far", spaceId: "space" }).set("farther", { id: "farther", spaceId: "space" });
    t.fetched.length = 0;
    catalogRefresh.refreshSpaceCatalogForMessages({
      ...lists,
      details: window.filter((detail) => entities.has(detail.channelId)),
      hasChannel: () => true,
      channel: (id) => entities.get(id),
    });
    await flushImmediate();
    const rows = t.client.getQueryData(FLAT_ALL).pages[0].rows;
    assert.deepEqual(rows.map((row) => row.channel.id), ["farther", "far", "first"]);
    assert.equal(rows[0].ownActivityAt, "2026-10-06T02:00:00.000Z");
    assert.deepEqual(t.fetched, ["flat:unread"]);

    // Without the answer (the read failed) the list itself is read again.
    t.fetched.length = 0;
    catalogRefresh.refreshSpaceCatalogForMessages({
      ...lists,
      details: [window[2]],
      hasChannel: () => true,
      channel: () => undefined,
    });
    await flushImmediate();
    assert.deepEqual(t.fetched.sort(), ["flat:all", "flat:unread"]);
  } finally {
    t.client.clear();
  }
});

test("a row that moves in the list stays the row it was, and a read that repeats the list changes nothing", async () => {
  await withClient(async (client) => {
    const read = (id, at, presence) => ({
      channel: { id, spaceId: "space", metadata: { tags: [id] }, memberPresence: { agent: { status: presence } } },
      ownActivityAt: at,
    });
    let answer = ["first", "second", "third"].map((id, index) => read(id, `2026-10-0${6 - index}T00:00:00.000Z`, "busy"));
    const options = {
      queryKey: FLAT_ALL,
      structuralSharing: catalogRefresh.shareCatalogRows,
      queryFn: async () => pageData([catalogPage(answer)]),
    };
    await client.fetchQuery(options);
    const [first, second, third] = client.getQueryData(FLAT_ALL).pages[0].rows;

    // A message moves the last row to the top: every row is the object it was,
    // the one that moved apart from when it was last active.
    catalogRefresh.refreshSpaceCatalogForMessages(spaceArgs(client, {
      details: [{ kind: "message", channelId: "third", at: "2026-10-07T00:00:00.000Z" }],
      hasChannel: () => true,
      resolveChannel: () => undefined,
    }));
    const moved = client.getQueryData(FLAT_ALL).pages[0].rows;
    assert.deepEqual(moved.map((row) => row.channel.id), ["third", "first", "second"]);
    assert.equal(moved[1], first);
    assert.equal(moved[2], second);
    assert.equal(moved[0].channel, third.channel);

    // The Hub answers the same list again, in its own order: nothing is new.
    answer = [moved[0], first, second].map((row) => JSON.parse(JSON.stringify(row)));
    const before = client.getQueryData(FLAT_ALL);
    await client.fetchQuery({ ...options, staleTime: 0 });
    assert.equal(client.getQueryData(FLAT_ALL), before);

    // One Channel changed: its row is the new read, the others stay.
    answer = [moved[0], read("first", first.ownActivityAt, "offline"), second].map((row) => JSON.parse(JSON.stringify(row)));
    await client.fetchQuery({ ...options, staleTime: 0 });
    const after = client.getQueryData(FLAT_ALL).pages[0].rows;
    assert.equal(after[0], moved[0]);
    assert.equal(after[2], second);
    assert.notEqual(after[1], first);
    assert.equal(after[1].channel.memberPresence.agent.status, "offline");
  });
});

test("a read asked under an authorization that ended stays ended when the same values come back", () => {
  const { NO_CATALOG_LEASES, nextCatalogLeases } = catalogRefresh;
  const signedIn = nextCatalogLeases(NO_CATALOG_LEASES, SESSION, ["space", "other"]);
  const asked = signedIn.bySpace.get("space");
  assert.ok(asked);
  // A token renewed without a gap changes nothing the reads stand on.
  assert.equal(nextCatalogLeases(signedIn, SESSION, ["space", "other"]), signedIn);
  // One Space is left and joined again: its reads ended, the other Space's did not.
  const left = nextCatalogLeases(signedIn, SESSION, ["other"]);
  const back = nextCatalogLeases(left, SESSION, ["space", "other"]);
  assert.equal(left.bySpace.get("space"), undefined);
  assert.notEqual(back.bySpace.get("space"), asked);
  assert.equal(back.bySpace.get("other"), signedIn.bySpace.get("other"));
  // The sign-in is lost and returns with the same account, Hub and Space.
  const out = nextCatalogLeases(signedIn, SESSION, []);
  const again = nextCatalogLeases(out, SESSION, ["space", "other"]);
  assert.equal(out.bySpace.size, 0);
  assert.notEqual(again.bySpace.get("space"), asked);
  assert.notEqual(again.bySpace.get("other"), signedIn.bySpace.get("other"));
  // Another account on the same Space never inherits a lease.
  const theirs = nextCatalogLeases(signedIn, "xmatrix\u0000hub\u0000someone-else", ["space"]);
  assert.notEqual(theirs.bySpace.get("space"), asked);
});

/* The asynchronous half of the message path as the hook runs it: the real
   resolve-into-store and window coordinators, a real QueryClient and entity
   collection, real leases, and reads this test holds until it lets them go. */
async function openResolveOwner() {
  const client = createQueryClient();
  const store = createRealtimeCollection([]);
  let reads = createViewerReads();
  let leases = catalogRefresh.nextCatalogLeases(catalogRefresh.NO_CATALOG_LEASES, SESSION, ["space"]);
  const published = [];
  store.subscribe(() => published.push(store.getSnapshot().map((channel) => channel.id)));
  const fetched = [];
  await client.fetchQuery({
    queryKey: FLAT_ALL,
    structuralSharing: catalogRefresh.shareCatalogRows,
    queryFn: async () => {
      fetched.push("conversations");
      return pageData([catalogPage([catalogRow("first", "2026-10-06T00:00:00.000Z")])]);
    },
  });
  fetched.length = 0;
  const held = [];
  // One request as the hook admits it: the lease it was asked under, the Hub's answer held by the test.
  const ask = (unknown, limit = 200) => {
    const lease = leases.bySpace.get("space");
    const authorized = () => lease !== undefined && leases.bySpace.get("space") === lease;
    return catalogRefresh.resolveWindowChannels(spaceArgs(client, {
      viewerId: "user",
      hasChannel: (id) => reads.has(id) && store.get(id) !== undefined,
      channel: (id) => store.get(id),
      resolveChannel: () => assert.fail("a window's unknown Channels are one read"),
      unknown,
      limit,
      authorized,
      resolve: async (channelIds) => (await catalogRefresh.readChannelsIntoStore({
        authorized,
        read: () => new Promise((resolve, reject) => held.push({ channelIds, resolve, reject })),
        commit: (channels) => store.set((current) => [...current, ...channels.map((channel) => reads.settle(channel))]),
      })).channels,
    }));
  };
  const answer = (request) => request.resolve(
    resolvePayload(request.channelIds.map((id) => ({ id, spaceId: "space", readSequence: 40, messageCount: 41 }))),
  );
  return {
    client,
    store,
    published,
    fetched,
    held,
    ask,
    answer,
    listed: () => client.getQueryData(FLAT_ALL).pages[0].rows.map((row) => row.channel.id),
    hasRead: (id) => reads.has(id),
    // What the shell does when the sign-in or the Space goes: no Space is admitted and the table is emptied.
    retract() {
      leases = catalogRefresh.nextCatalogLeases(leases, SESSION, []);
      reads = createViewerReads();
      store.set([]);
      published.length = 0;
    },
    restore() {
      leases = catalogRefresh.nextCatalogLeases(leases, SESSION, ["space"]);
    },
    renewToken() {
      leases = catalogRefresh.nextCatalogLeases(leases, SESSION, ["space"]);
    },
    settled: flushImmediate,
  };
}

test("the Hub's answer for a Channel nobody knew brings it to this reader, once", async () => {
  const t = await openResolveOwner();
  try {
    const done = t.ask([unknownMessage("far")]);
    t.renewToken();
    t.answer(t.held[0]);
    await done;
    assert.deepEqual(t.store.getSnapshot().map((channel) => channel.id), ["far"]);
    assert.equal(t.hasRead("far"), true);
    assert.deepEqual(t.listed(), ["far", "first"]);
    assert.equal(t.published.length, 1);
    await t.settled();
    assert.deepEqual(t.fetched, []);
  } finally {
    t.client.clear();
  }
});

test("an answer that comes after the sign-in or the Space went writes nothing, even once they are back", async () => {
  const t = await openResolveOwner();
  try {
    // Asked, then the authorization ends and the table is emptied, then the answer.
    const gone = t.ask([unknownMessage("far")]);
    t.retract();
    t.answer(t.held[0]);
    await gone;
    assert.deepEqual(t.store.getSnapshot(), []);
    assert.deepEqual(t.published, []);
    assert.equal(t.hasRead("far"), false);
    assert.deepEqual(t.listed(), ["first"]);

    // Asked, ended, and the same account and Space are back before the old answer arrives.
    t.restore();
    const old = t.ask([unknownMessage("older")]);
    t.retract();
    t.restore();
    t.answer(t.held[1]);
    await old;
    assert.deepEqual(t.store.getSnapshot(), []);
    assert.equal(t.hasRead("older"), false);
    assert.deepEqual(t.listed(), ["first"]);
    // What is asked under the new authorization is answered as usual.
    const fresh = t.ask([unknownMessage("older")]);
    t.answer(t.held[2]);
    await fresh;
    assert.deepEqual(t.store.getSnapshot().map((channel) => channel.id), ["older"]);
    assert.deepEqual(t.listed(), ["older", "first"]);
    await t.settled();
    assert.deepEqual(t.fetched, []);
  } finally {
    t.client.clear();
  }
});

test("a window's reads that end on both sides of a lost sign-in list nothing and read nothing again", async () => {
  const t = await openResolveOwner();
  try {
    // Two reads for one window. The first is answered and committed; the sign-in goes; the second is answered.
    const both = t.ask([unknownMessage("far"), unknownMessage("farther")], 1);
    t.answer(t.held[0]);
    await t.settled();
    assert.deepEqual(t.store.getSnapshot().map((channel) => channel.id), ["far"]);
    t.retract();
    t.answer(t.held[1]);
    await both;
    assert.deepEqual(t.store.getSnapshot(), []);
    assert.deepEqual(t.published, []);
    assert.deepEqual(t.listed(), ["first"]);

    // The same with a read that fails after the sign-in went: nothing falls back to reading the lists.
    t.restore();
    const failing = t.ask([unknownMessage("far"), unknownMessage("farther")], 1);
    t.answer(t.held[2]);
    await t.settled();
    t.retract();
    t.held[3].reject(new Error("cancelled"));
    await failing;
    await t.settled();
    assert.deepEqual(t.fetched, []);
    assert.deepEqual(t.listed(), ["first"]);
  } finally {
    t.client.clear();
  }
});

test("an authorization reads for itself: no read under way and no fresh answer of one that ended is handed on", async () => {
  await withClient(async (client) => {
    const reads = createViewerReads();
    const outdated = [];
    // Who asks, in which Space, for which Channels: the same for every read below.
    const queryKey = resolveKeyFor(["far"]);
    let leases = catalogRefresh.nextCatalogLeases(catalogRefresh.NO_CATALOG_LEASES, SESSION, ["space"]);
    const asked = [];
    const committed = [];
    // The hook's own read: a real fetchQuery of the leased query, its commit behind the lease.
    const read = () => {
      const lease = leases.bySpace.get("space");
      return catalogRefresh.readChannelsIntoStore({
        authorized: () => lease !== undefined && leases.bySpace.get("space") === lease,
        read: () => client.fetchQuery(catalogRefresh.leasedResolveQuery({
          queryKey,
          lease,
          asked: readAskedNow,
          read: () => new Promise((resolve) => asked.push(
            (revision) => resolve(resolvePayload([{ id: "far", spaceId: "space", revision }])),
          )),
        })),
        commit: (channels) => {
          committed.push(...channels.map((channel) => channel.revision));
          outdated.push(...channels.map((channel) => reads.outdated(channel)));
        },
      });
    };
    const signInLostAndBack = () => {
      leases = catalogRefresh.nextCatalogLeases(leases, SESSION, []);
      leases = catalogRefresh.nextCatalogLeases(leases, SESSION, ["space"]);
    };

    // A read is under way when the sign-in is lost and comes back with the same values.
    const old = read();
    signInLostAndBack();
    const current = read();
    await flushImmediate();
    // The new authorization asked the Hub itself instead of waiting on the old one's read.
    assert.equal(asked.length, 2);
    asked[0]("read for the authorization that ended");
    asked[1]("read for this one");
    await Promise.all([old, current]);
    assert.deepEqual(committed, ["read for this one"]);

    // An answer still fresh in the cache is this authorization's own: the next read reuses it.
    await read();
    assert.equal(asked.length, 2);
    assert.deepEqual(committed, ["read for this one", "read for this one"]);
    // It is not the next authorization's: that one asks again.
    signInLostAndBack();
    const next = read();
    await flushImmediate();
    assert.equal(asked.length, 3);
    // The Hub answers the reader's read state while that read is under way:
    // the read was asked before the answer, and its Channels say so.
    reads.answered("far");
    asked[2]("read after coming back again");
    await next;
    assert.equal(committed.at(-1), "read after coming back again");
    assert.deepEqual(outdated, [false, false, true]);
  });
});

test("an answer that lacks a Channel asked for is not reused, so a conversation made meanwhile is found", async () => {
  await withClient(async (client) => {
    const queryKey = resolveKeyFor(["new"]);
    // The conversation opens at once; the Hub makes it a moment later.
    let created = false;
    let asked = 0;
    const read = () => client.fetchQuery(catalogRefresh.leasedResolveQuery({
      queryKey,
      lease: { id: 1 },
      channelIds: ["new"],
      asked: readAskedNow,
      read: async () => {
        asked += 1;
        return resolvePayload(created ? [{ id: "new", spaceId: "space" }] : []);
      },
    }));
    // Opening it asks before the Hub has it: nobody is found.
    assert.deepEqual((await read()).channels, []);
    created = true;
    // Its first message asks again within the cache's lifetime, and the Hub answers.
    assert.deepEqual((await read()).channels.map((channel) => channel.id), ["new"]);
    assert.equal(asked, 2);
    // An answer that holds every Channel asked for is reused as before.
    await read();
    assert.equal(asked, 2);
  });
});

test("the shared resolve answer is always the latest-asked read's, whichever finishes last", async () => {
  const answer = (name) => resolvePayload([{ id: "channel", spaceId: "space", name }], { channel: ["channel"] });
  const common = {
    queryKey: resolveKeyFor(["channel"]),
    lease: { id: 1 },
    channelIds: ["channel"],
    asked: () => () => {},
  };
  const read = (client, fresh, result) => client.fetchQuery(
    catalogRefresh.leasedResolveQuery({ ...common, fresh, read: () => result }),
  );
  // A read asked before an event finishes after the fresh one asked after it.
  await withClient(async (client) => {
    let finishOld;
    const old = read(client, false, new Promise((resolve) => { finishOld = resolve; }));
    assert.equal((await read(client, true, Promise.resolve(answer("after the event")))).channels[0].name, "after the event");
    finishOld(answer("before the event"));
    await old;
    assert.equal((await read(client, false, Promise.resolve(answer("not asked")))).channels[0].name, "after the event");
  }, { retry: false });
  // A fresh read asked first finishes after an ordinary one asked later.
  await withClient(async (client) => {
    let finishFresh;
    const fresh = read(client, true, new Promise((resolve) => { finishFresh = resolve; }));
    await read(client, false, Promise.resolve(answer("asked later")));
    finishFresh(answer("asked first"));
    assert.equal((await fresh).channels[0].name, "asked first", "a fresh read's caller still gets its own answer");
    assert.equal((await read(client, false, Promise.resolve(answer("not asked")))).channels[0].name, "asked later");
  }, { retry: false });
});

test("a read that fails while its authorization stands leaves the list to be read again", async () => {
  const t = await openResolveOwner();
  try {
    const failing = t.ask([unknownMessage("far")]);
    t.held[0].reject(new Error("network"));
    await failing;
    await t.settled();
    assert.deepEqual(t.fetched, ["conversations"]);
    assert.deepEqual(t.store.getSnapshot(), []);
  } finally {
    t.client.clear();
  }
});

// Run the real `pageFromCache` so this fails on the readiness it reports.
function loadPageFromCache() {
  // rowsFromData is shared with the refresh path and lives in its own module.
  const source = [
    extractFunctionSource(refreshSource, "rowsFromData", { fileName: "channel-catalog-refresh.ts" }),
    extractFunctionSource(pagingSource, "pageFromCache", { fileName: "use-channel-catalog-paging.ts" }),
    "exports.pageFromCache = pageFromCache;",
  ].join("\n\n");
  return evalTypeScriptModule(source, { bindings: {} }).pageFromCache;
}

test("startup sees errors and empty vs non-empty readiness, independent of background refresh and reordering", () => {
  const source = extractFunctionSource(pagingSource, "catalogStatusReader", { fileName: "use-channel-catalog-paging.ts" });
  const { catalogStatusReader } = evalTypeScriptModule(source + "\nexports.catalogStatusReader = catalogStatusReader;", {
    bindings: { CONVERSATION_QUERY: { view: "flat", filter: "all" } },
  });
  let page = { loaded: false, loading: true, error: null, rows: [], nextCursor: null };
  const read = catalogStatusReader({ page: () => page });
  assert.deepEqual(read(), { loaded: false, error: null, hasRows: false, complete: false });
  page = { ...page, loading: false, error: "unavailable" };
  assert.equal(read().error, "unavailable");
  page = { ...page, loaded: true, error: null };
  const empty = read();
  assert.deepEqual(empty, { loaded: true, error: null, hasRows: false, complete: true });
  page = { ...page, loading: true };
  assert.equal(read(), empty);
  page = { ...page, loading: false, rows: [catalogRow("a", 1)] };
  const ready = read();
  assert.equal(ready.hasRows, true);
  page = { ...page, nextCursor: "more" };
  assert.equal(read().complete, false, "a first page cannot rule out an existing Flow");
  page = { ...page, nextCursor: null };
  const complete = read();
  assert.equal(complete.complete, true);
  page = { ...page, rows: [catalogRow("a", 1), catalogRow("b", 2)] };
  assert.equal(read(), complete, "resolving additional background rows must not invalidate root shell readiness");
  page = { ...page, rows: [...page.rows].reverse() };
  assert.equal(read(), complete);
  page = { ...page, loading: true };
  assert.equal(read(), complete);
  page = { ...page, loading: false, error: "unavailable" };
  assert.equal(read().error, "unavailable");
  assert.equal(read().complete, false);
});

test("a page is loaded once the catalog has answered, even when it is empty", () => {
  const pageFromCache = loadPageFromCache();
  const cacheOf = (data) => ({
    getQueryState: () => (data === undefined ? undefined : { data, fetchStatus: "idle", status: "success" }),
  });
  const emptyPage = catalogPage([], { catalogRevision: 0, counts: { active: 0, archive: 0, unread: 0, mentions: 0 } });
  const answered = pageFromCache(cacheOf(pageData([emptyPage])), ["key"]);
  assert.deepEqual(answered.rows, []);
  assert.equal(answered.loaded, true);
  assert.equal(pageFromCache(cacheOf(undefined), ["key"]).loaded, false);
});

test("catalog revisions discard unopened speculative pages without crossing Space identity", async () => {
  await withClient(async (client) => {
    const speculative = [...PREFIX, "child-prefetch", "tree", "all", "parent", ""];
    const other = ["xmatrix", "hub", "other-user", "channels", "space", "child-prefetch", "tree", "all", "parent", ""];
    const page = pageData([{ catalogRevision: 3, rows: [] }]);
    client.setQueryData(speculative, page);
    client.setQueryData(other, page);
    catalogRefresh.observeSpaceCatalogRevision(spaceArgs(client, { revision: 4 }));
    assert.equal(client.getQueryData(speculative), undefined);
    assert.deepEqual(client.getQueryData(other), page);
    client.setQueryData(speculative, page);
    catalogRefresh.refreshSpaceCatalogForEvent(spaceArgs(client, {
      detail: { kind: "structure" },
      hasChannel: () => true,
      resolveChannel: () => {},
    }));
    assert.equal(client.getQueryData(speculative), undefined);
    assert.deepEqual(client.getQueryData(other), page);
  });
});

// A read answers with the Space's control head, which runtime, billing,
// content and automation commits advance too. A newer one from a read said
// "the catalog changed" and re-read every cached list, in waves.
test("a read with a newer Space head re-reads no other list; only a change notice does", async () => {
  await withClient(async (client) => {
    const revPage = (catalogRevision) => pageData([{ catalogRevision, rows: [] }]);
    const invalidated = (key) => client.getQueryState(key)?.isInvalidated === true;
    const read = (key, revision) => catalogRefresh.observeSpaceCatalogRevision(spaceArgs(client, {
      revision,
      sourceQueryKey: key,
      sourceQueryHash: client.getQueryCache().find({ queryKey: key, exact: true }).queryHash,
    }));
    const notice = (revision) => catalogRefresh.observeSpaceCatalogRevision(spaceArgs(client, { revision }));
    client.setQueryData(FLAT_ALL, revPage(5));
    client.setQueryData(FLAT_UNREAD, revPage(5));
    client.setQueryData(FLAT_ALL, revPage(9));
    assert.equal(read(FLAT_ALL, 9), false);
    assert.equal(invalidated(FLAT_UNREAD), false, "a read's newer head re-reads no other list");
    assert.equal(notice(8), true);
    assert.equal(invalidated(FLAT_UNREAD), true, "a notice re-reads the lists read before it");
    assert.equal(invalidated(FLAT_ALL), false, "and not one read after it");
    client.setQueryData(FLAT_UNREAD, revPage(7));
    read(FLAT_UNREAD, 7);
    assert.equal(invalidated(FLAT_UNREAD), true, "a read answered before the newest notice is read again");
    client.setQueryData(FLAT_UNREAD, revPage(7));
    read(FLAT_UNREAD, 7);
    assert.equal(invalidated(FLAT_UNREAD), false, "once");
  });
});

test("catalog changes drop ephemeral search queries instead of refetching closed searches in the background", async () => {
  await withClient(async (client) => {
    const searchKey = [...PREFIX, "catalog", "search", "all", null, "deploy"];
    const revPage = (catalogRevision, rows = []) => pageData([{ catalogRevision, rows }]);
    const channelRow = { channel: { id: "ch-1", spaceId: "space", name: "deploy-log" }, ownActivityAt: "2026-11-27T00:00:00Z" };
    let searchFetches = 0;
    const seedSearch = (revision, rows = [channelRow]) => {
      client.setQueryDefaults(searchKey, {
        queryFn: async () => {
          searchFetches += 1;
          return revPage(revision + 1, rows);
        },
      });
      client.setQueryData(searchKey, revPage(revision, rows));
    };

    client.setQueryData(FLAT_ALL, revPage(5));
    seedSearch(5);
    catalogRefresh.observeSpaceCatalogRevision(spaceArgs(client, { revision: 6 }));
    assert.equal(client.getQueryData(searchKey), undefined, "revision notice drops cached search query");
    assert.equal(client.getQueryState(FLAT_ALL)?.isInvalidated, true, "flat list still invalidates");

    seedSearch(5);
    catalogRefresh.observeSpaceCatalogRevision(spaceArgs(client, {
      revision: 5,
      sourceQueryKey: searchKey,
      sourceQueryHash: client.getQueryCache().find({ queryKey: searchKey, exact: true }).queryHash,
    }));
    assert.equal(client.getQueryData(searchKey), undefined, "stale search read is dropped rather than refetched");

    for (const [detail, message] of [
      [{ kind: "presence", channelId: "ch-1" }, "presence change drops matching search query"],
      [{ kind: "structure" }, "structural change drops cached search query"],
    ]) {
      seedSearch(6);
      catalogRefresh.refreshSpaceCatalogForEvent(spaceArgs(client, {
        detail,
        hasChannel: () => true,
        resolveChannel: () => {},
      }));
      assert.equal(client.getQueryData(searchKey), undefined, message);
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(searchFetches, 0, "no background refetch ran for closed search queries");
  });
});

test("catalogOptions reads live token via getter so prefetched intake refetches never reuse a rotated token", () => {
  assert.match(
    pagingSource,
    /function catalogOptions\(input:\s*\{\s*getToken:\s*\(\)\s*=>\s*string;/u,
    "catalogOptions must accept a live getToken getter rather than freezing a token string",
  );
  assert.match(
    pagingSource,
    /token:\s*input\.getToken\(\)/u,
    "catalogOptions queryFn must read the current token on every refetch/invalidation",
  );
  assert.doesNotMatch(
    pagingSource,
    /catalogOptions\(\{\s*token\b/u,
    "call sites must not pass a frozen token string into catalogOptions",
  );
});
