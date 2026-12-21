import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseCommitUnknownError, PostgresRuntimeRepository } from "../dist/index.js";
import { placedCommitFenceRows, placedSingleReadRow, wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const placement = {
  space_id: "space-1", shard_id: "shard-0", placement_epoch: 1,
  state: "active", target_shard_id: null, plan_class: "shared",
};
const input = {
  requestId: "presentation-commit-loss", actorUserId: "owner", spaceId: "space-1",
  instanceId: "instance-1", presentation: { model: "m" }, at: "2026-12-19T10:11:24.000Z",
};
const orderedInput = {
  ...input, expectedVersion: 1, runId: "run-1", presenceSequence: 2,
};
const commitLoss = () => Object.assign(new Error("connection lost during COMMIT"), { code: "08006" });

function presentationWire({ confirm = true, reconcileRow, updateRows } = {}) {
  return wireRecoveryDatabase("commit", [undefined, commitLoss()], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (reconcileRow && text.includes("AS exact_xmin")) {
        return placedSingleReadRow(reconcileRow);
      }
      const fence = placedCommitFenceRows(text, { confirm });
      if (fence) return fence;
      if (/FROM control\.space_placement/u.test(text)) return [placement];
      if (/UPDATE data\.instances SET presentation_json=/u.test(text)) {
        return updateRows ?? [{ instance_id: "instance-1", run_id: "run-1", channel_id: "channel-1", written_version: "777" }];
      }
      return [];
    },
  });
}

// XMATRIX-HUB-HW: a lost COMMIT reply is reconciled by reading back the exact
// row version (xmin) the presentation UPDATE wrote; the write is never rerun.
test("recordInstancePresentation confirms a lost COMMIT reply without rerunning the write (HUB-HW)", async () => {
  const { database, pools } = presentationWire();
  const result = await new PostgresRuntimeRepository(database).recordInstancePresentation(input);
  assert.equal(result.recorded, true);
  assert.equal(pools.length, 3, "placement read, write transaction, single-read confirmation");
  const writes = pools.flatMap(pool => pool.queries.filter(text => /UPDATE data\.instances SET presentation_json=/u.test(text)));
  assert.equal(writes.length, 1, "COMMIT uncertainty never replays the UPDATE");
  assert.ok(pools[1].queries.includes("COMMIT"));
  assert.equal(pools[2].queries.length, 1);
  assert.match(pools[2].queries[0], /SELECT TRUE AS confirmed FROM data\.instances WHERE instance_id=\$1 AND xmin::text=\$2/u);
  assert.deepEqual(pools.map(pool => pool.ended), [true, true, true]);
});

// A read that cannot prove this unordered transaction committed leaves the original
// uncertainty intact, never blindly replaying an unordered write.
test("recordInstancePresentation keeps COMMIT uncertainty when unordered confirmation is missing (HUB-HW)", async () => {
  const { database, pools } = presentationWire({ confirm: false });
  await assert.rejects(() => new PostgresRuntimeRepository(database).recordInstancePresentation(input),
    DatabaseCommitUnknownError);
  const writes = pools.flatMap(pool => pool.queries.filter(text => /UPDATE data\.instances SET presentation_json=/u.test(text)));
  assert.equal(writes.length, 1);
  assert.equal(pools.length, 3);
  assert.ok(pools[2].queries[0].includes("xmin::text=$2"));
});

// Zero-row no-op writes never mutated the row and return recorded=false even if COMMIT loses its reply.
test("recordInstancePresentation treats lost COMMIT on a zero-row no-op as recorded=false (HUB-HW)", async () => {
  const { database, pools } = presentationWire({ updateRows: [] });
  const result = await new PostgresRuntimeRepository(database).recordInstancePresentation(orderedInput);
  assert.equal(result.recorded, false);
  assert.equal(pools.length, 2, "placement read and write transaction only; no reconcile read needed");
});

// When a newer presenceSequence or connection version advances xmin before reconcile,
// return recorded=false without rerunning or failing.
test("recordInstancePresentation returns recorded=false when ordered write is superseded before reconcile (HUB-HW)", async () => {
  const { database, pools } = presentationWire({
    reconcileRow: { exact_xmin: false, superseded_or_applied: true, rolled_back: false },
  });
  const result = await new PostgresRuntimeRepository(database).recordInstancePresentation(orderedInput);
  assert.equal(result.recorded, false);
  assert.equal(result.record, undefined);
  const writes = pools.flatMap(pool => pool.queries.filter(text => /UPDATE data\.instances SET presentation_json=/u.test(text)));
  assert.equal(writes.length, 1, "superseded ordered write is never rerun");
  assert.equal(pools.length, 3);
});

// When reconcile mathematically proves an ordered COMMIT rolled back (same version & run,
// presenceSequence still behind this monotonic write), retry once under the same fence.
test("recordInstancePresentation retries once when ordered COMMIT is proved rolled back (HUB-HW)", async () => {
  const { database, pools } = presentationWire({
    reconcileRow: { exact_xmin: false, superseded_or_applied: false, rolled_back: true },
  });
  const result = await new PostgresRuntimeRepository(database).recordInstancePresentation(orderedInput);
  assert.equal(result.recorded, true);
  const writes = pools.flatMap(pool => pool.queries.filter(text => /UPDATE data\.instances SET presentation_json=/u.test(text)));
  assert.equal(writes.length, 2, "proved-aborted ordered write retries once cleanly");
  assert.equal(pools.length, 4, "placement read, failed commit, single-read reconcile, single proven-aborted retry");
});
