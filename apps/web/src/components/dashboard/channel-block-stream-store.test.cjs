const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  createChannelBlockStreamStore,
  resolveBlockStreamProjection,
  resolveBlockStreamView,
  resolveLocalBlockCommitBody,
} = require("./channel-block-stream-store.ts");
const { blockStreamNewMessages } = require("./live-reply-rows.ts");
const { createChannelLive } = require("./channel-live.ts");
const { buildTimeline } = require("./workspace-shell-recovered.tsx");

const registration = { ownerUserId: "user-1", machineId: "machine-1", harness: "claude" };
const agentFrom = {
  kind: "agent",
  identityId: "agent:claude",
  label: "claude",
  agentName: "claude",
  userId: "user-1",
  email: "",
  instanceId: "instance-1",
  instanceLabel: "claude:1",
  registration,
};
const humanFrom = {
  kind: "user",
  identityId: "user:user-1",
  label: "Daniel",
  userId: "user-1",
  email: "daniel@example.test",
};

function createSyncStore() {
  const scheduled = [];
  const store = createChannelBlockStreamStore({
    schedule: (flush) => {
      scheduled.push(flush);
      return () => {
        const idx = scheduled.indexOf(flush);
        if (idx >= 0) scheduled.splice(idx, 1);
      };
    },
    now: () => 1_700_000_000_000,
  });
  return {
    store,
    drain: () => {
      while (scheduled.length > 0) scheduled.shift()();
    },
  };
}

function stateFrame(blockId, entityVersion, liveRev, status, extra = {}) {
  return { type: "channel_block_state", channelId: "ch-1", blockId, entityVersion, liveRev, status, ...extra };
}

test("new unpersisted block streams monotonically and keeps newBlocks array reference stable across deltas", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("b-new", 0, 1, "streaming", {
    body: "Hello",
    from: agentFrom,
    placement: { underMessageId: "m-1" },
    since: 1_700_000_000_100,
  }));
  drain();

  const rowsAfterOpen = store.newBlocks();
  assert.equal(rowsAfterOpen.length, 1);
  assert.equal(rowsAfterOpen[0].blockId, "b-new");
  assert.equal(rowsAfterOpen[0].writing, true);
  assert.equal(store.entry("b-new")?.body, "Hello");

  store.receive(stateFrame("b-new", 0, 2, "streaming", { baseLiveRev: 1, append: " world" }));
  drain();

  // Body updated, but timeline row array reference is strictly identical (zero timeline rebuild).
  assert.equal(store.newBlocks(), rowsAfterOpen);
  assert.equal(store.entry("b-new")?.body, "Hello world");
  assert.deepEqual(resolveBlockStreamView(store.entry("b-new"), undefined), {
    text: "Hello world",
    streaming: true,
  });
});

test("commit handoff has zero flash whether channel_block_state(1,0) or channel_message_received arrives first", () => {
  // Order A: DO persisted frame arrives 2ms BEFORE channel_message_received.
  {
    const { store, drain } = createSyncStore();
    store.focus("ch-1");
    store.receive(stateFrame("b-order-a", 0, 1, "streaming", { body: "Draft", from: agentFrom, since: 1_700_000_000_100 }));
    store.receive(stateFrame("b-order-a", 1, 0, "persisted", { body: "Draft final" }));
    drain();

    // Still held in newBlocks (writing: false) so row does not vanish before channel_message_received lands.
    assert.equal(store.newBlocks().length, 1);
    assert.equal(store.newBlocks()[0].writing, false);
    assert.deepEqual(resolveBlockStreamView(store.entry("b-order-a"), undefined), {
      text: "Draft final",
      streaming: false,
    });

    // Once channel_message_received arrives, provisional row clears cleanly.
    store.committed({
      messageId: "b-order-a",
      channelId: "ch-1",
      body: "Draft final",
      from: agentFrom,
      sentAt: "2026-12-07T12:00:01.000Z",
      entityVersion: 1,
    });
    assert.deepEqual(store.newBlocks(), []);
    assert.equal(resolveBlockStreamView(store.entry("b-order-a"), 1), undefined);
  }

  // Order B: channel_message_received arrives BEFORE late (0, 99) streaming frame.
  {
    const { store, drain } = createSyncStore();
    store.focus("ch-1");
    store.receive(stateFrame("b-order-b", 0, 1, "streaming", { body: "Early", from: agentFrom, since: 1_700_000_000_100 }));
    store.committed({
      messageId: "b-order-b",
      channelId: "ch-1",
      body: "Committed body",
      from: agentFrom,
      sentAt: "2026-12-07T12:00:01.000Z",
      entityVersion: 1,
    });
    store.receive(stateFrame("b-order-b", 0, 99, "streaming", { body: "Late stale frame" }));
    drain();

    assert.deepEqual(store.newBlocks(), []);
    assert.equal(store.entry("b-order-b")?.entityVersion, 1);
    assert.equal(store.entry("b-order-b")?.body, "Committed body");
  }
});

