import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { PostgresFeishuRoomRepository } from "@xmatrix/db";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";

import { fetchCliChannelVersion, noticeCliReleases } from "../src/cli-release-notice.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { watchHarnessReleasesBesidePostgres } from "../src/harness-release-watch.ts";
import worker from "../src/index.ts";
import { registerIndexRoutesAutomation } from "../src/index-routes-automation.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import {
  answerScheduledMinute,
  RELAY_RUNTIME_SCHEDULED_MINUTE_PATH,
  runMinutePassesBesidePostgres,
} from "../src/scheduled-minute.ts";
import { ScheduledMinuteFailure } from "../src/scheduled-minute-failure.ts";
import { runScheduledLanes, scheduledPassesDue } from "../src/scheduled-passes.ts";
import { scheduledTaskFailed } from "../src/scheduled-task-failure.ts";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";
import { authorityPort, recordingCommands } from "./support/machine-daemon-port.mjs";

function cellEnv(answer) {
  const asked = [];
  return {
    asked,
    env: {
      CF_VERSION_METADATA: { id: "this-release" },
      XMATRIX_RUNTIME_LOCATION_HINT: "apac",
      RELAY_RUNTIME: {
        idFromName: (name) => name,
        get: (id, options) => ({
          fetch: async (request) => (asked.push({ id, options, url: request.url, method: request.method, body: await request.json() }), answer()),
        }),
      },
    },
  };
}

test("scheduled minute dispatches to Runtime cell, falls back on earlier release, defers deploy resets, and validates body", async (t) => {
  const ok = cellEnv(() => new Response(null, { status: 204 }));
  assert.equal(await runMinutePassesBesidePostgres(ok.env, 1_800_000_000_000, async () => assert.fail("no")), "cell");
  assert.deepEqual(ok.asked, [{ id: "cell-0@apac", options: { locationHint: "apac" }, url: `https://relay-runtime${RELAY_RUNTIME_SCHEDULED_MINUTE_PATH}`, method: "POST", body: { scheduledTime: 1_800_000_000_000 } }]);

  const earlier = cellEnv(() => Response.json({ error: "Not found", workerVersion: "earlier-release" }, { status: 404 }));
  const local = [];
  assert.equal(await runMinutePassesBesidePostgres(earlier.env, 42, async (_e, ts, inCell) => void local.push([ts, inCell])), "cron");
  assert.deepEqual(local, [[42, false]]);

  for (const [status, ans] of [[500, () => Response.json({ error: "boom" }, { status: 500 })], [404, () => Response.json({ error: "Not found", workerVersion: "this-release" }, { status: 404 })]]) {
    await assert.rejects(runMinutePassesBesidePostgres(cellEnv(ans).env, 42, async () => assert.fail("no")),
      (e) => e instanceof ScheduledMinuteFailure && e.evidence.phase === "response_status" && e.evidence.responseStatus === status);
  }

  t.mock.method(console, "warn", () => {});
  const resetEnv = cellEnv(() => { throw new Error("Durable Object reset because its code was updated."); }).env;
  assert.equal(await runMinutePassesBesidePostgres(resetEnv, 42, async () => assert.fail("no")), "deferred");

  for (const [failure, exp] of [
    [Object.assign(new Error("Network connection lost."), { retryable: true, remote: true }), { retryable: true, overloaded: false, remote: true }],
    [Object.assign(new Error("Durable Object is overloaded."), { overloaded: true }), { retryable: false, overloaded: true, remote: "unavailable" }],
  ]) {
    await assert.rejects(runMinutePassesBesidePostgres(cellEnv(() => { throw failure; }).env, 42, async () => assert.fail("no")),
      (e) => e instanceof ScheduledMinuteFailure && e.cause === failure && e.evidence.retryable === exp.retryable && e.evidence.overloaded === exp.overloaded && e.evidence.remote === exp.remote);
  }

  const runs = [];
  const req = (body) => new Request("https://relay-runtime/x", { method: "POST", body });
  assert.equal((await answerScheduledMinute({}, req(JSON.stringify({ scheduledTime: 1_800_000_000_000 })), async (_e, ts, inCell) => void runs.push([ts, inCell]))).status, 204);
  assert.deepEqual(runs, [[1_800_000_000_000, true]]);
  for (const bad of ["", "{}", JSON.stringify({ scheduledTime: "now" }), JSON.stringify({ scheduledTime: 1.5 })]) {
    assert.equal((await answerScheduledMinute({}, req(bad), async () => assert.fail("no"))).status, 400);
  }
});

