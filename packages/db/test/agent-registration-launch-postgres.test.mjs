import { connectionString as url, integration, postgresConnections } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import { PostgresRegistrationLaunchRepository, reconcileRegistrationPreparationCancellations } from "../dist/agent-registration-launch.js";
import { PostgresRegistrationAccessRepository } from "../dist/agent-registration-access.js";
import { PostgresRegistrationExecutionRepository } from "../dist/agent-registration-execution.js";
import { PostgresAgentEnvironmentRepository } from "../dist/agent-registration-environment.js";
import { clearRegistrationAccountHold } from "../dist/agent-registration-quota-probe.js";
import { cleanLifecycleData, launchRequestDigest } from "../scripts/agent-lifecycle-cleanup.mjs";
import { RegistrationAccessError } from "../dist/agent-registration-errors.js";
import { DatabaseCommitUnknownError } from "../dist/errors.js";
import { PostgresRegistrationRebornRepository } from "../dist/registration-reborn.js";
import { readChannelInstances } from "../dist/channel-agent-presence.js";


integration("launch survives a hostname change with stale Workspace metadata and recovers unknown commits exactly", async () => {
  assert.ok(url);
  const schema = `registration_launch_${process.pid}`;
  const setup = new Client({ connectionString: url }); await setup.connect();
  const rewrite = text => text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
  const sql = (text, values) => setup.query(rewrite(text), values);
  let afterCommit;
  try {
    await setup.query(`CREATE SCHEMA ${schema}`);
    for (const file of ["0009_expand_remaining_control_facts.sql", "0014_expand_current_control_fact_shapes.sql", "0036_expand_agent_launches.sql",
      "0037_expand_agent_launch_timeline.sql", "0047_expand_agent_message_executions.sql", "0050_expand_launch_initial_source.sql", "0059_expand_agent_registration_keys.sql", "0060_expand_registration_access.sql",
      "0062_expand_registration_execution_revision.sql", "0063_expand_registration_authority.sql",
      "0065_expand_registration_environment.sql", "0066_expand_registration_allocations.sql",
      "0067_expand_registration_grant_execution_revision.sql", "0068_expand_registration_run_bindings.sql",
      "0069_expand_registration_stop_intents.sql", "0070_expand_registration_launch_intents.sql", "0071_expand_registration_quota_observations.sql",
      "0119_expand_registration_quota_windows.sql", "0158_expand_registration_quota_account.sql", "0255_expand_registration_quota_scoped_windows.sql",
      "0074_expand_registration_launch_request.sql", "0076_expand_nullable_profile_references.sql",
      "0078_expand_registration_launch_input.sql", "0079_expand_registration_optional_model.sql",
      "0083_expand_natural_key_reservations.sql",
      "0058_expand_reborn_intents.sql", "0073_expand_reborn_failure_notice.sql",
      "0001_expand_space_placement.sql", "0024_expand_global_space_routing.sql", "0057_expand_agent_display_names.sql",
      "0117_expand_instance_rest_state.sql", "0160_expand_instance_wake.sql", "0185_expand_space_harness_profiles.sql",
      "0228_expand_agent_quota_retries.sql", "0244_expand_norn_programs.sql",
      "0265_expand_norn_event_deliveries.sql", "0267_expand_registration_quota_pool_reconciliations.sql",
      "0268_expand_norn_request_host_due.sql", "0304_contract_registration_launch_source_revision_idx.sql"]) {
      await sql(await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
    }
    await sql(`ALTER TABLE data.instances ADD COLUMN IF NOT EXISTS presentation_json jsonb NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE data.space_members (space_id text,user_id text,role text);
      CREATE TABLE data.spaces (space_id text PRIMARY KEY,metadata_json jsonb);
      CREATE TABLE data.pages (space_id text,page_id text);
      CREATE TABLE data.page_co_writing (space_id text,page_id text,conversation_id text,started_by_user_id text,
        started_at timestamptz,ended_at timestamptz);
      CREATE TABLE data.page_links (space_id text,conversation_id text,anchor_json jsonb,resolved_at timestamptz);
      CREATE TABLE data.channels (channel_id text,space_id text,mode text,metadata_json jsonb,version bigint,archived_at timestamptz);
      CREATE TABLE data.channel_access (channel_id text,space_id text,subject_kind text,subject_id text);
      CREATE TABLE data.messages (space_id text,channel_id text,message_id text,author_kind text,author_id text,
        body_hash text,entity_version bigint,invocation_input_version bigint,timeline_sequence bigint,
        agent_invocation_targets_json jsonb,edited_at timestamptz,deleted_at timestamptz,recalled_at timestamptz);
      CREATE TABLE data.delivery_cursors (space_id text,subject_id text,channel_id text,acknowledged_sequence bigint,
        version bigint,updated_at timestamptz,PRIMARY KEY (space_id,subject_id,channel_id));
      CREATE TABLE data.message_attention_revisions (space_id text,subject_id text,channel_id text,revision bigint,
        updated_at timestamptz,PRIMARY KEY (space_id,subject_id,channel_id));
      CREATE TABLE data.first_message_launch_choices (space_id text,channel_id text,message_id text,author_user_id text,choice text,source_input_version bigint,source_body_hash text,failure_code text);
      CREATE TABLE data.machine_daemons (daemon_id text,owner_user_id text,machine_id text,hostname text,status text,
        capabilities_json jsonb,connection_epoch bigint,updated_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE data.machine_daemon_commands (command_id text PRIMARY KEY,owner_user_id text,machine_id text,
        status text,result_json jsonb,completed_at timestamptz);
      CREATE TABLE data.machine_run_routes (run_id text,owner_user_id text,machine_id text,terminal_at timestamptz);
      CREATE TABLE data.space_control_heads (space_id text PRIMARY KEY,commit_sequence bigint,updated_at timestamptz);
      CREATE TABLE data.outbox (outbox_id text PRIMARY KEY,space_id text,topic text,aggregate_kind text,aggregate_id text,
        aggregate_sequence bigint,payload_json jsonb,status text,attempts integer,available_at timestamptz,
        lease_until timestamptz,created_at timestamptz,updated_at timestamptz)`);
    const database = postgresConnections(5000, { rewrite, afterCommit: context => afterCommit?.(context) });
    const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" };
    const placement = { spaceId: "space", shardId: "test", placementEpoch: 1 };
    const limits = { workspaces: ["workspace"], models: ["model"], secrets: [], capabilities: [], maxConcurrent: 4 };
    await sql(`INSERT INTO data.space_members VALUES ('space','owner','owner'),('space','caller','member');
      INSERT INTO data.spaces VALUES ('space','{"governancePageId":"p-rules"}');
      INSERT INTO data.pages VALUES ('space','p-rules');
      INSERT INTO data.channels VALUES ('channel','space','open','{}',1,NULL);
      INSERT INTO data.agent_registration_authority VALUES ('space','composite',repeat('a',64),1,now());
      INSERT INTO data.agent_registrations VALUES ('owner','machine','codex',1,now(),now());
      INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','codex','Codex',
        '{"workspaceReferences":["workspace"],"secretReferences":[],"model":"model","routing":{"schemaVersion":1,"enabled":true,"models":["model"],"description":"test","maxConcurrent":4}}',1,now(),now());
      INSERT INTO data.machine_daemons VALUES ('daemon','owner','machine','renamed-host','online','["registration_launch_v2","registration_launch_v3"]',1);
      INSERT INTO data.space_control_heads VALUES ('space',0,now());
      INSERT INTO data.workspaces (workspace_id,owner_user_id,machine_id,canonical_cwd,version,metadata_json,created_at,updated_at)
        VALUES ('workspace','owner','machine','/repo',1,'{"hostId":"host","displayName":"Repo"}',now(),now())`);
    await sql(`ALTER TABLE data.machine_daemons ADD COLUMN metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb`);
    await sql(`ALTER TABLE data.agent_launches ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.agent_launches ADD COLUMN hostname text;
      ALTER TABLE data.agent_reborn_intents ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.agent_reborn_intents ADD COLUMN hostname text;
      ALTER TABLE data.registration_stop_intents ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.registration_stop_intents ADD COLUMN hostname text`);
    await sql(`CREATE TABLE data.machines (owner_user_id text,machine_id text,name text,retired_at timestamptz,auto_assign boolean)`);
    const access = new PostgresRegistrationAccessRepository(database, placement);
    await access.change({ key, actorUserId: "owner", commandId: "grant", expectedRevision: 1, state: "active", limits });
    const { spaceId: _space, ...physical } = key;
    await new PostgresAgentEnvironmentRepository(database).change({ key: physical, actorUserId: "owner", commandId: "environment",
      expectedVersion: 0, expectedMachineVersion: 0, machineMaxConcurrent: 4,
      environment: { schemaVersion: 1, enabled: true, models: ["model"], modelAliases: { model: "provider/model" },
        description: "", availability: "unattended", maxConcurrent: 4, capabilities: [],
        launch: { runtime: "/opt/codex/bin/codex", runtimeArgs: ["--full-auto"], backend: "codex-app", sandboxMode: "workspace-write" } } });
    const body = "@codex task", bodyHash = await digestCanonicalCloneCborV1(body);
    // `launch: false` is a send that did not ask to start the Agents it mentions.
    const source = async (id, launch = true, hash = bodyHash) => sql(`INSERT INTO data.messages VALUES ('space','channel',$1,'user','caller',$2,1,1,1,$3,NULL,NULL,NULL)`,
      [id, hash, { ...(launch ? { launch: true } : {}), selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: hash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] } }]);
    await source("message");
    const launches = new PostgresRegistrationLaunchRepository(database, database, placement);
    const request = { key, commandId: "launch", actorUserId: "caller", channelId: "channel", sourceMessageId: "message",
      selectionIndex: 0, body, workspaceReference: "workspace", requirements: { model: "model", effort: "high", unattended: false, requiredCapabilities: [] } };
    afterCommit = context => {
      if (context.operation === "registration.launch.commit") { afterCommit = undefined; throw new DatabaseCommitUnknownError("connection_lost"); }
    };
    await assert.rejects(() => launches.prepare(request), error => error.code === "database_commit_unknown");
    const recoveredCommit = await launches.recoverFromMessage({ commandId: request.commandId, actorUserId: request.actorUserId,
      channelId: request.channelId, sourceMessageId: request.sourceMessageId, selectionIndex: 0, body });
    assert.equal(recoveredCommit.reused, true);
    const replay = await launches.prepare(request); assert.equal(replay.reused, true);
    assert.equal(recoveredCommit.launchId, replay.launchId);
    // XMATRIX-HUB-FG: a second command for the same revision's source claim
    // refuses as a domain 409 (never an unhandled PostgreSQL 23505).
    await assert.rejects(() => launches.prepare({
      ...request, commandId: "registration-launch-anyway:message:other",
    }), error => error instanceof RegistrationAccessError && error.code === "registration_launch_changed" && error.status === 409);
    // A stored request written before removal must still recover the same Run
    // after its redundant field and canonical idempotency digest are migrated.
    const originalIntent = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='launch'")).rows[0];
    assert.equal(await launchRequestDigest(originalIntent.launch_request_json, originalIntent.source_body_hash), originalIntent.request_digest);
    const cleanedRequest = cleanLifecycleData({ ...originalIntent.launch_request_json, oneshot: "on" });
    await sql("UPDATE data.registration_launch_intents SET launch_request_json=$1,request_digest=$2 WHERE command_id='launch'",
      [cleanedRequest, await launchRequestDigest(cleanedRequest, originalIntent.source_body_hash)]);
    assert.equal((await launches.prepare(request)).runId, replay.runId);
    // Until it connects, the launched Instance is the Channel's, waking: a
    // catalog read taken now must not omit what the live socket adds next.
    await sql("ALTER TABLE data.space_members ADD COLUMN IF NOT EXISTS email text");
    const presenceReader = { query: async ({ text, values }) => (await sql(text, values)).rows };
    const launching = Object.values((await readChannelInstances(presenceReader, "space", ["channel"])).memberPresence.get("channel") ?? {})
      .flatMap((member) => member.instances ?? []);
    assert.deepEqual(launching.map(({ id, status, rest }) => ({ id, status, rest })),
      [{ id: replay.instanceId, status: "offline", rest: "waking" }]);

    for (const table of ["runs", "instances", "agent_launches", "run_agent_registrations", "registration_execution_allocations"]) {
      assert.equal((await sql(`SELECT count(*)::int AS count FROM data.${table}`)).rows[0].count, 1, table);
    }
    const run = (await sql(`SELECT * FROM data.runs`)).rows[0];
    // Staging reserved the natural key, so the lost commit and its replay share it.
    const committedInstance = (await sql(`SELECT instance_id,channel_instance_id FROM data.instances`)).rows[0];
    assert.equal(run.run_id, `channel:${committedInstance.channel_instance_id}#1`);
    assert.equal(committedInstance.instance_id, `channel:${committedInstance.channel_instance_id}`);
    assert.equal(run.owner_user_id, "owner");
    const launch = (await sql(`SELECT * FROM data.agent_launches`)).rows[0];
    assert.deepEqual(launch.spawn_payload_json.registration.key, key);
    assert.equal(launch.spawn_payload_json.spaceRulesPageId, "p-rules");
    const sessionKey = `resume:owner:channel:${replay.instanceId}`;
    assert.equal(run.metadata_json.resumeSessionKey, sessionKey);
    assert.equal(launch.spawn_payload_json.resumeSessionKey, sessionKey);
    assert.equal(launch.spawn_payload_json.exitAfterInitialMessage, undefined);
    assert.equal(launch.spawn_payload_json.registration.runtimeModel, "provider/model");
    assert.equal(launch.spawn_payload_json.context.requestedModel, "provider/model");
    assert.equal(launch.spawn_payload_json.context.requestedEffort, "high");
    assert.equal(launch.spawn_payload_json.workspace.canonicalCwd, "/repo");
    // The Hub maintains how the machine starts the harness.
    assert.equal(launch.spawn_payload_json.runtime, "/opt/codex/bin/codex");
    assert.deepEqual(launch.spawn_payload_json.runtimeArgs, ["--full-auto"]);
    assert.equal(launch.spawn_payload_json.agentBackend, "codex-app");
    // A stored sandbox mode is retired: older daemons are told "off".
    assert.equal(launch.spawn_payload_json.sandboxMode, "off");
    await assert.rejects(() => launches.prepare({ ...request,
      requirements: { ...request.requirements, effort: "low" } }),
    error => error.code === "idempotency_mismatch");
    assert.equal(launch.spawn_payload_json.context.initialMessageSource.bodyHash, bodyHash);
    // Delivery trusts only this column, scoped to the Launch's Channel and trigger.
    assert.deepEqual(launch.initial_source_json, launch.spawn_payload_json.context.initialMessageSource);
    assert.deepEqual([launch.initial_source_json.channelId, launch.initial_source_json.messageId], [launch.channel_id, launch.trigger_id]);
    const admission = { requestId: "admit", key, runId: replay.runId,
      allocationId: launch.spawn_payload_json.registration.allocationId,
      authorizationDigest: launch.spawn_payload_json.registration.authorizationDigest,
      daemonId: "daemon", connectionEpoch: 1, hostId: "host", expectedWorkspace: { reference: "workspace", canonicalCwd: "/repo" } };
    const capacity = new PostgresRegistrationExecutionRepository(database);
    await assert.rejects(() => capacity.admit({ ...admission, expectedWorkspace: { reference: "another-workspace", canonicalCwd: "/repo" } }),
      error => error.code === "allocation_workspace_changed");
    await assert.rejects(() => capacity.admit({ ...admission, expectedWorkspace: { reference: "workspace", canonicalCwd: "/other" } }),
      error => error.code === "allocation_workspace_changed");
    assert.equal((await capacity.admit(admission)).state, "admitted");
    await assert.rejects(() => launches.prepare({ ...request, body: "@codex changed" }), /Invocation source has changed/u);
    await source("edited-source");
    afterCommit = async context => {
      if (context.operation === "registration.execution.reserve") {
        afterCommit = undefined;
        await sql(`UPDATE data.messages SET invocation_input_version=2 WHERE message_id='edited-source'`);
      }
    };
    await assert.rejects(() => launches.prepare({ ...request, commandId: "edited", sourceMessageId: "edited-source" }));
    const aborted = (await sql(`SELECT * FROM data.registration_launch_intents WHERE command_id='edited'`)).rows[0];
    assert.equal(aborted.state, "aborted");
    assert.equal((await sql(`SELECT state FROM data.registration_execution_allocations WHERE run_id=$1`, [aborted.run_id])).rows[0].state, "released");
    await source("lost-reserve");
    afterCommit = context => {
      if (context.operation === "registration.execution.reserve") { afterCommit = undefined; throw new DatabaseCommitUnknownError("connection_lost"); }
    };
    await assert.rejects(() => launches.prepare({ ...request, commandId: "lost", sourceMessageId: "lost-reserve" }), error => error.code === "database_commit_unknown");
    const stagedRequest = (await sql(`SELECT launch_request_json FROM data.registration_launch_intents WHERE command_id='lost'`)).rows[0].launch_request_json;
    assert.equal(stagedRequest.requirements.effort, "high");
    assert.equal(stagedRequest.workspaceReference, "workspace");
    assert.equal(Object.hasOwn(stagedRequest, "body"), false);
    await access.change({ key, actorUserId: "owner", commandId: "revoke", expectedRevision: 2, state: "revoked", limits });
    // Lock order: the recheck takes the Channel before any intent, as staging
    // and commit do. While another transaction holds the Channel, the waiting
    // recheck must not hold the intent a commit would wait for next.
    await sql(`UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second' WHERE command_id='lost'`);
    const channelHolder = new Client({ connectionString: url }); await channelHolder.connect();
    const intentProbe = new Client({ connectionString: url }); await intentProbe.connect();
    let intentLockedByWaitingRecheck = false;
    try {
      await channelHolder.query("BEGIN");
      await channelHolder.query(rewrite("SELECT 1 FROM data.channels WHERE channel_id='channel' FOR UPDATE"));
      const recheck = reconcileRegistrationPreparationCancellations(database, database, "channel");
      await new Promise(resolve => setTimeout(resolve, 300));
      await intentProbe.query("BEGIN");
      try {
        await intentProbe.query(rewrite("SELECT 1 FROM data.registration_launch_intents WHERE command_id='lost' FOR UPDATE NOWAIT"));
      } catch (error) {
        if (error.code !== "55P03") throw error;
        intentLockedByWaitingRecheck = true;
      }
      await intentProbe.query("ROLLBACK");
      await channelHolder.query("COMMIT");
      await recheck;
    } finally {
      await intentProbe.end(); await channelHolder.end();
    }
    assert.equal(intentLockedByWaitingRecheck, false, "a recheck waiting for the Channel holds no intent lock");
    const lost = (await sql(`SELECT * FROM data.registration_launch_intents WHERE command_id='lost'`)).rows[0];
    assert.equal(lost.state, "aborted"); assert.equal(lost.cancellation_completed, true);
    assert.equal((await sql(`SELECT state FROM data.registration_execution_allocations WHERE run_id=$1`, [lost.run_id])).rows[0].state, "released");
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.runs`)).rows[0].count, 1);
    await access.change({ key, actorUserId: "owner", commandId: "regrant", expectedRevision: 3, state: "active", limits });
    // A valid preparation whose request died and was never retried is
    // abandoned after the retry window: it must not hold capacity forever.
    await source("orphan-source");
    afterCommit = context => {
      if (context.operation === "registration.execution.reserve") { afterCommit = undefined; throw new DatabaseCommitUnknownError("connection_lost"); }
    };
    await assert.rejects(() => launches.prepare({ ...request, commandId: "orphan", sourceMessageId: "orphan-source" }),
      error => error.code === "database_commit_unknown");
    await sql(`UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second' WHERE command_id='orphan'`);
    await reconcileRegistrationPreparationCancellations(database, database, "channel");
    assert.equal((await sql(`SELECT state FROM data.registration_launch_intents WHERE command_id='orphan'`)).rows[0].state, "preparing",
      "a valid preparation inside its retry window keeps waiting for the retry");
    await sql(`UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second',
      created_at=clock_timestamp()-interval '11 minutes' WHERE command_id='orphan'`);
    await reconcileRegistrationPreparationCancellations(database, database, "channel");
    const orphan = (await sql(`SELECT * FROM data.registration_launch_intents WHERE command_id='orphan'`)).rows[0];
    assert.equal(orphan.state, "aborted"); assert.equal(orphan.cancellation_completed, true);
    assert.equal((await sql(`SELECT state FROM data.registration_execution_allocations WHERE run_id=$1`, [orphan.run_id])).rows[0].state, "released");
    await assert.rejects(() => launches.prepare({ ...request, commandId: "orphan", sourceMessageId: "orphan-source" }),
      error => error.code === "registration_launch_aborted");
    // An Agent Run's own summon (a Focus delegate, an Agent launching another)
    // stays valid when the staged-launch recheck runs before it commits.
    await sql(`INSERT INTO data.messages VALUES ('space','channel','agent-source','agent',$1,$2,1,1,1,$3,NULL,NULL,NULL)`,
      [committedInstance.instance_id, bodyHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: bodyHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] } }]);
    afterCommit = async context => {
      if (context.operation === "registration.execution.reserve") {
        afterCommit = undefined;
        await sql(`UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second'
          WHERE command_id='agent-authored'`);
        await reconcileRegistrationPreparationCancellations(database, database, "channel");
      }
    };
    const agentAuthored = await launches.prepare({ ...request, commandId: "agent-authored", actorUserId: "owner",
      sourceMessageId: "agent-source" });
    assert.equal(afterCommit, undefined, "the recheck ran between reservation and commit");
    assert.equal(agentAuthored.reused, false);
    assert.equal((await sql(`SELECT state FROM data.registration_launch_intents WHERE command_id='agent-authored'`)).rows[0].state,
      "committed");
    const parameterBody = "@codex model:model effort:high machine:machine harness:codex pwd:/repo param.serviceTier:future-priority";
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["machine_routing_parameters_v1"]'::jsonb`);
    const parameterHash = await digestCanonicalCloneCborV1(parameterBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','explicit-parameters','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [parameterHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: parameterHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] } }]);
    const explicitRequest = { ...request, commandId: "explicit-parameters", sourceMessageId: "explicit-parameters",
      body: parameterBody, requirements: { ...request.requirements, parameters: { serviceTier: "future-priority" } } };
    for (const changed of [ { requirements: { ...request.requirements, model: "other" } },
      { requirements: { ...request.requirements, effort: "low" } }, { useRuntimeDefaultModel: true }]) {
      await assert.rejects(launches.prepare({ ...explicitRequest, ...changed }), error => error.code === "invalid_registration_launch");
    }
    const parameterLaunch = await launches.prepare(explicitRequest);
    const parameterPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [parameterLaunch.launchId])).rows[0].spawn_payload_json;
    assert.equal(parameterPayload.context.requestedModel, "provider/model");
    assert.equal(parameterPayload.context.requestedEffort, "high");
    assert.deepEqual(parameterPayload.context.requestedParameters, { serviceTier: "future-priority" });
    assert.equal(parameterPayload.exitAfterInitialMessage, undefined);
    assert.equal(parameterPayload.workspace.canonicalCwd, "/repo");
    assert.equal(parameterPayload.prompt, parameterBody);
    assert.equal((await launches.prepare(explicitRequest)).launchId, parameterLaunch.launchId);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','cold-parameters','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [parameterHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: parameterHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] } }]);
    const coldLaunch = await launches.dispatchFromMessage({ commandId: "cold-parameters", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "cold-parameters", body: parameterBody }, async ({ candidates }) => {
        assert.equal(candidates[0].parameters, undefined);
        assert.equal(candidates[0].supportsRequestedParameters, true);
        return { key, model: "model", effort: "high", workspaceReference: "workspace",
          parameters: { serviceTier: "future-priority" } };
      });
    assert.equal(coldLaunch.prepared.length, 1);
    const coldPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [coldLaunch.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.deepEqual(coldPayload.context.requestedParameters, { serviceTier: "future-priority" });
    await sql(`UPDATE data.instances SET presentation_json=$1 WHERE instance_id=$2`, [{
      model: "provider/model", parametersObservedAt: new Date().toISOString(),
      parameters: [{ id: "serviceTier", label: "Service tier", options: ["future-priority"] }],
      modelsObservedAt: new Date().toISOString(), models: [{ model: "provider/model", description: "Observed model",
        supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Thorough" }] }],
    }, parameterLaunch.instanceId]);
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["machine_routing_effort_v1"]'::jsonb`);
    await source("mention-only", false);
    const declined = await launches.dispatchFromMessage({ commandId: "mention-only", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "mention-only", body },
      async () => assert.fail("a send that did not ask to launch allocates nothing and asks no question"));
    assert.equal(declined.selectionCount, 1);
    assert.deepEqual(declined.prepared, []);
    assert.equal(declined.rejected[0].code, "launch_not_requested");
    // Text never asks: an Agent's live reply carries no launch request, and the retired
    // `launch:force` written after its summon does not stand in for one.
    const forcedBody = "@codex launch:force task";
    await source("text-force", false, await digestCanonicalCloneCborV1(forcedBody));
    const textForced = await launches.dispatchFromMessage({ commandId: "text-force", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "text-force", body: forcedBody },
      async () => assert.fail("launch:force in the text allocates nothing and asks no question"));
    assert.deepEqual(textForced.prepared, []);
    assert.equal(textForced.rejected[0].code, "launch_not_requested");
    await source("dispatch-source");
    const dispatched = await launches.dispatchFromMessage({ commandId: "dispatch", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "dispatch-source", body }, async ({ candidates, sourceSequence, summon }) => {
        assert.deepEqual(summon, { text: "@codex", start: 0, end: 6 });
        const boundary = await sql("SELECT timeline_sequence FROM data.messages WHERE message_id=$1", ["dispatch-source"]);
        assert.equal(sourceSequence, Number(boundary.rows[0].timeline_sequence));
        assert.deepEqual(candidates[0].observations.quota, { remainingPercent: 100, assumed: true });
        assert.deepEqual(candidates[0].parameters, [{ id: "serviceTier", label: "Service tier", options: ["future-priority"] }]);
        return { key: candidates[0].key, model: "model", workspaceReference: "workspace" };
      });
    assert.equal(dispatched.selectionCount, 1);
    assert.equal(dispatched.prepared.length, 1);
    const dispatchReplay = await launches.dispatchFromMessage({ commandId: "dispatch", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "dispatch-source", body,
      // The Hub passes execution context with the message. Recovery must use
      // the persisted request, never hash services or transient picker input.
      env: { service: new URL("https://launch.internal") }, database, directory: database,
      evaluatorFor: () => assert.fail("replay must not evaluate again"),
      forceMention: "@codex",
    }, async () => assert.fail("replay must not select again"));
    assert.equal(dispatchReplay.prepared[0].launchId, dispatched.prepared[0].launchId);
    assert.equal(dispatchReplay.prepared[0].reused, true);
    await sql(`UPDATE data.messages SET invocation_input_version=2,
      agent_invocation_targets_json=jsonb_set(agent_invocation_targets_json,'{selections,sourceRevision}','2')
      WHERE message_id='dispatch-source'`);
    await assert.rejects(launches.recoverFromMessage({ commandId: "dispatch:0", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "dispatch-source", selectionIndex: 0, body }),
      error => error.code === "registration_source_changed");
    // A second message that is only the same @name, inside the burst window,
    // does not start another Instance. After that window, the same text does.
    const bare = "@codex";
    const bareHash = await digestCanonicalCloneCborV1(bare);
    const bareMessage = (id) => sql(`INSERT INTO data.messages VALUES ('space','channel',$1,'user','caller',$2,1,1,1,$3,NULL,NULL,NULL)`,
      [id, bareHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: bareHash,
        selections: [{ start: 0, end: bare.length, text: bare, target: { kind: "registration", key } }] } }]);
    const chooseBare = async ({ candidates }) => ({ key: candidates[0].key, model: "model", workspaceReference: "workspace" });
    await bareMessage("bare-summon");
    const firstBare = await launches.dispatchFromMessage({ commandId: "bare-summon", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "bare-summon", body: bare }, chooseBare);
    assert.equal(firstBare.prepared.length, 1);
    assert.equal(firstBare.rejected.length, 0);
    await bareMessage("bare-summon-again");
    const collapsed = await launches.dispatchFromMessage({ commandId: "bare-summon-again", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "bare-summon-again", body: bare }, chooseBare);
    assert.deepEqual(collapsed.prepared, []);
    assert.deepEqual(collapsed.rejected, []);
    await sql(`UPDATE data.registration_launch_intents SET created_at=clock_timestamp()-interval '1 minute' WHERE command_id='bare-summon:0'`);
    await bareMessage("bare-summon-later");
    const laterBare = await launches.dispatchFromMessage({ commandId: "bare-summon-later", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "bare-summon-later", body: bare }, chooseBare);
    assert.equal(laterBare.prepared.length, 1);
    assert.notEqual(laterBare.prepared[0].launchId, firstBare.prepared[0].launchId);
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.runs`)).rows[0].count, 7);
    const capabilityBody = "@codex task", capabilityHash = await digestCanonicalCloneCborV1(capabilityBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','capability','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [capabilityHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: capabilityHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "capability", harness: "codex" } }] } }]);
    await sql(`UPDATE control.agent_registration_environments SET declaration_json=declaration_json||'{"quotaPoolId":"pool"}'::jsonb`);
    await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,
        expires_at,source,windows_json) VALUES ('owner','pool',0,statement_timestamp()-interval '1 second',
        statement_timestamp()+interval '5 minutes','provider','[{"usedPercent":100}]')`);
    // An observation is current only for the connection that reported it.
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_build_object('machineResources',
      $1::jsonb||jsonb_build_object('connectionEpoch',connection_epoch))`, [{
      observedAt: new Date(Date.now() - 3_600_000).toISOString(), cpuLogicalCount: 8, cpuUsagePercent: 97,
      memoryTotalBytes: 10000, memoryAvailableBytes: 100, network: {
        observedAt: new Date(Date.now() - 1000).toISOString(), target: "cloudflare-speed", protocol: "https",
        attempts: 10, failures: 0, latencyMedianMs: 20, latencyP95Ms: 30, jitterMs: 3 } }]);
    await sql(`INSERT INTO data.space_harness_profiles VALUES ('space','codex','Reviews and audits.',2,now())`);
    // The machine left the Hub's last command unanswered a minute ago and has answered none since.
    await sql(`INSERT INTO data.machine_daemon_commands VALUES ('answered','owner','machine','completed','{"ok":true}',
        statement_timestamp()-interval '2 minutes'),
      ('silent','owner','machine','failed','{"ok":false,"unanswered":true}',statement_timestamp()-interval '1 minute')`);
    const routed = await launches.dispatchFromMessage({ commandId: "capability", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "capability", body: capabilityBody }, async ({ candidates, tags }) => {
        assert.equal(Object.hasOwn(tags, "oneshot"), false);
        // Routing reads the Space's profile of the harness, not the registration's retired description.
        assert.equal(candidates[0].description, "Reviews and audits.");
        assert.equal(candidates[0].supportsRequestedEffort, true);
        assert.deepEqual(candidates[0].modelAliases, { model: "provider/model" });
        assert.equal(candidates[0].observations.quota.remainingPercent, 0);
        assert.equal(candidates[0].observations.quota.assumed, false);
        assert.equal(candidates[0].observations.quota.source, "provider");
        assert.equal(candidates[0].observations.machineResources.cpuUsagePercent, 97);
        assert.equal(candidates[0].observations.machineResources.network.latencyP95Ms, 30);
        assert.ok(candidates[0].observations.outstandingMachineAllocations >= 3);
        const quietFor = Date.now() - Date.parse(candidates[0].machineUnansweredAt);
        assert.ok(quietFor > 30_000 && quietFor < 5 * 60_000, `${candidates[0].machineUnansweredAt}`);
        assert.deepEqual(candidates[0].modelCatalog, [{ model: "provider/model", description: "Observed model",
          efforts: [{ value: "high", description: "Thorough" }] }]);
        assert.deepEqual(candidates[0].workspaces, [{ reference: "workspace", canonicalCwd: "/repo", machineId: "machine", description: "Repo" }]);
        return { key: candidates[0].key, model: "model", effort: "high", workspaceReference: "workspace" };
      });
    assert.equal(routed.prepared.length, 1);
    const launchPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [routed.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(launchPayload.exitAfterInitialMessage, undefined);
    assert.equal((await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`,
      [routed.prepared[0].runId])).rows[0].metadata_json.exitAfterInitialMessage, undefined);
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.runs`)).rows[0].count, 8);
    await source("resume-preparing");
    afterCommit = context => {
      if (context.operation === "registration.launch.stage") { afterCommit = undefined; throw new DatabaseCommitUnknownError("lost-stage-reply"); }
    };
    await assert.rejects(launches.prepare({ ...request, commandId: "resume-preparing", sourceMessageId: "resume-preparing" }),
      error => error.code === "database_commit_unknown");
    const staged = (await sql(`SELECT * FROM data.registration_launch_intents WHERE command_id='resume-preparing'`)).rows[0];
    assert.equal(staged.state, "preparing");
    const resumed = await launches.recoverFromMessage({ commandId: "resume-preparing", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "resume-preparing", selectionIndex: 0, body });
    assert.equal(resumed.launchId, staged.launch_id);
    const resumedPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`, [resumed.launchId])).rows[0].spawn_payload_json;
    assert.equal(resumedPayload.context.requestedEffort, "high");
    assert.equal(resumedPayload.exitAfterInitialMessage, undefined);
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.runs WHERE run_id=$1`, [resumed.runId])).rows[0].count, 1);

    // Any input launches with no source message; with no repository chosen it
    // works in a managed directory of its own.
    const inputBody = "Organize this Space";
    const managedChoice = async ({ candidates }) => ({ key: candidates[0].key, model: "model" });
    await assert.rejects(launches.dispatchInput({ commandId: "input-old-daemon", actorUserId: "caller", channelId: "channel",
      body: inputBody }, managedChoice),
    error => error.code === "registration_managed_route_unavailable", "a daemon without the capability is never sent one");
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_managed_v1"]'::jsonb`);
    const inputRequest = { commandId: "space-input", actorUserId: "caller", channelId: "channel", body: inputBody,
      runId: "run:space-input", instanceId: "instance:space-input" };
    const managed = await launches.dispatchInput(inputRequest, async ({ candidates, tags, managedWorkspace, sourceSequence }) => {
      assert.equal(managedWorkspace, true);
      assert.equal(sourceSequence, undefined);
      assert.deepEqual(tags, { });
      return { key: candidates[0].key, model: "model" };
    });
    assert.equal(managed.runId, "run:space-input");
    assert.equal(managed.instanceId, "instance:space-input");
    assert.equal(managed.agentName, "Codex");
    assert.equal(managed.hostId, "renamed-host");
    // Even when the source's quota reads healthy, its exact registration must
    // never be offered for its own usage-limit continuation.
    await assert.rejects(launches.dispatchInput({ commandId: "handoff-exclude-source", actorUserId: "owner",
      channelId: "channel", body: "continue", excludeSourceInstanceId: managed.instanceId },
    async () => assert.fail("the only registration is the excluded source")),
    error => error.code === "registration_not_found");
    await assert.rejects(launches.dispatchInput({ commandId: "handoff-other-owner", actorUserId: "caller",
      channelId: "channel", body: "continue", excludeSourceInstanceId: managed.instanceId },
    async () => assert.fail("another owner cannot name this predecessor")),
    error => error.code === "instance_not_found");
    const inputIntent = (await sql(`SELECT * FROM data.registration_launch_intents WHERE command_id='space-input'`)).rows[0];
    assert.equal(inputIntent.source_message_id, null);
    assert.equal(inputIntent.source_revision, null);
    const inputLaunch = (await sql(`SELECT trigger_id,spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [managed.launchId])).rows[0];
    assert.equal(inputLaunch.trigger_id, "space-input");
    const inputPayload = inputLaunch.spawn_payload_json;
    assert.equal(inputPayload.prompt, inputBody);
    assert.equal(inputPayload.sourceMessageId, undefined);
    assert.equal(inputPayload.context.initialMessageSource, undefined);
    assert.equal(inputPayload.exitAfterInitialMessage, undefined);
    assert.equal(inputPayload.remoteRepo, undefined);
    assert.match(inputPayload.workspace.canonicalCwd, /^\.xmatrix-management\/registration-/u);
    // An ordinary managed directory: the daemon places it by its key, and no
    // Space projection or management flag rides along.
    assert.equal(inputPayload.managementSpaceId, inputPayload.workspace.canonicalCwd.slice(".xmatrix-management/".length));
    assert.equal(inputPayload.workspace.metadata.syntheticManagedWorkspace, true);
    assert.deepEqual(inputPayload.registration.resources.workspaces, []);
    const inputRun = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id='run:space-input'`)).rows[0].metadata_json;
    assert.equal(inputRun.routedAs, undefined);
    assert.equal(inputRun.managementSpaceId, undefined);
    assert.equal(inputRun.sourceMessageId, undefined);
    // The caller's own summon constrains the choice.
    let offeredTags;
    const pinnedLaunch = await launches.dispatchInput({ ...inputRequest, commandId: "input-constrained", runId: "run:input-constrained",
      instanceId: "instance:input-constrained", tags: { harness: "codex", model: "model", machine: "machine" } },
    async ({ candidates, tags }) => { offeredTags = tags; return { key: candidates[0].key, model: "model" }; });
    assert.deepEqual(offeredTags, { harness: "codex", model: "model", machine: "machine" });
    const inputReplay = await launches.dispatchInput(inputRequest, async () => assert.fail("replay must not select again"));
    assert.equal(inputReplay.launchId, managed.launchId);
    await assert.rejects(launches.dispatchInput({ ...inputRequest, tags: { machine: "elsewhere" } },
      async () => assert.fail("changed replay must not route")), { code: "idempotency_mismatch" });
    // A chooser cannot relax authored constraints at allocation, even for
    // handoff input without a source summon to reparse.
    await assert.rejects(launches.dispatchInput({ ...inputRequest, commandId: "invalid-input-machine",
      runId: "run:invalid-machine", instanceId: "instance:invalid-machine", tags: { machine: "elsewhere" } },
    async ({ candidates }) => ({ key: candidates[0].key, model: "model" })), { code: "invalid_registration_launch" });
    // #3270: work that needs GitHub runs only where the daemon shows a usable
    // GitHub login on its live connection. A capability no daemon can prove
    // (`node`) stays guidance and never refuses a launch.
    const githubRequest = { ...inputRequest, commandId: "needs-github", runId: "run:needs-github",
      instanceId: "instance:needs-github", requiredCapabilities: ["github", "node"] };
    await assert.rejects(launches.dispatchInput(githubRequest,
      async () => assert.fail("a machine that cannot show GitHub is never offered")),
    error => error.code === "registration_capability_unavailable");
    const showGithub = (capabilities) => sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_set(metadata_json,
      '{machineResources,hostCapabilities}',$1::jsonb)`, [JSON.stringify(capabilities)]);
    await showGithub(["github"]);
    // The evidence is checked again at launch: it vanished after Jev chose.
    await assert.rejects(launches.dispatchInput({ ...githubRequest, commandId: "needs-github-lost",
      runId: "run:needs-github-lost", instanceId: "instance:needs-github-lost" }, async ({ candidates }) => {
      await showGithub([]);
      return { key: candidates[0].key, model: "model" };
    }), error => error.code === "registration_capability_unavailable");
    await showGithub(["github"]);
    const github = await launches.dispatchInput(githubRequest, managedChoice);
    assert.equal(github.runId, "run:needs-github");
    const githubIntent = (await sql(`SELECT launch_request_json FROM data.registration_launch_intents
      WHERE command_id='needs-github'`)).rows[0].launch_request_json;
    assert.deepEqual(githubIntent.requiredHostCapabilities, ["github"]);
    assert.equal(inputReplay.reused, true);
    await assert.rejects(launches.dispatchInput({ ...inputRequest, commandId: "input-retired-lifetime", oneshot: "off" },
      async () => assert.fail("retired input must not reach selection")),
    error => error.code === "invalid_registration_launch");

    // An input that answers a message acknowledges it; it is not a fence.
    const answer = await launches.dispatchInput({ commandId: "answer-1", actorUserId: "caller", channelId: "channel",
      body: "Wake up", initialMessageId: "message" }, managedChoice);
    const answerPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [answer.launchId])).rows[0].spawn_payload_json;
    assert.equal(answerPayload.sourceMessageId, "message", "the Run acknowledges the message it answers");
    assert.equal(answerPayload.context.initialMessageSource.messageId, "message");
    assert.equal(answerPayload.exitAfterInitialMessage, undefined);

    await sql(`UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json,
      '{workspaceReferences}','["workspace","repo:owner/project"]')`);
    await sql(`UPDATE data.space_agent_registration_access SET
      grant_limits=jsonb_set(grant_limits,'{workspaces}','["workspace","repo:owner/project"]'),
      policy_limits=jsonb_set(policy_limits,'{workspaces}','["workspace","repo:owner/project"]')`);
    // A repository launch needs no connector check; GitHub gates the clone.
    await sql(`INSERT INTO data.app_connector_connections
      (space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
      VALUES ('space','space:github',1,'github','GitHub','configured','oauth','[]','[]','[]','[]','owner','repo-catalog',now(),now())`);
    const repoBody = "@codex repo:owner/project", repoHash = await digestCanonicalCloneCborV1(repoBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','repository','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [repoHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: repoHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "capability", harness: "codex" } }] } }]);
    const repository = await launches.dispatchFromMessage({ commandId: "repository", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "repository", body: repoBody }, async ({ candidates }) => {
        assert.deepEqual(candidates[0].workspaces.find(item => item.repo), { reference: "repo:owner/project", repo: "owner/project",
          machineId: "machine", description: "Authorized registered repository" });
        return { key: candidates[0].key, model: "model", workspaceReference: "repo:owner/project" };
      });
    assert.equal(repository.prepared.length, 1);
    const repoPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [repository.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(repoPayload.remoteRepo, "owner/project");
    assert.equal(repoPayload.runWorktree, true);
    assert.equal(repoPayload.prompt, repoBody);
    assert.match(repoPayload.workspace.managedKey, /^registration-[a-f0-9]{48}$/);
    const repoRun = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`,
      [repository.prepared[0].runId])).rows[0].metadata_json;
    assert.equal(repoRun.managedWorkspaceKey, repoPayload.workspace.managedKey);
    assert.equal(repoRun.resumeSessionKey, repoPayload.resumeSessionKey);
    assert.notEqual(repoRun.resumeSessionKey, sessionKey);
    assert.deepEqual(repoPayload.registration.resources.workspaces, ["repo:owner/project"]);
    assert.equal(Number((await sql("SELECT count(*) FROM data.workspaces WHERE workspace_id='repo:owner/project'")).rows[0].count), 0);
    assert.equal((await capacity.admit({ requestId: "repository-admission", key,
      runId: repository.prepared[0].runId, allocationId: repoPayload.registration.allocationId,
      authorizationDigest: repoPayload.registration.authorizationDigest, daemonId: "daemon", connectionEpoch: 1, hostId: "host",
      expectedEnvironmentVersion: repoPayload.registration.environmentVersion,
      expectedRuntimeModel: repoPayload.registration.runtimeModel })).state, "admitted");
    const invalidRepo = await launches.dispatchFromMessage({ commandId: "ungranted-repository", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "repository", body: repoBody }, async ({ candidates }) => ({
        key: candidates[0].key, model: "model", workspaceReference: "repo:other/project" }));
    assert.equal(invalidRepo.prepared.length, 0);
    assert.equal(invalidRepo.rejected[0].code, "registration_selection_invalid");
    for (const messageId of ['runtime-default-old-source', 'runtime-default-source']) {
      await sql(`INSERT INTO data.messages SELECT space_id,channel_id,$1,author_kind,author_id,body_hash,
        entity_version,invocation_input_version,timeline_sequence,agent_invocation_targets_json,edited_at,deleted_at,recalled_at
        FROM data.messages WHERE message_id='repository'`, [messageId]);
    }
    const defaultInput = { commandId: 'runtime-default-before-upgrade', actorUserId: 'caller',
      channelId: 'channel', sourceMessageId: 'runtime-default-old-source', body: repoBody };
    const chooseDefault = async ({ candidates }) => ({ key: candidates[0].key, model: '',
      workspaceReference: 'repo:owner/project', useRuntimeDefaultModel: true });
    const unsupportedDefault = await launches.dispatchFromMessage(defaultInput, chooseDefault);
    assert.equal(unsupportedDefault.prepared.length, 0, 'old daemons cannot silently restore the override');
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json || '["registration_optional_model_v1"]'::jsonb`);
    const defaultRequest = { ...defaultInput, commandId: 'runtime-default', sourceMessageId: 'runtime-default-source' };
    const defaultLaunch = await launches.dispatchFromMessage(defaultRequest, chooseDefault);
    assert.equal(defaultLaunch.prepared.length, 1);
    const defaultPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [defaultLaunch.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(Object.hasOwn(defaultPayload.context, 'requestedModel'), false);
    assert.equal(Object.hasOwn(defaultPayload.context, 'requestedEffort'), false);
    assert.equal(defaultPayload.registration.runtimeModel, undefined, 'no synthetic model identity is admitted');
    const defaultReplay = await launches.dispatchFromMessage(defaultRequest, async () => assert.fail('replay must preserve the default selection'));
    assert.equal(defaultReplay.prepared[0].launchId, defaultLaunch.prepared[0].launchId);
    const beforeFailure = Number((await sql('SELECT count(*) AS count FROM data.runs')).rows[0].count);
    for (const code of ['registration_selection_failed', 'registration_context_unavailable',
      'registration_directory_unavailable', 'registration_environment_jev_rate_limited',
      'registration_parameter_jev_auth_failed']) {
      const failure = await launches.dispatchFromMessage({ commandId: `model-outage-${code}`, actorUserId: "caller",
        channelId: "channel", sourceMessageId: "repository", body: repoBody }, async () => {
          throw code === 'registration_selection_failed' ? new Error('private provider payload') : new RegistrationAccessError(code, 503);
        });
      assert.equal(failure.prepared.length, 0);
      assert.equal(failure.rejected[0].code, code);
      assert.ok(repoBody.includes(failure.rejected[0].sourceMention));
      assert.doesNotMatch(JSON.stringify(failure), /private provider/);
      assert.equal(Number((await sql('SELECT count(*) AS count FROM data.runs')).rows[0].count), beforeFailure);
    }

    for (const [name, disable, restore] of [
      ["physical-disabled", `UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json,'{enabled}','false')`,
        `UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json,'{enabled}','true')`],
      ["physical-expired", `UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json,'{availableUntil}','"2000-01-01T00:00:00Z"')`,
        `UPDATE control.agent_registration_environments SET declaration_json=declaration_json-'availableUntil'`],
      ["space-disabled", `UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json,'{routing,enabled}','false')`,
        `UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json,'{routing,enabled}','true')`],
      ["physical-model-removed", `UPDATE control.agent_registration_environments SET declaration_json=declaration_json || '{"models":["other"],"modelAliases":{"other":"provider/other"}}'::jsonb`,
        `UPDATE control.agent_registration_environments SET declaration_json=declaration_json || '{"models":["model"],"modelAliases":{"model":"provider/model"}}'::jsonb`],
    ]) {
      await sql(disable);
      const failure = await launches.dispatchFromMessage({ commandId: name, actorUserId: "caller", channelId: "channel",
        sourceMessageId: "repository", body: repoBody }, async () => assert.fail("ineligible registration reached Jev"));
      assert.deepEqual(failure.prepared, []);
      assert.equal(failure.rejected[0].code, "registration_not_found");
      await sql(restore);
    }

    // A conversation that co-writes a page starts its Agent in the private managed directory at once:
    // no repository is read or checked out for it, unless the message names one.
    await sql(`INSERT INTO data.page_co_writing (space_id,page_id,conversation_id,started_by_user_id,started_at)
      VALUES ('space','page','channel','caller',now())`);
    const coWriteBody = "@codex write the page with me", coWriteHash = await digestCanonicalCloneCborV1(coWriteBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','co-write','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [coWriteHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: coWriteHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "capability", harness: "codex" } }] } }]);
    const coWrite = await launches.dispatchFromMessage({ commandId: "co-write", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "co-write", body: coWriteBody }, async ({ candidates, managedWorkspace, managedOnly }) => {
        assert.deepEqual([managedWorkspace, managedOnly], [true, true]);
        return { key: candidates[0].key, model: "model" };
      });
    assert.equal(coWrite.prepared.length, 1);
    const coWritePayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [coWrite.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(coWritePayload.remoteRepo, undefined, "nothing to check out");
    assert.match(coWritePayload.workspace.managedKey, /^registration-[a-f0-9]{48}$/);
    await sql(`UPDATE data.page_co_writing SET ended_at=now()`);

    // So does a comment on a passage: its Agent writes the page, and starts at once. Resolved, the discussion
    // no longer holds the conversation to the page.
    await sql(`INSERT INTO data.page_links VALUES ('space','channel','{"quote":"q"}',NULL)`);
    const commentBody = "@codex make this shorter", commentHash = await digestCanonicalCloneCborV1(commentBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','comment','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [commentHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: commentHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "capability", harness: "codex" } }] } }]);
    const comment = await launches.dispatchFromMessage({ commandId: "comment", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "comment", body: commentBody }, async ({ candidates, managedOnly }) => {
        assert.equal(managedOnly, true);
        return { key: candidates[0].key, model: "model" };
      });
    assert.equal(comment.prepared.length, 1);
    await sql(`UPDATE data.page_links SET resolved_at=now()`);

    // Reborn keeps the Instance id, ordinal and harness session; its successor
    // is a registration Run of the same tuple, created only after the
    // predecessor's confirmed stop.
    // A registered Instance is found for reborn by its registration's name.
    const { PostgresRuntimeRepository } = await import("../dist/runtime-control.js");
    const control = await readFile(new URL("../migrations/0011_expand_space_control_authority.sql", import.meta.url), "utf8");
    await sql(control.match(/CREATE TABLE control\.channel_space_directory \([\s\S]*?\n\);/u)[0]);
    await sql(`INSERT INTO control.postgres_shards VALUES ('test','active','test',now(),now());
      INSERT INTO control.space_placement VALUES ('space','test',1,'active',NULL,'test',now(),now());
      INSERT INTO control.channel_space_routes VALUES ('channel','space','test',1,1,'active',now())`);
    const rebornTarget = await new PostgresRuntimeRepository(database).getChannelAgentRebornTarget({ requestId: "reborn-target",
      channelId: "channel", agentName: "Codex", channelInstanceId: Number((await sql(`SELECT channel_instance_id FROM data.instances
        WHERE instance_id=$1`, [replay.instanceId])).rows[0].channel_instance_id), actorUserId: "caller" }).catch(error => error);
    assert.equal(rebornTarget.target?.instanceId, replay.instanceId, String(rebornTarget.message ?? ""));
    assert.equal(rebornTarget.target.agentName, "Codex");
    for (const launched of [pinnedLaunch, parameterLaunch]) {
      const pinnedTarget = await new PostgresRuntimeRepository(database).getChannelAgentRebornTarget({ requestId: "pinned-target",
        channelId: "channel", agentName: "Codex", actorUserId: "caller",
        channelInstanceId: Number((await sql(`SELECT channel_instance_id FROM data.instances WHERE instance_id=$1`,
          [launched.instanceId])).rows[0].channel_instance_id) });
      assert.equal(pinnedTarget.target.launchMachineId, "machine", "retain any-input and original message constraints");
    }
    // `/kill all` and `@agent:kill` read this list: a registered Instance has no
    // Profile, and must still be listed, addressed and stoppable as itself.
    const killTargets = await new PostgresRuntimeRepository(database).listChannelAgentKillTargets({
      requestId: "kill-targets", channelId: "channel", actorUserId: "caller" }).catch(error => error);
    const registeredTarget = killTargets.targets?.find(target => target.instanceId === replay.instanceId);
    assert.ok(registeredTarget, `registered Instance is a kill target: ${String(killTargets.message ?? JSON.stringify(killTargets))}`);
    assert.equal(registeredTarget.agentId, replay.instanceId);
    assert.equal(registeredTarget.runId, replay.runId);
    assert.equal(registeredTarget.mentionTarget, `Codex:${rebornTarget.target.channelInstanceId}`);
    assert.equal(registeredTarget.machineOwnerUserId, key.ownerUserId);
    assert.equal(registeredTarget.machineId, "machine");
    assert.equal(registeredTarget.hostId, "renamed-host");
    const reborn = new PostgresRegistrationRebornRepository(database, database, placement);
    // A managed launch has no registered Workspace row to look up on reborn.
    await sql(`UPDATE data.runs SET status='failed' WHERE run_id=$1`, [managed.runId]);
    const managedResumeInput = { commandId: "managed-reborn", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "managed-reborn-message", sourceInstanceId: managed.instanceId, prompt: "resume the page" };
    for (const [name, disable, restore, code] of [
      ["capability", `UPDATE data.machine_daemons SET capabilities_json=capabilities_json-'registration_managed_v1'`,
        `UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_managed_v1"]'::jsonb`,
        "registration_managed_route_unavailable"],
      ["offline", `UPDATE data.machine_daemons SET status='offline'`,
        `UPDATE data.machine_daemons SET status='online'`, "registration_daemon_offline"],
      ["revoked", `UPDATE data.space_agent_registration_access SET grant_state='revoked'`,
        `UPDATE data.space_agent_registration_access SET grant_state='active'`, "registration_revoked"],
      ["missing-key", `UPDATE data.runs SET metadata_json=metadata_json-'managedWorkspaceKey' WHERE run_id='run:space-input'`,
        `UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}',to_jsonb($1::text)) WHERE run_id='run:space-input'`,
        "registration_workspace_or_daemon_unavailable"],
      ["changed-key", `UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}','"another-directory"') WHERE run_id='run:space-input'`,
        `UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}',to_jsonb($1::text)) WHERE run_id='run:space-input'`,
        "reborn_source_changed"],
    ]) {
      await sql(disable);
      await assert.rejects(reborn.prepare({ ...managedResumeInput, commandId: `managed-${name}` }),
        error => error.code === code, `managed recovery must reject ${name}`);
      await sql(restore, name.endsWith("key") ? [inputPayload.workspace.managedKey] : []);
    }
    await sql(`UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}','"bad.key"'),
      workspace_canonical_cwd='.xmatrix-management/bad.key' WHERE run_id=$1`, [managed.runId]);
    await assert.rejects(reborn.prepare({ ...managedResumeInput, commandId: "managed-invalid-key" }),
      error => error.code === "reborn_source_changed", "reject a key the daemon cannot materialize before stopping");
    await sql(`UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}',to_jsonb($2::text)),
      workspace_canonical_cwd=$3 WHERE run_id=$1`, [managed.runId, inputPayload.workspace.managedKey, inputPayload.workspace.canonicalCwd]);
    const managedResume = await reborn.prepare(managedResumeInput);
    const resumedManaged = await reborn.advance({ intentId: managedResume.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(resumedManaged.state, "prepared");
    assert.equal(resumedManaged.instanceId, managed.instanceId);
    assert.equal(resumedManaged.spawnPayload.managementSpaceId, inputPayload.managementSpaceId);
    assert.equal(resumedManaged.spawnPayload.workspace.managedKey, inputPayload.workspace.managedKey);
    assert.equal(resumedManaged.spawnPayload.workspace.canonicalCwd, inputPayload.workspace.canonicalCwd);
    assert.equal(resumedManaged.spawnPayload.resumeSessionKey, inputPayload.resumeSessionKey);
    assert.equal(resumedManaged.spawnPayload.workspace.metadata.syntheticManagedWorkspace, true);
    assert.deepEqual(resumedManaged.spawnPayload.registration.resources.workspaces, []);
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.workspaces WHERE canonical_cwd=$1`,
      [inputPayload.workspace.canonicalCwd])).rows[0].count, 0, "reborn does not register the private managed directory");
    const before = (await sql(`SELECT instance_id,channel_instance_id FROM data.instances WHERE instance_id=$1`, [replay.instanceId])).rows[0];
    const prepared = await reborn.prepare({ commandId: "reborn", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "message", sourceInstanceId: replay.instanceId, prompt: "continue" });
    assert.equal(prepared.state, "waiting");
    assert.equal((await reborn.prepare({ commandId: "reborn", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "message", sourceInstanceId: replay.instanceId, prompt: "continue" })).reused, true);
    assert.equal((await reborn.advance({ intentId: prepared.intentId, actorUserId: "caller", channelId: "channel" })).state, "waiting",
      "the successor waits for the predecessor's confirmed stop");
    const intent = (await sql(`SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1`, [prepared.intentId])).rows[0];
    assert.equal(intent.stop_payload_json.agentId, replay.instanceId, "a registered predecessor is stopped as its Instance");
    const predecessor = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`, [replay.runId])).rows[0].metadata_json;
    await sql(`UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`, [replay.runId,
      { daemonStopEvidence: { schemaVersion: 1, kind: "stop_succeeded", runId: replay.runId, executionKey: predecessor.executionKey,
        machineId: "machine", hostId: "host", controlId: intent.stop_control_id, completedAt: new Date().toISOString() } }]);
    const advanced = await reborn.advance({ intentId: prepared.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(advanced.state, "prepared");
    const successor = (await sql(`SELECT * FROM data.runs WHERE run_id=$1`, [prepared.intentId])).rows[0];
    assert.equal(successor.metadata_json.resumeSessionKey, predecessor.resumeSessionKey);
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.run_agent_registrations WHERE run_id=$1`, [prepared.intentId])).rows[0].count, 1);
    const after = (await sql(`SELECT * FROM data.instances WHERE instance_id=$1`, [replay.instanceId])).rows[0];
    assert.equal(after.run_id, prepared.intentId);
    assert.equal(after.channel_instance_id, before.channel_instance_id);
    assert.deepEqual(advanced.spawnPayload.registration.key, key);
    assert.equal(advanced.spawnPayload.registration.instanceId, replay.instanceId);
    assert.equal(advanced.spawnPayload.identityId, replay.instanceId);
    assert.equal(advanced.spawnPayload.resume, true);
    assert.equal(advanced.spawnPayload.context.requestedModel, "provider/model");
    // The reborn answers its own message; the backlog from while it was stopped is not replayed to it.
    const head = (await sql(`SELECT MAX(timeline_sequence)::bigint AS sequence FROM data.messages
      WHERE space_id='space' AND channel_id='channel'`)).rows[0].sequence;
    const cursor = (await sql(`SELECT acknowledged_sequence FROM data.delivery_cursors
      WHERE space_id='space' AND subject_id=$1 AND channel_id='channel'`, [`agent:${replay.instanceId}`])).rows[0];
    assert.equal(String(cursor?.acknowledged_sequence), String(head));
    const cold = await launches.dispatchInput({ commandId: 'local-runtime-default', actorUserId: 'caller',
      channelId: 'channel', body: 'Continue in the registered directory' }, async ({ candidates }) => ({
        key: candidates[0].key, model: '', workspaceReference: 'workspace', useRuntimeDefaultModel: true }));
    await sql(`UPDATE data.runs SET status='failed' WHERE run_id=$1`, [cold.runId]);
    // While the machine's daemon is offline the refusal says so, rather than
    // suggesting a missing Workspace, and a later message can still wake it.
    await sql(`UPDATE data.machine_daemons SET status='offline'`);
    await assert.rejects(() => reborn.prepare({ commandId: 'default-reborn-offline', actorUserId: 'caller', channelId: 'channel',
      sourceMessageId: 'repository', sourceInstanceId: cold.instanceId, prompt: 'continue' }),
    error => error.code === 'registration_daemon_offline' && error.status === 409);
    // A daemon that dropped moments ago is restarting (a self-update): a summon
    // to its machine is prepared and waits for it, bounded from when it dropped.
    await sql(`UPDATE data.machine_daemons SET updated_at=now()-interval '30 seconds'`);
    const reconnecting = await launches.dispatchInput({ commandId: 'reconnecting-daemon', actorUserId: 'caller',
      channelId: 'channel', body: 'Continue in the registered directory' }, async ({ candidates }) => ({
        key: candidates[0].key, model: '', workspaceReference: 'workspace', useRuntimeDefaultModel: true }));
    const waiting = (await sql(`SELECT run.metadata_json->'machineReconnect' AS reconnect,launch.control_id
      FROM data.runs run JOIN data.agent_launches launch ON launch.run_id=run.run_id WHERE run.run_id=$1`,
    [reconnecting.runId])).rows[0];
    assert.equal(waiting.reconnect.controlId, waiting.control_id, "the first spawn is the one that waits");
    assert.ok(Math.abs(Date.parse(waiting.reconnect.waitUntil) - (Date.now() + 270_000)) < 15_000,
      "the wait ends five minutes after the daemon dropped");
    await sql(`UPDATE data.runs SET status='failed' WHERE run_id=$1`, [reconnecting.runId]);
    // Past the grace the machine is simply offline, and the summon is refused as that.
    await sql(`UPDATE data.machine_daemons SET updated_at=now()-interval '3 minutes'`);
    await assert.rejects(() => launches.dispatchInput({ commandId: 'offline-past-grace', actorUserId: 'caller',
      channelId: 'channel', body: 'Continue in the registered directory' }, async () => assert.fail('nothing to choose')),
    error => error.code === 'registration_daemon_offline' && error.status === 409);
    await sql(`UPDATE data.machine_daemons SET status='online'`);
    // What a quota retry chooses the resumed model from: the registration's
    // allowed models bounded by its environment, the Instance's own catalog
    // and its pool's reading.
    const observedAt = new Date().toISOString();
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1`, [cold.instanceId,
      { model: 'provider/model', modelsObservedAt: observedAt, models: [
        { model: 'provider/model', displayName: 'Model', isDefault: true, quotaScopes: ['Model'] },
        { model: 'provider/other', displayName: 'Other' }] }]);
    const factsOf = commandId => reborn.continuationModelFacts({ commandId, channelId: 'channel', sourceInstanceId: cold.instanceId });
    // What a `/model` statement to that Instance is decided against: the row's
    // own catalog and state, by the Instance's number in its Channel.
    const coldRow = (await sql(`SELECT instance.channel_instance_id,run.status FROM data.instances instance
      JOIN data.runs run ON run.run_id=instance.run_id WHERE instance.instance_id=$1`, [cold.instanceId])).rows[0];
    const switchTarget = await reborn.switchTargetFacts({ commandId: 'switch-target', channelId: 'channel',
      ordinal: Number(coldRow.channel_instance_id) });
    // This Instance started on its runtime's default model, so it is offered what its runtime reports, not a declared list.
    assert.deepEqual([switchTarget.instanceId, switchTarget.currentModel, switchTarget.declaredModels, switchTarget.reportedModels.length,
      switchTarget.modelCatalog.map(row => row.model)],
    [cold.instanceId, 'provider/model', undefined, 2, ['provider/model', 'provider/other']]);
    assert.equal(switchTarget.state, ['starting', 'running'].includes(coldRow.status) ? coldRow.status : 'stopped');
    // A repository-backed Instance is also told where else its work can go on:
    // another online Machine of the Space that runs its harness and has a
    // current reading of its own account. Machines carry their owners' names.
    assert.deepEqual([switchTarget.machineName, switchTarget.elsewhere], [undefined, undefined]);
    const clone = (table, change) => sql(`INSERT INTO ${table} SELECT (jsonb_populate_record(NULL::${table},
      to_jsonb(source)||$1::jsonb)).* FROM ${table} source WHERE source.machine_id='machine' AND source.harness='codex'`, [change]);
    await sql(`INSERT INTO control.machine_execution_capacity SELECT (jsonb_populate_record(NULL::control.machine_execution_capacity,
      to_jsonb(source)||'{"machine_id":"machine-2"}'::jsonb)).* FROM control.machine_execution_capacity source WHERE source.machine_id='machine'`);
    for (const table of ['data.agent_registrations', 'data.space_agent_registrations', 'data.space_agent_registration_access',
      'control.agent_registration_environments']) await clone(table, { machine_id: 'machine-2' });
    await sql(`INSERT INTO data.machine_daemons SELECT (jsonb_populate_record(NULL::data.machine_daemons,
      to_jsonb(source)||'{"machine_id":"machine-2","daemon_id":"daemon-2","host_id":"host-2","status":"online"}'::jsonb)).*
      FROM data.machine_daemons source WHERE source.machine_id='machine' LIMIT 1`);
    await sql(`INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ('owner','machine','build-box'),('owner','machine-2','spare-box')`);
    await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,
        expires_at,source,windows_json) VALUES ('owner','registration:machine-2:codex',60,statement_timestamp()-interval '1 second',
        statement_timestamp()+interval '5 minutes','provider','[{"usedPercent":40}]')`);
    await sql(`UPDATE control.agent_registration_environments SET declaration_json=declaration_json-'quotaPoolId' WHERE machine_id='machine-2'`);
    const elsewhere = async () => (await reborn.switchTargetFacts({ commandId: `switch-elsewhere-${Math.random()}`, channelId: 'channel',
      ordinal: Number(coldRow.channel_instance_id) }));
    // A directory never leaves its Machine: only a repository-backed Run is offered one.
    assert.deepEqual([(await elsewhere()).machineName, (await elsewhere()).elsewhere], ['build-box', undefined]);
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||'{"remoteRepo":"acme/app"}' WHERE run_id=$1`, [cold.runId]);
    assert.deepEqual((await elsewhere()).elsewhere.map(machine => [machine.machineName, machine.usage.quotaUsages.length]), [['spare-box', 1]]);
    // An offline Machine, or one without a current reading, is not offered.
    await sql(`UPDATE data.machine_daemons SET status='offline' WHERE daemon_id='daemon-2'`);
    assert.equal((await elsewhere()).elsewhere, undefined);
    await sql(`UPDATE data.runs SET metadata_json=metadata_json-'remoteRepo' WHERE run_id=$1`, [cold.runId]);
    await sql(`DELETE FROM control.registration_quota_observations WHERE quota_pool_id='registration:machine-2:codex'`);
    await sql(`DELETE FROM data.machine_daemons WHERE daemon_id='daemon-2'`);
    await sql(`DELETE FROM data.machines WHERE owner_user_id='owner' AND machine_id IN ('machine','machine-2')`);
    for (const table of ['control.agent_registration_environments', 'data.space_agent_registration_access',
      'data.space_agent_registrations', 'data.agent_registrations', 'control.machine_execution_capacity']) await sql(`DELETE FROM ${table} WHERE machine_id='machine-2'`);
    assert.equal(await reborn.switchTargetFacts({ commandId: 'switch-target-missing', channelId: 'channel', ordinal: 9_999 }), undefined);
    // A switch keeps the Instance's kind of model: one on the runtime default
    // of a registration that now declares models has nothing to switch to.
    assert.equal(await factsOf('continuation-facts-declared'), undefined);
    const declaredConfiguration = (await sql(`SELECT configuration_json FROM data.space_agent_registrations
      WHERE harness='codex'`)).rows[0].configuration_json;
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json-'model',
      '{routing,models}','[]') WHERE harness='codex'`);
    const facts = await factsOf('continuation-facts');
    assert.deepEqual([facts.models, facts.modelCatalog.map(row => [row.model, row.quotaScopes]), facts.supportsNativeModel],
      [[], [['provider/model', ['Model']], ['provider/other', undefined]], undefined]);
    // A model chosen for it while it rests is recorded on its Run, in the
    // runtime's own name for it, and is the model its next resume asks for.
    const rested = (await sql(`SELECT status,rest_state FROM data.instances WHERE instance_id=$1`, [cold.instanceId])).rows[0];
    const choose = model => reborn.chooseWakeModel({ commandId: `wake-model-${model}`, channelId: 'channel', instanceId: cold.instanceId, model });
    await sql(`UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1`, [cold.instanceId]);
    assert.deepEqual(await choose('unknown'), { offers: ['provider/model', 'provider/other'] });
    assert.deepEqual(await choose('Other'), { selected: 'provider/other' });
    assert.equal((await sql(`SELECT metadata_json->>'wakeRuntimeModel' AS model FROM data.runs WHERE run_id=$1`, [cold.runId])).rows[0].model,
      'provider/other');
    // The resume takes it as its model: here no daemon can switch to a catalog model yet, and it is refused as one is.
    await assert.rejects(() => reborn.prepare({ commandId: 'wake-model-reborn', actorUserId: 'caller', channelId: 'channel',
      sourceMessageId: 'repository', sourceInstanceId: cold.instanceId, prompt: 'continue' }),
    error => error.code === 'registration_workspace_or_daemon_unavailable');
    // One that no longer rests has no wake to record a model for.
    await sql(`UPDATE data.instances SET rest_state=NULL WHERE instance_id=$1`, [cold.instanceId]);
    await assert.rejects(() => choose('Other'), error => error.code === 'instance_not_resting');
    await sql(`UPDATE data.runs SET metadata_json=metadata_json-'wakeRuntimeModel' WHERE run_id=$1`, [cold.runId]);
    await sql(`UPDATE data.instances SET status=$2,rest_state=$3 WHERE instance_id=$1`, [cold.instanceId, rested.status, rested.rest_state]);
    // And the reverse: a declared-model Instance is offered no catalog model.
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||'{"useRuntimeDefaultModel":false,"requestedRuntimeModel":"provider/model"}'
      WHERE run_id=$1`, [cold.runId]);
    assert.equal(await factsOf('continuation-facts-native'), undefined);
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||'{"useRuntimeDefaultModel":true,"requestedRuntimeModel":null}'
      WHERE run_id=$1`, [cold.runId]);
    // A runtime-default Instance resumes on another catalog model only through
    // a daemon that switches to one.
    const switched = { commandId: 'default-reborn', actorUserId: 'caller', channelId: 'channel',
      sourceMessageId: 'repository', sourceInstanceId: cold.instanceId, prompt: 'continue', preferredRuntimeModel: 'provider/other' };
    await assert.rejects(() => reborn.prepare(switched), error => error.code === 'registration_workspace_or_daemon_unavailable');
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_native_model_v1"]'::jsonb`);
    assert.equal((await factsOf('continuation-facts-capable')).supportsNativeModel, true);
    const defaultReborn = await reborn.prepare(switched);
    const coldSuccessor = await reborn.advance({ intentId: defaultReborn.intentId, actorUserId: 'caller', channelId: 'channel' });
    assert.equal(coldSuccessor.state, 'prepared');
    assert.equal(Object.hasOwn(coldSuccessor.spawnPayload.context, 'requestedModel'), false);
    assert.equal(Object.hasOwn(coldSuccessor.spawnPayload.context, 'requestedEffort'), false);
    assert.equal(coldSuccessor.spawnPayload.context.preferredModel, 'provider/other');
    const switchedRun = async runId => (await sql(`SELECT metadata_json->>'preferredRuntimeModel' AS model,
      metadata_json->'originalRuntimeModel' AS original FROM data.runs WHERE run_id=$1`, [runId])).rows[0];
    assert.deepEqual(await switchedRun(defaultReborn.intentId), { model: 'provider/other', original: '' },
      "the switched Run keeps the model it was moved off (the runtime default)");
    // Its next resume goes back to that model only once a reading shows it has quota.
    const resumeAgain = async (requestId, scopedUsed) => {
      await sql(`UPDATE data.agent_reborn_intents SET state='spawned' WHERE source_instance_id=$1 AND state='prepared'`,
        [cold.instanceId]);
      await sql(`UPDATE data.runs SET status='failed' WHERE run_id=(SELECT run_id FROM data.instances WHERE instance_id=$1)`,
        [cold.instanceId]);
      const week = new Date(Date.now() + 4 * 86_400_000).toISOString();
      await sql(`DELETE FROM control.registration_quota_observations`);
      await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,
          expires_at,source,windows_json,scoped_windows_json,scoped_observed_at,scoped_expires_at)
        SELECT owner_user_id,COALESCE(NULLIF(btrim(declaration_json->>'quotaPoolId'),''),'registration:'||machine_id||':'||harness),45,statement_timestamp()-interval '1 second',
          statement_timestamp()+interval '10 minutes','provider',$1::jsonb,$2::jsonb,statement_timestamp()-interval '1 second',$3::timestamptz
        FROM control.agent_registration_environments WHERE harness='codex'`,
      [JSON.stringify([{ label: '1w', usedPercent: 55, resetAt: week }]),
        JSON.stringify([{ label: '1w', usedPercent: scopedUsed, resetAt: week, scope: 'Model' }]), week]);
      // Repeated clicks share a declaration. Only a retry of the same click reuses its intent.
      const request = { commandId: `resume-${requestId}`, actorUserId: 'caller', channelId: 'channel',
        sourceMessageId: 'message', sourceInstanceId: cold.instanceId, prompt: 'continue', declarationRequestId: requestId };
      const prepared = await reborn.prepare(request);
      assert.equal((await reborn.prepare(request)).intentId, prepared.intentId);
      const advanced = await reborn.advance({ intentId: prepared.intentId, actorUserId: 'caller', channelId: 'channel' });
      return { context: advanced.spawnPayload.context, run: await switchedRun(prepared.intentId) };
    };
    const stillOut = await resumeAgain('message', 100);
    assert.equal(stillOut.context.preferredModel, 'provider/other', "its own model is still used up: it stays switched");
    assert.deepEqual(stillOut.run, { model: 'provider/other', original: '' });
    const back = await resumeAgain('used-up', 10);
    assert.equal(Object.hasOwn(back.context, 'preferredModel'), false, "back on the runtime default");
    assert.deepEqual(back.run, { model: null, original: null });
    await sql(`DELETE FROM control.registration_quota_observations`);
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=$1::jsonb WHERE harness='codex'`,
      [JSON.stringify(declaredConfiguration)]);

    // Handoff moves an Instance's directory to another harness on the same
    // machine. Its successor is a new Instance, and the predecessor is fenced
    // in the same statement that stamps when it moved.
    const grokKey = { ...key, harness: "grok" };
    await sql(`INSERT INTO data.agent_registrations VALUES ('owner','machine','grok',1,now(),now());
      INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','grok','Grok',
        '{"workspaceReferences":["workspace"],"secretReferences":[],"model":"model","routing":{"schemaVersion":1,"enabled":true,"models":["model"],"description":"test","maxConcurrent":4}}',1,now(),now())`);
    await access.change({ key: grokKey, actorUserId: "owner", commandId: "grant-grok", expectedRevision: 1, state: "active", limits });
    const { spaceId: _grokSpace, ...grokPhysical } = grokKey;
    await new PostgresAgentEnvironmentRepository(database).change({ key: grokPhysical, actorUserId: "owner",
      commandId: "environment-grok", expectedVersion: 0, expectedMachineVersion: 1, machineMaxConcurrent: 4,
      environment: { schemaVersion: 1, enabled: true, models: ["model"], modelAliases: { model: "provider/model" },
        description: "", availability: "unattended", maxConcurrent: 4, capabilities: [],
        launch: { runtime: "/opt/grok/bin/grok", runtimeArgs: [] } } });
    const handoffSource = await launches.dispatchInput({ commandId: "handoff-source", actorUserId: "caller",
      channelId: "channel", body: "Work in the registered directory" }, async ({ candidates }) => ({
        key: candidates.find(candidate => candidate.key.harness === "codex").key, model: "model",
        workspaceReference: "workspace" }));
    await sql(`UPDATE data.runs SET status='running' WHERE run_id=$1`, [handoffSource.runId]);
    const handoff = await reborn.prepareHandoff({ commandId: "handoff", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "message", sourceInstanceId: handoffSource.instanceId, successorHarness: "grok", prompt: "continue" });
    assert.equal(handoff.state, "waiting");
    const handoffIntent = (await sql(`SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1`, [handoff.intentId])).rows[0];
    assert.equal(handoffIntent.stop_payload_json.preserveInstanceForReborn, true,
      "handoff stops execution while preserving the original Instance for reborn");
    const handoffPredecessor = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`, [handoffSource.runId])).rows[0].metadata_json;
    await sql(`UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`, [handoffSource.runId,
      { daemonStopEvidence: { schemaVersion: 1, kind: "stop_succeeded", runId: handoffSource.runId,
        executionKey: handoffPredecessor.executionKey, machineId: "machine", hostId: "host",
        controlId: handoffIntent.stop_control_id, completedAt: new Date().toISOString() } }]);
    const handedOff = await reborn.advance({ intentId: handoff.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(handedOff.state, "prepared");
    assert.notEqual(handedOff.instanceId, handoffSource.instanceId, "a handoff successor is a new Instance");
    const fencedSource = (await sql(`SELECT metadata_json,updated_at FROM data.runs WHERE run_id=$1`, [handoffSource.runId])).rows[0];
    assert.equal(fencedSource.metadata_json.instanceHandoff.successorInstanceId, handedOff.instanceId);
    assert.equal(fencedSource.updated_at.toISOString(), fencedSource.metadata_json.instanceHandoff.transferredAt);
    assert.equal((await sql(`SELECT harness FROM data.run_agent_registrations WHERE run_id=$1`, [handedOff.runId])).rows[0].harness, "grok");
    // The same message interpreted again (a replayed post, a usage limit
    // reported again) gets its own handoff back; another message is refused.
    const replayed = { commandId: "handoff-replay", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "message", sourceInstanceId: handoffSource.instanceId, prompt: "continue" };
    assert.deepEqual(await reborn.prepareHandoff({ ...replayed, successorHarness: "grok" }),
      { entityId: handedOff.instanceId, intentId: handoff.intentId, state: "prepared", reused: true });
    assert.deepEqual(await reborn.prepareAutoHandoff(replayed),
      { outcome: "handed_off", intentId: handoff.intentId, state: "prepared", refusals: [] });
    assert.equal((await reborn.prepareAutoHandoff({ ...replayed, sourceMessageId: "another" })).outcome,
      "source_transferred");
    const retained = (await sql(`SELECT * FROM data.instances WHERE instance_id=$1`, [handoffSource.instanceId])).rows[0];
    assert.equal(retained.rest_state, "stopped", "a successor's messages must not wake its predecessor");
    const retainedTarget = await new PostgresRuntimeRepository(database).getChannelAgentRebornTarget({
      requestId: "handoff-reborn-target", actorUserId: "caller", channelId: "channel",
      agentName: "Codex", channelInstanceId: Number(retained.channel_instance_id) });
    assert.equal(retainedTarget.target.instanceId, handoffSource.instanceId, "handoff does not erase the reborn target");
    await sql(`UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1`, [handoff.intentId]);
    await sql(`UPDATE data.runs SET status='running' WHERE run_id=$1`, [handedOff.runId]);
    await sql(`UPDATE data.instances SET status='online' WHERE instance_id=$1`, [handedOff.instanceId]);
    const returnInput = { commandId: "return-handoff", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "return-message", sourceInstanceId: handoffSource.instanceId, prompt: "resume my session" };
    const returning = await reborn.prepare(returnInput);
    assert.equal((await reborn.prepare(returnInput)).intentId, returning.intentId, "a return preparation replays exactly");
    const returned = await reborn.advance({ intentId: returning.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(returned.instanceId, handoffSource.instanceId);
    assert.equal(returned.spawnPayload.resumeSessionKey, handoffPredecessor.resumeSessionKey);
    assert.equal(returned.spawnPayload.resume, true);
    assert.equal(returned.spawnPayload.handoffTransfer, undefined, "a registered directory needs no pool binding change");
    const restoredInstance = (await sql(`SELECT * FROM data.instances WHERE instance_id=$1`, [handoffSource.instanceId])).rows[0];
    assert.equal(restoredInstance.channel_instance_id, retained.channel_instance_id);
    assert.equal(restoredInstance.run_id, returned.runId);
    const retiredHolder = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`, [handedOff.runId])).rows[0];
    assert.equal(retiredHolder.metadata_json.instanceHandoff, undefined, "reborn does not fence or stop the successor");
    assert.equal((await sql(`SELECT status FROM data.runs WHERE run_id=$1`, [handedOff.runId])).rows[0].status, "running");
    // Connector repositories and machine directories are alternative locations.
    // No repo is copied into registration configuration, owner grant or policy.
    let catalogEnabled = true;
    const catalog = { repositories: ['owner/shared'], descriptions: { 'owner/shared': 'Shared model inference gateway' } };
    let catalogReads = 0;
    const readRepositories = async actor => { catalogReads++; assert.equal(actor, 'caller'); return catalogEnabled ? catalog : undefined; };
    const connectorLaunches = new PostgresRegistrationLaunchRepository(database, database, placement, readRepositories);
    const connectorBody = '@codex repo:owner/shared';
    const connectorHash = await digestCanonicalCloneCborV1(connectorBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','connector-repository','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [connectorHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: connectorHash,
        selections: [{ start: 0, end: 6, text: '@codex', target: { kind: 'capability', harness: 'codex' } }] } }]);
    const beforeConfig = (await sql(`SELECT configuration_json FROM data.space_agent_registrations`)).rows;
    const beforeAccess = (await sql(`SELECT grant_limits,policy_limits,grant_revision,policy_revision FROM data.space_agent_registration_access`)).rows;
    const connectorInput = { commandId: 'connector-repository', actorUserId: 'caller', channelId: 'channel',
      sourceMessageId: 'connector-repository', body: connectorBody };
    const connected = await connectorLaunches.dispatchFromMessage(connectorInput, async ({ candidates }) => {
      assert.ok(candidates[0].workspaces.some(item => item.reference === 'workspace' && item.canonicalCwd === '/repo'));
      assert.ok(candidates[0].workspaces.some(item => item.reference === 'repo:owner/shared' && item.repo === 'owner/shared'));
      assert.ok(!candidates[0].workspaces.some(item => item.reference === 'repo:owner/project'), 'connector is the repo source');
      return { key: candidates[0].key, model: 'model', workspaceReference: 'repo:owner/shared' };
    });
    assert.equal(connected.prepared.length, 1);
    assert.equal(catalogReads, 0, 'a summon naming its repo reads no catalog');
    // Automatic selection must receive the project purpose, not a generic
    // authorization label, without changing any registration permissions.
    await connectorLaunches.readHarnessToStart({ actorUserId: 'caller', body: 'Fix inference routing' }, async ({ candidates }) => {
      assert.equal(candidates[0].workspaces.find(item => item.repo === 'owner/shared').description,
        'Shared model inference gateway');
      return { key: candidates[0].key, model: 'model', workspaceReference: 'repo:owner/shared' };
    });
    // A daemon that checks out repositories itself starts the work in its
    // managed directory, so the chooser is offered no repository: the GitHub
    // list is not read on the way to the choice.
    const readsBefore = catalogReads;
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["run_repo_checkout_v1"]'::jsonb`);
    await connectorLaunches.readHarnessToStart({ actorUserId: 'caller', body: 'Fix inference routing' }, async ({ candidates }) => {
      assert.ok(candidates.every(candidate => candidate.supportsRepoCheckout === true));
      assert.ok(!candidates[0].workspaces.some(item => item.repo), 'no repository is offered to a self-checkout Run');
      return { key: candidates[0].key, model: 'model' };
    });
    assert.equal(catalogReads, readsBefore, 'a self-checkout summon reads no repository catalog');
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json-'run_repo_checkout_v1'`);
    assert.deepEqual((await sql(`SELECT configuration_json FROM data.space_agent_registrations`)).rows, beforeConfig);
    assert.deepEqual((await sql(`SELECT grant_limits,policy_limits,grant_revision,policy_revision FROM data.space_agent_registration_access`)).rows, beforeAccess);
    const connectorRun = connected.prepared[0];
    assert.equal((await connectorLaunches.dispatchFromMessage(connectorInput, async () => assert.fail('replay'))).prepared[0].runId, connectorRun.runId);
    const { requireRunRegistrationAccess } = await import('../dist/agent-registration-run.js');
    const readAdmission = () => database.transaction({}, tx => requireRunRegistrationAccess(tx, { runId: connectorRun.runId,
      channelId: 'channel', phase: 'admission', error: (code, status) => new RegistrationAccessError(code, status) }));
    assert.deepEqual((await readAdmission()).resources.workspaces, ['repo:owner/shared']);
    // A repo-launched Instance reborns into the exact pool slot it ran in. The
    // daemon reported that slot on the predecessor's spawn; dropping it sent
    // the successor to a fresh worktree whose harness refused the session.
    const repoRunId = repository.prepared[0].runId;
    const repoInstanceId = (await sql(`SELECT instance_id FROM data.instances WHERE run_id=$1`, [repoRunId])).rows[0].instance_id;
    const repoPredecessor = (await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`, [repoRunId])).rows[0].metadata_json;
    const repoPool = { repoIdentity: "github.com/owner/project", repoKeyId: "b".repeat(64), slotId: "c".repeat(32) };
    const repoReborn = { commandId: "repo-reborn", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "repository", sourceInstanceId: repoInstanceId, prompt: "continue" };
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`,
      [repoRunId, { repoPool: { ...repoPool, slotId: "not-a-slot" } }]);
    await assert.rejects(() => reborn.prepare(repoReborn), error => error.code === "registration_reborn_repo_pool_invalid",
      "a malformed retained slot is refused, never dropped in favor of a new tree");
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`, [repoRunId, { repoPool }]);
    const repoPrepared = await reborn.prepare(repoReborn);
    assert.equal(repoPrepared.state, "waiting");
    const repoIntent = (await sql(`SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1`, [repoPrepared.intentId])).rows[0];
    assert.equal(repoIntent.stop_payload_json.worktreeDisposition, "retain", "the predecessor's slot is kept for its successor");
    for (const payload of [repoIntent.spawn_payload_json]) {
      assert.equal(payload.remoteRepo, "owner/project");
      assert.equal(payload.runWorktree, true);
      assert.equal(payload.resume, true);
      assert.equal(payload.resumeInstanceId, repoInstanceId);
      assert.equal(payload.resumeSessionKey, repoPredecessor.resumeSessionKey);
      assert.deepEqual({ repoIdentity: payload.repoIdentity, repoKeyId: payload.repoKeyId, slotId: payload.slotId }, repoPool);
    }
    await sql(`UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`, [repoRunId,
      { daemonStopEvidence: { schemaVersion: 1, kind: "stop_succeeded", runId: repoRunId, executionKey: repoPredecessor.executionKey,
        machineId: "machine", hostId: "host", controlId: repoIntent.stop_control_id, completedAt: new Date().toISOString() } }]);
    const repoAdvanced = await reborn.advance({ intentId: repoPrepared.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(repoAdvanced.state, "prepared");
    assert.deepEqual({ repoIdentity: repoAdvanced.spawnPayload.repoIdentity, repoKeyId: repoAdvanced.spawnPayload.repoKeyId,
      slotId: repoAdvanced.spawnPayload.slotId }, repoPool, "the dispatched spawn leases back the exact retained slot");
    assert.deepEqual(repoAdvanced.spawnPayload.registration.resources.workspaces, ["repo:owner/project"]);

    // A pooled source handed off by an older daemon can still resume beside
    // its successor, using only the exact durable same-directory holder.
    await sql(`UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1`, [repoPrepared.intentId]);
    await sql(`UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`,
      [repoAdvanced.runId, { repoPool }]);
    const pooledHandoff = await reborn.prepareHandoff({ commandId: "pooled-handoff", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "pooled-handoff-message", sourceInstanceId: repoInstanceId, successorHarness: "grok", prompt: "continue" });
    const pooledSuccessor = await reborn.advance({ intentId: pooledHandoff.intentId, actorUserId: "caller", channelId: "channel" });
    await sql(`UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1`, [pooledHandoff.intentId]);
    await sql(`UPDATE data.runs SET status='running',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`,
      [pooledSuccessor.runId, { repoPool }]);
    await sql(`UPDATE data.instances SET status='online' WHERE instance_id=$1`, [pooledSuccessor.instanceId]);
    await sql(`INSERT INTO data.agent_registrations SELECT owner_user_id,'other-machine',harness,version,created_at,updated_at
      FROM data.agent_registrations WHERE machine_id='machine' AND harness='grok';
      INSERT INTO data.space_agent_registrations SELECT space_id,owner_user_id,'other-machine',harness,display_name,
        configuration_json,version,created_at,updated_at FROM data.space_agent_registrations
        WHERE machine_id='machine' AND harness='grok'`);
    await sql(`UPDATE data.run_agent_registrations SET machine_id='other-machine' WHERE run_id=$1`, [pooledSuccessor.runId]);
    const withoutLegacyEvidence = await reborn.prepare({ commandId: "unrelated-holder", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "unrelated-holder-message", sourceInstanceId: repoInstanceId, prompt: "resume original" });
    const untrustedHolder = (await sql(`SELECT spawn_payload_json FROM data.agent_reborn_intents WHERE intent_id=$1`,
      [withoutLegacyEvidence.intentId])).rows[0].spawn_payload_json;
    assert.equal(untrustedHolder.handoffSourceInstanceId, undefined,
      "matching metadata cannot replace the successor's durable machine registration");
    await sql(`UPDATE data.agent_reborn_intents SET state='failed' WHERE intent_id=$1`, [withoutLegacyEvidence.intentId]);
    await sql(`UPDATE data.run_agent_registrations SET machine_id='machine' WHERE run_id=$1`, [pooledSuccessor.runId]);
    await sql(`DELETE FROM data.space_agent_registrations WHERE machine_id='other-machine';
      DELETE FROM data.agent_registrations WHERE machine_id='other-machine'`);
    const pooledResume = await reborn.prepare({ commandId: "pooled-handoff-resume", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "pooled-resume-message", sourceInstanceId: repoInstanceId, prompt: "resume original" });
    const pooledRestored = await reborn.advance({ intentId: pooledResume.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(pooledRestored.instanceId, repoInstanceId);
    assert.equal(pooledRestored.spawnPayload.resume, true);
    assert.equal(pooledRestored.spawnPayload.handoffTransfer, true);
    assert.equal(pooledRestored.spawnPayload.handoffSourceInstanceId, pooledSuccessor.instanceId);
    assert.equal(pooledRestored.spawnPayload.resumeSessionKey, repoPredecessor.resumeSessionKey);
    assert.equal(pooledRestored.spawnPayload.slotId, repoPool.slotId);

    // The connection changing or disconnecting does not touch a repo Run: no
    // authorization was pinned to it, and GitHub alone gates the clone.
    await sql(`UPDATE data.app_connector_connections SET version=2,status='disconnected'`);
    catalogEnabled = false;
    assert.deepEqual((await readAdmission()).resources.workspaces, ['repo:owner/shared']);
    const replayedAfterDisconnect = await connectorLaunches.dispatchFromMessage(connectorInput, async () => assert.fail("replay"));
    assert.equal(replayedAfterDisconnect.prepared[0].runId, connectorRun.runId);
    assert.equal(Object.hasOwn((await sql(`SELECT metadata_json FROM data.runs WHERE run_id=$1`, [connectorRun.runId]))
      .rows[0].metadata_json, 'connectorRepositoryAuthorization'), false, 'no connector authorization is stored');
    const localAfterDisconnect = await connectorLaunches.dispatchInput({ commandId: 'cwd-after-disconnect', actorUserId: 'caller',
      channelId: 'channel', body: 'Use existing local state' }, async ({ candidates }) => {
      assert.ok(candidates[0].workspaces.some(item => item.reference === 'workspace'));
      assert.ok(!candidates[0].workspaces.some(item => item.repo));
      return { key: candidates[0].key, model: 'model', workspaceReference: 'workspace' };
    });
    assert.ok(localAfterDisconnect.runId);

    // A resting Instance wakes for the next message in its Channel, resumed as
    // its owner through a `wake` continuation (docs/instance-sleep.md §3).
    const sleeper = localAfterDisconnect;
    const repoSleeper = connectorRun;
    // A Run launched while connector authorizations were stored still wakes.
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb WHERE run_id=$1`, [repoSleeper.runId,
      { connectorRepositoryAuthorization: { connectionId: 'space:github', connectionVersion: 1, repository: 'owner/shared' } }]);
    for (const target of [sleeper, repoSleeper]) {
      await sql(`UPDATE data.runs SET status='exited' WHERE run_id=$1`, [target.runId]);
      await sql(`UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1`, [target.instanceId]);
    }
    // While its provider account reads used up (a sibling just reported the
    // limit), waking it would fail the same way: it keeps resting.
    await sql(`INSERT INTO control.registration_quota_observations
        (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source)
      SELECT DISTINCT owner_user_id,COALESCE(NULLIF(btrim(declaration_json->>'quotaPoolId'),''),
          'registration:'||machine_id||':'||harness),0,statement_timestamp()-interval '1 second',
          statement_timestamp()+interval '1 hour','daemon'
        FROM control.agent_registration_environments
      ON CONFLICT (owner_user_id,quota_pool_id) DO UPDATE SET remaining=0,source='daemon',
        observed_at=EXCLUDED.observed_at,expires_at=EXCLUDED.expires_at,windows_json=NULL`);
    const afterLive = await reborn.wakeResting({ commandId: "wake-after-live", channelId: "channel",
      sourceMessageId: "doc-comment:thread:2", excludeInstanceIds: [sleeper.instanceId] });
    assert.deepEqual(afterLive.refused.map(item => item.instanceId), [repoSleeper.instanceId],
      "a peer that rested after accepting live work is excluded before wake admission");
    const usedUp = await reborn.wakeResting({ commandId: "wake-used-up", channelId: "channel", sourceMessageId: "used-up" });
    assert.deepEqual(usedUp.woken, [], "a used-up registration's resting Instances do not wake");
    assert.deepEqual(usedUp.refused.map(item => [item.code, item.permanent]),
      [["registration_quota_exhausted", false], ["registration_quota_exhausted", false]]);
    assert.ok(usedUp.refused.every(item => Number.isSafeInteger(item.channelInstanceId) && item.channelInstanceId > 0 && item.names?.includes("codex")),
      "refused wakes carry the Instance ordinal and names for targeted mention rejections");
    assert.equal((await sql(`SELECT count(*)::int AS count FROM data.instances WHERE instance_id=ANY($1)
      AND rest_state='sleeping'`, [[sleeper.instanceId, repoSleeper.instanceId]])).rows[0].count, 2, "they keep resting");
    // A disabled registration must not be masked by 0% quota: admission refuses
    // it with registration_disabled and retires the resting Instance to wake_failed.
    await sql(`UPDATE data.space_agent_registration_access SET policy_state='paused' WHERE harness='codex'`);
    const disabledWhileUsedUp = await reborn.wakeResting({ commandId: "wake-disabled-used-up", channelId: "channel",
      sourceMessageId: "disabled-used-up", targetInstanceId: sleeper.instanceId });
    assert.deepEqual(disabledWhileUsedUp.woken, []);
    assert.deepEqual(disabledWhileUsedUp.refused.map(item => [item.instanceId, item.code, item.permanent]),
      [[sleeper.instanceId, "registration_disabled", true]]);
    assert.deepEqual((await sql(`SELECT rest_state,rest_reason FROM data.instances WHERE instance_id=$1`, [sleeper.instanceId])).rows[0],
      { rest_state: "wake_failed", rest_reason: "registration_disabled" });
    await sql(`UPDATE data.space_agent_registration_access SET policy_state='enabled' WHERE harness='codex'`);
    await sql(`UPDATE data.instances SET rest_state='sleeping',rest_reason=NULL WHERE instance_id=$1`, [sleeper.instanceId]);
    // Unaddressed broadcast wakes also skip resting Instances whose harness is
    // signed out — either in the daemon's inventory or from the resting Run's
    // own `harness_signed_out` failure without a newer explicit sign-in action.
    await sql(`UPDATE control.registration_quota_observations SET remaining=50,windows_json=NULL,scoped_windows_json=NULL`);
    const signedOutAt = new Date(Date.now() - 5_000).toISOString();
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb,finished_at=$3::timestamptz WHERE run_id=$1`,
      [sleeper.runId, { invocationProgress: { operationFailure: { code: "harness_signed_out" } } }, signedOutAt]);
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_set(COALESCE(metadata_json,'{}'::jsonb),'{harnesses}',$1::jsonb)`,
      [JSON.stringify({ schemaVersion: 1, capturedAt: new Date().toISOString(),
        items: [{ id: "codex", installed: true, probeStatus: "ok", version: "1.0.0", login: "signed_in" }] })]);
    const broadcastSignedOutRun = await reborn.wakeResting({ commandId: "wake-broadcast-run-signed-out",
      channelId: "channel", sourceMessageId: "broadcast-run-signed-out" });
    assert.deepEqual(broadcastSignedOutRun.woken.map(item => item.instanceId), [repoSleeper.instanceId],
      "only the signed-out resting Run is skipped on a broadcast wake; a whole-inventory capture without item.observedAt does not override it");
    assert.deepEqual(broadcastSignedOutRun.refused.map(item => [item.instanceId, item.code, item.permanent]),
      [[sleeper.instanceId, "registration_harness_signed_out", false]]);
    // Reset repoSleeper back to sleeping after that wake test.
    await sql(`DELETE FROM data.agent_reborn_intents WHERE source_instance_id=$1`, [repoSleeper.instanceId]);
    // When the daemon inventory itself reports `login: "signed_out"`, every
    // resting Instance on that harness is skipped on broadcast wakes.
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_set(COALESCE(metadata_json,'{}'::jsonb),'{harnesses}',$1::jsonb)`,
      [JSON.stringify({ schemaVersion: 1, capturedAt: new Date().toISOString(),
        items: [{ id: "codex", installed: true, probeStatus: "ok", version: "1.0.0", login: "signed_out" }] })]);
    const broadcastInventorySignedOut = await reborn.wakeResting({ commandId: "wake-broadcast-inventory-signed-out",
      channelId: "channel", sourceMessageId: "broadcast-inventory-signed-out" });
    assert.deepEqual(broadcastInventorySignedOut.woken, [],
      "daemon inventory signed_out skips broadcast wakes for every resting Instance of that harness");
    assert.deepEqual(broadcastInventorySignedOut.refused.map(item => [item.code, item.permanent]),
      [["registration_harness_signed_out", false], ["registration_harness_signed_out", false]]);
    // An explicit targeted wake is never blocked beforehand (a person who just
    // signed in locally can address the Instance directly).
    const targetedWhileSignedOut = await reborn.wakeResting({ commandId: "wake-targeted-signed-out",
      channelId: "channel", sourceMessageId: "targeted-signed-out", targetInstanceId: sleeper.instanceId });
    assert.deepEqual(targetedWhileSignedOut.woken.map(item => item.instanceId), [sleeper.instanceId],
      "explicit targeted wake is not blocked beforehand by signed_out");
    await sql(`DELETE FROM data.agent_reborn_intents WHERE source_instance_id=$1`, [sleeper.instanceId]);
    // An explicit per-harness sign-in action (`item.observedAt >= signedOutAt`)
    // clears the Run's signed_out hold so broadcast wakes resume automatically.
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_set(COALESCE(metadata_json,'{}'::jsonb),'{harnesses}',$1::jsonb)`,
      [JSON.stringify({ schemaVersion: 1, capturedAt: new Date().toISOString(),
        items: [{ id: "codex", installed: true, probeStatus: "ok", version: "1.0.0", login: "signed_in", observedAt: new Date().toISOString() }] })]);
    const broadcastAfterSignIn = await reborn.wakeResting({ commandId: "wake-broadcast-after-sign-in",
      channelId: "channel", sourceMessageId: "broadcast-after-sign-in" });
    assert.equal(broadcastAfterSignIn.woken.length, 2,
      "explicit sign-in action with newer item.observedAt resumes broadcast wakes");
    await sql(`DELETE FROM data.agent_reborn_intents WHERE source_instance_id=ANY($1)`,
      [[sleeper.instanceId, repoSleeper.instanceId]]);
    await sql(`UPDATE data.runs SET metadata_json=metadata_json-'invocationProgress' WHERE run_id=$1`, [sleeper.runId]);
    // The model an Instance last ran decides it: its own scope used up keeps
    // it resting while the account has quota.
    const week = new Date(Date.now() + 4 * 86_400_000).toISOString();
    await sql(`UPDATE control.registration_quota_observations SET source='provider',remaining=45,
      windows_json=$1::jsonb,scoped_windows_json=$2::jsonb,scoped_observed_at=observed_at,scoped_expires_at=$3::timestamptz`,
    [JSON.stringify([{ label: "1w", usedPercent: 55, resetAt: week }]),
      JSON.stringify([{ label: "1w", usedPercent: 100, resetAt: week, scope: "Fable" }]), week]);
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1`, [sleeper.instanceId,
      { model: "provider/model", modelsObservedAt: new Date().toISOString(),
        models: [{ model: "provider/model", displayName: "Fable 5.2", quotaScopes: ["Fable"] }] }]);
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-model-used-up", channelId: "channel",
      sourceMessageId: "model-used-up", targetInstanceId: sleeper.instanceId })).refused.map(item => item.code),
    ["registration_quota_exhausted"]);
    // A model a person chose for its wake that has read as used up since is
    // not what strands it: it wakes on the model it last ran, the choice is
    // dropped and named with the statement that made it. An effort chosen
    // for the wake goes with the resume.
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1`, [sleeper.instanceId,
      { model: "provider/other", modelsObservedAt: new Date().toISOString(),
        models: [{ model: "provider/model", displayName: "Fable 5.2", quotaScopes: ["Fable"] }, { model: "provider/other" }] }]);
    await sql(`UPDATE data.runs SET metadata_json=metadata_json||'{"wakeRuntimeModel":"provider/model","wakeRuntimeModelSource":"statement"}'
      WHERE run_id=$1`, [sleeper.runId]);
    assert.deepEqual(await reborn.chooseWakeEffort({ commandId: "wake-effort", channelId: "channel", instanceId: sleeper.instanceId,
      effort: "high" }), { selected: "high" });
    const sleeperRow = (await sql(`SELECT channel_instance_id FROM data.instances WHERE instance_id=$1`, [sleeper.instanceId])).rows[0];
    const sleeperSwitchTarget = await reborn.switchTargetFacts({ commandId: "wake-switch-target", channelId: "channel",
      ordinal: Number(sleeperRow.channel_instance_id) });
    assert.deepEqual([sleeperSwitchTarget?.declaredModels, sleeperSwitchTarget?.currentEffort, sleeperSwitchTarget?.takesWakeEffort],
      [["model"], "high", true]);
    // HUB-G0: hold the completed wake open while a second connection takes
    // the exact Channel lock a trace needs. Lifecycle changes must still wait.
    let probed = false;
    const observed = new PostgresRegistrationRebornRepository({ ...database,
      transaction: (context, body) => database.transaction(context, async tx => {
        const value = await body(tx);
        if (context.operation === "registration.wake.prepare") {
          const channel = "SELECT 1 FROM data.channels WHERE channel_id='channel'";
          await sql(channel + " FOR SHARE NOWAIT");
          await assert.rejects(sql(channel + " FOR UPDATE NOWAIT"), { code: "55P03" });
          probed = true;
        }
        return value;
      }),
    }, database, placement);
    const targeted = await observed.wakeResting({ commandId: "wake-message", channelId: "channel", sourceMessageId: "message",
      targetInstanceId: sleeper.instanceId, prompt: "what was the codeword?" });
    assert.equal(probed, true, "the wake shared the Channel row with the activity trace");
    assert.deepEqual(targeted.dropped.map(item => [item.instanceId, item.model, item.sourceMessageId, Date.parse(item.resetsAt) > Date.now()]),
      [[sleeper.instanceId, "provider/model", "statement", true]]);
    assert.equal((await sql(`SELECT metadata_json ? 'wakeRuntimeModel' AS kept FROM data.runs WHERE run_id=$1`, [sleeper.runId])).rows[0].kept, false);
    await sql(`DELETE FROM control.registration_quota_observations`);
    assert.deepEqual(targeted.woken.map(item => item.instanceId), [sleeper.instanceId],
      "a Connector receipt wakes its caller without waking a sleeping peer");
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-replay", channelId: "channel", sourceMessageId: "message",
      targetInstanceId: sleeper.instanceId })).woken, [], "receipt replay creates no duplicate wake");
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-wrong-channel", channelId: "another-channel",
      sourceMessageId: "message", targetInstanceId: repoSleeper.instanceId })).woken, [], "a target cannot cross Channels");
    // The owner's own message: a source the woken Run's first turn can name.
    await sql(`INSERT INTO data.messages VALUES ('space','channel','event','user','owner',$1,1,1,42,NULL,NULL,NULL,NULL)`,
      [await digestCanonicalCloneCborV1("event")]);
    const broadcast = await reborn.wakeResting({ commandId: "wake-event", channelId: "channel", sourceMessageId: "event" });
    const woke = { woken: [...targeted.woken, ...broadcast.woken], refused: [...targeted.refused, ...broadcast.refused] };
    assert.deepEqual(woke.woken.map(item => item.instanceId).sort(), [sleeper.instanceId, repoSleeper.instanceId].sort());
    assert.deepEqual(woke.refused, [], "a repo Instance wakes whatever its Space's GitHub connection state");
    const repoWake = (await sql(`SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1`,
      [woke.woken.find(item => item.instanceId === repoSleeper.instanceId).intentId])).rows[0];
    assert.equal(repoWake.spawn_payload_json.remoteRepo, 'owner/shared');
    assert.deepEqual([repoWake.spawn_payload_json.sourceMessageId, repoWake.spawn_payload_json.context?.initialMessageSource?.messageId,
      repoWake.spawn_payload_json.context?.initialMessageSource?.sequence], ["event", "event", 42],
      "a wake carries its message as the first turn's source, as a fresh launch does");
    assert.equal(Object.hasOwn(repoWake.run_input_json.metadata, 'connectorRepositoryAuthorization'), false);
    const wakeIntent = (await sql(`SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1`,
      [woke.woken.find(item => item.instanceId === sleeper.instanceId).intentId])).rows[0];
    await assert.rejects(new PostgresRuntimeRepository(database).stopRestingInstances({ requestId: "handoff-pending-wake",
      channelId: "channel", actorUserId: "caller", handoffSource: { instanceId: sleeper.instanceId, runId: sleeper.runId } }),
      error => error.code === "reborn_pending", "a pending wake must refuse the cross-machine handoff");
    assert.equal(wakeIntent.actor_user_id, "owner", "a wake acts as the Instance's owner, whoever posted");
    assert.equal(wakeIntent.stop_required, false, "a resting predecessor has no process to stop");
    assert.equal(wakeIntent.kind, "wake", "a wake is recorded as a wake, not a reborn");
    assert.equal(wakeIntent.run_input_json.invocationSource, undefined, "a wake answers no message");
    // An Instance that never acknowledged a delivery has a catch-up floor of 0,
    // which replays nothing: the waking message must be its first prompt.
    assert.equal(wakeIntent.spawn_payload_json.prompt, "what was the codeword?");
    assert.equal(wakeIntent.spawn_payload_json.context.requestedEffort, "high", "the effort chosen while it rested starts with it");
    assert.equal(wakeIntent.spawn_payload_json.context.initialMessageSource, undefined,
      "another member's message is not a source the owner's wake can name");
    assert.equal(Object.hasOwn(wakeIntent.run_input_json.metadata, "wakeRuntimeEffort"), false, "and is not chosen again for the wake after");
    assert.equal(wakeIntent.spawn_payload_json.sourceMessageId, "message",
      "a catch-up copy of the waking message is dropped as the summon echo");
    assert.equal(wakeIntent.run_input_json.metadata.sourceMessageId, "message");
    assert.equal(wakeIntent.spawn_payload_json.resume, true);
    // A second message finds the sleeper already waking and wakes nobody.
    const again = await reborn.wakeResting({ commandId: "wake-again", channelId: "channel", sourceMessageId: "repository" });
    assert.deepEqual(again, { woken: [], refused: [] });
    // The same quiet source stays in place across multiple sleep cycles. A
    // pending-intent replay alone cannot detect reuse of an old successor Run.
    const sourceMessageId = "app:xmatrix:source:space-flows:channel";
    await sql(`INSERT INTO data.messages VALUES ('space','channel',$1,'system','xmatrix',$2,2,2,31,NULL,now(),NULL,NULL)`,
      [sourceMessageId, await digestCanonicalCloneCborV1("first edit")]);
    const sleepAgain = async intentId => {
      const resumed = await reborn.advance({ intentId, actorUserId: "owner", channelId: "channel" });
      assert.equal(resumed.state, "prepared");
      await sql(`UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1`, [intentId]);
      await sql(`UPDATE data.runs SET status='exited' WHERE run_id=$1`, [intentId]);
      await sql(`UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE run_id=$1`, [intentId]);
      return resumed.spawnPayload;
    };
    await sleepAgain(repoWake.intent_id);
    const pushEdit = (sourceEntityVersion, commandId) => reborn.wakeResting({
      commandId, channelId: "channel", sourceMessageId, sourceEntityVersion, prompt: "edit " + sourceEntityVersion,
    });
    const firstPush = await pushEdit(2, "push");
    assert.deepEqual(firstPush.woken.map(item => item.instanceId), [repoSleeper.instanceId]);
    const firstSpawn = await sleepAgain(firstPush.woken[0].intentId);
    assert.equal(firstSpawn.sourceMessageId, sourceMessageId);
    assert.deepEqual(await pushEdit(2, "new-delivery-id"), { woken: [], refused: [] },
      "same version cannot wake a second time after sleep");
    await sql(`UPDATE data.messages SET entity_version=3,invocation_input_version=3,body_hash=$2 WHERE message_id=$1`,
      [sourceMessageId, await digestCanonicalCloneCborV1("second edit")]);
    const nextPush = await pushEdit(3, "push");
    assert.deepEqual(nextPush.refused, [], "a new version cannot conflict with an earlier wake");
    assert.deepEqual(nextPush.woken.map(item => item.instanceId), [repoSleeper.instanceId]);
    assert.notEqual(nextPush.woken[0].intentId, firstPush.woken[0].intentId);
    assert.deepEqual((await pushEdit(4, "during-startup")).woken, [], "only one pending wake per Instance");
    const secondSpawn = await sleepAgain(nextPush.woken[0].intentId);
    assert.equal(secondSpawn.prompt, "edit 3");
    assert.notEqual(secondSpawn.executionKey, firstSpawn.executionKey);
    assert.equal(secondSpawn.resumeSessionKey, firstSpawn.resumeSessionKey);
    assert.deepEqual(await pushEdit(2, "obsolete"), { woken: [], refused: [] }, "an older delivery remains a no-op");
    await sql(`UPDATE data.instances SET rest_state='stopped' WHERE instance_id=$1`, [repoSleeper.instanceId]);
    // Stopping a resting Instance only ends its rest.
    await sql(`UPDATE data.agent_reborn_intents SET state='failed' WHERE intent_id=$1`, [wakeIntent.intent_id]);
    const stoppedRest = await new PostgresRuntimeRepository(database).stopRestingInstances({ requestId: "rest-stop",
      channelId: "channel", actorUserId: "caller", mention: `CODEX:${(await sql(`SELECT channel_instance_id FROM data.instances
        WHERE instance_id=$1`, [sleeper.instanceId])).rows[0].channel_instance_id}` }).catch(error => error);
    assert.deepEqual(stoppedRest.stopped?.map(item => item.instanceId), [sleeper.instanceId],
      String(stoppedRest.message ?? JSON.stringify(stoppedRest)));
    assert.equal((await sql(`SELECT rest_state FROM data.instances WHERE instance_id=$1`, [sleeper.instanceId])).rows[0]
      .rest_state, "stopped");
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-stopped", channelId: "channel",
      sourceMessageId: "connector-repository" })).woken, [], "a stopped Instance does not wake");


    // New users have no registered directories or model overrides. Ordinary
    // mentions must still admit a private cwd, as schedules already do.
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=
      jsonb_set(jsonb_set(configuration_json-'model','{workspaceReferences}','[]'),'{routing,models}','[]')
      WHERE harness='codex';
      UPDATE data.space_agent_registration_access SET grant_limits=grant_limits||'{"workspaces":[],"models":[]}'::jsonb,
        policy_limits=policy_limits||'{"workspaces":[],"models":[]}'::jsonb WHERE harness='codex';
      UPDATE data.machine_daemons SET capabilities_json='["registration_launch_v3","registration_optional_model_v1"]'`);
    const managedMessage = async (id, mention, target, condition = '') => {
      const body = `${mention}${condition} QA first conversation`, hash = await digestCanonicalCloneCborV1(body);
      await sql(`INSERT INTO data.messages VALUES ('space','channel',$1,'user','caller',$2,1,1,1,$3,NULL,NULL,NULL)`,
        [id, hash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: hash,
          selections: [{ start: 0, end: mention.length, text: mention, target }] } }]);
      return { commandId: id, actorUserId: 'caller', channelId: 'channel', sourceMessageId: id, body };
    };
    const target = { kind: 'registration', key };
    const incapable = await launches.dispatchFromMessage(await managedMessage('managed-incapable', '@codex', target),
      async () => assert.fail('a daemon without managed-cwd support must not be offered'));
    assert.equal(incapable.prepared.length, 0);
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_managed_v1"]'::jsonb`);
    const managedLaunches = [];
    for (const [id, mention, target] of [
      ['managed-registration', '@codex', { kind: 'registration', key }],
      ['managed-capability', '@codex', { kind: 'capability', harness: 'codex' }],
      ['managed-auto', '@auto', { kind: 'auto' }],
    ]) {
      const request = await managedMessage(id, mention, target);
      const result = await launches.dispatchFromMessage(request, async ({ candidates, managedWorkspace }) => {
        assert.equal(managedWorkspace, true);
        const candidate = candidates.find(candidate => candidate.key.harness === 'codex');
        assert.ok(candidate, 'an enabled new-user Agent remains a candidate without registered directories');
        assert.deepEqual(candidate.workspaceReferences, []);
        return { key: candidate.key, model: '', useRuntimeDefaultModel: true };
      });
      assert.deepEqual(result.rejected, []);
      assert.equal(result.prepared.length, 1);
      const launch = result.prepared[0];
      managedLaunches.push(launch);
      const payload = (await sql('SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1', [launch.launchId]))
        .rows[0].spawn_payload_json;
      assert.deepEqual(payload.registration.resources.workspaces, []);
      assert.equal(payload.managementSpaceId, payload.workspace.managedKey);
      assert.match(payload.workspace.canonicalCwd, /^\.xmatrix-management\/registration-[a-f0-9]{48}$/);
      assert.equal(payload.workspace.metadata.syntheticManagedWorkspace, true);
      assert.equal(payload.sourceMessageId, id);
      const replay = await launches.dispatchFromMessage(request, async () => assert.fail('replay must not choose a second cwd'));
      assert.equal(replay.prepared[0].runId, launch.runId);
    }
    // With no declared models, a summon may start the runtime on a model from
    // its own fresh catalog: on the runtime-default authority, through a daemon
    // that applies it, and only as the model the author wrote.
    await sql(`UPDATE data.instances SET presentation_json=jsonb_build_object('models',$2::jsonb,'modelsObservedAt',$3::text)
      WHERE instance_id=$1`, [managedLaunches[0].instanceId, JSON.stringify([
      { id: 'default', model: 'codex-large', displayName: 'Default', isDefault: true },
      { id: 'sonnet', model: 'codex-sonnet', displayName: 'Sonnet' }]), new Date().toISOString()]);
    const prefer = (model, check = () => {}) => async ({ candidates }) => {
      const candidate = candidates.find(candidate => candidate.key.harness === 'codex');
      check(candidate);
      return { key: candidate.key, model: '', useRuntimeDefaultModel: true, preferredModel: model };
    };
    const unapplied = await launches.dispatchFromMessage(await managedMessage('native-incapable', '@codex', target, ' model:sonnet'),
      prefer('codex-sonnet', candidate => assert.equal(candidate.supportsNativeModel, undefined)));
    assert.deepEqual(unapplied.rejected.map(item => item.code), ['registration_selection_invalid'],
      'a daemon that cannot apply a native model is never asked to');
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_native_model_v1"]'::jsonb`);
    const native = await launches.dispatchFromMessage(await managedMessage('native-model', '@codex', target, ' model:Sonnet'),
      prefer('codex-sonnet', candidate => {
        assert.equal(candidate.supportsNativeModel, true);
        assert.deepEqual(candidate.modelCatalog.map(option => option.model), ['codex-large', 'codex-sonnet']);
      }));
    assert.deepEqual(native.rejected, []);
    const nativeRun = (await sql(`SELECT l.spawn_payload_json,r.metadata_json FROM data.agent_launches l
      JOIN data.runs r ON r.run_id=l.run_id WHERE l.launch_id=$1`, [native.prepared[0].launchId])).rows[0];
    const { preferredModel, requestedModel } = nativeRun.spawn_payload_json.context;
    assert.deepEqual({ preferredModel, requestedModel }, { preferredModel: 'codex-sonnet', requestedModel: undefined });
    assert.deepEqual(nativeRun.spawn_payload_json.registration.resources.models, [], 'no model resource is admitted');
    assert.equal(nativeRun.metadata_json.useRuntimeDefaultModel, true);
    assert.equal(nativeRun.metadata_json.preferredRuntimeModel, 'codex-sonnet');
    // 2026-11-16: a Space's model on a machine whose owner declared none runs
    // from the runtime's catalog, on the runtime-default authority, instead of
    // leaving the Agent with nothing to run.
    const [heldConfiguration] = (await sql(`SELECT configuration_json FROM data.space_agent_registrations
      WHERE harness='codex'`)).rows;
    const [heldAccess] = (await sql(`SELECT grant_limits,policy_limits FROM data.space_agent_registration_access
      WHERE harness='codex'`)).rows;
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=configuration_json||'{"model":"codex-sonnet"}'
      WHERE harness='codex'`);
    await sql(`UPDATE data.space_agent_registration_access SET grant_limits=jsonb_set(grant_limits,'{models}','["codex-sonnet"]'),
      policy_limits=jsonb_set(policy_limits,'{models}','["codex-sonnet"]') WHERE harness='codex'`);
    const heldDeclarations = (await sql(`SELECT machine_id,declaration_json FROM control.agent_registration_environments
      WHERE harness='codex'`)).rows;
    await sql(`UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json-'modelAliases','{models}','[]')
      WHERE harness='codex'`);
    const spaceModel = await launches.dispatchFromMessage(await managedMessage('space-catalog-model', '@codex', target, ''),
      prefer('codex-sonnet', candidate => assert.deepEqual([candidate.models, candidate.catalogModels], [[], ['codex-sonnet']])));
    assert.deepEqual(spaceModel.rejected, []);
    const spaceModelRun = (await sql(`SELECT l.spawn_payload_json FROM data.agent_launches l WHERE l.launch_id=$1`,
      [spaceModel.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(spaceModelRun.context.preferredModel, 'codex-sonnet');
    assert.equal(spaceModelRun.context.requestedModel, undefined);
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=$1::jsonb WHERE harness='codex'`,
      [JSON.stringify(heldConfiguration.configuration_json)]);
    await sql(`UPDATE data.space_agent_registration_access SET grant_limits=$1::jsonb,policy_limits=$2::jsonb WHERE harness='codex'`,
      [JSON.stringify(heldAccess.grant_limits), JSON.stringify(heldAccess.policy_limits)]);
    for (const row of heldDeclarations) await sql(`UPDATE control.agent_registration_environments SET declaration_json=$2::jsonb
      WHERE harness='codex' AND machine_id=$1`, [row.machine_id, JSON.stringify(row.declaration_json)]);
    for (const [id, condition, model] of [['native-unlisted', '', 'codex-unlisted'], ['native-other-name', ' model:opus', 'codex-sonnet']]) {
      const refused = await launches.dispatchFromMessage(await managedMessage(id, '@codex', target, condition), prefer(model));
      assert.equal(refused.prepared.length, 0, id);
      assert.equal(refused.rejected.length, 1, id);
    }
    for (const [id, condition] of [['managed-explicit-pwd', ' pwd:"/not-authorized"'], ['managed-explicit-repo', ' repo:other/private']]) {
      const refusal = await launches.dispatchFromMessage(await managedMessage(id, '@codex', target, condition),
        async () => assert.fail('an explicit unauthorized target must not fall back to a private cwd'));
      assert.equal(refusal.prepared.length, 0);
      assert.equal(refusal.rejected.length, 1);
    }

    // Unnamed @auto tracks signed-out / uninstalled / billing-refusal state and recovers
    // when signed in or on a direct successful reply, while named summons still pass.
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_build_object('harnesses', jsonb_build_object(
      'schemaVersion', 1, 'capturedAt', to_char(statement_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'items', jsonb_build_array(jsonb_build_object('id', 'codex', 'installed', true, 'probeStatus', 'ok', 'version', '1.0.0', 'login', 'signed_out'))))`);
    const signedOutCandidates = (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered;
    assert.equal(signedOutCandidates.find(c => c.key.harness === 'codex')?.signedOut, true);
    let sawAutoFlag;
    await launches.dispatchFromMessage(await managedMessage('auto-signed-out-flag', '@auto', { kind: 'auto' }),
      async ({ candidates, automaticHarness }) => {
        sawAutoFlag = automaticHarness;
        const c = candidates.find(candidate => candidate.key.harness === 'codex');
        return { key: c.key, model: '', useRuntimeDefaultModel: true };
      });
    assert.equal(sawAutoFlag, true);
    // Recover via newer signed_in inventory.
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_build_object('harnesses', jsonb_build_object(
      'schemaVersion', 1, 'capturedAt', to_char((statement_timestamp()+interval '10 seconds') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'items', jsonb_build_array(jsonb_build_object('id', 'codex', 'installed', true, 'probeStatus', 'ok', 'version', '1.0.0', 'login', 'signed_in'))))`);
    const recoveredCandidates = (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered;
    assert.equal(recoveredCandidates.find(c => c.key.harness === 'codex')?.signedOut, undefined);
    // Account billing refusal persists past 1h and clears via clearRegistrationAccountHold.
    await reborn.holdUsageLimit({ commandId: 'billing-hold-1', actorUserId: key.ownerUserId, channelId: 'channel',
      sourceInstanceId: managedLaunches[0].instanceId, billingRefusal: true });
    const billingHeld = (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered
      .find(c => c.key.harness === 'codex');
    assert.equal(billingHeld?.accountBillingRefusal, true);
    const cleared = await clearRegistrationAccountHold(database, { requestId: 'clear-hold-1',
      ownerUserId: key.ownerUserId, machineId: key.machineId, harness: 'codex' });
    assert.equal(cleared, true);
    const billingCleared = (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered
      .find(c => c.key.harness === 'codex');
    assert.equal(billingCleared?.accountBillingRefusal, undefined);
    // Also verify turnSignedOutAt on data.runs marks signedOut for unnamed @auto and recovers on reply/clear.
    await sql(`UPDATE data.runs SET metadata_json=COALESCE(metadata_json,'{}'::jsonb)||jsonb_build_object('turnSignedOutAt',$2::text) WHERE run_id=$1`,
      [managedLaunches[0].runId, new Date(Date.now() + 20_000).toISOString()]);
    const turnSignedOutCandidate = (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered
      .find(c => c.key.harness === 'codex');
    assert.equal(turnSignedOutCandidate?.signedOut, true);
    await sql(`UPDATE data.runs SET metadata_json=metadata_json-'turnSignedOutAt' WHERE run_id=$1`, [managedLaunches[0].runId]);
    await sql(`UPDATE data.machine_daemons SET metadata_json=metadata_json-'harnesses'`);

    // 2026-10-24: a message could not wake an interrupted Instance because its
    // machine was offline, and nobody saw why. The refusal stays a rest, with
    // the reason its Channel shows, for the machine's reconnect to wake.
    const away = managedLaunches[0];
    await sql(`UPDATE data.runs SET status='exited' WHERE run_id=$1`, [away.runId]);
    await sql(`UPDATE data.instances SET status='offline',rest_state='interrupted',rest_reason=NULL WHERE instance_id=$1`,
      [away.instanceId]);
    await sql(`UPDATE data.machine_daemons SET status='offline'`);
    const offline = await reborn.wakeResting({ commandId: "wake-offline", channelId: "channel",
      sourceMessageId: "offline-message", targetInstanceId: away.instanceId, prompt: "hello" });
    assert.deepEqual(offline.woken, []);
    assert.equal(offline.refused.length, 1);
    assert.deepEqual(
      { instanceId: offline.refused[0].instanceId, code: offline.refused[0].code,
        permanent: offline.refused[0].permanent, offline: offline.refused[0].offline },
      { instanceId: away.instanceId, code: "registration_daemon_offline", permanent: false,
        offline: [{ machineId: "machine" }] },
    );
    assert.ok(Number.isSafeInteger(offline.refused[0].channelInstanceId) && offline.refused[0].channelInstanceId > 0);
    assert.ok(offline.refused[0].names?.includes("codex"));
    assert.deepEqual((await sql(`SELECT rest_state,rest_reason FROM data.instances WHERE instance_id=$1`, [away.instanceId]))
      .rows[0], { rest_state: "interrupted", rest_reason: "machine_offline" });
    // 2026-12-01: the refused message is what the reconnect wakes it with,
    // even when xMatrix wrote it (a Norn request) and no person spoke since.
    assert.equal((await sql(`SELECT metadata_json->>'wakeAwaitingMessageId' AS awaiting FROM data.runs WHERE run_id=$1`,
      [away.runId])).rows[0].awaiting, "offline-message");
    const awaiting = Object.values((await readChannelInstances(presenceReader, "space", ["channel"])).memberPresence.get("channel") ?? {})
      .flatMap((member) => member.instances ?? []).find(instance => instance.id === away.instanceId);
    assert.deepEqual({ rest: awaiting.rest, offlineReason: awaiting.offlineReason },
      { rest: "interrupted", offlineReason: "machine_offline" });

    // 2026-12-03: editing an existing Channel block (v2+, edited_at IS NOT NULL)
    // to add new summons must commit cleanly for both the original author and a
    // collaborative editor, deduplicate earlier occurrences across repeated edits,
    // and still fail closed if a newer edit lands mid-flight.
    await sql(`UPDATE data.machine_daemons SET status='online';
      UPDATE data.runs SET status='completed';
      UPDATE data.registration_execution_allocations SET state='released',released_at=COALESCE(released_at,now()),release_reason=COALESCE(release_reason,'process_terminal') WHERE state<>'released'`);
    const chooseEdited = async ({ candidates }) => ({
      key: candidates.find(c => c.key.harness === "codex").key,
      model: "",
      useRuntimeDefaultModel: true,
    });
    const editedV2Body = "@antigravity:2:reborn\n\n@codex check daemon";
    const editedV2Hash = await digestCanonicalCloneCborV1(editedV2Body);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','edited-block','user','caller',$1,2,2,50,$2,now(),NULL,NULL)`,
      [editedV2Hash, { entityVersion: 2, bodyHash: editedV2Hash, targets: [], launch: true, editorUserId: "caller" }]);
    const editedV2Launch = await launches.dispatchFromMessage({
      commandId: "registration-launch:edited-block:v2", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "edited-block", body: editedV2Body,
    }, chooseEdited);
    assert.deepEqual(editedV2Launch.rejected, []);
    assert.equal(editedV2Launch.prepared.length, 1);

    // Second edit (v3) adds another @codex: allowedSummonTexts launches only the
    // newly added occurrence without colliding with v2's selection_index or re-launching v2.
    const editedV3Body = `${editedV2Body}\n\n@codex`;
    const editedV3Hash = await digestCanonicalCloneCborV1(editedV3Body);
    await sql(`UPDATE data.messages SET body_hash=$1,entity_version=3,invocation_input_version=3,edited_at=now(),
      agent_invocation_targets_json=$2 WHERE message_id='edited-block'`,
      [editedV3Hash, { entityVersion: 3, bodyHash: editedV3Hash, targets: [], launch: true, editorUserId: "caller" }]);
    const editedV3Launch = await launches.dispatchFromMessage({
      commandId: "registration-launch:edited-block:v3", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "edited-block", body: editedV3Body,
      allowedSummonTexts: ["@codex"],
    }, chooseEdited);
    assert.equal(editedV3Launch.prepared.length, 1);
    assert.deepEqual(editedV3Launch.rejected, []);
    assert.notEqual(editedV3Launch.prepared[0].launchId, editedV2Launch.prepared[0].launchId);

    // Third edit (v4) after earlier summons bound `:N`: the newly added `@codex`
    // legitimately lands at selection_index 0 under source_revision 4 and must
    // commit cleanly without colliding against v2's selection_index 0 claim.
    const editedV4Body = "@antigravity:2:reborn\n\n@codex:1 check daemon\n\n@codex:2\n\n@codex follow up";
    const editedV4Hash = await digestCanonicalCloneCborV1(editedV4Body);
    await sql(`UPDATE data.messages SET body_hash=$1,entity_version=4,invocation_input_version=4,edited_at=now(),
      agent_invocation_targets_json=$2 WHERE message_id='edited-block'`,
      [editedV4Hash, { entityVersion: 4, bodyHash: editedV4Hash, targets: [], launch: true, editorUserId: "caller" }]);
    const editedV4Launch = await launches.dispatchFromMessage({
      commandId: "registration-launch:edited-block:v4", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "edited-block", body: editedV4Body,
      allowedSummonTexts: ["@codex"],
    }, chooseEdited);
    assert.equal(editedV4Launch.prepared.length, 1);
    assert.deepEqual(editedV4Launch.rejected, []);
    assert.notEqual(editedV4Launch.prepared[0].launchId, editedV2Launch.prepared[0].launchId);
    assert.notEqual(editedV4Launch.prepared[0].launchId, editedV3Launch.prepared[0].launchId);
    // A duplicate command against the same v4 selection_index 0 still fails closed as 409.
    const dupV4Launch = await launches.dispatchFromMessage({
      commandId: "registration-launch:edited-block:v4-dup", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "edited-block", body: editedV4Body,
      allowedSummonTexts: ["@codex"],
    }, chooseEdited);
    assert.deepEqual(dupV4Launch.prepared, []);
    assert.equal(dupV4Launch.rejected[0]?.code, "registration_launch_changed");

    // Collaborative edit: caller edits another author's block to add @codex.
    const collabBody = "Original prose\n\n@codex inspect";
    const collabHash = await digestCanonicalCloneCborV1(collabBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','collab-edited','user','other-author',$1,2,2,51,$2,now(),NULL,NULL)`,
      [collabHash, { entityVersion: 2, bodyHash: collabHash, targets: [], launch: true, editorUserId: "caller" }]);
    const collabLaunch = await launches.dispatchFromMessage({
      commandId: "registration-launch:collab-edited:v2", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "collab-edited", body: collabBody,
    }, chooseEdited);
    assert.equal(collabLaunch.prepared.length, 1);
    assert.deepEqual(collabLaunch.rejected, []);

    // Mid-flight edit during commit on an already-edited block still fails closed.
    const racingBody = "@codex race check";
    const racingHash = await digestCanonicalCloneCborV1(racingBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','edited-race','user','caller',$1,2,2,52,$2,now(),NULL,NULL)`,
      [racingHash, { entityVersion: 2, bodyHash: racingHash, targets: [], launch: true, editorUserId: "caller" }]);
    afterCommit = async context => {
      if (context.operation === "registration.execution.reserve") {
        afterCommit = undefined;
        await sql(`UPDATE data.messages SET invocation_input_version=3,entity_version=3 WHERE message_id='edited-race'`);
      }
    };
    const racingLaunch = await launches.dispatchFromMessage({
      commandId: "registration-launch:edited-race:v2", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "edited-race", body: racingBody,
    }, chooseEdited);
    assert.deepEqual(racingLaunch.prepared, []);
    assert.equal(racingLaunch.rejected[0]?.code, "registration_launch_changed");
    const racingIntent = (await sql(`SELECT state FROM data.registration_launch_intents WHERE command_id='registration-launch:edited-race:v2:0'`)).rows[0];
    assert.equal(racingIntent?.state, "aborted");

    // 2026-12-05: a newer resumed instance omitting `isDefault` must not erase a fresh
    // instance's `isDefault: true` catalog, and runtime-default model backfill/preview must
    // prefer `isDefault` over an earlier `parameterModel` entry from another switched instance.
    await sql(`UPDATE data.runs SET status='completed';
      UPDATE data.registration_execution_allocations SET state='released',released_at=COALESCE(released_at,now()),release_reason=COALESCE(release_reason,'process_terminal') WHERE state<>'released';
      UPDATE data.agent_launches SET created_at=now()-interval '5 minutes';
      UPDATE data.instances SET presentation_json='{}'::jsonb`);
    const freshObservedAt = new Date(Date.now() - 60_000).toISOString();
    const newerObservedAt = new Date(Date.now() - 5_000).toISOString();
    const freshDefaultPresentation = {
      model: "gemini-4-neon-high",
      modelsObservedAt: freshObservedAt,
      models: [
        { id: "claude-opus-5-5", model: "claude-opus-5-5", displayName: "Claude Opus 5.5", quotaScopes: ["Claude & GPT"] },
        { id: "gemini-4-neon-high", model: "gemini-4-neon-high", displayName: "Gemini 4 Neon (High)", isDefault: true, quotaScopes: ["Gemini"] },
      ],
      parametersObservedAt: freshObservedAt,
      parameters: [{ id: "thought_level", kind: "enum", label: "Thinking Level", options: ["low", "high"], currentValue: "high" }],
    };
    const newerResumedSwitchedPresentation = {
      model: "claude-opus-5-5",
      modelsObservedAt: newerObservedAt,
      models: [
        { id: "claude-opus-5-5", model: "claude-opus-5-5", displayName: "Claude Opus 5.5", quotaScopes: ["Claude & GPT"] },
        { id: "gemini-4-neon-high", model: "gemini-4-neon-high", displayName: "Gemini 4 Neon (High)", quotaScopes: ["Gemini"] },
      ],
      parametersObservedAt: newerObservedAt,
      parameters: [{ id: "thought_level", kind: "enum", label: "Thinking Level", options: ["low", "high"], currentValue: "high" }],
    };
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb,updated_at=now() WHERE instance_id=$1`,
      [editedV2Launch.prepared[0].instanceId, JSON.stringify(freshDefaultPresentation)]);
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb,updated_at=now() WHERE instance_id=$1`,
      [editedV3Launch.prepared[0].instanceId, JSON.stringify(newerResumedSwitchedPresentation)]);
    const offeredDefaultCheck = (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered
      .find(c => c.key.harness === "codex");
    assert.equal(offeredDefaultCheck?.parameterModel, "claude-opus-5-5");
    assert.equal(
      offeredDefaultCheck?.modelCatalog?.find(m => m.isDefault)?.model,
      "gemini-4-neon-high",
      "latest_models must prefer a fresh catalog with isDefault over a newer catalog without isDefault",
    );
    const previewDefault = await launches.previewLaunch(
      { actorUserId: "caller", body: "@codex check default", tags: { harness: "codex" } },
      chooseEdited,
    );
    assert.equal(previewDefault.defaultModel, "gemini-4-neon-high");
    const defaultBackfillBody = "@codex default backfill check";
    const defaultBackfillHash = await digestCanonicalCloneCborV1(defaultBackfillBody);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','default-backfill','user','caller',$1,1,1,53,$2,NULL,NULL,NULL)`,
      [defaultBackfillHash, { entityVersion: 1, bodyHash: defaultBackfillHash, targets: [], launch: true }]);
    const defaultBackfillLaunch = await launches.dispatchFromMessage({
      commandId: "registration-launch:default-backfill", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "default-backfill", body: defaultBackfillBody,
    }, chooseEdited);
    assert.deepEqual(defaultBackfillLaunch.rejected, []);
    assert.equal(defaultBackfillLaunch.prepared.length, 1);
    assert.equal(
      defaultBackfillLaunch.prepared[0].resolvedConditions?.model,
      "gemini-4-neon-high",
      "runtime-default backfill must resolve the isDefault model, never an earlier switched parameterModel",
    );

    // A resumed instance reports effort-specific IDs while the fresh default
    // catalog names the base model. Launch the exact name the preview emitted.
    const baseModel = "gemini-4-neon";
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1`,
      [editedV2Launch.prepared[0].instanceId, { ...freshDefaultPresentation, model: baseModel,
        models: [{ model: baseModel, isDefault: true }] }]);
    const chooseNativeDefault = async ({ candidates }) => {
      const candidate = candidates.find(c => c.key.harness === "codex");
      return { key: candidate.key, model: "", useRuntimeDefaultModel: true,
        preferredModel: candidate.modelCatalog.find(option => option.isDefault).model };
    };
    const nativePreview = await launches.previewLaunch({ actorUserId: "caller", body: "check", tags: {} }, chooseNativeDefault);
    assert.equal(nativePreview.model, baseModel);
    await assert.rejects(launches.previewLaunch({ actorUserId: "caller", body: "check", tags: {} },
      prefer("gemini-4-neon-high")), { code: "registration_selection_invalid" });
    const generated = await managedMessage("native-default", "@codex", target, " model:" + nativePreview.model);
    const started = await launches.dispatchFromMessage(generated, async input => {
      const choice = await chooseNativeDefault(input);
      // Even the winning report can change before the launch transaction.
      await sql(`UPDATE data.instances SET presentation_json='{}'::jsonb WHERE instance_id=$1`,
        [editedV2Launch.prepared[0].instanceId]);
      return choice;
    });
    assert.deepEqual(started.rejected, []);
    const nativePayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [started.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(nativePayload.context.preferredModel, baseModel);
    const recoveredNative = await launches.dispatchFromMessage(generated, () => assert.fail("must reuse the admitted model"));
    assert.equal(recoveredNative.prepared[0].runId, started.prepared[0].runId);

    // When a multi-model harness has no authoritative isDefault row at all, runtime-default
    // preview/backfill must leave model unset rather than fabricating another instance's parameterModel.
    await sql(`UPDATE data.instances SET presentation_json='{}'::jsonb`);
    await sql(`UPDATE data.instances SET presentation_json=$2::jsonb,updated_at=now() WHERE instance_id=$1`,
      [editedV3Launch.prepared[0].instanceId, JSON.stringify(newerResumedSwitchedPresentation)]);
    const previewWithoutDefault = await launches.previewLaunch(
      { actorUserId: "caller", body: "@codex check unknown default", tags: { harness: "codex" } },
      chooseEdited,
    );
    assert.equal(
      previewWithoutDefault.defaultModel,
      undefined,
      "multi-model preview without authoritative isDefault must not fabricate switched parameterModel",
    );

    // 2026-12-10: When Norn retries a broken-off request (`norn:<ref>:1`) with unnamed `@auto`,
    // `dispatchFromMessage` must mark the `(owner, machine, harness)` that already launched for
    // `norn:<ref>:0` with `priorAttemptFailedAt` so `@auto` picks an untripped harness instead.
    await sql(`UPDATE data.runs SET status='completed';
      UPDATE data.registration_execution_allocations SET state='released',released_at=COALESCE(released_at,now()),release_reason=COALESCE(release_reason,'process_terminal') WHERE state<>'released'`);
    const cursorKey = { ...key, harness: "cursor" };
    await sql(`INSERT INTO data.agent_registrations VALUES ('owner','machine','cursor',1,now(),now());
      INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','cursor','Cursor',
        '{"workspaceReferences":[],"secretReferences":[],"routing":{"schemaVersion":1,"enabled":true,"models":[],"description":"cursor","maxConcurrent":4}}',1,now(),now())`);
    await access.change({ key: cursorKey, actorUserId: "owner", commandId: "grant-cursor-norn", expectedRevision: 1,
      state: "active", limits: { workspaces: [], models: [], secrets: [], capabilities: [], maxConcurrent: 4 } });
    await new PostgresAgentEnvironmentRepository(database).change({
      key: { ownerUserId: "owner", machineId: "machine", harness: "cursor" },
      actorUserId: "owner", commandId: "env-cursor-norn", expectedVersion: 0, expectedMachineVersion: 1, machineMaxConcurrent: 4,
      environment: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "unattended",
        capabilities: [], launch: { runtime: "cursor-agent", backend: "acp" } },
    });
    const nornEpoch0Body = "@auto\n\n**Request** `request:r7zrsj9qt7e`";
    const nornEpoch0Hash = await digestCanonicalCloneCborV1(nornEpoch0Body);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','norn:r7zrsj9qt7e:0','user','caller',$1,1,1,54,$2,NULL,NULL,NULL)`,
      [nornEpoch0Hash, { entityVersion: 1, bodyHash: nornEpoch0Hash, targets: [], launch: true }]);
    await launches.dispatchFromMessage({
      commandId: "registration-launch:norn:r7zrsj9qt7e:0", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "norn:r7zrsj9qt7e:0", body: nornEpoch0Body,
    }, async ({ candidates }) => ({
      key: candidates.find(c => c.key.harness === "cursor").key, model: "", useRuntimeDefaultModel: true,
    }));
    const nornEpoch1Body = "@auto\n\n**Request** `request:r7zrsj9qt7e`";
    const nornEpoch1Hash = await digestCanonicalCloneCborV1(nornEpoch1Body);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','norn:r7zrsj9qt7e:1','user','caller',$1,1,1,55,$2,NULL,NULL,NULL)`,
      [nornEpoch1Hash, { entityVersion: 1, bodyHash: nornEpoch1Hash, targets: [], launch: true }]);
    let retryCandidates;
    await launches.dispatchFromMessage({
      commandId: "registration-launch:norn:r7zrsj9qt7e:1", actorUserId: "caller",
      channelId: "channel", sourceMessageId: "norn:r7zrsj9qt7e:1", body: nornEpoch1Body,
    }, async ({ candidates }) => {
      retryCandidates = candidates;
      const untripped = candidates.find(c => !c.priorAttemptFailedAt) ?? candidates[0];
      return { key: untripped.key, model: "", useRuntimeDefaultModel: true };
    });
    assert.ok(retryCandidates.find(c => c.key.harness === "cursor")?.priorAttemptFailedAt,
      "prior epoch registration must carry priorAttemptFailedAt on Norn @auto retry");
    assert.equal(retryCandidates.find(c => c.key.harness === "codex")?.priorAttemptFailedAt, undefined,
      "untried harness must remain untripped on Norn @auto retry");

    // On first use, completion must lead to a real launch, including the
    // second check against the authored model at staging and commit.
    const openKey = { ...key, harness: "opencode" };
    await sql(`INSERT INTO data.agent_registrations VALUES ('owner','machine','opencode',1,now(),now());
      INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine','opencode','OpenCode',
        '{"workspaceReferences":[],"routing":{"schemaVersion":1,"enabled":true,"models":[],"description":""}}',1,now(),now())`);
    await access.change({ key: openKey, actorUserId: "owner", commandId: "grant-open", expectedRevision: 1,
      state: "active", limits: { workspaces: [], models: [], capabilities: [] } });
    const { spaceId: _openSpace, ...openPhysical } = openKey;
    await new PostgresAgentEnvironmentRepository(database).change({ key: openPhysical, actorUserId: "owner",
      commandId: "env-open", expectedVersion: 0, expectedMachineVersion: 1, machineMaxConcurrent: 4,
      environment: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "unattended",
        capabilities: [], launch: { runtime: "opencode", backend: "acp" } } });
    const model = "vendor/deepseek-test";
    await sql(`UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_native_model_v1"]'::jsonb,
      metadata_json=jsonb_build_object('harnesses',$1::jsonb) WHERE machine_id='machine'`, [JSON.stringify({
      schemaVersion: 1, capturedAt: new Date().toISOString(), items: [
        { id: "opencode", installed: true, probeStatus: "ok", version: "2.5.1", modelIds: [model, "vendor/other"] }] })]);
    const start = async (id, written, chosen) => launches.dispatchFromMessage(
      await managedMessage(id, "@opencode", { kind: "registration", key: openKey }, " model:" + written),
      async () => ({ key: openKey, model: "", useRuntimeDefaultModel: true, preferredModel: chosen }));
    assert.equal((await start("open-mismatch", model, "vendor/other")).prepared.length, 0);
    assert.equal((await start("open-unknown", "vendor/missing", "vendor/missing")).prepared.length, 0);
    const firstOpen = await start("open-first", model, model);
    assert.deepEqual(firstOpen.rejected, []);
    const openPayload = (await sql(`SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1`,
      [firstOpen.prepared[0].launchId])).rows[0].spawn_payload_json;
    assert.equal(openPayload.context.preferredModel, model);
    await sql(`UPDATE data.instances SET presentation_json=$2 WHERE instance_id=$1`,
      [firstOpen.prepared[0].instanceId, { modelsObservedAt: new Date().toISOString(), models: [{ model: "vendor/other" }] }]);
    assert.equal((await start("open-session", model, model)).prepared.length, 0, "never supplement a session catalog");

    // Signing in on the Machine invalidates the old account's report, even
    // while that Instance is running. The fresh inventory replaces it whole.
    const connectedAt = new Date().toISOString();
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_set(
      jsonb_set(metadata_json,'{opencodeSignedInAt}',to_jsonb($1::text)),
      '{harnesses,items,0,observedAt}',to_jsonb($1::text)) WHERE machine_id='machine'`, [connectedAt]);
    const afterLogin = await start("open-signed-in", model, model);
    assert.equal(afterLogin.prepared.length, 1, "the new account can launch before another session reports");

    await sql(`UPDATE data.instances SET presentation_json='{"models":[]}' WHERE instance_id=$1`, [firstOpen.prepared[0].instanceId]);
    assert.equal((await start("open-empty", model, model)).prepared.length, 0, "respect an explicit catalog withdrawal");

  } finally { await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); await setup.end(); }
});
