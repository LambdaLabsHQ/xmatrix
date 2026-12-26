import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { resolveMessageWorkTarget } from "@xmatrix/db";
import { recordMessageAskAtAppend } from "../../db/dist/message-asks.js";
import {
  DOC_AI_SETUP_TOOL_NAMES,
  connectorReceiptFixesOf,
  hasXMatrixAiMention,
  settingsCardOf,
  XMATRIX_AI_HMAC_SIGNATURE_HEADER,
  XMATRIX_AI_HMAC_TIMESTAMP_HEADER,
  XMATRIX_AI_PROTOCOL_HEADER,
  XMATRIX_AI_PROTOCOL_VERSION,
  XMATRIX_AI_REPLY_MESSAGE_KIND,
  XMATRIX_AI_SIGNATURE_HEADER,
} from "@xmatrix/protocol";
import {
  buildDocAiGatewayAuthHeaders,
  createDocAiGateway,
  createNoopDocAiGateway,
  DocAiGatewayError,
} from "../src/doc-ai-gateway";
import {
  createFailClosedDocAiLedger,
  createUnmeteredDocAiLedger,
  DocAiLedgerError,
} from "../src/doc-ai-ledger";
import { prepareDocAiTurn } from "../src/doc-ai-orchestrator";
import { createHubDocAiToolExecutor, resolveWorkerOnlineStatus } from "../src/doc-ai-tools";
import { registerDocAiRoutes } from "../src/index-routes-doc-ai";
import { guideAgentlessMessage } from "../src/index-routes-welcome";
import { dispatchProductMessageLaunches, startNewConversation } from "../src/product-message-post-commit";
import { ALLOWANCE_RULES, consumeDurableWindowQuotas } from "../src/request-allowance";
import { SETTINGS_REQUEST_MESSAGE_KIND } from "../src/settings-card";
import { connectorSettingsDomain } from "../src/settings-domain-connector";
import { SETTING_DOMAIN_RESOLVERS } from "../src/settings-domains";
import { runXMatrixAiInFlow } from "../src/xmatrix-ai-flow";

function sseResponse(frames) {
  const payload = frames
    .map(({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join("");
  return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(payload));
      controller.close();
    },
  }), {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });
}

test("createDocAiGateway returns noop disabled gateway when secrets are unset", async () => {
  const gateway = createDocAiGateway({});
  assert.equal(gateway.enabled, false);
  const caps = await gateway.capabilities();
  assert.deepEqual(caps, { tiers: ["auto"], selectModels: [], draining: false });

  await assert.rejects(async () => {
    for await (const _evt of gateway.streamTurn({
      requestId: "r-1",
      idempotencyKey: "k-1",
      runRef: "r-1",
      spaceId: "sp-1",
      spaceRef: "sp-1",
      actorUserId: "u-1",
      accountRef: "u-1",
      plan: "free",
      tier: "auto",
      taskKind: "doc_chat",
      maxCreditsBudget: 10,
      budget: { reservedCredits: 10, maxCredits: 10, pool: "trial" },
      messages: [{ role: "user", content: "hi" }],
    })) {
      // unreachable
    }
  }, (error) => error instanceof DocAiGatewayError && error.code === "doc_ai_not_configured" && error.status === 503);
});

test("buildDocAiGatewayAuthHeaders signs HMAC-SHA256, Ed25519, and Bearer cleanly", async () => {
  const keyPair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", keyPair.privateKey));
  const pkcs8B64 = Buffer.from(pkcs8).toString("base64");

  const headers = await buildDocAiGatewayAuthHeaders({
    env: {
      XMATRIX_AI_GATEWAY_URL: "https://example.invalid",
      XMATRIX_AI_GATEWAY_SECRET: "shared-hmac-secret",
      XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: pkcs8B64,
      XMATRIX_AI_GATEWAY_KEY_ID: "kid-1",
      XMATRIX_AI_SERVICE_TOKEN: "svc-token",
    },
    method: "POST",
    path: "/v1/doc-ai/stream",
    body: '{"hello":"world"}',
    nowSec: 1735000000,
  });

  assert.equal(headers.get(XMATRIX_AI_PROTOCOL_HEADER), XMATRIX_AI_PROTOCOL_VERSION);
  assert.equal(headers.get(XMATRIX_AI_HMAC_TIMESTAMP_HEADER), "1735000000");
  assert.match(headers.get(XMATRIX_AI_HMAC_SIGNATURE_HEADER) ?? "", /^[0-9a-f]{64}$/u);
  assert.match(headers.get(XMATRIX_AI_SIGNATURE_HEADER) ?? "", /^v1; kid=kid-1; t=1735000000; sig=[A-Za-z0-9_-]+$/u);
  assert.equal(headers.get("authorization"), "Bearer svc-token");
});

test("createDocAiGateway parses SSE stream and enforces HTTP 4xx refundable vs 5xx ambiguous", async () => {
  let seenHeaders = null;
  const gateway = createDocAiGateway(
    { XMATRIX_AI_GATEWAY_URL: "https://gateway.example.test", XMATRIX_AI_GATEWAY_SECRET: "top-secret" },
    async (url, init) => {
      seenHeaders = new Headers(init?.headers);
      if (String(url).endsWith("/v1/capabilities")) {
        return Response.json({
          tiers: ["auto", "select"],
          selectModels: [{ id: "pro-1", label: "Flagship", creditHint: "3x" }],
          draining: false,
        });
      }
      return sseResponse([
        { event: "start", data: { requestId: "r-1", tier: "auto", catalogModelId: "auto-v1", priceVersion: "2026-12" } },
        { event: "delta", data: { text: "Hello " } },
        { event: "delta", data: { text: "world" } },
        { event: "done", data: { requestId: "r-1", stopReason: "end_turn", finishReason: "stop", creditsCharged: 7, outcomeHint: "completed" } },
      ]);
    },
  );

  const caps = await gateway.capabilities();
  assert.deepEqual(caps.tiers, ["auto", "select"]);
  assert.equal(caps.selectModels[0]?.id, "pro-1");

  const events = [];
  for await (const evt of gateway.streamTurn({
    requestId: "r-1",
    idempotencyKey: "k-1",
    runRef: "r-1",
    spaceId: "sp-1",
    spaceRef: "sp-1",
    actorUserId: "u-1",
    accountRef: "u-1",
    plan: "business",
    tier: "auto",
    taskKind: "doc_chat",
    maxCreditsBudget: 50,
    budget: { reservedCredits: 50, maxCredits: 50, pool: "standard" },
    messages: [{ role: "user", content: "hi" }],
  })) {
    events.push(evt);
  }
  assert.equal(seenHeaders?.get(XMATRIX_AI_PROTOCOL_HEADER), "2");
  assert.equal(events.length, 4);
  assert.equal(events[3].creditsCharged, 7);

  const badReqGateway = createDocAiGateway(
    { XMATRIX_AI_GATEWAY_URL: "https://gateway.example.test", XMATRIX_AI_SERVICE_TOKEN: "tok" },
    async () => Response.json({ code: "invalid_payload", message: "bad input" }, { status: 400 }),
  );
  await assert.rejects(async () => {
    for await (const _e of badReqGateway.streamTurn({
      requestId: "r-2",
      idempotencyKey: "k-2",
      runRef: "r-2",
      spaceId: "sp-1",
      spaceRef: "sp-1",
      actorUserId: "u-1",
      accountRef: "u-1",
      plan: "business",
      tier: "auto",
      taskKind: "doc_chat",
      maxCreditsBudget: 10,
      budget: { reservedCredits: 10, maxCredits: 10, pool: "standard" },
      messages: [{ role: "user", content: "hi" }],
    })) {
      // unreachable
    }
  }, (err) => err instanceof DocAiGatewayError && err.refundable === true && err.retryable === false);
});

