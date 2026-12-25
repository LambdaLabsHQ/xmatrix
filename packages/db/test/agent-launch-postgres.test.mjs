import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import { connectionString, integration, isolatedPostgres, seedOwnedTestSpace } from "./postgres-database.fixture.mjs";
import { convergeRuntimeAccess } from "../scripts/migrate.mjs";
import { assertCleanupDatabaseIdentity, cleanStoredLifecycles, launchRequestDigest, lifecycleCleanupTargets } from "../scripts/agent-lifecycle-cleanup.mjs";
import {
  createAuthorityDatabase,
  createAuthorityDatabaseRouter,
  PostgresAgentInboxRepository,
  PostgresMachineControlRepository,
  PostgresMessageRepository,
  PostgresRuntimeRepository,
} from "../dist/index.js";

const AT = "2026-09-04T00:00:00.000Z";

async function withPgClient(fn) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const client = new Client({ connectionString });
  await client.connect();
  try { return await fn(client); } finally { await client.end(); }
}

async function seedLaunchSpace(shardId = "shard-0") {
  await withPgClient(async (client) => {
    await client.query(`TRUNCATE data.agent_reborn_intents,data.idempotency_keys,data.message_attachment_refs,
      data.message_mutations,data.messages,data.message_attention,data.message_attention_revisions,
      data.agent_message_executions,data.channel_message_sequences,data.message_sequence_reservations,
      data.machine_run_snapshot_heads,data.machine_daemon_commands,data.machine_daemons,
      data.agent_launches,data.instances,data.runs,data.natural_key_counters,data.natural_key_reservations,
      data.channel_access,data.outbox,data.workspaces,data.channels,data.space_control_heads,data.space_members,
      data.spaces,control.channel_space_routes,control.channel_space_directory,control.entity_space_routes,
      control.space_placement,control.postgres_shards,control.scoped_control_command_replays,
      control.registration_quota_observations CASCADE`);
    for (const [q, v] of [
      ["INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at) VALUES ('shard-0','active','test',$1,$1),('shard-1','active','test',$1,$1)", [AT]],
      ["INSERT INTO control.space_placement (space_id,shard_id,placement_epoch,state,target_shard_id,plan_class,created_at,updated_at) VALUES ('space-launch',$2,1,'active',NULL,'test',$1,$1)", [AT, shardId]],
      ["INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ('space-launch','owner','Launch test','space-launch-rank',1,'{}',$1,$1)", [AT]],
      ["INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ('space-launch','owner','owner',1,'owner@example.test','Owner',$1,$1)", [AT]],
      ["INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at) VALUES ('space-launch',1,$1)", [AT]],
      ["INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at) VALUES ('channel-launch','space-launch','Launch','launch','open','channel-launch-rank',1,'{}',$1,$1,$1)", [AT]],
      ["INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at) VALUES ('channel-launch','space-launch',$2,1,1,'active',$1)", [AT, shardId]],
      ["INSERT INTO data.workspaces (workspace_id,owner_user_id,machine_id,canonical_cwd,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ('workspace-launch','owner','machine-1','/srv/xmatrix','workspace-rank',1,'{\"hostId\":\"host-1\",\"displayName\":\"xmatrix\"}',$1,$1)", [AT]],
    ]) {
      await client.query(q, v);
    }
  });
}

function openRuntime({ shardId = "shard-0", observer, lockTimeoutMs = 2_000 } = {}) {
  const make = (id) => createAuthorityDatabase({ connectionString, shardId: id, connectTimeoutMs: 60_000, statementTimeoutMs: 10_000, transactionTimeoutMs: 20_000, lockTimeoutMs, observer });
  const base = make("shard-0");
  const routed = shardId === "shard-0" ? base : createAuthorityDatabaseRouter({ directory: base, shards: { "shard-0": base, "shard-1": make("shard-1") } });
  const session = routed.openSession();
  return { repo: new PostgresRuntimeRepository(session, "shard-0"), session };
}

function makeMachine(prefix) {
  const machine = { ownerUserId: "owner", ownerEmail: "owner@example.test", machineId: `${prefix}-machine`, hostId: `${prefix}-host`, daemonId: `${prefix}-daemon` };
  const principal = { kind: "machine", id: `machine-daemon:owner:${machine.machineId}:${machine.hostId}`, ownerUserId: "owner", machineId: machine.machineId, hostId: machine.hostId };
  return { machine, principal, owner: { kind: "user", id: "owner" } };
}

