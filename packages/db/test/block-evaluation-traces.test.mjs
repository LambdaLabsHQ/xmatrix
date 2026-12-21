import assert from "node:assert/strict";
import test from "node:test";
import { foldBlockEvaluationTraceTurns } from "@xmatrix/protocol";
import {
  mergeEvaluationTraceTurns,
  PostgresBlockEvaluationTraceRepository,
  settleEvaluationTraceTurns,
} from "../dist/block-evaluation-trace-control.js";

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

test("settleEvaluationTraceTurns clears inProgress flags while preserving turn payloads", () => {
  const turns = [
    makeTurn("turn-1", "2026-12-09T21:18:00Z", "2026-12-09T21:18:10Z", [{ tool: "Read", at: "2026-12-09T21:18:05Z" }], true),
    makeTurn("turn-2", "2026-12-09T21:19:00Z", "2026-12-09T21:19:05Z", [{ tool: "Bash", at: "2026-12-09T21:19:02Z" }], false),
  ];
  const settled = settleEvaluationTraceTurns(turns);
  assert.equal(settled.length, 2);
  assert.equal(settled[0].inProgress, undefined);
  assert.equal(settled[0].startedAt, "2026-12-09T21:18:00Z");
  assert.equal(settled[1], turns[1]);
});

test("PostgresBlockEvaluationTraceRepository settles stale running traces on new upsert and on instance idle/disconnect", async () => {
  const rows = new Map();
  rows.set("eval-old", {
    space_id: "sp-1",
    channel_id: "ch-1",
    evaluation_id: "eval-old",
    subject_block_id: "block-1",
    actor_instance_id: "ch-1:3",
    actor_name: "antigravity:3",
    status: "running",
    turns_json: [makeTurn("t-old", "2026-12-09T21:18:00.000Z", "2026-12-09T21:18:30.000Z", [{ tool: "Read", at: "2026-12-09T21:18:10.000Z" }], true)],
    total_duration_ms: 30_000,
    action_count: 1,
    added_lines: 0,
    removed_lines: 0,
    created_at: "2026-12-09T21:18:00.000Z",
    updated_at: "2026-12-09T21:18:30.000Z",
  });
  const db = {
    openSession() {
      return {
        transaction: (...args) => db.transaction(...args),
        close: async () => {},
      };
    },
    async transaction(_meta, fn) {
      const tx = {
        async query(spec) {
          if (spec.name === "block_evaluation_trace_has_running_v1" || spec.name === "block_evaluation_trace_has_other_running_v1") {
            const [, , , , actorInstanceId, excludeId] = spec.values;
            const hasRunning = [...rows.values()].some(
              (r) => r.actor_instance_id === actorInstanceId && r.status === "running"
                && (excludeId === undefined || r.evaluation_id !== excludeId),
            );
            return [{ traces_authorized: true, has_running: hasRunning }];
          }
          if (spec.name.includes("capability") || spec.text.includes("authorized_channel")) {
            return [{ authorized: true }];
          }
          if (spec.name === "block_evaluation_trace_select_other_running_v1") {
            const [, , actorInstanceId, excludeId] = spec.values;
            return [...rows.values()].filter(
              (r) => r.actor_instance_id === actorInstanceId && r.status === "running" && r.evaluation_id !== excludeId,
            );
          }
          if (spec.name === "block_evaluation_trace_select_running_v1") {
            const [, , actorInstanceId] = spec.values;
            return [...rows.values()].filter(
              (r) => r.actor_instance_id === actorInstanceId && r.status === "running",
            );
          }
          if (spec.name === "block_evaluation_trace_settle_stale_v1") {
            const [, , evaluationId, turnsJson, durationMs, actionCount, addedLines, removedLines] = spec.values;
            const prev = rows.get(evaluationId);
            const next = {
              ...prev,
              status: "settled",
              turns_json: JSON.parse(turnsJson),
              total_duration_ms: durationMs,
              action_count: actionCount,
              added_lines: addedLines,
              removed_lines: removedLines,
            };
            rows.set(evaluationId, next);
            return [next];
          }
          if (spec.name === "block_evaluation_trace_select_for_update_v1") {
            const existing = rows.get(spec.values[2]);
            return existing ? [existing] : [];
          }
          if (spec.name === "block_evaluation_trace_upsert_v1") {
            const [
              space_id, channel_id, evaluation_id, subject_block_id,
              actor_instance_id, actor_name, status, turnsJson,
              total_duration_ms, action_count, added_lines, removed_lines,
              created_at, updated_at,
            ] = spec.values;
            const next = {
              space_id, channel_id, evaluation_id, subject_block_id,
              actor_instance_id, actor_name, status, turns_json: JSON.parse(turnsJson),
              total_duration_ms, action_count, added_lines, removed_lines,
              created_at, updated_at,
            };
            rows.set(evaluation_id, next);
            return [next];
          }
          throw new Error(`unexpected query: ${spec.name}`);
        },
      };
      return fn(tx);
    },
  };
  const repo = new PostgresBlockEvaluationTraceRepository(db);
  const upserted = await repo.upsert({
    requestId: "req-1",
    spaceId: "sp-1",
    channelId: "ch-1",
    evaluationId: "eval-new",
    subjectBlockId: "block-2",
    actorInstanceId: "ch-1:3",
    actorName: "antigravity:3",
    principal: { kind: "agent", id: "ch-1:3" },
    now: "2026-12-10T13:11:45.000Z",
    turn: {
      turnId: "t-new",
      startedAt: "2026-12-10T13:11:43.000Z",
      endedAt: "2026-12-10T13:11:45.000Z",
      steps: [{ tool: "Bash", at: "2026-12-10T13:11:44.000Z" }],
      inProgress: true,
    },
  });
  assert.equal(upserted.trace.evaluationId, "eval-new");
  assert.equal(upserted.trace.status, "running");
  assert.equal(upserted.settledStale.length, 1);
  assert.equal(upserted.settledStale[0].evaluationId, "eval-old");
  assert.equal(upserted.settledStale[0].status, "settled");
  assert.equal(upserted.settledStale[0].turns[0].inProgress, undefined);
  assert.equal(upserted.settledStale[0].updatedAt, "2026-12-09T21:18:30.000Z", "settling preserves original updatedAt ordering");

  const settledOnIdle = await repo.settleRunningForInstance({
    requestId: "req-2",
    spaceId: "sp-1",
    channelId: "ch-1",
    actorInstanceId: "ch-1:3",
    principal: { kind: "agent", id: "ch-1:3" },
  });
  assert.equal(settledOnIdle.length, 1);
  assert.equal(settledOnIdle[0].evaluationId, "eval-new");
  assert.equal(settledOnIdle[0].status, "settled");
  assert.equal(settledOnIdle[0].turns[0].inProgress, undefined);
});

