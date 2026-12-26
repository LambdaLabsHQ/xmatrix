import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";

import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  ConnectivityBreaker,
  DatabaseCommitUnknownError,
  MachineControlError,
  PostgresMachineControlRepository,
  PostgresMachineLifecycleRepository,
  databaseFailureEvidence,
  readHarnessActionStatus,
  rejoinMachine,
  retireMachine,
} from "../dist/index.js";
import { MACHINE_RESOURCE_HISTORY_BATCH_MAX, machineResourceHistorySamples } from "../dist/machine-control.js";
import { historicalDaemonIds } from "./machine-identity.fixture.mjs";
import { assertControlError, makeRoutedDb } from "./unit-helpers.fixture.mjs";
import { placedChannel, recordingDatabase as database } from "./recording-database.fixture.mjs";
import { wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const AT0 = new Date("2026-08-30T00:00:00.000Z");
const AT1 = new Date("2026-08-30T00:00:01.000Z");
const LEASE_OWNER = "machine-daemon:user-1:machine-1:host-1:epoch:1";
const daemon = {
  daemon_id: "daemon-1", owner_user_id: "user-1", owner_email: "one@example.com",
  machine_id: "machine-1", hostname: "host-1", display_name: null,
  status: "online", capabilities_json: [], metadata_json: {}, connection_epoch: 1,
  version: 2, created_at: AT0, updated_at: AT1,
};

const userPrincipal = (id = "user-1") => ({ kind: "user", id });
const machinePrincipal = (o = {}) => ({ kind: "machine", id: "machine-daemon:user-1:machine-1:host-1", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", ...o });
const baseCmd = (o = {}) => ({ ownerUserId: "user-1", ownerEmail: "one@example.com", machineId: "machine-1", hostId: "host-1", daemonId: "daemon-1", payload: {}, ...o });
const enrollReq = (o = {}) => baseCmd({ commandId: "enroll-1", action: "enroll", metadata: {}, capabilities: [], principal: userPrincipal(), ...o });
const relayReq = (leaseOwner = LEASE_OWNER, o = {}) => baseCmd({
  connectionEpoch: 1, leaseMs: 60_000,
  relayLease: { leaseOwner, leaseGeneration: 1, entityVersion: 2, daemonEpoch: 1 },
  principal: machinePrincipal(), ...o,
});
const leasedRow = (leaseOwner = LEASE_OWNER, o = {}) => ({
  command_id: "spawn-1", owner_user_id: "user-1", machine_id: "machine-1", hostname: "host-1",
  command_type: "spawn", payload_json: {}, status: "leased",
  lease_owner: leaseOwner, lease_generation: 1, version: 2,
  lease_until: new Date("2099-08-30T00:01:00.000Z"), lease_live: true, ...o,
});
const spawnPayload = (suffix = "1", extra = {}) => ({
  type: "machine_spawn_agent", requestId: `spawn-${suffix}`, launchId: `launch-${suffix}`,
  spaceId: "space-1", runId: `run-${suffix}`, instanceId: `instance-${suffix}`,
  executionKey: `execution-${suffix}`, channelId: "channel-1", identityId: `agent-${suffix}`,
  workspace: { canonicalCwd: "/workspace/one" }, ...extra,
});
const repo = (db) => new PostgresMachineControlRepository(db);
const runCmd = (db, input) => repo(db).command(input);
const hasCall = (db, name) => db.calls.some((c) => c.name === name);
const findCall = (db, name) => db.calls.find((c) => c.name === name);
const countCalls = (db, name) => db.calls.filter((c) => c.name === name).length;

const lockedDaemonDb = (routes = {}, d = daemon) =>
  makeRoutedDb(routes, (q) => (q.name.startsWith("machine_control_daemon_lock_") ? (d ? [d] : []) : []));
const leaseDb = (cmd, routes = {}, d = daemon) =>
  lockedDaemonDb({ machine_control_lease_lock_v4: [cmd], machine_control_complete_open_v1: [cmd], ...routes }, d);

test("enrollment migrates pre-SHA daemons, recovers audit evidence, and fences conflicts/auth", async () => {
  const ownerUserId = "user-1", machineId = `machine:${"b".repeat(64)}`, hostId = "Workstation";
  const { oldId, daemonId } = historicalDaemonIds(ownerUserId, machineId, hostId);
  const historical = { ...daemon, daemon_id: oldId, machine_id: machineId, hostname: hostId, connection_epoch: 19 };
  let current, recoveredId = oldId;
  const db = makeRoutedDb({
    machine_control_legacy_key_lock_v1: [historical],
    machine_control_legacy_key_move_v1: () => [current = { ...historical, daemon_id: daemonId }],
    machine_control_legacy_enrollment_move_v1: () => { recoveredId = daemonId; return []; },
    machine_control_enrollment_recovery_v1: () => [{ daemon_id: recoveredId, owner_user_id: ownerUserId, action: "enroll", created_at: historical.created_at }],
  }, (q) => (q.name.startsWith("machine_control_daemon_lock_") && current ? [current] : []));
  const input = enrollReq({ commandId: "enroll-old", machineId, hostId, daemonId });
  const first = await runCmd(db, input);
  assert.deepEqual([first.daemon.id, first.connectionEpoch, first.audit.recovered], [daemonId, 19, true]);
  assert.deepEqual(findCall(db, "machine_control_legacy_allocation_move_v1").values, [oldId, daemonId, ownerUserId, machineId]);
  assert.deepEqual(findCall(db, "machine_control_legacy_activation_move_v1").values, [oldId, daemonId]);
  assert.deepEqual(await runCmd(db, input), first);
  assert.equal(countCalls(db, "machine_control_legacy_key_move_v1"), 1);

  for (const rows of [[{ ...historical, daemon_id: "daemon:wrong" }], [historical, historical]]) {
    const rejected = makeRoutedDb({ machine_control_legacy_key_lock_v1: rows });
    await assertControlError(() => runCmd(rejected, input), { code: "machine_identity_conflict" });
    assert.equal(hasCall(rejected, "machine_control_legacy_key_move_v1"), false);
  }
  await assertControlError(() => runCmd(database(() => { throw new Error("must reject"); }), { ...input, principal: userPrincipal("another-user") }), { code: "forbidden" });

  // Connect establishes 30d replay + epoch
  const connDb = makeRoutedDb({ machine_control_daemon_create_v2: [daemon] });
  const conn = await runCmd(connDb, baseCmd({ commandId: "connect-1", action: "connect", metadata: {}, capabilities: [], principal: machinePrincipal() }));
  assert.deepEqual([conn.connectionEpoch, conn.daemon.id, conn.daemon.connectedAt], [1, "daemon-1", AT0.toISOString()]);
  const replay = findCall(connDb, "machine_control_replay_write_v1");
  assert.equal(Date.parse(replay.values[7]) - Date.parse(replay.values[6]), 30 * 86_400_000);

  // Enroll recovers audit evidence and rejects mismatched daemon id
  const recDb = lockedDaemonDb({ machine_control_enrollment_recovery_v1: [{ daemon_id: "daemon-1", owner_user_id: "user-1", action: "enroll", event_type: null, created_at: AT0 }] });
  const recVal = await runCmd(recDb, enrollReq());
  assert.deepEqual([recVal.reused, recVal.daemon.id, recVal.audit], [true, "daemon-1", { commandId: "enroll-1", action: "enroll", at: AT0.toISOString(), persisted: true, recovered: true }]);
  for (const n of ["machine_control_enrollment_audit_v1", "machine_control_replay_write_v1", "machine_control_daemon_update_v3"]) assert.equal(hasCall(recDb, n), false);
  const badRecDb = lockedDaemonDb({ machine_control_enrollment_recovery_v1: [{ daemon_id: "another-daemon", owner_user_id: "user-1", action: "enroll", event_type: null, created_at: AT0 }] });
  await assertControlError(() => runCmd(badRecDb, enrollReq()), { ErrorClass: MachineControlError, code: "idempotency_mismatch" });
  assert.equal(hasCall(badRecDb, "machine_control_enrollment_audit_v1"), false);
});

test("Command issuance matrix validates capability, epoch, expiry, and payload shape (quota_probe, sleep, text_task)", async () => {
  const probePayload = {
    type: "machine_quota_probe", requestId: "probe-1",
    probe: { requestId: "probe-1", connectionEpoch: 1, targets: [{ targetId: "registration:codex", configurationDigest: "a".repeat(64) }] },
  };
  const sleepPayload = { type: "machine_sleep_agent", requestId: "sleep-1", runId: "run-1", executionKey: "execution-1", instanceId: "instance-1", idleForMillis: 1_790_000_000_000 };
  const textPayload = { type: "machine_text_task", requestId: "about-1", presetId: "codex", instruction: "Summarize", input: "Hello", model: "gpt-5.1-codex-mini", effort: "low" };

  for (const spec of [
    {
      type: "quota_probe", controlId: "probe-1", capQuery: "machine_quota_probe_epoch_v3", capValues: ["user-1", "machine-1", 1],
      unavailableCode: "invalid_quota_probe", invalidCode: "invalid_quota_probe", payload: probePayload,
      invalidPatches: [{ token: "must-not-be-accepted" }], expectedExpiryMs: 25_000,
    },
    {
      type: "sleep", controlId: "sleep-1", capQuery: "machine_sleep_daemon_v1", capValues: ["user-1", "machine-1", "machine_sleep_agent_v1"],
      unavailableCode: "sleep_unavailable", invalidCode: "invalid_sleep_command", payload: sleepPayload,
      invalidPatches: [{ idleForMillis: -1 }, { runId: "" }, { reason: "extra" }],
    },
    {
      type: "text_task", controlId: "about-1", capQuery: "machine_text_task_daemon_v1",
      unavailableCode: null, invalidCode: "invalid_text_task", payload: textPayload,
      invalidPatches: [
        { extra: "disallowed" },
        { model: "bad model with spaces" },
        { effort: "" },
        { input: "x".repeat(256 * 1024 + 1) },
      ],
    },
  ]) {
    const make = (capable) => lockedDaemonDb({
      [spec.capQuery]: capable ? [{}] : [],
      machine_control_issue_v1: [{ command_id: spec.controlId }],
    });
    const req = (payload = spec.payload) => baseCmd({
      commandId: `issue-${spec.type}`, action: "issue", controlId: spec.controlId, commandType: spec.type,
      principal: userPrincipal(), payload,
    });
    const db = make(true);
    await runCmd(db, req());
    const issue = findCall(db, "machine_control_issue_v1");
    assert.ok(issue, spec.type);
    if (spec.expectedExpiryMs) assert.equal(Date.parse(issue.values[7]) - Date.parse(issue.values[6]), spec.expectedExpiryMs);
    if (spec.capValues) assert.deepEqual(findCall(db, spec.capQuery).values, spec.capValues);
    if (spec.unavailableCode) {
      const absent = make(false);
      await assertControlError(() => runCmd(absent, req()), { code: spec.unavailableCode });
      assert.equal(hasCall(absent, "machine_control_issue_v1"), false);
    }
    for (const patch of spec.invalidPatches) {
      await assertControlError(() => runCmd(make(true), req({ ...spec.payload, ...patch })), { code: spec.invalidCode });
    }
  }
  await assertControlError(
    () => runCmd(
      lockedDaemonDb({ machine_text_task_daemon_v1: [{}] }),
      baseCmd({
        commandId: "issue-text-task-oversized",
        action: "issue",
        controlId: "about-1",
        commandType: "text_task",
        principal: userPrincipal(),
        payload: { ...textPayload, input: "x".repeat(256 * 1024 + 1) },
      }),
    ),
    { code: "invalid_text_task", message: /Text task input is too long/u },
  );
  const extendedDb = lockedDaemonDb({ machine_text_task_daemon_v1: [{}], machine_control_issue_v1: [{ command_id: "about-2" }] });
  await runCmd(extendedDb, baseCmd({
    commandId: "issue-text-task-antigravity", action: "issue", controlId: "about-2", commandType: "text_task",
    principal: userPrincipal(), payload: { ...textPayload, requestId: "about-2", presetId: "antigravity" },
  }));
  assert.deepEqual(findCall(extendedDb, "machine_text_task_daemon_v1").values, ["user-1", "machine-1", "machine_text_task_extended_v1"]);
  await assertControlError(
    () => runCmd(lockedDaemonDb({ machine_text_task_daemon_v1: [] }), baseCmd({
      commandId: "issue-text-task-antigravity-old-daemon", action: "issue", controlId: "about-3", commandType: "text_task",
      principal: userPrincipal(), payload: { ...textPayload, requestId: "about-3", presetId: "antigravity" },
    })),
    { code: "text_task_unavailable" },
  );
  // Universal ACP harnesses (e.g. opencode/cursor) require machine_text_task_v2.
  const universalDb = lockedDaemonDb({ machine_text_task_daemon_v1: [{}], machine_control_issue_v1: [{ command_id: "about-4" }] });
  await runCmd(universalDb, baseCmd({
    commandId: "issue-text-task-opencode", action: "issue", controlId: "about-4", commandType: "text_task",
    principal: userPrincipal(), payload: { ...textPayload, requestId: "about-4", presetId: "opencode" },
  }));
  assert.deepEqual(findCall(universalDb, "machine_text_task_daemon_v1").values, ["user-1", "machine-1", "machine_text_task_v2"]);
  await assertControlError(
    () => runCmd(lockedDaemonDb({ machine_text_task_daemon_v1: [] }), baseCmd({
      commandId: "issue-text-task-opencode-old-daemon", action: "issue", controlId: "about-5", commandType: "text_task",
      principal: userPrincipal(), payload: { ...textPayload, requestId: "about-5", presetId: "opencode" },
    })),
    { code: "text_task_unavailable" },
  );
});

test("Quota and sleep completions validate every protocol check and record eligible pool readings", async () => {
  const target = { targetId: "registration:codex", configurationDigest: "a".repeat(64) };
  const probe = { requestId: "probe-1", connectionEpoch: 1, targets: [target] };
  const unavailable = { ...target, status: "unavailable", reason: "provider_unavailable" };
  const payload = { type: "machine_quota_probe_result", requestId: "probe-1", probe: { requestId: "probe-1", connectionEpoch: 1, results: [unavailable] } };
  const lease = { leaseOwner: "owner-1", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 1 };
  const qIn = relayReq("owner-1", { commandId: "complete-probe", action: "complete", controlId: "probe-1", eventType: "machine_quota_probe_result", payload, relayLease: lease });
  const withRes = (r) => ({ ...payload, probe: { ...payload.probe, results: [r] } });
  const observed = { ...target, status: "observed", quotaSource: "provider_api", quotaObservedAt: "2999-01-01T00:00:00Z", quotaUsages: [{ percent: 70 }] };
  const cases = [
    ["target_id", withRes({ ...unavailable, targetId: "registration:other" })],
    ["configuration_digest", withRes({ ...unavailable, configurationDigest: "b".repeat(64) })],
    ["connection_epoch", { ...payload, probe: { ...payload.probe, connectionEpoch: 2 } }],
    ["observation_in_future", withRes(observed)],
    ["observation_time", withRes({ ...observed, quotaObservedAt: "private-field-value" })],
    ["window_percent", withRes({ ...observed, quotaObservedAt: "2026-01-01T00:00:00Z", quotaUsages: [{ percent: 101 }] })],
    ["envelope", { ...payload, privateField: "private-field-value" }],
  ];
  for (const [phase, status] of [["complete", "leased"], ["replay", "completed"]]) {
    const db = leaseDb({ command_type: "quota_probe", status, lease_owner: lease.leaseOwner, lease_generation: 1, version: 2, lease_live: true, payload_json: { type: "machine_quota_probe", requestId: "probe-1", probe }, result_json: payload });
    for (const [reason, invalid] of cases) {
      await assert.rejects(runCmd(db, { ...qIn, payload: invalid }), {
        code: "machine_command_result_mismatch", status: 409, reason: `${phase}.quota_probe.${reason}`, commandType: "quota_probe",
        message: "Quota result differs from the issued probe", ...(reason === "observation_in_future" ? { futureSkewSec: 604_800 } : {}),
      });
    }
    assert.equal(hasCall(db, "machine_control_complete_v1") || hasCall(db, "registration_quota_observe_insert_v2"), false);
    if (phase === "replay") assert.equal((await runCmd(db, qIn)).reused, true);
  }

  // Successful quota completion records only digest-matching pool
  const digest = await digestCanonicalCloneCborV1({ kind: "registration-quota-probe", ownerUserId: "user-1", machineId: "machine-1", harness: "codex", environmentVersion: 4 });
  const targets = [{ targetId: "registration:codex", configurationDigest: digest }, { targetId: "registration:grok", configurationDigest: "b".repeat(64) }];
  const observedAt = new Date(Date.now() - 60_000).toISOString(), resetAt = new Date(Date.now() + 3_600_000).toISOString();
  const okPayload = {
    type: "machine_quota_probe_result", requestId: "probe-1",
    probe: { requestId: "probe-1", connectionEpoch: 1, results: targets.map((t) => ({ ...t, status: "observed", quotaSource: "provider_api", quotaObservedAt: observedAt, quotaUsages: [{ percent: 100, resetAt }] })) },
  };
  const execQuota = async (success) => {
    const db = leaseDb({ command_id: "probe-1", command_type: "quota_probe", status: "leased", lease_owner: "owner-1", lease_generation: 1, version: 2, lease_live: true, payload_json: { type: "machine_quota_probe", requestId: "probe-1", probe: { ...probe, targets } } }, {
      machine_control_complete_v1: [{ command_id: "probe-1" }],
      registration_quota_probe_result_target_v1: (q) => [{ environment_version: 4, quota_pool_id: `registration:machine-1:${q.values[2]}` }],
      registration_quota_observe_insert_v2: [{ inserted: 1 }],
    });
    await runCmd(db, relayReq("owner-1", { commandId: `complete-${success}`, action: "complete", controlId: "probe-1", eventType: "machine_quota_probe_result", payload: { ...okPayload, relayLease: lease }, relayLease: lease, success }));
    return db;
  };
  const writes = (await execQuota(true)).calls.filter((c) => c.name === "registration_quota_observe_insert_v2");
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].values.slice(0, 5), ["user-1", "registration:machine-1:codex", 0, observedAt, resetAt]);
  assert.deepEqual(JSON.parse(writes[0].values[5]), [{ usedPercent: 100, resetAt }]);
  assert.deepEqual(writes[0].values.slice(6, 11), [null, null, null, null, 300_000]);
  assert.equal(hasCall(await execQuota(false), "registration_quota_observe_insert_v2"), false);

  // Sleep completion replay
  const sleepRes = { type: "machine_sleep_result", requestId: "sleep-1", runId: "run-1", executionKey: "execution-1", instanceId: "instance-1", slept: false, reason: "not_idle" };
  const srDb = leaseDb({ command_type: "sleep", status: "completed", payload_json: { type: "machine_sleep_agent", requestId: "sleep-1", runId: "run-1", executionKey: "execution-1", instanceId: "instance-1", idleForMillis: 1 }, result_json: sleepRes });
  const srIn = baseCmd({ commandId: "complete-sleep", action: "complete", controlId: "sleep-1", connectionEpoch: 1, eventType: "machine_sleep_result", payload: sleepRes, principal: machinePrincipal() });
  assert.equal((await runCmd(srDb, srIn)).reused, true);
  for (const [patch, reason] of [[{ runId: "run-2" }, "replay.target.run_id"], [{ slept: "yes" }, "replay.sleep"], [{ reason: "bored" }, "replay.sleep"]]) {
    await assert.rejects(runCmd(srDb, { ...srIn, payload: { ...sleepRes, ...patch } }), (e) => e.code === "machine_command_result_mismatch" && e.reason === reason && e.commandType === "sleep");
  }
});

test("Machine list, getDaemon, status, and statusMany run lock-free, replay 08006, and validate route bindings", async () => {
  // Single status binding & hostname invariance
  const stDb = database(() => [{ command_type: "stop", status: "pending", payload_json: { runId: "run-1" }, machine_id: "machine-1", hostname: "host-1" }]);
  const stIn = { requestId: "status-1", ownerUserId: "user-1", controlId: "stop-1", commandType: "stop", expected: { runId: "run-1" } };
  for (const patch of [{}, { machineId: "machine-1", hostId: "host-1" }, { hostId: "renamed-host" }]) {
    assert.equal((await repo(stDb).status({ ...stIn, ...patch })).status, "queued");
  }
  await assert.rejects(repo(stDb).status({ ...stIn, machineId: "another-machine" }), /bound to another route/u);
  await assert.rejects(repo(stDb).status({ ...stIn, expected: { runId: "run-2" } }), /not the exact requested operation/u);

  // Lock-free single_read (HUB-EX) & 08006 replay on statusMany
  const lfDb = makeRoutedDb({
    machine_control_list_v9: [daemon],
    machine_control_get_daemon_v4: [daemon],
    machine_control_status_v3: [{ command_type: "spawn", status: "pending", payload_json: { runId: "run-1" }, result_json: null, completed_at: null, machine_id: "machine-1", hostname: "host-1" }],
  });
  const r = repo(lfDb);
  await r.list({ requestId: "list-ex", ownerUserId: "user-1" });
  await r.getDaemon({ requestId: "daemon-ex", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1" });
  await r.status({ requestId: "status-ex", ownerUserId: "user-1", controlId: "spawn-1", commandType: "spawn", expected: { runId: "run-1" }, machineId: "machine-1", hostId: "host-1" });
  for (const op of ["machine-control.list", "machine-control.get-daemon", "machine-control.status"]) {
    const m = lfDb.calls.filter((c) => c.context?.operation === op);
    assert.ok(m.length >= 1 && m.every((c) => c.context.statement === "single_read"), op);
  }

  let reads = 0;
  const batchDb = database(() => { if (++reads === 1) throw Object.assign(new Error("dropped"), { code: "08006" }); return []; });
  assert.equal((await repo(batchDb).statusMany({ requestId: "batch-ex", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", commands: [{ controlId: "spawn-1", expected: { runId: "run-1" } }] })).commands[0].status, "missing");
  assert.deepEqual([reads, batchDb.sessionOpens], [3, 2]);

  // statusMany ordering & payload mismatch
  const smDb = makeRoutedDb({
    machine_control_status_batch_v3: [{ command_id: "spawn-1", command_type: "spawn", status: "completed", payload_json: { launchId: "launch-1", runId: "run-1" }, result_json: { ok: true }, created_at: AT0, completed_at: new Date("2026-08-30T00:00:03.000Z") }],
    machine_control_status_batch_daemon_v2: [daemon],
  });
  const smVal = await repo(smDb).statusMany({
    requestId: "sm-1", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1",
    commands: [{ controlId: "spawn-1", expected: { launchId: "launch-1", runId: "run-1" } }, { controlId: "spawn-missing", expected: { launchId: "launch-missing" } }],
  });
  assert.deepEqual(smVal.commands.map((e) => e.status), ["completed", "missing"]);
  assert.deepEqual(smVal.commands[0].result, { ok: true });
  await assertControlError(() => repo(smDb).statusMany({ requestId: "sm-2", ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", commands: [{ controlId: "spawn-1", expected: { launchId: "other-launch" } }] }), { ErrorClass: MachineControlError, code: "forbidden" });

  // List projections: autoAssign, machineName, activeRuns, unansweredSince, codexVoiceFailedAt
  const since = new Date("2026-10-07T10:09:00.000Z"), failedVoiceAt = new Date("2026-10-07T10:12:00.000Z");
  const listDb = makeRoutedDb({
    machine_control_list_v9: [
      { ...daemon, machine_name: "Studio", active_runs: "2", auto_assign: false, unanswered_since: since, codex_voice_failed_at: failedVoiceAt },
      { ...daemon, daemon_id: "daemon-2", status: "offline", auto_assign: null, unanswered_since: since, codex_voice_failed_at: failedVoiceAt },
    ],
  });
  const listed = await repo(listDb).list({ requestId: "list-1", ownerUserId: "user-1" });
  assert.deepEqual([listed.daemons[0].autoAssign, listed.daemons[0].connectedAt, listed.daemons[0].lastSeenAt, listed.daemons[0].machineName, listed.daemons[0].activeRuns, listed.daemons[0].unansweredSince, listed.daemons[0].codexVoiceFailedAt],
    [false, AT0.toISOString(), AT1.toISOString(), "Studio", 2, since.toISOString(), failedVoiceAt.toISOString()]);
  for (const field of ["autoAssign", "unansweredSince", "codexVoiceFailedAt"]) assert.equal(Object.hasOwn(listed.daemons[1], field), false);
  const listCall = findCall(listDb, "machine_control_list_v9");
  assert.deepEqual([listCall.values[3], listCall.values[4]], [60_000, 30 * 60_000]);
  for (const rx of [/command_type<>'quota_probe'/u, /expires_at IS NULL OR command\.expires_at>clock_timestamp\(\)/u, /command_type='codex_voice'/u, /AS codex_voice_failed_at/u]) {
    assert.match(listCall.text, rx);
  }
});

test("Machine claim, renew, lapsed completion, and issue_batch enforce lease, skew, epoch, and Space fences", async () => {
  // Claim leases queued commands
  const claimDb = lockedDaemonDb({
    machine_control_claim_candidates_v17: [{ command_id: "spawn-1", command_type: "spawn", version: 1, lease_generation: null, payload_json: { type: "machine_spawn_agent", requestId: "spawn-1", spaceId: "space-1", channelId: "channel-1" } }],
    machine_control_claim_v3: [{ version: 2, lease_generation: 1, lease_until: new Date("2099-08-30T00:01:00.000Z") }],
  });
  const claimed = await runCmd(claimDb, baseCmd({ commandId: "claim-1", action: "claim", connectionEpoch: 1, commandTypes: ["spawn"], leaseMs: 30_000, principal: machinePrincipal() }));
  assert.deepEqual(claimed.commands[0].payload.relayLease, { leaseOwner: "machine-daemon:user-1:machine-1:epoch:1", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 1 });
  assert.equal(claimed.commands[0].leaseUntil, "2099-08-30T00:01:00.000Z");
  const cand = findCall(claimDb, "machine_control_claim_candidates_v17");
  assert.deepEqual(
    [cand.values[13], cand.values[14], cand.values[18], cand.values[19], cand.values[21], cand.values[22], cand.values[23], cand.values[24]],
    [1_000, false, false, false, ["claude", "codex"], false, ["antigravity", "grok"], false],
  );
  for (const rx of [
    /payload_json->>'action'<>'check' OR \$15::boolean/u,
    /payload_json->>'action'<>'logout' OR \$19::boolean/u,
    /payload_json->>'action'<>'quota_reset' OR \$20::boolean/u,
    /payload_json->>'presetId'=ANY\(\$22::text\[\]\) OR[\s\S]*\(\$23::boolean AND command\.payload_json->>'presetId'=ANY\(\$24::text\[\]\)\) OR[\s\S]*\$25::boolean/u,
    /LEFT JOIN data\.agent_launches launch/u,
  ]) {
    assert.match(cand.text, rx);
  }
  assert.deepEqual(findCall(claimDb, "machine_control_claim_v3").values.slice(1), [30_000, "spawn-1", 1, 25_000]);
  assert.equal(hasCall(claimDb, "machine_control_replay_write_v1"), false);

  // Renew preserves version, tolerates 317ms skew, rejects 2000ms late & payload mismatch
  const renewDb = leaseDb(leasedRow(), { machine_control_renew_v2: [{ version: 2, lease_until: new Date("2099-08-30T00:02:00.000Z") }] });
  for (const id of ["renew-1", "renew-2"]) await runCmd(renewDb, relayReq(LEASE_OWNER, { commandId: id, action: "renew", controlId: "spawn-1" }));
  const rens = renewDb.calls.filter((c) => c.name === "machine_control_renew_v2");
  assert.equal(rens.length, 2);
  assert.ok(rens.every((c) => !c.text.includes("version=version+1") && c.text.includes("lease_until=clock_timestamp()")));

  const observed = new Date("2026-11-08T13:29:35.686Z");
  const harnessRenew = (lateMs, until) => leaseDb(leasedRow(LEASE_OWNER, {
    command_id: "harness-1", command_type: "harness_action", lease_live: false,
    lease_until: new Date(observed.getTime() - lateMs), lease_observed_at: observed,
    updated_at: new Date(observed.getTime() - lateMs - 10_000), created_at: new Date(observed.getTime() - lateMs - 10_253),
  }), until ? { machine_control_renew_v2: [{ version: 2, lease_until: new Date(until) }] } : {});
  assert.equal((await runCmd(harnessRenew(317, "2026-11-08T13:30:35.686Z"), relayReq(LEASE_OWNER, { commandId: "r-skew", action: "renew", controlId: "harness-1" }))).leaseUntil, "2026-11-08T13:30:35.686Z");
  await assert.rejects(runCmd(harnessRenew(2_000), relayReq(LEASE_OWNER, { commandId: "r-gap", action: "renew", controlId: "harness-1" })),
    (e) => e instanceof MachineControlError && e.code === "machine_command_stale_lease" && e.reason === "renew.expired" && e.leaseTiming?.leaseExpiredForMs === 2_000);
  const staleDb = leaseDb(leasedRow(LEASE_OWNER, { lease_live: false }));
  await assert.rejects(runCmd(staleDb, relayReq(LEASE_OWNER, { commandId: "r-stale", action: "renew", controlId: "spawn-1" })),
    (e) => e instanceof MachineControlError && e.code === "machine_command_stale_lease" && e.reason === "renew.expired");
  assert.match(findCall(staleDb, "machine_control_lease_lock_v4").text, /lease_until>clock_timestamp\(\)/u);

  const mmDb = leaseDb(leasedRow(LEASE_OWNER, { payload_json: spawnPayload("1") }));
  const baseExp = { launchId: "launch-1", spaceId: "space-1", runId: "run-1", instanceId: "instance-1", executionKey: "execution-1", channelId: "channel-1", agentId: "agent-1", workspaceCanonicalCwd: "/workspace/one" };
  for (const patch of [{ workspaceCanonicalCwd: "/workspace/two" }, { spaceId: "space-2" }]) {
    await assertControlError(() => runCmd(mmDb, relayReq(LEASE_OWNER, { commandId: "r-mm", action: "renew", controlId: "spawn-1", expected: { ...baseExp, ...patch } })),
      { ErrorClass: MachineControlError, code: "machine_command_payload_mismatch" });
  }

  // Lapsed completion lands if generation matches, fails if reclaimed
  const oldOwner = "machine-daemon:user-1:machine-1:host-1:epoch:0";
  const lapsed = leasedRow(oldOwner, { payload_json: spawnPayload("1", { agentName: "claude", identityId: "identity-1", resumeSessionKey: "resume-1" }), lease_until: new Date("2026-09-25T21:30:00.000Z"), lease_live: false });
  const lateIn = relayReq(oldOwner, {
    commandId: "complete-late", action: "complete", controlId: "spawn-1", eventType: "machine_spawn_result", success: false, metadata: {}, capabilities: [],
    payload: { type: "machine_spawn_result", requestId: "spawn-1", runId: "run-1", launchId: "launch-1", executionKey: "execution-1", instanceId: "instance-1", channelId: "channel-1", agentName: "claude", identityId: "identity-1", ok: false, error: "reclaimed" },
    relayLease: { leaseOwner: oldOwner, leaseGeneration: 1, entityVersion: 2, daemonEpoch: 0 },
  });
  const okLate = leaseDb(lapsed, { machine_control_complete_v1: [{ command_id: "spawn-1" }], machine_control_daemon_update_v3: [daemon] });
  await runCmd(okLate, lateIn);
  assert.equal(hasCall(okLate, "machine_control_complete_v1"), true);
  await assert.rejects(runCmd(leaseDb({ ...lapsed, lease_generation: 2, version: 3 }), lateIn), (e) => e.code === "machine_command_stale_lease" && e.reason === "complete.generation");

  // issue_batch: reuse, inlineClaim canonical digest, stale epoch fallback, 100-command batch, missing Space
  const makeRows = (n, p = "") => Array.from({ length: n }, (_, i) => {
    const id = `${p}${i + 1}`;
    return { command_id: `spawn-${id}`, owner_user_id: "user-1", machine_id: "machine-1", hostname: "host-1", command_type: "spawn", status: "pending", result_json: null, created_at: AT0, payload_json: spawnPayload(id) };
  });
  const batchRoutes = (rows) => ({
    machine_control_issue_batch_channels_v3: [{ channel_id: "channel-1", archived_at: null }],
    machine_control_issue_batch_read_v1: rows,
    machine_control_run_routes_batch_v2: rows.map((r) => ({ run_id: r.payload_json.runId })),
    machine_control_daemon_create_v2: [daemon],
  });
  const rows3 = makeRows(3);
  let ins = 0;
  const reuseDb = makeRoutedDb({ ...batchRoutes(rows3), machine_control_issue_batch_v2: () => (++ins === 1 ? rows3.map((r) => ({ command_id: r.command_id })) : []) });
  const batchCmd = (id, rows = rows3, extra = {}) => baseCmd({ commandId: id, action: "issue_batch", principal: userPrincipal(), commands: rows.map((r) => ({ controlId: r.command_id, commandType: "spawn", payload: r.payload_json })), ...extra });
  assert.deepEqual((await runCmd(reuseDb, batchCmd("ib-1"))).commands.map((e) => e.reused), [false, false, false]);
  assert.deepEqual((await runCmd(reuseDb, batchCmd("ib-2"))).commands.map((e) => e.reused), [true, true, true]);

  const inlineRow = { ...makeRows(1, "inline-")[0], status: "leased", version: 2, lease_generation: 1, lease_until: new Date("2026-08-30T00:01:00.000Z") };
  const inlineDb = lockedDaemonDb({
    machine_control_unanswered_fail_v2: [{ command_id: "s-0", command_type: "spawn", payload_json: { runId: "r-0", channelId: "channel-silent", launchId: "l-0" } }],
    machine_control_issue_batch_channels_v3: [{ channel_id: "channel-1", archived_at: null }],
    machine_control_issue_batch_leased_v1: [inlineRow],
    machine_control_run_routes_batch_v2: [{ run_id: inlineRow.payload_json.runId }],
  }, { ...daemon, status: "online", connection_epoch: 3 });
  const inlineReq = batchCmd("issue-inline-1", [inlineRow]);
  const inlineRes = await runCmd(inlineDb, { ...inlineReq, skipWake: true, inlineClaim: true });
  assert.deepEqual([hasCall(inlineDb, "machine_control_issue_batch_leased_v1"), hasCall(inlineDb, "machine_control_issue_batch_v2"), inlineRes.claimedCommands[0].daemonEpoch, inlineRes.unansweredRunChannelIds], [true, false, 3, ["channel-silent"]]);
  const rWrite = findCall(inlineDb, "machine_control_replay_write_v1");
  const plainDb = lockedDaemonDb({ ...batchRoutes([{ ...inlineRow, status: "pending" }]), machine_control_issue_batch_v2: [{ command_id: inlineRow.command_id }] }, { ...daemon, status: "online", connection_epoch: 3 });
  await runCmd(plainDb, inlineReq);
  assert.equal(rWrite.values[4], findCall(plainDb, "machine_control_replay_write_v1").values[4]);
  const staleInlineDb = lockedDaemonDb({ ...batchRoutes([{ ...inlineRow, status: "pending" }]), machine_control_issue_batch_v2: [{ command_id: inlineRow.command_id }] }, { ...daemon, status: "online", connection_epoch: 4 });
  assert.equal((await runCmd(staleInlineDb, { ...inlineReq, commandId: "inline-stale", inlineClaim: { connectionEpoch: 3, leaseMs: 60_000 } })).claimedCommands, undefined);

  const rows100 = makeRows(100, "full-");
  assert.equal((await runCmd(makeRoutedDb({ ...batchRoutes(rows100), machine_control_issue_batch_v2: rows100.map((r) => ({ command_id: r.command_id })) }), batchCmd("ib-100", rows100))).commands.length, 100);
  await assertControlError(() => runCmd(makeRoutedDb({ machine_control_daemon_create_v2: [daemon] }), baseCmd({
    commandId: "no-space", action: "issue_batch", principal: userPrincipal(),
    commands: [{ controlId: "spawn-ns", commandType: "spawn", payload: { type: "machine_spawn_agent", requestId: "spawn-ns", runId: "run-1", instanceId: "instance-1", executionKey: "execution-1", channelId: "channel-1" } }],
  })), { ErrorClass: MachineControlError, code: "invalid_machine_command" });
});

test("Spawn, harness, and lost-ACK completion replays enforce validation and round-trip budgets", async () => {
  const issued = spawnPayload("1", { agentName: "codex-bobo-next", identityId: "identity-1", resumeSessionKey: "resume-1" });
  const result = { type: "machine_spawn_result", requestId: "spawn-1", runId: "run-1", launchId: "launch-1", executionKey: "execution-1", instanceId: "instance-1", channelId: "channel-1", agentName: "codex-bobo-next", identityId: "identity-1", ok: true, pid: 123 };
  const cmd = leasedRow(LEASE_OWNER, { payload_json: issued });
  const input = relayReq(LEASE_OWNER, { commandId: "complete-spawn-1", action: "complete", controlId: "spawn-1", eventType: "machine_spawn_result", success: true, metadata: {}, capabilities: [], payload: result });
  const db = leaseDb(cmd, { machine_control_complete_v1: [{ command_id: "spawn-1" }] });
  assert.equal((await runCmd(db, input)).action, "complete");
  assert.ok(db.calls.length <= 9);

  const { identityId: _drop, ...withoutId } = result;
  for (const [patch, reason] of [[{ payload: { ...result, identityId: "other" } }, "complete.target.identity_id"], [{ payload: withoutId }, "complete.target.identity_id.missing"], [{ eventType: "machine_stop_result" }, "complete.type"]]) {
    await assert.rejects(runCmd(leaseDb(cmd), { ...input, ...patch }), (e) => e instanceof MachineControlError && e.code === "machine_command_result_mismatch" && e.reason === reason);
  }

  // Harness completion folds item & clears ungranted quota within 12-RT budget
  const cid = "harness:00000000-0000-4000-8000-0000000000c1";
  const hDb = lockedDaemonDb({
    machine_control_complete_open_v1: [leasedRow(LEASE_OWNER, { command_id: cid, command_type: "harness_action", payload_json: { type: "machine_harness_action", requestId: cid, presetId: "cursor", action: "quota_access_off" } })],
    machine_control_complete_v1: [{ command_id: cid }],
    machine_harness_action_item_lock_v2: [{ harnesses: { schemaVersion: 1, capturedAt: "2026-12-03T15:40:00.000Z", items: [{ id: "cursor", installed: true, probeStatus: "ok", version: "1", quotaAccess: "granted" }] } }],
    registration_quota_ungranted_apply_v1: [{ cleared: 1 }],
  });
  const hVal = await runCmd(hDb, relayReq(LEASE_OWNER, {
    commandId: "complete-harness-1", action: "complete", controlId: cid, eventType: "machine_harness_action_result", success: true, metadata: {}, capabilities: [],
    payload: { type: "machine_harness_action_result", requestId: cid, result: { presetId: "cursor", action: "quota_access_off", status: "succeeded", item: { id: "cursor", installed: true, probeStatus: "ok", version: "1", quotaAccess: "not_granted" } } },
  }));
  assert.equal(hVal.registrationQuotaChanged, true);
  assert.equal(hDb.calls.filter((c) => c.name?.startsWith("registration_quota_ungranted")).length, 1);
  assert.ok(hDb.calls.filter((c) => typeof c.name === "string").length + 2 <= 12);

  // Replay across reconnect & lost ACK
  const connected = { ...daemon, connection_epoch: 2 };
  const replayDb = leaseDb({ ...cmd, status: "completed", result_json: result }, {
    machine_control_replay_read_v1: [{ request_digest: "old-epoch-digest", result_json: { action: "complete" } }],
    machine_control_daemon_update_v3: [connected],
    machine_control_run_route_read_v2: [{ channel_id: "channel-1" }],
  }, connected);
  const replayed = await runCmd(replayDb, { ...input, commandId: "machine-complete:spawn-1", connectionEpoch: 2, relayLease: { leaseOwner: "old", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 1 } });
  assert.deepEqual([replayed.reused, replayed.runLifecycleChannelId, hasCall(replayDb, "machine_control_complete_v1")], [true, "channel-1", false]);

  let epoch = 1, storedReplay;
  const lostLeased = leasedRow("old", { command_id: "spawn-lost-ack", payload_json: { ...issued, requestId: "spawn-lost-ack", runId: "run-lost-ack", launchId: "launch-lost-ack", executionKey: "execution-lost-ack", instanceId: "instance-lost-ack" } });
  const lostDb = makeRoutedDb({
    machine_control_daemon_update_v3: () => [{ ...daemon, connection_epoch: epoch }],
    machine_control_complete_open_v1: () => (storedReplay ? [{ replay_request_digest: storedReplay.request_digest, replay_result_json: storedReplay.result_json }] : [lostLeased]),
    machine_control_lease_lock_v4: [lostLeased],
    machine_control_complete_v1: [{ command_id: "spawn-lost-ack" }],
    machine_control_run_route_read_v2: [{ channel_id: "channel-1" }],
    machine_control_replay_write_v1: (q) => { storedReplay = { request_digest: q.values[4], result_json: JSON.parse(q.values[5]) }; return []; },
  }, (q) => (q.name.startsWith("machine_control_daemon_lock_") ? [{ ...daemon, connection_epoch: epoch }] : []));
  const lostInput = relayReq("old", {
    commandId: "daemon-complete-control:spawn-lost-ack", action: "complete", controlId: "spawn-lost-ack", eventType: "machine_spawn_result", success: false, metadata: {}, capabilities: [],
    payload: { ...result, requestId: "spawn-lost-ack", runId: "run-lost-ack", launchId: "launch-lost-ack", executionKey: "execution-lost-ack", instanceId: "instance-lost-ack", ok: false, error: "epoch changed", relayLease: { leaseOwner: "old", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 1 } },
    relayLease: { leaseOwner: "old", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 1 },
  });
  await runCmd(lostDb, lostInput);
  const beforeCount = countCalls(lostDb, "machine_control_complete_v1");
  epoch = 2;
  const second = await runCmd(lostDb, lostInput);
  assert.deepEqual([second.reused, second.connectionEpoch, countCalls(lostDb, "machine_control_complete_v1"), lostDb.calls.at(-1).name], [true, 1, beforeCount, "machine_control_complete_open_v1"]);
});

test("Reports, snapshots, resource history batching, and connect metadata preservation", async () => {
  // Routed vs unrouted exit report + replay suppression
  for (const routed of [true, false]) {
    const db = lockedDaemonDb({ machine_control_daemon_update_v3: [{ ...daemon, connection_epoch: 3 }], machine_control_run_route_read_v2: routed ? [{ channel_id: "channel-1" }] : [] }, { ...daemon, connection_epoch: 3 });
    const v = await runCmd(db, baseCmd({ commandId: `exit-${routed}`, action: "report", hostName: "Workstation", connectionEpoch: 3, eventType: "machine_run_exited", metadata: {}, capabilities: [], principal: machinePrincipal(), payload: { type: "machine_run_exited", requestId: "exit-1", runId: "run-1", executionKey: "execution-1" } }));
    assert.equal(v.runTerminalReportRecorded, routed ? true : undefined);
    assert.equal(hasCall(db, "machine_run_terminal_report_record_v1"), routed);
    if (routed) assert.equal(Date.parse(findCall(db, "machine_control_replay_write_v1").values[7]) - Date.parse(findCall(db, "machine_control_replay_write_v1").values[6]), 86_400_000);
  }

  const replaysCount = (db) => countCalls(db, "machine_control_replay_read_v1") + countCalls(db, "machine_control_replay_write_v1");
  const runReport = async (patch, routes = {}) => {
    const db = lockedDaemonDb(routes, { ...daemon, connection_epoch: 3 });
    const val = await runCmd(db, baseCmd({ connectionEpoch: 3, metadata: {}, capabilities: [], principal: machinePrincipal(), ...patch }));
    return { db, val };
  };
  const progress = { type: "machine_run_snapshot", snapshotComplete: false, runs: [], machineResources: { observedAt: new Date().toISOString(), cpuUsagePercent: 12 } };
  assert.equal(replaysCount((await runReport({ commandId: "r:minted", action: "report", replayable: false, eventType: progress.type, payload: progress })).db), 0);
  assert.equal(replaysCount((await runReport({ commandId: "c:minted", action: "confirm-online", replayable: false })).db), 0);
  assert.equal(replaysCount((await runReport({ commandId: "r:full", action: "report", replayable: false, eventType: progress.type, payload: { ...progress, snapshotComplete: true, capturedAt: new Date().toISOString() } })).db), 2);

  // Stop route persistence + complete/partial snapshot + harness inventory
  const stopDb = makeRoutedDb({ machine_control_issue_v1: [{ command_id: "stop-1" }], machine_control_run_route_v2: [{ run_id: "run-1" }], machine_control_daemon_create_v2: [daemon] });
  await runCmd(stopDb, baseCmd({ commandId: "issue-stop-1", action: "issue", controlId: "stop-1", commandType: "stop", principal: userPrincipal(), payload: { type: "machine_stop_agent", requestId: "stop-1", runId: "run-1", channelId: "channel-1", agentId: "agent-1" } }));
  assert.deepEqual(findCall(stopDb, "machine_control_run_route_v2").values.slice(0, 6), ["run-1", "user-1", "machine-1", "host-1", "channel-1", "stop-1"]);

  const fullSnap = await runReport({
    commandId: "snap-1", action: "report", eventType: "machine_run_snapshot", connectionEpoch: 1,
    payload: { type: "machine_run_snapshot", snapshotComplete: true, capturedAt: "2026-09-15T12:00:00.000Z", registryConnectionEpoch: 1, registrySequence: 4, runs: [{ runId: "run-live", executionKey: "exec-live" }] },
  }, { machine_control_daemon_update_v3: [daemon], machine_control_snapshot_routes_v3: [{ channel_id: "channel-live" }] }).catch(async () => {
    const db = lockedDaemonDb({ machine_control_daemon_update_v3: [daemon], machine_control_snapshot_routes_v3: [{ channel_id: "channel-live" }] });
    return { db, val: await runCmd(db, baseCmd({ commandId: "snap-1", action: "report", eventType: "machine_run_snapshot", connectionEpoch: 1, metadata: {}, capabilities: [], principal: machinePrincipal(), payload: { type: "machine_run_snapshot", snapshotComplete: true, capturedAt: "2026-09-15T12:00:00.000Z", registryConnectionEpoch: 1, registrySequence: 4, runs: [{ runId: "run-live", executionKey: "exec-live" }] } })) };
  });
  assert.deepEqual(fullSnap.val.runLifecycleChannelIds, ["channel-live"]);
  assert.deepEqual(findCall(fullSnap.db, "machine_control_snapshot_routes_v3").values, ["user-1", "machine-1", ["run-live"], "2026-09-15T11:45:00.000Z"]);

  const obsAt = new Date(Date.now() - 1_000).toISOString();
  const partDb = lockedDaemonDb({ machine_control_daemon_update_v3: [daemon], machine_control_route_progress_v2: [{ channel_id: "channel-b" }, { channel_id: "channel-a" }, { channel_id: "channel-b" }] });
  const partVal = await runCmd(partDb, baseCmd({
    commandId: "prog-1", action: "report", eventType: "machine_run_snapshot", connectionEpoch: 1, metadata: {}, capabilities: [], principal: machinePrincipal(),
    payload: { type: "machine_run_snapshot", snapshotComplete: false, registryConnectionEpoch: 1, registrySequence: 5, machineResources: { observedAt: obsAt, cpuLogicalCount: 8 }, harnessInventory: { schemaVersion: 1, capturedAt: obsAt, items: [{ id: "claude", installed: true, path: "/usr/local/bin/claude", version: "2.1.0", probeStatus: "ok", extra: "x" }] }, runs: [{ runId: "run-a", executionKey: "exec-a" }, { runId: "run-b", executionKey: "exec-b" }] },
  }));
  assert.deepEqual(partVal.runLifecycleChannelIds, ["channel-a", "channel-b"]);
  assert.deepEqual(JSON.parse(findCall(partDb, "machine_resource_observation_v3").values[2]), { observedAt: obsAt, cpuLogicalCount: 8, connectionEpoch: 1 });
  assert.equal(JSON.parse(findCall(partDb, "machine_harness_inventory_observation_v2").values[2]).items[0].extra, undefined);
  assert.match(findCall(partDb, "machine_resource_history_samples_v2").text, /status='online'\s+AND connection_epoch=\$13/u);

  // Minute batching
  const now = Date.parse("2026-11-06T08:00:30.000Z"), at = (o) => new Date(now - o).toISOString();
  const rows = machineResourceHistorySamples({ observedAt: at(0), cpuUsagePercent: 50 }, [
    { observedAt: at(200_000), cpuUsagePercent: 10 }, { observedAt: at(190_000), cpuUsagePercent: 20 },
    { observedAt: at(60_000), cpuUsagePercent: 30, loadAverage: [1, 1, 1] }, { observedAt: at(-60_000), cpuUsagePercent: 99 }, "bad",
  ], now);
  assert.deepEqual(rows.map((r) => [r.minute, r.cpuUsagePercent]), [["2026-11-06T07:57:00.000Z", 20], ["2026-11-06T07:59:00.000Z", 30], ["2026-11-06T08:00:00.000Z", 50]]);
  assert.equal(machineResourceHistorySamples(undefined, Array.from({ length: 500 }, (_, i) => ({ observedAt: at((500 - i) * 60_000), cpuUsagePercent: 1 })), now).length, MACHINE_RESOURCE_HISTORY_BATCH_MAX);

  // Connect preserves existing harness/resource metadata unless newer and valid
  const connectMeta = async (d, metadata, epoch = 1) => {
    const db = lockedDaemonDb({ machine_control_daemon_update_v3: [d] }, d);
    await runCmd(db, baseCmd({ commandId: `c-${randomUUID()}`, action: "connect", connectionEpoch: epoch, capabilities: ["machine_harness_inventory_v1"], metadata, principal: machinePrincipal() }));
    return JSON.parse(findCall(db, "machine_control_daemon_update_v3").values[5]);
  };
  const nowMs = Date.now(), existingAt = new Date(nowMs - 2_000).toISOString(), newerAt = new Date(nowMs - 500).toISOString();
  const existingH = { schemaVersion: 1, capturedAt: existingAt, items: [{ id: "codex", installed: true, version: "0.175.0", probeStatus: "ok", login: "signed_in" }] };
  const stored = { ...daemon, metadata_json: { harnesses: existingH, machineResources: { observedAt: existingAt, connectionEpoch: 1 } } };
  for (const meta of [
    { xmatrixDaemonVersion: "5.0.1" },
    { harnesses: { schemaVersion: 1, capturedAt: new Date(nowMs - 60_000).toISOString(), items: [{ id: "codex", installed: false, probeStatus: "missing" }] } },
    { harnesses: { schemaVersion: 1, capturedAt: existingAt, items: [{ id: "codex", installed: false, probeStatus: "missing" }] } },
    { harnesses: { schemaVersion: 1, capturedAt: newerAt, items: "nope" } },
  ]) {
    assert.deepEqual((await connectMeta(stored, meta, 2)).harnesses, existingH);
  }
  assert.equal((await connectMeta(stored, { harnesses: { schemaVersion: 1, capturedAt: newerAt, items: [{ id: "codex", installed: true, version: "0.176.0", probeStatus: "ok" }] } }, 2)).harnesses.items[0].version, "0.176.0");
});

test("Validation fences, epoch guards, harness error formatting, retirement, and wire transaction recovery", async () => {
  // Invalid stop cleanup, retired host-command notice, activation_prepare, cached db, retired machine, required naming
  await assertControlError(() => runCmd(database(() => []), baseCmd({ commandId: "cs", action: "complete", controlId: "stop-1", connectionEpoch: 1, eventType: "machine_stop_result", success: true, relayLease: {}, principal: machinePrincipal(), payload: { type: "machine_stop_result", requestId: "stop-1", ok: true, cleanupReason: "unknown" } })), { ErrorClass: MachineControlError, code: "invalid_machine_command" });
  await assertControlError(() => runCmd(lockedDaemonDb({ machine_control_daemon_update_v3: [daemon] }), baseCmd({ commandId: "n-1", action: "report", eventType: "machine_request_notice", connectionEpoch: 1, metadata: {}, capabilities: [], principal: machinePrincipal(), payload: { channelId: "channel-1", body: "Approval", metadata: { source: "daemon-request-broker", requestBroker: { phase: "pending", daemonRequestId: "r-1", requestedSecrets: [] } } } })), { code: "host_command_requests_retired", status: 410 });
  assert.throws(() => new PostgresMachineControlRepository({ cacheMode: "cached" }), (e) => e instanceof MachineControlError && e.code === "cached_authority_forbidden");

  const digest = "a".repeat(64);
  const act = { daemon_id: "daemon-1", transaction_id: "tx-1", transaction_nonce_sha256: "b".repeat(64), artifact_sha256: "c".repeat(64), source_connection_epoch: 1, provisional_connection_epoch: 2, phase: "recovering", expected_run_ids_json: [], expected_run_set_digest: digest, run_set_digest: null, prepared_receipt_id: null, active_fenced_receipt_id: null, active_receipt_id: null, version: 1, created_at: AT0, updated_at: AT0 };
  const actVal = await runCmd(lockedDaemonDb({ machine_activation_lock_v1: [act], machine_activation_prepare_v1: [{ ...act, phase: "activation_prepared", run_set_digest: digest, prepared_receipt_id: `prepared:tx-1:${digest}`, version: 2 }] }), baseCmd({ commandId: "p-1", action: "activation_prepare", connectionEpoch: 2, principal: machinePrincipal(), payload: { transactionId: "tx-1", artifactSha256: "c".repeat(64), runSetDigest: digest, expectedRunIds: [], adoptedRunIds: [], naturalTerminalRunIds: [], adoptedRuns: [] } }));
  assert.deepEqual([actVal.activation.phase, actVal.connectionEpoch], ["activation_prepared", 2]);

  for (const [action, principal] of [["enroll", userPrincipal()], ["connect", machinePrincipal()], ["recover_connect", machinePrincipal()]]) {
    const db = lockedDaemonDb({ machine_control_retired_v1: [{ "?column?": 1 }] });
    await assertControlError(() => runCmd(db, baseCmd({ commandId: `${action}-1`, action, metadata: {}, capabilities: [], principal })), { ErrorClass: MachineControlError, code: "machine_retired", status: 410 });
  }
  const nameDb = database(() => []);
  await assertControlError(() => runCmd(nameDb, enrollReq({ commandId: "e-un", ownerUserId: "owner", ownerEmail: "o@e.t", machineId: `machine:${"d".repeat(64)}`, daemonId: "daemon:c", hostId: "h", principal: userPrincipal("owner"), requireMachineName: true })), { code: "machine_name_required" });
  assert.equal(nameDb.calls.some((c) => c.text?.includes("INSERT") || c.text?.includes("UPDATE")), false);

  // failed-deliver and confirm-online epoch fences
  const mp = machinePrincipal({ id: "machine-daemon:user-1:machine-1" });
  for (const [action, dRow, epoch, principal, expectErr, expectStatus, expectUpdate] of [
    ["failed-deliver", { ...daemon, status: "offline", connection_epoch: 4 }, 3, userPrincipal(), null, "offline", false],
    ["failed-deliver", daemon, 1, userPrincipal(), null, "offline", true],
    ["confirm-online", { ...daemon, status: "offline" }, 1, mp, null, "online", true],
    ["confirm-online", daemon, 1, mp, null, "online", false],
    ["confirm-online", { ...daemon, connection_epoch: 2 }, 1, mp, "machine_daemon_stale_epoch", null, false],
  ]) {
    const db = lockedDaemonDb({ machine_control_daemon_update_v3: [{ ...dRow, status: expectStatus ?? dRow.status }] }, dRow);
    const call = () => runCmd(db, baseCmd({ commandId: `${action}-${epoch}`, action, connectionEpoch: epoch, capabilities: [], metadata: {}, principal }));
    if (expectErr) await assertControlError(call, { code: expectErr });
    else {
      const res = await call();
      assert.equal(res.daemon.status, expectStatus);
      assert.equal(hasCall(db, "machine_control_daemon_update_v3"), expectUpdate);
    }
  }

  // retireMachine / rejoinMachine
  const retiredAt = new Date("2026-10-02T07:00:00.000Z");
  assert.deepEqual(await retireMachine(makeRoutedDb({ machine_retire_v1: [{ retired_at: retiredAt }] }), { requestId: "r1", ownerUserId: "alice", machineId: "machine:a" }), { machineId: "machine:a", retiredAt: retiredAt.toISOString() });
  await assertControlError(() => retireMachine(database(() => []), { requestId: "r2", ownerUserId: "bob", machineId: "machine:a" }), { ErrorClass: MachineControlError, code: "machine_not_found", status: 404 });
  assert.deepEqual(await rejoinMachine(makeRoutedDb({ machine_rejoin_v1: [{ machine_id: "machine:a" }] }), { requestId: "r1", ownerUserId: "alice", machineId: "machine:a" }), { machineId: "machine:a", rejoined: true });
  assert.deepEqual(await rejoinMachine(database(() => []), { requestId: "r2", ownerUserId: "alice", machineId: "machine:b" }), { machineId: "machine:b", rejoined: false });

  // readHarnessActionStatus error formatting
  const cid = "harness:00000000-0000-4000-8000-0000000000f1";
  const statusFor = (res) => readHarnessActionStatus({ async transaction(_o, run) { return run({ async query() { return [{ command_id: cid, payload_json: { type: "machine_harness_action", requestId: cid, presetId: res.presetId, action: res.action }, status: "completed", result_json: { result: res }, created_at: "2026-11-21T19:00:00.000Z", completed_at: "2026-11-21T19:00:02.000Z", expired: false, abandoned: false }]; } }); } }, { requestId: "req-1", ownerUserId: "owner", controlId: cid });
  for (const [res, expected] of [
    [{ presetId: "antigravity", action: "login_start", status: "failed", outputTail: "Commands available in print mode:\n/help  Show available commands\n/usage (quota)      View model quota usage\n" }, "The sign-in command exited without printing a sign-in link."],
    [{ presetId: "antigravity", action: "login_start", status: "failed", exitCode: 0, outputTail: "Already signed in.\n" }, "The sign-in command exited without printing a sign-in link."],
    [{ presetId: "codex", action: "login_start", status: "failed", outputTail: "Starting...\n[no sign-in link after 45 seconds]" }, "The sign-in command did not print a sign-in link within 45 seconds."],
    [{ presetId: "antigravity", action: "login_start", status: "failed", exitCode: 2, outputTail: "flag provided but not defined: -login\n" }, "Exited with code 2: flag provided but not defined: -login"],
    [{ presetId: "codex", action: "login_start", status: "failed", exitCode: 1, outputTail: "file:///x.js:1\n  throw new Error(\n^\n\nError: Missing optional dependency @openai/codex-linux-x64. Reinstall Codex: npm install -g @openai/codex@latest\n    at find\nNode.js v22.23.4\n" }, "Exited with code 1: Error: Missing optional dependency @openai/codex-linux-x64. Reinstall Codex: npm install -g @openai/codex@latest"],
    [{ presetId: "codex", action: "update", status: "failed", exitCode: 1, outputTail: "Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@openai/codex-linux-x64'\n    at resolve\nNode.js v22.23.4\n" }, "Exited with code 1: Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@openai/codex-linux-x64'"],
  ]) assert.equal((await statusFor(res)).error, expected);
});

test("enroll and execution-report transaction recovery replay pre-COMMIT wire/55P03 and refuse COMMIT/40P01/circuit replays (HUB-AN/AP/AZ/BE)", async () => {
  const ownerUserId = "owner", machineId = "machine", hostId = "host", channelId = "channel-1";
  const recDaemon = { ...daemon, daemon_id: "daemon", owner_user_id: ownerUserId, owner_email: "owner@example.test", machine_id: machineId, hostname: hostId, status: "enrolled", version: 1 };
  const commands = {
    enroll: (db) => new PostgresMachineControlRepository(db).command({ commandId: "enroll", action: "enroll", ownerUserId, ownerEmail: recDaemon.owner_email, machineId, hostId, daemonId: recDaemon.daemon_id, payload: {}, principal: userPrincipal(ownerUserId) }),
    execution: (db) => new PostgresMachineLifecycleRepository(db).apply({
      commandId: "execution", ownerUserId, machineId, hostId, channelId, principal: { kind: "machine", ownerUserId, machineId },
      eventType: "machine_execution_report",
      payload: { schemaVersion: 1, requestId: randomUUID(), scope: { channelId, runId: "run", instanceId: "instance", agentId: "instance", executionFingerprint: createHash("sha256").update("key").digest("hex") }, report: { executionId: randomUUID(), revision: 1, sourceCount: 1, state: "running", startedAtMillis: Date.now(), updatedAtMillis: Date.now(), sources: [{ channelId, messageId: "message", sequence: 1, entityVersion: 1, bodyHash: "a".repeat(64) }] } },
    }),
  };
  const fixture = (stage, failures, breaker = new ConnectivityBreaker("shard-0")) => {
    const dir = database((q) => placedChannel(q) ?? []);
    const { database: wire, pools } = wireRecoveryDatabase(stage, failures, {
      shardId: "shard-0", breaker,
      phaseForQuery: (t) => (/UPDATE\s+data.machine_daemons|INSERT INTO data.agent_message_executions/u.test(t) ? "write" : "sql"),
      rowsForQuery: (t) => (/FROM control.space_placement/u.test(t) ? [{ shard_id: "shard-0", placement_epoch: 1, state: "active", target_shard_id: null }]
        : /SELECT \* FROM data.machine_daemons|UPDATE\s+data.machine_daemons/u.test(t) ? [recDaemon]
        : /AS agent_name\s+FROM data.runs/u.test(t) ? [{ run_id: "run", instance_id: "instance", channel_instance_id: "1", execution_key: "key" }] : []),
    });
    return { pools, database: { ...wire, cacheMode: "disabled", openSession: () => wire.openSession(), transaction: (ctx, cb) => (ctx.operation.startsWith("machine-lifecycle.") ? dir.transaction(ctx, cb) : wire.transaction(ctx, cb)) } };
  };

  for (const [name, run] of Object.entries(commands)) {
    for (const stage of ["begin", "checkout", "write"]) {
      const mkErr = () => new Error(stage === "checkout" ? "timeout exceeded when trying to connect" : "Query read timeout");
      const ok = fixture(stage, [mkErr()]);
      const val = await run(ok.database);
      assert.equal(name === "enroll" ? val.daemon.id : val.status, name === "enroll" ? "daemon" : "source_unavailable");
      assert.deepEqual([ok.pools.length, ok.pools.every((p) => p.ended), ok.pools[1].queries.at(-1)], [2, true, "COMMIT"]);
      assert.deepEqual(ok.pools[0].releases, stage === "checkout" ? [] : [true]);
      const second = mkErr(), exh = fixture(stage, [mkErr(), second]);
      await assert.rejects(run(exh.database), (e) => e === second);
      assert.deepEqual(databaseFailureEvidence(second).map((i) => i.phase), Array(2).fill(stage === "checkout" ? "pool_checkout" : stage === "write" ? "sql" : "begin"));
    }
    for (const stage of ["begin", "write"]) {
      const locked = fixture(stage, [Object.assign(new Error("lock timeout"), { code: "55P03" })]);
      await run(locked.database);
      assert.deepEqual(locked.pools.map((p) => p.queries.includes("COMMIT")), [false, true]);
    }
    const lost = fixture("commit", [new Error("Query read timeout")]);
    await assert.rejects(run(lost.database), DatabaseCommitUnknownError);
    assert.deepEqual([lost.pools.length, lost.pools[0].releases], [1, [true]]);
    for (const code of ["40P01", "28P01"]) {
      const fail = Object.assign(new Error("Query read timeout"), { code }), rej = fixture("begin", [fail]);
      await assert.rejects(run(rej.database), (e) => e === fail);
      assert.deepEqual([rej.pools.length, rej.pools[0].queries.at(-1)], [1, "ROLLBACK"]);
    }
    const breaker = new ConnectivityBreaker("shard-0");
    for (let i = 0; i < 4; i++) breaker.failure();
    const first = new Error("timeout exceeded when trying to connect"), blocked = fixture("checkout", [first], breaker);
    await assert.rejects(run(blocked.database), (e) => e.name === "DatabaseCircuitOpenError");
    assert.deepEqual([blocked.pools.length, blocked.pools[1].queries], [2, []]);
  }
});
