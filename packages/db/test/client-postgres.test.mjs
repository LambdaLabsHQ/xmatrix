import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client, Pool } from "pg";

import { createAuthorityDatabase, databaseFailureEvidence, PostgresSpacePlacementDirectory } from "../dist/index.js";
import { lockAgentRunChannels } from "../dist/agent-channel-access.js";
import { connectionString, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

async function waitFor(probe, message, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await probe()) return;
    if (Date.now() > deadline) throw new Error(`timed out waiting: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function track(promise) {
  const state = { settled: false, at: 0 };
  state.done = promise.then(
    (value) => Object.assign(state, { settled: true, at: performance.now(), value }),
    (error) => Object.assign(state, { settled: true, at: performance.now(), error }),
  );
  return state;
}

async function fenceFixture(t, options = {}) {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  const admin = new Client({ connectionString });
  const mover = new Client({ connectionString });
  await admin.connect();
  await mover.connect();
  const spaceId = `fence-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  for (const shard of ["shard-0", "shard-1"]) {
    await admin.query(`INSERT INTO control.postgres_shards (shard_id,state,capacity_class,created_at,updated_at)
      VALUES ($1,'active',$1,now(),now()) ON CONFLICT DO NOTHING`, [shard]);
  }
  await admin.query(`INSERT INTO control.space_placement
    (space_id,shard_id,placement_epoch,state,plan_class,created_at,updated_at)
    VALUES ($1,'shard-0',1,'active','standard',now(),now())`, [spaceId]);
  let pool;
  const readerPids = new Set();
  const database = createAuthorityDatabase({
    connectionString, shardId: "shard-0", connectTimeoutMs: 60_000, lockTimeoutMs: options.lockTimeoutMs ?? 10_000,
    poolFactory: (config) => {
      pool = new Pool(config);
      pool.on("connect", (client) => readerPids.add(client.processID));
      return pool;
    },
  });
  t.after(async () => {
    await mover.query("ROLLBACK").catch(() => undefined);
    await mover.end();
    await admin.query("DELETE FROM control.space_placement WHERE space_id=$1", [spaceId]);
    await admin.end();
    if (pool && !pool.ended) await pool.end();
  });
  const read = (marker, sleepSeconds = 0) => database.transaction({
    requestId: `${spaceId}-${marker}`, operation: "fence-probe", statement: "single_read",
    placement: { spaceId, shardId: "shard-0", placementEpoch: 1 },
  }, (tx) => tx.query({
    name: `fence_probe_${marker}_v1`,
    text: `SELECT '${marker}'::text AS marker, CASE WHEN pg_sleep(${sleepSeconds}) IS NOT NULL THEN extract(epoch FROM clock_timestamp()) END AS ended_at`,
    maxRows: 1,
  }));
  const backend = async () => (await admin.query(
    "SELECT pid, wait_event_type FROM pg_stat_activity WHERE pid = ANY($1::int[]) AND state = 'active'",
    [[...readerPids]],
  )).rows[0];
  return { admin, mover, spaceId, read, backend, pool: () => pool };
}

integration("driver read timeout, opening settings, and DataRow wire bytes on real Postgres", async () => {
  assert.ok(connectionString, "XMATRIX_TEST_POSTGRES_URL is required");
  let pool;
  const timeoutObs = [];
  const timeoutDb = createAuthorityDatabase({
    connectionString, shardId: "shard-0", statementTimeoutMs: 300,
    observer: (p) => timeoutObs.push(p),
    poolFactory: (config) => { pool = new Pool(config); return pool; },
  });
  await assert.rejects(timeoutDb.transaction({ requestId: "driver-timeout-regression", operation: "read" }, async (tx) => {
    await tx.query({ name: "test_server_deadline_v1", text: "SELECT set_config('statement_timeout', '2000', true)", maxRows: 1 });
    await tx.query({ name: "test_stalled_response_v1", text: "SELECT pg_sleep(1)", maxRows: 1 });
  }), /Query read timeout/u);
  assert.equal(pool.totalCount, 0);
  assert.equal(timeoutObs.find((p) => p.queryName === "test_stalled_response_v1")?.errorCode, "QUERY_READ_TIMEOUT");
  assert.equal(timeoutObs.some((p) => p.queryName === "database_phase_rollback_v1"), false);

  const openingDb = createAuthorityDatabase({ connectionString, shardId: "shard-0" });
  const requestId = "it's a \\ request; SELECT 1; --";
  assert.deepEqual(await openingDb.transaction({ requestId, operation: "client.opening", isolation: "serializable" }, (tx) => tx.query({
    name: "test_opening_settings_v1",
    text: `SELECT current_setting('xmatrix.request_id') AS request_id, current_setting('xmatrix.operation') AS operation,
      current_setting('transaction_isolation') AS isolation, current_setting('lock_timeout') AS lock_timeout`,
    maxRows: 1,
  })), [{ request_id: requestId, operation: "client.opening", isolation: "serializable", lock_timeout: "2s" }]);

  const observations = [];
  const sessions = [];
  const meteredDb = createAuthorityDatabase({
    connectionString, shardId: "shard-0",
    observer: (p) => observations.push(p),
    sessionObserver: (s) => sessions.push(s),
  });
  await meteredDb.transaction({ requestId: "result-bytes", operation: "client.result-bytes" }, async (tx) => {
    await tx.query({ name: "test_wide_row_v1", text: "SELECT repeat('x', 1000) AS a", maxRows: 1 });
    await tx.query({ name: "test_three_rows_v1", text: "SELECT repeat('y', 10) AS b FROM generate_series(1, 3)", maxRows: 3 });
    await tx.query({ name: "test_no_rows_v1", text: "SELECT 1 WHERE false", maxRows: 1 });
  });
  const bytes = Object.fromEntries(observations.map((p) => [p.queryName, p.resultBytes]));
  assert.deepEqual([bytes.test_wide_row_v1, bytes.test_three_rows_v1, bytes.test_no_rows_v1], [1011, 63, 0]);
  assert.ok(bytes.database_phase_begin_v1 > 0);
  assert.equal(sessions[0].resultBytes, bytes.database_phase_begin_v1 + 1011 + 63);
});

integration("writer and Channel lock failures retain live blockers without leaking private data", async () => {
  const isolated = await isolatedPostgres("execution_lock", { migrate: false, runtimeRole: false });
  const url = isolated.url.toString();
  const placement = { spaceId: "space", shardId: "lock-diagnostic", placementEpoch: 1 };
  const holder = isolated.client;
  const table = `execution_wait_${randomUUID().replaceAll("-", "")}`;
  try {
    await holder.query(`CREATE SCHEMA control;
      CREATE TABLE control.space_placement (space_id text,shard_id text,placement_epoch int,state text,target_shard_id text);
      INSERT INTO control.space_placement VALUES ('space','lock-diagnostic',1,'active',NULL);
      CREATE TABLE ${table} (id int PRIMARY KEY, private_value text);
      INSERT INTO ${table} VALUES (1,'private-report');
      CREATE SCHEMA data;
      CREATE TABLE data.channels (channel_id text PRIMARY KEY);
      INSERT INTO data.channels VALUES ('private-a'),('private-b')`);

    // Writer locks: available, unavailable, disconnect diagnostic modes + concurrent busy slot + fast path.
    await holder.query("BEGIN; SET LOCAL application_name='xmatrix-execution-report'");
    await holder.query(`SELECT * FROM ${table} FOR UPDATE`);
    const writers = [
      ["runtime_execution_report_owner_v5", "xmatrix-execution-report", "runtime.execution-report"],
      ["channel_mutation_root_lock_v2", "xmatrix-hub-channel-catalog", "channel.channel_configure"],
      ["channel_mutation_head_advance_v1", "xmatrix-hub-channel-catalog", "channel.channel_configure"],
    ];
    for (const [queryName, applicationName, operation] of writers) {
      for (const mode of ["available", "unavailable", "disconnect"]) {
        let diagnosticConnections = 0;
        const db = createAuthorityDatabase({
          connectionString: url, shardId: "lock-diagnostic", applicationName, lockTimeoutMs: 300,
          clientFactory: (config) => {
            if (config.application_name === "xmatrix-lock-diagnostic") {
              diagnosticConnections++;
              if (mode === "unavailable") throw new Error("private-diagnostic-failure");
              if (mode === "disconnect") {
                const client = new Client(config);
                return {
                  on: client.on.bind(client), connect: client.connect.bind(client),
                  query: () => client.query("SELECT pg_terminate_backend(pg_backend_pid())"),
                  end: client.end.bind(client),
                };
              }
            }
            return new Client(config);
          },
        });
        await assert.rejects(db.transaction({ requestId: "private-request", operation, placement },
          (tx) => tx.query({ name: queryName, text: `SELECT private_value FROM ${table} WHERE id=$1 FOR UPDATE`, values: [1], maxRows: 1 })), (err) => {
          assert.equal(err.code, "55P03");
          const [ev] = databaseFailureEvidence(err);
          assert.equal(ev.lockWait?.status, mode === "available" ? "sampled" : "unavailable");
          if (mode === "available") {
            assert.equal(ev.lockWait.waiter.owner, `op:${operation}`);
            assert.equal(ev.lockWait.waiter.wait, "Lock");
            assert.equal(ev.lockWait.blockers[0].owner, "execution-report");
            assert.equal(ev.lockWait.blockers[0].state, "idle in transaction");
            assert.ok(ev.lockWait.blockers[0].ageMs >= 1);
          }
          assert.doesNotMatch(JSON.stringify(ev), /private-|execution_wait_|backend_pid|SELECT|password/u);
          return true;
        });
        assert.equal(diagnosticConnections, 1);
      }
    }

    let samples = 0;
    const concurrent = createAuthorityDatabase({
      connectionString: url, shardId: "lock-diagnostic", lockTimeoutMs: 600,
      clientFactory: (config) => {
        const client = new Client(config);
        if (config.application_name !== "xmatrix-lock-diagnostic") return client;
        samples++;
        return {
          async connect() { await client.connect(); await client.query("SELECT pg_sleep(0.15)"); },
          query: client.query.bind(client), end: client.end.bind(client),
        };
      },
    });
    let readyCount = 0;
    let releaseReady;
    const ready = new Promise((r) => { releaseReady = r; });
    const failures = await Promise.allSettled([1, 2].map((i) => concurrent.transaction(
      { requestId: `concurrent-${i}`, operation: "runtime.execution-report", placement },
      async (tx) => { if (++readyCount === 2) releaseReady(); await ready; return tx.query({ name: "runtime_execution_report_owner_v5", text: `SELECT id FROM ${table} FOR UPDATE`, maxRows: 1 }); },
    )));
    assert.ok(failures.every((r) => r.status === "rejected" && r.reason.code === "55P03"));
    assert.deepEqual(failures.map((r) => databaseFailureEvidence(r.reason)[0].lockWait.status).sort(), ["busy", "sampled"]);
    assert.equal(samples, 1);
    await holder.query("ROLLBACK");

    const fast = createAuthorityDatabase({
      connectionString: url, shardId: "lock-diagnostic",
      clientFactory: (config) => { assert.notEqual(config.application_name, "xmatrix-lock-diagnostic"); return new Client(config); },
    });
    assert.deepEqual(await fast.transaction({ requestId: "fast", operation: "runtime.execution-report", placement },
      (tx) => tx.query({ name: "runtime_execution_report_owner_v5", text: "SELECT 1 AS ok", maxRows: 1 })), [{ ok: 1 }]);

    // Agent message Channel lock failures retain either Channel's live blocker.
    let chanSamples = 0;
    const chanDb = createAuthorityDatabase({
      connectionString: url, shardId: "shard-0", applicationName: "xmatrix-hub-message-authority", lockTimeoutMs: 300,
      clientFactory: (config) => { if (config.application_name === "xmatrix-lock-diagnostic") chanSamples++; return new Client(config); },
    });
    for (const [channel, holderName, blocker] of [["private-a", "xmatrix-agent-launch-coordinator", "launch"], ["private-b", "xmatrix-pages page.edit", "op:page.edit"]]) {
      await holder.query(`BEGIN; SET LOCAL application_name='${holderName}'`);
      await holder.query("SELECT 1 FROM data.channels WHERE channel_id=$1 FOR UPDATE", [channel]);
      await assert.rejects(chanDb.transaction({ requestId: "private-request", operation: "message.append" },
        (tx) => lockAgentRunChannels(tx, "private-b", "private-a")), (err) => {
        assert.equal(err.code, "55P03");
        const [ev] = databaseFailureEvidence(err);
        assert.equal(ev.queryName, "channel_lifecycle_lock_runtime_new_work_v2");
        assert.equal(ev.lockWait?.status, "sampled");
        assert.equal(ev.lockWait.waiter.owner, "op:message.append");
        assert.equal(ev.lockWait.blockers[0].owner, blocker);
        assert.doesNotMatch(JSON.stringify(ev), /private-|SELECT|postgres:\/\//u);
        return true;
      });
      await holder.query("ROLLBACK");
    }
    assert.equal(chanSamples, 2);
    await chanDb.transaction({ requestId: "fast", operation: "message.append" }, (tx) => lockAgentRunChannels(tx, "private-b", "private-a"));
    assert.equal(chanSamples, 2);
  } finally {
    await holder.query("ROLLBACK").catch(() => {});
    await isolated.close();
  }
});

integration("placement read waits, single-read fence waits, and opted-in read timeouts sample live origin activity", async () => {
  const isolated = await isolatedPostgres("read_activity", { migrate: false, runtimeRole: false });
  const holder = isolated.client;
  const url = isolated.url.toString();
  try {
    await holder.query(`CREATE SCHEMA control;
      CREATE TABLE control.space_placement (space_id text PRIMARY KEY,shard_id text,placement_epoch int,state text,target_shard_id text,plan_class text);
      INSERT INTO control.space_placement VALUES ('private-space','read-fence',1,'active',NULL,'free')`);

    // Placement read timeout sampling (available, unavailable, missing) + fast path.
    const expectTwoTimeoutAttempts = (err) => {
      assert.match(err.message, /Query read timeout/u);
      const attempts = databaseFailureEvidence(err);
      assert.equal(attempts.length, 2);
      return attempts;
    };
    await holder.query("BEGIN; SET LOCAL application_name='xmatrix-agent-launch-coordinator'");
    await holder.query("LOCK control.space_placement IN ACCESS EXCLUSIVE MODE");
    for (const mode of ["available", "unavailable", "missing"]) {
      let samples = 0;
      const prefixes = [];
      const db = createAuthorityDatabase({
        connectionString: url, shardId: "read-fence", statementTimeoutMs: 400, lockTimeoutMs: 1000,
        clientFactory: (config) => {
          if (config.application_name === "xmatrix-lock-diagnostic") {
            samples++;
            if (mode === "unavailable") throw new Error("private-diagnostic");
          }
          const client = new Client(config);
          return {
            on: client.on.bind(client), connect: client.connect.bind(client), end: client.end.bind(client),
            async query(input) {
              if (config.application_name === "xmatrix-lock-diagnostic") {
                prefixes.push(input.values[0]);
                if (mode === "missing") return client.query({ ...input, values: ["/* absent-at-origin */"] });
              }
              return client.query(input);
            },
          };
        },
      });
      await assert.rejects(new PostgresSpacePlacementDirectory(db).read({ requestId: "private-request", operation: "page.links" }, "private-space"), (err) => {
        const attempts = expectTwoTimeoutAttempts(err);
        for (const a of attempts) {
          assert.equal(a.queryWait?.status, mode === "available" ? "sampled" : mode);
          if (mode === "available") {
            assert.equal(a.queryWait.waiter.wait, "Lock");
            assert.equal(a.queryWait.blockers[0].owner, "launch");
          }
        }
        assert.doesNotMatch(JSON.stringify(attempts), /private-|SELECT|xmatrix-read-|postgres:\/\//u);
        return true;
      });
      assert.equal(samples, 2);
      if (mode !== "unavailable") assert.equal(new Set(prefixes).size, 2);
    }
    await holder.query("ROLLBACK");
    const noDiag = createAuthorityDatabase({
      connectionString: url, shardId: "read-fence",
      clientFactory: (config) => { assert.notEqual(config.application_name, "xmatrix-lock-diagnostic"); return new Client(config); },
    });
    assert.equal((await new PostgresSpacePlacementDirectory(noDiag).read({ requestId: "fast", operation: "page.links" }, "private-space")).spaceId, "private-space");

    // Single-read placement fence wait sampling (available & unavailable).
    await holder.query("BEGIN; SET LOCAL application_name='xmatrix-agent-launch-coordinator'");
    await holder.query("SELECT * FROM control.space_placement FOR UPDATE");
    const placement = { spaceId: "private-space", shardId: "read-fence", placementEpoch: 1 };
    for (const available of [true, false]) {
      let samples = 0;
      const db = createAuthorityDatabase({
        connectionString: url, shardId: placement.shardId, statementTimeoutMs: 600, lockTimeoutMs: 500,
        clientFactory: (config) => {
          if (config.application_name === "xmatrix-lock-diagnostic") { samples++; if (!available) throw new Error("private-diagnostic-failure"); }
          return new Client(config);
        },
      });
      await assert.rejects(db.transaction({ requestId: "private-request", operation: "channel-catalog.page", statement: "single_read", placement },
        (tx) => tx.query({ name: "channel_catalog_page_flat_all_v14", text: "SELECT 1 AS ok", maxRows: 1 })), (err) => {
        assert.equal(err.code, "55P03");
        const attempts = databaseFailureEvidence(err);
        assert.equal(attempts.length, 1);
        assert.equal(attempts[0].queryWait?.status, available ? "sampled" : "unavailable");
        if (available) {
          assert.equal(attempts[0].queryWait.waiter.wait, "Lock");
          assert.equal(attempts[0].queryWait.blockers[0].owner, "launch");
        }
        assert.doesNotMatch(JSON.stringify(attempts), /private-|SELECT|xmatrix-read|postgres:\/\//u);
        return true;
      });
      assert.equal(samples, 1);
    }
    await holder.query("ROLLBACK");

    // Each opted-in read operation samples active Timeout activity on both attempts and skips diagnostics when fast.
    for (const [operation, name] of [
      ["channel-catalog.page", "channel_catalog_page_flat_all_v14"],
      ["auth.jwks.read", "auth_jwks_read_v1"],
      ["channel.resolve-space", "channel_space_directory_resolve_placed_v1"],
      ["transfer.list", "transfer_list_v2"],
      ["space.get", "space_get_v5"],
    ]) {
      let samples = 0;
      const db = createAuthorityDatabase({
        connectionString: url, shardId: `read-activity-${operation}`, statementTimeoutMs: 400,
        clientFactory: (config) => { if (config.application_name === "xmatrix-lock-diagnostic") samples++; return new Client(config); },
      });
      await assert.rejects(db.transaction({ requestId: "private-request", operation, statement: "single_read" },
        (tx) => tx.query({ name, text: "SELECT pg_sleep(0.75),$1::text AS private_value", values: ["private-parameter"], maxRows: 1 })), (err) => {
        const attempts = expectTwoTimeoutAttempts(err);
        for (const a of attempts) {
          assert.equal(a.code, "QUERY_READ_TIMEOUT");
          assert.equal(a.queryWait?.status, "sampled");
          assert.equal(a.queryWait.waiter.state, "active");
          assert.equal(a.queryWait.waiter.wait, "Timeout");
          assert.ok(a.queryWait.waiter.ageMs < 400);
          assert.deepEqual(a.queryWait.blockers, []);
        }
        assert.doesNotMatch(JSON.stringify(attempts), /private-|SELECT|pg_sleep|xmatrix-read|postgres:\/\//u);
        return true;
      });
      assert.equal(samples, 2);
      assert.deepEqual(await noDiag.transaction({ requestId: "fast", operation, statement: "single_read" },
        (tx) => tx.query({ name, text: "SELECT 1 AS ok", maxRows: 1 })), [{ ok: 1 }]);
    }
  } finally {
    await holder.query("ROLLBACK").catch(() => {});
    await isolated.close();
  }
});

integration("placed single reads serialize on control.space_placement FOR SHARE against moves and lock timeouts", async (t) => {
  // Move waits for placed read holding the fence; read admits its epoch-1 rows.
  const hold = await fenceFixture(t);
  const reading = track(hold.read("hold-a", 1.5));
  await waitFor(async () => {
    const running = await hold.backend();
    if (!running) return false;
    const locks = await hold.admin.query(
      "SELECT 1 FROM pg_locks WHERE pid=$1 AND relation='control.space_placement'::regclass AND mode='RowShareLock'",
      [running.pid],
    );
    return locks.rowCount > 0;
  }, "the read to take the placement fence");
  await new Promise((r) => setTimeout(r, 200));
  const moving = track(hold.mover.query(
    "UPDATE control.space_placement SET placement_epoch=2, updated_at=now() WHERE space_id=$1 RETURNING extract(epoch FROM clock_timestamp()) AS moved_at",
    [hold.spaceId],
  ));
  await waitFor(async () => (await hold.admin.query(
    "SELECT 1 FROM pg_stat_activity WHERE query LIKE 'UPDATE control.space_placement%' AND wait_event_type='Lock'",
  )).rowCount > 0, "the move to block on the read's fence");
  assert.deepEqual([reading.settled, moving.settled], [false, false]);
  await reading.done;
  await moving.done;
  assert.deepEqual(reading.value.map((r) => r.marker), ["hold-a"]);
  assert.ok(Number(moving.value.rows[0].moved_at) >= Number(reading.value[0].ended_at));
  assert.equal(Number((await hold.admin.query("SELECT placement_epoch FROM control.space_placement WHERE space_id=$1", [hold.spaceId])).rows[0].placement_epoch), 2);

  // Placed read waiting on a move refuses a new epoch or moving state once the move commits.
  for (const [label, change] of [["new-epoch", "placement_epoch=2"], ["moving", "state='moving', target_shard_id='shard-1'"]]) {
    const waitFx = await fenceFixture(t);
    await waitFx.mover.query("BEGIN");
    await waitFx.mover.query(`UPDATE control.space_placement SET ${change}, updated_at=now() WHERE space_id=$1`, [waitFx.spaceId]);
    const r = track(waitFx.read(`wait-${label}`));
    await waitFor(async () => (await waitFx.backend())?.wait_event_type === "Lock", "the read to wait on the move's row lock");
    assert.equal(r.settled, false);
    await waitFx.mover.query("COMMIT");
    await r.done;
    assert.equal(r.value, undefined);
    assert.match(String(r.error?.message), /local Space placement fence is stale/u);
  }

  // Lock timeout fails closed and leaves the pool usable after rollback.
  const toFx = await fenceFixture(t, { lockTimeoutMs: 300 });
  await toFx.mover.query("BEGIN");
  await toFx.mover.query("UPDATE control.space_placement SET updated_at=now() WHERE space_id=$1", [toFx.spaceId]);
  const timed = track(toFx.read("timeout-c"));
  await timed.done;
  assert.equal(timed.value, undefined);
  assert.equal(timed.error?.code, "55P03");
  await toFx.mover.query("ROLLBACK");
  assert.equal(toFx.pool().totalCount - toFx.pool().idleCount, 0);
  assert.deepEqual((await toFx.read("after-c")).map((r) => r.marker), ["after-c"]);
});
