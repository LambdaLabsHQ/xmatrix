import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseContractError } from "@xmatrix/db";
import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";
import { runMachineReconnectWakes } from "../src/runtime-transport/postgres-machine-daemon-port.ts";
import { authorityPort, recordingCommands } from "./support/machine-daemon-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";

const session = Object.freeze({
  principal: Object.freeze({ ownerUserId: "user-1", ownerEmail: "owner@example.test", machineId: "machine-1", hostId: "host-1" }),
  connectionEpoch: 7, displayName: "Workstation", capabilities: Object.freeze([]), machineMetadata: Object.freeze({}),
  connectedAt: "2026-08-06T00:00:00.000Z", lastSeenAt: "2026-08-06T00:00:00.000Z",
});
const LEASE = { leaseOwner: "machine-lease", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7 };

function lifecycleRecordingPort(order, result = {}, options = {}) {
  return authorityPort({
    commands: { async command(_name, input) { order.push(input.runLifecycleReplica ? "lifecycle" : "report"); return { runLifecycleChannelId: "channel-1", ...result }; } },
    ...options,
  });
}

function inlineSpawnPayload(requestId) {
  return {
    type: "machine_spawn_agent", requestId, spaceId: "space-1", channelId: "channel-1", runId: "run-1",
    instanceId: "channel-1:1", identityId: "channel-1:1", executionKey: "exec-1", launchId: "launch-1",
    runtime: "acp", agentName: "antigravity", prompt: "hello",
    workspace: {
      ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", canonicalCwd: "/repo",
      displayName: "Repo", runtimesSeen: [], boundChannelIds: [], visibility: "private",
      createdAt: "2026-08-06T00:00:00.000Z", updatedAt: "2026-08-06T00:00:00.000Z", lastSeenAt: "2026-08-06T00:00:00.000Z",
    },
  };
}

async function assertCapabilityGatedCommand({ commandType, capability, payload, invalid, invalidError, response }) {
  const calls = [];
  let stored = payload;
  const port = authorityPort({
    commands: recordingCommands(calls, (_n, i) => (i.action === "claim" ? { commands: i.commandTypes.includes(commandType) ? [{ ...LEASE, payload: stored }] : [] } : {})),
  });
  assert.deepEqual(await port.claimCommands(session), []);
  assert.equal(calls[0].input.commandTypes.includes(commandType), false);
  const capable = { ...session, capabilities: [capability] };
  assert.deepEqual((await port.claimCommands(capable))[0], { ...payload, relayLease: LEASE });
  stored = { ...payload, ...invalid };
  await assert.rejects(port.claimCommands(capable), invalidError);
  assert.deepEqual(await port.execute(capable, response), { type: "machine_command_completion_acked", requestId: payload.requestId, controlId: payload.requestId });
  assert.equal(calls.at(-1).input.action, "complete");
  const before = calls.length;
  await assert.rejects(port.execute(session, response), /capable connection/);
  assert.equal(calls.length, before);
}

