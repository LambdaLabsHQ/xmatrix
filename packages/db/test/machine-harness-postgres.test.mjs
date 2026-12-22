import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { describe } from "node:test";

import {
  MACHINE_HARNESS_CHECK_CAPABILITY,
  MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY,
  MACHINE_HARNESS_LOGOUT_CAPABILITY,
  MACHINE_HARNESS_QUOTA_RESET_CAPABILITY,
  MACHINE_HARNESS_UNINSTALL_CAPABILITY,
} from "@xmatrix/protocol";
import {
  HARNESS_RELEASE_TARGETS_SQL,
  PostgresMachineControlRepository,
  readCliReleaseOwners,
  readHarnessActionStatus,
  readHarnessReleaseTargets,
  readLatestWorktreeListing,
  readLogExcerptStatus,
  readRecentHarnessActions,
  readWorktreeActionStatus,
  requestMachineCliUpdateCheck,
} from "../dist/index.js";
import { machineUnansweredAtSql } from "../dist/machine-control.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import { planNodes } from "./recording-database.fixture.mjs";

async function withMachineFixture(prefix, fn, { machinePrefix = prefix, ownerUserId = "owner", hashId = false, machineChar = "a" } = {}) {
  const fixture = await isolatedPostgres(prefix, { shard: true });
  const { client, session } = fixture;
  const controls = new PostgresMachineControlRepository(session);
  const machineId = hashId ? `machine:${machineChar.repeat(64)}` : `${machinePrefix}-machine`;
  const hostId = hashId ? "Workstation" : `${machinePrefix}-host`;
  const daemonId = hashId
    ? `daemon:${createHash("sha256").update(`${ownerUserId}\0${machineId}`).digest("hex")}`
    : `${machinePrefix}-daemon`;
  const machine = { ownerUserId, ownerEmail: `${ownerUserId}@example.test`, machineId, hostId, daemonId };
  const principal = { kind: "machine", id: `machine-daemon:${ownerUserId}:${machineId}:${hostId}`, ownerUserId, machineId, hostId };
  const connect = (capabilities = [], metadata = {}) => controls.command({
    ...machine, commandId: randomUUID(), action: "connect", principal, capabilities, payload: {}, metadata,
  });
  const claim = (connected, commandTypes = ["harness_action"]) => controls.command({
    ...machine, commandId: randomUUID(), action: "claim", principal,
    connectionEpoch: connected.connectionEpoch, commandTypes, payload: {},
  });
  const complete = (connected, controlId, eventType, relayLease, payload, extra = {}) => controls.command({
    ...machine, commandId: randomUUID(), action: "complete", principal,
    connectionEpoch: connected.connectionEpoch, controlId, eventType, relayLease, payload, ...extra,
  });
  const issue = (controlId, commandType, payload, user = ownerUserId) => controls.command({
    ...machine, commandId: randomUUID(), action: "issue", principal: { kind: "user", id: user },
    controlId, commandType, payload,
  });
  try {
    return await fn({ fixture, client, session, controls, machine, principal, connect, claim, complete, issue });
  } finally {
    await fixture.close();
  }
}

async function enrollAndConnect(controls, ownerUserId, machineChar, version, capabilities) {
  const machineId = `machine:${machineChar.repeat(64)}`, hostId = "Workstation";
  const daemonId = `daemon:${createHash("sha256").update(`${ownerUserId}\0${machineId}`).digest("hex")}`;
  const route = { ownerUserId, ownerEmail: `${ownerUserId}@example.test`, machineId, hostId, daemonId };
  const principal = { kind: "machine", id: `machine-daemon:${ownerUserId}:${machineId}:${hostId}`, ownerUserId, machineId, hostId };
  await controls.command({ ...route, commandId: `enroll-${machineChar}`, action: "enroll", metadata: {}, capabilities: [],
    payload: { source: "credential-issuance" }, principal: { kind: "user", id: ownerUserId } });
  await controls.command({ ...route, commandId: `connect-${machineChar}`, action: "connect", capabilities,
    metadata: { xmatrixDaemonVersion: version }, payload: {}, principal });
  return route;
}

