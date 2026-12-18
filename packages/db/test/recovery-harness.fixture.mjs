import assert from "node:assert/strict";

import {
  ConnectivityBreaker,
  createAuthorityDatabase,
} from "../dist/index.js";
import { registeredRunRows } from "./registered-run.fixture.mjs";

export const RECOVERY_FENCE = {
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: 1,
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
};

export function originLostError() {
  return Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
}

export function lockTimeoutError() {
  return Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
}

export function placedRows(rows) {
  return rows.length
    ? rows.map((row) => ({ ...RECOVERY_FENCE, __xmatrix_read_row: true, ...row }))
    : [RECOVERY_FENCE];
}

export function answerLockFreeRegisteredRun(text, options) {
  for (const [match, name] of [
    ["FROM data.run_agent_registrations b", "run_registration_access_binding_check_v1"],
    ["FROM data.channels c", "channel_capability_runtime_check_v3"],
    ["FROM data.space_members", "registration_admission_members_check_v1"],
    ["FROM data.space_agent_registration_access", "registration_admission_access_check_v1"],
  ]) {
    if (text.includes(match)) {
      assert.equal(/\bFOR\s+(?:UPDATE|SHARE)\s+OF\b/u.test(text), false, `${name} must be lock-free`);
      return {
        rows: placedRows(registeredRunRows({ name }, options)),
        rowCount: 1,
      };
    }
  }
  return undefined;
}

export function createRecoveryHarness(answer, { applicationName = "xmatrix-recovery-test", defaultSpaceId = "space-home" } = {}) {
  const executed = [];
  const checkouts = [];
  const database = createAuthorityDatabase({
    connectionString: "postgres://fixture.local/xmatrix",
    shardId: "shard-0",
    applicationName,
    connectivityBreaker: new ConnectivityBreaker({ failureThreshold: 100 }),
    poolFactory: () => {
      let current = null;
      return {
        async connect() {
          if (current) return current;
          const checkout = { id: checkouts.length + 1, queries: [], destroyed: false };
          checkouts.push(checkout);
          const client = {
            async query(input) {
              const text = typeof input === "string" ? input : input.text;
              const values = typeof input === "string" ? [] : (input.values ?? []);
              assert.equal(checkout.destroyed, false, "a destroyed checkout was reused");
              checkout.queries.push(text);
              executed.push({ checkoutId: checkout.id, text, values });
              const result = await answer({ checkoutId: checkout.id, text, values });
              if (result !== undefined) return result;
              if (text.startsWith("BEGIN;") || text === "BEGIN") {
                return { rows: [{ shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null }], rowCount: 1 };
              }
              if (text === "COMMIT" || text === "ROLLBACK") return { rows: [], rowCount: 0 };
              if (text.includes("pg_advisory_xact_lock")) return { rows: [{}], rowCount: 1 };
              if (text.includes("clock_timestamp() AS authority_now")) {
                return { rows: [{ authority_now: new Date().toISOString() }], rowCount: 1 };
              }
              if (text.includes("FROM control.channel_space_routes")) {
                return {
                  rows: [{
                    channel_id: values[0],
                    space_id: defaultSpaceId,
                    shard_id: "shard-0",
                    placement_epoch: 1,
                    entity_version: 1,
                  }],
                  rowCount: 1,
                };
              }
              if (text.includes("FROM control.entity_space_routes")) {
                return {
                  rows: [{
                    entity_kind: values[0],
                    entity_id: values[1],
                    space_id: defaultSpaceId,
                    shard_id: "shard-0",
                    placement_epoch: 1,
                    entity_version: 1,
                    route_version: 1,
                  }],
                  rowCount: 1,
                };
              }
              if (text.includes("FROM control.space_placement WHERE space_id = $1")) {
                return {
                  rows: [{
                    space_id: values[0],
                    shard_id: "shard-0",
                    placement_epoch: 1,
                    state: "active",
                    target_shard_id: null,
                    plan_class: "test",
                  }],
                  rowCount: 1,
                };
              }
              throw new Error(`unexpected query in fixture: ${text.slice(0, 140)}`);
            },
            release(destroy) {
              if (destroy) {
                checkout.destroyed = true;
                if (current === client) current = null;
              }
            },
          };
          current = client;
          return client;
        },
        async end() {},
      };
    },
  });
  return { database, executed, checkouts };
}

export function assertNoExplicitTransaction(executed, label) {
  assert.equal(
    executed.some((entry) => entry.text.startsWith("BEGIN;") || entry.text === "BEGIN" || entry.text === "COMMIT"),
    false,
    `${label} must skip BEGIN/COMMIT`,
  );
}