test("lifecycle reports, coordinator fast-path, terminal socket cleanup, catch-up claim, and spawn outcomes", async () => {
  // Commit lifecycle before returning vs coordinator fast-path when runTerminalReportRecorded=true.
  for (const [type, extra] of [["machine_run_exited", { completed: true, requestId: "exit-1" }], ["machine_stop_result", { ok: true, requestId: "stop-1" }], ["machine_spawn_result", { ok: false, requestId: "spawn-1" }]]) {
    const order = [];
    const reply = await lifecycleRecordingPort(order).execute(session, { type, runId: "run-1", executionKey: "execution-1", ...extra });
    if (type === "machine_run_exited") assert.deepEqual(reply, { type: "machine_run_report_acked", requestId: "exit-1", runId: "run-1" });
    assert.deepEqual(order, ["report", "lifecycle"]);
  }
  for (const type of ["machine_run_exited", "machine_stop_result"]) {
    const order = [];
    const reply = await lifecycleRecordingPort(order, { runTerminalReportRecorded: true }, { async wakeCoordinator() { order.push("wake"); } })
      .execute(session, { type, requestId: "report-1", runId: "run-1", executionKey: "execution-1", ok: true });
    assert.deepEqual(order, ["report", "wake"]);
    if (type === "machine_run_exited") assert.deepEqual(reply, { type: "machine_run_report_acked", requestId: "report-1", runId: "run-1" });
  }
  // Unfinalizable exit still acks; stop completion returns durable ack.
  const emptyPort = authorityPort({ commands: { async command() { return {}; } } });
  assert.deepEqual(await emptyPort.execute(session, { type: "machine_run_exited", requestId: "exit-1", runId: "run-unknown", executionKey: "execution-1" }), { type: "machine_run_report_acked", requestId: "exit-1", runId: "run-unknown" });
  assert.deepEqual(await emptyPort.execute(session, { type: "machine_stop_result", requestId: "stop-1", ok: true }), { type: "machine_command_completion_acked", requestId: "stop-1", controlId: "stop-1" });

  // Terminal socket cleanup validates list before closing and trusts only lifecycle authority.
  const closed = [];
  let terminalIds = ["instance-authoritative"];
  const cleanPort = authorityPort({
    commands: { async command(_n, i) { return i.runLifecycleReplica ? { terminalInstanceIds: terminalIds } : { runLifecycleChannelId: "channel-1", terminalInstanceIds: ["untrusted"] }; } },
    terminateInstance: (id) => closed.push(id),
  });
  const exitRep = { type: "machine_run_exited", requestId: "exit-cleanup", runId: "run-1", executionKey: "execution-1", instanceId: "untrusted" };
  await cleanPort.execute(session, exitRep);
  assert.deepEqual(closed, ["instance-authoritative"]);
  terminalIds = [];
  await cleanPort.execute(session, exitRep);
  assert.deepEqual(closed, ["instance-authoritative"]);
  terminalIds = ["valid", null];
  await assert.rejects(cleanPort.execute(session, exitRep), /Invalid authoritative terminal Instance list/);
  assert.deepEqual(closed, ["instance-authoritative"]);

  // Fresh connection performs exactly one catch-up claim.
  const claimCalls = [];
  await authorityPort({ commands: recordingCommands(claimCalls, () => ({ commands: [] })) }).connected(session, async () => { throw new Error("unused"); });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([claimCalls.length, claimCalls[0].input.action, claimCalls[0].input.connectionEpoch], [1, "claim", 7]);

  // Replayed completion gets distinct lifecycle commandId; deterministic vs transport spawn failure; OS spawnedAt.
  const lcId = async (reused) => {
    const c = [];
    await authorityPort({ commands: recordingCommands(c, (n, i) => (n === "machine-daemon-control" && i.action === "complete" ? { reused, runLifecycleChannelId: "channel-1" } : {})) })
      .execute(session, { type: "machine_spawn_result", requestId: "spawn-1", runId: "run-1", launchId: "launch-1", channelId: "channel-1", executionKey: "execution-1", instanceId: "instance-1", agentName: "codex-next", identityId: "agent-1", ok: true, pid: 123 });
    return c.find((x) => x.input.runLifecycleReplica === true).input.commandId;
  };
  assert.notEqual(await lcId(true), await lcId(false));

  for (const [error, retryable] of [["Provider executable is missing", false], ["Machine command lease is stale", true]]) {
    const c = [];
    await authorityPort({ commands: recordingCommands(c) }).execute(session, {
      type: "machine_spawn_result", requestId: `spawn-${retryable}`, launchId: `launch-${retryable}`, channelId: "channel-1",
      runId: `run-${retryable}`, executionKey: `execution-${retryable}`, instanceId: `instance-${retryable}`, agentName: "codex-next", identityId: `agent-${retryable}`, ok: false, error,
    });
    const upd = c.find((x) => x.name === "agent-launch-update");
    assert.deepEqual([upd.input.state, upd.input.retryable], ["failed", retryable]);
  }
  const spawnedAt = new Date().toISOString();
  const sCalls = [];
  await authorityPort({ commands: recordingCommands(sCalls) }).execute(session, {
    type: "machine_spawn_result", requestId: "spawn-ok", launchId: "launch-ok", channelId: "channel-1", runId: "run-ok",
    executionKey: "execution-ok", instanceId: "instance-ok", agentName: "codex-next", identityId: "agent-ok", ok: true, spawnedAt, pid: 123,
  });
  assert.deepEqual([sCalls.find((x) => x.name === "agent-launch-update").input.state, sCalls.find((x) => x.name === "agent-launch-update").input.at], ["spawned", spawnedAt]);
});

