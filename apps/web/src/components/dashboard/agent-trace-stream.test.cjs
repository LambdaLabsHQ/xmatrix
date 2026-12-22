"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { forAll, int, shuffle } = require("./test-pbt.cjs");
const { buildAgentConversationTraceTimeline, buildAgentTraceHeaderStatus } = require("./agent-trace-stream.ts");
const { mergeAgentTraceReplicas } = require("./agent-trace-replica.ts");

const llmTrace = (id, timestamp, phase, payload, source = "codex_app_server") => ({
  id, type: "observable_event", timestamp,
  metadata: { eventType: "llm_trace", payload: { schemaVersion: 1, source, phase, payload } },
});
const at = (sec, day = "2026-05-21") => `${day}T00:00:${typeof sec === "number" ? `${String(sec).padStart(2, "0")}.000` : sec}Z`;
const target = (name, connectedAt = at(0)) => Object.freeze({ id: `agent:${name}`, name, status: "busy", connectedAt });
const turnTrace = (id, timestamp, phase, payload) => llmTrace(id, timestamp, phase, { threadId: "thread-1", turnId: "turn-1", ...payload });
const started = (id, timestamp, input) => turnTrace(id, timestamp, "turn_started", { input });
const delta = (id, timestamp, text, extra = {}) => turnTrace(id, timestamp, "assistant_delta", { delta: text, ...extra });
const runtime = (id, timestamp, payload) => turnTrace(id, timestamp, "runtime_event", payload);
const timelineOf = (events, who = target("codex"), history = []) => buildAgentConversationTraceTimeline(history, who, events);
const renderSections = (items) => items.map((s) => `### ${s.title}\n\n${s.body}`).join("\n\n");
const onlyOutput = (items) => {
  const outputs = items.filter((item) => item.kind === "output");
  assert.equal(outputs.length, 1);
  return outputs[0].body;
};
const assertMatches = (text, patterns) => { for (const p of patterns) assert.match(text, p); };

test("PBT: streamed deltas coalesce identically regardless of chunking or event delivery order", () => {
  forAll(0x7ace01, 40, (rng) => {
    const pieces = Array.from({ length: int(rng, 1, 6) }, (_, i) => `seg${i}_${int(rng, 0, 99)}`);
    const full = pieces.join("");
    const events = [
      started("s0", at(1), "prompt"),
      ...pieces.map((p, i) => delta(`d${i}`, at(2 + i), p)),
      turnTrace("c0", at(20), "turn_completed", { text: "completed-hidden" }),
    ];
    return { full, ordered: events, shuffled: shuffle(rng, events) };
  }, ({ full, ordered, shuffled }) => {
    for (const evs of [ordered, shuffled]) {
      const items = timelineOf(evs);
      assert.equal(onlyOutput(items), full);
      assert.equal(items.some((i) => i.body.includes("completed-hidden")), false);
    }
  });
});

test("multi-turn grouping, Claude message-id splits, Grok session-only deltas, and non-interleaving", () => {
  const turns = [];
  for (let n = 1; n <= 4; n += 1) {
    turns.push(
      llmTrace(`s${n}`, at(n), "turn_started", { threadId: "t1", turnId: `turn-${n}`, input: `prompt ${n}` }),
      llmTrace(`d${n}`, at(`${String(n).padStart(2, "0")}.100`), "assistant_delta", { threadId: "t1", turnId: `turn-${n}`, delta: `output ${n}` }),
    );
  }
  const text = renderSections(timelineOf(turns));
  assertMatches(text, [/prompt 1[\s\S]*output 1[\s\S]*prompt 4[\s\S]*output 4/]);

  const claude = timelineOf([
    llmTrace("e1", at(1), "assistant_delta", { delta: "First.", messageId: "m1", rawType: "assistant" }),
    llmTrace("e2", at(2), "assistant_delta", { delta: "Second.", messageId: "m2", rawType: "assistant" }),
  ], target("claude"));
  assert.deepEqual(claude.map((i) => i.body), ["First.", "Second."]);

  const grokSessionOnly = [["g2", 2, "把"], ["g3", 3, "kache"], ["g4", 4, "日志"]].map(
    ([id, sec, d]) => llmTrace(id, at(sec, "2026-07-13"), "assistant_delta", { sessionId: "sess-1", delta: d }, "grok_acp"),
  );
  assert.equal(onlyOutput(timelineOf(grokSessionOnly, target("grok"))), "把kache日志");

  const interleaved = renderSections(timelineOf([
    started("s1", at(1), "first prompt"),
    llmTrace("s2", at(2), "turn_started", { threadId: "thread-1", turnId: "turn-2", input: "second prompt" }),
    llmTrace("d2", at(3), "assistant_delta", { threadId: "thread-1", turnId: "turn-2", delta: "second output" }),
    delta("d1", at(4), "first output"),
  ]));
  assert.ok(interleaved.indexOf("first output") < interleaved.indexOf("second prompt"));
});