test("scheduled lanes run concurrently across lanes, isolate failures/slow passes, and honor hourlyAtMinute", async () => {
  const running = { a: 0, b: 0 }, peak = { a: 0, b: 0, both: 0 }, order = [];
  const pass = (lane, name) => ({
    name,
    work: async () => {
      running[lane] += 1;
      peak[lane] = Math.max(peak[lane], running[lane]);
      peak.both = Math.max(peak.both, running.a + running.b);
      await new Promise((r) => setTimeout(r, 5));
      order.push(name);
      running[lane] -= 1;
    },
  });
  await runScheduledLanes([[pass("a", "a1"), pass("a", "a2")], [pass("b", "b1"), pass("b", "b2")]], () => {});
  assert.deepEqual(peak, { a: 1, b: 1, both: 2 });
  assert.deepEqual(order.filter((n) => n.startsWith("a")), ["a1", "a2"]);

  const fails = [], ran = [];
  await runScheduledLanes([[{ name: "f", work: async () => { throw new Error("down"); } }, { name: "s", work: () => { throw new Error("thrown"); } }, { name: "last", work: async () => void ran.push("last") }]], (n, e) => fails.push([n, e.message]));
  assert.deepEqual([fails, ran], [[["f", "down"], ["s", "thrown"]], ["last"]]);

  let open;
  const wait = new Promise((r) => { open = r; });
  const slowFails = [], slowRan = [];
  await runScheduledLanes([[{ name: "slow", work: async () => { await wait; throw new Error("late"); } }, { name: "next", work: async () => void slowRan.push("next") }]], (n) => slowFails.push(n), 10);
  assert.deepEqual([slowRan, slowFails], [["next"], []]);
  open();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(slowFails, ["slow"]);

  const passes = [{ name: "every", work: async () => {} }, { name: "at7", hourlyAtMinute: 7, work: async () => {} }];
  const at = (m) => scheduledPassesDue(passes, Date.UTC(2026, 10, 16, 20, m, 3)).map((p) => p.name);
  assert.deepEqual([at(6), at(7)], [["every"], ["every", "at7"]]);
});

