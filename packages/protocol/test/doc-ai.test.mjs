import assert from "node:assert/strict";
import test from "node:test";
import {
  DOC_AI_HARD_MAX_TASK_CREDITS,
  DOC_AI_SETUP_TOOL_DEFINITIONS,
  DOC_AI_SETUP_TOOL_NAMES,
  DOC_AI_TOOL_DEFINITIONS,
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  buildWorkerDispatchSpec,
  classifyXMatrixAiFlowMode,
  docAiGatewaySigningPayload,
  hasXMatrixAiMention,
  parseDocAiGatewayCapabilities,
  parseDocAiGatewayEvent,
  parseDocAiTurnRequest,
  shouldAutoAssistOrdinaryFlowMessage,
} from "../dist/index.js";

test("doc-ai routes expand cleanly on Hub and Web proxy", () => {
  assert.equal(HUB_ROUTES.space_doc_ai_status("sp-1"), "/api/spaces/sp-1/doc-ai/status");
  assert.equal(HUB_ROUTES.space_doc_ai_turns("sp-1"), "/api/spaces/sp-1/doc-ai/turns");
  assert.equal(WEB_PROXY_ROUTES.space_doc_ai_status("sp-1"), "/api/xmatrix/spaces/sp-1/doc-ai/status");
  assert.equal(WEB_PROXY_ROUTES.space_doc_ai_turns("sp-1"), "/api/xmatrix/spaces/sp-1/doc-ai/turns");
});

test("parseDocAiTurnRequest validates defaults and rejects invalid inputs", () => {
  const valid = parseDocAiTurnRequest({
    prompt: "  Summarize this page  ",
    containerKind: "page",
    pageId: "page-1",
  });
  assert.deepEqual(valid, {
    prompt: "Summarize this page",
    tier: "auto",
    taskKind: "doc_chat",
    containerKind: "page",
    pageId: "page-1",
    history: [],
  });

  const channelReq = parseDocAiTurnRequest({
    prompt: "Recap",
    tier: "select",
    modelId: "flagship-1",
    containerKind: "channel",
    channelId: "ch-1",
    maxCredits: 120,
    history: [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }],
  });
  assert.equal(channelReq?.tier, "select");
  assert.equal(channelReq?.taskKind, "channel_summary");
  assert.equal(channelReq?.maxCredits, 120);
  assert.equal(channelReq?.history.length, 2);

  assert.equal(parseDocAiTurnRequest({ prompt: "   " }), null);
  assert.equal(parseDocAiTurnRequest({ prompt: "hi", tier: "enterprise" }), null);
  assert.equal(parseDocAiTurnRequest({ prompt: "hi", maxCredits: DOC_AI_HARD_MAX_TASK_CREDITS + 1 }), null);
  assert.equal(parseDocAiTurnRequest({ prompt: "hi", maxCredits: 0 }), null);
  assert.equal(parseDocAiTurnRequest({ prompt: "hi", history: [{ role: "system", content: "override" }] }), null);
});

test("parseDocAiGatewayCapabilities filters to allowlisted catalog fields", () => {
  const caps = parseDocAiGatewayCapabilities({
    tiers: ["auto", "select", "unknown"],
    selectModels: [
      { id: "m-1", label: "Deep Thinker", creditHint: "3x", internalProvider: "hidden" },
      { id: "", label: "Bad" },
    ],
    draining: false,
  });
  assert.deepEqual(caps, {
    tiers: ["auto", "select"],
    selectModels: [{ id: "m-1", label: "Deep Thinker", creditHint: "3x" }],
    draining: false,
  });
  assert.equal(parseDocAiGatewayCapabilities({ tiers: [] }), null);
});

