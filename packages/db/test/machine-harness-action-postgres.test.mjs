import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { describe } from "node:test";
import { randomUUID } from "node:crypto";
import { MACHINE_HARNESS_CHECK_CAPABILITY, MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY, MACHINE_HARNESS_LOGOUT_CAPABILITY, MACHINE_HARNESS_QUOTA_RESET_CAPABILITY, MACHINE_HARNESS_UNINSTALL_CAPABILITY } from "@xmatrix/protocol";
import { PostgresMachineControlRepository, readHarnessActionStatus, readRecentHarnessActions } from "../dist/index.js";
import { machineUnansweredAtSql } from "../dist/machine-control.js";


describe("machine harness action postgres", { concurrency: 5 }, () => {
integration("harness actions need the owner and a capable daemon, answer exactly, and fold the re-probe in", async () => {
  const fixture = await isolatedPostgres("harness_action", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const machine = { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "harness-machine",
      hostId: "harness-host", daemonId: "harness-daemon" };
    const principal = { kind: "machine", id: "machine-daemon:owner:harness-machine:harness-host",
      ownerUserId: "owner", machineId: "harness-machine", hostId: "harness-host" };
    const capturedAt = new Date(Date.now() - 60_000).toISOString();
    const connect = capabilities => controls.command({ ...machine, commandId: randomUUID(), action: "connect",
      principal, capabilities, payload: {}, metadata: { harnesses: { schemaVersion: 1, capturedAt, items: [
        { id: "claude", installed: true, version: "1.0.0", probeStatus: "ok" },
        { id: "goose", installed: false, probeStatus: "missing" }] } } });
    const issue = (requestId, patch = {}, user = "owner") => controls.command({ ...machine, commandId: randomUUID(),
      action: "issue", principal: { kind: "user", id: user }, controlId: requestId, commandType: "harness_action",
      payload: { type: "machine_harness_action", requestId, presetId: "claude", action: "update", ...patch } });
    const id = () => `harness:${randomUUID()}`;

    await connect([]);
    await assert.rejects(issue(id()), error => error.code === "harness_action_unavailable");
    const connected = await connect(["machine_harness_action_v1"]);
    await assert.rejects(issue(id(), {}, "intruder"), error => error.code === "forbidden");
    await assert.rejects(issue(id(), { presetId: "custom" }), error => error.code === "invalid_harness_action");
    await assert.rejects(issue(id(), { action: "purge" }), error => error.code === "invalid_harness_action");
    // No verified uninstaller for this preset; an older daemon cannot parse the action at all.
    await assert.rejects(issue(id(), { presetId: "grok", action: "uninstall" }), error => error.code === "invalid_harness_action");
    await assert.rejects(issue(id(), { action: "uninstall" }), error => error.code === "harness_action_unavailable");
    await assert.rejects(issue(id(), { command: "rm -rf /" }), error => error.code === "invalid_harness_action");
    // Asking a program whether it is signed in needs a daemon that knows the question.
    await assert.rejects(issue(id(), { action: "check" }), error => error.code === "harness_action_unavailable");
    // Quota reset requires a supporting preset (`codex`) and a daemon declaring the capability.
    await assert.rejects(issue(id(), { presetId: "claude", action: "quota_reset" }), error => error.code === "invalid_harness_action");
    await assert.rejects(issue(id(), { presetId: "codex", action: "quota_reset" }), error => error.code === "harness_action_unavailable");

    await assert.rejects(issue(id(), { presetId: "cursor" }), error => error.code === "harness_action_unavailable");

    const requestId = id();
    await issue(requestId);
    const requestedAt = (await client.query("SELECT created_at FROM data.machine_daemon_commands WHERE command_id=$1",
      [requestId])).rows[0].created_at.toISOString();
    assert.deepEqual(await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: requestId }),
      { controlId: requestId, presetId: "claude", action: "update", status: "queued", requestedAt });
    assert.equal((await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "intruder",
      controlId: requestId })).status, "missing");

    const claimed = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.equal(claimed.commands.length, 1);
    assert.equal((await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: requestId })).status, "running");
    // HUB-7F: distinguish delayed first admission from a gap after renewal,
    // using the database clock even when the caller's clock is wrong.
    for (const [windowMs, expiredMs] of [[10_000, 2_000], [60_000, 4_000]]) {
      await client.query(`WITH stamp AS (SELECT clock_timestamp() AS at)
        UPDATE data.machine_daemon_commands SET created_at=stamp.at-interval '120 seconds',
          updated_at=stamp.at-(($2::integer+$3::integer)*interval '1 millisecond'),
          lease_until=stamp.at-($3::integer*interval '1 millisecond')
        FROM stamp WHERE command_id=$1`, [requestId, windowMs, expiredMs]);
      await assert.rejects(controls.command({ ...machine, commandId: randomUUID(), action: "renew",
        principal, connectionEpoch: connected.connectionEpoch, controlId: requestId,
        relayLease: claimed.commands[0].payload.relayLease, payload: {},
        at: "2099-01-01T00:00:00.000Z" }), error => {
        assert.equal(error.code, "machine_command_stale_lease");
        assert.equal(error.reason, "renew.expired");
        assert.equal(error.commandType, "harness_action");
        assert.equal(error.leaseTiming?.leaseWindowMs, windowMs);
        assert.ok(error.leaseTiming.leaseExpiredForMs >= expiredMs && error.leaseTiming.leaseExpiredForMs < expiredMs+5_000);
        assert.ok(error.leaseTiming.commandAgeMs >= 120_000 && error.leaseTiming.commandAgeMs < 125_000);
        return true;
      });
      const refused = (await client.query(`SELECT status, lease_until<clock_timestamp() AS expired,
        result_json FROM data.machine_daemon_commands WHERE command_id=$1`, [requestId])).rows[0];
      assert.deepEqual(refused, { status: "leased", expired: true, result_json: null },
        "diagnosis must not renew or complete expired work");
    }
    const complete = result => controls.command({ ...machine, commandId: randomUUID(), action: "complete",
      principal, connectionEpoch: connected.connectionEpoch, controlId: requestId,
      eventType: "machine_harness_action_result", relayLease: claimed.commands[0].payload.relayLease,
      payload: { type: "machine_harness_action_result", requestId, result } });
    const result = { presetId: "claude", action: "update", status: "succeeded", exitCode: 0, outputTail: "updated\n",
      item: { id: "claude", installed: true, version: "2.0.0", probeStatus: "ok", latestVersion: "2.0.0", autoUpdate: "enabled" } };
    await assert.rejects(complete({ ...result, presetId: "codex" }), error => error.code === "machine_command_result_mismatch");
    await assert.rejects(complete({ ...result, item: { ...result.item, id: "goose" } }),
      error => error.code === "machine_command_result_mismatch");
    await complete(result);
    const status = await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: requestId });
    assert.equal(status.status, "succeeded");
    assert.deepEqual(status.result.item, result.item);
    const stored = (await client.query("SELECT metadata_json->'harnesses' AS h FROM data.machine_daemons WHERE daemon_id=$1",
      [machine.daemonId])).rows[0].h;
    assert.equal(stored.capturedAt, capturedAt);
    assert.deepEqual(stored.items, [{ ...result.item, observedAt: status.completedAt }, { id: "goose", installed: false, probeStatus: "missing" }]);

    // A failed action reports a bounded message and leaves the inventory alone.
    const failedId = id();
    await issue(failedId, { presetId: "goose", action: "install" });
    const second = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    await controls.command({ ...machine, commandId: randomUUID(), action: "complete", principal,
      connectionEpoch: connected.connectionEpoch, controlId: failedId, eventType: "machine_harness_action_result",
      relayLease: second.commands[0].payload.relayLease, payload: { type: "machine_harness_action_result", requestId: failedId,
        result: { presetId: "goose", action: "install", status: "failed", exitCode: 7, outputTail: "x".repeat(400) + "\ncurl failed" } } });
    const failed = await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: failedId });
    assert.equal(failed.status, "failed");
    assert.equal(failed.error, "Exited with code 7: curl failed");

    // Unclaimed actions expire instead of running later.
    const lateId = id();
    await issue(lateId);
    await client.query("UPDATE data.machine_daemon_commands SET expires_at=now()-interval '1 second' WHERE command_id=$1", [lateId]);
    assert.equal((await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: lateId })).status, "expired");
    const none = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.equal(none.commands.length, 0);

    // A downgraded daemon cannot claim a Cursor update issued by a safe daemon.
    await connect(["machine_harness_action_v1", MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY]);
    const cursorId = id();
    await issue(cursorId, { presetId: "cursor" });
    const old = await connect(["machine_harness_action_v1"]);
    const blocked = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: old.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.equal(blocked.commands.length, 0);
    const safe = await connect(["machine_harness_action_v1", MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY]);
    const allowed = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: safe.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.equal(allowed.commands.length, 1);
    assert.equal(allowed.commands[0].payload.requestId, cursorId);

    // Likewise, a downgraded daemon never leases an uninstall it cannot parse.
    const uninstallId = id();
    await connect(["machine_harness_action_v1", MACHINE_HARNESS_UNINSTALL_CAPABILITY]);
    await issue(uninstallId, { action: "uninstall" });
    const older = await connect(["machine_harness_action_v1"]);
    assert.equal((await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: older.connectionEpoch, commandTypes: ["harness_action"], payload: {} })).commands.length, 0);
    const capable = await connect(["machine_harness_action_v1", MACHINE_HARNESS_UNINSTALL_CAPABILITY]);
    const leased = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: capable.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.deepEqual(leased.commands.map(command => command.payload.requestId), [uninstallId]);

    // And a `check` is issued to, and leased by, only a daemon that can answer it.
    const checkId = id();
    await connect(["machine_harness_action_v1", MACHINE_HARNESS_CHECK_CAPABILITY]);
    await issue(checkId, { action: "check" });
    const deaf = await connect(["machine_harness_action_v1"]);
    assert.equal((await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: deaf.connectionEpoch, commandTypes: ["harness_action"], payload: {} })).commands.length, 0);
    const asking = await connect(["machine_harness_action_v1", MACHINE_HARNESS_CHECK_CAPABILITY]);
    assert.deepEqual((await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: asking.connectionEpoch, commandTypes: ["harness_action"], payload: {} }))
      .commands.map(command => command.payload.requestId), [checkId]);

    // And a `logout` requires a logout-capable daemon and an official logout recipe.
    await assert.rejects(issue(id(), { action: "logout" }), error => error.code === "harness_action_unavailable");
    await assert.rejects(issue(id(), { presetId: "antigravity", action: "logout" }), error => error.code === "invalid_harness_action");
    const logoutId = id();
    await connect(["machine_harness_action_v1", MACHINE_HARNESS_LOGOUT_CAPABILITY]);
    await issue(logoutId, { action: "logout" });
    const withoutLogout = await connect(["machine_harness_action_v1", "machine_harness_login_v1"]);
    assert.equal((await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: withoutLogout.connectionEpoch, commandTypes: ["harness_action"], payload: {} })).commands.length, 0);
    const withLogout = await connect(["machine_harness_action_v1", MACHINE_HARNESS_LOGOUT_CAPABILITY]);
    const claimedLogout = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: withLogout.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.deepEqual(claimedLogout.commands.map(command => command.payload.requestId), [logoutId]);
    await controls.command({ ...machine, commandId: randomUUID(), action: "complete", principal,
      connectionEpoch: withLogout.connectionEpoch, controlId: logoutId, eventType: "machine_harness_action_result",
      relayLease: claimedLogout.commands[0].payload.relayLease, payload: { type: "machine_harness_action_result", requestId: logoutId,
        result: { presetId: "claude", action: "logout", status: "succeeded", exitCode: 0,
          item: { id: "claude", installed: true, version: "2.0.0", probeStatus: "ok", login: "signed_out" } } } });
    const afterLogout = (await client.query("SELECT metadata_json->'harnesses' AS h FROM data.machine_daemons WHERE daemon_id=$1",
      [machine.daemonId])).rows[0].h;
    assert.equal(afterLogout.items.find(item => item.id === "claude").login, "signed_out");
  } finally { await fixture.close(); }
});