test("scheduled task failure reporting preserves DB, harness, CLI, Feishu, and scheduled-minute diagnostics without private data", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});

  // 1. DB aggregate, stackless transport, and harness release watch overlapping failures.
  const db = createDiagnosticDatabase({ connectionString: "postgres://fixture", shardId: "shard-0", poolFactory: () => ({ connect: async () => ({ query: async () => { throw new Error("Query read timeout"); }, release() {} }), end: async () => {} }) });
  const dbErr = await db.transaction({ requestId: "private-id", operation: "app.gmail-routing.finish" }, () => Promise.resolve()).catch((e) => e);
  scheduledTaskFailed("Channel deletion maintenance", new AggregateError([dbErr], "retry"));
  const stackless = Object.assign(new Error("Network connection lost."), { stack: undefined });
  scheduledTaskFailed("Gmail notification recovery and renewal", stackless);
  await Promise.all([
    Object.assign(new Error("Network connection lost."), { retryable: true, overloaded: false, stack: undefined }),
    Object.assign(new Error("Network connection lost."), { overloaded: true, stack: undefined }),
  ].map(async (f, i) => {
    const env = { RELAY_RUNTIME: { idFromName: () => "c", get: () => ({ fetch: async () => i === 0 ? Promise.reject(f) : { status: 200, json: async () => { throw f; } } }) } };
    await watchHarnessReleasesBesidePostgres(env).catch((e) => scheduledTaskFailed("Harness release watch", e));
  }));
  await sendErrorReports();
  const ev1 = exceptionEvents(envelopes.splice(0));
  assert.equal(ev1.length, 4);
  assert.doesNotMatch(JSON.stringify(ev1), /private-|postgres:\/\//u);

  // 2. CLI notice failures & sentryEventMetadata.
  await assert.rejects(noticeCliReleases({}, {
    latest: async (ch) => ch === "stable" ? "2.3.0" : fetchCliChannelVersion(ch, async () => { throw new DOMException("feed timeout", "TimeoutError"); }),
    owners: async () => ["private-owner"],
    cells: () => [{ fetch: async () => { throw new Error("socket transport failed"); } }, { fetch: async () => new Response("{severed") }],
  }), (e) => (scheduledTaskFailed("CLI release notice", e), true));
  await sendErrorReports();
  const [cliEv] = exceptionEvents(envelopes.splice(0));
  const cliMeta = sentryEventMetadata({ tags: [{ key: "operation", value: cliEv.tags.operation }], context: cliEv.extra }).join("\n");
  assert.match(cliMeta, /CLI release notice failure: stable · cell_body/u);
  assert.doesNotMatch(JSON.stringify(cliEv.extra) + cliMeta, /private-owner|severed/u);

  // 3. Feishu exhausted replay session timings.
  let now = 100, created = 0;
  const mPerf = t.mock.method(performance, "now", () => now);
  const fDb = createDiagnosticDatabase({
    connectionString: "postgres://private-host", shardId: "shard-0",
    poolFactory: () => {
      const idx = created++;
      return {
        connect: async () => (now += idx === 0 ? 7 : 13, {
          query: async (inp) => {
            const sql = typeof inp === "string" ? inp : inp.text;
            if (idx === 0 && sql.startsWith("BEGIN;")) { now += 11; return { rows: [] }; }
            now += 5000; throw new Error("Query read timeout");
          },
          release() {},
        }),
        end: async () => {},
      };
    },
  });
  await assert.rejects(new PostgresFeishuRoomRepository(fDb).cleanup({ requestId: "private-req" }), (e) => (scheduledTaskFailed("Feishu lifecycle maintenance", e), true));
  mPerf.mock.restore();
  await sendErrorReports();
  const [feishuEv] = exceptionEvents(envelopes.splice(0));
  assert.match(sentryEventMetadata({ context: feishuEv.extra }).join("\n"), /Database session 1: wall=5018 ms/u);

  // 4. Scheduled minute transport failure evidence.
  const minErr = Object.assign(new Error("Network connection lost."), { retryable: true, overloaded: false, remote: true, stack: undefined });
  await assert.rejects(runMinutePassesBesidePostgres(cellEnv(() => { throw minErr; }).env, 1_800_000_000_000, async () => assert.fail("no")),
    (e) => (scheduledTaskFailed("Scheduled minute", e), true));
  await sendErrorReports();
  const [minEv] = exceptionEvents(envelopes.splice(0));
  assert.match(sentryEventMetadata({ tags: [{ key: "operation", value: minEv.tags.operation }], context: minEv.extra }).join("\n"),
    /Scheduled minute failure: runtime_fetch · \d+ ms · HTTP unavailable · retryable=true · overloaded=false · remote=true/u);
});