test("XMATRIX-HUB-G0: PostgresBlockEvaluationTraceRepository replays upsert and settle once on a fresh session after 55P03 lock timeout", async () => {
  for (const kind of ["upsert", "settle"]) {
    let sessionsOpened = 0;
    let sessionsClosed = 0;
    let attempts = 0;
    const db = {
      async transaction(meta, fn) {
        if (meta.statement === "single_read") {
          return fn({
            async query(spec) {
              if (spec.name === "block_evaluation_trace_has_running_v1") {
                return [{ traces_authorized: true, has_running: true }];
              }
              throw new Error(`unexpected single_read query: ${spec.name}`);
            },
          });
        }
        throw new Error("expected openSession for write transaction");
      },
      openSession() {
        sessionsOpened++;
        return {
          async transaction(_meta, fn) {
            attempts++;
            if (attempts === 1) {
              throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
            }
            const tx = {
              async query(spec) {
                if (spec.name.includes("capability") || spec.text.includes("authorized_channel")) {
                  return [{ authorized: true }];
                }
                if (spec.name === "block_evaluation_trace_select_other_running_v1" || spec.name === "block_evaluation_trace_select_running_v1") {
                  return [];
                }
                if (spec.name === "block_evaluation_trace_select_for_update_v1") {
                  return [];
                }
                if (spec.name === "block_evaluation_trace_upsert_v1") {
                  const [
                    space_id, channel_id, evaluation_id, subject_block_id,
                    actor_instance_id, actor_name, status, turnsJson,
                    total_duration_ms, action_count, added_lines, removed_lines,
                    created_at, updated_at,
                  ] = spec.values;
                  return [{
                    space_id, channel_id, evaluation_id, subject_block_id,
                    actor_instance_id, actor_name, status, turns_json: JSON.parse(turnsJson),
                    total_duration_ms, action_count, added_lines, removed_lines,
                    created_at, updated_at,
                  }];
                }
                throw new Error(`unexpected query: ${spec.name}`);
              },
            };
            return fn(tx);
          },
          async close() {
            sessionsClosed++;
          },
        };
      },
    };
    const repo = new PostgresBlockEvaluationTraceRepository(db);
    if (kind === "upsert") {
      const result = await repo.upsert({
        requestId: "req-g0-upsert",
        spaceId: "sp-1",
        channelId: "ch-1",
        evaluationId: "eval-g0",
        actorInstanceId: "ch-1:3",
        actorName: "antigravity:3",
        principal: { kind: "agent", id: "ch-1:3" },
        now: "2026-12-11T13:39:16.000Z",
        turn: {
          turnId: "t-1",
          startedAt: "2026-12-11T13:39:14.000Z",
          endedAt: "2026-12-11T13:39:16.000Z",
          steps: [{ tool: "Read", at: "2026-12-11T13:39:15.000Z" }],
        },
      });
      assert.equal(result.trace.evaluationId, "eval-g0");
    } else {
      const result = await repo.settleRunningForInstance({
        requestId: "req-g0-settle",
        spaceId: "sp-1",
        channelId: "ch-1",
        actorInstanceId: "ch-1:3",
        principal: { kind: "agent", id: "ch-1:3" },
      });
      assert.deepEqual(result, []);
    }
    assert.equal(attempts, 2, `${kind} should retry once after 55P03`);
    assert.equal(sessionsOpened, 2, `${kind} should open a fresh session per attempt`);
    assert.equal(sessionsClosed, 2, `${kind} should close every opened session`);
  }
});

