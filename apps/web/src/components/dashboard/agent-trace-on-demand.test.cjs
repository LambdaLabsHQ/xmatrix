const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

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

const noop = () => undefined;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flushImmediate = () => new Promise((resolve) => setImmediate(resolve));

function trace(instanceId, id = `event:${instanceId}`, timestamp = "2026-07-20T00:00:00.000Z") {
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

function history(instanceId, options = {}) {
  return {
    availability: "available",
    complete: true,
    events: [trace(instanceId)],
    cursor: null,
    ...options,
  };
}

function missingHistory(availability, reason = availability === "expired" ? "host_expired" : "host_offline") {
  return { availability, complete: false, events: [], reason, cursor: null };
}

/** The host's answer: one history page carrying `events`. */
function historyResponse(instanceId, events, page = {}) {
  return Response.json(history(instanceId, { events, ...page }));
}

/** An `onEvents` callback that records the ids of the events it accepts. */
function recordEventIds(accepted) {
  return (_instanceId, events) => accepted.push(...events.map((event) => event.id));
}

/** A trace event `second` seconds into the test's minute. */
function traceAtSecond(instanceId, id, second) {
  return trace(instanceId, id, `2026-07-20T00:00:${String(second).padStart(2, "0")}Z`);
}

function statusState(phase, extra = {}) {
  return { instanceId: "i1", phase, complete: false, eventCount: 0, ...extra };
}

function startBootstrap(options) {
  return startAgentTraceHistoryBootstrap({
    instanceIds: ["instance:one"],
    onState: noop,
    onEvents: noop,
    ...options,
  });
}

function startSync(options) {
  return startAgentTraceHistorySync({
    instanceIds: ["instance:one"],
    refreshIntervalMs: 60_000,
    onState: noop,
    onEvents: noop,
    ...options,
  });
}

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

test("wire parsing fails closed on false completeness and cross-instance payload claims", () => {
  assert.deepEqual(
    parseAgentTraceHistoryResponse(missingHistory("expired", "host_expired"), "instance:one"),
    { ...missingHistory("expired", "host_expired"), nextCursor: null },
  );
  for (const [payload, pattern] of [
    [{ availability: "unavailable", complete: true, events: [], cursor: null }, /cannot claim retained history/],
    [history("instance:other"), /invalid event/],
    [{ ...history("instance:one"), cursor: "next" }, /incomplete/],
  ]) {
    assert.throws(() => parseAgentTraceHistoryResponse(payload, "instance:one"), pattern);
  }
});

test("aggregate completeness stays false when any exact instance is unavailable or expired", () => {
  const available = parseAgentTraceHistoryResponse(history("instance:available"), "instance:available");
  for (const availability of ["unavailable", "expired"]) {
    const missing = parseAgentTraceHistoryResponse(missingHistory(availability), "instance:missing");
    const merged = mergeTraceInstanceHistoryResponses(
      ["instance:available", "instance:missing"],
      [
        { instanceId: "instance:available", response: available },
        { instanceId: "instance:missing", response: missing },
      ],
    );
    assert.equal(merged.complete, false);
    assert.deepEqual(merged.events.map((event) => event.id), ["event:instance:available"]);
  }

  const allAvailable = mergeTraceInstanceHistoryResponses(
    ["instance:available", "instance:second"],
    [
      { instanceId: "instance:available", response: available },
      {
        instanceId: "instance:second",
        response: parseAgentTraceHistoryResponse(history("instance:second"), "instance:second"),
      },
    ],
  );
  assert.equal(allAvailable.complete, true);
  assert.equal(allAvailable.events.length, 2);
});

test("bootstrap preserves available events but stays incomplete beside unavailable or rejected instances", async (t) => {
  for (const peer of ["unavailable", "rejected"]) {
    await t.test(peer, async () => {
      const states = [];
      const accepted = [];
      let completed;
      const bootstrap = startBootstrap({
        instanceIds: ["instance:available", `instance:${peer}`],
        fetchHistory: async (instanceId) => {
          if (instanceId === "instance:available") return Response.json(history(instanceId));
          if (peer === "unavailable") return Response.json(missingHistory("unavailable", "host_offline"));
          return Response.json({ code: "trace_access_denied" }, { status: 403 });
        },
        onState: (state) => states.push(state),
        onEvents: (instanceId, events) => accepted.push([instanceId, ...events.map((event) => event.id)]),
        onComplete: (result) => {
          completed = result;
        },
      });

      await bootstrap.done;
      assert.deepEqual(accepted, [["instance:available", "event:instance:available"]]);
      assert.deepEqual(completed, { complete: false, events: [trace("instance:available")] });
      assert.deepEqual(
        states.find((state) => state.instanceId === `instance:${peer}` && state.phase !== "loading"),
        peer === "unavailable"
          ? { instanceId: "instance:unavailable", phase: "unavailable", complete: false, eventCount: 0, reason: "host_offline" }
          : { instanceId: "instance:rejected", phase: "error", complete: false, eventCount: 0, reason: "trace_access_denied" },
      );
    });
  }
});

test("multi-instance bootstrap sends one bounded exact request per deduplicated instance", async () => {
  const calls = [];
  const states = [];
  const accepted = [];
  let inFlight = 0;
  let peakInFlight = 0;
  const bootstrap = startBootstrap({
    instanceIds: ["instance:a", "instance:b", "instance:a", "instance:c"],
    concurrency: 2,
    fetchHistory: async (instanceId, options) => {
      calls.push([instanceId, options.limit]);
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await sleep(5);
      inFlight -= 1;
      return Response.json(history(instanceId));
    },
    onState: (state) => states.push(state),
    onEvents: (instanceId, events) => accepted.push([instanceId, events.map((event) => event.id)]),
  });

  await bootstrap.done;
  assert.deepEqual(calls.map(([instanceId]) => instanceId).sort(), ["instance:a", "instance:b", "instance:c"]);
  assert.ok(calls.every(([, limit]) => limit === 500));
  assert.equal(peakInFlight, 2);
  assert.deepEqual(accepted.map(([instanceId]) => instanceId).sort(), ["instance:a", "instance:b", "instance:c"]);
  assert.equal(states.filter((state) => state.phase === "available").length, 3);
});

test("cancelled target ignores a late response even when the fetch implementation ignores AbortSignal", async () => {
  let resolveResponse;
  const states = [];
  const accepted = [];
  let completeCalls = 0;
  const bootstrap = startBootstrap({
    instanceIds: ["instance:late"],
    fetchHistory: () => new Promise((resolve) => {
      resolveResponse = resolve;
    }),
    onState: (state) => states.push(state),
    onEvents: (_instanceId, events) => accepted.push(...events),
    onComplete: () => {
      completeCalls += 1;
    },
  });

  bootstrap.cancel();
  resolveResponse(Response.json(history("instance:late")));
  await bootstrap.done;
  assert.deepEqual(accepted, []);
  assert.deepEqual(states.map((state) => state.phase), ["loading"]);
  assert.equal(completeCalls, 0);
});

test("open trace sync pulls incremental host history and stops when closed", async (t) => {
  const calls = [];
  const accepted = [];
  const sync = await startTimedSync(t, {
    instanceIds: ["instance:live"],
    fetchHistory: async (instanceId, options) => {
      calls.push(options.since || null);
      const next = calls.length === 1
        ? trace(instanceId, "event:initial", "2026-07-20T00:00:00.000Z")
        : trace(instanceId, "event:next", "2026-07-20T00:00:01.000Z");
      return historyResponse(instanceId, [next]);
    },
    onEvents: recordEventIds(accepted),
  });
  assert.deepEqual(calls.slice(0, 2), [null, "2026-07-20T00:00:00.000Z"]);
  assert.deepEqual(accepted.slice(0, 2), ["event:initial", "event:next"]);

  sync.cancel();
  const stoppedAt = calls.length;
  t.mock.timers.tick(500);
  await flushImmediate();
  assert.equal(calls.length, stoppedAt, "closing the detail must stop exact-host sync");
});

test("bounded planning cannot report complete when exact instances were omitted", async () => {
  let completed;
  const bootstrap = startBootstrap({
    instanceIds: ["instance:a", "instance:b", "instance:c"],
    maxInstances: 2,
    fetchHistory: async (instanceId) => Response.json(history(instanceId)),
    onComplete: (result) => {
      completed = result;
    },
  });
  await bootstrap.done;
  assert.equal(bootstrap.plan.omittedCount, 1);
  assert.equal(completed.complete, false);
  assert.deepEqual(completed.events.map((event) => event.id), ["event:instance:a", "event:instance:b"]);
});

test("invalid and timed-out host responses never deliver events", async () => {
  const states = [];
  const accepted = [];
  await startBootstrap({
    instanceIds: ["instance:invalid"],
    fetchHistory: async () => Response.json({
      availability: "unavailable",
      complete: true,
      events: [trace("instance:invalid")],
      cursor: null,
    }),
    onState: (state) => states.push(state),
    onEvents: (_instanceId, events) => accepted.push(...events),
  }).done;
  assert.equal(states.at(-1).phase, "error");
  assert.deepEqual(accepted, []);

  const timeoutStates = [];
  await startBootstrap({
    instanceIds: ["instance:timeout"],
    timeoutMs: 5,
    fetchHistory: (_instanceId, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }),
    onState: (state) => timeoutStates.push(state),
    onEvents: () => assert.fail("timed out history must not deliver events"),
  }).done;
  assert.deepEqual(timeoutStates.at(-1), {
    instanceId: "instance:timeout",
    phase: "unavailable",
    complete: false,
    eventCount: 0,
    reason: "request_timeout",
  });
});

