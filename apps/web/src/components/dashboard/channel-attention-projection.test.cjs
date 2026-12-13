const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  filterTimelineForAttention,
  projectChannelAttention,
  resolveBlockCursorAssignment,
} = require("./channel-attention-projection.ts");

function makeRow(id, extra = {}) {
  return {
    id: `message:${id}`,
    messageId: id,
    author: "Daniel",
    body: `Body of ${id}`,
    sentAt: "2026-12-03T20:00:00.000Z",
    senderKind: "user",
    ...extra,
  };
}

function makeOnlineInstance(id, label = "claude:1") {
  return {
    id,
    channelId: "ch-1",
    channelInstanceId: label.split(":")[1] || "1",
    label,
    agentName: label.split(":")[0] || "claude",
    status: "busy",
    registration: { ownerUserId: "user-1", machineId: "m-1", harness: "claude" },
    connectedAt: "2026-12-03T19:00:00.000Z",
    lastSeenAt: "2026-12-03T20:00:00.000Z",
  };
}

const emptyDir = { names: new Map(), faces: new Map() };
const emptyColors = new Map();

function countAgentPlacements(projection, instanceId) {
  let count = 0;
  for (const list of projection.agentCursorsByBlock.values()) {
    for (const placed of list) {
      if (placed.instanceId === instanceId) count += 1;
    }
  }
  for (const placed of projection.tailAgentCursors) {
    if (placed.instanceId === instanceId) count += 1;
  }
  return count;
}

test("Single-cursor invariant: every Agent Instance maps to at most one block across active, streaming, work-row, and resting cases", () => {
  const rows = [
    makeRow("msg-1"),
    makeRow("work-1", {
      senderKind: "agent",
      senderInstanceId: "inst-1",
      author: "claude:1",
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          inProgress: true,
          startedAt: "2026-12-03T20:01:00.000Z",
          endedAt: "2026-12-03T20:01:30.000Z",
          steps: [],
        },
      },
    }),
    makeRow("reply-1", { senderKind: "agent", senderInstanceId: "inst-1", author: "claude:1", writing: true }),
  ];

  // 1. Streaming reply: single cursor sits on reply-1 only (work-1 is pure history).
  const streaming = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "reply-1", verb: "writing", since: 1_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(streaming, "inst-1"), 1);
  assert.equal(streaming.agentCursorsByBlock.get("reply-1")?.length, 1);
  assert.equal(streaming.agentCursorsByBlock.get("msg-1"), undefined);
  assert.equal(streaming.agentCursorsByBlock.get("work-1"), undefined);
  assert.equal(streaming.persistedWorkByInstance.get("inst-1")?.activity.startedAt, "2026-12-03T20:01:00.000Z");

  // 2. Agent moves back to msg-1 while reply-1 is still settling -> cursor moves cleanly, ZERO cursor left on reply-1.
  const moved = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "msg-1", verb: "tool", object: "Bash", since: 2_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(moved, "inst-1"), 1);
  assert.equal(moved.agentCursorsByBlock.get("msg-1")?.length, 1);
  assert.equal(moved.agentCursorsByBlock.get("reply-1"), undefined);

  // 3. Presence pointing at persisted work row remaps cleanly onto host prose block msg-1.
  const remappedWork = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "work-1", verb: "thinking", since: 3_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(remappedWork, "inst-1"), 1);
  assert.equal(remappedWork.agentCursorsByBlock.get("msg-1")?.length, 1);
  assert.equal(remappedWork.agentCursorsByBlock.get("work-1"), undefined);
});

