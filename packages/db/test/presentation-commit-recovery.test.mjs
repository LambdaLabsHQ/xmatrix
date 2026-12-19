import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseCommitUnknownError, PostgresRuntimeRepository } from "../dist/index.js";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const placement = {
  space_id: "space-1", shard_id: "shard-0", placement_epoch: 1,
  state: "active", target_shard_id: null, plan_class: "shared",
};
const input = {
  requestId: "presentation-commit-loss", actorUserId: "owner", spaceId: "space-1",
  instanceId: "instance-1", presentation: { model: "m" }, at: "2026-12-19T10:11:24.000Z",
};
const commitLoss = () => Object.assign(new Error("connection lost during COMMIT"), { code: "08006" });

function presentationWire({ confirm = true } = {}) {
  return wireRecoveryDatabase("commit", [undefined, commitLoss()], {
    shardId: "shard-0",
    rowsForQuery: (text) => {
      if (text.startsWith("BEGIN;SELECT settings.backend_pid")) {
        return [{ backend_pid: 42, shard_id: "shard-0", placement_epoch: 1,
          state: "active", target_shard_id: null }];
      }
      if (text.includes("__xmatrix_fence_shard_id")) {
        return [{ __xmatrix_fence_shard_id: "shard-0", __xmatrix_fence_placement_epoch: 1,
          __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null,
          ...(confirm ? { __xmatrix_read_row: true, confirmed: true } : { __xmatrix_read_row: null }) }];
      }
      if (/FROM control\.space_placement/u.test(text)) return [placement];
      if (/UPDATE data\.instances SET presentation_json=/u.test(text)) {
        return [{ instance_id: "instance-1", run_id: "run-1", channel_id: "channel-1", written_version: "777" }];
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

// A read that cannot prove this transaction committed leaves the original
// uncertainty intact, exactly like writeWithCommitCheck's other callers.
test("recordInstancePresentation keeps COMMIT uncertainty when confirmation is missing (HUB-HW)", async () => {
  const { database, pools } = presentationWire({ confirm: false });
  await assert.rejects(() => new PostgresRuntimeRepository(database).recordInstancePresentation(input),
    DatabaseCommitUnknownError);
  const writes = pools.flatMap(pool => pool.queries.filter(text => /UPDATE data\.instances SET presentation_json=/u.test(text)));
  assert.equal(writes.length, 1);
  assert.equal(pools.length, 3);
  assert.ok(pools[2].queries[0].includes("xmin::text=$2"));
});