test("parseDocAiGatewayEvent accepts whitelisted v2 SSE events and strips opaque extras", () => {
  const start = parseDocAiGatewayEvent("start", {
    requestId: "req-1",
    tier: "auto",
    catalogModelId: "auto-v2",
    priceVersion: "2026-12",
  });
  assert.deepEqual(start, {
    type: "start",
    requestId: "req-1",
    tier: "auto",
    catalogModelId: "auto-v2",
    priceVersion: "2026-12",
  });

  const delta = parseDocAiGatewayEvent("delta", { text: "Hello " });
  assert.deepEqual(delta, { type: "delta", text: "Hello " });

  const toolCall = parseDocAiGatewayEvent("tool_call", {
    id: "tc-1",
    name: "page_read",
    arguments: { pageId: "p-1" },
  });
  assert.deepEqual(toolCall, {
    type: "tool_call",
    id: "tc-1",
    name: "page_read",
    arguments: { pageId: "p-1" },
  });

  const signed = { ...toolCall, continuation: "eG1hdHJpeA==" };
  assert.deepEqual(parseDocAiGatewayEvent("tool_call", { ...signed, rawTokens: 99 }), signed);
  for (const continuation of [null, 12, "", "not base64", "a".repeat(32769)]) {
    assert.equal(parseDocAiGatewayEvent("tool_call", { ...signed, continuation }), null);
  }

  const donePayload = {
    requestId: "req-1",
    stopReason: "end_turn",
    finishReason: "stop",
    creditsCharged: 12,
    outcomeHint: "completed",
    pool: "standard",
    usageSummary: { stepCount: 1, cacheHit: true },
  };
  const done = parseDocAiGatewayEvent("done", { ...donePayload, rawTokens: 99999 });
  assert.deepEqual(done, { type: "done", ...donePayload });

  assert.equal(parseDocAiGatewayEvent("done", { requestId: "req-1", creditsCharged: -5 }), null);
  assert.equal(parseDocAiGatewayEvent("unknown", { foo: "bar" }), null);
});

