import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import * as protocol from "@xmatrix/protocol";
import { ControlError } from "@xmatrix/db";
import { AuthFailure, PermissionFailure } from "../src/index-shared.ts";
import { transientError } from "../src/error-contract.ts";
import { readBoundedRequestBody } from "../src/request-body.ts";
import { privateResponse } from "../src/private-response.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { connectorActionCatalog } from "../src/connectors/action-catalog.ts";
import { connectorForCommand } from "../src/connectors/registry.ts";
import { ConnectorRemedy, ProviderRequestError, providerTimeout } from "../src/connectors/http.ts";
import * as metering from "../src/usage-cost-metering.ts";
import { runCliCommand } from "../src/cli-commands.ts";
import { CONNECTOR_CALL_COMMAND } from "../src/cli-commands-call.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { connectionCredentialsDouble } from "./support/connection-credentials-double.mjs";
import { commandMailAttachments } from "../src/connectors/gmail-attachments.ts";
import { providerEgress } from "../src/connectors/provider-egress.ts";

const loadRoute = await compileCommonJsSourceModule(new URL("../src/index-routes-connector-call.ts", import.meta.url));
const loadExecutor = await compileCommonJsSourceModule(new URL("../src/connectors/connector-commands.ts", import.meta.url));
const loadSupport = await compileCommonJsSourceModule(new URL("../src/connectors/command-support.ts", import.meta.url));
const id = "18f2a9c0d1e2b3a4";
const privateText = "private mail code 654321 https://example.test/verify?token=fixture-private";
const gmail = text => ({ body: { status: 200, data: { payload: { mimeType: "text/plain",
  body: { data: Buffer.from(text).toString("base64url") } } } } });

