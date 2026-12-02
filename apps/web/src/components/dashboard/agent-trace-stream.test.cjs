const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildAgentConversationTraceStream,
  buildAgentConversationTraceTimeline,
  buildAgentTraceHeaderStatus,
} = require("./agent-trace-stream.ts");

function llmTrace(id, timestamp, phase, payload, source = "codex_app_server") {
  return {
    id, type: "observable_event", timestamp,
    metadata: { eventType: "llm_trace", payload: { schemaVersion: 1, source, phase, payload } },
  };
}

const at = (sec, day = "2026-05-21") => `${day}T00:00:${typeof sec === "number" ? `${String(sec).padStart(2, "0")}.000` : sec}Z`;
const busyCodex = Object.freeze({ id: "agent:codex", name: "codex", status: "busy", connectedAt: at(0) });
const busyClaude = Object.freeze({ id: "agent:claude", name: "claude", status: "busy", connectedAt: at(0) });
const busyGrok = Object.freeze({ id: "agent:grok", name: "grok-daniel-windows", status: "busy", connectedAt: at(0, "2026-07-13") });
const busyOpencode = Object.freeze({ id: "agent:opencode", name: "opencode", status: "busy" });

/** The body of the timeline's one Output item. */
function onlyOutputBody(timeline) {
  const outputs = timeline.filter((item) => item.kind === "output");
  assert.equal(outputs.length, 1);
  return outputs[0].body;
}

/** A trace event inside the one turn (`thread-1` / `turn-1`) these tests drive. */
const turnTrace = (id, timestamp, phase, payload) => llmTrace(id, timestamp, phase, { threadId: "thread-1", turnId: "turn-1", ...payload });
const startedTurnTrace = (id, timestamp, input) => turnTrace(id, timestamp, "turn_started", { input });
const deltaTrace = (id, timestamp, delta, extra = {}) => turnTrace(id, timestamp, "assistant_delta", { delta, ...extra });
const runtimeTrace = (id, timestamp, payload) => turnTrace(id, timestamp, "runtime_event", payload);
const functionCallTrace = (id, timestamp, payload) => runtimeTrace(id, timestamp, { category: "tool", itemType: "function_call", ...payload });
const commandOutputDeltaTrace = (id, timestamp, delta) => runtimeTrace(id, timestamp, {
  runtimeMethod: "item/commandExecution/outputDelta", category: "tool", status: "delta",
  itemId: "tool-1", itemType: "commandExecution", toolName: "shell_command", details: { delta },
});
const codexStream = (events, history = []) => buildAgentConversationTraceStream(history, busyCodex, events);
const codexTimeline = (events, history = []) => buildAgentConversationTraceTimeline(history, busyCodex, events);
const assertMatches = (text, patterns) => { for (const pattern of patterns) assert.match(text, pattern); };

