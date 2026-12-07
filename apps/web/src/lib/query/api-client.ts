import { DEFAULT_HUB_URL, normalizeHubUrl } from "@xmatrix/protocol";

import { noteRejectedToken } from "../auth-events";
import { isTransientNetworkSessionError } from "../auth-session-policy";

export interface XMatrixErrorPayload {
  error?: string;
  message?: string;
  code?: string;
  retryable?: boolean;
  details?: unknown;
  /** The Hub's error report for an internal failure. */
  reference?: string;
}

export class XMatrixApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  /** The server's Retry-After, when it named one. */
  readonly retryAfterMs?: number;
  readonly details?: unknown;
  /** Set once the shared retry policy gave up on a transient failure: it is no longer passing. */
  persistent = false;
  /** The Hub's report of this failure, when it filed one, for a person to quote. */
  readonly reference?: string;

  constructor(input: {
    message: string;
    status: number;
    code?: string;
    retryable?: boolean;
    retryAfterMs?: number;
    details?: unknown;
    reference?: string;
  }) {
    super(input.message);
    this.name = "XMatrixApiError";
    this.status = input.status;
    this.code = input.code || "request_failed";
    this.retryable = input.retryable === true;
    this.retryAfterMs = input.retryAfterMs;
    this.details = input.details;
    this.reference = input.reference;
  }
}

export class XMatrixRawResponseError extends XMatrixApiError {
  readonly response: Response;

  constructor(response: Response, error: XMatrixApiError) {
    super({
      message: error.message,
      status: error.status,
      code: error.code,
      retryable: error.retryable,
      retryAfterMs: error.retryAfterMs,
      details: error.details,
      reference: error.reference,
    });
    this.name = "XMatrixRawResponseError";
    this.response = response;
  }
}

// Every query key names the Hub; the URL is parsed once for the address it is built from.
let hubOrigin: { from: string; origin: string } | undefined;

export function xmatrixHubOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL;
  if (hubOrigin?.from !== configured) {
    let origin = "xmatrix-hub";
    try {
      origin = new URL(normalizeHubUrl(configured)).origin;
    } catch {
      // An address that does not parse keys every query under the fallback.
    }
    hubOrigin = { from: configured, origin };
  }
  return hubOrigin.origin;
}

/** Statuses a gateway in front of the Hub answers while the Hub restarts or is unreachable. */
const GATEWAY_STATUSES = new Set([502, 503, 504]);
const MAX_RETRY_AFTER_MS = 30_000;

/** Retry-After as delta-seconds or an HTTP date, in milliseconds from now. */
export function retryAfterMs(value: string | null | undefined, nowMs = Date.now()): number | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const ms = /^\d+(?:\.\d+)?$/u.test(trimmed) ? Number(trimmed) * 1_000 : Date.parse(trimmed) - nowMs;
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, MAX_RETRY_AFTER_MS) : undefined;
}

/**
 * A failed response as the one error every client path classifies. The Hub
 * labels its own failures `retryable`; a gateway status without the Hub's
 * error body never reached the Hub's logic, so it is transient too.
 */
export async function errorFromResponse(response: Response): Promise<XMatrixApiError> {
  const payload = await response.clone().json().catch(() => ({})) as XMatrixErrorPayload;
  const fromHub = typeof payload.code === "string" || typeof payload.retryable === "boolean";
  return new XMatrixApiError({
    message: payload.error || payload.message || `Request failed (${response.status})`,
    status: response.status,
    code: payload.code,
    retryable: fromHub ? payload.retryable : GATEWAY_STATUSES.has(response.status),
    retryAfterMs: retryAfterMs(response.headers.get("retry-after")),
    details: payload.details,
    reference: typeof payload.reference === "string" ? payload.reference : undefined,
  });
}

/**
 * A request that got no answer. The caller ending it (its abort or its own
 * deadline) is the caller's outcome and passes through unchanged; anything
 * else is the network, and transient.
 */
function throwTransportError(cause: unknown, signal: AbortSignal | null | undefined): never {
  if (signal?.aborted || (cause instanceof DOMException && cause.name === "AbortError")) throw cause;
  throw new XMatrixApiError({
    message: cause instanceof Error ? cause.message : "Network request failed",
    status: 0,
    code: "network_error",
    retryable: true,
  });
}

/** Receiving headers does not finish the transport: the body can still disconnect.
 * Keep parser defects and consumed/locked bodies distinct from network failure. */
async function readResponseJson<T>(response: Response, signal?: AbortSignal): Promise<T> {
  let text: string;
  try {
    text = await response.text();
  } catch (cause) {
    if (cause instanceof TypeError && isTransientNetworkSessionError(cause)) {
      throwTransportError(cause, signal);
    }
    throw cause;
  }
  try {
    return JSON.parse(text) as T;
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
    // WebKit's native Response.json rejection can have no JS stack. Capture
    // the reader's stack and only closed response facts, never parser snippets.
    const type = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    const media = !type ? "missing" : type === "application/json" || type.endsWith("+json") ? "json"
      : type === "text/html" ? "html" : type.startsWith("text/") ? "text" : "other";
    throw new SyntaxError(`Invalid JSON response (HTTP ${response.status}; ${text.length ? "nonempty" : "empty"}; media=${media})`);
  }
}