test("prepareDocAiTurn executes multi-step tool loop, clamps credits, and finalizes ledger", async () => {
  const finalized = [];
  const baseLedger = createUnmeteredDocAiLedger();
  const ledger = {
    reserve: (input) => baseLedger.reserve(input),
    async finalize(input) {
      finalized.push(input);
      return baseLedger.finalize(input);
    },
  };

  let callNum = 0;
  const gateway = {
    enabled: true,
    async capabilities() {
      return { tiers: ["auto", "select"], selectModels: [], draining: false };
    },
    async *streamTurn(req) {
      callNum += 1;
      if (callNum === 1) {
        assert.equal(req.maxCreditsBudget, 40);
        assert.deepEqual(req.messages.map((msg) => msg.role), ["user"]);
        assert.match(req.messages[0].content, /"pageId":"p-1"/u);
        assert.ok(req.messages[0].content.endsWith("Update Intro"));
        yield { type: "tool_call", id: "tc-1", name: "page_patch_section", continuation: "eG1hdHJpeA==", arguments: { pageId: "p-1", sectionId: "intro", baseRevision: 3, body: "## Intro\nUpdated" } };
        yield { type: "done", requestId: req.requestId, stopReason: "tool_use", finishReason: "tool_use", creditsCharged: 6, outcomeHint: "completed" };
        return;
      }
      assert.equal(req.maxCreditsBudget, 34);
      assert.deepEqual(req.messages.map((msg) => msg.role), ["user", "assistant", "tool"]);
      assert.equal(req.messages[1].toolCalls[0].continuation, "eG1hdHJpeA==");
      assert.equal(req.messages[2].toolName, "page_patch_section");
      assert.equal(req.messages[2].toolCallId, req.messages[1].toolCalls[0].id);
      yield { type: "delta", text: "Updated the Intro section." };
      yield { type: "done", requestId: req.requestId, stopReason: "end_turn", finishReason: "stop", creditsCharged: 5, outcomeHint: "completed" };
    },
  };

  const prepared = await prepareDocAiTurn({
    requestId: "req-100",
    commandId: "cmd-100",
    spaceId: "sp-1",
    ownerUserId: "owner-1",
    actorUserId: "user-1",
    request: {
      prompt: "Update Intro",
      tier: "auto",
      taskKind: "doc_edit",
      containerKind: "page",
      pageId: "p-1",
      maxCredits: 40,
      history: [],
    },
    gateway,
    ledger,
    executeTool: async (name, args) => {
      assert.equal(name, "page_patch_section");
      assert.ok(!JSON.stringify(args).includes("eG1hdHJpeA=="));
      return {
        ok: true,
        summary: "Updated section `intro` (r4)",
        content: JSON.stringify({ ok: true, pageId: args.pageId, revision: 4 }),
        pageEdit: { pageId: "p-1", sectionId: "intro", revision: 4 },
      };
    },
  });

  const events = [];
  for await (const evt of prepared.stream()) events.push(evt);

  assert.ok(!JSON.stringify(events).includes("eG1hdHJpeA=="));
  assert.deepEqual(events.map((e) => e.type), ["start", "tool_start", "tool_result", "delta", "done"]);
  const done = events.at(-1);
  assert.equal(done.settledCredits, 11);
  assert.equal(done.refundedCredits, 29);
  assert.equal(done.toolCallsCount, 1);
  assert.deepEqual(done.pageEdits, [{ pageId: "p-1", sectionId: "intro", revision: 4 }]);
  assert.equal(finalized.length, 1);
  assert.equal(finalized[0].outcome, "completed");
  assert.equal(finalized[0].actualCreditsCharged, 11);
});

test("prepareDocAiTurn refunds full reserve on pre-inference 4xx and retains on ambiguous 5xx", async () => {
  const outcomes = [];
  async function runFailureCase(id, err) {
    const base = createUnmeteredDocAiLedger();
    const prepared = await prepareDocAiTurn({
      requestId: `req-${id}`,
      commandId: `cmd-${id}`,
      spaceId: "sp-1",
      ownerUserId: "o-1",
      actorUserId: "u-1",
      request: { prompt: "Hi", tier: "auto", taskKind: "doc_chat", maxCredits: 25, history: [] },
      gateway: {
        enabled: true,
        async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
        streamTurn: () => ({ [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(err) }) }),
      },
      ledger: {
        reserve: (input) => base.reserve(input),
        async finalize(input) {
          outcomes.push(input);
          return base.finalize(input);
        },
      },
      executeTool: async () => ({ ok: true, summary: "", content: "{}" }),
    });
    const evts = [];
    for await (const evt of prepared.stream()) evts.push(evt);
    return evts.at(-1);
  }

  const last4xx = await runFailureCase("4xx", new DocAiGatewayError("bad_request", "Rejected before inference", false, true, 400));
  assert.equal(last4xx.type, "error");
  assert.equal(last4xx.settledCredits, 0);
  assert.equal(last4xx.refundedCredits, 25);
  assert.equal(outcomes[0].outcome, "failed_refundable");

  const last5xx = await runFailureCase("5xx", new DocAiGatewayError("upstream_timeout", "Timed out mid-flight", true, false, 504));
  assert.equal(last5xx.type, "error");
  assert.equal(last5xx.settledCredits, 25);
  assert.equal(last5xx.refundedCredits, 0);
  assert.equal(outcomes[1].outcome, "aborted_ambiguous");
});

test("Document AI status only exposes a ready gateway after a signed capability check", async () => {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const env = {
    XMATRIX_MOCK_AUTH_TOKEN: "mock-secret",
    XMATRIX_MOCK_AUTH_USER_ID: "u-1",
    XMATRIX_AI_GATEWAY_URL: "https://gateway.example.test",
    XMATRIX_AI_GATEWAY_KEY_ID: "hub-1",
    XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64"),
  };
  const status = async (reply, bindings = env) => {
    const app = new Hono();
    const calls = [];
    registerDocAiRoutes(app, {
      createGateway: (config) => createDocAiGateway(config, async (url, init) => {
        calls.push({ url, signature: init.headers.get(XMATRIX_AI_SIGNATURE_HEADER) });
        return reply();
      }),
      resolveSpaceOwner: async () => "owner-1",
    });
    const res = await app.request("https://hub.example.test/api/spaces/sp-1/doc-ai/status", {
      headers: { authorization: "Bearer mock-secret" },
    }, bindings);
    assert.equal(res.status, 200);
    if (bindings === env) {
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, "https://gateway.example.test/v1/capabilities");
      assert.match(calls[0].signature, /^v1; kid=hub-1; /);
    } else {
      assert.equal(calls.length, 0);
    }
    return res.json();
  };
  const ready = () => Response.json({ tiers: ["auto", "select"], draining: false });
  assert.equal((await status(ready)).enabled, true);
  for (const reply of [
    () => new Response(null, { status: 401 }),
    () => Response.json({ tiers: [] }),
    () => new Response("unavailable"),
    () => { throw new Error("offline"); },
  ]) {
    assert.equal((await status(reply)).enabled, false);
  }
  const draining = await status(() => Response.json({ tiers: ["auto"], draining: true }));
  assert.equal(draining.enabled, false);
  assert.equal(draining.draining, true);
  assert.equal((await status(ready, { ...env, XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: "invalid" })).enabled, false);
});

test("registerDocAiRoutes surfaces structured 402 before opening SSE and 503 when disabled", async () => {
  const mockEnv = {
    XMATRIX_MOCK_AUTH_TOKEN: "mock-secret",
    XMATRIX_MOCK_AUTH_USER_ID: "u-1",
    XMATRIX_MOCK_AUTH_EMAIL: "u1@example.test",
    XMATRIX_MOCK_AUTH_NAME: "User One",
  };
  const postTurn = (app) => app.fetch(
    new Request("https://hub.example.test/api/spaces/sp-1/doc-ai/turns", {
      method: "POST",
      headers: { authorization: "Bearer mock-secret", "content-type": "application/json" },
      body: JSON.stringify({ prompt: "Summarize" }),
    }),
    mockEnv,
  );

  // Disabled deployment returns enabled: false and 503 on turns.
  const appDisabled = new Hono();
  registerDocAiRoutes(appDisabled, {
    createGateway: () => createNoopDocAiGateway(),
    createLedger: () => createUnmeteredDocAiLedger(),
    resolveSpaceOwner: async () => "owner-1",
  });
  const statusRes = await appDisabled.fetch(
    new Request("https://hub.example.test/api/spaces/sp-1/doc-ai/status", {
      headers: { authorization: "Bearer mock-secret" },
    }),
    mockEnv,
  );
  assert.equal(statusRes.status, 200);
  assert.equal((await statusRes.json()).enabled, false);

  const disabledTurnRes = await postTurn(appDisabled);
  assert.equal(disabledTurnRes.status, 503);
  assert.equal((await disabledTurnRes.json()).code, "doc_ai_not_configured");

  // 402 credit exhaustion returns JSON 402 before any gateway call.
  let gatewayCalled = false;
  const appExhausted = new Hono();
  registerDocAiRoutes(appExhausted, {
    createGateway: () => ({
      enabled: true,
      async capabilities() { return { tiers: ["auto", "select"], selectModels: [], draining: false }; },
      async *streamTurn() {
        gatewayCalled = true;
        yield { type: "delta", text: "never" };
      },
    }),
    createLedger: () => ({
      async reserve() {
        throw new DocAiLedgerError("ai_trial_exhausted", 402, "Trial exhausted");
      },
      async finalize() {
        throw new Error("should not finalize");
      },
    }),
    resolveSpaceOwner: async () => "owner-1",
  });
  const exhaustedRes = await postTurn(appExhausted);
  assert.equal(exhaustedRes.status, 402);
  assert.equal((await exhaustedRes.json()).code, "ai_trial_exhausted");
  assert.equal(gatewayCalled, false);

  // Fail-closed ledger rejects metered calls when Track B ledger is not registered yet.
  await assert.rejects(
    () => createFailClosedDocAiLedger().reserve({
      requestId: "r",
      commandId: "c",
      spaceId: "sp",
      ownerUserId: "o",
      actorUserId: "u",
      tier: "auto",
      reserveCredits: 10,
      maxTaskCapCredits: 10,
    }),
    (err) => err instanceof DocAiLedgerError && err.status === 503 && err.code === "ai_ledger_not_configured",
  );
});