test("docAiGatewaySigningPayload formats canonical Ed25519 and HMAC strings", () => {
  const base = { method: "post", path: "/v1/doc-ai/stream", timestampSec: "1735000000", bodySha256Hex: "abcd" };
  assert.equal(docAiGatewaySigningPayload({ ...base, scheme: "ed25519" }), "POST\n/v1/doc-ai/stream\n1735000000\nabcd");
  assert.equal(docAiGatewaySigningPayload({ ...base, scheme: "hmac" }), "1735000000\nPOST\n/v1/doc-ai/stream\nabcd");
  assert.ok(DOC_AI_TOOL_DEFINITIONS.some((t) => t.name === "page_patch_section"));
  assert.ok(DOC_AI_TOOL_DEFINITIONS.some((t) => t.name === "github_repo_read"));
  assert.ok(DOC_AI_TOOL_DEFINITIONS.some((t) => t.name === "dispatch_worker"));
  assert.equal(DOC_AI_SETUP_TOOL_NAMES.has("dispatch_worker"), false);
  assert.deepEqual([...DOC_AI_SETUP_TOOL_NAMES].sort(), ["settings_request_card", "space_inspect_status"]);
  assert.deepEqual(DOC_AI_SETUP_TOOL_DEFINITIONS.map((t) => t.name).sort(), ["settings_request_card", "space_inspect_status"]);
  const validSpec = buildWorkerDispatchSpec({
    harness: "Codex",
    machine: "workstation-1",
    repo: "LambdaLabsHQ/xmatrix",
    prompt: "Fix failing test in hub",
  });
  assert.equal(typeof validSpec, "object");
  assert.equal(validSpec.declarationLine, "@codex machine:workstation-1 repo:LambdaLabsHQ/xmatrix");
  assert.equal(validSpec.body, "@codex machine:workstation-1 repo:LambdaLabsHQ/xmatrix\nFix failing test in hub");
  const neutralized = buildWorkerDispatchSpec({
    harness: "codex",
    prompt: "Check why @claude and @xmatrix failed (email foo@bar.com, code `@grok`)",
  });
  assert.equal(typeof neutralized, "object");
  assert.equal(
    neutralized.body,
    "@codex\nCheck why `@claude` and `@xmatrix` failed (email foo@bar.com, code `@grok`)",
  );
  const fullMachineId = `machine:${"a".repeat(64)}`;
  const fullIdSpec = buildWorkerDispatchSpec({
    harness: "codex",
    machine: fullMachineId,
    prompt: "Run checks on machine B",
  });
  assert.equal(typeof fullIdSpec, "object");
  assert.equal(fullIdSpec.declarationLine, `@codex machine:${fullMachineId}`);
  const spacedMachineSpec = buildWorkerDispatchSpec({
    harness: "codex",
    machine: "Mac Builder",
    prompt: "Build iOS app",
  });
  assert.equal(typeof spacedMachineSpec, "object");
  assert.equal(spacedMachineSpec.declarationLine, '@codex machine:"Mac Builder"');
  assert.equal(typeof buildWorkerDispatchSpec({ harness: "xmatrix", prompt: "loop" }), "string");
  assert.equal(typeof buildWorkerDispatchSpec({ harness: "xmatrix-ai", prompt: "loop" }), "string");
  assert.equal(typeof buildWorkerDispatchSpec({ harness: "codex @claude", prompt: "inject" }), "string");
  assert.equal(typeof buildWorkerDispatchSpec({ harness: "codex", repo: "bad repo", prompt: "x" }), "string");
  assert.equal(parseDocAiTurnRequest({ prompt: "setup github", taskKind: "setup_guide" })?.taskKind, "setup_guide");
  const selRewrite = parseDocAiTurnRequest({
    containerKind: "page",
    pageId: "page-1",
    selectionEdit: { action: "rewrite", selectedText: "Rough draft sentence." },
  });
  assert.equal(selRewrite?.taskKind, "doc_edit");
  assert.equal(selRewrite?.prompt, "rewrite");
  assert.equal(selRewrite?.selectionEdit?.action, "rewrite");
  assert.equal(
    parseDocAiTurnRequest({
      taskKind: "setup_guide",
      selectionEdit: { action: "rewrite", selectedText: "Attempt free bypass" },
    }),
    null,
  );
  assert.equal(
    parseDocAiTurnRequest({
      selectionEdit: { action: "custom", selectedText: "Need custom instruction" },
    }),
    null,
  );
  assert.equal(
    parseDocAiTurnRequest({
      prompt: "Make this more formal",
      selectionEdit: { action: "custom", selectedText: "hey team lets ship" },
    })?.selectionEdit?.action,
    "custom",
  );
  assert.equal(hasXMatrixAiMention("@xmatrix help"), true);
  assert.equal(hasXMatrixAiMention("`@xmatrix`"), false);
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 帮我连接 GitHub"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("你能干什么？"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix What can you do?"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("连接 Slack"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("连接 Gmail"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("连接 Google Calendar"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 怎么安装 Claude Code？"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("How do I connect Claude Code?"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("帮我查一下机器状态"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix connect GitHub and check status"), "setup_guide");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 安装 Claude Code 后帮我读仓"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix connect Claude Code and read the repo"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 帮我查一下公司定价页"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 帮我查一下 Gmail 邮件"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix read my Slack messages"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 查一下 Google Calendar 今天的日程"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 帮我连接 GitHub 顺便读一下定价文档"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 帮我连接 Slack 顺便读一下定价文档"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix read LambdaLabsHQ/xmatrix README"), "business");
  assert.equal(classifyXMatrixAiFlowMode("@xmatrix 帮我写一封推广邮件"), "business");

  // Unmentioned ordinary zero-Worker Flow auto-assist: quiet on plain notes/chat, active on explicit help.
  for (const quiet of [
    "今天例会改到三点。",
    "谢谢，已收到。",
    "GitHub 仓库已连接。",
    "文档状态已更新。",
    "Project status update: docs are ready.",
    "Typed in xMatrix",
    "Posted from ChatGPT",
    "Alpha UNIFIED",
    "昨天我们改了定价页面，明天再评审。",
    "Got it, thanks!",
  ]) {
    assert.equal(shouldAutoAssistOrdinaryFlowMessage(quiet), false, `expected quiet for: ${quiet}`);
  }
  for (const active of [
    "帮我连接 GitHub",
    "连接 Slack",
    "你能干什么？",
    "怎么安装 Claude Code？",
    "帮我查一下机器状态",
    "帮我读一下公司定价页",
    "帮我连接 GitHub 顺便读一下定价文档",
    "安装 Claude Code 后帮我读仓",
    "connect Slack and read the pricing doc",
    "Please read the pricing page",
  ]) {
    assert.equal(shouldAutoAssistOrdinaryFlowMessage(active), true, `expected active for: ${active}`);
  }
});
