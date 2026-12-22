import { whilePageActive } from "@/lib/connectivity/connectivity";
import { agentTraceOrderCursor, parseAgentTraceOrder, parseAgentTraceOrderCursor, rfc3339TimestampEpochNanoseconds } from "@xmatrix/protocol";
import type { ObservabilityEvent } from "@xmatrix/protocol";

export const AGENT_TRACE_ON_DEMAND_LIMIT = 500;
export const AGENT_TRACE_ON_DEMAND_MAX_INSTANCES = 16;
export const AGENT_TRACE_ON_DEMAND_CONCURRENCY = 4;
export const AGENT_TRACE_ON_DEMAND_TIMEOUT_MS = 10_000;
export const AGENT_TRACE_LIVE_SYNC_INTERVAL_MS = 1_000;
const AGENT_TRACE_LIVE_SYNC_MAX_BACKOFF_MS = 30_000;
export const AGENT_TRACE_REPLICA_MAX_EVENTS = 5_000;
export const AGENT_TRACE_DELTA_MAX_PAGES = 10;
export const AGENT_TRACE_LIVE_WAIT_MS = 25_000;
export const AGENT_TRACE_HEAD_PAGE_LIMIT = 100;
export const AGENT_TRACE_STALE_GRACE_MS = 30_000;

type AgentTraceWireAvailability = "available" | "unavailable" | "expired";

export type AgentTraceHistoryReadState = {
  instanceId: string;
  phase: "loading" | AgentTraceWireAvailability | "error";
  complete: boolean;
  eventCount: number;
  reason?: string;
  nextCursor?: string | null;
  staleSince?: number;
};

export type AgentTraceOlderPageResult =
  | { phase: "available"; nextCursor: string | null; complete: boolean; eventCount: number }
  | { phase: "unavailable" | "expired" | "error"; reason?: string };

export type AgentTraceHistoryRequestPlan = { instanceIds: string[]; omittedCount: number };
export type AgentTraceHistoryBootstrap = { plan: AgentTraceHistoryRequestPlan; done: Promise<void>; cancel: () => void };
export type AgentTraceHistorySync = {
  plan: AgentTraceHistoryRequestPlan;
  firstDone: Promise<void>;
  loadOlder: (instanceId: string, before: string) => Promise<AgentTraceOlderPageResult>;
  cancel: () => void;
};
export type AgentTraceHistoryFetch = (
  instanceId: string,
  options: { limit: number; signal: AbortSignal; since?: string; before?: string; waitMs?: number },
) => Promise<Response>;
export type AgentTraceHistoryWireResponse = {
  availability: AgentTraceWireAvailability;
  complete: boolean;
  events: ObservabilityEvent[];
  reason?: string;
  cursor: null;
  nextCursor: string | null;
};
export type AgentTraceHistoryMergedResponse = { complete: boolean; events: ObservabilityEvent[] };
export type AgentTraceHistoryBootstrapInput = {
  instanceIds: readonly string[];
  fetchHistory: AgentTraceHistoryFetch;
  onState: (state: AgentTraceHistoryReadState) => void;
  onEvents: (instanceId: string, events: ObservabilityEvent[]) => void;
  onComplete?: (result: AgentTraceHistoryMergedResponse) => void;
  limit?: number;
  headLimit?: number;
  waitMs?: number;
  maxInstances?: number;
  concurrency?: number;
  timeoutMs?: number;
  sinceByInstance?: ReadonlyMap<string, string>;
  reportLoading?: boolean;
};

export function liveSyncDelayMs(input: {
  held: boolean;
  failed: boolean;
  refreshIntervalMs: number;
  failures: Map<string, number>;
  instanceId: string;
}): number {
  const failures = input.failed ? (input.failures.get(input.instanceId) ?? 0) + 1 : 0;
  input.failures.set(input.instanceId, failures);
  return failures > 0
    ? Math.min(AGENT_TRACE_LIVE_SYNC_MAX_BACKOFF_MS, input.refreshIntervalMs * 2 ** failures)
    : input.held ? 0 : input.refreshIntervalMs;
}

