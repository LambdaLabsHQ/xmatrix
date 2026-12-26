import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import {
  APP_CONNECTOR_PROVIDER_MANIFESTS,
  CONNECTOR_RECEIPT_FIXES_KEY,
  HUB_ROUTES,
  PRIVATE_CONNECTOR_RESULT,
  appResultRetentionNotice as __proto_appResultRetentionNotice,
  connectorActionPolicy,
  connectorPermission,
  connectorReceiptBody,
  connectorReceiptFixesOf,
  connectorReceiptMessageId,
  isXDurableAction,
  plainRecord,
  sha256Hex,
  utf8ByteLength,
} from "@xmatrix/protocol";
const protocol = {
  APP_CONNECTOR_PROVIDER_MANIFESTS,
  CONNECTOR_RECEIPT_FIXES_KEY,
  HUB_ROUTES,
  PRIVATE_CONNECTOR_RESULT,
  appResultRetentionNotice: __proto_appResultRetentionNotice,
  connectorActionPolicy,
  connectorPermission,
  connectorReceiptBody,
  connectorReceiptFixesOf,
  connectorReceiptMessageId,
  isXDurableAction,
  plainRecord,
  sha256Hex,
  utf8ByteLength,
};
import { appResultRetentionNotice, COMMAND_RESULT_ANNOTATION_NAMESPACE } from "@xmatrix/protocol";
import { ControlError } from "@xmatrix/db";
import { AppControlError, appRequestFields } from "../../db/src/app-control-shared.ts";
import * as connectors from "../src/app-connectors.ts";
import { runCliCommand } from "../src/cli-commands.ts";
import { CONNECTOR_CALL_COMMAND } from "../src/cli-commands-call.ts";
import { connectorActionCatalog } from "../src/connectors/action-catalog.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { GMAIL_ACTIONS } from "../src/connectors/actions/gmail.ts";
import * as googlePlayAnalytics from "../src/connectors/actions/google-play-analytics.ts";
import { SENTRY_ACTIONS } from "../src/connectors/actions/sentry.ts";
import * as credentialsMod from "../src/connectors/credentials.ts";
import { commandMailAttachments } from "../src/connectors/gmail-attachments.ts";
import { ConnectorRemedy, ProviderRequestError, providerTimeout } from "../src/connectors/http.ts";
import { providerEgress } from "../src/connectors/provider-egress.ts";
import { connectorForCommand } from "../src/connectors/registry.ts";
import { armDueRetainedAppResultSpaces, expireRetainedAppResults, RETAINED_APP_RESULTS } from "../src/connectors/result-retention.ts";
import * as subscriptionParse from "../src/connectors/subscription-parse.ts";
import { usageOf } from "../src/connectors/usage.ts";
import { transientError } from "../src/error-contract.ts";
import * as shared from "../src/index-shared.ts";
import { AuthFailure, PermissionFailure } from "../src/index-shared.ts";
import { postgresMessagePatchSystemAnnotation } from "../src/postgres-message-authority.ts";
import { privateResponse } from "../src/private-response.ts";
import { readBoundedRequestBody } from "../src/request-body.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { compileCommonJsSourceModule, loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { connectionCredentialsDouble } from "./support/connection-credentials-double.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { stubFetchResponses, withProviderResponses as fetched } from "./support/fetch-responses.mjs";

const loadCallRoute = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-call.ts", import.meta.url));
const loadExecutor = await compileCommonJsSourceModule(new URL("../src/connectors/connector-commands.ts", import.meta.url));
const loadSupport = await compileCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url));
const loadConnectorRoutes = await compileCommonJsSourceModule(new URL("../src/index-routes-connectors.ts", import.meta.url));
const loadCredPolicy = await compileCommonJsSourceModule(new URL("../src/connectors/credential-policy.ts", import.meta.url));

const id = "18f2a9c0d1e2b3a4";
const privateText = "private mail code 654321 https://example.test/verify?token=fixture-private";
const gmail = text => ({ body: { status: 200, data: { payload: { mimeType: "text/plain", body: { data: Buffer.from(text).toString("base64url") } } } } });

