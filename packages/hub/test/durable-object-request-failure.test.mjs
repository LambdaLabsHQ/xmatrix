import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { requestErrorResponse } from "../src/index-shared.ts";
import { transientFailure } from "../src/error-contract.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { captureErrorReports, exceptionEvents } from "./support/error-reports.mjs";
import { routeDomainSocket } from "../src/runtime-transport/domain-socket-route.ts";
import { RELAY_RUNTIME_CELL_HEADER } from "../src/runtime-transport/runtime-cell-locator.ts";

function appReportingFailures(t) {
  const envelopes = captureErrorReports(t);
  const warned = t.mock.method(console, "warn", () => {});
  const app = new Hono();
  app.onError((error, c) => requestErrorResponse(c, error));
  return { envelopes, warned, app };
}

// HUB-BT: a Hub deploy that resets a Durable Object mid-call is expected
// (same fence as HUB-A0 for the minute cron). Clients still get retryable 503
// service_restarting; Sentry must not open an issue for the deploy text alone.
test("a Durable Object reset because its code was updated warns without opening Sentry (HUB-BT)", async t => {
  const { envelopes, warned, app } = appReportingFailures(t);
  app.get("/ws/machine-daemons", () => {
    throw new Error("Durable Object reset because its code was updated.");
  });
  const response = await app.request("/ws/machine-daemons");
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "1");
  assert.deepEqual(await response.json(), {
    error: "xMatrix is restarting; try again",
    code: "service_restarting",
    retryable: true,
  });
  await sendErrorReports();
  assert.equal(exceptionEvents(envelopes).length, 0);
  assert.equal(warned.mock.calls[0]?.arguments[0], "Durable Object reset because its code was updated");
  assert.deepEqual(warned.mock.calls[0]?.arguments[1], {
    operation: "GET /ws/machine-daemons",
    retryable: false,
    overloaded: false,
  });
});

// HUB-B5: a stackless platform exception reached the shared HTTP boundary,
// whose console report discarded the route. Existing status-only coverage
// cannot protect the evidence needed to locate the failed operation.
test("DO failures retain each HTTP route and platform flags in one readable report", async t => {
  const { envelopes, app } = appReportingFailures(t);
  let executed = 0;
  const failures = [
    Object.assign(new Error("Connection closed: this Durable Object instance is no longer active. Reconnect or retry the request."), { retryable: true }),
    Object.assign(new Error("Durable Object is overloaded."), { overloaded: true }),
    Object.assign(new Error("Connection closed: this Durable Object instance is no longer active. Reconnect or retry the request."), { retryable: true }),
  ];
  failures[0].stack = undefined;
  failures[2].stack = undefined;
  failures[1].stack = "Error: Durable Object is overloaded.\n    at originalDelivery (index.js:123:4)";
  for (const [index, path] of ["/api/channels/:channelId/messages", "/api/spaces/:spaceId/pages/:pageId", "/api/relay-v2/private-r2"].entries()) {
    app.post(path, async () => { executed++; await Promise.resolve(); throw failures[index]; });
  }
  const responses = await Promise.all([
    app.request("/api/channels/private-channel/messages?secret=private-query", {
      method: "POST", body: "private-body", headers: { authorization: "private-token" },
    }),
    app.request("/api/spaces/private-space/pages/private-page", { method: "POST" }),
    app.request("/api/relay-v2/private-r2", { method: "POST" }),
  ]);
  for (const response of responses) {
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "1");
    assert.deepEqual(await response.json(), { error: "xMatrix is restarting; try again",
      code: "service_restarting", retryable: true });
  }
  assert.equal(executed, 3, "reporting never replays work that may have committed");
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 3, "no duplicate console events or deduplication across different routes");
  const lines = events.flatMap(event => sentryEventMetadata({ context: event.extra, tags: Object.entries(event.tags)
    .map(([key, value]) => ({ key, value })) }));
  assert.ok(lines.includes("Durable Object failure: POST /api/channels/:channelId/messages · retryable=true · overloaded=false"));
  assert.ok(lines.includes("Durable Object failure: POST /api/spaces/:spaceId/pages/:pageId · retryable=false · overloaded=true"));
  assert.ok(lines.includes("Durable Object failure: POST /api/relay-v2/private-r2 · retryable=true · overloaded=false"));
  assert.doesNotMatch(JSON.stringify(events.map(event => event.extra)), /private-(?:channel|space|page|query|body|token)|authorization|secret|body/u);
  const stackless = events.find(event => event.exception.values[0].value === failures[0].message).exception.values[0];
  assert.equal(stackless.mechanism.data.stack_origin, "capture_boundary");
  assert.ok(stackless.stacktrace.frames.length > 0);
  assert.ok(events.some(event => event.exception.values[0].stacktrace.frames.some(frame => frame.function === "originalDelivery")));
  assert.equal(failures[0].stack, undefined, "reporting does not invent an originating stack");
});