integration("quota probe lease rejects stale epochs/substituted targets and reconnect-bounded spawn expires unclaimed", async () => {
  await seedLaunchSpace();
  const session = createAuthorityDatabase({ connectionString, shardId: "shard-0" }).openSession();
  try {
    await withPgClient(async (client) => {
      const controls = new PostgresMachineControlRepository(session);
      // 1. Quota probe lease round trip
      const { machine: pm, principal: pp, owner } = makeMachine("probe");
      const pCmd = (b) => controls.command({ ...pm, commandId: randomUUID(), payload: {}, ...b });
      const pConn = (caps) => pCmd({ action: "connect", principal: pp, capabilities: caps, metadata: {} });
      const target = { targetId: "registration:codex", configurationDigest: "a".repeat(64) };
      const probe = { requestId: "probe-control", connectionEpoch: 1, targets: [target] };
      const issue = () => pCmd({ action: "issue", principal: owner, controlId: probe.requestId, commandType: "quota_probe", payload: { type: "machine_quota_probe", requestId: probe.requestId, probe } });
      await pConn([]);
      await assert.rejects(issue(), (e) => e.code === "invalid_quota_probe");
      probe.connectionEpoch = (await pConn(["machine_quota_probe_v2"])).connectionEpoch;
      await issue();
      const claimed = await pCmd({ action: "claim", principal: pp, connectionEpoch: probe.connectionEpoch, commandTypes: ["quota_probe"] });
      assert.equal(claimed.commands.length, 1);
      const result = { type: "machine_quota_probe_result", requestId: probe.requestId, probe: { requestId: probe.requestId, connectionEpoch: probe.connectionEpoch, results: [{ ...target, status: "observed", quotaSource: "provider_api", quotaObservedAt: new Date(Date.now() - 1000).toISOString(), quotaUsages: [{ percent: 100 }] }] } };
      const complete = (pl) => pCmd({ action: "complete", principal: pp, connectionEpoch: probe.connectionEpoch, controlId: probe.requestId, eventType: "machine_quota_probe_result", relayLease: claimed.commands[0].payload.relayLease, payload: pl });
      await assert.rejects(complete({ ...result, probe: { ...result.probe, results: [{ ...result.probe.results[0], targetId: "registration:other" }] } }), (e) => e.code === "machine_command_result_mismatch");
      await complete(result);
      const st = await controls.status({ requestId: randomUUID(), ownerUserId: "owner", machineId: pm.machineId, hostId: pm.hostId, controlId: probe.requestId, commandType: "quota_probe", expected: { requestId: probe.requestId } });
      assert.deepEqual([st.status, st.result.probe], ["completed", result.probe]);
      await pConn(["machine_quota_probe_v2"]);
      probe.requestId = "probe-stale";
      await assert.rejects(issue(), (e) => e.code === "invalid_quota_probe");

      // 2. Reconnect-bounded spawn expiration & immutable offline timestamp
      const { machine: rm, principal: rp } = makeMachine("restart");
      const rCmd = (b) => controls.command({ ...rm, commandId: randomUUID(), payload: {}, ...b });
      const rConn = () => rCmd({ action: "connect", principal: rp, capabilities: [], metadata: {} });
      await rCmd({ action: "unregister", principal: rp, connectionEpoch: (await rConn()).connectionEpoch });
      await client.query("UPDATE data.machine_daemons SET updated_at=clock_timestamp()-interval '90 seconds' WHERE daemon_id='restart-daemon'");
      const wentOffline = (await client.query("SELECT updated_at FROM data.machine_daemons WHERE daemon_id='restart-daemon'")).rows[0].updated_at.toISOString();
      await rCmd({ action: "failed-deliver", principal: owner });
      const after = (await client.query("SELECT status,updated_at FROM data.machine_daemons WHERE daemon_id='restart-daemon'")).rows[0];
      assert.deepEqual([after.status, after.updated_at.toISOString()], ["offline", wentOffline]);

      const spawn = (id) => ({ controlId: `control-${id}`, commandType: "spawn", payload: { type: "machine_spawn_agent", requestId: `control-${id}`, spaceId: "space-launch", channelId: "channel-launch", runId: `run-${id}`, instanceId: `instance-${id}`, executionKey: `execution-${id}` } });
      await rCmd({ action: "issue_batch", principal: owner, commands: [
        { ...spawn("bounded"), expiresAt: new Date(Date.now() + 60_000).toISOString() },
        spawn("default"),
        { ...spawn("longer"), expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString() },
      ] });
      const life = Object.fromEntries((await client.query("SELECT command_id,extract(epoch FROM expires_at-created_at)::float8 AS s FROM data.machine_daemon_commands WHERE owner_user_id='owner' AND machine_id='restart-machine'")).rows.map((r) => [r.command_id, Number(r.s)]));
      assert.ok(life["control-bounded"] <= 61 && life["control-longer"] === life["control-default"]);
      await client.query("UPDATE data.machine_daemon_commands SET expires_at=clock_timestamp()-interval '1 second' WHERE command_id='control-bounded'");
      const sm = await controls.statusMany({ requestId: randomUUID(), ownerUserId: "owner", machineId: rm.machineId, hostId: rm.hostId, commands: ["bounded", "default"].map((id) => ({ controlId: `control-${id}`, expected: { runId: `run-${id}` } })) });
      assert.deepEqual(sm.commands.map((c) => [c.controlId, c.status, c.expired === true]), [["control-bounded", "queued", true], ["control-default", "queued", false]]);
      const claimedSpawns = await rCmd({ action: "claim", principal: rp, connectionEpoch: (await rConn()).connectionEpoch, commandTypes: ["spawn"] });
      assert.deepEqual(claimedSpawns.commands.map((c) => c.controlId).sort(), ["control-default", "control-longer"]);
    });
  } finally { await session.close(); }
});