function callFixture({ mode = null, failAtAuthorization, authorizationError, otherMailbox = false, noMailbox = false, changeConnection = false, retry,
  receiptRefusal, appendError, appendResponse, inferredWorkBlockId, providerId = "gmail", stored } = {}) {
  const checks = [], reports = [], refused = [], policies = [], appends = [], recorded = [], persisted = [], privateRecords = [];
  let scopes = 0;
  const run = { runId: "run-alpha", instanceId: "instance-alpha", agentId: "agent-alpha", channelId: "channel-alpha", ownerUserId: "member", spaceId: "space", executionKey: "execution-alpha" };
  const credentials = stored ?? { composioApiKey: "fixture-key", ...(noMailbox ? {} : { mailboxes: JSON.stringify([{ account: "ca_fixture", address: "me@example.com", owner: otherMailbox ? "user:other" : "user:member" }]) }) };
  const append = async (_e, ch, cmd) => {
    assert.equal(ch, run.channelId); appends.push(cmd);
    if (appendError && appends.length === 1) throw appendError;
    return appendResponse ? appendResponse(appends.length, cmd) : Response.json({});
  };
  const recordResult = async (_e, inp) => {
    assert.equal(inp.channelId, run.channelId);
    if (receiptRefusal) {
      const resp = receiptRefusal();
      const body = await resp.json().catch(() => ({}));
      throw new ControlError(body.code ?? "message_authority_unavailable", resp.status, body.error ?? "Receipt refused", Boolean(body.retryable));
    }
    recorded.push(inp);
  };
  const support = loadSupport(name => ({
    "@xmatrix/protocol": protocol, "../command-result": { recordCommandResult: recordResult },
    "../apps": {
      appCommand: async (_e, kind, input) => { persisted.push({ kind, input }); },
      usableAppConnections: async (_e, inp) => { assert.equal(inp.channelId, run.channelId); return [{ providerId, status: "configured", id: changeConnection && ++scopes >= 3 ? "replaced" : "connection" }]; },
    },
    "../space-reads": { getChannel: async () => ({ channel: { spaceId: "space" } }) },
    "@xmatrix/db": { ControlError }, "../product-message-append": { dispatchProductMessageAppend: append },
    "./agent-caller": { callingAgentOf: async () => ({ name: "claude", harness: "claude" }) },
  })[name]);
  const executor = loadExecutor(name => ({
    "@xmatrix/protocol": protocol, "./action-catalog": { connectorActionCatalog },
    "./agent-caller": { agentRegistrationOf: async () => ({ ownerUserId: "member", machineId: "machine", harness: "codex" }) },
    "../app-connectors": { getAppConnectorProvider: pid => protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === pid) },
    "./command-support": support, "./credentials": { connectorPermissionRepository: () => ({ mode: async inp => { policies.push(inp); return mode; } }) },
    "./connection-credentials": connectionCredentialsDouble(async () => credentials),
    "./gmail-attachments": { commandMailAttachments }, "./provider-egress": { providerEgress },
    "./http": { ConnectorRemedy, ProviderRequestError, providerTimeout }, "../usage-cost-metering": metering,
  })[name] ?? {});
  const app = new Hono();
  loadCallRoute(name => ({
    "@xmatrix/protocol": protocol, "@xmatrix/db": { ControlError }, "./private-response": { privateResponse },
    "./apps": { appExecutionRetry: async (_e, inp) => { assert.deepEqual(inp, { spaceId: "space", executionId: "execution-1", actorUserId: "member" }); return retry; } },
    "./index-shared": {
      AuthFailure, PermissionFailure, readBoundedRequestBody, requireHumanAuth: u => u, transientError,
      requireAuth: async req => (req.headers.get("authorization") === "Bearer human" ? { id: "member" } : { id: "member", agentRun: run }),
      requestErrorResponse: (c, err) => { reports.push(err.message); refused.push(err); return c.json({ error: err.message }, 403); },
    },
    "./agent-run-channel-delegation": {
      requireAgentRunChannelDelegation: async (_e, caller, channels) => {
        assert.equal(caller, run); assert.deepEqual(channels, []); checks.push(caller.runId);
        if (checks.length === failAtAuthorization) throw authorizationError ?? new PermissionFailure("Run access revoked");
      },
    },
    "./connectors/action-parse": { parseActionCommand }, "./connectors/action-catalog": { connectorActionCatalog },
    "./connectors/registry": { connectorForCommand }, "./connectors/connector-commands": executor,
    "./connectors/http": { ConnectorRemedy, ProviderRequestError }, "./connectors/command-support": support,
    "./connectors/private-result-content": { writeConnectorPrivateResult: async (_e, rec) => { privateRecords.push(rec); } },
    "./product-message-append": { dispatchProductMessageAppend: append },
    "./channel-messages": { inferAgentRunWorkBlockId: async () => inferredWorkBlockId },
    "./app-connectors": { getAppConnectorProvider: pid => protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === pid) },
  })[name]).registerConnectorCallRoutes(app);
  return {
    checks, reports, refused, policies, appends, recorded, persisted, privateRecords,
    retry: () => app.request("/api/spaces/space/app-executions/execution-1/retry", { method: "POST", headers: { authorization: "Bearer human" } }, {}),
    request: (body, tok = "agent") => app.request(protocol.HUB_ROUTES.connector_call, {
      method: "POST", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify({ resultVisibility: "private", ...body }),
    }, {}),
  };
}

