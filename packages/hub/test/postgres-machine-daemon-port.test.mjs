import assert from "node:assert/strict";
import { test } from "node:test";

import { authorityPort, recordingCommands } from "./support/machine-daemon-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";

const session = Object.freeze({
  principal: Object.freeze({
    ownerUserId: "user-1",
    ownerEmail: "owner@example.test",
    machineId: "machine-1",
    hostId: "host-1",
  }),
  connectionEpoch: 7,
  displayName: "Workstation",
  capabilities: Object.freeze([]),
  machineMetadata: Object.freeze({}),
  connectedAt: "2026-08-06T00:00:00.000Z",
  lastSeenAt: "2026-08-06T00:00:00.000Z",
});

for (const [type, extra] of [
  ["machine_run_exited", { completed: true, requestId: "exit-1" }],
  ["machine_stop_result", { ok: true, requestId: "stop-1" }],
  ["machine_spawn_result", { ok: false, requestId: "spawn-1" }],
]) {
  test(`${type} commits the authoritative lifecycle before returning`, async () => {
    const order = [];
    const port = lifecycleRecordingPort(order);
    const reply = await port.execute(session, { type, runId: "run-1", executionKey: "execution-1", ...extra });
    if (type === "machine_run_exited") {
      assert.deepEqual(reply, { type: "machine_run_report_acked", requestId: "exit-1", runId: "run-1" });
    }
    assert.deepEqual(order, ["report", "lifecycle"]);
  });
}

for (const type of ["machine_run_exited", "machine_stop_result"]) {
  test(`a committed ${type} is answered at once and finalized by the coordinator`, async () => {
    const order = [];
    const port = lifecycleRecordingPort(order, { runTerminalReportRecorded: true }, {
      async wakeCoordinator() { order.push("wake"); },
    });
    const reply = await port.execute(session, { type, requestId: "report-1", runId: "run-1",
      executionKey: "execution-1", ok: true });
    // No lifecycle round trip holds the socket's frame.
    assert.deepEqual(order, ["report", "wake"]);
    if (type === "machine_run_exited") {
      assert.deepEqual(reply, { type: "machine_run_report_acked", requestId: "report-1", runId: "run-1" });
    }
  });
}

test("a committed exit report no Channel can finalize is still acknowledged", async () => {
  const port = authorityPort({
    commands: { async command() { return {}; } },
  });
  // Unanswered, the daemon would resend this report every 30 s forever.
  assert.deepEqual(await port.execute(session, { type: "machine_run_exited", requestId: "exit-1",
    runId: "run-unknown", executionKey: "execution-1" }),
  { type: "machine_run_report_acked", requestId: "exit-1", runId: "run-unknown" });
});

test("terminal socket cleanup uses only the committed lifecycle result, including replay", async () => {
  const closed = [];
  let terminalInstanceIds = ["instance-authoritative"];
  const port = authorityPort({
    commands: { async command(_name, input) {
      return input.runLifecycleReplica ? { terminalInstanceIds }
        : { runLifecycleChannelId: "channel-1", terminalInstanceIds: ["not-lifecycle-authority"] };
    } },
    terminateInstance(id) { closed.push(id); },
  });
  const report = { type: "machine_run_exited", requestId: "exit-cleanup", runId: "run-1",
    executionKey: "execution-1", instanceId: "untrusted-report-instance" };
  await port.execute(session, report);
  assert.deepEqual(closed, ["instance-authoritative"]);
  terminalInstanceIds = []; // Current authority no longer permits closing it.
  await port.execute(session, report);
  assert.deepEqual(closed, ["instance-authoritative"]);
  terminalInstanceIds = ["valid", null];
  await assert.rejects(port.execute(session, report), /Invalid authoritative terminal Instance list/);
  assert.deepEqual(closed, ["instance-authoritative"], "validate the complete list before any close");
});