export async function xmatrixApiRequest<T>(input: {
  url: string;
  token?: string;
  method?: string;
  body?: unknown;
  rawBody?: BodyInit;
  signal?: AbortSignal;
  headers?: HeadersInit;
  /** For a request made as its page goes away: the browser finishes sending it after the page is gone. */
  keepalive?: boolean;
}): Promise<T> {
  if (input.body !== undefined && input.rawBody !== undefined) {
    throw new TypeError("xMatrix request cannot contain both JSON and raw bodies");
  }
  let response: Response;
  try {
    response = await fetch(input.url, {
      method: input.method,
      headers: {
        ...(input.token ? { Authorization: `Bearer ${input.token}` } : {}),
        ...(input.body === undefined ? {} : { "content-type": "application/json" }),
        ...input.headers,
      },
      ...(input.body === undefined
        ? (input.rawBody === undefined ? {} : { body: input.rawBody })
        : { body: JSON.stringify(input.body) }),
      signal: input.signal,
      cache: "no-store",
      ...(input.keepalive ? { keepalive: true } : {}),
    });
  } catch (cause) {
    throwTransportError(cause, input.signal);
  }
  noteRejectedToken(response.status, Boolean(input.token));
  if (!response.ok) throw await errorFromResponse(response);
  if (response.status === 204) return undefined as T;
  return readResponseJson<T>(response, input.signal);
}

/** Raw-response transport for compatibility call sites while they move their
 * parsing into typed domain fetchers. React code must reach it through the
 * Query-backed hook, never call the browser global directly. */
export async function xmatrixRawResponse(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  try {
    const response = await fetch(input, { cache: "no-store", ...init });
    noteRejectedToken(response.status, sendsBearer(input, init));
    return response;
  } catch (cause) {
    throwTransportError(cause, init?.signal ?? (input instanceof Request ? input.signal : undefined));
  }
}

/** Makes retryable HTTP responses visible to Query without changing the raw
 * Response contract of compatibility consumers. The bridge returns the final
 * failed Response after Query exhausts its bounded retries. */
export async function xmatrixQueryRawResponse(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await xmatrixRawResponse(input, init);
  if (!response.ok) {
    const error = await errorFromResponse(response);
    if (shouldRetryXMatrixQuery(0, error)) {
      throw new XMatrixRawResponseError(response, error);
    }
  }
  return response;
}

function sendsBearer(input: RequestInfo | URL, init?: RequestInit): boolean {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  return /^bearer\s/iu.test(headers.get("authorization") ?? "");
}

/**
 * The one client rule for a failure worth replaying (docs/architecture/client-resilience.md):
 * the request never got an answer, the server asked us to slow down, or the
 * server said the failure is transient. Anything else is a real answer.
 */
export function isTransientFailure(error: unknown): boolean {
  if (!(error instanceof XMatrixApiError)) return false;
  if (error.status === 0 || error.status === 408 || error.status === 429) return true;
  return error.status >= 500 && error.retryable;
}

export function shouldRetryXMatrixQuery(failureCount: number, error: unknown): boolean {
  if (!isTransientFailure(error)) return false;
  if (failureCount < 2) return true;
  (error as XMatrixApiError).persistent = true;
  return false;
}

/** The server's Retry-After when it named one, else jittered exponential backoff. */
export function xmatrixRetryDelayMs(failureCount: number, error: unknown): number {
  if (error instanceof XMatrixApiError && error.retryAfterMs !== undefined) return error.retryAfterMs;
  const ceiling = Math.min(MAX_RETRY_AFTER_MS, 1_000 * 2 ** failureCount);
  return ceiling / 2 + Math.random() * (ceiling / 2);
}

/** A failure a caller raises itself: a response missing the record it promised. */
export function unexpectedResponse(what: string): XMatrixApiError {
  return new XMatrixApiError({ message: `${what} was missing from the response`, status: 500, code: "unexpected_response" });
}

/** A successful response's JSON; a failed one throws the classified error before its body is read. */
export async function requireJson<T>(response: Response, signal?: AbortSignal): Promise<T> {
  if (!response.ok) throw await errorFromResponse(response);
  return readResponseJson<T>(response, signal);
}

/** The record a successful response promised under `field`; `what` names it if it is missing. */
export async function requireField<T>(response: Response, field: string, what: string): Promise<T> {
  if (!response.ok) throw await errorFromResponse(response);
  const payload = await readResponseJson<Record<string, unknown>>(response).catch((cause: unknown): Record<string, unknown> => {
    if (cause instanceof SyntaxError) return {};
    throw cause;
  });
  const value = payload[field];
  if (value === undefined || value === null) throw unexpectedResponse(what);
  return value as T;
}

/** Throws a failed raw response as the classified error `describeError` shows. */
export async function requireResponseOk(response: Response, ignoredStatus?: number): Promise<void> {
  if (response.ok || response.status === ignoredStatus) return;
  throw await errorFromResponse(response);
}

/**
 * Runs one bounded request attempt under its own deadline separate from the
 * caller's cancellation signal. When the attempt's own deadline fires while the
 * caller has not cancelled, reclassifies the timeout as a retryable 504
 * `XMatrixApiError` so Query's bounded retries recover from dead keep-alives or
 * brief stalls instead of failing on the first try (docs/architecture/client-resilience.md).
 */
export async function withAttemptTimeout<T>(
  timeoutMs: number,
  callerSignal: AbortSignal | undefined,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
  try {
    return await run(signal);
  } catch (error) {
    if (deadline.aborted && !callerSignal?.aborted) {
      throw new XMatrixApiError({
        message: "Request did not answer in time",
        status: 504,
        code: "request_timeout",
        retryable: true,
      });
    }
    throw error;
  }
}