test("connector CLI call flags, public vs private masking, retry, ownership, revocation, and work-block anchoring", async () => {
  // CLI flags
  const cliCalls = [];
  const call = async (...args) => { cliCalls.push(args); return { summary: privateText }; };
  const privOut = await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", `@gmail:read:${id}`, "--private", "--json"], call);
  assert.deepEqual([cliCalls[0], JSON.parse(privOut.stdout).summary], [["POST", protocol.HUB_ROUTES.connector_call, { command: `@gmail:read:${id}`, resultVisibility: "private" }], privateText]);
  assert.match((await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", "--help"], call)).stdout, /calling Agent and its Human owner/);
  assert.equal((await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", `@gmail:read:${id}`, "--private", "--public"], call)).exitCode, 2);
  for (const flags of [[], ["--public"]]) {
    const c = [];
    await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", `@gmail:read:${id}`, ...flags], async (...a) => { c.push(a); return { summary: "ok" }; });
    assert.deepEqual(c[0][2], { command: `@gmail:read:${id}`, resultVisibility: "public" });
  }

  // Public vs private call recording & masking
  for (const visibility of ["public", "private"]) {
    const f = callFixture();
    const { result } = await fetched([gmail(privateText)], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: visibility }));
    assert.equal(result.status, 200);
    assert.match((await result.json()).summary, /654321.*fixture-private/);
    assert.deepEqual([f.checks.length, result.headers.get("cache-control"), f.appends.length, f.recorded.length, f.privateRecords.length],
      [4, "private, no-store", 1, 1, visibility === "private" ? 1 : 0]);
    const receipt = f.recorded[0].entry.connectorReceipt;
    if (visibility === "private") {
      assert.deepEqual([f.privateRecords[0].ownerUserId, receipt.privateOwnerUserId], ["member", "member"]);
      assertNoSecretLeak([receipt.body, f.persisted], [/654321/, /fixture-private/]);
      assert.match(receipt.body, /Result: \[hidden — private call\]/);
    } else assert.match(receipt.body, /654321.*fixture-private/);
  }

  // Private failure masking & Hub remedy preservation
  const failPriv = callFixture();
  const fRes = await fetched([{ body: { status: 403, data: { error: { message: privateText } } } }], () => failPriv.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(fRes.result.status, 403);
  assert.match(await fRes.result.text(), /654321/);
  assertNoSecretLeak([failPriv.appends, failPriv.recorded, failPriv.persisted, failPriv.reports], [/654321/, /fixture-private/]);

  const noBox = callFixture({ noMailbox: true });
  assert.equal((await fetched([], () => noBox.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }))).result.status, 403);
  const recRow = noBox.persisted.find(r => r.kind === "record-execution").input;
  const finRow = noBox.persisted.find(r => r.kind === "finalize-execution").input;
  assert.deepEqual([finRow.remedy, recRow.retryCommand, recRow.resultVisibility, recRow.requestedByAgent], ["reconnect", `@gmail:read:${id}`, "private", "claude"]);

  // Retry route (owner only, read only)
  const retOk = callFixture({ retry: { channelId: "channel-alpha", requestedBy: "member", command: `@gmail:read:${id}`, visibility: "private" } });
  const rOut = await fetched([gmail(privateText)], () => retOk.retry());
  assert.equal(rOut.result.status, 200);
  assert.deepEqual(retOk.appends[0].principal, { kind: "user", id: "member" });
  assertNoSecretLeak(retOk.persisted, [/654321/]);
  for (const [retry, status] of [[{ channelId: "channel-alpha", requestedBy: "other", command: `@gmail:read:${id}`, visibility: "private" }, 403], [{ channelId: "channel-alpha", requestedBy: "member" }, 409]]) {
    assert.equal((await fetched([], () => callFixture({ retry }).retry())).result.status, status);
  }

  // Strict visibility, modes, ownership, revocation, server-owned scope, channel-only commands
  for (const v of [["private"], null, true, "invalid", undefined]) assert.equal((await fetched([], () => callFixture().request({ command: `@gmail:read:${id}`, resultVisibility: v }))).result.status, 400);
  for (const mode of ["read", "ask", "write"]) assert.equal((await fetched([gmail(privateText)], () => callFixture({ mode }).request({ command: `@gmail:read:${id}` }))).result.status, 200);
  for (const cmd of ["@gmail:send:a@b.test S\nB", "@gmail:policy:read allow", "@gmail:subscribe:*"]) assert.ok((await fetched([], () => callFixture().request({ command: cmd }))).result.status >= 400);
  assert.equal((await fetched([], () => callFixture({ otherMailbox: true }).request({ command: `@gmail:read:${id}` }))).result.status, 403);
  for (const opts of [{ failAtAuthorization: 3 }, { failAtAuthorization: 4 }, { changeConnection: true }]) {
    const out = await fetched([gmail(privateText)], () => callFixture(opts).request({ command: `@gmail:read:${id}` }));
    assert.equal(out.result.status, 403);
    assertNoSecretLeak(await out.result.text(), [/654321/, /fixture-private/]);
  }
  for (const [body, tok, status] of [[{ command: `@gmail:read:${id}` }, "human", 403], [{ command: `@gmail:read:${id}`, channelId: "other" }, "agent", 400], [{ command: `@gmail:read:${id}`, runId: "other" }, "agent", 400], ["not JSON", "agent", 400], [{ command: "x".repeat(33 * 1024) }, "agent", 413]]) {
    assert.equal((await fetched([], () => callFixture().request(body, tok))).result.status, status);
  }
  for (const [command, pat] of [["@github:subscribe:LambdaLabsHQ/xmatrix", /runs only in a Channel document/u], ["@github:not_an_action:LambdaLabsHQ/xmatrix", /^Unknown connector action$/u], ["@nothing:read:1", /^Unknown connector action$/u]]) {
    const out = await fetched([], () => callFixture().request({ command }));
    assert.equal(out.result.status, 400);
    assert.match((await out.result.json()).error, pat);
  }

  // Timeout (XMATRIX-HUB-EW), PG outages & unexpected error masking (XMATRIX-HUB-AH/EV), capability write, work-block anchor
  const timeout = Object.assign(new DOMException("aborted", "TimeoutError"), { retryable: true });
  const fTimeout = callFixture();
  const tOut = await fetched([{ error: timeout }], () => fTimeout.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.deepEqual([tOut.result.status, await tOut.result.json(), fTimeout.refused.length], [504, { error: "the provider did not answer in time" }, 0]);

  const fRcpt = callFixture({ receiptRefusal: () => Response.json({ error: "PG down", code: "postgres_message_authority_unavailable", retryable: true }, { status: 503 }) });
  await fetched([gmail(privateText)], () => fRcpt.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.ok(fRcpt.refused[0] instanceof ControlError && fRcpt.refused[0].retryable && fRcpt.refused[0].status === 503);

  const outage = new Error("Query read timeout");
  const fOutage = callFixture({ appendError: outage });
  await fetched([gmail(privateText)], () => fOutage.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(fOutage.refused[0], outage);

  const fUnexp = callFixture({ appendError: new TypeError(privateText) });
  await fetched([gmail(privateText)], () => fUnexp.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.deepEqual([fUnexp.refused[0].name, fUnexp.refused[0].message], ["PrivateConnectorCallError(TypeError)", "Private connector call failed"]);
  assertNoSecretLeak(fUnexp.reports, [/654321/, /fixture-private/]);

  const fPostAuth = callFixture({ failAtAuthorization: 3, authorizationError: new ControlError("space_placement_unavailable", 503, "moving", true) });
  await fetched([{ body: { status: 502, data: { error: { message: "down" } } } }], () => fPostAuth.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(fPostAuth.refused[0].code, "space_placement_unavailable");

  const playCmd = '@googleplay:api_upload:edits.bundles.upload {"path":{"packageName":"sh.xmatrix.app","editId":"e1"},"size":1234}';
  const fPlay = callFixture({ providerId: "googleplay", stored: { oauthToken: "play-access" } });
  const pRes = await fetched([{ raw: "", headers: { location: "https://androidpublisher.googleapis.com/resumable/upload/androidpublisher/v3/applications/sh.xmatrix.app/edits/e1/bundles?uploadType=resumable&upload_id=CAPABILITY" } }],
    () => fPlay.request({ command: playCmd, resultVisibility: "public" }));
  assert.equal(pRes.result.status, 200);
  assert.match((await pRes.result.json()).summary, /CAPABILITY/u);
  assertNoSecretLeak([fPlay.recorded, fPlay.persisted], [/CAPABILITY/]);
  assert.equal((await fetched([], () => callFixture({ providerId: "googleplay", stored: { oauthToken: "p" }, mode: "ask" }).request({ command: playCmd }))).result.status, 403);

  // Inferred work block anchoring + stale anchor retry
  const fAnchor = callFixture({ inferredWorkBlockId: "work-block-1" });
  await fetched([gmail(privateText)], () => fAnchor.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.deepEqual([fAnchor.appends[0].underMessageId, fAnchor.appends[0].residual.appMetadata.subjectBlockId], ["work-block-1", "work-block-1"]);
  const fStale = callFixture({ inferredWorkBlockId: "stale", appendResponse: n => (n === 1 ? Response.json({ error: "missing" }, { status: 404 }) : Response.json({})) });
  await fetched([gmail(privateText)], () => fStale.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.deepEqual([fStale.appends.length, fStale.appends[0].underMessageId, fStale.appends[1].underMessageId], [2, "stale", undefined]);
});

test("command receipts, fixes metadata, commandScope recheck, and multibyte execution summary truncation", async () => {
  const mailbox = { address: "mailbox@example.test", account: "ca_mailbox", owner: "user:owner" };
  const gWrap = data => ({ body: { status: 200, data } });
  const harness = async () => {
    const persisted = [], receipts = [], recorded = [];
    const support = await loadCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url), name => ({
      "@xmatrix/protocol": protocol, "@xmatrix/db": { ControlError },
      "../command-result": { recordCommandResult: async (_e, i) => { recorded.push(i); } },
      "../apps": { appCommand: async (_e, command, input) => { persisted.push({ command, input }); }, usableAppConnections: async () => [{ id: "space:gmail", providerId: "gmail", status: "configured" }] },
      "../space-reads": { getChannel: async () => ({ channel: { spaceId: "space" } }) },
      "../agent-inbox": { issueAgentInstruction: async (_e, i) => { receipts.push(i); } },
      "../product-message-append": { dispatchProductMessageAppend: async () => assert.fail("no separate chat row") },
      "./agent-caller": { callingAgentOf: async () => ({ name: "claude", harness: "claude" }) },
    })[name]);
    const cmds = await loadCommonJsSourceModule(new URL("../src/connectors/connector-commands.ts", import.meta.url), name => ({
      "@xmatrix/protocol": protocol, "@xmatrix/db": { AppControlError },
      "../app-connectors": { getAppConnectorProvider: p => protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(m => m.id === p) },
      "./command-support": support, "./action-parse": { parseActionCommand }, "./action-catalog": { connectorActionCatalog },
      "./subscription-parse": subscriptionParse,
      "./connection-credentials": connectionCredentialsDouble(async () => ({ mailboxes: JSON.stringify([mailbox]), composioApiKey: "k" })),
      "./gmail-attachments": { commandMailAttachments }, "./provider-egress": { providerEgress },
      "./credentials": { connectorPermissionRepository: () => ({ mode: async () => "write" }) },
      "./agent-caller": { agentRegistrationOf: async () => ({ ownerUserId: "owner", machineId: "m", harnessId: "codex" }) },
      "./http": { ConnectorRemedy, ProviderRequestError, providerTimeout }, "../usage-cost-metering": metering,
    })[name] ?? {});
    return { persisted, receipts, recorded, cmds };
  };
  const agentMsg = (messageId, body) => ({ env: {}, channelId: "channel", messageId, actorUserId: "owner", senderKind: "agent", senderId: "instance", body });

  // Agent search/read, invalid statement, approved reply target, human receipt, remedy fixes
  const h1 = await harness();
  await fetched([gWrap({ payload: { mimeType: "text/plain", headers: [{ name: "Subject", value: "SYNTHETIC-ALPHA9" }], body: { data: Buffer.from("SYNTHETIC-ALPHA9").toString("base64url") } } })],
    () => h1.cmds.connectorCommands("gmail", GMAIL_ACTIONS).run(agentMsg("command-1", `@gmail:read:${id}`)));
  assert.ok(h1.receipts[0].body.includes("SYNTHETIC-ALPHA9") && h1.receipts[0].sourceBlockId === "command-1");

  const hInv = await harness();
  await hInv.cmds.connectorCommands("gmail", GMAIL_ACTIONS).run(agentMsg("c3", "@gmail:search:inbox from:a"));
  assert.match(hInv.receipts[0].body, /use @gmail:search:\* <Gmail query>/u);
  assert.equal(hInv.persisted.length, 0);

  const hApp = await harness();
  await fetched([gWrap({ payload: { mimeType: "text/plain", headers: [], body: { data: Buffer.from("ok").toString("base64url") } } })],
    () => hApp.cmds.runConnectorAction("gmail", { ...agentMsg("c4:approved", ""), commandMessageId: "c4" }, "read", GMAIL_ACTIONS.read, { target: id, text: "" }));
  assert.deepEqual([hApp.receipts[0].sourceBlockId, hApp.recorded[0].messageId], ["c4", "c4"]);

  const hHuman = await harness();
  await fetched([gWrap({ payload: { mimeType: "text/plain", headers: [], body: { data: Buffer.from("ok").toString("base64url") } } })],
    () => hHuman.cmds.connectorCommands("gmail", GMAIL_ACTIONS).run({ env: {}, channelId: "channel", messageId: "hm1", actorUserId: "owner", senderKind: "user", senderId: "owner", body: `@gmail:read:${id}` }));
  assert.deepEqual([hHuman.recorded.length, hHuman.receipts.length], [1, 0]);

  const hFix = await harness();
  await hFix.cmds.connectorCommands("gmail", { read: { effect: "read", requires: [], parse: () => ({}), execute: async () => { throw new ConnectorRemedy(401, "connect Gmail again", { kind: "reconnect" }); } } }).run(agentMsg("cfix", `@gmail:read:${id}`));
  assert.deepEqual(protocol.connectorReceiptFixesOf(hFix.receipts[0].metadata), hFix.receipts[0].metadata.xmatrixConnectorFixes);
  const fixObj = ov => ({ providerId: "appstoreconnect", actionId: "sales", executionId: "app-execution:m:appstoreconnect:sales", remedy: { kind: "credential", field: "webSession" }, ...ov });
  assert.deepEqual(protocol.connectorReceiptFixesOf({ xmatrixConnectorFixes: [fixObj()] }), [fixObj()]);
  for (const bad of [fixObj({ providerId: "nope" }), fixObj({ remedy: { kind: "credential", field: "webhookSecret" } }), fixObj({ actionId: "has space" }), null]) {
    assert.deepEqual(protocol.connectorReceiptFixesOf({ xmatrixConnectorFixes: [bad] }), []);
  }

  // commandScope messages & error recheck
  const ascManifest = protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === "appstoreconnect");
  const scopeWith = async (conns, check = async () => { throw new Error("admin only"); }) => {
    const { commandScope } = await loadCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url), name => ({
      "@xmatrix/protocol": protocol, "../space-reads": { getChannel: async () => ({ channel: { spaceId: "s" } }) }, "../apps": { usableAppConnections: async () => conns },
    })[name] ?? {});
    return commandScope(ascManifest, { env: {}, channelId: "c", actorUserId: "u" }, check);
  };
  assert.match(await scopeWith([]), /connect App Store Connect/u);
  assert.match(await scopeWith([{ id: "s:appstoreconnect", providerId: "appstoreconnect", status: "disconnected" }]), /disconnected/u);
  assert.deepEqual(await scopeWith([{ id: "s:appstoreconnect", providerId: "appstoreconnect", status: "error" }], async () => ({ ok: true })), { principal: { kind: "user", id: "u" }, spaceId: "s", connectionId: "s:appstoreconnect" });
  assert.match(await scopeWith([{ id: "s:appstoreconnect", providerId: "appstoreconnect", status: "error" }], async () => ({ ok: false, message: "revoked" })), /revoked/u);

  // Multibyte summary truncation (1000B summary, 500B reason) & sentence punctuation
  const execSummary = async outcome => {
    const cmds = [];
    const support = await loadCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url), name => ({
      "@xmatrix/protocol": protocol, "@xmatrix/db": { ControlError },
      "../apps": {
        async appCommand(_e, command, input) {
          cmds.push({ command, input });
          if (command === "finalize-execution") {
            if (input.resultSummary !== undefined) appRequestFields.text(input.resultSummary, "resultSummary", 1000);
            if (input.reason !== undefined) appRequestFields.text(input.reason, "reason", 500);
          }
          return { ok: true };
        },
      },
      "../command-result": {}, "../product-message-append": {}, "../agent-inbox": {}, "../private-response": {}, "../space-reads": {},
      "./agent-caller": { callingAgentOf: async () => undefined },
    })[name]);
    const result = await support.withExecution({ id: "sentry", name: "Sentry" }, { messageId: "rf", channelId: "ch", actorUserId: "h" }, { authority: {}, principal: { kind: "user", id: "h" }, connectionId: "c" }, { id: "read_issue", label: "Read", key: "" }, async () => outcome);
    return { result, finalized: cmds[1].input };
  };
  const stub = stubFetchResponses([
    { body: { id: "123", shortId: "APP-1", title: "测试应用错误", status: "unresolved" } },
    { body: { groupID: "123", eventID: "a".repeat(32), entries: [{ type: "exception", data: { values: [{ type: "Error", value: "真实错误🙂".repeat(180), stacktrace: { frames: [{ filename: "应用.ts", function: "处理", lineNo: 42 }] } }] } }] } },
  ]);
  let longSummary;
  try { ({ summary: longSummary } = await SENTRY_ACTIONS.read_issue.execute({ credentials: { authToken: "t", organization: "o" } }, { issue: "123" })); } finally { stub.restore(); }
  const { finalized: finOk, result: fullOk } = await execSummary({ status: "completed", summary: longSummary });
  assert.ok(Buffer.byteLength(finOk.resultSummary) <= 1000 && !finOk.resultSummary.includes("\ufffd") && fullOk.includes(longSummary));
  const { finalized: finFail } = await execSummary({ status: "failed", summary: "  " + "Provider unavailable · 🙂拒绝".repeat(80) + "  " });
  assert.ok(Buffer.byteLength(finFail.reason) <= 500 && !finFail.reason.includes("\ufffd"));
  assert.equal((await execSummary({ status: "completed", summary: "Done" })).result, "Sentry read_issue: completed; Done.");
  assert.equal((await execSummary({ status: "completed", summary: "Issue:\n```\ntext\n```" })).result, "Sentry read_issue: completed; Issue:\n```\ntext\n```");
});

test("credentials & policies HTTP routes and 29-day app result retention sweep/clock arming", async () => {
  // Credentials & policies routes
  const credRoutes = (repository, extra = {}) => {
    const store = { ...credentialsMod, connectorCredentialRepository: () => repository };
    const noop = () => {};
    const imports = {
      "@xmatrix/protocol": protocol, "./app-connectors": connectors, "./connectors/credentials": store,
      "./connectors/actions/google-play-analytics": googlePlayAnalytics,
      "./connectors/credential-policy": loadCredPolicy(n => ({ "../app-connectors": connectors, "./credentials": store })[n]),
      "./index-shared": { ...shared, requireAuth: async () => ({ id: "admin", email: "admin@example.test" }) },
      ...extra,
    };
    const app = new Hono();
    loadConnectorRoutes(n => imports[n] ?? new Proxy({}, { get: () => noop })).registerConnectorRoutes(app);
    return app;
  };

  // Regenerate ingress key, plain vs generated GET, fromSecrets, ASC vendorNumber auto-fill, Google Play reportsBucket
  const puts = [];
  const slackApp = credRoutes({ readGenerated: async () => ({ ingressKey: "old" }), put: async i => { puts.push(i); return { credentialFields: ["botToken", "ingressKey"] }; } });
  assert.equal((await slackApp.fetch(new Request("https://hub.example/api/spaces/space-1/app-connections/slack/credentials", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ regenerate: ["ingressKey"] }) }), {})).status, 200);
  assert.deepEqual([Object.keys(puts[0].fields), puts[0].policy.generated], [["ingressKey"], ["ingressKey"]]);

  const ascReadApp = credRoutes({ readGenerated: async () => ({ webhookSecret: "minted", vendorNumber: "87654321", ingressKey: "ing" }) });
  const ascView = await (await ascReadApp.fetch(new Request("https://hub.example/api/spaces/space-1/app-connections/appstoreconnect/credentials"), {})).json();
  assert.deepEqual([ascView.plain, ascView.generated], [{ vendorNumber: "87654321" }, { webhookSecret: "minted" }]);
  const ascPutApp = credRoutes({ readGenerated: async () => ({}), put: async i => { puts.push(i); return { credentialFields: ["webSession", "vendorNumber"] }; } },
    { "./connectors/app-store-connect-web": { discoverAppStoreVendorNumber: async c => (c === "myacinfo=fresh" ? "94249739" : undefined) } });
  assert.equal((await ascPutApp.fetch(new Request("https://hub.example/api/spaces/space-1/app-connections/appstoreconnect/credentials", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ fields: { webSession: "myacinfo=fresh" } }) }), {})).status, 200);
  assert.equal(puts.at(-1).fields.vendorNumber, "94249739");

  const secretReads = [];
  const bingApp = credRoutes({ readGenerated: async () => ({}), put: async i => { puts.push(i); return { credentialFields: ["apiKey"] }; } },
    { "./index-routes-secrets": { spaceSecretRepository: () => ({ adminReadForConnection: async i => { secretReads.push(i); return new Map([["bing-yiming", " secret-value "]]); } }) } });
  const secRes = await bingApp.fetch(new Request("https://hub.example/api/spaces/space-1/app-connections/bingwebmaster/credentials", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ fromSecrets: { apiKey: "bing-yiming" } }) }), {});
  assert.equal(secRes.status, 200);
  assertNoSecretLeak(await secRes.text(), [/secret-value/]);
  assert.deepEqual(puts.at(-1).fields, { apiKey: "secret-value" });
  for (const bad of [{ fromSecrets: { notAField: "x" } }, { fields: { apiKey: "a" }, fromSecrets: { apiKey: "b" } }, { fromSecrets: { apiKey: "" } }, { fromSecrets: ["x"] }]) {
    assert.equal((await bingApp.fetch(new Request("https://hub.example/api/spaces/space-1/app-connections/bingwebmaster/credentials", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(bad) }), {})).status, 400);
  }
  assert.equal(secretReads.length, 1);

  const playApp = credRoutes({ readGenerated: async () => ({ reportsBucket: "pubsite_prod_rev_01234567890123456789" }), put: async i => { puts.push(i); return { credentialFields: ["oauthToken", "reportsBucket"] }; } });
  const playPut = fields => playApp.fetch(new Request("https://hub.example/api/spaces/space-1/app-connections/googleplay/credentials", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ fields }) }), {});
  assert.equal((await playPut({ reportsBucket: "gs://pubsite_prod_rev_01234567890123456789/stats/installs/" })).status, 200);
  assert.equal(puts.at(-1).fields.reportsBucket, "pubsite_prod_rev_01234567890123456789");
  assert.equal((await playPut({ reportsBucket: "gs://arbitrary-bucket/stats/" })).status, 400);
  assert.equal((await playPut({ reportsBucket: null })).status, 200);
  assert.equal(puts.at(-1).fields.reportsBucket, null);

  // Policies route
  let agent = false, storedMode = null;
  const noop = () => {};
  const polApp = new Hono();
  loadConnectorRoutes(n => ({
    "@xmatrix/protocol": protocol, "./app-connectors": connectors,
    "./index-shared": { ...shared, requireAuth: async () => ({ id: "admin", email: "a@e.test", ...(agent ? { agentRun: {} } : {}) }) },
    "./connectors/credentials": { connectorPermissionRepository: () => ({ read: async () => storedMode, set: async i => { storedMode = i.mode; return { mode: storedMode }; } }) },
    "./connectors/action-catalog": { connectorActionCatalog: () => new Map(["create_event", "update_event", "delete_event", "mcp_write"].map(k => [k, { executor: {} }])) },
    "./connectors/registry": { connectorProvider: () => ({ actions: {} }) },
  })[n] ?? new Proxy({}, { get: () => noop })).registerConnectorRoutes(polApp);
  const polReq = (method, body) => polApp.fetch(new Request("https://hub.test/api/spaces/space/app-connections/googlecalendar/policies", { method, ...(method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }), {});
  assert.deepEqual(await (await polReq("GET")).json(), { mode: "write", inherited: true });
  for (const mode of ["read", "ask", "write", null]) assert.equal((await polReq("PUT", { mode })).status, 200);
  for (const bad of [{}, { mode: "allow" }, { mode: "write", channelId: "c" }, { mode: "write", actionId: "x" }]) assert.equal((await polReq("PUT", bad)).status, 400);
  agent = true;
  assert.deepEqual([(await polReq("GET")).status, (await polReq("PUT", { mode: "write" })).status], [403, 403]);

  // 29-day result retention notices, batch expiry, shard sweep, and annotation clock arming
  assert.deepEqual(new Map(RETAINED_APP_RESULTS), new Map([["gcp", 29], ["gmail", 29], ["google", 29], ["googlecalendar", 29]]));
  assert.equal(appResultRetentionNotice("gmail"), appResultRetentionNotice("gcp"));
  assert.equal(appResultRetentionNotice("slack"), undefined);
  assert.ok(usageOf(new Set(["gcp"]))[0].actions.every(a => /deleted after 29 days/.test(a.description)));

  let remM = 120, remA = 75;
  const expRes = await expireRetainedAppResults({
    async expireAppResults(i) { const m = Math.min(i.limit, remM); remM -= m; const a = Math.min(i.limit, remA); remA -= a; return { messages: m, annotations: a, executions: 0, refs: 0, cutoff: "" }; },
    async nextAppResultsExpiry() { return 1_000; },
  }, "space-1", new Map([["gcp", 29]]));
  assert.deepEqual(expRes, { expired: { gcp: 195 }, next: 1_000 });

  const armed = [];
  const clockEnv = {
    RELAY_POSTGRES_SHARD_ID: "shard-0", RELAY_POSTGRES: { connectionString: "postgres://p" },
    RELAY_POSTGRES_SHARD_1_ID: "shard-1", RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://s1" },
    RELAY_SUMMON_DECISION_CLOCK: { idFromName: n => n, get: sid => ({ async arm(s) { assert.equal(sid, s); armed.push(s); } }) },
  };
  assert.deepEqual(await armDueRetainedAppResultSpaces(clockEnv, {
    createDatabase: ({ shardId }) => ({ cacheMode: "disabled", async transaction(_c, run) { return run({ async query() { return (shardId === "shard-0" ? ["space-a", "space-b"] : ["space-c"]).map(space_id => ({ space_id })); } }); } }),
  }), { armed: 3 });
  assert.deepEqual(armed, ["space-a", "space-b", "space-c"]);

  armed.length = 0;
  const makeDb = () => ({
    cacheMode: "disabled", openSession() { return { ...this, close: async () => {} }; },
    async transaction(_c, run) {
      return run({
        async query(q) {
          if (q.name === "space_placement_resolve_v1") return [{ space_id: "space-gcp", shard_id: "shard-0", state: "active", placement_epoch: 1, target_shard_id: null, plan_class: "shared" }];
          if (q.name === "message_system_annotation_candidate_v1") return [{ space_id: "space-gcp", channel_id: "chan-1", message_id: "msg-1", entity_version: 1, annotations_json: [] }];
          if (q.name === "message_system_annotation_collection_update_v1") return [{ message_id: "msg-1" }];
          if (q.name === "message_mutation_finalize_v1") return [{ content_revision: 2 }];
          return [];
        },
      });
    },
  });
  for (const appId of ["gcp", "sentry"]) {
    await postgresMessagePatchSystemAnnotation(clockEnv, {
      channelId: "chan-1", spaceId: "space-gcp", messageId: "msg-1", namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
      annotationId: `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-1:connector:system:msg-1:${appId}`,
      transform: () => ({ connectorReceipt: { id: `system:msg-1:${appId}`, appId, appName: appId, body: "ok", at: "2026-12-18T00:00:00Z" } }),
    }, { database: makeDb() });
  }
  assert.deepEqual(armed, ["space-gcp"]);
});
