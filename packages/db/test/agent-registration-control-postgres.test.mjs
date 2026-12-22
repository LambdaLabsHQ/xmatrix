import assert from "node:assert/strict";
import { Client } from "pg";
import {
  connectionString as url,
  integration,
  isolatedPostgres,
  postgresConnections,
  registrationChannelTables,
  savepointDatabase,
} from "./postgres-database.fixture.mjs";
import { applyTestMigrations } from "./postgres-migration.fixture.mjs";
import { withDropSchema, withTestSchema } from "./pg-seed.fixture.mjs";
import {
  changeSpaceState,
  PostgresAgentEnvironmentRepository,
  PostgresAgentRegistrationRepository,
  PostgresRegistrationAccessRepository,
  PostgresRegistrationExecutionRepository,
} from "../dist/index.js";
import { requireRegistrationAdmission } from "../dist/agent-registration-access.js";
import { requireRunRegistrationAccess } from "../dist/agent-registration-run.js";
import { PostgresRegistrationRevocationRepository } from "../dist/agent-registration-revocation.js";
import { upsertRegistrationQuotaObservation } from "../dist/agent-registration-quota-probe.js";

const CORE_REG_MIGRATIONS = [
  "0059_expand_agent_registration_keys.sql",
  "0060_expand_registration_access.sql",
  "0062_expand_registration_execution_revision.sql",
  "0067_expand_registration_grant_execution_revision.sql",
  "0063_expand_registration_authority.sql",
  "0068_expand_registration_run_bindings.sql",
  "0069_expand_registration_stop_intents.sql",
];

const COMMAND_REG_MIGRATIONS = [
  ...CORE_REG_MIGRATIONS,
  "0064_expand_registration_enrollments.sql",
  "0061_expand_registration_commands.sql",
  "0101_expand_registration_role.sql",
  "0102_contract_registration_create_command.sql",
];

const FULL_CONTROL_MIGRATIONS = [
  ...COMMAND_REG_MIGRATIONS,
  "0065_expand_registration_environment.sql",
  "0071_expand_registration_quota_observations.sql",
  "0119_expand_registration_quota_windows.sql",
  "0158_expand_registration_quota_account.sql",
  "0255_expand_registration_quota_scoped_windows.sql",
  "0267_expand_registration_quota_pool_reconciliations.sql",
  "0185_expand_space_harness_profiles.sql",
];

const CAPACITY_MIGRATIONS = [
  "0059_expand_agent_registration_keys.sql",
  "0065_expand_registration_environment.sql",
  "0066_expand_registration_allocations.sql",
  "0070_expand_registration_launch_intents.sql",
  "0071_expand_registration_quota_observations.sql",
  "0119_expand_registration_quota_windows.sql",
  "0158_expand_registration_quota_account.sql",
  "0255_expand_registration_quota_scoped_windows.sql",
  "0236_expand_registration_quota_waiters.sql",
  "0267_expand_registration_quota_pool_reconciliations.sql",
];

async function createBaseRuntimeStubs(client, rewrite, { richInstances = false } = {}) {
  await client.query(rewrite(`CREATE TABLE data.runs (run_id text PRIMARY KEY,owner_user_id text,channel_id text,
      status text DEFAULT 'running',version bigint DEFAULT 1,metadata_json jsonb DEFAULT '{}',
      created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
    CREATE TABLE data.channels (channel_id text,space_id text,mode text,metadata_json jsonb,version bigint,archived_at timestamptz);
    CREATE TABLE data.channel_access (channel_id text,space_id text,subject_kind text,subject_id text);
    CREATE TABLE data.instances (instance_id text,run_id text,channel_id text${richInstances
      ? ",channel_instance_id bigint,status text,presentation_json jsonb,updated_at timestamptz NOT NULL DEFAULT now()"
      : ""});
    CREATE TABLE data.agent_launches (launch_id text,run_id text,channel_id text,instance_id text,state text,
      retryable boolean,lease_owner text,lease_until timestamptz,version bigint,updated_at timestamptz,finished_at timestamptz)`));
}

integration("registration primary keys and Space references enforce the complete natural tuple", async () => {
  await withTestSchema("registration_test", async ({ client, schema, rewrite }) => {
    const at = "2026-09-20T00:00:00Z";
    await applyTestMigrations(client, ["0059_expand_agent_registration_keys.sql"], rewrite);
    const insert = (owner, machine, harness) => client.query(
      `INSERT INTO ${schema}.agent_registrations VALUES ($1,$2,$3,1,$4,$4)`, [owner, machine, harness, at],
    );
    const fails = async (op, code) => {
      await client.query("SAVEPOINT expected_error");
      await assert.rejects(op, (e) => e.code === code);
      await client.query("ROLLBACK TO SAVEPOINT expected_error");
    };
    await insert("owner", "machine", "codex");
    await fails(() => insert("owner", "machine", "codex"), "23505");
    await insert("other-owner", "machine", "codex");
    await insert("owner", "other-machine", "codex");
    await insert("owner", "machine", "claude");
    await fails(() => insert("owner", "machine", "custom"), "23514");
    const pk = await client.query(`SELECT a.attname FROM pg_constraint c
      CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum,position)
      JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.attnum
      WHERE c.conrelid=$1::regclass AND c.contype='p' ORDER BY k.position`, [`${schema}.agent_registrations`]);
    assert.deepEqual(pk.rows.map((r) => r.attname), ["owner_user_id", "machine_id", "harness"]);

    for (const space of ["space-a", "space-b"]) {
      await client.query(`INSERT INTO ${schema}.space_agent_registrations VALUES ($1,'owner','machine','codex','codex','{}',1,$2,$2)`, [space, at]);
    }
    await fails(() => client.query(`INSERT INTO ${schema}.space_agent_registrations VALUES ('space-a','owner','missing-machine','codex','codex','{}',1,$1,$1)`, [at]), "23503");
    await client.query(`UPDATE ${schema}.space_agent_registrations SET display_name='renamed',version=2,configuration_json='{"model":"space-a-model"}'
      WHERE space_id='space-a' AND owner_user_id='owner' AND machine_id='machine' AND harness='codex'`);
    assert.deepEqual((await client.query(`SELECT configuration_json FROM ${schema}.space_agent_registrations WHERE space_id='space-b'`)).rows[0].configuration_json, {});
    await client.query(`INSERT INTO ${schema}.legacy_agent_registration_references VALUES ('legacy-profile','space-a','owner','machine','codex',$1)`, [at]);
    await fails(() => client.query(`INSERT INTO ${schema}.legacy_agent_registration_references VALUES ('wrong-space','space-c','owner','machine','codex',$1)`, [at]), "23503");
    assert.equal((await client.query(`SELECT COUNT(*)::int AS n FROM ${schema}.agent_registrations`)).rows[0].n, 4);
    assert.equal((await client.query(`SELECT COUNT(*)::int AS n FROM ${schema}.space_agent_registrations`)).rows[0].n, 2);
  });
});

