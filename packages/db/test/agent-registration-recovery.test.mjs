import assert from "node:assert/strict";
import test from "node:test";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";

import {
  ConnectivityBreaker,
  DatabaseCommitUnknownError,
  PostgresAgentEnvironmentRepository,
  PostgresAgentRegistrationRepository,
  PostgresFirstMessageLaunchChoiceRepository,
  PostgresQuotaRetryRepository,
  PostgresRegistrationExecutionRepository,
  PostgresRegistrationLaunchRepository,
  PostgresRuntimeRepository,
  PostgresSpaceControlRepository,
  createAuthorityDatabase,
  reconcileRegistrationPreparationCancellations,
} from "../dist/index.js";
import { watchPostgresLockWait } from "../dist/postgres-lock-wait.js";
import { observeRegistrationQuota } from "../dist/registration-quota-state.js";
import {
  answerLockFreeRegisteredRun,
  createRecoveryHarness,
  lockTimeoutError,
  originLostError,
  placedRows,
} from "./recovery-harness.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { retryPool } from "./retry-pool.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const SPACE_ID = "space-1";
const CHANNEL_ID = "channel-1";
const ACTOR_ID = "user-1";
const PLACEMENT = { spaceId: SPACE_ID, shardId: "shard-0", placementEpoch: 1 };
const PHYSICAL_KEY = { ownerUserId: "owner-1", machineId: "machine-1", harness: "codex" };
const SPACE_KEY = { spaceId: SPACE_ID, ...PHYSICAL_KEY };
const LAUNCH_KEY = { spaceId: SPACE_ID, ownerUserId: ACTOR_ID, machineId: "machine-1", harness: "claude" };
const DIGEST = "a".repeat(64);
const BODY = "@claude review this";
const BODY_HASH = await digestCanonicalCloneCborV1(BODY);
const ENV_DECL = { schemaVersion: 1, enabled: true, description: "", availability: "unattended", models: ["model-a"], capabilities: [] };

const harness = (answer, appName = "xmatrix-reg-recovery-test") =>
  createRecoveryHarness(answer, { applicationName: appName, defaultSpaceId: SPACE_ID });

function assertTxFreeLockFree(executed, label) {
  assert.equal(executed.some((c) => c.text.startsWith("BEGIN") || c.text === "COMMIT" || c.text === "ROLLBACK"), false, `${label}: no BEGIN/COMMIT`);
  assert.equal(executed.some((c) => /\bFOR\s+(?:UPDATE|NO\s+KEY\s+UPDATE|SHARE|KEY\s+SHARE)\b/u.test(
    c.text.replace(/LEFT JOIN LATERAL \([\s\S]*?\) fence ON true/u, ""),
  )), false, `${label}: no row locks outside fence`);
}

function makeAllocRow(overrides = {}) {
  return {
    allocation_id: "allocation:1", run_id: "run-1", generation: 1, source_command_id: "cmd-1", actor_user_id: "actor-1",
    space_id: SPACE_KEY.spaceId, owner_user_id: SPACE_KEY.ownerUserId, machine_id: SPACE_KEY.machineId, harness: SPACE_KEY.harness,
    authorization_digest: DIGEST, requirements_json: { model: "model-a", unattended: false, requiredCapabilities: [] },
    request_digest: DIGEST, environment_version: 1, runtime_model: "model-a", state: "admitted",
    daemon_id: "daemon-1", connection_epoch: 1, process_terminal: false, ...overrides,
  };
}

const isAllocExact = (text) => text.includes("WHERE a.allocation_id=$1 AND a.run_id=$2");

function answerContinuation({ text }) {
  if (text.includes("UPDATE control.registration_execution_allocations a SET state='released'")) return { rows: [], rowCount: 0 };
  if (isAllocExact(text)) return { rows: [makeAllocRow()], rowCount: 1 };
  if (text.includes("FROM data.machine_daemons WHERE daemon_id=$1")) return { rows: [{ daemon_id: "daemon-1", connection_epoch: 1, status: "online" }], rowCount: 1 };
  if (text.includes("FROM control.agent_registration_environments")) return { rows: [{ version: 1, declaration_json: ENV_DECL }], rowCount: 1 };
  if (text.includes("FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2 AND retired_at IS NOT NULL")) return { rows: [], rowCount: 0 };
  return undefined;
}

