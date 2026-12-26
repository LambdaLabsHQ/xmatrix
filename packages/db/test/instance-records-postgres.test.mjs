import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe } from "node:test";
import { Client } from "pg";

import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  PostgresChannelCatalogRepository,
  PostgresFirstMessageLaunchChoiceRepository,
  PostgresMessageRepository,
  PostgresRuntimeRepository,
  PostgresSpaceControlRepository,
  createAuthorityDatabase,
  readDueFirstMessageSummons,
  readFirstMessageLaunchChoices,
} from "../dist/index.js";
import { loadChannelInstanceRecords } from "../dist/channel-agent-presence.js";
import { messageAuthoredForActor } from "../dist/message-invocation-selections.js";
import { initialMessageSource } from "../dist/runtime-initial-input.js";
import { boundedPostgresTransaction, connectionString, integration, seedTestSpacePlacement } from "./postgres-database.fixture.mjs";
import { recoveringSpaceControl } from "./response-fault-postgres.fixture.mjs";
import { spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";

async function addInstances(f) {
  const { ids, client } = f;
  const noResources = JSON.stringify({ workspaces: [], models: [], capabilities: [] });
  const add = async (ordinal, { status, restState = null, runStatus }) => {
    const instanceId = `${ids.channel}:${ordinal}`, runId = `${instanceId}#1`;
    await client.query("INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,$4,1,'{}',now(),now())", [runId, ids.owner, ids.channel, runStatus]);
    await client.query("INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,1,now(),now())", [instanceId, runId, ids.channel, ordinal, status, restState]);
    await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
      VALUES ($1,$2,$3,$4,'claude',$3,$5,repeat('a',64),1,1,1,1,$6::jsonb)`, [runId, ids.space, ids.owner, ids.machine, `${runId}:allocation`, noResources]);
    return { instanceId, runId };
  };
  const added = {
    sleeping: await add(2, { status: "offline", restState: "sleeping", runStatus: "exited" }),
    stopped: await add(3, { status: "offline", restState: "stopped", runStatus: "stopped" }),
    gone: await add(4, { status: "offline", runStatus: "exited" }),
    launching: await add(5, { status: "offline", runStatus: "starting" }),
  };
  await client.query(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at)
    VALUES ($1,$2,$3,$4,'registration',$5,$6,$7,$8,$9,$10,$11,'queued','{}',now(),now(),now())`,
  [`${added.launching.runId}:launch`, ids.space, ids.channel, `${added.launching.runId}:trigger`, ids.owner,
    added.launching.runId, added.launching.instanceId, `${added.launching.runId}:execution`, `${added.launching.runId}:control`, ids.machine, ids.host]);
  return {
    ...added,
    async remove() {
      const runIds = Object.values(added).map((e) => e.runId);
      for (const tbl of ["agent_launches", "run_agent_registrations", "instances", "runs"]) {
        await client.query(`DELETE FROM data.${tbl} WHERE run_id=ANY($1::text[])`, [runIds]);
      }
    },
  };
}

const states = (records) => Object.fromEntries(records.map((r) => [r.id.split(":").at(-1),
  { status: r.status, ...(r.rest ? { rest: r.rest } : {}), revision: r.revision }]));

function fixtureInstanceRecord(f) {
  const spaces = new PostgresSpaceControlRepository(f.database, "shard-0");
  return async () => (await spaces.getChannel({
    requestId: randomUUID(), spaceId: f.ids.space, channelId: f.ids.channel,
    principal: { kind: "user", id: f.ids.owner }, knownInstanceIds: [f.ids.instance],
  })).channel.instanceRecords.find((e) => e.id === f.ids.instance);
}

async function withFirstLaunchFixture(fn) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const prefix = `first-launch:${randomUUID()}`, space = `${prefix}:space`, channel = `${prefix}:channel`;
  const client = new Client({ connectionString });
  await client.connect();
  const database = createAuthorityDatabase({ connectionString, shardId: "shard-0",
    applicationName: "xmatrix-first-launch-regression", statementTimeoutMs: 5_000, transactionTimeoutMs: 10_000 });
  const placement = { spaceId: space, shardId: "shard-0", placementEpoch: 1 };
  const choices = new PostgresFirstMessageLaunchChoiceRepository(database, placement);
  await seedTestSpacePlacement(client, space, new Date().toISOString());

  const routableHarness = async (harness, { grant = "active", routing = true } = {}) => {
    const owner = `${space}:owner`, machine = `${space}:machine`;
    const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [] });
    await client.query("INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$2,'First launch',$1,1,'{}',now(),now()) ON CONFLICT DO NOTHING", [space, owner]);
    await client.query("INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ($1,$2,'owner',1,'owner@example.test','Owner',now(),now()) ON CONFLICT DO NOTHING", [space, owner]);
    await client.query("INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at) VALUES ($1,$2,$3,1,now(),now()) ON CONFLICT DO NOTHING", [owner, machine, harness]);
    await client.query("INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at) VALUES ($1,$2,$3,$4,$4,$5::jsonb,1,now(),now())",
      [space, owner, machine, harness, JSON.stringify(routing ? {} : { routing: { enabled: false } })]);
    await client.query("INSERT INTO data.space_agent_registration_access (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_limits,policy_state,policy_revision,policy_limits,updated_at) VALUES ($1,$2,$3,$4,$5,1,$6::jsonb,'enabled',1,$6::jsonb,now())",
      [space, owner, machine, harness, grant, limits]);
  };
  const insertMsg = (id, seq, { channelId = channel, sentAt = new Date().toISOString(), bodyHash = null, authorKind = "user", authorId = "author" } = {}) =>
    client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)
      VALUES ($1,$2,$3,$4,1,$5,$6,'message','hash','inline','ref',$7,$7,$7,$3,$8)`, [space, channelId, id, seq, authorKind, authorId, sentAt, bodyHash]);
  const readChoices = (ids, ch = channel) => database.transaction({ requestId: "read", operation: "test.read", placement }, (tx) => readFirstMessageLaunchChoices(tx, ch, ids));
  const readDue = (ch = channel) => database.transaction({ requestId: "due", operation: "test.due", placement }, (tx) => readDueFirstMessageSummons(tx, ch));

  try {
    return await fn({ space, channel, client, database, placement, choices, routableHarness, insertMsg, readChoices, readDue });
  } finally {
    for (const tbl of ["first_message_launch_choices", "messages", "space_agent_registration_access", "space_agent_registrations", "channels", "space_members"]) {
      await client.query(`DELETE FROM data.${tbl} WHERE space_id=$1`, [space]);
    }
    await client.query("DELETE FROM data.agent_registrations WHERE owner_user_id=$1", [`${space}:owner`]);
    await client.query("DELETE FROM data.spaces WHERE space_id=$1", [space]);
    await client.query("DELETE FROM control.space_placement WHERE space_id=$1", [space]);
    await client.end();
  }
}

describe("instance records and first-message launch choice postgres", { concurrency: 4 }, () => {
  integration("Page edits batch Instance windows per Space and keep each Channel's audience separate", async () => {
    const observed = [];
    const first = await spaceSecretFixture({ sessionObserver: (sample) => observed.push(sample) });
    const second = await spaceSecretFixture();
    const sibling = randomUUID();
    const session = first.database.openSession();
    try {
      await first.client.query(`INSERT INTO data.channels
        (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at)
        VALUES ($1,$2,'Sibling',$1,'closed',$1,1,'{}',now(),now(),now())`, [sibling, first.ids.space]);
      await first.client.query("INSERT INTO control.channel_space_directory (channel_id,space_id,updated_at) VALUES ($1,$2,now())",
        [sibling, first.ids.space]);
      const targets = await new PostgresMessageRepository(session, true).pageEditTargets(randomUUID(),
        [first.ids.channel, second.ids.channel, sibling, randomUUID(), sibling]);
      assert.equal(targets.size, 3);
      for (const { ids } of [first, second]) {
        const target = targets.get(ids.channel);
        assert.deepEqual(target.instanceRecords.map((instance) => instance.id), [ids.instance]);
        assert.deepEqual(target.instanceOwnerUserIds, [ids.owner]);
        assert.deepEqual(target.recipientUserIds, [ids.admin, ids.owner]);
      }
      assert.deepEqual(targets.get(sibling), {
        instanceRecords: [], instanceOwnerUserIds: [], recipientUserIds: [first.ids.admin],
      });
    } finally {
      await session.close();
      await first.client.query("DELETE FROM control.channel_space_directory WHERE channel_id=$1", [sibling]);
      await first.client.query("DELETE FROM data.channels WHERE channel_id=$1", [sibling]);
      await Promise.all([first.close(), second.close()]);
    }
    assert.equal(observed.length, 1);
    // One directory read, one placement and one window per Space, one audience per Channel.
    assert.ok(observed[0].queries <= 8);
  });

  integration("visible presence retries fenced snapshot (HUB-HN), Channel windows are versioned, and catalogs ship once per read", async () => {
    const f = await spaceSecretFixture();
    const added = await addInstances(f);
    const principal = { kind: "user", id: f.ids.owner };
    try {
      // HUB-HN: visible presence retries 08006 on fresh connection
      const fault = { matches: /WITH visible AS MATERIALIZED/u, remaining: 1, error: Object.assign(new Error("lost"), { code: "08006" }), checkouts: [] };
      const { spaces: recSpaces, clients } = recoveringSpaceControl(() => fault);
      const readVis = (id) => recSpaces.listLiveAgentPresence({ requestId: randomUUID(), spaceId: f.ids.space, principal: { kind: "user", id } });
      assert.deepEqual(Object.keys((await readVis(f.ids.owner)).get(f.ids.channel)).sort(),
        [f.ids.instance, added.sleeping.instanceId, added.launching.instanceId].sort());
      const reads = clients.filter((c) => c.queries.some((s) => fault.matches.test(s)));
      assert.equal(reads.length, 2);
      assert.ok(reads.every((c) => c.ended && c.queries.some((s) => fault.matches.test(s) && s.includes("control.space_placement") && s.includes("FOR SHARE"))));
      assert.ok(clients.every((c) => !c.queries.some((s) => /^(BEGIN|COMMIT)/u.test(s))));
      assert.equal((await readVis(randomUUID())).size, 0);

      // Channel window + exact read + rename + resolve + stranger denial
      const spaces = new PostgresSpaceControlRepository(f.database, "shard-0");
      const read = (knownInstanceIds) => spaces.getChannel({ requestId: randomUUID(), spaceId: f.ids.space, channelId: f.ids.channel, principal, ...(knownInstanceIds ? { knownInstanceIds } : {}) });
      const { channel } = await read();
      const first = { version: 1, sequence: 0 };
      assert.deepEqual(states(channel.instanceRecords), {
        1: { status: "online", revision: first },
        2: { status: "offline", rest: "sleeping", revision: first },
        5: { status: "offline", rest: "waking", revision: first },
      });
      assert.equal(Object.hasOwn(channel, "missingInstanceIds"), false);
      const rec = channel.instanceRecords.find((e) => e.id === f.ids.instance);
      assert.deepEqual(rec.registration, { ownerUserId: f.ids.owner, machineId: f.ids.machine, harness: "claude" });
      assert.deepEqual([rec.channelId, rec.channelInstanceId, rec.agentName, rec.label], [f.ids.channel, "1", "claude", "claude:1"]);
      const named = { key: { spaceId: f.ids.space, ownerUserId: f.ids.owner, machineId: f.ids.machine, harness: "claude" }, version: 1, displayName: "claude" };
      assert.deepEqual(rec.registrationPresentation, named);
      assert.deepEqual(Object.keys(channel.memberPresence).sort(), channel.instanceRecords.map((e) => e.id).sort());
      assert.equal(channel.memberPresence[f.ids.instance].instances[0].revision, undefined);

      const tx = boundedPostgresTransaction(f.client);
      assert.deepEqual([...await loadChannelInstanceRecords(tx, f.ids.space, [`${f.ids.channel}-empty`])], [[`${f.ids.channel}-empty`, []]]);

      const unknown = `${f.ids.channel}:99`;
      const exact = await read([f.ids.instance, added.stopped.instanceId, added.gone.instanceId, unknown, "another-channel:1"]);
      assert.deepEqual(states(exact.channel.instanceRecords), {
        1: { status: "online", revision: first }, 2: { status: "offline", rest: "sleeping", revision: first },
        3: { status: "offline", revision: first }, 4: { status: "offline", revision: first }, 5: { status: "offline", rest: "waking", revision: first },
      });
      assert.deepEqual(exact.channel.missingInstanceIds, [unknown]);

      await f.client.query("UPDATE data.space_agent_registrations SET display_name='Builder',version=version+1 WHERE space_id=$1 AND owner_user_id=$2 AND machine_id=$3 AND harness='claude'", [f.ids.space, f.ids.owner, f.ids.machine]);
      const renamed = await read([added.stopped.instanceId]);
      for (const e of renamed.channel.instanceRecords) {
        assert.deepEqual(e.registrationPresentation, { ...named, version: 2, displayName: "Builder" });
        assert.deepEqual(e.revision, first);
        assert.equal(e.agentName, "Builder");
      }
      assert.equal(renamed.channel.instanceRecords.find((e) => e.id === added.stopped.instanceId).label, "Builder:3");

      const catalog = new PostgresChannelCatalogRepository(f.database);
      const resIn = { requestId: randomUUID(), spaceId: f.ids.space, principal, channelIds: [f.ids.channel] };
      const resolved = await catalog.resolve({ ...resIn, knownInstanceIds: [added.stopped.instanceId, unknown] });
      assert.deepEqual(Object.keys(states(resolved.channels[0].instanceRecords)).sort(), ["1", "2", "3", "5"]);
      assert.deepEqual(resolved.channels[0].missingInstanceIds, [unknown]);
      const plain = await catalog.resolve(resIn);
      assert.deepEqual(Object.keys(states(plain.channels[0].instanceRecords)).sort(), ["1", "2", "5"]);
      assert.equal(Object.hasOwn(plain.channels[0], "missingInstanceIds"), false);
      assert.equal(Object.hasOwn((await catalog.resolve({ ...resIn, includeParticipants: false, knownInstanceIds: [unknown] })).channels[0], "instanceRecords"), false);

      await assert.rejects(spaces.getChannel({ requestId: randomUUID(), spaceId: f.ids.space, channelId: f.ids.channel,
        principal: { kind: "user", id: `${f.ids.owner}-stranger` }, knownInstanceIds: [f.ids.instance] }),
      (e) => e.code === "channel_not_found" || e.code === "space_not_found");

      // Catalog deduplication & live-only mode
      const models = [{ id: "opus", displayName: "Opus", description: null }];
      const commands = [{ token: "/review", description: "Review the diff" }];
      const parameters = [{ id: "serviceTier", label: "Service tier", options: ["priority"] }];
      const shared = { model: "opus", models, commands };
      await f.client.query("UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=ANY($1::text[])", [[f.ids.instance, added.sleeping.instanceId], JSON.stringify(shared)]);
      await f.client.query("UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1", [added.launching.instanceId, JSON.stringify({ ...shared, parameters, commands: null })]);

      const shipped = []; let queryCount = 0;
      const win = await loadChannelInstanceRecords({ async query(input) { queryCount++; const rows = await tx.query(input); shipped.push(...rows[0].live_rows, ...rows[0].resting_rows); return rows; } }, f.ids.space, [f.ids.channel]);
      assert.equal(queryCount, 1);
      const records = win.get(f.ids.channel);
      assert.deepEqual(records.map((r) => r.id).sort(), [f.ids.instance, added.sleeping.instanceId, added.launching.instanceId].sort());
      for (const r of records) { assert.deepEqual(r.models, [{ id: "opus", model: "opus", displayName: "Opus" }]); assert.equal(r.model, "opus"); }
      const byId = new Map(records.map((r) => [r.id, r]));
      assert.deepEqual(byId.get(f.ids.instance).commands, byId.get(added.sleeping.instanceId).commands);
      assert.equal(byId.get(added.launching.instanceId).commands, undefined);
      assert.equal(byId.get(added.launching.instanceId).parameters[0].id, "serviceTier");
      assert.equal(byId.get(f.ids.instance).parameters, undefined);
      assert.deepEqual([
        shipped.filter((r) => r.catalog_models !== null).length,
        shipped.filter((r) => r.catalog_commands !== null).length,
        shipped.filter((r) => r.catalog_parameters !== null).length,
        new Set(shipped.map((r) => r.catalog_digest_models)).size,
      ], [2, 2, 1, 1]);
      assert.ok(shipped.every((r) => !Object.hasOwn(r.instance_presentation, "models")));

      const compactShipped = [];
      const compactWin = await loadChannelInstanceRecords({ async query(input) { const rows = await tx.query(input); compactShipped.push({ name: input.name, rows }); return rows; } }, f.ids.space, [f.ids.channel], { includeCatalogs: "live-only" });
      const cById = new Map(compactWin.get(f.ids.channel).map((r) => [r.id, r]));
      assert.deepEqual([cById.size, cById.get(added.sleeping.instanceId).model, cById.get(added.sleeping.instanceId).models, cById.get(added.sleeping.instanceId).commands, cById.get(added.launching.instanceId).parameters],
        [3, "opus", undefined, undefined, undefined]);
      assert.deepEqual(cById.get(f.ids.instance).models, [{ id: "opus", model: "opus", displayName: "Opus" }]);
      assert.equal(compactShipped[0].name, "channel_agent_presence_window_live_only_v1");
      assert.ok(compactShipped[0].rows[0].resting_rows.every((r) => !Object.hasOwn(r, "catalog_models") && !Object.hasOwn(r, "catalog_digest_models")));

      await f.client.query("INSERT INTO data.space_control_heads(space_id,commit_sequence,updated_at) VALUES($1,1,now()) ON CONFLICT (space_id) DO NOTHING", [f.ids.space]);
      const wideCh = (await spaces.listChannels({ requestId: randomUUID(), spaceId: f.ids.space, principal })).channels.find((c) => c.id === f.ids.channel);
      assert.equal(Object.hasOwn(wideCh, "instanceRecords"), false);
      assert.deepEqual(wideCh.memberPresence[f.ids.instance].instances[0].models, [{ id: "opus", model: "opus", displayName: "Opus" }]);
      assert.deepEqual([wideCh.memberPresence[added.sleeping.instanceId].instances[0].rest, wideCh.memberPresence[added.sleeping.instanceId].instances[0].models], ["sleeping", undefined]);

      const famCh = (await spaces.listChannels({ requestId: randomUUID(), spaceId: f.ids.space, principal, familyOfChannelId: f.ids.channel })).channels.find((c) => c.id === f.ids.channel);
      assert.equal(famCh.instanceRecords.length, 3);
      assert.deepEqual(famCh.memberPresence[added.sleeping.instanceId].instances[0].models, [{ id: "opus", model: "opus", displayName: "Opus" }]);
    } finally { await added.remove(); await f.close(); }
  });

  integration("connection reports order by (version, sequence), fence reconnect/end, and managed checkouts name the Run once", async () => {
    const f = await spaceSecretFixture();
    const runtime = new PostgresRuntimeRepository(f.database);
    const read = fixtureInstanceRecord(f);
    const current = async () => { const r = await read(); return { status: r.status, ...(r.rest ? { rest: r.rest } : {}), revision: r.revision }; };
    const report = (fields) => runtime.recordInstancePresentation({
      requestId: randomUUID(), actorUserId: f.ids.owner, spaceId: f.ids.space, instanceId: f.ids.instance,
      presentation: { model: "m" }, at: new Date().toISOString(), ...fields,
    });
    const ordered = (v, seq, status, runId = f.ids.run) => report({ status, expectedVersion: v, runId, presenceSequence: seq });
    await f.client.query("INSERT INTO data.space_control_heads(space_id,commit_sequence,updated_at) VALUES($1,0,now())", [f.ids.space]);
    try {
      // Managed checkouts (before reconnect/termination)
      const checkout = (repository, executionKey = f.context.executionKey) => runtime.recordRunCheckout({
        requestId: randomUUID(), runId: f.ids.run, actorUserId: f.ids.owner, executionKey, repository,
      });
      const changed = { channelId: f.ids.channel, instanceId: f.ids.instance };
      assert.equal(await checkout("team/project"), undefined);
      await f.client.query("UPDATE data.runs SET metadata_json=metadata_json||'{\"managedWorkspaceKey\":\"registration-1\",\"gitBranch\":\"launch\"}'::jsonb WHERE run_id=$1", [f.ids.run]);
      let r = await read();
      assert.deepEqual([r.gitBranch, r.managedWorkspace, r.checkedOutRepositories], ["launch", true, undefined]);
      assert.deepEqual(await checkout("team/project"), changed);
      assert.equal(await checkout("team/project"), undefined);
      assert.equal(await checkout("team/other", "another-execution"), undefined);
      assert.deepEqual(await checkout("team/other"), changed);
      r = await read();
      assert.deepEqual(r.checkedOutRepositories, ["team/project", "team/other"]);
      assert.deepEqual(r.revision, { version: 1, sequence: 0 });
      await f.client.query("UPDATE data.runs SET metadata_json=metadata_json||'{\"remoteRepo\":\"team/launched\"}'::jsonb WHERE run_id=$1", [f.ids.run]);
      assert.equal(await checkout("team/third"), undefined);
      r = await read();
      assert.deepEqual([r.repository, r.managedWorkspace], ["team/launched", undefined]);

      // Ordered reports
      const written = await report({ status: "busy", expectedVersion: 1, runId: f.ids.run, presenceSequence: 2,
        presentation: { model: "m", gitBranch: "feature/live", goal: { active: true, objective: "ship it", tokensUsed: 5, unknown: "dropped" } } });
      assert.equal(written.recorded, true);
      assert.deepEqual(await current(), { status: "busy", revision: { version: 1, sequence: 2 } });
      assert.deepEqual(written.record, await read());
      assert.equal(written.record.gitBranch, "feature/live");
      assert.deepEqual(written.record.goal, { active: true, objective: "ship it", tokensUsed: 5 });
      for (const p of [ordered(1, 1, "idle"), ordered(1, 2, "idle"), ordered(1, 3, "idle", `${f.ids.run}-other`), ordered(2, 3, "idle")]) {
        assert.equal((await p).recorded, false);
      }
      await assert.rejects(report({ status: "idle", expectedVersion: 1, presenceSequence: 3 }), (e) => e.code === "invalid_runtime_request");
      assert.equal((await report({ status: "idle", presentation: { model: "m", presenceVersion: 1, presenceSequence: 99 } })).recorded, false);
      assert.equal((await ordered(1, 3, "idle")).recorded, true);

      assert.equal((await report({ status: "idle", expectedVersion: 1, runId: f.ids.run, presenceSequence: 4, presentation: { model: "m", offlineReason: "machine_offline" } })).recorded, true);
      const unreach = await read();
      assert.deepEqual({ status: unreach.status, offlineReason: unreach.offlineReason, rest: unreach.rest }, { status: "offline", offlineReason: "machine_offline", rest: undefined });
      assert.equal((await ordered(1, 5, "idle")).recorded, true);
      assert.equal((await read()).offlineReason, undefined);

      // XMATRIX-HUB-KE regression: instance_connect promoting a starting Run settles its own
      // prepared wake/reborn intent to 'spawned' and clears any coordinator lease.
      await f.client.query("UPDATE data.runs SET status='starting' WHERE run_id=$1", [f.ids.run]);
      await f.client.query(
        `INSERT INTO data.agent_reborn_intents
          (intent_id,space_id,channel_id,actor_user_id,owner_user_id,source_run_id,source_instance_id,
           successor_run_id,stop_control_id,machine_id,stop_required,stop_payload_json,run_input_json,
           instance_input_json,spawn_payload_json,state,lease_owner,lease_until,created_at,updated_at,expires_at,kind)
         VALUES ($1,$2,$3,$4,$4,$5,$6,$1,$7,'machine-1',false,'{}','{}','{}','{}','prepared','coord-1',now()+interval '30 seconds',now(),now(),now()+interval '1 hour','wake')`,
        [f.ids.run, f.ids.space, f.ids.channel, f.ids.owner, `${f.ids.run}:prev`, f.ids.instance, `stop:${f.ids.run}`],
      );
      const connected = await runtime.mutate({ kind: "instance_connect", instanceId: f.ids.instance, actorUserId: f.ids.owner, commandId: randomUUID(), at: new Date().toISOString() });
      assert.equal(connected.entityVersion, 2);
      const settledIntent = (await f.client.query("SELECT state,lease_owner,lease_until FROM data.agent_reborn_intents WHERE intent_id=$1", [f.ids.run])).rows[0];
      assert.deepEqual([settledIntent.state, settledIntent.lease_owner, settledIntent.lease_until], ["spawned", null, null]);
      assert.deepEqual(await current(), { status: "online", revision: { version: 2, sequence: 0 } });
      assert.equal((await ordered(1, 4, "busy")).recorded, false);
      assert.equal((await report({ status: "idle", presentation: { model: "m", presenceVersion: 2, presenceSequence: 99 } })).recorded, true);
      assert.deepEqual(await current(), { status: "idle", revision: { version: 2, sequence: 0 } });
      assert.equal((await ordered(2, 1, "busy")).recorded, true);
      assert.deepEqual(await current(), { status: "busy", revision: { version: 2, sequence: 1 } });

      await runtime.mutate({ kind: "instance_transition", instanceId: f.ids.instance, expectedVersion: 2, status: "offline", terminal: true, expectedRunId: f.ids.run, actorUserId: f.ids.owner, commandId: randomUUID(), at: new Date().toISOString() });
      assert.deepEqual(await current(), { status: "offline", revision: { version: 3, sequence: 0 } });
      assert.equal((await ordered(2, 2, "busy")).recorded, false);
      assert.equal((await ordered(3, 1, "busy")).recorded, true);
      assert.equal((await current()).status, "offline");
    } finally {
      await f.client.query("DELETE FROM control.scoped_control_command_replays WHERE scope_kind='space' AND scope_id=$1", [f.ids.space]);
      await f.close();
    }
  });

  integration("first-message launch choices: auto-summon preview/undo, author vs Jev windows, harness validation, and Agent-authored summons", async () => {
    // 1. Author pick vs Jev + auto-summon preview lifecycle
    await withFirstLaunchFixture(async ({ space, channel, client, database, placement, choices, routableHarness, insertMsg, readChoices, readDue }) => {
      const body = "fix the flaky login test", bodyHash = await digestCanonicalCloneCborV1(body), now = Date.now();
      await routableHarness("claude");
      await insertMsg("open", 1, { sentAt: new Date(now).toISOString(), bodyHash });
      await insertMsg("later", 2, { sentAt: new Date(now).toISOString(), bodyHash });

      const autoCh = `${channel}:auto`;
      await client.query("INSERT INTO data.channels(channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES($1,$2,'Auto',$1,'open',$1,1,'{}',now(),now())", [autoCh, space]);
      await client.query("INSERT INTO data.space_members(space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ($1,'author','member',1,'author@example.test','Author',now(),now())", [space]);
      await insertMsg("auto", 1, { channelId: autoCh, sentAt: new Date(now).toISOString(), bodyHash });
      const auto = { channelId: autoCh, messageId: "auto", actorUserId: "author", harness: "claude" };
      assert.deepEqual(await choices.claimChannelAutoSummon({ ...auto, requestId: "late-p", body: "earlier question?" }), { claimed: false });
      assert.equal(await choices.isChannelEligibleForAutoSummon({ channelId: autoCh, requestId: "open" }), true);
      const declaration = "@claude machine:studio model:work repo:org/test";
      const wait = () => choices.claimChannelAutoSummon({ channelId: autoCh, messageId: "auto", actorUserId: "author", requestId: "waiting", body, offline: [{ machineId: "studio" }] });
      assert.deepEqual(await wait(), { claimed: false, deferred: true });
      assert.deepEqual(await readDue(autoCh), []);
      const getDeadline = async () => (await client.query("SELECT preview_until FROM data.first_message_launch_choices WHERE channel_id=$1", [autoCh])).rows[0].preview_until;
      const origLimit = await getDeadline();
      assert.deepEqual(await choices.claim({ channelId: autoCh, messageId: "auto", actorUserId: "author", by: "author", body, requestId: "nw", harness: "claude" }), { claimed: false });
      await wait();
      assert.deepEqual(await getDeadline(), origLimit);
      await client.query("UPDATE data.first_message_launch_choices SET deadline_at=now()-interval '1 minute' WHERE channel_id=$1", [autoCh]);
      assert.deepEqual(await readDue(autoCh), [{ messageId: "auto", authorUserId: "author", preview: { inputVersion: 1, sequence: 1, expired: false, offline: [{ machineId: "studio" }] } }]);
      await client.query("UPDATE data.first_message_launch_choices SET preview_until=now()-interval '1 second' WHERE channel_id=$1", [autoCh]);
      assert.deepEqual(await choices.claimChannelAutoSummon({ ...auto, requestId: "late", body, declaration }), { claimed: false });
      assert.equal((await readDue(autoCh))[0].preview.expired, true);
      await client.query("UPDATE data.first_message_launch_choices SET preview_until=now()+interval '1 minute' WHERE channel_id=$1", [autoCh]);
      await client.query("UPDATE data.messages SET invocation_input_version=3,entity_version=3 WHERE channel_id=$1 AND message_id='auto'", [autoCh]);
      await client.query("UPDATE data.first_message_launch_choices SET deadline_at=now()-interval '1 minute' WHERE channel_id=$1", [autoCh]);
      assert.deepEqual(await readDue(autoCh), []);
      assert.deepEqual(await choices.claimChannelAutoSummon({ ...auto, requestId: "stale", body, declaration }), { claimed: false });
      const cur = (r) => choices.claimChannelAutoSummon({ ...auto, requestId: r, body, declaration, inputVersion: 3 });
      assert.deepEqual((await Promise.all([cur("a"), cur("b")])).map((r) => r.claimed).sort(), [false, true]);
      await client.query("UPDATE data.first_message_launch_choices SET chosen_at=now()-interval '1 minute' WHERE channel_id=$1", [autoCh]);
      assert.deepEqual(await readDue(autoCh), [{ messageId: "auto", authorUserId: "author", harness: "claude", declaration }]);
      assert.deepEqual(await wait(), { claimed: false });
      await client.query("UPDATE data.messages SET recalled_at=now() WHERE space_id=$1 AND message_id='auto'", [space]);
      assert.equal(await choices.isChannelEligibleForAutoSummon({ channelId: autoCh, requestId: "rel" }), true);
      await insertMsg("fresh", 2, { channelId: autoCh, bodyHash });
      assert.equal((await choices.claimChannelAutoSummon({ ...auto, messageId: "fresh", requestId: "other", body })).claimed, true);

      // Author window & Jev claim
      const win = await choices.open({ requestId: "open", channelId: channel, messageId: "open", authorUserId: "author" });
      assert.equal(Date.parse(win.deadlineAt), now + 30_000);
      const before = Date.now();
      const reading = Date.parse((await choices.recommend({ requestId: "rec", channelId: channel, messageId: "open", harness: "codex" })).deadlineAt);
      assert.ok(reading >= before + 4_400 && reading <= Date.now() + 4_600);
      assert.equal(Date.parse((await choices.recommend({ requestId: "rec2", channelId: channel, messageId: "open" })).deadlineAt), reading);
      assert.equal((await readChoices(["open"]))[0].open, true);
      await client.query("UPDATE data.first_message_launch_choices SET deadline_at=clock_timestamp()+interval '1 minute' WHERE channel_id=$1", [channel]);
      await assert.rejects(choices.claim({ requestId: "e", channelId: channel, messageId: "open", by: "jev", actorUserId: "author", harness: "codex" }), (e) => e.code === "launch_choice_window_open");
      await assert.rejects(choices.claim({ requestId: "s", channelId: channel, messageId: "open", by: "author", actorUserId: "someone-else", harness: "claude", body }), (e) => e.code === "launch_choice_forbidden");
      await assert.rejects(choices.claim({ requestId: "st", channelId: channel, messageId: "open", by: "author", actorUserId: "author", harness: "claude", body: "another body" }), (e) => e.code === "launch_choice_stale");
      assert.deepEqual(await choices.claim({ requestId: "pick", channelId: channel, messageId: "open", by: "author", actorUserId: "author", harness: "claude", body }), { claimed: true });
      assert.deepEqual(await choices.claim({ requestId: "again", channelId: channel, messageId: "open", by: "author", actorUserId: "author", body }), { claimed: false });
      await client.query("UPDATE data.first_message_launch_choices SET deadline_at=now()-interval '1 second' WHERE channel_id=$1", [channel]);
      assert.deepEqual(await choices.claim({ requestId: "late", channelId: channel, messageId: "open", by: "jev", actorUserId: "author", harness: "codex" }), { claimed: false });
      assert.equal((await choices.open({ requestId: "reopen", channelId: channel, messageId: "open", authorUserId: "author" })).chosenBy, "author");

      const authored = (actor, mid = "xmatrix-summon:open", aid = "xmatrix") =>
        database.transaction({ requestId: `a:${actor}:${mid}`, operation: "test", placement }, (tx) =>
          messageAuthoredForActor(tx, { spaceId: space, channelId: channel, messageId: mid, authorKind: "system", authorId: aid, actorUserId: actor }));
      assert.deepEqual([await authored("author"), await authored("someone-else"), await authored("author", "xmatrix-summon:later"), await authored("author", "xmatrix-summon:open", "other-system")],
        [true, false, false, false]);
      await insertMsg("xmatrix-summon:open", 3, { authorKind: "system", authorId: "xmatrix", bodyHash });
      const source = (actor) => database.transaction({ requestId: `s:${actor}`, operation: "test", placement }, (tx) =>
        initialMessageSource(tx, { spaceId: space, channelId: channel, messageId: "xmatrix-summon:open", actorUserId: actor }));
      assert.equal((await source("author"))?.sequence, 3);
      assert.equal(await source("someone-else"), undefined);

      await choices.fail({ requestId: "fail", channelId: channel, messageId: "open", failureCode: "registration_not_found" });
      const [picked] = await readChoices(["open", "missing"]);
      assert.deepEqual({ ...picked, choice: { ...picked.choice, at: "at" } }, {
        channelId: channel, messageId: "open", deadlineAt: picked.deadlineAt, open: false,
        recommendation: { start: true, harness: "codex" }, choice: { start: true, harness: "claude", by: "author", at: "at" },
      });
      await assert.rejects(choices.open({ requestId: "second", channelId: channel, messageId: "later", authorUserId: "author" }), (e) => e.code === "launch_choice_unavailable");
    });

    // 2. Jev "none" decision, late-seen show window, harness availability, and due recovery
    await withFirstLaunchFixture(async ({ space, channel, client, choices, routableHarness, insertMsg, readChoices, readDue }) => {
      // Jev 'none'
      await insertMsg("m", 1, { sentAt: new Date(Date.now() - 40_000).toISOString() });
      await choices.open({ requestId: "o", channelId: channel, messageId: "m", authorUserId: "author" });
      await choices.recommend({ requestId: "r", channelId: channel, messageId: "m" });
      const jev = { channelId: channel, messageId: "m", by: "jev", actorUserId: "author" };
      assert.deepEqual(await choices.claim({ requestId: "c1", ...jev }), { claimed: true });
      assert.deepEqual(await choices.claim({ requestId: "c2", ...jev }), { claimed: true });
      assert.equal(await choices.claim({ requestId: "a", channelId: channel, messageId: "m", by: "author", actorUserId: "author", harness: "codex" }).catch((e) => e.code), "launch_choice_stale");
      const [none] = await readChoices(["m"]);
      assert.deepEqual([none.recommendation, none.choice.start, none.choice.by], [{ start: false }, false, "jev"]);

      // Late show window + hold cap
      const body = "start on the release notes", bodyHash = await digestCanonicalCloneCborV1(body);
      for (const [id, ageMs] of [["late", 2_500], ["stale", 29_000]]) {
        await insertMsg(id, 1, { channelId: channel + id, sentAt: new Date(Date.now() - ageMs).toISOString(), bodyHash });
        await choices.open({ requestId: `o-${id}`, channelId: channel + id, messageId: id, authorUserId: "author" });
        await choices.recommend({ requestId: `r-${id}`, channelId: channel + id, messageId: id, harness: "codex" });
      }
      await client.query("UPDATE data.first_message_launch_choices SET deadline_at=clock_timestamp()+interval '2.5 seconds' WHERE channel_id=$1", [channel + "late"]);
      const before = Date.now();
      const lateMs = Date.parse((await choices.show({ requestId: "sh1", channelId: channel + "late", messageId: "late", actorUserId: "author", body })).deadlineAt);
      assert.ok(lateMs >= before + 2_900 && lateMs <= Date.now() + 3_100);
      assert.ok(Date.parse((await choices.show({ requestId: "sh2", channelId: channel + "stale", messageId: "stale", actorUserId: "author", body })).deadlineAt) <= Date.now() + 1_100);
      await assert.rejects(choices.show({ requestId: "x", channelId: channel + "late", messageId: "late", actorUserId: "other", body }), (e) => e.code === "launch_choice_forbidden");
      await routableHarness("claude");
      await client.query("UPDATE data.first_message_launch_choices SET deadline_at=clock_timestamp()-interval '1 second' WHERE channel_id=$1", [channel + "stale"]);
      const [lateAuthor, jevWin] = await Promise.all([
        choices.claim({ requestId: "la", channelId: channel + "stale", messageId: "stale", by: "author", actorUserId: "author", harness: "claude", body }),
        choices.claim({ requestId: "jw", channelId: channel + "stale", messageId: "stale", by: "jev", actorUserId: "author", harness: "codex" }),
      ]);
      assert.deepEqual([lateAuthor, jevWin], [{ claimed: false }, { claimed: true }]);
      const [{ deadline_at: held }] = (await client.query("UPDATE data.first_message_launch_choices SET deadline_at=clock_timestamp()+interval '1 minute' WHERE channel_id=$1 RETURNING deadline_at", [channel + "late"])).rows;
      assert.deepEqual(await choices.claim({ requestId: "pk", channelId: channel + "late", messageId: "late", by: "author", actorUserId: "author", harness: "claude", body }), { claimed: true });
      assert.equal(Date.parse((await choices.show({ requestId: "sh3", channelId: channel + "late", messageId: "late", actorUserId: "author", body })).deadlineAt), held.getTime());

      // Harness routability validation
      const hCh = `${channel}:harness`;
      await insertMsg("mh", 1, { channelId: hCh, bodyHash });
      await routableHarness("gemini", { grant: "revoked" });
      await routableHarness("codex", { routing: false });
      const pick = (r, harness) => choices.claim({ requestId: r, channelId: hCh, messageId: "mh", by: "author", actorUserId: "author", body, harness });
      for (const h of ["grok", "gemini", "codex"]) {
        await assert.rejects(pick(`ref-${h}`, h), (e) => e.code === "launch_choice_harness_unavailable");
        assert.equal((await client.query("SELECT 1 FROM data.first_message_launch_choices WHERE channel_id=$1", [hCh])).rowCount, 0);
      }
      assert.deepEqual(await pick("p1", "claude"), { claimed: true });
      await client.query("UPDATE data.space_agent_registration_access SET grant_state='revoked' WHERE space_id=$1", [space]);
      assert.deepEqual(await pick("p2", "claude"), { claimed: true });
      assert.deepEqual((await client.query("SELECT choice,chosen_harness FROM data.first_message_launch_choices WHERE channel_id=$1", [hCh])).rows[0], { choice: "start", chosen_harness: "claude" });

      // Coordinator due recovery
      const dCh = `${channel}:due`;
      const addRow = (id, { choice = null, harness = null, failure = null, since = 30, age = 60 } = {}) => client.query(`INSERT INTO data.first_message_launch_choices
        (channel_id,message_id,space_id,author_user_id,deadline_at,choice,chosen_harness,chosen_by,chosen_at,failure_code,created_at,updated_at)
        VALUES ($1,$2,$3,'author',now()-make_interval(secs => $4),$5::text,$6,CASE WHEN $5::text IS NULL THEN NULL ELSE 'jev' END,
          CASE WHEN $5::text IS NULL THEN NULL ELSE now()-make_interval(secs => $4) END,$7,now()-make_interval(secs => $8),now()-make_interval(secs => $8))`,
      [dCh, id, space, since, choice, harness, failure, age]);
      await addRow("decided", { choice: "start", harness: "claude" });
      await addRow("undecided");
      await addRow("just-decided", { choice: "start", harness: "codex", since: 1 });
      await addRow("declined", { choice: "none" });
      await addRow("unreadable", { failure: "registration_not_found" });
      await addRow("abandoned", { choice: "start", harness: "claude", since: 20 * 60, age: 20 * 60 });
      await addRow("missing-snapshot", { choice: "start", harness: "codex" });
      await client.query(`INSERT INTO data.messages (space_id,channel_id,message_id,timeline_sequence,entity_version,author_kind,author_id,message_kind,content_hash,payload_kind,payload_ref,sent_at,updated_at,created_at,search_rank_sequence,body_hash)
        SELECT space_id,channel_id,message_id,row_number() OVER (ORDER BY message_id),1,'user',author_user_id,'message','hash','inline','ref',now(),now(),now(),message_id,'original'
        FROM data.first_message_launch_choices WHERE channel_id=$1`, [dCh]);
      await client.query("UPDATE data.first_message_launch_choices SET source_input_version=1,source_body_hash='original' WHERE channel_id=$1 AND message_id<>'missing-snapshot'", [dCh]);
      assert.deepEqual(await readDue(dCh), [{ messageId: "decided", authorUserId: "author", harness: "claude" }, { messageId: "undecided", authorUserId: "author" }]);
      await choices.summoned({ requestId: "s1", channelId: dCh, messageId: "decided" });
      await choices.summoned({ requestId: "s2", channelId: dCh, messageId: "undecided" });
      assert.deepEqual(await readDue(dCh), [{ messageId: "undecided", authorUserId: "author" }]);
    });

    // 3. Agent-authored first message
    await withFirstLaunchFixture(async ({ space, channel, client, database, placement, choices, routableHarness, insertMsg, readChoices }) => {
      const owner = `${space}:owner`, instance = `${channel}:1`, run = `${instance}#1`;
      const body = "start an agent to inspect the release notes", bodyHash = await digestCanonicalCloneCborV1(body);
      const where = { channelId: channel, messageId: "agent-first" };
      try {
        await routableHarness("codex");
        await client.query("INSERT INTO data.runs (run_id,owner_user_id,channel_id,workspace_machine_id,workspace_canonical_cwd,status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,$4,'/tmp/test','running',1,'{}',now(),now())", [run, owner, channel, `${space}:machine`]);
        await client.query("INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at) VALUES ($1,$2,$3,1,'online',1,now(),now())", [instance, run, channel]);
        await client.query("INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json) VALUES ($1,$2,$3,$4,'codex',$3,$1,repeat('a',64),1,1,1,1,'{}')", [run, space, owner, `${space}:machine`]);
        await insertMsg("agent-first", 1, { authorKind: "agent", authorId: instance, bodyHash });

        await assert.rejects(choices.open({ requestId: "str", ...where, authorUserId: "stranger" }), (e) => e.code === "launch_choice_forbidden");
        await client.query("UPDATE data.messages SET author_id='unbound-instance' WHERE channel_id=$1", [channel]);
        await assert.rejects(choices.open({ requestId: "unb", ...where, authorUserId: owner }), (e) => e.code === "launch_choice_forbidden");
        await client.query("UPDATE data.messages SET author_id=$2,edited_at=now() WHERE channel_id=$1", [channel, instance]);
        await assert.rejects(choices.open({ requestId: "ed", ...where, authorUserId: owner }), (e) => e.code === "launch_choice_unavailable");
        await client.query("UPDATE data.messages SET edited_at=NULL WHERE channel_id=$1", [channel]);
        assert.equal((await client.query("SELECT 1 FROM data.first_message_launch_choices WHERE channel_id=$1", [channel])).rowCount, 0);

        const opened = await choices.open({ requestId: "open", ...where, authorUserId: owner });
        assert.ok(Date.parse(opened.deadlineAt) <= Date.now());
        await assert.rejects(choices.show({ requestId: "show", ...where, actorUserId: owner, body }), (e) => e.code === "launch_choice_forbidden");
        await assert.rejects(choices.claim({ requestId: "pick", ...where, by: "author", actorUserId: owner, body, harness: "codex" }), (e) => e.code === "launch_choice_forbidden");
        await choices.recommend({ requestId: "rec", ...where, harness: "codex" });
        const claim = { ...where, by: "jev", actorUserId: owner, harness: "codex" };
        assert.deepEqual(await Promise.all([choices.claim({ requestId: "c1", ...claim }), choices.claim({ requestId: "c2", ...claim })]), [{ claimed: true }, { claimed: true }]);
        assert.deepEqual(await choices.claim({ requestId: "sr", ...claim, actorUserId: "stranger" }), { claimed: false });
        assert.deepEqual(await choices.claim({ requestId: "df", ...claim, harness: "claude" }), { claimed: false });

        const auth = (actor) => database.transaction({ requestId: `sum:${actor}`, operation: "test", placement }, (tx) =>
          messageAuthoredForActor(tx, { spaceId: space, channelId: channel, messageId: "xmatrix-summon:agent-first", authorKind: "system", authorId: "xmatrix", actorUserId: actor }));
        assert.deepEqual([await auth(owner), await auth("stranger")], [true, false]);
        const [dec] = await readChoices([where.messageId]);
        assert.deepEqual([dec.open, dec.choice.harness, dec.choice.by], [false, "codex", "jev"]);
      } finally {
        await client.query("DELETE FROM data.instances WHERE instance_id=$1", [instance]);
        await client.query("DELETE FROM data.run_agent_registrations WHERE run_id=$1", [run]);
        await client.query("DELETE FROM data.runs WHERE run_id=$1", [run]);
      }
    });
  });
});