function assertBoundedInt(value: number, min: number, max: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError(`Agent trace ${label} is invalid`);
}

export function planAgentTraceHistoryRequests(
  candidates: readonly string[],
  maxInstances = AGENT_TRACE_ON_DEMAND_MAX_INSTANCES,
): AgentTraceHistoryRequestPlan {
  assertBoundedInt(maxInstances, 1, Number.MAX_SAFE_INTEGER, "instance request bound");
  const unique = [...new Set(candidates.filter(isExactInstanceId))];
  return { instanceIds: unique.slice(0, maxInstances), omittedCount: Math.max(0, unique.length - maxInstances) };
}

export function parseAgentTraceHistoryResponse(
  candidate: unknown,
  expectedInstanceId: string,
  limit = AGENT_TRACE_ON_DEMAND_LIMIT,
): AgentTraceHistoryWireResponse {
  if (!isExactInstanceId(expectedInstanceId)) throw new TypeError("Agent trace instance id is invalid");
  assertBoundedInt(limit, 1, AGENT_TRACE_ON_DEMAND_LIMIT, "event limit");
  const record = plainRecord(candidate);
  if (!record) throw new TypeError("Agent host trace response is invalid");
  const availability = record.availability;
  if (availability !== "available" && availability !== "unavailable" && availability !== "expired") {
    throw new TypeError("Agent host trace availability is invalid");
  }
  if (typeof record.complete !== "boolean" || record.cursor !== null || !Array.isArray(record.events)) {
    throw new TypeError("Agent host trace response is incomplete");
  }
  const reason = boundedReason(record.reason);
  if (record.reason !== undefined && reason === undefined) throw new TypeError("Agent host trace reason is invalid");
  const nextCursor = record.nextCursor ?? null;
  if (nextCursor !== null && (typeof nextCursor !== "string" || !nextCursor || nextCursor.length > 240)) {
    throw new TypeError("Agent host trace cursor is invalid");
  }
  if (availability !== "available") {
    if (record.complete || record.events.length !== 0) {
      throw new TypeError("Unavailable Agent host trace cannot claim retained history");
    }
    return { availability, complete: false, events: [], ...(reason ? { reason } : {}), cursor: null, nextCursor: null };
  }
  if (record.events.length > limit) throw new TypeError("Agent host trace response exceeds the requested bound");
  const eventIds = new Set<string>();
  const events: ObservabilityEvent[] = [];
  for (const event of record.events) {
    if (!isExactAgentTraceEvent(event, expectedInstanceId) || eventIds.has(event.id)) {
      throw new TypeError("Agent host trace response contains an invalid event");
    }
    eventIds.add(event.id);
    events.push(event);
  }
  return {
    availability,
    complete: record.complete && nextCursor === null,
    events,
    ...(reason ? { reason } : {}),
    cursor: null,
    nextCursor,
  };
}

export function mergeTraceInstanceHistoryResponses(
  requestedInstanceIds: readonly string[],
  responses: readonly { instanceId: string; response: AgentTraceHistoryWireResponse }[],
): AgentTraceHistoryMergedResponse {
  const requested = [...new Set(requestedInstanceIds.filter(isExactInstanceId))];
  const byInstance = new Map<string, AgentTraceHistoryWireResponse>();
  let duplicateResponse = false;
  for (const item of responses) {
    if (!requested.includes(item.instanceId)) continue;
    if (byInstance.has(item.instanceId)) duplicateResponse = true;
    byInstance.set(item.instanceId, item.response);
  }
  const eventsById = new Map<string, ObservabilityEvent>();
  for (const instanceId of requested) {
    const response = byInstance.get(instanceId);
    if (response?.availability !== "available") continue;
    for (const event of response.events) if (!eventsById.has(event.id)) eventsById.set(event.id, event);
  }
  return {
    complete: Boolean(
      requested.length > 0 && !duplicateResponse && byInstance.size === requested.length &&
      requested.every((id) => byInstance.get(id)?.availability === "available" && byInstance.get(id)?.complete),
    ),
    events: [...eventsById.values()],
  };
}