/** Shared assertion for write operations: replays once on pre-COMMIT 08006/55P03, never replays COMMIT uncertainty. */
async function assertPreCommitReplayMatrix(specs) {
  for (const { name, match, run, answer, verify } of specs) {
    for (const makeFailure of [originLostError, lockTimeoutError]) {
      let attempts = 0;
      const { database, checkouts } = harness((call) => {
        if (call.text.includes(match)) {
          attempts += 1;
          if (attempts === 1) throw makeFailure();
        }
        return answer(call);
      });
      const out = await run(database);
      assert.equal(attempts, 2, `${name} replays once on ${makeFailure.name}`);
      if (makeFailure === originLostError) assert.ok(checkouts.some((c) => c.destroyed), `${name} destroys stalled checkout`);
      if (verify) verify(out);
    }
    let commits = 0;
    const { database: unkDb } = harness((call) => {
      if (call.text === "COMMIT") { commits += 1; throw originLostError(); }
      return answer(call);
    });
    await assert.rejects(() => run(unkDb), DatabaseCommitUnknownError);
    assert.equal(commits, 1, `${name} never replays COMMIT uncertainty`);
  }
}

// --- Execution, Runtime & Environment Recovery (HUB-GE) ---

test("execution repo writes, recordRunCheckout, and environment.change replay pre-COMMIT 08006/55P03 and refuse COMMIT replay", async () => {
  const answerReserved = (frag, fb) => (call) => (isAllocExact(call.text)
    ? { rows: [makeAllocRow({ state: "reserved" })], rowCount: 1 }
    : call.text.includes(frag) ? { rows: [], rowCount: 1 } : fb?.(call));
  const answerEnvChange = ({ text }) => (text.includes("FROM data.agent_registrations r") ? { rows: [{ owner_user_id: PHYSICAL_KEY.ownerUserId }], rowCount: 1 }
    : text.includes("FROM control.agent_environment_commands") ? { rows: [], rowCount: 0 }
    : text.includes("SELECT version\n        FROM control.agent_registration_environments") ? { rows: [{ version: 1 }], rowCount: 1 }
    : text.includes("INSERT INTO control.machine_execution_capacity") ? { rows: [], rowCount: 0 }
    : text.includes("INSERT INTO control.agent_registration_environments") || text.includes("INSERT INTO control.agent_environment_commands") ? { rows: [], rowCount: 1 }
    : undefined);

  await assertPreCommitReplayMatrix([
    {
      name: "requireContinuation", match: "WHERE a.allocation_id=$1 AND a.run_id=$2",
      run: (db) => new PostgresRegistrationExecutionRepository(db).requireContinuation({
        requestId: "req-cont", key: SPACE_KEY, runId: "run-1", allocationId: "allocation:1", authorizationDigest: DIGEST, hostId: "host-1",
      }),
      answer: answerContinuation,
      verify: (r) => assert.deepEqual([r.allocationId, r.state], ["allocation:1", "admitted"]),
    },
    {
      name: "reserve", match: "INSERT INTO control.registration_execution_allocations",
      run: (db) => new PostgresRegistrationExecutionRepository(db).reserve({
        requestId: "req-res", key: SPACE_KEY, runId: "run-1", sourceCommandId: "cmd-1", actorUserId: "actor-1",
        authorizationDigest: DIGEST, requirements: { model: "model-a", unattended: false, requiredCapabilities: [] },
      }),
      answer: (c) => (c.text.includes("FROM control.registration_preparation_cancellations") || c.text.includes("FROM control.registration_execution_allocations WHERE run_id=$1")
        ? { rows: [], rowCount: 0 }
        : c.text.includes("INSERT INTO control.registration_execution_allocations")
          ? { rows: [makeAllocRow({ state: "reserved" })], rowCount: 1 } : answerContinuation(c)),
    },
    {
      name: "abortPreparation", match: "INSERT INTO control.registration_preparation_cancellations",
      run: (db) => new PostgresRegistrationExecutionRepository(db).abortPreparation({
        requestId: "req-abort", key: SPACE_KEY, runId: "run-1", sourceCommandId: "cmd-1", actorUserId: "actor-1",
      }),
      answer: ({ text }) => (text.includes("FROM control.registration_execution_allocations WHERE run_id=$1") ? { rows: [], rowCount: 0 }
        : text.includes("INSERT INTO control.registration_preparation_cancellations") ? { rows: [{ run_id: "run-1" }], rowCount: 1 } : undefined),
    },
    {
      name: "admit", match: "SET state='admitted'",
      run: (db) => new PostgresRegistrationExecutionRepository(db).admit({
        requestId: "req-admit", allocationId: "allocation:1", key: SPACE_KEY, runId: "run-1",
        authorizationDigest: DIGEST, daemonId: "daemon-1", hostId: "host-1", connectionEpoch: 1,
      }),
      answer: answerReserved("SET state='admitted'", answerContinuation),
    },
    {
      name: "cancel", match: "SET state='released',release_reason=$2",
      run: (db) => new PostgresRegistrationExecutionRepository(db).cancel({
        requestId: "req-cancel", allocationId: "allocation:1", key: SPACE_KEY, runId: "run-1", reason: "cancelled_before_start",
      }),
      answer: answerReserved("SET state='released',release_reason=$2"),
    },
    {
      name: "recordRunCheckout", match: "UPDATE data.runs r",
      run: (db) => new PostgresRuntimeRepository(db).recordRunCheckout({
        requestId: "req-co", runId: "run-1", actorUserId: "owner-1", executionKey: "exec-1", repository: "LambdaLabsHQ/xmatrix",
      }),
      answer: ({ text }) => (text.includes("UPDATE data.runs r") ? { rows: [{ channel_id: "channel-1", instance_id: "instance-1" }], rowCount: 1 } : undefined),
      verify: (u) => assert.deepEqual(u, { channelId: "channel-1", instanceId: "instance-1" }),
    },
    {
      name: "environment.change", match: "SELECT version\n        FROM control.agent_registration_environments",
      run: (db) => new PostgresAgentEnvironmentRepository(db).change({
        key: PHYSICAL_KEY, actorUserId: PHYSICAL_KEY.ownerUserId, commandId: "cmd-env-change",
        expectedVersion: 1, expectedMachineVersion: 1, machineMaxConcurrent: 1, environment: ENV_DECL,
      }),
      answer: answerEnvChange,
      verify: (r) => assert.equal(r.version, 2),
    },
  ]);

  // Shared session retry opens fresh checkout and notifies onRetry
  let attempts = 0, retries = 0;
  const { database, checkouts } = harness((call) => {
    if (isAllocExact(call.text) && ++attempts === 1) throw originLostError();
    return answerContinuation(call);
  });
  const shared = database.openSession();
  try {
    const res = await new PostgresRegistrationExecutionRepository(shared, { onRetry: () => { retries += 1; } }).requireContinuation({
      requestId: "req-shared", key: SPACE_KEY, runId: "run-1", allocationId: "allocation:1", authorizationDigest: DIGEST, hostId: "host-1",
    });
    assert.deepEqual([res.state, attempts, retries], ["admitted", 2, 1]);
    assert.ok(checkouts.length >= 2);
  } finally { await shared.close(); }
});