test("Exact-1 Permanence: every live online Agent renders exactly 1 cursor from creation even before working_presence arrives (resting on authored/active/last block or empty tail), while stopped Agents render 0", () => {
  const rows = [
    makeRow("msg-1", { senderKind: "agent", senderInstanceId: "inst-1", author: "claude:1" }),
    makeRow("msg-2", { senderKind: "user", author: "Daniel" }),
  ];
  // Online Agent with no working_presence yet rests on its last authored block (msg-1).
  const idleOnline = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [],
    onlineInstances: [{ ...makeOnlineInstance("inst-1"), status: "idle" }],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(idleOnline, "inst-1"), 1);
  assert.equal(idleOnline.agentCursorsByBlock.get("msg-1")?.length, 1);
  assert.equal(idleOnline.agentCursorsByBlock.get("msg-1")?.[0]?.resting, true);

  // Freshly created online Agent with no authored rows yet falls back to the latest visible host block (msg-2).
  const freshOnline = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [],
    onlineInstances: [{ ...makeOnlineInstance("inst-new", "antigravity:1"), status: "online" }],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(freshOnline, "inst-new"), 1);
  assert.equal(freshOnline.agentCursorsByBlock.get("msg-2")?.length, 1);

  // Empty Channel with online idle Agent renders calmly in the tail attention slot.
  const emptyChannelIdle = projectChannelAttention({
    foldedRows: [],
    workingCursors: [],
    onlineInstances: [{ ...makeOnlineInstance("inst-empty", "antigravity:1"), status: "idle" }],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(emptyChannelIdle, "inst-empty"), 1);
  assert.equal(emptyChannelIdle.tailAgentCursors.length, 1);
  assert.equal(emptyChannelIdle.tailAgentCursors[0].resting, true);

  // Stopped/offline Agent (absent from onlineInstances when rosterKnown=true) renders strictly 0 cursors.
  const stopped = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [],
    onlineInstances: [],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(stopped, "inst-1"), 0);

  // Explicitly evicted Agent (cross-channel migration / unanchored idle eviction) renders 0 in old Channel.
  const crossChannelEvicted = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [],
    onlineInstances: [{ ...makeOnlineInstance("inst-1"), status: "idle" }],
    evictedAgentIds: new Set(["inst-1"]),
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(crossChannelEvicted, "inst-1"), 0);
});