type AgentTraceHistoryPageRead =
  | { ok: true; response: AgentTraceHistoryWireResponse }
  | { ok: false; reason: string };

async function readAgentTraceHistoryPage(
  fetchHistory: AgentTraceHistoryFetch,
  instanceId: string,
  options: { limit: number; signal: AbortSignal; since?: string; before?: string; waitMs?: number },
): Promise<AgentTraceHistoryPageRead> {
  const response = await fetchHistory(instanceId, options);
  if (!response.ok) return { ok: false, reason: await boundedHttpFailureCode(response) };
  return { ok: true, response: parseAgentTraceHistoryResponse(await response.json(), instanceId, options.limit) };
}

/** Runs `run` under a child AbortSignal cancelled by either `parent` or `timeoutMs`. */
async function withScopedTimeout<T>(
  timeoutMs: number,
  parent: AbortSignal,
  run: (signal: AbortSignal, isTimedOut: () => boolean) => Promise<T>,
): Promise<T> {
  const child = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onParentAbort = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    child.abort();
  };
  if (parent.aborted) {
    child.abort();
  } else {
    parent.addEventListener("abort", onParentAbort, { once: true });
    timer = setTimeout(() => {
      timer = undefined;
      timedOut = true;
      child.abort();
    }, timeoutMs);
  }
  try {
    return await run(child.signal, () => timedOut);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    parent.removeEventListener("abort", onParentAbort);
  }
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); signal.removeEventListener("abort", done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

async function runPool<T>(items: readonly T[], concurrency: number, work: (item: T) => Promise<void>, signal: AbortSignal): Promise<void> {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!signal.aborted && cursor < items.length) await work(items[cursor++]!);
  }));
}

type ValidatedBootstrapConfig = { limit: number; headLimit: number; waitMs: number; concurrency: number; timeoutMs: number };

function validateBootstrapConfig(input: AgentTraceHistoryBootstrapInput): ValidatedBootstrapConfig {
  const limit = input.limit ?? AGENT_TRACE_ON_DEMAND_LIMIT;
  const headLimit = input.headLimit ?? limit;
  const waitMs = input.waitMs ?? 0;
  const concurrency = input.concurrency ?? AGENT_TRACE_ON_DEMAND_CONCURRENCY;
  const timeoutMs = input.timeoutMs ?? AGENT_TRACE_ON_DEMAND_TIMEOUT_MS;
  assertBoundedInt(limit, 1, AGENT_TRACE_ON_DEMAND_LIMIT, "event limit");
  assertBoundedInt(headLimit, 1, limit, "event limit");
  assertBoundedInt(concurrency, 1, 8, "request concurrency");
  assertBoundedInt(timeoutMs, 1, 60_000, "request timeout");
  assertBoundedInt(waitMs, 0, AGENT_TRACE_LIVE_WAIT_MS, "wait");
  return { limit, headLimit, waitMs, concurrency, timeoutMs };
}