// This boundary runs the actual Gmail executor. Authorities are explicit ports:
// their own PostgreSQL tests own membership, registration and grant validation.
// Here we protect private response delivery, policy admission, and masking
// before result persistence, which public Channel-command tests cannot see.
function fixture({ mode = null, failAtAuthorization, authorizationError, otherMailbox = false, noMailbox = false, changeConnection = false, retry,
  receiptRefusal, appendError, appendResponse, inferredWorkBlockId, providerId = "gmail", stored } = {}) {
  const checks = [], reports = [], refused = [], policies = [], appends = [], recorded = [], persisted = [], privateRecords = [];
  let scopes = 0;
  const run = { runId: "run-alpha", instanceId: "instance-alpha", agentId: "agent-alpha", channelId: "channel-alpha",
    ownerUserId: "member", spaceId: "space", executionKey: "execution-alpha" };
  const credentials = stored ?? { composioApiKey: "fixture-key", ...(noMailbox ? {} : { mailboxes: JSON.stringify([
    { account: "ca_fixture", address: "me@example.com", owner: otherMailbox ? "user:other" : "user:member" },
  ]) }) };
  const append = async (_env, channelId, command) => {
    assert.equal(channelId, run.channelId); appends.push(command);
    if (appendError && appends.length === 1) throw appendError;
    if (appendResponse) return appendResponse(appends.length, command);
    return Response.json({});
  };
  const recordResult = async (_env, input) => {
    assert.equal(input.channelId, run.channelId);
    if (receiptRefusal) {
      const response = receiptRefusal();
      const body = await response.json().catch(() => ({}));
      throw new ControlError(body.code ?? "message_authority_unavailable", response.status, body.error ?? "Receipt refused", Boolean(body.retryable));
    }
    recorded.push(input);
  };
  const support = loadSupport(name => ({
    "@xmatrix/protocol": protocol,
    "../command-result": { recordCommandResult: recordResult },
    "../apps": { appCommand: async (_env, kind, input) => { persisted.push({ kind, input }); },
      usableAppConnections: async (_env, input) => {
        assert.equal(input.channelId, run.channelId); assert.equal(input.actorUserId, run.ownerUserId);
        return [{ providerId, status: "configured", id: changeConnection && ++scopes >= 3 ? "replaced" : "connection" }];
      } },
    "../space-reads": { getChannel: async () => ({ channel: { spaceId: "space" } }) },
    "@xmatrix/db": { ControlError },
    "../product-message-append": { dispatchProductMessageAppend: append },
    "./agent-caller": { callingAgentOf: async () => ({ name: "claude", harness: "claude" }) },
  })[name]);
  const executor = loadExecutor(name => ({
    "@xmatrix/protocol": protocol,
    "./action-catalog": { connectorActionCatalog },
    "./agent-caller": { agentRegistrationOf: async () => ({ ownerUserId: "member", machineId: "machine", harness: "codex" }) },
    "../app-connectors": { getAppConnectorProvider: providerId => protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === providerId) },
    "./command-support": support,
    "./credentials": { connectorPermissionRepository: () => ({ mode: async input => { policies.push(input); return mode; } }) },
    "./connection-credentials": connectionCredentialsDouble(async () => credentials),
    "./gmail-attachments": { commandMailAttachments },
    "./provider-egress": { providerEgress },
    "./http": { ConnectorRemedy, ProviderRequestError, providerTimeout },
    "../usage-cost-metering": metering,
  })[name] ?? {});
  const app = new Hono();
  loadRoute(name => ({
    "@xmatrix/protocol": protocol, "@xmatrix/db": { ControlError },
    "./private-response": { privateResponse },
    "./apps": { appExecutionRetry: async (_env, input) => {
      assert.deepEqual(input, { spaceId: "space", executionId: "execution-1", actorUserId: "member" }); return retry; } },
    "./index-shared": { AuthFailure, PermissionFailure, readBoundedRequestBody, requireHumanAuth: user => user,
      transientError,
      requireAuth: async request => request.headers.get("authorization") === "Bearer human" ? { id: "member" }
        : { id: "member", agentRun: run },
      requestErrorResponse: (c, error) => { reports.push(error.message); refused.push(error);
        return c.json({ error: error.message }, 403); } },
    "./agent-run-channel-delegation": { requireAgentRunChannelDelegation: async (_env, caller, channels) => {
      assert.equal(caller, run); assert.deepEqual(channels, []); checks.push(caller.runId);
      if (checks.length === failAtAuthorization) throw authorizationError ?? new PermissionFailure("Run access revoked");
    } },
    "./connectors/action-parse": { parseActionCommand },
    "./connectors/action-catalog": { connectorActionCatalog },
    "./connectors/registry": { connectorForCommand },
    "./connectors/connector-commands": executor,
    "./connectors/http": { ConnectorRemedy, ProviderRequestError },
    "./connectors/command-support": support,
    "./connectors/private-result-content": { writeConnectorPrivateResult: async (_env, record) => { privateRecords.push(record); } },
    "./product-message-append": { dispatchProductMessageAppend: append },
    "./channel-messages": { inferAgentRunWorkBlockId: async () => inferredWorkBlockId },
    "./app-connectors": { getAppConnectorProvider: providerId => protocol.APP_CONNECTOR_PROVIDER_MANIFESTS.find(p => p.id === providerId) },
  })[name]).registerConnectorCallRoutes(app);
  return { checks, reports, refused, policies, appends, recorded, persisted, privateRecords,
    retry: () => app.request("/api/spaces/space/app-executions/execution-1/retry",
      { method: "POST", headers: { authorization: "Bearer human" } }, {}),
    request: (body, token = "agent") => app.request(protocol.HUB_ROUTES.connector_call,
    { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify({ resultVisibility: "private", ...body }) }, {}) };
}

