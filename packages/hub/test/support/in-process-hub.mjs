import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { ALLOWANCE_RULES, TokenBucket } from "../../src/request-allowance.ts";
import { mockUserIds, registerWorkerMockUsers } from "../e2e-utils.mjs";

const IN_PROCESS_CLIENT_COMPATIBILITY_HEADERS = Object.freeze({
  "x-xmatrix-client-component": "app",
  "x-xmatrix-client-version": "0.16.698",
  "x-xmatrix-client-protocol": "2",
});

let cachedTestEntrypointPromise = null;
async function loadTestEntrypoint() {
  if (!cachedTestEntrypointPromise) {
    const prebundled = process.env.XMATRIX_HUB_PREBUNDLED_PG_ENTRY?.trim();
    cachedTestEntrypointPromise = (async () => {
      if (prebundled) {
        try {
          const mod = await import(pathToFileURL(prebundled).href);
          if (typeof mod?.default?.fetch === "function") return mod.default;
        } catch {
          // Fall back to direct TS source import when prebundle cannot load in Node.
        }
      }
      const mod = await import("../../src/index-scoped-authority-test.ts");
      return mod.default;
    })();
  }
  return cachedTestEntrypointPromise;
}

function createMemoryR2Bucket() {
  const objects = new Map();
  const makeObject = (key, record, includeBody) => ({
    key,
    size: record.bytes.byteLength,
    etag: record.etag,
    httpEtag: `"${record.etag}"`,
    uploaded: record.uploaded,
    httpMetadata: record.httpMetadata,
    customMetadata: record.customMetadata,
    writeHttpMetadata(headers) {
      if (record.httpMetadata?.contentType) headers.set("content-type", record.httpMetadata.contentType);
      if (record.httpMetadata?.contentDisposition) headers.set("content-disposition", record.httpMetadata.contentDisposition);
      if (record.httpMetadata?.cacheControl) headers.set("cache-control", record.httpMetadata.cacheControl);
    },
    ...(includeBody ? {
      get body() {
        return new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(record.bytes));
            controller.close();
          },
        });
      },
      async arrayBuffer() {
        return record.bytes.buffer.slice(record.bytes.byteOffset, record.bytes.byteOffset + record.bytes.byteLength);
      },
      async text() {
        return new TextDecoder().decode(record.bytes);
      },
      async json() {
        return JSON.parse(new TextDecoder().decode(record.bytes));
      },
      async blob() {
        return new Blob([record.bytes], { type: record.httpMetadata?.contentType || "application/octet-stream" });
      },
    } : {}),
  });

  async function toBytes(value) {
    if (value == null) return new Uint8Array(0);
    if (typeof value === "string") return new TextEncoder().encode(value);
    if (value instanceof Uint8Array) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
    if (value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
    if (typeof value.getReader === "function") {
      const reader = value.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        chunks.push(bytes);
        total += bytes.byteLength;
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return merged;
    }
    return new TextEncoder().encode(String(value));
  }

  return {
    async put(key, value, options = {}) {
      const bytes = await toBytes(value);
      const record = {
        bytes,
        etag: randomUUID().replaceAll("-", ""),
        uploaded: new Date(),
        httpMetadata: options.httpMetadata ?? {},
        customMetadata: options.customMetadata ?? {},
      };
      objects.set(key, record);
      return makeObject(key, record, false);
    },
    async get(key) {
      const record = objects.get(key);
      return record ? makeObject(key, record, true) : null;
    },
    async head(key) {
      const record = objects.get(key);
      return record ? makeObject(key, record, false) : null;
    },
    async delete(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key);
    },
    async list({ prefix = "", limit = 1000 } = {}) {
      const matched = [];
      for (const [key, record] of objects) {
        if (!key.startsWith(prefix)) continue;
        matched.push(makeObject(key, record, false));
        if (matched.length >= limit) break;
      }
      return { objects: matched, truncated: false, delimitedPrefixes: [] };
    },
  };
}

function createStubDurableObjectNamespace(createStub) {
  const stubs = new Map();
  const makeId = (name) => ({ toString: () => name, name });
  return {
    idFromName(name) { return makeId(String(name)); },
    idFromString(id) { return makeId(String(id)); },
    newUniqueId() { return makeId(randomUUID()); },
    get(id) {
      const key = String(id);
      if (!stubs.has(key)) stubs.set(key, createStub(key));
      return stubs.get(key);
    },
  };
}

function createNoopDurableObjectNamespace() {
  return createStubDurableObjectNamespace(() => ({
    async fetch() { return Response.json({ ok: true }); },
    async schedule() {},
    async wake() {},
    async notify() {},
  }));
}

function createAllowanceNamespace() {
  return createStubDurableObjectNamespace(() => {
    let bucket;
    return {
      async take(rateClass) {
        const now = Date.now();
        bucket ??= new TokenBucket(ALLOWANCE_RULES[rateClass], now);
        return bucket.take(now);
      },
      async fetch() { return Response.json({ ok: true }); },
    };
  });
}

const NOOP_ANALYTICS_ENGINE = Object.freeze({ writeDataPoint() {} });

/**
 * In-process Hono + real PostgreSQL Hub handle with the same `{ fetch, stop, postgresUrl }`
 * surface as `startPgHubWorker`, for HTTP-only E2Es that do not exercise Workerd/WebSockets.
 */