/** Pulls one instance's page (plus any gap pages down to `since`) under `parentSignal`. */
async function pullInstanceHistory(
  instanceId: string,
  config: ValidatedBootstrapConfig,
  input: Pick<AgentTraceHistoryBootstrapInput, "fetchHistory" | "onState" | "onEvents">,
  parentSignal: AbortSignal,
  since: string | undefined,
): Promise<{ response?: AgentTraceHistoryWireResponse; received: boolean; failed: boolean }> {
  const wait = since ? config.waitMs : 0;
  let received = false;
  let failed = false;
  const emitState = (state: AgentTraceHistoryReadState) => {
    if (state.phase === "error" || state.phase === "unavailable" || state.phase === "expired") failed = true;
    input.onState(state);
  };
  const emitEvents = (events: ObservabilityEvent[]) => {
    if (events.length === 0) return;
    received = true;
    input.onEvents(instanceId, events);
  };

  return withScopedTimeout(config.timeoutMs + wait, parentSignal, async (signal, isTimedOut) => {
    try {
      const read = (extra: { before?: string; waitMs?: number } = {}) =>
        readAgentTraceHistoryPage(input.fetchHistory, instanceId, {
          limit: since ? config.limit : config.headLimit,
          signal,
          ...(since ? { since } : {}),
          ...extra,
        });
      let page = await read(wait ? { waitMs: wait } : {});
      if (parentSignal.aborted) return { received, failed };
      if (!page.ok) {
        emitState({ instanceId, phase: "error", complete: false, eventCount: 0, reason: page.reason });
        return { received, failed };
      }
      const payload = page.response;
      if (payload.availability === "available") emitEvents(payload.events);
      let eventCount = payload.events.length;
      let complete = payload.complete;
      let gapCursor = since ? payload.nextCursor : null;
      for (let pages = 1; gapCursor && pages < AGENT_TRACE_DELTA_MAX_PAGES; pages += 1) {
        page = await read({ before: gapCursor });
        if (parentSignal.aborted) return { received, failed };
        if (!page.ok) {
          emitState({ instanceId, phase: "error", complete: false, eventCount: 0, reason: page.reason });
          return { received, failed };
        }
        if (page.response.availability !== "available") break;
        emitEvents(page.response.events);
        eventCount += page.response.events.length;
        gapCursor = page.response.nextCursor;
        complete = complete && page.response.complete;
      }
      emitState({
        instanceId,
        phase: payload.availability,
        complete: complete && !gapCursor,
        eventCount,
        ...(payload.reason ? { reason: payload.reason } : {}),
        ...(since || payload.availability !== "available" ? {} : { nextCursor: payload.nextCursor }),
      });
      return { response: payload, received, failed };
    } catch {
      if (!parentSignal.aborted) {
        emitState({
          instanceId,
          phase: isTimedOut() ? "unavailable" : "error",
          complete: false,
          eventCount: 0,
          reason: isTimedOut() ? "request_timeout" : "request_failed",
        });
      }
      return { received, failed };
    }
  });
}

export function startAgentTraceHistoryBootstrap(
  input: AgentTraceHistoryBootstrapInput,
  parentSignal?: AbortSignal,
): AgentTraceHistoryBootstrap {
  const config = validateBootstrapConfig(input);
  const plan = planAgentTraceHistoryRequests(input.instanceIds, input.maxInstances ?? AGENT_TRACE_ON_DEMAND_MAX_INSTANCES);
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal?.aborted) controller.abort();
  else parentSignal?.addEventListener("abort", onParentAbort, { once: true });
  const responses = new Map<string, AgentTraceHistoryWireResponse>();

  if (input.reportLoading !== false) {
    for (const instanceId of plan.instanceIds) {
      input.onState({ instanceId, phase: "loading", complete: false, eventCount: 0 });
    }
  }

  const done = runPool(plan.instanceIds, config.concurrency, async (instanceId) => {
    const result = await pullInstanceHistory(instanceId, config, input, controller.signal, input.sinceByInstance?.get(instanceId));
    if (result.response) responses.set(instanceId, result.response);
  }, controller.signal).then(() => {
    if (controller.signal.aborted) return;
    const merged = mergeTraceInstanceHistoryResponses(
      plan.instanceIds,
      Array.from(responses, ([instanceId, response]) => ({ instanceId, response })),
    );
    input.onComplete?.({ ...merged, complete: plan.omittedCount === 0 && merged.complete });
  }).finally(() => {
    parentSignal?.removeEventListener("abort", onParentAbort);
  });

  return { plan, done, cancel: () => controller.abort() };
}