test("runtime getRun/getInstance/signedOutRunHarness and environment reads run lock-free single_read and recover 08006", async () => {
  const now = new Date().toISOString();
  const hits = { run: 0, inst: 0, so: 0, envGet: 0, envDis: 0 };
  const { database, executed } = harness(({ text }) => {
    if (text.includes("FROM data.runs r") && text.includes("LEFT JOIN data.instances i ON i.run_id=r.run_id")) {
      if (++hits.run === 1) throw originLostError();
      return { rows: placedRows([{ run_id: "run-1", owner_user_id: "owner-1", channel_id: "channel-1", status: "running", version: 1, metadata_json: {}, created_at: now, updated_at: now, instance_id: "instance-1" }]), rowCount: 1 };
    }
    if (text.includes("FROM data.run_agent_registrations b JOIN data.runs run ON run.run_id=b.run_id")) {
      if (++hits.so === 1) throw originLostError();
      return { rows: placedRows([{ machine_id: "machine-1", harness: "codex", machine_name: "Box", source_message_id: null, source_mention: null, replied: true }]), rowCount: 1 };
    }
    const access = answerLockFreeRegisteredRun(text, { runId: "run-1", spaceId: SPACE_ID, channelId: CHANNEL_ID, ownerUserId: PHYSICAL_KEY.ownerUserId });
    if (access) return access;
    if (text.includes("FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id")) {
      if (++hits.inst === 1) throw originLostError();
      return { rows: placedRows([{ instance_id: "instance-1", run_id: "run-1", channel_id: "channel-1", owner_user_id: "owner-1", status: "online", version: 1, created_at: now, updated_at: now, run_status: "running", run_metadata_json: {}, agent_name: "Codex", agent_harness: "codex" }]), rowCount: 1 };
    }
    if (text.includes("SELECT declaration_json,version")) {
      if (++hits.envGet === 1) throw originLostError();
      return { rows: [{ version: 2, declaration_json: ENV_DECL }], rowCount: 1 };
    }
    if (text.includes("FROM jsonb_to_recordset")) {
      if (++hits.envDis === 1) throw originLostError();
      return { rows: [{ owner_user_id: PHYSICAL_KEY.ownerUserId, machine_id: PHYSICAL_KEY.machineId, harness: PHYSICAL_KEY.harness }], rowCount: 1 };
    }
    return undefined;
  });

  const rt = new PostgresRuntimeRepository(database);
  const runRes = await rt.getRun({ requestId: "r1", runId: "run-1", actorUserId: "owner-1", requireExecutionAccess: true });
  assert.deepEqual([runRes.run.runId, runRes.registrationAdmission.allocationId], ["run-1", "allocation:run-1"]);
  assert.equal((await rt.getInstance({ requestId: "r2", instanceId: "instance-1", actorUserId: "owner-1" })).instance.instanceId, "instance-1");
  assert.equal((await rt.signedOutRunHarness({ requestId: "r3", runId: "run-1", actorUserId: "owner-1" })).signedOut.harness, "codex");

  const env = new PostgresAgentEnvironmentRepository(database);
  assert.equal((await env.get({ key: PHYSICAL_KEY, actorUserId: PHYSICAL_KEY.ownerUserId, requestId: "r4" })).version, 2);
  assert.equal((await env.disabled({ keys: [PHYSICAL_KEY], requestId: "r5" })).length, 1);
  assert.deepEqual(Object.values(hits), [2, 2, 2, 2, 2]);
  assertTxFreeLockFree(executed, "runtime+env reads");
});