test("capability-gated commands (quota probe, harness action, sleep), post-login probes, and lease renew/admission", async () => {
  // Quota probe capability gate + stale epoch refusal without error log.
  const qCalls = [];
  const probe = { requestId: "probe-1", connectionEpoch: 7, targets: [{ targetId: "registration:codex", configurationDigest: "a".repeat(64) }] };
  const qPort = authorityPort({
    commands: recordingCommands(qCalls, (_n, i) => (i.action === "claim" ? { commands: i.commandTypes.includes("quota_probe") ? [{ ...LEASE, payload: { type: "machine_quota_probe", requestId: probe.requestId, probe } }] : [] } : {})),
  });
  assert.deepEqual(await qPort.claimCommands(session), []);
  const qCap = { ...session, capabilities: ["machine_quota_probe_v2"] };
  assert.equal((await qPort.claimCommands(qCap))[0].type, "machine_quota_probe");
  const qResp = { type: "machine_quota_probe_result", requestId: probe.requestId, probe: { requestId: probe.requestId, connectionEpoch: 7, results: [{ ...probe.targets[0], status: "unavailable", reason: "provider_unavailable" }] } };
  assert.deepEqual(await qPort.execute(qCap, qResp), { type: "machine_command_completion_acked", requestId: "probe-1", controlId: "probe-1" });
  const beforeRej = qCalls.length;
  const faultLog = await capturingConsole(async () => {
    await assert.rejects(qPort.execute(session, qResp), (e) => e.failure?.code === "machine_report_unsupported");
    await assert.rejects(qPort.execute(qCap, { ...qResp, probe: { ...qResp.probe, requestId: "other" } }), (e) => e.failure?.code === "machine_report_unsupported");
  });
  assert.equal(faultLog.error.length, 2);
  const staleLog = await capturingConsole(async () => {
    await assert.rejects(qPort.execute({ ...qCap, connectionEpoch: 8 }, qResp), (e) => e.failure?.code === "machine_quota_probe_stale" && e.failure.retryable === false);
  });
  assert.deepEqual([staleLog.error.length, qCalls.length], [0, beforeRej]);

  // Harness action & sleep capability gates + non-lifecycle completion.
  await assertCapabilityGatedCommand({
    commandType: "harness_action", capability: "machine_harness_action_v1",
    payload: { type: "machine_harness_action", requestId: "harness:00000000-0000-4000-8000-000000000000", presetId: "claude", action: "update" },
    invalid: { command: "rm -rf /" }, invalidError: /invalid harness action/,
    response: { type: "machine_harness_action_result", requestId: "harness:00000000-0000-4000-8000-000000000000", result: { presetId: "claude", action: "update", status: "succeeded", exitCode: 0 } },
  });
  const sleepReq = "sleep:00000000-0000-4000-8000-000000000000";
  const runCoords = { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" };
  await assertCapabilityGatedCommand({
    commandType: "sleep", capability: "machine_sleep_agent_v1",
    payload: { type: "machine_sleep_agent", requestId: sleepReq, ...runCoords, idleForMillis: 1_800_000 },
    invalid: { idleForMillis: -5 }, invalidError: /invalid sleep command/,
    response: { type: "machine_sleep_result", requestId: sleepReq, ...runCoords, slept: false, reason: "not_idle" },
  });
  for (const [actor, msg] of [
    [{ ...session, capabilities: ["machine_sleep_agent_v1"] }, { type: "machine_sleep_result", requestId: "sleep-1", ...runCoords, slept: true }],
    [session, { type: "machine_recover_reply_result", requestId: "recover-1", ...runCoords, channelId: "channel-1", executionId: "exec-1", ok: true, result: { status: "committed" } }],
  ]) {
    const c = [];
    const r = await authorityPort({ commands: recordingCommands(c, () => ({ runLifecycleChannelId: "channel-1" })) }).execute(actor, msg);
    assert.deepEqual([r.controlId, c.map((x) => x.input.action), c.some((x) => x.input.runLifecycleReplica)], [msg.requestId, ["complete"], false]);
  }

  // Quota-access-off push + post-login & snapshot multi-harness quota probes.
  const hCap = { ...session, capabilities: ["machine_harness_action_v1"] };
  const dropResp = { type: "machine_harness_action_result", requestId: "harness:00000000-0000-4000-8000-000000000001", result: { presetId: "cursor", action: "quota_access_off", status: "succeeded", item: { id: "cursor", installed: true, quotaAccess: "not_granted" } } };
  for (const [ans, expected] of [[{ registrationQuotaChanged: true }, [{ ownerUserId: "user-1", machineId: "machine-1" }]], [{}, []]]) {
    const ch = [];
    await authorityPort({ commands: recordingCommands([], () => ans), quotaChanged: async (r) => ch.push(r) }).execute(hCap, dropResp);
    assert.deepEqual(ch, expected);
  }
  const auditAt = "2026-12-03T14:50:00.000Z";
  const loginResp = { type: "machine_harness_action_result", requestId: "harness:00000000-0000-4000-8000-000000000002", result: { presetId: "antigravity", action: "login_finish", status: "succeeded", login: { state: "signed_in", flow: "url_paste_code" } } };
  const probed = []; const kept = [];
  await authorityPort({ commands: recordingCommands([], () => ({ registrationQuotaChanged: true, registrationQuotaProbeHarness: "antigravity", audit: { at: auditAt } })), harnessSignedIn: async (i) => probed.push(i), keepAlive: (t) => kept.push(t) }).execute(hCap, loginResp);
  await Promise.all(kept);
  assert.deepEqual(probed, [{ ownerUserId: "user-1", machineId: "machine-1", harness: "antigravity", readAfter: auditAt }]);
  const warnLog = await capturingConsole(async () => {
    const fKept = [];
    const r = await authorityPort({ commands: recordingCommands([], () => ({ registrationQuotaProbeHarness: "antigravity", audit: { at: auditAt } })), harnessSignedIn: async () => { throw new Error("probe unavailable"); }, keepAlive: (t) => fKept.push(t) }).execute(hCap, loginResp);
    assert.equal(r.type, "machine_command_completion_acked");
    await Promise.all(fKept);
  });
  assert.equal(warnLog.warn.length, 1);
  for (const ans of [{ reused: true, registrationQuotaProbeHarness: "antigravity", audit: { at: auditAt } }, { registrationQuotaChanged: true, audit: { at: auditAt } }]) {
    const sk = [];
    await authorityPort({ commands: recordingCommands([], () => ans), harnessSignedIn: async (i) => sk.push(i) }).execute(hCap, loginResp);
    assert.deepEqual(sk, []);
  }
  const snapProbed = []; const snapKept = [];
  await authorityPort({ commands: recordingCommands([], () => ({ registrationQuotaChanged: true, registrationQuotaProbeHarness: "antigravity", registrationQuotaProbeHarnesses: ["antigravity", "claude"], audit: { at: auditAt } })), harnessSignedIn: async (i) => snapProbed.push(i), keepAlive: (t) => snapKept.push(t) }).execute(hCap, { type: "machine_run_snapshot", runs: [] });
  await Promise.all(snapKept);
  assert.deepEqual(snapProbed.map((p) => p.harness), ["antigravity", "claude"]);

  // Lease renew (with & without evidence) + journal admission.
  const rCalls = [];
  const renewReply = await authorityPort({ commands: recordingCommands(rCalls, () => ({ leaseUntil: "2026-08-16T07:00:00.000Z" })) }).execute(session, { type: "machine_command_lease_renew", requestId: "renew-1", controlId: "spawn-1", relayLease: LEASE });
  assert.deepEqual([renewReply.type, rCalls[0].input.action, rCalls[0].input.leaseMs], ["machine_command_lease_renewed", "renew", 60_000]);
  await assert.rejects(() => authorityPort({ commands: { async command() { throw new Error("must not run"); } } }).execute(session, { type: "machine_command_lease_renew", requestId: "renew-2", controlId: "spawn-2" }), (e) => e.failure?.code === "machine_command_lease_evidence_required");
  const admCalls = []; const admittedAt = new Date().toISOString();
  const admReply = await authorityPort({ commands: recordingCommands(admCalls, (n) => (n === "machine-daemon-control" ? { leaseUntil: "2026-08-16T07:00:00.000Z" } : {})) }).execute(session, { type: "machine_command_admitted", requestId: "admit:spawn-1", controlId: "spawn-1", launchId: "launch-1", channelId: "channel-1", admittedAt, relayLease: LEASE });
  assert.deepEqual([admReply.type, admCalls[0].input.action, admCalls[1].name, admCalls[1].input.state], ["machine_command_admission_acked", "renew", "agent-launch-update", "admitted"]);
});

test("activation recovery, connect hostname/wakes, snapshots, official bootstrap prompts, and inline spawn admission", async () => {
  // Recovery connect + activation begin/prepare + activation_advance online wake.
  const aCalls = [];
  const aPort = authorityPort({
    async authenticate() { return session.principal; },
    commands: recordingCommands(aCalls, (_n, i) => ({
      daemon: { id: "daemon-1", userId: "user-1", email: "owner@example.test", machineId: "machine-1", hostId: "host-1", name: "Workstation", status: "online", capabilities: [], metadata: {}, createdAt: "2026-08-30T00:00:00.000Z", updatedAt: "2026-08-30T00:00:00.000Z", lastSeenAt: "2026-08-30T00:00:00.000Z" },
      connectionEpoch: 8,
      activation: { transactionId: "tx-1", artifactSha256: "a".repeat(64), connectionEpoch: 8, phase: ["recover_connect", "activation_begin"].includes(i.action) ? "recovering" : "activation_prepared", receiptId: ["recover_connect", "activation_begin"].includes(i.action) ? "recovering:tx-1" : "prepared:tx-1", ...(i.action === "activation_prepare" ? { runSetDigest: "b".repeat(64) } : {}) },
    })),
  });
  const act = { mode: "recovering", transactionId: "tx-1", transactionNonce: "nonce-1", artifactSha256: "a".repeat(64), sourceConnectionEpoch: 7 };
  assert.equal((await aPort.authenticate({ type: "machine_daemon_connect", requestId: "c1", token: "t", displayName: "W", machineId: "machine-1", hostId: "host-1", activation: act })).connected.activation.phase, "recovering");
  assert.equal((await aPort.execute(session, { type: "machine_activation_begin", requestId: "b1", transactionId: "tx-1", transactionNonce: "nonce-1", artifactSha256: "a".repeat(64), sourceConnectionEpoch: 7 })).phase, "recovering");
  assert.equal((await aPort.execute({ ...session, connectionEpoch: 8, activationPhase: "recovering" }, { type: "machine_activation_prepare", requestId: "p1", transactionId: "tx-1", artifactSha256: "a".repeat(64), connectionEpoch: 8, runSetDigest: "b".repeat(64), expectedRunIds: ["run-1"], adoptedRunIds: ["run-1"], naturalTerminalRunIds: [] })).runSetDigest, "b".repeat(64));
  assert.deepEqual(aCalls.map((c) => c.input.action), ["recover_connect", "activation_begin", "activation_prepare"]);

  const advWoken = []; const advKept = [];
  const advPort = authorityPort({ commands: recordingCommands([], () => ({ activation: { transactionId: "tx-1", artifactSha256: "a".repeat(64), connectionEpoch: 8, phase: "active_fenced", receiptId: "active_fenced:tx-1" } })), machineConnected: async (r) => advWoken.push(r), keepAlive: (t) => advKept.push(t) });
  for (const phase of ["active_fenced", "active"]) await advPort.execute({ ...session, connectionEpoch: 8 }, { type: "machine_activation_advance", requestId: `adv-${phase}`, transactionId: "tx-1", artifactSha256: "a".repeat(64), connectionEpoch: 8, phase });
  await Promise.all(advKept);
  assert.deepEqual(advWoken, [{ ownerUserId: "user-1", machineId: "machine-1" }]);

  // Connect binds machineId/hostname, rejects control chars/foreign machine, and wakes channels asynchronously without failing on wake errors.
  const connCalls = []; const connWoken = []; const connKept = []; let finishWake;
  const connAns = (_n, i) => ({ daemon: { id: "d1", userId: "user-1", email: "o@e.t", name: "L", machineId: "machine-1", hostname: i.hostname, status: "online", metadata: {}, lastSeenAt: new Date().toISOString() }, connectionEpoch: 9 });
  const connPort = authorityPort({ async authenticate() { return { ...session.principal, hostId: "old-host", hostName: "old-host" }; }, commands: recordingCommands(connCalls, connAns), machineConnected: (r) => { connWoken.push(r); return new Promise((res) => { finishWake = res; }); }, keepAlive: (t) => connKept.push(t) });
  const connMsg = { type: "machine_daemon_connect", token: "cred", machineId: "machine-1", hostname: "new-host", displayName: "daemon" };
  const connRes = await connPort.authenticate(connMsg);
  assert.deepEqual([connRes.principal.hostId, connRes.connected.connectionEpoch, connWoken.length, connKept.length], ["new-host", 9, 1, 1]);
  finishWake(); await connKept[0];
  await assert.rejects(connPort.authenticate({ ...connMsg, hostname: "\u0000" }), /bounded observation/);
  await assert.rejects(connPort.authenticate({ ...connMsg, machineId: "machine-2" }), /does not match the Machine/);
  assert.equal(connCalls.length, 1);
  await capturingConsole(async () => {
    const fKept = [];
    assert.equal((await authorityPort({ async authenticate() { return session.principal; }, commands: recordingCommands([], connAns), machineConnected: async () => { throw new Error("wake refused"); }, keepAlive: (t) => fKept.push(t) }).authenticate(connMsg)).connected.connectionEpoch, 9);
    await fKept[0];
  });

  // Snapshots: causal epoch fencing, replayable flag, partial ack, channel fanout vs superseding queue.
  const snapCalls = []; const snapBg = [];
  const causalSess = { ...session, capabilities: ["machine_run_snapshot_causal_v1"] };
  const snapPort = authorityPort({ commands: recordingCommands(snapCalls, (_n, i) => (i.runLifecycleReplica ? { changedRunIds: [] } : { runLifecycleChannelIds: ["channel-1"] })), keepAlive: (t) => snapBg.push(t) });
  const causalSnap = { type: "machine_run_snapshot", snapshotComplete: true, registryConnectionEpoch: 7, registrySequence: 12, capturedAt: new Date().toISOString(), runs: [] };
  await snapPort.execute(causalSess, causalSnap); await Promise.all(snapBg);
  await snapPort.execute(causalSess, causalSnap); await Promise.all(snapBg);
  const reps = snapCalls.filter((c) => c.input.runLifecycleReplica === true);
  assert.equal(reps[0].input.commandId, reps[1].input.commandId);
  await assert.rejects(() => snapPort.execute(causalSess, { ...causalSnap, registryConnectionEpoch: 6, registrySequence: 13 }), /does not match the active connection/u);
  assert.deepEqual(await snapPort.execute(session, { type: "machine_run_snapshot", snapshotComplete: false, runs: [] }), { type: "machine_run_snapshot_acked" });
  const repFlags = snapCalls.filter((c) => c.input.action === "report" && !c.input.runLifecycleReplica).map((c) => c.input.replayable);
  assert.equal(repFlags.at(-1), false);

  const fanRec = []; const fanBg = [];
  const fanPort = authorityPort({
    keepAlive: (t) => fanBg.push(t),
    commands: { async command(_n, i) {
      if (i.action === "claim") return { commands: [{ controlId: "stop-1", commandType: "stop", ...LEASE, payload: { type: "machine_stop_agent", requestId: "stop-1", runId: "run-else", channelId: "channel-elsewhere" } }] };
      if (!i.runLifecycleReplica) return { runLifecycleChannelIds: ["channel-3"] };
      fanRec.push(i.channelId); return { changedRunIds: [] };
    } },
  });
  await fanPort.claimCommands(session);
  await fanPort.execute(session, { type: "machine_run_snapshot", snapshotComplete: false, runs: [] });
  assert.deepEqual([fanRec, fanBg.length], [["channel-3"], 0]);
  fanRec.length = 0;
  await fanPort.execute(session, { type: "machine_run_snapshot", snapshotComplete: true, runs: [] });
  await Promise.all(fanBg);
  assert.deepEqual(fanRec.sort(), ["channel-3", "channel-elsewhere"]);

  const qReps = []; const qBg = []; let releaseGate; const gate = new Promise((r) => { releaseGate = r; });
  const qSnapPort = authorityPort({
    commands: { async command(_n, i) { if (!i.runLifecycleReplica) return { runLifecycleChannelIds: ["c1", "c2"] }; qReps.push(i.commandId); if (qReps.length === 1) await gate; return { changedRunIds: [] }; } },
    keepAlive: (t) => qBg.push(t),
  });
  for (const seq of [1, 2, 3]) await qSnapPort.execute(causalSess, { type: "machine_run_snapshot", snapshotComplete: true, registryConnectionEpoch: 7, registrySequence: seq, capturedAt: new Date().toISOString(), runs: [] });
  assert.deepEqual([qReps.length, qBg.length], [1, 1]);
  releaseGate(); await Promise.all(qBg);
  assert.ok(qReps.length === 4 && qReps.every((id) => !id.includes(":7:2")));

  // Official Hub bootstrap prompts & harness presets (with and without bootstrap_prompt_texts_v1).
  const spawnItem = (requestId, extra) => ({ ...LEASE, payload: { type: "machine_spawn_agent", requestId, spaceId: "space-1", channelId: "channel-1", agentName: "codex", prompt: "go", workspace: { machineId: "machine-1", canonicalCwd: "/work" }, ...extra } });
  const promptPort = authorityPort({
    commands: { async command(_n, i) { return i.action === "claim" ? { commands: [spawnItem("by-preset", { runtime: "/usr/local/bin/claude", agentPresetId: "claude" }), spawnItem("by-launcher", { runtime: "codex.exe" }), spawnItem("custom", { runtime: "/opt/tool", agentPresetId: "custom", bootstrapPrompts: { schemaVersion: 1, bootstrap: "caller supplied rules" }, prompt: "ordinary user task", roleInitialPrompt: "registered instructions" })] } : {}; } },
  });
  const [byPreset, byLauncher, custom] = await promptPort.claimCommands(session);
  assert.deepEqual([byPreset.harness.id, byPreset.harness.displayName, byLauncher.harness.id, custom.harness], ["claude", undefined, "codex", undefined]);
  for (const cmd of [byPreset, byLauncher, custom]) {
    assert.equal(cmd.bootstrapPrompts.schemaVersion, 1);
    assert.match(cmd.bootstrapPrompts.bootstrap, /xmatrix <command> --help/);
    assert.doesNotMatch(JSON.stringify(cmd.bootstrapPrompts), /caller supplied|ordinary user task|registered instructions/);
    assert.ok(Buffer.byteLength(JSON.stringify(cmd.bootstrapPrompts)) < 32 * 1024);
  }
  assert.equal(byPreset.bootstrapPrompts.texts, undefined);
  const [withTexts] = await promptPort.claimCommands({ ...session, capabilities: ["bootstrap_prompt_texts_v1"] });
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /live-evaluated document/u);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /Recheck placement after edits or concurrent writes/u);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /Always reply inside inline comments/u);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /never back-patch new progress above newer turns/u);
  assert.doesNotMatch(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /living progress block|xmatrix send/u);

  // Inline spawn admission, startedFor attachment backfill, resume skip, refusal fallback, and recordDeliveredCommands.
  const inLease = { ...LEASE, leaseUntil: "2026-08-06T00:01:00.000Z" };
  const baseSpawn = inlineSpawnPayload("spawn-inline-1");
  const inCalls = []; const admitCalls = []; let admitMode = "ok";
  const inPort = authorityPort({
    commands: recordingCommands(inCalls, (_n, i) => (i.action === "claim" ? { daemon: { id: "daemon-1" }, connectionEpoch: 7, commands: [{ ...inLease, payload: baseSpawn }] } : {})),
    async admitInlineSpawn(i) {
      admitCalls.push(i);
      if (admitMode === "refuse") return undefined;
      if (admitMode === "throw") throw new Error("transient auth error");
      return { inlineAdmission: { leaseUntil: i.leaseUntil, token: "run-jwt-1", expiresIn: 600, principal: { runId: "run-1", instanceId: "channel-1:1" } }, ...(i.includeLaunchContext ? { inlineLaunchContext: { throughSequence: 42, text: "Channel history" } } : {}) };
    },
  });
  const [leg] = await inPort.claimCommands({ ...session, capabilities: ["machine_command_admission_ack_v1"] });
  assert.deepEqual([inCalls.at(-1).input.leaseMs, admitCalls.length, leg.inlineAdmission], [10_000, 0, undefined]);
  const [cap] = await inPort.claimCommands({ ...session, capabilities: ["machine_command_admission_ack_v1", "machine_spawn_inline_auth_v1", "machine_spawn_inline_launch_context_v1"] });
  assert.deepEqual([inCalls.at(-1).input.leaseMs, admitCalls[0].includeLaunchContext, cap.inlineAdmission.token, cap.inlineLaunchContext.throughSequence], [60_000, true, "run-jwt-1", 42]);

  const [withAtt] = await authorityPort({
    commands: recordingCommands([], () => ({ daemon: { id: "d1" }, connectionEpoch: 7, commands: [{ ...inLease, payload: baseSpawn }] })),
    async admitInlineSpawn(i) {
      return {
        inlineAdmission: { leaseUntil: i.leaseUntil, token: "t", expiresIn: 600, principal: {} },
        inlineLaunchContext: { throughSequence: 1, startedFor: { messageId: "msg-1", channelId: "channel-1", from: { kind: "user", label: "Daniel" }, body: "look", sentAt: "2026-12-02T09:56:33.140Z", attachments: [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png", size: 4200 }] } },
      };
    },
  }).claimCommands({ ...session, capabilities: ["machine_spawn_inline_auth_v1", "machine_spawn_inline_launch_context_v1"] });
  assert.deepEqual(withAtt.attachments, [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png", size: 4200, channelId: "channel-1", messageId: "msg-1" }]);

  const [resumed] = await authorityPort({
    commands: recordingCommands([], () => ({ daemon: { id: "d1" }, connectionEpoch: 7, commands: [{ ...inLease, payload: { ...baseSpawn, resume: true } }] })),
    async admitInlineSpawn(i) { admitCalls.push(i); return { inlineAdmission: { leaseUntil: i.leaseUntil, token: "run-jwt-resume", expiresIn: 600, principal: {} } }; },
  }).claimCommands({ ...session, capabilities: ["machine_spawn_inline_auth_v1", "machine_spawn_inline_launch_context_v1"] });
  assert.deepEqual([admitCalls.at(-1).includeLaunchContext, resumed.inlineAdmission.token, resumed.inlineLaunchContext], [false, "run-jwt-resume", undefined]);

  await capturingConsole(async () => {
    for (const mode of ["refuse", "throw"]) {
      admitMode = mode;
      const [fb] = await inPort.claimCommands({ ...session, capabilities: ["machine_spawn_inline_auth_v1"] });
      assert.deepEqual([fb.type, fb.inlineAdmission], ["machine_spawn_agent", undefined]);
    }
  });

  const directCalls = [];
  const directPort = authorityPort({ commands: recordingCommands(directCalls, () => ({ runLifecycleChannelId: "channel-1" })) });
  directPort.recordDeliveredCommands(session, [{ ...inlineSpawnPayload("spawn-direct-1"), relayLease: LEASE }]);
  assert.equal(directCalls.length, 0);
  const directReply = await directPort.execute(session, { type: "machine_spawn_result", requestId: "spawn-direct-1", runId: "run-1", executionKey: "exec-1", ok: true });
  assert.deepEqual([directReply.type, directCalls[0].input.action, directCalls[0].input.relayLease], ["machine_command_completion_acked", "complete", LEASE]);
});

test("machine reconnect wake isolates tasks, warns on transient failures, and reports contract bugs", async () => {
  const runCase = async (failures) => {
    const ran = [];
    let flushed = 0;
    const logs = await capturingConsole(() => runMachineReconnectWakes(
      ["wake_channels", "wake_instances", "verify_quota"].map((name) => [
        name,
        async () => { ran.push(name); if (failures[name]) throw failures[name]; },
      ]),
      async () => { flushed += 1; },
    ));
    return { ran, flushed, logs };
  };

  const transient = await runCase({
    wake_channels: new AgentLaunchHandoverUnavailable(503),
    wake_instances: Object.assign(new Error("connection failure"), { code: "08006" }),
  });
  assert.deepEqual(transient.ran, ["wake_channels", "wake_instances", "verify_quota"]);
  assert.equal(transient.flushed, 0);
  assert.equal(transient.logs.warn.length, 2);
  assert.equal(transient.logs.warn[0][0], "Machine reconnect could not wake its Channels");
  assert.deepEqual([transient.logs.warn[0][1].task, transient.logs.warn[1][1].task], ["wake_channels", "wake_instances"]);

  const contract = await runCase({
    wake_channels: new DatabaseContractError("a single read must be a lock-free SELECT"),
  });
  assert.deepEqual(contract.ran, ["wake_channels", "wake_instances", "verify_quota"]);
  assert.equal(contract.flushed, 1);
  assert.equal(contract.logs.warn.length, 1);
  assert.equal(contract.logs.warn[0][0], "xMatrix server operation failed");
  assert.deepEqual([contract.logs.warn[0][1].event, contract.logs.warn[0][1].task], ["machine.reconnect.wake", "wake_channels"]);
});
