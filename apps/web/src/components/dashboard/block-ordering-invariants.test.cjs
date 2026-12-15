const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  resolveBlockPlacementInMemory,
  resolveVisualInsertAnchorId,
} = require("@xmatrix/protocol");
const { createChannelBlockStreamStore, resolveBlockStreamView } = require("./channel-block-stream-store.ts");
const { editedHistoryMessage, mergeChannelHistory } = require("./channel-history.ts");
const { blockStreamNewMessages } = require("./live-reply-rows.ts");
const { remoteInsertDraftsByAnchor } = require("./live-block-draft-state.ts");
const { appendOutgoingTimelineItems, buildTimeline } = require("./workspace-shell-recovered.tsx");

const human = { kind: "user", label: "Daniel", userId: "u-1", email: "d@example.test", identityId: "user:u-1" };
const agentSender = {
  kind: "agent", identityId: "agent:ag", label: "antigravity", agentName: "antigravity",
  userId: "u-1", email: "", instanceId: "inst-1", instanceLabel: "antigravity:1",
  registration: { ownerUserId: "u-1", machineId: "m-1", harness: "agy" },
};
const instances = new Map([["inst-1", {
  id: "inst-1", channelId: "ch-1", channelInstanceId: "1", label: "antigravity:1", agentName: "antigravity",
  registration: agentSender.registration, status: "busy",
  connectedAt: "2026-12-02T00:00:00.000Z", lastSeenAt: "2026-12-02T00:00:00.000Z",
}]]);
const channel = {
  id: "ch-1", spaceId: "sp-1", name: "doc",
  presence: { channelId: "ch-1", humans: new Map(), instances },
};

function msg(messageId, sequence, extra = {}) {
  return {
    messageId,
    channelId: "ch-1",
    sequence,
    body: `body-${messageId}`,
    from: human,
    sentAt: new Date(Date.UTC(2026, 11, 2, 0, 0, sequence)).toISOString(),
    ...extra,
  };
}

function sampleSubtreeHistory(includeTailC = false) {
  const base = [
    msg("A", 1),
    msg("A1", 2, { position: "00000000000000000011", parentMessageId: "A" }),
    msg("B", 3),
  ];
  return includeTailC ? [...base, msg("C", 4)] : base;
}

test("Web invariant: block_stream_v1 new block and committed block keep identical document rank across tail, after:X, and under:X (including parent with children)", () => {
  const history = sampleSubtreeHistory(true);

  const cases = [
    {
      name: "tail reply with quote (attention != placement)",
      blockId: "r-tail",
      placement: { replyToMessageId: "A" },
      body: "Tail answer",
      commit: () => msg("r-tail", 5, { from: agentSender, replyToMessageId: "A" }),
    },
    {
      name: "explicit after:A (skips A1 subtree in both live and committed)",
      blockId: "r-after",
      placement: { afterMessageId: "A" },
      body: "Sibling after A",
      commit: () => {
        const p = resolveBlockPlacementInMemory(history, { kind: "insert", mode: "after", targetId: "A" });
        return msg("r-after", 5, { from: agentSender, position: p.syntheticPosition, afterMessageId: "A" });
      },
    },
    {
      name: "explicit under:A (appends after A1 under parent A in both live and committed)",
      blockId: "r-under",
      placement: { underMessageId: "A" },
      body: "Child under A",
      commit: () => {
        const p = resolveBlockPlacementInMemory(history, { kind: "insert", mode: "under", targetId: "A" });
        return msg("r-under", 5, { from: agentSender, position: p.syntheticPosition, parentMessageId: p.resolvedParentId });
      },
    },
    {
      name: "explicit after:A1 (inserts inside A subtree right after A1)",
      blockId: "r-after-child",
      placement: { afterMessageId: "A1" },
      body: "Next child",
      commit: () => {
        const p = resolveBlockPlacementInMemory(history, { kind: "insert", mode: "after", targetId: "A1" });
        return msg("r-after-child", 5, { from: agentSender, position: p.syntheticPosition, parentMessageId: p.resolvedParentId, afterMessageId: "A1" });
      },
    },
  ];

  for (const tc of cases) {
    const store = createChannelBlockStreamStore({ schedule: () => () => {}, now: () => 10_000 });
    store.focus("ch-1");
    store.receive({
      type: "channel_block_state",
      channelId: "ch-1",
      blockId: tc.blockId,
      entityVersion: 0,
      liveRev: 1,
      status: "streaming",
      body: tc.body,
      from: agentSender,
      placement: tc.placement,
    });
    store.flush();
    const liveRows = blockStreamNewMessages(store.newBlocks(), "ch-1", history, instances);
    const liveOrder = buildTimeline([...history, ...liveRows], channel, [channel]).map((item) => item.messageId);

    const committed = tc.commit();
    const committedOrder = buildTimeline(mergeChannelHistory("ch-1", history, [committed]), channel, [channel]).map((item) => item.messageId);
    assert.deepEqual(committedOrder, liveOrder, `rank mismatch on commit for: ${tc.name}`);
  }
});