integration("runtime grant migration and convergeRuntimeAccess protect existing and future relations atomically", async () => {
  await withPgClient(async (client) => {
    const ensureRole = (roleSql) => client.query(`DO $t$ DECLARE r TEXT := ${roleSql}; BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN',r); END IF; END $t$`);
    await ensureRole("current_database() || '_runtime'");
    await client.query(await readFile(new URL("../migrations/0039_expand_runtime_relation_grants.sql", import.meta.url), "utf8"));
    const runtimeRole = (await client.query("SELECT current_database() || '_runtime' AS r")).rows[0].r;
    assert.deepEqual((await client.query(`SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('control','data') AND c.relkind IN ('r','p') AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)
        AND NOT has_table_privilege($1,c.oid,'SELECT,INSERT,UPDATE,DELETE')`, [runtimeRole])).rows, []);
    await client.query("CREATE TABLE data.runtime_grant_future_probe (id TEXT)");
    assert.equal((await client.query("SELECT has_table_privilege($1,'data.runtime_grant_future_probe','SELECT,INSERT,UPDATE,DELETE') AS ok", [runtimeRole])).rows[0].ok, true);
    await client.query("DROP TABLE data.runtime_grant_future_probe");

    const explicitRole = "xmatrix_migration_contract_runtime";
    try {
      await ensureRole(`'${explicitRole}'`);
      await client.query("BEGIN");
      const snap = await convergeRuntimeAccess(client, explicitRole);
      await client.query("COMMIT");
      assert.ok(snap.runtimeRole === explicitRole && snap.schemas === 2 && snap.tables > 0 && snap.sequences > 0);
      await client.query("CREATE TABLE data.runtime_access_future_table_probe (id TEXT); CREATE SEQUENCE data.runtime_access_future_sequence_probe");
      assert.deepEqual((await client.query(`SELECT has_table_privilege($1,'data.runtime_access_future_table_probe','SELECT,INSERT,UPDATE,DELETE') AS t,
        has_sequence_privilege($1,'data.runtime_access_future_sequence_probe','USAGE,SELECT') AS s`, [explicitRole])).rows[0], { t: true, s: true });
      await client.query(`REVOKE DELETE ON TABLE data.runtime_access_future_table_probe FROM ${explicitRole}; REVOKE SELECT ON SEQUENCE data.runtime_access_future_sequence_probe FROM ${explicitRole}`);
      await client.query("BEGIN");
      await convergeRuntimeAccess(client, explicitRole);
      await client.query("COMMIT");
      assert.deepEqual((await client.query(`SELECT has_table_privilege($1,'data.runtime_access_future_table_probe','SELECT,INSERT,UPDATE,DELETE') AS t,
        has_sequence_privilege($1,'data.runtime_access_future_sequence_probe','USAGE,SELECT') AS s`, [explicitRole])).rows[0], { t: true, s: true });
      await client.query("DROP TABLE data.runtime_access_future_table_probe; DROP SEQUENCE data.runtime_access_future_sequence_probe");
      await client.query("BEGIN; CREATE TABLE data.runtime_access_rollback_probe (id TEXT)");
      await assert.rejects(convergeRuntimeAccess(client, "xmatrix_missing_runtime_role"), /runtime role does not exist/u);
      await client.query("ROLLBACK");
      assert.equal((await client.query("SELECT to_regclass('data.runtime_access_rollback_probe') AS r")).rows[0].r, null);
    } finally { await client.query("ROLLBACK").catch(() => {}); }
  });
});