integration("a remote sign-in needs a login-capable daemon, delivers the pasted code once, and forgets it", async () => {
  const fixture = await isolatedPostgres("harness_login", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const machine = { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "login-machine",
      hostId: "login-host", daemonId: "login-daemon" };
    const principal = { kind: "machine", id: "machine-daemon:owner:login-machine:login-host",
      ownerUserId: "owner", machineId: "login-machine", hostId: "login-host" };
    const connect = capabilities => controls.command({ ...machine, commandId: randomUUID(), action: "connect",
      principal, capabilities, payload: {}, metadata: {} });
    const issue = (requestId, patch = {}) => controls.command({ ...machine, commandId: randomUUID(),
      action: "issue", principal: { kind: "user", id: "owner" }, controlId: requestId, commandType: "harness_action",
      payload: { type: "machine_harness_action", requestId, presetId: "claude", action: "login_start", ...patch } });
    const claim = connected => controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    const id = () => `harness:${randomUUID()}`;

    await connect(["machine_harness_action_v1"]);
    await assert.rejects(issue(id()), error => error.code === "harness_action_unavailable");
    let connected = await connect(["machine_harness_action_v1", "machine_harness_login_v1"]);
    const account = { presetId: "opencode", action: "login_start_account" };
    await assert.rejects(issue(id(), account), error => error.code === "harness_action_unavailable");
    const loginCaps = ["machine_harness_action_v1", "machine_harness_login_v1"];
    const accountCaps = [...loginCaps, "machine_harness_login_account_v1"];
    await connect(accountCaps);
    await assert.rejects(issue(id(), { ...account, presetId: "claude" }), error => error.code === "invalid_harness_action");
    const accountId = id();
    await issue(accountId, account);
    assert.equal((await claim(await connect(loginCaps))).commands.length, 0, "no fallback to a different provider");
    const accountDaemon = await controls.command({ ...machine, commandId: randomUUID(), action: "connect",
      principal, capabilities: accountCaps, payload: {}, metadata: { harnesses: {
        schemaVersion: 1, capturedAt: new Date().toISOString(), items: [] } } });
    const accountStart = await claim(accountDaemon);
    assert.equal(accountStart.commands[0].payload.action, "login_start_account");
    assert.equal(accountStart.commands[0].payload.requestId, accountId);
    const completeOpenCode = (requestId, leased, result) => controls.command({ ...machine, commandId: randomUUID(),
      action: "complete", principal, connectionEpoch: accountDaemon.connectionEpoch, controlId: requestId,
      eventType: "machine_harness_action_result", relayLease: leased.commands[0].payload.relayLease,
      payload: { type: "machine_harness_action_result", requestId, result: { presetId: "opencode", status: "succeeded", ...result } } });
    await completeOpenCode(accountId, accountStart, { action: account.action, login: { state: "awaiting_user",
      flow: "device_code", verificationUri: "https://opencode.ai/console/auth/device" } });
    const loginId = id();
    await issue(loginId, { presetId: "opencode", action: "login_finish" });
    await completeOpenCode(loginId, await claim(accountDaemon), { action: "login_finish",
      login: { state: "signed_in", flow: "device_code" }, item: { id: "opencode", installed: true,
        probeStatus: "ok", version: "2.5.1", login: "signed_in", modelIds: ["vendor/new"] } });
    const { rows: [marker] } = await client.query(`SELECT metadata_json->>'opencodeSignedInAt' AS at,
      metadata_json->'harnesses'->'items'->0 AS item FROM data.machine_daemons WHERE machine_id=$1`, [machine.machineId]);
    assert.ok(Number.isFinite(Date.parse(marker.at)));
    assert.equal(marker.at, marker.item.observedAt);
    assert.deepEqual(marker.item.modelIds, ["vendor/new"]);
    // No official headless sign-in for this preset; a code belongs to login_finish only.
    await assert.rejects(issue(id(), { presetId: "goose" }), error => error.code === "invalid_harness_action");
    await assert.rejects(issue(id(), { code: "abc" }), error => error.code === "invalid_harness_action");

    const startId = id();
    await issue(startId);
    // A daemon that lost the capability never leases a sign-in it cannot parse.
    const older = await connect(["machine_harness_action_v1"]);
    assert.equal((await claim(older)).commands.length, 0);
    connected = await connect(["machine_harness_action_v1", "machine_harness_login_v1"]);
    const started = await claim(connected);
    assert.deepEqual(started.commands.map(command => command.payload.requestId), [startId]);
    const waiting = { state: "awaiting_user", flow: "url_paste_code", verificationUri: "https://claude.com/cai/oauth/authorize?x=1" };
    const startCompleted = await controls.command({ ...machine, commandId: randomUUID(), action: "complete", principal,
      connectionEpoch: connected.connectionEpoch, controlId: startId, eventType: "machine_harness_action_result",
      relayLease: started.commands[0].payload.relayLease, payload: { type: "machine_harness_action_result", requestId: startId,
        result: { presetId: "claude", action: "login_start", status: "succeeded", login: waiting } } });
    assert.equal(startCompleted.registrationQuotaProbeHarness, undefined, "login_start never schedules a quota probe");
    const startStatus = await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: startId });
    assert.deepEqual([startStatus.status, startStatus.result.login], ["succeeded", waiting]);

    const finishId = id();
    await issue(finishId, { action: "login_finish", code: "pasted#code" });
    const finishing = await claim(connected);
    assert.equal(finishing.commands[0].payload.code, "pasted#code");
    const finishCommandId = randomUUID();
    const finishPayload = { type: "machine_harness_action_result", requestId: finishId,
      result: { presetId: "claude", action: "login_finish", status: "succeeded", login: { state: "signed_in", flow: "url_paste_code" } } };
    const finishCompleted = await controls.command({ ...machine, commandId: finishCommandId, action: "complete", principal,
      connectionEpoch: connected.connectionEpoch, controlId: finishId, eventType: "machine_harness_action_result",
      relayLease: finishing.commands[0].payload.relayLease, payload: finishPayload });
    assert.equal(finishCompleted.registrationQuotaProbeHarness, "claude",
      "a confirmed sign-in signals a fresh post-login quota probe");
    const finishReplayed = await controls.command({ ...machine, commandId: finishCommandId, action: "complete", principal,
      connectionEpoch: connected.connectionEpoch, controlId: finishId, eventType: "machine_harness_action_result",
      relayLease: finishing.commands[0].payload.relayLease, payload: finishPayload });
    assert.equal(finishReplayed.reused, true, "replaying the completion is marked reused");
    const stored = (await client.query("SELECT payload_json FROM data.machine_daemon_commands WHERE command_id=$1",
      [finishId])).rows[0].payload_json;
    assert.equal(stored.code, undefined, "a spent sign-in code is not kept");
    const finished = await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: finishId });
    assert.deepEqual([finished.status, finished.result.login.state], ["succeeded", "signed_in"]);
  } finally { await fixture.close(); }
});

