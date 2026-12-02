import { connectionString as url, integration } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { Client } from "pg";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";

integration("resolveMessageWorkTarget enforces single-Agent ranking, stop-fence exclusions, reply targeting, @person suppression, and Agent silence on PostgreSQL", async () => {
  assert.ok(url);
  const client = new Client({ connectionString: url });
  await client.connect();
  const schema = `work_target_${process.pid}`;
  try {
    await client.query("BEGIN");
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`CREATE TABLE ${schema}.channels (channel_id text, space_id text, mode text, metadata_json jsonb)`);
    await client.query(`CREATE TABLE ${schema}.space_members (space_id text, user_id text, role text, display_name text)`);
    await client.query(`CREATE TABLE ${schema}.auth_users (id text, name text, handle text)`);
    await client.query(`CREATE TABLE ${schema}.channel_access (space_id text, channel_id text, subject_kind text, subject_id text)`);
    await client.query(`CREATE TABLE ${schema}.runs (run_id text, channel_id text, owner_user_id text, status text, metadata_json jsonb)`);
    await client.query(`CREATE TABLE ${schema}.instances (instance_id text, run_id text, channel_id text, channel_instance_id bigint, status text, rest_state text, updated_at timestamptz)`);
    await client.query(`CREATE TABLE ${schema}.run_agent_registrations (run_id text, space_id text, owner_user_id text, machine_id text, harness text)`);
    await client.query(`CREATE TABLE ${schema}.space_agent_registrations (space_id text, owner_user_id text, machine_id text, harness text, display_name text)`);
    await client.query(`CREATE TABLE ${schema}.registration_stop_intents (run_id text, state text)`);
    await client.query(`CREATE TABLE ${schema}.agent_message_executions (channel_id text, instance_id text, state text, finished_at_millis bigint, updated_at_millis bigint)`);
    await client.query(`CREATE TABLE ${schema}.messages (space_id text, channel_id text, message_id text, author_kind text, author_id text, preview_json jsonb, origin_channel_id text, deleted_at timestamptz)`);

    await client.query(`INSERT INTO ${schema}.channels VALUES ('ch-1', 'sp-1', 'open', '{}')`);
    await client.query(`INSERT INTO ${schema}.space_members VALUES ('sp-1', 'owner-1', 'owner', 'Daniel'), ('sp-1', 'owner-2', 'member', 'Alice')`);
    await client.query(`INSERT INTO ${schema}.auth_users VALUES ('owner-1', 'Daniel', 'daniel'), ('owner-2', 'Alice', 'alice')`);

    // Two owners with live instances plus excluded instances (stopping, stopRequest, pending stop intent, terminal).
    await client.query(`INSERT INTO ${schema}.runs VALUES
      ('run-a', 'ch-1', 'owner-1', 'running', '{}'),
      ('run-b', 'ch-1', 'owner-2', 'running', '{}'),
      ('run-stopping', 'ch-1', 'owner-1', 'stopping', '{}'),
      ('run-fenced', 'ch-1', 'owner-1', 'running', '{"stopRequest":{"sourceMessageId":"stop-1"}}'),
      ('run-intent', 'ch-1', 'owner-1', 'running', '{}'),
      ('run-term', 'ch-1', 'owner-2', 'stopped', '{}'),
      ('run-sleep-1', 'ch-1', 'owner-1', 'exited', '{}'),
      ('run-sleep-2', 'ch-1', 'owner-2', 'exited', '{}')`);
    await client.query(`INSERT INTO ${schema}.registration_stop_intents VALUES ('run-intent', 'pending')`);
    await client.query(`INSERT INTO ${schema}.instances VALUES
      ('inst-a', 'run-a', 'ch-1', 1, 'idle', NULL, '2026-12-01T10:00:00Z'),
      ('inst-b', 'run-b', 'ch-1', 2, 'idle', NULL, '2026-12-01T10:01:00Z'),
      ('inst-stopping', 'run-stopping', 'ch-1', 3, 'idle', NULL, '2026-12-01T10:09:00Z'),
      ('inst-fenced', 'run-fenced', 'ch-1', 4, 'idle', NULL, '2026-12-01T10:09:00Z'),
      ('inst-intent', 'run-intent', 'ch-1', 5, 'idle', NULL, '2026-12-01T10:09:00Z'),
      ('inst-term', 'run-term', 'ch-1', 6, 'offline', NULL, '2026-12-01T10:09:00Z'),
      ('inst-sleep-1', 'run-sleep-1', 'ch-1', 7, 'offline', 'sleeping', '2026-12-01T09:00:00Z'),
      ('inst-sleep-2', 'run-sleep-2', 'ch-1', 8, 'offline', 'interrupted', '2026-12-01T09:30:00Z')`);
    await client.query(`INSERT INTO ${schema}.run_agent_registrations VALUES
      ('run-a', 'sp-1', 'owner-1', 'm-1', 'claude'),
      ('run-b', 'sp-1', 'owner-2', 'm-2', 'codex')`);
    await client.query(`INSERT INTO ${schema}.space_agent_registrations VALUES
      ('sp-1', 'owner-1', 'm-1', 'claude', 'reviewer'),
      ('sp-1', 'owner-2', 'm-2', 'codex', 'codex')`);
    // inst-a completed a turn more recently than inst-b; fenced/stopping instances have even newer turns but MUST be excluded.
    await client.query(`INSERT INTO ${schema}.agent_message_executions VALUES
      ('ch-1', 'inst-a', 'completed', 2000, 2000),
      ('ch-1', 'inst-b', 'completed', 1000, 1000),
      ('ch-1', 'inst-stopping', 'completed', 9000, 9000),
      ('ch-1', 'inst-fenced', 'completed', 9000, 9000),
      ('ch-1', 'inst-intent', 'completed', 9000, 9000)`);
    await client.query(`INSERT INTO ${schema}.messages VALUES
      ('sp-1', 'ch-1', 'msg-a', 'agent', 'inst-a', '{"senderSnapshot":{"instanceId":"inst-a"}}', NULL, NULL),
      ('sp-1', 'ch-1', 'msg-sleep', 'agent', 'inst-sleep-1', '{"senderSnapshot":{"instanceId":"inst-sleep-1"}}', NULL, NULL),
      ('sp-1', 'ch-1', 'msg-term', 'agent', 'inst-term', '{"senderSnapshot":{"instanceId":"inst-term"}}', NULL, NULL)`);

    const tx = {
      query: async ({ text, values, maxRows }) => {
        const { rows } = await client.query(
          text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`),
          values,
        );
        assert.ok(rows.length <= maxRows);
        return rows;
      },
    };
    const resolve = (opts) => resolveMessageWorkTarget(tx, { spaceId: "sp-1", channelId: "ch-1", ...opts });

    // 1. Human unmentioned: picks idle inst-a (most recently completed turn), excludes stopping/fenced/intent/term.
    assert.deepEqual(await resolve({ body: "please check this", senderKind: "user" }), {
      mode: "live", targetInstanceId: "inst-a",
    });

    // 2. Mark inst-a busy via active execution (even if status still 'idle'): picks idle inst-b instead.
    await client.query(`INSERT INTO ${schema}.agent_message_executions VALUES ('ch-1', 'inst-a', 'running', NULL, 3000)`);
    assert.deepEqual(await resolve({ body: "next task", senderKind: "user" }), {
      mode: "live", targetInstanceId: "inst-b",
    });

    // 3. Reply to busy inst-a without @: targets inst-a directly (does NOT divert to idle inst-b).
    assert.deepEqual(await resolve({ body: "follow up on A", senderKind: "user", replyToMessageId: "msg-a" }), {
      mode: "live", targetInstanceId: "inst-a",
    });

    // 4. Reply to resting inst-sleep-1 without @: targets resting inst-sleep-1 (does NOT divert to live idle inst-b).
    assert.deepEqual(await resolve({ body: "resume your draft", senderKind: "user", replyToMessageId: "msg-sleep" }), {
      mode: "resting", targetInstanceId: "inst-sleep-1",
    });

    // 5. Reply to terminal inst-term without @: Human falls back to idle inst-b; Agent gets none.
    assert.deepEqual(await resolve({ body: "checking old block", senderKind: "user", replyToMessageId: "msg-term" }), {
      mode: "live", targetInstanceId: "inst-b",
    });
    assert.deepEqual(await resolve({ body: "checking old block", senderKind: "agent", senderInstanceId: "inst-b", replyToMessageId: "msg-term" }), {
      mode: "none", targetInstanceId: null,
    });

    // 6. All live busy: picks most recently active busy instance (inst-b updated at 4000 > inst-a at 3000).
    await client.query(`UPDATE ${schema}.instances SET status = 'busy' WHERE instance_id = 'inst-b'`);
    await client.query(`INSERT INTO ${schema}.agent_message_executions VALUES ('ch-1', 'inst-b', 'running', NULL, 4000)`);
    assert.deepEqual(await resolve({ body: "both busy now", senderKind: "user" }), {
      mode: "live", targetInstanceId: "inst-b",
    });

    // 7. Only @person mentioned: zero wake.
    assert.deepEqual(await resolve({ body: "@daniel what do you think", senderKind: "user" }), {
      mode: "none", targetInstanceId: null,
    });

    // 8. Bare @agent registration display name: bypasses single-target restriction.
    assert.deepEqual(await resolve({ body: "@reviewer look at this", senderKind: "user" }), {
      mode: "bypass",
    });

    // 9. Agent unmentioned: zero wake; Agent replying to inst-a: wakes only inst-a.
    assert.deepEqual(await resolve({ body: "my status update", senderKind: "agent", senderInstanceId: "inst-b" }), {
      mode: "none", targetInstanceId: null,
    });
    assert.deepEqual(await resolve({ body: "replying to A", senderKind: "agent", senderInstanceId: "inst-b", replyToMessageId: "msg-a" }), {
      mode: "live", targetInstanceId: "inst-a",
    });

    // 10. Only resting instances left: picks ONLY the most recently updated resting instance (inst-sleep-2).
    await client.query(`UPDATE ${schema}.runs SET status = 'stopped' WHERE run_id IN ('run-a', 'run-b')`);
    await client.query(`UPDATE ${schema}.instances SET status = 'offline' WHERE instance_id IN ('inst-a', 'inst-b')`);
    assert.deepEqual(await resolve({ body: "anyone around", senderKind: "user" }), {
      mode: "resting", targetInstanceId: "inst-sleep-2",
    });
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