test("request planning and UI copy preserve bounded and non-complete host states", () => {
  const plan = planAgentTraceHistoryRequests(
    Array.from({ length: 20 }, (_, index) => `instance:${index}`).concat("instance:0"),
  );
  assert.equal(plan.instanceIds.length, 16);
  assert.equal(plan.omittedCount, 4);

  const cases = [
    [statusState("unavailable", { reason: "host_offline" }), "Agent host is offline"],
    [statusState("unavailable", { reason: "host_overloaded" }), "Agent host is busy", "a connected host with too many reads is not offline"],
    [statusState("unavailable"), "Agent host could not read its trace", "only host_offline says offline"],
    [statusState("unavailable", { reason: "host_timeout" }), "Agent host timed out"],
    [statusState("expired"), "Local trace retention expired"],
    [statusState("available", { eventCount: 3 }), "Only recent trace history is available"],
    [statusState("available", { eventCount: 3, nextCursor: "t|e" }), null, "a loadable earlier page is not a gap to report"],
    [statusState("error", { reason: "trace_access_denied" }), "You cannot view this trace"],
    // An unavailable authority is an outage, not a denial, even though its code names access.
    [statusState("error", { reason: "postgres_trace_access_unavailable" }), "Agent host trace request failed"],
    [statusState("error", { reason: "http_401" }), "Your session expired"],
    [statusState("available", { complete: true, eventCount: 3 }), null],
  ];
  for (const [state, expectedTitle, message] of cases) {
    const copy = agentTraceHistoryStatusCopy(state);
    assert.equal(expectedTitle === null ? copy : copy.title, expectedTitle, message);
  }
});