// --- Launch, Reconcile, Quota Retry, First-Message & Space Audience Recovery (HUB-GF) ---

test("launch read-source, recover, startupFallback, quota-retry, first-message, and catalog audiences run lock-free and recover 08006", async () => {
  const answerSource = ({ text }, { launch = false, priorRows = [] } = {}) => {
    if (text.includes("FROM data.channels c")) return { rows: placedRows([{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }]), rowCount: 1 };
    if (text.includes("FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3")) {
      return { rows: placedRows([{ author_kind: "user", author_id: ACTOR_ID, timeline_sequence: 7, body_hash: BODY_HASH, input_version: 1, agent_invocation_targets_json: { launch } }]), rowCount: 1 };
    }
    if (text.includes("FROM data.page_co_writing") || text.includes("FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY")) return { rows: placedRows([]), rowCount: 1 };
    if (text.includes("SELECT command_id,launch_request_json,source_body_hash")) return { rows: placedRows(priorRows), rowCount: 1 };
    return undefined;
  };

  for (const [label, match] of [
    ["channel capability", "FROM data.channels c"],
    ["source message", "FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3"],
    ["writesPage", "FROM data.page_co_writing"],
    ["hasPriorIntents", "FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY"],
  ]) {
    let hits = 0;
    const { database, executed, checkouts } = harness((c) => {
      if (c.text.includes(match) && ++hits === 1) throw originLostError();
      return answerSource(c);
    });
    const res = await new PostgresRegistrationLaunchRepository(database, database, PLACEMENT).dispatchFromMessage({
      commandId: "registration-launch:msg-1", actorUserId: ACTOR_ID, channelId: CHANNEL_ID, sourceMessageId: "msg-1", body: BODY,
    });
    assert.deepEqual([res.selectionCount, res.rejected, hits], [1, [{ selectionIndex: 0, code: "launch_not_requested", sourceMention: "@claude" }], 2], label);
    assert.ok(checkouts.some((c) => c.destroyed));
    assertTxFreeLockFree(executed, label);
  }

  // recoverFromMessage & startupFallbackOrigin
  let recHits = 0;
  const recH = harness((c) => { if (c.text.includes("SELECT command_id,launch_request_json,source_body_hash") && ++recHits === 1) throw originLostError(); return answerSource(c); });
  assert.equal(await new PostgresRegistrationLaunchRepository(recH.database, recH.database, PLACEMENT).recoverFromMessage({
    commandId: "registration-launch:msg-1:0", actorUserId: ACTOR_ID, channelId: CHANNEL_ID, sourceMessageId: "msg-1", selectionIndex: 0, body: BODY,
  }), undefined);
  assert.equal(recHits, 2);
  assertTxFreeLockFree(recH.executed, "recoverFromMessage");

  const autoBody = "@auto fix this", autoHash = await digestCanonicalCloneCborV1(autoBody);
  let fbHits = 0;
  const fbH = harness(({ text }) => (text.includes("FROM data.registration_launch_intents intent JOIN data.messages message")
    ? { rows: placedRows([{ actor_user_id: ACTOR_ID, source_message_id: "msg-auto", selection_index: 0, owner_user_id: ACTOR_ID, machine_id: "machine-1", harness: "claude", timeline_sequence: "7" }]), rowCount: 1 }
    : text.includes("FROM data.channels c") ? { rows: placedRows([{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }]), rowCount: 1 }
    : text.includes("FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3")
      ? (++fbHits === 1 ? (() => { throw originLostError(); })()
        : { rows: placedRows([{ author_kind: "user", author_id: ACTOR_ID, timeline_sequence: 7, body_hash: autoHash, input_version: 1, agent_invocation_targets_json: { launch: true } }]), rowCount: 1 })
      : undefined));
  assert.equal((await new PostgresRegistrationLaunchRepository(fbH.database, fbH.database, PLACEMENT).startupFallbackOrigin({
    commandId: "startup-fallback:run-1", channelId: CHANNEL_ID, runId: "run-1", readBody: async () => autoBody,
  }))?.sourceMessageId, "msg-auto");
  assert.equal(fbHits, 2);
  assertTxFreeLockFree(fbH.executed, "startupFallbackOrigin");

  // quota-retry.read, first-message-launch auto-eligible/fail, channelCatalogChangeAudiences
  let qrHits = 0, eligHits = 0, failHits = 0, audHits = 0;
  const qrH = harness(({ text }) => (text.includes("FROM data.channels c")
    ? { rows: placedRows([{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }]), rowCount: 1 }
    : text.includes("FROM data.agent_quota_retries q JOIN data.channels c")
      ? (++qrHits === 1 ? (() => { throw originLostError(); })()
        : { rows: placedRows([{ retry_id: "retry-1", actor_user_id: ACTOR_ID, state: "waiting", current: true, authorized: true, expires_at: new Date(Date.now() + 60_000).toISOString(), next_check_at: null, last_error_code: null }]), rowCount: 1 })
      : undefined));
  assert.equal((await new PostgresQuotaRetryRepository(qrH.database, PLACEMENT).read({ channelId: CHANNEL_ID, actorUserId: ACTOR_ID, id: "retry-1" })).state, "waiting");
  assert.equal(qrHits, 2);
  assertTxFreeLockFree(qrH.executed, "quota-retry.read");

  const fmH = harness(({ text }) => (text.includes("FROM data.instances WHERE channel_id=$1")
    ? (++eligHits === 1 ? (() => { throw originLostError(); })() : { rows: placedRows([]), rowCount: 1 })
    : text.includes("UPDATE data.first_message_launch_choices")
      ? (++failHits === 1 ? (() => { throw lockTimeoutError(); })() : { rows: [], rowCount: 1 }) : undefined));
  const fmRepo = new PostgresFirstMessageLaunchChoiceRepository(fmH.database, PLACEMENT);
  assert.equal(await fmRepo.isChannelEligibleForAutoSummon({ requestId: "e", channelId: CHANNEL_ID }), true);
  assert.equal(eligHits, 2);
  assertTxFreeLockFree(fmH.executed, "first-message-launch.auto-eligible");
  await fmRepo.fail({ requestId: "f", channelId: CHANNEL_ID, messageId: "msg-1", failureCode: "unavailable" });
  assert.equal(failHits, 2);

  const audH = harness(({ text }) => (text.includes("FROM data.space_control_heads h")
    ? (++audHits === 1 ? (() => { throw originLostError(); })() : { rows: placedRows([{ commit_sequence: 42, user_id: "user-1" }, { commit_sequence: 42, user_id: "user-2" }]), rowCount: 2 })
    : undefined));
  assert.deepEqual(await new PostgresSpaceControlRepository(audH.database, "shard-0").channelCatalogChangeAudiences({ requestId: "c", spaceIds: [SPACE_ID] }),
    [{ spaceId: SPACE_ID, revision: 42, recipientUserIds: ["user-1", "user-2"] }]);
  assert.equal(audHits, 2);
  assert.ok(audH.checkouts.some((c) => c.destroyed));
  assertTxFreeLockFree(audH.executed, "channelCatalogChangeAudiences");
});