test("an immediate edit keeps the original reply row until history supplies it, even if the create checkpoint was missed", () => {
  for (const checkpoint of [true, false]) {
    const { store, drain } = createSyncStore();
    store.focus("ch-1");
    const messageId = "early-edit";
    store.receive(stateFrame(messageId, 0, 1, "streaming", {
      body: "First", from: agentFrom, placement: { underMessageId: "parent" },
    }));
    const opening = store.newBlocks();
    if (checkpoint) store.receive(stateFrame(messageId, 1, 0, "persisted", { body: "First" }));
    store.receive(stateFrame(messageId, 1, 1, "streaming", { body: "Second" }));
    drain();
    assert.deepEqual(store.newBlocks(), opening);
    const editing = store.newBlocks();
    store.receive(stateFrame(messageId, 1, 2, "streaming", { baseLiveRev: 1, append: " draft" }));
    drain();
    assert.equal(store.newBlocks(), editing);
    const [provisional] = blockStreamNewMessages(editing, "ch-1", [], undefined);
    const history = { ...provisional, body: "First", entityVersion: 1 };
    store.committed(history);
    assert.deepEqual(store.newBlocks(), []);
    assert.deepEqual(resolveBlockStreamProjection(store.entry(messageId), history).view, {
      text: "Second draft", streaming: true,
    });
  }
});

test("older history takes the row but never the body from a later edit or its rollback", () => {
  const { store } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("edited", 0, 1, "streaming", { body: "Older", from: agentFrom }));
  store.receive(stateFrame("edited", 2, 0, "persisted", { body: "Saved" }));
  store.receive(stateFrame("edited", 2, 1, "streaming", { body: "Unfinished" }));
  const [row] = blockStreamNewMessages(store.newBlocks(), "ch-1", [], undefined);
  assert.equal(row?.messageId, "edited");
  const older = { ...row, body: "Older" };
  store.reconcileHistory("ch-1", [older]);
  assert.deepEqual(store.newBlocks(), []);
  assert.equal(resolveBlockStreamProjection(store.entry("edited"), older).view?.text, "Unfinished");
  store.receive(stateFrame("edited", 2, 2, "persisted", { body: "Saved" }));
  const entry = store.entry("edited");
  assert.equal(resolveBlockStreamProjection(entry, older).persistedOverlayBody, "Saved");
  assert.equal(resolveBlockStreamView(entry, 2), undefined);
});

test("in-place edit stream overlays existing block, bridges commit ahead of update, and ignores stale history", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("m-2", 2, 1, "streaming", { body: "Step 1" }));
  store.receive(stateFrame("m-2", 2, 2, "streaming", { baseLiveRev: 1, append: " -> Step 2" }));
  drain();

  // Existing block edits never enter newBlocks.
  assert.deepEqual(store.newBlocks(), []);
  assert.deepEqual(resolveBlockStreamView(store.entry("m-2"), 2), {
    text: "Step 1 -> Step 2",
    streaming: true,
  });

  // Stale PG channel_history at entityVersion 2 must NEVER clobber active (2, 2) live stream.
  store.reconcileHistory("ch-1", [{
    messageId: "m-2",
    channelId: "ch-1",
    body: "Old v2",
    from: agentFrom,
    sentAt: "2026-12-07T12:00:00.000Z",
    entityVersion: 2,
  }]);
  assert.equal(store.entry("m-2")?.body, "Step 1 -> Step 2");

  // Persisted checkpoint (3, 0) arrives before channel_message_updated -> overlays v2 history smoothly.
  store.receive(stateFrame("m-2", 3, 0, "persisted", { body: "Step 1 -> Step 2 (done)" }));
  drain();
  assert.deepEqual(resolveBlockStreamView(store.entry("m-2"), 2), {
    text: "Step 1 -> Step 2 (done)",
    streaming: false,
  });
  // Once history catches up to entityVersion 3, overlay yields back to history body.
  assert.equal(resolveBlockStreamView(store.entry("m-2"), 3), undefined);
});

