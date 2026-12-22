import { MACHINE_RESOURCE_HISTORY_RANGES, type MachineResourceHistory, type MachineResourceHistoryRange }
  from "@xmatrix/protocol";

import { runControlCommand } from "./control-command.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { ControlError } from "./control-error.js";
import { compact } from "./row-codec.js";
import { queryOne, queryRequired, queryRows } from "./space-members.js";
import { storedIso } from "./stored-values.js";

const usedPctSql = (avail: string, total: string) => `100 - ${avail}::float8 * 100 / NULLIF(${total},0)`;
const MEM_USED_SQL = usedPctSql("memory_available_bytes", "memory_total_bytes");
const DISK_USED_SQL = usedPctSql("disk_available_bytes", "disk_total_bytes");
const SWAP_USED_SQL = usedPctSql("swap_free_bytes", "swap_total_bytes");

const RANGE_HOURS: Record<MachineResourceHistoryRange, number> = {
  "1h": 1, "24h": 24, "7d": 7 * 24, "30d": 30 * 24, "90d": 90 * 24,
};
/** Minute rows answer short ranges; longer ones read hourly rollups. */
const MINUTE_RANGES = new Set<MachineResourceHistoryRange>(["1h", "24h"]);

/** Minute samples are kept this long, hourly rollups longer. */
export const MACHINE_RESOURCE_MINUTE_RETENTION_HOURS = 7 * 24;
export const MACHINE_RESOURCE_HOURLY_RETENTION_HOURS = 90 * 24;
/** Each maintenance pass re-rolls this many completed hours, so late samples
 * and a missed pass still land in their hour. */
const ROLLUP_HOURS = 6;
/** One pass deletes at most this many expired rows per table. */
const PRUNE_BATCH = 50_000;

export class MachineResourceHistoryError extends ControlError {
  override name = "MachineResourceHistoryError";
  declare readonly code: "invalid_resource_range" | "machine_not_found";
  constructor(code: "invalid_resource_range" | "machine_not_found", status: number, message: string) {
    super(code, status, message);
  }
}

export function parseMachineResourceHistoryRange(value: unknown): MachineResourceHistoryRange {
  if (value === undefined || value === null || value === "") return "24h";
  if (typeof value === "string" && (MACHINE_RESOURCE_HISTORY_RANGES as readonly string[]).includes(value)) {
    return value as MachineResourceHistoryRange;
  }
  throw new MachineResourceHistoryError("invalid_resource_range", 400,
    `range must be one of ${MACHINE_RESOURCE_HISTORY_RANGES.join(", ")}`);
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 10) / 10 : null;
}

/** Owner-only: a Machine's load over a range. Another owner's Machine reads as missing. */
export async function readMachineResourceHistory(database: AuthorityDatabase, input: {
  requestId: string; ownerUserId: string; machineId: string; range: MachineResourceHistoryRange; now?: number;
}): Promise<MachineResourceHistory> {
  const to = new Date(input.now ?? Date.now());
  const from = new Date(to.getTime() - RANGE_HOURS[input.range] * 3_600_000);
  const minute = MINUTE_RANGES.has(input.range);
  return runControlCommand(database, {
    context: { requestId: input.requestId, operation: "machine.resource-history" }, retry: false,
  }, async (tx) => {
    await queryRequired(tx, "machine_resource_history_owner_v1",
      "SELECT 1 FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2",
      [input.ownerUserId, input.machineId],
      () => new MachineResourceHistoryError("machine_not_found", 404, "Machine not found"));
    const rangeValues = [input.ownerUserId, input.machineId, from.toISOString(), to.toISOString()];
    const rows = minute
      ? await queryRows(tx, "machine_resource_history_minutes_v1", `SELECT
          observed_at AS at, cpu_usage_percent AS cpu, load_average_1m AS load,
          ${MEM_USED_SQL} AS memory, ${DISK_USED_SQL} AS disk
        FROM data.machine_resource_samples
        WHERE owner_user_id=$1 AND machine_id=$2 AND observed_at>$3 AND observed_at<=$4
        ORDER BY observed_at`, rangeValues, RANGE_HOURS[input.range] * 60 + 1)
      // Rolled-up hours, plus hours maintenance has not rolled up yet, aggregated
      // from the minute rows that are still there.
      : await queryRows(tx, "machine_resource_history_hours_v1", `
        WITH rolled AS (
          SELECT hour_start AS at, cpu_usage_percent_avg AS cpu, cpu_usage_percent_max AS cpu_max,
            load_average_1m_avg AS load, memory_used_percent_avg AS memory,
            memory_used_percent_max AS memory_max, disk_used_percent_max AS disk
          FROM data.machine_resource_hourly
          WHERE owner_user_id=$1 AND machine_id=$2 AND hour_start>=date_trunc('hour',$3::timestamptz)
            AND hour_start<=$4
        ), pending AS (
          SELECT date_trunc('hour',observed_at) AS at, avg(cpu_usage_percent) AS cpu,
            max(cpu_usage_percent) AS cpu_max, avg(load_average_1m) AS load,
            avg(${MEM_USED_SQL}) AS memory, max(${MEM_USED_SQL}) AS memory_max, max(${DISK_USED_SQL}) AS disk
          FROM data.machine_resource_samples
          WHERE owner_user_id=$1 AND machine_id=$2
            AND observed_at>=GREATEST(date_trunc('hour',$3::timestamptz),
              COALESCE((SELECT max(at) + interval '1 hour' FROM rolled), '-infinity'))
            AND observed_at<=$4
          GROUP BY 1
        )
        SELECT * FROM rolled UNION ALL SELECT * FROM pending ORDER BY at`,
        rangeValues, RANGE_HOURS[input.range] + 2);
    return {
      machineId: input.machineId, range: input.range, resolution: minute ? "minute" : "hour",
      from: from.toISOString(), to: to.toISOString(),
      points: rows.map((row) => compact({
        at: storedIso(row.at),
        cpuPercent: numberOrNull(row.cpu),
        cpuPercentMax: minute ? undefined : numberOrNull(row.cpu_max),
        memoryPercentMax: minute ? undefined : numberOrNull(row.memory_max),
        memoryPercent: numberOrNull(row.memory),
        diskPercent: numberOrNull(row.disk),
        loadAverage1m: numberOrNull(row.load),
      })),
    };
  });
}