test("Empty channel with unanchored active Agent renders in the single tail attention slot; resting idle cursor sits on its block", () => {
  const emptyChannel = projectChannelAttention({
    foldedRows: [],
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, verb: "thinking", since: 1_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(emptyChannel, "inst-1"), 1);
  assert.equal(emptyChannel.tailAgentCursors.length, 1);
  assert.equal(emptyChannel.tailAgentCursors[0].descriptor.label, "claude:1");

  const row = makeRow("msg-1");
  const resting = projectChannelAttention({
    foldedRows: [row],
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "msg-1", verb: "idle", since: 2_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  const assignment = resolveBlockCursorAssignment({
    row,
    agentCursors: resting.agentCursorsByBlock.get("msg-1"),
    humanRecords: [],
    viewerUserId: "user-me",
    workingCursorColors: emptyColors,
    cursorDirectory: emptyDir,
  });
  assert.equal(assignment.hasWorkingCursor, false);
  assert.equal(assignment.primaryWorkingCursor?.actorId, "inst-1");
  assert.equal(assignment.primaryWorkingCursor?.showCaret, false);
  assert.equal(assignment.primaryWorkingCursor?.verbText, "");
});

test("Folded children (githubSlip, autoFold PrLifecycleFoldRow, connectorCalls, connectorResults) and recalled rows keep active cursors placed on their rendered host block", () => {
  const slipChildOld = makeRow("gh-commit-1", { senderKind: "app", author: "GitHub" });
  const slipChildNew = makeRow("gh-branch-2", { senderKind: "app", author: "GitHub" });
  const githubSlipRow = {
    ...slipChildNew,
    id: "pull:message:gh-commit-1",
    folded: [slipChildOld, slipChildNew],
    githubSlip: [{ kind: "workflow_run", item: slipChildNew }],
  };
  const prItem1 = makeRow("pr-ev-1", { senderKind: "app", author: "GitHub" });
  const prItem2 = makeRow("pr-ev-2", { senderKind: "app", author: "GitHub" });
  const autoFoldRow = {
    ...prItem2,
    id: "fold-pr:owner/repo#42",
    folded: [prItem1, prItem2],
    autoFold: {
      kind: "pr_lifecycle",
      id: "fold-pr:owner/repo#42",
      collapsed: true,
      needsAttention: false,
      reviewState: "settled",
      pendingReview: false,
      ref: { repository: "owner/repo", number: 42, url: "https://github.com/owner/repo/pull/42" },
      status: "merged",
      statusLabel: "已合并",
      latestItem: prItem2,
      items: [prItem1, prItem2],
    },
  };
  const call1 = makeRow("call-1");
  const receipt2 = makeRow("receipt-2", { senderKind: "app", author: "Linear" });
  const call2 = makeRow("call-2", { connectorResults: [receipt2] });
  const connectorCallsRow = {
    ...call1,
    id: "connector-calls:message:call-1",
    folded: [call1, call2],
    connectorCalls: [call1, call2],
  };
  const recalledRow = makeRow("recalled-1", { recalledAt: "2026-12-03T20:05:00.000Z" });
  const rows = [githubSlipRow, autoFoldRow, connectorCallsRow, recalledRow];

  const projected = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-slip", name: "antigravity:4" }, blockId: "gh-commit-1", verb: "thinking", since: 1_000 },
      { actor: { kind: "agent", id: "inst-fold", name: "claude:1" }, blockId: "pr-ev-1", verb: "tool", object: "Bash", since: 2_000 },
      { actor: { kind: "agent", id: "inst-call", name: "codex:1" }, blockId: "receipt-2", verb: "thinking", since: 3_000 },
      { actor: { kind: "agent", id: "inst-rec", name: "cursor:1" }, blockId: "recalled-1", verb: "thinking", since: 4_000 },
    ],
    onlineInstances: [
      makeOnlineInstance("inst-slip", "antigravity:4"),
      makeOnlineInstance("inst-fold", "claude:1"),
      makeOnlineInstance("inst-call", "codex:1"),
      makeOnlineInstance("inst-rec", "cursor:1"),
    ],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });

  // 1. Earlier folded item inside githubSlip maps to the rendered githubSlip row's canonical key.
  assert.equal(countAgentPlacements(projected, "inst-slip"), 1);
  assert.equal(projected.agentCursorsByBlock.get("gh-branch-2")?.some((p) => p.instanceId === "inst-slip"), true);
  assert.equal(projected.effectiveWorkingCursors.find((r) => r.actor.id === "inst-slip")?.blockId, "gh-branch-2");

  // 2. Folded PR lifecycle item maps to the rendered PrLifecycleFoldRow.
  assert.equal(countAgentPlacements(projected, "inst-fold"), 1);
  assert.equal(projected.agentCursorsByBlock.get("pr-ev-2")?.some((p) => p.instanceId === "inst-fold"), true);
  assert.equal(projected.effectiveWorkingCursors.find((r) => r.actor.id === "inst-fold")?.blockId, "pr-ev-2");

  // 3. Nested connector receipt inside ConnectorCallsFoldRow maps to the fold row.
  assert.equal(countAgentPlacements(projected, "inst-call"), 1);
  assert.equal(projected.agentCursorsByBlock.get("call-1")?.some((p) => p.instanceId === "inst-call"), true);

  // 4. Recalled row remaps to the preceding renderable host block (call-1) instead of vanishing.
  assert.equal(countAgentPlacements(projected, "inst-rec"), 1);
  assert.equal(projected.agentCursorsByBlock.get("call-1")?.some((p) => p.instanceId === "inst-rec"), true);
});