test("in-place edit on unversioned v1 history row holds v2 persisted body ahead of channel_message_updated (zero flash back to v1)", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  const unversionedV1 = {
    messageId: "m-v1",
    channelId: "ch-1",
    body: "v1 draft",
    from: agentFrom,
    sentAt: "2026-12-07T12:00:00.000Z",
  };
  // Initial v1 block committed without entityVersion on the history row.
  store.receive(stateFrame("m-v1", 0, 1, "streaming", { body: "v1 draft", from: agentFrom }));
  drain();
  store.committed(unversionedV1);
  assert.equal(resolveBlockStreamView(store.entry("m-v1"), undefined), undefined);

  // Subsequent in-place edit streams (1, 1) -> (1, 2) and persists (2, 0) ahead of channel_message_updated.
  store.receive(stateFrame("m-v1", 1, 1, "streaming", { body: "v2 " }));
  drain();

  // Mid-stream stale unversioned history reconciliation (v1 without editedAt) must NEVER forge v2 or kill the active (1, 1) stream.
  store.reconcileHistory("ch-1", [unversionedV1]);
  assert.deepEqual(resolveBlockStreamView(store.entry("m-v1"), undefined), {
    text: "v2 ",
    streaming: true,
  });

  store.receive(stateFrame("m-v1", 1, 2, "streaming", { baseLiveRev: 1, append: "final" }));
  store.receive(stateFrame("m-v1", 2, 0, "persisted", { body: "v2 final" }));
  drain();

  // History row still has entityVersion: undefined (v1) -> MUST keep displaying "v2 final", never revert to "v1 draft".
  assert.deepEqual(resolveBlockStreamView(store.entry("m-v1"), undefined), {
    text: "v2 final",
    streaming: false,
  });

  // Stale unversioned history reconciliation (v1 without editedAt) must NOT clear the pending v2 overlay.
  store.reconcileHistory("ch-1", [unversionedV1]);
  assert.deepEqual(resolveBlockStreamView(store.entry("m-v1"), undefined), {
    text: "v2 final",
    streaming: false,
  });

  // Once channel_message_updated delivers v2, overlay yields seamlessly to history.
  store.committed({
    ...unversionedV1,
    body: "v2 final",
    editedAt: "2026-12-07T12:00:05.000Z",
    entityVersion: 2,
  });
  assert.equal(resolveBlockStreamView(store.entry("m-v1"), 2), undefined);
});

test("gap delta fails closed without corruption and abort/rollback cannot be resurrected by stale frames", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("b-gap", 0, 1, "streaming", { body: "Alpha", from: agentFrom }));
  store.receive(stateFrame("b-gap", 0, 4, "streaming", { baseLiveRev: 3, append: " CORRUPT" }));
  drain();
  assert.equal(store.entry("b-gap")?.body, "Alpha");
  assert.equal(store.entry("b-gap")?.liveRev, 1);

  // Abort removes row from newBlocks and blocks late (0, 2) resurrection.
  store.receive(stateFrame("b-gap", 0, 5, "abandoned"));
  store.receive(stateFrame("b-gap", 0, 2, "streaming", { body: "Zombie" }));
  drain();
  assert.deepEqual(store.newBlocks(), []);
  assert.equal(store.entry("b-gap")?.status, "abandoned");
  assert.equal(resolveBlockStreamView(store.entry("b-gap"), undefined), undefined);
});