test("Document AI keeps visible blocks in document order and bounds whole JSON results", async () => {
  const { visibleDocumentExcerpt } = await import("../src/channel-document-window");
  const { documentToolResult } = await import("../src/doc-ai-tools");
  const read = messages => documentToolResult("flow", visibleDocumentExcerpt({ messages })).content;
  const text = read([
    { messageId: "a", sequence: 3, body: "Moved" },
    { messageId: "removed", sequence: 2, recalledAt: "2026-11-01", body: "old" },
    { messageId: "deleted", sequence: 4, deletedAt: "2026-11-01", body: "old" },
    { messageId: "b", sequence: 1, body: "Original" },
  ]);
  assert.deepEqual(JSON.parse(text).blocks.map(b => b.blockId), ["a", "b"]);
  const large = read(Array.from({ length: 40 }, (_, i) => ({ messageId: String(i), body: '"'.repeat(1600) })));
  assert.ok(large.length <= 32_000);
  assert.equal(JSON.parse(large).hasEarlier, true);
  assert.equal(JSON.parse(large).blocks.at(-1).blockId, "39");
});

function creditTestInput(streamTurn, ledger = createUnmeteredDocAiLedger()) {
  return {
    requestId: "credit-request", commandId: "credit-command", spaceId: "s", ownerUserId: "o", actorUserId: "a",
    request: { prompt: "Summarize", tier: "auto", taskKind: "doc_chat", history: [] },
    gateway: { enabled: true, streamTurn }, ledger,
    executeTool: async () => assert.fail("unexpected tool"),
  };
}

test("implicit budgets use the reserved balance and duplicate turns never start inference twice", async () => {
  const base = createUnmeteredDocAiLedger();
  let calls = 0;
  const input = creditTestInput(async function* (req) {
    calls++;
    assert.equal(req.maxCreditsBudget, 9);
    assert.equal(req.budget.maxCredits, 9);
    yield { type: "done", creditsCharged: 3, stopReason: "end_turn" };
  }, {
    ...base,
    reserve: (args) => {
      assert.equal(args.allowPartial, true);
      assert.equal(args.reserveCredits, 50);
      return base.reserve({ ...args, reserveCredits: 9 });
    },
  });
  const turn = await prepareDocAiTurn(input);
  await assert.rejects(prepareDocAiTurn({ ...input, requestId: "duplicate" }), (e) => e.status === 409);
  const events = await Array.fromAsync(turn.stream());
  assert.equal(events[0].reservedCredits, 9);
  assert.equal(events.at(-1).refundedCredits, 6);
  assert.deepEqual(await Array.fromAsync(turn.stream()), []);
  await assert.rejects(prepareDocAiTurn({ ...input, requestId: "after" }), (e) => e.status === 409);
  assert.equal(calls, 1);

  await assert.rejects(prepareDocAiTurn({
    ...input, request: { ...input.request, maxCredits: 50 },
    ledger: { async reserve(args) {
      assert.equal(args.allowPartial, false);
      throw new DocAiLedgerError("ai_trial_exhausted", 402, "Insufficient");
    } },
  }), (e) => e.status === 402);
});

test("iterator cancellation settles once before inference, during a delta, and between steps", async () => {
  for (const [frame, expected, credits] of [
    ["start", "failed_refundable", 0],
    ["delta", "aborted_ambiguous", 0],
    ["tool_start", "completed", 6],
  ]) {
    const base = createUnmeteredDocAiLedger();
    const results = [];
    const turn = await prepareDocAiTurn(creditTestInput(async function* () {
      yield { type: "delta", text: "partial" };
      yield { type: "tool_call", id: "tc", name: "page_read", arguments: {} };
      yield { type: "done", stopReason: "tool_use", creditsCharged: 6 };
    }, {
      ...base,
      async finalize(args) { results.push(args); return base.finalize(args); },
    }));
    for await (const event of turn.stream()) {
      if (event.type === frame) break;
    }
    assert.equal(results.length, 1);
    assert.equal(results[0].outcome, expected);
    assert.equal(results[0].actualCreditsCharged, credits);
  }
});

test("a lost settlement acknowledgement reuses the reservation and never invents a receipt", async () => {
  for (const lostBoth of [false, true]) {
    const base = createUnmeteredDocAiLedger();
    const ids = [];
    const turn = await prepareDocAiTurn(creditTestInput(async function* () {
      yield { type: "done", stopReason: "end_turn", creditsCharged: 2 };
    }, {
      ...base,
      async finalize(args) {
        ids.push(args.requestId);
        const result = await base.finalize(args);
        if (lostBoth || !result.replayed) throw new Error("ack lost");
        return result;
      },
    }));
    if (lostBoth) {
      await assert.rejects(Array.fromAsync(turn.stream()), /ack lost/);
    } else {
      const events = await Array.fromAsync(turn.stream());
      assert.equal(events.at(-1).settledCredits, 2);
      assert.equal(events.at(-1).refundedCredits, 48);
    }
    assert.deepEqual(ids, ["credit-request:finalize", "credit-request:finalize"]);
  }
});

test("only explicit zero-cost v2 gateway 5xx rejections refund the reserve", async () => {
  for (const [version, charged, hint, refund, header = XMATRIX_AI_PROTOCOL_HEADER] of [
    ["2", 0, "failed_refundable", 50, "x-xmatrix-ai-protocol"],
    ["2", 0, "failed_refundable", 50], ["2", 3, "failed_refundable", 0],
    ["2", 0, "aborted_ambiguous", 0], ["1", 0, "failed_refundable", 0],
    ["2", undefined, "failed_refundable", 0],
  ]) {
    const gateway = createDocAiGateway(
      { XMATRIX_AI_GATEWAY_URL: "https://gateway.example.test", XMATRIX_AI_SERVICE_TOKEN: "test" },
      async () => Response.json({
        error: { code: "draining", message: "Retry later", retryable: true, creditsCharged: charged, outcomeHint: hint },
      }, { status: 503, headers: { [header]: version } }),
    );
    const turn = await prepareDocAiTurn({ ...creditTestInput(), gateway });
    const error = (await Array.fromAsync(turn.stream())).at(-1);
    assert.equal(error.type, "error");
    assert.equal(error.code, version === "2" ? "draining" : "gateway_http_503");
    assert.equal(error.refundedCredits, refund);
  }
});

test("browser cancellation aborts the gateway and keeps settlement alive through waitUntil", async () => {
  const app = new Hono();
  const base = createUnmeteredDocAiLedger();
  const jobs = [];
  const outcomes = [];
  const started = Promise.withResolvers();
  registerDocAiRoutes(app, {
    resolveSpaceOwner: async () => "owner",
    createLedger: () => ({
      ...base,
      async finalize(args) { outcomes.push(args.outcome); return base.finalize(args); },
    }),
    createGateway: () => ({
      enabled: true,
      async *streamTurn(_req, signal) {
        yield { type: "delta", text: "started" };
        started.resolve();
        await new Promise((resolve) => signal.addEventListener("abort", resolve, { once: true }));
        signal.throwIfAborted();
      },
    }),
  });
  const response = await app.request("https://hub.example.test/api/spaces/sp-1/doc-ai/turns", {
    method: "POST", headers: { authorization: "Bearer mock-secret", "content-type": "application/json" },
    body: JSON.stringify({ prompt: "Summarize" }),
  }, { XMATRIX_MOCK_AUTH_TOKEN: "mock-secret", XMATRIX_MOCK_AUTH_USER_ID: "u-1" },
  { waitUntil: (job) => jobs.push(job) });
  assert.equal(response.status, 200);
  await started.promise;
  await response.body.cancel();
  await Promise.all(jobs);
  assert.deepEqual(outcomes, ["aborted_ambiguous"]);
});