test("Missing blockId falls back to latest host block when all history is loaded, but stays raw when older history is unloaded", () => {
  const rows = [makeRow("msg-latest")];
  const cursor = { actor: { kind: "agent", id: "inst-1", name: "antigravity:4" }, blockId: "older-or-filtered", verb: "thinking", since: 1_000 };
  const projectWithOlderFlag = (hasOlderMessages) => projectChannelAttention({
    foldedRows: rows,
    workingCursors: [cursor],
    onlineInstances: [makeOnlineInstance("inst-1", "antigravity:4")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
    hasOlderMessages,
  });

  const allLoaded = projectWithOlderFlag(false);
  assert.equal(countAgentPlacements(allLoaded, "inst-1"), 1);
  assert.equal(allLoaded.agentCursorsByBlock.get("msg-latest")?.length, 1);
  assert.equal(allLoaded.effectiveWorkingCursors[0]?.blockId, "msg-latest");

  const hasOlder = projectWithOlderFlag(true);
  assert.equal(countAgentPlacements(hasOlder, "inst-1"), 0);
  assert.equal(hasOlder.effectiveWorkingCursors[0]?.blockId, "older-or-filtered");
});

test("Attached in-progress work trace on a host block feeds live cursor metadata and hides from proof bar while online", () => {
  const liveTrace = makeRow("work-live-1", {
    senderKind: "agent",
    senderInstanceId: "inst-1",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        inProgress: true,
        startedAt: "2026-12-05T18:00:00.000Z",
        endedAt: "2026-12-05T18:00:15.000Z",
        steps: [{ tool: "Read", detail: "a.ts", at: "2026-12-05T18:00:05.000Z" }],
      },
    },
  });
  const doneTrace = makeRow("work-done-1", {
    senderKind: "agent",
    senderInstanceId: "inst-1",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-05T17:58:00.000Z",
        endedAt: "2026-12-05T17:59:00.000Z",
        steps: [{ tool: "Bash", detail: "pnpm test", at: "2026-12-05T17:58:30.000Z" }],
      },
    },
  });
  const host = makeRow("host-1", { attachedWorkTraces: [doneTrace, liveTrace] });
  const projected = projectChannelAttention({
    foldedRows: [host],
    workingCursors: [{ actor: { kind: "agent", id: "inst-1", name: "antigravity:4" }, blockId: "work-live-1", verb: "tool", since: 1_000 }],
    onlineInstances: [makeOnlineInstance("inst-1", "antigravity:4")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });

  assert.equal(projected.persistedWorkByInstance.get("inst-1")?.activity.startedAt, "2026-12-05T18:00:00.000Z");
  assert.equal(projected.persistedWorkByInstance.get("inst-1")?.messageId, "work-live-1");
  assert.equal(projected.agentCursorsByBlock.get("host-1")?.some((p) => p.instanceId === "inst-1"), true);
  assert.deepEqual(projected.visibleRows[0].attachedWorkTraces.map((t) => t.messageId), ["work-done-1"]);
});

test("Loaded filtered/hosted blocks (inline comments, recalled rows) map to visible host blocks even when hasOlderMessages is true", () => {
  const rows = [makeRow("msg-target"), makeRow("msg-latest")];
  const projected = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-comment", name: "antigravity:2" }, blockId: "comment-1", verb: "thinking", since: 1_000 },
      { actor: { kind: "agent", id: "inst-recalled", name: "codex:1" }, blockId: "recalled-loaded", verb: "thinking", since: 2_000 },
      { actor: { kind: "agent", id: "inst-unloaded", name: "claude:1" }, blockId: "unloaded-older", verb: "thinking", since: 3_000 },
    ],
    onlineInstances: [
      makeOnlineInstance("inst-comment", "antigravity:2"),
      makeOnlineInstance("inst-recalled", "codex:1"),
      makeOnlineInstance("inst-unloaded", "claude:1"),
    ],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
    hasOlderMessages: true,
    blockAliases: new Map([["comment-1", "msg-target"]]),
    loadedMessageIds: new Set(["msg-target", "msg-latest", "comment-1", "recalled-loaded"]),
  });

  // Hosted inline comment maps cleanly to its target host block.
  assert.equal(projected.agentCursorsByBlock.get("msg-target")?.some((p) => p.instanceId === "inst-comment"), true);
  assert.equal(projected.effectiveWorkingCursors.find((r) => r.actor.id === "inst-comment")?.blockId, "msg-target");

  // Loaded-but-filtered block (e.g. recalled/recovered failure) anchors to a visible host block rather than ghosting as unloaded history.
  assert.equal(projected.agentCursorsByBlock.get("msg-latest")?.some((p) => p.instanceId === "inst-recalled"), true);
  assert.equal(projected.effectiveWorkingCursors.find((r) => r.actor.id === "inst-recalled")?.blockId, "msg-latest");

  // Truly unloaded older history block stays raw so offscreen jump can page older history.
  assert.equal(countAgentPlacements(projected, "inst-unloaded"), 0);
  assert.equal(projected.effectiveWorkingCursors.find((r) => r.actor.id === "inst-unloaded")?.blockId, "unloaded-older");
});

