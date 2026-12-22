import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import {
  CLIENT_COMPATIBILITY_POLICY,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN,
} from "@xmatrix/protocol";
import { HUMAN_CLIENT_WORKING_PRESENCE } from "@xmatrix/protocol/connections/human";
import { wireRecoveryDatabase } from "../../db/test/wire-recovery.fixture.mjs";

import {
  appSignInCallback,
  appSignInRedirectUri,
  CHROME_EXTENSION_ORIGIN,
  isChromeExtensionOrigin,
  isPkceChallenge,
  pkceVerifierMatches,
} from "../src/app-sign-in.ts";
import { InvalidAuthTokenError } from "../src/auth.ts";
import { resolveAuthCookieDomain } from "../src/auth-cookie-domain.ts";
import { CliRouteError, runCliCommand } from "../src/cli-commands.ts";
import { NORN_REQUEST_COMMANDS } from "../src/cli-commands-requests.ts";
import { SETTINGS_COMMANDS, SETTINGS_GROUP } from "../src/cli-commands-settings.ts";
import {
  CLI_RELEASE_FEEDS,
  fetchCliChannelVersion,
  noticeCliReleases,
  parseCliReleaseNotice,
  readCliReleaseFeeds,
} from "../src/cli-release-notice.ts";
import { cliReleaseNoticeEvidence } from "../src/cli-release-notice-failure.ts";
import * as gate from "../src/client-compatibility-gate.ts";
import {
  clientNetworkSampleAnalytics,
  clientNetworkSampleReason,
  parseClientNetworkSample,
} from "../src/client-network-metrics.ts";
import { appOrigin, deploymentOrigin, hubAuthBaseUrl, hubAuthOrigins, hubLegacyOrigins } from "../src/deployment-origins.ts";
import { registerDirectReadCors } from "../src/direct-read-cors.ts";
import { registerCliUpdateCheckRoutes } from "../src/index-routes-cli-update-check.ts";
import { agentRunHttpRouteAllowed, authCorsOrigin, hubOrigin } from "../src/index-shared.ts";
import {
  parseAgentInstanceHibernationAttachment,
  serializeAgentInstanceHibernationAttachment,
} from "../src/runtime-transport/agent-instance-hibernation.ts";
import * as agentModule from "../src/runtime-transport/agent-instance-port.ts";
import { HUMAN_HUB_CAPABILITIES, resolveHubHandshakeIdentity } from "../src/runtime-transport/hub-handshake-metadata.ts";
import { parseHumanHibernationAttachment } from "../src/runtime-transport/human-hibernation.ts";
import * as humanModule from "../src/runtime-transport/human-port.ts";
import * as machineModule from "../src/runtime-transport/machine-daemon-port.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";
import { RELAY_RUNTIME_CLI_RELEASE_NOTICE_PATH } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { FakeSocket } from "./support/runtime-transport.mjs";

function makeMachineTransport() {
  return new machineModule.MachineDaemonRuntimeTransport({
    async authenticate(message) {
      const principal = Object.freeze({ ownerUserId: "user-1", ownerEmail: "owner@example.test", machineId: message.machineId, hostId: "host-1" });
      return {
        principal,
        connected: {
          type: "machine_daemon_connected", connectionEpoch: 1,
          daemon: { id: `daemon-${message.machineId}`, userId: "user-1", email: "owner@example.test", machineId: message.machineId, hostId: "host-1", name: "W", status: "online", capabilities: [], metadata: {}, createdAt: "2026-10-31T00:00:00.000Z", updatedAt: "2026-10-31T00:00:00.000Z", lastSeenAt: "2026-10-31T00:00:00.000Z" },
        },
      };
    },
    refresh: async () => { throw new Error("unused"); },
    execute: async () => undefined,
    connected: async () => {},
    disconnected: async () => {},
  });
}

async function connectDaemon(runtime, machineId, version, capabilities = ["machine_cli_release_v1"]) {
  const socket = new FakeSocket();
  runtime.accept(socket);
  await runtime.handleFrame(socket, JSON.stringify({
    type: "machine_daemon_connect", requestId: `c-${machineId}`, token: "tok", displayName: "W",
    machineId, hostId: "host-1", clientVersion: version, protocolVersion: 2, capabilities,
    machineMetadata: { xmatrixDaemonVersion: version },
  }));
  return socket;
}

