import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { Hono } from "hono";
import { jwtVerify } from "jose";
import { validateSentryEventIdentity } from "@xmatrix/db";
import { HUB_ROUTES, hmacHex, sha256Hex } from "@xmatrix/protocol";

import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { SENTRY_ACTIONS, verifySentry } from "../src/connectors/actions/sentry.ts";
import { actionRefusal } from "../src/connectors/connector-commands.ts";
import { deliveryProven } from "../src/connectors/delivery-proof.ts";
import { connectorEvent, parseJsonObject, record } from "../src/connectors/event-format.ts";
import { ProviderRequestError } from "../src/connectors/http.ts";
import { oauthClient, refreshOAuthFields } from "../src/connectors/oauth.ts";
import { exchangeSentryInstallation, sentryInstallationClient, validateSentryInstallationCredentials } from "../src/connectors/sentry-installation.ts";
import * as spaceLanguageModule from "../src/space-language.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertSavedRotation, runRefreshedAction } from "./support/connection-credentials-fixture.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const env = { CONNECTOR_SENTRY_CLIENT_ID: "fixture-client", CONNECTOR_SENTRY_CLIENT_SECRET: "fixture-secret",
  CONNECTOR_SENTRY_APP_UUID: "11111111-2222-4333-8444-555555555555", CONNECTOR_SENTRY_APP_SLUG: "xmatrix" };
const installationId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const issue = { id: "123", shortId: "WEB-1A", title: "Payment worker failed", status: "unresolved", culprit: "worker.process", assignedTo: { email: "private-assignee" }, permalink: "https://attacker.example/private-link" };
const event = { groupID: "123", eventID: "a".repeat(32), platform: "python", user: { email: "private-user" }, contexts: { secret: "private-context" },
  entries: [{ type: "request", data: { headers: { authorization: "private-request-token" } } },
    { type: "breadcrumbs", data: { values: [{ message: "private-breadcrumb" }] } },
    { type: "exception", data: { values: [{ type: "RuntimeError", value: "Retry failed\n```\n~~~",
      stacktrace: { frames: [{ module: "payments", function: "process", filename: "payments.py", lineNo: 42, vars: { secret: "private-local" }, context: [[42, "private-source"]] }] } }] } }] };

const readBoundedRequestBody = async (req, max) => { const b = new Uint8Array(await req.arrayBuffer()); return b.length <= max ? b : undefined; };
const jsonBody = (b) => typeof b === "string" ? JSON.parse(b) : b;
const identityMod = await compileCommonJsSourceModule(new URL("../src/connectors/sentry-event-identity.ts", import.meta.url));
const { sentryEventIdentity } = identityMod((n) => ({ "@xmatrix/db": { validateSentryEventIdentity }, "./event-format": { record } })[n]);
const lifecycleMod = await compileCommonJsSourceModule(new URL("../src/connectors/sentry-app-lifecycle.ts", import.meta.url));
const drainMod = await compileCommonJsSourceModule(new URL("../src/connectors/sentry-event-drain.ts", import.meta.url));
const ingressMod = await compileCommonJsSourceModule(new URL("../src/connectors/event-ingress.ts", import.meta.url));
const routeMod = await compileCommonJsSourceModule(new URL("../src/index-routes-sentry-installation.ts", import.meta.url));
const connectMod = await compileCommonJsSourceModule(new URL("../src/connectors/sentry-install-connect.ts", import.meta.url));

async function withStub(responses, fn, opts) {
  const stub = stubFetchResponses(responses, opts);
  try { return { value: await fn(), calls: stub.calls }; }
  finally { stub.restore(); }
}

async function readIssue(responses, credentials = { authToken: "test-token", organization: "made-by-robot" }, target = "123") {
  const { value, calls } = await withStub(responses, () => SENTRY_ACTIONS.read_issue.execute({ credentials }, SENTRY_ACTIONS.read_issue.parse({ target, text: "" })));
  return { result: value, calls };
}

/* --- Sentry Actions: read_issue, list_issues, resolve, list_projects, get_dsn, create_project --- */