describe("machine harness, cli, log, worktree, and quota-lease postgres", { concurrency: 5 }, () => {
  integration("harness actions need the owner and a capable daemon, answer exactly, and fold the re-probe in", () =>
    withMachineFixture("harness_action", async ({ client, session, controls, machine, principal, connect, claim, complete, issue }) => {
      const capturedAt = new Date(Date.now() - 60_000).toISOString();
      const baseMeta = { harnesses: { schemaVersion: 1, capturedAt, items: [
        { id: "claude", installed: true, version: "1.0.0", probeStatus: "ok" },
        { id: "goose", installed: false, probeStatus: "missing" },
      ] } };
      const id = () => `harness:${randomUUID()}`;
      const issueH = (requestId, patch = {}, user = "owner") => issue(requestId, "harness_action",
        { type: "machine_harness_action", requestId, presetId: "claude", action: "update", ...patch }, user);
      const readStatus = (controlId, ownerUserId = "owner") =>
        readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId, controlId });

      await connect([], baseMeta);
      await assert.rejects(issueH(id()), (e) => e.code === "harness_action_unavailable");
      const connected = await connect(["machine_harness_action_v1"], baseMeta);
      for (const [patch, user, code] of [
        [{}, "intruder", "forbidden"],
        [{ presetId: "custom" }, "owner", "invalid_harness_action"],
        [{ action: "purge" }, "owner", "invalid_harness_action"],
        [{ presetId: "grok", action: "uninstall" }, "owner", "invalid_harness_action"],
        [{ action: "uninstall" }, "owner", "harness_action_unavailable"],
        [{ command: "rm -rf /" }, "owner", "invalid_harness_action"],
        [{ action: "check" }, "owner", "harness_action_unavailable"],
        [{ presetId: "claude", action: "quota_reset" }, "owner", "invalid_harness_action"],
        [{ presetId: "codex", action: "quota_reset" }, "owner", "harness_action_unavailable"],
        [{ presetId: "cursor" }, "owner", "harness_action_unavailable"],
      ]) {
        await assert.rejects(issueH(id(), patch, user), (e) => e.code === code);
      }

      const requestId = id();
      await issueH(requestId);
      const requestedAt = (await client.query("SELECT created_at FROM data.machine_daemon_commands WHERE command_id=$1", [requestId]))
        .rows[0].created_at.toISOString();
      assert.deepEqual(await readStatus(requestId), { controlId: requestId, presetId: "claude", action: "update", status: "queued", requestedAt });
      assert.equal((await readStatus(requestId, "intruder")).status, "missing");

      const claimed = await claim(connected);
      assert.equal(claimed.commands.length, 1);
      assert.equal((await readStatus(requestId)).status, "running");

      // HUB-7F: lease timing diagnosis uses DB clock
      for (const [windowMs, expiredMs] of [[10_000, 2_000], [60_000, 4_000]]) {
        await client.query(`WITH stamp AS (SELECT clock_timestamp() AS at)
          UPDATE data.machine_daemon_commands SET created_at=stamp.at-interval '120 seconds',
            updated_at=stamp.at-(($2::integer+$3::integer)*interval '1 millisecond'),
            lease_until=stamp.at-($3::integer*interval '1 millisecond')
          FROM stamp WHERE command_id=$1`, [requestId, windowMs, expiredMs]);
        await assert.rejects(controls.command({
          ...machine, commandId: randomUUID(), action: "renew", principal,
          connectionEpoch: connected.connectionEpoch, controlId: requestId,
          relayLease: claimed.commands[0].payload.relayLease, payload: {}, at: "2099-01-01T00:00:00.000Z",
        }), (e) => {
          assert.equal(e.code, "machine_command_stale_lease");
          assert.equal(e.reason, "renew.expired");
          assert.equal(e.commandType, "harness_action");
          assert.equal(e.leaseTiming?.leaseWindowMs, windowMs);
          assert.ok(e.leaseTiming.leaseExpiredForMs >= expiredMs && e.leaseTiming.leaseExpiredForMs < expiredMs + 5_000);
          assert.ok(e.leaseTiming.commandAgeMs >= 120_000 && e.leaseTiming.commandAgeMs < 125_000);
          return true;
        });
        assert.deepEqual((await client.query(
          "SELECT status, lease_until<clock_timestamp() AS expired, result_json FROM data.machine_daemon_commands WHERE command_id=$1",
          [requestId],
        )).rows[0], { status: "leased", expired: true, result_json: null });
      }

      const completeH = (c, cid, lease, result) => complete(c, cid, "machine_harness_action_result", lease,
        { type: "machine_harness_action_result", requestId: cid, result });
      const result = { presetId: "claude", action: "update", status: "succeeded", exitCode: 0, outputTail: "updated\n",
        item: { id: "claude", installed: true, version: "2.0.0", probeStatus: "ok", latestVersion: "2.0.0", autoUpdate: "enabled" } };
      await assert.rejects(completeH(connected, requestId, claimed.commands[0].payload.relayLease, { ...result, presetId: "codex" }),
        (e) => e.code === "machine_command_result_mismatch");
      await assert.rejects(completeH(connected, requestId, claimed.commands[0].payload.relayLease, { ...result, item: { ...result.item, id: "goose" } }),
        (e) => e.code === "machine_command_result_mismatch");
      await completeH(connected, requestId, claimed.commands[0].payload.relayLease, result);
      const status = await readStatus(requestId);
      assert.equal(status.status, "succeeded");
      assert.deepEqual(status.result.item, result.item);
      const stored = (await client.query("SELECT metadata_json->'harnesses' AS h FROM data.machine_daemons WHERE daemon_id=$1", [machine.daemonId])).rows[0].h;
      assert.equal(stored.capturedAt, capturedAt);
      assert.deepEqual(stored.items, [{ ...result.item, observedAt: status.completedAt }, { id: "goose", installed: false, probeStatus: "missing" }]);

      // Failed action leaves inventory intact & reports bounded error
      const failedId = id();
      await issueH(failedId, { presetId: "goose", action: "install" });
      const second = await claim(connected);
      await completeH(connected, failedId, second.commands[0].payload.relayLease,
        { presetId: "goose", action: "install", status: "failed", exitCode: 7, outputTail: "x".repeat(400) + "\ncurl failed" });
      const failed = await readStatus(failedId);
      assert.equal(failed.status, "failed");
      assert.equal(failed.error, "Exited with code 7: curl failed");

      // Unclaimed expired actions settle expired & are not leased
      const lateId = id();
      await issueH(lateId);
      await client.query("UPDATE data.machine_daemon_commands SET expires_at=now()-interval '1 second' WHERE command_id=$1", [lateId]);
      assert.equal((await readStatus(lateId)).status, "expired");
      assert.equal((await claim(connected)).commands.length, 0);

      // Capability-gated lease checks for cursor, uninstall, check, and logout
      for (const [cap, patch, downgradedCaps] of [
        [MACHINE_HARNESS_CURSOR_LAUNCHER_CAPABILITY, { presetId: "cursor" }, ["machine_harness_action_v1"]],
        [MACHINE_HARNESS_UNINSTALL_CAPABILITY, { action: "uninstall" }, ["machine_harness_action_v1"]],
        [MACHINE_HARNESS_CHECK_CAPABILITY, { action: "check" }, ["machine_harness_action_v1"]],
      ]) {
        const cid = id();
        await connect(["machine_harness_action_v1", cap], baseMeta);
        await issueH(cid, patch);
        assert.equal((await claim(await connect(downgradedCaps, baseMeta))).commands.length, 0);
        const capable = await connect(["machine_harness_action_v1", cap], baseMeta);
        assert.deepEqual((await claim(capable)).commands.map((c) => c.payload.requestId), [cid]);
      }

      // Logout requires capability and official recipe, and updates inventory login state
      await assert.rejects(issueH(id(), { action: "logout" }), (e) => e.code === "harness_action_unavailable");
      await assert.rejects(issueH(id(), { presetId: "antigravity", action: "logout" }), (e) => e.code === "invalid_harness_action");
      const logoutId = id();
      await connect(["machine_harness_action_v1", MACHINE_HARNESS_LOGOUT_CAPABILITY], baseMeta);
      await issueH(logoutId, { action: "logout" });
      assert.equal((await claim(await connect(["machine_harness_action_v1", "machine_harness_login_v1"], baseMeta))).commands.length, 0);
      const withLogout = await connect(["machine_harness_action_v1", MACHINE_HARNESS_LOGOUT_CAPABILITY], baseMeta);
      const claimedLogout = await claim(withLogout);
      assert.deepEqual(claimedLogout.commands.map((c) => c.payload.requestId), [logoutId]);
      await completeH(withLogout, logoutId, claimedLogout.commands[0].payload.relayLease, {
        presetId: "claude", action: "logout", status: "succeeded", exitCode: 0,
        item: { id: "claude", installed: true, version: "2.0.0", probeStatus: "ok", login: "signed_out" },
      });
      const afterLogout = (await client.query("SELECT metadata_json->'harnesses' AS h FROM data.machine_daemons WHERE daemon_id=$1", [machine.daemonId])).rows[0].h;
      assert.equal(afterLogout.items.find((i) => i.id === "claude").login, "signed_out");
    }, { machinePrefix: "harness" }));

  integration("a remote sign-in needs a login-capable daemon, delivers the pasted code once, and forgets it", () =>
    withMachineFixture("harness_login", async ({ client, session, machine, connect, claim, complete, issue }) => {
      const id = () => `harness:${randomUUID()}`;
      const issueL = (requestId, patch = {}) => issue(requestId, "harness_action",
        { type: "machine_harness_action", requestId, presetId: "claude", action: "login_start", ...patch });
      const completeL = (c, cid, lease, result, extra) => complete(c, cid, "machine_harness_action_result", lease,
        { type: "machine_harness_action_result", requestId: cid, result }, extra);
      const readStatus = (controlId) => readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId });

      await connect(["machine_harness_action_v1"]);
      await assert.rejects(issueL(id()), (e) => e.code === "harness_action_unavailable");
      const loginCaps = ["machine_harness_action_v1", "machine_harness_login_v1"];
      const accountCaps = [...loginCaps, "machine_harness_login_account_v1"];
      await connect(loginCaps);
      const account = { presetId: "opencode", action: "login_start_account" };
      await assert.rejects(issueL(id(), account), (e) => e.code === "harness_action_unavailable");
      await connect(accountCaps);
      await assert.rejects(issueL(id(), { ...account, presetId: "claude" }), (e) => e.code === "invalid_harness_action");
      const accountId = id();
      await issueL(accountId, account);
      assert.equal((await claim(await connect(loginCaps))).commands.length, 0);
      const accountDaemon = await connect(accountCaps, { harnesses: { schemaVersion: 1, capturedAt: new Date().toISOString(), items: [] } });
      const accountStart = await claim(accountDaemon);
      assert.equal(accountStart.commands[0].payload.action, "login_start_account");
      assert.equal(accountStart.commands[0].payload.requestId, accountId);
      await completeL(accountDaemon, accountId, accountStart.commands[0].payload.relayLease, {
        presetId: "opencode", status: "succeeded", action: account.action,
        login: { state: "awaiting_user", flow: "device_code", verificationUri: "https://opencode.ai/console/auth/device" },
      });
      const loginId = id();
      await issueL(loginId, { presetId: "opencode", action: "login_finish" });
      await completeL(accountDaemon, loginId, (await claim(accountDaemon)).commands[0].payload.relayLease, {
        presetId: "opencode", status: "succeeded", action: "login_finish",
        login: { state: "signed_in", flow: "device_code" },
        item: { id: "opencode", installed: true, probeStatus: "ok", version: "2.5.1", login: "signed_in", modelIds: ["vendor/new"] },
      });
      const { rows: [marker] } = await client.query(
        "SELECT metadata_json->>'opencodeSignedInAt' AS at, metadata_json->'harnesses'->'items'->0 AS item FROM data.machine_daemons WHERE machine_id=$1",
        [machine.machineId],
      );
      assert.ok(Number.isFinite(Date.parse(marker.at)));
      assert.equal(marker.at, marker.item.observedAt);
      assert.deepEqual(marker.item.modelIds, ["vendor/new"]);

      await assert.rejects(issueL(id(), { presetId: "goose" }), (e) => e.code === "invalid_harness_action");
      await assert.rejects(issueL(id(), { code: "abc" }), (e) => e.code === "invalid_harness_action");

      const startId = id();
      await issueL(startId);
      assert.equal((await claim(await connect(["machine_harness_action_v1"]))).commands.length, 0);
      const connected = await connect(loginCaps);
      const started = await claim(connected);
      assert.deepEqual(started.commands.map((c) => c.payload.requestId), [startId]);
      const waiting = { state: "awaiting_user", flow: "url_paste_code", verificationUri: "https://claude.com/cai/oauth/authorize?x=1" };
      const startCompleted = await completeL(connected, startId, started.commands[0].payload.relayLease,
        { presetId: "claude", action: "login_start", status: "succeeded", login: waiting });
      assert.equal(startCompleted.registrationQuotaProbeHarness, undefined);
      const startStatus = await readStatus(startId);
      assert.deepEqual([startStatus.status, startStatus.result.login], ["succeeded", waiting]);

      const finishId = id();
      await issueL(finishId, { action: "login_finish", code: "pasted#code" });
      const finishing = await claim(connected);
      assert.equal(finishing.commands[0].payload.code, "pasted#code");
      const finishCommandId = randomUUID();
      const finishResult = { presetId: "claude", action: "login_finish", status: "succeeded", login: { state: "signed_in", flow: "url_paste_code" } };
      const finishCompleted = await completeL(connected, finishId, finishing.commands[0].payload.relayLease, finishResult, { commandId: finishCommandId });
      assert.equal(finishCompleted.registrationQuotaProbeHarness, "claude");
      const finishReplayed = await completeL(connected, finishId, finishing.commands[0].payload.relayLease, finishResult, { commandId: finishCommandId });
      assert.equal(finishReplayed.reused, true);
      const stored = (await client.query("SELECT payload_json FROM data.machine_daemon_commands WHERE command_id=$1", [finishId])).rows[0].payload_json;
      assert.equal(stored.code, undefined);
      const finished = await readStatus(finishId);
      assert.deepEqual([finished.status, finished.result.login.state], ["succeeded", "signed_in"]);
    }, { machinePrefix: "login" }));

  integration("an unanswered action shows on the Machine, settles as expired, and is listed after reload", () =>
    withMachineFixture("harness_unanswered", async ({ client, session, controls, machine, connect, claim, complete, issue }) => {
      const connected = await connect(["machine_harness_action_v1"]);
      const issueH = (requestId, patch = {}) => issue(requestId, "harness_action",
        { type: "machine_harness_action", requestId, presetId: "codex", action: "install", ...patch });
      const listed = async () => (await controls.list({ requestId: randomUUID(), ownerUserId: "owner" }))
        .daemons.find((d) => d.machineId === machine.machineId);
      const read = (controlId) => readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId });

      const queuedId = `harness:${randomUUID()}`;
      await issueH(queuedId);
      assert.equal((await listed()).unansweredSince, undefined);
      await client.query("UPDATE data.machine_daemon_commands SET created_at=now()-interval '2 minutes', available_at=now()-interval '2 minutes' WHERE command_id=$1", [queuedId]);
      const quiet = await listed();
      assert.equal(quiet.status, "online");
      assert.ok(quiet.unansweredSince);

      const claimed = await claim(connected);
      assert.equal(claimed.commands.length, 1);
      assert.equal((await listed()).unansweredSince, undefined);
      assert.equal((await read(queuedId)).status, "running");
      await client.query("UPDATE data.machine_daemon_commands SET lease_until=now()-interval '1 second', created_at=now()-interval '40 minutes', expires_at=now()-interval '30 minutes' WHERE command_id=$1", [queuedId]);
      const settled = await read(queuedId);
      assert.equal(settled.status, "expired");
      assert.match(settled.error, /stopped responding/u);

      const laterId = `harness:${randomUUID()}`;
      await issueH(laterId, { action: "update" });
      const recent = await readRecentHarnessActions(session, { requestId: randomUUID(), ownerUserId: "owner", machineId: machine.machineId });
      assert.deepEqual(recent.map((a) => [a.controlId, a.status]), [[laterId, "queued"]]);
      assert.deepEqual(await readRecentHarnessActions(session, { requestId: randomUUID(), ownerUserId: "intruder", machineId: machine.machineId }), []);

      await complete(connected, queuedId, "machine_harness_action_result", claimed.commands[0].payload.relayLease, {
        type: "machine_harness_action_result", requestId: queuedId,
        result: { presetId: "codex", action: "install", status: "succeeded", exitCode: 0, item: { id: "codex", installed: false, probeStatus: "missing" } },
      });
      assert.equal((await read(queuedId)).status, "succeeded");
    }, { machinePrefix: "quiet" }));

  integration("unanswered commands cap at 10 deliveries, spawns cap at 3 with terminal report and unanswered mark", () =>
    withMachineFixture("unanswered_start", async ({ client, session, connect, claim, complete, issue }) => {
      const item = { id: "claude", installed: true, version: "1.0.0", probeStatus: "ok" };
      const connected = await connect(["machine_harness_action_v1"],
        { harnesses: { schemaVersion: 1, capturedAt: new Date(Date.now() - 60_000).toISOString(), items: [item] } });
      const issueH = (requestId) => issue(requestId, "harness_action",
        { type: "machine_harness_action", requestId, presetId: "claude", action: "update" });
      const lapse = (requestId, attempts) => client.query(
        "UPDATE data.machine_daemon_commands SET status='leased', attempts=$2, lease_owner='silent-daemon', lease_until=now()-interval '1 second' WHERE command_id=$1",
        [requestId, attempts],
      );
      const stored = async (id) => (await client.query("SELECT status,result_json FROM data.machine_daemon_commands WHERE command_id=$1", [id])).rows[0];
      const unansweredAt = async () => (await client.query(`SELECT ${machineUnansweredAtSql("$1", "$2")} AS at`, ["owner", "silent-machine"])).rows[0].at;

      // 10 deliveries cap for harness_action
      const retried = `harness:${randomUUID()}`, silent = `harness:${randomUUID()}`;
      await issueH(retried);
      await lapse(retried, 9);
      assert.deepEqual((await claim(connected)).commands.map((c) => c.payload.requestId), [retried]);
      await issueH(silent);
      await lapse(retried, 10);
      await lapse(silent, 10);
      assert.deepEqual((await claim(connected)).commands, []);
      for (const rid of [retried, silent]) {
        assert.equal((await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: rid })).status, "failed");
      }
      const silentStored = await stored(silent);
      assert.equal(silentStored.status, "failed");
      assert.equal(silentStored.result_json.ok, false);
      assert.match(silentStored.result_json.error, /never answered/u);

      // 3 deliveries cap for spawn + terminal report + unanswered mark cleared on next answer
      await client.query("DELETE FROM data.machine_daemon_commands WHERE command_id IN ($1,$2)", [retried, silent]);
      const lapsedSpawn = (id, attempts, launch = true) => client.query(`INSERT INTO data.machine_daemon_commands
        (command_id,owner_user_id,machine_id,hostname,command_type,payload_json,status,attempts,lease_until,
         version,created_at,updated_at,lease_owner,lease_generation,available_at)
        VALUES ($1,'owner','silent-machine','silent-host','spawn',$2::jsonb,'leased',$3::integer,now()-interval '1 second',
          1,now()-interval '2 minutes',now(),'silent-daemon',$3::bigint,now()-interval '2 minutes')`,
      [id, JSON.stringify({ type: "machine_spawn_agent", requestId: id, runId: `run-${id}`, channelId: `channel-${id}`,
        instanceId: `instance-${id}`, executionKey: `execution-${id}`, ...(launch ? { launchId: `launch-${id}` } : {}) }), attempts]);

      await lapsedSpawn("second", 2);
      const again = await claim(connected, ["spawn"]);
      assert.deepEqual(again.commands.map((c) => c.payload.requestId), ["second"]);
      assert.equal(again.unansweredRunChannelIds, undefined);
      assert.equal(await unansweredAt(), null);

      await client.query("UPDATE data.machine_daemon_commands SET lease_until=now()-interval '1 second' WHERE command_id='second'");
      await lapsedSpawn("wake", 3, false);
      const ended = await claim(connected, ["spawn"]);
      assert.deepEqual(ended.commands, []);
      assert.deepEqual(ended.unansweredRunChannelIds, ["channel-second"]);
      const expectedError = "machine_not_answering: the machine is connected but did not answer the start command, sent to it 3 times. Nothing was started.";
      for (const id of ["second", "wake"]) {
        const cmd = await stored(id);
        assert.equal(cmd.status, "failed");
        assert.deepEqual(cmd.result_json, { ok: false, unanswered: true, error: expectedError });
      }
      assert.deepEqual((await client.query(`SELECT run_id,event_type,owner_user_id,owner_email,machine_id,hostname,
        channel_id,connection_epoch::int AS connection_epoch,request_id,payload_json,state
        FROM data.machine_run_terminal_reports ORDER BY run_id`)).rows, [{
        run_id: "run-second", event_type: "machine_spawn_result", owner_user_id: "owner", owner_email: "owner@example.test",
        machine_id: "silent-machine", hostname: "silent-host", channel_id: "channel-second",
        connection_epoch: connected.connectionEpoch, request_id: "second",
        payload_json: { type: "machine_spawn_result", requestId: "second", runId: "run-second", channelId: "channel-second",
          launchId: "launch-second", executionKey: "execution-second", instanceId: "instance-second",
          ok: false, unanswered: true, error: expectedError },
        state: "pending",
      }]);
      assert.ok(await unansweredAt());

      const action = `harness:${randomUUID()}`;
      await issueH(action);
      await lapse(action, 3);
      const [handed] = (await claim(connected)).commands;
      assert.equal(handed.payload.requestId, action);
      assert.ok(await unansweredAt());
      await complete(connected, action, "machine_harness_action_result", handed.payload.relayLease, {
        type: "machine_harness_action_result", requestId: action,
        result: { presetId: "claude", action: "update", status: "succeeded", exitCode: 0, outputTail: "updated\n",
          item: { ...item, version: "2.0.0", latestVersion: "2.0.0", autoUpdate: "enabled" } },
      });
      assert.equal((await stored(action)).status, "completed");
      assert.equal(await unansweredAt(), null);
    }, { machinePrefix: "silent" }));

  integration("quota_reset requires its daemon capability, completes cleanly, and requests a fresh quota probe", () =>
    withMachineFixture("harness_quota_reset", async ({ session, connect, claim, complete, issue }) => {
      const item = { id: "codex", installed: true, version: "0.172.0", probeStatus: "ok", login: "signed_in" };
      const connected = await connect(["machine_harness_action_v1", MACHINE_HARNESS_QUOTA_RESET_CAPABILITY],
        { harnesses: { schemaVersion: 1, capturedAt: new Date(Date.now() - 30_000).toISOString(), items: [item] } });
      const requestId = `harness:${randomUUID()}`;
      await issue(requestId, "harness_action", { type: "machine_harness_action", requestId, presetId: "codex", action: "quota_reset" });
      const claimed = await claim(connected);
      assert.equal(claimed.commands.length, 1);
      const completed = await complete(connected, requestId, "machine_harness_action_result", claimed.commands[0].payload.relayLease, {
        type: "machine_harness_action_result", requestId,
        result: { presetId: "codex", action: "quota_reset", status: "succeeded", outputTail: "Quota reset applied.", item },
      });
      assert.equal(completed.registrationQuotaProbeHarness, "codex");
      const status = await readHarnessActionStatus(session, { requestId: randomUUID(), ownerUserId: "owner", controlId: requestId });
      assert.equal(status.status, "succeeded");
      assert.equal(status.result.outputTail, "Quota reset applied.");
    }, { machinePrefix: "reset" }));

  integration("snapshot inventories persist per connection, never regress, and drive indexed release targets", () =>
    withMachineFixture("harness_inventory", async ({ client, session, controls, machine, principal, connect }) => {
      await controls.command({ ...machine, commandId: "enroll", action: "enroll", metadata: {}, capabilities: [],
        payload: { source: "credential-issuance" }, principal: { kind: "user", id: "owner" } });
      const base = Date.now() - 60_000;
      const at = (s) => new Date(base + s * 1_000).toISOString();
      const inv = (capturedAt, version) => ({ schemaVersion: 1, capturedAt,
        items: [{ id: "claude", installed: true, version, probeStatus: "ok", stderr: "secret" }] });
      const stored = async () => (await client.query("SELECT metadata_json->'harnesses' AS h FROM data.machine_daemons WHERE daemon_id=$1", [machine.daemonId])).rows[0].h;
      const report = (seq, epoch, harnessInventory) => controls.command({
        ...machine, commandId: `report-${seq}`, action: "report", eventType: "machine_run_snapshot",
        connectionEpoch: epoch, metadata: {}, capabilities: [], principal,
        payload: { type: "machine_run_snapshot", snapshotComplete: false, registryConnectionEpoch: epoch, registrySequence: seq, harnessInventory, runs: [] },
      });

      const first = await connect(["machine_quota_probe_v2"], { xmatrixDaemonVersion: "0.16.600" });
      await report(1, first.connectionEpoch, inv(at(1), "1.0.0"));
      assert.equal(await stored(), null);

      const second = await connect(["machine_harness_inventory_v1"], { xmatrixDaemonVersion: "0.16.600", harnesses: inv(at(2), "1.0.1") });
      assert.deepEqual((await stored()).items, [{ id: "claude", installed: true, version: "1.0.1", probeStatus: "ok" }]);
      await report(3, second.connectionEpoch, inv(at(5), "2.0.0"));
      assert.equal((await stored()).items[0].version, "2.0.0");
      await report(4, second.connectionEpoch, inv(at(4), "1.5.0"));
      await report(5, second.connectionEpoch, inv(at(5), "1.6.0"));
      await report(6, second.connectionEpoch, { schemaVersion: 2 });
      assert.equal((await stored()).items[0].version, "2.0.0");

      const third = await connect(["machine_harness_inventory_v1", "machine_harness_release_v1"], {
        xmatrixDaemonVersion: "0.16.600",
        harnesses: { schemaVersion: 1, capturedAt: new Date().toISOString(), items: [
          { id: "claude", installed: true, version: "1.0.0", probeStatus: "ok", latestVersion: "2.0.0", autoUpdate: "enabled" },
          { id: "cursor", installed: true, version: "2026.10.01", probeStatus: "ok", autoUpdate: "enabled" },
          { id: "codex", installed: true, version: "0.1.0", probeStatus: "ok", autoUpdate: "disabled" },
        ] },
      });
      assert.ok(third.connectionEpoch > second.connectionEpoch);
      await report(8, second.connectionEpoch, inv(at(30), "9.9.9")).catch(() => {});
      assert.notEqual((await stored())?.items?.[0]?.version, "9.9.9");

      const { hostname } = (await client.query("SELECT hostname FROM data.machine_daemons WHERE daemon_id=$1", [machine.daemonId])).rows[0];
      const read = (...releases) => readHarnessReleaseTargets(session, { requestId: `release:${releases.length}`, releases });
      const target = { presetId: "claude", ownerUserId: "owner", ownerEmail: "owner@example.test",
        machineId: machine.machineId, hostId: hostname ?? "", daemonId: machine.daemonId };
      assert.deepEqual(await read({ presetId: "claude", version: "2.0.0" }), [target]);
      assert.deepEqual(await read({ presetId: "claude", version: "1.0.0" }), []);
      assert.deepEqual(await read({ presetId: "codex", version: "9.0.0" }, { presetId: "claude", version: "2.0.0" }, { presetId: "gemini", version: "1.0.0" }), [target]);
      assert.deepEqual(await read({ presetId: "cursor" }), [{ ...target, presetId: "cursor" }]);
      assert.deepEqual(await read(), []);
      const many = Array.from({ length: 40 }, (_, i) => ({ presetId: `preset-${i}`, version: "1.0.0" }));
      assert.deepEqual(await read(...many, { presetId: "claude", version: "2.0.0" }), [target]);

      // Release target query uses the partial release index with created_at in Index Cond
      await client.query(`INSERT INTO data.machine_daemon_commands
          (command_id,owner_user_id,machine_id,command_type,payload_json,status,attempts,version,created_at,updated_at)
        SELECT 'history-'||n,$1,$2,'harness_action',jsonb_build_object('presetId','claude','action','release'),
          'completed',1,1,now()-interval '30 days',now()-interval '30 days'
        FROM generate_series(1,40000) n`, ["owner", machine.machineId]);
      await client.query("ANALYZE data.machine_daemon_commands");
      const plan = (await client.query(`EXPLAIN (FORMAT JSON) ${HARNESS_RELEASE_TARGETS_SQL}`,
        ["machine_harness_release_v1", ["claude", "cursor"], ["2.0.0", ""], "30 minutes", 500, "24 hours"]))
        .rows[0]["QUERY PLAN"][0].Plan;
      const cmds = [...planNodes(plan)].filter((n) => n["Relation Name"] === "machine_daemon_commands");
      assert.deepEqual([...new Set(cmds.map((n) => n["Index Name"] ?? n["Node Type"]))], ["machine_daemon_commands_harness_release_idx"]);
      assert.ok(cmds.every((n) => /created_at/.test(n["Index Cond"] ?? "")));
    }, { hashId: true, machineChar: "c" }));

  integration("CLI releases name outdated owners and requested update checks coalesce and record status", async () => {
    const fixture = await isolatedPostgres("cli_release", { shard: true });
    const { client, session } = fixture;
    try {
      const controls = new PostgresMachineControlRepository(session);
      const capable = ["machine_cli_release_v1"];
      await enrollAndConnect(controls, "behind-stable", "a", "2.2.0", capable);
      await enrollAndConnect(controls, "current-stable", "b", "2.3.0", capable);
      await enrollAndConnect(controls, "behind-beta", "c", "2.2.1-beta.19", capable);
      await enrollAndConnect(controls, "incapable", "d", "2.1.0", ["machine_quota_probe_v2"]);
      const offline = await enrollAndConnect(controls, "offline", "e", "2.0.0", capable);
      await client.query("UPDATE data.machine_daemons SET status='offline' WHERE daemon_id=$1", [offline.daemonId]);
      assert.deepEqual(await readCliReleaseOwners(session, { requestId: "stable", channel: "stable", version: "2.3.0" }), ["behind-stable"]);
      assert.deepEqual(await readCliReleaseOwners(session, { requestId: "dev", channel: "dev", version: "2.2.1-beta.20" }), ["behind-beta"]);

      const check = (route, at) => requestMachineCliUpdateCheck(session,
        { requestId: `check-${at}`, ownerUserId: route.ownerUserId, machineId: route.machineId, at });
      const base = Date.now(), at = (s) => new Date(base + s * 1_000).toISOString();
      const checkCaps = ["machine_cli_release_v1", "machine_cli_update_check_v1"];
      const old = await enrollAndConnect(controls, "old", "f", "2.2.0", ["machine_cli_release_v1"]);
      assert.deepEqual(await check(old, at(0)), { outcome: "unsupported", daemonVersion: "2.2.0" });
      const disabled = await enrollAndConnect(controls, "disabled", "g", "2.3.1", ["machine_cli_update_check_v1"]);
      assert.deepEqual(await check(disabled, at(0)), { outcome: "self_update_disabled", daemonVersion: "2.3.1" });
      const gone = await enrollAndConnect(controls, "gone", "h", "2.3.1", checkCaps);
      await client.query("UPDATE data.machine_daemons SET status=$1 WHERE daemon_id=$2", ["offline", gone.daemonId]);
      assert.deepEqual(await check(gone, at(0)), { outcome: "offline" });

      const route = await enrollAndConnect(controls, "owner", "i", "2.3.1", checkCaps);
      const first = await check(route, at(0));
      assert.equal(first.outcome, "checking");
      assert.equal(first.coalesced, false);
      assert.deepEqual(first.route, { daemonId: route.daemonId, hostId: route.hostId });
      const joined = await check(route, at(30));
      assert.equal(joined.coalesced, true);
      assert.equal(joined.route, undefined);
      assert.deepEqual(joined.cliUpdate, { state: "checking", at: at(0) });

      const { rows: [{ connection_epoch: epoch }] } = await client.query(
        "SELECT connection_epoch FROM data.machine_daemons WHERE daemon_id=$1", [route.daemonId]);
      const principal = { kind: "machine", id: `machine-daemon:owner:${route.machineId}:${route.hostId}`,
        ownerUserId: "owner", machineId: route.machineId, hostId: route.hostId };
      const report = (seq, cliUpdate) => controls.command({
        ...route, commandId: `report-${seq}`, action: "report", eventType: "machine_run_snapshot",
        connectionEpoch: Number(epoch), metadata: {}, capabilities: [], principal,
        payload: { type: "machine_run_snapshot", snapshotComplete: false, registryConnectionEpoch: Number(epoch), registrySequence: seq, cliUpdate, runs: [] },
      });
      await report(1, { state: "installing", version: "2.3.2", at: at(-3_600) });
      const installing = (await check(route, at(40))).cliUpdate;
      assert.equal(installing.state, "installing");
      assert.equal(installing.version, "2.3.2");
      assert.ok(Date.parse(installing.at) >= base);
      await report(2, { state: "failed", error: "checksum mismatch for xmatrix-linux-x64", at: at(10) });
      assert.equal((await check(route, at(41))).cliUpdate.error, "checksum mismatch for xmatrix-linux-x64");
      await report(3, { state: "failed", at: at(11) });
      assert.equal((await check(route, at(42))).cliUpdate.state, "failed");
      const again = await check(route, at(75));
      assert.equal(again.coalesced, false);
      assert.deepEqual(again.cliUpdate, { state: "checking", at: at(75) });
    } finally {
      await fixture.close();
    }
  });

  integration("log_excerpt and worktree_action need owner + capability and validate exact answers", () =>
    withMachineFixture("log_worktree", async ({ session, connect, claim, complete, issue }) => {
      // Log excerpt
      const issueLog = (requestId, patch = {}, user = "owner") => issue(requestId, "log_excerpt",
        { type: "machine_log_excerpt", requestId, ...patch }, user);
      const readLog = (controlId, ownerUserId = "owner") =>
        readLogExcerptStatus(session, { requestId: randomUUID(), ownerUserId, controlId });

      await connect([]);
      await assert.rejects(issueLog(`logs:${randomUUID()}`), (e) => e.code === "log_excerpt_unavailable");
      await connect(["machine_log_excerpt_v1"]);
      await assert.rejects(issueLog(`logs:${randomUUID()}`, {}, "intruder"), (e) => e.code === "forbidden");
      await assert.rejects(issueLog(`logs:${randomUUID()}`, { path: "/etc/passwd" }), (e) => e.code === "invalid_log_excerpt");
      await assert.rejects(issueLog("worktree:00000000-0000-4000-8000-000000000000"), (e) => e.code === "invalid_log_excerpt");

      const logId = `logs:${randomUUID()}`;
      await issueLog(logId);
      assert.equal((await readLog(logId)).status, "queued");
      assert.equal((await readLog(logId, "intruder")).status, "missing");
      assert.equal((await claim(await connect([]), [])).commands.length, 0);
      const logConn = await connect(["machine_log_excerpt_v1"]);
      const logClaimed = await claim(logConn, []);
      assert.deepEqual(logClaimed.commands.map((c) => c.payload.requestId), [logId]);
      for (const bad of [
        { status: "succeeded", excerpt: "x".repeat(16_001) },
        { status: "succeeded", excerpt: "\u001b[31mred\u001b[0m" },
        { status: "succeeded" },
        { status: "failed", excerpt: "tail", error: "no" },
        { status: "succeeded", excerpt: "tail", path: "/home/owner/.config/xmatrix/logs" },
      ]) {
        await assert.rejects(complete(logConn, logId, "machine_log_excerpt_result", logClaimed.commands[0].payload.relayLease,
          { type: "machine_log_excerpt_result", requestId: logId, result: bad }), (e) => e.code === "machine_command_result_mismatch");
      }
      const excerpt = "== logs/daemon.err ==\n2026-11-24 daemon reconnected\tafter 3s\n⚠ spawn failed in ~/work";
      await complete(logConn, logId, "machine_log_excerpt_result", logClaimed.commands[0].payload.relayLease,
        { type: "machine_log_excerpt_result", requestId: logId, result: { status: "succeeded", excerpt } });
      const answered = await readLog(logId);
      assert.deepEqual([answered.status, answered.excerpt], ["succeeded", excerpt]);
      assert.ok(answered.completedAt);

      // Worktree action
      const issueWt = (requestId, patch = {}, user = "owner") => issue(requestId, "worktree_action",
        { type: "machine_worktree_action", requestId, action: "list", ...patch }, user);
      const readWt = (controlId, ownerUserId = "owner") =>
        readWorktreeActionStatus(session, { requestId: randomUUID(), ownerUserId, controlId });

      await connect([]);
      await assert.rejects(issueWt(`worktree:${randomUUID()}`), (e) => e.code === "worktree_action_unavailable");
      await connect(["machine_worktree_action_v1"]);
      await assert.rejects(issueWt(`worktree:${randomUUID()}`, {}, "intruder"), (e) => e.code === "forbidden");
      for (const patch of [{ action: "purge" }, { action: "reclaim" }, { command: "rm -rf /" }]) {
        await assert.rejects(issueWt(`worktree:${randomUUID()}`, patch), (e) => e.code === "invalid_worktree_action");
      }
      const listId = `worktree:${randomUUID()}`;
      await issueWt(listId);
      const queued = await readWt(listId);
      assert.deepEqual([queued.action, queued.status], ["list", "queued"]);
      assert.equal((await readWt(listId, "intruder")).status, "missing");
      assert.equal((await claim(await connect([]), [])).commands.length, 0);
      const wtConn = await connect(["machine_worktree_action_v1"]);
      const wtClaimed = await claim(wtConn, []);
      assert.deepEqual(wtClaimed.commands.map((c) => c.payload.requestId), [listId]);
      const inventory = { capturedAt: "2026-10-08T21:00:00Z", foreignAutoReclaim: false, trees: [
        { path: "/tmp/fix", origin: "manual", locked: false, missing: false, inUse: false, idleSecs: 900_000, sizeBytes: 4096 },
      ] };
      await assert.rejects(complete(wtConn, listId, "machine_worktree_action_result", wtClaimed.commands[0].payload.relayLease,
        { type: "machine_worktree_action_result", requestId: listId, result: { action: "reclaim", status: "succeeded" } }),
        (e) => e.code === "machine_command_result_mismatch");
      await complete(wtConn, listId, "machine_worktree_action_result", wtClaimed.commands[0].payload.relayLease,
        { type: "machine_worktree_action_result", requestId: listId, result: { action: "list", status: "succeeded", inventory } });
      assert.deepEqual((await readWt(listId)).result.inventory, inventory);
      assert.equal((await readLatestWorktreeListing(session, { requestId: randomUUID(), ownerUserId: "owner", machineId: "log_worktree-machine" })).controlId, listId);

      const reclaimId = `worktree:${randomUUID()}`;
      await issueWt(reclaimId, { action: "reclaim", paths: ["/tmp/fix"] });
      const second = await claim(wtConn, []);
      await assert.rejects(complete(wtConn, reclaimId, "machine_worktree_action_result", second.commands[0].payload.relayLease,
        { type: "machine_worktree_action_result", requestId: reclaimId, result: { action: "reclaim", status: "succeeded", reclaimed: [{ path: "/home/owner", snapshotted: false }] } }),
        (e) => e.code === "machine_command_result_mismatch");
      await complete(wtConn, reclaimId, "machine_worktree_action_result", second.commands[0].payload.relayLease,
        { type: "machine_worktree_action_result", requestId: reclaimId, result: { action: "reclaim", status: "succeeded", reclaimed: [{ path: "/tmp/fix", snapshotted: true }], kept: [] } });
      assert.deepEqual((await readWt(reclaimId)).result.reclaimed, [{ path: "/tmp/fix", snapshotted: true }]);
    }));

  integration("quota probes get a bounded execution window at claim without admitting expired work or stale results", () =>
    withMachineFixture("quota_lease", async ({ client, connect, claim, complete, issue }) => {
      const connected = await connect(["machine_quota_probe_v2"]);
      const target = { targetId: "registration:codex", configurationDigest: "a".repeat(64) };
      const issueP = async (extra = {}, probeExtra = {}) => {
        const requestId = `quota:${randomUUID()}`;
        const res = await issue(requestId, "quota_probe", {
          type: "machine_quota_probe", requestId, ...extra,
          probe: { requestId, connectionEpoch: connected.connectionEpoch, targets: [target], ...probeExtra },
        });
        return { requestId, coalescedInto: res.coalescedInto };
      };
      const completeP = (cmd, conn = connected) => complete(conn, cmd.controlId, "machine_quota_probe_result", cmd.payload.relayLease, {
        type: "machine_quota_probe_result", requestId: cmd.controlId,
        probe: { requestId: cmd.controlId, connectionEpoch: connected.connectionEpoch,
          results: [{ ...target, status: "unavailable", reason: "timeout" }] },
      });

      const { requestId: delayedId } = await issueP();
      await client.query("UPDATE data.machine_daemon_commands SET created_at=clock_timestamp()-interval '8 seconds', expires_at=clock_timestamp()+interval '7 seconds' WHERE command_id=$1", [delayedId]);
      const { requestId: expiredId } = await issueP();
      await client.query("UPDATE data.machine_daemon_commands SET expires_at=clock_timestamp()-interval '1 second' WHERE command_id=$1", [expiredId]);
      const claimed = await claim(connected, ["quota_probe"]);
      assert.deepEqual(claimed.commands.map((c) => c.controlId), [delayedId]);
      const rem = Number((await client.query("SELECT extract(epoch FROM (expires_at-clock_timestamp())) AS remaining FROM data.machine_daemon_commands WHERE command_id=$1", [delayedId])).rows[0].remaining);
      assert.ok(rem > 20 && rem <= 25);
      await completeP(claimed.commands[0]);
      assert.equal((await client.query("SELECT status FROM data.machine_daemon_commands WHERE command_id=$1", [delayedId])).rows[0].status, "completed");

      const { requestId: lateId } = await issueP();
      const late = (await claim(connected, ["quota_probe"])).commands[0];
      await client.query("UPDATE data.machine_daemon_commands SET expires_at=clock_timestamp()-interval '1 second' WHERE command_id=$1", [lateId]);
      await assert.rejects(completeP(late), (e) => e.code === "machine_command_stale_lease");
      assert.equal((await client.query("SELECT result_json FROM data.machine_daemon_commands WHERE command_id=$1", [lateId])).rows[0].result_json, null);

      const storedCount = async (id) => (await client.query("SELECT count(*) FROM data.machine_daemon_commands WHERE command_id=$1", [id])).rows[0].count;
      const earlier = new Date(Date.now() - 60_000).toISOString();
      const freshFirst = await issueP({ readAfter: earlier }, { fresh: true });
      assert.equal(freshFirst.coalescedInto, undefined);
      const joined = await Promise.all([issueP({ readAfter: earlier }, { fresh: true }), issueP({ readAfter: earlier }, { fresh: true })]);
      assert.deepEqual(joined.map((i) => i.coalescedInto), [freshFirst.requestId, freshFirst.requestId]);
      assert.deepEqual(await Promise.all(joined.map((i) => storedCount(i.requestId))), ["0", "0"]);
      const later = await issueP({ readAfter: new Date(Date.now() + 1_000).toISOString() }, { fresh: true });
      assert.equal(later.coalescedInto, undefined);
      await client.query("UPDATE data.machine_daemon_commands SET expires_at=clock_timestamp()-interval '1 second' WHERE command_id IN ($1,$2)", [freshFirst.requestId, later.requestId]);
      assert.equal((await issueP({ readAfter: earlier }, { fresh: true })).coalescedInto, undefined);
      await assert.rejects(issue("quota:plain-fenced", "quota_probe", {
        type: "machine_quota_probe", requestId: "quota:plain-fenced", readAfter: earlier,
        probe: { requestId: "quota:plain-fenced", connectionEpoch: connected.connectionEpoch, targets: [target] },
      }), (e) => e.code === "invalid_quota_probe");
      await client.query("UPDATE data.machine_daemon_commands SET expires_at=clock_timestamp()-interval '1 second' WHERE command_type='quota_probe' AND status='pending'");

      const { requestId: fencedId } = await issueP();
      const fenced = (await claim(connected, ["quota_probe"])).commands[0];
      const reconnected = await connect(["machine_quota_probe_v2"]);
      await assert.rejects(completeP(fenced, reconnected), (e) => e.code === "machine_command_result_mismatch");
      assert.equal((await client.query("SELECT result_json FROM data.machine_daemon_commands WHERE command_id=$1", [fencedId])).rows[0].result_json, null);
    }, { machinePrefix: "quota" }));
});