test("Ledger evaluation traces enforce cursor-only exclusivity while running, bind deterministically by subjectBlockId when settled, and isolate no-op traces", () => {
  const hostA = makeRow("block-13");
  const hostB = makeRow("block-32");

  const runningTrace = {
    spaceId: "sp-1",
    channelId: "ch-1",
    evaluationId: "eval-running",
    subjectBlockId: "block-13",
    actorInstanceId: "inst-1",
    actorName: "antigravity:1",
    status: "running",
    turns: [{
      turnId: "turn-live",
      startedAt: "2026-12-06T10:00:00Z",
      endedAt: "2026-12-06T10:00:12Z",
      durationMs: 12_000,
      steps: [{ tool: "Bash", detail: "pnpm test", at: "2026-12-06T10:00:05Z" }],
      inProgress: true,
    }],
    totalDurationMs: 12_000,
    actionCount: 1,
    addedLines: 0,
    removedLines: 0,
    createdAt: "2026-12-06T10:00:00Z",
    updatedAt: "2026-12-06T10:00:12Z",
  };
  const settledTrace = {
    ...runningTrace,
    evaluationId: "eval-settled",
    status: "settled",
    turns: [{
      ...runningTrace.turns[0],
      turnId: "turn-done",
      inProgress: undefined,
    }],
  };
  const noopTrace = {
    ...settledTrace,
    evaluationId: "eval-noop",
    subjectBlockId: null,
  };

  const projected = projectChannelAttention({
    foldedRows: [hostA, hostB],
    workingCursors: [{
      actor: { kind: "agent", id: "inst-1", name: "antigravity:1" },
      verb: "tool",
      blockId: "block-13",
      since: "2026-12-06T10:00:00Z",
    }],
    onlineInstances: [makeOnlineInstance("inst-1", "antigravity:1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    evaluationTraces: [runningTrace, settledTrace, noopTrace],
  });

  // Running ledger trace feeds live cursor popover metadata and stays cursor_only (not duplicated onto block badge).
  assert.equal(projected.persistedWorkByInstance.get("inst-1")?.activity.startedAt, "2026-12-06T10:00:00Z");
  assert.equal(projected.persistedWorkByInstance.get("inst-1")?.activity.steps.length, 1);

  // Only settled trace anchored to block-13 attaches to block-13; running & no-op traces never pollute blocks.
  assert.deepEqual(
    projected.visibleRows[0].ledgerEvaluationTraces?.map((t) => t.evaluationId),
    ["eval-settled"],
  );
  assert.equal(projected.visibleRows[1].ledgerEvaluationTraces, undefined);
});

test("Unanchored legacy work traces stay excluded from document rows while online Agent reading/resting cursors anchor cleanly onto visible host blocks instead of vanishing", () => {
  const prose = makeRow("block-1");
  const makeSettledWork = (id) => makeRow(id, {
    senderKind: "agent",
    senderInstanceId: "inst-1",
    author: "antigravity:3",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-06T20:00:00.000Z",
        endedAt: "2026-12-06T20:01:00.000Z",
        steps: [{ tool: "Bash", detail: "git status", at: "2026-12-06T20:00:10.000Z" }],
      },
    },
  });
  const unanchoredSingle = makeSettledWork("work-standalone");
  const w1 = makeSettledWork("work-fold-1");
  const w2 = makeSettledWork("work-fold-2");
  const unanchoredFolded = {
    ...w2,
    id: "work-fold:message:work-fold-1",
    folded: [w1, w2],
    foldedWorkTraces: [w1, w2],
  };

  const projected = projectChannelAttention({
    foldedRows: [prose, unanchoredSingle, unanchoredFolded],
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "antigravity:3" }, verb: "reading", since: 1_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1", "antigravity:3")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });

  // Zero unanchored legacy work rows remain in visibleRows (instance_popover_only -> never in document body/tail).
  assert.deepEqual(projected.visibleRows.map((row) => row.messageId), ["block-1"]);
  // Online Agent cursor stays visible on block-1 rather than disappearing.
  assert.equal(countAgentPlacements(projected, "inst-1"), 1);
  assert.equal(projected.agentCursorsByBlock.get("block-1")?.length, 1);

  // Resting idle cursor pointing at a filtered/recalled block also falls back to visible host block-1.
  const restingOnFiltered = projectChannelAttention({
    foldedRows: [prose],
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "antigravity:3" }, blockId: "recalled-row", verb: "idle", since: 2_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1", "antigravity:3")],
    loadedMessageIds: new Set(["block-1", "recalled-row"]),
    hasOlderMessages: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(restingOnFiltered, "inst-1"), 1);
  assert.equal(restingOnFiltered.agentCursorsByBlock.get("block-1")?.length, 1);
  assert.equal(restingOnFiltered.agentCursorsByBlock.get("block-1")?.[0]?.resting, true);
});

test("Closing the last collaborator (rosterKnown=true, onlineInstances=[]) drops active and resting Agent cursors while preserving remote Humans", () => {
  const prose = makeRow("block-1");
  const workingCursors = [
    { actor: { kind: "agent", id: "inst-closed", name: "claude:1" }, blockId: "block-1", verb: "idle", since: 1_000 },
    { actor: { kind: "agent", id: "inst-closed-2", name: "codex:2" }, blockId: "block-1", verb: "thinking", since: 1_500 },
    { actor: { kind: "user", id: "user-other", name: "Alice" }, blockId: "block-1", verb: "reading", since: 2_000 },
  ];

  // Authoritative empty roster after closing the last Agent collaborator: ZERO Agent cursors remain.
  const closedAll = projectChannelAttention({
    foldedRows: [prose],
    workingCursors,
    onlineInstances: [],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(closedAll, "inst-closed"), 0);
  assert.equal(countAgentPlacements(closedAll, "inst-closed-2"), 0);
  assert.deepEqual(
    closedAll.effectiveWorkingCursors.map((r) => `${r.actor.kind}:${r.actor.id}`),
    ["user:user-other"],
  );

  // Unhydrated channel before presence loads (rosterKnown=false): early authoritative cursors still show.
  const coldLoad = projectChannelAttention({
    foldedRows: [prose],
    workingCursors,
    onlineInstances: [],
    rosterKnown: false,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(coldLoad, "inst-closed"), 1);
  assert.equal(countAgentPlacements(coldLoad, "inst-closed-2"), 1);
});

test("Hosted inline comment cursors place Humans and Agents inside the comment thread without duplicating onto the parent prose block", () => {
  const prose = makeRow("msg-host", { body: "Voice assistant should stay global." });
  const commentRoot = makeRow("comment-1", {
    body: "```comment\ntarget: msg-host\nquote: stay global\n```\nNeeds global context",
    parentMessageId: "msg-host",
  });
  const commentReply = makeRow("reply-1", {
    senderKind: "agent",
    senderInstanceId: "inst-1",
    author: "claude:1",
    body: "Agreed, updating spec.",
    parentMessageId: "comment-1",
    writing: true,
  });
  const hostedThread = {
    id: "comment-1",
    targetMessageId: "msg-host",
    root: commentRoot,
    replies: [commentReply],
  };
  const hostedIds = new Set(["comment-1", commentRoot.id, "reply-1", commentReply.id]);
  const filtered = filterTimelineForAttention({
    timeline: [prose, commentRoot, commentReply],
    hostedThreads: [hostedThread],
    hostedMessageIds: hostedIds,
    isFilteredOut: (item) => hostedIds.has(item.messageId || item.id),
  });
  assert.equal(filtered.visibleTimeline.length, 1);
  assert.equal(filtered.commentTargetsByBlockId.get("comment-1")?.threadId, "comment-1");
  assert.equal(filtered.commentTargetsByBlockId.get("reply-1")?.entryId, "reply-1");

  const projected = projectChannelAttention({
    foldedRows: filtered.visibleTimeline,
    workingCursors: [
      { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "reply-1", verb: "writing", since: 1_000 },
      { actor: { kind: "user", id: "user-alice", name: "Alice" }, blockId: "comment-1", verb: "reading", object: "评论", since: 2_000 },
      { actor: { kind: "user", id: "user-bob", name: "Bob" }, blockId: "msg-host", verb: "reading", since: 3_000 },
    ],
    onlineInstances: [makeOnlineInstance("inst-1", "claude:1")],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
    blockAliases: filtered.blockAliases,
    commentTargetsByBlockId: filtered.commentTargetsByBlockId,
    loadedMessageIds: filtered.loadedMessageIds,
  });

  // Agent writing reply-1 and Alice reading comment-1 both land inside comment-1, never on msg-host.
  assert.equal(projected.agentCursorsByBlock.get("msg-host"), undefined);
  assert.equal(projected.commentPlacedUserIds.has("user-alice"), true);
  assert.equal(projected.commentPlacedUserIds.has("user-bob"), false);

  const threadCursors = projected.commentCursorsByThread.get("comment-1") ?? [];
  assert.equal(threadCursors.length, 2);
  const agentCursor = threadCursors.find((c) => c.actorKind === "agent");
  const humanCursor = threadCursors.find((c) => c.actorKind === "user");
  assert.equal(agentCursor?.entryId, "reply-1");
  assert.equal(agentCursor?.descriptor.verbText, "正在写");
  assert.equal(agentCursor?.descriptor.showCaret, true);
  assert.equal(humanCursor?.entryId, undefined);
  assert.equal(humanCursor?.descriptor.verbText, "在看");
  assert.equal(humanCursor?.descriptor.showCaret, false);

  // Offscreen effectiveWorkingCursors retains the original comment object ("评论") for edge pills.
  const aliceEffective = projected.effectiveWorkingCursors.find((r) => r.actor.id === "user-alice");
  assert.equal(aliceEffective?.blockId, "comment-1");
  assert.equal(aliceEffective?.object, "评论");

  // Remote Human reading a prose block gets the same readingRecord focus as an Agent.
  const proseAssignment = resolveBlockCursorAssignment({
    row: prose,
    agentCursors: projected.agentCursorsByBlock.get("msg-host"),
    humanRecords: [
      { actor: { kind: "user", id: "user-bob", name: "Bob" }, blockId: "msg-host", verb: "reading", since: 3_000 },
    ],
    viewerUserId: "user-me",
    workingCursorColors: emptyColors,
    cursorDirectory: emptyDir,
  });
  assert.equal(proseAssignment.readingRecord?.actor.id, "user-bob");
  assert.equal(proseAssignment.primaryWorkingCursor?.verbText, "在看");
});

test("projectChannelAttention routes editing targetPageId cursors into liveMemoryCursors while keeping reading cursors on the Flow host block", () => {
  const prose = { id: "msg-host", messageId: "msg-host", body: "Working on docs" };
  const projected = projectChannelAttention({
    foldedRows: [prose],
    workingCursors: [
      {
        actor: { kind: "agent", id: "inst-1", name: "antigravity:1" },
        targetPageId: "page-arch",
        blockId: "sec-cursor",
        verb: "editing",
        since: 1_000,
      },
      {
        actor: { kind: "agent", id: "inst-2", name: "codex:1" },
        targetPageId: "page-notes",
        blockId: "sec-notes",
        verb: "reading",
        since: 1_100,
      },
    ],
    onlineInstances: [
      { id: "inst-1", agentName: "antigravity", channelInstanceId: "1", status: "busy" },
      { id: "inst-2", agentName: "codex", channelInstanceId: "1", status: "busy" },
    ],
    rosterKnown: true,
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
    hasOlderMessages: true,
  });

  // Editing cursor routes to liveMemoryCursors without duplicating onto Channel prose.
  assert.equal(projected.liveMemoryCursors.length, 1);
  assert.equal(projected.liveMemoryCursors[0].pageId, "page-arch");
  assert.equal(projected.liveMemoryCursors[0].blockId, "sec-cursor");
  assert.equal(projected.liveMemoryCursors[0].descriptor.verbText, "正在改");

  // Reading cursor stays a lightweight Flow cursor pill on the host block (never pops a temporary Memory read window).
  const hostCursors = projected.agentCursorsByBlock.get("msg-host") ?? [];
  assert.deepEqual(hostCursors.map((c) => c.instanceId), ["inst-2"]);
  assert.equal(projected.tailAgentCursors.length, 0);
});

test("projectChannelAttention keeps the newest running trace in DESC order and ignores zombie running traces superseded by newer settled traces", () => {
  const host = makeRow("block-1");
  const makeTrace = (evaluationId, status, startedAt, updatedAt, inProgress) => ({
    spaceId: "sp-1",
    channelId: "ch-1",
    evaluationId,
    subjectBlockId: "block-1",
    actorInstanceId: "inst-3",
    actorName: "antigravity:3",
    status,
    turns: [{
      turnId: `turn-${evaluationId}`,
      startedAt,
      endedAt: updatedAt,
      durationMs: 10_000,
      steps: [{ tool: "Bash", detail: "echo ok", at: startedAt }],
      ...(inProgress ? { inProgress: true } : {}),
    }],
    totalDurationMs: 10_000,
    actionCount: 1,
    addedLines: 0,
    removedLines: 0,
    createdAt: startedAt,
    updatedAt,
  });

  const projectInst3 = (foldedRows, evaluationTraces) => projectChannelAttention({
    foldedRows,
    workingCursors: [{ actor: { kind: "agent", id: "inst-3", name: "antigravity:3" }, verb: "thinking", blockId: "block-1", since: 1_000 }],
    onlineInstances: [makeOnlineInstance("inst-3", "antigravity:3")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    ...(evaluationTraces ? { evaluationTraces } : {}),
  });

  // Case 1: DESC-ordered [newerRunning, olderZombieRunning] must pick newerRunning, not let older overwrite it.
  const newerRunning = makeTrace("eval-new", "running", "2026-12-10T13:11:43Z", "2026-12-10T13:12:00Z", true);
  const olderZombieRunning = makeTrace("eval-zombie", "running", "2026-12-09T21:18:00Z", "2026-12-09T21:18:30Z", true);
  const projectedDesc = projectInst3([host], [newerRunning, olderZombieRunning]);
  assert.equal(projectedDesc.persistedWorkByInstance.get("inst-3")?.activity.startedAt, "2026-12-10T13:11:43Z");
  assert.equal(projectedDesc.persistedWorkByInstance.get("inst-3")?.messageId, "eval-new");

  // Case 2: A strictly newer settled trace supersedes an older zombie running trace completely.
  const newerSettled = makeTrace("eval-settled", "settled", "2026-12-10T12:38:02Z", "2026-12-10T12:44:54Z", false);
  const projectedSuperseded = projectInst3([host], [newerSettled, olderZombieRunning]);
  assert.equal(projectedSuperseded.persistedWorkByInstance.get("inst-3"), undefined);

  // Case 3: A legacy inProgress work row followed by a finalized legacy work row is cleared.
  const legacyInProgress = makeRow("work-old", {
    senderKind: "agent",
    senderInstanceId: "inst-3",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-09T21:18:00Z",
        endedAt: "2026-12-09T21:18:30Z",
        steps: [{ tool: "Read", at: "2026-12-09T21:18:10Z" }],
        inProgress: true,
      },
    },
  });
  const legacyFinalized = makeRow("work-done", {
    senderKind: "agent",
    senderInstanceId: "inst-3",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt: "2026-12-10T12:00:00Z",
        endedAt: "2026-12-10T12:01:00Z",
        steps: [{ tool: "Read", at: "2026-12-10T12:00:10Z" }],
      },
    },
  });
  const projectedLegacy = projectInst3([host, legacyInProgress, legacyFinalized]);
  assert.equal(projectedLegacy.persistedWorkByInstance.get("inst-3"), undefined);
});

