import assert from "node:assert/strict";
import test from "node:test";

import {
  ConnectivityBreaker,
  createAuthorityDatabase,
  DatabaseCommitUnknownError,
  PostgresAgentEnvironmentRepository,
  PostgresRegistrationExecutionRepository,
  PostgresRuntimeRepository,
} from "../dist/index.js";
import { registeredRunRows } from "./registered-run.fixture.mjs";

const FENCE = {
  __xmatrix_fence_shard_id: "shard-0",
  __xmatrix_fence_placement_epoch: 1,
  __xmatrix_fence_state: "active",
  __xmatrix_fence_target_shard_id: null,
};

const PHYSICAL_KEY = { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" };
const SPACE_KEY = { spaceId: "space-1", ...PHYSICAL_KEY };
const DIGEST = "a".repeat(64);
const ENVIRONMENT_DECLARATION = {
  schemaVersion: 1,
  enabled: true,
  description: "",
  availability: "unattended",
  models: ["model-a"],
  capabilities: [],
};

function originLostError() {
  return Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
}

function lockTimeoutError() {
  return Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
}

function placedRows(rows) {
  return rows.length
    ? rows.map((row) => ({ ...FENCE, __xmatrix_read_row: true, ...row }))
    : [FENCE];
}

function makeAllocationRow(overrides = {}) {
  return {
    allocation_id: "allocation:1",
    run_id: "run-1",
    generation: 1,
    source_command_id: "cmd-1",
    actor_user_id: "actor-1",
    space_id: SPACE_KEY.spaceId,
    owner_user_id: SPACE_KEY.ownerUserId,
    machine_id: SPACE_KEY.machineId,
    harness: SPACE_KEY.harness,
    authorization_digest: DIGEST,
    requirements_json: { model: "model-a", unattended: false, requiredCapabilities: [] },
    request_digest: DIGEST,
    environment_version: 1,
    runtime_model: "model-a",
    state: "admitted",
    daemon_id: "daemon-1",
    connection_epoch: 1,
    process_terminal: false,
    ...overrides,
  };
}

function createHarness(answer) {
  const executed = [];
  const checkouts = [];
  const database = createAuthorityDatabase({
    connectionString: "postgres://fixture.local/xmatrix",
    shardId: "shard-0",
    applicationName: "xmatrix-registration-execution-recovery-test",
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
              if (text.includes("FROM control.entity_space_routes")) {
                return {
                  rows: [{
                    entity_kind: values[0],
                    entity_id: values[1],
                    space_id: SPACE_KEY.spaceId,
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

function isAllocationExactQuery(text) {
  return text.includes("WHERE a.allocation_id=$1 AND a.run_id=$2");
}

function answerContinuation({ text }) {
  if (text.includes("UPDATE control.registration_execution_allocations a SET state='released'")) {
    return { rows: [], rowCount: 0 };
  }
  if (isAllocationExactQuery(text)) {
    return { rows: [makeAllocationRow()], rowCount: 1 };
  }
  if (text.includes("FROM data.machine_daemons WHERE daemon_id=$1")) {
    return { rows: [{ daemon_id: "daemon-1", connection_epoch: 1, status: "online" }], rowCount: 1 };
  }
  if (text.includes("FROM control.agent_registration_environments")) {
    return { rows: [{ version: 1, declaration_json: ENVIRONMENT_DECLARATION }], rowCount: 1 };
  }
  if (text.includes("FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2 AND retired_at IS NOT NULL")) {
    return { rows: [], rowCount: 0 };
  }
  return undefined;
}

test("requireContinuation replays once on pre-COMMIT 08006/55P03 and never replays COMMIT uncertainty (XMATRIX-HUB-GE)", async () => {
  const input = {
    requestId: "req-continue",
    key: SPACE_KEY,
    runId: "run-1",
    allocationId: "allocation:1",
    authorizationDigest: DIGEST,
    hostId: "host-1",
  };

  for (const makeFailure of [originLostError, lockTimeoutError]) {
    let exactAttempts = 0;
    const { database, checkouts } = createHarness((call) => {
      if (isAllocationExactQuery(call.text)) {
        exactAttempts += 1;
        if (exactAttempts === 1) throw makeFailure();
      }
      return answerContinuation(call);
    });

    const result = await new PostgresRegistrationExecutionRepository(database).requireContinuation(input);
    assert.equal(result.allocationId, "allocation:1");
    assert.equal(result.state, "admitted");
    assert.equal(exactAttempts, 2);
    if (makeFailure === originLostError) {
      assert.ok(checkouts.some((checkout) => checkout.destroyed), "stalled checkout is destroyed before retry");
    }
  }

  let commitAttempts = 0;
  const { database: unknownCommitDb } = createHarness((call) => {
    if (call.text === "COMMIT") {
      commitAttempts += 1;
      throw originLostError();
    }
    return answerContinuation(call);
  });

  await assert.rejects(
    () => new PostgresRegistrationExecutionRepository(unknownCommitDb).requireContinuation(input),
    (error) => error instanceof DatabaseCommitUnknownError,
  );
  assert.equal(commitAttempts, 1, "COMMIT uncertainty must never be blindly replayed");
});

test("reserve, abortPreparation, admit and cancel replay once on pre-COMMIT 08006/55P03 and never replay COMMIT uncertainty", async () => {
  const cases = [
    {
      name: "reserve",
      match: "INSERT INTO control.registration_execution_allocations",
      run: (repo) => repo.reserve({
        requestId: "req-reserve",
        key: SPACE_KEY,
        runId: "run-1",
        sourceCommandId: "cmd-1",
        actorUserId: "actor-1",
        authorizationDigest: DIGEST,
        requirements: { model: "model-a", unattended: false, requiredCapabilities: [] },
      }),
      answer: ({ text }) => {
        if (text.includes("FROM control.registration_preparation_cancellations")) return { rows: [], rowCount: 0 };
        if (text.includes("FROM control.registration_execution_allocations WHERE run_id=$1")) return { rows: [], rowCount: 0 };
        if (text.includes("INSERT INTO control.registration_execution_allocations")) {
          return { rows: [makeAllocationRow({ state: "reserved" })], rowCount: 1 };
        }
        return answerContinuation({ text });
      },
    },
    {
      name: "abortPreparation",
      match: "INSERT INTO control.registration_preparation_cancellations",
      run: (repo) => repo.abortPreparation({
        requestId: "req-abort",
        key: SPACE_KEY,
        runId: "run-1",
        sourceCommandId: "cmd-1",
        actorUserId: "actor-1",
      }),
      answer: ({ text }) => {
        if (text.includes("FROM control.registration_execution_allocations WHERE run_id=$1")) return { rows: [], rowCount: 0 };
        if (text.includes("INSERT INTO control.registration_preparation_cancellations")) {
          return { rows: [{ run_id: "run-1" }], rowCount: 1 };
        }
        return undefined;
      },
    },
    {
      name: "admit",
      match: "SET state='admitted'",
      run: (repo) => repo.admit({
        requestId: "req-admit",
        allocationId: "allocation:1",
        key: SPACE_KEY,
        runId: "run-1",
        authorizationDigest: DIGEST,
        daemonId: "daemon-1",
        hostId: "host-1",
        connectionEpoch: 1,
      }),
      answer: ({ text }) => {
        if (isAllocationExactQuery(text)) {
          return { rows: [makeAllocationRow({ state: "reserved" })], rowCount: 1 };
        }
        if (text.includes("SET state='admitted'")) return { rows: [], rowCount: 1 };
        return answerContinuation({ text });
      },
    },
    {
      name: "cancel",
      match: "SET state='released',release_reason=$2",
      run: (repo) => repo.cancel({
        requestId: "req-cancel",
        allocationId: "allocation:1",
        key: SPACE_KEY,
        runId: "run-1",
        reason: "cancelled_before_start",
      }),
      answer: ({ text }) => {
        if (isAllocationExactQuery(text)) {
          return { rows: [makeAllocationRow({ state: "reserved" })], rowCount: 1 };
        }
        if (text.includes("SET state='released',release_reason=$2")) return { rows: [], rowCount: 1 };
        return undefined;
      },
    },
  ];

  for (const spec of cases) {
    for (const makeFailure of [originLostError, lockTimeoutError]) {
      let attempts = 0;
      const { database } = createHarness((call) => {
        if (call.text.includes(spec.match)) {
          attempts += 1;
          if (attempts === 1) throw makeFailure();
        }
        return spec.answer(call);
      });
      await spec.run(new PostgresRegistrationExecutionRepository(database));
      assert.equal(attempts, 2, `${spec.name} should replay once on ${makeFailure.name}`);
    }

    let commits = 0;
    const { database: commitUnknownDb } = createHarness((call) => {
      if (call.text === "COMMIT") {
        commits += 1;
        throw originLostError();
      }
      return spec.answer(call);
    });
    await assert.rejects(
      () => spec.run(new PostgresRegistrationExecutionRepository(commitUnknownDb)),
      (error) => error instanceof DatabaseCommitUnknownError,
    );
    assert.equal(commits, 1, `${spec.name} must never replay COMMIT uncertainty`);
  }
});

test("shared session recovery opens a fresh session on retry and notifies onRetry", async () => {
  let attempts = 0;
  let retries = 0;
  const { database, checkouts } = createHarness((call) => {
    if (isAllocationExactQuery(call.text)) {
      attempts += 1;
      if (attempts === 1) throw originLostError();
    }
    return answerContinuation(call);
  });
  const sharedSession = database.openSession();
  try {
    const repo = new PostgresRegistrationExecutionRepository(sharedSession, {
      onRetry: () => { retries += 1; },
    });
    const result = await repo.requireContinuation({
      requestId: "req-shared-session",
      key: SPACE_KEY,
      runId: "run-1",
      allocationId: "allocation:1",
      authorizationDigest: DIGEST,
      hostId: "host-1",
    });
    assert.equal(result.state, "admitted");
    assert.equal(attempts, 2);
    assert.equal(retries, 1);
    assert.ok(checkouts.length >= 2, "retry must take a fresh checkout instead of reusing the unusable session");
  } finally {
    await sharedSession.close();
  }
});

test("runtime getRun, getInstance and runSignedOut run lock-free single_read and recover from 08006", async () => {
  const now = new Date().toISOString();
  let runAttempts = 0;
  let instanceAttempts = 0;
  let signedOutAttempts = 0;
  const { database, executed } = createHarness(({ text }) => {
    if (text.includes("FROM data.runs r") && text.includes("LEFT JOIN data.instances i ON i.run_id=r.run_id")) {
      runAttempts += 1;
      if (runAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          run_id: "run-1",
          owner_user_id: "owner-1",
          channel_id: "channel-1",
          status: "running",
          version: 1,
          metadata_json: {},
          created_at: now,
          updated_at: now,
          instance_id: "instance-1",
        }]),
        rowCount: 1,
      };
    }
    if (text.includes("FROM data.run_agent_registrations b JOIN data.runs run ON run.run_id=b.run_id")) {
      signedOutAttempts += 1;
      if (signedOutAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          machine_id: "machine-1",
          harness: "codex",
          machine_name: "Box",
          source_message_id: null,
          source_mention: null,
          replied: true,
        }]),
        rowCount: 1,
      };
    }
    for (const [match, name] of [
      ["FROM data.run_agent_registrations b", "run_registration_access_binding_check_v1"],
      ["FROM data.channels c", "channel_capability_runtime_check_v3"],
      ["FROM data.space_members", "registration_admission_members_check_v1"],
      ["FROM data.space_agent_registration_access", "registration_admission_access_check_v1"],
    ]) {
      if (text.includes(match)) {
        assert.equal(/\bFOR\s+(?:UPDATE|SHARE)\s+OF\b/u.test(text), false, `${name} must be lock-free`);
        return {
          rows: placedRows(registeredRunRows({ name }, {
            runId: "run-1",
            spaceId: SPACE_KEY.spaceId,
            channelId: "channel-1",
            ownerUserId: SPACE_KEY.ownerUserId,
          })),
          rowCount: 1,
        };
      }
    }
    if (text.includes("FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id")) {
      instanceAttempts += 1;
      if (instanceAttempts === 1) throw originLostError();
      return {
        rows: placedRows([{
          instance_id: "instance-1",
          run_id: "run-1",
          channel_id: "channel-1",
          owner_user_id: "owner-1",
          status: "online",
          version: 1,
          created_at: now,
          updated_at: now,
          run_status: "running",
          run_metadata_json: {},
          agent_name: "Codex",
          agent_harness: "codex",
        }]),
        rowCount: 1,
      };
    }
    return undefined;
  });

  const repo = new PostgresRuntimeRepository(database);
  const runResult = await repo.getRun({
    requestId: "req-get-run",
    runId: "run-1",
    actorUserId: "owner-1",
    requireExecutionAccess: true,
  });
  assert.equal(runResult.run.runId, "run-1");
  assert.equal(runResult.registrationAdmission.allocationId, "allocation:run-1");
  assert.equal(runAttempts, 2);

  const instanceResult = await repo.getInstance({
    requestId: "req-get-instance",
    instanceId: "instance-1",
    actorUserId: "owner-1",
  });
  assert.equal(instanceResult.instance.instanceId, "instance-1");
  assert.equal(instanceAttempts, 2);

  const signedOut = await repo.signedOutRunHarness({
    requestId: "req-signed-out",
    runId: "run-1",
    actorUserId: "owner-1",
  });
  assert.equal(signedOut.signedOut.harness, "codex");
  assert.equal(signedOutAttempts, 2);

  assert.equal(
    executed.some((entry) => entry.text.startsWith("BEGIN") || entry.text === "COMMIT"),
    false,
    "getRun, getInstance and runSignedOut must skip BEGIN/COMMIT",
  );
});

test("runtime recordRunCheckout replays once on pre-COMMIT 08006/55P03 and never replays COMMIT uncertainty", async () => {
  const input = {
    requestId: "req-checkout",
    runId: "run-1",
    actorUserId: "owner-1",
    executionKey: "exec-1",
    repository: "LambdaLabsHQ/xmatrix",
  };
  for (const makeFailure of [originLostError, lockTimeoutError]) {
    let attempts = 0;
    const { database } = createHarness(({ text }) => {
      if (text.includes("UPDATE data.runs r")) {
        attempts += 1;
        if (attempts === 1) throw makeFailure();
        return { rows: [{ channel_id: "channel-1", instance_id: "instance-1" }], rowCount: 1 };
      }
      return undefined;
    });
    const updated = await new PostgresRuntimeRepository(database).recordRunCheckout(input);
    assert.deepEqual(updated, { channelId: "channel-1", instanceId: "instance-1" });
    assert.equal(attempts, 2);
  }

  let commits = 0;
  const { database: unknownDb } = createHarness(({ text }) => {
    if (text.includes("UPDATE data.runs r")) {
      return { rows: [{ channel_id: "channel-1", instance_id: "instance-1" }], rowCount: 1 };
    }
    if (text === "COMMIT") {
      commits += 1;
      throw originLostError();
    }
    return undefined;
  });
  await assert.rejects(
    () => new PostgresRuntimeRepository(unknownDb).recordRunCheckout(input),
    (error) => error instanceof DatabaseCommitUnknownError,
  );
  assert.equal(commits, 1);
});

test("PostgresAgentEnvironmentRepository reads use single_read and change replays pre-COMMIT 08006/55P03", async () => {
  let getAttempts = 0;
  let disabledAttempts = 0;
  const { database: readDb, executed } = createHarness(({ text }) => {
    if (text.includes("SELECT declaration_json,version")) {
      getAttempts += 1;
      if (getAttempts === 1) throw originLostError();
      return { rows: [{ version: 2, declaration_json: ENVIRONMENT_DECLARATION }], rowCount: 1 };
    }
    if (text.includes("FROM jsonb_to_recordset")) {
      disabledAttempts += 1;
      if (disabledAttempts === 1) throw originLostError();
      return { rows: [{ owner_user_id: PHYSICAL_KEY.ownerUserId, machine_id: PHYSICAL_KEY.machineId, harness: PHYSICAL_KEY.harness }], rowCount: 1 };
    }
    return undefined;
  });
  const readRepo = new PostgresAgentEnvironmentRepository(readDb);
  const env = await readRepo.get({ key: PHYSICAL_KEY, actorUserId: PHYSICAL_KEY.ownerUserId, requestId: "req-env-get" });
  assert.equal(env.version, 2);
  assert.equal(getAttempts, 2);
  const disabled = await readRepo.disabled({ keys: [PHYSICAL_KEY], requestId: "req-env-disabled" });
  assert.equal(disabled.length, 1);
  assert.equal(disabledAttempts, 2);
  assert.equal(executed.some((entry) => entry.text.startsWith("BEGIN") || entry.text === "COMMIT"), false);

  const changeInput = {
    key: PHYSICAL_KEY,
    actorUserId: PHYSICAL_KEY.ownerUserId,
    commandId: "cmd-env-change",
    expectedVersion: 1,
    expectedMachineVersion: 1,
    machineMaxConcurrent: 1,
    environment: ENVIRONMENT_DECLARATION,
  };
  const answerChange = ({ text }) => {
    if (text.includes("FROM data.agent_registrations r")) return { rows: [{ owner_user_id: PHYSICAL_KEY.ownerUserId }], rowCount: 1 };
    if (text.includes("FROM control.agent_environment_commands")) return { rows: [], rowCount: 0 };
    if (text.includes("SELECT version\n        FROM control.agent_registration_environments")) return { rows: [{ version: 1 }], rowCount: 1 };
    if (text.includes("INSERT INTO control.machine_execution_capacity")) return { rows: [], rowCount: 0 };
    if (text.includes("INSERT INTO control.agent_registration_environments")) return { rows: [], rowCount: 1 };
    if (text.includes("INSERT INTO control.agent_environment_commands")) return { rows: [], rowCount: 1 };
    return undefined;
  };
  for (const makeFailure of [originLostError, lockTimeoutError]) {
    let lockAttempts = 0;
    const { database } = createHarness((call) => {
      if (call.text.includes("SELECT version\n        FROM control.agent_registration_environments")) {
        lockAttempts += 1;
        if (lockAttempts === 1) throw makeFailure();
      }
      return answerChange(call);
    });
    const changed = await new PostgresAgentEnvironmentRepository(database).change(changeInput);
    assert.equal(changed.version, 2);
    assert.equal(lockAttempts, 2);
  }

  let commits = 0;
  const { database: unknownDb } = createHarness((call) => {
    if (call.text === "COMMIT") {
      commits += 1;
      throw originLostError();
    }
    return answerChange(call);
  });
  await assert.rejects(
    () => new PostgresAgentEnvironmentRepository(unknownDb).change(changeInput),
    (error) => error instanceof DatabaseCommitUnknownError,
  );
  assert.equal(commits, 1);
});
