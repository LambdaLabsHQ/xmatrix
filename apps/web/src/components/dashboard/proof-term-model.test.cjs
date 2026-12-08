const test = require("node:test");
const assert = require("node:assert/strict");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  buildProofTermActorGroups,
  formatActorProofLine,
  mergeEvaluationTraceRecord,
  summarizeProofTermGroups,
} = require("./proof-term-model.ts");

function workTrace(author, instanceId, startedAt, endedAt, steps) {
  return {
    id: `${instanceId}:${startedAt}`,
    messageId: `${instanceId}:${startedAt}`,
    author,
    senderKind: "agent",
    senderId: author,
    senderInstanceId: instanceId,
    body: "Worked",
    sentAt: startedAt,
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        startedAt,
        endedAt,
        steps,
      },
    },
  };
}

test("per-actor Monoid bucketing keeps concurrent Agents isolated and folds turns associatively", () => {
  const a1 = workTrace("antigravity:1", "inst-1", "2026-12-06T10:00:00Z", "2026-12-06T10:01:06Z", [
    { tool: "Read", detail: "a.ts", at: "2026-12-06T10:00:10Z" },
    { tool: "Edit", detail: "a.ts", diff: "+line1\n+line2\n-old1", at: "2026-12-06T10:00:30Z" },
  ]);
  const a2 = workTrace("antigravity:1", "inst-1", "2026-12-06T10:02:00Z", "2026-12-06T10:02:13Z", [
    { tool: "Bash", detail: "test", at: "2026-12-06T10:02:05Z" },
  ]);
  const b1 = workTrace("codex:2", "inst-2", "2026-12-06T10:01:30Z", "2026-12-06T10:01:48Z", [
    { tool: "Read", detail: "b.ts", at: "2026-12-06T10:01:35Z" },
  ]);

  const groups = buildProofTermActorGroups([a1, b1, a2]);
  assert.equal(groups.length, 2, "distinct agent instances stay in separate proof buckets");

  const ag = groups.find((g) => g.actorInstanceId === "inst-1");
  const cx = groups.find((g) => g.actorInstanceId === "inst-2");
  assert.ok(ag && cx);
  assert.equal(ag.metrics.turnCount, 2);
  assert.equal(ag.metrics.durationMs, 79_000);
  assert.equal(ag.metrics.actionCount, 3);
  assert.equal(ag.metrics.addedLines, 2);
  assert.equal(ag.metrics.removedLines, 1);
  assert.equal(formatActorProofLine(ag), "2 turns · 1m 19s · 3 actions");

  assert.equal(cx.metrics.turnCount, 1);
  assert.equal(cx.metrics.durationMs, 18_000);
  assert.equal(cx.metrics.actionCount, 1);
  assert.equal(formatActorProofLine(cx), "18s · 1 action");

  const summary = summarizeProofTermGroups(groups);
  assert.ok(summary);
  assert.equal(summary.totalTurns, 3);
  assert.equal(summary.totalActions, 4);
  assert.equal(summary.compactLabel, "1m 37s · 4");
  assert.match(summary.fullLabel, /antigravity:1 \(2 turns · 1m 19s · 3 actions\)/);
  assert.match(summary.fullLabel, /codex:2 \(18s · 1 action\)/);
});

test("mergeEvaluationTraceRecord upserts live ledger records and deduplicates against legacy work rows by turnId", () => {
  const ledgerV1 = {
    spaceId: "sp-1",
    channelId: "ch-1",
    evaluationId: "eval-13",
    subjectBlockId: "block-13",
    actorInstanceId: "inst-1",
    actorName: "antigravity:1",
    status: "running",
    turns: [
      {
        turnId: "turn-1",
        startedAt: "2026-12-06T10:00:00Z",
        endedAt: "2026-12-06T10:00:30Z",
        durationMs: 30_000,
        steps: [{ tool: "Read", detail: "a.ts", at: "2026-12-06T10:00:10Z" }],
        inProgress: true,
      },
    ],
    totalDurationMs: 30_000,
    actionCount: 1,
    addedLines: 0,
    removedLines: 0,
    createdAt: "2026-12-06T10:00:00Z",
    updatedAt: "2026-12-06T10:00:30Z",
  };
  const ledgerV2 = {
    ...ledgerV1,
    status: "settled",
    turns: [
      { ...ledgerV1.turns[0], endedAt: "2026-12-06T10:01:00Z", durationMs: 60_000, inProgress: undefined },
      {
        turnId: "turn-2",
        startedAt: "2026-12-06T10:02:00Z",
        endedAt: "2026-12-06T10:02:15Z",
        durationMs: 15_000,
        steps: [{ tool: "Bash", detail: "test", at: "2026-12-06T10:02:05Z" }],
      },
    ],
    totalDurationMs: 75_000,
    actionCount: 2,
    updatedAt: "2026-12-06T10:02:15Z",
  };

  let list = mergeEvaluationTraceRecord(undefined, ledgerV1);
  assert.equal(list.length, 1);
  list = mergeEvaluationTraceRecord(list, ledgerV2);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, "settled");
  assert.equal(list[0].turns.length, 2);

  // Deduplicates when a legacy message row carries the same turnId.
  const duplicateLegacy = {
    ...workTrace("antigravity:1", "inst-1", "2026-12-06T10:00:00Z", "2026-12-06T10:01:00Z", [
      { tool: "Read", detail: "a.ts", at: "2026-12-06T10:00:10Z" },
    ]),
    id: "turn-1",
    messageId: "turn-1",
  };
  const groups = buildProofTermActorGroups([duplicateLegacy], undefined, list);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].metrics.turnCount, 2, "turn-1 is not double-counted");
  assert.equal(groups[0].metrics.durationMs, 75_000);
});
