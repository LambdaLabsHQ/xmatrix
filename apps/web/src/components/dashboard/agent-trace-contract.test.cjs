"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { forAll, int, shuffle } = require("./test-pbt.cjs");
const {
  agentTraceHistoryStatusCopy,
  agentTraceOlderPageErrorCopy,
  holdAgentTraceReadThroughFailure,
  liveSyncDelayMs,
  mergeTraceInstanceHistoryResponses,
  parseAgentTraceHistoryResponse,
  planAgentTraceHistoryRequests,
  startAgentTraceHistoryBootstrap,
  startAgentTraceHistorySync,
} = require("./agent-trace-on-demand.ts");
const {
  mergeAgentTraceReplicas,
  visibleAgentTraceReplicasForHistoryReads,
} = require("./agent-trace-replica.ts");
const {
  buildAgentConversationTraceTimeline,
  buildAgentTraceHeaderStatus,
} = require("./agent-trace-stream.ts");
const {
  agentTraceExactInstanceIds,
  agentTraceInstanceIds,
  agentTraceScopeMatchesTarget,
  resolveAgentTraceTargetOwner,
} = require("./agent-trace-target.ts");

const noop = () => undefined;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flushImmediate = () => new Promise((resolve) => setImmediate(resolve));

function onDemandTrace(instanceId, id = `event:${instanceId}`, timestamp = "2026-07-20T00:00:00.000Z") {
  return {
    id,
    type: "event_published",
    channelId: "channel:one",
    agentId: "agent:codex",
    agentName: "codex",
    timestamp,
    metadata: {
      eventType: "llm_trace",
      payload: {
        channelId: "channel:one",
        agent: { id: "agent:codex", instanceId },
        phase: "assistant_delta",
        payload: { delta: id },
      },
    },
  };
}

const historyPage = (instanceId, options = {}) => ({
  availability: "available",
  complete: true,
  events: [onDemandTrace(instanceId)],
  cursor: null,
  ...options,
});

const missingHistory = (availability, reason = availability === "expired" ? "host_expired" : "host_offline") => ({
  availability,
  complete: false,
  events: [],
  reason,
  cursor: null,
});

const historyResp = (instanceId, events, page = {}) => Response.json(historyPage(instanceId, { events, ...page }));
const traceAtSec = (instanceId, id, sec) => onDemandTrace(instanceId, id,
  `2026-07-20T00:00:${String(sec).padStart(2, "0")}Z`);
const statusState = (phase, extra = {}) => ({ instanceId: "i1", phase, complete: false, eventCount: 0, ...extra });

const startBootstrap = (opts) => startAgentTraceHistoryBootstrap({ instanceIds: ["instance:one"], onState: noop,
  onEvents: noop, ...opts });
const startSync = (opts) => startAgentTraceHistorySync({ instanceIds: ["instance:one"], refreshIntervalMs: 60_000,
  onState: noop, onEvents: noop, ...opts });

async function waitFor(predicate, timeoutMs = 1_000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("condition was not reached");
    await sleep(10);
  }
}

async function startTimedSync(t, options, ticks = [250]) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000 });
  const sync = startSync({ refreshIntervalMs: 250, ...options });
  t.after(() => sync.cancel());
  await sync.firstDone;
  for (const deltaMs of ticks) {
    t.mock.timers.tick(deltaMs);
    await flushImmediate();
  }
  return sync;
}

function replicaTrace(id, channelId, instanceId, delta, channelInstanceId = instanceId, agentId = "agent:codex") {
  return {
    id,
    type: "observable_event",
    channelId,
    agentId,
    agentName: agentId,
    workspaceUserId: "owner",
    timestamp: `2026-05-23T00:00:0${id.slice(-1)}.000Z`,
    metadata: {
      eventType: "llm_trace",
      payload: {
        schemaVersion: 1,
        channelId,
        source: "codex_app_server",
        phase: "assistant_delta",
        agent: { id: agentId, instanceId, channelInstanceId, runtimeInstanceId: "runtime-shared" },
        payload: { threadId: "shared-thread", turnId: "shared-turn", delta },
      },
    },
  };
}