test("blockStreamNewMessages places unpersisted blocks at exact PG commit slot and channelLive keeps them across a socket drop", () => {
  const scheduled = [];
  const channelLive = createChannelLive({
    schedule: (flush) => {
      scheduled.push(flush);
      return () => {};
    },
  });
  const ws = { readyState: 1, send: () => {} };
  channelLive.focused(ws, "ch-1");
  channelLive.blockStream.receive(stateFrame("b-mid", 0, 1, "streaming", {
    body: "Inserted under m-1",
    from: agentFrom,
    placement: { underMessageId: "m-1" },
    since: Date.parse("2026-12-07T12:05:00.000Z"),
  }));
  while (scheduled.length > 0) scheduled.shift()();

  const history = [
    { messageId: "m-1", channelId: "ch-1", body: "First", from: humanFrom, sentAt: "2026-12-07T12:01:00.000Z", sequence: 1 },
    { messageId: "m-2", channelId: "ch-1", body: "Second", from: humanFrom, sentAt: "2026-12-07T12:02:00.000Z", sequence: 2 },
  ];
  const synthesized = blockStreamNewMessages(channelLive.blockStream.newBlocks(), "ch-1", history, new Map());
  const channel = { id: "ch-1", spaceId: "sp-1", name: "doc", presence: { channelId: "ch-1", humans: new Map(), instances: new Map() } };
  const timeline = buildTimeline([...history, ...synthesized], channel, [channel]);
  assert.deepEqual(timeline.map((item) => item.messageId), ["m-1", "b-mid", "m-2"]);
  assert.equal(synthesized[0].parentMessageId, "m-1");
  assert.ok(synthesized[0].position);

  // A socket drop must not blank a reply being written.
  channelLive.socketDown();
  assert.equal(channelLive.blockStream.newBlocks().length, 1);
  assert.equal(channelLive.blockStream.entry("b-mid")?.body, "Inserted under m-1");
  // Reconnecting on the same Channel keeps it; focusing another Channel clears it.
  channelLive.focused(ws, "ch-1");
  assert.equal(channelLive.blockStream.entry("b-mid")?.body, "Inserted under m-1");
  channelLive.focused(ws, "ch-2");
  assert.deepEqual(channelLive.blockStream.newBlocks(), []);
  assert.equal(channelLive.blockStream.entry("b-mid"), undefined);
});

test("a rebuilt writer's higher revision cannot replace a live prefix or seed unrelated deltas", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("replay", 0, 1, "streaming", { body: "Still here", from: agentFrom }));
  store.suspend();
  store.focus("ch-1");
  for (const [rev, body] of [[2, ""], [4, "Still"], [6, "Other"]]) {
    store.receive(stateFrame("replay", 0, rev, "streaming", { body }));
    store.receive(stateFrame("replay", 0, rev + 1, "streaming", { baseLiveRev: rev, append: " wrong suffix" }));
    drain();
    assert.equal(store.entry("replay").body, "Still here");
  }
  store.receive(stateFrame("replay", 0, 8, "streaming", { body: "Still here!" }));
  drain();
  assert.equal(store.entry("replay").body, "Still here!");
});

test("a reconnect with missing deltas stalls visible text until a full keyframe or an explicit abort", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("b-live", 0, 1, "streaming", { body: "Hello", from: agentFrom, since: 1 }));
  store.receive(stateFrame("b-live", 0, 2, "streaming", { baseLiveRev: 1, append: " world" }));
  store.receive(stateFrame("b-done", 0, 1, "streaming", { body: "Still visible", from: agentFrom, since: 2 }));
  drain();

  store.suspend();
  // Still on screen while the socket is down; frames are not accepted until refocus.
  assert.equal(store.entry("b-live").body, "Hello world");
  assert.equal(store.newBlocks().length, 2);
  store.receive(stateFrame("b-live", 0, 3, "streaming", { baseLiveRev: 2, append: "!" }));
  drain();
  assert.equal(store.entry("b-live").body, "Hello world");

  store.focus("ch-1");
  assert.equal(store.entry("b-live").body, "Hello world");
  // Deltas missed while away leave a gap: ignored, body stays (never blanks).
  store.receive(stateFrame("b-live", 0, 5, "streaming", { baseLiveRev: 4, append: " more" }));
  drain();
  assert.equal(store.entry("b-live").body, "Hello world");
  // The Hub's periodic full keyframe heals it.
  store.receive(stateFrame("b-live", 0, 6, "streaming", { body: "Hello world! more and more" }));
  drain();
  assert.equal(store.entry("b-live").body, "Hello world! more and more");

  // Absence of a replay, even for much longer than a network timeout, is not a cancellation.
  t.mock.timers.tick(3_600_000);
  assert.equal(store.entry("b-done")?.body, "Still visible");
  store.receive(stateFrame("b-done", 0, 2, "abandoned"));
  assert.equal(store.entry("b-live").body, "Hello world! more and more");
  assert.deepEqual(store.newBlocks().map((row) => row.blockId), ["b-live"]);
});

