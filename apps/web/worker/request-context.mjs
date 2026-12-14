import { AsyncLocalStorage } from "node:async_hooks";
import { parseCookieHeader } from "../edge-hub-proxy.mjs";

export { parseCookieHeader };

/**
 * Per-request execution context for the native Cloudflare Worker runtime.
 *
 * Replaces `@opennextjs/cloudflare` (`getCloudflareContext`) and `next/headers`
 * (`headers`, `cookies`) with a standard `AsyncLocalStorage` context available
 * to Worker API handlers, Astro/Vite dynamic page handlers, and shared server
 * helpers under `apps/web/src/lib/`.
 */
const requestContextStorage = new AsyncLocalStorage();

/**
 * Serializes a first-party Set-Cookie header value.
 */
export function serializeCookie(name, value, options = {}) {
  const segments = [`${name}=${encodeURIComponent(String(value ?? ""))}`];
  if (options.path) segments.push(`Path=${options.path}`);
  if (typeof options.maxAge === "number" && Number.isFinite(options.maxAge)) {
    segments.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }
  if (options.domain) segments.push(`Domain=${options.domain}`);
  if (options.httpOnly) segments.push("HttpOnly");
  if (options.secure) segments.push("Secure");
  if (options.sameSite) {
    const normalized = String(options.sameSite).toLowerCase();
    const label = normalized === "strict" ? "Strict" : normalized === "none" ? "None" : "Lax";
    segments.push(`SameSite=${label}`);
  }
  return segments.join("; ");
}

/**
 * Creates a CookieWriter (`{ set(name, value, options) }`) backed by a Headers instance.
 */
export function createHeadersCookieWriter(headers) {
  return {
    set(name, value, options = {}) {
      headers.append("set-cookie", serializeCookie(name, value, options));
    },
  };
}

/**
 * Runs `fn` inside a `WorkerRequestContext` bound to the current async execution tree.
 */
export function runWithWorkerRequestContext(context, fn) {
  const request = context.request;
  const url = context.url instanceof URL ? context.url : new URL(request.url);
  const headers = context.headers instanceof Headers ? context.headers : request.headers;
  const store = {
    request,
    url,
    headers,
    env: context.env ?? {},
    ctx: context.ctx ?? { waitUntil() {} },
    pendingSetCookies: [],
  };
  return requestContextStorage.run(store, fn);
}

/** Returns the active WorkerRequestContext, or undefined outside a request. */
export function getWorkerRequestContext() {
  const store = requestContextStorage.getStore();
  if (!store) return undefined;
  return {
    request: store.request,
    url: store.url,
    headers: store.headers,
    env: store.env,
    ctx: store.ctx,
  };
}

/** Returns Cloudflare bindings and runtime vars for the active request. */
export function getWorkerEnv() {
  return requestContextStorage.getStore()?.env;
}

/** Returns Cloudflare ExecutionContext (`waitUntil`) for the active request. */
export function getWorkerExecutionContext() {
  return requestContextStorage.getStore()?.ctx;
}

/** Returns the incoming request's `Headers` for the active request. */
export function getWorkerRequestHeaders() {
  return requestContextStorage.getStore()?.headers;
}

/** Returns parsed cookies from the active request's `Cookie` header. */
export function getWorkerRequestCookies() {
  return parseCookieHeader(requestContextStorage.getStore()?.headers?.get("cookie"));
}

/** Reads a string runtime env var from active Worker `env` first, then `process.env`. */
export function getRuntimeEnvVar(name, fallbackProcessEnv = true) {
  const env = requestContextStorage.getStore()?.env;
  const workerValue = env?.[name];
  if (typeof workerValue === "string" && workerValue.length > 0) {
    return workerValue;
  }
  if (fallbackProcessEnv && typeof process !== "undefined" && process.env) {
    const procValue = process.env[name];
    if (typeof procValue === "string" && procValue.length > 0) {
      return procValue;
    }
  }
  return undefined;
}

/** Queues a Set-Cookie header onto the active request context to be appended to the response. */
export function queueWorkerSetCookie(name, value, options = {}) {
  const store = requestContextStorage.getStore();
  if (!store) return false;
  store.pendingSetCookies.push(serializeCookie(name, value, options));
  return true;
}

/** Creates a CookieWriter that queues Set-Cookie headers onto the active request context. */
export function createContextCookieWriter() {
  return {
    set(name, value, options = {}) {
      queueWorkerSetCookie(name, value, options);
    },
  };
}

/**
 * Returns a response with any Set-Cookie headers queued during request processing
 * (for example, proactive native session refresh during a Hub proxy hop).
 */
export function applyQueuedWorkerSetCookies(response) {
  const store = requestContextStorage.getStore();
  if (!store || store.pendingSetCookies.length === 0) return response;
  const cookiesToApply = store.pendingSetCookies.splice(0);
  const headers = new Headers(response.headers);
  for (const cookie of cookiesToApply) {
    headers.append("set-cookie", cookie);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
