const test = require("node:test");
const assert = require("node:assert/strict");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  buildProofTermActorGroups,
  formatActorProofLine,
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