integration("an unanswered action shows on the Machine, settles as expired, and is listed after reload", async () => {
  const fixture = await isolatedPostgres("harness_unanswered", { shard: true });
  const { client, session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const machine = { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "quiet-machine",
      hostId: "quiet-host", daemonId: "quiet-daemon" };
    const principal = { kind: "machine", id: "machine-daemon:owner:quiet-machine:quiet-host",
      ownerUserId: "owner", machineId: "quiet-machine", hostId: "quiet-host" };
    const connected = await controls.command({ ...machine, commandId: randomUUID(), action: "connect", principal,
      capabilities: ["machine_harness_action_v1"], payload: {}, metadata: {} });
    const issue = (requestId, patch = {}) => controls.command({ ...machine, commandId: randomUUID(),
      action: "issue", principal: { kind: "user", id: "owner" }, controlId: requestId, commandType: "harness_action",
      payload: { type: "machine_harness_action", requestId, presetId: "codex", action: "install", ...patch } });
    const listed = async () => (await controls.list({ requestId: randomUUID(), ownerUserId: "owner" }))
      .daemons.find(daemon => daemon.machineId === machine.machineId);
    const read = controlId => readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId });

    const queuedId = `harness:${randomUUID()}`;
    await issue(queuedId);
    assert.equal((await listed()).unansweredSince, undefined, "a just-issued action is not yet evidence");
    await client.query("UPDATE data.machine_daemon_commands SET created_at=now()-interval '2 minutes',"
      + "available_at=now()-interval '2 minutes' WHERE command_id=$1", [queuedId]);
    const quiet = await listed();
    assert.equal(quiet.status, "online");
    assert.ok(quiet.unansweredSince, "unclaimed work marks an online daemon as not responding");

    // The daemon claims it, then stops renewing its lease and never answers.
    const claimed = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.equal(claimed.commands.length, 1);
    assert.equal((await listed()).unansweredSince, undefined);
    assert.equal((await read(queuedId)).status, "running");
    await client.query("UPDATE data.machine_daemon_commands SET lease_until=now()-interval '1 second',"
      + "created_at=now()-interval '40 minutes',expires_at=now()-interval '30 minutes' WHERE command_id=$1", [queuedId]);
    const settled = await read(queuedId);
    assert.equal(settled.status, "expired");
    assert.match(settled.error, /stopped responding/u);

    // A newer action on the same preset is the one listed; Hub's own release notices are not.
    const laterId = `harness:${randomUUID()}`;
    await issue(laterId, { action: "update" });
    const recent = await readRecentHarnessActions(session, { requestId: randomUUID(), ownerUserId: "owner",
      machineId: machine.machineId });
    assert.deepEqual(recent.map(action => [action.controlId, action.status]), [[laterId, "queued"]]);
    assert.deepEqual(await readRecentHarnessActions(session, { requestId: randomUUID(), ownerUserId: "intruder",
      machineId: machine.machineId }), []);

    // The late result still lands and replaces the settled reading.
    await controls.command({ ...machine, commandId: randomUUID(), action: "complete", principal,
      connectionEpoch: connected.connectionEpoch, controlId: queuedId, eventType: "machine_harness_action_result",
      relayLease: claimed.commands[0].payload.relayLease, payload: { type: "machine_harness_action_result", requestId: queuedId,
        result: { presetId: "codex", action: "install", status: "succeeded", exitCode: 0,
          item: { id: "codex", installed: false, probeStatus: "missing" } } } });
    assert.equal((await read(queuedId)).status, "succeeded");
  } finally { await fixture.close(); }
});

