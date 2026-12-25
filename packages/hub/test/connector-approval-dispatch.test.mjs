import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import {
  APP_CONNECTOR_PROVIDER_MANIFESTS,
  CONNECTOR_RECEIPT_FIXES_KEY,
  HUB_ROUTES,
  PRIVATE_CONNECTOR_RESULT,
  appResultRetentionNotice,
  connectorActionPolicy,
  connectorReceiptBody,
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
  appResultRetentionNotice,
  connectorActionPolicy,
  connectorReceiptBody,
  connectorReceiptMessageId,
  isXDurableAction,
  plainRecord,
  sha256Hex,
  utf8ByteLength,
};
import { AppControlError } from "../../db/src/app-control-shared.ts";
import { gmailPreview } from "../src/connectors/actions/gmail.ts";
import { GOOGLE_CALENDAR_ACTIONS } from "../src/connectors/actions/google-calendar.ts";
import { commandResult } from "../src/connectors/command-support.ts";
import { commandMailAttachments } from "../src/connectors/gmail-attachments.ts";
import { ConnectorRemedy, ProviderRequestError, providerTimeout } from "../src/connectors/http.ts";
import { providerEgress } from "../src/connectors/provider-egress.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { compileCommonJsSourceModule, loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { connectionCredentialsDouble } from "./support/connection-credentials-double.mjs";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const loadApprovalRoutes = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-approvals.ts", import.meta.url));
const loadCommandSupport = await compileCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url));

async function dispatcher({ providerId, spaceId, mode, repository, publish = async () => {}, imports = {} }) {
  const deps = {
    "@xmatrix/protocol": protocol, "@xmatrix/db": { AppControlError },
    "../app-connectors": { getAppConnectorProvider: () => protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === providerId) },
    "./command-support": {
      commandResult, commandScope: async () => ({ spaceId, connectionId: `${spaceId}:${providerId}` }),
      withExecutionOutcome: async (manifest, _i, _s, action, run) => {
        const outcome = await run();
        const receipt = commandResult(manifest.name, action.id, outcome);
        return { status: outcome.status, summary: outcome.summary, receipt, entry: { subject: action.label || `${manifest.name} ${action.id}`, status: outcome.status, detail: outcome.summary, private: false } };
      },
      withExecution: async (manifest, _i, _s, action, run) => commandResult(manifest.name, action.id, await run()),
      publishCommandStatus: publish,
    },
    "./credentials": { connectorPermissionRepository: () => ({ mode }), connectorActionRequestRepository: () => repository },
    "./http": { ConnectorRemedy, ProviderRequestError, providerTimeout }, "../usage-cost-metering": metering,
    "./actions/gmail": { gmailPreview }, "./gmail-attachments": { commandMailAttachments }, "./provider-egress": { providerEgress },
    ...imports,
  };
  return loadCommonJsSourceModule(new URL("../src/connectors/connector-commands.ts", import.meta.url), name => deps[name] ?? {});
}