test("prepare replays stage/workspace/commit before COMMIT, refuses COMMIT replay, and reconcile replays safely", async () => {
  const stagedRow = {
    run_id: "channel-1:i1:r1", instance_id: "channel-1:i1", launch_id: "launch-1", execution_key: "exec-1",
    control_id: "ctrl-1", authorization_digest: DIGEST, request_digest: "", state: "preparing", display_name: "Claude",
    source_revision: 1, source_body_hash: BODY_HASH, grant_revision: 1, grant_execution_revision: 1,
    policy_revision: 1, policy_execution_revision: 1,
    resources_json: { workspaces: [], models: ["claude-sonnet-5"], capabilities: [] }, configuration_json: { workspaceReferences: [] },
  };
  const envDeclaration = { schemaVersion: 1, enabled: true, description: "", availability: "unattended",
    models: ["claude-sonnet-5"], capabilities: [], launch: { runtime: "claude", runtimeArgs: [], access: "full" } };
  const makePrepare = ({ failStageWith, failWorkspaceWith, failCommitWith, failAtCommit = false } = {}) => {
    let stageHits = 0, stageCommitted = false, workspaceHits = 0, commitHits = 0;
    const resources = { workspaces: [], models: ["claude-sonnet-5"], capabilities: [] };
    const answer = ({ text, values }) => {
      if (text === "COMMIT") { if (failAtCommit && commitHits > 0) throw originLostError(); return { rows: [], rowCount: 0 }; }
      if (text.includes("FROM data.channels c")) return { rows: [{ channel_id: CHANNEL_ID, space_id: SPACE_ID, mode: "open", metadata_json: {}, version: 1 }], rowCount: 1 };
      if (text.includes("FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3")) return { rows: [{ author_kind: "user", author_id: ACTOR_ID, timeline_sequence: 1, body_hash: BODY_HASH, input_version: 1, agent_invocation_targets_json: { launch: true } }], rowCount: 1 };
      if (text.includes("FROM data.registration_launch_intents") && text.includes("WHERE actor_user_id=$1 AND command_id=$2 FOR UPDATE")) {
        if (!stageCommitted) return { rows: [], rowCount: 0 };
        if (++commitHits === 1 && failCommitWith) throw failCommitWith();
        return { rows: [stagedRow], rowCount: 1 };
      }
      if (text.includes("FROM data.space_agent_registrations WHERE")) return { rows: [{ display_name: "Claude", configuration_json: { workspaceReferences: [] } }], rowCount: 1 };
      if (text.includes("FROM data.space_agent_registration_access")) return { rows: [{ space_id: SPACE_ID, owner_user_id: ACTOR_ID, machine_id: LAUNCH_KEY.machineId, harness: LAUNCH_KEY.harness, grant_state: "active", grant_revision: 1, grant_execution_revision: 1, grant_limits: resources, policy_state: "enabled", policy_revision: 1, policy_execution_revision: 1, policy_limits: resources }], rowCount: 1 };
      if (text.includes("FROM data.space_members")) return { rows: registeredRunRows({ name: "registration_admission_members_v2" }, { runId: stagedRow.run_id, spaceId: SPACE_ID, channelId: CHANNEL_ID, ownerUserId: ACTOR_ID, actorUserId: ACTOR_ID, machineId: LAUNCH_KEY.machineId, harness: LAUNCH_KEY.harness }), rowCount: 1 };
      if (text.includes("natural_key_counters")) return { rows: [{ last_value: 1 }], rowCount: 1 };
      if (text.includes("INSERT INTO data.registration_launch_intents")) {
        if (++stageHits === 1 && failStageWith) throw failStageWith();
        stagedRow.request_digest = values[2]; stageCommitted = true; return { rows: [stagedRow], rowCount: 1 };
      }
      if (text.includes("FROM control.agent_registration_environments")) return { rows: [{ version: 7, declaration_json: envDeclaration }], rowCount: 1 };
      if (text.includes("INSERT INTO control.registration_execution_allocations")) return { rows: [{ allocation_id: "alloc-1", run_id: stagedRow.run_id, generation: 1, state: "reserved", runtime_model: "claude-sonnet-5", environment_version: 7 }], rowCount: 1 };
      if (text.includes("FROM data.machine_daemons daemon")) {
        assert.equal(/\bFOR\s+SHARE\b/u.test(text), false);
        if (++workspaceHits === 1 && failWorkspaceWith) throw failWorkspaceWith();
        return { rows: [{ hostname: "workstation", reconnect_wait_until: null, managed_repo: true }], rowCount: 1 };
      }
      if (text.includes("FROM data.messages message") && text.includes("WHERE message.space_id=$1")) return { rows: [{ entity_version: 1, input_version: 1, body_hash: BODY_HASH, timeline_sequence: 1, effective_author_kind: "user" }], rowCount: 1 };
      if (text.includes("data.space_control_heads")) return { rows: [{ commit_sequence: 1 }], rowCount: 1 };
      if (/INSERT INTO data\.(?:natural_key_reservations|runs|run_agent_registrations|instances|agent_launches|outbox)|UPDATE data\.registration_launch_intents SET|data\.channel_runtime_commits/u.test(text)) return { rows: [], rowCount: 1 };
      if (/FROM (?:data\.(?:registration_launch_intents|natural_key_reservations|machines|space_rules|app_connector_connections|spaces)|control\.(?:registration_preparation_cancellations|registration_execution_allocations))|UPDATE (?:data\.agent_quota_retries|control\.registration_execution_allocations)/u.test(text)) return { rows: [], rowCount: 0 };
      return undefined;
    };
    return { answer, counts: () => ({ stageHits, workspaceHits, commitHits }) };
  };
  const req = { commandId: "cmd-prepare-recovery", actorUserId: ACTOR_ID, channelId: CHANNEL_ID, sourceMessageId: "msg-1",
    selectionIndex: 0, body: BODY, key: LAUNCH_KEY, requirements: { harness: "claude", model: "claude-sonnet-5", unattended: false, requiredCapabilities: [] } };
  for (const [label, opts, exp] of [
    ["stage 08006", { failStageWith: originLostError }, { stageHits: 2, workspaceHits: 1, commitHits: 1 }],
    ["stage 55P03", { failStageWith: lockTimeoutError }, { stageHits: 2, workspaceHits: 1, commitHits: 1 }],
    ["workspace 08006", { failWorkspaceWith: originLostError }, { stageHits: 1, workspaceHits: 2, commitHits: 1 }],
    ["commit 08006", { failCommitWith: originLostError }, { stageHits: 1, workspaceHits: 1, commitHits: 2 }],
    ["commit 55P03", { failCommitWith: lockTimeoutError }, { stageHits: 1, workspaceHits: 1, commitHits: 2 }],
  ]) {
    const s = makePrepare(opts);
    const { database } = harness(s.answer);
    const res = await new PostgresRegistrationLaunchRepository(database, database, PLACEMENT).prepare(req);
    assert.deepEqual([res.runId, res.launchId], [stagedRow.run_id, stagedRow.launch_id], label);
    assert.deepEqual(s.counts(), exp, label);
  }
  const unk = makePrepare({ failAtCommit: true });
  await assert.rejects(() => new PostgresRegistrationLaunchRepository(harness(unk.answer).database, harness(unk.answer).database, PLACEMENT).prepare(req), DatabaseCommitUnknownError);

  // Reconcile preparation cancellations
  let recheckHits = 0, pendingHits = 0, confirmHits = 0;
  const { database: recDb } = harness(({ text }) => (text.includes("FROM data.channels c WHERE c.channel_id=$1")
    ? (++recheckHits === 1 ? (() => { throw lockTimeoutError(); })() : { rows: [{ "?column?": 1 }], rowCount: 1 })
    : text.includes("AS abandoned FROM data.registration_launch_intents") ? { rows: [], rowCount: 0 }
    : text.includes("FROM data.registration_launch_intents p WHERE channel_id=$1 AND state='aborted'")
      ? (++pendingHits === 1 ? (() => { throw originLostError(); })()
        : { rows: [{ command_id: "cmd-1", run_id: "run-1", actor_user_id: ACTOR_ID, space_id: SPACE_ID, owner_user_id: ACTOR_ID, machine_id: LAUNCH_KEY.machineId, harness: LAUNCH_KEY.harness }], rowCount: 1 })
    : text.includes("INSERT INTO control.registration_preparation_cancellations") ? { rows: [{ run_id: "run-1" }], rowCount: 1 }
    : text.includes("FROM control.registration_execution_allocations WHERE run_id=$1") ? { rows: [], rowCount: 0 }
    : text.includes("UPDATE data.registration_launch_intents SET cancellation_completed=TRUE")
      ? (++confirmHits === 1 ? (() => { throw originLostError(); })() : { rows: [], rowCount: 1 })
    : undefined));
  assert.equal(await reconcileRegistrationPreparationCancellations(recDb, recDb, CHANNEL_ID), 1);
  assert.deepEqual([recheckHits, pendingHits, confirmHits], [2, 2, 2]);
});