test("non-HTTP DO failures retain their fixed boundary and unknown callers stay unavailable", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  for (const operation of ["PageSession.fetch", "HarnessReleaseWatch.runtime", "private-operation"]) {
    const error = Object.assign(new Error("Network connection lost."), { retryable: true, overloaded: "private-flag" });
    assert.equal(transientFailure(error, () => ({ operation, ids: { userId: "private-user" } })).status, 503);
  }
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 3);
  const lines = events.flatMap(event => sentryEventMetadata({ context: event.extra }));
  for (const operation of ["PageSession.fetch", "HarnessReleaseWatch.runtime", "unavailable"]) {
    assert.ok(lines.includes(`Durable Object failure: ${operation} · retryable=true · overloaded=false`));
  }
  assert.doesNotMatch(JSON.stringify(events.map(event => event.extra)), /private-/u);
});

test("DO issue metadata rejects malformed or private diagnostic fields", () => {
  const valid = { operation: "POST /api/channels/:channelId/messages", retryable: true, overloaded: false };
  for (const value of [null, "{", JSON.stringify(null), JSON.stringify({ ...valid, body: "private-body" }),
    JSON.stringify({ ...valid, operation: "POST https://private.example/path?token=private-token" }),
    JSON.stringify({ ...valid, operation: "POST /api/channels/12345678-1234-1234-1234-123456789abc" }),
    JSON.stringify({ ...valid, retryable: "private-flag" }), "x".repeat(1025)]) {
    assert.deepEqual(sentryEventMetadata({ context: { durable_object_failure: value } }), []);
  }
});

// HUB-BS/BT: the HTTP report already names the route, but cannot distinguish
// an immediate platform refusal from time spent waiting for the Runtime cell.
// Exercise the real router through reporting and the Sentry reader, not a logger mock.
test("socket overloads retain fetch duration and routing kind without replaying or exposing the owner", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  let now = 1000, calls = 0;
  t.mock.method(Date, "now", () => now);
  const cases = [
    { path: "/ws/agent-instances", cell: "owner", delay: 3250, duration: 3250, remote: false, reason: "internal",
      message: "internal error; reference = privateplatformreference" },
    { path: "/ws/machine-daemons", cell: "unassigned", delay: 0, duration: 0, remote: true, reason: "queue_age",
      message: "Durable Object is overloaded. Requests queued for too long." },
    { path: "/ws/humans", cell: "owner", delay: 250000, duration: 120000, remote: "private-flag", reason: "other",
      message: "private-message" },
  ];
  for (const item of cases) {
    const app = new Hono();
    app.onError((error, c) => requestErrorResponse(c, error));
    const error = Object.assign(new Error(item.message), { overloaded: true, remote: item.remote });
    error.stack = undefined;
    Object.freeze(error);
    app.get(item.path, c => routeDomainSocket(c.req.raw, item.path, {
      fetch() {
        calls++; now += item.delay;
        if (item.cell === "owner") return Promise.reject(error);
        throw error;
      },
    }));
    const response = await app.request(`${item.path}?owner=private-owner&secret=private-query`, {
      headers: { [RELAY_RUNTIME_CELL_HEADER]: item.cell === "owner" ? "user-private-owner" : "invalid", authorization: "private-token" },
    });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "1");
    assert.equal(error.stack, undefined);
  }
  await sendErrorReports();
  assert.equal(calls, cases.length, "overload is never replayed at the Worker");
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, cases.length, "annotation does not create a second report");
  const lines = events.flatMap(event => sentryEventMetadata({ context: event.extra }));
  for (const item of cases) {
    assert.ok(lines.includes(`Runtime socket fetch: cell=${item.cell} · durationMs=${item.duration} · remote=${typeof item.remote === "boolean" ? item.remote : "unavailable"} · reason=${item.reason}`), lines.join("\n"));
  }
  assert.doesNotMatch(JSON.stringify(events.map(event => event.extra)), /private|authorization|secret/u);
});