test("zero-AI-credit user completes Flow setup at 0 credits, then hits credit check on business doc query", async () => {
  let reserveCalls = 0;
  let gatewaySetupCalls = 0;
  let gatewayBusinessCalls = 0;
  const zeroCreditLedger = {
    async reserve() {
      reserveCalls += 1;
      throw new DocAiLedgerError("ai_trial_exhausted", 402, "Trial credits exhausted");
    },
    async finalize() {
      throw new Error("should not finalize without reservation");
    },
  };

  const appended = [];
  const fakeAppend = async (_env, _channelId, cmd) => {
    appended.push(cmd);
    return Response.json({ ok: true, sequence: appended.length });
  };

  // 1. Setup mode in Flow via @xmatrix: 0 AI credits, runs the REAL createHubDocAiToolExecutor
  //    for settings_request_card + connectorSettingsDomain, appends an actual actionable Hub
  //    settings card (independent from prose), rejects malformed addresses, and blocks page_read.
  const appendedCards = [];
  const realConnectorDomain = connectorSettingsDomain({
    connections: async () => [],
    readback: async () => ({}),
    save: async () => { throw new Error("unexpected save"); },
    check: async () => { throw new Error("unexpected check"); },
    executions: async () => [],
    verify: async () => { throw new Error("unexpected verify"); },
  });
  const testDomains = { ...SETTING_DOMAIN_RESOLVERS, connector: realConnectorDomain };

  const setupGateway = {
    enabled: true,
    async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
    async *streamTurn(req) {
      gatewaySetupCalls += 1;
      assert.equal(req.taskKind, "setup_guide");
      assert.equal(req.tier, "auto");
      assert.equal(req.budget.reservedCredits, 0);
      assert.equal(req.budget.maxCredits, 0);
      assert.deepEqual(req.tools.map((t) => t.name).sort(), ["settings_request_card", "space_inspect_status"]);
      if (gatewaySetupCalls === 1) {
        // 1a: malformed address must fail without appending a card
        // 1b: canonical connector:github/connect must insert a real actionable Hub settings card
        // 1c: smuggled business tool page_read must be hard-rejected
        yield { type: "tool_call", id: "tc-bad-addr", name: "settings_request_card", arguments: { settings: ["connector:github"] } };
        yield {
          type: "tool_call",
          id: "tc-card",
          name: "settings_request_card",
          arguments: { settings: ["connector:github/connect"], reason: "Connect GitHub for this Space" },
        };
        yield { type: "tool_call", id: "tc-bad", name: "page_read", arguments: { pageId: "secret-doc" } };
        yield { type: "done", requestId: req.requestId, stopReason: "tool_use", finishReason: "tool_use", creditsCharged: 0, outcomeHint: "completed" };
        return;
      }
      const toolResults = req.messages.filter((m) => m.role === "tool");
      assert.equal(toolResults.length, 3);
      assert.equal(toolResults[0].toolName, "settings_request_card");
      assert.equal(toolResults[0].isError, true);
      assert.equal(toolResults[1].toolName, "settings_request_card");
      assert.equal(toolResults[1].isError, undefined);
      const cardReceipt = JSON.parse(toolResults[1].content);
      assert.equal(cardReceipt.ok, true);
      assert.equal(cardReceipt.descriptors[0].control, "connect");
      assert.equal(cardReceipt.descriptors[0].canWrite, true);
      assert.match(cardReceipt.descriptors[0].href, /apps.*github/u);
      assert.equal(toolResults[2].toolName, "page_read");
      assert.equal(toolResults[2].isError, true);
      yield { type: "delta", text: "GitHub connection card is ready in this Flow." };
      yield { type: "done", requestId: req.requestId, stopReason: "end_turn", finishReason: "stop", creditsCharged: 0, outcomeHint: "completed" };
    },
  };

  const setupRes = await runXMatrixAiInFlow(
    {
      env: {},
      channelId: "ch-welcome",
      messageId: "msg-setup-1",
      body: "@xmatrix 帮我连接 GitHub",
      actorUserId: "u-zero",
    },
    {
      createGateway: () => setupGateway,
      createLedger: () => zeroCreditLedger,
      resolveSpace: async () => ({ spaceId: "sp-zero", ownerUserId: "u-zero" }),
      admit: async () => true,
      resolveLocale: async () => "zh",
      createToolExecutor: (ctx) => createHubDocAiToolExecutor({
        ...ctx,
        settingsCardPort: {
          channelInSpace: async () => true,
          domains: testDomains,
          append: async (_env, _ch, cardCmd) => {
            appendedCards.push(cardCmd);
            return appendedCards.length;
          },
        },
      }),
      append: fakeAppend,
    },
  );
  assert.deepEqual(setupRes, { handled: true });
  assert.equal(reserveCalls, 0);
  // Verify the Flow actually received ONE real actionable Hub Settings Card (distinct from the prose reply).
  assert.equal(appendedCards.length, 1);
  const cardMsg = appendedCards[0];
  assert.equal(cardMsg.messageKind, SETTINGS_REQUEST_MESSAGE_KIND);
  assert.equal(cardMsg.residual.appMetadata.xmatrixProvenance, "system_fact");
  assert.equal(cardMsg.residual.appMetadata.xmatrixSystemNotice, true);
  const parsedCard = settingsCardOf(cardMsg.residual.appMetadata);
  assert.ok(parsedCard);
  assert.equal(parsedCard.agentName, "xMatrix AI");
  assert.deepEqual(parsedCard.settings, [{ address: "connector:github/connect" }]);
  const fixes = connectorReceiptFixesOf(cardMsg.residual.appMetadata);
  assert.equal(fixes.length, 1);
  assert.equal(fixes[0].providerId, "github");
  assert.equal(fixes[0].remedy.kind, "reconnect");
  // Verify the prose reply is a separate block under the user's message.
  assert.equal(appended.length, 1);
  assert.equal(appended[0].messageKind, XMATRIX_AI_REPLY_MESSAGE_KIND);
  assert.equal(appended[0].underMessageId, "msg-setup-1");
  assert.match(appended[0].body, /GitHub connection card is ready/);

  // 2. Same 0-credit user through the SAME @xmatrix entry asks to query a business doc -> blocked by ledger BEFORE gateway.
  const businessGateway = {
    enabled: true,
    async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
    async *streamTurn() {
      gatewayBusinessCalls += 1;
      yield { type: "delta", text: "must never run" };
    },
  };

  for (const [idx, prompt] of [
    "@xmatrix 帮我查一下公司定价页",
    "@xmatrix 帮我连接 GitHub 顺便读一下定价文档",
    "@xmatrix 帮我写一封推广邮件",
  ].entries()) {
    const bizRes = await runXMatrixAiInFlow(
      {
        env: {},
        channelId: "ch-welcome",
        messageId: `msg-biz-${idx + 1}`,
        body: prompt,
        actorUserId: "u-zero",
      },
      {
        createGateway: () => businessGateway,
        createLedger: () => zeroCreditLedger,
        resolveSpace: async () => ({ spaceId: "sp-zero", ownerUserId: "u-zero" }),
        admit: async () => true,
        readHistory: async () => [],
        resolveLocale: async () => "zh",
        createToolExecutor: () => async () => assert.fail("tool must not run when credits exhausted"),
        append: fakeAppend,
      },
    );
    assert.deepEqual(bizRes, { handled: true, blockedByCredits: true }, prompt);
  }
  assert.equal(reserveCalls, 3);
  assert.equal(gatewayBusinessCalls, 0);
  assert.equal(appended.length, 4);
  assert.equal(appended[1].messageKind, XMATRIX_AI_REPLY_MESSAGE_KIND);
  assert.match(appended[1].body, /0 Credits/);

  // 3. Tool executor hard-blocks github_repo_read and page_read when restricted to DOC_AI_SETUP_TOOL_NAMES.
  const restrictedExec = createHubDocAiToolExecutor({
    env: {},
    spaceId: "sp-zero",
    authUser: { id: "u-zero", email: "u@example.test", name: "Zero" },
    allowedToolNames: DOC_AI_SETUP_TOOL_NAMES,
  });
  for (const blocked of ["page_read", "page_list", "github_repo_read", "connector_read"]) {
    const res = await restrictedExec(blocked, {});
    assert.equal(res.ok, false);
    assert.match(res.content, /tool_not_allowed/);
  }

  // 4. HTTP route enforces identical split: setup_guide returns 200 at 0 credits, doc_chat returns 402 before gateway.
  const mockEnv = {
    XMATRIX_MOCK_AUTH_TOKEN: "mock-secret",
    XMATRIX_MOCK_AUTH_USER_ID: "u-zero",
    XMATRIX_MOCK_AUTH_EMAIL: "u@example.test",
    XMATRIX_MOCK_AUTH_NAME: "Zero",
  };
  let httpGatewayBusinessCalls = 0;
  const app = new Hono();
  registerDocAiRoutes(app, {
    createGateway: () => ({
      enabled: true,
      async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
      async *streamTurn(req) {
        if (req.taskKind !== "setup_guide") httpGatewayBusinessCalls += 1;
        yield { type: "delta", text: "Setup ready." };
        yield { type: "done", requestId: req.requestId, stopReason: "end_turn", finishReason: "stop", creditsCharged: 0, outcomeHint: "completed" };
      },
    }),
    createLedger: () => zeroCreditLedger,
    resolveSpaceOwner: async () => "u-zero",
  });
  const setupHttpRes = await app.fetch(
    new Request("https://hub.example.test/api/spaces/sp-zero/doc-ai/turns", {
      method: "POST",
      headers: { authorization: "Bearer mock-secret", "content-type": "application/json" },
      body: JSON.stringify({ prompt: "Check my Space status", taskKind: "setup_guide" }),
    }),
    mockEnv,
  );
  assert.equal(setupHttpRes.status, 200);
  const setupHttpText = await setupHttpRes.text();
  assert.match(setupHttpText, /Setup ready\./);
  assert.match(setupHttpText, /"settledCredits":0/);

  const bizHttpRes = await app.fetch(
    new Request("https://hub.example.test/api/spaces/sp-zero/doc-ai/turns", {
      method: "POST",
      headers: { authorization: "Bearer mock-secret", "content-type": "application/json" },
      body: JSON.stringify({ prompt: "Read pricing page", taskKind: "doc_chat" }),
    }),
    mockEnv,
  );
  assert.equal(bizHttpRes.status, 402);
  assert.equal((await bizHttpRes.json()).code, "ai_trial_exhausted");
  assert.equal(httpGatewayBusinessCalls, 0);
});