test("a paged response carries its older cursor and is never complete while one remains", () => {
  const paged = parseAgentTraceHistoryResponse(
    history("instance:one", { nextCursor: "2026-07-20T00:00:00Z|event:1" }),
    "instance:one",
  );
  assert.equal(paged.nextCursor, "2026-07-20T00:00:00Z|event:1");
  assert.equal(paged.complete, false, "a host claiming completeness with an older page is not trusted");
  assert.equal(
    parseAgentTraceHistoryResponse(history("instance:one"), "instance:one").nextCursor,
    null,
    "a Hub that predates paging sends no cursor",
  );
  for (const nextCursor of [7, "", "x".repeat(241)]) {
    assert.throws(
      () => parseAgentTraceHistoryResponse(history("instance:one", { nextCursor }), "instance:one"),
      /cursor is invalid/,
    );
  }
});

test("load earlier reads the page before the cursor without disturbing live sync", async () => {
  const calls = [];
  const states = [];
  const accepted = [];
  const cursor = "2026-07-20T00:00:02Z|event:2";
  const sync = startSync({
    fetchHistory: async (instanceId, options) => {
      calls.push({ since: options.since || null, before: options.before || null });
      if (options.before === cursor) {
        return historyResponse(instanceId, [traceAtSecond(instanceId, "event:1", 1)], { complete: true, nextCursor: null });
      }
      return historyResponse(instanceId, [traceAtSecond(instanceId, "event:2", 2)], { complete: false, nextCursor: cursor });
    },
    onState: (state) => states.push(state),
    onEvents: recordEventIds(accepted),
  });
  await sync.firstDone;
  assert.equal(states.at(-1).nextCursor, cursor);
  assert.equal(agentTraceHistoryStatusCopy(states.at(-1)), null);

  const [older, joined] = await Promise.all([
    sync.loadOlder("instance:one", states.at(-1).nextCursor),
    sync.loadOlder("instance:one", states.at(-1).nextCursor),
  ]);
  assert.deepEqual(older, { phase: "available", nextCursor: null, complete: true, eventCount: 1 });
  assert.deepEqual(joined, older, "a double click joins the in-flight read");
  assert.deepEqual(accepted, ["event:2", "event:1"]);
  assert.deepEqual(calls, [{ since: null, before: null }, { since: null, before: cursor }]);
  sync.cancel();
});

