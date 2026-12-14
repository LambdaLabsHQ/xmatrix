import { parseCookieHeader } from "../edge-hub-proxy.mjs";

export { parseCookieHeader };

const CONTEXT_STORAGE_SYMBOL = Symbol.for("xmatrix.workerRequestContextStorage");

/**
 * Registers the server/Worker AsyncLocalStorage backing the request context.
 * Called by `apps/web/worker/request-context.mjs` on server/Worker entrypoints
 * so browser/extension bundles importing shared `src/lib/*` modules never pull
 * in `node:async_hooks`.
 */
export function registerWorkerRequestContextStorage(storage) {
  globalThis[CONTEXT_STORAGE_SYMBOL] = storage;
}

export function getWorkerRequestContextStorage() {
  return globalThis[CONTEXT_STORAGE_SYMBOL];
}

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
 * Builds the internal store record for one Worker request.
 */
export function createWorkerRequestStore(context) {
  const request = context.request;
  const url = context.url instanceof URL ? context.url : new URL(request.url);
  const headers = context.headers instanceof Headers ? context.headers : request.headers;
  return {
    request,
    url,
    headers,
    env: context.env ?? {},
    ctx: context.ctx ?? { waitUntil() {} },
    pendingSetCookies: [],
  };
}

/**
 * Runs `fn` inside a `WorkerRequestContext` using the registered AsyncLocalStorage
 * (falls back to running `fn()` directly if called in an environment without storage).
 */
export function runInRegisteredWorkerRequestContext(context, fn) {
  const storage = getWorkerRequestContextStorage();
  if (!storage || typeof storage.run !== "function") {
    return fn();
  }
  return storage.run(createWorkerRequestStore(context), fn);
}

/** Returns the active WorkerRequestContext, or undefined outside a request. */
export function getWorkerRequestContext() {
  const store = getWorkerRequestContextStorage()?.getStore();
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
  return getWorkerRequestContextStorage()?.getStore()?.env;
}

/** Returns Cloudflare ExecutionContext (`waitUntil`) for the active request. */
export function getWorkerExecutionContext() {
  return getWorkerRequestContextStorage()?.getStore()?.ctx;
}

/** Returns the incoming request's `Headers` for the active request. */
export function getWorkerRequestHeaders() {
  return getWorkerRequestContextStorage()?.getStore()?.headers;
}

/** Returns parsed cookies from the active request's `Cookie` header. */
export function getWorkerRequestCookies() {
  return parseCookieHeader(getWorkerRequestContextStorage()?.getStore()?.headers?.get("cookie"));
}

/** Reads a string runtime env var from active Worker `env` first, then `process.env`. */
export function getRuntimeEnvVar(name, fallbackProcessEnv = true) {
  const env = getWorkerRequestContextStorage()?.getStore()?.env;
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
  const store = getWorkerRequestContextStorage()?.getStore();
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
 * Returns a response with any Set-Cookie headers queued during request processing.
 */
export function applyQueuedWorkerSetCookies(response) {
  const store = getWorkerRequestContextStorage()?.getStore();
  if (!store || store.pendingSetCookies.length === 0) return response;
  const cookiesToApply = store.pendingSetCookies.splice(0);
  const headers = new Headers(response.headers);
  for (const cookie of cookiesToApply) {
    headers.append("set-cookie", cookie);
  }
  const contentEncoding = headers.get("content-encoding")?.trim().toLowerCase();
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
    ...(contentEncoding && contentEncoding !== "identity" ? { encodeBody: "manual" } : {}),
  });
}