test("private CLI call sends arguments directly and prints only its own result", async () => {
  const calls = [];
  const call = async (...args) => { calls.push(args); return { summary: privateText }; };
  const output = await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", `@gmail:read:${id}`, "--private", "--json"], call);
  assert.deepEqual(calls, [["POST", protocol.HUB_ROUTES.connector_call, { command: `@gmail:read:${id}`, resultVisibility: "private" }]]);
  assert.equal(JSON.parse(output.stdout).summary, privateText);
  assert.match((await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", "--help"], call)).stdout, /calling Agent and its Human owner/);
  assert.equal(calls.length, 1, "help never runs an action");
  const invalid = await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", `@gmail:read:${id}`, "--private", "--public"], call);
  assert.equal(invalid.exitCode, 2);
  assert.equal(calls.length, 1, "conflicting flags never run an action");
});

test("CLI calls are public unless --private is explicit", async () => {
  for (const flags of [[], ["--public"]]) {
    const calls = [];
    await runCliCommand([CONNECTOR_CALL_COMMAND], {}, ["call", `@gmail:read:${id}`, ...flags],
      async (...args) => { calls.push(args); return { summary: "ok" }; });
    assert.deepEqual(calls, [["POST", protocol.HUB_ROUTES.connector_call, { command: `@gmail:read:${id}`, resultVisibility: "public" }]]);
  }
});

test("normal and private calls record the same invocation; only the private Channel/history result is masked", async () => {
  for (const visibility of ["public", "private"]) {
    const f = fixture();
    const command = `@gmail:read:${id}`;
    const { result } = await fetched([gmail(privateText)], () => f.request({ command, resultVisibility: visibility }));
    assert.equal(result.status, 200, await result.clone().text());
    assert.match((await result.json()).summary, /654321.*fixture-private/);
    assert.equal(f.checks.length, 4, "Run access is rechecked after provider I/O and owner-only storage, before return");
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal(f.appends.length, 1, "recorded call owns its receipt via commandResult without appending a second chat row");
    assert.equal(f.appends[0].body, command);
    assert.deepEqual(f.appends[0].principal, { kind: "agent", id: "agent-alpha", agentSpaceId: "space" });
    assert.equal(f.appends[0].agentRunProof.runId, "run-alpha");
    assert.equal(f.recorded.length, 1);
    assert.equal(f.recorded[0].messageId, f.appends[0].messageId);
    const receipt = f.recorded[0].entry.connectorReceipt;
    assert.equal(f.privateRecords.length, visibility === "private" ? 1 : 0);
    if (visibility === "private") {
      assert.equal(f.privateRecords[0].ownerUserId, "member");
      assert.equal(f.privateRecords[0].messageId, receipt.id);
      assert.match(f.privateRecords[0].detail, /654321.*fixture-private/);
      assert.equal(receipt.privateOwnerUserId, "member");
    }
    const history = f.persisted.find(row => row.kind === "finalize-execution").input;
    assert.equal(history.status, "completed");
    for (const output of [receipt.body, JSON.stringify(f.persisted)]) {
      if (visibility === "private") {
        assert.match(output, /Result: \[hidden — private call\]/);
        assert.doesNotMatch(output, /654321|fixture-private|example\.test\/verify/);
      } else assert.match(output, /654321.*fixture-private/);
    }
  }
});

test("private failure details reach the caller while Channel and execution history retain a masked failure", async () => {
  const f = fixture();
  const { result } = await fetched([{ body: { status: 403, data: { error: { message: privateText } } } }],
    () => f.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(result.status, 403);
  assert.match(await result.text(), /654321/);
  assert.equal(f.appends.length, 1);
  assert.equal(f.recorded.length, 1);
  assert.match(f.recorded[0].entry.connectorReceipt.body, /blocked; Result: \[hidden — private call\]/);
  assert.doesNotMatch(JSON.stringify([f.appends, f.recorded, f.persisted, f.reports]), /654321|fixture-private/);
  assert.equal(f.persisted.find(row => row.kind === "finalize-execution").input.status, "blocked");
});

test("a private failure keeps the Hub's own next step, which carries no provider data", async () => {
  const f = fixture({ noMailbox: true });
  const { result, calls } = await fetched([], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(result.status, 403); assert.equal(calls.length, 0);
  assert.match(f.recorded[0].entry.connectorReceipt.body, /blocked; save mailboxes in Apps → Gmail → Credentials\./);
  assert.equal(f.persisted.find(row => row.kind === "finalize-execution").input.reason, "save mailboxes in Apps → Gmail → Credentials");
  assert.doesNotMatch(JSON.stringify([f.appends, f.recorded, f.persisted]), /hidden — private call/);
  const finalized = f.persisted.find(row => row.kind === "finalize-execution").input;
  assert.equal(finalized.remedy, "reconnect", "a missing mailbox is fixed by connecting one");
  const recorded = f.persisted.find(row => row.kind === "record-execution").input;
  assert.equal(recorded.retryCommand, `@gmail:read:${id}`);
  assert.equal(recorded.resultVisibility, "private");
  assert.equal(recorded.requestedByAgent, "claude", "an Agent's call names the Agent that made it");
  assert.equal(recorded.requestedByAgentHarness, "claude");
});

test("the person a private read ran for runs it again from its row; the result returns to them alone", async () => {
  const f = fixture({ retry: { channelId: "channel-alpha", requestedBy: "member", command: `@gmail:read:${id}`, visibility: "private" } });
  const { result } = await fetched([gmail(privateText)], () => f.retry());
  assert.equal(result.status, 200, await result.clone().text());
  assert.match((await result.json()).summary, /654321/);
  assert.equal(f.appends.length, 1);
  assert.equal(f.appends[0].body, `@gmail:read:${id}`);
  assert.deepEqual(f.appends[0].principal, { kind: "user", id: "member" });
  assert.equal(f.appends[0].agentRunProof, undefined);
  assert.match(f.recorded[0].entry.connectorReceipt.body, /completed; Result: \[hidden — private call\]/);
  assert.equal(f.privateRecords[0].ownerUserId, "member");
  assert.doesNotMatch(JSON.stringify(f.persisted), /654321/);
});

test("only a read runs again, and a private one only for the person it ran for", async () => {
  for (const [retry, status] of [
    [{ channelId: "channel-alpha", requestedBy: "other", command: `@gmail:read:${id}`, visibility: "private" }, 403],
    [{ channelId: "channel-alpha", requestedBy: "member" }, 409],
  ]) {
    const f = fixture({ retry });
    const { result, calls } = await fetched([], () => f.retry());
    assert.equal(result.status, status); assert.equal(calls.length, 0); assert.deepEqual(f.appends, []);
  }
});

test("result visibility is strictly typed and cannot be coerced into a public result", async () => {
  for (const resultVisibility of [["private"], null, true, "invalid", undefined]) {
    const f = fixture();
    const { result, calls } = await fetched([], () => f.request({ command: `@gmail:read:${id}`, resultVisibility }));
    assert.equal(result.status, 400); assert.equal(calls.length, 0); assert.deepEqual(f.appends, []);
  }
});

test("private reads stay available in every app mode, never write, and respect mailbox ownership", async () => {
  for (const mode of ["read", "ask", "write"]) {
    const f = fixture({ mode });
    const { result, calls } = await fetched([gmail(privateText)], () => f.request({ command: `@gmail:read:${id}` }));
    assert.equal(result.status, 200); assert.equal(calls.length, 1);
  }
  for (const command of ["@gmail:send:other@example.com Subject\nBody", "@gmail:policy:read allow", "@gmail:subscribe:*"]) {
    const f = fixture();
    const { result, calls } = await fetched([], () => f.request({ command }));
    assert.ok(result.status >= 400); assert.equal(calls.length, 0);
  }
  const { result, calls } = await fetched([], () => fixture({ otherMailbox: true }).request({ command: `@gmail:read:${id}` }));
  assert.equal(result.status, 403); assert.equal(calls.length, 0);
});

test("Run or connection revocation withholds both successful and failed in-flight private reads", async () => {
  for (const options of [{ failAtAuthorization: 3 }, { failAtAuthorization: 4 }, { changeConnection: true }]) {
    for (const response of [gmail(privateText), { body: { status: 403, data: { error: { message: privateText } } } }]) {
      const f = fixture(options);
      const { result, calls } = await fetched([response], () => f.request({ command: `@gmail:read:${id}` }));
      assert.equal(result.status, 403); assert.equal(calls.length, 1);
      assert.doesNotMatch(await result.text(), /654321|fixture-private/);
    }
  }
});

test("caller scope is server-owned; human, spoofed identity, malformed and oversized requests never reach a provider", async () => {
  for (const [body, token, status] of [[{ command: `@gmail:read:${id}` }, "human", 403],
    [{ command: `@gmail:read:${id}`, channelId: "other-channel" }, "agent", 400],
    [{ command: `@gmail:read:${id}`, runId: "run-beta" }, "agent", 400],
    ["not JSON", "agent", 400], [{ command: "x".repeat(33 * 1024) }, "agent", 413]]) {
    const { result, calls } = await fetched([], () => fixture().request(body, token));
    assert.equal(result.status, status); assert.equal(calls.length, 0);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
  }
});

test("a command that runs only as a Channel message says to send it; nothing is recorded or called", async () => {
  for (const [command, error] of [
    ["@github:subscribe:LambdaLabsHQ/xmatrix", /^@github:subscribe runs only as a Channel message; write it inside ⟦say⟧ … ⟦\/say⟧ instead of xmatrix call$/u],
    ["@github:not_an_action:LambdaLabsHQ/xmatrix", /^Unknown connector action$/u],
    ["@nothing:read:1", /^Unknown connector action$/u]]) {
    const f = fixture();
    const { result, calls } = await fetched([], () => f.request({ command }));
    assert.equal(result.status, 400, command);
    assert.match((await result.json()).error, error);
    assert.equal(calls.length, 0); assert.deepEqual(f.appends, []); assert.deepEqual(f.persisted, []);
  }
});

test("provider failures remain caller-only; unexpected errors cannot enter error reports with private content", async () => {
  for (const response of [{ body: { status: 403, data: { error: { message: privateText } } } }, { error: new Error(privateText) }]) {
    const f = fixture();
    const { result } = await fetched([response], () => f.request({ command: `@gmail:read:${id}` }));
    assert.ok(result.status >= 400);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.ok(f.reports.every(report => !report.includes("654321") && !report.includes("fixture-private")));
  }
});

test("XMATRIX-HUB-EW: a provider that outran its time bound is an ordinary connector failure, not an xMatrix outage", async () => {
  for (const visibility of ["public", "private"]) {
    const f = fixture();
    // The Workers runtime marks a fetch aborted by its timeout signal `retryable`, which read as a Durable Object restart.
    const timeout = Object.assign(new DOMException("The operation was aborted due to timeout", "TimeoutError"), { retryable: true });
    const { result } = await fetched([{ error: timeout }], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: visibility }));
    assert.equal(result.status, 504);
    assert.deepEqual(await result.json(), { error: "the provider did not answer in time" });
    assert.deepEqual(f.refused, [], "the timeout never reaches the Hub's error reporting");
    assert.match(f.recorded[0].entry.connectorReceipt.body, /failed; the provider did not answer in time\./, "the receipt says why, unmasked: it carries no provider data");
    const finalized = f.persisted.find(row => row.kind === "finalize-execution").input;
    assert.equal(finalized.status, "failed");
    assert.equal(finalized.reason, "the provider did not answer in time");
  }
});

test("XMATRIX-HUB-AH: a receipt the message authority refused as retryable stays its retryable refusal", async () => {
  const f = fixture({ receiptRefusal: () => Response.json({ error: "PostgreSQL message authority is unavailable",
    code: "postgres_message_authority_unavailable", retryable: true }, { status: 503 }) });
  await fetched([gmail(privateText)], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(f.refused.length, 1);
  const [error] = f.refused;
  assert.ok(error instanceof ControlError, "the Hub's own refusal is not masked as an unexpected private failure");
  assert.equal(error.status, 503);
  assert.equal(error.code, "postgres_message_authority_unavailable");
  assert.equal(error.retryable, true);
  assert.doesNotMatch(error.message, /654321|fixture-private/);
});

test("XMATRIX-HUB-AH: a connector write that met a retryable PostgreSQL outage keeps its retryable answer", async () => {
  const outage = new Error("Query read timeout");
  const f = fixture({ appendError: outage });
  await fetched([gmail(privateText)], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(f.refused.length, 1);
  assert.equal(f.refused[0], outage, "a retryable outage is not masked as an unexplained private failure");
  assert.ok(!f.reports.includes("Private connector call failed"));
});

test("XMATRIX-HUB-AH: an unexpected connector failure names its class, never its text", async () => {
  const f = fixture({ appendError: new TypeError(privateText) });
  await fetched([gmail(privateText)], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(f.refused.length, 1);
  assert.equal(f.refused[0].message, "Private connector call failed");
  assert.equal(f.refused[0].name, "PrivateConnectorCallError(TypeError)");
  assert.ok(f.reports.every(report => !report.includes("654321") && !report.includes("fixture-private")));
});

test("XMATRIX-HUB-EV: post-provider authorization outages keep their retryable refusal and unexpected errors stay masked", async () => {
  const providerDown = { body: { status: 502, data: { error: { message: "upstream failed" } } } };
  const outage = new Error("Query read timeout");
  const retryableControl = new ControlError("space_placement_unavailable", 503, "Space placement is moving", true);
  for (const error of [outage, retryableControl]) {
    const f = fixture({ failAtAuthorization: 3, authorizationError: error });
    await fetched([providerDown], () => f.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
    assert.equal(f.refused.length, 1);
    assert.equal(f.refused[0], error, "retryable authorization outage is preserved instead of masked as Caller access is unavailable");
    assert.ok(!f.reports.includes("Caller access is unavailable"));
  }
  const unexpected = fixture({ failAtAuthorization: 3, authorizationError: new TypeError(privateText) });
  await fetched([providerDown], () => unexpected.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(unexpected.refused.length, 1);
  assert.equal(unexpected.refused[0].name, "PrivateConnectorCallError(TypeError)");
  assert.ok(unexpected.reports.every(report => !report.includes("654321") && !report.includes("fixture-private")));
});

test("a write whose result is the caller's own capability runs only as a call and is always masked in the Channel", async () => {
  const session = "https://androidpublisher.googleapis.com/resumable/upload/androidpublisher/v3/applications/sh.xmatrix.app/edits/e1/bundles?uploadType=resumable&upload_id=CAPABILITY";
  const command = '@googleplay:api_upload:edits.bundles.upload {"path":{"packageName":"sh.xmatrix.app","editId":"e1"},"size":1234}';
  const play = { providerId: "googleplay", stored: { oauthToken: "play-access" } };
  const f = fixture(play);
  const { result, calls } = await fetched([{ raw: "", headers: { location: session } }], () => f.request({ command, resultVisibility: "public" }));
  assert.equal(result.status, 200, await result.clone().text());
  assert.match((await result.json()).summary, /upload_id=CAPABILITY/u);
  assert.equal(calls.length, 1);
  assert.equal(f.privateRecords.length, 1, "the caller asked for a public result and still got a masked one");
  assert.doesNotMatch(JSON.stringify([f.recorded, f.persisted]), /CAPABILITY/u);
  assert.match(f.recorded[0].entry.connectorReceipt.body, /hidden — private call/u);
  // Where a write needs approval there is nobody to approve a call, so it does not run.
  const asked = fixture({ ...play, mode: "ask" });
  const refused = await fetched([], () => asked.request({ command }));
  assert.equal(refused.result.status, 403);
  assert.equal(refused.calls.length, 0);
});

test("agent connector reads automatically anchor to the inferred work block and retry cleanly on stale anchor", async () => {
  const anchored = fixture({ inferredWorkBlockId: "work-block-1" });
  const { result: okRes } = await fetched([gmail(privateText)],
    () => anchored.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(okRes.status, 200, await okRes.clone().text());
  assert.equal(anchored.appends.length, 1);
  assert.equal(anchored.appends[0].underMessageId, "work-block-1");
  assert.equal(anchored.appends[0].residual.appMetadata.subjectBlockId, "work-block-1");

  const stale = fixture({
    inferredWorkBlockId: "stale-work-block",
    appendResponse: (attempt) => attempt === 1
      ? Response.json({ error: "Anchor missing" }, { status: 404 })
      : Response.json({}),
  });
  const { result: retryRes } = await fetched([gmail(privateText)],
    () => stale.request({ command: `@gmail:read:${id}`, resultVisibility: "private" }));
  assert.equal(retryRes.status, 200, await retryRes.clone().text());
  assert.equal(stale.appends.length, 2);
  assert.equal(stale.appends[0].underMessageId, "stale-work-block");
  assert.equal(stale.appends[1].underMessageId, undefined);
  assert.equal(stale.appends[1].residual.appMetadata.subjectBlockId, undefined);
});
