const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { QueryClient } = require("@tanstack/react-query");
const { invalidateChannelOpenBundleSidecars, purgeStaleChannelPageEdits, applyChannelOpenBundleToCaches } = require("./channel-open-bundle-cache.ts");
const { fetchVersionedMessagePageEdits, heldPageMessageEdits, initialPageEditsFromWiderScope,
  pageEditsQueryKey, pageEditsScopeKey, PAGE_EDITS_STALE_MS } = require("./page-message-edits-hold.ts");

const edit = (messageId, pageId = "page:one") => ({ messageId, pageId, title: "Page", revisions: [{ revision: 2 }] });

test("a narrower scope inherits the verified cards and original age, including verified absence", async () => {
  const client = new QueryClient();
  const messageIds = ["old", "empty", "shown"];
  const key = pageEditsQueryKey("u", "c", 7, messageIds);
  const updatedAt = Date.now();
  const read = (ids, revision = 7, at = updatedAt) => initialPageEditsFromWiderScope(client, "u", "c", revision, ids, at);
  const put = (data) => client.setQueryData(key, data, { updatedAt });
  client.setQueryData(pageEditsScopeKey("u", "c"), { messageIds, revision: 7 });
  const cards = [edit("shown"), edit("shown", "page:two")];
  put({ contentRevision: 7, edits: [edit("old"), ...cards] });
  assert.deepEqual(read(["shown"], 7, updatedAt + PAGE_EDITS_STALE_MS - 1), {
    initialData: { contentRevision: 7, edits: cards }, initialDataUpdatedAt: updatedAt,
  });
  assert.deepEqual(read(["empty"]).initialData.edits, []);
  assert.equal(read(["empty", "missing"]), undefined);
  assert.equal(read(["shown"], 8), undefined);
  assert.equal(read(["shown"], 7, updatedAt + PAGE_EDITS_STALE_MS), undefined);
  assert.equal(initialPageEditsFromWiderScope(client, "u", "c", undefined, ["shown"]), undefined);
  assert.equal(initialPageEditsFromWiderScope(client, "other", "c", 7, ["shown"]), undefined);
  assert.equal(initialPageEditsFromWiderScope(client, "u", "other", 7, ["shown"]), undefined);
  for (const revision of [null, 6, 8]) {
    put({ contentRevision: revision, edits: [] });
    assert.equal(read(["shown"]), undefined);
  }
  put({ contentRevision: 7 });
  assert.equal(read(["shown"]), undefined);
  put({ contentRevision: 7, edits: [] });
  await client.invalidateQueries({ queryKey: key });
  assert.equal(read(["shown"]), undefined);
  put({ contentRevision: 7, edits: [] });
  invalidateChannelOpenBundleSidecars(client, "u", "c");
  assert.equal(read(["shown"]), undefined);
  client.clear();
});

test("refreshing or dropping one reader's edit window leaves another reader's lookup intact", () => {
  const client = new QueryClient();
  const messageIds = ["first", "last"];
  for (const user of ["reader", "other"]) {
    client.setQueryData(pageEditsScopeKey(user, "c"), { messageIds, revision: 7 });
    client.setQueryData(pageEditsQueryKey(user, "c", 7, messageIds), { contentRevision: 7, edits: [] });
  }
  const read = user => initialPageEditsFromWiderScope(client, user, "c", 7, ["last"]);
  applyChannelOpenBundleToCaches(client, "reader", {
    channelId: "c", spaceId: "s", pageEdits: { spaceId: "s", messageIds, edits: [edit("last")] },
  }, 7);
  assert.deepEqual(read("reader").initialData.edits, [edit("last")]);
  assert.deepEqual(read("other").initialData.edits, []);
  purgeStaleChannelPageEdits(client, "reader", "c");
  assert.equal(read("reader"), undefined);
  assert.deepEqual(read("other").initialData.edits, []);
  client.clear();
});

test("a new read keeps the cards of messages still on screen", () => {
  const previous = { edits: [edit("m1"), edit("m2"), edit("m3", "page:two")] };
  assert.deepEqual(heldPageMessageEdits(previous, ["m2", "m3", "m4"]), { edits: [edit("m2"), edit("m3", "page:two")] });
});

test("nothing is held when no message from the last read is still asked about", () => {
  assert.equal(heldPageMessageEdits({ edits: [edit("m1")] }, ["m9"]), undefined);
  assert.equal(heldPageMessageEdits({ edits: [] }, ["m1"]), undefined);
  assert.equal(heldPageMessageEdits(undefined, ["m1"]), undefined);
});