integration("composite registration commands preserve identity, configuration, catalog live state, profiles, and owner/Space authority", async () => {
  await withTestSchema("registration_control_test", async ({ client, schema, rewrite }) => {
    await createBaseRuntimeStubs(client, rewrite, { richInstances: true });
    await applyTestMigrations(client, FULL_CONTROL_MIGRATIONS, rewrite);
    await client.query(`INSERT INTO ${schema}.agent_registration_authority (space_id,mode,manifest_digest,version)
      VALUES ('a','composite',repeat('a',64),1),('b','composite',repeat('b',64),1);
      CREATE TABLE ${schema}.space_members (space_id text,user_id text,role text,display_name text DEFAULT 'Owner label');
      CREATE TABLE ${schema}.space_member_creation_policies (space_id text,agent_creation_policy text);
      CREATE TABLE ${schema}.machine_daemons (daemon_id text,owner_user_id text,machine_id text,
        hostname text DEFAULT 'Workstation',updated_at timestamptz DEFAULT now(),status text DEFAULT 'online',
        connection_epoch bigint DEFAULT 3,metadata_json jsonb DEFAULT '{}',capabilities_json jsonb DEFAULT '[]');
      CREATE TABLE ${schema}.machines (owner_user_id text,machine_id text,name text,auto_assign boolean);
      CREATE TABLE ${schema}.workspaces (workspace_id text,owner_user_id text,machine_id text,canonical_cwd text);
      INSERT INTO ${schema}.space_members (space_id,user_id,role) VALUES
        ('a','owner','member'),('a','admin','admin'),('a','member','member'),('b','owner','member'),('b','admin','admin');
      INSERT INTO ${schema}.machine_daemons (daemon_id,owner_user_id,machine_id) VALUES ('daemon','owner','machine')`);

    const placement = { spaceId: "a", shardId: "test", placementEpoch: 1 };
    const database = savepointDatabase(client, rewrite, (ctx) => {
      if (["registration.enroll.global", "registration.machine-labels"].includes(ctx.operation)
        || ctx.operation.startsWith("registration.environment.")) assert.equal(ctx.placement, undefined);
      else assert.equal(ctx.placement?.shardId, "test");
    });
    const repo = new PostgresAgentRegistrationRepository(database, placement);
    const other = new PostgresAgentRegistrationRepository(database, { ...placement, spaceId: "b" });
    const access = new PostgresRegistrationAccessRepository(database, placement);
    const key = { spaceId: "a", ownerUserId: "owner", machineId: "machine", harness: "codex" };
    const offer = { key, actorUserId: "owner", commandId: "offer-a", displayName: "codex" };
    const rejects = (op, code) => assert.rejects(op, (e) => e.code === code);

    // Offer, replay, cross-Space sharing, grant & configure
    await rejects(() => repo.offer({ ...offer, actorUserId: "admin" }), "registration_owner_required");
    await rejects(() => repo.offer({ ...offer, key: { ...key, machineId: "unowned" } }), "registration_machine_not_owned");
    await rejects(() => repo.offer({ ...offer, key: { ...key, spaceId: "b" } }), "registration_not_found");
    assert.deepEqual(await repo.offer(offer), { key, version: 1, reused: false });
    assert.deepEqual(await repo.offer(offer), { key, version: 1, reused: true });
    await rejects(() => repo.offer({ ...offer, displayName: "changed" }), "idempotency_mismatch");
    await repo.offer({ ...offer, commandId: "offer-again", displayName: "must-not-overwrite" });
    assert.equal((await repo.get({ key, actorUserId: "owner", requestId: "get" })).displayName, "codex");
    await rejects(() => repo.get({ key, actorUserId: "member", requestId: "unshared" }), "registration_not_found");
    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.agent_registrations`)).rows[0].n, 1);
    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.space_agent_registration_access`)).rows[0].n, 0);
    await other.offer({ ...offer, key: { ...key, spaceId: "b" }, commandId: "offer-b" });
    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.agent_registrations`)).rows[0].n, 1);

    const configuration = { model: "model-a", workspaceReferences: ["repo-a"], instructions: "x".repeat(6_000) };
    const configure = { key, actorUserId: "admin", commandId: "config-a", expectedVersion: 1, displayName: "renamed", configuration };
    await rejects(() => repo.configure(configure), "registration_not_granted");
    await access.change({
      key, actorUserId: "owner", commandId: "grant-a", expectedRevision: 1, state: "active",
      limits: { workspaces: ["repo-a"], models: ["model-a"], capabilities: [], maxConcurrent: 2 },
    });
    await rejects(() => repo.configure({ ...configure, actorUserId: "owner" }), "space_policy_authority_required");
    await rejects(() => repo.configure({ ...configure, configuration: { ...configuration, workspaceReferences: ["repo-b"] } }),
      "space_configuration_exceeds_owner_grant");
    assert.deepEqual(await repo.configure(configure), { key, version: 2, reused: false });
    assert.deepEqual(await repo.configure(configure), { key, version: 2, reused: true });
    assert.deepEqual(await repo.configure({ ...configure, configuration: { ...configuration, backend: "other" } }), { key, version: 2, reused: true });
    await rejects(() => repo.configure({ ...configure, commandId: "stale" }), "registration_version_conflict");

    const get = { key, actorUserId: "admin", requestId: "get-config" };
    assert.deepEqual((await repo.get(get)).configuration, configuration);
    assert.equal((await repo.get({ ...get, actorUserId: "member" })).configuration, undefined);
    assert.deepEqual((await other.get({ ...get, key: { ...key, spaceId: "b" } })).configuration, { workspaceReferences: [] });
    assert.equal((await client.query(`SELECT grant_revision FROM ${schema}.space_agent_registration_access`)).rows[0].grant_revision, "2");

    // Listing, wire size, machine names, autoAssign, harness profiles
    const listing = { spaceId: "a", actorUserId: "owner", requestId: "list" };
    await rejects(() => repo.list({ ...listing, actorUserId: "outsider" }), "registration_not_found");
    assert.deepEqual(await repo.list({ ...listing, actorUserId: "member", cursor: JSON.stringify(["zzzz", "machine", "codex"]) }),
      { registrations: [], nextCursor: null });
    let resultBytes = 0;
    const countBytes = (row) => { resultBytes += row.length + 1; };
    client.connection.on("dataRow", countBytes);
    let catalog = await repo.list(listing).finally(() => client.connection.off("dataRow", countBytes));
    assert.ok(resultBytes > 0 && resultBytes < 4_096);
    assert.equal(catalog.registrations[0].machineName, "Registered machine");
    await client.query(`INSERT INTO ${schema}.machines VALUES ('owner','machine','Studio')`);
    catalog = await repo.list(listing);
    assert.deepEqual([catalog.registrations[0].machineName, catalog.registrations[0].live.machine.autoAssign,
      catalog.registrations[0].ownerName, catalog.registrations[0].state, catalog.registrations[0].models],
    ["Studio", undefined, "Owner label", "enabled", []]);
    await client.query(`UPDATE ${schema}.machines SET auto_assign=false WHERE machine_id='machine'`);
    assert.equal((await repo.list(listing)).registrations[0].live.machine.autoAssign, false);
    await client.query(`UPDATE ${schema}.machines SET auto_assign=NULL WHERE machine_id='machine'`);

    assert.deepEqual([catalog.registrations[0].profile, catalog.registrations[0].canDescribe], [{ description: "", revision: 0 }, true]);
    const describe = { spaceId: "a", harness: "codex", requestId: "describe" };
    await rejects(() => repo.describe({ ...describe, actorUserId: "member", description: "mine" }), "harness_profile_authority_required");
    await rejects(() => repo.describe({ ...describe, actorUserId: "outsider", description: "mine" }), "registration_not_found");
    await rejects(() => repo.describe({ ...describe, harness: "claude", actorUserId: "admin", description: "none" }), "registration_not_found");
    const prose = "  擅长代码审计。\nKeep it away from UI work, it is slow there.  ";
    assert.deepEqual(await repo.describe({ ...describe, actorUserId: "owner", description: prose, expectedRevision: 0 }),
      { harness: "codex", description: prose.trim(), revision: 1 });
    assert.deepEqual(await repo.describe({ ...describe, actorUserId: "admin", description: prose }),
      { harness: "codex", description: prose.trim(), revision: 1 });
    await rejects(() => repo.describe({ ...describe, actorUserId: "admin", description: "stale", expectedRevision: 0 }), "harness_profile_revision_conflict");
    assert.equal((await repo.describe({ ...describe, actorUserId: "admin", description: "" })).revision, 2);
    await repo.describe({ ...describe, actorUserId: "admin", description: prose, expectedRevision: 2 });
    const described = (await repo.list({ ...listing, actorUserId: "member" })).registrations[0];
    assert.deepEqual([described.profile, described.canDescribe], [{ description: prose.trim(), revision: 3 }, false]);
    assert.equal((await other.list({ ...listing, spaceId: "b" })).registrations[0].profile.revision, 0);

    // Environment declaration, pagination, observed model/parameter catalog freshness & withdrawal
    await new PostgresAgentEnvironmentRepository(database).change({
      key: { ownerUserId: "owner", machineId: "machine", harness: "codex" }, actorUserId: "owner", commandId: "physical",
      expectedVersion: 0, expectedMachineVersion: 0, machineMaxConcurrent: 2,
      environment: { schemaVersion: 1, enabled: true, models: ["model-a"], availability: "interactive", maxConcurrent: 2, description: "private physical description", capabilities: [] },
    });
    await repo.offer({ ...offer, key: { ...key, harness: "claude" }, commandId: "offer-claude" });
    catalog = await repo.list({ ...listing, limit: 1 });
    assert.equal(catalog.registrations[0].key.harness, "claude");
    const page2 = await repo.list({ ...listing, limit: 1, cursor: catalog.nextCursor });
    assert.deepEqual([page2.registrations[0].key.harness, page2.registrations[0].models, page2.nextCursor], ["codex", ["model-a"], null]);

    await client.query(`INSERT INTO ${schema}.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,updated_at)
      VALUES ('observed-run','owner','observed-channel','running',1,'{}',now());
      INSERT INTO ${schema}.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,
        actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,
        policy_execution_revision,requested_json) VALUES ('observed-run','a','owner','machine','codex','owner',
        'observed-allocation',repeat('a',64),1,1,1,1,'{}')`);
    const parameters = [{ id: "future-speed", label: "Speed", options: ["turbo", "steady"] }];
    const modelObs = {
      model: "model-a",
      parameters: [{ id: "model", label: "Model", options: ["model-a", "private-model"] }, ...parameters],
      parametersObservedAt: new Date(Date.now() - 1000).toISOString(),
      modelsObservedAt: new Date().toISOString(),
      models: [
        { model: "model-a", supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Deep reasoning" }] },
        { model: "private-model", supportedReasoningEfforts: [{ reasoningEffort: "secret-effort" }] },
      ],
    };
    await client.query(`INSERT INTO ${schema}.instances (run_id,instance_id,presentation_json) VALUES ('observed-run','observed-instance',$1)`, [modelObs]);
    assert.deepEqual((await repo.list({ ...listing, actorUserId: "member" })).registrations[0].modelCatalog,
      [{ model: "model-a", description: "", efforts: [{ value: "high", description: "Deep reasoning" }] }]);
    await client.query(`UPDATE ${schema}.instances SET updated_at=now()-interval '3 days'`);
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "codex").modelCatalog, undefined);
    await client.query(`UPDATE ${schema}.instances SET updated_at=now(), presentation_json=$1`,
      [{ ...modelObs, modelsObservedAt: new Date(Date.now() - 2 * 86_400_000).toISOString() }]);
    const indep = (await repo.list(listing)).registrations.find((r) => r.key.harness === "codex");
    assert.deepEqual([indep.modelCatalog, indep.parameters, indep.parameterModel], [undefined, parameters, "model-a"]);
    await client.query(`INSERT INTO ${schema}.instances (run_id,instance_id,presentation_json) VALUES ('observed-run','withdrawal-instance',$1)`,
      [{ parameters: [], parametersObservedAt: new Date().toISOString() }]);
    assert.deepEqual((await repo.list(listing)).registrations.find((r) => r.key.harness === "codex").parameters, []);
    await client.query(`UPDATE ${schema}.instances SET presentation_json=jsonb_set(presentation_json,'{parametersObservedAt}',$1)`,
      [JSON.stringify(new Date(Date.now() - 2 * 86_400_000).toISOString())]);
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "codex").parameters, undefined);

    const publicPage = await repo.list({ ...listing, actorUserId: "member" });
    assert.equal(publicPage.registrations.length, 1);
    assert.equal(JSON.stringify(publicPage).includes("repo-a"), false);
    assert.equal(JSON.stringify(publicPage).includes("private physical"), false);
    await rejects(() => repo.list({ ...listing, cursor: "[1,2,3]" }), "invalid_registration_cursor");

    // Live machine status, running Instances visibility, quota visibility, resources, platform
    const codexLive = async (actorUserId) => (await repo.list({ ...listing, actorUserId }))
      .registrations.find((r) => r.key.harness === "codex").live;
    await client.query(`INSERT INTO ${schema}.channels (channel_id,space_id,mode,metadata_json,version) VALUES
      ('open-channel','a','open','{}',1),('closed-channel','a','closed','{}',1),('other-space','b','open','{}',1);
      INSERT INTO ${schema}.channel_access VALUES ('closed-channel','a','user','owner');
      INSERT INTO ${schema}.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES
        ('open-run','owner','open-channel','running',1,'{"machineId":"machine"}','2026-09-28T10:00:00Z',now()),
        ('closed-run','owner','closed-channel','starting',1,'{"machineId":"machine"}','2026-09-28T11:00:00Z',now()),
        ('done-run','owner','open-channel','exited',1,'{"machineId":"machine"}','2026-09-28T09:00:00Z',now()),
        ('elsewhere-run','owner','other-space','running',1,'{"machineId":"machine"}','2026-09-28T08:00:00Z',now());
      INSERT INTO ${schema}.instances (instance_id,run_id,channel_id,channel_instance_id,status) VALUES
        ('open-instance','open-run','open-channel',2,'online'),('closed-instance','closed-run','closed-channel',1,'offline'),
        ('done-instance','done-run','open-channel',1,'offline'),('elsewhere-instance','elsewhere-run','other-space',1,'online')`);
    for (const [run, sp] of [["open-run", "a"], ["closed-run", "a"], ["done-run", "a"], ["elsewhere-run", "b"]]) {
      await client.query(`INSERT INTO ${schema}.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,
        actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,
        policy_execution_revision,requested_json) VALUES ($1,$2,'owner','machine','codex','owner',$3,repeat('a',64),1,1,1,1,'{}')`,
      [run, sp, `${run}-allocation`]);
    }
    const ownerLive = await codexLive("owner");
    assert.equal(ownerLive.machine.online, true);
    assert.ok(Date.parse(ownerLive.machine.lastSeenAt));
    assert.deepEqual(ownerLive.running, [
      { instanceId: "open-instance", channelId: "open-channel", channelInstanceId: "2", since: "2026-09-28T10:00:00.000Z" },
      { instanceId: "closed-instance", channelId: "closed-channel", channelInstanceId: "1", since: "2026-09-28T11:00:00.000Z" },
    ]);
    assert.deepEqual((await codexLive("admin")).running.map((r) => r.instanceId), ["open-instance", "closed-instance"]);
    assert.deepEqual((await codexLive("member")).running.map((r) => r.instanceId), ["open-instance"]);
    assert.equal(ownerLive.quota, undefined);

    await client.query(`INSERT INTO ${schema}.registration_quota_observations (owner_user_id,quota_pool_id,remaining,
      observed_at,expires_at,source,windows_json) VALUES ('owner','registration:machine:codex',14,
      now()-interval '1 minute',now()+interval '1 hour','provider','[{"usedPercent":86}]')`);
    assert.deepEqual([(await codexLive("owner")).quota.remainingPercent, (await codexLive("admin")).quota.remainingPercent, (await codexLive("member")).quota], [14, 14, undefined]);
    const weekly = new Date(Date.now() + 86_400_000).toISOString();
    await client.query(`UPDATE ${schema}.registration_quota_observations SET windows_json=$1::jsonb`, [JSON.stringify([
      { label: "5h", usedPercent: 30, resetAt: new Date(Date.now() - 1000).toISOString() },
      { label: "1w", usedPercent: 86, resetAt: weekly }, { usedPercent: 12 },
    ])]);
    assert.deepEqual((await codexLive("owner")).quota.windows, [{ label: "1w", usedPercent: 86, resetAt: weekly }, { usedPercent: 12 }]);
    await client.query(`UPDATE ${schema}.registration_quota_observations SET observed_at=now()-interval '2 hours',expires_at=now()-interval '1 hour'`);
    assert.equal((await codexLive("owner")).quota, undefined);

    const sample = (epoch) => JSON.stringify({ machineResources: { connectionEpoch: epoch, observedAt: "2026-09-01T00:00:00.000Z", cpuUsagePercent: 42, cpuLogicalCount: 8 } });
    await client.query(`UPDATE ${schema}.machine_daemons SET metadata_json=$1::jsonb`, [sample(3)]);
    assert.deepEqual((await codexLive("member")).machine.resources, { observedAt: "2026-09-01T00:00:00.000Z", cpuUsagePercent: 42, cpuLogicalCount: 8 });
    await client.query(`UPDATE ${schema}.machine_daemons SET metadata_json=$1::jsonb`, [sample(2)]);
    assert.equal((await codexLive("owner")).machine.resources, undefined);
    await client.query(`UPDATE ${schema}.machine_daemons SET metadata_json=jsonb_set($1::jsonb,'{platform}','"darwin"')`, [sample(3)]);
    assert.equal((await codexLive("member")).machine.platform, "macos");
    await client.query(`UPDATE ${schema}.machine_daemons SET metadata_json=jsonb_set($1::jsonb,'{platform}','"plan9"')`, [sample(3)]);
    assert.equal((await codexLive("member")).machine.platform, undefined);
    await client.query(`UPDATE ${schema}.machine_daemons SET metadata_json=$1::jsonb,status='offline',updated_at='2026-09-01T00:00:00Z'`, [sample(3)]);
    assert.deepEqual((await codexLive("owner")).machine, { online: false, lastSeenAt: "2026-09-01T00:00:00.000Z" });
    await client.query(`UPDATE ${schema}.machine_daemons SET status='online',updated_at=now()`);

    // Retired role snapshot preservation
    const role = { roleId: "role-reviewer", roleVersion: "1.0.0", roleDigest: `sha256:${"c".repeat(64)}` };
    const snapshot = { ...role, name: "Reviewer", avatarUrl: "/roles/reviewer.png", initialPrompt: "Review carefully.", reminder: "Stay on the diff.", skills: [], appRequirements: [] };
    await client.query(`UPDATE ${schema}.space_agent_registrations SET role_json=$1::jsonb,
      configuration_json=configuration_json||jsonb_build_object('role',$2::jsonb) WHERE space_id='a' AND harness='codex'`,
    [JSON.stringify(snapshot), JSON.stringify(role)]);
    assert.equal((await repo.get(get)).role, undefined);
    assert.equal(Object.hasOwn((await repo.get(get)).configuration, "role"), false);
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "codex").role, undefined);
    assert.deepEqual(await repo.configure({ ...configure, commandId: "config-retired-role", expectedVersion: 2, configuration: { ...configuration, role } }), { key, version: 3, reused: false });
    const stored = (await client.query(`SELECT role_json,configuration_json FROM ${schema}.space_agent_registrations WHERE space_id='a' AND harness='codex'`)).rows[0];
    assert.deepEqual(stored.role_json, snapshot);
    assert.equal(Object.hasOwn(stored.configuration_json, "role"), false);
    assert.deepEqual(await repo.configure({ ...configure, commandId: "config-after-role", expectedVersion: 3 }), { key, version: 4, reused: false });

    // One-command repo.create, access confirmation, workspace widening, revoke/restore, revision overflow, OpenCode cold models, admin removal
    await client.query(`INSERT INTO ${schema}.workspaces VALUES ('ws-1','owner','machine','/repo/one'),
      ('ws-2','owner','machine','/repo/two'),('ws-foreign','someone','machine','/repo/foreign')`);
    const createKey = { ...key, harness: "gemini" };
    const creation = {
      key: createKey, actorUserId: "owner", commandId: "create-gemini", displayName: "gemini", defaultWorkspace: "/repo/two",
      environment: { schemaVersion: 1, enabled: true, models: ["model-g"], description: "", availability: "interactive", capabilities: [], launch: { runtime: "gemini" } },
    };
    await rejects(() => repo.create({ ...creation, actorUserId: "admin" }), "registration_owner_required");
    await rejects(() => repo.create({ ...creation, environment: { ...creation.environment, launch: undefined } }), "invalid_registration_environment");
    await client.query(`INSERT INTO ${schema}.space_member_creation_policies VALUES ('a','admins')`);
    await rejects(() => repo.create(creation), "registration_creation_restricted");
    await client.query(`UPDATE ${schema}.space_member_creation_policies SET agent_creation_policy='members'`);
    assert.deepEqual(await repo.create(creation), { key: createKey, version: 1, reused: false });
    assert.deepEqual(await repo.create(creation), { key: createKey, version: 1, reused: true });
    assert.deepEqual(await repo.create({ ...creation, commandId: "create-gemini-again" }), { key: createKey, version: 1, reused: false });
    const created = await repo.get({ key: createKey, actorUserId: "owner", requestId: "get-created" });
    assert.deepEqual([created.displayName, created.access.grant.state, created.configuration.workspaceReferences, created.configuration.routing.defaultWorkspace],
      ["gemini", "active", ["ws-1", "ws-2"], "ws-2"]);
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "gemini").state, "enabled");

    const launchAccess = async () => (await repo.list(listing)).registrations.find((r) => r.key.harness === "gemini").access;
    assert.deepEqual([(await launchAccess()).mode, (await launchAccess()).confirmed, (await launchAccess()).approvesRequests], ["full", false, true]);
    const confirming = { ...creation, commandId: "create-gemini-confirm", environment: { ...creation.environment, models: [], launch: { runtime: "other-gemini", access: "full" } } };
    await repo.create(confirming);
    const held = async () => (await client.query(`SELECT declaration_json AS d,version FROM ${schema}.agent_registration_environments WHERE harness='gemini'`)).rows[0];
    assert.deepEqual([(await held()).d.launch, (await held()).d.models, Number((await held()).version)], [{ runtime: "gemini", runtimeArgs: [], access: "full" }, ["model-g"], 2]);
    assert.equal((await launchAccess()).confirmed, true);
    await repo.create({ ...confirming, commandId: "create-gemini-ask", environment: { ...confirming.environment, launch: { runtime: "gemini", access: "ask" } } });
    assert.deepEqual([(await held()).d.launch.access, Number((await held()).version)], ["full", 2]);

    await client.query(`INSERT INTO ${schema}.workspaces VALUES ('ws-3','owner','machine','/repo/three')`);
    await rejects(() => repo.create({ ...creation, actorUserId: "admin", commandId: "create-gemini-admin" }), "registration_owner_required");
    await changeSpaceState(database, placement, { key: createKey, actorUserId: "admin", commandId: "disable-gemini", expectedRevision: 1, state: "disabled" });
    const again = { ...creation, commandId: "create-gemini-ws3", defaultWorkspace: "/repo/three" };
    assert.deepEqual(await repo.create(again), { key: createKey, version: 2, reused: false });
    assert.deepEqual(await repo.create(again), { key: createKey, version: 2, reused: true });
    const widened = await repo.get({ key: createKey, actorUserId: "owner", requestId: "get-widened" });
    assert.deepEqual([widened.configuration.workspaceReferences, widened.configuration.routing.defaultWorkspace,
      widened.access.grant.revision, widened.access.grant.executionRevision, widened.access.policy.state, widened.access.policy.revision, widened.access.policy.executionRevision],
    [["ws-1", "ws-2", "ws-3"], "ws-3", 2, 1, "disabled", 2, 2]);
    assert.deepEqual(await access.change({ key: createKey, actorUserId: "owner", commandId: "remove-gemini", expectedRevision: 2, state: "revoked", limits: widened.access.grant.limits }), { revision: 3, reused: false });
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "gemini").state, "revoked");
    assert.deepEqual(await repo.create({ ...creation, commandId: "create-gemini-restore" }), { key: createKey, version: 3, reused: false });
    const restored = await repo.get({ key: createKey, actorUserId: "owner", requestId: "get-restored" });
    assert.deepEqual([restored.access.grant.state, restored.access.grant.revision, restored.access.grant.executionRevision,
      restored.configuration.routing.defaultWorkspace, restored.access.policy.state], ["active", 4, 4, "ws-2", "disabled"]);
    await changeSpaceState(database, placement, { key: createKey, actorUserId: "admin", commandId: "enable-gemini", expectedRevision: 2, state: "enabled" });
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "gemini").state, "enabled");

    const changes = (await client.query(`SELECT authority,revision,command_id,reconcile_state FROM ${schema}.registration_access_changes WHERE harness='gemini' ORDER BY authority,revision`)).rows;
    assert.deepEqual(changes.filter((r) => r.authority === "owner").map((r) => [Number(r.revision), r.command_id, r.reconcile_state]),
      [[2, "create-gemini-ws3", "completed"], [3, "remove-gemini", "completed"], [4, "create-gemini-restore", "completed"]]);

    await client.query(`UPDATE ${schema}.space_agent_registration_access SET grant_revision=$1 WHERE harness='gemini'`, [Number.MAX_SAFE_INTEGER]);
    await client.query(`INSERT INTO ${schema}.workspaces VALUES ('ws-4','owner','machine','/repo/four')`);
    await rejects(() => repo.create({ ...creation, commandId: "overflow-gemini", defaultWorkspace: "/repo/four" }), "authorization_revision_overflow");
    const unchanged = await repo.get({ key: createKey, actorUserId: "owner", requestId: "after-overflow" });
    assert.deepEqual([unchanged.version, unchanged.configuration, unchanged.access.grant.limits], [restored.version, restored.configuration, restored.access.grant.limits]);
    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.registration_access_changes WHERE command_id='overflow-gemini'`)).rows[0].n, 0);

    await repo.create({ ...creation, key: { ...key, harness: "opencode" }, displayName: "OpenCode", commandId: "create-opencode", environment: { ...creation.environment, models: [], launch: { runtime: "opencode" } } });
    const cold = async () => (await repo.list({ ...listing, actorUserId: "member" })).registrations.find((r) => r.key.harness === "opencode");
    const observe = (age, capable) => client.query(`UPDATE ${schema}.machine_daemons SET status='online',capabilities_json=$1,metadata_json=jsonb_build_object('harnesses',$2::jsonb) WHERE machine_id='machine'`,
      [JSON.stringify(capable ? ["registration_native_model_v1"] : []), JSON.stringify({
        schemaVersion: 1, capturedAt: new Date(Date.now() - age).toISOString(),
        items: [{ id: "opencode", installed: true, probeStatus: "ok", version: "2.5.1", modelIds: ["vendor/model-a", "vendor/nested/model-b"] }],
      })]);
    await observe(1000, true);
    const fresh = await cold();
    assert.deepEqual([fresh.nativeModels, fresh.modelCatalog.map((r) => r.model), fresh.models], [true, ["vendor/model-a", "vendor/nested/model-b"], []]);
    await observe(86_400_001, true);
    assert.equal((await cold()).modelCatalog, undefined);
    await observe(1000, false);
    assert.equal((await cold()).modelCatalog, undefined);

    const grantLimits = { workspaces: ["repo-a"], models: ["model-a"], capabilities: [], maxConcurrent: 2 };
    const removal = { key, actorUserId: "admin", commandId: "admin-remove", expectedRevision: 2, state: "revoked", limits: grantLimits };
    assert.equal((await repo.get({ key, actorUserId: "admin", requestId: "admin-caps" })).canRemoveFromSpace, true);
    assert.equal((await repo.get({ key, actorUserId: "member", requestId: "member-caps" })).canRemoveFromSpace, false);
    assert.equal((await repo.list({ ...listing, actorUserId: "admin" })).registrations.every((r) => r.canRemoveFromSpace), true);
    await rejects(() => access.change({ ...removal, actorUserId: "member" }), "registration_not_found");
    await rejects(() => access.change({ ...removal, state: "active" }), "registration_owner_required");
    await rejects(() => access.change({ ...removal, limits: { ...grantLimits, models: ["model-a", "model-b"] } }), "registration_owner_required");
    assert.deepEqual(await access.change(removal), { revision: 3, reused: false });
    assert.equal((await repo.list(listing)).registrations.find((r) => r.key.harness === "codex").state, "revoked");
    await rejects(() => access.change({ ...removal, commandId: "admin-restore", expectedRevision: 3, state: "active" }), "registration_owner_required");
    assert.deepEqual(await access.change({ ...removal, actorUserId: "owner", commandId: "owner-restore", expectedRevision: 3, state: "active" }), { revision: 4, reused: false });
    await client.query(`UPDATE ${schema}.space_members SET role='member' WHERE user_id='admin' AND space_id='a'`);
    await rejects(() => repo.configure(configure), "space_policy_authority_required");
    await client.query(`DELETE FROM ${schema}.space_members WHERE space_id='a' AND user_id='owner'`);
    await rejects(() => repo.offer(offer), "registration_not_found");
  });
});