export async function startInProcessPgHubWorker({ vars = {}, database }) {
  const testEntrypoint = await loadTestEntrypoint();
  const mergedVars = {
    APP_URL: "https://xmatrix.test",
    HUB_URL: "https://xmatrix-hub.test",
    RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true",
    BETTER_AUTH_SECRET: "xmatrix-hub-e2e-domain-principal-signing-secret",
    XMATRIX_SECRET_CATALOG_KEY: "xmatrix-hub-e2e-dedicated-secret-authority-key",
    AUTH_AUTHORITY: "postgres",
    SCOPED_CONTROL_FACT_MATERIALIZATION: "suppressed",
    CHANNEL_FAMILY_FACT_MATERIALIZATION: "suppressed",
    RELAY_POSTGRES: { connectionString: database.url },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    JEV_AI_GATEWAY_API_KEY: "local-fixture-not-a-provider-credential",
    ...vars,
  };
  const noopDo = createNoopDurableObjectNamespace();
  const env = {
    ATTACHMENT_BUCKET: createMemoryR2Bucket(),
    RELAY_PAYLOAD_BUCKET: createMemoryR2Bucket(),
    DIAGNOSTICS_AE: NOOP_ANALYTICS_ENGINE,
    RELAY_AUTHORITY_OBSERVABILITY_AE: NOOP_ANALYTICS_ENGINE,
    XMATRIX_USAGE_COST_AE: NOOP_ANALYTICS_ENGINE,
    RELAY_REQUEST_ALLOWANCE: createAllowanceNamespace(),
    RELAY_RUNTIME: noopDo,
    RELAY_RUNTIME_ROUTE_DIRECTORY: noopDo,
    RELAY_RUNTIME_CHANNEL_FANOUT: noopDo,
    RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: noopDo,
    RELAY_POSTGRES_BACKGROUND_ADMISSION: noopDo,
    RELAY_SPACE_DELETION_CLOCK: noopDo,
    RELAY_SUMMON_DECISION_CLOCK: noopDo,
    RELAY_PAGE_SESSION: noopDo,
    RELAY_POSTGRES_CHANNEL_COORDINATOR: noopDo,
    RELAY_SCOPED_CONTROL_AUTHORITY: noopDo,
    RELAY_CHANNEL_FAMILY_DATA: noopDo,
    RELAY_CHANNEL_FAMILY_DIRECTORY: noopDo,
    RELAY_CHANNEL_CATALOG_AUTHORITY: noopDo,
    RELAY_SCHEDULER_AUTHORITY: noopDo,
    RELAY_PROJECTION_AUTHORIZATION_AUTHORITY: noopDo,
    RELAY_SPACE_MEMBERSHIP_AUTHORITY: noopDo,
    RELAY_USER_PREFERENCE_AUTHORITY: noopDo,
    RELAY_TRACE_ACCESS_AUTHORITY: noopDo,
    RELAY_TRACE_ACCESS_LOCATOR: noopDo,
    RELAY_TRACE_ACCESS_USER_INDEX: noopDo,
    RELAY_CONTROL_PLANE_DIRECTORY: noopDo,
    RELAY_RANK_AUTHORITY_DIRECTORY: noopDo,
    RELAY_GLOBAL_DIRECTORY_AUTHORITY: noopDo,
    RELAY_AGENT_APP_POLICY_AUTHORITY: noopDo,
    RELAY_AGENT_APP_POLICY_LOCATOR: noopDo,
    RELAY_SPACE_PROJECTION: noopDo,
    RELAY_SPACE_CAPACITY_AUTHORITY: noopDo,
    RELAY_SPACE_ROOT_AUTHORITY: noopDo,
    DEVICE_AUTH: noopDo,
    GITHUB_SUBSCRIPTION_INDEX: noopDo,
    RELAY_X_UPLOAD_EXECUTOR: noopDo,
    ...mergedVars,
  };

  const pendingWaitUntil = new Set();
  const executionCtx = {
    waitUntil(promise) {
      const tracked = Promise.resolve(promise).catch(() => undefined).finally(() => {
        pendingWaitUntil.delete(tracked);
      });
      pendingWaitUntil.add(tracked);
    },
    passThroughOnException() {},
  };

  const worker = {
    address: "127.0.0.1",
    port: 0,
    postgresUrl: database.url,
    async fetch(input, init = undefined) {
      const url = input instanceof Request
        ? input.url
        : String(input).startsWith("http://") || String(input).startsWith("https://")
          ? String(input)
          : new URL(String(input), "https://xmatrix-hub.test").toString();
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      for (const [name, value] of new Headers(init?.headers)) headers.set(name, value);
      for (const [name, value] of Object.entries(IN_PROCESS_CLIENT_COMPATIBILITY_HEADERS)) {
        if (!headers.has(name)) headers.set(name, value);
      }
      const request = input instanceof Request
        ? new Request(input, { ...init, headers })
        : new Request(url, { ...init, headers });
      return testEntrypoint.fetch(request, env, executionCtx);
    },
    async stop() {
      if (pendingWaitUntil.size > 0) {
        await Promise.allSettled(pendingWaitUntil);
      }
      await database.drop();
    },
  };
  registerWorkerMockUsers(worker, mockUserIds(mergedVars));
  return worker;
}
