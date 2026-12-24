import assert from "node:assert/strict";
import { Client } from "pg";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  beginTestSchema,
  connectionString as url,
  connectorDatabase,
  explainPlanNodes,
  integration,
  isolatedPostgres,
  seedTestSpacePlacement,
} from "./postgres-database.fixture.mjs";
import { applyTestMigrations, readMigrationSql } from "./postgres-migration.fixture.mjs";
import { withDropSchema } from "./pg-seed.fixture.mjs";
import { spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";
import { recoveringDatabase } from "./response-fault-postgres.fixture.mjs";
import { createAuthorityDatabase } from "../dist/index.js";
import { PostgresRegistrationLaunchRepository, reconcileRegistrationPreparationCancellations } from "../dist/agent-registration-launch.js";
import { PostgresRegistrationAccessRepository } from "../dist/agent-registration-access.js";
import { PostgresRegistrationExecutionRepository } from "../dist/agent-registration-execution.js";
import { PostgresAgentEnvironmentRepository } from "../dist/agent-registration-environment.js";
import { clearRegistrationAccountHold } from "../dist/agent-registration-quota-probe.js";
import { requireRunRegistrationAccess } from "../dist/agent-registration-run.js";
import { PostgresRuntimeRepository } from "../dist/runtime-control.js";
import { cleanLifecycleData, launchRequestDigest } from "../scripts/agent-lifecycle-cleanup.mjs";
import { RegistrationAccessError } from "../dist/agent-registration-errors.js";
import { DatabaseCommitUnknownError } from "../dist/errors.js";
import { HANDOFF_SOURCE_FENCE_SQL, PostgresRegistrationRebornRepository } from "../dist/registration-reborn.js";
import { readChannelInstances } from "../dist/channel-agent-presence.js";

const LAUNCH_MIGRATIONS = [
  "0009_expand_remaining_control_facts.sql", "0014_expand_current_control_fact_shapes.sql",
  "0036_expand_agent_launches.sql", "0037_expand_agent_launch_timeline.sql",
  "0047_expand_agent_message_executions.sql", "0050_expand_launch_initial_source.sql",
  "0059_expand_agent_registration_keys.sql", "0060_expand_registration_access.sql",
  "0062_expand_registration_execution_revision.sql", "0063_expand_registration_authority.sql",
  "0065_expand_registration_environment.sql", "0066_expand_registration_allocations.sql",
  "0067_expand_registration_grant_execution_revision.sql", "0068_expand_registration_run_bindings.sql",
  "0069_expand_registration_stop_intents.sql", "0070_expand_registration_launch_intents.sql",
  "0071_expand_registration_quota_observations.sql", "0119_expand_registration_quota_windows.sql",
  "0158_expand_registration_quota_account.sql", "0255_expand_registration_quota_scoped_windows.sql",
  "0074_expand_registration_launch_request.sql", "0076_expand_nullable_profile_references.sql",
  "0078_expand_registration_launch_input.sql", "0079_expand_registration_optional_model.sql",
  "0083_expand_natural_key_reservations.sql", "0058_expand_reborn_intents.sql",
  "0073_expand_reborn_failure_notice.sql", "0001_expand_space_placement.sql",
  "0024_expand_global_space_routing.sql", "0057_expand_agent_display_names.sql",
  "0117_expand_instance_rest_state.sql", "0160_expand_instance_wake.sql",
  "0185_expand_space_harness_profiles.sql", "0228_expand_agent_quota_retries.sql",
  "0244_expand_norn_programs.sql", "0265_expand_norn_event_deliveries.sql",
  "0267_expand_registration_quota_pool_reconciliations.sql", "0268_expand_norn_request_host_due.sql",
  "0304_contract_registration_launch_source_revision_idx.sql",
];

integration("launch, reborn, handoff, resting wake, managed cwd, native models, edited blocks, and Norn retries on PostgreSQL", async () => {
  let afterCommit;
  await withDropSchema("registration_launch", async ({ client: setup, rewrite, database }) => {
    const sql = (text, values) => setup.query(rewrite(text), values);
    await applyTestMigrations(setup, LAUNCH_MIGRATIONS, rewrite);
    await sql(`ALTER TABLE data.instances ADD COLUMN IF NOT EXISTS presentation_json jsonb NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE data.space_members (space_id text,user_id text,role text,email text);
      CREATE TABLE data.spaces (space_id text PRIMARY KEY,metadata_json jsonb);
      CREATE TABLE data.pages (space_id text,page_id text);
      CREATE TABLE data.page_co_writing (space_id text,page_id text,conversation_id text,started_by_user_id text,started_at timestamptz,ended_at timestamptz);
      CREATE TABLE data.page_links (space_id text,conversation_id text,anchor_json jsonb,resolved_at timestamptz);
      CREATE TABLE data.channels (channel_id text,space_id text,mode text,metadata_json jsonb,version bigint,archived_at timestamptz);
      CREATE TABLE data.channel_access (channel_id text,space_id text,subject_kind text,subject_id text);
      CREATE TABLE data.messages (space_id text,channel_id text,message_id text,author_kind text,author_id text,
        body_hash text,entity_version bigint,invocation_input_version bigint,timeline_sequence bigint,
        agent_invocation_targets_json jsonb,edited_at timestamptz,deleted_at timestamptz,recalled_at timestamptz);
      CREATE TABLE data.delivery_cursors (space_id text,subject_id text,channel_id text,acknowledged_sequence bigint,version bigint,updated_at timestamptz,PRIMARY KEY (space_id,subject_id,channel_id));
      CREATE TABLE data.message_attention_revisions (space_id text,subject_id text,channel_id text,revision bigint,updated_at timestamptz,PRIMARY KEY (space_id,subject_id,channel_id));
      CREATE TABLE data.first_message_launch_choices (space_id text,channel_id text,message_id text,author_user_id text,choice text,source_input_version bigint,source_body_hash text,failure_code text);
      CREATE TABLE data.machine_daemons (daemon_id text,owner_user_id text,machine_id text,hostname text,status text,
        capabilities_json jsonb,connection_epoch bigint,updated_at timestamptz NOT NULL DEFAULT now(),metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb);
      CREATE TABLE data.machine_daemon_commands (command_id text PRIMARY KEY,owner_user_id text,machine_id text,status text,result_json jsonb,completed_at timestamptz);
      CREATE TABLE data.machine_run_routes (run_id text,owner_user_id text,machine_id text,terminal_at timestamptz);
      CREATE TABLE data.machines (owner_user_id text,machine_id text,name text,retired_at timestamptz,auto_assign boolean);
      CREATE TABLE data.space_control_heads (space_id text PRIMARY KEY,commit_sequence bigint,updated_at timestamptz);
      CREATE TABLE data.outbox (outbox_id text PRIMARY KEY,space_id text,topic text,aggregate_kind text,aggregate_id text,
        aggregate_sequence bigint,payload_json jsonb,status text,attempts integer,available_at timestamptz,
        lease_until timestamptz,created_at timestamptz,updated_at timestamptz);
      ALTER TABLE data.agent_launches ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.agent_launches ADD COLUMN hostname text;
      ALTER TABLE data.agent_reborn_intents ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.agent_reborn_intents ADD COLUMN hostname text;
      ALTER TABLE data.registration_stop_intents ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.registration_stop_intents ADD COLUMN hostname text`);

    const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" };
    const placement = { spaceId: "space", shardId: "test", placementEpoch: 1 };
    const limits = { workspaces: ["workspace"], models: ["model"], secrets: [], capabilities: [], maxConcurrent: 4 };
    const access = new PostgresRegistrationAccessRepository(database, placement);
    const envs = new PostgresAgentEnvironmentRepository(database);
    const launches = new PostgresRegistrationLaunchRepository(database, database, placement);
    const capacity = new PostgresRegistrationExecutionRepository(database);
    const reborn = new PostgresRegistrationRebornRepository(database, database, placement);
    const presenceReader = { query: async ({ text, values }) => (await sql(text, values)).rows };
    const payloadOf = async (launchId) => (await sql("SELECT spawn_payload_json FROM data.agent_launches WHERE launch_id=$1", [launchId])).rows[0].spawn_payload_json;
    const runMetaOf = async (runId) => (await sql("SELECT metadata_json FROM data.runs WHERE run_id=$1", [runId])).rows[0].metadata_json;
    const addCap = (cap) => sql("UPDATE data.machine_daemons SET capabilities_json=capabilities_json||$1::jsonb", [JSON.stringify([cap])]);
    const clearActiveRuns = () => sql(`UPDATE data.runs SET status='completed';
      UPDATE data.registration_execution_allocations SET state='released',released_at=COALESCE(released_at,now()),
        release_reason=COALESCE(release_reason,'process_terminal') WHERE state<>'released'`);

    let machineEnvVersion = 0;
    const registerHarness = async (harness, { displayName, config, grantLimits = limits, environment, grantCmd, envCmd }) => {
      const hKey = { ...key, harness };
      await sql("INSERT INTO data.agent_registrations VALUES ('owner','machine',$1,1,now(),now())", [harness]);
      await sql("INSERT INTO data.space_agent_registrations VALUES ('space','owner','machine',$1,$2,$3::jsonb,1,now(),now())",
        [harness, displayName, JSON.stringify(config)]);
      await access.change({ key: hKey, actorUserId: "owner", commandId: grantCmd, expectedRevision: 1, state: "active", limits: grantLimits });
      await envs.change({
        key: { ownerUserId: "owner", machineId: "machine", harness }, actorUserId: "owner", commandId: envCmd,
        expectedVersion: 0, expectedMachineVersion: machineEnvVersion === 0 ? 0 : 1, machineMaxConcurrent: 4, environment,
      });
      machineEnvVersion = 1;
      return hKey;
    };

    await sql(`INSERT INTO data.space_members (space_id,user_id,role) VALUES ('space','owner','owner'),('space','caller','member');
      INSERT INTO data.spaces VALUES ('space','{"governancePageId":"p-rules"}');
      INSERT INTO data.pages VALUES ('space','p-rules');
      INSERT INTO data.channels VALUES ('channel','space','open','{}',1,NULL);
      INSERT INTO data.agent_registration_authority VALUES ('space','composite',repeat('a',64),1,now());
      INSERT INTO data.machine_daemons (daemon_id,owner_user_id,machine_id,hostname,status,capabilities_json,connection_epoch)
        VALUES ('daemon','owner','machine','renamed-host','online','["registration_launch_v2","registration_launch_v3"]',1);
      INSERT INTO data.space_control_heads VALUES ('space',0,now());
      INSERT INTO data.workspaces (workspace_id,owner_user_id,machine_id,canonical_cwd,version,metadata_json,created_at,updated_at)
        VALUES ('workspace','owner','machine','/repo',1,'{"hostId":"host","displayName":"Repo"}',now(),now())`);

    await registerHarness("codex", {
      displayName: "Codex", grantCmd: "grant", envCmd: "environment",
      config: { workspaceReferences: ["workspace"], secretReferences: [], model: "model", routing: { schemaVersion: 1, enabled: true, models: ["model"], description: "test", maxConcurrent: 4 } },
      environment: {
        schemaVersion: 1, enabled: true, models: ["model"], modelAliases: { model: "provider/model" },
        description: "", availability: "unattended", maxConcurrent: 4, capabilities: [],
        launch: { runtime: "/opt/codex/bin/codex", runtimeArgs: ["--full-auto"], backend: "codex-app", sandboxMode: "workspace-write" },
      },
    });

    const body = "@codex task", bodyHash = await digestCanonicalCloneCborV1(body);
    const insertMsg = async (id, text = body, { launch = true, target = { kind: "registration", key }, mention = "@codex", authorKind = "user", authorId = "caller", seq = 1, ver = 1, edited = false, rawTargets } = {}) => {
      const hash = await digestCanonicalCloneCborV1(text);
      const targets = rawTargets ?? {
        ...(launch ? { launch: true } : {}),
        selections: { schemaVersion: 1, sourceRevision: ver, sourceBodyHash: hash, selections: [{ start: 0, end: mention.length, text: mention, target }] },
      };
      await sql(`INSERT INTO data.messages VALUES ('space','channel',$1,$2,$3,$4,$5,$5,$6,$7,${edited ? "now()" : "NULL"},NULL,NULL)`,
        [id, authorKind, authorId, hash, ver, seq, targets]);
      return hash;
    };

    // 1. Unknown commit recovery, duplicate claim 409, lifecycle cleanup digest compatibility, presence waking
    await insertMsg("message");
    const request = {
      key, commandId: "launch", actorUserId: "caller", channelId: "channel", sourceMessageId: "message",
      selectionIndex: 0, body, workspaceReference: "workspace",
      requirements: { model: "model", effort: "high", unattended: false, requiredCapabilities: [] },
    };
    afterCommit = (ctx) => { if (ctx.operation === "registration.launch.commit") { afterCommit = undefined; throw new DatabaseCommitUnknownError("connection_lost"); } };
    await assert.rejects(() => launches.prepare(request), (e) => e.code === "database_commit_unknown");
    const recoveredCommit = await launches.recoverFromMessage({ commandId: request.commandId, actorUserId: "caller", channelId: "channel", sourceMessageId: "message", selectionIndex: 0, body });
    assert.equal(recoveredCommit.reused, true);
    const replay = await launches.prepare(request);
    assert.deepEqual([replay.reused, recoveredCommit.launchId], [true, replay.launchId]);
    await assert.rejects(() => launches.prepare({ ...request, commandId: "registration-launch-anyway:message:other" }),
      (e) => e instanceof RegistrationAccessError && e.code === "registration_launch_changed" && e.status === 409);

    const origIntent = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='launch'")).rows[0];
    assert.equal(await launchRequestDigest(origIntent.launch_request_json, origIntent.source_body_hash), origIntent.request_digest);
    const cleanedReq = cleanLifecycleData({ ...origIntent.launch_request_json, oneshot: "on" });
    await sql("UPDATE data.registration_launch_intents SET launch_request_json=$1,request_digest=$2 WHERE command_id='launch'",
      [cleanedReq, await launchRequestDigest(cleanedReq, origIntent.source_body_hash)]);
    assert.equal((await launches.prepare(request)).runId, replay.runId);

    const launching = Object.values((await readChannelInstances(presenceReader, "space", ["channel"])).memberPresence.get("channel") ?? []).flatMap((m) => m.instances ?? []);
    assert.deepEqual(launching.map(({ id, status, rest }) => ({ id, status, rest })), [{ id: replay.instanceId, status: "offline", rest: "waking" }]);
    for (const t of ["runs", "instances", "agent_launches", "run_agent_registrations", "registration_execution_allocations"]) {
      assert.equal((await sql(`SELECT count(*)::int AS c FROM data.${t}`)).rows[0].c, 1, t);
    }

    const run = (await sql("SELECT * FROM data.runs")).rows[0];
    const committedInst = (await sql("SELECT instance_id,channel_instance_id FROM data.instances")).rows[0];
    assert.deepEqual([run.run_id, committedInst.instance_id, run.owner_user_id],
      [`channel:${committedInst.channel_instance_id}#1`, `channel:${committedInst.channel_instance_id}`, "owner"]);
    const launch = (await sql("SELECT * FROM data.agent_launches")).rows[0];
    const sessionKey = `resume:owner:channel:${replay.instanceId}`;
    assert.deepEqual([
      launch.spawn_payload_json.spaceRulesPageId, run.metadata_json.resumeSessionKey, launch.spawn_payload_json.resumeSessionKey,
      launch.spawn_payload_json.exitAfterInitialMessage, launch.spawn_payload_json.registration.runtimeModel,
      launch.spawn_payload_json.context.requestedModel, launch.spawn_payload_json.context.requestedEffort,
      launch.spawn_payload_json.workspace.canonicalCwd, launch.spawn_payload_json.runtime,
      launch.spawn_payload_json.runtimeArgs, launch.spawn_payload_json.agentBackend, launch.spawn_payload_json.sandboxMode,
    ], ["p-rules", sessionKey, sessionKey, undefined, "provider/model", "provider/model", "high", "/repo", "/opt/codex/bin/codex", ["--full-auto"], "codex-app", "off"]);
    assert.deepEqual(launch.spawn_payload_json.registration.key, key);
    assert.equal(launch.spawn_payload_json.context.initialMessageSource.bodyHash, bodyHash);
    assert.deepEqual(launch.initial_source_json, launch.spawn_payload_json.context.initialMessageSource);
    assert.deepEqual([launch.initial_source_json.channelId, launch.initial_source_json.messageId], [launch.channel_id, launch.trigger_id]);
    await assert.rejects(() => launches.prepare({ ...request, requirements: { ...request.requirements, effort: "low" } }), (e) => e.code === "idempotency_mismatch");

    const admission = {
      requestId: "admit", key, runId: replay.runId,
      allocationId: launch.spawn_payload_json.registration.allocationId,
      authorizationDigest: launch.spawn_payload_json.registration.authorizationDigest,
      daemonId: "daemon", connectionEpoch: 1, hostId: "host",
      expectedWorkspace: { reference: "workspace", canonicalCwd: "/repo" },
    };
    await assert.rejects(() => capacity.admit({ ...admission, expectedWorkspace: { reference: "another-workspace", canonicalCwd: "/repo" } }), (e) => e.code === "allocation_workspace_changed");
    await assert.rejects(() => capacity.admit({ ...admission, expectedWorkspace: { reference: "workspace", canonicalCwd: "/other" } }), (e) => e.code === "allocation_workspace_changed");
    assert.equal((await capacity.admit(admission)).state, "admitted");
    await assert.rejects(() => launches.prepare({ ...request, body: "@codex changed" }), /Invocation source has changed/u);

    // 2. Mid-flight edit abort, lost-reserve recheck lock order, orphan timeout, agent-authored recheck
    await insertMsg("edited-source");
    afterCommit = async (ctx) => { if (ctx.operation === "registration.execution.reserve") { afterCommit = undefined; await sql("UPDATE data.messages SET invocation_input_version=2 WHERE message_id='edited-source'"); } };
    await assert.rejects(() => launches.prepare({ ...request, commandId: "edited", sourceMessageId: "edited-source" }));
    const aborted = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='edited'")).rows[0];
    assert.equal(aborted.state, "aborted");
    assert.equal((await sql("SELECT state FROM data.registration_execution_allocations WHERE run_id=$1", [aborted.run_id])).rows[0].state, "released");

    await insertMsg("lost-reserve");
    afterCommit = (ctx) => { if (ctx.operation === "registration.execution.reserve") { afterCommit = undefined; throw new DatabaseCommitUnknownError("connection_lost"); } };
    await assert.rejects(() => launches.prepare({ ...request, commandId: "lost", sourceMessageId: "lost-reserve" }), (e) => e.code === "database_commit_unknown");
    const stagedReq = (await sql("SELECT launch_request_json FROM data.registration_launch_intents WHERE command_id='lost'")).rows[0].launch_request_json;
    assert.deepEqual([stagedReq.requirements.effort, stagedReq.workspaceReference, Object.hasOwn(stagedReq, "body")], ["high", "workspace", false]);

    await access.change({ key, actorUserId: "owner", commandId: "revoke", expectedRevision: 2, state: "revoked", limits });
    await sql("UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second' WHERE command_id='lost'");
    const channelHolder = new Client({ connectionString: url }), intentProbe = new Client({ connectionString: url });
    await channelHolder.connect(); await intentProbe.connect();
    let intentLocked = false;
    try {
      await channelHolder.query("BEGIN");
      await channelHolder.query(rewrite("SELECT 1 FROM data.channels WHERE channel_id='channel' FOR UPDATE"));
      const recheck = reconcileRegistrationPreparationCancellations(database, database, "channel");
      await new Promise((r) => setTimeout(r, 300));
      await intentProbe.query("BEGIN");
      try { await intentProbe.query(rewrite("SELECT 1 FROM data.registration_launch_intents WHERE command_id='lost' FOR UPDATE NOWAIT")); }
      catch (e) { if (e.code !== "55P03") throw e; intentLocked = true; }
      await intentProbe.query("ROLLBACK");
      await channelHolder.query("COMMIT");
      await recheck;
    } finally { await intentProbe.end(); await channelHolder.end(); }
    assert.equal(intentLocked, false);
    const lost = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='lost'")).rows[0];
    assert.deepEqual([lost.state, lost.cancellation_completed], ["aborted", true]);
    assert.equal((await sql("SELECT state FROM data.registration_execution_allocations WHERE run_id=$1", [lost.run_id])).rows[0].state, "released");
    assert.equal((await sql("SELECT count(*)::int AS c FROM data.runs")).rows[0].c, 1);
    await access.change({ key, actorUserId: "owner", commandId: "regrant", expectedRevision: 3, state: "active", limits });

    await insertMsg("orphan-source");
    afterCommit = (ctx) => { if (ctx.operation === "registration.execution.reserve") { afterCommit = undefined; throw new DatabaseCommitUnknownError("connection_lost"); } };
    await assert.rejects(() => launches.prepare({ ...request, commandId: "orphan", sourceMessageId: "orphan-source" }), (e) => e.code === "database_commit_unknown");
    await sql("UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second' WHERE command_id='orphan'");
    await reconcileRegistrationPreparationCancellations(database, database, "channel");
    assert.equal((await sql("SELECT state FROM data.registration_launch_intents WHERE command_id='orphan'")).rows[0].state, "preparing");
    await sql("UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second',created_at=clock_timestamp()-interval '11 minutes' WHERE command_id='orphan'");
    await reconcileRegistrationPreparationCancellations(database, database, "channel");
    const orphan = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='orphan'")).rows[0];
    assert.deepEqual([orphan.state, orphan.cancellation_completed], ["aborted", true]);
    assert.equal((await sql("SELECT state FROM data.registration_execution_allocations WHERE run_id=$1", [orphan.run_id])).rows[0].state, "released");
    await assert.rejects(() => launches.prepare({ ...request, commandId: "orphan", sourceMessageId: "orphan-source" }), (e) => e.code === "registration_launch_aborted");

    await insertMsg("agent-source", body, { authorKind: "agent", authorId: committedInst.instance_id });
    afterCommit = async (ctx) => {
      if (ctx.operation === "registration.execution.reserve") {
        afterCommit = undefined;
        await sql("UPDATE data.registration_launch_intents SET next_check_at=clock_timestamp()-interval '1 second' WHERE command_id='agent-authored'");
        await reconcileRegistrationPreparationCancellations(database, database, "channel");
      }
    };
    const agentAuthored = await launches.prepare({ ...request, commandId: "agent-authored", actorUserId: "owner", sourceMessageId: "agent-source" });
    assert.equal(afterCommit, undefined);
    assert.equal(agentAuthored.reused, false);
    assert.equal((await sql("SELECT state FROM data.registration_launch_intents WHERE command_id='agent-authored'")).rows[0].state, "committed");

    // 3. Explicit parameters, cold parameters, mention-only, dispatch replay, bare burst collapse, capability routing, lost stage resume
    const paramBody = "@codex model:model effort:high machine:machine harness:codex pwd:/repo param.serviceTier:future-priority";
    await addCap("machine_routing_parameters_v1");
    await insertMsg("explicit-parameters", paramBody);
    const explicitReq = { ...request, commandId: "explicit-parameters", sourceMessageId: "explicit-parameters", body: paramBody, requirements: { ...request.requirements, parameters: { serviceTier: "future-priority" } } };
    for (const changed of [{ requirements: { ...request.requirements, model: "other" } }, { requirements: { ...request.requirements, effort: "low" } }, { useRuntimeDefaultModel: true }]) {
      await assert.rejects(launches.prepare({ ...explicitReq, ...changed }), (e) => e.code === "invalid_registration_launch");
    }
    const parameterLaunch = await launches.prepare(explicitReq);
    const paramPayload = await payloadOf(parameterLaunch.launchId);
    assert.deepEqual([paramPayload.context.requestedModel, paramPayload.context.requestedEffort, paramPayload.context.requestedParameters, paramPayload.exitAfterInitialMessage, paramPayload.workspace.canonicalCwd, paramPayload.prompt],
      ["provider/model", "high", { serviceTier: "future-priority" }, undefined, "/repo", paramBody]);
    assert.equal((await launches.prepare(explicitReq)).launchId, parameterLaunch.launchId);

    await insertMsg("cold-parameters", paramBody);
    const coldLaunch = await launches.dispatchFromMessage({ commandId: "cold-parameters", actorUserId: "caller", channelId: "channel", sourceMessageId: "cold-parameters", body: paramBody }, async ({ candidates }) => {
      assert.deepEqual([candidates[0].parameters, candidates[0].supportsRequestedParameters], [undefined, true]);
      return { key, model: "model", effort: "high", workspaceReference: "workspace", parameters: { serviceTier: "future-priority" } };
    });
    assert.deepEqual((await payloadOf(coldLaunch.prepared[0].launchId)).context.requestedParameters, { serviceTier: "future-priority" });

    await sql("UPDATE data.instances SET presentation_json=$1 WHERE instance_id=$2", [{
      model: "provider/model", parametersObservedAt: new Date().toISOString(),
      parameters: [{ id: "serviceTier", label: "Service tier", options: ["future-priority"] }],
      modelsObservedAt: new Date().toISOString(),
      models: [{ model: "provider/model", description: "Observed model", supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Thorough" }] }],
    }, parameterLaunch.instanceId]);
    await addCap("machine_routing_effort_v1");

    for (const [id, text] of [["mention-only", body], ["text-force", "@codex launch:force task"]]) {
      await insertMsg(id, text, { launch: false });
      const res = await launches.dispatchFromMessage({ commandId: id, actorUserId: "caller", channelId: "channel", sourceMessageId: id, body: text }, () => assert.fail("must not select"));
      assert.deepEqual(res.prepared, []);
      assert.equal(res.rejected[0].code, "launch_not_requested");
    }

    await insertMsg("dispatch-source");
    const dispatched = await launches.dispatchFromMessage({ commandId: "dispatch", actorUserId: "caller", channelId: "channel", sourceMessageId: "dispatch-source", body }, async ({ candidates, sourceSequence, summon }) => {
      assert.deepEqual(summon, { text: "@codex", start: 0, end: 6 });
      assert.equal(sourceSequence, Number((await sql("SELECT timeline_sequence FROM data.messages WHERE message_id='dispatch-source'")).rows[0].timeline_sequence));
      assert.deepEqual(candidates[0].observations.quota, { remainingPercent: 100, assumed: true });
      assert.deepEqual(candidates[0].parameters, [{ id: "serviceTier", label: "Service tier", options: ["future-priority"] }]);
      return { key: candidates[0].key, model: "model", workspaceReference: "workspace" };
    });
    assert.deepEqual([dispatched.selectionCount, dispatched.prepared.length], [1, 1]);
    const dispatchReplay = await launches.dispatchFromMessage({
      commandId: "dispatch", actorUserId: "caller", channelId: "channel", sourceMessageId: "dispatch-source", body,
      env: { service: new URL("https://launch.internal") }, database, directory: database,
      evaluatorFor: () => assert.fail("replay"), forceMention: "@codex",
    }, () => assert.fail("replay"));
    assert.deepEqual([dispatchReplay.prepared[0].launchId, dispatchReplay.prepared[0].reused], [dispatched.prepared[0].launchId, true]);
    await sql("UPDATE data.messages SET invocation_input_version=2,agent_invocation_targets_json=jsonb_set(agent_invocation_targets_json,'{selections,sourceRevision}','2') WHERE message_id='dispatch-source'");
    await assert.rejects(launches.recoverFromMessage({ commandId: "dispatch:0", actorUserId: "caller", channelId: "channel", sourceMessageId: "dispatch-source", selectionIndex: 0, body }), (e) => e.code === "registration_source_changed");

    const chooseBare = async ({ candidates }) => ({ key: candidates[0].key, model: "model", workspaceReference: "workspace" });
    await insertMsg("bare-summon", "@codex");
    const firstBare = await launches.dispatchFromMessage({ commandId: "bare-summon", actorUserId: "caller", channelId: "channel", sourceMessageId: "bare-summon", body: "@codex" }, chooseBare);
    assert.deepEqual([firstBare.prepared.length, firstBare.rejected.length], [1, 0]);
    await insertMsg("bare-summon-again", "@codex");
    const collapsed = await launches.dispatchFromMessage({ commandId: "bare-summon-again", actorUserId: "caller", channelId: "channel", sourceMessageId: "bare-summon-again", body: "@codex" }, chooseBare);
    assert.deepEqual([collapsed.prepared, collapsed.rejected], [[], []]);
    await sql("UPDATE data.registration_launch_intents SET created_at=clock_timestamp()-interval '1 minute' WHERE command_id='bare-summon:0'");
    await insertMsg("bare-summon-later", "@codex");
    const laterBare = await launches.dispatchFromMessage({ commandId: "bare-summon-later", actorUserId: "caller", channelId: "channel", sourceMessageId: "bare-summon-later", body: "@codex" }, chooseBare);
    assert.notEqual(laterBare.prepared[0].launchId, firstBare.prepared[0].launchId);
    assert.equal((await sql("SELECT count(*)::int AS c FROM data.runs")).rows[0].c, 7);

    await insertMsg("capability", body, { target: { kind: "capability", harness: "codex" } });
    await sql(`UPDATE control.agent_registration_environments SET declaration_json=declaration_json||'{"quotaPoolId":"pool"}'::jsonb;
      INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json)
        VALUES ('owner','pool',0,statement_timestamp()-interval '1 second',statement_timestamp()+interval '5 minutes','provider','[{"usedPercent":100}]');
      INSERT INTO data.space_harness_profiles VALUES ('space','codex','Reviews and audits.',2,now());
      INSERT INTO data.machine_daemon_commands VALUES
        ('answered','owner','machine','completed','{"ok":true}',statement_timestamp()-interval '2 minutes'),
        ('silent','owner','machine','failed','{"ok":false,"unanswered":true}',statement_timestamp()-interval '1 minute')`);
    await sql(`UPDATE data.machine_daemons SET metadata_json=jsonb_build_object('machineResources',$1::jsonb||jsonb_build_object('connectionEpoch',connection_epoch))`, [{
      observedAt: new Date(Date.now() - 3_600_000).toISOString(), cpuLogicalCount: 8, cpuUsagePercent: 97, memoryTotalBytes: 10000, memoryAvailableBytes: 100,
      network: { observedAt: new Date(Date.now() - 1000).toISOString(), target: "cloudflare-speed", protocol: "https", attempts: 10, failures: 0, latencyMedianMs: 20, latencyP95Ms: 30, jitterMs: 3 },
    }]);
    const routed = await launches.dispatchFromMessage({ commandId: "capability", actorUserId: "caller", channelId: "channel", sourceMessageId: "capability", body }, async ({ candidates, tags }) => {
      assert.equal(Object.hasOwn(tags, "oneshot"), false);
      const c = candidates[0];
      assert.deepEqual([c.description, c.supportsRequestedEffort, c.modelAliases, c.observations.quota.remainingPercent, c.observations.quota.assumed, c.observations.quota.source, c.observations.machineResources.cpuUsagePercent, c.observations.machineResources.network.latencyP95Ms],
        ["Reviews and audits.", true, { model: "provider/model" }, 0, false, "provider", 97, 30]);
      assert.ok(c.observations.outstandingMachineAllocations >= 3);
      const quietFor = Date.now() - Date.parse(c.machineUnansweredAt);
      assert.ok(quietFor > 30_000 && quietFor < 5 * 60_000);
      assert.deepEqual(c.modelCatalog, [{ model: "provider/model", description: "Observed model", efforts: [{ value: "high", description: "Thorough" }] }]);
      assert.deepEqual(c.workspaces, [{ reference: "workspace", canonicalCwd: "/repo", machineId: "machine", description: "Repo" }]);
      return { key: c.key, model: "model", effort: "high", workspaceReference: "workspace" };
    });
    assert.equal((await payloadOf(routed.prepared[0].launchId)).exitAfterInitialMessage, undefined);
    assert.equal((await runMetaOf(routed.prepared[0].runId)).exitAfterInitialMessage, undefined);

    await insertMsg("resume-preparing");
    afterCommit = (ctx) => { if (ctx.operation === "registration.launch.stage") { afterCommit = undefined; throw new DatabaseCommitUnknownError("lost-stage-reply"); } };
    await assert.rejects(launches.prepare({ ...request, commandId: "resume-preparing", sourceMessageId: "resume-preparing" }), (e) => e.code === "database_commit_unknown");
    const staged = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='resume-preparing'")).rows[0];
    assert.equal(staged.state, "preparing");
    const resumed = await launches.recoverFromMessage({ commandId: "resume-preparing", actorUserId: "caller", channelId: "channel", sourceMessageId: "resume-preparing", selectionIndex: 0, body });
    assert.equal(resumed.launchId, staged.launch_id);
    assert.equal((await payloadOf(resumed.launchId)).context.requestedEffort, "high");

    // 4. dispatchInput managed cwd, source exclusion, hostCapabilities, initialMessageId, repository & co-writing
    const managedChoice = async ({ candidates }) => ({ key: candidates[0].key, model: "model" });
    await assert.rejects(launches.dispatchInput({ commandId: "input-old-daemon", actorUserId: "caller", channelId: "channel", body: "Organize this Space" }, managedChoice),
      (e) => e.code === "registration_managed_route_unavailable");
    await addCap("registration_managed_v1");
    const inputReq = { commandId: "space-input", actorUserId: "caller", channelId: "channel", body: "Organize this Space", runId: "run:space-input", instanceId: "instance:space-input" };
    const managed = await launches.dispatchInput(inputReq, async ({ candidates, tags, managedWorkspace, sourceSequence }) => {
      assert.deepEqual([managedWorkspace, sourceSequence, tags], [true, undefined, {}]);
      return { key: candidates[0].key, model: "model" };
    });
    assert.deepEqual([managed.runId, managed.instanceId, managed.agentName, managed.hostId], ["run:space-input", "instance:space-input", "Codex", "renamed-host"]);
    await assert.rejects(launches.dispatchInput({ commandId: "handoff-exclude-source", actorUserId: "owner", channelId: "channel", body: "continue", excludeSourceInstanceId: managed.instanceId }, () => assert.fail()), (e) => e.code === "registration_not_found");
    await assert.rejects(launches.dispatchInput({ commandId: "handoff-other-owner", actorUserId: "caller", channelId: "channel", body: "continue", excludeSourceInstanceId: managed.instanceId }, () => assert.fail()), (e) => e.code === "instance_not_found");

    const inputIntent = (await sql("SELECT * FROM data.registration_launch_intents WHERE command_id='space-input'")).rows[0];
    assert.deepEqual([inputIntent.source_message_id, inputIntent.source_revision], [null, null]);
    const inputPayload = await payloadOf(managed.launchId);
    assert.match(inputPayload.workspace.canonicalCwd, /^\.xmatrix-management\/registration-/u);
    assert.equal(inputPayload.managementSpaceId, inputPayload.workspace.canonicalCwd.slice(".xmatrix-management/".length));
    assert.equal(inputPayload.workspace.metadata.syntheticManagedWorkspace, true);
    assert.deepEqual(inputPayload.registration.resources.workspaces, []);
    const inputRun = await runMetaOf("run:space-input");
    assert.deepEqual([inputRun.routedAs, inputRun.managementSpaceId, inputRun.sourceMessageId], [undefined, undefined, undefined]);

    let offeredTags;
    const pinnedLaunch = await launches.dispatchInput({ ...inputReq, commandId: "input-constrained", runId: "run:input-constrained", instanceId: "instance:input-constrained", tags: { harness: "codex", model: "model", machine: "machine" } },
      async ({ candidates, tags }) => { offeredTags = tags; return { key: candidates[0].key, model: "model" }; });
    assert.deepEqual(offeredTags, { harness: "codex", model: "model", machine: "machine" });
    const inputReplay = await launches.dispatchInput(inputReq, () => assert.fail("replay"));
    assert.deepEqual([inputReplay.launchId, inputReplay.reused], [managed.launchId, true]);
    await assert.rejects(launches.dispatchInput({ ...inputReq, tags: { machine: "elsewhere" } }, () => assert.fail()), { code: "idempotency_mismatch" });
    await assert.rejects(launches.dispatchInput({ ...inputReq, commandId: "invalid-input-machine", runId: "run:invalid-machine", instanceId: "instance:invalid-machine", tags: { machine: "elsewhere" } }, managedChoice), { code: "invalid_registration_launch" });
    await assert.rejects(launches.dispatchInput({ ...inputReq, commandId: "input-retired-lifetime", oneshot: "off" }, () => assert.fail()), (e) => e.code === "invalid_registration_launch");

    const ghReq = { ...inputReq, commandId: "needs-github", runId: "run:needs-github", instanceId: "instance:needs-github", requiredCapabilities: ["github", "node"] };
    await assert.rejects(launches.dispatchInput(ghReq, () => assert.fail()), (e) => e.code === "registration_capability_unavailable");
    const showGithub = (caps) => sql("UPDATE data.machine_daemons SET metadata_json=jsonb_set(metadata_json,'{machineResources,hostCapabilities}',$1::jsonb)", [JSON.stringify(caps)]);
    await showGithub(["github"]);
    await assert.rejects(launches.dispatchInput({ ...ghReq, commandId: "needs-github-lost", runId: "run:needs-github-lost", instanceId: "instance:needs-github-lost" }, async ({ candidates }) => { await showGithub([]); return { key: candidates[0].key, model: "model" }; }), (e) => e.code === "registration_capability_unavailable");
    await showGithub(["github"]);
    assert.equal((await launches.dispatchInput(ghReq, managedChoice)).runId, "run:needs-github");
    assert.deepEqual((await sql("SELECT launch_request_json FROM data.registration_launch_intents WHERE command_id='needs-github'")).rows[0].launch_request_json.requiredHostCapabilities, ["github"]);

    const answer = await launches.dispatchInput({ commandId: "answer-1", actorUserId: "caller", channelId: "channel", body: "Wake up", initialMessageId: "message" }, managedChoice);
    const ansPayload = await payloadOf(answer.launchId);
    assert.deepEqual([ansPayload.sourceMessageId, ansPayload.context.initialMessageSource.messageId, ansPayload.exitAfterInitialMessage], ["message", "message", undefined]);

    // Repository launch, optional model, outage rejection codes, eligibility disables, co-writing & page comments
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json,'{workspaceReferences}','["workspace","repo:owner/project"]');
      UPDATE data.space_agent_registration_access SET grant_limits=jsonb_set(grant_limits,'{workspaces}','["workspace","repo:owner/project"]'),
        policy_limits=jsonb_set(policy_limits,'{workspaces}','["workspace","repo:owner/project"]');
      INSERT INTO data.app_connector_connections (space_id,connection_id,version,provider_id,provider_name,status,auth_mode,scopes_json,secret_refs_json,capabilities_json,channel_ids_json,created_by,search_rank_sequence,created_at,updated_at)
        VALUES ('space','space:github',1,'github','GitHub','configured','oauth','[]','[]','[]','[]','owner','repo-catalog',now(),now())`);
    const repoBody = "@codex repo:owner/project";
    await insertMsg("repository", repoBody, { target: { kind: "capability", harness: "codex" } });
    const repository = await launches.dispatchFromMessage({ commandId: "repository", actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", body: repoBody }, async ({ candidates }) => {
      assert.deepEqual(candidates[0].workspaces.find((w) => w.repo), { reference: "repo:owner/project", repo: "owner/project", machineId: "machine", description: "Authorized registered repository" });
      return { key: candidates[0].key, model: "model", workspaceReference: "repo:owner/project" };
    });
    const repoPayload = await payloadOf(repository.prepared[0].launchId);
    assert.deepEqual([repoPayload.remoteRepo, repoPayload.runWorktree, repoPayload.registration.resources.workspaces], ["owner/project", true, ["repo:owner/project"]]);
    assert.match(repoPayload.workspace.managedKey, /^registration-[a-f0-9]{48}$/);
    const repoRunMeta = await runMetaOf(repository.prepared[0].runId);
    assert.equal(repoRunMeta.managedWorkspaceKey, repoPayload.workspace.managedKey);
    assert.notEqual(repoRunMeta.resumeSessionKey, sessionKey);
    assert.equal((await capacity.admit({
      requestId: "repository-admission", key, runId: repository.prepared[0].runId,
      allocationId: repoPayload.registration.allocationId, authorizationDigest: repoPayload.registration.authorizationDigest,
      daemonId: "daemon", connectionEpoch: 1, hostId: "host",
      expectedEnvironmentVersion: repoPayload.registration.environmentVersion, expectedRuntimeModel: repoPayload.registration.runtimeModel,
    })).state, "admitted");
    assert.equal((await launches.dispatchFromMessage({ commandId: "ungranted-repository", actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", body: repoBody },
      async ({ candidates }) => ({ key: candidates[0].key, model: "model", workspaceReference: "repo:other/project" }))).rejected[0].code, "registration_selection_invalid");

    for (const id of ["runtime-default-old-source", "runtime-default-source"]) await insertMsg(id, repoBody, { target: { kind: "capability", harness: "codex" } });
    const chooseDefault = async ({ candidates }) => ({ key: candidates[0].key, model: "", workspaceReference: "repo:owner/project", useRuntimeDefaultModel: true });
    assert.equal((await launches.dispatchFromMessage({ commandId: "runtime-default-before-upgrade", actorUserId: "caller", channelId: "channel", sourceMessageId: "runtime-default-old-source", body: repoBody }, chooseDefault)).prepared.length, 0);
    await addCap("registration_optional_model_v1");
    const defReq = { commandId: "runtime-default", actorUserId: "caller", channelId: "channel", sourceMessageId: "runtime-default-source", body: repoBody };
    const defLaunch = await launches.dispatchFromMessage(defReq, chooseDefault);
    const defPayload = await payloadOf(defLaunch.prepared[0].launchId);
    assert.deepEqual([Object.hasOwn(defPayload.context, "requestedModel"), Object.hasOwn(defPayload.context, "requestedEffort"), defPayload.registration.runtimeModel], [false, false, undefined]);
    assert.equal((await launches.dispatchFromMessage(defReq, () => assert.fail())).prepared[0].launchId, defLaunch.prepared[0].launchId);

    const beforeFailure = Number((await sql("SELECT count(*) AS c FROM data.runs")).rows[0].c);
    for (const code of ["registration_selection_failed", "registration_context_unavailable", "registration_directory_unavailable", "registration_environment_jev_rate_limited", "registration_parameter_jev_auth_failed"]) {
      const f = await launches.dispatchFromMessage({ commandId: `outage-${code}`, actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", body: repoBody },
        async () => { throw code === "registration_selection_failed" ? new Error("private provider payload") : new RegistrationAccessError(code, 503); });
      assert.deepEqual([f.prepared.length, f.rejected[0].code], [0, code]);
      assert.doesNotMatch(JSON.stringify(f), /private provider/);
      assert.equal(Number((await sql("SELECT count(*) AS c FROM data.runs")).rows[0].c), beforeFailure);
    }
    for (const [name, disable, restore] of [
      ["physical-disabled", `UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json,'{enabled}','false')`, `UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json,'{enabled}','true')`],
      ["physical-expired", `UPDATE control.agent_registration_environments SET declaration_json=jsonb_set(declaration_json,'{availableUntil}','"2000-01-01T00:00:00Z"')`, `UPDATE control.agent_registration_environments SET declaration_json=declaration_json-'availableUntil'`],
      ["space-disabled", `UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json,'{routing,enabled}','false')`, `UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json,'{routing,enabled}','true')`],
      ["physical-model-removed", `UPDATE control.agent_registration_environments SET declaration_json=declaration_json||'{"models":["other"],"modelAliases":{"other":"provider/other"}}'::jsonb`, `UPDATE control.agent_registration_environments SET declaration_json=declaration_json||'{"models":["model"],"modelAliases":{"model":"provider/model"}}'::jsonb`],
    ]) {
      await sql(disable);
      const f = await launches.dispatchFromMessage({ commandId: name, actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", body: repoBody }, () => assert.fail());
      assert.equal(f.rejected[0].code, "registration_not_found");
      await sql(restore);
    }

    await sql("INSERT INTO data.page_co_writing (space_id,page_id,conversation_id,started_by_user_id,started_at) VALUES ('space','page','channel','caller',now())");
    await insertMsg("co-write", "@codex write the page with me", { target: { kind: "capability", harness: "codex" } });
    const coWrite = await launches.dispatchFromMessage({ commandId: "co-write", actorUserId: "caller", channelId: "channel", sourceMessageId: "co-write", body: "@codex write the page with me" },
      async ({ candidates, managedWorkspace, managedOnly }) => { assert.deepEqual([managedWorkspace, managedOnly], [true, true]); return { key: candidates[0].key, model: "model" }; });
    assert.equal((await payloadOf(coWrite.prepared[0].launchId)).remoteRepo, undefined);
    await sql("UPDATE data.page_co_writing SET ended_at=now(); INSERT INTO data.page_links VALUES ('space','channel','{\"quote\":\"q\"}',NULL)");
    await insertMsg("comment", "@codex make this shorter", { target: { kind: "capability", harness: "codex" } });
    assert.equal((await launches.dispatchFromMessage({ commandId: "comment", actorUserId: "caller", channelId: "channel", sourceMessageId: "comment", body: "@codex make this shorter" },
      async ({ candidates, managedOnly }) => { assert.equal(managedOnly, true); return { key: candidates[0].key, model: "model" }; })).prepared.length, 1);
    await sql("UPDATE data.page_links SET resolved_at=now()");

    // 5. Reborn targets, kill targets, managed reborn, stop-fenced reborn, reconnect grace, switchTargetFacts, wake model/effort, handoff
    const controlSql = await readMigrationSql("0011_expand_space_control_authority.sql");
    await sql(controlSql.match(/CREATE TABLE control\.channel_space_directory \([\s\S]*?\n\);/u)[0]);
    await sql(`INSERT INTO control.postgres_shards VALUES ('test','active','test',now(),now());
      INSERT INTO control.space_placement VALUES ('space','test',1,'active',NULL,'test',now(),now());
      INSERT INTO control.channel_space_routes VALUES ('channel','space','test',1,1,'active',now())`);
    const rt = new PostgresRuntimeRepository(database);
    const replayOrdinal = Number((await sql("SELECT channel_instance_id FROM data.instances WHERE instance_id=$1", [replay.instanceId])).rows[0].channel_instance_id);
    const rebornTarget = await rt.getChannelAgentRebornTarget({ requestId: "reborn-target", channelId: "channel", agentName: "Codex", channelInstanceId: replayOrdinal, actorUserId: "caller" });
    assert.deepEqual([rebornTarget.target.instanceId, rebornTarget.target.agentName], [replay.instanceId, "Codex"]);
    for (const l of [pinnedLaunch, parameterLaunch]) {
      const ord = Number((await sql("SELECT channel_instance_id FROM data.instances WHERE instance_id=$1", [l.instanceId])).rows[0].channel_instance_id);
      assert.equal((await rt.getChannelAgentRebornTarget({ requestId: "pinned-target", channelId: "channel", agentName: "Codex", actorUserId: "caller", channelInstanceId: ord })).target.launchMachineId, "machine");
    }
    const killTarget = (await rt.listChannelAgentKillTargets({ requestId: "kill-targets", channelId: "channel", actorUserId: "caller" })).targets.find((t) => t.instanceId === replay.instanceId);
    assert.deepEqual([killTarget.agentId, killTarget.runId, killTarget.mentionTarget, killTarget.machineOwnerUserId, killTarget.machineId, killTarget.hostId],
      [replay.instanceId, replay.runId, `Codex:${replayOrdinal}`, "owner", "machine", "renamed-host"]);

    await sql("UPDATE data.runs SET status='failed' WHERE run_id=$1", [managed.runId]);
    const managedResumeInput = { commandId: "managed-reborn", actorUserId: "caller", channelId: "channel", sourceMessageId: "managed-reborn-message", sourceInstanceId: managed.instanceId, prompt: "resume the page" };
    for (const [name, disable, restore, code] of [
      ["capability", `UPDATE data.machine_daemons SET capabilities_json=capabilities_json-'registration_managed_v1'`, `UPDATE data.machine_daemons SET capabilities_json=capabilities_json||'["registration_managed_v1"]'::jsonb`, "registration_managed_route_unavailable"],
      ["offline", `UPDATE data.machine_daemons SET status='offline'`, `UPDATE data.machine_daemons SET status='online'`, "registration_daemon_offline"],
      ["revoked", `UPDATE data.space_agent_registration_access SET grant_state='revoked'`, `UPDATE data.space_agent_registration_access SET grant_state='active'`, "registration_revoked"],
      ["missing-key", `UPDATE data.runs SET metadata_json=metadata_json-'managedWorkspaceKey' WHERE run_id='run:space-input'`, `UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}',to_jsonb($1::text)) WHERE run_id='run:space-input'`, "registration_workspace_or_daemon_unavailable"],
      ["changed-key", `UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}','"another-directory"') WHERE run_id='run:space-input'`, `UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}',to_jsonb($1::text)) WHERE run_id='run:space-input'`, "reborn_source_changed"],
    ]) {
      await sql(disable);
      await assert.rejects(reborn.prepare({ ...managedResumeInput, commandId: `managed-${name}` }), (e) => e.code === code, name);
      await sql(restore, name.endsWith("key") ? [inputPayload.workspace.managedKey] : []);
    }
    await sql("UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}','\"bad.key\"'),workspace_canonical_cwd='.xmatrix-management/bad.key' WHERE run_id=$1", [managed.runId]);
    await assert.rejects(reborn.prepare({ ...managedResumeInput, commandId: "managed-invalid-key" }), (e) => e.code === "reborn_source_changed");
    await sql("UPDATE data.runs SET metadata_json=jsonb_set(metadata_json,'{managedWorkspaceKey}',to_jsonb($2::text)),workspace_canonical_cwd=$3 WHERE run_id=$1", [managed.runId, inputPayload.workspace.managedKey, inputPayload.workspace.canonicalCwd]);
    const resumedManaged = await reborn.advance({ intentId: (await reborn.prepare(managedResumeInput)).intentId, actorUserId: "caller", channelId: "channel" });
    assert.deepEqual([resumedManaged.state, resumedManaged.instanceId, resumedManaged.spawnPayload.workspace.managedKey, resumedManaged.spawnPayload.resumeSessionKey],
      ["prepared", managed.instanceId, inputPayload.workspace.managedKey, inputPayload.resumeSessionKey]);

    const preparedReborn = await reborn.prepare({ commandId: "reborn", actorUserId: "caller", channelId: "channel", sourceMessageId: "message", sourceInstanceId: replay.instanceId, prompt: "continue" });
    assert.equal(preparedReborn.state, "waiting");
    assert.equal((await reborn.prepare({ commandId: "reborn", actorUserId: "caller", channelId: "channel", sourceMessageId: "message", sourceInstanceId: replay.instanceId, prompt: "continue" })).reused, true);
    assert.equal((await reborn.advance({ intentId: preparedReborn.intentId, actorUserId: "caller", channelId: "channel" })).state, "waiting");
    const rIntent = (await sql("SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1", [preparedReborn.intentId])).rows[0];
    assert.equal(rIntent.stop_payload_json.agentId, replay.instanceId);
    const predMeta = await runMetaOf(replay.runId);
    await sql("UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [replay.runId, {
      daemonStopEvidence: { schemaVersion: 1, kind: "stop_succeeded", runId: replay.runId, executionKey: predMeta.executionKey, machineId: "machine", hostId: "host", controlId: rIntent.stop_control_id, completedAt: new Date().toISOString() },
    }]);
    const advancedReborn = await reborn.advance({ intentId: preparedReborn.intentId, actorUserId: "caller", channelId: "channel" });
    assert.deepEqual([advancedReborn.state, advancedReborn.spawnPayload.identityId, advancedReborn.spawnPayload.resume, advancedReborn.spawnPayload.context.requestedModel],
      ["prepared", replay.instanceId, true, "provider/model"]);
    const headSeq = (await sql("SELECT MAX(timeline_sequence)::bigint AS s FROM data.messages WHERE space_id='space' AND channel_id='channel'")).rows[0].s;
    assert.equal(String((await sql("SELECT acknowledged_sequence FROM data.delivery_cursors WHERE space_id='space' AND subject_id=$1 AND channel_id='channel'", [`agent:${replay.instanceId}`])).rows[0]?.acknowledged_sequence), String(headSeq));

    // Reconnect grace, switchTargetFacts, elsewhere machines, wake model/effort, native switchback
    const cold = await launches.dispatchInput({ commandId: "local-runtime-default", actorUserId: "caller", channelId: "channel", body: "Continue in the registered directory" },
      async ({ candidates }) => ({ key: candidates[0].key, model: "", workspaceReference: "workspace", useRuntimeDefaultModel: true }));
    await sql("UPDATE data.runs SET status='failed' WHERE run_id=$1", [cold.runId]);
    await sql("UPDATE data.machine_daemons SET status='offline'");
    await assert.rejects(() => reborn.prepare({ commandId: "default-reborn-offline", actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", sourceInstanceId: cold.instanceId, prompt: "continue" }),
      (e) => e.code === "registration_daemon_offline" && e.status === 409);
    await sql("UPDATE data.machine_daemons SET updated_at=now()-interval '30 seconds'");
    const reconnecting = await launches.dispatchInput({ commandId: "reconnecting-daemon", actorUserId: "caller", channelId: "channel", body: "Continue" },
      async ({ candidates }) => ({ key: candidates[0].key, model: "", workspaceReference: "workspace", useRuntimeDefaultModel: true }));
    const waiting = (await sql("SELECT r.metadata_json->'machineReconnect' AS rec,l.control_id FROM data.runs r JOIN data.agent_launches l ON l.run_id=r.run_id WHERE r.run_id=$1", [reconnecting.runId])).rows[0];
    assert.equal(waiting.rec.controlId, waiting.control_id);
    assert.ok(Math.abs(Date.parse(waiting.rec.waitUntil) - (Date.now() + 270_000)) < 15_000);
    await sql("UPDATE data.runs SET status='failed' WHERE run_id=$1", [reconnecting.runId]);
    await sql("UPDATE data.machine_daemons SET updated_at=now()-interval '3 minutes'");
    await assert.rejects(() => launches.dispatchInput({ commandId: "offline-past-grace", actorUserId: "caller", channelId: "channel", body: "Continue" }, () => assert.fail()),
      (e) => e.code === "registration_daemon_offline" && e.status === 409);
    await sql("UPDATE data.machine_daemons SET status='online'");

    await sql("UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1", [cold.instanceId, {
      model: "provider/model", modelsObservedAt: new Date().toISOString(),
      models: [{ model: "provider/model", displayName: "Model", isDefault: true, quotaScopes: ["Model"] }, { model: "provider/other", displayName: "Other" }],
    }]);
    const coldRow = (await sql("SELECT i.channel_instance_id,r.status FROM data.instances i JOIN data.runs r ON r.run_id=i.run_id WHERE i.instance_id=$1", [cold.instanceId])).rows[0];
    const sw = await reborn.switchTargetFacts({ commandId: "switch-target", channelId: "channel", ordinal: Number(coldRow.channel_instance_id) });
    assert.deepEqual([sw.instanceId, sw.currentModel, sw.declaredModels, sw.modelCatalog.map((r) => r.model)], [cold.instanceId, "provider/model", undefined, ["provider/model", "provider/other"]]);
    assert.equal(await reborn.switchTargetFacts({ commandId: "switch-missing", channelId: "channel", ordinal: 9999 }), undefined);

    // Elsewhere online machine offer only for remoteRepo Runs
    await sql(`INSERT INTO control.machine_execution_capacity SELECT (jsonb_populate_record(NULL::control.machine_execution_capacity,to_jsonb(s)||'{"machine_id":"machine-2"}'::jsonb)).* FROM control.machine_execution_capacity s WHERE s.machine_id='machine';
      INSERT INTO data.agent_registrations SELECT (jsonb_populate_record(NULL::data.agent_registrations,to_jsonb(s)||'{"machine_id":"machine-2"}'::jsonb)).* FROM data.agent_registrations s WHERE s.machine_id='machine' AND s.harness='codex';
      INSERT INTO data.space_agent_registrations SELECT (jsonb_populate_record(NULL::data.space_agent_registrations,to_jsonb(s)||'{"machine_id":"machine-2"}'::jsonb)).* FROM data.space_agent_registrations s WHERE s.machine_id='machine' AND s.harness='codex';
      INSERT INTO data.space_agent_registration_access SELECT (jsonb_populate_record(NULL::data.space_agent_registration_access,to_jsonb(s)||'{"machine_id":"machine-2"}'::jsonb)).* FROM data.space_agent_registration_access s WHERE s.machine_id='machine' AND s.harness='codex';
      INSERT INTO control.agent_registration_environments SELECT (jsonb_populate_record(NULL::control.agent_registration_environments,to_jsonb(s)||'{"machine_id":"machine-2"}'::jsonb)).* FROM control.agent_registration_environments s WHERE s.machine_id='machine' AND s.harness='codex';
      INSERT INTO data.machine_daemons SELECT (jsonb_populate_record(NULL::data.machine_daemons,to_jsonb(s)||'{"machine_id":"machine-2","daemon_id":"daemon-2","status":"online"}'::jsonb)).* FROM data.machine_daemons s WHERE s.machine_id='machine' LIMIT 1;
      INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ('owner','machine','build-box'),('owner','machine-2','spare-box');
      INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json) VALUES ('owner','registration:machine-2:codex',60,statement_timestamp()-interval '1 second',statement_timestamp()+interval '5 minutes','provider','[{"usedPercent":40}]');
      UPDATE control.agent_registration_environments SET declaration_json=declaration_json-'quotaPoolId' WHERE machine_id='machine-2'`);
    const elsewhere = () => reborn.switchTargetFacts({ commandId: `sw-${Math.random()}`, channelId: "channel", ordinal: Number(coldRow.channel_instance_id) });
    assert.deepEqual([(await elsewhere()).machineName, (await elsewhere()).elsewhere], ["build-box", undefined]);
    await sql("UPDATE data.runs SET metadata_json=metadata_json||'{\"remoteRepo\":\"acme/app\"}' WHERE run_id=$1", [cold.runId]);
    assert.deepEqual((await elsewhere()).elsewhere.map((m) => [m.machineName, m.usage.quotaUsages.length]), [["spare-box", 1]]);
    await sql("UPDATE data.machine_daemons SET status='offline' WHERE daemon_id='daemon-2'");
    assert.equal((await elsewhere()).elsewhere, undefined);
    await sql("UPDATE data.runs SET metadata_json=metadata_json-'remoteRepo' WHERE run_id=$1", [cold.runId]);
    await sql(`DELETE FROM control.registration_quota_observations WHERE quota_pool_id='registration:machine-2:codex';
      DELETE FROM data.machine_daemons WHERE daemon_id='daemon-2';
      DELETE FROM data.machines WHERE owner_user_id='owner' AND machine_id IN ('machine','machine-2');
      DELETE FROM control.agent_registration_environments WHERE machine_id='machine-2';
      DELETE FROM data.space_agent_registration_access WHERE machine_id='machine-2';
      DELETE FROM data.space_agent_registrations WHERE machine_id='machine-2';
      DELETE FROM data.agent_registrations WHERE machine_id='machine-2';
      DELETE FROM control.machine_execution_capacity WHERE machine_id='machine-2'`);

    const factsOf = (id) => reborn.continuationModelFacts({ commandId: id, channelId: "channel", sourceInstanceId: cold.instanceId });
    assert.equal(await factsOf("cf-declared"), undefined);
    const declaredConfig = (await sql("SELECT configuration_json FROM data.space_agent_registrations WHERE harness='codex'")).rows[0].configuration_json;
    await sql("UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(configuration_json-'model','{routing,models}','[]') WHERE harness='codex'");
    const facts = await factsOf("cf");
    assert.deepEqual([facts.models, facts.modelCatalog.map((r) => [r.model, r.quotaScopes]), facts.supportsNativeModel], [[], [["provider/model", ["Model"]], ["provider/other", undefined]], undefined]);

    const rested = (await sql("SELECT status,rest_state FROM data.instances WHERE instance_id=$1", [cold.instanceId])).rows[0];
    await sql("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1", [cold.instanceId]);
    assert.deepEqual(await reborn.chooseWakeModel({ commandId: "wm-u", channelId: "channel", instanceId: cold.instanceId, model: "unknown" }), { offers: ["provider/model", "provider/other"] });
    assert.deepEqual(await reborn.chooseWakeModel({ commandId: "wm-o", channelId: "channel", instanceId: cold.instanceId, model: "Other" }), { selected: "provider/other" });
    await assert.rejects(() => reborn.prepare({ commandId: "wm-reborn", actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", sourceInstanceId: cold.instanceId, prompt: "continue" }), (e) => e.code === "registration_workspace_or_daemon_unavailable");
    await sql("UPDATE data.instances SET rest_state=NULL WHERE instance_id=$1", [cold.instanceId]);
    await assert.rejects(() => reborn.chooseWakeModel({ commandId: "wm-nr", channelId: "channel", instanceId: cold.instanceId, model: "Other" }), (e) => e.code === "instance_not_resting");
    await sql("UPDATE data.runs SET metadata_json=metadata_json-'wakeRuntimeModel' WHERE run_id=$1", [cold.instanceId]);
    await sql("UPDATE data.instances SET status=$2,rest_state=$3 WHERE instance_id=$1", [cold.instanceId, rested.status, rested.rest_state]);

    const switched = { commandId: "default-reborn", actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", sourceInstanceId: cold.instanceId, prompt: "continue", preferredRuntimeModel: "provider/other" };
    await assert.rejects(() => reborn.prepare(switched), (e) => e.code === "registration_workspace_or_daemon_unavailable");
    await addCap("registration_native_model_v1");
    assert.equal((await factsOf("cf-capable")).supportsNativeModel, true);
    const defReborn = await reborn.prepare(switched);
    const coldSucc = await reborn.advance({ intentId: defReborn.intentId, actorUserId: "caller", channelId: "channel" });
    assert.equal(coldSucc.spawnPayload.context.preferredModel, "provider/other");
    const switchedRun = async (id) => (await sql("SELECT metadata_json->>'preferredRuntimeModel' AS model,metadata_json->'originalRuntimeModel' AS original FROM data.runs WHERE run_id=$1", [id])).rows[0];
    assert.deepEqual(await switchedRun(defReborn.intentId), { model: "provider/other", original: "" });

    const resumeAgain = async (reqId, scopedUsed) => {
      await sql("UPDATE data.agent_reborn_intents SET state='spawned' WHERE source_instance_id=$1 AND state='prepared'", [cold.instanceId]);
      await sql("UPDATE data.runs SET status='failed' WHERE run_id=(SELECT run_id FROM data.instances WHERE instance_id=$1)", [cold.instanceId]);
      const week = new Date(Date.now() + 4 * 86_400_000).toISOString();
      await sql("DELETE FROM control.registration_quota_observations");
      await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source,windows_json,scoped_windows_json,scoped_observed_at,scoped_expires_at)
        SELECT owner_user_id,COALESCE(NULLIF(btrim(declaration_json->>'quotaPoolId'),''),'registration:'||machine_id||':'||harness),45,statement_timestamp()-interval '1 second',
          statement_timestamp()+interval '10 minutes','provider',$1::jsonb,$2::jsonb,statement_timestamp()-interval '1 second',$3::timestamptz
        FROM control.agent_registration_environments WHERE harness='codex'`,
      [JSON.stringify([{ label: "1w", usedPercent: 55, resetAt: week }]), JSON.stringify([{ label: "1w", usedPercent: scopedUsed, resetAt: week, scope: "Model" }]), week]);
      const req = { commandId: `resume-${reqId}`, actorUserId: "caller", channelId: "channel", sourceMessageId: "message", sourceInstanceId: cold.instanceId, prompt: "continue", declarationRequestId: reqId };
      const p = await reborn.prepare(req);
      assert.equal((await reborn.prepare(req)).intentId, p.intentId);
      return { context: (await reborn.advance({ intentId: p.intentId, actorUserId: "caller", channelId: "channel" })).spawnPayload.context, run: await switchedRun(p.intentId) };
    };
    assert.equal((await resumeAgain("message", 100)).context.preferredModel, "provider/other");
    assert.deepEqual((await resumeAgain("used-up", 10)).run, { model: null, original: null });
    await sql("DELETE FROM control.registration_quota_observations");
    await sql("UPDATE data.space_agent_registrations SET configuration_json=$1::jsonb WHERE harness='codex'", [JSON.stringify(declaredConfig)]);

    // 6. Handoff to Grok, return reborn, connector repos, pooled repo reborn & handoff return
    await registerHarness("grok", {
      displayName: "Grok", grantCmd: "grant-grok", envCmd: "environment-grok",
      config: { workspaceReferences: ["workspace"], secretReferences: [], model: "model", routing: { schemaVersion: 1, enabled: true, models: ["model"], description: "test", maxConcurrent: 4 } },
      environment: { schemaVersion: 1, enabled: true, models: ["model"], modelAliases: { model: "provider/model" }, description: "", availability: "unattended", maxConcurrent: 4, capabilities: [], launch: { runtime: "/opt/grok/bin/grok", runtimeArgs: [] } },
    });
    const handoffSource = await launches.dispatchInput({ commandId: "handoff-source", actorUserId: "caller", channelId: "channel", body: "Work" },
      async ({ candidates }) => ({ key: candidates.find((c) => c.key.harness === "codex").key, model: "model", workspaceReference: "workspace" }));
    await sql("UPDATE data.runs SET status='running' WHERE run_id=$1", [handoffSource.runId]);
    const handoff = await reborn.prepareHandoff({ commandId: "handoff", actorUserId: "caller", channelId: "channel", sourceMessageId: "message", sourceInstanceId: handoffSource.instanceId, successorHarness: "grok", prompt: "continue" });
    const hIntent = (await sql("SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1", [handoff.intentId])).rows[0];
    assert.equal(hIntent.stop_payload_json.preserveInstanceForReborn, true);
    const hPred = await runMetaOf(handoffSource.runId);
    await sql("UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [handoffSource.runId, {
      daemonStopEvidence: { schemaVersion: 1, kind: "stop_succeeded", runId: handoffSource.runId, executionKey: hPred.executionKey, machineId: "machine", hostId: "host", controlId: hIntent.stop_control_id, completedAt: new Date().toISOString() },
    }]);
    const handedOff = await reborn.advance({ intentId: handoff.intentId, actorUserId: "caller", channelId: "channel" });
    assert.notEqual(handedOff.instanceId, handoffSource.instanceId);
    const fencedSrc = (await sql("SELECT metadata_json,updated_at FROM data.runs WHERE run_id=$1", [handoffSource.runId])).rows[0];
    assert.equal(fencedSrc.metadata_json.instanceHandoff.successorInstanceId, handedOff.instanceId);
    assert.equal(fencedSrc.updated_at.toISOString(), fencedSrc.metadata_json.instanceHandoff.transferredAt);

    const hReplay = { commandId: "handoff-replay", actorUserId: "caller", channelId: "channel", sourceMessageId: "message", sourceInstanceId: handoffSource.instanceId, prompt: "continue" };
    assert.deepEqual(await reborn.prepareHandoff({ ...hReplay, successorHarness: "grok" }), { entityId: handedOff.instanceId, intentId: handoff.intentId, state: "prepared", reused: true });
    assert.deepEqual(await reborn.prepareAutoHandoff(hReplay), { outcome: "handed_off", intentId: handoff.intentId, state: "prepared", refusals: [] });
    assert.equal((await reborn.prepareAutoHandoff({ ...hReplay, sourceMessageId: "another" })).outcome, "source_transferred");
    const retained = (await sql("SELECT * FROM data.instances WHERE instance_id=$1", [handoffSource.instanceId])).rows[0];
    assert.equal(retained.rest_state, "stopped");
    await sql("UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1", [handoff.intentId]);
    await sql("UPDATE data.runs SET status='running' WHERE run_id=$1", [handedOff.runId]);
    await sql("UPDATE data.instances SET status='online' WHERE instance_id=$1", [handedOff.instanceId]);
    const retPrep = await reborn.prepare({ commandId: "return-handoff", actorUserId: "caller", channelId: "channel", sourceMessageId: "return-message", sourceInstanceId: handoffSource.instanceId, prompt: "resume" });
    const returned = await reborn.advance({ intentId: retPrep.intentId, actorUserId: "caller", channelId: "channel" });
    assert.deepEqual([returned.instanceId, returned.spawnPayload.resume, returned.spawnPayload.handoffTransfer], [handoffSource.instanceId, true, undefined]);
    assert.equal((await sql("SELECT status FROM data.runs WHERE run_id=$1", [handedOff.runId])).rows[0].status, "running");

    // Connector repos + self-checkout + pooled slot reborn & handoff transfer
    let catalogEnabled = true, catalogReads = 0;
    const connectorLaunches = new PostgresRegistrationLaunchRepository(database, database, placement, async (actor) => {
      catalogReads++; assert.equal(actor, "caller");
      return catalogEnabled ? { repositories: ["owner/shared"], descriptions: { "owner/shared": "Shared model inference gateway" } } : undefined;
    });
    const connectorBody = "@codex repo:owner/shared";
    await insertMsg("connector-repository", connectorBody, { target: { kind: "capability", harness: "codex" } });
    const connectorInput = { commandId: "connector-repository", actorUserId: "caller", channelId: "channel", sourceMessageId: "connector-repository", body: connectorBody };
    const connected = await connectorLaunches.dispatchFromMessage(connectorInput, async ({ candidates }) => {
      assert.ok(candidates[0].workspaces.some((i) => i.reference === "repo:owner/shared"));
      return { key: candidates[0].key, model: "model", workspaceReference: "repo:owner/shared" };
    });
    assert.equal(catalogReads, 0);
    await connectorLaunches.readHarnessToStart({ actorUserId: "caller", body: "Fix inference" }, async ({ candidates }) => {
      assert.equal(candidates[0].workspaces.find((i) => i.repo === "owner/shared").description, "Shared model inference gateway");
      return { key: candidates[0].key, model: "model", workspaceReference: "repo:owner/shared" };
    });
    const readsBefore = catalogReads;
    await addCap("run_repo_checkout_v1");
    await connectorLaunches.readHarnessToStart({ actorUserId: "caller", body: "Fix inference" }, async ({ candidates }) => {
      assert.ok(!candidates[0].workspaces.some((i) => i.repo));
      return { key: candidates[0].key, model: "model" };
    });
    assert.equal(catalogReads, readsBefore);
    await sql("UPDATE data.machine_daemons SET capabilities_json=capabilities_json-'run_repo_checkout_v1'");
    const connectorRun = connected.prepared[0];
    const readAdmission = () => database.transaction({}, (tx) => requireRunRegistrationAccess(tx, { runId: connectorRun.runId, channelId: "channel", phase: "admission", error: (c, s) => new RegistrationAccessError(c, s) }));
    assert.deepEqual((await readAdmission()).resources.workspaces, ["repo:owner/shared"]);

    // Pooled slot retention & handoff transfer
    const repoRunId = repository.prepared[0].runId;
    const repoInstanceId = (await sql("SELECT instance_id FROM data.instances WHERE run_id=$1", [repoRunId])).rows[0].instance_id;
    const repoPred = await runMetaOf(repoRunId);
    const repoPool = { repoIdentity: "github.com/owner/project", repoKeyId: "b".repeat(64), slotId: "c".repeat(32) };
    const repoReborn = { commandId: "repo-reborn", actorUserId: "caller", channelId: "channel", sourceMessageId: "repository", sourceInstanceId: repoInstanceId, prompt: "continue" };
    await sql("UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [repoRunId, { repoPool: { ...repoPool, slotId: "not-a-slot" } }]);
    await assert.rejects(() => reborn.prepare(repoReborn), (e) => e.code === "registration_reborn_repo_pool_invalid");
    await sql("UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [repoRunId, { repoPool }]);
    const repoPrep = await reborn.prepare(repoReborn);
    const repoIntent = (await sql("SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1", [repoPrep.intentId])).rows[0];
    assert.equal(repoIntent.stop_payload_json.worktreeDisposition, "retain");
    await sql("UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [repoRunId, {
      daemonStopEvidence: { schemaVersion: 1, kind: "stop_succeeded", runId: repoRunId, executionKey: repoPred.executionKey, machineId: "machine", hostId: "host", controlId: repoIntent.stop_control_id, completedAt: new Date().toISOString() },
    }]);
    const repoAdv = await reborn.advance({ intentId: repoPrep.intentId, actorUserId: "caller", channelId: "channel" });
    assert.deepEqual({ repoIdentity: repoAdv.spawnPayload.repoIdentity, repoKeyId: repoAdv.spawnPayload.repoKeyId, slotId: repoAdv.spawnPayload.slotId }, repoPool);

    await sql("UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1", [repoPrep.intentId]);
    await sql("UPDATE data.runs SET status='stopped',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [repoAdv.runId, { repoPool }]);
    const pooledH = await reborn.prepareHandoff({ commandId: "pooled-handoff", actorUserId: "caller", channelId: "channel", sourceMessageId: "pooled-handoff-message", sourceInstanceId: repoInstanceId, successorHarness: "grok", prompt: "continue" });
    const pooledSucc = await reborn.advance({ intentId: pooledH.intentId, actorUserId: "caller", channelId: "channel" });
    await sql("UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1", [pooledH.intentId]);
    await sql("UPDATE data.runs SET status='running',metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [pooledSucc.runId, { repoPool }]);
    await sql("UPDATE data.instances SET status='online' WHERE instance_id=$1", [pooledSucc.instanceId]);
    const pooledRes = await reborn.advance({ intentId: (await reborn.prepare({ commandId: "pooled-handoff-resume", actorUserId: "caller", channelId: "channel", sourceMessageId: "pooled-resume-message", sourceInstanceId: repoInstanceId, prompt: "resume" })).intentId, actorUserId: "caller", channelId: "channel" });
    assert.deepEqual([pooledRes.instanceId, pooledRes.spawnPayload.handoffTransfer, pooledRes.spawnPayload.handoffSourceInstanceId, pooledRes.spawnPayload.slotId],
      [repoInstanceId, true, pooledSucc.instanceId, repoPool.slotId]);

    // 7. Disconnected connector still wakes resting Instances; quota/disabled/signed-out/wake-effort/lock-share/sleep-cycles
    await sql("UPDATE data.app_connector_connections SET version=2,status='disconnected'");
    catalogEnabled = false;
    assert.deepEqual((await readAdmission()).resources.workspaces, ["repo:owner/shared"]);
    const sleeper = await connectorLaunches.dispatchInput({ commandId: "cwd-after-disconnect", actorUserId: "caller", channelId: "channel", body: "Use local" },
      async ({ candidates }) => ({ key: candidates[0].key, model: "model", workspaceReference: "workspace" }));
    const repoSleeper = connectorRun;
    await sql("UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb WHERE run_id=$1", [repoSleeper.runId, { connectorRepositoryAuthorization: { connectionId: "space:github", connectionVersion: 1, repository: "owner/shared" } }]);
    for (const t of [sleeper, repoSleeper]) {
      await sql("UPDATE data.runs SET status='exited' WHERE run_id=$1", [t.runId]);
      await sql("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1", [t.instanceId]);
    }
    await sql(`INSERT INTO control.registration_quota_observations (owner_user_id,quota_pool_id,remaining,observed_at,expires_at,source)
      SELECT DISTINCT owner_user_id,COALESCE(NULLIF(btrim(declaration_json->>'quotaPoolId'),''),'registration:'||machine_id||':'||harness),0,
        statement_timestamp()-interval '1 second',statement_timestamp()+interval '1 hour','daemon'
      FROM control.agent_registration_environments
      ON CONFLICT (owner_user_id,quota_pool_id) DO UPDATE SET remaining=0,source='daemon',observed_at=EXCLUDED.observed_at,expires_at=EXCLUDED.expires_at,windows_json=NULL`);
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-after-live", channelId: "channel", sourceMessageId: "doc-comment:thread:2", excludeInstanceIds: [sleeper.instanceId] })).refused.map((i) => i.instanceId), [repoSleeper.instanceId]);
    const usedUp = await reborn.wakeResting({ commandId: "wake-used-up", channelId: "channel", sourceMessageId: "used-up" });
    assert.deepEqual(usedUp.woken, []);
    assert.deepEqual(usedUp.refused.map((i) => [i.code, i.permanent]), [["registration_quota_exhausted", false], ["registration_quota_exhausted", false]]);

    await sql("UPDATE data.space_agent_registration_access SET policy_state='paused' WHERE harness='codex'");
    const disWake = await reborn.wakeResting({ commandId: "wake-disabled", channelId: "channel", sourceMessageId: "disabled", targetInstanceId: sleeper.instanceId });
    assert.deepEqual(disWake.refused.map((i) => [i.code, i.permanent]), [["registration_disabled", true]]);
    assert.deepEqual((await sql("SELECT rest_state,rest_reason FROM data.instances WHERE instance_id=$1", [sleeper.instanceId])).rows[0], { rest_state: "wake_failed", rest_reason: "registration_disabled" });
    await sql("UPDATE data.space_agent_registration_access SET policy_state='enabled' WHERE harness='codex'; UPDATE control.registration_quota_observations SET remaining=50,windows_json=NULL,scoped_windows_json=NULL");
    await sql("UPDATE data.instances SET rest_state='sleeping',rest_reason=NULL WHERE instance_id=$1", [sleeper.instanceId]);

    // Signed-out Run & inventory vs targeted wake & explicit sign-in
    const signedOutAt = new Date(Date.now() - 5_000).toISOString();
    await sql("UPDATE data.runs SET metadata_json=metadata_json||$2::jsonb,finished_at=$3::timestamptz WHERE run_id=$1", [sleeper.runId, { invocationProgress: { operationFailure: { code: "harness_signed_out" } } }, signedOutAt]);
    const setHarnesses = (items) => sql("UPDATE data.machine_daemons SET metadata_json=jsonb_set(COALESCE(metadata_json,'{}'::jsonb),'{harnesses}',$1::jsonb)", [JSON.stringify({ schemaVersion: 1, capturedAt: new Date().toISOString(), items })]);
    await setHarnesses([{ id: "codex", installed: true, probeStatus: "ok", version: "1.0.0", login: "signed_in" }]);
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-b-so", channelId: "channel", sourceMessageId: "b-so" })).woken.map((i) => i.instanceId), [repoSleeper.instanceId]);
    await sql("DELETE FROM data.agent_reborn_intents WHERE source_instance_id=$1", [repoSleeper.instanceId]);
    await setHarnesses([{ id: "codex", installed: true, probeStatus: "ok", version: "1.0.0", login: "signed_out" }]);
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-b-inv", channelId: "channel", sourceMessageId: "b-inv" })).woken, []);
    assert.deepEqual((await reborn.wakeResting({ commandId: "wake-t-so", channelId: "channel", sourceMessageId: "t-so", targetInstanceId: sleeper.instanceId })).woken.map((i) => i.instanceId), [sleeper.instanceId]);
    await sql("DELETE FROM data.agent_reborn_intents WHERE source_instance_id=$1", [sleeper.instanceId]);
    await setHarnesses([{ id: "codex", installed: true, probeStatus: "ok", version: "1.0.0", login: "signed_in", observedAt: new Date().toISOString() }]);
    assert.equal((await reborn.wakeResting({ commandId: "wake-b-in", channelId: "channel", sourceMessageId: "b-in" })).woken.length, 2);
    await sql("DELETE FROM data.agent_reborn_intents WHERE source_instance_id=ANY($1)", [[sleeper.instanceId, repoSleeper.instanceId]]);
    await sql("UPDATE data.runs SET metadata_json=metadata_json-'invocationProgress' WHERE run_id=$1", [sleeper.runId]);

    // Wake model fallback + wake effort + HUB-G0 FOR SHARE channel lock + multi-cycle sleep
    const week = new Date(Date.now() + 4 * 86_400_000).toISOString();
    await sql(`UPDATE control.registration_quota_observations SET source='provider',remaining=45,windows_json=$1::jsonb,scoped_windows_json=$2::jsonb,scoped_observed_at=observed_at,scoped_expires_at=$3::timestamptz`,
      [JSON.stringify([{ label: "1w", usedPercent: 55, resetAt: week }]), JSON.stringify([{ label: "1w", usedPercent: 100, resetAt: week, scope: "Fable" }]), week]);
    await sql("UPDATE data.instances SET presentation_json=$2::jsonb WHERE instance_id=$1", [sleeper.instanceId, { model: "provider/other", modelsObservedAt: new Date().toISOString(), models: [{ model: "provider/model", displayName: "Fable 5.2", quotaScopes: ["Fable"] }, { model: "provider/other" }] }]);
    await sql("UPDATE data.runs SET metadata_json=metadata_json||'{\"wakeRuntimeModel\":\"provider/model\",\"wakeRuntimeModelSource\":\"statement\"}' WHERE run_id=$1", [sleeper.runId]);
    assert.deepEqual(await reborn.chooseWakeEffort({ commandId: "wake-effort", channelId: "channel", instanceId: sleeper.instanceId, effort: "high" }), { selected: "high" });

    let probed = false;
    const observed = new PostgresRegistrationRebornRepository({
      ...database,
      transaction: (ctx, fn) => database.transaction(ctx, async (tx) => {
        const val = await fn(tx);
        if (ctx.operation === "registration.wake.prepare") {
          await sql("SELECT 1 FROM data.channels WHERE channel_id='channel' FOR SHARE NOWAIT");
          await assert.rejects(sql("SELECT 1 FROM data.channels WHERE channel_id='channel' FOR UPDATE NOWAIT"), { code: "55P03" });
          probed = true;
        }
        return val;
      }),
    }, database, placement);
    const targeted = await observed.wakeResting({ commandId: "wake-message", channelId: "channel", sourceMessageId: "message", targetInstanceId: sleeper.instanceId, prompt: "codeword?" });
    assert.equal(probed, true);
    assert.equal(targeted.dropped[0].model, "provider/model");
    await sql("DELETE FROM control.registration_quota_observations");
    await insertMsg("event", "event", { authorId: "owner", seq: 42, rawTargets: null });
    const broadcast = await reborn.wakeResting({ commandId: "wake-event", channelId: "channel", sourceMessageId: "event" });
    const repoWakeId = broadcast.woken.find((i) => i.instanceId === repoSleeper.instanceId).intentId;
    const sleeperWakeId = targeted.woken[0].intentId;
    const sleeperIntent = (await sql("SELECT * FROM data.agent_reborn_intents WHERE intent_id=$1", [sleeperWakeId])).rows[0];
    assert.deepEqual([sleeperIntent.actor_user_id, sleeperIntent.stop_required, sleeperIntent.kind, sleeperIntent.spawn_payload_json.context.requestedEffort], ["owner", false, "wake", "high"]);
    await assert.rejects(rt.stopRestingInstances({ requestId: "handoff-pending-wake", channelId: "channel", actorUserId: "caller", handoffSource: { instanceId: sleeper.instanceId, runId: sleeper.runId } }), (e) => e.code === "reborn_pending");

    const quietId = "app:xmatrix:source:space-flows:channel";
    await insertMsg(quietId, "first edit", { authorKind: "system", authorId: "xmatrix", seq: 31, ver: 2, edited: true, rawTargets: null });
    // XMATRIX-HUB-KE regression: a woken Run that connects before reborn-reconcile's spawned ACK
    // must settle its own 'prepared' wake intent on instance_connect and never self-block handoff
    // with 409 reborn_pending.
    await reborn.advance({ intentId: repoWakeId, actorUserId: "owner", channelId: "channel" });
    await sql("UPDATE data.agent_reborn_intents SET lease_owner='coord-1',lease_until=clock_timestamp()+interval '30 seconds' WHERE intent_id=$1", [repoWakeId]);
    // Even if a Run already connected before this fix (status='online', rest_state=NULL while its
    // own wake intent is still 'prepared'), stopRestingInstances must ignore its own birth intent.
    await sql("UPDATE data.instances SET status='online',rest_state=NULL WHERE instance_id=$1 AND run_id=$2", [repoSleeper.instanceId, repoWakeId]);
    assert.deepEqual((await rt.stopRestingInstances({
      requestId: "handoff-own-prepared-wake", channelId: "channel", actorUserId: "caller",
      handoffSource: { instanceId: repoSleeper.instanceId, runId: repoWakeId },
    })).stopped, []);
    await sql("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE instance_id=$1 AND run_id=$2", [repoSleeper.instanceId, repoWakeId]);
    await rt.mutate({ commandId: "connect-woken-repo", actorUserId: "owner", at: new Date().toISOString(), kind: "instance_connect", instanceId: repoSleeper.instanceId });
    const settledWake = (await sql("SELECT state,lease_owner,lease_until FROM data.agent_reborn_intents WHERE intent_id=$1", [repoWakeId])).rows[0];
    assert.deepEqual([settledWake.state, settledWake.lease_owner, settledWake.lease_until], ["spawned", null, null]);
    assert.deepEqual((await rt.stopRestingInstances({
      requestId: "handoff-after-connect-settled-wake", channelId: "channel", actorUserId: "caller",
      handoffSource: { instanceId: repoSleeper.instanceId, runId: repoWakeId },
    })).stopped, []);
    await sql("UPDATE data.runs SET status='exited' WHERE run_id=$1", [repoWakeId]);
    await sql("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE run_id=$1", [repoWakeId]);

    const sleepAgain = async (intentId) => {
      const res = await reborn.advance({ intentId, actorUserId: "owner", channelId: "channel" });
      await sql("UPDATE data.agent_reborn_intents SET state='spawned' WHERE intent_id=$1", [intentId]);
      await sql("UPDATE data.runs SET status='exited' WHERE run_id=$1", [intentId]);
      await sql("UPDATE data.instances SET status='offline',rest_state='sleeping' WHERE run_id=$1", [intentId]);
      return res.spawnPayload;
    };
    const pushEdit = (ver, cmd) => reborn.wakeResting({ commandId: cmd, channelId: "channel", sourceMessageId: quietId, sourceEntityVersion: ver, prompt: `edit ${ver}` });
    const p1 = await pushEdit(2, "push");
    await sleepAgain(p1.woken[0].intentId);
    assert.deepEqual(await pushEdit(2, "new-delivery"), { woken: [], refused: [] });
    await sql("UPDATE data.messages SET entity_version=3,invocation_input_version=3,body_hash=$2 WHERE message_id=$1", [quietId, await digestCanonicalCloneCborV1("second edit")]);
    const p2 = await pushEdit(3, "push");
    assert.equal(p2.woken.length, 1);
    assert.deepEqual((await pushEdit(4, "during-startup")).woken, []);
    await sleepAgain(p2.woken[0].intentId);
    assert.deepEqual(await pushEdit(2, "obsolete"), { woken: [], refused: [] });

    await sql("UPDATE data.instances SET rest_state='stopped' WHERE instance_id=$1", [repoSleeper.instanceId]);
    await sql("UPDATE data.agent_reborn_intents SET state='failed' WHERE intent_id=$1", [sleeperWakeId]);
    const sleeperOrd = (await sql("SELECT channel_instance_id FROM data.instances WHERE instance_id=$1", [sleeper.instanceId])).rows[0].channel_instance_id;
    assert.deepEqual((await rt.stopRestingInstances({ requestId: "rest-stop", channelId: "channel", actorUserId: "caller", mention: `CODEX:${sleeperOrd}` })).stopped.map((i) => i.instanceId), [sleeper.instanceId]);

    // 8. New-user managed cwd, native model catalog, signed-out/billing hold recovery, offline wake, edited blocks v2-v4, isDefault precedence, Norn retry, OpenCode first-use
    await sql(`UPDATE data.space_agent_registrations SET configuration_json=jsonb_set(jsonb_set(configuration_json-'model','{workspaceReferences}','[]'),'{routing,models}','[]') WHERE harness='codex';
      UPDATE data.space_agent_registration_access SET grant_limits=grant_limits||'{"workspaces":[],"models":[]}'::jsonb,policy_limits=policy_limits||'{"workspaces":[],"models":[]}'::jsonb WHERE harness='codex';
      UPDATE data.machine_daemons SET capabilities_json='["registration_launch_v3","registration_optional_model_v1","registration_managed_v1","registration_native_model_v1"]'`);
    const managedMsg = async (id, mention, target, cond = "") => {
      const text = `${mention}${cond} QA`;
      await insertMsg(id, text, { mention, target });
      return { commandId: id, actorUserId: "caller", channelId: "channel", sourceMessageId: id, body: text };
    };
    const chooseNative = async ({ candidates }) => ({ key: candidates.find((c) => c.key.harness === "codex").key, model: "", useRuntimeDefaultModel: true });
    const managedLaunches = [];
    for (const [id, mention, tgt] of [["managed-reg", "@codex", { kind: "registration", key }], ["managed-cap", "@codex", { kind: "capability", harness: "codex" }], ["managed-auto", "@auto", { kind: "auto" }]]) {
      const req = await managedMsg(id, mention, tgt);
      const res = await launches.dispatchFromMessage(req, chooseNative);
      assert.equal(res.prepared.length, 1);
      managedLaunches.push(res.prepared[0]);
      assert.equal((await launches.dispatchFromMessage(req, () => assert.fail())).prepared[0].runId, res.prepared[0].runId);
    }

    await sql("UPDATE data.instances SET presentation_json=jsonb_build_object('models',$2::jsonb,'modelsObservedAt',$3::text) WHERE instance_id=$1", [
      managedLaunches[0].instanceId, JSON.stringify([{ id: "default", model: "codex-large", isDefault: true }, { id: "sonnet", model: "codex-sonnet" }]), new Date().toISOString(),
    ]);
    const prefer = (model) => async ({ candidates }) => ({ key: candidates.find((c) => c.key.harness === "codex").key, model: "", useRuntimeDefaultModel: true, preferredModel: model });
    const nativeRes = await launches.dispatchFromMessage(await managedMsg("native-model", "@codex", { kind: "registration", key }, " model:Sonnet"), prefer("codex-sonnet"));
    assert.equal((await payloadOf(nativeRes.prepared[0].launchId)).context.preferredModel, "codex-sonnet");
    for (const [id, cond, model] of [["native-unlisted", "", "codex-unlisted"], ["native-other", " model:opus", "codex-sonnet"]]) {
      assert.equal((await launches.dispatchFromMessage(await managedMsg(id, "@codex", { kind: "registration", key }, cond), prefer(model))).prepared.length, 0);
    }
    for (const [id, cond] of [["managed-pwd", ' pwd:"/not-authorized"'], ["managed-repo", " repo:other/private"]]) {
      assert.equal((await launches.dispatchFromMessage(await managedMsg(id, "@codex", { kind: "registration", key }, cond), () => assert.fail())).prepared.length, 0);
    }

    // Billing hold + clear + turnSignedOutAt + offline wake reason
    await reborn.holdUsageLimit({ commandId: "billing-hold-1", actorUserId: "owner", channelId: "channel", sourceInstanceId: managedLaunches[0].instanceId, billingRefusal: true });
    assert.equal((await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered.find((c) => c.key.harness === "codex")?.accountBillingRefusal, true);
    assert.equal(await clearRegistrationAccountHold(database, { requestId: "clear-hold-1", ownerUserId: "owner", machineId: "machine", harness: "codex" }), true);
    assert.equal((await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered.find((c) => c.key.harness === "codex")?.accountBillingRefusal, undefined);
    await sql("UPDATE data.runs SET metadata_json=COALESCE(metadata_json,'{}'::jsonb)||jsonb_build_object('turnSignedOutAt',$2::text) WHERE run_id=$1", [managedLaunches[0].runId, new Date(Date.now() + 20_000).toISOString()]);
    assert.equal((await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true })).offered.find((c) => c.key.harness === "codex")?.signedOut, true);
    await sql("UPDATE data.runs SET metadata_json=metadata_json-'turnSignedOutAt' WHERE run_id=$1", [managedLaunches[0].runId]);
    await sql("UPDATE data.machine_daemons SET metadata_json=metadata_json-'harnesses'");

    const away = managedLaunches[0];
    await sql("UPDATE data.runs SET status='exited' WHERE run_id=$1", [away.runId]);
    await sql("UPDATE data.instances SET status='offline',rest_state='interrupted',rest_reason=NULL WHERE instance_id=$1", [away.instanceId]);
    await sql("UPDATE data.machine_daemons SET status='offline'");
    const offWake = await reborn.wakeResting({ commandId: "wake-offline", channelId: "channel", sourceMessageId: "offline-message", targetInstanceId: away.instanceId, prompt: "hello" });
    assert.equal(offWake.refused[0].code, "registration_daemon_offline");
    assert.equal((await runMetaOf(away.runId)).wakeAwaitingMessageId, "offline-message");

    // Edited blocks v2 -> v3 -> v4 + collab + mid-flight race + isDefault precedence
    await sql("UPDATE data.machine_daemons SET status='online'");
    await clearActiveRuns();
    const v2Body = "@antigravity:2:reborn\n\n@codex check daemon";
    await insertMsg("edited-block", v2Body, { seq: 50, ver: 2, edited: true, rawTargets: { entityVersion: 2, bodyHash: await digestCanonicalCloneCborV1(v2Body), targets: [], launch: true, editorUserId: "caller" } });
    const v2L = await launches.dispatchFromMessage({ commandId: "registration-launch:edited-block:v2", actorUserId: "caller", channelId: "channel", sourceMessageId: "edited-block", body: v2Body }, chooseNative);
    assert.equal(v2L.prepared.length, 1);
    const v3Body = `${v2Body}\n\n@codex`, v3Hash = await digestCanonicalCloneCborV1(v3Body);
    await sql("UPDATE data.messages SET body_hash=$1,entity_version=3,invocation_input_version=3,edited_at=now(),agent_invocation_targets_json=$2 WHERE message_id='edited-block'", [v3Hash, { entityVersion: 3, bodyHash: v3Hash, targets: [], launch: true, editorUserId: "caller" }]);
    const v3L = await launches.dispatchFromMessage({ commandId: "registration-launch:edited-block:v3", actorUserId: "caller", channelId: "channel", sourceMessageId: "edited-block", body: v3Body, allowedSummonTexts: ["@codex"] }, chooseNative);
    assert.notEqual(v3L.prepared[0].launchId, v2L.prepared[0].launchId);
    const v4Body = "@antigravity:2:reborn\n\n@codex:1 check daemon\n\n@codex:2\n\n@codex follow up", v4Hash = await digestCanonicalCloneCborV1(v4Body);
    await sql("UPDATE data.messages SET body_hash=$1,entity_version=4,invocation_input_version=4,edited_at=now(),agent_invocation_targets_json=$2 WHERE message_id='edited-block'", [v4Hash, { entityVersion: 4, bodyHash: v4Hash, targets: [], launch: true, editorUserId: "caller" }]);
    const v4L = await launches.dispatchFromMessage({ commandId: "registration-launch:edited-block:v4", actorUserId: "caller", channelId: "channel", sourceMessageId: "edited-block", body: v4Body, allowedSummonTexts: ["@codex"] }, chooseNative);
    assert.equal(v4L.prepared.length, 1);
    assert.equal((await launches.dispatchFromMessage({ commandId: "registration-launch:edited-block:v4-dup", actorUserId: "caller", channelId: "channel", sourceMessageId: "edited-block", body: v4Body, allowedSummonTexts: ["@codex"] }, chooseNative)).rejected[0].code, "registration_launch_changed");

    const collabBody = "Original prose\n\n@codex inspect";
    await insertMsg("collab-edited", collabBody, { authorId: "other-author", seq: 51, ver: 2, edited: true, rawTargets: { entityVersion: 2, bodyHash: await digestCanonicalCloneCborV1(collabBody), targets: [], launch: true, editorUserId: "caller" } });
    assert.equal((await launches.dispatchFromMessage({ commandId: "registration-launch:collab-edited:v2", actorUserId: "caller", channelId: "channel", sourceMessageId: "collab-edited", body: collabBody }, chooseNative)).prepared.length, 1);

    const raceBody = "@codex race check";
    await insertMsg("edited-race", raceBody, { seq: 52, ver: 2, edited: true, rawTargets: { entityVersion: 2, bodyHash: await digestCanonicalCloneCborV1(raceBody), targets: [], launch: true, editorUserId: "caller" } });
    afterCommit = async (ctx) => { if (ctx.operation === "registration.execution.reserve") { afterCommit = undefined; await sql("UPDATE data.messages SET invocation_input_version=3,entity_version=3 WHERE message_id='edited-race'"); } };
    assert.equal((await launches.dispatchFromMessage({ commandId: "registration-launch:edited-race:v2", actorUserId: "caller", channelId: "channel", sourceMessageId: "edited-race", body: raceBody }, chooseNative)).rejected[0].code, "registration_launch_changed");

    // isDefault precedence & preview without isDefault
    await clearActiveRuns();
    await sql("UPDATE data.agent_launches SET created_at=now()-interval '5 minutes'; UPDATE data.instances SET presentation_json='{}'::jsonb");
    const freshDef = {
      model: "gemini-4-neon-high", modelsObservedAt: new Date(Date.now() - 60_000).toISOString(),
      models: [{ id: "claude-opus-5-5", model: "claude-opus-5-5" }, { id: "gemini-4-neon-high", model: "gemini-4-neon-high", isDefault: true }],
      parametersObservedAt: new Date(Date.now() - 60_000).toISOString(), parameters: [{ id: "thought_level", kind: "enum", label: "Thinking", options: ["low", "high"] }],
    };
    const newerSwitched = {
      ...freshDef, model: "claude-opus-5-5", modelsObservedAt: new Date(Date.now() - 5_000).toISOString(),
      models: [{ id: "claude-opus-5-5", model: "claude-opus-5-5" }, { id: "gemini-4-neon-high", model: "gemini-4-neon-high" }],
    };
    await sql("UPDATE data.instances SET presentation_json=$2::jsonb,updated_at=now() WHERE instance_id=$1", [v2L.prepared[0].instanceId, JSON.stringify(freshDef)]);
    await sql("UPDATE data.instances SET presentation_json=$2::jsonb,updated_at=now() WHERE instance_id=$1", [v3L.prepared[0].instanceId, JSON.stringify(newerSwitched)]);
    assert.equal((await launches.previewLaunch({ actorUserId: "caller", body: "@codex check", tags: { harness: "codex" } }, chooseNative)).defaultModel, "gemini-4-neon-high");
    await sql("UPDATE data.instances SET presentation_json='{}'::jsonb");
    await sql("UPDATE data.instances SET presentation_json=$2::jsonb,updated_at=now() WHERE instance_id=$1", [v3L.prepared[0].instanceId, JSON.stringify(newerSwitched)]);
    assert.equal((await launches.previewLaunch({ actorUserId: "caller", body: "@codex check", tags: { harness: "codex" } }, chooseNative)).defaultModel, undefined);

    // Norn epoch retry marks priorAttemptFailedAt + OpenCode first-use native model & sign-in invalidation
    await clearActiveRuns();
    await registerHarness("cursor", {
      displayName: "Cursor", grantCmd: "grant-cursor-norn", envCmd: "env-cursor-norn",
      config: { workspaceReferences: [], secretReferences: [], routing: { schemaVersion: 1, enabled: true, models: [], description: "cursor", maxConcurrent: 4 } },
      grantLimits: { workspaces: [], models: [], secrets: [], capabilities: [], maxConcurrent: 4 },
      environment: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "unattended", capabilities: [], launch: { runtime: "cursor-agent", backend: "acp" } },
    });
    const nornBody = "@auto\n\n**Request** `request:r7zrsj9qt7e`";
    await insertMsg("norn:r7zrsj9qt7e:0", nornBody, { seq: 54, rawTargets: { entityVersion: 1, bodyHash: await digestCanonicalCloneCborV1(nornBody), targets: [], launch: true } });
    await launches.dispatchFromMessage({ commandId: "registration-launch:norn:r7zrsj9qt7e:0", actorUserId: "caller", channelId: "channel", sourceMessageId: "norn:r7zrsj9qt7e:0", body: nornBody },
      async ({ candidates }) => ({ key: candidates.find((c) => c.key.harness === "cursor").key, model: "", useRuntimeDefaultModel: true }));
    await insertMsg("norn:r7zrsj9qt7e:1", nornBody, { seq: 55, rawTargets: { entityVersion: 1, bodyHash: await digestCanonicalCloneCborV1(nornBody), targets: [], launch: true } });
    let retryCands;
    await launches.dispatchFromMessage({ commandId: "registration-launch:norn:r7zrsj9qt7e:1", actorUserId: "caller", channelId: "channel", sourceMessageId: "norn:r7zrsj9qt7e:1", body: nornBody }, async ({ candidates }) => {
      retryCands = candidates;
      return { key: (candidates.find((c) => !c.priorAttemptFailedAt) ?? candidates[0]).key, model: "", useRuntimeDefaultModel: true };
    });
    assert.ok(retryCands.find((c) => c.key.harness === "cursor")?.priorAttemptFailedAt);
    assert.equal(retryCands.find((c) => c.key.harness === "codex")?.priorAttemptFailedAt, undefined);

    const openKey = await registerHarness("opencode", {
      displayName: "OpenCode", grantCmd: "grant-open", envCmd: "env-open",
      config: { workspaceReferences: [], routing: { schemaVersion: 1, enabled: true, models: [], description: "" } },
      grantLimits: { workspaces: [], models: [], capabilities: [] },
      environment: { schemaVersion: 1, enabled: true, models: [], description: "", availability: "unattended", capabilities: [], launch: { runtime: "opencode", backend: "acp" } },
    });
    const model = "vendor/deepseek-test";
    await setHarnesses([{ id: "opencode", installed: true, probeStatus: "ok", version: "2.5.1", modelIds: [model, "vendor/other"] }]);
    const startOpen = async (id, written, chosen) => launches.dispatchFromMessage(
      await managedMsg(id, "@opencode", { kind: "registration", key: openKey }, ` model:${written}`),
      async () => ({ key: openKey, model: "", useRuntimeDefaultModel: true, preferredModel: chosen }),
    );
    assert.equal((await startOpen("open-mismatch", model, "vendor/other")).prepared.length, 0);
    assert.equal((await startOpen("open-unknown", "vendor/missing", "vendor/missing")).prepared.length, 0);
    const firstOpen = await startOpen("open-first", model, model);
    assert.equal((await payloadOf(firstOpen.prepared[0].launchId)).context.preferredModel, model);
    await sql("UPDATE data.instances SET presentation_json=$2 WHERE instance_id=$1", [firstOpen.prepared[0].instanceId, { modelsObservedAt: new Date().toISOString(), models: [{ model: "vendor/other" }] }]);
    assert.equal((await startOpen("open-session", model, model)).prepared.length, 0);
    const connectedAt = new Date().toISOString();
    await sql("UPDATE data.machine_daemons SET metadata_json=jsonb_set(jsonb_set(metadata_json,'{opencodeSignedInAt}',to_jsonb($1::text)),'{harnesses,items,0,observedAt}',to_jsonb($1::text)) WHERE machine_id='machine'", [connectedAt]);
    assert.equal((await startOpen("open-signed-in", model, model)).prepared.length, 1);
    await sql("UPDATE data.instances SET presentation_json='{\"models\":[]}' WHERE instance_id=$1", [firstOpen.prepared[0].instanceId]);
    assert.equal((await startOpen("open-empty", model, model)).prepared.length, 0);
  }, { timeoutMs: 5000, afterCommit: (ctx) => afterCommit?.(ctx) });
});

integration("a handoff fences its predecessor with the transfer time as the row's timestamp", async () => {
  await withDropSchema("handoff_fence", async ({ client, rewrite }) => {
    await client.query(rewrite(`CREATE TABLE data.runs (run_id text PRIMARY KEY,version bigint NOT NULL,metadata_json jsonb NOT NULL,updated_at timestamptz NOT NULL);
      CREATE TABLE data.instances (instance_id text PRIMARY KEY,run_id text NOT NULL,channel_id text NOT NULL)`));
    const at = "2026-10-02T19:31:18.326Z";
    await client.query(rewrite("INSERT INTO data.runs VALUES ('run-1',1,'{}'::jsonb,'2026-10-02T19:00:00.000Z'); INSERT INTO data.instances VALUES ('instance-1','run-1','channel')"));
    const fence = () => client.query(rewrite(HANDOFF_SOURCE_FENCE_SQL), ["instance-2", "message-1", at, "instance-1", "channel"]);
    assert.deepEqual((await fence()).rows, [{ run_id: "run-1" }]);
    const run = (await client.query(rewrite("SELECT version,updated_at,metadata_json FROM data.runs WHERE run_id='run-1'"))).rows[0];
    assert.deepEqual([Number(run.version), run.updated_at.toISOString()], [2, at]);
    assert.deepEqual(run.metadata_json.instanceHandoff, {
      schemaVersion: 1, instanceId: "instance-1", runId: "run-1", successorInstanceId: "instance-2",
      sourceMessageId: "message-1", reason: "Handoff", transferredAt: at,
    });
    assert.deepEqual((await fence()).rows, []);
  });
});

integration("unfinished launch cancellations remain an ordered bounded scan after completed history grows", async () => {
  const { client } = await connectorDatabase("launch_cancel_index");
  try {
    const rewrite = await beginTestSchema(client, "launch_cancel_index");
    const sql = (text, values) => client.query(rewrite(text), values);
    await sql(`CREATE TABLE data.registration_launch_intents (run_id text PRIMARY KEY,channel_id text NOT NULL,state text NOT NULL,
        cancellation_completed boolean NOT NULL,next_check_at timestamptz NOT NULL,updated_at timestamptz NOT NULL);
      CREATE TABLE data.runs (run_id text PRIMARY KEY);
      CREATE INDEX channel_open ON data.registration_launch_intents (channel_id,next_check_at) WHERE state IN ('preparing','aborted');
      INSERT INTO data.registration_launch_intents SELECT 'done-'||n,'channel','aborted',true,now(),now() FROM generate_series(1,20000) n;
      INSERT INTO data.registration_launch_intents SELECT 'pending-'||lpad(n::text,2,'0'),'channel','aborted',false,now(),'2026-10-01'::timestamptz+(n/2)*interval '1 second' FROM generate_series(1,20) n;
      INSERT INTO data.registration_launch_intents VALUES ('other','other-channel','aborted',false,now(),'2026-09-01'),('preparing','channel','preparing',false,now(),'2026-09-01');
      INSERT INTO data.runs VALUES ('pending-01')`);
    await applyTestMigrations(client, ["0184_expand_registration_launch_cancel_index.sql"], rewrite);
    await sql("ANALYZE data.registration_launch_intents; ANALYZE data.runs");
    const query = `SELECT p.run_id FROM data.registration_launch_intents p
      WHERE channel_id=$1 AND state='aborted' AND cancellation_completed=FALSE
        AND NOT EXISTS (SELECT 1 FROM data.runs r WHERE r.run_id=p.run_id)
      ORDER BY updated_at,run_id LIMIT 10`;
    assert.deepEqual((await sql(query, ["channel"])).rows.map((r) => r.run_id), Array.from({ length: 10 }, (_, i) => `pending-${String(i + 2).padStart(2, "0")}`));
    const plan = (await sql(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query}`, ["channel"])).rows[0]["QUERY PLAN"][0].Plan;
    const walk = function* (n) { yield n; for (const c of n.Plans ?? []) yield* walk(c); };
    assert.ok([...walk(plan)].every((n) => n["Node Type"] !== "Sort" && !(n["Node Type"] === "Seq Scan" && n["Relation Name"] === "registration_launch_intents")));
    assert.ok(plan["Shared Hit Blocks"] < 100);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});

integration("launch candidate observations stay bounded by partial indexes as history grows", async () => {
  const isolated = await isolatedPostgres("launch_obs_plan");
  const { client } = isolated;
  try {
    const spaceId = "space-main", otherSpaceId = "space-other", owner = "owner-1";
    const machines = ["machine-a", "machine-b"];
    const harnesses = ["claude", "codex", "antigravity", "opencode", "grok", "cursor"];
    const placement = { spaceId, shardId: "shard-0", placementEpoch: 1 };
    const nowAt = new Date().toISOString();
    await seedTestSpacePlacement(client, spaceId, nowAt);
    await seedTestSpacePlacement(client, otherSpaceId, nowAt);
    await client.query("INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ($1,$3,'Main','sr-main',1,'{}',now(),now()),($2,$3,'Other','sr-other',1,'{}',now(),now())", [spaceId, otherSpaceId, owner]);
    await client.query("INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ($1,$3,'owner',1,'owner@example.test','Owner',now(),now()),($2,$3,'owner',1,'owner@example.test','Owner',now(),now())", [spaceId, otherSpaceId, owner]);
    await client.query("INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ('ch-main',$1,'main','main','open','sr-ch-main',1,'{}',now(),now()),('ch-other',$2,'other','other','open','sr-ch-other',1,'{}',now(),now())", [spaceId, otherSpaceId]);
    await client.query("INSERT INTO data.space_control_heads (space_id,commit_sequence,updated_at) VALUES ($1,0,now()),($2,0,now())", [spaceId, otherSpaceId]);

    const db = createAuthorityDatabase({ connectionString: isolated.url.toString(), shardId: "shard-0" });
    const access = new PostgresRegistrationAccessRepository(db, placement);
    const envRepo = new PostgresAgentEnvironmentRepository(db);
    let envSeq = 0;
    for (const machineId of machines) {
      await client.query("INSERT INTO data.machines (owner_user_id,machine_id,name,created_at) VALUES ($1,$2,$2,now())", [owner, machineId]);
      await client.query(`INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,hostname,status,capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
        VALUES ('d-'||$2,$1,'owner@example.test',$2,'host-'||$2,'online',
          '["registration_launch_v2","registration_launch_v3","registration_managed_v1","registration_optional_model_v1","registration_native_model_v1","machine_routing_parameters_v1","run_repo_checkout_v1"]'::jsonb,'{}',1,1,now(),now())`, [owner, machineId]);
      let machineVersion = 0;
      for (const harness of harnesses) {
        envSeq++;
        await client.query("INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at) VALUES ($1,$2,$3,1,now(),now())", [owner, machineId, harness]);
        await client.query(`INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
          VALUES ($4,$1,$2,$3,$3,'{"workspaceReferences":[],"secretReferences":[],"model":"m1","routing":{"schemaVersion":1,"enabled":true,"models":["m1"],"description":"d"}}'::jsonb,1,now(),now()),
                 ($5,$1,$2,$3,$3,'{"workspaceReferences":[],"secretReferences":[],"model":"m1","routing":{"schemaVersion":1,"enabled":true,"models":["m1"],"description":"d"}}'::jsonb,1,now(),now())`,
        [owner, machineId, harness, spaceId, otherSpaceId]);
        await access.change({ key: { spaceId, ownerUserId: owner, machineId, harness }, actorUserId: owner, commandId: `grant-${envSeq}`, expectedRevision: 1, state: "active", limits: { workspaces: [], models: ["m1"], secrets: [], capabilities: [] } });
        await envRepo.change({
          key: { ownerUserId: owner, machineId, harness }, actorUserId: owner, commandId: `env-${envSeq}`,
          expectedVersion: 0, expectedMachineVersion: machineVersion++, machineMaxConcurrent: 4,
          environment: { schemaVersion: 1, enabled: true, models: ["m1"], description: "", availability: "unattended", capabilities: [], launch: { runtime: `/usr/bin/${harness}`, runtimeArgs: [], backend: "acp" } },
        });
      }
    }

    await client.query(`
      WITH hist AS (
        SELECT n, CASE WHEN n%10=0 THEN $2 ELSE $1 END AS sp, CASE WHEN n%10=0 THEN 'ch-other' ELSE 'ch-main' END AS ch,
          CASE WHEN n%2=0 THEN 'machine-a' ELSE 'machine-b' END AS mach,
          (ARRAY['claude','codex','antigravity','opencode','grok','cursor'])[(n%6)+1] AS harn,
          now()-((10+(n%30))||' days')::interval-((n%1000)||' seconds')::interval AS ts
        FROM generate_series(1,6000) AS n
      ),
      ins_runs AS (INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at,finished_at)
        SELECT ch||':'||n||'#1',$3,ch,'exited',1,jsonb_build_object('padding',repeat('x',400)),ts,ts,ts+interval '5 minutes' FROM hist),
      ins_bindings AS (INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json,created_at)
        SELECT ch||':'||n||'#1',sp,$3,mach,harn,$3,'hist-alloc-'||n,repeat('b',64),1,1,1,1,'{}',ts FROM hist),
      ins_instances AS (INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at,presentation_json)
        SELECT ch||':'||n,ch||':'||n||'#1',ch,n,'offline',1,ts,ts,jsonb_build_object('models',jsonb_build_array(jsonb_build_object('id','old','model','old-model')),'modelsObservedAt',to_char(ts AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')) FROM hist)
      INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,state,spawn_payload_json,attempt,next_attempt_at,retryable,daemon_offline,version,created_at,updated_at,connected_at,first_reply_at)
      SELECT 'hist-launch-'||n,sp,ch,'hist-msg-'||n,'message',$3,ch||':'||n||'#1',ch||':'||n,'hist-ek-'||n,'hist-ctrl-'||n,mach,'connected',
        jsonb_build_object('registration',jsonb_build_object('key',jsonb_build_object('spaceId',sp,'ownerUserId',$3,'machineId',mach,'harness',harn))),
        1,ts,false,false,1,ts,ts,ts+interval '2 seconds',ts+interval '7 seconds' FROM hist`, [spaceId, otherSpaceId, owner]);

    const nowIso = new Date(Date.now() - 60_000).toISOString();
    const replyTs = new Date(Date.now() - 30_000).toISOString();
    const signedOutOlderTs = new Date(Date.now() - 3600_000).toISOString();
    const signedOutNewerTs = new Date(Date.now() - 10_000).toISOString();
    const startupFailTs = new Date(Date.now() - 5 * 60_000).toISOString();
    await client.query(`
      INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at,finished_at) VALUES
        ('ch-main:90001#1',$1,'ch-main','exited',1,'{}',now()-interval '2 minutes',now()-interval '1 minute',now()-interval '1 minute'),
        ('ch-main:90002#1',$1,'ch-main','exited',1,jsonb_build_object('turnSignedOutAt',$2::text),now()-interval '2 hours',now()-interval '1 hour',now()-interval '1 hour'),
        ('ch-main:90003#1',$1,'ch-main','failed',1,'{"spawnResult":{"ok":false}}',now()-interval '6 minutes',$4::timestamptz,$4::timestamptz),
        ('ch-main:90004#1',$1,'ch-main','failed',1,'{"spawnResult":{"ok":false},"stopRequest":{"by":"user"}}',now()-interval '2 minutes',now()-interval '1 minute',now()-interval '1 minute'),
        ('ch-main:90005#1',$1,'ch-main','failed',1,'{"invocationProgress":{"operationFailure":{"code":"harness_signed_out"}}}',now()-interval '30 seconds',$3::timestamptz,$3::timestamptz),
        ('ch-main:90006#1',$1,'ch-main','exited',1,'{}',now()-interval '4 hours',now()-interval '4 hours',now()-interval '4 hours'),
        ('ch-main:90007#1',$1,'ch-main','exited',1,'{}',now()-interval '3 hours',now()-interval '3 hours',now()-interval '3 hours'),
        ('ch-main:90008#1',$1,'ch-main','exited',1,'{}',now()-interval '2 hours',now()-interval '2 hours',now()-interval '2 hours')`,
    [owner, signedOutOlderTs, signedOutNewerTs, startupFailTs]);
    await client.query(`
      INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json,created_at) VALUES
        ('ch-main:90001#1',$1,$2,'machine-a','claude',$2,'alloc-c1',repeat('c',64),1,1,1,1,'{}',now()-interval '2 minutes'),
        ('ch-main:90002#1',$1,$2,'machine-a','claude',$2,'alloc-cso',repeat('c',64),1,1,1,1,'{}',now()-interval '2 hours'),
        ('ch-main:90003#1',$1,$2,'machine-a','codex',$2,'alloc-xf',repeat('c',64),1,1,1,1,'{}',now()-interval '6 minutes'),
        ('ch-main:90004#1',$1,$2,'machine-a','codex',$2,'alloc-xs',repeat('c',64),1,1,1,1,'{}',now()-interval '2 minutes'),
        ('ch-main:90005#1',$1,$2,'machine-a','grok',$2,'alloc-gso',repeat('c',64),1,1,1,1,'{}',now()-interval '30 seconds'),
        ('ch-main:90006#1',$1,$2,'machine-b','cursor',$2,'alloc-s1',repeat('c',64),1,1,1,1,'{}',now()-interval '4 hours'),
        ('ch-main:90007#1',$1,$2,'machine-b','cursor',$2,'alloc-s2',repeat('c',64),1,1,1,1,'{}',now()-interval '3 hours'),
        ('ch-main:90008#1',$1,$2,'machine-b','cursor',$2,'alloc-s3',repeat('c',64),1,1,1,1,'{}',now()-interval '2 hours')`, [spaceId, owner]);
    await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at,presentation_json)
      VALUES ('ch-main:90001','ch-main:90001#1','ch-main',90001,'offline',1,now()-interval '2 minutes',now()-interval '1 minute',
        jsonb_build_object('model','m1','models',jsonb_build_array(jsonb_build_object('id','m1','model','m1','displayName','Model One')),'modelsObservedAt',$1::text,
          'parameters',jsonb_build_array(jsonb_build_object('id','fast','label','Fast','kind','boolean')),'parametersObservedAt',$1::text))`, [nowIso]);
    await client.query(`INSERT INTO data.agent_launches (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,execution_key,control_id,machine_id,state,spawn_payload_json,attempt,next_attempt_at,retryable,daemon_offline,version,created_at,updated_at,connected_at,first_reply_at) VALUES
      ('l-claude-1',$1::text,'ch-main','msg-c1','message',$2::text,'ch-main:90001#1','ch-main:90001','ek-c1','ctrl-c1','machine-a','connected',jsonb_build_object('registration',jsonb_build_object('key',jsonb_build_object('spaceId',$1::text,'ownerUserId',$2::text,'machineId','machine-a','harness','claude'))),1,now()-interval '2 minutes',false,false,1,now()-interval '2 minutes',now()-interval '1 minute',now()-interval '90 seconds',$3::timestamptz),
      ('l-cur-1',$1::text,'ch-main','msg-s1','message',$2::text,'ch-main:90006#1','ch-main:90006','ek-s1','ctrl-s1','machine-b','connected',jsonb_build_object('registration',jsonb_build_object('key',jsonb_build_object('spaceId',$1::text,'ownerUserId',$2::text,'machineId','machine-b','harness','cursor'))),1,now()-interval '4 hours',false,false,1,now()-interval '4 hours',now()-interval '4 hours',now()-interval '4 hours',NULL),
      ('l-cur-2',$1::text,'ch-main','msg-s2','message',$2::text,'ch-main:90007#1','ch-main:90007','ek-s2','ctrl-s2','machine-b','connected',jsonb_build_object('registration',jsonb_build_object('key',jsonb_build_object('spaceId',$1::text,'ownerUserId',$2::text,'machineId','machine-b','harness','cursor'))),1,now()-interval '3 hours',false,false,1,now()-interval '3 hours',now()-interval '3 hours',now()-interval '3 hours',NULL),
      ('l-cur-3',$1::text,'ch-main','msg-s3','message',$2::text,'ch-main:90008#1','ch-main:90008','ek-s3','ctrl-s3','machine-b','connected',jsonb_build_object('registration',jsonb_build_object('key',jsonb_build_object('spaceId',$1::text,'ownerUserId',$2::text,'machineId','machine-b','harness','cursor'))),1,now()-interval '2 hours',false,false,1,now()-interval '2 hours',now()-interval '2 hours',now()-interval '2 hours',NULL)`, [spaceId, owner, replyTs]);
    await client.query(`INSERT INTO data.agent_message_executions (binding_id,space_id,channel_id,run_id,instance_id,execution_id,revision,binding_digest,report_digest,source_message_id,source_entity_version,source_body_hash,source_sequence,source_count,state,started_at_millis,updated_at_millis,finished_at_millis,created_at,observed_at,expires_at)
      SELECT 'hist-exec-'||n,$1,'ch-main','ch-main:'||n||'#1','ch-main:'||n,'e-'||n,1,repeat('d',64),repeat('e',64),'hist-msg-'||n,1,repeat('f',64),n,1,'completed',1000,2000,2000,now()-interval '15 days',now()-interval '15 days',now()+interval '7 days' FROM generate_series(1,2000) AS n`, [spaceId]);
    await client.query(`INSERT INTO data.agent_message_executions (binding_id,space_id,channel_id,run_id,instance_id,execution_id,revision,binding_digest,report_digest,source_message_id,source_entity_version,source_body_hash,source_sequence,source_count,state,started_at_millis,updated_at_millis,finished_at_millis,created_at,observed_at,expires_at) VALUES
      ('exec-s1',$1,'ch-main','ch-main:90006#1','ch-main:90006','e1',1,repeat('d',64),repeat('e',64),'msg-s1',1,repeat('f',64),1,1,'completed',1000,2000,2000,now(),now(),now()+interval '7 days'),
      ('exec-s2',$1,'ch-main','ch-main:90007#1','ch-main:90007','e2',1,repeat('d',64),repeat('e',64),'msg-s2',1,repeat('f',64),2,1,'completed',1000,2000,2000,now(),now(),now()+interval '7 days'),
      ('exec-s3',$1,'ch-main','ch-main:90008#1','ch-main:90008','e3',1,repeat('d',64),repeat('e',64),'msg-s3',1,repeat('f',64),3,1,'completed',1000,2000,2000,now(),now(),now()+interval '7 days')`, [spaceId]);
    await client.query("ANALYZE data.runs; ANALYZE data.instances; ANALYZE data.run_agent_registrations; ANALYZE data.agent_launches; ANALYZE data.agent_message_executions;");

    const captured = new Map();
    const spyDb = {
      cacheMode: "disabled",
      openSession: () => ({ ...spyDb, close: async () => {} }),
      transaction: (ctx, cb) => db.transaction(ctx, (tx) => cb({
        query: (q) => {
          if (["registration_launch_model_catalog_v11", "registration_launch_startup_latency_v1", "registration_launch_first_reply_latency_v1"].includes(q.name)) {
            captured.set(q.name, { text: q.text, values: q.values });
          }
          return tx.query(q);
        },
      })),
    };
    const launches = new PostgresRegistrationLaunchRepository(spyDb, spyDb, placement);
    const { offered } = await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true });
    assert.equal(offered.length, machines.length * harnesses.length);
    const find = (m, h) => offered.find((c) => c.key.machineId === m && c.key.harness === h);
    assert.deepEqual([find("machine-a", "claude").modelCatalog?.map((m) => m.model), find("machine-a", "claude").signedOut, find("machine-a", "claude").startupLatencyMs], [["m1"], undefined, 2000]);
    assert.equal(Date.parse(find("machine-a", "codex").startupFailedAt), Date.parse(startupFailTs));
    assert.equal(find("machine-a", "grok").signedOut, true);
    assert.ok(find("machine-b", "cursor").unansweredAt);
    assert.equal(captured.has("registration_launch_first_reply_latency_v1"), false);

    await client.query(`UPDATE data.agent_launches SET launch_kind='registration',command_durable_at=connected_at,
      first_reply_at=connected_at+CASE launch_id WHEN 'l-cur-1' THEN interval '1 second' WHEN 'l-cur-2' THEN interval '20 seconds' ELSE interval '2 seconds' END,
      spawn_payload_json=spawn_payload_json||'{"context":{"preferredModel":"speed","requestedEffort":"low"}}'::jsonb
      WHERE launch_id IN ('l-cur-1','l-cur-2','l-cur-3')`);
    const sample = async () => (await launches.candidatesFor({ managedWorkspace: true, checkoutAtRun: true, preferFastReply: true })).offered.find((c) => c.key.machineId === "machine-b" && c.key.harness === "cursor")?.firstReplyLatencies;
    assert.deepEqual(await sample(), [{ model: "speed", effort: "low", ms: 2000 }]);
    await client.query("UPDATE data.agent_launches SET spawn_payload_json=jsonb_set(spawn_payload_json,'{context,requestedEffort}','\"high\"') WHERE launch_id='l-cur-3'");
    assert.equal(await sample(), undefined);

    const catQ = captured.get("registration_launch_model_catalog_v11");
    const latQ = captured.get("registration_launch_startup_latency_v1");
    const repQ = captured.get("registration_launch_first_reply_latency_v1");
    assert.ok(catQ && latQ && repQ);
    for (const generic of [false, true]) {
      const catPlan = await explainPlanNodes(client, catQ.text, catQ.values, { generic });
      assert.deepEqual(catPlan.nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]), []);
      const usedIndexes = new Set(catPlan.nodes.map((n) => n["Index Name"]).filter(Boolean));
      assert.deepEqual(catPlan.nodes.filter((n) => n["Index Name"] === "run_agent_registrations_scope_idx" && (!String(n["Index Cond"] ?? "").includes("run_id =") || (n["Actual Rows"] ?? 0) > 1)), []);
      for (const idx of ["instances_updated_at_idx", "runs_startup_failure_finished_at_idx", "runs_signed_out_signal_idx", "agent_launches_registration_replied_idx", "agent_launches_registration_connected_idx"]) {
        assert.equal(usedIndexes.has(idx), true, idx);
      }
      assert.ok((catPlan.root["Shared Hit Blocks"] ?? 0) + (catPlan.root["Shared Read Blocks"] ?? 0) < 1500);
      for (const q of [repQ, latQ]) {
        const plan = await explainPlanNodes(client, q.text, q.values, { generic });
        assert.deepEqual(plan.nodes.filter((n) => n["Node Type"] === "Seq Scan"), []);
        assert.equal(plan.nodes.some((n) => n["Index Name"] === "agent_launches_machine_startup_latency_idx"), true);
      }
    }
  } finally {
    await isolated.close();
  }
});

integration("launch candidate, machine-name, settings, host, and fallback reads recover once transaction-free (XMATRIX-HUB-BZ/CW)", async () => {
  const f = await spaceSecretFixture();
  const state = { fault: undefined };
  const { database, clients } = recoveringDatabase(() => state.fault);
  const launches = new PostgresRegistrationLaunchRepository(database, database, { spaceId: f.ids.space, shardId: "shard-0", placementEpoch: 1 });
  const lose = (matches, extra = {}) => { state.fault = { matches, remaining: 1, error: new Error("Query read timeout"), checkouts: [], ...extra }; };
  const recovered = async (matches, read) => {
    state.fault = undefined;
    const before = clients.length;
    lose(matches);
    const val = await read();
    assert.equal(state.fault.checkouts.length, 1);
    assert.ok(state.fault.checkouts[0].ended);
    assert.ok(clients.indexOf(state.fault.checkouts[0]) < clients.length - 1);
    assert.ok(clients.slice(before).every((c) => c.ended && !c.queries.some((s) => /^(BEGIN|COMMIT)/u.test(s))));
    return val;
  };
  try {
    await f.client.query("INSERT INTO control.machine_execution_capacity VALUES ($1,$2,2,1,now())", [f.ids.owner, f.ids.machine]);
    await f.client.query("INSERT INTO control.agent_registration_environments VALUES ($1,$2,'claude',$3,1,now())", [
      f.ids.owner, f.ids.machine,
      { schemaVersion: 1, enabled: true, models: [], availability: "interactive", maxConcurrent: 2, capabilities: [], description: "" },
    ]);
    await f.client.query("UPDATE data.machine_daemons SET capabilities_json=$1 WHERE daemon_id=$2", [
      JSON.stringify(["registration_launch_v3", "registration_managed_v1", "registration_optional_model_v1"]), f.ids.daemon,
    ]);
    await f.client.query("UPDATE data.instances SET presentation_json=$1 WHERE instance_id=$2", [
      { models: [{ model: "observed-model" }], modelsObservedAt: new Date().toISOString() }, f.ids.instance,
    ]);
    await f.client.query("INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ($1,$2,'recovery-box')", [f.ids.owner, f.ids.machine]);

    const readCand = () => launches.readHarnessToStart({ actorUserId: f.ids.owner, body: "Synthetic routing check" }, async ({ candidates }) => {
      assert.equal(candidates.length, 1);
      assert.equal(candidates[0].modelCatalog[0].model, "observed-model");
      return { key: candidates[0].key, model: "", useRuntimeDefaultModel: true };
    });
    assert.equal(await readCand(), "claude");
    const stages = [
      /mi\.presentation_json->'models' AS models,lm\.observed_at/u,
      /percentile_cont/u,
      /FROM data\.space_agent_registrations r/u,
      /FROM data\.machine_daemons WHERE/u,
      /control\.agent_registration_environments e/u,
    ];
    for (const m of stages) assert.equal(await recovered(m, readCand), "claude");
    for (const [err, attempts] of [[new Error("Query read timeout"), 2], [Object.assign(new Error("statement timeout"), { code: "57014" }), 1]]) {
      lose(stages[0], { remaining: 3, error: err });
      await assert.rejects(readCand(), err);
      assert.equal(state.fault.checkouts.length, attempts);
    }
    lose(stages[0], { beforeThrow: () => f.client.query("UPDATE control.space_placement SET placement_epoch=2 WHERE space_id=$1", [f.ids.space]) });
    await assert.rejects(readCand(), /local Space placement fence is stale/u);
    state.fault = undefined;
    await f.client.query("UPDATE control.space_placement SET placement_epoch=1 WHERE space_id=$1", [f.ids.space]);
    lose(stages[2], { beforeThrow: () => f.client.query("UPDATE data.space_agent_registration_access SET grant_state='revoked' WHERE space_id=$1", [f.ids.space]) });
    await assert.rejects(readCand(), { code: "registration_not_found" });
    assert.equal((await f.client.query("SELECT count(*)::int n FROM data.registration_launch_intents WHERE space_id=$1", [f.ids.space])).rows[0].n, 0);

    // Machine-name read caching + recovery
    const readMachine = () => { launches.machineNames.clear(); return launches.machineKnownAs(f.ids.owner, f.ids.machine, "recovery-box"); };
    assert.equal(await readMachine(), true);
    assert.equal(await launches.machineKnownAs(f.ids.owner, f.ids.machine, "someone-else"), false);
    const opened = clients.length;
    assert.equal(await launches.machineKnownAs(f.ids.owner, f.ids.machine, "recovery-box"), true);
    assert.equal(clients.length, opened);
    assert.equal(await recovered(/FROM data\.machines WHERE owner_user_id/u, readMachine), true);
    lose(/FROM data\.machines WHERE owner_user_id/u, { remaining: 2, error: Object.assign(new Error("statement timeout"), { code: "57014" }) });
    await assert.rejects(readMachine(), /statement timeout/u);
    assert.equal(state.fault.checkouts.length, 1);

    // Settings, host, startup fallback, and handoff fallback reads
    const req = { commandId: "recovery-launch", key: { spaceId: f.ids.space, ownerUserId: f.ids.owner, machineId: f.ids.machine, harness: "claude" }, requirements: { model: "observed-model" } };
    for (const [pattern, fn, expected] of [
      [/FROM control\.agent_registration_environments/u, () => launches.launchSettings(req, 1), undefined],
      [/FROM data\.agent_launches WHERE launch_id/u, () => launches.withHost("recovery-host", { launchId: "missing-launch" }), { launchId: "missing-launch", hostId: "" }],
      [/FROM data\.registration_launch_intents intent JOIN data\.messages message/u, () => launches.startupFallbackOrigin({ commandId: "rf", channelId: f.ids.channel, runId: f.ids.run, readBody: async () => undefined }), undefined],
      [/launch\.spawn_payload_json->>'prompt'/u, () => launches.handoffFallbackOrigin({ commandId: "rh", channelId: f.ids.channel, runId: f.ids.run }), undefined],
    ]) {
      assert.deepEqual(await fn(), expected);
      assert.deepEqual(await recovered(pattern, fn), expected);
    }
    lose(/FROM data\.agent_launches WHERE launch_id/u, { remaining: 2, error: Object.assign(new Error("statement timeout"), { code: "57014" }) });
    await assert.rejects(launches.withHost("recovery-host", { launchId: "missing-launch" }), /statement timeout/u);
    assert.equal(state.fault.checkouts.length, 1);
  } finally {
    await f.client.query("DELETE FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2", [f.ids.owner, f.ids.machine]);
    await f.client.query("DELETE FROM control.agent_registration_environments WHERE owner_user_id=$1", [f.ids.owner]);
    await f.client.query("DELETE FROM control.machine_execution_capacity WHERE owner_user_id=$1", [f.ids.owner]);
    await f.close();
  }
});