test("channel-scoped localCommit overlay survives row unmount, rolls back by token, and clears when server catches up or supersedes", () => {
  const { store } = createSyncStore();
  store.focus("ch-1");

  // Local CRDT flush / HTTP edit records a channel-level checkpoint (independent of MessageRow mount).
  store.recordLocalCommit({ channelId: "ch-1", blockId: "m-1", body: "语音新增内容", token: "tok-1" });
  assert.equal(
    resolveLocalBlockCommitBody(store.localCommit("m-1"), { body: "旧内容", entityVersion: 1 }),
    "语音新增内容",
  );

  // Stale token rollback cannot clear a newer commit.
  store.recordLocalCommit({ channelId: "ch-1", blockId: "m-1", body: "最新内容", entityVersion: 2, token: "tok-2" });
  store.clearLocalCommit("m-1", "tok-1");
  assert.equal(store.localCommit("m-1")?.body, "最新内容");

  // Matching server commit clears the overlay cleanly.
  store.committed({
    messageId: "m-1",
    channelId: "ch-1",
    body: "最新内容",
    entityVersion: 2,
    from: humanFrom,
    sentAt: "2026-12-07T12:01:00.000Z",
    sequence: 1,
  });
  assert.equal(store.localCommit("m-1"), undefined);

  // Strictly newer server entityVersion supersedes an unconfirmed local checkpoint.
  store.recordLocalCommit({ channelId: "ch-1", blockId: "m-2", body: "旧乐观文案", entityVersion: 2 });
  assert.equal(
    resolveLocalBlockCommitBody(store.localCommit("m-2"), { body: "他人更新文案", entityVersion: 3 }),
    undefined,
  );
  store.committed({
    messageId: "m-2",
    channelId: "ch-1",
    body: "他人更新文案",
    entityVersion: 3,
    from: humanFrom,
    sentAt: "2026-12-07T12:02:00.000Z",
    sequence: 2,
  });
  assert.equal(store.localCommit("m-2"), undefined);

  // Local commits recorded before WS focus (focusedChannelId === null) persist across matching focus
  // and only apply to their own channel.
  const { store: unfocusedStore } = createSyncStore();
  unfocusedStore.recordLocalCommit({ channelId: "ch-2", blockId: "m-9", body: "注意 #general", token: "tok-9" });
  assert.equal(unfocusedStore.localCommit("m-9")?.body, "注意 #general");
  assert.equal(
    resolveLocalBlockCommitBody(unfocusedStore.localCommit("m-9"), { channelId: "ch-other", body: "注意。" }),
    undefined,
  );
  assert.equal(
    resolveLocalBlockCommitBody(unfocusedStore.localCommit("m-9"), { channelId: "ch-2", body: "注意。" }),
    "注意 #general",
  );
  unfocusedStore.focus("ch-2");
  assert.equal(unfocusedStore.localCommit("m-9")?.body, "注意 #general");
  unfocusedStore.focus("ch-other");
  assert.equal(unfocusedStore.localCommit("m-9"), undefined);
});