const llmTrace = (id, timestamp, phase, payload, source = "codex_app_server") => ({
  id,
  type: "observable_event",
  timestamp,
  metadata: { eventType: "llm_trace", payload: { schemaVersion: 1, source, phase, payload } },
});
const at = (sec,
  day = "2026-05-21") => `${day}T00:00:${typeof sec === "number" ? `${String(sec).padStart(2, "0")}.000` : sec}Z`;
const traceTarget = (name,
  connectedAt = at(0)) => Object.freeze({ id: `agent:${name}`, name, status: "busy", connectedAt });
const turnTrace = (id, ts, phase, payload) => llmTrace(id, ts, phase,
  { threadId: "thread-1", turnId: "turn-1", ...payload });
const timelineOf = (events, who = traceTarget("codex"), history = []) => buildAgentConversationTraceTimeline(history,
  who, events);
const renderSections = (items) => items.map((s) => `### ${s.title}\n\n${s.body}`).join("\n\n");
const onlyOutput = (items) => {
  const outputs = items.filter((item) => item.kind === "output");
  assert.equal(outputs.length, 1);
  return outputs[0].body;
};

test("wire parsing, merge completeness, bounded planning, status copy, and read-through failure grace", () => {
  assert.deepEqual(parseAgentTraceHistoryResponse(missingHistory("expired", "host_expired"), "instance:one"), {
    ...missingHistory("expired", "host_expired"),
    nextCursor: null,
  });
  for (const [payload, pat] of [
    [{ availability: "unavailable", complete: true, events: [], cursor: null }, /cannot claim retained history/],
    [historyPage("instance:other"), /invalid event/],
    [{ ...historyPage("instance:one"), cursor: "next" }, /incomplete/],
    [historyPage("instance:one", { nextCursor: 7 }), /cursor is invalid/],
    [historyPage("instance:one", { nextCursor: "" }), /cursor is invalid/],
    [historyPage("instance:one", { nextCursor: "x".repeat(241) }), /cursor is invalid/],
  ]) {
    assert.throws(() => parseAgentTraceHistoryResponse(payload, "instance:one"), pat);
  }
  const paged = parseAgentTraceHistoryResponse(historyPage("instance:one", { nextCursor: "2026-07-20T00:00:00Z|e1" }),
    "instance:one");
  assert.equal(paged.complete, false);
  assert.equal(paged.nextCursor, "2026-07-20T00:00:00Z|e1");

  const avail = parseAgentTraceHistoryResponse(historyPage("instance:a"), "instance:a");
  for (const av of ["unavailable", "expired"]) {
    const merged = mergeTraceInstanceHistoryResponses(["instance:a", "instance:b"], [
      { instanceId: "instance:a", response: avail },
      { instanceId: "instance:b", response: parseAgentTraceHistoryResponse(missingHistory(av), "instance:b") },
    ]);
    assert.equal(merged.complete, false);
    assert.deepEqual(merged.events.map((e) => e.id), ["event:instance:a"]);
  }
  const both = mergeTraceInstanceHistoryResponses(["instance:a", "instance:b"], [
    { instanceId: "instance:a", response: avail },
    { instanceId: "instance:b", response: parseAgentTraceHistoryResponse(historyPage("instance:b"), "instance:b") },
  ]);
  assert.equal(both.complete, true);

  const plan = planAgentTraceHistoryRequests(Array.from({ length: 20 },
    (_, i) => `instance:${i}`).concat("instance:0"));
  assert.equal(plan.instanceIds.length, 16);
  assert.equal(plan.omittedCount, 4);

  for (const [state, title] of [
    [statusState("unavailable", { reason: "host_offline" }), "Agent host is offline"],
    [statusState("unavailable", { reason: "host_overloaded" }), "Agent host is busy"],
    [statusState("unavailable"), "Agent host could not read its trace"],
    [statusState("unavailable", { reason: "host_timeout" }), "Agent host timed out"],
    [statusState("expired"), "Local trace retention expired"],
    [statusState("available", { eventCount: 3 }), "Only recent trace history is available"],
    [statusState("available", { eventCount: 3, nextCursor: "t|e" }), null],
    [statusState("error", { reason: "trace_access_denied" }), "You cannot view this trace"],
    [statusState("error", { reason: "postgres_trace_access_unavailable" }), "Agent host trace request failed"],
    [statusState("error", { reason: "http_401" }), "Your session expired"],
    [statusState("available", { complete: true, eventCount: 3 }), null],
  ]) {
    const copy = agentTraceHistoryStatusCopy(state);
    assert.equal(title === null ? copy : copy.title, title);
  }

  const shown = statusState("available", { eventCount: 3, nextCursor: "t|e" });
  for (const [phase, reason] of [["unavailable", "host_timeout"], ["unavailable", "host_overloaded"],
    ["error", "http_503"], ["error", "request_failed"]]) {
    const held = holdAgentTraceReadThroughFailure(shown, statusState(phase, { reason }), 1_000_000);
    assert.equal(held.phase, "available");
    assert.equal(held.staleSince, 1_000_000);
    assert.equal("nextCursor" in held, false);
  }
  const stale = holdAgentTraceReadThroughFailure(shown, statusState("unavailable", { reason: "host_timeout" }),
    1_000_000);
  assert.equal(holdAgentTraceReadThroughFailure(stale, statusState("unavailable", { reason: "host_timeout" }),
    1_029_999).staleSince,
    1_000_000);
  assert.equal(holdAgentTraceReadThroughFailure(stale, statusState("unavailable", { reason: "host_timeout" }),
    1_030_000),
    null);
  for (const [phase, reason] of [["error", "trace_access_denied"], ["error", "http_401"], ["error", "http_403"],
    ["expired", "host_expired"]]) {
    assert.equal(holdAgentTraceReadThroughFailure(shown, statusState(phase, { reason }), 1), null);
  }
  assert.equal(holdAgentTraceReadThroughFailure(undefined, statusState("unavailable", { reason: "host_timeout" }), 1),
    null);

  const failures = new Map();
  const nextDelay = (failed,
    extra = {}) => liveSyncDelayMs({ held: false, failed, refreshIntervalMs: 1_000, failures, instanceId: "i",
      ...extra });
  assert.equal(nextDelay(false), 1_000);
  assert.deepEqual([nextDelay(true), nextDelay(true), nextDelay(true)], [2_000, 4_000, 8_000]);
  for (let i = 0; i < 10; i += 1) nextDelay(true);
  assert.equal(nextDelay(true), 30_000);
  assert.equal(nextDelay(false), 1_000);
  assert.equal(nextDelay(false, { held: true }), 0);
});

