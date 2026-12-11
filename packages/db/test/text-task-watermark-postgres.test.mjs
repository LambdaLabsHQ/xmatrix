import assert from "node:assert/strict";
import { createAuthorityDatabase, PostgresMachineControlRepository } from "../dist/index.js";
import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";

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
  } finally {
    await f.close();
  }
});