test("hasXMatrixAiMention matches operational @xmatrix mentions and ignores code/emails/instances", () => {
  assert.equal(hasXMatrixAiMention("@xmatrix check pricing page"), true);
  assert.equal(hasXMatrixAiMention("请 ＠xmatrix-ai 帮我整理一下"), true);
  assert.equal(hasXMatrixAiMention("`@xmatrix` inside inline code"), false);
  assert.equal(hasXMatrixAiMention("```\n@xmatrix in fence\n```"), false);
  assert.equal(hasXMatrixAiMention("email me at hi@xmatrix.page"), false);
  assert.equal(hasXMatrixAiMention("@xmatrix:1 instance ref"), false);
});

test("doc_ai_setup enforces durable per-account daily (30/24h) and weekly (100/7d) quotas", () => {
  const quotas = ALLOWANCE_RULES.doc_ai_setup.durableQuotas;
  assert.ok(Array.isArray(quotas) && quotas.length === 2);
  const DAY = 24 * 60 * 60_000;
  let now = 1_766_600_000_000;
  let history = [];

  // 30 calls within day 1 admitted; 31st refused without recording.
  for (let i = 0; i < 30; i += 1) {
    const res = consumeDurableWindowQuotas(history, quotas, now + i * 1_000);
    assert.equal(res.waitSeconds, 0);
    history = res.next;
  }
  const dayBlocked = consumeDurableWindowQuotas(history, quotas, now + 31_000);
  assert.ok(dayBlocked.waitSeconds > 0);
  assert.equal(dayBlocked.next.length, 30);

  // Days 2, 3 (30 each) + Day 4 (10) reach 100 calls inside 7d; 101st hits weekly cap despite daily headroom.
  for (const [dayOffset, count] of [[1, 30], [2, 30], [3, 10]]) {
    const base = now + dayOffset * DAY + 60_000;
    for (let i = 0; i < count; i += 1) {
      const res = consumeDurableWindowQuotas(history, quotas, base + i * 1_000);
      assert.equal(res.waitSeconds, 0);
      history = res.next;
    }
  }
  assert.equal(history.length, 100);
  const weekBlocked = consumeDurableWindowQuotas(history, quotas, now + 3 * DAY + 120_000);
  assert.ok(weekBlocked.waitSeconds > 3 * 24 * 3600);
  assert.equal(weekBlocked.next.length, 100);

  // After 7 full days pass since day 1, rolling window opens again.
  const reopened = consumeDurableWindowQuotas(history, quotas, now + 7 * DAY + 5_000);
  assert.equal(reopened.waitSeconds, 0);
});

test("resolveMessageWorkTarget prevents duplicate dispatch to existing Workers on @xmatrix messages", async () => {
  const peerQueries = [];
  const fakeTx = {
    async query(q) {
      if (q.name === "message_work_target_agent_mentions_v2") {
        const tokens = q.values[1];
        return tokens.includes("claude") ? [{ name: "claude", handle: "claude" }] : [];
      }
      if (q.name === "message_work_target_human_mentions_v2") return [];
      if (q.name === "message_work_target_peer_v1") {
        peerQueries.push(q.values);
        return [{ instance_id: "claude:1" }];
      }
      return [];
    },
  };

  // 1. @xmatrix alone in a Flow with an active Worker -> mode: "none" (zero delivery, zero resting wake).
  const xmatrixOnly = await resolveMessageWorkTarget(fakeTx, {
    spaceId: "sp-1",
    channelId: "ch-1",
    body: "@xmatrix 帮我连接 GitHub",
    senderKind: "user",
  });
  assert.deepEqual(xmatrixOnly, { mode: "none", targetInstanceId: null });
  assert.equal(peerQueries.length, 0);

  // 2. @xmatrix combined with explicit @claude -> bypass (explicit worker launch path preserved).
  const withWorker = await resolveMessageWorkTarget(fakeTx, {
    spaceId: "sp-1",
    channelId: "ch-1",
    body: "@xmatrix @claude 一起看下",
    senderKind: "user",
  });
  assert.deepEqual(withWorker, { mode: "bypass" });

  // 3. Normal human follow-up without @xmatrix -> all_live (existing active Worker fast path unchanged).
  const normalFollowUp = await resolveMessageWorkTarget(fakeTx, {
    spaceId: "sp-1",
    channelId: "ch-1",
    body: "把刚才的报错修一下",
    senderKind: "user",
  });
  assert.deepEqual(normalFollowUp, { mode: "all_live", targetInstanceId: null });
  assert.equal(peerQueries.length, 1);
});

