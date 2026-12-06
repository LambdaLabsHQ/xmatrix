import assert from "node:assert/strict";
import test from "node:test";
import { foldBlockEvaluationTraceTurns } from "@xmatrix/protocol";
import { mergeEvaluationTraceTurns } from "../dist/block-evaluation-trace-control.js";

function makeTurn(turnId, startedAt, endedAt, steps, inProgress) {
  const start = Date.parse(startedAt);
  const end = Date.parse(endedAt);
  return {
    turnId,
    startedAt,
    endedAt,
    durationMs: Math.max(0, end - start),
    steps,
    ...(inProgress ? { inProgress: true } : {}),
  };
}

test("mergeEvaluationTraceTurns folds multi-turn evaluations associatively and never regresses checkpoints", () => {
  const fullSteps = [
    { tool: "Read", detail: "a.ts", at: "2026-12-06T10:00:05Z" },
    { tool: "Edit", detail: "a.ts", diff: "+a\n+b\n-c", at: "2026-12-06T10:00:15Z" },
  ];
  const t1Progress = makeTurn("turn-1", "2026-12-06T10:00:00Z", "2026-12-06T10:00:20Z", fullSteps, true);
  const t1Regressed = makeTurn("turn-1", "2026-12-06T10:00:00Z", "2026-12-06T10:00:10Z", fullSteps.slice(0, 1), true);
  const t1Settled = makeTurn("turn-1", "2026-12-06T10:00:00Z", "2026-12-06T10:01:06Z", fullSteps, false);
  const t2Settled = makeTurn(
    "turn-2",
    "2026-12-06T10:02:00Z",
    "2026-12-06T10:02:13Z",
    [{ tool: "Bash", detail: "pnpm test", at: "2026-12-06T10:02:04Z" }],
    false,
  );

  let turns = mergeEvaluationTraceTurns([], t1Progress);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].inProgress, true);

  // Out-of-order shorter in-progress checkpoint never shrinks stored steps.
  turns = mergeEvaluationTraceTurns(turns, t1Regressed);
  assert.equal(turns[0].steps.length, 2);

  // Settling updates turn-1 in place.
  turns = mergeEvaluationTraceTurns(turns, t1Settled);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].inProgress, undefined);

  // Late in-progress packet never reopens a settled turn.
  turns = mergeEvaluationTraceTurns(turns, t1Progress);
  assert.equal(turns[0].inProgress, undefined);

  // Second turn under the same evaluationId appends and Monoid-folds totals.
  turns = mergeEvaluationTraceTurns(turns, t2Settled);
  assert.equal(turns.length, 2);
  const metrics = foldBlockEvaluationTraceTurns(turns);
  assert.equal(metrics.turnCount, 2);
  assert.equal(metrics.durationMs, 79_000);
  assert.equal(metrics.actionCount, 3);
  assert.equal(metrics.addedLines, 2);
  assert.equal(metrics.removedLines, 1);
});
