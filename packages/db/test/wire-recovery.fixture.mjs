import assert from "node:assert/strict";
import { ConnectivityBreaker, createAuthorityDatabase } from "../dist/index.js";
import { activePlacementRow } from "./recording-database.fixture.mjs";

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

const SAMPLE_NOW = "2026-12-21T09:00:00.000Z";

export function originLostError() {
  return Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
}

export const EMPTY_PLACED_SINGLE_READ_ROW = [{
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: 1,
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
  __xmatrix_read_row: null,
}];

export function placedReadWireDatabase(handler, { spaceId = "space-1", shardId = "shard-0" } = {}) {
  return wireRecoveryDatabase("none", [], {
    shardId,
    rowsForQuery: (text) => {
      const handled = handler(text);
      if (handled !== undefined) return handled;
      if (text.includes("space_placement") && !text.includes("__xmatrix_fence_shard_id")) {
        return [activePlacementRow(spaceId, { planClass: "single" })];
      }
      return [];
    },
  });
}

export function assertLockFreeSingleReads(pools) {
  const queries = pools.flatMap((pool) => pool.queries);
  assert.ok(queries.every((sql) => !/^(BEGIN|COMMIT)/u.test(sql)), "never opens a transaction");
  assert.ok(queries.every((sql) => !/FOR UPDATE/u.test(sql)), "never takes FOR UPDATE");
  assert.ok(queries.every((sql) => !/FOR SHARE OF/u.test(sql)), "never locks data.channels");
}

export function failFirstCall(counter, onSuccess) {
  counter.n += 1;
  if (counter.n === 1) throw originLostError();
  return onSuccess();
}

export function sampleDocumentBlockRow(overrides = {}) {
  return {
    space_id: "space-1",
    channel_id: "channel-1",
    block_id: "blk-1",
    position: "0000000000000000001",
    legacy_sequence: 1,
    block_kind: "prose",
    body: "Recovered prose",
    entity_version: 2,
    author_kind: "user",
    author_id: "user-1",
    attachments_json: [],
    metadata_json: {},
    media_refs_json: [],
    archived_at: null,
    created_at: SAMPLE_NOW,
    updated_at: SAMPLE_NOW,
    annotations: null,
    ...overrides,
  };
}

export function sampleDocumentCommentRow(overrides = {}) {
  return {
    space_id: "space-1",
    comment_id: "cmt-1",
    channel_id: "channel-1",
    anchor_block_id: "blk-1",
    end_block_id: "blk-1",
    cross_source: false,
    source_spans_json: [],
    restricted_page_ids: [],
    payload_json: {
      anchorKind: "document",
      charStart: 0,
      charEnd: 9,
      quote: "Recovered",
      body: "Note",
      status: "open",
      authorLabel: "User One",
      authorKind: "user",
      createdAt: SAMPLE_NOW,
      replies: [],
    },
    status: "open",
    author_user_id: "user-1",
    author_label: "User One",
    version: 1,
    created_at: SAMPLE_NOW,
    updated_at: SAMPLE_NOW,
    cursor_at: SAMPLE_NOW,
    ...overrides,
  };
}

export function sampleDocumentCommentListRows(text) {
  if (text.includes("FROM data.channels c")) {
    return placedSingleReadRow({ channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1 });
  }
  return text.includes("FROM data.document_comments") ? placedSingleReadRow(sampleDocumentCommentRow()) : [];
}