test("buildAgentConversationTraceStream preserves streamed deltas by turn without rendering completed text", () => {
  const history = [{ messageId: "m1", channelId: "c1", body: "do work", sentAt: at(1), from: { kind: "user", label: "Yiming Hu", identityId: "user:1" } }];
  const events = [
    startedTurnTrace("e1", at("01.100"), "do work"),
    deltaTrace("e2", at(2), "thinking step\n", { sourceMethod: "rawResponseItem/delta" }),
    deltaTrace("e3", at(3), "tool observation\n", { sourceMethod: "rawResponseItem/delta" }),
    turnTrace("e4", at(4), "turn_completed", { text: "completed text" }),
    llmTrace("e5", at(5), "turn_started", { threadId: "thread-1", turnId: "turn-2", input: "follow up" }),
    llmTrace("e6", at(6), "assistant_delta", { threadId: "thread-1", turnId: "turn-2", delta: "second turn stream" }),
  ];

  const stream = codexStream(events, history);
  assertMatches(stream, [/### Input\s+do work/, /### Output\s+thinking step\ntool observation/, /### Input\s+follow up/, /### Output\s+second turn stream/]);
  for (const absent of ["### Completed response", "completed text", "Received from Yiming Hu\n\ndo work"]) assert.equal(stream.includes(absent), false);
  assert.ok(stream.indexOf("do work") < stream.indexOf("thinking step"));
  assert.ok(stream.indexOf("tool observation") < stream.indexOf("follow up"));
});

test("buildAgentConversationTraceStream splits Claude message-id delta segments", () => {
  const stream = buildAgentConversationTraceStream([], busyClaude, [
    llmTrace("e1", at(1), "turn_started", { input: "continue" }),
    llmTrace("e2", at(2), "assistant_delta", { delta: "First answer.", messageId: "msg_1" }),
    llmTrace("e3", at(3), "assistant_delta", { delta: "\n\nSecond answer.", messageId: "msg_2" }),
  ]);
  assertMatches(stream, [/### Output\s+First answer\./, /### Output\s+Second answer\./]);
  assert.ok(stream.indexOf("First answer.") < stream.indexOf("Second answer."));
});

test("buildAgentConversationTraceStream renders only real trace events and keeps envelopes raw", () => {
  const history = [{ messageId: "m1", channelId: "c1", body: "find the root cause, do not guess", sentAt: at(1), from: { kind: "user", label: "Yiming Hu", identityId: "user:1" } }];
  const assignment = ["You received a message from xMatrix chat by Yiming Hu (user).", "This is an explicit assignment to this agent.", "", "Recent channel context:", "- Yiming Hu: find the root cause, do not guess"].join("\n");
  const stream = codexStream([startedTurnTrace("e1", at("01.100"), assignment), turnTrace("e2", at(2), "turn_completed", { text: "completed text" })], history);
  assertMatches(stream, [/### Input\s+You received a message from xMatrix chat by Yiming Hu/, /Recent channel context:\n- Yiming Hu: find the root cause, do not guess/]);
  assert.equal(stream.includes("### Received from Yiming Hu"), false);
});

test("buildAgentConversationTraceStream groups turns from newest-first event windows", () => {
  const stream = codexStream([
    turnTrace("e4", at(4), "turn_completed", { text: "completed text" }),
    deltaTrace("e3", at(3), "second"),
    deltaTrace("e2", at(2), "first "),
    startedTurnTrace("e1", at(1), "prompt"),
  ]);
  assert.ok(stream.indexOf("prompt") < stream.indexOf("first second"));
  assert.equal(stream.includes("completed text"), false);
});

test("buildAgentConversationTraceStream keeps streamed chunk boundaries out of output text", () => {
  const stream = codexStream([
    startedTurnTrace("e1", at(1), "prompt"),
    deltaTrace("e2", at(2), "考虑优化，"),
    deltaTrace("e3", at(3), "但不要一刀切。"),
    deltaTrace("e4", at(4), "\n可以安全优先处理。"),
  ]);
  assert.match(stream, /### Output\s+考虑优化，但不要一刀切。\n可以安全优先处理。/);
});

test("buildAgentConversationTraceStream coalesces Grok session-only deltas without turn keys", () => {
  // Historical grok_acp events only carried sessionId. When turn_started is also
  // outside the visible window, each chunk must still join into one Output body
  // instead of becoming a one-token-per-line vertical list.
  const events = [["g2", 2, "把"], ["g3", 3, "kache"], ["g4", 4, "日志挪到真正跑 rust cli 时再输出。"]].map(
    ([id, sec, delta]) => llmTrace(id, at(sec, "2026-07-13"), "assistant_delta", { sessionId: "sess-1", delta }, "grok_acp"),
  );
  assert.equal(onlyOutputBody(buildAgentConversationTraceTimeline([], busyGrok, events)), "把kache日志挪到真正跑 rust cli 时再输出。");
  assert.match(buildAgentConversationTraceStream([], busyGrok, events), /### Output\s+把kache日志挪到真正跑 rust cli 时再输出。/);
});

test("buildAgentConversationTraceTimeline renders Grok ACP tool_call_update events", () => {
  const timeline = buildAgentConversationTraceTimeline([], { id: "agent:grok", name: "grok-daniel-windows", status: "busy" }, [
    llmTrace("grok-tool-1", at(2, "2026-07-13"), "tool_call_update", {
      sessionId: "session-1", threadId: "session-1", turnId: "5",
      update: { sessionUpdate: "tool_call_update", status: "in_progress", toolCallId: "call-1", content: [{ content: { text: "pnpm test: 249 tests passed" } }] },
    }, "grok_acp"),
  ]);
  assert.equal(timeline.length, 1);
  assert.equal(timeline[0].kind, "tool");
  assert.match(timeline[0].body, /pnpm test: 249 tests passed/);
  assert.deepEqual(timeline[0].fields, [{ label: "Type", value: "tool_call_update" }, { label: "Status", value: "in_progress" }, { label: "Call ID", value: "call-1" }]);
});

test("buildAgentConversationTraceStream keeps Grok turnId-scoped deltas together", () => {
  const scope = { sessionId: "sess-1", threadId: "sess-1", turnId: "7" };
  const events = [
    llmTrace("g1", at(1, "2026-07-13"), "turn_started", { ...scope, input: "fix vertical tokens" }, "grok_acp"),
    ...[["g2", 2, "把"], ["g3", 3, "kache"], ["g4", 4, " 日志"]].map(([id, sec, delta]) => llmTrace(id, at(sec, "2026-07-13"), "assistant_delta", { ...scope, delta }, "grok_acp")),
  ];
  assert.equal(onlyOutputBody(buildAgentConversationTraceTimeline([], busyGrok, events)), "把kache 日志");
});

test("buildAgentConversationTraceTimeline renders opencode ACP tool_call and tool_call_update frames", () => {
  // Shapes captured from `opencode acp` 1.18.31: the pending frame is phase
  // "tool_call" (not tool_call_update) and carries its payload under `update`,
  // with tool title/kind and arguments in rawInput / output in rawOutput.
  const scope = { sessionId: "ses-1", threadId: "ses-1", turnId: "3" };
  const timeline = buildAgentConversationTraceTimeline([], busyOpencode, [
    llmTrace("oc-tool-1", at(2, "2026-09-21"), "tool_call", { ...scope, update: {
      sessionUpdate: "tool_call", toolCallId: "call-1", title: "bash", kind: "execute", status: "pending",
      locations: [{ path: "/tmp/opencode-test.ts", line: 3 }], rawInput: { command: "echo hello-from-tool" },
    } }, "opencode_acp"),
    llmTrace("oc-tool-2", at(3, "2026-09-21"), "tool_call_update", { ...scope, update: {
      sessionUpdate: "tool_call_update", toolCallId: "call-1", title: "echo hello-from-tool", kind: "execute", status: "completed", rawOutput: "hello-from-tool",
    } }, "opencode_acp"),
  ]);

  // One invocation: the pending tool_call and its updates fold into one card.
  assert.equal(timeline.length, 1);
  assert.deepEqual([timeline[0].kind, timeline[0].title], ["tool", "Tool call"]);
  assertMatches(timeline[0].body, [/Tool: bash/, /Kind: execute/, /Status: completed/, /echo hello-from-tool/, /\/tmp\/opencode-test\.ts:3/, /hello-from-tool/]);
});

test("buildAgentConversationTraceTimeline reuses parsed events without leaking merges between builds", () => {
  const pending = llmTrace("cache-tool-1", at(2, "2026-09-21"), "tool_call", {
    threadId: "ses-1", turnId: "3", update: { sessionUpdate: "tool_call", toolCallId: "call-1", title: "bash", status: "pending" },
  }, "opencode_acp");
  const completed = llmTrace("cache-tool-2", at(3, "2026-09-21"), "tool_call_update", {
    threadId: "ses-1", turnId: "3", update: { sessionUpdate: "tool_call_update", toolCallId: "call-1", status: "completed", rawOutput: "done" },
  }, "opencode_acp");
  const undated = { ...llmTrace("cache-undated", undefined, "assistant_delta", { delta: "late" }) };

  // A replica that did not change keeps its events array: a lookup, same items.
  const both = [pending, completed];
  const first = buildAgentConversationTraceTimeline([], busyOpencode, both);
  assert.equal(buildAgentConversationTraceTimeline([], busyOpencode, both), first);
  assert.match(first[0].body, /Status: completed/);

  // A new page arrives as a new array of the same event objects. The earlier
  // build merged the update into the pending card; that must not have
  // rewritten the cached parse of the pending frame itself.
  const pendingOnly = buildAgentConversationTraceTimeline([], busyOpencode, [pending]);
  assert.equal(pendingOnly.length, 1);
  assert.match(pendingOnly[0].body, /Status: pending/);
  assert.doesNotMatch(pendingOnly[0].body, /done/);
  assert.deepEqual(buildAgentConversationTraceTimeline([], busyOpencode, [pending, completed]), first);

  // An undated event keeps one position across rebuilds (a stable card key).
  const undatedFirst = buildAgentConversationTraceTimeline([], busyOpencode, [undated]);
  const undatedLater = buildAgentConversationTraceTimeline([], busyOpencode, [undated, pending]);
  assert.equal(undatedLater.find((item) => item.kind === "output").timestamp, undatedFirst[0].timestamp);
});

test("buildAgentConversationTraceTimeline renders opencode ACP reasoning and plan updates", () => {
  const scope = { sessionId: "ses-1", threadId: "ses-1", turnId: "3" };
  const timeline = buildAgentConversationTraceTimeline([], busyOpencode, [
    llmTrace("oc-r1", at(2, "2026-09-21"), "runtime_event", { ...scope, category: "reasoning", status: "delta", delta: "Let me inspect the file first." }, "opencode_acp"),
    llmTrace("oc-p1", at(3, "2026-09-21"), "runtime_event", { ...scope, category: "plan", status: "info", summary: "Plan updated", details: { entries: [{ content: "Inspect file", status: "in_progress" }] } }, "opencode_acp"),
  ]);
  const reasoning = timeline.find((item) => item.title === "Reasoning");
  assert.ok(reasoning);
  assert.match(reasoning.body, /Let me inspect the file first\./);
  const plan = timeline.find((item) => item.title === "Plan");
  assert.ok(plan);
  assert.match(plan.body, /Inspect file/);
});

test("buildAgentConversationTraceStream renders tool call trace events", () => {
  const stream = codexStream([
    startedTurnTrace("e1", at(1), "inspect files"),
    functionCallTrace("e2", at(2), {
      runtimeMethod: "rawResponseItem/started", status: "started", summary: "tool started: exec_command",
      itemId: "tool-1", toolName: "exec_command", details: { arguments: { cmd: "rg trace apps/web" } }, rawPreview: '{"item":{"type":"function_call"}}',
    }),
    functionCallTrace("e3", at(3), {
      runtimeMethod: "rawResponseItem/completed", status: "completed", summary: "tool completed: exec_command",
      itemId: "tool-1", toolName: "exec_command", details: { output: "apps/web/src/components/dashboard/agent-trace-stream.ts" }, rawPreview: '{"item":{"status":"completed"}}',
    }),
  ]);
  assertMatches(stream, [
    /### Tool call started[\s\S]*Tool: exec_command/, /Type: function_call/,
    /Arguments:\s+\{\n  "cmd": "rg trace apps\/web"\n\}/, /### Tool call completed[\s\S]*Tool: exec_command/,
    /Output:\s+apps\/web\/src\/components\/dashboard\/agent-trace-stream.ts/,
  ]);
});

test("buildAgentConversationTraceStream interleaves output segments with runtime tool events", () => {
  const stream = codexStream([
    startedTurnTrace("e1", at(1), "inspect files"),
    deltaTrace("e2", at(2), "我会先定位路径。"),
    functionCallTrace("e3", at(3), {
      runtimeMethod: "rawResponseItem/completed", status: "completed", summary: "tool completed: shell_command",
      itemId: "tool-1", toolName: "shell_command", details: { output: "apps/web/src/components/dashboard/agent-trace-stream.ts" },
    }),
    deltaTrace("e4", at(4), "现在继续分析渲染。"),
  ]);
  assert.match(stream, /### Output\s+我会先定位路径。\s+### Tool call completed[\s\S]*Tool: shell_command[\s\S]*### Output\s+现在继续分析渲染。/);
  assert.equal(stream.includes("我会先定位路径。现在继续分析渲染。"), false);
});

test("buildAgentConversationTraceStream separates Claude assistant messages without explicit newlines", () => {
  const stream = buildAgentConversationTraceStream([], busyClaude, [
    llmTrace("e1", at(1), "assistant_delta", { delta: "收到，我先看现象。", messageId: "msg-1", rawType: "assistant" }),
    llmTrace("e2", at(2), "assistant_delta", { delta: "现在补工具调用展示。", messageId: "msg-2", rawType: "assistant" }),
  ]);
  assert.match(stream, /### Output\s+收到，我先看现象。\s+### Output\s+现在补工具调用展示。/);
  assert.equal(stream.includes("收到，我先看现象。现在补工具调用展示。"), false);
});

test("buildAgentConversationTraceStream renders Codex local shell, function output, patch, and app-server tool events", () => {
  const shellStream = codexStream([
    startedTurnTrace("e1", at(1), "check status"),
    runtimeTrace("e2", at(2), {
      runtimeMethod: "responseItem/completed", category: "tool", status: "completed", summary: "tool completed: shell_command",
      itemId: "call-2", itemType: "local_shell_call", toolName: "shell_command",
      details: { call_id: "call_abc", action: { type: "shell_command", command: "git status --short" }, output: " M packages/cli-rs/src/main.rs" },
    }),
  ]);
  assertMatches(shellStream, [
    /### Tool call completed\s+Summary: tool completed: shell_command/, /Method: responseItem\/completed/,
    /Tool: shell_command/, /Type: local_shell_call/, /Command: git status --short/, /Output:\s+M packages\/cli-rs\/src\/main.rs/,
  ]);

  const fnOutStream = codexStream([
    startedTurnTrace("e1", at(1), "check status"),
    runtimeTrace("e2", at(2), {
      runtimeMethod: "rawResponseItem/completed", category: "tool", status: "completed", summary: "tool completed: function_call_output",
      itemType: "function_call_output", details: { call_id: "call_abc", output: "Exit code: 0\nWall time: 0.3 seconds\nOutput:\n M packages/cli-rs/src/main.rs" },
    }),
  ]);
  assertMatches(fnOutStream, [/### Tool call completed\s+Summary: tool completed: function_call_output/, /Type: function_call_output/, /Call ID: call_abc/, /Exit code: 0/, /M packages\/cli-rs\/src\/main.rs/]);

  const patchStream = codexStream([
    startedTurnTrace("e1", at(1), "apply patch"),
    runtimeTrace("e2", at(2), {
      runtimeMethod: "responseItem/completed", category: "tool", status: "completed", summary: "tool completed: apply_patch",
      itemType: "custom_tool_call", toolName: "apply_patch", details: { call_id: "call_patch", input: "*** Begin Patch\n*** End Patch" },
    }),
    runtimeTrace("e3", at(3), {
      runtimeMethod: "responseItem/completed", category: "tool", status: "completed", summary: "tool completed: patch_apply_end",
      itemType: "patch_apply_end", details: { call_id: "call_patch", success: true, stdout: "Success. Updated files", changes: ["packages/cli-rs/src/main.rs"] },
    }),
  ]);
  assertMatches(patchStream, [
    /### Tool call completed\s+Summary: tool completed: apply_patch/, /Tool: apply_patch/, /Type: custom_tool_call/,
    /### Tool call completed[\s\S]*Summary: tool completed: patch_apply_end/, /Type: patch_apply_end/, /Success: true/, /packages\/cli-rs\/src\/main.rs/,
  ]);

  const appStream = codexStream([
    startedTurnTrace("e1", at(1), "inspect current protocol"),
    runtimeTrace("e2", at(2), {
      runtimeMethod: "item/completed", category: "tool", status: "completed", summary: "tool completed: commandExecution",
      itemId: "cmd-1", itemType: "commandExecution",
      details: { command: "codex app-server generate-json-schema --out tmp/codex-app-schema", cwd: "C:/Users/Daniel/Projects/xmatrix", aggregatedOutput: "generated schema", exitCode: 0 },
    }),
    runtimeTrace("e3", at(3), {
      runtimeMethod: "item/mcpToolCall/progress", category: "tool", status: "delta", summary: "tool delta: item/mcpToolCall/progress",
      itemId: "mcp-1", details: { itemId: "mcp-1", message: "calling take_snapshot" },
    }),
  ]);
  assertMatches(appStream, [
    /### Tool call completed\s+Summary: tool completed: commandExecution/, /Method: item\/completed/, /Type: commandExecution/,
    /generate-json-schema --out tmp\/codex-app-schema/, /### Tool call update\s+calling take_snapshot/,
  ]);
});

test("buildAgentConversationTraceStream merges runtime tool delta chunks", () => {
  const events = [
    startedTurnTrace("e1", at(1), "run tool"),
    commandOutputDeltaTrace("e2", at(2), "const fs = require(\"node:fs\");\n"),
    commandOutputDeltaTrace("e3", at(3), "const source = fs.readFileSync(sourcePath, \"utf8\");\n"),
    commandOutputDeltaTrace("e4", at(4), "target: ts.ScriptTarget.ES2022,\n"),
  ];
  const stream = codexStream(events);
  assert.equal(codexTimeline(events).filter((item) => item.title === "Tool call update").length, 1);
  assert.match(stream, /### Tool call update\s+const fs = require\("node:fs"\);\nconst source = fs\.readFileSync\(sourcePath, "utf8"\);\ntarget: ts\.ScriptTarget\.ES2022,/);
  assert.equal(stream.match(/### Tool call update/g).length, 1);
});

test("buildAgentConversationTraceStream renders Claude stream-json tool use, result, and AskUserQuestion events", () => {
  const stream = buildAgentConversationTraceStream([], busyClaude, [
    llmTrace("e1", at(1), "turn_started", { input: "inspect current files" }),
    llmTrace("e2", at(2), "assistant_delta", { delta: "我先看相关文件。", rawType: "assistant" }),
    llmTrace("e3", at(3), "tool_call_started", { sourceMethod: "stream-json/assistant", item: { type: "tool_use", id: "toolu_1", name: "Read", input: { file_path: "apps/web/src/components/dashboard/agent-trace-stream.ts" } } }),
    llmTrace("e4", at(4), "tool_result", { sourceMethod: "stream-json/user", item: { type: "tool_result", tool_use_id: "toolu_1", content: "loaded file" } }),
    llmTrace("e5", at(5), "assistant_delta", { delta: "\n\n继续修复。", rawType: "assistant" }),
  ]);
  assertMatches(stream, [
    /### Output\s+我先看相关文件。/, /### Tool call started[\s\S]*Tool: Read/, /Type: tool_use/,
    /"file_path": "apps\/web\/src\/components\/dashboard\/agent-trace-stream.ts"/, /### Tool result[\s\S]*Type: tool_result/,
    /Output:\s+loaded file/, /### Output\s+继续修复。/,
  ]);

  const askStream = buildAgentConversationTraceStream([], busyClaude, [
    llmTrace("e1", at(1), "tool_call_started", { sourceMethod: "stream-json/assistant", item: { type: "tool_call", id: "toolu_ask", name: "AskUserQuestion", input: { questions: [{ question: "Choose A or B" }] } } }),
  ]);
  assertMatches(askStream, [/### Tool call started[\s\S]*Tool: AskUserQuestion/, /Type: tool_call/, /Call ID: toolu_ask|Item ID: toolu_ask/, /"question": "Choose A or B"/]);
});

test("buildAgentConversationTraceStream renders unknown trace phases and generic runtime events without dropping future shapes", () => {
  const unknownStream = codexStream([startedTurnTrace("e1", at(1), "prompt"), turnTrace("e2", at(2), "model_notice", { message: "context compacted" })]);
  assert.match(unknownStream, /### Model Notice\s+context compacted/);

  const stream = codexStream([
    startedTurnTrace("e1", at(1), "prompt"),
    runtimeTrace("e2", at(2), { runtimeMethod: "rawResponseItem/futureThing", category: "item", status: "info", summary: "item info: future_widget", itemId: "future-1", itemType: "future_widget", rawPreview: '{"authorization":"[redacted]","text":"hello"}' }),
    runtimeTrace("e3", at(3), { runtimeMethod: "turn/diff/updated", category: "turn", status: "info", summary: "turn info: turn/diff/updated", rawPreview: '{"diff":"diff --git a/file b/file"}' }),
    runtimeTrace("e4", at(4), { runtimeMethod: "item/completed", category: "message", status: "completed", summary: "message completed: agentMessage", itemId: "msg-1", itemType: "agentMessage", details: { id: "msg-1", type: "agentMessage" } }),
    deltaTrace("e5", at(5), "readable work update"),
  ]);
  assertMatches(stream, [/### Output\s+readable work update/, /### Runtime event\s+Summary: item info: future_widget/, /Method: rawResponseItem\/futureThing/]);
  for (const absent of ["authorization", "turn/diff/updated", "message completed: agentMessage"]) assert.equal(stream.includes(absent), false);
});

test("buildAgentConversationTraceTimeline exposes typed timeline items for UI rendering", () => {
  const timeline = codexTimeline([
    startedTurnTrace("e1", at(1), "inspect files"),
    deltaTrace("e2", at(2), "我先看文件。"),
    runtimeTrace("e3", at(3), { runtimeMethod: "item/completed", category: "tool", status: "completed", summary: "tool completed: commandExecution", itemType: "commandExecution", details: { command: "git status --short", exitCode: 0 } }),
    runtimeTrace("e4", at(4), { runtimeMethod: "turn/diff/updated", category: "turn", status: "info", summary: "turn info: diff updated" }),
  ]);
  assert.deepEqual(timeline.map((item) => item.kind), ["input", "output", "tool"]);
  assert.equal(timeline[2].title, "Tool call completed");
  assert.match(timeline[2].body, /git status --short/);
});

for (const { name, runtime, hidden } of [
  { name: "noisy turn diff", runtime: { runtimeMethod: "turn/diff/updated", category: "turn", status: "info", summary: "turn info: turn/diff/updated", rawPreview: '{"runtimeMethod":"turn/diff/updated"}' }, hidden: ["turn/diff/updated"] },
  { name: "completed user message", runtime: { runtimeMethod: "item/completed", category: "item", status: "completed", summary: "item completed: userMessage", itemId: "msg-1", details: { id: "msg-1", type: "userMessage" } }, hidden: ["item completed: userMessage", "userMessage"] },
]) {
  test(`buildAgentConversationTraceTimeline hides ${name} runtime events`, () => {
    const events = [startedTurnTrace("e1", at(1), "inspect files"), runtimeTrace("e2", at(2), runtime), deltaTrace("e3", at(3), "done")];
    assert.deepEqual(codexTimeline(events).map((item) => item.kind), ["input", "output"]);
    const stream = codexStream(events);
    for (const text of hidden) assert.equal(stream.includes(text), false);
  });
}

test("buildAgentConversationTraceTimeline renders reasoning as a compact runtime marker", () => {
  const events = [
    startedTurnTrace("e1", at(1), "inspect files"),
    runtimeTrace("e2", at(2), { runtimeMethod: "item/started", category: "reasoning", status: "started", summary: "reasoning started: reasoning", itemId: "rs_123", itemType: "reasoning", rawPreview: '{"id":"rs_123","runtimeMethod":"item/started","type":"reasoning"}' }),
    deltaTrace("e3", at(3), "done"),
  ];
  const reasoning = codexTimeline(events).find((item) => item.title === "Reasoning");
  const stream = codexStream(events);
  assert.ok(reasoning);
  assert.equal(reasoning.body, "Reasoning started");
  assert.equal(reasoning.blocks.length, 0);
  assert.equal(stream.includes("runtimeMethod"), false);
  assert.equal(stream.includes("rs_123"), false);
  assert.match(stream, /### Reasoning\s+Reasoning started/);
});

test("buildAgentConversationTraceTimeline extracts nested JSON tool payloads into readable fields", () => {
  const tool = codexTimeline([
    startedTurnTrace("e1", at(1), "inspect tool payload"),
    runtimeTrace("e2", at(2), {
      runtimeMethod: "item/completed", category: "tool", status: "completed", summary: "tool completed: mcpToolCall", itemId: "mcp-1",
      details: { item: { id: "mcp-1", type: "mcpToolCall", status: "completed", server: "chrome_devtools", tool: "take_snapshot", arguments: { verbose: false }, result: { ok: true }, durationMs: 7 } },
      rawPreview: '{"item":{"type":"mcpToolCall","result":{"ok":true}}}',
    }),
  ]).find((item) => item.kind === "tool");

  assert.ok(tool);
  assert.equal(tool.title, "Tool call completed");
  assert.deepEqual(
    tool.fields.map((f) => [f.label, f.value]).filter(([label]) => ["Tool", "Type", "Status", "Item ID"].includes(label)),
    [["Tool", "take_snapshot"], ["Type", "mcpToolCall"], ["Status", "completed"], ["Item ID", "mcp-1"]]
  );
  for (const label of ["Arguments", "Output", "Raw preview"]) assert.ok(tool.blocks.some((b) => b.label === label && b.collapsed), label);
  assert.equal(tool.body.includes('Details:\n{\n  "item"'), false);
});

test("buildAgentConversationTraceTimeline renders file changes as a patch instead of delta fragments", () => {
  const diff = "@@ -1,2 +1,2 @@\n-const oldValue = 1;\n+const newValue = 1;";
  const events = [
    startedTurnTrace("e1", at(1), "edit file"),
    runtimeTrace("e2", at(2), { runtimeMethod: "item/fileChange/patchUpdated", category: "tool", status: "delta", summary: "tool delta: fileChange", itemType: "fileChange", details: { delta: ".run_id" } }),
    runtimeTrace("e3", at(3), { runtimeMethod: "item/completed", category: "tool", status: "completed", summary: "tool completed: fileChange", itemType: "fileChange",
      details: { type: "fileChange", path: "apps/web/src/components/dashboard/workspace-app-shell.tsx", changes: [{ diff, kind: { type: "update", move_path: null } }] } }),
  ];
  const tools = codexTimeline(events).filter((item) => item.kind === "tool");
  const stream = codexStream(events);
  assert.equal(tools.length, 1);
  assert.equal(tools[0].fields.find((f) => f.label === "Path").value, "apps/web/src/components/dashboard/workspace-app-shell.tsx");
  assert.ok(tools[0].blocks.some((b) => b.label === "Patch" && b.format === "diff" && b.text.includes("+const newValue")));
  assert.equal(stream.includes(".run_id"), false);
  assert.equal(stream.includes('"diff"'), false);
  assert.match(stream, /\+const newValue = 1;/);
});

test("buildAgentConversationTraceStream renders every trace turn and does not interleave overlapping turns", () => {
  const events = [];
  for (let turn = 1; turn <= 9; turn += 1) {
    events.push(
      llmTrace(`s${turn}`, at(turn), "turn_started", { threadId: "thread-1", turnId: `turn-${turn}`, input: `prompt ${turn}` }),
      llmTrace(`d${turn}`, at(`${String(turn).padStart(2, "0")}.100`), "assistant_delta", { threadId: "thread-1", turnId: `turn-${turn}`, delta: `output ${turn}` }),
    );
  }
  assertMatches(codexStream(events), [/### Input\s+prompt 1/, /### Output\s+output 1/, /### Input\s+prompt 2/, /### Output\s+output 2/, /### Input\s+prompt 9/, /### Output\s+output 9/]);

  const interleaved = codexStream([
    startedTurnTrace("s1", at(1), "first prompt"),
    llmTrace("s2", at(2), "turn_started", { threadId: "thread-1", turnId: "turn-2", input: "second prompt" }),
    llmTrace("d2", at(3), "assistant_delta", { threadId: "thread-1", turnId: "turn-2", delta: "second output" }),
    deltaTrace("d1", at(4), "first output"),
  ]);
  assert.ok(interleaved.indexOf("first prompt") < interleaved.indexOf("first output"));
  assert.ok(interleaved.indexOf("first output") < interleaved.indexOf("second prompt"));
  assert.ok(interleaved.indexOf("second prompt") < interleaved.indexOf("second output"));
});

function reconnectTraceEvent(id, timestamp, attempt) {
  return runtimeTrace(id, timestamp, {
    runtimeMethod: "error", category: "connection", status: "retrying",
    summary: `connection retrying: Reconnecting... ${attempt}/5`, message: `Reconnecting... ${attempt}/5`,
    details: { runtimeMethod: "error", error: { message: `Reconnecting... ${attempt}/5`, additionalDetails: "request timed out" } },
  });
}

function reconnectingTraceEvents(attempts) {
  return [startedTurnTrace("s1", at(1), "do work"), ...attempts.map(attempt => reconnectTraceEvent(`r${attempt}`, at(attempt), attempt))];
}

test("buildAgentConversationTraceTimeline coalesces reconnect errors, resolves recovery, and absorbs turn failures", () => {
  const reconnectingTimeline = codexTimeline(reconnectingTraceEvents([2, 3, 4, 5]));
  const reconnecting = reconnectingTimeline.filter((item) => item.title === "Connection reconnecting");
  assert.equal(reconnecting.length, 1);
  assert.equal(reconnecting[0].kind, "status");
  assertMatches(reconnecting[0].body, [/Reconnecting\.\.\. 5\/5/, /request timed out/]);
  assert.ok(reconnecting[0].fields.some((f) => f.label === "Attempts seen" && f.value === "4"));
  assert.equal(reconnectingTimeline.filter((item) => item.kind === "error").length, 0);

  const legacyReconnect = (id, sec, attempt) => runtimeTrace(id, at(sec), {
    runtimeMethod: "error", category: "error", status: "failed", summary: "error failed: error",
    details: { runtimeMethod: "error", error: { message: `Reconnecting... ${attempt}/5`, additionalDetails: "request timed out" } },
  });
  const legacyTimeline = codexTimeline([
    startedTurnTrace("s1", at(1), "do work"),
    legacyReconnect("r2", 2, 2),
    legacyReconnect("r3", 3, 3),
    runtimeTrace("r6", at(6), { runtimeMethod: "error", category: "error", status: "failed", summary: "error failed: error", details: { runtimeMethod: "error", error: { message: "Model unavailable" } } }),
  ]);
  const connection = legacyTimeline.filter((item) => item.title === "Connection lost" && item.kind === "status");
  const errors = legacyTimeline.filter((item) => item.kind === "error");
  assert.equal(connection.length, 1);
  assert.match(connection[0].body, /Reconnecting\.\.\. 3\/5/);
  assert.equal(errors.length, 1);
  assert.match(errors[0].body, /Model unavailable/);

  const recoveredEvents = [...reconnectingTraceEvents([2, 3]), deltaTrace("d1", at(4), "back to work")];
  const recoveredTimeline = codexTimeline(recoveredEvents);
  const restored = recoveredTimeline.filter((item) => item.title === "Connection restored");
  assert.equal(restored.length, 1);
  assert.equal(restored[0].kind, "status");
  assert.equal(recoveredTimeline.filter((item) => item.title === "Connection reconnecting" || item.kind === "error").length, 0);
  assert.equal(buildAgentTraceHeaderStatus(recoveredEvents), null);

  const lostEvents = [
    startedTurnTrace("s1", at(1), "do work"),
    reconnectTraceEvent("r5", at(2), 5),
    turnTrace("f1", at(3), "turn_failed", { error: "Codex app-server connection lost: no events for 180s after final reconnect attempt (Reconnecting... 5/5)" }),
  ];
  const lostTimeline = codexTimeline(lostEvents);
  const lost = lostTimeline.filter((item) => item.title === "Connection lost");
  assert.equal(lost.length, 1);
  assert.equal(lost[0].kind, "error");
  assertMatches(lost[0].body, [/connection lost/, /Resend the message to retry\./]);
  assert.equal(lostTimeline.filter((item) => item.title === "Error").length, 0);
  const headerStatus = buildAgentTraceHeaderStatus(lostEvents);
  assert.deepEqual([headerStatus.tone, headerStatus.title], ["error", "Connection lost"]);
});

test("buildAgentTraceHeaderStatus tracks reconnecting, failure, and clears on the next turn", () => {
  const reconnecting = [startedTurnTrace("s1", at(1), "do work"), reconnectTraceEvent("r2", at(2), 2)];
  const warning = buildAgentTraceHeaderStatus(reconnecting);
  assert.deepEqual([warning.tone, warning.title], ["warning", "Reconnecting"]);
  assert.match(warning.detail, /Reconnecting\.\.\. 2\/5/);

  const failed = [...reconnecting, turnTrace("f1", at(3), "turn_failed", { error: "codex app-server turn/start failed" })];
  const errorStatus = buildAgentTraceHeaderStatus(failed);
  assert.deepEqual([errorStatus.tone, errorStatus.title], ["error", "Connection lost"]);

  const nextTurn = [...failed, llmTrace("s2", at(10), "turn_started", { threadId: "thread-1", turnId: "turn-2", input: "try again" })];
  assert.equal(buildAgentTraceHeaderStatus(nextTurn), null);
});

// Protect the host-to-timeline ordering boundary: Date truncation previously
// scrambled rapid ACP chunks even though the host retained their exact instants.
test("Cursor ACP deltas retain nanosecond order across history and live merges", () => {
  const { mergeAgentTraceReplicas } = require("./agent-trace-replica.ts");
  const chunk = (id, timestamp, delta) => {
    const event = turnTrace(id, timestamp, "assistant_delta", { delta });
    event.channelId = "channel:cursor";
    event.agentId = "agent:cursor";
    event.metadata.payload.source = "cursor_acp";
    event.metadata.payload.agent = { instanceId: "cursor:3" };
    return event;
  };
  const first = chunk("z-first", "2026-10-13T08:00:00.123000001Z", "first ");
  const second = chunk("m-second", "2026-10-13T10:00:00.123000002+02:00", "second ");
  const third = chunk("a-third", "2026-10-13T08:00:00.123000003Z", "third");
  const live = mergeAgentTraceReplicas([], [third]);
  const merged = mergeAgentTraceReplicas(live, [second, first], { source: "history" });
  assert.deepEqual(merged[0].eventIds, [first.id, second.id, third.id]);
  const target = { name: "cursor" };
  assert.equal(onlyOutputBody(buildAgentConversationTraceTimeline([], target, [third, first, second])), "first second third");
  assert.equal(onlyOutputBody(buildAgentConversationTraceTimeline([], target, merged[0].events)), "first second third");
});

// These sources cover the four adapter families; the owning host test protects
// receipt order, while this test catches presentation reordering of that order.
test("all trace adapters preserve host receive order across pages, turns and tool updates", () => {
  const { mergeAgentTraceReplicas } = require("./agent-trace-replica.ts");
  for (const source of ["codex_app_server", "claude_code", "cursor_acp"]) {
    const streamId = "11111111-1111-4111-8111-111111111111";
    const ordered = (sequence, phase, payload) => {
      const event = llmTrace(`event:${10 - sequence}`, `2026-10-13T08:00:${String(20 - sequence).padStart(2, "0")}Z`, phase, payload, source);
      event.traceOrder = { streamId, sequence };
      event.channelId = "channel:trace";
      event.agentId = "agent:trace";
      event.metadata.payload.agent = { instanceId: "trace:1" };
      return event;
    };
    const events = [
      ordered(1, "turn_started", { threadId: "thread", turnId: "first", input: "first input" }),
      ordered(2, "assistant_delta", { threadId: "thread", turnId: "first", delta: "first output" }),
      ordered(3, "turn_started", { threadId: "thread", turnId: "second", input: "second input" }),
      ordered(4, "runtime_event", { threadId: "thread", turnId: "second", category: "reasoning", status: "delta", delta: "reasoning" }),
      ordered(5, "assistant_delta", { threadId: "thread", turnId: "second", delta: "second output" }),
      ordered(6, "tool_call", { threadId: "thread", turnId: "second", update: { toolCallId: "tool-1", title: "Read file", kind: "read", status: "pending" } }),
      ordered(7, "tool_call_update", { threadId: "thread", turnId: "second", update: { toolCallId: "tool-1", status: "completed", rawOutput: "read result" } }),
    ];
    const newest = mergeAgentTraceReplicas([], [events[6], events[5], events[4], events[3]], { source: "history" });
    const all = mergeAgentTraceReplicas(newest, [events[3], events[2], events[1], events[0]], { source: "history" });
    assert.deepEqual(all[0].eventIds, events.map((event) => event.id), source);
    const timeline = buildAgentConversationTraceTimeline([], { name: source }, all[0].events);
    assert.deepEqual(timeline.slice(0, 5).map((item) => item.body), ["first input", "first output", "second input", "reasoning", "second output"], source);
    assert.equal(timeline.length, 6, source);
    assert.ok(timeline[5].fields.some((field) => field.label === "Status" && field.value === "completed"), source);
    const stale = { ...events[0], id: "stale", traceOrder: { streamId: "22222222-2222-4222-8222-222222222222", sequence: 99 } };
    assert.deepEqual(mergeAgentTraceReplicas(all, [stale], { source: "history" })[0].eventIds, all[0].eventIds);
  }
});