test("a live delta larger than one page follows its cursor instead of leaving a hole", async (t) => {
  const calls = [];
  const accepted = [];
  await startTimedSync(t, {
    fetchHistory: async (instanceId, options) => {
      calls.push({ since: options.since || null, before: options.before || null });
      if (!options.since) return historyResponse(instanceId, [traceAtSecond(instanceId, "event:0", 0)]);
      if (!options.before) {
        return historyResponse(instanceId, [traceAtSecond(instanceId, "event:9", 9)], {
          complete: false,
          nextCursor: "2026-07-20T00:00:09Z|event:9",
        });
      }
      return historyResponse(instanceId, [], { complete: true, nextCursor: null });
    },
    onEvents: recordEventIds(accepted),
  });
  assert.deepEqual(calls.slice(0, 3), [
    { since: null, before: null },
    { since: "2026-07-20T00:00:00Z", before: null },
    { since: "2026-07-20T00:00:00Z", before: "2026-07-20T00:00:09Z|event:9" },
  ]);
  assert.deepEqual(accepted.slice(0, 2), ["event:0", "event:9"]);
});

test("a host that cannot page reports why instead of repeating its newest page", async () => {
  const sync = startSync({
    fetchHistory: async (instanceId, options) => Response.json(options.before
      ? history(instanceId, { events: [], complete: false, reason: "host_paging_unsupported" })
      : history(instanceId, { complete: false, nextCursor: "2026-07-20T00:00:00Z|event:x" })),
  });
  await sync.firstDone;
  const result = await sync.loadOlder("instance:one", "2026-07-20T00:00:00Z|event:x");
  sync.cancel();
  assert.deepEqual(result, { phase: "error", reason: "host_paging_unsupported" });
  assert.match(agentTraceOlderPageErrorCopy(result), /xmatrix update/);
});

test("a transient failure after an authorized read keeps that history as stale, within a bound", () => {
  const shown = statusState("available", { eventCount: 3, nextCursor: "t|e" });
  const at = 1_000_000;
  for (const [phase, reason] of [
    ["unavailable", "host_timeout"],
    ["unavailable", "host_overloaded"],
    ["error", "http_503"],
    ["error", "request_failed"],
  ]) {
    const held = holdAgentTraceReadThroughFailure(shown, statusState(phase, { reason }), at);
    assert.equal(held.phase, "available", reason);
    assert.equal(held.staleSince, at);
    // The panel keeps its own older-page cursor.
    assert.equal("nextCursor" in held, false);
    assert.equal(agentTraceHistoryStatusCopy(held), null);
  }
  const failure = statusState("unavailable", { reason: "host_timeout" });
  const stale = holdAgentTraceReadThroughFailure(shown, failure, at);
  assert.equal(
    holdAgentTraceReadThroughFailure(stale, failure, at + 29_999).staleSince,
    at,
    "the grace runs from the first failure, not the latest",
  );
  assert.equal(holdAgentTraceReadThroughFailure(stale, failure, at + 30_000), null);
});

