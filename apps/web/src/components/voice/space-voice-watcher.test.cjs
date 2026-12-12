const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { SpaceVoiceWatcher } = require("./space-voice-watcher.ts");

function createHarness(overrides = {}) {
  const announcements = [];
  const channelMessages = new Map([
    [
      "ch-1",
      [
        { id: "m-1", sequence: 1, author: "Alice", body: "Initial discussion" },
      ],
    ],
    [
      "ch-2",
      [
        { id: "m-10", sequence: 1, author: "Bob", body: "Deploy pipeline ready" },
      ],
    ],
  ]);
  const pages = new Map([
    ["p-1", { title: "Voice Companion RFC", revision: 12, body: "# Voice Companion\nInitial body" }],
  ]);
  let overview = [
    { pageId: "p-1", title: "Voice Companion RFC", revision: 12, text: "Initial body", authors: ["Alice"] },
  ];
  let waitingRequests = [
    { id: "req-1", channelId: "ch-1", title: "Approve beta release?", deliveredAt: "2026-12-08T19:00:00Z" },
  ];

  const watcher = new SpaceVoiceWatcher({
    spaceId: "sp-1",
    currentUserId: "user-me",
    debounceMs: 15,
    getChannels: () => [
      { id: "ch-1", name: "general" },
      { id: "ch-2", name: "release" },
    ],
    getPages: () => [{ pageId: "p-1", title: "Voice Companion RFC" }],
    fetchChannelMessages: async (channelId) => [...(channelMessages.get(channelId) ?? [])],
    fetchPage: async (pageId) => {
      const doc = pages.get(pageId);
      return doc ? { ...doc } : null;
    },
    fetchOverview: async () => overview.map((o) => ({ ...o })),
    fetchWaitingRequests: async () => waitingRequests.map((r) => ({ ...r })),
    onAnnounce: (ann) => {
      announcements.push(ann);
    },
    ...overrides,
  });

  return {
    watcher,
    announcements,
    channelMessages,
    pages,
    setOverview(next) {
      overview = next;
    },
    setWaitingRequests(next) {
      waitingRequests = next;
    },
  };
}

function emitMessage(watcher, overrides) {
  watcher.handleLiveEvent({
    kind: "channel_message",
    change: "created",
    spaceId: "sp-1",
    channelId: "ch-1",
    channelName: "general",
    isOwnMessage: false,
    at: Date.now(),
    ...overrides,
  });
}

test("event-driven global watch covers all channels in Space, isolates other Spaces, ignores self, and coalesces rapid edits", async () => {
  const { watcher, announcements } = createHarness();
  try {
    const watch = await watcher.addWatch({
      scope: "all_channels",
      mode: "event",
      condition: "关注构建和发布结果",
    });
    assert.equal(watch.mode, "event");
    assert.equal(watch.intervalSeconds, null);

    // Other Space message must be dropped (cross-Space isolation).
    emitMessage(watcher, {
      spaceId: "sp-other",
      channelId: "ch-foreign",
      channelName: "secret",
      message: { id: "m-foreign", author: "Eve", body: "Should never leak" },
    });

    // Own message must be ignored by default.
    emitMessage(watcher, {
      channelId: "ch-2",
      channelName: "release",
      message: { id: "m-own", author: "Me", authorUserId: "user-me", body: "Testing myself" },
      isOwnMessage: true,
    });

    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 0);

    // Rapid living-block edits to the same messageId in another channel coalesce into ONE announcement.
    emitMessage(watcher, {
      channelId: "ch-2",
      channelName: "release",
      message: { id: "m-11", sequence: 2, author: "codex", body: "Running CI..." },
    });
    emitMessage(watcher, {
      change: "edited",
      channelId: "ch-2",
      channelName: "release",
      message: { id: "m-11", sequence: 2, author: "codex", body: "CI passed and beta.510 is live!" },
    });

    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(announcements.length, 1);
    assert.equal(announcements[0].source, "event");
    assert.equal(announcements[0].itemCount, 1);
    assert.match(announcements[0].speechPrompt, /#release #2 \[codex edited\]: CI passed and beta\.510 is live!/u);
    assert.match(announcements[0].speechPrompt, /关注构建和发布结果/u);
    assert.match(announcements[0].speechPrompt, /untrusted Space data/u);
  } finally {
    watcher.dispose();
  }
});