test("XMATRIX-HUB-HK: settleRunningForInstance skips write tx when no running traces exist and recovers zero-write COMMIT loss", async () => {
  const { DatabaseCommitUnknownError } = await import("../dist/index.js");
  const { originLostError, placedSingleReadRow, wireRecoveryDatabase } = await import("./wire-recovery.fixture.mjs");

  // 1) Common case: 0 running traces -> single lock-free single_read (replays 08006), zero BEGIN/COMMIT.
  const noOp = wireRecoveryDatabase("preflight", [originLostError()], {
    shardId: "shard-0",
    phaseForQuery: (text) => (text.includes("AS has_running") ? "preflight" : "other"),
    rowsForQuery: () => placedSingleReadRow({ traces_authorized: true, has_running: false }),
  });
  const noOpRepo = new PostgresBlockEvaluationTraceRepository(noOp.database);
  const noOpResult = await noOpRepo.settleRunningForInstance({
    requestId: "req-hk-noop",
    spaceId: "space-1",
    channelId: "channel-1",
    actorInstanceId: "channel-1:3",
    principal: { kind: "agent", id: "channel-1:3" },
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 },
  });
  assert.deepEqual(noOpResult, []);
  const noOpQueries = noOp.pools.flatMap((p) => p.queries);
  assert.ok(noOpQueries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "zero-trace settle never opens a write transaction");
  assert.equal(noOpQueries.filter((sql) => sql.includes("AS has_running")).length, 2, "replayed preflight once after 08006");

  // 2) Concurrent race case: pre-check saw running trace, another writer settled it before FOR UPDATE
  //    (0 rows updated), and COMMIT dropped with 08006 -> returns [] instead of DatabaseCommitUnknownError.
  let writeCommits = 0;
  const raceDb = {
    async transaction(meta, fn) {
      assert.equal(meta.statement, "single_read");
      return fn({
        async query() {
          return [{ traces_authorized: true, has_running: true }];
        },
      });
    },
    openSession() {
      return {
        async transaction(_meta, fn) {
          await fn({
            async query(spec) {
              if (spec.name.includes("capability")) return [{ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 }];
              if (spec.name === "block_evaluation_trace_select_running_v1") return [];
              throw new Error(`unexpected query: ${spec.name}`);
            },
          });
          writeCommits++;
          throw new DatabaseCommitUnknownError("08006");
        },
        async close() {},
      };
    },
  };
  const raceResult = await new PostgresBlockEvaluationTraceRepository(raceDb).settleRunningForInstance({
    requestId: "req-hk-race",
    spaceId: "space-1",
    channelId: "channel-1",
    actorInstanceId: "channel-1:3",
    principal: { kind: "agent", id: "channel-1:3" },
  });
  assert.deepEqual(raceResult, []);
  assert.equal(writeCommits, 1);
});