integration("first-reply observation, signed-out turn metadata, clock skew, message ACK, and routing preflight fences", async () => {
  await seedLaunchSpace();
  const { repo, session } = openRuntime({ lockTimeoutMs: 100 });
  const messages = new PostgresMessageRepository(session);
  try {
    await withPgClient(async (client) => {
      // First reply past locked Channel + authorization checks
      const fr = { requestId: randomUUID(), channelId: "channel-launch", runId: "channel-launch:1#1", actorUserId: "owner", at: "2026-09-04T00:00:01.250Z" };
      await client.query(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
        VALUES ('launch-reply','space-launch','channel-launch','trigger-reply','registration','owner',$1,'channel-launch:1','execution-reply','control-reply','machine-1','host-1','connected','{}',$2,$2,$2)`, [fr.runId, AT]);
      await client.query("BEGIN; UPDATE data.channels SET activity_at=now() WHERE channel_id='channel-launch'");
      assert.deepEqual(await repo.recordAgentLaunchFirstReply(fr), { recorded: true, launchAgeMs: 1250 });
      await client.query("ROLLBACK");
      assert.deepEqual(await repo.recordAgentLaunchFirstReply({ ...fr, at: "2026-09-04T00:00:02.000Z" }), { recorded: false });
      const row = (await client.query("SELECT first_reply_at,version FROM data.agent_launches WHERE launch_id='launch-reply'")).rows[0];
      assert.deepEqual([row.first_reply_at.toISOString(), Number(row.version)], [fr.at, 2]);
      assert.deepEqual(await repo.recordAgentLaunchFirstReply({ ...fr, runId: "other-run" }), { recorded: false });
      for (const role of ["viewer", "participant"]) {
        await client.query("UPDATE data.space_members SET role=$1 WHERE user_id='owner'", [role]);
        await assert.rejects(repo.recordAgentLaunchFirstReply(fr), (e) => e.code === "channel_not_found");
      }
      await client.query("UPDATE data.space_members SET role='member' WHERE user_id='owner'; UPDATE data.channels SET mode='closed' WHERE channel_id='channel-launch'");
      await assert.rejects(repo.recordAgentLaunchFirstReply(fr), (e) => e.code === "channel_not_found");
      await client.query("UPDATE data.space_members SET role='owner' WHERE user_id='owner'; UPDATE data.channels SET mode='open' WHERE channel_id='channel-launch'");

      // Signed-out turn metadata + daemon clock skew
      for (const q of [
        `INSERT INTO data.runs (run_id,owner_user_id,channel_id,workspace_machine_id,workspace_canonical_cwd,status,version,metadata_json,created_at,updated_at)
          VALUES ('channel-launch:1#1','owner','channel-launch','machine-1','/srv/xmatrix','running',1,'{}',$1,$1),
                 ('channel-launch:7#1','owner','channel-launch','machine-1','/srv/xmatrix','starting',1,'{}',$1,$1)`,
        `INSERT INTO control.entity_space_routes (entity_kind,entity_id,space_id,shard_id,placement_epoch,entity_version,route_version,state,updated_at) VALUES ('run','channel-launch:1#1','space-launch','shard-0',1,1,1,'active',$1)`,
        `INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ('channel-launch:7','channel-launch:7#1','channel-launch',7,'offline',1,$1,$1)`,
        `INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at,prepared_at)
          VALUES ('launch-skew','space-launch','channel-launch','trigger-skew','registration','owner','channel-launch:7#1','channel-launch:7','execution-skew','control-skew','machine-1','host-1','prepared','{}',$1,$1,$1,$1)`,
      ]) {
        await client.query(q, [AT]);
      }
      const at1 = "2026-09-04T00:01:00.000Z";
      assert.equal(await repo.recordRunSignedOutTurn({ requestId: randomUUID(), runId: "channel-launch:1#1", actorUserId: "owner", at: at1 }), true);
      const meta = (await client.query("SELECT metadata_json FROM data.runs WHERE run_id='channel-launch:1#1'")).rows[0].metadata_json;
      assert.deepEqual([new Date(meta.turnSignedOutAt).toISOString(), meta.signedOutAt], [at1, undefined]);

      const daemonAt = new Date(Date.parse(AT) - 2_000).toISOString();
      const upd = (state, extra = {}) => repo.updateAgentLaunch({ requestId: randomUUID(), launchId: "launch-skew", channelId: "channel-launch", state, at: daemonAt, ...extra });
      assert.equal(new Date((await upd("admitted")).launch.admittedAt).toISOString(), daemonAt);
      await upd("failed", { errorStage: "daemon_spawn", errorCode: "spawn_failed", retryable: false });
      const sk = (await client.query("SELECT l.state,l.updated_at AS lu,l.finished_at,r.status,r.updated_at AS ru FROM data.agent_launches l JOIN data.runs r ON r.run_id=l.run_id WHERE l.launch_id='launch-skew'")).rows[0];
      assert.deepEqual([sk.state, sk.status, sk.lu.toISOString(), sk.ru.toISOString(), sk.finished_at.toISOString()], ["failed", "failed", AT, AT, daemonAt]);

      // Message-id ACK + routing preflight v1/v2/v3 edit fences
      const ackIn = { requestId: "ack-req", commandId: "ack-cmd", requestDigest: "a".repeat(64), spaceId: "space-launch", channelId: "channel-launch", principal: { kind: "user", id: "owner" }, messageId: "ack-live-target" };
      const bodyHash = await digestCanonicalCloneCborV1("@auto machine:missing inspect");
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,body_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence)
        SELECT 'space-launch',c,m,s,1,'user','owner','xmatrix.message.text',repeat('a',64),$2,'inline','fixture',$1,$1,$1,m
        FROM (VALUES ('channel-launch','ack-live-target',4),('channel-launch','ack-live-newer',9),('other-channel','ack-live-foreign',1),('channel-launch','preflight-source-0',1)) AS f(c,m,s)`, [AT, bodyHash]);
      const parked = await messages.acknowledge(ackIn);
      assert.deepEqual([parked.ackedSequence, parked.committedSequence], [4, 9]);
      assert.deepEqual(await messages.acknowledge(ackIn), parked);
      await assert.rejects(messages.acknowledge({ ...ackIn, commandId: "ack-f", messageId: "ack-live-foreign" }), (e) => e.code === "message_not_found");
      await assert.rejects(messages.acknowledge({ ...ackIn, commandId: "ack-m", sequence: 9 }), (e) => e.code === "invalid_command");
      assert.equal(Number((await client.query("SELECT acknowledged_sequence FROM data.delivery_cursors WHERE space_id='space-launch' AND channel_id='channel-launch' AND subject_id='user:owner'")).rows[0].acknowledged_sequence), 4);
      assert.equal((await messages.acknowledge({ ...ackIn, commandId: "ack-l", messageId: undefined })).ackedSequence, 9);

      const pf = { channelId: "channel-launch", sourceMessageId: "preflight-source-0", actorUserId: "owner", rejected: [{ sourceMention: "@auto machine:missing", code: "routing_no_eligible", routingDecision: { source: "deterministic", evaluatedAt: new Date().toISOString(), candidateCount: 1, rows: [{ harness: "codex", machineId: "machine-a", activeRuns: 0, maxConcurrent: 1, selected: false, excluded: ["machine_mismatch"] }] } }] };
      assert.equal((await Promise.all([repo.recordRoutingRejections(pf), repo.recordRoutingRejections(pf)])).filter((o) => o.reused).length, 1);
      const q = { requestId: "pf-q", actorUserId: "owner", channelId: "channel-launch", sourceMessageIds: ["preflight-source-0"], pageSize: 1 };
      const view = await repo.queryAgentLaunches(q);
      assert.deepEqual([view.launches.length, view.rejections.length, view.rejections[0].code, view.nextCursor], [0, 1, "routing_no_eligible", null]);
      await assert.rejects(repo.queryAgentLaunches({ ...q, actorUserId: "intruder" }));
      await client.query("UPDATE data.messages SET edited_at=clock_timestamp() WHERE message_id='preflight-source-0'");
      assert.deepEqual((await repo.queryAgentLaunches(q)).rejections, []);
      await assert.rejects(repo.recordRoutingRejections(pf), (e) => e.code === "invocation_source_unavailable");

      const v2Hash = await digestCanonicalCloneCborV1("@auto machine:missing edited");
      await client.query("UPDATE data.messages SET body_hash=$1,entity_version=2,invocation_input_version=2,edited_at=clock_timestamp() WHERE message_id='preflight-source-0'", [v2Hash]);
      await assert.rejects(repo.recordRoutingRejections({ ...pf, expectedBodyHash: bodyHash }), (e) => e.code === "invocation_source_unavailable");
      const v2 = { ...pf, expectedBodyHash: v2Hash, rejected: [{ sourceMention: "@auto machine:missing", code: "registration_daemon_offline" }] };
      assert.deepEqual([(await repo.recordRoutingRejections(v2)).reused, (await repo.recordRoutingRejections(v2)).reused], [undefined, true]);
      assert.equal((await repo.queryAgentLaunches(q)).rejections[0].code, "registration_daemon_offline");
      await client.query("UPDATE data.messages SET entity_version=3,invocation_input_version=3,edited_at=clock_timestamp() WHERE message_id='preflight-source-0'");
      assert.deepEqual((await repo.queryAgentLaunches(q)).rejections, []);
    });
  } finally { await session.close(); }
});

