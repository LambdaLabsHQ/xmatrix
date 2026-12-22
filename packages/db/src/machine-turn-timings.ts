import type { MachineTurnTiming } from "@xmatrix/protocol";

import { runControlCommand, runControlCommitCheck } from "./control-command.js";
import type { AuthorityDatabase } from "./contracts.js";
import { queryOne } from "./space-members.js";

/** Turn timings are kept this long. */
const MACHINE_TURN_TIMING_RETENTION_DAYS = 30;
/** One Machine's harness records at most this many turns an hour; more are dropped. */
const MACHINE_TURN_TIMINGS_PER_HOUR = 600;
/** One pass deletes at most this many expired rows. */
const PRUNE_BATCH = 50_000;

/** One finished turn of a Run on a Machine. The caller has resolved the
 * owner, Machine and harness from the Run's registration, never from the
 * report. A turn already recorded, or one past the hourly bound, is not written. */
export async function recordMachineTurnTiming(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; machineId: string; harness: string; timing: MachineTurnTiming;
}): Promise<{ recorded: boolean }> {
  const { timing } = input;
  return runControlCommitCheck(database, { requestId: input.requestId, operation: "machine.turn-timing" }, async (tx, confirmWith) => {
    const row = await queryOne(tx, "machine_turn_timing_record_v1", `
      INSERT INTO data.machine_turn_timings (owner_user_id,machine_id,harness,started_at,model,effort,
        turn_ms,first_output_ms,tool_ms,api_ms,model_requests,output_tokens)
      SELECT $1,$2,$3,to_timestamp($4::float8/1000),$5,$6,$7,$8,$9,$10,$11,$12
      WHERE (SELECT count(*) FROM data.machine_turn_timings
        WHERE owner_user_id=$1 AND machine_id=$2 AND harness=$3
          AND started_at>statement_timestamp()-interval '1 hour')<$13
      ON CONFLICT (owner_user_id,machine_id,harness,started_at) DO NOTHING RETURNING xmin::text AS written_version`,
      [input.ownerUserId, input.machineId, input.harness, timing.startedAtMillis, timing.model ?? "", timing.effort ?? "",
        timing.turnMs, timing.firstOutputMs ?? null, timing.toolMs ?? null, timing.apiMs ?? null,
        timing.modelRequests ?? null, timing.outputTokens ?? null, MACHINE_TURN_TIMINGS_PER_HOUR]);
    if (row) confirmWith({ name: "machine_turn_timing_confirm_v1", text: `SELECT TRUE AS confirmed
      FROM data.machine_turn_timings WHERE owner_user_id=$1 AND machine_id=$2 AND harness=$3
        AND started_at=to_timestamp($4::float8/1000) AND xmin::text=$5`,
    values: [input.ownerUserId, input.machineId, input.harness, timing.startedAtMillis, row.written_version], maxRows: 1 });
    return { recorded: Boolean(row) };
  });
}

/** Deletes expired turn timings, a bounded batch per pass. */
export async function pruneMachineTurnTimings(database: AuthorityDatabase, input: {
  requestId: string; now?: number;
}): Promise<{ pruned: number }> {
  const now = new Date(input.now ?? Date.now());
  return runControlCommand(database, { context: { requestId: input.requestId, operation: "machine.turn-timing-prune" } }, async (tx) => {
    const pruned = await queryOne(tx, "machine_turn_timing_prune_v1", `
      WITH pruned AS (DELETE FROM data.machine_turn_timings WHERE ctid IN (SELECT ctid FROM data.machine_turn_timings
        WHERE started_at<$1::timestamptz - make_interval(days => $2) LIMIT $3) RETURNING 1) SELECT count(*)::int AS n FROM pruned`,
      [now.toISOString(), MACHINE_TURN_TIMING_RETENTION_DAYS, PRUNE_BATCH]);
    return { pruned: Number(pruned?.n ?? 0) };
  });
}
