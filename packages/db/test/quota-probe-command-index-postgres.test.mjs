import assert from "node:assert/strict";
import { explainPlanNodes, isolatedPostgres, integration } from "./postgres-database.fixture.mjs";
import { createAuthorityDatabase } from "../dist/index.js";
import { registrationQuotaProbeTargets } from "../dist/agent-registration-quota-probe.js";

function captureQuery(database, targetName) {
  let captured = null;
  const wrapTx = (tx) => ({
    ...tx,
    async query(spec) {
      if (spec.name === targetName) captured = { text: spec.text, values: spec.values };
      return tx.query(spec);
    },
  });
  return {
    get captured() { return captured; },
    database: {
      ...database,
      openSession() {
        const session = database.openSession();
        return {
          ...session,
          transaction: (ctx, fn) => session.transaction(ctx, (tx) => fn(wrapTx(tx))),
        };
      },
      transaction: (ctx, fn) => database.transaction(ctx, (tx) => fn(wrapTx(tx))),
    },
  };
}

integration("quota probe recent-command throttle stays bounded by its partial index as command history grows", async () => {
  const isolated = await isolatedPostgres("quota_probe_cmd_index");
  const { client } = isolated;
  try {
    const owner = "owner-qp";
    const machines = ["machine-a", "machine-b"];
    const harnesses = ["claude", "codex", "antigravity", "opencode", "grok", "cursor", "kimi", "cline", "copilot", "devin"];
    const registrations = [];

    for (const machineId of machines) {
      await client.query(
        `INSERT INTO data.machine_daemons
          (daemon_id, owner_user_id, owner_email, machine_id, version, hostname, status, capabilities_json, connection_epoch, metadata_json, created_at, updated_at)
         VALUES ($1, $2, 'owner@example.test', $3, 1, $4, 'online', '["machine_quota_probe_v2"]'::jsonb, 1, '{}'::jsonb, now(), now())`,
        [`d-${machineId}`, owner, machineId, `host-${machineId}`],
      );
      await client.query(
        `INSERT INTO control.machine_execution_capacity VALUES ($1, $2, 8, 1, now())`,
        [owner, machineId],
      );
      for (const harness of harnesses) {
        registrations.push({ ownerUserId: owner, machineId, harness });
        await client.query(
          `INSERT INTO data.agent_registrations (owner_user_id, machine_id, harness, version, created_at, updated_at)
           VALUES ($1, $2, $3, 1, now(), now())`,
          [owner, machineId, harness],
        );
        await client.query(
          `INSERT INTO control.agent_registration_environments (owner_user_id, machine_id, harness, declaration_json, version, updated_at)
           VALUES ($1, $2, $3, '{"enabled":true}'::jsonb, 1, now())`,
          [owner, machineId, harness],
        );
      }
    }

    // Seed 6,000 historical commands older than the 60s throttle window across
    // multiple command types and statuses so an unindexed probe must walk the
    // Machine's full command history.
    await client.query(
      `INSERT INTO data.machine_daemon_commands
        (command_id, owner_user_id, machine_id, command_type, status, attempts, version, payload_json, available_at, expires_at, created_at, updated_at)
       SELECT
         'hist-cmd-' || g,
         $1,
         CASE WHEN g % 2 = 0 THEN 'machine-a' ELSE 'machine-b' END,
         CASE WHEN g % 6 = 0 THEN 'quota_probe' WHEN g % 3 = 0 THEN 'harness_action' ELSE 'spawn' END,
         CASE WHEN g % 50 = 0 THEN 'failed' WHEN g % 10 = 0 THEN 'pending' ELSE 'completed' END,
         1,
         1,
         jsonb_build_object('pad', repeat('x', 400)),
         now() - ((g + 300) || ' seconds')::interval,
         now() + interval '1 day',
         now() - ((g + 300) || ' seconds')::interval,
         now() - ((g + 300) || ' seconds')::interval
       FROM generate_series(1, 6000) g`,
      [owner],
    );
    await client.query("VACUUM ANALYZE data.machine_daemon_commands");
    await client.query("ANALYZE data.machine_daemons");
    await client.query("ANALYZE control.agent_registration_environments");

    const rawDb = createAuthorityDatabase({ connectionString: isolated.url.toString(), shardId: "shard-0" });
    const spy = captureQuery(rawDb, "registration_quota_probe_daemons_v9");

    // No recent quota_probe -> all 20 registrations remain eligible.
    const unthrottled = await registrationQuotaProbeTargets(spy.database, {
      requestId: "qp-plan-unthrottled",
      registrations,
      probedWithinMs: 60_000,
    });
    assert.equal(unthrottled.length, 20);
    assert.ok(spy.captured, "must execute registration_quota_probe_daemons_v9");

    for (const generic of [false, true]) {
      const { nodes } = await explainPlanNodes(client, spy.captured.text, spy.captured.values, {
        generic,
        ...(generic ? { statementName: "quota_probe_plan_generic" } : {}),
      });
      const commandNodes = nodes.filter((node) => node["Relation Name"] === "machine_daemon_commands");
      assert.ok(commandNodes.length > 0, `expected machine_daemon_commands probe in plan (generic=${generic})`);
      for (const node of commandNodes) {
        assert.notEqual(node["Node Type"], "Seq Scan", `unexpected Seq Scan on machine_daemon_commands (generic=${generic})`);
        assert.equal(
          node["Index Name"],
          "machine_daemon_commands_quota_probe_idx",
          `expected machine_daemon_commands_quota_probe_idx (generic=${generic}), got ${node["Index Name"]}`,
        );
        const buffers = (node["Shared Hit Blocks"] ?? 0) + (node["Shared Read Blocks"] ?? 0);
        assert.ok(
          buffers <= 120,
          `expected bounded shared buffers (<=120) for 20 registrations (generic=${generic}), got ${buffers}`,
        );
      }
    }

    // Inserting one recent quota_probe for machine-a throttles only machine-a's 10 registrations.
    await client.query(
      `INSERT INTO data.machine_daemon_commands
        (command_id, owner_user_id, machine_id, command_type, status, attempts, version, payload_json, available_at, expires_at, created_at, updated_at)
       VALUES ('recent-qp', $1, 'machine-a', 'quota_probe', 'pending', 0, 1, '{}'::jsonb, now(), now() + interval '5 minutes', now() - interval '10 seconds', now())`,
      [owner],
    );
    const throttled = await registrationQuotaProbeTargets(spy.database, {
      requestId: "qp-plan-throttled",
      registrations,
      probedWithinMs: 60_000,
    });
    assert.equal(throttled.length, 10);
    assert.ok(throttled.every((target) => target.machineId === "machine-b"));
  } finally {
    await isolated.close();
  }
});