test("human-relay invalidates page-message-edits and cursor-trail when live Agent blocks update in place", () => {
  const humanRelay = fs.readFileSync(path.join(__dirname, "human-relay.ts"), "utf8");
  const updatedIdx = humanRelay.indexOf('case "channel_message_updated":');
  assert.ok(updatedIdx > 0, "expected channel_message_updated handler");
  const updatedSection = humanRelay.slice(updatedIdx, updatedIdx + 900);
  assert.match(
    updatedSection,
    /sidecarRefresh\.request\("page-message-edits", message\.channelId\)/u,
    "in-place Agent block updates must refresh active page-message-edits queries",
  );
  assert.match(
    updatedSection,
    /sidecarRefresh\.request\("conversation-memory-cursor-trail", message\.channelId\)/u,
    "in-place Agent block updates must refresh active conversation-memory-cursor-trail queries",
  );
  assert.match(
    humanRelay,
    /createChannelSidecarRefresh\(\(kind, channelId\) => \{\s*void queryClient\.invalidateQueries\(\{ queryKey: xmatrixQueryKeys\.domain\(\{ userId \}, kind, \[channelId\]\) \}\);/u,
    "a sidecar refresh invalidates that read's queries for the Flow",
  );
});

test("fetchVersionedMessagePageEdits carries real server contentRevision and retries once on stale HTTP responses", async () => {
  const signal = new AbortController().signal;
  // 1. Stale HTTP r1 followed by matching r2 retries once and returns r2.
  let calls = 0;
  const retried = await fetchVersionedMessagePageEdits({
    expectedRevision: 2,
    signal,
    readBundled: () => undefined,
    fetchHttp: async () => {
      calls += 1;
      return calls === 1
        ? { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } }
        : { edits: [edit("m1")], contentAuthority: { protocolVersion: 1, contentRevision: 2 } };
    },
  });
  assert.equal(calls, 2);
  assert.deepEqual(retried, { edits: [edit("m1")], contentRevision: 2 });

  // 2. Stale r1 on attempt 1 can resolve from a freshly arrived openBundle without a second HTTP read.
  calls = 0;
  let bundledArrived = false;
  const fromBundle = await fetchVersionedMessagePageEdits({
    expectedRevision: 2,
    signal,
    readBundled: () => (bundledArrived ? { edits: [edit("m2")], contentRevision: 2 } : undefined),
    fetchHttp: async () => {
      calls += 1;
      bundledArrived = true;
      return { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } };
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(fromBundle, { edits: [edit("m2")], contentRevision: 2 });

  for (const [description, response, expectedCalls, resolvedRevision] of [
    ["still behind", { edits: [], contentAuthority: { protocolVersion: 1, contentRevision: 1 } }, 2, 1],
    ["unversioned", { edits: [edit("m1")] }, 1, null],
    ["newer", { edits: [edit("m1")], contentAuthority: { protocolVersion: 1, contentRevision: 3 } }, 1, 3],
  ]) {
    calls = 0;
    const result = await fetchVersionedMessagePageEdits({
      expectedRevision: 2,
      signal,
      readBundled: () => undefined,
      fetchHttp: async () => { calls += 1; return response; },
    });
    assert.equal(calls, expectedCalls, description);
    assert.deepEqual(result, { edits: response.edits, contentRevision: resolvedRevision }, description);
  }

  // Network failure propagates on attempt 1 without retrying.
  calls = 0;
  await assert.rejects(
    fetchVersionedMessagePageEdits({
      expectedRevision: 2,
      signal,
      readBundled: () => undefined,
      fetchHttp: async () => {
        calls += 1;
        throw new Error("boom");
      },
    }),
    /boom/u,
  );
  assert.equal(calls, 1);
});

test("opening recovery only refreshes the lagging source and leaves the published screen alone", () => {
  const { openingFrameRepair } = require("./use-opening-frame-recovery.ts");
  const edits = { requiredRevision: 2, revision: 1, covered: true };
  assert.equal(openingFrameRepair("refresh", edits, false), "edits");
  assert.equal(openingFrameRepair("refresh", { ...edits, revision: null }, false), "edits");
  assert.equal(openingFrameRepair("refresh", { ...edits, revision: 3 }, false), "history");
  assert.equal(openingFrameRepair("refresh", { ...edits, revision: 2 }, false), "history");
  assert.equal(openingFrameRepair("wait", edits, false), null);
  assert.equal(openingFrameRepair("wait", edits, true), "edits");
  assert.equal(openingFrameRepair("keep", edits, true), null);
  assert.equal(openingFrameRepair("publish", edits, false), null);
});