// --- Catalog Listing & Quota Observation Recovery (HUB-FK/FN) ---

test("registration catalog recovers lost page/label reads and tolerates legacy zcode backends", async () => {
  const pl = { spaceId: SPACE_ID, shardId: "shard-0", placementEpoch: 2 };
  const listing = { spaceId: SPACE_ID, actorUserId: "owner", requestId: "catalog-recovery" };
  const catalogRow = {
    __xmatrix_fence_shard_id: "shard-0", __xmatrix_fence_placement_epoch: 2, __xmatrix_fence_state: "active",
    __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: true, shard_id: "shard-0", placement_epoch: 2,
    state: "active", target_shard_id: null, role: "member", reader_role: "member", owner_user_id: "owner",
    machine_id: "machine", harness: "codex", display_name: "Agent", configuration_json: { workspaceReferences: [] },
    version: 1, current_owner: "owner", grant_state: "active", policy_state: "enabled",
  };
  for (const phase of ["page", "labels"]) {
    for (const repeat of [false, true]) {
      const second = new Error("Query read timeout");
      const fake = retryPool(phase === "page" ? /space_agent_registrations/u : /jsonb_to_recordset/u,
        [new Error("Query read timeout"), ...(repeat ? [second] : [])], undefined, [], [catalogRow]);
      const db = createAuthorityDatabase({ connectionString: "postgres://example.invalid/xmatrix", shardId: "shard-0", poolFactory: fake.factory, connectivityBreaker: new ConnectivityBreaker("shard-0") });
      const session = db.openSession();
      const read = () => new PostgresAgentRegistrationRepository(session, pl).list(listing);
      if (repeat) await assert.rejects(read, (e) => e === second);
      else {
        const page = await read();
        assert.deepEqual([page.registrations[0].displayName, page.registrations[0].canConfigureSpace, page.nextCursor], ["Agent", false, null]);
      }
      await session.close();
      assert.equal(fake.clients.length, 2);
      assert.equal(fake.clients[0].releases[0], true);
      assert.equal(fake.clients.filter((c) => c.releases[0] === true).length, repeat ? 2 : 1);
      assert.equal(fake.clients.flatMap((c) => c.queries).length, repeat && phase === "page" ? 2 : 3);
    }
  }

  const labelRow = { owner: "owner", machine: "machine", harness: "zcode", name: "Workstation", online: false,
    declaration_json: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "interactive", capabilities: [], launch: { runtime: "zcode", runtimeArgs: [], backend: "zcode-app" } } };
  const zDb = createAuthorityDatabase({
    connectionString: "postgres://example.invalid/xmatrix", shardId: "shard-0", connectivityBreaker: new ConnectivityBreaker("shard-0"),
    poolFactory: () => ({ async connect() { return { async query(i) { const rows = (typeof i === "string" ? i : i.text).includes("jsonb_to_recordset") ? [labelRow] : [{ ...catalogRow, harness: "zcode", display_name: "zcode" }]; return { rows, rowCount: rows.length }; }, release() {} }; }, async end() {} }),
  });
  const s = zDb.openSession();
  const page = await new PostgresAgentRegistrationRepository(s, pl).list(listing);
  await s.close();
  assert.deepEqual([page.registrations.length, page.registrations[0].key.harness, page.registrations[0].machineName], [1, "zcode", "Workstation"]);
});