test("explicit BYO summon failure never invokes commercial AI, and explicit @xmatrix surfaces limit/outage feedback", async () => {
  // 1. `@codex 帮我读定价页` with summon: true (no registered BYO Worker) -> 0 reserves, 0 gateway calls, static BYO guidance only.
  let aiInvocations = 0;
  let reserveCalls = 0;
  let gatewayCalls = 0;
  const staticSteps = [];
  const handled = await guideAgentlessMessage(
    {},
    { channelId: "ch-1", messageId: "m-codex-1", body: "@codex 帮我读定价页", actorUserId: "u-1", summon: true },
    {
      resolveSpaceId: async () => "sp-1",
      listHandles: async () => [],
      runAi: async (aiInput) => {
        aiInvocations += 1;
        return runXMatrixAiInFlow(aiInput, {
          createGateway: () => ({
            enabled: true,
            async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
            async *streamTurn() { gatewayCalls += 1; yield { type: "delta", text: "nope" }; },
          }),
          createLedger: () => ({
            async reserve() { reserveCalls += 1; throw new Error("must not reserve"); },
            async finalize() { throw new Error("must not finalize"); },
          }),
        });
      },
      readLocale: async () => ({ displayLocale: "zh" }),
      appendStep: async (_env, step) => { staticSteps.push(step); },
    },
  );
  assert.equal(handled, true);
  assert.equal(aiInvocations, 0);
  assert.equal(reserveCalls, 0);
  assert.equal(gatewayCalls, 0);
  assert.equal(staticSteps.length, 1);
  assert.equal(staticSteps[0].stage, "connect-agents");

  // 2. Explicit @xmatrix encountering disabled gateway or rate limit posts inline Flow feedback (never silently dropped).
  const feedbackMsgs = [];
  const appendFeedback = async (_env, _ch, cmd) => {
    feedbackMsgs.push(cmd);
    return Response.json({ ok: true, sequence: feedbackMsgs.length });
  };

  const disabledRes = await runXMatrixAiInFlow(
    { env: {}, channelId: "ch-1", messageId: "m-dis", body: "@xmatrix 你能干什么？", actorUserId: "u-1", explicitMention: true },
    { createGateway: () => createNoopDocAiGateway(), append: appendFeedback },
  );
  assert.deepEqual(disabledRes, { handled: true, reason: "disabled" });
  assert.equal(feedbackMsgs.length, 1);
  assert.equal(feedbackMsgs[0].messageKind, XMATRIX_AI_REPLY_MESSAGE_KIND);
  assert.match(feedbackMsgs[0].body, /暂未启用/);

  const limitedRes = await runXMatrixAiInFlow(
    { env: {}, channelId: "ch-1", messageId: "m-lim", body: "@xmatrix What can you do?", actorUserId: "u-1", explicitMention: true },
    {
      createGateway: () => ({ enabled: true, async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; }, async *streamTurn() {} }),
      resolveSpace: async () => ({ spaceId: "sp-1", ownerUserId: "u-1" }),
      resolveLocale: async () => "en",
      admit: async () => false,
      append: appendFeedback,
    },
  );
  assert.deepEqual(limitedRes, { handled: true, reason: "rate_limited" });
  assert.equal(feedbackMsgs.length, 2);
  assert.match(feedbackMsgs[1].body, /rate limit/i);

  // 2b. Stream mid-flight error after partial delta MUST NOT publish the truncated half-sentence as a normal reply.
  const runPartialStreamError = (messageId, explicitMention, partialText) => runXMatrixAiInFlow(
    { env: {}, channelId: "ch-1", messageId, body: explicitMention ? "@xmatrix 你能干什么？" : "你能干什么？", actorUserId: "u-1", explicitMention },
    {
      createGateway: () => ({
        enabled: true,
        async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
        async *streamTurn() {
          yield { type: "delta", text: partialText };
          yield { type: "error", code: "upstream_unavailable", message: "stream cut", retryable: true, creditsCharged: 0, outcomeHint: "failed_refundable" };
        },
      }),
      resolveSpace: async () => ({ spaceId: "sp-1", ownerUserId: "u-1" }),
      resolveLocale: async () => "zh",
      admit: async () => true,
      createToolExecutor: () => async () => ({ ok: true, summary: "", content: "{}" }),
      append: appendFeedback,
    },
  );
  const partialErrRes = await runPartialStreamError("m-partial-err", true, "我可以帮你做一半结果中断");
  assert.deepEqual(partialErrRes, { handled: true, reason: "error" });
  assert.equal(feedbackMsgs.length, 3);
  assert.doesNotMatch(feedbackMsgs[2].body, /我可以帮你做一半/);
  assert.match(feedbackMsgs[2].body, /暂时无法完成/);

  const quietPartialErr = await runPartialStreamError("m-partial-err-quiet", false, "半截脏输出");
  assert.deepEqual(quietPartialErr, { handled: false, reason: "error" });
  assert.equal(feedbackMsgs.length, 3);

  // 3. Zero-credit user asking capability/connector setup questions (Slack/Gmail/Calendar/What can you do) -> 0 reserves.
  let setupTurns = 0;
  for (const [i, prompt] of [
    "你能干什么？",
    "@xmatrix What can you do?",
    "@xmatrix 连接 Slack",
    "@xmatrix 连接 Gmail",
    "@xmatrix 连接 Google Calendar",
  ].entries()) {
    const res = await runXMatrixAiInFlow(
      { env: {}, channelId: "ch-1", messageId: `m-setup-app-${i}`, body: prompt, actorUserId: "u-zero", explicitMention: true },
      {
        createGateway: () => ({
          enabled: true,
          async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
          async *streamTurn(req) {
            setupTurns += 1;
            assert.equal(req.taskKind, "setup_guide", prompt);
            assert.equal(req.budget.reservedCredits, 0, prompt);
            yield { type: "delta", text: "OK" };
            yield { type: "done", requestId: req.requestId, stopReason: "end_turn", finishReason: "stop", creditsCharged: 0, outcomeHint: "completed" };
          },
        }),
        createLedger: () => ({
          async reserve() { throw new Error(`must not reserve credits for setup prompt: ${prompt}`); },
          async finalize() { throw new Error("must not finalize"); },
        }),
        resolveSpace: async () => ({ spaceId: "sp-1", ownerUserId: "u-zero" }),
        resolveLocale: async () => "zh",
        admit: async () => true,
        createToolExecutor: () => async () => ({ ok: true, summary: "", content: "{}" }),
        append: appendFeedback,
      },
    );
    assert.deepEqual(res, { handled: true }, prompt);
  }
  assert.equal(setupTurns, 5);

  // 4. Retrying the same clientMessageId/messageId in setup_guide deduplicates via committed reply receipt (0 extra quota/model calls).
  let retryAdmitCalls = 0;
  let retryGatewayCalls = 0;
  const committedIds = new Set();
  const dedupGateway = {
    enabled: true,
    capabilities: async () => ({ tiers: ["auto"], selectModels: [], draining: false }),
    async *streamTurn(req) {
      retryGatewayCalls += 1;
      yield { type: "delta", text: "Setup done once." };
      yield { type: "done", requestId: req.requestId, stopReason: "end_turn", finishReason: "stop", creditsCharged: 0, outcomeHint: "completed" };
    },
  };
  const dedupDeps = {
    createGateway: () => dedupGateway,
    resolveSpace: async () => ({ spaceId: "sp-1", ownerUserId: "u-zero" }),
    resolveLocale: async () => "zh",
    admit: async () => { retryAdmitCalls += 1; return true; },
    replyExists: async (_env, _ch, replyId) => committedIds.has(replyId),
    createToolExecutor: () => async () => ({ ok: true, summary: "", content: "{}" }),
    append: async (_env, _ch, cmd) => {
      committedIds.add(cmd.messageId);
      return Response.json({ ok: true, sequence: committedIds.size });
    },
  };
  const firstSetup = await runXMatrixAiInFlow(
    { env: {}, channelId: "ch-1", messageId: "m-dup-setup", body: "@xmatrix 连接 Slack", actorUserId: "u-zero", explicitMention: true },
    dedupDeps,
  );
  const retrySetup = await runXMatrixAiInFlow(
    { env: {}, channelId: "ch-1", messageId: "m-dup-setup", body: "@xmatrix 连接 Slack", actorUserId: "u-zero", explicitMention: true },
    dedupDeps,
  );
  assert.deepEqual(firstSetup, { handled: true });
  assert.deepEqual(retrySetup, { handled: true });
  assert.equal(retryAdmitCalls, 1);
  assert.equal(retryGatewayCalls, 1);
});