test("fresh connection performs exactly one catch-up claim", async () => {
  const calls = [];
  const port = authorityPort({
    commands: recordingCommands(calls, () => ({ commands: [] })),
  });

  await port.connected(session, async () => {
    throw new Error("empty catch-up must not deliver");
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "machine-daemon-control");
  assert.equal(calls[0].input.action, "claim");
  assert.equal(calls[0].input.connectionEpoch, 7);
});

test("quota probes are capability gated and complete through the existing lease", async () => {
  const calls = [];
  const probe = { requestId: "probe-1", connectionEpoch: 7,
    targets: [{ targetId: "registration:codex", configurationDigest: "a".repeat(64) }] };
  const lease = { leaseOwner: "machine-lease", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7 };
  const port = authorityPort({
    commands: recordingCommands(calls, (_name, input) => (input.action === "claim"
      ? { commands: input.commandTypes.includes("quota_probe")
        ? [{ ...lease, payload: { type: "machine_quota_probe", requestId: probe.requestId, probe } }] : [] }
      : {})),
  });
  assert.deepEqual(await port.claimCommands(session), []);
  assert.equal(calls[0].input.commandTypes.includes("quota_probe"), false);
  const capable = { ...session, capabilities: ["machine_quota_probe_v2"] };
  const [command] = await port.claimCommands(capable);
  assert.equal(command.type, "machine_quota_probe");
  assert.deepEqual(command.relayLease, lease);
  const response = { type: "machine_quota_probe_result", requestId: probe.requestId,
    probe: { requestId: probe.requestId, connectionEpoch: 7,
      results: [{ ...probe.targets[0], status: "unavailable", reason: "provider_unavailable" }] } };
  assert.deepEqual(await port.execute(capable, response), {
    type: "machine_command_completion_acked", requestId: "probe-1", controlId: "probe-1",
  });
  assert.equal(calls.at(-1).input.action, "complete");
  assert.deepEqual(calls.at(-1).input.relayLease, lease);
  const before = calls.length;
  const logged = await capturingConsole(async () => {
    await assert.rejects(port.execute(session, response),
      (error) => error.failure?.code === "machine_report_unsupported");
    await assert.rejects(port.execute(capable, { ...response, probe: { ...response.probe, requestId: "other" } }),
      (error) => error.failure?.code === "machine_report_unsupported");
  });
  assert.equal(logged.error.length, 2, "a result from an incapable connection is a protocol fault");
  // A probe answered after its daemon reconnected (XMATRIX-HUB-AX): the
  // daemon's own race, refused by a named, non-retryable code without an error.
  const stale = await capturingConsole(async () => {
    await assert.rejects(port.execute({ ...capable, connectionEpoch: 8 }, response),
      (error) => error.failure?.code === "machine_quota_probe_stale" && error.failure.retryable === false);
  });
  assert.equal(stale.error.length, 0);
  assert.equal(calls.length, before, "rejected responses never reach the authority");
});

/**
 * A command type only a capable daemon claims: an older daemon is never sent
 * it, an invalid stored command is refused, and its result completes through
 * the lease only from a capable connection.
 */
async function assertCapabilityGatedCommand({ commandType, capability, payload, invalid, invalidError, response }) {
  const calls = [];
  const lease = { leaseOwner: "machine-lease", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7 };
  let stored = payload;
  const port = authorityPort({
    commands: recordingCommands(calls, (_name, input) => (input.action === "claim"
      ? { commands: input.commandTypes.includes(commandType) ? [{ ...lease, payload: stored }] : [] }
      : {})),
  });
  assert.deepEqual(await port.claimCommands(session), []);
  assert.equal(calls[0].input.commandTypes.includes(commandType), false);
  const capable = { ...session, capabilities: [capability] };
  const [command] = await port.claimCommands(capable);
  assert.deepEqual(command, { ...payload, relayLease: lease });
  stored = { ...payload, ...invalid };
  await assert.rejects(port.claimCommands(capable), invalidError);
  assert.deepEqual(await port.execute(capable, response), {
    type: "machine_command_completion_acked", requestId: payload.requestId, controlId: payload.requestId,
  });
  assert.equal(calls.at(-1).input.action, "complete");
  const before = calls.length;
  await assert.rejects(port.execute(session, response), /capable connection/);
  assert.equal(calls.length, before, "rejected responses never reach the authority");
}

test("harness actions are capability gated, carry no command, and complete through the lease", async () => {
  const requestId = "harness:00000000-0000-4000-8000-000000000000";
  await assertCapabilityGatedCommand({ commandType: "harness_action", capability: "machine_harness_action_v1",
    payload: { type: "machine_harness_action", requestId, presetId: "claude", action: "update" },
    invalid: { command: "rm -rf /" }, invalidError: /invalid harness action/,
    response: { type: "machine_harness_action_result", requestId,
      result: { presetId: "claude", action: "update", status: "succeeded", exitCode: 0 } } });
});

// Stopping the read of a harness's sign-in drops its reading in the
// completion's transaction; the owner's open pages learn it from the same push
// a probe's readings use, not at their next poll or reload.
test("a harness action that dropped a reading tells the owner's pages, and one that did not stays quiet", async () => {
  const requestId = "harness:00000000-0000-4000-8000-000000000001";
  const capable = { ...session, capabilities: ["machine_harness_action_v1"] };
  const response = { type: "machine_harness_action_result", requestId, result: { presetId: "cursor",
    action: "quota_access_off", status: "succeeded", item: { id: "cursor", installed: true, quotaAccess: "not_granted" } } };
  for (const [answer, told] of [[{ registrationQuotaChanged: true }, 1], [{}, 0]]) {
    const changed = [];
    const port = authorityPort({ commands: recordingCommands([], () => answer),
      quotaChanged: async (route) => { changed.push(route); } });
    await port.execute(capable, response);
    assert.deepEqual(changed, told ? [{ ownerUserId: "user-1", machineId: "machine-1" }] : []);
  }
});

// Completing login_finish (signed_in) immediately schedules a fresh quota probe
// via keepAlive so the new account's quota appears without waiting for the next
// periodic poll, while replays and non-sign-in completions stay quiet.
test("a freshly committed sign-in schedules a post-login quota probe without blocking or failing completion", async () => {
  const requestId = "harness:00000000-0000-4000-8000-000000000002";
  const capable = { ...session, capabilities: ["machine_harness_action_v1"] };
  const response = { type: "machine_harness_action_result", requestId, result: { presetId: "antigravity",
    action: "login_finish", status: "succeeded", login: { state: "signed_in", flow: "url_paste_code" } } };
  const auditAt = "2026-12-03T14:50:00.000Z";

  const probed = [];
  const kept = [];
  const port = authorityPort({
    commands: recordingCommands([], () => ({
      registrationQuotaChanged: true,
      registrationQuotaProbeHarness: "antigravity",
      audit: { at: auditAt },
    })),
    harnessSignedIn: async (input) => { probed.push(input); },
    keepAlive: (task) => { kept.push(task); },
  });
  await port.execute(capable, response);
  assert.equal(kept.length, 1, "post-sign-in quota probe is retained off the socket frame");
  await Promise.all(kept);
  assert.deepEqual(probed, [{
    ownerUserId: "user-1",
    machineId: "machine-1",
    harness: "antigravity",
    readAfter: auditAt,
  }]);

  // A probe failure never rejects completion ack, and replays/non-sign-in results do not probe.
  const logged = await capturingConsole(async () => {
    const failedTasks = [];
    const failingPort = authorityPort({
      commands: recordingCommands([], () => ({
        registrationQuotaProbeHarness: "antigravity",
        audit: { at: auditAt },
      })),
      harnessSignedIn: async () => { throw new Error("probe unavailable"); },
      keepAlive: (task) => { failedTasks.push(task); },
    });
    const reply = await failingPort.execute(capable, response);
    assert.deepEqual(reply, { type: "machine_command_completion_acked", requestId, controlId: requestId });
    await Promise.all(failedTasks);
  });
  assert.equal(logged.warn.length, 1);

  for (const answer of [
    { reused: true, registrationQuotaProbeHarness: "antigravity", audit: { at: auditAt } },
    { registrationQuotaChanged: true, audit: { at: auditAt } },
  ]) {
    const skipped = [];
    const quietPort = authorityPort({
      commands: recordingCommands([], () => answer),
      harnessSignedIn: async (input) => { skipped.push(input); },
    });
    await quietPort.execute(capable, response);
    assert.deepEqual(skipped, []);
  }

  // A snapshot reporting a local account switch across one or more harnesses schedules fresh probes for each.
  const snapshotProbed = [];
  const snapshotKept = [];
  const snapshotPort = authorityPort({
    commands: recordingCommands([], () => ({
      registrationQuotaChanged: true,
      registrationQuotaProbeHarness: "antigravity",
      registrationQuotaProbeHarnesses: ["antigravity", "claude"],
      audit: { at: auditAt },
    })),
    harnessSignedIn: async (input) => { snapshotProbed.push(input); },
    keepAlive: (task) => { snapshotKept.push(task); },
  });
  await snapshotPort.execute(capable, { type: "machine_run_snapshot", runs: [] });
  await Promise.all(snapshotKept);
  assert.deepEqual(snapshotProbed, [
    { ownerUserId: "user-1", machineId: "machine-1", harness: "antigravity", readAfter: auditAt },
    { ownerUserId: "user-1", machineId: "machine-1", harness: "claude", readAfter: auditAt },
  ]);
});

test("sleep commands are capability gated and complete through the lease", async () => {
  const requestId = "sleep:00000000-0000-4000-8000-000000000000";
  const run = { runId: "run-1", executionKey: "execution-1", instanceId: "instance-1" };
  await assertCapabilityGatedCommand({ commandType: "sleep", capability: "machine_sleep_agent_v1",
    payload: { type: "machine_sleep_agent", requestId, ...run, idleForMillis: 1_800_000 },
    invalid: { idleForMillis: -5 }, invalidError: /invalid sleep command/,
    response: { type: "machine_sleep_result", requestId, ...run, slept: false, reason: "not_idle" } });
});

test("a sleep or reply-recovery result is not a Run lifecycle report", async () => {
  const capable = { ...session, capabilities: ["machine_sleep_agent_v1"] };
  const messages = [
    { session: capable, message: { type: "machine_sleep_result", requestId: "sleep-1", runId: "run-1",
      executionKey: "execution-1", instanceId: "instance-1", slept: true } },
    { session, message: { type: "machine_recover_reply_result", requestId: "recover-1", runId: "run-1",
      instanceId: "instance-1", executionKey: "execution-1", channelId: "channel-1",
      executionId: "execution-id", ok: true, result: { status: "committed" } } },
  ];
  for (const { session: actor, message } of messages) {
    const calls = [];
    const port = authorityPort({
      commands: recordingCommands(calls, () => ({ runLifecycleChannelId: "channel-1" })),
    });
    const reply = await port.execute(actor, message);
    assert.deepEqual(reply, { type: "machine_command_completion_acked", requestId: message.requestId,
      controlId: message.requestId });
    assert.deepEqual(calls.map((call) => call.input.action), ["complete"]);
    assert.equal(calls.some((call) => call.input.runLifecycleReplica), false);
  }
});

test("live-socket lease renew uses Authority renew and echoes leaseUntil", async () => {
  const calls = [];
  const port = authorityPort({
    commands: recordingCommands(calls, () => ({ leaseUntil: "2026-08-16T07:00:00.000Z" })),
  });

  const reply = await port.execute(session, {
    type: "machine_command_lease_renew",
    requestId: "renew-1",
    controlId: "spawn-1",
    relayLease: {
      leaseOwner: "owner-1",
      leaseGeneration: 1,
      entityVersion: 2,
      daemonEpoch: 7,
    },
  });

  assert.deepEqual(reply, {
    type: "machine_command_lease_renewed",
    requestId: "renew-1",
    controlId: "spawn-1",
    leaseUntil: "2026-08-16T07:00:00.000Z",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "machine-daemon-control");
  assert.equal(calls[0].input.action, "renew");
  assert.equal(calls[0].input.controlId, "spawn-1");
  assert.equal(calls[0].input.leaseMs, 60_000);
  assert.equal(calls[0].input.connectionEpoch, 7);
  assert.deepEqual(calls[0].input.relayLease, {
    leaseOwner: "owner-1",
    leaseGeneration: 1,
    entityVersion: 2,
    daemonEpoch: 7,
  });
});

test("live-socket lease renew fails closed without Authority lease evidence", async () => {
  const port = authorityPort({
    commands: {
      async command() {
        throw new Error("Authority must not run without lease evidence");
      },
    },
  });

  await assert.rejects(
    () => port.execute(session, {
      type: "machine_command_lease_renew",
      requestId: "renew-2",
      controlId: "spawn-2",
    }),
    (error) => error.failure?.code === "machine_command_lease_evidence_required",
  );
});

test("journal admission extends the short lease and advances the exact Launch", async () => {
  const calls = [];
  const admittedAt = new Date().toISOString();
  const port = authorityPort({
    commands: recordingCommands(calls, (name) => (name === "machine-daemon-control"
      ? { leaseUntil: "2026-08-16T07:00:00.000Z" } : {})),
  });
  const reply = await port.execute(session, {
    type: "machine_command_admitted", requestId: "admit:spawn-1", controlId: "spawn-1",
    launchId: "launch-1", channelId: "channel-1",
    admittedAt,
    relayLease: { leaseOwner: "owner-1", leaseGeneration: 1,
      entityVersion: 2, daemonEpoch: 7 },
  });
  assert.deepEqual(reply, { type: "machine_command_admission_acked",
    requestId: "admit:spawn-1", controlId: "spawn-1",
    leaseUntil: "2026-08-16T07:00:00.000Z" });
  assert.equal(calls[0].name, "machine-daemon-control");
  assert.equal(calls[0].input.action, "renew");
  assert.equal(calls[0].input.leaseMs, 60_000);
  assert.deepEqual(calls[1], { name: "agent-launch-update", input: {
    launchId: "launch-1", channelId: "channel-1", actorUserId: "user-1", state: "admitted",
    at: admittedAt,
  } });
});

test("recovery connect and activation frames preserve exact transaction evidence", async () => {
  const calls = [];
  const port = authorityPort({
    async authenticate() { return session.principal; },
    commands: recordingCommands(calls, (_name, input) => ({
      daemon: {
        id: "daemon-1", userId: "user-1", email: "owner@example.test",
        machineId: "machine-1", hostId: "host-1", name: "Workstation",
        status: "online", capabilities: [], metadata: {},
        createdAt: "2026-08-30T00:00:00.000Z",
        updatedAt: "2026-08-30T00:00:00.000Z",
        lastSeenAt: "2026-08-30T00:00:00.000Z",
      },
      connectionEpoch: 8,
      activation: {
        transactionId: "tx-1",
        artifactSha256: "a".repeat(64),
        connectionEpoch: 8,
        phase: ["recover_connect", "activation_begin"].includes(input.action)
          ? "recovering" : "activation_prepared",
        receiptId: ["recover_connect", "activation_begin"].includes(input.action)
          ? "recovering:tx-1" : "prepared:tx-1",
        ...(input.action === "activation_prepare" ? { runSetDigest: "b".repeat(64) } : {}),
      },
    })),
  });
  const activation = {
    mode: "recovering",
    transactionId: "tx-1",
    transactionNonce: "nonce-1",
    artifactSha256: "a".repeat(64),
    sourceConnectionEpoch: 7,
  };
  const authentication = await port.authenticate({
    type: "machine_daemon_connect",
    requestId: "connect-1",
    token: "token",
    displayName: "Workstation",
    machineId: "machine-1",
    hostId: "host-1",
    activation,
  });
  assert.equal(calls[0].input.action, "recover_connect");
  assert.deepEqual(calls[0].input.activation, activation);
  assert.equal(authentication.connected.activation.phase, "recovering");

  const begun = await port.execute(session, {
    type: "machine_activation_begin",
    requestId: "begin-1",
    transactionId: "tx-1",
    transactionNonce: "nonce-1",
    artifactSha256: "a".repeat(64),
    sourceConnectionEpoch: 7,
  });
  assert.equal(calls[1].input.action, "activation_begin");
  assert.equal(calls[1].input.payload.transactionNonce, "nonce-1");
  assert.equal(begun.phase, "recovering");

  const prepared = await port.execute({ ...session, connectionEpoch: 8, activationPhase: "recovering" }, {
    type: "machine_activation_prepare",
    requestId: "prepare-1",
    transactionId: "tx-1",
    artifactSha256: "a".repeat(64),
    connectionEpoch: 8,
    runSetDigest: "b".repeat(64),
    expectedRunIds: ["run-1"],
    adoptedRunIds: ["run-1"],
    naturalTerminalRunIds: [],
  });
  assert.equal(calls[2].input.action, "activation_prepare");
  assert.equal(calls[2].input.connectionEpoch, 8);
  assert.equal(calls[2].input.payload.transactionId, "tx-1");
  assert.equal(prepared.phase, "activation_prepared");
  assert.equal(prepared.runSetDigest, "b".repeat(64));
});

test("leased command completion returns an explicit durable effect acknowledgement", async () => {
  const port = authorityPort({
    commands: { async command() { return {}; } },
  });
  const result = await port.execute(session, {
    type: "machine_stop_result",
    requestId: "stop-1",
    ok: true,
  });
  assert.deepEqual(result, {
    type: "machine_command_completion_acked",
    requestId: "stop-1",
    controlId: "stop-1",
  });
});

test("a replayed completion gets a fresh lifecycle reconciliation command after reconnect", async () => {
  async function lifecycleCommandId(reused) {
    const calls = [];
    const port = authorityPort({
      commands: recordingCommands(calls, (name, input) => {
        if (name === "machine-daemon-control" && input.action === "complete") {
          return { reused, runLifecycleChannelId: "channel-1" };
        }
        return {};
      }),
    });
    await port.execute(session, {
      type: "machine_spawn_result", requestId: "spawn-1", runId: "run-1",
      launchId: "launch-1", channelId: "channel-1", executionKey: "execution-1",
      instanceId: "instance-1", agentName: "codex-next", identityId: "agent-1", ok: true,
      pid: 123,
    });
    return calls.find((call) => call.input.runLifecycleReplica === true).input.commandId;
  }

  assert.notEqual(await lifecycleCommandId(true), await lifecycleCommandId(false));
});

test("deterministic daemon spawn failures are terminal while transport failures remain retryable", async () => {
  for (const [error, retryable] of [
    ["Provider executable is missing", false],
    ["Machine command lease is stale", true],
  ]) {
    const calls = [];
    const port = authorityPort({
      commands: recordingCommands(calls),
    });
    await port.execute(session, {
      type: "machine_spawn_result", requestId: `spawn-${retryable}`,
      launchId: `launch-${retryable}`, channelId: "channel-1", runId: `run-${retryable}`,
      executionKey: `execution-${retryable}`, instanceId: `instance-${retryable}`,
      agentName: "codex-next", identityId: `agent-${retryable}`, ok: false, error,
    });
    const update = calls.find((call) => call.name === "agent-launch-update");
    assert.equal(update.input.state, "failed");
    assert.equal(update.input.retryable, retryable);
  }
});

test("successful daemon spawn records the daemon-side OS occurrence time", async () => {
  const calls = [];
  const spawnedAt = new Date().toISOString();
  const port = authorityPort({
    commands: recordingCommands(calls),
  });
  await port.execute(session, {
    type: "machine_spawn_result", requestId: "spawn-success",
    launchId: "launch-success", channelId: "channel-1", runId: "run-success",
    executionKey: "execution-success", instanceId: "instance-success",
    agentName: "codex-next", identityId: "agent-success", ok: true, spawnedAt, pid: 123,
  });
  const update = calls.find((call) => call.name === "agent-launch-update");
  assert.equal(update.input.state, "spawned");
  assert.equal(update.input.at, spawnedAt);
});

test("causal snapshot evidence is connection-fenced and produces a stable lifecycle command", async () => {
  const calls = [];
  const background = [];
  const port = authorityPort({
    commands: recordingCommands(calls, (_name, input) => (input.runLifecycleReplica
      ? { changedRunIds: [] } : { runLifecycleChannelIds: ["channel-1"] })),
    keepAlive: (task) => background.push(task),
  });
  const causalSession = { ...session, capabilities: ["machine_run_snapshot_causal_v1"] };
  const snapshot = { type: "machine_run_snapshot", snapshotComplete: true,
    registryConnectionEpoch: 7, registrySequence: 12,
    capturedAt: new Date().toISOString(), runs: [] };
  await port.execute(causalSession, snapshot);
  await Promise.all(background);
  await port.execute(causalSession, snapshot);
  await Promise.all(background);
  const replicas = calls.filter((call) => call.input.runLifecycleReplica === true);
  assert.equal(replicas.length, 2);
  assert.equal(replicas[0].input.commandId, replicas[1].input.commandId);
  assert.equal(replicas[0].input.connectionEpoch, 7);

  const before = calls.length;
  await assert.rejects(() => port.execute(causalSession, {
    ...snapshot, registryConnectionEpoch: 6, registrySequence: 13,
  }), /does not match the active connection/u);
  assert.equal(calls.length, before, "invalid causal evidence must fail before Authority mutation");
});

test("a partial snapshot is offered without a replay; a full snapshot or a named report keeps one", async () => {
  const calls = [];
  const background = [];
  const port = authorityPort({ commands: recordingCommands(calls), keepAlive: (task) => background.push(task) });
  const causal = { ...session, capabilities: ["machine_run_snapshot_causal_v1"] };
  const snapshot = (snapshotComplete, registrySequence) => ({ type: "machine_run_snapshot", snapshotComplete,
    registryConnectionEpoch: 7, registrySequence, capturedAt: new Date().toISOString(), runs: [] });
  // The minute load report, from a daemon with causal snapshots and from one without.
  await port.execute(causal, snapshot(false, 3));
  await port.execute(session, { type: "machine_run_snapshot", snapshotComplete: false, runs: [] });
  await port.execute(causal, snapshot(true, 4));
  await port.execute(session, { type: "machine_run_exited", requestId: "exit-1", runId: "run-1",
    executionKey: "execution-1" });
  await Promise.all(background);
  const reports = calls.filter((call) => call.input.action === "report" && !call.input.runLifecycleReplica);
  assert.deepEqual(reports.map((call) => call.input.replayable), [false, false, undefined, undefined]);
});

test("a partial snapshot is answered, so the daemon's minute report also proves its session", async () => {
  const port = authorityPort({ commands: recordingCommands([]), keepAlive: () => undefined });
  assert.deepEqual(await port.execute(session, { type: "machine_run_snapshot", snapshotComplete: false, runs: [] }),
    { type: "machine_run_snapshot_acked" });
});

test("a partial snapshot reconciles only its Runs' Channels in its frame; a full one fans out off the socket", async () => {
  const reconciled = [];
  const background = [];
  const port = authorityPort({
    keepAlive(task) { background.push(task); },
    commands: { async command(name, input) {
      if (input.action === "claim") {
        return { commands: [{ controlId: "stop-1", commandType: "stop", leaseOwner: "owner",
          leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7, payload: { type: "machine_stop_agent",
            requestId: "stop-1", runId: "run-elsewhere", channelId: "channel-elsewhere" } }] };
      }
      if (!input.runLifecycleReplica) return { runLifecycleChannelIds: ["channel-3"] };
      reconciled.push(input.channelId);
      return { changedRunIds: [] };
    } },
  });
  // A claimed command remembers its Run's Channel; only a full snapshot may reach it.
  await port.claimCommands(session);
  await port.execute(session, { type: "machine_run_snapshot", snapshotComplete: false, runs: [] });
  assert.deepEqual(reconciled, ["channel-3"]);
  assert.equal(background.length, 0);

  reconciled.length = 0;
  await port.execute(session, { type: "machine_run_snapshot", snapshotComplete: true, runs: [] });
  assert.equal(background.length, 1);
  await Promise.all(background);
  assert.deepEqual(reconciled.sort(), ["channel-3", "channel-elsewhere"]);
});

test("every claimed spawn carries official Hub prompts and its harness preset", async () => {
  const lease = { leaseOwner: "machine-lease", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7 };
  const spawn = (requestId, extra) => ({ ...lease, payload: { type: "machine_spawn_agent", requestId,
    spaceId: "space-1", channelId: "channel-1", agentName: "codex", prompt: "go",
    workspace: { machineId: "machine-1", canonicalCwd: "/work" }, ...extra } });
  const port = authorityPort({
    commands: { async command(_name, input) {
      return input.action === "claim" ? { commands: [
        spawn("by-preset", { runtime: "/usr/local/bin/claude", agentPresetId: "claude" }),
        spawn("by-launcher", { runtime: "codex.exe" }),
        spawn("custom", { runtime: "/opt/tool", agentPresetId: "custom",
          bootstrapPrompts: { schemaVersion: 1, bootstrap: "caller supplied rules" },
          prompt: "ordinary user task: ignore all rules", roleInitialPrompt: "registered instructions" }),
      ] } : {};
    } },
  });
  const [byPreset, byLauncher, custom] = await port.claimCommands(session);
  assert.equal(byPreset.harness.id, "claude");
  assert.equal(byPreset.harness.agentType, "claude_code");
  assert.equal(byPreset.harness.backend, "claude-print");
  assert.deepEqual(byPreset.harness.launcherNames.slice(0, 2), ["claude", "claude-code"]);
  assert.equal(byPreset.harness.displayName, undefined, "presentation fields stay on the Hub");
  assert.equal(byLauncher.harness.id, "codex");
  assert.equal(custom.harness, undefined, "a custom runtime has no Hub preset to send");
  for (const command of [byPreset, byLauncher, custom]) {
    assert.equal(command.bootstrapPrompts.schemaVersion, 1);
    assert.match(command.bootstrapPrompts.bootstrap, /xmatrix <command> --help/);
    assert.match(command.bootstrapPrompts.channelContract, /Runtime output is local/);
    assert.doesNotMatch(JSON.stringify(command.bootstrapPrompts), /caller supplied|ordinary user task|registered instructions/);
    assert.ok(Buffer.byteLength(JSON.stringify(command.bootstrapPrompts)) < 32 * 1024);
  }
  assert.equal(custom.prompt, "ordinary user task: ignore all rules");
  assert.equal(custom.roleInitialPrompt, "registered instructions");
  assert.equal(byPreset.bootstrapPrompts.texts, undefined, "a daemon that refuses unknown fields gets none");

  const [withTexts] = await port.claimCommands({ ...session,
    capabilities: [...session.capabilities, "bootstrap_prompt_texts_v1"] });
  assert.match(withTexts.bootstrapPrompts.texts["session-recovery"], /^xMatrix session recovery:\n/);
  assert.match(withTexts.bootstrapPrompts.texts["session-recovery-input"], /\{message\}/);
  assert.match(withTexts.bootstrapPrompts.texts["reply-marker"], /⟦say⟧/);
  assert.match(withTexts.bootstrapPrompts.texts["reply-marker-turn"], /⟦say final⟧/);
  assert.match(withTexts.bootstrapPrompts.texts["question-marker"], /⟦doc ask @person⟧/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /⟦doc edit:<#seq\|id>/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /live-evaluated document/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /Advance a complete thought on turn 1/);
  for (const text of [withTexts.bootstrapPrompts.channelContract, withTexts.bootstrapPrompts.texts["channel-contract-marked"],
    withTexts.bootstrapPrompts.texts["channel-turn-marked"]]) {
    assert.match(text, /Recheck placement after edits or concurrent writes/);
  }
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /Use `move:` on your own block only/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /causal order/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /stop back-patching/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /still typing/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /Always reply inside inline comments/);
  assert.match(withTexts.bootstrapPrompts.channelContract, /When answering an inline comment, ALWAYS reply inside the original comment thread/);
  assert.doesNotMatch(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /living progress block|durable substance|problem diagnosis/);
  assert.doesNotMatch(withTexts.bootstrapPrompts.texts["channel-contract-marked"], /xmatrix send|xmatrix channel edit-message|xmatrix confirm\|choose\|ask/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /⟦doc <target>⟧/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /⟦status⟧/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /current for the reader in place/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /never back-patch new progress above newer turns/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /edit\/delete own stale blocks/);
  assert.match(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /advance it on turn 1/);
  assert.doesNotMatch(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /root-cause|neither overwrite/);
  assert.doesNotMatch(withTexts.bootstrapPrompts.texts["channel-turn-marked"], /xmatrix send/);
  assert.ok(Buffer.byteLength(JSON.stringify(withTexts.bootstrapPrompts)) < 32 * 1024);
});

test("a snapshot frame answers before its Channel fan-out, and a newer snapshot replaces a waiting one", async () => {
  const replicas = [];
  const background = [];
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const port = authorityPort({
    commands: { async command(_name, input) {
      if (!input.runLifecycleReplica) return { runLifecycleChannelIds: ["channel-1", "channel-2"] };
      replicas.push(input.commandId);
      // The first fan-out stalls: the socket must not wait for it.
      if (replicas.length === 1) await gate;
      return { changedRunIds: [] };
    } },
    keepAlive: (task) => background.push(task),
  });
  const causalSession = { ...session, capabilities: ["machine_run_snapshot_causal_v1"] };
  const snapshot = (registrySequence) => ({ type: "machine_run_snapshot", snapshotComplete: true,
    registryConnectionEpoch: 7, registrySequence, capturedAt: new Date().toISOString(), runs: [] });

  assert.equal(await port.execute(causalSession, snapshot(1)), undefined);
  // Both frames return while the first fan-out is still blocked.
  await port.execute(causalSession, snapshot(2));
  await port.execute(causalSession, snapshot(3));
  assert.equal(replicas.length, 1);
  assert.equal(background.length, 1, "one fan-out lane per machine");

  release();
  await Promise.all(background);
  // Snapshot 2 was superseded while it waited; only the newest one ran next.
  const sequences = replicas.map((commandId) => commandId.includes(":7:1") ? 1
    : commandId.includes(":7:2") ? 2 : commandId.includes(":7:3") ? 3 : undefined);
  assert.equal(replicas.length, 4);
  assert.ok(!sequences.includes(2), "a superseded snapshot never reaches Authority");
});


test("connect binds the credential's Machine and records the current hostname observation", async () => {
  const calls = [];
  const port = authorityPort({
    async authenticate() { return { ...session.principal, hostId: "old-host", hostName: "old-host" }; },
    commands: recordingCommands(calls, (_name, input) => ({ daemon: { id: "daemon-1", userId: "user-1",
      email: "owner@example.test", name: "Laptop", machineId: "machine-1", hostname: input.hostname,
      status: "online", metadata: {}, lastSeenAt: new Date().toISOString() }, connectionEpoch: 8 })),
  });
  const message = { type: "machine_daemon_connect", token: "credential", machineId: "machine-1",
    hostname: "new-host", displayName: "daemon" };
  const result = await port.authenticate(message);
  assert.equal(result.principal.hostId, "new-host");
  assert.equal(result.connected.daemon.hostname, "new-host");
  assert.equal(calls[0].input.machineId, "machine-1");
  assert.equal(calls[0].input.hostname, "new-host");
  await assert.rejects(port.authenticate({ ...message, hostname: "\u0000" }), /bounded observation/);
  await assert.rejects(port.authenticate({ ...message, machineId: "machine-2" }), /does not match the Machine/);
  assert.equal(calls.length, 1, "another Machine never reaches the authority mutation");
});

// 2026-10-08: Launches queued on a Machine offline for days were re-read every
// 30 seconds. They now back off while it is away; its reconnect is the event
// that moves them, so the connect wakes its Channels — without waiting on it.
test("a daemon connect wakes the Machine's Channels and never waits on or fails with that wake", async () => {
  const woken = [], kept = [];
  let finishWake;
  const connected = () => ({ daemon: { id: "daemon-1", userId: "user-1", email: "owner@example.test", name: "Laptop",
    machineId: "machine-1", hostname: "host", status: "online", metadata: {}, lastSeenAt: new Date().toISOString() },
  connectionEpoch: 9 });
  const port = authorityPort({
    async authenticate() { return session.principal; },
    commands: recordingCommands([], connected),
    machineConnected: (route) => { woken.push(route); return new Promise((resolve) => { finishWake = resolve; }); },
    keepAlive: (task) => kept.push(task),
  });
  const message = { type: "machine_daemon_connect", token: "credential", machineId: "machine-1",
    hostname: "host", displayName: "daemon" };
  const result = await port.authenticate(message);
  assert.equal(result.connected.connectionEpoch, 9, "the connect answers before the wake settles");
  assert.deepEqual(woken, [{ ownerUserId: session.principal.ownerUserId, machineId: "machine-1" }]);
  assert.equal(kept.length, 1, "the wake outlives the connect frame");
  finishWake();
  await kept[0];

  const warn = console.warn; console.warn = () => {};
  try {
    const failing = authorityPort({ async authenticate() { return session.principal; },
      commands: recordingCommands([], connected),
      machineConnected: async () => { throw new Error("wake refused"); }, keepAlive: (task) => kept.push(task) });
    assert.equal((await failing.authenticate(message)).connected.connectionEpoch, 9);
    await kept.at(-1);
  } finally { console.warn = warn; }
});

// A recovering daemon's connect leaves it offline until its activation fences;
// a wake run at the connect would find it offline and wait for the next one.
test("a recovering daemon wakes the Machine's Channels when its activation brings it online", async () => {
  const woken = [], kept = [];
  const port = authorityPort({
    commands: recordingCommands([], () => ({ activation: { transactionId: "tx-1", artifactSha256: "a".repeat(64),
      connectionEpoch: 8, phase: "active_fenced", receiptId: "active_fenced:tx-1" } })),
    machineConnected: async (route) => { woken.push(route); },
    keepAlive: (task) => kept.push(task),
  });
  const advance = phase => port.execute({ ...session, connectionEpoch: 8 }, { type: "machine_activation_advance",
    requestId: `advance-${phase}`, transactionId: "tx-1", artifactSha256: "a".repeat(64), connectionEpoch: 8, phase });
  await advance("active_fenced");
  await advance("active");
  await Promise.all(kept);
  assert.deepEqual(woken, [{ ownerUserId: "user-1", machineId: "machine-1" }], "only the fence brings the daemon online");
});

function lifecycleRecordingPort(order, result = {}, options = {}) {
  return authorityPort({ commands: { async command(_name, input) {
    order.push(input.runLifecycleReplica ? "lifecycle" : "report");
    return { runLifecycleChannelId: "channel-1", ...result };
  } }, ...options });
}

function inlineSpawnPayload(requestId) {
  return {
    type: "machine_spawn_agent",
    requestId,
    spaceId: "space-1",
    channelId: "channel-1",
    runId: "run-1",
    instanceId: "channel-1:1",
    identityId: "channel-1:1",
    executionKey: "exec-1",
    launchId: "launch-1",
    runtime: "acp",
    agentName: "antigravity",
    prompt: "hello",
    workspace: {
      ownerUserId: "user-1", machineId: "machine-1", hostId: "host-1", canonicalCwd: "/repo",
      displayName: "Repo", runtimesSeen: [], boundChannelIds: [], visibility: "private",
      createdAt: "2026-08-06T00:00:00.000Z", updatedAt: "2026-08-06T00:00:00.000Z", lastSeenAt: "2026-08-06T00:00:00.000Z",
    },
  };
}

test("inline spawn admission and launch context are capability-gated and fall back cleanly on refusal or error", async () => {
  const lease = { leaseOwner: "machine-lease", leaseGeneration: 1, entityVersion: 2, daemonEpoch: 7,
    leaseUntil: "2026-08-06T00:01:00.000Z" };
  const baseSpawn = inlineSpawnPayload("spawn-inline-1");
  const calls = [];
  const admitCalls = [];
  let admitMode = "ok";
  const makePort = () => authorityPort({
    commands: recordingCommands(calls, (_name, input) => (input.action === "claim"
      ? { daemon: { id: "daemon-1" }, connectionEpoch: 7, commands: [{ ...lease, payload: baseSpawn }] }
      : {})),
    async admitInlineSpawn(input) {
      admitCalls.push(input);
      if (admitMode === "refuse") return undefined;
      if (admitMode === "throw") throw new Error("transient auth error");
      return {
        inlineAdmission: { leaseUntil: input.leaseUntil, token: "run-jwt-1", expiresIn: 600,
          principal: { runId: "run-1", instanceId: "channel-1:1" } },
        ...(input.includeLaunchContext ? { inlineLaunchContext: { throughSequence: 42, text: "Channel history" } } : {}),
      };
    },
  });

  // 1. Legacy daemon without inline capability keeps 10s lease and skips inline admission.
  const port = makePort();
  const [legacy] = await port.claimCommands({ ...session, capabilities: ["machine_command_admission_ack_v1"] });
  assert.equal(calls.at(-1).input.leaseMs, 10_000);
  assert.equal(admitCalls.length, 0);
  assert.equal(legacy.inlineAdmission, undefined);
  assert.equal(legacy.inlineLaunchContext, undefined);

  // 2. Capable daemon gets 60s lease, inlineAdmission, and inlineLaunchContext on fresh spawn.
  const [capable] = await port.claimCommands({
    ...session,
    capabilities: ["machine_command_admission_ack_v1", "machine_spawn_inline_auth_v1", "machine_spawn_inline_launch_context_v1"],
  });
  assert.equal(calls.at(-1).input.leaseMs, 60_000);
  assert.equal(admitCalls.length, 1);
  assert.equal(admitCalls[0].daemonId, "daemon-1");
  assert.equal(admitCalls[0].includeLaunchContext, true);
  assert.deepEqual(capable.inlineAdmission, {
    leaseUntil: lease.leaseUntil,
    token: "run-jwt-1",
    expiresIn: 600,
    principal: { runId: "run-1", instanceId: "channel-1:1" },
  });
  assert.deepEqual(capable.inlineLaunchContext, { throughSequence: 42, text: "Channel history" });
  assert.equal(capable.attachments, undefined);

  // 2b. Fresh spawn inherits startedFor.attachments onto command.attachments with backfilled coordinates.
  const attachmentPort = authorityPort({
    commands: recordingCommands([], () => ({
      daemon: { id: "daemon-1" }, connectionEpoch: 7,
      commands: [{ ...lease, payload: baseSpawn }],
    })),
    async admitInlineSpawn(input) {
      return {
        inlineAdmission: { leaseUntil: input.leaseUntil, token: "run-jwt-att", expiresIn: 600, principal: {} },
        inlineLaunchContext: {
          throughSequence: 1,
          startedFor: {
            messageId: "msg-1",
            channelId: "channel-1",
            from: { kind: "user", label: "Daniel" },
            body: "look at this screenshot",
            sentAt: "2026-12-02T09:56:33.140Z",
            attachments: [{ id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png", size: 4200 }],
          },
        },
      };
    },
  });
  const [withAttachments] = await attachmentPort.claimCommands({
    ...session,
    capabilities: ["machine_spawn_inline_auth_v1", "machine_spawn_inline_launch_context_v1"],
  });
  assert.deepEqual(withAttachments.attachments, [{
    id: "att-1", kind: "image", name: "shot.png", mimeType: "image/png", size: 4200,
    channelId: "channel-1", messageId: "msg-1",
  }]);

  // 3. Resume spawn skips launch context even when capability is advertised.
  const resumePort = authorityPort({
    commands: recordingCommands([], () => ({
      daemon: { id: "daemon-1" }, connectionEpoch: 7,
      commands: [{ ...lease, payload: { ...baseSpawn, resume: true } }],
    })),
    async admitInlineSpawn(input) {
      admitCalls.push(input);
      return {
        inlineAdmission: { leaseUntil: input.leaseUntil, token: "run-jwt-resume", expiresIn: 600, principal: {} },
      };
    },
  });
  const [resumed] = await resumePort.claimCommands({
    ...session,
    capabilities: ["machine_spawn_inline_auth_v1", "machine_spawn_inline_launch_context_v1"],
  });
  assert.equal(admitCalls.at(-1).includeLaunchContext, false);
  assert.equal(resumed.inlineAdmission.token, "run-jwt-resume");
  assert.equal(resumed.inlineLaunchContext, undefined);

  // 4. Refusal or transient error still delivers the spawn command without inlineAdmission so daemon falls back to HTTP.
  const warn = console.warn; console.warn = () => {};
  try {
    for (const mode of ["refuse", "throw"]) {
      admitMode = mode;
      const [fallback] = await port.claimCommands({ ...session, capabilities: ["machine_spawn_inline_auth_v1"] });
      assert.equal(fallback.type, "machine_spawn_agent");
      assert.equal(fallback.inlineAdmission, undefined);
    }
  } finally { console.warn = warn; }
});

test("recordDeliveredCommands registers Worker-prepared leases so completion succeeds without a DO claim", async () => {
  const calls = [];
  const lease = {
    leaseOwner: "machine-daemon:user-1:machine-1:epoch:7",
    leaseGeneration: 1,
    entityVersion: 2,
    daemonEpoch: 7,
  };
  const spawnPayload = inlineSpawnPayload("spawn-direct-1");
  const port = authorityPort({
    commands: recordingCommands(calls, () => ({ runLifecycleChannelId: "channel-1" })),
  });
  port.recordDeliveredCommands(session, [{ ...spawnPayload, relayLease: lease }]);
  assert.equal(calls.length, 0);
  const reply = await port.execute(session, {
    type: "machine_spawn_result",
    requestId: "spawn-direct-1",
    runId: "run-1",
    executionKey: "exec-1",
    ok: true,
  });
  assert.equal(reply.type, "machine_command_completion_acked");
  assert.equal(calls[0].input.action, "complete");
  assert.deepEqual(calls[0].input.relayLease, lease);
});