/**
 * Pull retained trace history while its detail is open. One `AbortController`
 * owns the initial batch, every per-instance live loop, and every older-page read.
 */
export function startAgentTraceHistorySync(
  input: AgentTraceHistoryBootstrapInput & { refreshIntervalMs?: number },
): AgentTraceHistorySync {
  const refreshIntervalMs = input.refreshIntervalMs ?? AGENT_TRACE_LIVE_SYNC_INTERVAL_MS;
  assertBoundedInt(refreshIntervalMs, 250, 60_000, "refresh interval");
  const config = validateBootstrapConfig(input);
  const plan = planAgentTraceHistoryRequests(input.instanceIds, input.maxInstances ?? AGENT_TRACE_ON_DEMAND_MAX_INSTANCES);
  if (plan.instanceIds.length === 0) {
    return {
      plan,
      firstDone: Promise.resolve(),
      loadOlder: () => Promise.resolve({ phase: "error", reason: "trace_detail_closed" }),
      cancel() {},
    };
  }

  const controller = new AbortController();
  const { signal } = controller;
  const sinceByInstance = new Map<string, string>();
  const failures = new Map<string, number>();
  const olderReads = new Map<string, Promise<AgentTraceOlderPageResult>>();

  const trackedCallbacks = {
    fetchHistory: input.fetchHistory,
    onState: (state: AgentTraceHistoryReadState) => {
      if (state.phase !== "loading" && state.phase !== "available") sinceByInstance.delete(state.instanceId);
      input.onState(state);
    },
    onEvents: (instanceId: string, events: ObservabilityEvent[]) => {
      const newest = newestTraceWatermark(events, sinceByInstance.get(instanceId));
      if (newest) sinceByInstance.set(instanceId, newest);
      input.onEvents(instanceId, events);
    },
  };

  const followInstance = async (instanceId: string, signal: AbortSignal, delay: number): Promise<void> => {
    let delayMs = delay;
    while (!signal.aborted) {
      await sleepAbortable(delayMs, signal);
      if (signal.aborted) return;
      const waitMs = sinceByInstance.has(instanceId) ? config.waitMs : 0;
      const startedAt = Date.now();
      const { received, failed } = await pullInstanceHistory(
        instanceId,
        { ...config, waitMs },
        trackedCallbacks,
        signal,
        sinceByInstance.get(instanceId),
      );
      if (signal.aborted) return;
      const held = waitMs > 0 && (received || Date.now() - startedAt >= waitMs / 2);
      delayMs = liveSyncDelayMs({
        held, failed, refreshIntervalMs, failures, instanceId,
      });
    }
  };

  const first = startAgentTraceHistoryBootstrap({
    ...input,
    ...trackedCallbacks,
    instanceIds: plan.instanceIds,
    maxInstances: plan.instanceIds.length,
    waitMs: 0,
    reportLoading: true,
    onComplete: (result) => input.onComplete?.({ ...result, complete: plan.omittedCount === 0 && result.complete }),
  }, signal);
  const firstDone = first.done.then(() => {
    if (signal.aborted) return;
    let delay = input.waitMs ? 0 : refreshIntervalMs;
    const stop = whilePageActive(() => {
      const foreground = new AbortController();
      for (const id of plan.instanceIds) void followInstance(id, foreground.signal, delay);
      delay = 0;
      return () => foreground.abort();
    });
    signal.addEventListener("abort", stop, { once: true });
  });

  const loadOlder = (instanceId: string, before: string): Promise<AgentTraceOlderPageResult> => {
    const key = `${instanceId}\n${before}`;
    const pending = olderReads.get(key);
    if (pending) return pending;
    if (signal.aborted || !plan.instanceIds.includes(instanceId)) {
      return Promise.resolve({ phase: "error", reason: "trace_detail_closed" });
    }
    const read = withScopedTimeout(config.timeoutMs, signal, async (reqSignal) => {
      try {
        const page = await readAgentTraceHistoryPage(input.fetchHistory, instanceId, {
          limit: config.limit, signal: reqSignal, before,
        });
        if (!page.ok) return { phase: "error", reason: page.reason } as const;
        const { response } = page;
        if (response.availability !== "available") {
          return { phase: response.availability, ...(response.reason ? { reason: response.reason } : {}) };
        }
        if (response.reason) return { phase: "error", reason: response.reason } as const;
        if (!signal.aborted && response.events.length > 0) input.onEvents(instanceId, response.events);
        return { phase: "available", nextCursor: response.nextCursor, complete: response.complete, eventCount: response.events.length } as const;
      } catch {
        return { phase: "error", reason: reqSignal.aborted ? "request_timeout" : "request_failed" } as const;
      } finally {
        olderReads.delete(key);
      }
    });
    olderReads.set(key, read);
    return read;
  };

  return { plan, firstDone, loadOlder, cancel: () => controller.abort() };
}