integration("direct inbox instructions are authorized, idempotent and independently consumed by their recipients", async () => {
  const fixture = await isolatedPostgres("agent_inbox_direct", { shard: true });
  const { client } = fixture;
  const repo = new PostgresAgentInboxRepository(createAuthorityDatabase({ connectionString: fixture.url.toString(), shardId: "shard-0" }));
  const scope = { spaceId: "s", channelId: "c", requestId: "request" }, target = "c:1", peer = "c:2";
  const pending = (instanceId, extra = {}) => repo.listPendingForInstance({ ...scope, instanceId, ...extra });
  const ack = (instanceId, inboxId) => repo.acknowledge({ ...scope, instanceId, inboxId });
  try {
    await seedOwnedTestSpace(client, "s", "owner");
    await client.query(`INSERT INTO data.channels (space_id,channel_id,name,name_key,mode,search_rank_sequence,version,created_at,updated_at) VALUES ('s','c','Flow','flow','closed','rank',1,now(),now());
      INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,created_at,updated_at) SELECT 'c:'||n||'#1','owner','c','running',1,now(),now() FROM generate_series(1,2) n;
      INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) SELECT 'c:'||n,'c:'||n||'#1','c',n,'idle',1,now(),now() FROM generate_series(1,2) n`);
    const retry = { ...scope, actorUserId: "owner", inboxId: "instruction:capacity-retry:attempt", wakeKind: "capacity-retry", targetInstanceId: target, runId: "c:1#1", body: "continue", payload: { attempt: 1 } };
    await repo.enqueue({ ...retry, inboxId: "legacy-attempt" });
    assert.deepEqual([await pending(target), await ack(target, "legacy-attempt")], [[], false]);
    await assert.rejects(repo.issue({ ...retry, actorUserId: "outsider" }), (e) => e.status === 404);
    assert.deepEqual([await repo.issue({ ...retry, runId: "c:2#1" }), await repo.issue({ ...retry, ownerUserId: "outsider" })], [[], []]);
    assert.equal((await Promise.all([repo.issue(retry), repo.issue(retry)])).flat().length, 1);
    assert.deepEqual([(await pending(target))[0].body, await pending(peer), await ack(peer, retry.inboxId), await ack(target, retry.inboxId), await repo.issue(retry), await pending(target)],
      ["continue", [], false, true, [], []]);
    await repo.issue({ ...scope, actorUserId: "owner", wakeKind: "page-co-write", inboxId: "instruction:page-co-write:open", body: "join", payload: { xmatrixPageCoWrite: { version: 1, pageId: "p", spaceId: "s", active: true } } });
    const [a] = await pending(target), [b] = await pending(peer);
    assert.notEqual(a.inboxId, b.inboxId);
    assert.equal(await ack(target, a.inboxId), true);
    assert.deepEqual(await pending(peer), [b]);
    const next = { ...scope, actorUserId: "owner", wakeKind: "settings-ready", targetInstanceId: peer, inboxId: "instruction:settings-ready:test", body: "ready" };
    await repo.issue(next);
    const [first] = await pending(peer, { limit: 1 });
    assert.equal(await ack(peer, first.inboxId), true);
    assert.equal((await pending(peer, { afterInboxId: first.inboxId }))[0].inboxId, next.inboxId);
    assert.deepEqual((await client.query("SELECT message_id FROM data.messages")).rows, []);
  } finally { await fixture.close(); }
});