test("socket metadata rejects private fields, unknown kinds and unbounded duration", () => {
  const valid = { operation: "GET /ws/agent-instances", retryable: false, overloaded: true };
  const socket = { cell: "owner", durationMs: 3250, remote: false, reason: "internal" };
  for (const patch of [{ owner: "private-owner" }, { cell: "user-private-owner" }, { durationMs: -1 },
    { durationMs: 120001 }, { durationMs: 1.5 }, { remote: "private-flag" }, { reason: "private-message" }]) {
    assert.deepEqual(sentryEventMetadata({ context: { durable_object_failure: JSON.stringify({ ...valid, socket: { ...socket, ...patch } }) } }), []);
  }
});

// HUB-FH: Cloudflare's stackless `internal error; reference = …` on an HTTP DO
// stub (e.g. channel-block yjs ticket mint) is the same platform blip as HUB-FC
// socket upgrades — answer retryable 503 so the client replays. Unrelated
// Errors stay 500; route-tagged platform_failure evidence remains readable for
// any 500 that still carries those flags.
test("HTTP platform internal errors answer 503 while unrelated errors stay 500 (HUB-FH)", async t => {
  const { envelopes, app } = appReportingFailures(t);
  let hits = 0;
  const platform = new Error("internal error; reference = sifej7mog8kgsjgl79jj3mn3");
  platform.stack = undefined;
  Object.freeze(platform);
  const platformRemote = Object.assign(new Error("internal error; reference = secondplatformref99"), { remote: false });
  platformRemote.stack = undefined;
  const defect = new Error("unexpected application defect");
  app.post("/api/channels/:channelId/blocks/:blockId/yjs", async () => { hits++; await Promise.resolve(); throw platform; });
  app.get("/api/spaces/:spaceId/pages/:pageId", async () => { hits++; await Promise.resolve(); throw platformRemote; });
  app.post("/api/channels/:channelId/messages", async () => { hits++; await Promise.resolve(); throw defect; });
  const [ticket, page, messages] = await Promise.all([
    app.request("/api/channels/private-channel/blocks/private-block/yjs?secret=private-query", {
      method: "POST", body: "private-body", headers: { authorization: "private-token" },
    }),
    app.request("/api/spaces/private-space/pages/private-page", { method: "GET" }),
    app.request("/api/channels/chan-unrelated/messages", { method: "POST", body: "{}" }),
  ]);
  for (const response of [ticket, page]) {
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "1");
    assert.deepEqual(await response.json(), {
      error: "xMatrix is restarting; try again",
      code: "service_restarting",
      retryable: true,
    });
  }
  assert.equal(messages.status, 500);
  const body = await messages.json();
  assert.equal(body.code, "internal_error");
  assert.equal(body.retryable, false);
  assert.equal(hits, 3, "platform and application failures are never replayed at the Worker");
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 3);
  assert.deepEqual(events[0].fingerprint, ["{{ default }}", "durable-object.unavailable", "POST /api/channels/:channelId/blocks/:blockId/yjs"]);
  assert.deepEqual(events[1].fingerprint, ["{{ default }}", "durable-object.unavailable", "GET /api/spaces/:spaceId/pages/:pageId"]);
  const lines = events.flatMap(event => sentryEventMetadata({
    context: event.extra,
    tags: Object.entries(event.tags).map(([key, value]) => ({ key, value })),
  }));
  assert.ok(lines.includes("Durable Object failure: POST /api/channels/:channelId/blocks/:blockId/yjs · retryable=false · overloaded=false"), lines.join("\n"));
  assert.ok(lines.includes("Durable Object failure: GET /api/spaces/:spaceId/pages/:pageId · retryable=false · overloaded=false"), lines.join("\n"));
  assert.doesNotMatch(JSON.stringify(events.slice(0, 2).map(event => ({ extra: event.extra, tags: event.tags }))),
    /private-|authorization|secret/u);

  // Even a pre-existing Sentry event that only carried tags.operation exposes its safe route template and rejects private paths.
  assert.deepEqual(sentryEventMetadata({ tags: [{ key: "operation", value: "GET /api/channels/:channelId/messages" }] }),
    ["Capture operation: GET /api/channels/:channelId/messages"]);
  assert.deepEqual(sentryEventMetadata({ tags: [{ key: "operation", value: "GET /" }] }),
    ["Capture operation: GET /"]);
  assert.deepEqual(sentryEventMetadata({ tags: [{ key: "operation", value: "GET /.well-known/openid-configuration" }] }),
    ["Capture operation: GET /.well-known/openid-configuration"]);
  for (const bad of [
    "GET /api/channels/12345678-1234-1234-1234-123456789abc",
    "GET https://private.example/secret?token=abc",
    "POST /api/channels/private_value",
  ]) {
    assert.deepEqual(sentryEventMetadata({ tags: [{ key: "operation", value: bad }] }), []);
  }
  for (const badExtra of [
    JSON.stringify({ operation: "GET /api/channels/:channelId", retryable: false, overloaded: false, remote: "private-flag" }),
    JSON.stringify({ operation: "GET /api/channels/12345678-1234-1234-1234-123456789abc", retryable: false, overloaded: false, remote: false }),
    JSON.stringify({ operation: "GET /api/channels/:channelId", retryable: false, overloaded: false, remote: false, body: "private" }),
  ]) {
    assert.deepEqual(sentryEventMetadata({ context: { platform_failure: badExtra } }), []);
  }
});