test("authorization failures, ended Runs, and reads with nothing shown are never held", () => {
  const shown = statusState("available", { complete: true, eventCount: 3 });
  for (const [phase, reason] of [
    ["error", "trace_access_denied"],
    ["error", "http_401"],
    ["error", "http_403"],
    ["expired", "host_expired"],
    ["available", undefined],
  ]) {
    const next = reason ? statusState(phase, { reason }) : statusState(phase);
    assert.equal(holdAgentTraceReadThroughFailure(shown, next, 1), null);
  }
  const failure = statusState("unavailable", { reason: "host_timeout" });
  assert.equal(holdAgentTraceReadThroughFailure(undefined, failure, 1), null);
  assert.equal(holdAgentTraceReadThroughFailure({ ...shown, phase: "loading" }, failure, 1), null);
});

test("the head read asks for a short page while deltas keep the full bound", async (t) => {
  const limits = [];
  await startTimedSync(t, {
    headLimit: 100,
    fetchHistory: async (instanceId, options) => {
      limits.push({ since: Boolean(options.since), limit: options.limit });
      return Response.json(history(instanceId));
    },
  });
  assert.deepEqual(limits.slice(0, 2), [{ since: false, limit: 100 }, { since: true, limit: 500 }]);
  assert.throws(
    () => startBootstrap({ fetchHistory: async () => Response.json({}), headLimit: 501 }),
    /limit is invalid/,
  );
});

test("a live delta long-polls the host and asks again as soon as it answers", async () => {
  const reads = [];
  let step = 1;
  const sync = startSync({
    waitMs: 400,
    fetchHistory: async (instanceId, options) => {
      reads.push({ since: options.since || null, waitMs: options.waitMs || null });
      if (!options.since) return historyResponse(instanceId, [traceAtSecond(instanceId, "event:0", 0)]);
      // The host holds the read until its next step lands.
      await sleep(30);
      step += 1;
      return historyResponse(instanceId, [traceAtSecond(instanceId, `event:${step}`, step)]);
    },
  });
  await sync.firstDone;
  await waitFor(() => reads.length >= 4);
  sync.cancel();
  assert.deepEqual(reads[0], { since: null, waitMs: null }, "the head read never waits");
  assert.deepEqual(reads.slice(1, 4).map((read) => read.waitMs), [400, 400, 400]);
  assert.equal(reads[2].since, "2026-07-20T00:00:02Z", "each read resumes from the newest step");
});

test("a host that cannot wait falls back to the refresh interval", async (t) => {
  // Keep an immediate empty answer below the half-wait threshold even when
  // the test worker is descheduled. Advance the fallback deadline explicitly.
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000 });
  const reads = [];
  const sync = startSync({
    waitMs: 400,
    fetchHistory: async (instanceId, options) => {
      reads.push(options.since || null);
      return historyResponse(instanceId, options.since ? [] : [trace(instanceId)]);
    },
  });
  t.after(() => sync.cancel());
  await sync.firstDone;
  for (const [deltaMs, expectedCount, message] of [
    [0, 2, "an empty answer before half the wait is not a held read"],
    [59_999, 2, "the fallback waits for the full refresh interval"],
    [1, 3, "the next read starts at the refresh deadline"],
  ]) {
    t.mock.timers.tick(deltaMs);
    await flushImmediate();
    assert.equal(reads.length, expectedCount, message);
  }
});

test("one instance holding its read open does not delay another instance", async () => {
  const reads = { "instance:slow": 0, "instance:fast": 0 };
  let releaseSlow;
  const slowHeld = new Promise((resolve) => {
    releaseSlow = resolve;
  });
  const sync = startSync({
    instanceIds: ["instance:slow", "instance:fast"],
    waitMs: 400,
    fetchHistory: async (instanceId, options) => {
      reads[instanceId] += 1;
      if (!options.since) return historyResponse(instanceId, [traceAtSecond(instanceId, `${instanceId}:0`, 0)]);
      if (instanceId === "instance:slow") {
        await slowHeld;
        return historyResponse(instanceId, []);
      }
      const n = reads[instanceId];
      return historyResponse(instanceId, [traceAtSecond(instanceId, `${instanceId}:${n}`, n)]);
    },
  });
  await sync.firstDone;
  await waitFor(() => reads["instance:fast"] >= 4);
  assert.equal(reads["instance:slow"], 2, "the slow host is still holding its first live read");
  sync.cancel();
  releaseSlow();
});

