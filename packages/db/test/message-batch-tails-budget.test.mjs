import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES, readBatchChannelHistoryTails } from "../dist/index.js";

test("readBatchChannelHistoryTails caps default total batch budget under 1 MiB, omits budget-evicted non-empty channels, and counts Base64 + JSONB bytes in SQL", async () => {
  assert.equal(DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES, 768 * 1024);
  const captured = [];
  const db = {
    cacheMode: "disabled",
    placementHints: { get: () => ({ shardId: "shard-0", placementEpoch: 1 }), set: () => {} },
    openSession: () => { throw new Error("unexpected openSession"); },
    close: async () => {},
    health: async () => ({ ok: true }),
    transaction: async (_ctx, cb) => cb({
      query: async (q) => {
        captured.push(q);
        return [{ principal_authorized: true, tails: [] }];
      },
    }),
  };

  await readBatchChannelHistoryTails(db, {
    requestId: "req-1",
    spaceId: "sp-1",
    channelIds: ["ch-1"],
    principal: { kind: "user", id: "u-1" },
  });

  const batchQuery = captured.find((q) => q.name === "message_history_batch_tails_v5");
  assert.ok(batchQuery, "expected prepared statement message_history_batch_tails_v5");
  assert.match(batchQuery.text, /annotations_json::text/);
  assert.match(batchQuery.text, /attachments_json::text/);
  assert.match(batchQuery.text, /reactions_json::text/);
  assert.match(batchQuery.text, /batch_budget_rank = 1 OR total_cum_bytes <=/);
  assert.match(batchQuery.text, /WHERE s\.base_count = 0 OR COALESCE\(ks\.kept_count, 0\) > 0/);
  assert.equal(batchQuery.values[7], 768 * 1024);
});
