import { connectionString as url, integration } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { Client } from "pg";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";

integration("resolveMessageWorkTarget enforces single-Agent ranking, index plan, large-space @agent bypass, offlineReason/stop-fence exclusions, reply targeting, @person suppression, and Agent silence on PostgreSQL", async () => {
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
    await client.query(`CREATE TABLE ${schema}.runs (run_id text PRIMARY KEY, channel_id text, owner_user_id text, status text, metadata_json jsonb)`);
    await client.query(`CREATE INDEX runs_channel_status_idx ON ${schema}.runs (channel_id, status, run_id)`);
    await client.query(`CREATE TABLE ${schema}.instances (instance_id text PRIMARY KEY, run_id text UNIQUE, channel_id text, channel_instance_id bigint, status text, rest_state text, presentation_json jsonb, updated_at timestamptz)`);
    await client.query(`CREATE UNIQUE INDEX instances_channel_ordinal_idx ON ${schema}.instances (channel_id, channel_instance_id)`);
    await client.query(`CREATE TABLE ${schema}.space_agent_registrations (space_id text, owner_user_id text, machine_id text, harness text, display_name text, PRIMARY KEY (space_id, owner_user_id, machine_id, harness))`);
    await client.query(`CREATE TABLE ${schema}.registration_stop_intents (run_id text PRIMARY KEY, state text)`);
    await client.query(`CREATE TABLE ${schema}.agent_message_executions (
      binding_id text PRIMARY KEY,
      channel_id text NOT NULL,
      run_id text NOT NULL,
      instance_id text NOT NULL,
      execution_id text NOT NULL,
      source_message_id text NOT NULL,
      state text NOT NULL,
      finished_at_millis bigint,
      updated_at_millis bigint NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL DEFAULT now() + interval '1 day',
      UNIQUE (run_id, execution_id, source_message_id)
    )`);
    await client.query(`CREATE INDEX agent_message_execution_source_page_idx ON ${schema}.agent_message_executions (channel_id, source_message_id, created_at, binding_id)`);
    await client.query(`CREATE INDEX agent_message_execution_expiry_idx ON ${schema}.agent_message_executions (expires_at, binding_id)`);
    await client.query(`CREATE TABLE ${schema}.messages (space_id text, channel_id text, message_id text, author_kind text, author_id text, preview_json jsonb, origin_channel_id text, deleted_at timestamptz)`);

    await client.query(`INSERT INTO ${schema}.channels VALUES ('ch-1', 'sp-1', 'open', '{}')`);
    // Populate >2,000 Space members (2,502 total) so any unindexed UNION ALL LIMIT 2000 would truncate Agents.
    await client.query(`INSERT INTO ${schema}.space_members VALUES ('sp-1', 'owner-1', 'owner', 'Daniel'), ('sp-1', 'owner-2', 'member', 'Alice')`);
    await client.query(`INSERT INTO ${schema}.auth_users VALUES ('owner-1', 'Daniel', 'daniel'), ('owner-2', 'Alice', 'alice')`);
    await client.query(`INSERT INTO ${schema}.space_members
      SELECT 'sp-1', 'member-' || g, 'member', 'Member ' || g FROM generate_series(1, 2500) AS g`);
    await client.query(`INSERT INTO ${schema}.auth_users
      SELECT 'member-' || g, 'Member ' || g, 'member_' || g FROM generate_series(1, 2500) AS g`);

    // Two owners with live instances plus excluded instances (stopping, stopRequest, pending stop intent, machine_offline, terminal).
    await client.query(`INSERT INTO ${schema}.runs VALUES
      ('run-a', 'ch-1', 'owner-1', 'running', '{}'),
      ('run-b', 'ch-1', 'owner-2', 'running', '{}'),
      ('run-stopping', 'ch-1', 'owner-1', 'stopping', '{}'),
      ('run-fenced', 'ch-1', 'owner-1', 'running', '{"stopRequest":{"sourceMessageId":"stop-1"}}'),
      ('run-intent', 'ch-1', 'owner-1', 'running', '{}'),
      ('run-machine-off', 'ch-1', 'owner-1', 'running', '{}'),
      ('run-term', 'ch-1', 'owner-2', 'stopped', '{}'),
      ('run-sleep-1', 'ch-1', 'owner-1', 'exited', '{}'),
      ('run-sleep-2', 'ch-1', 'owner-2', 'exited', '{}')`);
    await client.query(`INSERT INTO ${schema}.registration_stop_intents VALUES ('run-intent', 'pending')`);
    await client.query(`INSERT INTO ${schema}.instances VALUES
      ('inst-a', 'run-a', 'ch-1', 1, 'idle', NULL, NULL, '2026-12-01T10:00:00Z'),
      ('inst-b', 'run-b', 'ch-1', 2, 'idle', NULL, NULL, '2026-12-01T10:01:00Z'),
      ('inst-stopping', 'run-stopping', 'ch-1', 3, 'idle', NULL, NULL, '2026-12-01T10:09:00Z'),
      ('inst-fenced', 'run-fenced', 'ch-1', 4, 'idle', NULL, NULL, '2026-12-01T10:09:00Z'),
      ('inst-intent', 'run-intent', 'ch-1', 5, 'idle', NULL, NULL, '2026-12-01T10:09:00Z'),
      ('inst-machine-off', 'run-machine-off', 'ch-1', 6, 'idle', NULL, '{"offlineReason":"machine_offline"}', '2026-12-01T10:09:00Z'),
      ('inst-term', 'run-term', 'ch-1', 7, 'offline', NULL, NULL, '2026-12-01T10:09:00Z'),
      ('inst-sleep-1', 'run-sleep-1', 'ch-1', 8, 'offline', 'sleeping', NULL, '2026-12-01T09:00:00Z'),
      ('inst-sleep-2', 'run-sleep-2', 'ch-1', 9, 'offline', 'interrupted', NULL, '2026-12-01T09:30:00Z')`);
    await client.query(`INSERT INTO ${schema}.space_agent_registrations VALUES
      ('sp-1', 'owner-1', 'm-1', 'claude', 'reviewer'),
      ('sp-1', 'owner-2', 'm-2', 'codex', 'codex')`);

    // Populate 5,000 historical executions in the same Channel across retired runs, plus live runs' executions.
    await client.query(`INSERT INTO ${schema}.agent_message_executions
      (binding_id, channel_id, run_id, instance_id, execution_id, source_message_id, state, finished_at_millis, updated_at_millis)
      SELECT 'hist-' || g, 'ch-1', 'run-hist-' || (g % 20), 'inst-hist-' || (g % 20), 'exec-' || g, 'msg-' || g, 'completed', 500 + g, 500 + g
      FROM generate_series(1, 5000) AS g`);
    // inst-a completed a turn more recently than inst-b; excluded instances have even newer turns.
    await client.query(`INSERT INTO ${schema}.agent_message_executions
      (binding_id, channel_id, run_id, instance_id, execution_id, source_message_id, state, finished_at_millis, updated_at_millis) VALUES
      ('b-a', 'ch-1', 'run-a', 'inst-a', 'e-1', 'm-1', 'completed', 2000, 2000),
      ('b-b', 'ch-1', 'run-b', 'inst-b', 'e-1', 'm-1', 'completed', 1000, 1000),
      ('b-stop', 'ch-1', 'run-stopping', 'inst-stopping', 'e-1', 'm-1', 'completed', 9000, 9000),
      ('b-fence', 'ch-1', 'run-fenced', 'inst-fenced', 'e-1', 'm-1', 'completed', 9000, 9000),
      ('b-intent', 'ch-1', 'run-intent', 'inst-intent', 'e-1', 'm-1', 'completed', 9000, 9000),
      ('b-moff', 'ch-1', 'run-machine-off', 'inst-machine-off', 'e-1', 'm-1', 'completed', 9500, 9500)`);
    await client.query(`ANALYZE ${schema}.agent_message_executions, ${schema}.instances, ${schema}.runs`);

    await client.query(`INSERT INTO ${schema}.messages VALUES
      ('sp-1', 'ch-1', 'msg-a', 'agent', 'inst-a', '{"senderSnapshot":{"instanceId":"inst-a"}}', NULL, NULL),
      ('sp-1', 'ch-1', 'msg-sleep', 'agent', 'inst-sleep-1', '{"senderSnapshot":{"instanceId":"inst-sleep-1"}}', NULL, NULL),
      ('sp-1', 'ch-1', 'msg-term', 'agent', 'inst-term', '{"senderSnapshot":{"instanceId":"inst-term"}}', NULL, NULL)`);

    let capturedLiveCandidateSql = "";
    const tx = {
      query: async ({ name, text, values, maxRows }) => {
        const rewritten = text.replaceAll("data.", `${schema}.`).replaceAll("control.", `${schema}.`);
        if (name === "message_work_target_live_candidate_v2") capturedLiveCandidateSql = rewritten;
        const { rows } = await client.query(rewritten, values);
        assert.ok(rows.length <= maxRows);
        return rows;
      },
    };
    const resolve = (opts) => resolveMessageWorkTarget(tx, { spaceId: "sp-1", channelId: "ch-1", ...opts });

    // 1. Human unmentioned: picks idle inst-a (most recently completed turn), excludes stopping/fenced/intent/machine_offline/term.
    assert.deepEqual(await resolve({ body: "please check this", senderKind: "user" }), {
      mode: "live", targetInstanceId: "inst-a",
    });

    // Verify PostgreSQL 17 execution plan uses Index Scan on UNIQUE(run_id, execution_id, source_message_id), never Seq Scan on 5,000 executions.
    assert.ok(capturedLiveCandidateSql.length > 0);
    const planRows = (await client.query(`EXPLAIN (ANALYZE, BUFFERS) ${capturedLiveCandidateSql}`, ["ch-1"])).rows;
    const planText = planRows.map((row) => row["QUERY PLAN"]).join("\n");
    console.log("message_work_target_live_candidate_v2 EXPLAIN (ANALYZE, BUFFERS):\n" + planText);
    assert.match(planText, /Index(?: Only)? Scan using agent_message_executions_run_id_/);
    assert.doesNotMatch(planText, /Seq Scan on agent_message_executions/);

    // 2. Mark inst-a busy via active execution (even if status still 'idle'): picks idle inst-b instead.
    await client.query(`INSERT INTO ${schema}.agent_message_executions
      (binding_id, channel_id, run_id, instance_id, execution_id, source_message_id, state, finished_at_millis, updated_at_millis)
      VALUES ('b-a-run', 'ch-1', 'run-a', 'inst-a', 'e-2', 'm-2', 'running', NULL, 3000)`);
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
    await client.query(`INSERT INTO ${schema}.agent_message_executions
      (binding_id, channel_id, run_id, instance_id, execution_id, source_message_id, state, finished_at_millis, updated_at_millis)
      VALUES ('b-b-run', 'ch-1', 'run-b', 'inst-b', 'e-2', 'm-2', 'running', NULL, 4000)`);
    assert.deepEqual(await resolve({ body: "both busy now", senderKind: "user" }), {
      mode: "live", targetInstanceId: "inst-b",
    });

    // 7. Only @person mentioned: zero wake (even in a >2,500 member Space).
    assert.deepEqual(await resolve({ body: "@daniel what do you think", senderKind: "user" }), {
      mode: "none", targetInstanceId: null,
    });

    // 8. Bare @agent in a >2,500 member Space STILL returns bypass (never truncated by Space membership size).
    assert.deepEqual(await resolve({ body: "@claude check this", senderKind: "user" }), {
      mode: "bypass",
    });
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