test("Web invariant: Agent in-place block_stream_v1 edit streams inside existing block with zero extra row and hands off monotonically on commit", () => {
  const store = createChannelBlockStreamStore({ schedule: () => () => {}, now: () => 1_000 });
  store.focus("ch-1");
  store.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "A",
    entityVersion: 1,
    liveRev: 1,
    status: "streaming",
    body: "Revised ",
  });
  store.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "A",
    entityVersion: 1,
    liveRev: 2,
    baseLiveRev: 1,
    status: "streaming",
    append: "block A",
  });
  store.flush();

  // Never allocates a new row for an existing block (`entityVersion > 0`).
  assert.deepEqual(store.newBlocks(), []);
  assert.deepEqual(resolveBlockStreamView(store.entry("A"), 1), {
    text: "Revised block A",
    streaming: true,
  });

  // Authoritative commit `(2, 0)` supersedes `(1, 2)` and lets persisted message take over cleanly.
  store.committed({
    messageId: "A",
    channelId: "ch-1",
    body: "Revised block A",
    entityVersion: 2,
    from: agentSender,
    sentAt: "2026-12-02T00:00:05.000Z",
  });
  assert.equal(resolveBlockStreamView(store.entry("A"), 2), undefined);
});

test("Web invariant: inline insert editor, remote live insert drafts, pending outgoing row, and committed DB row all agree on exact slot across subtrees and keystrokes", () => {
  const history = sampleSubtreeHistory();
  const timeline = buildTimeline(history, channel, [channel]);

  // 1. Visual anchor for `after:A` must be `A1` (end of A's subtree), matching DB resolveBlockPlacement.
  assert.equal(resolveVisualInsertAnchorId(timeline, { afterBlockId: "A" }), "A1");
  assert.equal(resolveVisualInsertAnchorId(timeline, { underBlockId: "A" }), "A1");
  assert.equal(resolveVisualInsertAnchorId(timeline, { afterBlockId: "A1" }), "A1");

  // 2. Pending outgoing `after:A` lands right after A1 (index 2), matching committed DB position.
  const withPending = appendOutgoingTimelineItems(timeline, [{
    clientMessageId: "out-1", channelId: "ch-1", body: "New sibling", attachments: [],
    afterMessageId: "A", sentAt: "2026-12-02T00:05:00.000Z", status: "pending",
  }], "ch-1");
  assert.deepEqual(withPending.map((item) => item.messageId ?? item.clientMessageId), ["A", "A1", "out-1", "B"]);

  // 3. Remote insert drafts for `after:A` anchor at `A1` and keep stable order by `createdAt` even when `updatedAt` flips!
  const drafts = [
    {
      draftId: "d-first", mode: "insert", afterBlockId: "A", body: "First typing", caretOffset: 12,
      active: true, actor: { kind: "user", id: "u-2" }, createdAt: 1000, updatedAt: 5000, expiresAt: 20_000,
    },
    {
      draftId: "d-second", mode: "insert", afterBlockId: "A", body: "Second typing", caretOffset: 13,
      active: true, actor: { kind: "user", id: "u-3" }, createdAt: 2000, updatedAt: 3000, expiresAt: 20_000,
    },
  ];
  const grouped = remoteInsertDraftsByAnchor(drafts, "u-1", timeline);
  assert.equal(grouped.get("A"), undefined);
  assert.deepEqual(grouped.get("A1")?.map((d) => d.draftId), ["d-first", "d-second"]);
});

test("live moves and reverts replace the complete placement without needing a body edit", () => {
  const history = sampleSubtreeHistory();
  const original = { ...history[1], entityVersion: 1 };
  const movedAt = "2026-12-02T09:00:00.000Z";
  const moved = editedHistoryMessage([original], msg("A1", 2, {
    entityVersion: 2, movedAt, position: "0000000000000000003V", afterMessageId: "B",
  }));
  assert.ok(moved);
  const live = mergeChannelHistory("ch-1", history, [moved]);
  assert.deepEqual(live.map(m => m.messageId), ["A", "B", "A1"]);
  assert.equal(live[2].parentMessageId, undefined);
  assert.equal(live[2].editedAt, undefined);
  assert.equal(live[2].body, original.body);
  const stale = mergeChannelHistory("ch-1", live, [original]);
  assert.equal(stale[2].position, moved.position);
  assert.equal(stale[2].parentMessageId, undefined);

  const reverted = editedHistoryMessage(stale, { ...original, entityVersion: 3, movedAt });
  const restored = mergeChannelHistory("ch-1", stale, [reverted]);
  assert.equal(restored[1].parentMessageId, "A");
  assert.equal(restored[1].afterMessageId, undefined);
  assert.equal(editedHistoryMessage(restored, moved), undefined);
  const textEdit = editedHistoryMessage(restored, msg("A1", 2, {
    body: "Adjusted", editedAt: "2026-12-02T10:00:00.000Z", entityVersion: 4, movedAt,
  }));
  assert.equal(textEdit.position, original.position);
  assert.equal(textEdit.parentMessageId, "A");
  assert.equal(textEdit.body, "Adjusted");
});

test("Web invariant: in-place edit preserves original sentAt, position, parentMessageId, and document rank", () => {
  const history = sampleSubtreeHistory();
  const edited = editedHistoryMessage(history, {
    messageId: "A1",
    channelId: "ch-1",
    sequence: 2,
    body: "Updated A1",
    from: human,
    sentAt: "2026-12-02T09:00:00.000Z", // simulated buggy/stale timestamp
    editedAt: "2026-12-02T09:00:00.000Z",
  });
  assert.ok(edited);
  assert.equal(edited.sentAt, history[1].sentAt, "in-place edit must preserve original sentAt");
  assert.equal(edited.position, "00000000000000000011", "in-place edit must preserve position");
  assert.equal(edited.parentMessageId, "A", "in-place edit must preserve parentMessageId");

  const merged = mergeChannelHistory("ch-1", history, [edited]);
  assert.deepEqual(merged.map((m) => m.messageId), ["A", "A1", "B"]);
});