test("zero-Worker ordinary Flow past sequence 5 still routes to front-desk guidance, and @xmatrix skips message_asks", async () => {
  // 1. Sequence 10 in a zero-Worker ordinary Flow (non-welcome) must still reach guideAgentlessMessage.
  const guided = [];
  await dispatchProductMessageLaunches(
    {
      env: {},
      channelId: "ch-ordinary",
      messageId: "m-seq-10",
      body: "帮我连接 GitHub",
      actorUserId: "u-zero",
      senderKind: "user",
      senderId: "u-zero",
      sequence: 10,
      hasInvocationSelections: false,
      workTarget: { mode: "none", targetInstanceId: null },
    },
    {
      registration: async () => ({ selectionCount: 0, rejected: [] }),
      welcome: async () => false,
      agentless: async (_env, inp) => {
        guided.push(inp);
        return true;
      },
    },
  );
  assert.equal(guided.length, 1);
  assert.equal(guided[0].messageId, "m-seq-10");

  // 1b. Sequence 1 in an ordinary named Flow (where auto-start returns {} with refused: undefined) must also reach guideAgentlessMessage.
  await startNewConversation(
    {
      env: {},
      channelId: "ch-ordinary",
      messageId: "m-seq-1",
      body: "帮我连接 GitHub",
      actorUserId: "u-zero",
      senderKind: "user",
    },
    async (_env, inp) => {
      guided.push(inp);
      return true;
    },
    async () => ({}),
  );
  assert.equal(guided.length, 2);
  assert.equal(guided[1].messageId, "m-seq-1");
  assert.equal(guided[0].allowStaticFallback, false);
  assert.equal(guided[1].allowStaticFallback, false);

  // 1c. Plain human notes/status updates/chatter and skipFirstMessageAutoStart: true must stay completely quiet (0 AI calls, 0 credits).
  for (const [body, skip] of [
    ["今天例会改到三点。", false],
    ["谢谢，已收到。", false],
    ["GitHub 仓库已连接。", false],
    ["文档状态已更新。", false],
    ["Project status update: docs are ready.", false],
    ["帮我读一下定价页", true],
  ]) {
    await dispatchProductMessageLaunches(
      {
        env: {},
        channelId: "ch-ordinary",
        messageId: `m-quiet-${body.length}-${skip}`,
        body,
        actorUserId: "u-zero",
        senderKind: "user",
        senderId: "u-zero",
        sequence: 1,
        skipFirstMessageAutoStart: skip,
        hasInvocationSelections: false,
        workTarget: { mode: "none", targetInstanceId: null },
      },
      {
        registration: async () => ({ selectionCount: 0, rejected: [] }),
        welcome: async () => false,
        newConversation: async (inp) => startNewConversation(inp, async (_e, v) => { guided.push(v); return true; }, async () => ({})),
        agentless: async (_e, v) => { guided.push(v); return true; },
      },
    );
  }
  assert.equal(guided.length, 2);

  // 1d. Ordinary Flow with allowStaticFallback: false stays quiet when gateway is disabled (no connect-agents notice).
  let staticFallbackCount = 0;
  const quietResult = await guideAgentlessMessage(
    {},
    { channelId: "ch-ordinary", messageId: "m-disabled-quiet", body: "帮我连接 GitHub", actorUserId: "u-zero", allowStaticFallback: false },
    {
      resolveSpaceId: async () => "sp-1",
      listHandles: async () => [],
      runAi: async () => ({ handled: false, reason: "disabled" }),
      appendStep: async () => { staticFallbackCount += 1; },
    },
  );
  assert.equal(quietResult, false);
  assert.equal(staticFallbackCount, 0);

  // 1e. Concurrent in-flight duplicate clientMessageId (same messageId while model step 1 is still pending)
  // atomically claims once before consuming setup quota or calling the gateway.
  let concurrentAdmits = 0;
  let concurrentGatewayCalls = 0;
  let releaseModel;
  const modelGate = new Promise((resolve) => { releaseModel = resolve; });
  const claimSet = new Set();
  const concurrentDeps = {
    createGateway: () => ({
      enabled: true,
      async capabilities() { return null; },
      async *streamTurn() {
        concurrentGatewayCalls += 1;
        await modelGate;
        yield { type: "delta", text: "Single in-flight setup reply." };
        yield { type: "done", requestId: "r-conc", stopReason: "end_turn", finishReason: "stop", creditsCharged: 0, outcomeHint: "completed" };
      },
    }),
    resolveSpace: async () => ({ spaceId: "sp-1", ownerUserId: "u-zero" }),
    resolveLocale: async () => "zh",
    admit: async () => { concurrentAdmits += 1; return true; },
    replyExists: async () => false,
    claimTurn: async (_env, channelId, messageId) => {
      const key = `${channelId}:${messageId}`;
      if (claimSet.has(key)) return false;
      claimSet.add(key);
      return true;
    },
    createToolExecutor: () => async () => ({ ok: true, content: "{}" }),
    append: async () => new Response("{}", { status: 200 }),
  };
  const req = { env: {}, channelId: "ch-conc", messageId: "m-inflight-1", body: "@xmatrix 连接 GitHub", actorUserId: "u-zero", explicitMention: true };
  const p1 = runXMatrixAiInFlow(req, concurrentDeps);
  const p2 = runXMatrixAiInFlow(req, concurrentDeps);
  releaseModel();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual([r1, r2], [{ handled: true }, { handled: true }]);
  assert.equal(concurrentAdmits, 1);
  assert.equal(concurrentGatewayCalls, 1);

  // 2. Explicit @xmatrix message must not record an unaddressed `message_asks` witness row.
  let askInserts = 0;
  const fakeTx = {
    async query() {
      askInserts += 1;
      return [];
    },
  };
  await recordMessageAskAtAppend(fakeTx, {
    spaceId: "sp-1",
    channelId: "ch-ordinary",
    messageId: "m-xmatrix-1",
    actorUserId: "u-zero",
    body: "@xmatrix 帮我连接 GitHub",
  });
  assert.equal(askInserts, 0);
});

test("dispatch_worker enforces setup_guide isolation, checks online workers, neutralizes prompt mentions, and deduplicates retries", async () => {
  const appended = [];
  const launches = [];
  const baseCtx = {
    env: {},
    spaceId: "sp-1",
    authUser: { id: "u-1", email: "u@example.com", name: "Daniel" },
    activeChannelId: "ch-1",
    sourceMessageId: "m-req-1",
  };

  // 1. Hard-rejected in setup_guide tool allowlist (0 appends, 0 launches).
  const setupExec = createHubDocAiToolExecutor({
    ...baseCtx,
    allowedToolNames: DOC_AI_SETUP_TOOL_NAMES,
    workerDispatchPort: {
      channelInSpace: async () => true,
      listWorkers: async () => [{ displayName: "codex", harness: "codex", machineId: "m1", machineName: "srv1", state: "enabled", online: true, signedOut: false, routingReady: true }],
      appendMessage: async () => { appended.push("setup"); return new Response("{}", { status: 200 }); },
      launchMessage: async () => { launches.push("setup"); return { selectionCount: 1 }; },
    },
  });
  const blocked = await setupExec("dispatch_worker", { prompt: "Refactor auth" });
  assert.equal(blocked.ok, false);
  assert.match(blocked.content, /tool_not_allowed/u);
  assert.equal(appended.length, 0);
  assert.equal(launches.length, 0);

  // 2. Zero enabled workers or offline-only workers return structured non-dispatch without posting dead summons.
  for (const [workers, expectedCode] of [
    [[], "no_workers_available"],
    [[{ displayName: "codex", harness: "codex", machineId: "m1", machineName: "srv1", state: "enabled", online: false, signedOut: false, routingReady: false }], "workers_offline"],
  ]) {
    const exec = createHubDocAiToolExecutor({
      ...baseCtx,
      workerDispatchPort: {
        channelInSpace: async () => true,
        listWorkers: async () => workers,
        appendMessage: async () => { appended.push("unexpected"); return new Response("{}", { status: 200 }); },
        launchMessage: async () => { launches.push("unexpected"); return { selectionCount: 1 }; },
      },
    });
    const res = await exec("dispatch_worker", { prompt: "Fix CI" });
    assert.equal(res.ok, true);
    const parsed = JSON.parse(res.content);
    assert.equal(parsed.dispatched, false);
    assert.equal(parsed.code, expectedCode);
  }
  assert.equal(appended.length, 0);

  // 3. Rejects self-recursion (@xmatrix) and out-of-Space channels, and supports full 72-char machine:<64-hex> IDs without dropping explicit machine constraints.
  const machineAId = `machine:${"a".repeat(64)}`;
  const machineBId = `machine:${"b".repeat(64)}`;
  const onlineWorkers = [
    { displayName: "codex", harness: "codex", machineId: machineAId, machineName: "machineA", state: "enabled", online: true, signedOut: false, routingReady: true },
    { displayName: "codex", harness: "codex", machineId: machineBId, machineName: "machineB", state: "enabled", online: true, signedOut: false, routingReady: true },
    { displayName: "claude", harness: "claude", machineId: machineBId, machineName: "machineB", state: "enabled", online: true, signedOut: false, routingReady: true },
  ];
  const seenMessages = new Map();
  const settledOutcomes = new Map();
  let actualRunsStarted = 0;
  const liveExec = createHubDocAiToolExecutor({
    ...baseCtx,
    workerDispatchPort: {
      channelInSpace: async () => true,
      listWorkers: async () => onlineWorkers,
      messageExists: async (_env, _ch, messageId) => seenMessages.has(messageId),
      // Real PostgreSQL ordinary message replays return HTTP 200 without `reused: true`.
      appendMessage: async (_env, _ch, cmd) => {
        if (seenMessages.has(cmd.messageId)) {
          return Response.json({ messageId: cmd.messageId, sequence: seenMessages.get(cmd.messageId) });
        }
        const seq = seenMessages.size + 1;
        seenMessages.set(cmd.messageId, seq);
        appended.push(cmd);
        return Response.json({ messageId: cmd.messageId, sequence: seq });
      },
      launchMessage: async (inp) => {
        launches.push(inp);
        const existing = settledOutcomes.get(inp.messageId);
        if (existing) return { ...existing, alreadySettled: true };
        const rejectRun = inp.body.includes("trigger-reject");
        const outcome = rejectRun
          ? { launchedCount: 0, rejected: [{ code: "registration_daemon_offline", sourceMention: inp.declarationLine }] }
          : { launchedCount: 1 };
        if (!rejectRun) actualRunsStarted += 1;
        settledOutcomes.set(inp.messageId, outcome);
        return outcome;
      },
    },
  });
  const selfLoop = await liveExec("dispatch_worker", { harness: "xmatrix", prompt: "loop" });
  assert.equal(selfLoop.ok, false);
  assert.match(selfLoop.content, /invalid_args/u);
  const overlongMachine = await liveExec("dispatch_worker", { harness: "codex", machine: "m".repeat(130), prompt: "run" });
  assert.equal(overlongMachine.ok, false);
  assert.match(overlongMachine.content, /invalid_args/u);

  // Full 72-char derived machine ID (`machine:<64-hex>`) must pin machine B rather than silently dropping to `@codex`.
  const pinnedByFullId = await liveExec("dispatch_worker", {
    harness: "codex",
    machine: machineBId,
    prompt: "Run on machine B by full ID",
  });
  assert.equal(pinnedByFullId.ok, true);
  const pinnedData = JSON.parse(pinnedByFullId.content);
  assert.equal(pinnedData.dispatched, true);
  assert.equal(pinnedData.declarationLine, "@codex machine:machineB");
  assert.equal(pinnedData.machine, "machineB");
  assert.equal(actualRunsStarted, 1);

  // 4. Online dispatch passes top-level launch:true, neutralizes prompt mentions, and deduplicates HTTP 200 retries (even without `reused: true`).
  const first = await liveExec("dispatch_worker", {
    harness: "codex",
    repo: "LambdaLabsHQ/xmatrix",
    prompt: "Investigate why @claude and @xmatrix failed on PR #42",
  });
  assert.equal(first.ok, true);
  const firstData = JSON.parse(first.content);
  assert.equal(firstData.dispatched, true);
  assert.equal(firstData.deduplicated, undefined);
  assert.equal(firstData.launchedCount, 1);
  assert.equal(firstData.harness, "codex");
  assert.equal(firstData.declarationLine, "@codex repo:LambdaLabsHQ/xmatrix");
  assert.equal(appended.length, 2);
  assert.equal(appended[1].launch, true);
  assert.equal(appended[1].residual?.launch, undefined);
  assert.equal(appended[1].body, "@codex repo:LambdaLabsHQ/xmatrix\nInvestigate why `@claude` and `@xmatrix` failed on PR #42");
  assert.equal(actualRunsStarted, 2);

  // 4b. Retry after successful launch returns HTTP 200 (no `reused` flag) -> deduplicated:true, dispatched:true, 0 duplicate Runs.
  const retrySuccess = await liveExec("dispatch_worker", {
    harness: "codex",
    repo: "LambdaLabsHQ/xmatrix",
    prompt: "Investigate why @claude and @xmatrix failed on PR #42",
  });
  assert.equal(retrySuccess.ok, true);
  const retrySuccessData = JSON.parse(retrySuccess.content);
  assert.equal(retrySuccessData.deduplicated, true);
  assert.equal(retrySuccessData.dispatched, true);
  assert.equal(retrySuccessData.launchedCount, 1);
  assert.equal(appended.length, 2);
  assert.equal(actualRunsStarted, 2);

  // 5. Rejected launch (0 actual Runs) reports dispatched:false + rejection reason, AND retry after rejection stays dispatched:false with deduplicated:true.
  const rejectedFirst = await liveExec("dispatch_worker", {
    harness: "codex",
    prompt: "trigger-reject on offline daemon",
  });
  assert.equal(rejectedFirst.ok, true);
  const rejectedFirstData = JSON.parse(rejectedFirst.content);
  assert.equal(rejectedFirstData.dispatched, false);
  assert.equal(rejectedFirstData.deduplicated, undefined);
  assert.equal(rejectedFirstData.launchedCount, 0);
  assert.equal(rejectedFirstData.rejected[0].code, "registration_daemon_offline");
  assert.equal(actualRunsStarted, 2);

  const rejectedRetry = await liveExec("dispatch_worker", {
    harness: "codex",
    prompt: "trigger-reject on offline daemon",
  });
  assert.equal(rejectedRetry.ok, true);
  const rejectedRetryData = JSON.parse(rejectedRetry.content);
  assert.equal(rejectedRetryData.deduplicated, true);
  assert.equal(rejectedRetryData.dispatched, false);
  assert.equal(rejectedRetryData.launchedCount, 0);
  assert.equal(rejectedRetryData.rejected[0].code, "registration_daemon_offline");
  assert.equal(actualRunsStarted, 2);

  // 6. Live machine presence on registration always overrides stale ownedDaemon/routingReady state (shared offline Workers stay offline).
  assert.equal(resolveWorkerOnlineStatus({ liveMachineOnline: false, ownedDaemonStatus: undefined }), false);
  assert.equal(resolveWorkerOnlineStatus({ liveMachineOnline: false, ownedDaemonStatus: "online" }), false);
  assert.equal(resolveWorkerOnlineStatus({ liveMachineOnline: true, ownedDaemonStatus: undefined }), true);
  assert.equal(resolveWorkerOnlineStatus({ liveMachineOnline: undefined, ownedDaemonStatus: "online" }), true);
  assert.equal(resolveWorkerOnlineStatus({ liveMachineOnline: undefined, ownedDaemonStatus: undefined }), false);

  // 7. When two enabled Workers share the same machineName, pinning by full 72-char ID emits the exact ID rather than an ambiguous name.
  const dupExec = createHubDocAiToolExecutor({
    ...baseCtx,
    workerDispatchPort: {
      channelInSpace: async () => true,
      listWorkers: async () => [
        { displayName: "codex", harness: "codex", machineId: machineAId, machineName: "MacBook", state: "enabled", online: true, signedOut: false, routingReady: true },
        { displayName: "codex", harness: "codex", machineId: machineBId, machineName: "MacBook", state: "enabled", online: true, signedOut: false, routingReady: true },
      ],
      messageExists: async () => false,
      appendMessage: async (_env, _ch, cmd) => Response.json({ messageId: cmd.messageId, sequence: 1 }),
      launchMessage: async () => ({ launchedCount: 1 }),
    },
  });
  const dupRes = await dupExec("dispatch_worker", { harness: "codex", machine: machineBId, prompt: "Pin exact B" });
  assert.equal(dupRes.ok, true);
  const dupData = JSON.parse(dupRes.content);
  assert.equal(dupData.dispatched, true);
  assert.equal(dupData.declarationLine, `@codex machine:${machineBId}`);
});

