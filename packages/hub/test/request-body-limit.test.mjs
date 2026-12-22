import assert from "node:assert/strict";
import { createECDH, generateKeyPairSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import test from "node:test";
import { setImmediate, setTimeout } from "node:timers/promises";
import { Hono } from "hono";
import { HUMAN_HEARTBEAT_PING, HUMAN_HEARTBEAT_PONG } from "@xmatrix/protocol";

import { registerDirectReadCors } from "../src/direct-read-cors.ts";
import {
  observeCellEvent,
  observeDaemonControlWait,
  observeSocketClose,
  timedScheduledStep,
} from "../src/do-wake-observation.ts";
import { requestErrorResponse, requestErrorStatus } from "../src/index-shared.ts";
import { sendFcm } from "../src/push/fcm.ts";
import { pushToPeople } from "../src/push/notify.ts";
import { RELAY_R2_UPLOAD_PREFIX } from "../src/relay-r2-upload-private-api.ts";
import { takeAllowance, TokenBucket } from "../src/request-allowance.ts";
import { MAX_REQUEST_BODY_BYTES, registerRequestBodyLimit } from "../src/request-body-limit.ts";
import { registerRequestRateLimit } from "../src/request-rate-limit.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";

const require = createRequire(import.meta.url);
const proxySource = await readFile(join(dirname(require.resolve("wrangler")), "ProxyWorker.js"), "utf8");
const { ProxyWorker } = await import(`data:text/javascript;base64,${Buffer.from(`${proxySource}\n//# sourceURL=wrangler-ProxyWorker.js`).toString("base64")}`);

test("request body limits enforce general 4 MiB, attachment exemption, and 64 KiB auth bounds", async (t) => {
  const app = new Hono();
  registerRequestBodyLimit(app);
  app.post("/api/echo", async (c) => c.json({ bytes: (await c.req.arrayBuffer()).byteLength }));
  app.post("/api/auth/oauth2/register", async (c) => c.json({ body: await c.req.raw.json() }));
  app.post("/api/auth/oauth2/token", async (c) => c.text(await c.req.raw.text()));
  app.put(`${RELAY_R2_UPLOAD_PREFIX}/:id`, async (c) => c.json({ bytes: (await c.req.arrayBuffer()).byteLength }));

  const AUTH_LIMIT = 64 * 1024;
  const over = new Uint8Array(MAX_REQUEST_BODY_BYTES + 1);
  assert.deepEqual(await (await app.request("/api/echo", { method: "POST", body: new Uint8Array(1024) })).json(), { bytes: 1024 });
  assert.equal((await app.request("/api/echo", { method: "POST", body: over })).status, 413);
  assert.equal((await app.request(`${RELAY_R2_UPLOAD_PREFIX}/intent-1`, { method: "PUT", body: over })).status, 200);

  let sent = 0;
  const chunked = new ReadableStream({ pull(ctrl) { if (sent > MAX_REQUEST_BODY_BYTES) return ctrl.close(); sent += 1024 * 1024; ctrl.enqueue(new Uint8Array(1024 * 1024)); } });
  assert.equal((await app.request("/api/echo", { method: "POST", body: chunked, duplex: "half" })).status, 413);

  const bigAuth = JSON.stringify({ redirect_uris: Array(AUTH_LIMIT / 2).fill(0) });
  assert.equal((await app.request("/api/auth/oauth2/register", { method: "POST", headers: { "content-type": "application/json" }, body: bigAuth })).status, 413);

  let cancelled = false, pulls = 0;
  const utf8Chunk = new TextEncoder().encode("界".repeat(AUTH_LIMIT / 4));
  const utf8Body = new ReadableStream({ pull(ctrl) { if (pulls === 3) return ctrl.close(); pulls += 1; ctrl.enqueue(utf8Chunk); }, cancel() { cancelled = true; } });
  assert.equal((await app.request("/api/auth/oauth2/register", { method: "POST", headers: { "content-length": "1", "content-type": "application/json" }, body: utf8Body, duplex: "half" })).status, 413);
  assert.equal(cancelled, true);

  const validJson = { client_name: "App", redirect_uris: ["https://client.example/callback"] };
  assert.deepEqual(await (await app.request("/api/auth/oauth2/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(validJson).padEnd(AUTH_LIMIT, " ") })).json(), { body: validJson });

  const [body, sibling] = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(AUTH_LIMIT + 1)); } }).tee();
  t.after(() => sibling.cancel());
  assert.equal((await app.request("/api/auth/oauth2/register", { method: "POST", body, duplex: "half" })).status, 413);

  const form = "grant_type=authorization_code&code=a%2Bb";
  assert.equal(await (await app.request("/api/auth/oauth2/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form })).text(), form);
});

test("request error status maps outages, conflicts, and DO resets to retryable 503 while preserving deterministic 500s", async (t) => {
  for (const err of [
    Object.assign(new Error("transient"), { code: "ECONNRESET" }),
    Object.assign(new Error("transient"), { code: "40001" }),
    Object.assign(new Error("transient"), { code: "57P03" }),
    new Error("Connection terminated due to connection timeout", { cause: new Error("Connection terminated unexpectedly") }),
    new Error("Client has encountered a connection error and is not queryable"),
    new Error("Client was closed and is not queryable"),
    Object.assign(new Error("x"), { code: "CONNECTION_UNUSABLE" }),
  ]) assert.equal(requestErrorStatus(err), 503);

  for (const code of ["23505", "42703"]) assert.equal(requestErrorStatus(Object.assign(new Error("defect"), { code })), 500);

  const app = new Hono();
  const failures = {
    "/terminated": new Error("Connection terminated unexpectedly"),
    "/timeout": Object.assign(new Error("statement timeout"), { code: "57014" }),
    "/defect": Object.assign(new Error('relation "secret" does not exist'), { code: "42P01" }),
    "/ser": Object.assign(new Error("serialize"), { code: "40001" }),
    "/dead": Object.assign(new Error("deadlock"), { code: "40P01" }),
    "/reset": new Error("Durable Object reset because its code was updated."),
    "/overloaded": Object.assign(new Error("overloaded"), { overloaded: true }),
  };
  for (const [p, e] of Object.entries(failures)) app.get(p, (c) => requestErrorResponse(c, e));

  t.mock.method(console, "warn", () => {});
  for (const p of ["/terminated", "/timeout"]) assert.equal((await (await app.request(p)).json()).code, "postgres_unavailable");
  assert.deepEqual(await (await app.request("/defect")).json(), { error: "Internal error", code: "internal_error", retryable: false });
  for (const p of ["/ser", "/dead"]) {
    const r = await app.request(p);
    assert.deepEqual([r.status, r.headers.get("retry-after"), (await r.json()).code], [503, "1", "transaction_conflict"]);
  }
  for (const p of ["/reset", "/overloaded"]) {
    const r = await app.request(p);
    assert.deepEqual([r.status, r.headers.get("retry-after"), (await r.json()).code], [503, "1", "service_restarting"]);
  }
});

test("request rate limit enforces credentials, IPs, Worker subrequests, TokenBucket bursts, CORS preflight bypass, and location hints", async (t) => {
  const allowances = (limit) => {
    const counts = new Map(), keys = [];
    return { keys, idFromName: (n) => n, get: (n) => ({ take: async () => (keys.push(n), counts.set(n, (counts.get(n) ?? 0) + 1), counts.get(n) <= limit ? 0 : 7) }) };
  };
  const hub = (env, withCors = false) => {
    const app = new Hono();
    if (withCors) registerDirectReadCors(app);
    registerRequestRateLimit(app);
    app.all("*", (c) => c.json({ ok: true }));
    return (path, init = {}) => app.request(`https://xmatrix-hub.xmatrix.sh${path}`, init, env);
  };

  const a2 = allowances(2);
  const enforced = hub({ RELAY_REQUEST_ALLOWANCE: a2, RATE_LIMIT_ENFORCED: "true" });
  const auth = { headers: { Authorization: "Bearer token-a" } };
  assert.deepEqual([await enforced("/api/channels", auth), await enforced("/api/channels", auth), await enforced("/api/channels", auth)].map((r) => r.status), [200, 200, 429]);
  assert.equal((await enforced("/api/channels", { headers: { Authorization: "Bearer token-b" } })).status, 200);
  assert.ok(a2.keys.every((k) => !k.includes("token-")));
  assert.equal((await hub({ RELAY_REQUEST_ALLOWANCE: allowances(0) })("/api/channels", auth)).status, 200);
  assert.equal((await hub({ RATE_LIMIT_ENFORCED: "true" })("/api/channels", auth)).status, 200);

  // IP vs own Worker subrequests.
  const ipHub = hub({ RELAY_REQUEST_ALLOWANCE: allowances(1), RATE_LIMIT_ENFORCED: "true" });
  assert.deepEqual([await ipHub("/ws/humans", { headers: { "CF-Connecting-IP": "203.0.113.7" } }), await ipHub("/ws/humans", { headers: { "CF-Connecting-IP": "203.0.113.7" } })].map((r) => r.status), [200, 429]);
  assert.equal((await ipHub("/api/channels/page", { headers: { "CF-Connecting-IP": "2a06:98c0::1", "CF-Worker": "xmatrix.sh" } })).status, 200);
  assert.equal((await ipHub("/api/channels/page", { headers: { "CF-Connecting-IP": "2a06:98c0::1", "CF-Worker": "xmatrix.sh" } })).status, 200);

  // Auth register attempt counter.
  let admitted = true;
  const asked = [];
  const authHub = hub({ DEVICE_AUTH: { idFromName: (n) => n, get: () => ({ fetch: async (_u, i) => (asked.push(JSON.parse(i.body)), Response.json({ admitted })) }) } });
  assert.equal((await authHub("/api/auth/oauth2/register", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.7" } })).status, 200);
  admitted = false;
  assert.equal((await authHub("/api/auth/oauth2/register", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.7" } })).status, 429);
  assert.ok(asked.every(({ limits }) => !limits[0].key.includes("203.0.113.7")));

  // Human port connect rate limit.
  let connCount = 0;
  const port = new PostgresHumanPort({ authenticate: async () => ({ id: "u1", email: "a@e.test" }), admitConnect: async () => ++connCount <= 1, readHistory: async () => assert.fail("no") });
  assert.equal((await port.authenticate({ token: "t" })).user.id, "u1");
  await assert.rejects(port.authenticate({ token: "t" }), (e) => e.failure?.code === "human_rate_limited");

  // TokenBucket & takeAllowance failover/overload/timeout.
  const bucket = new TokenBucket({ perMinute: 60, burst: 2 }, 0);
  assert.deepEqual([bucket.take(0), bucket.take(0), bucket.take(0), bucket.take(1_000)], [0, 0, 1, 0]);
  t.mock.method(console, "warn", () => {});
  const failNs = (err) => ({ idFromName: (n) => n, get: () => ({ take: () => Promise.reject(err) }) });
  assert.equal(await takeAllowance(failNs(new Error("down")), "credential", "k"), 0);
  assert.ok(await takeAllowance(failNs(Object.assign(new Error("over"), { overloaded: true })), "credential", "k") > 0);

  // CORS OPTIONS bypasses DO; location hint pins DO.
  const corsAllow = allowances(1);
  const corsHub = hub({ RELAY_REQUEST_ALLOWANCE: corsAllow, RATE_LIMIT_ENFORCED: "true", APP_URL: "https://xmatrix.sh" }, true);
  assert.equal((await corsHub("/api/spaces", { method: "OPTIONS", headers: { Origin: "https://xmatrix.sh", "Access-Control-Request-Method": "GET" } })).status, 204);
  assert.equal(corsAllow.keys.length, 0);

  const pinned = [];
  const locHub = hub({ RELAY_REQUEST_ALLOWANCE: { idFromName: (n) => n, get: (id, options) => ({ take: async (rc) => (pinned.push({ id, options, rc }), 0) }) }, RATE_LIMIT_ENFORCED: "true", XMATRIX_RUNTIME_LOCATION_HINT: "apac" });
  assert.equal((await locHub("/api/spaces", auth)).status, 200);
  assert.match(pinned[0].id, /^credential:[0-9a-f]{32}@apac$/u);
  assert.deepEqual(pinned[0].options, { locationHint: "apac" });
});

test("push delivery enforces secret-free diagnostics, concurrency 8, FCM grant coalescing/rotation, and abort/budget timeouts", async (t) => {
  const notification = { channelId: "c", messageId: "m", title: "Agent", body: "Ready" };
  const account = { projectId: "p", clientEmail: "b@example.test", privateKey: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }) };
  const apns = { keyP8: generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }), keyId: "ABCDE12345", teamId: "TEAM123456", topic: "sh.example.app" };
  const mkCurve = () => { const k = createECDH("prime256v1"); k.generateKeys(); return k; };
  const browser = mkCurve(), vapidKey = mkCurve();
  const b64 = (b) => b.toString("base64url");
  const vapid = { publicKey: b64(vapidKey.getPublicKey()), privateKey: b64(vapidKey.getPrivateKey()), subject: "mailto:push@example.test" };
  const devices = (platform, count = 1) => Array.from({ length: count }, (_, i) => ({
    deviceId: `d-${i}`, userId: "p", platform,
    token: platform === "webpush" ? "https://push.example.test/send" : "device-token",
    ...(platform === "webpush" ? { keys: { p256dh: b64(browser.getPublicKey()), auth: b64(Buffer.alloc(16, 7)) } } : {}),
  }));
  const deliver = (list, opts = {}) => {
    const forgotten = [];
    return { forgotten, result: pushToPeople({ config: { vapid, apns, fcm: account }, userIds: ["p"], notification, devices: { listForUsers: async () => list, forget: async (i) => void forgotten.push(...i.deviceIds) }, ...opts }) };
  };

  // Secret-free diagnostics + provider outcomes + concurrency cap 8.
  const warns = [];
  t.mock.method(console, "warn", (...a) => warns.push(a));
  let inspected = 0;
  const poison = { get message() { inspected += 1; throw new Error("no"); }, toString() { inspected += 1; throw new Error("no"); } };
  for (const [i, platform] of ["webpush", "apns", "fcm"].entries()) {
    const fm = t.mock.method(globalThis, "fetch", async () => { throw [new Error("secret"), "secret", poison][i]; });
    assert.deepEqual(await deliver(devices(platform)).result, { sent: 0, gone: 0, failed: 1 });
    fm.mock.restore();
  }
  assert.equal(inspected, 0);

  const outcomes = ["sent", "gone", "failed", "skipped"];
  const list4 = devices("apns", 4).map((d) => ({ ...d, app: "mac" }));
  const b4 = deliver(list4, { send: async (d) => outcomes[list4.indexOf(d)] });
  assert.deepEqual([await b4.result, b4.forgotten], [{ sent: 1, gone: 1, failed: 1 }, ["d-1"]]);

  const gate = Promise.withResolvers(), ready = Promise.withResolvers(), started = [];
  const b25 = deliver(devices("webpush", 25), { send: async (d) => { started.push(d.deviceId); if (started.length === 8) ready.resolve(); await gate.promise; return "sent"; } });
  await ready.promise;
  assert.equal(started.length, 8);
  gate.resolve();
  assert.deepEqual(await b25.result, { sent: 25, gone: 0, failed: 0 });

  // FCM grant coalescing, reuse, rotation, and malformed grant rejection.
  const mImp = t.mock.method(crypto.subtle, "importKey", async () => ({}));
  const mSign = t.mock.method(crypto.subtle, "sign", async () => new ArrayBuffer(256));
  let grants = 0;
  const reqFcm = async (url) => url.includes("oauth2") ? (await setTimeout(0), Response.json({ access_token: `g-${++grants}`, expires_in: 3600 })) : new Response(null, { status: 200 });
  const cfg = { ...account, clientEmail: "coal@example.test" };
  const batch = new Map();
  await Promise.all(Array.from({ length: 6 }, () => sendFcm({ config: cfg, deviceToken: "t", title: "t", body: "b", data: {}, collapseKey: "c", fetch: reqFcm, grants: batch })));
  assert.equal(grants, 1);
  await sendFcm({ config: { ...cfg, privateKey: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }) }, deviceToken: "t", title: "t", body: "b", data: {}, collapseKey: "c", fetch: reqFcm });
  assert.equal(grants, 2);
  mImp.mock.restore();
  mSign.mock.restore();

  for (const reply of [JSON.stringify({ access_token: "t", pad: "x".repeat(16_384) }), "not json"]) {
    const fm = t.mock.method(globalThis, "fetch", async () => new Response(reply, { status: 200 }));
    assert.deepEqual(await deliver(devices("fcm"), { config: { fcm: { ...account, clientEmail: `bad-${reply.length}@example.test` } } }).result, { sent: 0, gone: 0, failed: 1 });
    fm.mock.restore();
  }

  // Batch deadline stops queued sends & stalled headers abort cleanly.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const mNow = t.mock.method(Date, "now", () => now);
  const late = Promise.withResolvers(), w1 = Promise.withResolvers(), w2 = Promise.withResolvers(), startedQ = [];
  const bDead = deliver(devices("webpush", 25), { send: async (d) => { startedQ.push(d.deviceId); if (startedQ.length === 8) w1.resolve(); if (startedQ.length === 16) w2.resolve(); return late.promise; } });
  await w1.promise; now = 10_000; t.mock.timers.tick(10_000);
  await w2.promise; now = 20_000; t.mock.timers.tick(10_000);
  assert.deepEqual([await bDead.result, startedQ.length], [{ sent: 0, gone: 0, failed: 25 }, 16]);
  late.resolve("gone");
  await setImmediate();
  assert.deepEqual(bDead.forgotten, []);
  mNow.mock.restore();
  t.mock.timers.reset();
});

test("wrangler ProxyWorker error handling, heartbeat constants, and do-wake observation", async (t) => {
  // Heartbeat pair.
  assert.deepEqual(JSON.parse(HUMAN_HEARTBEAT_PING), { type: "ping", requestId: "web-heartbeat" });
  assert.deepEqual(JSON.parse(HUMAN_HEARTBEAT_PONG), { type: "pong", requestId: "web-heartbeat" });

  // DO wake observation.
  const points = [];
  const env = { RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true", RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (p) => points.push(p) }, CF_VERSION_METADATA: { id: "v1" } };
  observeSocketClose({ ...env, RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "false" }, { cell: "c", socketKind: "daemon", code: 1006, wasClean: false });
  assert.equal(points.length, 0);
  observeSocketClose(env, { cell: "cell", socketKind: "daemon", code: 1006, wasClean: false, reason: "x".repeat(200) });
  assert.equal(points[0].blobs[5].length, 64);
  t.mock.method(Math, "random", () => 0);
  observeCellEvent(env, { cell: "cell", ingress: "socket_message", durationMs: 12, inFlight: 0, sinceLastEventMs: 900 });
  assert.deepEqual(points[1].doubles, [12, 0, 0, 900, 20]);
  observeDaemonControlWait(env, { cell: "c", clientVersion: null, woken: false, durationMs: 25_000 });
  observeDaemonControlWait(env, { cell: "c", clientVersion: "", woken: true, durationMs: 3 });
  assert.deepEqual(points.slice(2).map((p) => p.blobs.slice(3)), [["no_socket", "timeout"], ["unknown", "woken"]]);
  assert.equal(await timedScheduledStep(env, "Pass", async () => 7), 7);
  await assert.rejects(timedScheduledStep(env, "Fail", async () => { throw new Error("boom"); }), /boom/u);

  // Wrangler ProxyWorker.
  Object.defineProperty(Headers.prototype, "getAll", { configurable: true, value() { return this.getSetCookie(); } });
  t.after(() => { delete Headers.prototype.getAll; });
  const makeProxy = () => {
    const errs = [];
    const proxy = new ProxyWorker({}, { PROXY_CONTROLLER_AUTH_SECRET: "s", PROXY_CONTROLLER: { fetch: async (_u, i) => (errs.push(JSON.parse(i.body)), new Response(null, { status: 204 })) } });
    proxy.proxyData = { userWorkerUrl: { protocol: "http:", hostname: "127.0.0.1", port: "12345" } };
    return { proxy, errs };
  };
  for (const method of ["POST", "GET", "HEAD"]) {
    const { proxy, errs } = makeProxy();
    const failure = new Error("reset");
    const fm = t.mock.method(globalThis, "fetch", async () => { throw failure; });
    let outcome;
    proxy.fetch(new Request("http://localhost/api/channels?limit=20", { method })).then((r) => { outcome = r; }, (e) => { outcome = e; });
    await setImmediate();
    assert.equal(outcome, failure);
    assert.equal(errs[0]?.error.message, "reset");
    assert.equal(proxy.requestRetryQueue.size, 0);
    fm.mock.restore();
  }
  const pPost = makeProxy();
  const fmPost = t.mock.method(globalThis, "fetch", async () => { pPost.proxy.proxyData.userWorkerUrl.port = "12346"; throw new Error("closed"); });
  assert.equal((await pPost.proxy.fetch(new Request("http://localhost/api/channels", { method: "POST" }))).status, 503);
  fmPost.mock.restore();

  const pGet = makeProxy();
  let first = true;
  t.mock.method(globalThis, "fetch", async () => first ? (first = false, pGet.proxy.proxyData.userWorkerUrl.port = "12346", Promise.reject(new Error("closed"))) : new Response("new"));
  const pending = pGet.proxy.fetch(new Request("http://localhost/api/channels?limit=20"));
  await setImmediate();
  assert.equal(pGet.proxy.requestRetryQueue.size, 1);
  pGet.proxy.processQueue();
  assert.equal(await (await pending).text(), "new");
});
