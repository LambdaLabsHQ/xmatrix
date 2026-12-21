import assert from "node:assert/strict";
import { ConnectivityBreaker, createAuthorityDatabase } from "../dist/index.js";

/**
 * Driver faults exercise real transaction/session ownership, without implementing recovery.
 * `failures[n]` belongs to checkout attempt n, whichever session takes it: a
 * session that replaces a lost connection itself takes its next attempt.
 */
export function wireRecoveryDatabase(stage, failures, { shardId = "fixture",
  breaker = new ConnectivityBreaker(shardId), phaseForQuery = () => "sql", rowsForQuery = () => [] } = {}) {
  const pools = [];
  let attempts = 0;
  const database = createAuthorityDatabase({ connectionString: "postgres://fixture", shardId,
    connectivityBreaker: breaker, poolFactory: () => {
      const poolIndex = pools.length;
      const pool = { ended: false, queries: [], releases: [], async connect() {
        assert.ok(pools.slice(0, poolIndex).every(previous => previous.ended), "close before a fresh session");
        const index = attempts++;
        if (stage === "checkout" && failures[index]) throw failures[index];
        return { async query(input) {
          const text = typeof input === "string" ? input : input.text;
          pool.queries.push(text);
          const phase = text.startsWith("BEGIN;") ? "begin" : text === "COMMIT" ? "commit" : phaseForQuery(text);
          if (phase === stage && failures[index]) {
            const error = failures[index]; failures[index] = undefined; throw error;
          }
          const rows = rowsForQuery(text);
          return { rows, rowCount: rows.length };
        }, release(destroy) { pool.releases.push(destroy); } };
      }, async end() { pool.ended = true; } };
      pools.push(pool);
      return pool;
    } });
  return { database, pools };
}

/** Wrap one data row with an active placed single_read fence for wire tests. */
export function placedSingleReadRow(row, { shardId = "shard-0", placementEpoch = 1 } = {}) {
  return [{
    __xmatrix_fence_shard_id: shardId,
    __xmatrix_fence_placement_epoch: placementEpoch,
    __xmatrix_fence_state: "active",
    __xmatrix_fence_target_shard_id: null,
    __xmatrix_read_row: true,
    ...row,
  }];
}

/** Shared placed-transaction BEGIN / placed single-read confirmation fence rows for wire tests. */
export function placedCommitFenceRows(text, { confirm = true, shardId = "shard-0", placementEpoch = 1 } = {}) {
  if (text.startsWith("BEGIN;SELECT settings.backend_pid")) {
    return [{ backend_pid: 42, shard_id: shardId, placement_epoch: placementEpoch, state: "active", target_shard_id: null }];
  }
  if (text.includes("__xmatrix_fence_shard_id")) {
    return [{
      __xmatrix_fence_shard_id: shardId,
      __xmatrix_fence_placement_epoch: placementEpoch,
      __xmatrix_fence_state: "active",
      __xmatrix_fence_target_shard_id: null,
      ...(confirm ? { __xmatrix_read_row: true, confirmed: true } : { __xmatrix_read_row: null }),
    }];
  }
  return undefined;
}