test("approval dispatch: stale authority masking, Gmail ask/write/read modes, X durable upload queueing, and saveCredentials", async () => {
  // Stale authority before provider I/O & masking unknown errors
  for (const during of ["credentials", "authorization", "preflight", "unknown"]) {
    let checks = 0, writes = 0;
    const failure = new AppControlError(during === "credentials" ? "credential_changed" : during === "unknown" ? "unknown" : "action_request_scope_changed", 409, "private diagnostic");
    const commands = await dispatcher({
      providerId: "googleads", spaceId: "s", mode: async () => "ask",
      repository: { authorize: async () => { checks++; if (during !== "preflight" || checks === 2) throw failure; return { decidedByPerson: true }; } },
      imports: { "./connection-credentials": connectionCredentialsDouble(async () => { if (during === "credentials") throw failure; return { oauthToken: "t", customerId: "1234567890" }; }) },
    });
    const action = { effect: "write", requires: [], parse: () => { throw new Error("must use frozen input"); }, execute: async c => { await c.authorizeWrite(); writes++; return { summary: "written" }; } };
    const res = await commands.runConnectorAction("googleads", { env: {}, channelId: "c", messageId: "m:approved", actorUserId: "owner", senderKind: "user" }, "mutate", action, { target: "1234567890", text: "" }, { requestId: "approved", prepared: {} });
    assert.equal(writes, 0);
    assert.doesNotMatch(res.receipt, /private diagnostic/);
    assert.match(res.receipt, during === "unknown" ? /failed; the provider call failed/ : /blocked; .*changed.*new approval/i);
  }

  // Gmail ask -> announce once -> redelivery fence -> read blocks -> write executes
  let mode = null, writes = 0, prepared = 0, requests = 0, staged = null;
  const announced = [];
  const gmailCmds = await dispatcher({
    providerId: "gmail", spaceId: "s", mode: async () => mode,
    repository: {
      find: async rid => (staged?.requestId === rid ? staged : null),
      create: async inp => { requests++; assert.deepEqual(inp.payload.preview, { from: "from@example.test", to: "to@example.test", subject: "Subject", body: "Body" }); staged = { requestId: inp.requestId, status: "pending" }; return staged; },
    },
    imports: { "../workspace-resource-notification": { notifyWorkspaceResource: async (_e, ch) => { announced.push(ch); } }, "./connection-credentials": connectionCredentialsDouble(async () => ({ mailboxes: "[]" })) },
  });
  const gmailAct = { effect: "write", requires: [], parse: () => ({}), prepare: async () => { prepared++; return { from: "from@example.test", to: "to@example.test", subject: "Subject", body: "Body", raw: "private" }; }, execute: async c => { await c.authorizeWrite(); writes++; return { summary: "sent" }; } };
  const baseIn = { env: {}, channelId: "c", messageId: "m", actorUserId: "human", senderKind: "user" };
  assert.match((await gmailCmds.runConnectorAction("gmail", baseIn, "send", gmailAct, { target: "to@example.test", text: "Subject\nBody" })).receipt, /awaiting approval/);
  assert.deepEqual([writes, prepared, requests, announced], [0, 1, 1, [{ spaceId: "s", resource: "connector_action_requests", channelId: "c" }]]);
  mode = "write";
  assert.match((await gmailCmds.runConnectorAction("gmail", baseIn, "send", gmailAct, { target: "to@example.test", text: "Subject\nBody" })).receipt, /awaiting approval/);
  mode = "read";
  assert.match((await gmailCmds.runConnectorAction("gmail", { ...baseIn, messageId: "m2" }, "send", gmailAct, { target: "to@example.test", text: "" })).receipt, /blocked/);
  mode = "write";
  assert.match((await gmailCmds.runConnectorAction("gmail", { ...baseIn, messageId: "m3" }, "send", gmailAct, { target: "to@example.test", text: "" })).receipt, /completed/);
  assert.deepEqual([writes, announced.length], [1, 1]);

  // X durable upload queueing & execution
  let xMode = "write", xStage, xWrites = 0, xAuths = 0;
  const queued = [], published = [], transferred = [];
  const xAct = { effect: "write", requires: [], parse: () => ({ account: "@company" }), prepare: async () => ({ accountId: "101", accountGeneration: "grant", accountUsername: "company", sourceHash: "frozen" }), execute: async (c, p) => { await c.authorizeWrite(); transferred.push(p); xWrites++; return { summary: "uploaded" }; } };
  const xCmds = await dispatcher({
    providerId: "x", spaceId: "space", mode: async () => xMode,
    repository: { find: async () => xStage?.request ?? null, create: async inp => { xStage = { request: { ...inp, spaceId: "space", status: "pending" }, payload: inp.payload }; return xStage.request; }, startAllowed: async () => { xStage.request.status = "executing"; return { request: xStage.request, claimed: true }; }, authorize: async () => { xAuths++; return { decidedByPerson: false }; } },
    publish: async (_m, input, lines) => { published.push({ input, lines }); },
    imports: { "./x-api": { xActionCapability: () => ({}) }, "./x-upload-executor-do": { enqueueXUpload: async (_e, ref) => { queued.push(ref); } }, "./actions/x": { X_ACTIONS: { upload_video: xAct } } },
  });
  const xIn = { env: {}, channelId: "channel", messageId: "original", actorUserId: "owner", senderKind: "agent", senderId: "instance" };
  assert.match((await xCmds.runConnectorAction("x", xIn, "upload_video", xAct, { target: "@company", text: "m/a" })).receipt, /queued/);
  await xCmds.runConnectorAction("x", xIn, "upload_video", xAct, { target: "@company", text: "m/a" });
  assert.deepEqual([xWrites, queued[0], queued[1]], [0, { requestId: xStage.request.requestId, spaceId: "space", channelId: "channel" }, queued[0]]);
  const xRes = await xCmds.executeDurableXUpload({}, xStage);
  assert.deepEqual([xRes.status, xWrites, transferred[0].sourceHash, xAuths > 0, published.length], ["completed", 1, "frozen", true, 2]);
  await xCmds.publishDurableXUploadReceipt({}, { ...xStage, ...xRes });
  assert.deepEqual([published[2].input.messageId, published[2].input.commandMessageId], ["original:upload-result", "original"]);
  xMode = "read";
  assert.equal((await xCmds.executeDurableXUpload({}, xStage)).status, "blocked");

  // saveCredentials renewal version propagation
  const renewals = [];
  const ascCmds = await dispatcher({ providerId: "appstoreconnect", spaceId: "s", mode: async () => "write", repository: {}, imports: { "./connection-credentials": connectionCredentialsDouble(async () => ({ keyId: "KEY", privateKey: "p8" }), renewals) } });
  const ascRes = await ascCmds.runConnectorAction("appstoreconnect", { env: {}, channelId: "c", messageId: "m", actorUserId: "owner", senderKind: "user" }, "sales", { effect: "read", requires: ["keyId", "privateKey"], parse: () => ({}), execute: async c => { await c.saveCredentials({ vendorNumber: "87654321" }); return { summary: "read" }; } }, { target: "*", text: "" });
  assert.match(ascRes.receipt, /read/u);
  assert.deepEqual(renewals, [{ version: 1, fields: { vendorNumber: "87654321" } }]);
});

