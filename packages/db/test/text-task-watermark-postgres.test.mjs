import assert from "node:assert/strict";
import { createAuthorityDatabase, PostgresMachineControlRepository } from "../dist/index.js";
import { captureQuery, explainPlanNodes, integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

integration("textTaskWatermark aggregates in-flight and latest-completed text tasks across Space machines", async () => {
  const f = await isolatedPostgres("text_task_watermark");
  try {
    const database = createAuthorityDatabase({
      connectionString: f.url.toString(),
      shardId: "shard-0",
      applicationName: "xmatrix-text-task-watermark",
    });
    const repo = new PostgresMachineControlRepository(database);
    const tOlder = "2026-12-11T18:00:00.000Z";
    const tNewer = "2026-12-11T18:25:00.000Z";
    const tFuture = "2099-12-11T19:00:00.000Z";
    const tPast = "2020-01-01T00:00:00.000Z";

    await f.client.query(
      `INSERT INTO data.machine_daemon_commands
        (command_id, owner_user_id, machine_id, command_type, payload_json, status, attempts, version,
         lease_owner, lease_generation, lease_until, created_at, updated_at, completed_at, expires_at)
       VALUES
        ($1, 'user-1', 'machine-a', 'text_task', '{}', 'completed', 1, 1, NULL,       0, NULL, $5, $5, $5,   $7),
        ($2, 'user-2', 'machine-b', 'text_task', '{}', 'completed', 1, 1, NULL,       0, NULL, $6, $6, $6,   $7),
        ($3, 'user-1', 'machine-a', 'text_task', '{}', 'pending',   0, 1, NULL,       0, NULL, $5, $5, NULL, $8),
        ($4, 'user-2', 'machine-b', 'text_task', '{}', 'leased',    1, 1, 'daemon-b', 1, $7,   $6, $6, NULL, $7)`,
      [
        "memory-organizer:ch-1:sp-1:10:r2:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        "memory-organizer:ch-1:sp-1:14:r5:p:page-1:bbbbbbbbbbbb",
        "memory-organizer:ch-1:sp-1:15:r6:cccccccc-cccc-cccc-cccc-cccccccccccc",
        "memory-organizer:ch-2:sp-1:20:r9:dddddddd-dddd-dddd-dddd-dddddddddddd",
        tOlder,
        tNewer,
        tFuture,
        tPast,
      ],
    );

    const targets = [
      { ownerUserId: "user-1", machineId: "machine-a" },
      { ownerUserId: "user-2", machineId: "machine-b" },
    ];

    // Expired pending task on machine-a does NOT count as in-flight; newer completion on machine-b wins across owners/machines.
    const ch1 = await repo.textTaskWatermark({
      requestId: "req-1",
      targets,
      commandIdPrefix: "memory-organizer:ch-1:",
    });
    assert.equal(ch1.hasInFlight, false);
    assert.equal(ch1.latestCompleted?.commandId, "memory-organizer:ch-1:sp-1:14:r5:p:page-1:bbbbbbbbbbbb");
    assert.equal(ch1.latestCompleted?.completedAtMs, Date.parse(tNewer));

    // Live leased task on machine-b is visible even when machine-a is queried first.
    const ch2 = await repo.textTaskWatermark({
      requestId: "req-2",
      targets,
      commandIdPrefix: "memory-organizer:ch-2:",
    });
    assert.equal(ch2.hasInFlight, true);
    assert.equal(ch2.latestCompleted, null);

    // Unrelated channel sees clean empty watermark.
    const ch3 = await repo.textTaskWatermark({
      requestId: "req-3",
      targets,
      commandIdPrefix: "memory-organizer:ch-3:",
    });
    assert.equal(ch3.hasInFlight, false);
    assert.equal(ch3.latestCompleted, null);

    // Adjacent ASCII byte (`;` after `:`) does not bleed into `:` prefix range.
    await f.client.query(
      `INSERT INTO data.machine_daemon_commands
        (command_id, owner_user_id, machine_id, command_type, payload_json, status, attempts, version,
         lease_owner, lease_generation, lease_until, created_at, updated_at, completed_at, expires_at)
       VALUES
        ('memory-organizer:ch-3;adjacent', 'user-1', 'machine-a', 'text_task', '{}', 'completed', 1, 1, NULL, 0, NULL, $1, $1, $1, $2),
        ('memory-organizer:ch-3;adjacent-live', 'user-1', 'machine-a', 'text_task', '{}', 'leased', 1, 1, 'daemon-a', 1, $2, $1, $1, NULL, $2)`,
      [tNewer, tFuture],
    );
    const ch3AfterAdjacent = await repo.textTaskWatermark({
      requestId: "req-4",
      targets,
      commandIdPrefix: "memory-organizer:ch-3:",
    });
    assert.equal(ch3AfterAdjacent.hasInFlight, false);
    assert.equal(ch3AfterAdjacent.latestCompleted, null);
  } finally {
    await f.close();
  }
});

integration("textTaskWatermark stays a bounded Index Only Scan on machine_daemon_commands_text_task_idx", async () => {
  const f = await isolatedPostgres("text_task_watermark_plan");
  try {
    const owner = "owner-ttw";
    const targets = [
      { ownerUserId: owner, machineId: "machine-0" },
      { ownerUserId: owner, machineId: "machine-1" },
      { ownerUserId: owner, machineId: "machine-2" },
      { ownerUserId: owner, machineId: "machine-3" },
    ];

    // Seed 8,000 mixed historical commands (harness_action, sleep, spawn,
    // quota_probe, and text_task across many channels) so any fallback to
    // machine_daemon_commands_claim_idx must walk thousands of heap pages.
    await f.client.query(
      `INSERT INTO data.machine_daemon_commands
        (command_id, owner_user_id, machine_id, command_type, status, attempts, version,
         lease_owner, lease_generation, lease_until,
         payload_json, available_at, expires_at, created_at, updated_at, completed_at)
       SELECT
         CASE
           WHEN g % 16 = 0 THEN 'memory-organizer:ch-' || (g % 200) || ':sp-1:10:r1:' || g
           ELSE 'hist-cmd-' || g
         END,
         $1,
         'machine-' || (g % 4),
         CASE
           WHEN g % 16 = 0 THEN 'text_task'
           WHEN g % 4 = 1 THEN 'harness_action'
           WHEN g % 4 = 2 THEN 'sleep'
           ELSE 'quota_probe'
         END,
         CASE WHEN g % 250 = 0 THEN 'leased' WHEN g % 200 = 0 THEN 'pending' ELSE 'completed' END,
         1,
         1,
         CASE WHEN g % 250 = 0 THEN 'daemon-' || (g % 4) ELSE NULL END,
         CASE WHEN g % 250 = 0 THEN 1 ELSE 0 END,
         CASE WHEN g % 250 = 0 THEN now() + interval '5 minutes' ELSE NULL END,
         jsonb_build_object('pad', repeat('x', 400)),
         now() - ((g + 60) || ' seconds')::interval,
         now() + interval '1 day',
         now() - ((g + 60) || ' seconds')::interval,
         now() - ((g + 60) || ' seconds')::interval,
         CASE WHEN g % 250 = 0 OR g % 200 = 0 THEN NULL ELSE now() - ((g + 55) || ' seconds')::interval END
       FROM generate_series(1, 8000) g`,
      [owner],
    );
    await f.client.query("VACUUM ANALYZE data.machine_daemon_commands");

    const rawDb = createAuthorityDatabase({
      connectionString: f.url.toString(),
      shardId: "shard-0",
      applicationName: "xmatrix-text-task-watermark-plan",
    });
    const spy = captureQuery(rawDb, "machine_control_text_task_watermark_v2");
    const repo = new PostgresMachineControlRepository(spy.database);

    for (const [label, prefix, expectCompleted] of [
      ["miss", "memory-organizer:ch-absent:", false],
      ["hit", "memory-organizer:ch-16:", true],
    ]) {
      const result = await repo.textTaskWatermark({
        requestId: `req-plan-${label}`,
        targets,
        commandIdPrefix: prefix,
      });
      assert.equal(Boolean(result.latestCompleted), expectCompleted, `unexpected latestCompleted for ${label}`);
      assert.ok(spy.captured, `must execute machine_control_text_task_watermark_v2 (${label})`);

      for (const generic of [false, true]) {
        const { nodes } = await explainPlanNodes(f.client, spy.captured.text, spy.captured.values, {
          generic,
          ...(generic ? { statementName: `text_task_watermark_plan_${label}_generic` } : {}),
        });
        const commandNodes = nodes.filter((node) => node["Relation Name"] === "machine_daemon_commands");
        assert.ok(commandNodes.length > 0, `expected machine_daemon_commands probe in plan (${label}, generic=${generic})`);
        let totalBuffers = 0;
        for (const node of commandNodes) {
          assert.equal(
            node["Node Type"],
            "Index Only Scan",
            `expected Index Only Scan (${label}, generic=${generic}), got ${node["Node Type"]}`,
          );
          assert.equal(
            node["Index Name"],
            "machine_daemon_commands_text_task_idx",
            `expected machine_daemon_commands_text_task_idx (${label}, generic=${generic}), got ${node["Index Name"]}`,
          );
          assert.equal(
            node["Heap Fetches"] ?? 0,
            0,
            `expected 0 heap fetches (${label}, generic=${generic}), got ${node["Heap Fetches"]}`,
          );
          totalBuffers += (node["Shared Hit Blocks"] ?? 0) + (node["Shared Read Blocks"] ?? 0);
        }
        assert.ok(
          totalBuffers <= 60,
          `expected bounded shared buffers (<=60) for ${label} (generic=${generic}), got ${totalBuffers}`,
        );
      }
    }
  } finally {
    await f.close();
  }
});
