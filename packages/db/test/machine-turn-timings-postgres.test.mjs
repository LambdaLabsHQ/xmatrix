import { integration, isolatedPostgres } from "./postgres-database.fixture.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { pruneMachineTurnTimings, recordMachineTurnTiming } from "../dist/index.js";

const DAY = 86_400_000;

integration("a turn timing is recorded once under its Machine and harness, bounded per hour and pruned by age", async () => {
  const isolated = await isolatedPostgres("machine_turn_timings", { migrate: false, runtimeRole: false });
  const { client } = isolated;
  try {
    // The account fence is account deletion's own contract; here it lets every insert through.
    await client.query(`CREATE SCHEMA data;
      CREATE FUNCTION data.fence_deleted_account_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;`);
    await client.query(await readFile(new URL("../migrations/0284_expand_machine_turn_timings.sql", import.meta.url), "utf8"));
    const database = { transaction: async (_context, callback) =>
      callback({ query: async ({ text, values, maxRows }) => {
        const { rows } = await client.query(text, values);
        assert.ok(rows.length <= maxRows);
        return rows;
      } }) };
    const now = Date.now();
    const record = (startedAtMillis, timing = {}, harness = "claude") => recordMachineTurnTiming(database, { requestId: "r",
      ownerUserId: "alice", machineId: "machine:a", harness, timing: { startedAtMillis, turnMs: 40_000, ...timing } });

    assert.deepEqual(await record(now - 5_000, { firstOutputMs: 1_800, toolMs: 9_000, apiMs: 30_000, modelRequests: 7,
      outputTokens: 3_100, model: "model-a", effort: "high" }), { recorded: true });
    // The wrapper sends a turn again after an uncertain request: it stays one row.
    assert.deepEqual(await record(now - 5_000, { firstOutputMs: 9 }), { recorded: false });
    // The same instant under another harness is another turn; absent measures stay absent.
    assert.deepEqual(await record(now - 5_000, {}, "codex"), { recorded: true });
    const { rows } = await client.query(`SELECT harness,model,effort,turn_ms,first_output_ms,tool_ms,api_ms,model_requests,
      output_tokens::int AS output_tokens,round(extract(epoch FROM started_at)*1000)::bigint AS started
      FROM data.machine_turn_timings ORDER BY harness`);
    assert.deepEqual(rows, [
      { harness: "claude", model: "model-a", effort: "high", turn_ms: 40_000, first_output_ms: 1_800, tool_ms: 9_000,
        api_ms: 30_000, model_requests: 7, output_tokens: 3_100, started: String(now - 5_000) },
      { harness: "codex", model: "", effort: "", turn_ms: 40_000, first_output_ms: null, tool_ms: null, api_ms: null,
        model_requests: null, output_tokens: null, started: String(now - 5_000) }]);

    // A wrapper reporting without end fills one hour's bound for its harness and no more.
    await client.query(`INSERT INTO data.machine_turn_timings (owner_user_id,machine_id,harness,started_at,turn_ms)
      SELECT 'alice','machine:a','grok',statement_timestamp()-make_interval(secs => n),1 FROM generate_series(1,600) n`);
    assert.deepEqual(await record(now, {}, "grok"), { recorded: false });
    assert.deepEqual(await record(now, {}, "claude"), { recorded: true });

    await client.query(`INSERT INTO data.machine_turn_timings (owner_user_id,machine_id,harness,started_at,turn_ms)
      VALUES ('alice','machine:a','claude',to_timestamp($1::float8/1000),1),('alice','machine:a','claude',to_timestamp($2::float8/1000),1)`,
      [now - 31 * DAY, now - 29 * DAY]);
    assert.deepEqual(await pruneMachineTurnTimings(database, { requestId: "p", now }), { pruned: 1 });
    assert.equal((await client.query(`SELECT count(*)::int AS n FROM data.machine_turn_timings
      WHERE harness='claude'`)).rows[0].n, 3);
  } finally {
    await isolated.close();
  }
});