/** A connected daemon that is handed commands and says nothing; `claim` is its next look at what waits. */
async function silentDaemon(session, metadata = {}) {
  const controls = new PostgresMachineControlRepository(session);
  const machine = { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "silent-machine",
    hostId: "silent-host", daemonId: "silent-daemon" };
  const principal = { kind: "machine", id: "machine-daemon:owner:silent-machine:silent-host",
    ownerUserId: "owner", machineId: "silent-machine", hostId: "silent-host" };
  const connected = await controls.command({ ...machine, commandId: randomUUID(), action: "connect",
    principal, capabilities: ["machine_harness_action_v1"], payload: {}, metadata });
  return { controls, machine, principal, connected,
    claim: (commandTypes = ["harness_action"]) => controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes, payload: {} }),
    issue: requestId => controls.command({ ...machine, commandId: randomUUID(), action: "issue",
      principal: { kind: "user", id: "owner" }, controlId: requestId, commandType: "harness_action",
      payload: { type: "machine_harness_action", requestId, presetId: "claude", action: "update" } }) };
}

integration("a command handed out ten times and never answered fails instead of going out again", async () => {
  const fixture = await isolatedPostgres("unanswered_command", { shard: true });
  const { client, session } = fixture;
  try {
    const { claim, issue } = await silentDaemon(session);
    const lapse = (requestId, attempts) => client.query(`UPDATE data.machine_daemon_commands SET status='leased',
      attempts=$2,lease_owner='silent-daemon',lease_until=now()-interval '1 second' WHERE command_id=$1`,
    [requestId, attempts]);

    const retried = `harness:${randomUUID()}`;
    await issue(retried);
    await lapse(retried, 9);
    assert.deepEqual((await claim()).commands.map(command => command.payload.requestId), [retried],
      "a lapsed lease is handed out again while deliveries remain");

    const silent = `harness:${randomUUID()}`;
    await issue(silent);
    await lapse(retried, 10);
    await lapse(silent, 10);
    assert.deepEqual((await claim()).commands, []);
    for (const requestId of [retried, silent]) {
      assert.equal((await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner",
        controlId: requestId })).status, "failed");
    }
    const [stored] = (await client.query("SELECT status,result_json FROM data.machine_daemon_commands WHERE command_id=$1",
      [silent])).rows;
    assert.equal(stored.status, "failed");
    assert.equal(stored.result_json.ok, false);
    assert.match(stored.result_json.error, /never answered/u);
  } finally { await fixture.close(); }
});