test("cold-start Exact-1 fallback prefers later authored block over earlier activeMessageId trigger, and advances on newer trigger", () => {
  const prompt1 = makeRow("m-1", { senderKind: "user", author: "Daniel" });
  const reply2 = makeRow("m-2", { senderKind: "agent", senderInstanceId: "inst-1", author: "antigravity:1" });
  const followup3 = makeRow("m-3", { senderKind: "user", author: "Daniel" });

  // Case 1: Agent authored m-2 after triggering prompt m-1 (runtimeState.activeMessageId = m-1).
  const instOnReply = {
    ...makeOnlineInstance("inst-1", "antigravity:1"),
    status: "busy",
    runtimeState: { status: "running", activeMessageId: "m-1" },
  };
  const proj1 = projectChannelAttention({
    foldedRows: [prompt1, reply2],
    workingCursors: [],
    onlineInstances: [instOnReply],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
  });
  assert.equal(proj1.agentCursorsByBlock.get("m-1"), undefined);
  assert.equal(proj1.agentCursorsByBlock.get("m-2")?.length, 1);

  // Case 2: New follow-up prompt m-3 arrives after m-2 (activeMessageId = m-3 > m-2).
  const instOnFollowup = {
    ...makeOnlineInstance("inst-1", "antigravity:1"),
    status: "busy",
    runtimeState: { status: "running", activeMessageId: "m-3" },
  };
  const proj2 = projectChannelAttention({
    foldedRows: [prompt1, reply2, followup3],
    workingCursors: [],
    onlineInstances: [instOnFollowup],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
  });
  assert.equal(proj2.agentCursorsByBlock.get("m-2"), undefined);
  assert.equal(proj2.agentCursorsByBlock.get("m-3")?.length, 1);
});