async function pruneHistoryTable(tx: DatabaseTransaction, name: string, table: string,
  timeCol: string, nowIso: string, retentionHours: number): Promise<number> {
  const row = await queryOne(tx, name,
    `WITH pruned AS (DELETE FROM ${table} WHERE ctid IN (SELECT ctid FROM ${table}
      WHERE ${timeCol}<$1::timestamptz - make_interval(hours => $2) LIMIT $3) RETURNING 1)
      SELECT count(*)::int AS n FROM pruned`, [nowIso, retentionHours, PRUNE_BATCH]);
  return Number(row?.n ?? 0);
}

/** Rolls the last completed hours into hourly rows and deletes expired rows,
 * a bounded batch per table. Idempotent: a repeated or overlapping pass
 * rewrites the same hours from the same minute rows. */
export async function maintainMachineResourceHistory(database: AuthorityDatabase, input: {
  requestId: string; now?: number;
}): Promise<{ rolledUp: number; prunedSamples: number; prunedHours: number }> {
  const nowIso = new Date(input.now ?? Date.now()).toISOString();
  return runControlCommand(database, {
    context: { requestId: input.requestId, operation: "machine.resource-history-maintain" }, retry: false,
  }, async (tx) => {
    // Each statement answers one count row: query results are capped at 10000 rows.
    const rolled = await queryOne(tx, "machine_resource_history_rollup_v2", `
      WITH written AS (INSERT INTO data.machine_resource_hourly (owner_user_id,machine_id,hour_start,sample_count,
        cpu_usage_percent_avg,cpu_usage_percent_max,load_average_1m_avg,load_average_1m_max,
        memory_used_percent_avg,memory_used_percent_max,swap_used_percent_avg,disk_used_percent_max)
      SELECT owner_user_id, machine_id, date_trunc('hour',observed_at), count(*),
        avg(cpu_usage_percent), max(cpu_usage_percent), avg(load_average_1m), max(load_average_1m),
        avg(${MEM_USED_SQL}), max(${MEM_USED_SQL}), avg(${SWAP_USED_SQL}), max(${DISK_USED_SQL})
      FROM data.machine_resource_samples
      WHERE observed_at>=date_trunc('hour',$1::timestamptz) - make_interval(hours => $2)
        AND observed_at<date_trunc('hour',$1::timestamptz)
      GROUP BY 1,2,3
      ON CONFLICT (owner_user_id,machine_id,hour_start) DO UPDATE SET
        sample_count=EXCLUDED.sample_count,
        cpu_usage_percent_avg=EXCLUDED.cpu_usage_percent_avg,
        cpu_usage_percent_max=EXCLUDED.cpu_usage_percent_max,
        load_average_1m_avg=EXCLUDED.load_average_1m_avg,
        load_average_1m_max=EXCLUDED.load_average_1m_max,
        memory_used_percent_avg=EXCLUDED.memory_used_percent_avg,
        memory_used_percent_max=EXCLUDED.memory_used_percent_max,
        swap_used_percent_avg=EXCLUDED.swap_used_percent_avg,
        disk_used_percent_max=EXCLUDED.disk_used_percent_max
      RETURNING 1) SELECT count(*)::int AS n FROM written`, [nowIso, ROLLUP_HOURS]);
    return {
      rolledUp: Number(rolled?.n ?? 0),
      prunedSamples: await pruneHistoryTable(tx, "machine_resource_history_prune_samples_v2",
        "data.machine_resource_samples", "observed_at", nowIso, MACHINE_RESOURCE_MINUTE_RETENTION_HOURS),
      prunedHours: await pruneHistoryTable(tx, "machine_resource_history_prune_hours_v2",
        "data.machine_resource_hourly", "hour_start", nowIso, MACHINE_RESOURCE_HOURLY_RETENTION_HOURS),
    };
  });
}
