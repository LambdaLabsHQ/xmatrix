import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";

import { HUB_ROUTES } from "@xmatrix/protocol";
import { diagnosticsAccountId } from "../src/diagnostics-consent.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { maintainMachineResourceHistoryOnSchedule, registerMachineResourceRoutes } from "../src/index-routes-machine-resources.ts";

const ENV = { RELAY_POSTGRES: { connectionString: "postgres://unused" }, RELAY_POSTGRES_SHARD_ID: "shard" };
const NOW = Date.parse("2026-10-07T12:30:00Z");

/** Answers each named query from `rows` and records it. */
function database(rows = {}, queries = [], contexts = []) {
  const transaction = { query: async (query) => (queries.push(query), rows[query.name] ?? []) };
  return { cacheMode: "disabled", transaction: (context, callback) => (contexts.push(context), callback(transaction)) };
}

function route(user, rows) {
  const app = new Hono(), queries = [], contexts = [];
  registerMachineResourceRoutes(app, { now: () => NOW, database: database(rows, queries, contexts), authenticate: async () => user });
  const request = (query = "") => app.request(`/api/machines/machine%3Aa/resource-history${query}`, {}, ENV);
  return { queries, contexts, request };
}

test("load history is read for the authenticated owner's Machine at the range's resolution", async () => {
  const owner = route({ id: "owner" }, {
    machine_resource_history_minutes_v2: [{ machine_found: true, at: "2026-10-07T12:20:00Z", cpu: 42.04, load: null, memory: 61.25, disk: 40 }],
  });
  const response = await owner.request("?range=1h");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), { machineId: "machine:a", range: "1h", resolution: "minute",
    from: "2026-10-07T11:30:00.000Z", to: "2026-10-07T12:30:00.000Z",
    points: [{ at: "2026-10-07T12:20:00.000Z", cpuPercent: 42, memoryPercent: 61.3, diskPercent: 40, loadAverage1m: null }] });
  assert.equal(owner.contexts[0].statement, "single_read");
  assert.equal(owner.queries.length, 1);
  assert.deepEqual(owner.queries[0].values.slice(0, 2), ["owner", "machine:a"]);

  const long = route({ id: "owner" }, { machine_resource_history_hours_v2: [{ machine_found: true, at: null }] });
  const longBody = await (await long.request("?range=30d")).json();
  assert.equal(longBody.resolution, "hour");
  assert.deepEqual(longBody.points, []);
  assert.equal(long.contexts[0].statement, "single_read");
  assert.equal(long.queries.length, 1);
  assert.equal(long.queries[0].name, "machine_resource_history_hours_v2");
});

test("load history refuses Agent Runs, other owners' Machines and unknown ranges", async () => {
  const agent = route({ id: "owner", agentRun: { ownerUserId: "owner" } }, {});
  assert.equal((await agent.request()).status, 403);
  assert.equal(agent.queries.length, 0);

  const stranger = route({ id: "stranger" }, {});
  const missing = await stranger.request("?range=24h");
  assert.equal(missing.status, 404);
  assert.equal(stranger.queries.length, 1, "single_read checks ownership and stops with 404");

  const owner = route({ id: "owner" }, { machine_resource_history_minutes_v2: [{ machine_found: true, at: null }] });
  const invalid = await owner.request("?range=1y");
  assert.equal(invalid.status, 400);
  assert.equal(owner.queries.length, 0);
});

test("scheduled maintenance runs once an hour, at its minute", async () => {
  const queries = [];
  await maintainMachineResourceHistoryOnSchedule(ENV, Date.parse("2026-10-07T12:06:00Z"), database({}, queries));
  assert.equal(queries.length, 0);
  await maintainMachineResourceHistoryOnSchedule(ENV, Date.parse("2026-10-07T12:07:00Z"), database({}, queries));
  assert.deepEqual(queries.map(query => query.name), ["machine_resource_history_rollup_v2",
    "machine_resource_history_prune_samples_v2", "machine_resource_history_prune_hours_v2", "machine_turn_timing_prune_v1"]);
  // The Hub's database client refuses a query that may answer more than 10000 rows.
  assert.ok(queries.every(query => query.maxRows >= 0 && query.maxRows <= 10_000));
  assert.equal(queries[0].values[0], "2026-10-07T12:07:00.000Z");
});

test("a Run may read diagnostics consent and report a turn timing, and may not write the choice", () => {
  const run = {
    ownerUserId: "owner", agentId: "agent", agentName: "grok", runId: "run", executionKey: "key",
    instanceId: "instance", spaceId: "space", channelId: "channel", machineId: "machine", hostId: "host",
    permissions: [],
  };
  const allowed = (method, path) => agentRunHttpRouteAllowed(new Request(`https://hub.test${path}`, { method }), run);
  assert.equal(allowed("GET", HUB_ROUTES.me_diagnostics), true);
  assert.equal(allowed("PUT", HUB_ROUTES.me_diagnostics), false);
  assert.equal(allowed("POST", HUB_ROUTES.agent_run_turn_timing), true);
  assert.equal(allowed("GET", HUB_ROUTES.agent_run_turn_timing), false);
  // A Run token's subject names the Run. The consent row belongs to the owner.
  assert.equal(diagnosticsAccountId({ id: "agent-run:run", agentRun: { ownerUserId: "owner" } }), "owner");
  assert.equal(diagnosticsAccountId({ id: "owner" }), "owner");
});

test("a Run's turn timing is recorded under the Machine and harness of its registration, not what it claims", async () => {
  const report = (user, body, registration = { ownerUserId: "owner", machineId: "machine:a", harness: "claude" }) => {
    const app = new Hono(), queries = [], asked = [];
    registerMachineResourceRoutes(app, { now: () => NOW, database: database({ machine_turn_timing_record_v1: [{ recorded: 1 }] }, queries),
      authenticate: async () => user, registration: async (_env, run) => (asked.push(run), registration) });
    return { queries, asked, response: app.request("/api/agent-runs/turn-timing", { method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body) }, ENV) };
  };
  const run = { id: "owner", agentRun: { ownerUserId: "owner", channelId: "channel", runId: "channel:1#1", machineId: "machine:claimed" } };
  const timing = { startedAtMillis: NOW - 60_000, turnMs: 40_000, firstOutputMs: 1_800, toolMs: 9_000, modelRequests: 7,
    outputTokens: 3_100, model: "model-a", effort: "high" };

  const recorded = report(run, { ...timing, machineId: "machine:other", harness: "codex", ownerUserId: "stranger" });
  assert.equal((await recorded.response).status, 200);
  assert.deepEqual(recorded.asked, [run.agentRun]);
  assert.deepEqual(recorded.queries[0].values, ["owner", "machine:a", "claude", NOW - 60_000, "model-a", "high",
    40_000, 1_800, 9_000, null, 7, 3_100, 600]);

  // A person's own token reports no turn.
  const human = report({ id: "owner" }, timing);
  assert.equal((await human.response).status, 403);
  // Out of range, from another day, ending in the future, oversized or not JSON: refused before any read.
  for (const body of [{ ...timing, turnMs: -1 }, { ...timing, startedAtMillis: NOW - 86_400_001 },
    { ...timing, startedAtMillis: NOW + 300_000 }, { ...timing, model: "m".repeat(2048) }, "{"]) {
    const refused = report(run, body);
    assert.equal((await refused.response).status, 400);
    assert.equal(refused.asked.length + refused.queries.length, 0);
  }
  // A Run without a registration has no Machine to record under.
  const unbound = report(run, timing, null);
  assert.equal((await unbound.response).status, 404);
  assert.equal(unbound.queries.length, 0);
});