test("observeRegistrationQuota replays wire/55P03 once, refuses non-lock replay, and samples pool advisory lock (HUB-FK/FN)", async () => {
  const key = { ownerUserId: "owner", machineId: "m1", harness: "codex" };
  const usage = { quotaSource: "provider_api", quotaObservedAt: new Date(Date.now() - 60_000).toISOString(),
    quotaUsages: [{ label: "5h", percent: 20, resetAt: new Date(Date.now() + 3_600_000).toISOString() }] };
  const rowsFor = (t) => (/AS quota_pool_id/u.test(t) ? [{ quota_pool_id: "default" }] : /RETURNING 1 AS inserted/u.test(t) ? [{ inserted: 1 }] : []);

  for (const [label, match, makeErr] of [
    ["wire", /registration_quota|advisory_xact_lock|agent_registration_environments/u, () => new Error("Connection terminated unexpectedly")],
    ["lock", /pg_advisory_xact_lock/u, () => Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" })],
  ]) {
    const ok = wireRecoveryDatabase("write", [makeErr()], { phaseForQuery: (t) => (match.test(t) ? "write" : "sql"), rowsForQuery: rowsFor });
    assert.equal(await observeRegistrationQuota(ok.database, key, usage, label), false);
    assert.equal(ok.pools.length, 2);
    assert.ok(!ok.pools[0].queries.includes("COMMIT") && ok.pools[1].queries.at(-1) === "COMMIT");
    if (label === "lock") assert.ok(ok.pools[0].queries.some((t) => /pg_advisory_xact_lock/u.test(t)));

    const second = makeErr();
    const exh = wireRecoveryDatabase("write", [makeErr(), second], { phaseForQuery: (t) => (match.test(t) ? "write" : "sql"), rowsForQuery: rowsFor });
    await assert.rejects(() => observeRegistrationQuota(exh.database, key, usage, `${label}-exh`), (e) => e === second);
    assert.equal(exh.pools.length, 2);
    assert.ok(exh.pools.every((p) => !p.queries.includes("COMMIT")));
  }

  const answered = Object.assign(new Error("duplicate key"), { code: "23505" });
  const noReplay = wireRecoveryDatabase("write", [answered], { phaseForQuery: (t) => (/pg_advisory_xact_lock/u.test(t) ? "write" : "sql"), rowsForQuery: rowsFor });
  await assert.rejects(() => observeRegistrationQuota(noReplay.database, key, usage, "ans"), (e) => e === answered);
  assert.equal(noReplay.pools.length, 1);

  const opts = { connectionString: "postgres://fixture", lockTimeoutMs: 2_000, clientFactory() { throw new Error("must not open"); } };
  const finish = watchPostgresLockWait("registration_quota_pools_lock_v1", 42, opts);
  assert.equal(typeof finish, "function");
  assert.equal(await finish(), undefined);
  assert.equal(watchPostgresLockWait("registration_quota_pools_lock_v1", undefined, opts), undefined);
  assert.equal(watchPostgresLockWait("registration_quota_observe_insert_v2", 42, opts), undefined);
});