integration("registration catalog scans recent Instances once via index and deduplicates shared catalogs on the wire", async () => {
  const isolated = await isolatedPostgres("reg_catalog_recent_scan");
  const { client } = isolated;
  try {
    await client.query(`
      INSERT INTO data.spaces (space_id,owner_user_id,name,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ('s','u1','Space','s-rank',1,'{}',now(),now());
      INSERT INTO data.space_members (space_id,user_id,role,version,email,display_name,created_at,updated_at) VALUES ('s','u1','owner',1,'u1@example.test','Owner',now(),now());
      INSERT INTO data.machines (owner_user_id,machine_id,name) VALUES ('u1','m1','M1'),('u1','m2','M2');
      INSERT INTO data.machine_daemons (daemon_id,owner_user_id,owner_email,machine_id,status,capabilities_json,metadata_json,connection_epoch,version,created_at,updated_at)
        VALUES ('d1','u1','u1@example.test','m1','online','["registration_native_model_v1"]','{}',1,1,now(),now()),
               ('d2','u1','u1@example.test','m2','online','["registration_native_model_v1"]','{}',1,1,now(),now());
      INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at,activity_at) VALUES ('c1','s','general','general','open','c1-rank',1,'{}',now(),now(),now());
      INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at) VALUES ('u1','m1','codex',1,now(),now()),('u1','m2','codex',1,now(),now());
      INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
        VALUES ('s','u1','m1','codex','codex-1','{}',1,now(),now()),('s','u1','m2','codex','codex-2','{}',1,now(),now());
      INSERT INTO data.space_agent_registration_access (space_id,owner_user_id,machine_id,harness,grant_state,grant_limits,grant_revision,grant_execution_revision,policy_state,policy_limits,policy_revision,policy_execution_revision,updated_at)
        VALUES ('s','u1','m1','codex','active','{"models":[],"workspaces":[],"capabilities":[],"maxConcurrent":2}',1,1,'enabled','{"models":[],"workspaces":[],"capabilities":[],"maxConcurrent":2}',1,1,now()),
               ('s','u1','m2','codex','active','{"models":[],"workspaces":[],"capabilities":[],"maxConcurrent":2}',1,1,'enabled','{"models":[],"workspaces":[],"capabilities":[],"maxConcurrent":2}',1,1,now())`);
    const sharedModels = Array.from({ length: 12 }, (_, i) => ({
      model: `model-${i}`, description: `Shared model catalog entry ${i} ${"x".repeat(80)}`,
      supportedReasoningEfforts: [{ reasoningEffort: "high", description: "Deep reasoning" }],
    }));
    const observedAt = new Date(Date.now() - 5_000).toISOString();
    const sharedPresentation = JSON.stringify({
      model: "model-0", models: sharedModels, modelsObservedAt: observedAt,
      parameters: [{ id: "speed", label: "Speed", options: Array.from({ length: 20 }, (_, i) => `opt-${i}-${"y".repeat(24)}`) }],
      parametersObservedAt: observedAt,
    });
    await client.query(`
      INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
      SELECT 'c1:'||n||'#1','u1','c1','exited',1,'{}',now()-interval '10 days',now()-interval '10 days' FROM generate_series(1,2000) n;
      INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json,created_at)
      SELECT 'c1:'||n||'#1','s','u1',CASE WHEN n%2=0 THEN 'm1' ELSE 'm2' END,'codex','u1','old-alloc-'||n,repeat('a',64),1,1,1,1,'{}',now()-interval '10 days' FROM generate_series(1,2000) n;
      INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at,presentation_json)
      SELECT 'c1:'||n,'c1:'||n||'#1','c1',n,'offline',1,now()-interval '10 days',now()-interval '10 days','{}'::jsonb FROM generate_series(1,2000) n;
      INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at) VALUES ('c1:9001#1','u1','c1','exited',1,'{}',now(),now()),('c1:9002#1','u1','c1','exited',1,'{}',now(),now());
      INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json,created_at)
      VALUES ('c1:9001#1','s','u1','m1','codex','u1','recent-alloc-1',repeat('a',64),1,1,1,1,'{}',now()),('c1:9002#1','s','u1','m2','codex','u1','recent-alloc-2',repeat('a',64),1,1,1,1,'{}',now())`);
    await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at,presentation_json)
      VALUES ('c1:9001','c1:9001#1','c1',9001,'offline',1,now(),now(),$1::jsonb),('c1:9002','c1:9002#1','c1',9002,'offline',1,now(),now(),$1::jsonb)`, [sharedPresentation]);
    await client.query("ANALYZE data.instances; ANALYZE data.run_agent_registrations;");

    let capturedSql = null, capturedValues = null;
    const origQuery = client.query.bind(client);
    const wrapRepo = new PostgresAgentRegistrationRepository({
      cacheMode: "disabled",
      transaction: async (_ctx, fn) => fn({
        query: async (q) => {
          if (q.name === "registration_catalog_page_v12") { capturedSql = q.text; capturedValues = q.values; }
          return (await origQuery(q.text, q.values)).rows;
        },
      }),
    }, { spaceId: "s", shardId: "test", placementEpoch: 1 });
    let wireBytes = 0;
    const onDataRow = (row) => { wireBytes += row.length + 1; };
    client.connection.on("dataRow", onDataRow);
    const page = await wrapRepo.list({ spaceId: "s", actorUserId: "u1", requestId: "dedup" })
      .finally(() => client.connection.off("dataRow", onDataRow));
    assert.equal(page.registrations.length, 2);
    assert.equal(page.registrations[0].modelCatalog?.length, 12);
    assert.deepEqual(page.registrations[1].modelCatalog, page.registrations[0].modelCatalog);
    assert.deepEqual(page.registrations[1].parameters, page.registrations[0].parameters);
    assert.ok(wireBytes < Buffer.byteLength(sharedPresentation, "utf8") * 1.6);

    const p1 = await wrapRepo.list({ spaceId: "s", actorUserId: "u1", requestId: "p1", limit: 1 });
    assert.equal(p1.registrations[0].modelCatalog?.length, 12);
    assert.ok(p1.nextCursor);
    const p2 = await wrapRepo.list({ spaceId: "s", actorUserId: "u1", requestId: "p2", limit: 1, cursor: p1.nextCursor });
    assert.equal(p2.registrations[0].modelCatalog?.length, 12);
    assert.equal(p2.nextCursor, null);

    const plan = (await origQuery(`EXPLAIN (FORMAT JSON) ${capturedSql}`, capturedValues)).rows[0]["QUERY PLAN"][0].Plan;
    const walk = function* (n) { yield n; for (const c of n.Plans ?? []) yield* walk(c); };
    const allNodes = [...walk(plan)];
    assert.deepEqual(allNodes.filter((n) => n["Node Type"] === "Seq Scan" && n["Relation Name"] === "instances"), []);
    assert.equal(allNodes.some((n) => n["Index Name"] === "instances_updated_at_idx"), true);
  } finally {
    await isolated.close();
  }
});

integration("concurrent offers converge and conflicting Space edits cannot overwrite each other", async () => {
  await withDropSchema("registration_concurrency", async ({ client, schema, rewrite, database }) => {
    await createBaseRuntimeStubs(client, rewrite);
    await applyTestMigrations(client, COMMAND_REG_MIGRATIONS, rewrite);
    await client.query(`INSERT INTO ${schema}.agent_registration_authority (space_id,mode,manifest_digest,version)
      VALUES ('a','composite',repeat('a',64),1),('b','composite',repeat('b',64),1);
      CREATE TABLE ${schema}.space_members (space_id text,user_id text,role text);
      CREATE TABLE ${schema}.space_member_creation_policies (space_id text,agent_creation_policy text);
      CREATE TABLE ${schema}.machine_daemons (daemon_id text,owner_user_id text,machine_id text);
      INSERT INTO ${schema}.space_members VALUES ('a','owner','owner'),('a','admin','admin');
      INSERT INTO ${schema}.machine_daemons VALUES ('daemon','owner','machine')`);
    const placement = { spaceId: "a", shardId: "test", placementEpoch: 1 };
    const repo = new PostgresAgentRegistrationRepository(database, placement);
    const key = { spaceId: "a", ownerUserId: "owner", machineId: "machine", harness: "codex" };
    const offer = { key, actorUserId: "owner", commandId: "same-offer", displayName: "codex" };
    const offered = await Promise.all([repo.offer(offer), repo.offer(offer), repo.offer({ ...offer, commandId: "other-offer" })]);
    assert.equal(offered.filter((r) => r.reused).length, 1);
    assert.ok(offered.every((r) => r.version === 1));
    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.agent_registrations`)).rows[0].n, 1);
    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.space_agent_registrations`)).rows[0].n, 1);

    const access = new PostgresRegistrationAccessRepository(database, placement);
    const limits = { models: ["model-a"], workspaces: [], secrets: [], capabilities: [], maxConcurrent: 2 };
    await access.change({ key, actorUserId: "owner", commandId: "grant", state: "active", expectedRevision: 1, limits });
    const configure = { key, actorUserId: "admin", commandId: "configure-a", expectedVersion: 1, displayName: "first", configuration: { model: "model-a", workspaceReferences: [], secretReferences: [] } };
    const changed = await Promise.allSettled([repo.configure(configure), repo.configure({ ...configure, actorUserId: "owner", commandId: "configure-b", displayName: "second" })]);
    assert.equal(changed.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(changed.find((r) => r.status === "rejected").reason.code, "registration_version_conflict");
    assert.equal((await repo.get({ key, actorUserId: "owner", requestId: "read" })).version, 2);

    await access.change({ key, actorUserId: "owner", commandId: "expand-owner", state: "active", expectedRevision: 2, limits: { ...limits, models: ["model-a", "model-b"] } });
    await access.change({ key, actorUserId: "owner", commandId: "reduce-owner-capacity", state: "active", expectedRevision: 3, limits: { ...limits, models: ["model-a", "model-b"], maxConcurrent: 1 } });
    const grant = (await client.query(`SELECT grant_revision,grant_execution_revision FROM ${schema}.space_agent_registration_access`)).rows[0];
    assert.deepEqual([grant.grant_revision, grant.grant_execution_revision], ["4", "2"]);
  }, { timeoutMs: 5000 });
});

integration("Space shards share global enrollment, and interrupted sharing resumes without restoring stale authorization", async () => {
  assert.ok(url);
  const setup = new Client({ connectionString: url });
  await setup.connect();
  const schemas = Object.fromEntries(["directory", "a", "b"].map((n) => [n, `registration_shards_${process.pid}_${n}`]));
  const rewrite = (schema, text) => text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
  let revokeBeforeShare = false;
  try {
    for (const [name, schema] of Object.entries(schemas)) {
      await setup.query(`CREATE SCHEMA ${schema}`);
      await applyTestMigrations(setup, [
        "0059_expand_agent_registration_keys.sql", "0060_expand_registration_access.sql",
        "0061_expand_registration_commands.sql", "0062_expand_registration_execution_revision.sql",
        "0067_expand_registration_grant_execution_revision.sql", "0063_expand_registration_authority.sql",
        "0064_expand_registration_enrollments.sql", "0101_expand_registration_role.sql",
      ], (text) => rewrite(schema, text));
      await setup.query(`CREATE TABLE ${schema}.space_members (space_id text,user_id text,role text);
        CREATE TABLE ${schema}.space_member_creation_policies (space_id text,agent_creation_policy text);
        CREATE TABLE ${schema}.machine_daemons (daemon_id text,owner_user_id text,machine_id text)`);
      if (name === "directory") {
        await setup.query(`INSERT INTO ${schema}.machine_daemons VALUES ('daemon','owner','machine')`);
      } else {
        await setup.query(`INSERT INTO ${schema}.space_members VALUES ($1,'owner','owner')`, [name]);
        await setup.query(`INSERT INTO ${schema}.agent_registration_authority (space_id,mode,manifest_digest,version) VALUES ($1,'composite',repeat('a',64),1)`, [name]);
      }
    }
    const database = postgresConnections(undefined, {
      rewrite: (text, ctx) => rewrite(schemas[ctx.placement?.shardId ?? "directory"], text),
      checkContext: async (ctx) => {
        const schema = schemas[ctx.placement?.shardId ?? "directory"];
        assert.ok(schema);
        if (revokeBeforeShare && ctx.operation === "registration.offer") {
          revokeBeforeShare = false;
          await setup.query(`DELETE FROM ${schema}.space_members WHERE user_id='owner'`);
        }
      },
    });
    const repoFor = (spaceId) => new PostgresAgentRegistrationRepository(database, { spaceId, shardId: spaceId, placementEpoch: 1 });
    const offer = (spaceId) => ({ key: { spaceId, ownerUserId: "owner", machineId: "machine", harness: "codex" }, actorUserId: "owner", commandId: `offer-${spaceId}`, displayName: `codex-${spaceId}` });
    await repoFor("a").offer(offer("a"));
    revokeBeforeShare = true;
    await assert.rejects(() => repoFor("b").offer(offer("b")), (e) => e.code === "registration_not_found");
    const count = async (schema, table) => (await setup.query(`SELECT count(*)::int n FROM ${schema}.${table}`)).rows[0].n;
    assert.deepEqual([await count(schemas.directory, "agent_registrations"), await count(schemas.directory, "agent_registration_enrollments"), await count(schemas.b, "space_agent_registrations")], [1, 2, 0]);
    await assert.rejects(() => repoFor("b").offer(offer("b")), (e) => e.code === "registration_not_found");
    await setup.query(`INSERT INTO ${schemas.b}.space_members VALUES ('b','owner','owner')`);
    await assert.rejects(() => repoFor("b").offer({ ...offer("b"), displayName: "changed" }), (e) => e.code === "idempotency_mismatch");
    await repoFor("b").offer(offer("b"));
    assert.equal(await count(schemas.directory, "agent_registrations"), 1);
    for (const name of ["a", "b"]) {
      assert.deepEqual([await count(schemas[name], "agent_registration_enrollments"), await count(schemas[name], "agent_registrations"), await count(schemas[name], "space_agent_registrations")], [0, 1, 1]);
      assert.equal((await repoFor(name).get({ key: offer(name).key, actorUserId: "owner", requestId: "read" })).displayName, `codex-${name}`);
    }
  } finally {
    for (const schema of Object.values(schemas)) await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await setup.end();
  }
});

integration("owner grants, Space policy mutations, and Run registration authority enforce roles, CAS, replay, pause, and revocation", async () => {
  await withTestSchema("registration_access_run", async ({ client, schema, rewrite }) => {
    await client.query(`CREATE TABLE ${schema}.runs (run_id text PRIMARY KEY,owner_user_id text,channel_id text,
      status text DEFAULT 'running',version bigint DEFAULT 1,created_at timestamptz DEFAULT now(),
      updated_at timestamptz DEFAULT now(),metadata_json jsonb DEFAULT '{}');
      CREATE TABLE ${schema}.instances (instance_id text PRIMARY KEY,run_id text,channel_id text);
      CREATE TABLE ${schema}.agent_launches (launch_id text PRIMARY KEY,run_id text,channel_id text,instance_id text)`);
    await applyTestMigrations(client, CORE_REG_MIGRATIONS, rewrite);
    await registrationChannelTables(client, schema);
    await client.query(`INSERT INTO ${schema}.agent_registration_authority (space_id,mode,manifest_digest,version)
      VALUES ('a','composite',repeat('a',64),1),('b','composite',repeat('b',64),1);
      INSERT INTO ${schema}.channels VALUES ('channel-a','a','open','{}',1,NULL),('channel-b','b','open','{}',1,NULL);
      INSERT INTO ${schema}.space_members VALUES
        ('a','owner','member'),('a','admin','admin'),('a','member','member'),('b','owner','member'),('b','admin','admin');
      INSERT INTO ${schema}.agent_registrations VALUES ('owner','machine','codex',1,now(),now());
      INSERT INTO ${schema}.space_agent_registrations VALUES
        ('a','owner','machine','codex','codex','{}',1,now(),now()),('b','owner','machine','codex','codex','{}',1,now(),now())`);

    const database = savepointDatabase(client, rewrite);
    const placement = { spaceId: "a", shardId: "test", placementEpoch: 1 };
    const repo = new PostgresRegistrationAccessRepository(database, placement);
    const key = { spaceId: "a", ownerUserId: "owner", machineId: "machine", harness: "codex" };
    const limits = { workspaces: ["repo-a"], models: ["model-a"], secrets: [], capabilities: ["approved-capability"], maxConcurrent: 2 };
    const grant = { key, actorUserId: "owner", state: "active", expectedRevision: 1, commandId: "grant-a", limits };
    const rejects = (input, code) => assert.rejects(() => repo.change(input), (e) => e.code === code);

    await rejects({ ...grant, actorUserId: "admin" }, "registration_owner_required");
    assert.deepEqual(await repo.change(grant), { revision: 2, reused: false });
    assert.deepEqual(await repo.change(grant), { revision: 2, reused: true });
    await rejects({ ...grant, state: "revoked" }, "idempotency_mismatch");
    await rejects({ ...grant, commandId: "stale-grant" }, "authorization_revision_conflict");
    await rejects({ ...grant, actorUserId: "member", commandId: "member-grant", expectedRevision: 2 }, "registration_not_found");
    await rejects({ ...grant, key: { ...key, spaceId: "b" } }, "registration_not_found");

    const requested = { ...limits, maxConcurrent: 1 };
    const admit = (patch) => database.transaction({}, (tx) => requireRegistrationAdmission(tx, {
      key, actorUserId: "member", channelId: "channel-a", requested, ...patch,
    }));
    const admission = await admit({});
    assert.equal(admission.allowed, true);
    await assert.rejects(() => admit({ actorUserId: "outsider" }), (e) => e.code === "channel_not_found");
    await assert.rejects(() => admit({ key: { ...key, spaceId: "b" } }), (e) => e.code === "channel_not_found");
    await assert.rejects(() => admit({ fence: { ...admission.fence, grantRevision: 1 } }), (e) => e.code === "registration_stale_authorization");

    // Run registration access checks bound to admission fence
    await client.query(`INSERT INTO ${schema}.runs (run_id,owner_user_id,channel_id) VALUES ('run','owner','channel-a'),('unbound','owner','channel-a')`);
    await client.query(`INSERT INTO ${schema}.run_agent_registrations
        (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
         grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
      VALUES ('run','a','owner','machine','codex','member','allocation',repeat('a',64),$1,$2,$3,$4,$5)`,
    [admission.fence.grantRevision, admission.fence.grantExecutionRevision, admission.fence.policyRevision,
      admission.fence.policyExecutionRevision, JSON.stringify(requested)]);
    const checkRun = (patch = {}) => database.transaction({}, (tx) => requireRunRegistrationAccess(tx, {
      runId: "run", channelId: "channel-a", phase: "continuation",
      error: (code, status) => Object.assign(new Error(code), { code, status }), ...patch,
    }));
    const deniesRun = (patch, code) => assert.rejects(() => checkRun(patch), (e) => e.code === code);
    await checkRun();
    await checkRun({ phase: "admission" });
    await deniesRun({ runId: "unbound" }, "registration_run_admission_missing");
    await deniesRun({ channelId: "channel-b" }, "registration_run_admission_missing");
    await checkRun({ resources: [{ kind: "capabilities", reference: "approved-capability" }] });
    await deniesRun({ resources: [{ kind: "capabilities", reference: "approved-capability" }, { kind: "capabilities", reference: "another-capability" }] }, "registration_resource_not_admitted");

    // Grant expansion keeps continuation valid, invalidates admission phase
    await repo.change({ ...grant, expectedRevision: 2, commandId: "expand-models", limits: { ...limits, models: ["model-a", "model-b"] } });
    await checkRun();
    await deniesRun({ phase: "admission" }, "registration_stale_authorization");
    await client.query(`UPDATE ${schema}.space_members SET role='viewer' WHERE user_id='member'`);
    await deniesRun({}, "channel_not_found");
    await client.query(`UPDATE ${schema}.space_members SET role='member' WHERE user_id='member'`);

    // Space disable/enable fences new and continuation work
    const space = (patch) => changeSpaceState(database, placement, {
      key, actorUserId: "admin", commandId: "disable-a", expectedRevision: 1, state: "disabled", ...patch,
    });
    await assert.rejects(() => space({ actorUserId: "member", commandId: "by-member" }), (e) => e.code === "space_policy_authority_required");
    assert.deepEqual(await space(), { revision: 2, reused: false });
    assert.deepEqual(await space(), { revision: 2, reused: true });
    await assert.rejects(() => space({ state: "enabled" }), (e) => e.code === "idempotency_mismatch");
    await assert.rejects(() => space({ commandId: "stale" }), (e) => e.code === "authorization_revision_conflict");
    await assert.rejects(() => admit({}), (e) => e.code === "registration_disabled");
    await assert.rejects(() => admit({ fence: admission.fence, phase: "continuation" }), (e) => e.code === "registration_disabled");
    assert.deepEqual((await client.query(`SELECT policy_state,policy_execution_revision FROM ${schema}.space_agent_registration_access WHERE space_id='a'`)).rows,
      [{ policy_state: "paused", policy_execution_revision: "2" }]);

    assert.deepEqual(await space({ actorUserId: "owner", commandId: "enable-a", expectedRevision: 2, state: "enabled" }), { revision: 3, reused: false });
    assert.equal((await admit({})).allowed, true);
    await assert.rejects(() => admit({ fence: admission.fence, phase: "continuation" }), (e) => e.code === "registration_stale_authorization");

    // Revocation + restore + membership loss
    await client.query(`UPDATE ${schema}.run_agent_registrations SET policy_revision=3,policy_execution_revision=3`);
    assert.deepEqual(await repo.change({ ...grant, expectedRevision: 3, state: "revoked", commandId: "revoke-a" }), { revision: 4, reused: false });
    await assert.rejects(() => admit({ fence: admission.fence }), (e) => e.code === "registration_revoked");
    await deniesRun({}, "registration_revoked");
    await repo.change({ ...grant, expectedRevision: 4, state: "active", commandId: "restore-a" });
    await deniesRun({}, "registration_stale_authorization");
    await client.query(`UPDATE ${schema}.run_agent_registrations r SET grant_revision=a.grant_revision, grant_execution_revision=a.grant_execution_revision, policy_revision=a.policy_revision, policy_execution_revision=a.policy_execution_revision FROM ${schema}.space_agent_registration_access a WHERE a.space_id='a'`);
    await checkRun();

    assert.equal((await client.query(`SELECT count(*)::int n FROM ${schema}.space_agent_registration_access WHERE space_id='b'`)).rows[0].n, 0);
    await client.query(`DELETE FROM ${schema}.space_members WHERE space_id='a' AND user_id='owner'`);
    await deniesRun({}, "registration_membership");
    await rejects(grant, "registration_not_found");
  });
});

integration("revocation persists exact stop obligations and settles ledger only after confirmed completion", async () => {
  await withTestSchema("registration_stop", async ({ client, rewrite }) => {
    const query = (text, values) => client.query(rewrite(text), values);
    await query(`CREATE TABLE data.runs (run_id text PRIMARY KEY,owner_user_id text,channel_id text,
      status text,version bigint,metadata_json jsonb,updated_at timestamptz)`);
    await applyTestMigrations(client, [...CORE_REG_MIGRATIONS, "0133_expand_optional_stop_hostname.sql"], rewrite);
    await query(`ALTER TABLE data.registration_stop_intents ADD COLUMN hostname text;
      CREATE TABLE data.space_members (space_id text,user_id text,role text);
      CREATE TABLE data.channels (channel_id text,space_id text,mode text,metadata_json jsonb,version bigint,archived_at timestamptz);
      CREATE TABLE data.channel_access (channel_id text,space_id text,subject_kind text,subject_id text);
      CREATE TABLE data.instances (instance_id text,run_id text,channel_id text);
      CREATE TABLE data.agent_launches (launch_id text,run_id text,channel_id text,instance_id text,state text,retryable boolean,
        lease_owner text,lease_until timestamptz,version bigint,updated_at timestamptz,finished_at timestamptz);
      CREATE TABLE data.space_control_heads (space_id text PRIMARY KEY,commit_sequence bigint,updated_at timestamptz);
      CREATE TABLE data.outbox (outbox_id text PRIMARY KEY,space_id text,topic text,aggregate_kind text,aggregate_id text,
        aggregate_sequence bigint,payload_json jsonb,status text,attempts integer,available_at timestamptz,
        lease_until timestamptz,created_at timestamptz,updated_at timestamptz)`);

    const database = {
      cacheMode: "disabled",
      transaction: async (_ctx, cb) => cb({
        query: async (s) => {
          const { rows } = await query(s.text, s.values);
          assert.ok(rows.length <= s.maxRows, s.name);
          return rows;
        },
      }),
    };
    const stops = new PostgresRegistrationRevocationRepository(database);
    const limits = { workspaces: ["repo"], models: ["model"], secrets: [], capabilities: [], maxConcurrent: 2 };
    let seq = 0;
    const change = (spaceId, authority, expectedRevision, state, resources = limits) =>
      new PostgresRegistrationAccessRepository(database, { spaceId, shardId: "test", placementEpoch: 1 }).change({
        key: { spaceId, ownerUserId: "owner", machineId: "machine", harness: "codex" },
        expectedRevision, state, limits: resources, actorUserId: authority === "owner" ? "owner" : "admin",
        commandId: `change-${++seq}`,
      });
    await query(`INSERT INTO data.agent_registrations VALUES ('owner','machine','codex',1,now(),now())`);
    for (const sp of ["space", "other"]) {
      for (const q of [
        "INSERT INTO data.channels VALUES ($1,$1,'open','{}',1,NULL)",
        "INSERT INTO data.space_members VALUES ($1,'owner','member'),($1,'caller','member'),($1,'admin','admin')",
        "INSERT INTO data.agent_registration_authority VALUES ($1,'composite',repeat('a',64),1,now())",
        "INSERT INTO data.space_agent_registrations VALUES ($1,'owner','machine','codex','codex','{}',1,now(),now())",
        "INSERT INTO data.space_control_heads VALUES ($1,0,now())",
      ]) {
        await query(q, [sp]);
      }
      await change(sp, "owner", 1, "active");
    }
    const addRun = async (id, sp, status) => {
      const instanceId = `instance-${id}`;
      await query("INSERT INTO data.runs VALUES ($1,'owner',$2,$3,1,'{\"hostId\":\"host\",\"executionKey\":\"execution\"}',now())", [id, sp, status]);
      await query("INSERT INTO data.instances VALUES ($1,$2,$3)", [instanceId, id, sp]);
      await query(`INSERT INTO data.run_agent_registrations
          (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
           grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        SELECT $1,$2,'owner','machine','codex','caller',$1,repeat('a',64),grant_revision,grant_execution_revision,
          policy_revision,policy_execution_revision,$3::jsonb FROM data.space_agent_registration_access WHERE space_id=$2`,
      [id, sp, JSON.stringify({ ...limits, maxConcurrent: 1 })]);
      await query("INSERT INTO data.agent_launches VALUES ($1,$1,$2,$3,$4,TRUE,NULL,NULL,1,now(),NULL)",
        [id, sp, instanceId, status === "starting" ? "queued" : "connected"]);
    };

    await addRun("accepted", "space", "running");
    await addRun("queued", "space", "starting");
    await addRun("unrelated", "other", "running");
    await query("UPDATE data.runs SET metadata_json=metadata_json-'hostId' WHERE run_id='queued'");
    assert.equal(await stops.prepare("space"), 0);
    assert.equal((await query("SELECT count(*)::int AS c FROM data.registration_access_changes WHERE reconcile_state='pending'")).rows[0].c, 0);
    assert.equal(await stops.completeChanges("space"), 0);

    await change("space", "owner", 2, "active", { ...limits, models: ["model", "model-b"] });
    assert.equal(await stops.prepare("space"), 1);
    assert.deepEqual((await query("SELECT run_id,status FROM data.runs ORDER BY run_id")).rows, [
      { run_id: "accepted", status: "running" }, { run_id: "queued", status: "stopping" }, { run_id: "unrelated", status: "running" },
    ]);
    assert.equal((await query("SELECT state FROM data.agent_launches WHERE run_id='queued'")).rows[0].state, "cancelled");
    assert.equal(await stops.completeChanges("space"), 0);

    const [first] = await stops.claim("space");
    assert.deepEqual([first.runId, first.hostId], ["queued", ""]);
    assert.equal((await query("SELECT hostname FROM data.registration_stop_intents WHERE run_id='queued'")).rows[0].hostname, null);
    assert.deepEqual(await stops.claim("space"), []);
    await stops.settle({ intent: { ...first, leaseOwner: "stale-worker" }, completed: true });
    assert.equal((await query("SELECT state FROM data.registration_stop_intents")).rows[0].state, "pending");
    await stops.settle({ intent: first, replaceCommand: true, errorCode: "expired" });
    await query("UPDATE data.registration_stop_intents SET next_attempt_at=now()");
    const [retry] = await stops.claim("space");
    assert.deepEqual([retry.runId, retry.generation], [first.runId, 2]);
    assert.notEqual(retry.controlId, first.controlId);
    await stops.settle({ intent: first, completed: true });
    assert.equal((await query("SELECT state FROM data.registration_stop_intents")).rows[0].state, "pending");
    await query("UPDATE data.runs SET status='stopped' WHERE run_id='queued'");
    await stops.settle({ intent: retry, completed: true });
    assert.equal(await stops.completeChanges("space"), 1);

    await change("space", "owner", 3, "revoked", { ...limits, models: ["model", "model-b"] });
    assert.deepEqual([await stops.prepare("space"), await stops.prepare("space")], [1, 0]);
    assert.equal((await query("SELECT state FROM data.agent_launches WHERE run_id='accepted'")).rows[0].state, "connected");
    assert.equal((await query("SELECT status FROM data.runs WHERE run_id='unrelated'")).rows[0].status, "running");
    assert.equal((await query("SELECT count(*)::int AS c FROM data.outbox")).rows[0].c, 2);
    assert.equal(await stops.completeChanges("space"), 0);

    const [revoked] = await stops.claim("space");
    assert.equal(revoked.runId, "accepted");
    await stops.settle({ intent: revoked, errorCode: "offline" });
    assert.equal(await stops.completeChanges("space"), 0);
    await query("UPDATE data.registration_stop_intents SET created_at=now()-interval '3 days',next_attempt_at=now() WHERE run_id='accepted'");
    const [aged] = await stops.claim("space");
    await stops.settle({ intent: aged, errorCode: "offline" });
    const agedDelay = (await query("SELECT extract(epoch FROM next_attempt_at-clock_timestamp())::int AS s FROM data.registration_stop_intents WHERE run_id='accepted'")).rows[0].s;
    assert.ok(agedDelay > 55 * 60 && agedDelay <= 60 * 60);
    await query("UPDATE data.registration_stop_intents SET created_at=now(),next_attempt_at=clock_timestamp()+interval '10 seconds' WHERE run_id='accepted'");

    await query("DELETE FROM data.space_members WHERE space_id='other' AND user_id='caller'");
    assert.equal(await stops.prepare("other"), 1);
    assert.equal((await query("SELECT status FROM data.runs WHERE run_id='unrelated'")).rows[0].status, "stopping");

    await addRun("failed-start", "space", "failed");
    await query("DELETE FROM data.instances WHERE run_id='failed-start'");
    assert.equal(await stops.prepare("space"), 1);
    assert.deepEqual((await query("SELECT instance_id,reason_code FROM data.registration_stop_intents WHERE run_id='failed-start'")).rows[0],
      { instance_id: "instance-failed-start", reason_code: "registration_run_terminal" });
    assert.equal((await query("SELECT status FROM data.runs WHERE run_id='failed-start'")).rows[0].status, "failed");

    await addRun("missing-target", "space", "running");
    await addRun("valid-target", "space", "running");
    await query("UPDATE data.runs SET metadata_json='{}' WHERE run_id='missing-target'");
    await assert.rejects(() => stops.prepare("space"), (e) => e.code === "registration_run_target_missing");
    assert.equal((await query("SELECT status FROM data.runs WHERE run_id='valid-target'")).rows[0].status, "stopping");
    assert.equal((await query("SELECT status FROM data.runs WHERE run_id='missing-target'")).rows[0].status, "running");
    assert.equal(await stops.completeChanges("space"), 0);
    await assert.rejects(() => stops.settle({ intent: retry, completed: true, replaceCommand: true }), (e) => e.code === "invalid_stop_settlement");

    // Environment disable, Space disable, and orphan terminal Run without instance/launch
    await query("INSERT INTO data.space_members VALUES ('other','caller','member')");
    await addRun("other-live", "other", "running");
    const key = { ownerUserId: "owner", machineId: "machine", harness: "codex" };
    assert.deepEqual(await stops.activeRegistrations("other"), [key]);
    assert.equal(await stops.prepare("other"), 0);
    assert.equal(await stops.prepare("other", [{ ...key, machineId: "elsewhere" }]), 0);
    assert.equal(await stops.prepare("other", [key]), 1);
    assert.deepEqual((await query("SELECT reason_code FROM data.registration_stop_intents WHERE run_id='other-live'")).rows,
      [{ reason_code: "registration_environment_disabled" }]);
    assert.equal((await query("SELECT status FROM data.runs WHERE run_id='other-live'")).rows[0].status, "stopping");
    assert.deepEqual(await stops.activeRegistrations("other"), []);

    await addRun("other-second", "other", "running");
    await changeSpaceState(database, { spaceId: "other", shardId: "test", placementEpoch: 1 }, {
      key: { spaceId: "other", ...key }, actorUserId: "admin", commandId: "disable-other", expectedRevision: 1, state: "disabled",
    });
    assert.equal(await stops.prepare("other"), 1);
    assert.deepEqual((await query("SELECT reason_code FROM data.registration_stop_intents WHERE run_id='other-second'")).rows,
      [{ reason_code: "registration_disabled" }]);

    await addRun("orphan-terminal", "other", "stopped");
    await query(`DELETE FROM data.instances WHERE run_id='orphan-terminal';
      DELETE FROM data.agent_launches WHERE run_id='orphan-terminal';
      UPDATE data.runs SET status='stopped' WHERE channel_id='other';
      UPDATE data.registration_stop_intents SET next_attempt_at=now(),lease_owner=NULL,lease_until=NULL WHERE channel_id='other'`);
    for (const stop of await stops.claim("other")) await stops.settle({ intent: stop, completed: true });
    assert.equal(await stops.prepare("other"), 0);
    assert.equal(await stops.completeChanges("other"), 1);
  });
});

integration("parallel allocations across Spaces are unrestricted and terminal evidence closes executions", async () => {
  await withDropSchema("registration_capacity", async ({ client, schema, rewrite, database }) => {
    await applyTestMigrations(client, CAPACITY_MIGRATIONS, rewrite);
    await client.query(`CREATE TABLE ${schema}.machine_daemons (daemon_id text,owner_user_id text,machine_id text,hostname text,status text,connection_epoch bigint);
      CREATE TABLE ${schema}.machine_run_routes (run_id text,owner_user_id text,machine_id text,terminal_at timestamptz);
      CREATE TABLE ${schema}.machines (owner_user_id text,machine_id text,retired_at timestamptz);
      INSERT INTO ${schema}.machine_daemons VALUES ('daemon','owner','machine','host','online',1);
      INSERT INTO ${schema}.agent_registrations VALUES ('owner','machine','codex',1,now(),now())`);

    const environments = new PostgresAgentEnvironmentRepository(database);
    const physicalKey = { ownerUserId: "owner", machineId: "machine", harness: "codex" };
    const environment = {
      schemaVersion: 1, enabled: true, models: ["model"], modelAliases: { model: "provider/model" },
      description: "", availability: "unattended", maxConcurrent: 1, capabilities: [],
    };
    await environments.change({
      key: physicalKey, actorUserId: "owner", commandId: "environment",
      expectedVersion: 0, expectedMachineVersion: 0, machineMaxConcurrent: 1, environment,
    });
    const capacity = new PostgresRegistrationExecutionRepository(database);

    // Prelaunch quota clock-skew / stale / expired fences
    const quotaNow = Date.now();
    const observe = (remaining, obsOff, expOff, quotaPoolId = "probe-pool") => {
      const observedAt = new Date(quotaNow + obsOff).toISOString();
      return database.transaction({}, (tx) => upsertRegistrationQuotaObservation(tx, {
        ownerUserId: "owner", quotaPoolId,
        record: { observedAt, windows: [], account: { value: remaining, observedAt, expiresAt: new Date(quotaNow + expOff).toISOString(), source: "provider" } },
      }));
    };
    const readQuota = async (pool = "probe-pool") => (await client.query(
      `SELECT remaining,observed_at FROM ${schema}.registration_quota_observations WHERE owner_user_id='owner' AND quota_pool_id=$1`, [pool],
    )).rows;
    await observe(0, -2000, 600_000);
    await observe(100, 86_400_000, 172_800_000);
    await observe(100, -4000, 600_000);
    await observe(100, -1500, -1000);
    assert.equal((await readQuota())[0].remaining, 0);
    await observe(70, -1000, 600_000);
    assert.equal((await readQuota())[0].remaining, 70);
    await observe(100, 86_400_000, 172_800_000, "future-only");
    assert.deepEqual(await readQuota("future-only"), []);

    const reservation = (spaceId, runId) => ({
      requestId: runId, key: { ...physicalKey, spaceId }, runId, sourceCommandId: `source-${runId}`,
      actorUserId: "caller", authorizationDigest: "a".repeat(64),
      requirements: { model: "model", unattended: false, requiredCapabilities: [] },
    });
    const cancelBefore = reservation("a", "cancelled-before-reserve");
    await capacity.abortPreparation(cancelBefore);
    await capacity.abortPreparation(cancelBefore);
    await assert.rejects(() => capacity.reserve(cancelBefore), (e) => e.code === "registration_preparation_aborted");
    const cancelAfter = reservation("a", "cancelled-after-reserve");
    await capacity.reserve(cancelAfter);
    await capacity.abortPreparation(cancelAfter);
    await assert.rejects(() => capacity.reserve(cancelAfter), (e) => e.code === "registration_preparation_aborted");
    await assert.rejects(() => capacity.abortPreparation({ ...cancelAfter, actorUserId: "other" }), (e) => e.code === "allocation_binding_conflict");

    const proposals = [reservation("a", "run-a"), reservation("b", "run-b")];
    const simultaneous = await Promise.allSettled(proposals.map((p) => capacity.reserve(p)));
    assert.equal(simultaneous.filter((r) => r.status === "fulfilled").length, 2);
    const input = proposals[0], allocation = simultaneous[0].value;
    assert.equal((await capacity.reserve(input)).allocationId, allocation.allocationId);

    const admission = {
      requestId: "admit", key: input.key, runId: input.runId, allocationId: allocation.allocationId,
      authorizationDigest: input.authorizationDigest, daemonId: "daemon", hostId: "host", connectionEpoch: 1,
    };
    for (const [patch, code] of [
      [{ key: { ...input.key, spaceId: "wrong" } }, "allocation_not_found"],
      [{ connectionEpoch: 2 }, "allocation_daemon_reconnected"],
      [{ expectedEnvironmentVersion: 99 }, "allocation_environment_mismatch"],
      [{ expectedRuntimeModel: "unapproved/model" }, "allocation_model_mismatch"],
    ]) {
      await assert.rejects(() => capacity.admit({ ...admission, ...patch }), (e) => e.code === code, code);
    }
    assert.equal((await capacity.admit(admission)).runtimeModel, "provider/model");
    assert.equal((await capacity.admit(admission)).reused, true);
    await client.query(`UPDATE ${schema}.machine_daemons SET connection_epoch=2`);
    assert.equal((await capacity.admit({ ...admission, connectionEpoch: 2 })).state, "admitted");
    await assert.rejects(() => capacity.admit(admission), (e) => e.code === "allocation_daemon_reconnected");
    await client.query(`INSERT INTO ${schema}.machine_daemons VALUES ('other','owner','machine','host','online',2)`);
    await assert.rejects(() => capacity.admit({ ...admission, daemonId: "other", connectionEpoch: 2 }), (e) => e.code === "allocation_daemon_changed");
    await client.query(`DELETE FROM ${schema}.machine_daemons WHERE daemon_id='other'; UPDATE ${schema}.machine_daemons SET connection_epoch=1`);
    assert.equal((await capacity.admit(admission)).state, "admitted");

    const continuation = { ...admission, requestId: "continue" };
    await client.query(`UPDATE ${schema}.machine_daemons SET connection_epoch=2`);
    assert.equal((await capacity.requireContinuation(continuation)).state, "admitted");
    await client.query(`UPDATE ${schema}.machine_daemons SET daemon_id='replaced' WHERE daemon_id='daemon'`);
    await assert.rejects(() => capacity.requireContinuation(continuation), (e) => e.code === "allocation_daemon_changed");
    await client.query(`UPDATE ${schema}.machine_daemons SET daemon_id='daemon' WHERE daemon_id='replaced'`);
    await assert.rejects(() => capacity.requireContinuation({ ...continuation, authorizationDigest: "b".repeat(64) }), (e) => e.code === "allocation_not_admitted");

    await client.query(`UPDATE ${schema}.machine_daemons SET connection_epoch=1`);
    await assert.rejects(() => capacity.cancel({ ...admission, reason: "preparation_aborted" }), (e) => e.code === "allocation_already_admitted");
    assert.equal((await capacity.cancel({ ...admission, reason: "cancelled_before_start" })).state, "stopping");
    await assert.rejects(() => capacity.requireContinuation(continuation), (e) => e.code === "allocation_not_admitted");
    assert.equal((await capacity.reserve(reservation("b", "waiting"))).state, "reserved");
    await assert.rejects(() => capacity.admit(admission), (e) => e.code === "allocation_terminal");

    await client.query(`INSERT INTO ${schema}.machine_run_routes VALUES ($1,'owner','machine',now())`, [input.runId]);
    assert.equal((await capacity.cancel({ ...admission, reason: "cancelled_before_start" })).state, "released");
    const next = await capacity.reserve(reservation("b", "waiting"));
    await assert.rejects(() => capacity.reserve(input), (e) => e.code === "allocation_terminal");
    await assert.rejects(() => capacity.admit(admission), (e) => e.code === "allocation_terminal");
    await capacity.cancel({ requestId: "cancel-waiting", key: reservation("b", "waiting").key, runId: "waiting", allocationId: next.allocationId, reason: "cancelled_before_start" });

    // Pre-commit abort allows new attempt nonce, never predecessor
    const abortedInput = reservation("a", "aborted"), aborted = await capacity.reserve(abortedInput);
    await capacity.cancel({ requestId: "abort", key: abortedInput.key, runId: "aborted", allocationId: aborted.allocationId, reason: "preparation_aborted" });
    const replacement = await capacity.reserve({ ...abortedInput, authorizationDigest: "b".repeat(64) });
    assert.notEqual(replacement.allocationId, aborted.allocationId);
    assert.equal(replacement.generation, 2);
    await assert.rejects(() => capacity.admit({ ...admission, key: abortedInput.key, runId: "aborted", allocationId: aborted.allocationId }), (e) => e.code === "allocation_terminal");
    await capacity.cancel({ requestId: "cancel-replacement", key: abortedInput.key, runId: "aborted", allocationId: replacement.allocationId, reason: "cancelled_before_start" });

    // Legacy occupancy + environment change + backlog terminal proof + prototype-named model + 40 parallel reservations
    await client.query(`INSERT INTO ${schema}.machine_run_routes VALUES ('legacy','owner','machine',NULL)`);
    assert.equal((await capacity.reserve(reservation("a", "after-legacy"))).state, "reserved");
    await client.query(`UPDATE ${schema}.machine_run_routes SET terminal_at=now() WHERE run_id='legacy'`);
    const final = await capacity.reserve(reservation("a", "after-legacy"));
    await environments.change({
      key: physicalKey, actorUserId: "owner", commandId: "changed-environment",
      expectedVersion: 1, expectedMachineVersion: 1, machineMaxConcurrent: 1, environment: { ...environment, description: "changed" },
    });
    await assert.rejects(() => capacity.admit({ ...admission, key: reservation("a", "after-legacy").key, runId: "after-legacy", allocationId: final.allocationId }),
      (e) => e.code === "allocation_environment_changed");
    await capacity.cancel({ requestId: "cancel-final", key: reservation("a", "after-legacy").key, runId: "after-legacy", allocationId: final.allocationId, reason: "cancelled_before_start" });

    await client.query(`INSERT INTO ${schema}.registration_execution_allocations
      (allocation_id,run_id,generation,source_command_id,actor_user_id,space_id,owner_user_id,machine_id,harness,
       authorization_digest,requirements_json,request_digest,environment_version,runtime_model,state,daemon_id,connection_epoch,admitted_at,created_at)
      SELECT 'finished-allocation-'||n,'finished-run-'||n,1,'finished-source-'||n,'caller','a','owner','machine','codex',
        repeat('a',64),$1::jsonb,repeat('a',64),1,'model','admitted','daemon',1,now(),'2000-01-01'::timestamptz+n*interval '1 second'
      FROM generate_series(1,66) n`,
    [JSON.stringify(reservation("a", "ignored").requirements)]);
    await client.query(`INSERT INTO ${schema}.machine_run_routes SELECT 'finished-run-'||n,'owner','machine',now() FROM generate_series(1,66) n`);
    const finished = { ...admission, key: reservation("a", "ignored").key, runId: "finished-run-66", allocationId: "finished-allocation-66" };
    await assert.rejects(() => capacity.requireContinuation(finished), (e) => e.code === "allocation_not_admitted");
    await assert.rejects(() => capacity.admit(finished), (e) => e.code === "allocation_terminal");
    const recovered = await capacity.reserve(reservation("a", "after-terminal-backlog"));
    assert.equal(recovered.state, "reserved");
    await capacity.cancel({ requestId: "finish-backlog", key: reservation("a", "ignored").key, runId: "after-terminal-backlog", allocationId: recovered.allocationId, reason: "cancelled_before_start" });

    await environments.change({
      key: physicalKey, actorUserId: "owner", commandId: "model-with-prototype-name",
      expectedVersion: 2, expectedMachineVersion: 1, machineMaxConcurrent: 1, environment: { ...environment, models: ["model", "constructor"] },
    });
    const special = reservation("a", "constructor-model");
    special.requirements.model = "constructor";
    assert.equal((await capacity.reserve(special)).runtimeModel, "constructor");
    const parallel = await Promise.all(Array.from({ length: 40 }, (_, i) => capacity.reserve(reservation(i % 2 ? "a" : "b", `parallel-${i}`))));
    assert.equal(new Set(parallel.map((r) => r.allocationId)).size, 40);
    assert.ok(parallel.every((r) => r.state === "reserved"));
  }, { timeoutMs: 5000, checkContext: (ctx) => assert.equal(ctx.placement, undefined) });
});
