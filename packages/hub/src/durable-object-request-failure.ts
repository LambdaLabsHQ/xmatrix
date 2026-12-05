import { reportError, type ErrorReportContext } from "@xmatrix/protocol/error-reporting";

interface SocketFailure {
  cell: "owner" | "unassigned";
  durationMs: number;
  remote: boolean | "unavailable";
  reason: "internal" | "request_count" | "data_size" | "queue_age" | "request_rate" | "other";
}

// Keep the original platform Error (even a frozen, stackless one) intact.
// Entries disappear with their errors; neither the request nor the owner is retained.
const socketFailures = new WeakMap<object, SocketFailure>();
const OVERLOAD_REASONS = new Map<string, SocketFailure["reason"]>([
  ["Durable Object is overloaded. Too many requests queued.", "request_count"],
  ["Durable Object is overloaded. Too much data queued.", "data_size"],
  ["Durable Object is overloaded. Requests queued for too long.", "queue_age"],
  ["Durable Object is overloaded. Too many requests for the same object within a 10 second window.", "request_rate"],
]);

const PLATFORM_INTERNAL_MESSAGE = /^internal error; reference = [a-z0-9]+$/u;
const HTTP_ROUTE_OPERATION =
  /^(?:GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) (?:\*|\/|\/\.well-known\/[a-z-]+|\/(?:[a-z][a-z-]*[0-9]?|:[A-Za-z]+|\*)(?:\/(?:[a-z][a-z-]*[0-9]?|:[A-Za-z]+|\*))*)$/u;

/** Cloudflare's stackless platform `internal error; reference = …` (HUB-FC/FH). */
export function isPlatformInternalError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && PLATFORM_INTERNAL_MESSAGE.test(message);
}

/** Annotate once at the socket fetch boundary; the HTTP boundary still owns reporting. */
export function recordSocketFetchFailure(error: unknown, cell: SocketFailure["cell"], started: number): void {
  if (!error || typeof error !== "object") return;
  const flags = error as { remote?: unknown; message?: unknown };
  socketFailures.set(error, { cell, durationMs: Math.min(120_000, Math.max(0, Date.now() - started)),
    remote: typeof flags.remote === "boolean" ? flags.remote : "unavailable",
    reason: typeof flags.message === "string" ? OVERLOAD_REASONS.get(flags.message) ??
      (PLATFORM_INTERNAL_MESSAGE.test(flags.message) ? "internal" : "other") : "other" });
}

/**
 * A WebSocket upgrade `runtime.fetch()` to a Runtime Durable Object rejected
 * with Cloudflare's platform `internal error; reference = …` before any
 * WebSocket was accepted or application state changed (XMATRIX-HUB-FC).
 */
export function isTransientSocketFetchInternalFailure(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && socketFailures.get(error)?.reason === "internal");
}

function socketMetadata(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const row = value as Record<string, unknown>;
  const fields = ["cell", "durationMs", "remote", "reason"];
  if (Object.keys(row).length !== fields.length || Object.keys(row).some(key => !fields.includes(key)) ||
      (row.cell !== "owner" && row.cell !== "unassigned") ||
      typeof row.durationMs !== "number" || !Number.isSafeInteger(row.durationMs) || row.durationMs < 0 || row.durationMs > 120_000 ||
      (typeof row.remote !== "boolean" && row.remote !== "unavailable") ||
      !["internal", "other", ...OVERLOAD_REASONS.values()].includes(row.reason as SocketFailure["reason"])) return;
  return `Runtime socket fetch: cell=${row.cell} · durationMs=${row.durationMs} · remote=${row.remote} · reason=${row.reason}`;
}

/** Only code-defined HTTP route templates, never a URL or concrete path values. */
export function safeHttpRouteOperation(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 240 && HTTP_ROUTE_OPERATION.test(value) ? value : undefined;
}

/** Only code-defined boundaries and route templates, never a URL or path values. */
function safeOperation(value: unknown): string | undefined {
  if (value === "PageSession.fetch" || value === "HarnessReleaseWatch.runtime") return value;
  return safeHttpRouteOperation(value);
}

function isPlatformFailure(error: unknown): error is Record<string, unknown> {
  if (!error || typeof error !== "object") return false;
  if (socketFailures.has(error)) return true;
  const flags = error as { retryable?: unknown; overloaded?: unknown; remote?: unknown; message?: unknown };
  return "retryable" in flags || "overloaded" in flags || "remote" in flags ||
    (typeof flags.message === "string" && PLATFORM_INTERNAL_MESSAGE.test(flags.message));
}