// HUB-FC: GET /ws/machine-daemons rejected at runtime.fetch() with Cloudflare's
// stackless `internal error; reference = …` without retryable/overloaded flags.
// A socket upgrade fetch has no side effect before upgrade, so that platform
// error must answer retryable 503 service_restarting while non-platform errors stay 500.
test("socket upgrade platform internal errors without flags answer 503 service_restarting while other errors stay 500 (HUB-FC)", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  let now = 2000, calls = 0;
  t.mock.method(Date, "now", () => now);
  const app = new Hono();
  app.onError((error, c) => requestErrorResponse(c, error));
  const platformInternal = new Error("internal error; reference = sifej7mog8kgsjgl79jj3mn3");
  platformInternal.stack = undefined;
  Object.freeze(platformInternal);
  const unexpected = new Error("unexpected socket wrapper bug");
  app.get("/ws/machine-daemons", c => routeDomainSocket(c.req.raw, "/ws/machine-daemons", {
    fetch() {
      calls++; now += 4100;
      return Promise.reject(c.req.query("kind") === "unexpected" ? unexpected : platformInternal);
    },
  }));

  const transient = await app.request("/ws/machine-daemons?owner=private-owner", {
    headers: { [RELAY_RUNTIME_CELL_HEADER]: "user-private-owner" },
  });
  assert.equal(transient.status, 503);
  assert.equal(transient.headers.get("retry-after"), "1");
  assert.deepEqual(await transient.json(), {
    error: "xMatrix is restarting; try again",
    code: "service_restarting",
    retryable: true,
  });

  const nonPlatform = await app.request("/ws/machine-daemons?kind=unexpected&owner=private-owner", {
    headers: { [RELAY_RUNTIME_CELL_HEADER]: "user-private-owner" },
  });
  assert.equal(nonPlatform.status, 500);
  const nonPlatformBody = await nonPlatform.json();
  assert.equal(nonPlatformBody.code, "internal_error");
  assert.equal(nonPlatformBody.retryable, false);

  assert.equal(calls, 2, "neither socket failure is replayed at the Worker");
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 2);
  assert.deepEqual(events[0].fingerprint, ["{{ default }}", "durable-object.unavailable", "GET /ws/machine-daemons"]);
  const transientLines = sentryEventMetadata({ context: events[0].extra });
  assert.ok(transientLines.includes("Durable Object failure: GET /ws/machine-daemons · retryable=false · overloaded=false"), transientLines.join("\n"));
  assert.ok(transientLines.includes("Runtime socket fetch: cell=owner · durationMs=4100 · remote=unavailable · reason=internal"), transientLines.join("\n"));
  assert.doesNotMatch(JSON.stringify(events.map(event => event.extra)), /private-/u);
});

// HUB-EF: Cloudflare's Durable Object storage reset error may cross a stub
// boundary without a `retryable` property; HTTP callers must still receive
// retryable 503 service_restarting rather than 500 internal_error.
test("Durable Object storage reset without flags answers retryable 503 service_restarting (HUB-EF)", async t => {
  const { envelopes, app } = appReportingFailures(t);
  const storageReset = new Error("Internal error in Durable Object storage caused object to be reset; reference = 820fpmsmij8t3ind5f2d97s6");
  app.post("/api/channels/:channelId/messages", () => {
    throw storageReset;
  });
  const response = await app.request("/api/channels/chan-ef/messages", { method: "POST", body: "{}" });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "1");
  assert.deepEqual(await response.json(), {
    error: "xMatrix is restarting; try again",
    code: "service_restarting",
    retryable: true,
  });
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].fingerprint, ["{{ default }}", "durable-object.unavailable", "POST /api/channels/:channelId/messages"]);
});
