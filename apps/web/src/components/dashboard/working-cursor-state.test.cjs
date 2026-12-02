const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  AUTO_FOLLOW_WORKING_CURSOR,
  activeAgentCursorsByBlock,
  applyWorkingPresenceRecord,
  createWorkingCursorStore,
  formatWorkingCursorAction,
  formatWorkingCursorBlockTag,
  formatWorkingCursorElapsed,
  isWorkingCursorWaitingOnViewer,
  NO_WORKING_CURSORS,
  partitionWorkingCursorsByViewport,
  pruneExpiredHumanWorkingPresence,
} = require("./working-cursor-state.ts");

test("AUTO_FOLLOW_WORKING_CURSOR defaults to false so viewport never jumps unrequested", () => {
  assert.equal(AUTO_FOLLOW_WORKING_CURSOR, false);
});

test("unknown future verbs are retained as active working and formatted gracefully", () => {
  const futureRecord = {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "msg-1",
    verb: "speaking",
    object: "语音答复",
    since: 1_000,
  };
  const next = applyWorkingPresenceRecord(NO_WORKING_CURSORS, futureRecord);
  assert.equal(next.records.size, 1);
  assert.equal(formatWorkingCursorAction(futureRecord), "在干活 · 语音答复");
});

test("waitingOn highlights only the specifically waited-on viewer", () => {
  const waitDaniel = {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "msg-2",
    verb: "waiting",
    object: "批准发布",
    waitingOn: { kind: "user", id: "user-daniel" },
    since: 2_000,
  };
  assert.equal(isWorkingCursorWaitingOnViewer(waitDaniel, "user-daniel"), true);
  assert.equal(isWorkingCursorWaitingOnViewer(waitDaniel, "user-alice"), false);
  assert.equal(formatWorkingCursorAction(waitDaniel, "user-daniel"), "在等你 · 批准发布");
  assert.equal(formatWorkingCursorAction(waitDaniel, "user-alice"), "在等他人 · 批准发布");

  const waitCi = {
    actor: { kind: "agent", id: "inst-2" },
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci" },
    since: 3_000,
  };
  assert.equal(isWorkingCursorWaitingOnViewer(waitCi, "user-daniel"), false);
  assert.equal(formatWorkingCursorAction(waitCi, "user-daniel"), "在等 CI");
});

test("TTL pruning expires stale human records but never expires agent records", () => {
  let state = applyWorkingPresenceRecord(NO_WORKING_CURSORS, {
    actor: { kind: "agent", id: "inst-1" },
    blockId: "msg-1",
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci" },
    since: 1_000,
  });
  state = applyWorkingPresenceRecord(state, {
    actor: { kind: "user", id: "user-1" },
    blockId: "msg-2",
    verb: "reading",
    since: 2_000,
  });
  // 20 minutes later: user expired, agent still present.
  const pruned = pruneExpiredHumanWorkingPresence(state, 1_201_000);
  assert.equal(pruned.records.size, 1);
  assert.equal(pruned.records.get("agent:inst-1")?.verb, "waiting");
});

test("partitionWorkingCursorsByViewport counts distinct off-viewport blocks above and below", () => {
  const records = [
    { actor: { kind: "agent", id: "a1" }, blockId: "b-top-1", verb: "editing", since: 1 },
    { actor: { kind: "agent", id: "a2" }, blockId: "b-top-1", verb: "tool", object: "Bash", since: 2 },
    { actor: { kind: "agent", id: "a3" }, blockId: "b-mid", verb: "writing", since: 3 },
    { actor: { kind: "agent", id: "a4" }, blockId: "b-bot", verb: "thinking", since: 4 },
    { actor: { kind: "agent", id: "a5" }, blockId: "b-tall", verb: "writing", since: 5 },
  ];
  const bounds = new Map([
    ["b-top-1", { top: 0, bottom: 80 }],
    ["b-mid", { top: 250, bottom: 350 }],
    ["b-bot", { top: 900, bottom: 960 }],
    ["b-tall", { top: 80, bottom: 480 }],
  ]);
  const part = partitionWorkingCursorsByViewport(records, bounds, 200, 600);
  assert.deepEqual(part.aboveBlockIds, ["b-top-1"]);
  assert.equal(part.above.length, 2);
  assert.equal(part.inView.length, 2);
  assert.deepEqual(part.belowBlockIds, ["b-bot"]);
  assert.deepEqual(part.topClippedBlockIds, ["b-tall"]);

  const byBlock = activeAgentCursorsByBlock(records);
  assert.equal(byBlock.get("b-top-1")?.length, 2);
});

test("working cursor store ingests working_presence snapshots and instance_live deltas without resetting stretch since", () => {
  let clock = 10_000;
  const store = createWorkingCursorStore({ now: () => clock });
  store.focus("channel-1");

  // Late-joiner snapshot arrives first.
  store.receive({
    type: "working_presence",
    channelId: "channel-1",
    record: {
      actor: { kind: "agent", id: "inst-1", name: "claude:7" },
      blockId: "old-msg-1",
      verb: "tool",
      object: "Read · foo.ts",
      since: 4_000,
    },
  });
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.since, 4_000);

  // Subsequent instance_live frame switches tool without explicit since: keeps stretch since 4_000.
  clock = 15_000;
  store.receiveLive({
    type: "instance_live",
    instanceId: "inst-1",
    channelId: "channel-1",
    seq: 2,
    segmentId: "seg-1",
    state: "tool",
    toolName: "Bash",
    toolDetail: "pnpm test",
    anchorMessageId: "old-msg-1",
  });
  const updated = store.recordFor({ kind: "agent", id: "inst-1" });
  assert.equal(updated?.since, 4_000);
  assert.equal(updated?.object, "Bash · pnpm test");
  assert.equal(formatWorkingCursorElapsed(updated.since, 79_000), "1m 15s");

  // Idle clears the record.
  store.receiveLive({
    type: "instance_live",
    instanceId: "inst-1",
    channelId: "channel-1",
    seq: 3,
    segmentId: "seg-1",
    state: "idle",
  });
  assert.equal(store.records().length, 0);
});

test("formatWorkingCursorBlockTag formats text-only top-right margin tags with viewer-waiting priority", () => {
  assert.equal(formatWorkingCursorBlockTag([], "user-a"), null);

  assert.deepEqual(
    formatWorkingCursorBlockTag([
      {
        actor: { kind: "agent", id: "inst-1", name: "@claude:7" },
        blockId: "b-1",
        verb: "editing",
        object: "Section 3",
        since: 1_000,
      },
    ], "user-a"),
    { text: "claude:7 正在改", waitingOnViewer: false },
  );

  // Waiting specifically on viewer takes priority over another agent editing the same block.
  assert.deepEqual(
    formatWorkingCursorBlockTag([
      {
        actor: { kind: "agent", id: "inst-1", name: "claude:7" },
        blockId: "b-1",
        verb: "editing",
        since: 2_000,
      },
      {
        actor: { kind: "agent", id: "inst-2", name: "antigravity:1" },
        blockId: "b-1",
        verb: "waiting",
        waitingOn: { kind: "user", id: "user-a" },
        since: 1_000,
      },
    ], "user-a"),
    { text: "antigravity:1 在等你 +1", waitingOnViewer: true },
  );
});