test("ACP tool calls, caching isolation, reasoning, and plan updates", () => {
  const scope = { sessionId: "ses-1", threadId: "ses-1", turnId: "3" };
  const pending = llmTrace("oc-1", at(2, "2026-09-21"), "tool_call", {
    ...scope,
    update: { sessionUpdate: "tool_call", toolCallId: "call-1", title: "bash", kind: "execute", status: "pending", locations: [{ path: "/tmp/a.ts", line: 3 }], rawInput: { command: "echo hi" } },
  }, "opencode_acp");
  const completed = llmTrace("oc-2", at(3, "2026-09-21"), "tool_call_update", {
    ...scope,
    update: { sessionUpdate: "tool_call_update", toolCallId: "call-1", title: "echo hi", kind: "execute", status: "completed", rawOutput: "done-out" },
  }, "opencode_acp");
  const both = [pending, completed];
  const first = timelineOf(both, target("opencode"));
  assert.equal(timelineOf(both, target("opencode")), first);
  assert.equal(first.length, 1);
  assertMatches(first[0].body, [/Tool: bash/, /Kind: execute/, /Status: completed/, /\/tmp\/a\.ts:3/, /done-out/]);

  const pendingOnly = timelineOf([pending], target("opencode"));
  assert.match(pendingOnly[0].body, /Status: pending/);
  assert.doesNotMatch(pendingOnly[0].body, /done-out/);

  const rp = timelineOf([
    llmTrace("r1", at(2), "runtime_event", { ...scope, category: "reasoning", status: "delta", delta: "inspecting" }, "opencode_acp"),
    llmTrace("p1", at(3), "runtime_event", { ...scope, category: "plan", status: "info", summary: "Plan updated", details: { entries: [{ content: "Inspect", status: "in_progress" }] } }, "opencode_acp"),
  ], target("opencode"));
  assert.ok(rp.some((i) => i.title === "Reasoning" && /inspecting/.test(i.body)));
  assert.ok(rp.some((i) => i.title === "Plan" && /Inspect/.test(i.body)));
});

test("Codex/Claude tool payloads, deltas, fileChange patches, hidden noisy events, and future shapes", () => {
  const cases = [
    {
      events: [
        started("e1", at(1), "run"),
        delta("e2", at(2), "before"),
        runtime("e3", at(3), { runtimeMethod: "rawResponseItem/started", category: "tool", status: "started", itemId: "t1", itemType: "function_call", toolName: "exec_command", details: { arguments: { cmd: "rg x" } } }),
        runtime("e4", at(4), { runtimeMethod: "rawResponseItem/completed", category: "tool", status: "completed", itemId: "t1", itemType: "function_call", toolName: "exec_command", details: { output: "hit" } }),
        delta("e5", at(5), "after"),
      ],
      matches: [/before[\s\S]*Tool: exec_command[\s\S]*after/, /"cmd": "rg x"/, /Output:\s+hit/],
    },
    {
      events: [
        started("e1", at(1), "tools"),
        runtime("e2", at(2), { runtimeMethod: "responseItem/completed", category: "tool", status: "completed", summary: "tool completed: shell_command", itemType: "local_shell_call", toolName: "shell_command", details: { action: { command: "git status" }, output: "clean" } }),
        runtime("e3", at(3), { runtimeMethod: "rawResponseItem/completed", category: "tool", status: "completed", summary: "tool completed: function_call_output", itemType: "function_call_output", details: { call_id: "c1", output: "Exit code: 0" } }),
        runtime("e4", at(4), { runtimeMethod: "responseItem/completed", category: "tool", status: "completed", summary: "tool completed: patch_apply_end", itemType: "patch_apply_end", details: { success: true, changes: ["a.rs"] } }),
        runtime("e5", at(5), { runtimeMethod: "item/commandExecution/outputDelta", category: "tool", status: "delta", itemId: "cmd1", itemType: "commandExecution", toolName: "shell_command", details: { delta: "line1\n" } }),
        runtime("e6", at(6), { runtimeMethod: "item/commandExecution/outputDelta", category: "tool", status: "delta", itemId: "cmd1", itemType: "commandExecution", toolName: "shell_command", details: { delta: "line2" } }),
      ],
      matches: [/git status/, /Call ID: c1/, /Success: true/, /line1\nline2/],
    },
    {
      events: [
        llmTrace("c1", at(1), "tool_call_started", { sourceMethod: "stream-json/assistant", item: { type: "tool_use", id: "u1", name: "Read", input: { file_path: "a.ts" } } }),
        llmTrace("c2", at(2), "tool_result", { sourceMethod: "stream-json/user", item: { type: "tool_result", tool_use_id: "u1", content: "loaded" } }),
        turnTrace("c3", at(3), "model_notice", { message: "compacted" }),
      ],
      matches: [/Tool: Read/, /"file_path": "a\.ts"/, /Tool result[\s\S]*loaded/, /Model Notice[\s\S]*compacted/],
    },
  ];
  for (const c of cases) assertMatches(renderSections(timelineOf(c.events)), c.matches);

  const nestedTool = timelineOf([
    runtime("m1", at(1), {
      runtimeMethod: "item/completed", category: "tool", status: "completed", summary: "tool completed: mcpToolCall", itemId: "mcp-1",
      details: { item: { id: "mcp-1", type: "mcpToolCall", status: "completed", tool: "take_snapshot", arguments: { verbose: false }, result: { ok: true } } },
      rawPreview: '{"item":{"type":"mcpToolCall"}}',
    }),
  ])[0];
  assert.ok(nestedTool.fields.some((f) => f.label === "Tool" && f.value === "take_snapshot"));
  for (const label of ["Arguments", "Output", "Raw preview"]) assert.ok(nestedTool.blocks.some((b) => b.label === label && b.collapsed));

  const patchTools = timelineOf([
    runtime("p1", at(1), { runtimeMethod: "item/fileChange/patchUpdated", category: "tool", status: "delta", itemType: "fileChange", details: { delta: ".run_id" } }),
    runtime("p2", at(2), { runtimeMethod: "item/completed", category: "tool", status: "completed", itemType: "fileChange", details: { type: "fileChange", path: "a.tsx", changes: [{ diff: "+newLine", kind: { type: "update" } }] } }),
  ]).filter((i) => i.kind === "tool");
  assert.equal(patchTools.length, 1);
  assert.ok(patchTools[0].blocks.some((b) => b.format === "diff" && b.text.includes("+newLine")));

  const filtered = timelineOf([
    started("f1", at(1), "go"),
    runtime("f2", at(2), { runtimeMethod: "turn/diff/updated", category: "turn", status: "info", summary: "diff" }),
    runtime("f3", at(3), { runtimeMethod: "item/completed", category: "item", status: "completed", details: { type: "userMessage" } }),
    runtime("f4", at(4), { runtimeMethod: "item/started", category: "reasoning", status: "started", itemType: "reasoning" }),
    delta("f5", at(5), "done"),
  ]);
  assert.deepEqual(filtered.map((i) => i.title), ["Input", "Reasoning", "Output"]);
});

