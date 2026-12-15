import { connectionString as url, integration, postgresConnections } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { PostgresRegistrationLaunchRepository } from "../dist/agent-registration-launch.js";

integration("findReusableInstance enforces Space membership, caller launch authority, channel access, binding scope, and execution fences", async () => {
  assert.ok(url);
  const schema = `reusable_instance_authz_${process.pid}`;
  const setup = new Client({ connectionString: url });
  await setup.connect();
  const rewrite = text => text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
  const sql = (text, values) => setup.query(rewrite(text), values);
  try {
    await setup.query(`CREATE SCHEMA ${schema}`);
    for (const file of [
      "0009_expand_remaining_control_facts.sql",
      "0014_expand_current_control_fact_shapes.sql",
      "0036_expand_agent_launches.sql",
      "0047_expand_agent_message_executions.sql",
      "0058_expand_reborn_intents.sql",
      "0059_expand_agent_registration_keys.sql",
      "0060_expand_registration_access.sql",
      "0062_expand_registration_execution_revision.sql",
      "0067_expand_registration_grant_execution_revision.sql",
      "0068_expand_registration_run_bindings.sql",
      "0069_expand_registration_stop_intents.sql",
      "0076_expand_nullable_profile_references.sql",
      "0117_expand_instance_rest_state.sql",
    ]) {
      await sql(await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
    }
    await sql(`
      ALTER TABLE data.instances ADD COLUMN IF NOT EXISTS presentation_json jsonb NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE data.space_members (space_id text, user_id text, role text);
      CREATE TABLE data.channels (channel_id text, space_id text, mode text, metadata_json jsonb, version bigint);
      CREATE TABLE data.channel_access (channel_id text, space_id text, subject_kind text, subject_id text);
      CREATE TABLE data.machines (owner_user_id text, machine_id text, name text, retired_at timestamptz);
      CREATE TABLE data.machine_daemons (daemon_id text primary key, owner_user_id text not null, owner_email text not null, machine_id text not null, host_id text not null, status text not null, capabilities_json jsonb not null, metadata_json jsonb not null, connection_epoch bigint not null, version bigint not null, created_at timestamptz not null, updated_at timestamptz not null);
    `);

    const database = postgresConnections(5000, { rewrite });
    const placement = { spaceId: "space-1", shardId: "test", placementEpoch: 1 };
    const repo = new PostgresRegistrationLaunchRepository(database, database, placement);

    const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [], maxConcurrent: 4 });
    const reqJson = JSON.stringify({ workspaces: [], models: [], capabilities: [] });

    await sql(`
      INSERT INTO data.space_members VALUES
        ('space-1', 'owner-1', 'owner'),
        ('space-1', 'member-1', 'member'),
        ('space-1', 'participant-1', 'participant'),
        ('space-1', 'viewer-1', 'viewer');

      INSERT INTO data.channels VALUES
        ('ch-intake', 'space-1', 'open', '{"intakeOf":"participant-1"}'::jsonb, 1),
        ('ch-closed', 'space-1', 'closed', '{}'::jsonb, 1);

      INSERT INTO data.channel_access VALUES
        ('ch-closed', 'space-1', 'user', 'owner-1');

      INSERT INTO data.agent_registrations VALUES
        ('owner-1', 'machine:m1', 'codex', 1, now(), now()),
        ('participant-1', 'machine:m2', 'codex', 1, now(), now());

      INSERT INTO data.space_agent_registrations VALUES
        ('space-1', 'owner-1', 'machine:m1', 'codex', 'OwnerCodex', '{}'::jsonb, 1, now(), now()),
        ('space-1', 'participant-1', 'machine:m2', 'codex', 'PartCodex', '{}'::jsonb, 1, now(), now());

      INSERT INTO data.machine_daemons
        (daemon_id, owner_user_id, owner_email, machine_id, host_id, status, capabilities_json, metadata_json, connection_epoch, version, created_at, updated_at)
      VALUES
        ('daemon-m1', 'owner-1', 'owner@example.com', 'machine:m1', 'host-1', 'offline', '[]'::jsonb, '{}'::jsonb, 1, 1, now(), now());
    `);
    await sql(`
      INSERT INTO data.space_agent_registration_access
        (space_id, owner_user_id, machine_id, harness, grant_state, grant_revision, grant_execution_revision, grant_limits,
         policy_state, policy_revision, policy_execution_revision, policy_limits, updated_at)
      VALUES
        ('space-1', 'owner-1', 'machine:m1', 'codex', 'active', 1, 1, $1::jsonb, 'enabled', 1, 1, $1::jsonb, now()),
        ('space-1', 'participant-1', 'machine:m2', 'codex', 'active', 1, 1, $1::jsonb, 'enabled', 1, 1, $1::jsonb, now())
    `, [limits]);

    // Seed an active idle owner Agent, a resting owner Agent, a closed-channel Agent, and an unbound Agent.
    await sql(`
      INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, metadata_json, version, created_at, updated_at)
      VALUES
        ('run-owner-live', 'ch-intake', 'owner-1', 'running', '{"harness":"codex"}'::jsonb, 1, now(), now()),
        ('run-owner-resting', 'ch-intake', 'owner-1', 'completed', '{"harness":"codex"}'::jsonb, 1, now(), now()),
        ('run-owner-closed', 'ch-closed', 'owner-1', 'running', '{"harness":"codex"}'::jsonb, 1, now(), now()),
        ('run-unbound', 'ch-intake', 'owner-1', 'running', '{"harness":"codex"}'::jsonb, 1, now(), now());

      INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, rest_state, presentation_json, version, created_at, updated_at)
      VALUES
        ('ch-intake:1', 'run-owner-live', 'ch-intake', 1, 'idle', NULL, '{}'::jsonb, 1, now(), now()),
        ('ch-intake:3', 'run-owner-resting', 'ch-intake', 3, 'offline', 'sleeping', '{}'::jsonb, 1, now(), now()),
        ('ch-closed:1', 'run-owner-closed', 'ch-closed', 1, 'idle', NULL, '{}'::jsonb, 1, now(), now()),
        ('ch-intake:99', 'run-unbound', 'ch-intake', 99, 'idle', NULL, '{}'::jsonb, 1, now(), now());
    `);
    await sql(`
      INSERT INTO data.run_agent_registrations
        (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest,
         grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
      VALUES
        ('run-owner-live', 'space-1', 'owner-1', 'machine:m1', 'codex', 'owner-1', 'alloc-1', repeat('1', 64), 1, 1, 1, 1, $1::jsonb, now()),
        ('run-owner-resting', 'space-1', 'owner-1', 'machine:m1', 'codex', 'owner-1', 'alloc-4', repeat('4', 64), 1, 1, 1, 1, $1::jsonb, now()),
        ('run-owner-closed', 'space-1', 'owner-1', 'machine:m1', 'codex', 'owner-1', 'alloc-2', repeat('2', 64), 1, 1, 1, 1, $1::jsonb, now())
    `, [reqJson]);

    // 1. Space member CAN reuse owner's registered live instance in open intake channel.
    const memberMatch = await repo.findReusableInstance({
      commandId: "reuse-member-open",
      channelId: "ch-intake",
      actorUserId: "member-1",
      policy: "idle",
    });
    assert.equal(memberMatch?.instanceId, "ch-intake:1");

    // 1b. Resting instance ('ch-intake:3') is skipped while its daemon is offline, and selected once online.
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-resting-offline",
      channelId: "ch-intake",
      actorUserId: "member-1",
      policy: "idle",
      excludeInstanceIds: new Set(["ch-intake:1"]),
    }), undefined, "resting instance on an offline daemon must not be selected");

    await sql(`UPDATE data.machine_daemons SET status = 'online' WHERE daemon_id = 'daemon-m1'`);
    const restingOnlineMatch = await repo.findReusableInstance({
      commandId: "reuse-resting-online",
      channelId: "ch-intake",
      actorUserId: "member-1",
      policy: "idle",
      excludeInstanceIds: new Set(["ch-intake:1"]),
    });
    assert.equal(restingOnlineMatch?.instanceId, "ch-intake:3");
    assert.equal(restingOnlineMatch?.mode, "resting");

    // 2. Participant in their own intake channel MUST NOT reuse Space owner's Agent instance.
    const participantBlocked = await repo.findReusableInstance({
      commandId: "reuse-participant-other",
      channelId: "ch-intake",
      actorUserId: "participant-1",
      policy: "idle",
    });
    assert.equal(participantBlocked, undefined, "participant must not reuse another member's Agent instance");

    // 3. Viewer and non-member MUST NOT reuse any Agent instance.
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-viewer",
      channelId: "ch-intake",
      actorUserId: "viewer-1",
      policy: "idle",
    }), undefined);
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-outsider",
      channelId: "ch-intake",
      actorUserId: "outsider-1",
      policy: "idle",
    }), undefined);

    // 4. Member without channel_access in a closed channel MUST NOT reuse any instance there.
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-closed-denied",
      channelId: "ch-closed",
      actorUserId: "member-1",
      policy: "idle",
    }), undefined);
    // Owner (implicit closed-channel access) CAN reuse it.
    assert.equal((await repo.findReusableInstance({
      commandId: "reuse-closed-owner",
      channelId: "ch-closed",
      actorUserId: "owner-1",
      policy: "idle",
    }))?.instanceId, "ch-closed:1");

    // 5. Participant CAN reuse their OWN authorized Agent instance in their intake channel.
    await sql(`
      INSERT INTO data.runs (run_id, channel_id, owner_user_id, status, metadata_json, version, created_at, updated_at)
      VALUES ('run-part-own', 'ch-intake', 'participant-1', 'running', '{"harness":"codex"}'::jsonb, 1, now(), now());
      INSERT INTO data.instances (instance_id, run_id, channel_id, channel_instance_id, status, rest_state, presentation_json, version, created_at, updated_at)
      VALUES ('ch-intake:2', 'run-part-own', 'ch-intake', 2, 'idle', NULL, '{}'::jsonb, 1, now(), now());
    `);
    await sql(`
      INSERT INTO data.run_agent_registrations
        (run_id, space_id, owner_user_id, machine_id, harness, actor_user_id, allocation_id, authorization_digest,
         grant_revision, grant_execution_revision, policy_revision, policy_execution_revision, requested_json, created_at)
      VALUES ('run-part-own', 'space-1', 'participant-1', 'machine:m2', 'codex', 'participant-1', 'alloc-3', repeat('3', 64), 1, 1, 1, 1, $1::jsonb, now())
    `, [reqJson]);
    assert.equal((await repo.findReusableInstance({
      commandId: "reuse-participant-own",
      channelId: "ch-intake",
      actorUserId: "participant-1",
      policy: "idle",
    }))?.instanceId, "ch-intake:2");

    // 6. Advancing grant_execution_revision fences pre-revocation runs (even if grant_state is active again).
    await sql(`
      UPDATE data.space_agent_registration_access
      SET grant_revision = 3, grant_execution_revision = 3
      WHERE space_id = 'space-1' AND owner_user_id = 'owner-1' AND machine_id = 'machine:m1' AND harness = 'codex'
    `);
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-fenced",
      channelId: "ch-intake",
      actorUserId: "member-1",
      policy: "idle",
      target: { ownerUserId: "owner-1" },
    }), undefined, "fenced pre-revocation run must not be reused");

    // Restore fence, then remove owner-1 from space_members: removed owner's instance must not be reused.
    await sql(`
      UPDATE data.space_agent_registration_access
      SET grant_revision = 1, grant_execution_revision = 1
      WHERE space_id = 'space-1' AND owner_user_id = 'owner-1' AND machine_id = 'machine:m1' AND harness = 'codex';
      DELETE FROM data.space_members WHERE space_id = 'space-1' AND user_id = 'owner-1';
    `);
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-removed-owner",
      channelId: "ch-intake",
      actorUserId: "member-1",
      policy: "idle",
      target: { ownerUserId: "owner-1" },
    }), undefined, "removed Space member's instance must not be reused");

    // 7. Unbound run ('ch-intake:99') is never selected even when no bound run matches.
    assert.equal(await repo.findReusableInstance({
      commandId: "reuse-unbound-excluded",
      channelId: "ch-intake",
      actorUserId: "member-1",
      policy: "idle",
      excludeInstanceIds: new Set(["ch-intake:2"]),
    }), undefined, "unbound run without registration binding must never be reused");
  } finally {
    await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await setup.end();
  }
});