test("Sentry read_issue: redaction, stack framing, push/browser/scheduled/lock-wait/harness diagnostics, and bounds", async () => {
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find((p) => p.id === "sentry");
  assert.equal(manifest.actions.find((a) => a.id === "read_issue").effect, "read");
  assert.match(actionRefusal({ providerId: "sentry", actionId: "read_issue", effect: "read", mode: "deny", senderKind: "agent" }), /denied/u);
  for (const bad of ["", "0", "../WEB-1A", "https://evil/123", "ß"]) assert.equal(typeof SENTRY_ACTIONS.read_issue.parse({ target: bad, text: "" }), "string");
  assert.deepEqual(SENTRY_ACTIONS.read_issue.parse({ target: "web-1a", text: "" }), { issue: "WEB-1A" });

  // Short-ID read + OAuth origin pinning + manual self-hosted origin.
  const shortRead = await readIssue([{ body: { groupId: "123" } }, { body: issue }, { body: event }], undefined, "WEB-1A");
  assert.equal(shortRead.calls.length, 3);
  assert.match(shortRead.result.summary, /Payment worker failed[\s\S]*RuntimeError: Retry failed[\s\S]*payments\.py · line 42/u);
  assertNoSecretLeak(shortRead.result.summary, [/private-|test-token|attacker/u]);
  const oauthRead = await readIssue([{ body: issue }, { body: event }], { oauthToken: "oauth-tok", authToken: "old", organization: "made-by-robot", baseUrl: "https://attacker.example" });
  assert.ok(oauthRead.calls.every((c) => c.url.startsWith("https://sentry.io/api/0/") && c.headers.get("authorization") === "Bearer oauth-tok"));
  const selfHosted = await readIssue([{ body: issue }, { body: event }], { authToken: "m", organization: "test", baseUrl: "https://errors.example.com" });
  assert.equal(selfHosted.calls[0].url, "https://errors.example.com/api/0/organizations/test/issues/123/");
  await assert.rejects(readIssue([{ status: 302, body: {} }]), /302/u);
  await assert.rejects(readIssue([{ body: issue }, { body: { ...event, message: "x".repeat(256 * 1024) } }]), /response is too large/u);
  for (const bad of [{ id: "456" }, { shortId: "OTHER-1" }]) await assert.rejects(readIssue([{ body: { groupId: "123" } }, { body: { ...issue, ...bad } }], undefined, "WEB-1A"), /selected issue/u);

  // Conversation push conditions (WEB-Z) + mapped/generated frames (WEB-M/N) + long app caller tail (WEB-F).
  const conds = { isMobileViewport: true, mobileDockPager: true, view: "messages", composingConversation: false, mobileChannelDetailsOpen: false, agentConfigDialog: false, workspaceSearchOpen: false, selectedChannel: true, client: "ios" };
  const pushRead = await readIssue([{ body: issue }, { body: { ...event, context: { ...conds, channelId: "private-ch" } } }]);
  assert.match(pushRead.result.summary, /isMobileViewport=true[\s\S]*client=ios/u);
  assertNoSecretLeak(pushRead.result.summary, ["private-"]);

  const rawFrames = Array.from({ length: 9 }, (_, n) => ({ filename: `https://xmatrix.sh/_next/static/chunks/${n}-abc.js?private-q`, lineNo: 1, colNo: n + 10, vars: { t: "private-local" } }));
  const genRead = await readIssue([{ body: { ...issue, count: "7", firstSeen: "2026-10-18T16:18:04Z", lastSeen: "2026-10-18T16:19:07Z" } },
    { body: { ...event, entries: [{ type: "exception", data: { values: [{ type: "TypeError", value: "missing", stacktrace: { frames: [{ filename: "webpack://_N_E/webpack/bootstrap", lineNo: 21 }] }, rawStacktrace: { frames: rawFrames } }] } }] } }]);
  assert.equal((genRead.result.summary.match(/Generated frame:/gu) ?? []).length, 8);
  assertNoSecretLeak(genRead.result.summary, ["private-", "chunks/0-"]);

  const caller = { module: "src/page-editor", function: "refreshSections", filename: "./src/page-editor.tsx", lineNo: 381, vars: { t: "private-local" } };
  const longFrames = [...Array.from({ length: 12 }, (_, n) => ({ ...caller, function: `older${n}` })), caller, ...Array.from({ length: 25 }, (_, n) => ({ filename: `node_modules/react/f-${n}.js`, function: `dep${n}`, lineNo: n + 1 }))];
  const longRead = await readIssue([{ body: issue }, { body: { ...event, entries: [{ type: "exception", data: { values: [{ type: "Error", value: "Loop", stacktrace: { frames: longFrames } }] } }] } }]);
  assert.match(longRead.result.summary, /refreshSections[\s\S]*dep24/u);
  assert.equal((longRead.result.summary.match(/Frame:/gu) ?? []).length, 28);

  // Stackless provenance, browser action copy, scheduled DB failure + origin wait snapshots (HUB-9N/AY/B1), harness watch, and WEB-1M browser script redaction.
  const failure = { operation: "app.gmail-routing.finish", shardId: "shard-0", statement: "transaction", phase: "begin", queryName: "database_phase_begin_v1", code: "CONNECTION_TERMINATED", durationMs: 5000, driverReason: "hyperdrive_egress_severed",
    session: { wallMs: 5012, queueMs: 0, checkoutMs: 12, beginMs: 5000, sqlMs: 0, sqlMaxMs: 0, commitMs: 0, roundTrips: 1, queries: 0 },
    lockWait: { status: "sampled", waiter: { state: "active", wait: "Lock", owner: "execution-report", ageMs: 500, queryName: "content_ref_intent_lock_v1", queryAgeMs: 200, stateAgeMs: 100 },
      blockers: [{ state: "idle in transaction", wait: "Client", owner: "op:page.edit", ageMs: 5500, queryName: "content_ref_intent_lock_v1", queryAgeMs: 4200, stateAgeMs: 4100 }] } };
  const diagRead = await readIssue([{ body: issue }, { body: { ...event, dateCreated: "2026-10-09T09:59:39.498000Z", release: { version: "xmatrix-v1.0.149" },
    sdk: { name: "sentry.javascript.browser", version: "11.4.0" },
    tags: [{ key: "component", value: "web" }, { key: "environment", value: "production" }, { key: "operation", value: "scheduled: Gmail notification recovery and renewal" }],
    context: { database_failure_attempts: JSON.stringify([failure]), harness_release_watch_failure: JSON.stringify({ phase: "runtime_fetch", durationMs: 123, responseStatus: 0, retryable: true, overloaded: false }),
      script: "https://beta.xmatrix.page/app/secret-space/channels/secret-chan", resourceTag: "SCRIPT", buildCheck: "http_error", buildCheckStatus: 503, arbitrarySecret: "PRIVATE_SENTINEL" } } }]);
  assert.match(diagRead.result.summary, /Scheduled task: Gmail notification recovery and renewal[\s\S]*Browser script: https:\/\/beta\.xmatrix\.page\/app\/\*\/channels\/\*[\s\S]*Harness release watch failure: runtime_fetch[\s\S]*Database driver reason 1: hyperdrive_egress_severed[\s\S]*Database lock wait 1: sampled/u);
  assertNoSecretLeak(diagRead.result.summary, ["PRIVATE_SENTINEL", "secret-space", "secret-chan"]);

  // Browser copy allowlist
  const bOk = await readIssue([{ body: issue }, { body: { ...event, tags: [{ key: "operation", value: "browser: Couldn't sign you in" }] } }]);
  assert.match(bOk.result.summary, /Browser action: Couldn't sign you in/u);
  const bBad = await readIssue([{ body: issue }, { body: { ...event, tags: [{ key: "operation", value: "browser: Couldn't connect private-account" }] } }]);
  assertNoSecretLeak(bBad.result.summary, ["Browser action:", "private-account"]);
});

test("Sentry list_issues, resolve, list_projects, get_dsn, and create_project", async () => {
  const creds = { authToken: "test-token", organization: "made-by-robot" };
  const row = (n) => ({ id: String(n), shortId: `HUB-${n}`, title: `Failure ${n}`, level: "error", status: "unresolved", count: "10", userCount: 3, firstSeen: "2026-10-19T13:20:00Z", lastSeen: "2026-10-19T13:50:00Z", culprit: "private-culprit" });
  const listed = await withStub([{ body: [row(1)] }], () => SENTRY_ACTIONS.list_issues.execute({ credentials: creds }, SENTRY_ACTIONS.list_issues.parse({ target: "xmatrix-hub", text: "firstRelease:v1" })));
  assert.match(listed.value.summary, /HUB-1: Failure 1 · error · unresolved · 10 events · 3 users/u);
  assertNoSecretLeak(listed.value.summary, ["private-culprit"]);
  await assert.rejects(withStub([{ body: [{ shortId: "../x", title: "Bad" }] }], () => SENTRY_ACTIONS.list_issues.execute({ credentials: creds }, { project: "*", search: "x" })), /unreadable issue/u);

  const resolved = await withStub([{ body: { groupId: "123" } }, { body: {} }], () => SENTRY_ACTIONS.resolve.execute({ credentials: { oauthToken: "otok", organization: "test", baseUrl: "https://evil" } }, { issue: "WEB-1A" }));
  assert.equal(resolved.calls[1].url, "https://sentry.io/api/0/organizations/test/issues/123/");
  await assert.rejects(withStub([{ body: { groupId: "../456" } }], () => SENTRY_ACTIONS.resolve.execute({ credentials: creds }, { issue: "WEB-1A" })), /selected issue id/u);

  const projs = await withStub([{ body: [{ slug: "billing-api", name: "Billing API", platform: "rust" }] }], () => SENTRY_ACTIONS.list_projects.execute({ credentials: creds }, {}));
  assert.match(projs.value.summary, /billing-api · Billing API · rust/u);
  const publicDsn = "https://0123456789abcdef0123456789abcdef@o12345.ingest.us.sentry.io/9876543";
  const secretDsn = "https://0123456789abcdef0123456789abcdef:supersecret@o12345.ingest.us.sentry.io/9876543";
  const dsn = await withStub([{ body: [{ label: "Default", isActive: true, dsn: { public: publicDsn, secret: secretDsn } }] }], () => SENTRY_ACTIONS.get_dsn.execute({ credentials: creds }, { project: "billing-api" }));
  assert.ok(dsn.value.summary.includes(publicDsn));
  assertNoSecretLeak(dsn.value.summary, ["supersecret"]);

  const created = await withStub([{ body: [{ slug: "made-by-robot" }] }, { body: { slug: "billing-api", name: "Billing API", platform: "rust" } }, { body: [{ label: "Default", isActive: true, dsn: { public: publicDsn } }] }],
    () => SENTRY_ACTIONS.create_project.execute({ credentials: creds }, SENTRY_ACTIONS.create_project.parse({ target: "billing-api", text: 'platform=rust name="Billing API"' })), { decodeBody: jsonBody });
  assert.match(created.value.summary, /Created Sentry project `billing-api`/u);
  await assert.rejects(withStub([{ body: [{ slug: "core" }, { slug: "growth" }] }], () => SENTRY_ACTIONS.create_project.execute({ credentials: creds }, { project: "billing-api" })), /available: core, growth/u);
  await assert.rejects(withStub([{ status: 409, body: {} }], () => SENTRY_ACTIONS.create_project.execute({ credentials: creds }, { project: "billing-api", team: "core" })), /@sentry:get_dsn:billing-api/u);
  await assert.rejects(SENTRY_ACTIONS.create_project.execute({ credentials: { oauthToken: "t", oauthRefreshToken: "r", oauthExpiresAt: String(Date.now() + 3600_000), oauthClientId: "c", oauthAppUuid: env.CONNECTOR_SENTRY_APP_UUID, oauthAppSlug: "xmatrix", oauthInstallationId: installationId, oauthOrganization: "made-by-robot", oauthOrganizationId: "123", oauthScopes: "event:read event:write org:read project:read" } }, { project: "billing-api" }), /project:write.*team:read/iu);
});

/* --- Sentry Installation OAuth, JWT Rotation, Lifecycle, Routes & Durable Event Drain --- */

test("Sentry installation exchange, scope sets, CAS JWT rotation, and 401 recovery", async () => {
  const now = Date.parse("2026-10-04T00:00:00Z");
  const client = sentryInstallationClient(env);
  const selected = { code: "one-use-code", installationId, organization: "made-by-robot" };
  const inst = { uuid: installationId, app: { uuid: client.appUuid, slug: client.appSlug }, organization: { id: 123, slug: selected.organization }, status: "pending" };
  const installed = { ...inst, status: "installed" };
  const grant = { token: "fixture-access", refreshToken: "fixture-refresh", expiresAt: "2026-10-04T08:00:00Z", scopes: ["org:read", "project:read", "event:write", "event:read"] };
  const saved = { oauthToken: grant.token, oauthRefreshToken: grant.refreshToken, oauthExpiresAt: String(now + 8 * 3_600_000), oauthClientId: client.clientId, oauthAppUuid: client.appUuid,
    oauthAppSlug: client.appSlug, oauthInstallationId: installationId, oauthOrganization: selected.organization, oauthOrganizationId: "123", oauthScopes: "event:read event:write org:read project:read" };

  assert.equal(oauthClient(env, "sentry"), undefined);
  assert.ok(oauthClient({ CONNECTOR_SENTRY_CLIENT_ID: client.clientId, CONNECTOR_SENTRY_CLIENT_SECRET: client.clientSecret }, "sentry"));
  for (const [scopes, expected] of [
    [["event:read", "event:write", "org:read", "project:read"], "event:read event:write org:read project:read"],
    [["team:read", "project:write", "project:read", "org:read", "event:write", "event:read"], "event:read event:write org:read project:read project:write team:read"],
  ]) {
    const ex = await withStub([{ body: { ...grant, scopes } }, { body: installed }], () => exchangeSentryInstallation(client, selected, now), { decodeBody: jsonBody });
    assert.equal(ex.value.oauthScopes, expected);
  }
  const pendingEx = await withStub([{ body: grant }, { body: inst }, { body: installed }], () => exchangeSentryInstallation(client, selected, now), { decodeBody: jsonBody });
  assert.deepEqual(pendingEx.calls.map((c) => c.method), ["POST", "GET", "PUT"]);
  for (const bad of [{ uuid: "ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee" }, { status: "pending_deletion" }]) {
    await withStub([{ body: grant }, { body: { ...inst, ...bad } }], () => assert.rejects(exchangeSentryInstallation(client, selected, now), /scoped installation/u));
  }
  await withStub([{ body: installed }], () => verifySentry(saved));
  await assert.rejects(refreshOAuthFields(env, "sentry", { oauthToken: "legacy", oauthRefreshToken: "r", oauthExpiresAt: "1" }, now), /user OAuth is unavailable/u);

  const rotated = { ...grant, token: "rotated-access", refreshToken: "rotated-refresh", expiresAt: new Date(Date.now() + 8 * 3_600_000).toISOString() };
  const rotRun = await runRefreshedAction({ env, providerId: "sentry", credentials: { ...saved, oauthExpiresAt: "1" }, decodeBody: jsonBody,
    responses: [{ body: rotated }, { body: installed }, { body: {} }], action: (cur) => SENTRY_ACTIONS.resolve.execute({ credentials: cur }, { issue: "456" }) });
  assertSavedRotation(rotRun, "rotated-access", "rotated-refresh", ["fetch", "persist", "fetch", "fetch"]);
  const { payload } = await jwtVerify(rotRun.calls[0].headers.get("authorization").split(" ")[1], new TextEncoder().encode(client.clientSecret), { algorithms: ["HS256"], issuer: client.clientId, subject: client.clientId });
  assert.ok(payload.exp - payload.iat <= 60);

  // Mid-lifetime 401 triggers single recovery rotation before action.
  const recRun = await runRefreshedAction({ env, providerId: "sentry", credentials: { ...saved, oauthExpiresAt: String(Date.now() + 8 * 3_600_000) }, decodeBody: jsonBody,
    responses: [{ status: 401, body: {} }, { body: rotated }, { body: installed }, { body: {} }], action: (cur) => SENTRY_ACTIONS.resolve.execute({ credentials: cur }, { issue: "456" }) });
  assertSavedRotation(recRun, "rotated-access", "rotated-refresh", ["fetch", "fetch", "persist", "fetch", "fetch"]);
});

test("Sentry lifecycle webhooks, Human-only install routes, and durable event drain (HUB-8Z / HUB-JK)", async () => {
  // Lifecycle deletion & install route guards
  const retired = [];
  const lcImports = { "../request-body": { readBoundedRequestBody }, "./sentry-installation": { sentryInstallationClient }, "@xmatrix/protocol": { sha256Hex },
    "./sentry-event-identity": { sentryEventIdentity: () => undefined }, "./sentry-event-drain": { drainSentryEvents: async () => {} },
    "./delivery-proof": { deliveryProven }, "./event-format": { parseJsonObject },
    "./credentials": { connectorCredentialRepository: () => ({ retireSentryInstallation: async (i) => { retired.push(i); return 1; } }) } };
  const { handleSentryInstallationDelivery } = lifecycleMod((n) => lcImports[n]);
  const delBody = { action: "deleted", installation: { uuid: installationId }, actor: { email: "private-profile" }, data: { installation: { uuid: installationId, app: { uuid: env.CONNECTOR_SENTRY_APP_UUID, slug: "xmatrix" } } } };
  const postHook = async (body, valid = true) => {
    const raw = typeof body === "string" ? body : JSON.stringify(body);
    return handleSentryInstallationDelivery(env, new Request("https://hub.test/api/connectors/sentry/events", { method: "POST", body: raw, headers: { "sentry-hook-signature": valid ? await hmacHex("SHA-256", env.CONNECTOR_SENTRY_CLIENT_SECRET, raw) : "bad" } }));
  };
  assert.equal((await postHook(delBody, false)).status, 401);
  assert.equal((await postHook(delBody, true)).status, 204);
  assert.equal(retired.length, 1);
  assert.equal((await postHook({ ...delBody, action: "updated" })).status, 400);
  assert.equal((await postHook("x".repeat(256 * 1024 + 1))).status, 413);

  let agent = true, routeFail;
  const app = new Hono();
  routeMod((n) => ({ "@xmatrix/protocol": { HUB_ROUTES }, "./connectors/http": { ProviderRequestError },
    "./index-shared": { readBoundedRequestBody, requireAuth: async () => ({ agentRun: agent }), requireHumanAuth: () => ({ id: "admin" }), requestErrorStatus: (e) => e.status ?? 500 },
    "./connectors/sentry-install-connect": { completeSentryInstallation: async () => { if (routeFail) throw routeFail; return { ok: true }; } } })[n]).registerSentryInstallationRoutes(app);
  const installUrl = HUB_ROUTES.space_app_connection_sentry_install("space-a");
  const validInstall = { code: "private-code", installationId, organization: "made-by-robot", confirmed: true };
  assert.equal((await app.request(installUrl, { method: "POST", body: JSON.stringify(validInstall) }, env)).status, 403);
  agent = false;
  assert.equal((await app.request(installUrl, { method: "POST", body: JSON.stringify({ ...validInstall, confirmed: false }) }, env)).status, 400);
  const okInstall = await app.request(installUrl, { method: "POST", body: JSON.stringify(validInstall) }, env);
  assert.equal(okInstall.headers.get("cache-control"), "private, no-store");
  routeFail = new ProviderRequestError(502, "private-provider");
  const errInstall = await app.request(installUrl, { method: "POST", body: JSON.stringify(validInstall) }, env);
  assert.equal(errInstall.status, 502);
  assertNoSecretLeak(await errInstall.text(), ["private-"]);

  // Complete installation ordering
  const order = [];
  const proof = { attemptId: crypto.randomUUID(), connectionVersion: 2, credentialVersion: 3, connectionGeneration: 4 };
  const connectDeps = {
    "./credentials": { connectorCredentialRepository: () => ({ readGenerated: async () => { order.push("authorize"); }, beginSentryInstallation: async () => { order.push("begin"); return proof; }, put: async () => { order.push("put"); } }), INGRESS_KEY_FIELD: "ingressKey", mintConnectorSecret: () => "ing" },
    "./sentry-installation": { sentryInstallationClient, exchangeSentryInstallation: async () => { order.push("exchange"); return { oauthToken: "g" }; } },
    "../app-connectors": { getAppConnectorProvider: () => ({ credentials: [{ id: "oauthToken" }] }) },
    "../apps": { upsertAppConnection: async () => { order.push("prepare"); return {}; } }, "./http": { ProviderRequestError },
  };
  await connectMod((n) => connectDeps[n]).completeSentryInstallation(env, { spaceId: "s", userId: "admin", code: "c", installationId, organization: "made-by-robot", confirmed: true });
  assert.deepEqual(order, ["authorize", "prepare", "begin", "exchange", "put"]);

  // Durable event identity & drain behavior
  const baseEvt = { action: "created", installation: { uuid: installationId }, data: { issue: { id: "42", project: { id: "7", slug: "test-project" }, title: "PRIVATE" } } };
  assert.deepEqual(sentryEventIdentity(baseEvt), { kind: "issue", action: "created", objectId: "42", projectId: "7", projectSlug: "test-project" });
  assert.equal(sentryEventIdentity({ ...baseEvt, action: "unknown" }), undefined);

  const { ConnectorChannelDeliveryError, deliverEvent } = ingressMod((n) => ({ "../app-connectors": {}, "../index-shared": {}, "../outside-events": {}, "../product-message-append": {}, "./credentials": {}, "@xmatrix/protocol": {}, "./oauth": {}, "./event-format": {}, "../space-language": spaceLanguageModule })[n]);
  const makeDrain = () => {
    const job = { appClientId: env.CONNECTOR_SENTRY_CLIENT_ID, appUuid: env.CONNECTOR_SENTRY_APP_UUID, installationId, deliveryDigest: "f".repeat(64), connectionId: "space:sentry", spaceId: "space", grantGeneration: crypto.randomUUID(), leaseId: crypto.randomUUID(), identity: sentryEventIdentity(baseEvt) };
    const fields = { oauthToken: "a", oauthRefreshToken: "r", oauthExpiresAt: String(Date.now() + 28_800_000), oauthScopes: "event:read event:write org:read project:read", oauthClientId: job.appClientId, oauthAppUuid: job.appUuid, oauthAppSlug: "xmatrix", oauthInstallationId: installationId, oauthOrganization: "company", oauthOrganizationId: "9" };
    const calls = { appended: [], automation: [], finish: [], refreshes: 0 };
    const state = { current: true, version: 2, resolvedVersion: 2, wrongProject: false, appendResponse: null, failProvider: false };
    const deps = {
      receipts: () => ({ claim: async () => state.jobs ?? [job], current: async () => state.current ? { credentialVersion: state.version } : null, finish: async (i) => calls.finish.push(i) }),
      credentials: () => ({ resolve: async () => ({ connectionId: job.connectionId, status: "configured", version: state.resolvedVersion, values: fields }) }),
      refresh: async () => { calls.refreshes++; return fields; }, verify: async () => {},
      request: async () => { if (state.failProvider) throw new ProviderRequestError(429, "PRIVATE"); return { id: state.wrongProject ? "8" : "7", slug: "test-project", organization: { id: "9", slug: "company" } }; },
      apps: () => ({ connectorEventRoutes: async (i) => i.sourceRef.endsWith("*") ? [] : [{ channelId: "ch", authorityRootUserId: "owner", features: ["issue.created"] }] }),
      append: async (_e, ch, cmd) => { calls.appended.push({ ch, cmd }); return state.appendResponse ? state.appendResponse() : new Response(null, { status: 200 }); },
      events: async (_e, i) => { calls.automation.push(i); return 0; },
    };
    const { drainSentryEvents } = drainMod((n) => ({ "@xmatrix/protocol": { sha256Hex }, "../outside-events": {}, "../product-message-append": {}, "./credentials": {}, "./connection-credentials": {}, "./event-format": { connectorEvent, record }, "./event-ingress": { ConnectorChannelDeliveryError, deliverEvent }, "./http": { ProviderRequestError }, "./sentry-installation": { sentryInstallationClient, validateSentryInstallationCredentials } })[n]);
    return { calls, state, job, run: () => drainSentryEvents(env, deps) };
  };

  const okDrain = makeDrain();
  okDrain.state.jobs = ["a", "b"].map((d) => ({ ...okDrain.job, deliveryDigest: d.repeat(64) }));
  await okDrain.run();
  assert.deepEqual([okDrain.calls.refreshes, okDrain.calls.finish.map((f) => f.outcome)], [1, ["done", "done"]]);

  const badProj = makeDrain(); badProj.state.wrongProject = true; await badProj.run();
  assert.deepEqual([badProj.calls.appended.length, badProj.calls.finish[0].outcome], [0, "obsolete"]);

  // HUB-JK / 8Z: 503 postgres_message_authority_unavailable warns cleanly without leaking private DB errors.
  const errs = [], warns = [];
  const mErr = mock.method(console, "error", (...a) => errs.push(a));
  const mWarn = mock.method(console, "warn", (...a) => warns.push(a));
  try {
    const dbDown = makeDrain();
    dbDown.state.appendResponse = () => Response.json({ error: "PRIVATE_DB", code: "postgres_message_authority_unavailable", retryable: true }, { status: 503 });
    await dbDown.run();
    assert.equal(errs.length, 0);
    assert.deepEqual(warns.at(-1), ["Sentry event attempt failed", { stage: "channel", errorClass: "ConnectorChannelDeliveryError:postgres_message_authority_unavailable", channelStatus: 503 }]);
    assertNoSecretLeak(warns, ["PRIVATE_DB"]);
  } finally { mErr.mock.restore(); mWarn.mock.restore(); }
});