test("resolveBlockStreamProjection and isStreaming track in-place streams and persisted handoffs unidirectionally", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");

  // 1. Existing block streaming in-place (`entityVersion >= 1, status: "streaming"`).
  store.receive(stateFrame("m-edit", 2, 1, "streaming", { body: "Live AI rewrite" }));
  drain();
  assert.equal(store.isStreaming("m-edit", 2), true);
  assert.equal(store.isStreaming("m-edit", 3), false);
  const streamingProj = resolveBlockStreamProjection(store.entry("m-edit"), { body: "Old v2", entityVersion: 2 });
  assert.equal(streamingProj.streaming, true);
  assert.equal(streamingProj.view?.text, "Live AI rewrite");
  assert.equal(streamingProj.persistedOverlayBody, undefined);
  assert.equal(streamingProj.authoritativeEntityVersion, 2);

  // 2. Stream closes to persisted `(3, 0)` before `channel_message_updated` reaches historyBook.
  store.receive(stateFrame("m-edit", 3, 0, "persisted", { body: "Final AI rewrite" }));
  drain();
  assert.equal(store.isStreaming("m-edit", 2), false);
  const persistedProj = resolveBlockStreamProjection(store.entry("m-edit"), { body: "Old v2", entityVersion: 2 });
  assert.equal(persistedProj.streaming, false);
  assert.equal(persistedProj.persistedOverlayBody, "Final AI rewrite");
  assert.equal(persistedProj.authoritativeEntityVersion, 3);

  // 3. Brand-new block persisted `(1, 0)` while provisional history row still has `body: ""`.
  store.receive(stateFrame("b-provisional", 0, 1, "streaming", { body: "Draft", from: agentFrom }));
  store.receive(stateFrame("b-provisional", 1, 0, "persisted", { body: "Committed reply" }));
  drain();
  assert.equal(store.isStreaming("b-provisional"), false);
  const handoffProj = resolveBlockStreamProjection(store.entry("b-provisional"), { body: "" });
  assert.equal(handoffProj.streaming, false);
  assert.equal(handoffProj.persistedOverlayBody, "Committed reply");
  assert.equal(handoffProj.authoritativeEntityVersion, 1);

  // 4. Aborted in-place rollback `(2, 2, "persisted")` clears streaming cleanly.
  store.receive(stateFrame("m-abort", 2, 1, "streaming", { body: "Partial" }));
  drain();
  assert.equal(store.isStreaming("m-abort", 2), true);
  store.receive(stateFrame("m-abort", 2, 2, "persisted", { body: "Old v2" }));
  drain();
  assert.equal(store.isStreaming("m-abort", 2), false);
});

test("first non-empty visible block state and terminal transitions flush synchronously while steady-state deltas coalesce", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");

  // Empty open shell stays scheduled (never burns the synchronous flush on blank text).
  store.receive(stateFrame("b-fast", 0, 1, "streaming", { body: "", from: agentFrom }));
  assert.equal(store.entry("b-fast"), undefined);

  // First visible text delta flushes synchronously at 0ms without waiting for rAF / 100ms iOS timer.
  store.receive(stateFrame("b-fast", 0, 2, "streaming", { baseLiveRev: 1, append: "第一行可见正文" }));
  assert.equal(store.entry("b-fast")?.body, "第一行可见正文");
  assert.equal(store.newBlocks().length, 1);

  // Steady-state delta after first visible text coalesces until scheduled flush.
  store.receive(stateFrame("b-fast", 0, 3, "streaming", { baseLiveRev: 2, append: " 续写" }));
  assert.equal(store.entry("b-fast")?.body, "第一行可见正文");
  drain();
  assert.equal(store.entry("b-fast")?.body, "第一行可见正文 续写");

  // Terminal persisted transition flushes synchronously at 0ms.
  store.receive(stateFrame("b-fast", 1, 0, "persisted", { body: "第一行可见正文 续写" }));
  assert.equal(store.entry("b-fast")?.status, "persisted");
});