test("Calendar structured preview, live policy race during prepare, and Cloudflare send_email preview", async () => {
  let staged;
  const calPreview = { change: "update", calendar: "owner@example.com", title: "Changed meeting", start: "2026-10-29", end: "2026-10-30", sendUpdates: "all" };
  const calAsk = await dispatcher({
    providerId: "googlecalendar", spaceId: "s", mode: async () => "ask",
    repository: { find: async () => null, create: async inp => { staged = inp; return { requestId: inp.requestId, status: "pending" }; } },
    imports: { "./connection-credentials": connectionCredentialsDouble(async () => ({ oauthToken: "a" })), "../workspace-resource-notification": { notifyWorkspaceResource: async () => {} } },
  });
  const res = await calAsk.runConnectorAction("googlecalendar", { env: {}, channelId: "c", messageId: "m", actorUserId: "owner", senderKind: "agent", senderId: "i" }, "update_event",
    { effect: "write", requires: ["oauthToken"], parse: () => ({ calendar: "primary" }), prepare: async () => ({ calendar: "owner@example.com", preview: JSON.stringify(calPreview), body: "{}" }), execute: async () => assert.fail("must not write") }, { target: "primary", text: "" });
  assert.match(res.receipt, /awaiting approval/u);
  assert.deepEqual(staged.payload.preview, calPreview);

  for (const revokeDuringPrepare of [false, true]) {
    let mode = null, approvals = 0;
    const calAllow = await dispatcher({
      providerId: "googlecalendar", spaceId: "s", mode: async () => mode,
      repository: { find: async () => null, create: async () => { approvals++; throw new Error("must not ask"); } },
      imports: { "./connection-credentials": connectionCredentialsDouble(async () => ({ oauthToken: "a" })) },
    });
    const calendar = { id: "owner@example.com", primary: true, summary: "Work", timeZone: "UTC" };
    const event = { kind: "calendar#event", id: "abcde12345", etag: '"v1"' };
    const stub = stubFetchResponses([{ body: calendar }, { body: event }], {
      decodeBody: b => (b ? JSON.parse(b) : undefined),
      reply: resp => { if (resp.body === calendar && revokeDuringPrepare) mode = "read"; return new Response(JSON.stringify(resp.body)); },
    });
    try {
      const out = await calAllow.runConnectorAction("googlecalendar", { env: {}, channelId: "c", messageId: "m", actorUserId: "owner", senderKind: "agent", senderId: "i" },
        "create_event", GOOGLE_CALENDAR_ACTIONS.create_event, { target: "primary", text: JSON.stringify({ id: event.id, summary: "AI arranged meeting", start: { date: "2026-10-29" }, end: { date: "2026-10-30" }, sendUpdates: "none" }) });
      assert.deepEqual([approvals, stub.calls.filter(c => c.method === "POST").length], [0, revokeDuringPrepare ? 0 : 1]);
      assert.match(out.receipt, revokeDuringPrepare ? /failed|blocked/u : /completed/u);
    } finally { stub.restore(); }
  }

  let cfStaged = null;
  const cfCmds = await dispatcher({
    providerId: "cloudflare", spaceId: "s", mode: async () => "ask",
    repository: { find: async () => null, create: async inp => { cfStaged = inp; return { requestId: inp.requestId, status: "pending" }; } },
    imports: { "../workspace-resource-notification": { notifyWorkspaceResource: async () => {} }, "./connection-credentials": connectionCredentialsDouble(async () => ({ apiToken: "cf-token" })) },
  });
  const cfRes = await cfCmds.runConnectorAction("cloudflare", { env: {}, channelId: "c", messageId: "m-cf", actorUserId: "human", senderKind: "agent", senderId: "a1" }, "send_email", {
    effect: "write", requires: ["logins|oauthToken|apiToken"],
    parse: () => ({ to: "alice@example.com", from: "hello@madebyrobot.net", replyTo: "support@madebyrobot.net", subject: "Hi", body: "Body" }),
    prepare: async (_c, p) => ({ ...p, account: "251f691c353251a8faef79f8fd6ae96a", accountName: "Personal" }),
    execute: async () => assert.fail("must not send"),
  }, { target: "alice@example.com", text: "Hi\nBody" });
  assert.match(cfRes.receipt, /awaiting approval/u);
  assert.deepEqual(cfStaged.payload.preview, { account: "Personal (251f691c353251a8faef79f8fd6ae96a)", from: "hello@madebyrobot.net", to: "alice@example.com", replyTo: "support@madebyrobot.net", subject: "Hi", body: "Body" });
});