// 2026-11-20: two machines' daemons refused every command for six hours while
// connected. Each start waited out ten deliveries, then failed with no word in
// its Channel, no other Agent, and nothing to keep the next start away.
integration("a start a connected machine never answered ends after three deliveries, is reported for its Launch, and marks the machine until it answers", async () => {
  const fixture = await isolatedPostgres("unanswered_start", { shard: true });
  const { client, session } = fixture;
  try {
    const item = { id: "claude", installed: true, version: "1.0.0", probeStatus: "ok" };
    const { controls, machine, principal, connected, claim, issue } = await silentDaemon(session,
      { harnesses: { schemaVersion: 1, capturedAt: new Date(Date.now() - 60_000).toISOString(), items: [item] } });
    // A spawn as the coordinator issues it for a Launch, or as a reborn does without one,
    // already handed out `attempts` times with its last lease lapsed.
    const lapsedSpawn = (id, attempts, launch = true) => client.query(`INSERT INTO data.machine_daemon_commands
      (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,lease_until,
       version,created_at,updated_at,lease_owner,lease_generation,available_at)
      VALUES ($1,'owner','silent-machine','silent-host','spawn',$2::jsonb,'leased',$3::integer,now()-interval '1 second',
        1,now()-interval '2 minutes',now(),'silent-daemon',$3::bigint,now()-interval '2 minutes')`,
    [id, JSON.stringify({ type: "machine_spawn_agent", requestId: id, runId: `run-${id}`, channelId: `channel-${id}`,
      instanceId: `instance-${id}`, executionKey: `execution-${id}`, ...(launch ? { launchId: `launch-${id}` } : {}) }),
    attempts]);
    const stored = async id => (await client.query(
      "SELECT status,result_json FROM data.machine_daemon_commands WHERE command_id=$1", [id])).rows[0];
    const unansweredAt = async () => (await client.query(
      `SELECT ${machineUnansweredAtSql("$1", "$2")} AS at`, ["owner", "silent-machine"])).rows[0].at;

    await lapsedSpawn("second", 2);
    const again = await claim(["spawn"]);
    assert.deepEqual(again.commands.map(command => command.payload.requestId), ["second"],
      "two silent deliveries leave a third");
    assert.equal(again.unansweredRunChannelIds, undefined);
    assert.equal(await unansweredAt(), null);

    await client.query(`UPDATE data.machine_daemon_commands SET lease_until=now()-interval '1 second'
      WHERE command_id='second'`);
    await lapsedSpawn("wake", 3, false);
    const ended = await claim(["spawn"]);
    assert.deepEqual(ended.commands, []);
    assert.deepEqual(ended.unansweredRunChannelIds, ["channel-second"], "only a Launch's Channel is told");
    for (const id of ["second", "wake"]) {
      const command = await stored(id);
      assert.equal(command.status, "failed");
      assert.deepEqual(command.result_json, { ok: false, unanswered: true, error:
        "machine_not_answering: the machine is connected but did not answer the start command, sent to it 3 times. Nothing was started." });
    }
    // The report the machine never made, as its daemon would have made it.
    assert.deepEqual((await client.query(`SELECT run_id,event_type,owner_user_id,owner_email,machine_id,hostname,
      channel_id,connection_epoch::int AS connection_epoch,request_id,payload_json,state
      FROM data.machine_run_terminal_reports ORDER BY run_id`)).rows, [{
      run_id: "run-second", event_type: "machine_spawn_result", owner_user_id: "owner",
      owner_email: "owner@example.test", machine_id: "silent-machine", hostname: "silent-host",
      channel_id: "channel-second", connection_epoch: connected.connectionEpoch, request_id: "second",
      payload_json: { type: "machine_spawn_result", requestId: "second", runId: "run-second",
        channelId: "channel-second", launchId: "launch-second", executionKey: "execution-second",
        instanceId: "instance-second", ok: false, unanswered: true, error:
          "machine_not_answering: the machine is connected but did not answer the start command, sent to it 3 times. Nothing was started." },
      state: "pending" }]);

    // The machine is marked from that moment, for everything placed on it.
    assert.ok(await unansweredAt(), "a start left unanswered marks its machine");
    // A command another kind of work waits on keeps its ten deliveries.
    const action = `harness:${randomUUID()}`;
    await issue(action);
    await client.query(`UPDATE data.machine_daemon_commands SET status='leased',attempts=3,lease_owner='silent-daemon',
      lease_until=now()-interval '1 second' WHERE command_id=$1`, [action]);
    const [handed] = (await claim(["harness_action"])).commands;
    assert.equal(handed.payload.requestId, action);
    assert.ok(await unansweredAt(), "a command only handed out says nothing yet");
    // The first command it answers ends the mark: the machine is back.
    await controls.command({ ...machine, commandId: randomUUID(), action: "complete", principal,
      connectionEpoch: connected.connectionEpoch, controlId: action, eventType: "machine_harness_action_result",
      relayLease: handed.payload.relayLease,
      payload: { type: "machine_harness_action_result", requestId: action,
        result: { presetId: "claude", action: "update", status: "succeeded", exitCode: 0, outputTail: "updated\n",
          item: { ...item, version: "2.0.0", latestVersion: "2.0.0", autoUpdate: "enabled" } } } });
    assert.equal((await stored(action)).status, "completed");
    assert.equal(await unansweredAt(), null, "an answered command ends the mark");
  } finally { await fixture.close(); }
});