test("a failing live read backs off and a successful read resets the delay", () => {
  const failures = new Map();
  const next = (failed, extra = {}) => liveSyncDelayMs({
    held: false, failed, refreshIntervalMs: 1_000, failures, instanceId: "i", ...extra,
  });
  assert.equal(next(false), 1_000);
  assert.deepEqual([next(true), next(true), next(true)], [2_000, 4_000, 8_000]);
  for (let i = 0; i < 10; i += 1) next(true);
  assert.equal(next(true), 30_000);
  assert.equal(next(false), 1_000, "a success resets the backoff");
  assert.equal(next(false, { held: true }), 0);
});

test("a host that cannot serve its trace is asked again with backoff, not every interval", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000 });
  for (const availability of ["unavailable", "expired"]) {
    let reads = 0;
    const sync = startSync({
      instanceIds: ["instance:offline"],
      refreshIntervalMs: 250,
      fetchHistory: async () => {
        reads += 1;
        return Response.json(missingHistory(availability));
      },
    });
    await sync.firstDone;
    // Every 250 ms would be five or six reads; backing off from 500 ms is two.
    for (let step = 0; step < 13; step += 1) {
      t.mock.timers.tick(100);
      await flushImmediate();
    }
    sync.cancel();
    assert.ok(reads <= 3, `${availability}: ${reads} reads in 1.3 s`);
  }
});

test("live trace watermark uses the latest instant across offsets and fractional precision", async (t) => {
  const reads = [];
  const latest = "2026-10-13T08:00:00.123000003Z";
  await startTimedSync(t, {
    fetchHistory: async (instanceId, options) => {
      reads.push(options.since);
      return historyResponse(instanceId, options.since ? [] : [
        trace(instanceId, "latest", latest),
        trace(instanceId, "older-offset", "2026-10-13T10:00:00.123000002+02:00"),
        trace(instanceId, "older-short-fraction", "2026-10-13T08:00:00.123Z"),
      ]);
    },
  });
  assert.equal(reads[1], latest);
});

test("live trace reads keep the newest host position while filling a multi-page gap", async (t) => {
  const reads = [];
  const streamId = "11111111-1111-4111-8111-111111111111";
  const position = (sequence) => `received:${streamId}:${sequence}`;
  await startTimedSync(t, {
    fetchHistory: async (instanceId, options) => {
      reads.push({ since: options.since, before: options.before });
      const positions = options.before ? [3, 2] : !options.since ? [2, 1] : reads.length === 2 ? [5, 4] : [];
      const events = positions.map((sequence) => ({
        ...trace(instanceId, `event:${sequence}`, `2026-10-13T08:00:0${6 - sequence}Z`),
        traceOrder: { streamId, sequence },
      }));
      return historyResponse(instanceId, events, reads.length === 2 ? { complete: false, nextCursor: position(4) } : {});
    },
  }, [250, 250]);
  assert.equal(reads[1].since, position(2));
  assert.equal(reads[2].before, position(4));
  assert.equal(reads[3].since, position(5));
});

test("hiding a trace aborts the long poll and resumes once from the same cursor", async (t) => {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const win = new EventTarget();
  const oldDocument = globalThis.document;
  const oldWindow = globalThis.window;
  globalThis.document = doc;
  globalThis.window = win;
  t.after(() => { globalThis.document = oldDocument; globalThis.window = oldWindow; });
  const requests = [];
  const sync = await startTimedSync(t, {
    waitMs: 25_000,
    fetchHistory: async (id, options) => {
      requests.push(options);
      if (!options.since) return Response.json(history(id));
      return new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true }));
    },
  });
  assert.equal(requests.length, 2);
  assert.ok(requests[1].since);
  win.dispatchEvent(new Event("xmatrix:native-suspend"));
  assert.equal(requests[1].signal.aborted, true);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("xmatrix:native-resume"));
  for (let i = 0; i < 20; i++) {
    t.mock.timers.tick(60_000);
    await flushImmediate();
  }
  assert.equal(requests.length, 2, "no background reads, even if native resume precedes visibility");
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(0);
  await flushImmediate();
  assert.equal(requests.length, 3);
  assert.equal(requests[2].since, requests[1].since);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests[2].signal.aborted, true);
  sync.cancel();
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(60_000);
  await flushImmediate();
  assert.equal(requests.length, 3, "closing the trace prevents a later restart");
});