test("approval HTTP routes refuse Agent credentials, tampered decisions, and handle X durable & Norn held requests", async () => {
  const routeFixture = ({ denied = false, providerId = "gmail", actionId = "send", heldFor = null } = {}) => {
    let agent = false;
    const calls = [], receipts = [];
    const frozen = { messageId: "original", senderKind: "user", statement: { target: "approved@example.test", text: "Approved subject\nApproved body" }, prepared: { to: "approved@example.test", body: "Approved body", raw: "frozen-mime" } };
    const repository = {
      pending: async inp => { calls.push(["pending", inp]); return []; },
      decide: async inp => {
        calls.push(["decide", inp]);
        if (heldFor) return { claimed: false, request: { requestId: "request", providerId, actionId, requestedBy: "original-owner", status: denied ? "denied" : "approved", nornPrepareRef: heldFor } };
        return { claimed: !denied, payload: denied ? undefined : frozen, request: { requestId: "request", providerId, actionId, requestedBy: "original-owner", status: denied ? "denied" : "executing" } };
      },
      settle: async (...args) => { calls.push(["settle", ...args]); },
    };
    const imports = {
      "@xmatrix/protocol": protocol, "./app-connectors": { getAppConnectorProvider: () => ({ id: "gmail", name: "Gmail" }) },
      "./connectors/command-support": loadCommandSupport(name => ({
        "@xmatrix/protocol": protocol, "../command-result": { recordCommandResult: async () => {} },
        "./agent-caller": { callingAgentOf: async () => ({ name: "claude", harness: "claude" }) },
        "../product-message-append": { dispatchProductMessageAppend: async (_e, _c, inp) => { receipts.push(inp); return inp.residual.replyToMessageId && inp.residual.replyToMessageId !== "original" ? Response.json({ error: "bad" }, { status: 400 }) : new Response(null, { status: 200 }); } },
      })[name] ?? {}),
      "./index-shared": { requireAuth: async () => ({ agentRun: agent }), requireHumanAuth: () => ({ id: "admin" }), requestErrorStatus: () => 500, readBoundedRequestBody: async (req, max) => { const b = new Uint8Array(await req.arrayBuffer()); return b.length <= max ? b : undefined; } },
      "./spaces": { getChannel: async () => ({ channel: { spaceId: "space" } }) },
      "./postgres-message-authority": { postgresCachedMessageRoute: async () => ({ placement: { spaceId: "space" }, fromCache: false }), evictCachedMessageRoute: () => {} },
      "./connectors/credentials": { connectorActionRequestRepository: () => repository },
      "./connectors/registry": { connectorProvider: () => ({ id: "gmail" }) },
      "./connectors/action-catalog": { connectorActionCatalog: () => new Map([["send", { executor: {} }]]) },
      "./connectors/connector-commands": { runConnectorAction: async (...args) => { calls.push(["run", ...args]); return { status: "completed", receipt: "Gmail send: completed; sent" }; }, announceActionRequests: async (_e, s, c) => { calls.push(["announce", s, c]); } },
      "./connectors/x-upload-executor-do": { enqueueXUpload: async (_e, ref) => { calls.push(["queue", ref]); } },
      "./norn-programs": { settleNornAppRequest: async (_e, inp) => { calls.push(["program", inp]); } },
    };
    const app = new Hono();
    loadApprovalRoutes(name => imports[name]).registerConnectorApprovalRoutes(app);
    return {
      calls, frozen, receipts, agent: () => { agent = true; },
      request: (method, body) => app.request(method === "GET" ? protocol.HUB_ROUTES.channel_connector_action_requests("channel") : protocol.HUB_ROUTES.channel_connector_action_request("channel", "request"), { method, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }, {}),
    };
  };

  // Agent creds rejected
  const ag = routeFixture(); ag.agent();
  assert.deepEqual([(await ag.request("GET")).status, (await ag.request("POST", { decision: "allow" })).status, ag.calls.length], [403, 403, 0]);

  // Denial & replay idempotency
  const den = routeFixture({ denied: true });
  for (const decision of ["disallow", "disallow", "allow"]) assert.equal((await (await den.request("POST", { decision })).json()).request.status, "denied");
  assert.equal(den.receipts.length, 3);
  for (const r of den.receipts) assert.deepEqual([r.messageId, r.residual.replyToMessageId, r.residual.appMetadata.xmatrixProvenance], ["system:request:denied:gmail", undefined, "system_fact"]);

  // Tampered body refused; clean allow executes frozen payload as original owner
  const ok = routeFixture();
  for (const bad of [{ decision: "allow", prepared: { to: "evil@example.test" } }, { decision: "allow", text: "changed" }, { decision: "approve" }, {}, { decision: "allow", providerId: "slack" }]) {
    assert.equal((await ok.request("POST", bad)).status, 400);
  }
  assert.equal(ok.calls.length, 0);
  const res = await ok.request("POST", { decision: "allow" });
  assert.deepEqual([res.status, res.headers.get("cache-control")], [200, "private, no-store"]);
  assert.deepEqual(ok.calls.slice(0, 2), [["decide", { channelId: "channel", spaceId: "space", actorUserId: "admin", requestId: "request", allow: true }], ["announce", "space", "channel"]]);
  const runCall = ok.calls.find(c => c[0] === "run");
  assert.deepEqual([runCall[2].actorUserId, runCall[2].messageId, runCall[6], ok.calls.at(-1)], ["original-owner", "original:approved", { requestId: "request", prepared: ok.frozen.prepared }, ["settle", "request", "completed"]]);

  // X durable admission & Norn held requests
  for (const actionId of ["upload_video", "publish_video"]) {
    const xf = routeFixture({ providerId: "x", actionId });
    const body = await (await xf.request("POST", { decision: "allow" })).json();
    assert.deepEqual([body.request.status, body.receipt], ["executing", `X ${actionId}: queued; the result will reply in this Channel.`]);
    assert.deepEqual(xf.calls.find(c => c[0] === "queue"), ["queue", { requestId: "request", spaceId: "space", channelId: "channel" }]);
  }
  const nornOk = routeFixture({ providerId: "x", actionId: "publish_video", heldFor: "rprepare" });
  assert.equal((await (await nornOk.request("POST", { decision: "allow" })).json()).request.status, "approved");
  assert.deepEqual(nornOk.calls.find(c => c[0] === "program"), ["program", { channelId: "channel", requestRef: "rprepare", outcome: { admitted: true } }]);
  const nornNo = routeFixture({ providerId: "x", actionId: "publish_video", heldFor: "rprepare", denied: true });
  assert.equal((await nornNo.request("POST", { decision: "disallow" })).status, 200);
  assert.deepEqual(nornNo.calls.find(c => c[0] === "program"), ["program", { channelId: "channel", requestRef: "rprepare", outcome: { declined: "A Space admin declined it" } }]);
});
