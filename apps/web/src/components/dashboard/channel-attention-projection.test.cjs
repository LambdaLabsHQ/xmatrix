const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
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
  assert.equal(streaming.persistedWorkStartedAtByInstance.get("inst-1"), "2026-12-03T20:01:00.000Z");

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

test("Zero client-side parked resurrection: evicted/absent working_presence renders 0 cursors even if Agent authored earlier rows", () => {
  const rows = [
    makeRow("msg-1", { senderKind: "agent", senderInstanceId: "inst-1", author: "claude:1" }),
  ];
  const evicted = projectChannelAttention({
    foldedRows: rows,
    workingCursors: [],
    onlineInstances: [makeOnlineInstance("inst-1")],
    cursorDirectory: emptyDir,
    workingCursorColors: emptyColors,
    viewerUserId: "user-me",
  });
  assert.equal(countAgentPlacements(evicted, "inst-1"), 0);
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