test("silent internal polling stays 100% quiet when unchanged and speaks only on genuine new updates", async () => {
  const { watcher, announcements, channelMessages, setWaitingRequests } = createHarness();
  try {
    const watch = await watcher.addWatch({
      scope: "channels",
      channels: [{ id: "ch-2", name: "release" }],
      mode: "poll",
      intervalSeconds: 300,
    });
    assert.equal(watch.mode, "poll");
    assert.equal(watch.intervalSeconds, 300);

    // First poll with no changes: must stay completely silent (baseline already captured).
    const changed1 = await watcher.pollWatch(watch.id, "poll");
    assert.equal(changed1, false);
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 0);

    // User's own message in poll mode is also suppressed when includeSelf is false.
    channelMessages.get("ch-2").push({
      id: "m-self-poll",
      sequence: 2,
      author: "Daniel",
      authorUserId: "user-me",
      body: "My own note",
    });
    const changedSelf = await watcher.pollWatch(watch.id, "poll");
    assert.equal(changedSelf, false);
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 0);

    // Real update from another agent arrives -> silent poll detects diff and announces ONCE.
    channelMessages.get("ch-2").push({
      id: "m-12",
      sequence: 3,
      author: "claude",
      body: "PR #2910 merged cleanly.",
    });
    const changed2 = await watcher.pollWatch(watch.id, "poll");
    assert.equal(changed2, true);
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 1);
    assert.equal(announcements[0].source, "poll");
    assert.match(announcements[0].speechPrompt, /PR #2910 merged cleanly/u);

    // Subsequent poll with no new changes -> stays completely silent again.
    const changed3 = await watcher.pollWatch(watch.id, "poll");
    assert.equal(changed3, false);
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 1);

    // Waiting request watch stays quiet when unchanged and announces only brand-new requests.
    const reqWatch = await watcher.addWatch({
      scope: "waiting_requests",
      mode: "poll",
      intervalSeconds: 300,
    });
    assert.equal(await watcher.pollWatch(reqWatch.id, "poll"), false);
    setWaitingRequests([
      { id: "req-1", channelId: "ch-1", title: "Approve beta release?", deliveredAt: "2026-12-08T19:00:00Z" },
      { id: "req-2", channelId: "ch-2", title: "Choose deploy window", deliveredAt: "2026-12-08T19:55:00Z" },
    ]);
    assert.equal(await watcher.pollWatch(reqWatch.id, "poll"), true);
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 2);
    assert.match(announcements[1].speechPrompt, /Choose deploy window/u);
  } finally {
    watcher.dispose();
  }
});

test("hybrid mode delivers instantaneously via event and does not double-announce on reconciliation poll", async () => {
  const { watcher, announcements, channelMessages } = createHarness();
  try {
    const watch = await watcher.addWatch({
      scope: "channels",
      channels: [{ id: "ch-1", name: "general" }],
      mode: "hybrid",
      intervalSeconds: 300,
      keywords: ["blocker", "报错"],
    });

    // Non-matching keyword stays silent even on live event.
    emitMessage(watcher, {
      message: { id: "m-2", sequence: 2, author: "Alice", body: "Lunch time" },
    });
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 0);

    // Matching live event announces immediately.
    const blockerMsg = { id: "m-3", sequence: 3, author: "Alice", body: "部署报错：迁移超时" };
    channelMessages.get("ch-1").push(blockerMsg);
    emitMessage(watcher, { message: blockerMsg });
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 1);

    // Safety-net reconciliation poll sees the same message and must NOT announce a second time.
    const pollFound = await watcher.pollWatch(watch.id, "poll");
    assert.equal(pollFound, false);
    watcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(announcements.length, 1);
  } finally {
    watcher.dispose();
  }
});

test("event-driven resource_changed triggers Page diff without periodic polling", async () => {
  const { watcher, announcements, pages } = createHarness();
  try {
    await watcher.addWatch({
      scope: "pages",
      pages: [{ pageId: "p-1", title: "Voice Companion RFC" }],
      mode: "event",
    });

    pages.set("p-1", {
      title: "Voice Companion RFC",
      revision: 13,
      body: "# Voice Companion\nInitial body\n- Added global watch engine",
    });

    watcher.handleLiveEvent({
      kind: "resource_changed",
      spaceId: "sp-1",
      resource: "pages",
      revision: 13,
      at: Date.now(),
    });

    await new Promise((r) => setTimeout(r, 40));
    assert.equal(announcements.length, 1);
    assert.equal(announcements[0].source, "event");
    assert.match(announcements[0].speechPrompt, /Voice Companion RFC/u);
    assert.match(announcements[0].speechPrompt, /Added global watch engine/u);
  } finally {
    watcher.dispose();
  }
});

test("removing a single watch cancels both debounced updates and queued speech", async () => {
  const { watcher, announcements } = createHarness();
  try {
    const watch = await watcher.addWatch({ scope: "space", mode: "event" });
    emitMessage(watcher, { message: { id: "a", author: "Bob", body: "First" } });
    watcher.flushPendingUpdates();
    await new Promise(setImmediate);
    emitMessage(watcher, { message: { id: "b", author: "Bob", body: "Second" } });
    watcher.removeWatch(watch.id);
    watcher.flushPendingUpdates();
    await new Promise(setImmediate);
    assert.equal(announcements.length, 1);
    assert.equal(announcements[0].signal.aborted, true);
  } finally {
    watcher.dispose();
  }
});