test("CLI release notices push to behind daemons, retry feed/DO resets, isolate sessions (HUB-JB), and support update-check routes", async (t) => {
  // 1. Daemon transport filtering & targeted update check.
  const runtime = makeMachineTransport();
  const behind = await connectDaemon(runtime, "behind", "2.2.0");
  const current = await connectDaemon(runtime, "current", "2.3.0");
  const beta = await connectDaemon(runtime, "beta", "2.2.1-beta.19");
  const incapable = await connectDaemon(runtime, "incapable", "2.1.0", []);
  const checkable = await connectDaemon(runtime, "capable", "2.3.1", ["machine_cli_release_v1", "machine_cli_update_check_v1"]);
  assert.equal(await runtime.noticeCliRelease({ type: "machine_cli_release", channel: "stable", version: "2.3.0" }), 1);
  assert.equal(await runtime.noticeCliRelease({ type: "machine_cli_release", channel: "dev", version: "2.2.1-beta.20" }), 1);
  assert.deepEqual([behind, current, beta, incapable].map((s) => s.sent.filter((f) => f.type === "machine_cli_release").length), [1, 0, 1, 0]);
  assert.equal(await runtime.checkCliUpdate({ ownerUserId: "user-1", machineId: "capable", hostId: "host-1" }, "cli-update:1"), true);
  assert.equal(await runtime.checkCliUpdate({ ownerUserId: "user-1", machineId: "behind", hostId: "host-1" }, "cli-update:2"), false);
  assert.equal(checkable.sent.some((f) => f.type === "machine_cli_update_check"), true);

  // 2. Notice parsing & feed fetch validation/retry.
  assert.ok(parseCliReleaseNotice({ type: "machine_cli_release", channel: "dev", version: "2.2.1-beta.20" }));
  assert.equal(parseCliReleaseNotice({ type: "machine_cli_release", channel: "stable", version: "2.2.1-beta.20" }), undefined);
  assert.equal(await fetchCliChannelVersion("stable", async (u) => (assert.ok(Object.values(CLI_RELEASE_FEEDS).includes(u)), Response.json({ version: "2.3.0" }))), "2.3.0");

  t.mock.method(AbortSignal, "timeout", () => new AbortController().signal);
  for (const phase of ["headers", "body"]) {
    let n = 0;
    const v = await fetchCliChannelVersion("dev", async () => {
      if (++n === 1) {
        const err = new DOMException("timed out", "TimeoutError");
        if (phase === "headers") throw err;
        return new Response(new ReadableStream({ start(c) { c.error(err); } }));
      }
      return Response.json({ version: "2.3.1-beta.1" });
    });
    assert.deepEqual([v, n], ["2.3.1-beta.1", 2]);
  }
  for (const resp of [() => new Response("{bad"), () => Response.json({ version: "2.3.0" }), () => new Response("x".repeat(65537)), () => new Response("", { status: 503 })]) {
    let calls = 0;
    await assert.rejects(fetchCliChannelVersion("dev", async () => (calls += 1, resp())));
    assert.equal(calls, 1);
  }

  // 3. Pre-settled release feeds & cell reset retry (XMATRIX-HUB-D6).
  let feedReads = 0;
  const latest = await readCliReleaseFeeds(async (u) => (feedReads += 1, Response.json({ version: u.endsWith("/dev") ? "2.3.1-beta.1" : "2.3.0" })));
  assert.equal(feedReads, 2);
  assert.deepEqual(await noticeCliReleases({}, { latest, owners: async () => [] }), { told: 0 });

  let stubs = 0;
  const resetErr = () => new Error("Connection closed: this Durable Object instance is no longer active. Reconnect or retry the request.");
  assert.deepEqual(await noticeCliReleases({}, {
    latest: async (ch) => ch === "stable" ? "2.3.0" : "2.2.1-beta.20",
    owners: async (n) => n.channel === "stable" ? ["a"] : [],
    cells: () => { const first = stubs++ === 0; return [{ fetch: async (r) => (assert.equal(new URL(r.url).pathname, RELAY_RUNTIME_CLI_RELEASE_NOTICE_PATH), first ? Promise.reject(resetErr()) : Response.json({ told: 1 })) }]; },
  }), { told: 1 });
  assert.equal(stubs, 2);

  // 4. Session isolation on 53300 (XMATRIX-HUB-JB).
  const slotErr = Object.assign(new Error("slots"), { code: "53300" });
  let qCalls = 0;
  const { database, pools } = wireRecoveryDatabase("sql", [slotErr, slotErr], { shardId: "shard-0", phaseForQuery: () => (qCalls += 1, "sql"), rowsForQuery: () => [{ owner_user_id: "user-dev" }] });
  const told = [];
  const err = await noticeCliReleases({}, {
    database,
    latest: async (ch) => ch === "stable" ? "2.3.0" : "2.3.0-beta.1",
    cells: (owners) => owners.map((o) => ({ fetch: async (r) => (told.push([o, (await r.json()).channel]), Response.json({ told: 1 })) })),
  }).catch((e) => e);
  assert.ok(err instanceof AggregateError);
  assert.deepEqual([qCalls, told, cliReleaseNoticeEvidence(err).map((e) => [e.channel, e.phase]), pools.every((p) => p.ended)], [3, [["user-dev", "dev"]], [["stable", "owner_read"]], true]);

  // 5. CLI update-check routes & CLI command runner.
  const AT = "2026-10-31T14:00:00.000Z";
  const checking = { outcome: "checking", coalesced: false, daemonVersion: "2.3.1", cliUpdate: { state: "checking", at: AT }, route: { daemonId: "d:a", hostId: "h" } };
  const routeCheck = (user, decision, asked = true) => {
    const calls = [], app = new Hono();
    registerCliUpdateCheckRoutes(app, {
      authenticate: async () => user,
      decide: async (_e, i) => (calls.push(["decide", i]), decision),
      ask: async (_e, i) => (calls.push(["ask", i]), asked),
      fail: async (_e, i) => (calls.push(["fail", i]), { state: "failed", error: i.error, at: i.requestedAt }),
    });
    return { calls, post: (b) => app.request("/api/machine-daemons/cli-update-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }, {}) };
  };
  const okRoute = routeCheck({ id: "owner" }, checking);
  assert.equal((await okRoute.post({ machineId: "m:a" })).status, 200);
  assert.deepEqual(okRoute.calls.map((c) => c[0]), ["decide", "ask"]);
  assert.equal((await routeCheck({ id: "owner" }, { outcome: "offline" }).post({ machineId: "m:a" })).status, 200);
  assert.equal((await routeCheck({ id: "owner" }, { outcome: "conflict" }).post({ machineId: "m:a" })).status, 409);
  assert.equal((await (await routeCheck({ id: "owner" }, checking, false).post({ machineId: "m:a" })).json()).cliUpdate.state, "failed");
  assert.equal((await routeCheck({ id: "agent-run:r", agentRun: { runId: "r", ownerUserId: "o" } }, checking).post({ machineId: "m:a" })).status, 403);
  assert.equal((await routeCheck({ id: "owner" }, checking).post({})).status, 400);

  // CLI command parser + settings commands.
  const cmds = [
    { path: ["door", "close"], about: "Close", positionals: [{ name: "door_id", help: "id" }], options: [{ name: "version", aliases: ["expected-version"], kind: "integer", required: true, help: "v" }],
      run: async (call, { positionals, options }) => ({ stdout: JSON.stringify(await call("POST", `/api/doors/${encodeURIComponent(positionals.door_id)}`, { v: options.version })) }) },
  ];
  assert.equal(await runCliCommand(cmds, { door: "Doors" }, ["logn"], async () => ({})), null);
  assert.equal((await runCliCommand(cmds, { door: "Doors" }, ["door"], async () => ({}))).exitCode, 2);
  assert.equal((await runCliCommand(cmds, { door: "Doors" }, ["door", "--help"], async () => ({}))).exitCode, 0);
  assert.equal((await runCliCommand(cmds, { door: "Doors" }, ["door", "close", "d/1", "--expected-version", "4"], async (_m, r, b) => ({ r, b }))).stdout, '{"r":"/api/doors/d%2F1","b":{"v":4}}');
  assert.equal((await runCliCommand(cmds, { door: "Doors" }, ["door", "close", "d1", "--version", "bad"], async () => ({}))).exitCode, 2);
  assert.equal((await runCliCommand(cmds, { door: "Doors" }, ["door", "close", "d1", "--version", "1"], async () => { throw new CliRouteError(403, "Forbidden"); })).exitCode, 1);

  const stRes = await runCliCommand(SETTINGS_COMMANDS, SETTINGS_GROUP, ["settings", "status", "secret:a", "--since", "2026-11-01T10:00:00Z"], async () => ({ settled: false, settings: [{ address: "secret:a", state: "missing", satisfied: false, scope: "S", label: "L" }] }));
  assert.match(stRes.stdout, /secret:a\tmissing/u);
  assert.equal((await runCliCommand(SETTINGS_COMMANDS, SETTINGS_GROUP, ["settings", "ask", "secret:a"], async () => ({}))).exitCode, 2);
  assert.deepEqual(NORN_REQUEST_COMMANDS.map((c) => c.path), [["requests"]]);
});

test("client compatibility gates (HTTP & realtime transports), handshake metadata, and network telemetry", async (t) => {
  // 1. HTTP compatibility gate.
  const makeApp = (env = {}) => {
    const calls = [], app = new Hono();
    gate.registerClientCompatibilityGate(app);
    app.get("/api/channels", (c) => (calls.push("r"), c.json({ ok: true })));
    app.post("/api/auth/refresh", (c) => (calls.push("r"), c.json({ ok: true })));
    return { calls, req: (p, init) => app.request(`https://hub.test${p}`, init, env) };
  };
  assert.equal((await makeApp().req("/api/channels", { headers: { authorization: "Bearer t" } })).status, 426);
  assert.equal((await makeApp().req("/api/channels", { headers: { authorization: "Bearer t", "x-xmatrix-client-component": "cli", "x-xmatrix-client-version": "0.16.698", "x-xmatrix-client-protocol": "2" } })).status, 200);
  assert.equal((await makeApp({ CLIENT_COMPATIBILITY_LEGACY_ADMISSION_ENABLED: "true" }).req("/api/channels", { headers: { authorization: "Bearer t" } })).status, 200);
  assert.equal((await makeApp().req("/api/auth/refresh", { method: "POST", headers: { "x-xmatrix-client-component": "daemon", "x-xmatrix-client-version": "0.16.666", "x-xmatrix-client-protocol": "2" } })).status, 426);
  assert.equal((await makeApp().req("/api/auth/refresh", { method: "POST", headers: { authorization: "Bearer t" } })).status, 200);
  assert.equal((await makeApp().req("/api/channels", { headers: { authorization: "Bearer t", "x-xmatrix-client-component": "app", "x-xmatrix-client-version": "5.1.4", "x-xmatrix-client-protocol": "2", "x-xmatrix-client-platform": "darwin" } })).status, 426);
  assert.equal((await makeApp().req("/api/channels", { headers: { authorization: "Bearer t", "x-xmatrix-client-component": "app", "x-xmatrix-client-version": "5.0.2", "x-xmatrix-client-protocol": "2", "x-xmatrix-client-platform": "ios" } })).status, 200);
  assert.equal(gate.clientCompatibilityRequired(new Request("https://hub.test/api/auth/cli/device/start", { headers: { authorization: "Bearer t" } })), false);
  for (const ws of ["/ws/humans", "/ws/agent-instances", "/ws/machine-daemons", "/ws/relay-v2-runtime"]) {
    assert.equal(gate.clientCompatibilityRequired(new Request(`https://hub.test${ws}`, { headers: { upgrade: "websocket" } })), true);
  }

  // 2. Realtime transport gates + Human auth failure delay vs outage 1013.
  const forbid = { authenticate: async () => assert.fail("no"), focusChannel: async () => {}, resolveMachineRequest: async () => {}, refresh: async () => {}, execute: async () => {}, disconnected: async () => {} };
  for (const [Transport, frame] of [
    [humanModule.HumanRuntimeTransport, { type: "human_connect", requestId: "1", token: "t", device: { client: "desktop", version: "0.15.51", protocolVersion: 1 } }],
    [machineModule.MachineDaemonRuntimeTransport, { type: "machine_daemon_connect", requestId: "2", token: "t", displayName: "M", machineId: "m", hostId: "h", clientVersion: "0.15.52", protocolVersion: 1 }],
    [agentModule.AgentInstanceRuntimeTransport, { type: "agent_instance_connect", requestId: "3", token: "t", name: "A", runtime: { kind: "codex", clientVersion: "0.15.52", protocolVersion: 1 } }],
  ]) {
    const s = new FakeSocket(), tr = new Transport(forbid);
    tr.accept(s);
    await tr.handleFrame(s, JSON.stringify(frame));
    assert.deepEqual(s.closed, [{ code: 4003, reason: "Client upgrade required" }]);
  }
  assert.equal(machineModule.machineDaemonCompatibility("0.15.63", undefined).compatible, false);
  assert.equal(humanModule.humanMessageCompatibility({ type: "human_connect", device: { client: "desktop", version: "0.15.63" } }).compatible, false);

  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hTr = new humanModule.HumanRuntimeTransport(new PostgresHumanPort({ authenticate: async () => { throw new InvalidAuthTokenError(); }, readHistory: async () => assert.fail("no") }));
  const hSock = new FakeSocket();
  hTr.accept(hSock);
  await hTr.handleFrame(hSock, JSON.stringify({ type: "human_connect", requestId: "r", token: "bad", device: { client: "xmatrix-cli-chat", version: "0.16.800", protocolVersion: 2 } }));
  assert.equal(hSock.sent[0].failure.code, "human_auth_invalid");
  t.mock.timers.tick(30_000);
  assert.deepEqual(hSock.closed, [{ code: 4401, reason: "Sign in again" }]);
  t.mock.timers.reset();

  const outTr = new humanModule.HumanRuntimeTransport(new PostgresHumanPort({ authenticate: async () => { throw Object.assign(new Error("lost"), { code: "57P01" }); }, readHistory: async () => assert.fail("no") }));
  const outSock = new FakeSocket();
  outTr.accept(outSock);
  await outTr.handleFrame(outSock, JSON.stringify({ type: "human_connect", requestId: "r", token: "ok", device: { client: "xmatrix-cli-chat", version: "0.16.800", protocolVersion: 2 } }));
  assert.deepEqual(outSock.closed, [{ code: 1013, reason: "Try again later" }]);

  // 3. Handshake identity, platform normalization, hibernation, document route allowlist, and network telemetry.
  assert.deepEqual(resolveHubHandshakeIdentity({ XMATRIX_RELEASE_CHANNEL: "beta", XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.421" }, "xmatrix-v4.16.1-beta.344"), { hubVersion: "4.16.1-beta.421", hubReleaseChannel: "beta" });
  const pAuth = await new PostgresHumanPort({ authenticate: async () => ({ id: "u1", email: "u@e.com" }), readHistory: async () => ({ messages: [], hasMore: false }), hubIdentity: { hubVersion: "4.16.1", hubReleaseChannel: "stable" } }).authenticate({ token: "t", requestId: "r1" });
  assert.ok(pAuth.connected.hubCapabilities.includes(HUB_CAPABILITY_CHANNEL_DOCUMENT_V1) && pAuth.connected.hubCapabilities.includes(HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1));

  const normTr = new humanModule.HumanRuntimeTransport({ authenticate: async (m) => ({ user: { id: "u1", email: "u@e.com" }, connected: { type: "human_connected", requestId: m.requestId, user: { id: "u1", email: "u@e.com" }, hubCapabilities: [...HUMAN_HUB_CAPABILITIES] } }), focusChannel: async () => undefined });
  const nSock = new FakeSocket();
  normTr.accept(nSock);
  await normTr.handleFrame(nSock, JSON.stringify({ type: "human_connect", requestId: "r1", token: "t", device: { client: "web", platform: "MacIntel", version: "5.1.4-beta.1", protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion, capabilities: [HUMAN_CLIENT_WORKING_PRESENCE, HUMAN_CLIENT_WORKING_PRESENCE_CHAR_SPAN] } }));
  const restoredH = parseHumanHibernationAttachment(normTr.hibernationAttachment(nSock));
  assert.deepEqual([restoredH.session.platform, restoredH.session.releaseChannel, restoredH.session.workingPresenceCharSpan], ["macos", "beta", true]);

  const now = new Date().toISOString();
  const restoredA = parseAgentInstanceHibernationAttachment(serializeAgentInstanceHibernationAttachment({
    principal: { ownerUserId: "u1", agentId: "a1", agentName: "codex", spaceId: "s1", runId: "r1", executionKey: "e1", channelId: "c1", machineId: "m1", hostId: "" },
    run: { runId: "r1", agentId: "a1", instanceId: "i1", executionKey: "e1", channelId: "c1", machineId: "m1", hostId: "", status: "running", instanceStatus: "online" },
    connectedAt: now, lastSeenAt: now, clientVersion: "4.16.1-beta.339", clientPlatform: "linux", clientReleaseChannel: "beta", clientProtocolVersion: 1, clientCapabilities: [HUB_CAPABILITY_CHANNEL_DOCUMENT_V1],
  }));
  assert.deepEqual([restoredA.session.clientPlatform, restoredA.session.clientReleaseChannel], ["linux", "beta"]);

  const docRun = { runId: "r1", agentId: "a1", ownerUserId: "u1", spaceId: "s1", channelId: "ch-1", permissions: [] };
  assert.equal(agentRunHttpRouteAllowed(new Request("https://hub.test/api/channels/ch-1/document/patch", { method: "POST" }), docRun), true);
  assert.equal(agentRunHttpRouteAllowed(new Request("https://hub.test/api/channels/ch-1/document/transactions/undo", { method: "POST" }), docRun), true);
  assert.equal(agentRunHttpRouteAllowed(new Request("https://hub.test/api/channels/ch-1/document", { method: "DELETE" }), docRun), false);

  const sample = { clientKind: "cli", mode: "reconnect", networkState: "online", result: "success", channelId: "ch-1", latencyMs: 1250, reconnectAttempt: 3, lastServerActivityAgeMs: 75000, reason: "reconnected" };
  assert.deepEqual(clientNetworkSampleAnalytics(sample), { reason: "reconnect:online:reconnected", count: 1, durationMs: 1250, extraDoubles: [3, 75000] });
  assert.equal(clientNetworkSampleReason(sample), "reconnect:online:reconnected");
  assert.equal(parseClientNetworkSample({ ...sample, secret: "no" }), undefined);
  assert.equal(parseClientNetworkSample({ ...sample, reason: "https://hub.example?token=SECRET" }), undefined);
});

test("app origins, direct-read CORS, deployment origins, and app sign-in / PKCE / Chrome extension boundaries", async () => {
  const env = { APP_URL: "https://xmatrix.sh", APP_BETA_URL: "https://beta.xmatrix.sh", HUB_URL: "https://xmatrix-hub.xmatrix.sh", AUTH_COOKIE_DOMAIN: ".xmatrix.sh" };
  const strangers = ["https://beta.xmatrix.sh.evil.example", "https://evilbeta.xmatrix.sh", "http://beta.xmatrix.sh", "https://preview.xmatrix.sh", "null"];
  assert.equal(hubOrigin(new Request("https://auth.xmatrix.page/api/app-sign-in/token"), { HUB_URL: "https://xmatrix-hub.xmatrix.sh/" }), "https://xmatrix-hub.xmatrix.sh");
  assert.equal(authCorsOrigin(new Request("https://xmatrix-hub.xmatrix.sh/api/auth/get-session", { headers: { origin: "https://beta.xmatrix.sh" } }), env), "https://beta.xmatrix.sh");
  for (const o of strangers) assert.equal(authCorsOrigin(new Request("https://xmatrix-hub.xmatrix.sh/api/auth/get-session", { headers: { origin: o } }), env), null);
  assert.throws(() => resolveAuthCookieDomain({ ...env, APP_BETA_URL: "https://beta.xmatrix.example" }), /APP_BETA_URL must be an HTTPS origin inside/u);

  const app = new Hono();
  registerDirectReadCors(app);
  const pre = (path, method, origin = "https://xmatrix.sh") => app.request(path, { method: "OPTIONS", headers: { origin, "access-control-request-method": method } }, env);
  for (const [path, method, expected] of [
    ["/api/channels/c/history", "GET", "GET"],
    ["/api/relay-v2/private-r2/uploads/i1/scope/space%3As1", "PUT", "PUT"],
    ["/api/relay-v2/private-r2/uploads/i1/multipart/parts/1/scope/space%3As1", "PUT", "PUT"],
    ["/api/channels/c/connector-results/query", "POST", "POST"],
    ["/api/channels/c/blocks/b/yjs", "POST", "POST"],
    ["/api/channels/c/messages/m", "PATCH", "PATCH"],
    ["/api/me/codex-voice", "PUT", "GET, PUT"],
    ["/api/spaces/s/voice/codex/actions", "POST", "POST"],
    ["/api/channels/c/settings-cards/m", "GET", "GET"],
  ]) {
    const r = await pre(path, method, "https://beta.xmatrix.sh");
    assert.deepEqual([r.status, r.headers.get("access-control-allow-origin"), r.headers.get("access-control-allow-methods")], [204, "https://beta.xmatrix.sh", expected], `${method} ${path}`);
    assert.equal((await pre(path, method, strangers[0])).headers.get("access-control-allow-origin"), null);
  }
  assert.equal((await pre("/api/relay-v2/private-r2/uploads/i1/multipart/parts/0/scope/s", "PUT")).headers.get("access-control-allow-origin"), null);
  assert.equal((await pre("/api/channels/c/messages/m", "DELETE")).headers.get("access-control-allow-origin"), null);

  // Deployment origins.
  assert.equal(appOrigin({ APP_URL: "https://example.com/" }), "https://example.com");
  assert.equal(hubAuthBaseUrl({ HUB_URL: " https://hub.example.com " }), "https://hub.example.com");
  assert.deepEqual(hubLegacyOrigins({ LEGACY_HUB_URLS: " https://a.page/ , https://b.sh , https://a.page " }), ["https://a.page", "https://b.sh"]);
  assert.deepEqual(hubAuthOrigins({ HUB_URL: "https://a.page", LEGACY_HUB_URLS: "https://b.sh,https://a.page" }), ["https://a.page", "https://b.sh"]);
  assert.throws(() => deploymentOrigin("https://u@example.com", "APP_URL"), /absolute HTTP\(S\) origin/u);

  // App sign-in, Chrome extension origin, PKCE S256.
  assert.equal(isChromeExtensionOrigin(CHROME_EXTENSION_ORIGIN), true);
  assert.equal(isChromeExtensionOrigin("chrome-extension://other"), false);
  for (const ok of ["xmatrix://auth", "http://127.0.0.1:53682/callback", "http://[::1]:5000/callback"]) assert.ok(appSignInRedirectUri(ok));
  for (const bad of ["xmatrix://login", "http://localhost:53682/callback", "http://127.0.0.1:80/callback", "https://evil.example/callback"]) assert.equal(appSignInRedirectUri(bad), null);
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
  assert.deepEqual([isPkceChallenge(challenge), await pkceVerifierMatches(verifier, challenge), await pkceVerifierMatches("short", challenge)], [true, true, false]);
  assert.equal(appSignInCallback("xmatrix://auth", "state-0123456789ab", { code: "c0de", newAccount: true }), "xmatrix://auth?code=c0de&new_account=1&state=state-0123456789ab");
});