const RETRY_NO_FALLBACK = "Sync retries while this detail stays open; Hub and R2 provide no fallback history.";
const STATUS_COPY_RULES: ReadonlyArray<[(s: AgentTraceHistoryReadState) => boolean, { title: string; detail: string }]> = [
  [(s) => s.phase === "available", {
    title: "Only recent trace history is available",
    detail: "The Agent host has no earlier page: older steps fell outside its retention window, or the host predates trace paging (update it with xmatrix update). Live sync continues while this detail stays open.",
  }],
  [(s) => s.phase === "expired", {
    title: "Local trace retention expired",
    detail: "This instance no longer retains the requested history. Hub and R2 do not keep a fallback trace copy.",
  }],
  [(s) => s.phase === "unavailable" && Boolean(s.reason?.includes("timeout")), {
    title: "Agent host timed out",
    detail: `The exact Agent host did not answer the latest live-sync request. ${RETRY_NO_FALLBACK}`,
  }],
  [(s) => s.phase === "unavailable" && s.reason === "host_overloaded", {
    title: "Agent host is busy",
    detail: `Too many trace reads are open for this instance right now. ${RETRY_NO_FALLBACK}`,
  }],
  [(s) => s.phase === "unavailable" && s.reason === "host_offline", {
    title: "Agent host is offline",
    detail: `Local trace history is unavailable until the exact Agent host can answer. ${RETRY_NO_FALLBACK}`,
  }],
  [(s) => s.phase === "unavailable", {
    title: "Agent host could not read its trace",
    detail: `The Agent host is connected but did not return this instance's trace history. ${RETRY_NO_FALLBACK}`,
  }],
  [(s) => s.phase === "error" && (s.reason === "trace_access_denied" || s.reason === "http_403"), {
    title: "You cannot view this trace",
    detail: "A trace is visible to the Agent's owner and to people who can read its Channel in the owner's Space. Previously loaded history for this instance was cleared.",
  }],
  [(s) => s.phase === "error" && s.reason === "http_401", {
    title: "Your session expired",
    detail: "Sign in again to reload this trace. Previously loaded history for this instance was cleared.",
  }],
];

export function agentTraceHistoryStatusCopy(state: AgentTraceHistoryReadState): { title: string; detail: string } | null {
  if (state.phase === "loading" || state.staleSince !== undefined) return null;
  if (state.phase === "available" && (state.complete || typeof state.nextCursor === "string")) return null;
  return STATUS_COPY_RULES.find(([matches]) => matches(state))?.[1] ?? {
    title: "Agent host trace request failed",
    detail: "No history was accepted. Live sync will retry while this detail stays open.",
  };
}

const AGENT_TRACE_AUTHORIZATION_FAILURES = new Set(["trace_access_denied", "http_401", "http_403"]);