/**
 * Retain bounded platform flags and route-scoped fingerprinting when an
 * unclassified platform error (such as a stackless `internal error; reference = …`
 * without retryable/overloaded flags) reaches the HTTP 500 fallback.
 */
export function unexpectedRequestFailureContext(
  error: unknown,
  context?: () => ErrorReportContext,
): ErrorReportContext | undefined {
  const base = context?.();
  if (!isPlatformFailure(error)) return base;
  const flags = error as { retryable?: unknown; overloaded?: unknown; remote?: unknown; stack?: unknown };
  const socket = socketFailures.get(error);
  const safeOp = safeOperation(base?.operation);
  const operation = safeOp ?? "unavailable";
  const evidence = {
    operation,
    retryable: flags.retryable === true,
    overloaded: flags.overloaded === true,
    remote: typeof flags.remote === "boolean" ? flags.remote : "unavailable",
    ...(socket ? { socket } : {}),
  };
  const stackless = typeof flags.stack !== "string" || !flags.stack.trim();
  return {
    operation: safeOp ?? "request.internal_error",
    ids: { platform_failure: JSON.stringify(evidence) },
    ...(base?.fingerprint ? { fingerprint: base.fingerprint }
      : stackless ? { fingerprint: ["{{ default }}", "request.platform_error", operation] } : {}),
  };
}

const DURABLE_OBJECT_CODE_UPDATE_RESET = /Durable Object reset because its code was updated/u;

/** True only when a deploy evicted the Durable Object mid-call, never overload or storage failure. */
export function durableObjectResetForCodeUpdate(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && DURABLE_OBJECT_CODE_UPDATE_RESET.test(message);
}

/**
 * One original exception report; console capture alone loses the HTTP caller.
 * A mid-call deploy reset (XMATRIX-HUB-BT) is expected like the scheduled-minute
 * path (HUB-A0): still answer retryable 503, but warn only — do not open Sentry.
 */
export function reportDurableObjectUnavailable(error: unknown, context?: () => ErrorReportContext): void {
  const flags = error as { retryable?: unknown; overloaded?: unknown };
  const socket = error && typeof error === "object" ? socketFailures.get(error) : undefined;
  const evidence = { operation: safeOperation(context?.().operation) ?? "unavailable",
    retryable: flags.retryable === true, overloaded: flags.overloaded === true, ...(socket ? { socket } : {}) };
  if (durableObjectResetForCodeUpdate(error)) {
    console.warn("Durable Object reset because its code was updated", evidence);
    return;
  }
  reportError(error, { operation: "durable-object.unavailable",
    fingerprint: ["{{ default }}", "durable-object.unavailable", evidence.operation],
    ids: { durable_object_failure: JSON.stringify(evidence) } });
  console.warn("Durable Object is briefly unavailable", evidence);
}

function parseFailureMetadata(value: unknown, includeRemote: boolean): string[] {
  if (typeof value !== "string" || value.length > 1024) return [];
  try {
    const item = JSON.parse(value);
    const required = includeRemote
      ? ["operation", "retryable", "overloaded", "remote"]
      : ["operation", "retryable", "overloaded"];
    const allowed = [...required, "socket"];
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        ![required.length, allowed.length].includes(Object.keys(item).length) ||
        !Object.keys(item).every(key => allowed.includes(key)) ||
        (item.operation !== "unavailable" && !safeOperation(item.operation)) ||
        typeof item.retryable !== "boolean" || typeof item.overloaded !== "boolean") return [];
    if (includeRemote && typeof item.remote !== "boolean" && item.remote !== "unavailable") return [];
    const socket = "socket" in item ? socketMetadata(item.socket) : undefined;
    if ("socket" in item && !socket) return [];
    const line = includeRemote
      ? `Platform failure: ${item.operation} · retryable=${item.retryable} · overloaded=${item.overloaded} · remote=${item.remote}`
      : `Durable Object failure: ${item.operation} · retryable=${item.retryable} · overloaded=${item.overloaded}`;
    return [line, ...(socket ? [socket] : [])];
  } catch { return []; }
}

/** The issue reader exports only this bounded, content-free diagnostic shape. */
export function durableObjectFailureMetadata(value: unknown): string[] {
  return parseFailureMetadata(value, false);
}

/** The issue reader exports only this bounded, content-free diagnostic shape. */
export function platformFailureMetadata(value: unknown): string[] {
  return parseFailureMetadata(value, true);
}