test("redials and a partial replay preserve every writer, including queued text and in-place edits", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  store.receive(stateFrame("b-ai-1", 0, 1, "streaming", { body: "AI 1 writing", from: agentFrom, since: 1 }));
  store.receive(stateFrame("b-ai-2", 0, 1, "streaming", { body: "AI 2 writing", from: agentFrom, since: 2 }));
  drain();

  store.receive(stateFrame("in-place", 3, 1, "streaming", { body: "In progress" }));
  store.receive(stateFrame("in-place", 3, 2, "streaming", { baseLiveRev: 1, append: " before disconnect" }));
  // First WS drop suspends, then a failed redial triggers a second suspend() before focus("ch-1").
  store.suspend();
  store.suspend();
  store.suspend();

  // Reconnect focuses the same channel: retained streaming blocks MUST survive (never wiped by reset()).
  store.focus("ch-1");
  assert.equal(store.entry("b-ai-1")?.body, "AI 1 writing");
  assert.equal(store.entry("b-ai-2")?.body, "AI 2 writing");
  assert.equal(store.newBlocks().length, 2);

  // Only one writer gets a snapshot. The other misses an arbitrary span of frames.
  store.receive(stateFrame("b-ai-1", 0, 1, "streaming", { body: "AI 1 writing", from: agentFrom, since: 1 }));
  for (const rev of [3, 17, 1024]) {
    store.receive(stateFrame("b-ai-2", 0, rev, "streaming", { baseLiveRev: rev - 1, append: " gap" }));
  }
  drain();
  t.mock.timers.tick(3_600_000);
  assert.equal(store.entry("b-ai-1")?.body, "AI 1 writing");
  assert.equal(store.entry("b-ai-2")?.body, "AI 2 writing");
  assert.equal(store.entry("in-place")?.body, "In progress before disconnect");
  assert.deepEqual(store.newBlocks().map((row) => row.blockId), ["b-ai-1", "b-ai-2"]);
  store.receive(stateFrame("b-ai-2", 0, 1025, "streaming", { body: "AI 2 writing resumed" }));
  drain();
  assert.equal(store.entry("b-ai-2")?.body, "AI 2 writing resumed");
});

test("pre-stream history at same entityVersion does not clear awaitingHistorySync during active live stream, and versionless localCommit supersedes on server 3-way merge without lowering confirmed floor", () => {
  const { store, drain } = createSyncStore();
  store.focus("ch-1");
  // Active in-place stream on top of v2: (2, 1) -> (2, 2).
  store.receive(stateFrame("m-edit", 2, 1, "streaming", { body: "v3 drafting" }));
  store.receive(stateFrame("m-edit", 2, 2, "streaming", { baseLiveRev: 1, append: " more" }));
  drain();

  // Lagging history reconciliation still delivers v2 (pre-stream snapshot).
  store.reconcileHistory("ch-1", [{
    messageId: "m-edit",
    channelId: "ch-1",
    body: "v2 old",
    entityVersion: 2,
    from: agentFrom,
    sentAt: "2026-12-07T12:00:00.000Z",
  }]);
  assert.equal(store.entry("m-edit")?.awaitingHistorySync, true);
  assert.deepEqual(resolveBlockStreamView(store.entry("m-edit"), 2), {
    text: "v3 drafting more",
    streaming: true,
  });

  // Confirmed local commit at v5 must NOT have its version floor erased by a subsequent versionless recordLocalCommit.
  store.recordLocalCommit({
    channelId: "ch-1",
    blockId: "m-local",
    body: "confirmed v5",
    entityVersion: 5,
    token: "tok-5",
  });
  store.recordLocalCommit({
    channelId: "ch-1",
    blockId: "m-local",
    body: "optimistic v6",
    baseEntityVersion: 5,
    token: "tok-6",
  });
  // Stale v4 history must NOT supersede the confirmed v5 floor.
  store.reconcileHistory("ch-1", [{
    messageId: "m-local",
    channelId: "ch-1",
    body: "stale v4",
    entityVersion: 4,
    from: agentFrom,
    sentAt: "2026-12-07T12:00:00.000Z",
  }]);
  assert.equal(store.localCommit("m-local")?.body, "optimistic v6");
  // Server 3-way merge produces v6 (> baseEntityVersion 5) with merged body -> MUST supersede optimistic overlay.
  store.committed({
    messageId: "m-local",
    channelId: "ch-1",
    body: "server 3-way merged v6",
    entityVersion: 6,
    from: agentFrom,
    sentAt: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(store.localCommit("m-local"), undefined);
});