export function holdAgentTraceReadThroughFailure(
  previous: AgentTraceHistoryReadState | undefined,
  next: AgentTraceHistoryReadState,
  now: number,
  graceMs = AGENT_TRACE_STALE_GRACE_MS,
): AgentTraceHistoryReadState | null {
  if (previous?.phase !== "available") return null;
  const transient = next.phase === "unavailable" ||
    (next.phase === "error" && !AGENT_TRACE_AUTHORIZATION_FAILURES.has(next.reason ?? ""));
  if (!transient) return null;
  const staleSince = previous.staleSince ?? now;
  if (now - staleSince >= graceMs) return null;
  return {
    instanceId: next.instanceId,
    phase: "available",
    complete: previous.complete,
    eventCount: 0,
    ...(next.reason ? { reason: next.reason } : {}),
    staleSince,
  };
}

export function agentTraceOlderPageErrorCopy(result: Exclude<AgentTraceOlderPageResult, { phase: "available" }>): string {
  if (result.reason === "host_paging_unsupported") return "This Agent host predates trace paging. Update it with xmatrix update to load earlier steps.";
  if (result.reason === "trace_access_denied" || result.reason === "http_403") return "You can no longer view this trace.";
  if (result.phase === "expired") return "This instance no longer retains its trace history.";
  if (result.phase === "unavailable" || result.reason?.includes("timeout")) return "The Agent host did not answer. Try again.";
  return "Earlier trace could not be loaded. Try again.";
}

function newestTraceWatermark(events: readonly ObservabilityEvent[], previous?: string): string | undefined {
  let received: ReturnType<typeof parseAgentTraceOrder>;
  for (const event of events) {
    const order = parseAgentTraceOrder(event.traceOrder);
    if (order && (!received || order.sequence > received.sequence)) received = order;
  }
  if (received) {
    const prior = parseAgentTraceOrderCursor(previous);
    return prior && prior.streamId === received.streamId && prior.sequence > received.sequence
      ? previous : agentTraceOrderCursor(received);
  }
  let newest: { timestamp: string; instant: bigint } | undefined;
  for (const event of events) {
    const instant = rfc3339TimestampEpochNanoseconds(event.timestamp);
    if (instant !== undefined && (!newest || instant > newest.instant)) newest = { timestamp: event.timestamp, instant };
  }
  const priorInstant = rfc3339TimestampEpochNanoseconds(previous);
  return newest && priorInstant !== undefined && priorInstant > newest.instant ? previous : newest?.timestamp;
}

function isExactAgentTraceEvent(candidate: unknown, expectedInstanceId: string): candidate is ObservabilityEvent {
  const event = plainRecord(candidate);
  const metadata = plainRecord(event?.metadata);
  const payload = plainRecord(metadata?.payload);
  const agent = plainRecord(payload?.agent);
  const channelId = nonEmptyString(event?.channelId) ?? nonEmptyString(payload?.channelId);
  const agentId = nonEmptyString(event?.agentId) ?? nonEmptyString(event?.targetAgentId) ?? nonEmptyString(agent?.id);
  return Boolean(
    event && nonEmptyString(event.id) && event.type === "event_published" && channelId && agentId &&
    metadata?.eventType === "llm_trace" && agent?.instanceId === expectedInstanceId &&
    typeof event.timestamp === "string" && event.timestamp.length <= 64 && Number.isFinite(Date.parse(event.timestamp)) &&
    (event.traceOrder === undefined || parseAgentTraceOrder(event.traceOrder) !== undefined),
  );
}

async function boundedHttpFailureCode(response: Response): Promise<string> {
  const payload = await response.clone().json().catch(() => null);
  const code = nonEmptyString(plainRecord(payload)?.code);
  return code && code.length <= 120 ? code : `http_${response.status}`;
}

function isExactInstanceId(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 160;
}

function boundedReason(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const reason = nonEmptyString(value);
  return reason && reason.length <= 160 ? reason : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function plainRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