test("prepareDocAiTurn selectionEdit bills normally, omits workspace tools, and ignores unexpected tool calls", async () => {
  const gatewayRequests = [];
  let toolExecutions = 0;
  let reservedCalls = 0;
  let finalizedCalls = 0;
  const prepared = await prepareDocAiTurn({
    requestId: "req-sel-1",
    commandId: "cmd-sel-1",
    spaceId: "sp-1",
    ownerUserId: "u-owner",
    actorUserId: "u-1",
    request: {
      prompt: "rewrite",
      tier: "auto",
      taskKind: "doc_edit",
      containerKind: "page",
      pageId: "page-1",
      locale: "en",
      history: [],
      selectionEdit: {
        action: "rewrite",
        selectedText: "This draft has too many redundant words.",
      },
    },
    gateway: {
      enabled: true,
      async capabilities() { return { tiers: ["auto"], selectModels: [], draining: false }; },
      async *streamTurn(req) {
        gatewayRequests.push(req);
        yield { type: "start", requestId: req.requestId, tier: "auto", catalogModelId: "auto", priceVersion: "v1" };
        yield { type: "delta", text: "This draft is concise." };
        // Even if an upstream model hallucinates a tool_call, selectionEdit must never invoke tools.
        yield { type: "tool_call", id: "tc-bad", name: "page_patch_section", arguments: { pageId: "page-1" } };
        yield { type: "done", requestId: req.requestId, stopReason: "end_turn", finishReason: "stop", creditsCharged: 2, outcomeHint: "completed" };
      },
    },
    ledger: {
      async reserve(inp) {
        reservedCalls += 1;
        return {
          reservationId: "res-sel-1",
          plan: "business",
          tier: inp.tier,
          pool: "standard",
          reservedCredits: inp.reserveCredits,
          remainingCredits: 100,
        };
      },
      async finalize(inp) {
        finalizedCalls += 1;
        return {
          settledCredits: inp.actualCreditsCharged,
          refundedCredits: 48,
          remainingCredits: 98,
          replayed: false,
        };
      },
    },
    executeTool: async () => {
      toolExecutions += 1;
      return { ok: true, summary: "must not run", content: "{}" };
    },
  });

  const events = [];
  for await (const ev of prepared.stream()) events.push(ev);

  assert.equal(reservedCalls, 1);
  assert.equal(finalizedCalls, 1);
  assert.equal(toolExecutions, 0);
  assert.equal(gatewayRequests.length, 1);
  assert.equal(gatewayRequests[0].taskKind, "doc_edit");
  assert.equal(gatewayRequests[0].tools, undefined);
  assert.equal(gatewayRequests[0].messages[0].role, "system");
  assert.match(gatewayRequests[0].messages[0].content, /Inline Page selection transform \(rewrite\)/u);
  assert.equal(gatewayRequests[0].messages[1].role, "user");
  assert.match(gatewayRequests[0].messages[1].content, /<selected_excerpt>\nThis draft has too many redundant words\.\n<\/selected_excerpt>/u);
  const doneEvent = events.find((e) => e.type === "done");
  assert.ok(doneEvent);
  assert.equal(doneEvent.toolCallsCount, 0);
  assert.equal(doneEvent.settledCredits, 2);
  assert.deepEqual(doneEvent.pageEdits, []);
});