test("retired automation routes, retired export queue, and text-task answer failure/timeout diagnostics", async (t) => {
  // 1. Retired automation routes & Agent Run allowlist.
  const TOKEN = "retired-routes-token";
  const env = { XMATRIX_MOCK_AUTH_TOKEN: TOKEN, XMATRIX_MOCK_AUTH_USER_ID: "member" };
  const app = new Hono();
  registerIndexRoutesAutomation(app);
  const call = (method, path, token = TOKEN) => app.request(path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(method === "GET" ? {} : { body: JSON.stringify({ expectedVersion: 3, runId: "run" }) }),
  }, env);
  assert.deepEqual(await (await call("GET", "/api/automations?spaceId=space")).json(), { automations: [], executionEnabled: false, agentManagementEnabled: false });
  assert.equal((await call("GET", "/api/automations/a1")).status, 404);
  assert.equal((await call("POST", "/api/automations")).status, 410);
  assert.equal((await call("POST", "/api/automations", "")).status, 410);
  assert.equal((await call("GET", "/api/automations?spaceId=space", "")).status, 401);
  for (const [m, p] of [["PATCH", "/api/automations/a1"], ["DELETE", "/api/automations/a1"], ["POST", "/api/spaces/space/pages/page/automations/a1/run"]]) {
    assert.equal((await call(m, p)).status, 410);
    assert.equal((await call(m, p, "")).status, 401);
  }
  const run = { channelId: "channel", permissions: [] };
  assert.equal(agentRunHttpRouteAllowed(new Request("https://hub.test/api/automations?spaceId=s"), run), true);
  assert.equal(agentRunHttpRouteAllowed(new Request("https://hub.test/api/automations/a1/cancel-execution", { method: "POST" }), run), false);

  // 2. Retired export queue acks all deliveries.
  let acked = 0;
  await worker.queue({ ackAll() { acked += 1; } });
  assert.equal(acked, 1);

  // 3. Text task answer failure & 30s budget timeout diagnostics.
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  const lockErr = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03", stack: "error: lock\n    at applyAbout (index.js:123:4)" });
  const db = createDiagnosticDatabase({ connectionString: "postgres://unused.invalid/test", shardId: "shard-0", clientFactory: () => ({ connect: async () => {}, end: async () => {}, query: async (inp) => (typeof inp === "object" && inp.text === "SELECT fail" ? Promise.reject(lockErr) : { rows: [], rowCount: 0 }) }) });
  const reqId = "channel-about:private-channel:3:5:summary:123e4567-e89b-12d3-a456-426614174000";
  const port = authorityPort({ commands: recordingCommands([]), textTaskAnswered: () => db.transaction({ requestId: reqId, operation: "channel.channel_configure" }, (tx) => tx.query({ name: "channel_mutation_root_lock_v2", text: "SELECT fail", maxRows: 1 })) });
  const reply = await port.execute({ principal: { ownerUserId: "private-owner", machineId: "private-machine", hostId: "host" }, connectionEpoch: 1, capabilities: ["machine_text_task_v1"] }, { type: "machine_text_task_result", requestId: reqId, result: { status: "completed", presetId: "codex", text: "private answer" } });
  assert.equal(reply.type, "machine_command_completion_acked");
  await sendErrorReports();
  const [ev] = exceptionEvents(envelopes.splice(0));
  assert.equal(ev.tags.operation, "machine.text-task.apply");
  assert.doesNotMatch(JSON.stringify(ev), /private-channel|private-owner|private answer/u);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  const started = Promise.withResolvers(), work = Promise.withResolvers();
  const slowId = `page-briefing:private-space:${"a".repeat(64)}:123e4567-e89b-12d3-a456-426614174000`;
  const slowPort = authorityPort({ commands: recordingCommands([]), async textTaskAnswered() { started.resolve(); await work.promise; } });
  const slowReply = slowPort.execute({ principal: { ownerUserId: "private-owner", machineId: "private-machine", hostId: "host" }, connectionEpoch: 1, capabilities: ["machine_text_task_v1"] }, { type: "machine_text_task_result", requestId: slowId, result: { status: "completed", presetId: "codex", text: "private" } });
  await started.promise;
  try {
    t.mock.timers.tick(30_000);
    t.mock.timers.reset();
    await sendErrorReports();
    const [budgetEv] = exceptionEvents(envelopes.splice(0));
    assert.equal(budgetEv.tags.operation, "machine.text-task.apply-budget");
    assert.match(budgetEv.exception.values[0].value, /page-briefing · 30000 ms/u);
  } finally {
    work.resolve();
    await slowReply;
  }
});