integration("bounded lifecycle cleanup previews, applies, replays and fences concurrent changes in PostgreSQL", async () => {
  await withPgClient(async (client) => {
    const schema = `lifecycle_cleanup_${process.pid}`;
    const sql = (text, values) => client.query(text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`), values);
    const database = { query: sql };
    try {
      await client.query(`CREATE SCHEMA ${schema}`);
      await sql("CREATE TABLE control.postgres_local_identity (shard_id text); INSERT INTO control.postgres_local_identity VALUES ('shard-0')");
      await assert.rejects(assertCleanupDatabaseIdentity(database, "primary"), /identity differs/);
      for (const { table, keys, column, intent } of lifecycleCleanupTargets) {
        await sql(`CREATE TABLE ${table} (${keys.map((k) => `${k} text`).join(",")}, ${column} jsonb, ${keys.includes("run_id") ? "" : "run_id text,"}
          channel_id text, source_message_id text, created_at timestamptz DEFAULT now(), state text, status text, request_digest text,
          source_body_hash text, version bigint DEFAULT 1, updated_at timestamptz DEFAULT now(), PRIMARY KEY (${keys.join(",")}))`);
        const value = intent
          ? { key: { spaceId: "s", ownerUserId: "o", machineId: "m", harness: "codex" }, requirements: { model: "m", unattended: false, requiredCapabilities: [] }, oneshot: "on", commandId: "cmd" }
          : { exitAfterInitialMessage: true, runId: "r", executionKey: "e" };
        for (const id of ["a", "b"]) {
          await sql(`INSERT INTO ${table} (${keys.join(",")}, ${column}, state, status, request_digest, source_body_hash) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")}, $${keys.length + 1}, 'committed', 'completed', $${keys.length + 2}, $${keys.length + 3})`,
            [...keys.map(() => id), value, intent ? await launchRequestDigest(value, "a".repeat(64)) : null, "a".repeat(64)]);
        }
      }
      await sql("UPDATE data.registration_launch_intents SET request_digest=$1 WHERE command_id='a'", ["b".repeat(64)]);
      const preview = await cleanStoredLifecycles(database, { batchSize: 1 });
      assert.deepEqual([Object.values(preview.changed).reduce((a, b) => a + b), preview.legacyDigests], [8, 1]);
      await cleanStoredLifecycles(database, { apply: true, batchSize: 1 });
      assert.deepEqual((await sql("SELECT metadata_json FROM data.runs LIMIT 1")).rows[0].metadata_json, { runId: "r", executionKey: "e" });
      const [legacy, intent] = (await sql("SELECT * FROM data.registration_launch_intents ORDER BY command_id")).rows;
      assert.deepEqual([intent.request_digest, legacy.request_digest, Object.hasOwn(legacy.launch_request_json, "oneshot")],
        [await launchRequestDigest(intent.launch_request_json, intent.source_body_hash), "b".repeat(64), false]);
      assert.equal(Object.values((await cleanStoredLifecycles(database, { apply: true })).changed).reduce((a, b) => a + b), 0);

      await sql("UPDATE data.registration_launch_intents SET state='preparing'");
      const preparing = (await sql("SELECT * FROM data.registration_launch_intents ORDER BY command_id")).rows;
      await sql(`UPDATE data.runs SET metadata_json='{"exitAfterInitialMessage":true}'::jsonb WHERE run_id='a'`);
      assert.equal((await cleanStoredLifecycles(database, { apply: true })).changed["data.runs"], 1);
      for (const retired of [{ oneshot: "on" }, { oneShot: true }, { exitAfterInitialMessage: true }, { exitAfterInitialTask: true }, { routedAs: "agent_mention_one_shot" }, { routingDecision: { parameters: { choices: [{ key: "oneshot" }] } } }]) {
        await sql("UPDATE data.registration_launch_intents SET launch_request_json=launch_request_json||$1::jsonb WHERE command_id='a'", [retired]);
        await assert.rejects(cleanStoredLifecycles(database, { apply: true }), /Drain retired preparing launches \(1\)/);
        await sql("UPDATE data.registration_launch_intents SET launch_request_json=$1 WHERE command_id='a'", [preparing[0].launch_request_json]);
      }

      await sql(`UPDATE data.registration_launch_intents SET state='committed'; UPDATE data.machine_daemon_commands SET status='pending',payload_json='{"exitAfterInitialMessage":true}'::jsonb WHERE command_id='a'`);
      await assert.rejects(cleanStoredLifecycles(database, { apply: true }), /pending\/leased daemon commands \(1\)/);
      await sql("UPDATE data.machine_daemon_commands SET status='leased' WHERE command_id='a'");
      await assert.rejects(cleanStoredLifecycles(database, { apply: true }), /pending\/leased daemon commands \(1\)/);
      await sql("UPDATE data.machine_daemon_commands SET status='completed' WHERE command_id='a'");
      assert.equal((await cleanStoredLifecycles(database, { apply: true })).changed["data.machine_daemon_commands"], 1);
      await assert.rejects(cleanStoredLifecycles(database, { maximumRows: 1, batchSize: 1 }), /row budget/);

      await withPgClient(async (concurrent) => {
        for (const [table, col, stateCol, active, terminal] of [
          ["registration_launch_intents", "launch_request_json", "state", "preparing", "committed"],
          ["machine_daemon_commands", "payload_json", "status", "leased", "completed"],
        ]) {
          const row = (await sql(`SELECT * FROM data.${table} WHERE command_id='a'`)).rows[0];
          const val = { ...row[col], oneshot: "on" }, isI = table === "registration_launch_intents";
          const dig = isI ? await launchRequestDigest(val, row.source_body_hash) : null;
          await sql(`UPDATE data.${table} SET ${col}=$1${isI ? ", request_digest=$2" : ""} WHERE command_id='a'`, isI ? [val, dig] : [val]);
          let hit = false;
          await assert.rejects(cleanStoredLifecycles({ query: async (t, v) => { if (!hit && t.startsWith(`UPDATE data.${table}`)) { hit = true; await concurrent.query(`UPDATE ${schema}.${table} SET ${stateCol}=$1 WHERE command_id='a'`, [active]); } return sql(t, v); } }, { apply: true }), /CAS conflict/);
          await sql(`UPDATE data.${table} SET ${stateCol}=$1 WHERE command_id='a'`, [terminal]);
          await cleanStoredLifecycles(database, { apply: true });
        }
        await sql(`UPDATE data.runs SET metadata_json='{"exitAfterInitialMessage":true}'::jsonb WHERE run_id='a'`);
        let raced = false;
        await assert.rejects(cleanStoredLifecycles({ query: async (t, v) => { if (!raced && t.startsWith("UPDATE data.runs")) { raced = true; await concurrent.query(`UPDATE ${schema}.runs SET metadata_json='{"runId":"concurrent"}'::jsonb WHERE run_id='a'`); } return sql(t, v); } }, { apply: true }), /CAS conflict/);
        assert.deepEqual((await sql("SELECT metadata_json FROM data.runs WHERE run_id='a'")).rows[0].metadata_json, { runId: "concurrent" });
      });
    } finally { await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); }
  });
});