test("on-demand bootstrap handles concurrency, cancellation, timeouts, invalid responses, and bounded omission",
  async () => {
  for (const peer of ["unavailable", "rejected"]) {
    const states = [];
    const accepted = [];
    let completed;
    await startBootstrap({
      instanceIds: ["instance:available", `instance:${peer}`],
      fetchHistory: async (id) => {
        if (id === "instance:available") return Response.json(historyPage(id));
        return peer === "unavailable"
          ? Response.json(missingHistory("unavailable", "host_offline"))
          : Response.json({ code: "trace_access_denied" }, { status: 403 });
      },
      onState: (s) => states.push(s),
      onEvents: (id, evs) => accepted.push([id, ...evs.map((e) => e.id)]),
      onComplete: (r) => { completed = r; },
    }).done;
    assert.equal(completed.complete, false);
    assert.deepEqual(accepted, [["instance:available", "event:instance:available"]]);
    assert.equal(states.find((s) => s.instanceId === `instance:${peer}` && s.phase !== "loading").phase,
      peer === "unavailable" ? "unavailable" : "error");
  }

  let inFlight = 0;
  let peak = 0;
  const calls = [];
  await startBootstrap({
    instanceIds: ["instance:a", "instance:b", "instance:a", "instance:c"],
    concurrency: 2,
    fetchHistory: async (id, opts) => {
      calls.push([id, opts.limit]);
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await sleep(5);
      inFlight -= 1;
      return Response.json(historyPage(id));
    },
  }).done;
  assert.equal(peak, 2);
  assert.deepEqual(calls.map(([id]) => id).sort(), ["instance:a", "instance:b", "instance:c"]);

  let resolveLate;
  const lateAccepted = [];
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const liveTimeouts = new Set();
  globalThis.setTimeout = (...args) => {
    const handle = origSetTimeout(...args);
    liveTimeouts.add(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => {
    liveTimeouts.delete(handle);
    return origClearTimeout(handle);
  };
  try {
    const cancelled = startBootstrap({
      instanceIds: ["instance:late"],
      timeoutMs: 30_000,
      fetchHistory: () => new Promise((r) => { resolveLate = r; }),
      onEvents: (_id, evs) => lateAccepted.push(...evs),
    });
    assert.equal(liveTimeouts.size, 1);
    cancelled.cancel();
    assert.equal(liveTimeouts.size, 0, "cancel() must clear scoped timeout immediately before fetch settles");
    resolveLate(Response.json(historyPage("instance:late")));
    await cancelled.done;
    assert.deepEqual(lateAccepted, []);
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }

  let boundedComplete;
  const bounded = startBootstrap({
    instanceIds: ["instance:a", "instance:b", "instance:c"],
    maxInstances: 2,
    fetchHistory: async (id) => Response.json(historyPage(id)),
    onComplete: (r) => { boundedComplete = r; },
  });
  await bounded.done;
  assert.equal(bounded.plan.omittedCount, 1);
  assert.equal(boundedComplete.complete, false);

  const timeoutStates = [];
  await startBootstrap({
    instanceIds: ["instance:timeout"],
    timeoutMs: 5,
    fetchHistory: (_id,
      { signal }) => new Promise((_r, rej) => signal.addEventListener("abort", () => rej(new Error("aborted")),
        { once: true })),
    onState: (s) => timeoutStates.push(s),
  }).done;
  assert.equal(timeoutStates.at(-1).reason, "request_timeout");
  assert.throws(() => startBootstrap({ fetchHistory: async () => Response.json({}), headLimit: 501 }),
    /limit is invalid/);
});

test("on-demand sync supports incremental watermarks, paging, long-poll, backoff, and visibility suspend/resume",
  async (t) => {
  // Paging & join duplicate loadOlder & unsupported host paging
  const cursor = "2026-07-20T00:00:02Z|event:2";
  const pagedAccepted = [];
  const pagedSync = startSync({
    fetchHistory: async (id, opts) =>
      opts.before === cursor
        ? historyResp(id, [traceAtSec(id, "event:1", 1)], { complete: true, nextCursor: null })
        : historyResp(id, [traceAtSec(id, "event:2", 2)], { complete: false, nextCursor: cursor }),
    onEvents: (_id, evs) => pagedAccepted.push(...evs.map((e) => e.id)),
  });
  await pagedSync.firstDone;
  const [older,
    joined] = await Promise.all([pagedSync.loadOlder("instance:one", cursor),
      pagedSync.loadOlder("instance:one", cursor)]);
  assert.deepEqual(older, { phase: "available", nextCursor: null, complete: true, eventCount: 1 });
  assert.deepEqual(joined, older);
  assert.deepEqual(pagedAccepted, ["event:2", "event:1"]);
  pagedSync.cancel();

  const noPageSync = startSync({
    fetchHistory: async (id, opts) =>
      Response.json(opts.before
        ? historyPage(id, { events: [], complete: false, reason: "host_paging_unsupported" })
        : historyPage(id, { complete: false, nextCursor: cursor })),
  });
  await noPageSync.firstDone;
  const noPageRes = await noPageSync.loadOlder("instance:one", cursor);
  noPageSync.cancel();
  assert.match(agentTraceOlderPageErrorCopy(noPageRes), /xmatrix update/);

  // Long-poll independent per instance
  const counts = { "instance:slow": 0, "instance:fast": 0 };
  let releaseSlow;
  const slowHeld = new Promise((r) => { releaseSlow = r; });
  const lpSync = startSync({
    instanceIds: ["instance:slow", "instance:fast"],
    waitMs: 400,
    fetchHistory: async (id, opts) => {
      counts[id] += 1;
      if (!opts.since) return historyResp(id, [traceAtSec(id, `${id}:0`, 0)]);
      if (id === "instance:slow") {
        await slowHeld;
        return historyResp(id, []);
      }
      return historyResp(id, [traceAtSec(id, `${id}:${counts[id]}`, counts[id])]);
    },
  });
  await lpSync.firstDone;
  await waitFor(() => counts["instance:fast"] >= 4);
  assert.equal(counts["instance:slow"], 2);
  lpSync.cancel();
  releaseSlow();
  await flushImmediate();

  // Multi-page gap + traceOrder watermark + visibility suspend/resume under fake timers
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const win = new EventTarget();
  const oldDoc = globalThis.document;
  const oldWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = win;
  t.after(() => { globalThis.document = oldDoc; globalThis.window = oldWin; });

  const streamId = "11111111-1111-4111-8111-111111111111";
  const pos = (n) => `received:${streamId}:${n}`;
  const gapReads = [];
  const gapSync = await startTimedSync(t, {
    headLimit: 100,
    fetchHistory: async (id, opts) => {
      gapReads.push({ since: opts.since, before: opts.before, limit: opts.limit });
      const seqs = opts.before ? [3, 2] : !opts.since ? [2, 1] : gapReads.length === 2 ? [5, 4] : [];
      const evs = seqs.map((sequence) => ({ ...traceAtSec(id, `e:${sequence}`, 6 - sequence),
        traceOrder: { streamId, sequence } }));
      return historyResp(id, evs, gapReads.length === 2 ? { complete: false, nextCursor: pos(4) } : {});
    },
  }, [250, 250]);
  assert.equal(gapReads[0].limit, 100);
  assert.equal(gapReads[1].since, pos(2));
  assert.equal(gapReads[2].before, pos(4));
  assert.equal(gapReads[3].since, pos(5));
  gapSync.cancel();

  const visReqs = [];
  const visSync = startSync({
    refreshIntervalMs: 250,
    waitMs: 25_000,
    fetchHistory: async (id, opts) => {
      visReqs.push(opts);
      if (!opts.since) return Response.json(historyPage(id));
      return new Promise((_, rej) => opts.signal.addEventListener("abort", () => rej(opts.signal.reason),
        { once: true }));
    },
  });
  await visSync.firstDone;
  t.mock.timers.tick(250);
  await flushImmediate();
  assert.equal(visReqs.length, 2);
  win.dispatchEvent(new Event("xmatrix:native-suspend"));
  assert.equal(visReqs[1].signal.aborted, true);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("xmatrix:native-resume"));
  t.mock.timers.tick(60_000);
  await flushImmediate();
  assert.equal(visReqs.length, 2);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(0);
  await flushImmediate();
  assert.equal(visReqs.length, 3);
  assert.equal(visReqs[2].since, visReqs[1].since);
  visSync.cancel();
});

test("trace replicas isolate instances, prefer live over history, filter unavailable reads, and cap events", () => {
  const r1 = mergeAgentTraceReplicas([], [
    replicaTrace("e1", "ch-a", "inst-alpha", "a1", "1"),
    replicaTrace("e2", "ch-a", "inst-beta", "a2", "1"),
    replicaTrace("e3", "ch-b", "inst-alpha", "b1", "1"),
  ]);
  assert.equal(r1.length, 3);
  assert.deepEqual(r1.map((r) => r.scope.instanceId), ["inst-alpha", "inst-beta", "inst-alpha"]);

  const histEv = replicaTrace("same", "ch-a", "i1", "history");
  const liveEv = replicaTrace("same", "ch-a", "i1", "live");
  const fromHist = mergeAgentTraceReplicas([], [histEv], { source: "history" });
  const liveWins = mergeAgentTraceReplicas(fromHist, [liveEv], { source: "live" });
  assert.equal(liveWins[0].events[0].metadata.payload.payload.delta, "live");
  assert.equal(mergeAgentTraceReplicas(liveWins, [histEv],
    { source: "history" })[0].events[0].metadata.payload.payload.delta,
    "live");

  const visReplicas = mergeAgentTraceReplicas([], [
    replicaTrace("e1", "ch-a", "avail", "ok"),
    replicaTrace("e2", "ch-a", "loading", "ok"),
    replicaTrace("e3", "ch-a", "unavail", "no"),
    replicaTrace("e4", "ch-a", "expired", "no"),
    replicaTrace("e5", "ch-a", "err", "no"),
  ]);
  const visible = visibleAgentTraceReplicasForHistoryReads(visReplicas, [
    { instanceId: "avail", phase: "available" },
    { instanceId: "loading", phase: "loading" },
    { instanceId: "unavail", phase: "unavailable" },
    { instanceId: "expired", phase: "expired" },
    { instanceId: "err", phase: "error" },
  ]);
  assert.deepEqual(visible.map((r) => r.scope.instanceId), ["avail", "loading"]);

  const newest = mergeAgentTraceReplicas([], [replicaTrace("e8", "c1", "i1", "8"), replicaTrace("e9", "c1", "i1", "9")],
    { source: "history" });
  const merged = mergeAgentTraceReplicas(newest,
    [replicaTrace("e3", "c1", "i1", "3"), replicaTrace("e1", "c1", "i1", "1"), replicaTrace("e8", "c1", "i1", "late")],
      { source: "history" });
  assert.deepEqual(merged[0].eventIds, ["e1", "e3", "e8", "e9"]);
  assert.equal(merged[0].events[2].metadata.payload.payload.delta, "8");
  const capped = mergeAgentTraceReplicas(merged, [replicaTrace("e5", "c1", "i1", "5")],
    { source: "live", maxEventsPerReplica: 3 });
  assert.deepEqual(capped[0].eventIds, ["e5", "e8", "e9"]);
  assert.deepEqual(capped[0].liveEventIds, ["e5"]);
});

test("trace stream PBT delta coalescing, multi-turn/ACP/tool/patch formatting, reconnects, and traceOrder", () => {
  forAll(0x7ace01, 30, (rng) => {
    const pieces = Array.from({ length: int(rng, 1, 6) }, (_, i) => `seg${i}_${int(rng, 0, 99)}`);
    const events = [
      turnTrace("s0", at(1), "turn_started", { input: "prompt" }),
      ...pieces.map((p, i) => turnTrace(`d${i}`, at(2 + i), "assistant_delta", { delta: p })),
      turnTrace("c0", at(20), "turn_completed", { text: "hidden" }),
    ];
    return { full: pieces.join(""), ordered: events, shuffled: shuffle(rng, events) };
  }, ({ full, ordered, shuffled }) => {
    for (const evs of [ordered, shuffled]) {
      const items = timelineOf(evs);
      assert.equal(onlyOutput(items), full);
      assert.equal(items.some((i) => i.body.includes("hidden")), false);
    }
  });

  // Multi-turn, Claude message splits, Grok session deltas, ACP tools, reasoning & plan
  const claude = timelineOf([
    llmTrace("e1", at(1), "assistant_delta", { delta: "First.", messageId: "m1", rawType: "assistant" }),
    llmTrace("e2", at(2), "assistant_delta", { delta: "Second.", messageId: "m2", rawType: "assistant" }),
  ], traceTarget("claude"));
  assert.deepEqual(claude.map((i) => i.body), ["First.", "Second."]);

  const grok = [["g2", 2, "把"], ["g3", 3, "日志"]].map(([id, sec, d]) =>
    llmTrace(id, at(sec, "2026-07-13"), "assistant_delta", { sessionId: "s1", delta: d }, "grok_acp"),
  );
  assert.equal(onlyOutput(timelineOf(grok, traceTarget("grok"))), "把日志");

  const scope = { sessionId: "ses-1", threadId: "ses-1", turnId: "3" };
  const acpPending = llmTrace("oc-1", at(2), "tool_call",
    { ...scope, update: { sessionUpdate: "tool_call", toolCallId: "c1", title: "bash", kind: "execute",
      status: "pending", locations: [{ path: "/tmp/a.ts", line: 3 }], rawInput: { command: "echo hi" } } },
      "opencode_acp");
  const acpDone = llmTrace("oc-2", at(3), "tool_call_update",
    { ...scope, update: { sessionUpdate: "tool_call_update", toolCallId: "c1", title: "echo hi", kind: "execute",
      status: "completed", rawOutput: "done-out" } },
      "opencode_acp");
  const acpBoth = [acpPending, acpDone];
  const acpTarget = traceTarget("opencode");
  const acpTl = timelineOf(acpBoth, acpTarget);
  assert.equal(timelineOf(acpBoth, acpTarget), acpTl);
  assert.match(acpTl[0].body, /Tool: bash[\s\S]*\/tmp\/a\.ts:3[\s\S]*done-out/);

  const rp = timelineOf([
    llmTrace("r1", at(2), "runtime_event", { ...scope, category: "reasoning", status: "delta", delta: "inspecting" },
      "opencode_acp"),
    llmTrace("p1", at(3), "runtime_event",
      { ...scope, category: "plan", status: "info", summary: "Plan",
        details: { entries: [{ content: "Step 1", status: "in_progress" }] } },
        "opencode_acp"),
  ], traceTarget("opencode"));
  assert.ok(rp.some((i) => i.title === "Reasoning" && /inspecting/.test(i.body)));
  assert.ok(rp.some((i) => i.title === "Plan" && /Step 1/.test(i.body)));

  // Codex/Claude tools, mcpToolCall, fileChange diff, hidden noise
  const toolText = renderSections(timelineOf([
    turnTrace("e1", at(1), "turn_started", { input: "run" }),
    turnTrace("e2", at(2), "runtime_event",
      { runtimeMethod: "rawResponseItem/started", category: "tool", status: "started", itemId: "t1",
        itemType: "function_call", toolName: "exec_command", details: { arguments: { cmd: "rg x" } } }),
    turnTrace("e3", at(3), "runtime_event",
      { runtimeMethod: "rawResponseItem/completed", category: "tool", status: "completed", itemId: "t1",
        itemType: "function_call", toolName: "exec_command", details: { output: "hit" } }),
    turnTrace("e4", at(4), "runtime_event",
      { runtimeMethod: "item/commandExecution/outputDelta", category: "tool", status: "delta", itemId: "cmd1",
        itemType: "commandExecution", toolName: "shell_command", details: { delta: "l1\n" } }),
    turnTrace("e5", at(5), "runtime_event",
      { runtimeMethod: "item/commandExecution/outputDelta", category: "tool", status: "delta", itemId: "cmd1",
        itemType: "commandExecution", toolName: "shell_command", details: { delta: "l2" } }),
    llmTrace("c1", at(6), "tool_call_started",
      { sourceMethod: "stream-json/assistant",
        item: { type: "tool_use", id: "u1", name: "Read", input: { file_path: "a.ts" } } }),
    llmTrace("c2", at(7), "tool_result",
      { sourceMethod: "stream-json/user", item: { type: "tool_result", tool_use_id: "u1", content: "loaded" } }),
    turnTrace("c3", at(8), "model_notice", { message: "compacted" }),
  ]));
  assert.match(toolText, /exec_command[\s\S]*hit[\s\S]*l1\nl2[\s\S]*Tool: Read[\s\S]*loaded[\s\S]*compacted/);

  const nested = timelineOf([
    turnTrace("m1", at(1), "runtime_event", {
      runtimeMethod: "item/completed", category: "tool", status: "completed", summary: "tool completed: mcpToolCall",
        itemId: "mcp-1",
      details: { item: { id: "mcp-1", type: "mcpToolCall", status: "completed", tool: "take_snapshot",
        arguments: { verbose: false }, result: { ok: true } } },
      rawPreview: '{"item":{"type":"mcpToolCall"}}',
    }),
  ])[0];
  assert.ok(nested.fields.some((f) => f.label === "Tool" && f.value === "take_snapshot"));
  assert.ok(nested.blocks.some((b) => b.label === "Arguments" && b.collapsed));

  const patchTools = timelineOf([
    turnTrace("p1", at(1), "runtime_event",
      { runtimeMethod: "item/fileChange/patchUpdated", category: "tool", status: "delta", itemType: "fileChange",
        details: { delta: ".run" } }),
    turnTrace("p2", at(2), "runtime_event",
      { runtimeMethod: "item/completed", category: "tool", status: "completed", itemType: "fileChange",
        details: { type: "fileChange", path: "a.tsx", changes: [{ diff: "+new", kind: { type: "update" } }] } }),
  ]).filter((i) => i.kind === "tool");
  assert.equal(patchTools.length, 1);
  assert.ok(patchTools[0].blocks.some((b) => b.format === "diff" && b.text.includes("+new")));

  // Reconnect coalescing, recovery, header status, nanosecond ordering
  const recon = (id, sec, n) => turnTrace(id, at(sec), "runtime_event",
    { runtimeMethod: "error", category: "connection", status: "retrying", summary: `Reconnecting... ${n}/5`,
      message: `Reconnecting... ${n}/5`, details: { error: { message: `Reconnecting... ${n}/5` } } });
  const retrying = [turnTrace("s1", at(1), "turn_started", { input: "w" }), recon("r2", 2, 2), recon("r3", 3, 3)];
  assert.equal(timelineOf(retrying).filter((i) => i.title === "Connection reconnecting").length, 1);
  assert.equal(buildAgentTraceHeaderStatus(retrying).title, "Reconnecting");
  const recovered = [...retrying, turnTrace("d1", at(4), "assistant_delta", { delta: "ok" })];
  assert.equal(buildAgentTraceHeaderStatus(recovered), null);
  assert.ok(timelineOf(recovered).some((i) => i.title === "Connection restored"));
  const failed = [...retrying, turnTrace("f1", at(5), "turn_failed", { error: "connection lost" })];
  assert.equal(buildAgentTraceHeaderStatus(failed).title, "Connection lost");

  const streamId = "11111111-1111-4111-8111-111111111111";
  const mkOrd = (seq, phase, payload) => {
    const ev = llmTrace(`e:${10 - seq}`, `2026-10-13T08:00:${String(20 - seq).padStart(2, "0")}Z`, phase, payload);
    ev.traceOrder = { streamId, sequence: seq };
    ev.channelId = "c";
    ev.agentId = "a";
    ev.metadata.payload.agent = { instanceId: "trace:1" };
    return ev;
  };
  const ordEvs = [mkOrd(1, "turn_started", { threadId: "t", turnId: "1", input: "in1" }),
    mkOrd(2, "assistant_delta", { threadId: "t", turnId: "1", delta: "out1" })];
  const mergedOrd = mergeAgentTraceReplicas(mergeAgentTraceReplicas([], [ordEvs[1]]), [ordEvs[0]],
    { source: "history" });
  assert.deepEqual(timelineOf(mergedOrd[0].events).map((i) => i.body), ["in1", "out1"]);
});

test("trace target instance id resolution, exact ids, scope matching, and owner lookup", () => {
  assert.deepEqual(agentTraceInstanceIds({ id: "runtime-id", channelInstanceId: "3" }), ["runtime-id", "3"]);
  assert.deepEqual(agentTraceInstanceIds({ id: "1", channelInstanceId: "1" }), ["1"]);
  assert.deepEqual(agentTraceExactInstanceIds({ instanceId: "rid", instanceIds: ["rid", "3"],
    exactInstanceIds: ["rid", "rid"] }),
    ["rid"]);
  assert.deepEqual(agentTraceExactInstanceIds({ instanceIds: ["rid", "3"] }), []);

  const scoped = { id: "agent:claude", channelId: "ch-a", instanceScoped: true, instanceIds: ["rid", "2"] };
  assert.equal(agentTraceScopeMatchesTarget({ channelId: "ch-a", agentId: "agent:claude", instanceId: "2" }, scoped,
    "ch-a"),
    true);
  assert.equal(agentTraceScopeMatchesTarget({ channelId: "ch-a", agentId: "agent:codex", instanceId: "2" }, scoped,
    "ch-a"),
    false);
  assert.equal(agentTraceScopeMatchesTarget({ channelId: "ch-a", agentId: "agent:claude", instanceId: "2" },
    { ...scoped, instanceIds: ["rid"] }, "ch-a"),
    false);

  const exactTarget = { id: "rid", instanceId: "rid", channelId: "ch", instanceScoped: true,
    instanceIds: ["rid", "2"] };
  assert.equal(agentTraceScopeMatchesTarget({ channelId: "ch", agentId: "agent:legacy", instanceId: "rid" },
    exactTarget,
    "ch"),
    true);
  assert.equal(agentTraceScopeMatchesTarget({ channelId: "ch", agentId: "agent:legacy", instanceId: "2" }, exactTarget,
    "ch"),
    false);
  assert.equal(agentTraceScopeMatchesTarget({ channelId: "other", agentId: "agent:legacy", instanceId: "rid" },
    exactTarget, "ch"),
    false);

  const t0 = { id: "agent:grok", instanceId: "i1", instanceScoped: true };
  assert.deepEqual(resolveAgentTraceTargetOwner(t0, [{ id: "agent:grok", userId: "u1" }]),
    { ...t0, ownerUserId: "u1" });
  assert.equal(t0.ownerUserId, undefined);
  const explicit = { id: "agent:grok", ownerUserId: "u-exp" };
  assert.equal(resolveAgentTraceTargetOwner(explicit, [{ id: "agent:grok", userId: "u1" }]), explicit);
  const unknown = { id: "agent:unknown", instanceId: "i1" };
  assert.equal(resolveAgentTraceTargetOwner(unknown, [{ id: "agent:grok", userId: "u1" }]), unknown);
});