test("reconnect coalescing, recovery, header status, and nanosecond/traceOrder preservation", () => {
  const reconnect = (id, sec, n) => runtime(id, at(sec), {
    runtimeMethod: "error", category: "connection", status: "retrying",
    summary: `Reconnecting... ${n}/5`, message: `Reconnecting... ${n}/5`,
    details: { error: { message: `Reconnecting... ${n}/5`, additionalDetails: "timed out" } },
  });
  const retrying = [started("s1", at(1), "work"), reconnect("r2", 2, 2), reconnect("r3", 3, 3)];
  const retryingTl = timelineOf(retrying);
  assert.equal(retryingTl.filter((i) => i.title === "Connection reconnecting").length, 1);
  assert.deepEqual(buildAgentTraceHeaderStatus(retrying).title, "Reconnecting");

  const recovered = [...retrying, delta("d1", at(4), "ok")];
  assert.equal(buildAgentTraceHeaderStatus(recovered), null);
  assert.ok(timelineOf(recovered).some((i) => i.title === "Connection restored"));

  const failed = [...retrying, turnTrace("f1", at(5), "turn_failed", { error: "connection lost" })];
  assert.deepEqual(buildAgentTraceHeaderStatus(failed).title, "Connection lost");
  assert.equal(buildAgentTraceHeaderStatus([...failed, llmTrace("s2", at(10), "turn_started", { threadId: "thread-1", turnId: "turn-2", input: "retry" })]), null);

  const chunk = (id, ts, text) => {
    const ev = turnTrace(id, ts, "assistant_delta", { delta: text });
    ev.channelId = "c"; ev.agentId = "a"; ev.metadata.payload.agent = { instanceId: "cursor:3" };
    return ev;
  };
  const c1 = chunk("z", "2026-10-13T08:00:00.123000001Z", "first ");
  const c2 = chunk("m", "2026-10-13T10:00:00.123000002+02:00", "second ");
  const c3 = chunk("a", "2026-10-13T08:00:00.123000003Z", "third");
  const merged = mergeAgentTraceReplicas(mergeAgentTraceReplicas([], [c3]), [c2, c1], { source: "history" });
  assert.equal(onlyOutput(timelineOf(merged[0].events)), "first second third");

  for (const source of ["codex_app_server", "claude_code", "cursor_acp"]) {
    const streamId = "11111111-1111-4111-8111-111111111111";
    const mk = (seq, phase, payload) => {
      const ev = llmTrace(`e:${10 - seq}`, `2026-10-13T08:00:${String(20 - seq).padStart(2, "0")}Z`, phase, payload, source);
      ev.traceOrder = { streamId, sequence: seq }; ev.channelId = "c"; ev.agentId = "a"; ev.metadata.payload.agent = { instanceId: "trace:1" };
      return ev;
    };
    const evs = [mk(1, "turn_started", { threadId: "t", turnId: "1", input: "in1" }), mk(2, "assistant_delta", { threadId: "t", turnId: "1", delta: "out1" })];
    const all = mergeAgentTraceReplicas(mergeAgentTraceReplicas([], [evs[1]]), [evs[0]], { source: "history" });
    assert.deepEqual(timelineOf(all[0].events, target(source)).map((i) => i.body), ["in1", "out1"]);
  }
});