integration("quota_reset requires its daemon capability, completes cleanly, and requests a fresh quota probe", async () => {
  const fixture = await isolatedPostgres("harness_quota_reset", { shard: true });
  const { session } = fixture;
  try {
    const controls = new PostgresMachineControlRepository(session);
    const machine = { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: "reset-machine",
      hostId: "reset-host", daemonId: "reset-daemon" };
    const principal = { kind: "machine", id: "machine-daemon:owner:reset-machine:reset-host",
      ownerUserId: "owner", machineId: "reset-machine", hostId: "reset-host" };
    const item = { id: "codex", installed: true, version: "0.172.0", probeStatus: "ok", login: "signed_in" };
    const connected = await controls.command({ ...machine, commandId: randomUUID(), action: "connect",
      principal, capabilities: ["machine_harness_action_v1", MACHINE_HARNESS_QUOTA_RESET_CAPABILITY], payload: {},
      metadata: { harnesses: { schemaVersion: 1, capturedAt: new Date(Date.now() - 30_000).toISOString(), items: [item] } } });
    const requestId = `harness:${randomUUID()}`;
    await controls.command({ ...machine, commandId: randomUUID(), action: "issue",
      principal: { kind: "user", id: "owner" }, controlId: requestId, commandType: "harness_action",
      payload: { type: "machine_harness_action", requestId, presetId: "codex", action: "quota_reset" } });
    const claimed = await controls.command({ ...machine, commandId: randomUUID(), action: "claim",
      principal, connectionEpoch: connected.connectionEpoch, commandTypes: ["harness_action"], payload: {} });
    assert.equal(claimed.commands.length, 1);
    const completed = await controls.command({ ...machine, commandId: randomUUID(), action: "complete",
      principal, connectionEpoch: connected.connectionEpoch, controlId: requestId,
      eventType: "machine_harness_action_result", relayLease: claimed.commands[0].payload.relayLease,
      payload: { type: "machine_harness_action_result", requestId,
        result: { presetId: "codex", action: "quota_reset", status: "succeeded", outputTail: "Quota reset applied.", item } } });
    assert.equal(completed.registrationQuotaProbeHarness, "codex");
    const status = await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: requestId });
    assert.equal(status.status, "succeeded");
    assert.equal(status.result.outputTail, "Quota reset applied.");
  } finally { await fixture.close(); }
});
});
