import { connectionString as url, integration, postgresConnections } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import { PostgresRegistrationLaunchRepository } from "../dist/agent-registration-launch.js";
import { PostgresRegistrationAccessRepository } from "../dist/agent-registration-access.js";
import { PostgresAgentEnvironmentRepository } from "../dist/agent-registration-environment.js";
import { RegistrationAccessError } from "../dist/agent-registration-errors.js";

/**
 * XMATRIX-HUB-FG: a second command for the same source claim must refuse as
 * registration_launch_changed (409), never surface PostgreSQL 23505. Edit
 * re-dispatch at a new entityVersion that collides on selection_index is the
 * same domain conflict under the existing unique index.
 */
integration("registration launch source claim conflicts are domain refusals", async () => {
  assert.ok(url);
  const schema = `registration_launch_fg_${process.pid}`;
  const setup = new Client({ connectionString: url });
  await setup.connect();
  const rewrite = text => text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
  const sql = (text, values) => setup.query(rewrite(text), values);
  try {
    await setup.query(`CREATE SCHEMA ${schema}`);
    for (const file of [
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
      "0083_expand_natural_key_reservations.sql",
      "0058_expand_reborn_intents.sql", "0073_expand_reborn_failure_notice.sql",
      "0001_expand_space_placement.sql", "0024_expand_global_space_routing.sql", "0057_expand_agent_display_names.sql",
      "0117_expand_instance_rest_state.sql", "0160_expand_instance_wake.sql",
      "0185_expand_space_harness_profiles.sql", "0228_expand_agent_quota_retries.sql",
      "0244_expand_norn_programs.sql", "0265_expand_norn_event_deliveries.sql",
      "0267_expand_registration_quota_pool_reconciliations.sql", "0268_expand_norn_request_host_due.sql",
    ]) {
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
        capabilities_json jsonb,connection_epoch bigint,updated_at timestamptz NOT NULL DEFAULT now(),
        metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb);
      CREATE TABLE data.machine_daemon_commands (command_id text PRIMARY KEY,owner_user_id text,machine_id text,
        status text,result_json jsonb,completed_at timestamptz);
      CREATE TABLE data.machine_run_routes (run_id text,owner_user_id text,machine_id text,terminal_at timestamptz);
      CREATE TABLE data.space_control_heads (space_id text PRIMARY KEY,commit_sequence bigint,updated_at timestamptz);
      CREATE TABLE data.outbox (outbox_id text PRIMARY KEY,space_id text,topic text,aggregate_kind text,aggregate_id text,
        aggregate_sequence bigint,payload_json jsonb,status text,attempts integer,available_at timestamptz,
        lease_until timestamptz,created_at timestamptz,updated_at timestamptz);
      CREATE TABLE data.machines (owner_user_id text,machine_id text,name text,retired_at timestamptz,auto_assign boolean);
      ALTER TABLE data.agent_launches ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.agent_launches ADD COLUMN hostname text;
      ALTER TABLE data.agent_reborn_intents ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.agent_reborn_intents ADD COLUMN hostname text;
      ALTER TABLE data.registration_stop_intents ALTER COLUMN host_id DROP NOT NULL;
      ALTER TABLE data.registration_stop_intents ADD COLUMN hostname text`);
    const database = postgresConnections(5000, { rewrite });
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
      INSERT INTO data.machine_daemons VALUES ('daemon','owner','machine','host','online','["registration_launch_v2","registration_launch_v3"]',1,now(),'{}');
      INSERT INTO data.space_control_heads VALUES ('space',0,now());
      INSERT INTO data.workspaces (workspace_id,owner_user_id,machine_id,canonical_cwd,version,metadata_json,created_at,updated_at)
        VALUES ('workspace','owner','machine','/repo',1,'{"hostId":"host","displayName":"Repo"}',now(),now())`);
    const access = new PostgresRegistrationAccessRepository(database, placement);
    await access.change({ key, actorUserId: "owner", commandId: "grant", expectedRevision: 1, state: "active", limits });
    const { spaceId: _space, ...physical } = key;
    await new PostgresAgentEnvironmentRepository(database).change({ key: physical, actorUserId: "owner", commandId: "environment",
      expectedVersion: 0, expectedMachineVersion: 0, machineMaxConcurrent: 4,
      environment: { schemaVersion: 1, enabled: true, models: ["model"], modelAliases: { model: "provider/model" },
        description: "", availability: "unattended", maxConcurrent: 4, capabilities: [],
        launch: { runtime: "/opt/codex/bin/codex", runtimeArgs: ["--full-auto"], backend: "codex-app", sandboxMode: "workspace-write" } } });
    const launches = new PostgresRegistrationLaunchRepository(database, database, placement);
    const requirements = { model: "model", effort: "high", unattended: false, requiredCapabilities: [] };
    const body = "@codex claim";
    const bodyHash = await digestCanonicalCloneCborV1(body);
    await sql(`INSERT INTO data.messages VALUES ('space','channel','claim','user','caller',$1,1,1,1,$2,NULL,NULL,NULL)`,
      [bodyHash, { launch: true, selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: bodyHash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] } }]);
    const first = await launches.prepare({
      key, commandId: "registration-launch:claim:0", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "claim", selectionIndex: 0, body, workspaceReference: "workspace", requirements,
    });
    assert.equal(typeof first.launchId, "string");
    await assert.rejects(() => launches.prepare({
      key, commandId: "registration-launch-anyway:claim:other", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "claim", selectionIndex: 0, body, workspaceReference: "workspace", requirements,
    }), error => error instanceof RegistrationAccessError && error.code === "registration_launch_changed" && error.status === 409);

    // A later edit that reuses selection_index under a new source_revision still
    // collides on the existing unique index; map that to the same domain refusal
    // instead of an unhandled 23505 (the production HUB-FG shape).
    await sql(`UPDATE data.runs SET status='completed';
      UPDATE data.registration_execution_allocations
        SET state='released', released_at=COALESCE(released_at,now()),
            release_reason=COALESCE(release_reason,'process_terminal')
        WHERE state<>'released'`);
    const body2 = "@codex claim\n\nedited";
    const body2Hash = await digestCanonicalCloneCborV1(body2);
    await sql(`UPDATE data.messages SET body_hash=$1,entity_version=2,invocation_input_version=2,edited_at=now(),
      agent_invocation_targets_json=$2 WHERE message_id='claim'`,
      [body2Hash, { entityVersion: 2, bodyHash: body2Hash, launch: true, selections: {
        schemaVersion: 1, sourceRevision: 2, sourceBodyHash: body2Hash,
        selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] } }]);
    await assert.rejects(() => launches.prepare({
      key, commandId: "registration-launch:claim:v2:0", actorUserId: "caller", channelId: "channel",
      sourceMessageId: "claim", selectionIndex: 0, body: body2, workspaceReference: "workspace", requirements,
    }), error => error instanceof RegistrationAccessError && error.code === "registration_launch_changed" && error.status === 409);
  } finally {
    await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await setup.end();
  }
});
