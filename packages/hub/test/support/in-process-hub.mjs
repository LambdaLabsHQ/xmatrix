import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { ALLOWANCE_RULES, TokenBucket } from "../../src/request-allowance.ts";
import { mockUserIds, registerWorkerMockUsers } from "../e2e-utils.mjs";

const IN_PROCESS_CLIENT_COMPATIBILITY_HEADERS = Object.freeze({
  "cf-connecting-ip": "127.0.0.1",
  "x-xmatrix-client-component": "app",
  "x-xmatrix-client-version": "0.16.698",
  "x-xmatrix-client-protocol": "2",
});

const ALLOW_IN_PROCESS_DO_SYMBOL = Symbol.for("xmatrix.allowInProcessDoConstruction");
const IN_PROCESS_WS_HOSTS_SYMBOL = Symbol.for("xmatrix.inProcessWsHosts");

function inProcessWsHosts() {
  if (!globalThis[IN_PROCESS_WS_HOSTS_SYMBOL]) {
    globalThis[IN_PROCESS_WS_HOSTS_SYMBOL] = new Map();
  }
  return globalThis[IN_PROCESS_WS_HOSTS_SYMBOL];
}

let nextVirtualPort = 61_001;

function cloneWsBytes(data) {
  if (typeof data === "string") return data;
  if (data instanceof ArrayBuffer) return data.slice(0);
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  return String(data);
}

class InProcessWebSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor(side) {
    super();
    this.CONNECTING = 0;
    this.OPEN = 1;
    this.CLOSING = 2;
    this.CLOSED = 3;
    this._side = side;
    this.readyState = side === "server" ? 1 : 0;
    this.binaryType = "blob";
    this.protocol = "";
    this.url = "";
    this._peer = null;
    this._attachment = null;
    this._accepted = false;
    this._onMessageFromPeer = null;
    this._onCloseFromPeer = null;
    this._pendingClientEvents = [];
    this._handlers = Object.create(null);
  }

  _setHandler(type, fn) {
    const prev = this._handlers[type];
    if (prev) this.removeEventListener(type, prev);
    this._handlers[type] = typeof fn === "function" ? fn : null;
    if (this._handlers[type]) this.addEventListener(type, this._handlers[type]);
  }

  get onopen() { return this._handlers.open ?? null; }
  set onopen(fn) { this._setHandler("open", fn); }
  get onmessage() { return this._handlers.message ?? null; }
  set onmessage(fn) { this._setHandler("message", fn); }
  get onclose() { return this._handlers.close ?? null; }
  set onclose(fn) { this._setHandler("close", fn); }
  get onerror() { return this._handlers.error ?? null; }
  set onerror(fn) { this._setHandler("error", fn); }

  accept() {
    this._accepted = true;
    this.readyState = 1;
  }

  serializeAttachment(value) {
    this._attachment = value === undefined ? null : structuredClone(value);
  }

  deserializeAttachment() {
    return this._attachment === null ? null : structuredClone(this._attachment);
  }

  _markOpen(url, protocol) {
    if (this.readyState !== 0) return;
    this.url = url;
    this.protocol = protocol;
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
    const queued = this._pendingClientEvents.splice(0);
    for (const emit of queued) emit();
  }

  _deliverToClient(data) {
    const emit = () => {
      if (this.readyState !== 1) return;
      let payload = cloneWsBytes(data);
      if (payload instanceof ArrayBuffer && this.binaryType === "blob") {
        payload = new Blob([payload]);
      }
      this.dispatchEvent(new MessageEvent("message", { data: payload }));
    };
    if (this.readyState === 0) {
      this._pendingClientEvents.push(emit);
    } else if (this.readyState === 1) {
      queueMicrotask(emit);
    }
  }

  _deliverCloseToClient(code, reason) {
    const emit = () => {
      if (this.readyState === 3) return;
      this.readyState = 3;
      const event = new Event("close");
      event.code = code;
      event.reason = reason;
      event.wasClean = true;
      this.dispatchEvent(event);
    };
    if (this.readyState === 0) {
      this._pendingClientEvents.push(emit);
    } else if (this.readyState !== 3) {
      queueMicrotask(emit);
    }
  }

  send(data) {
    if (this.readyState !== 1) {
      throw new Error("WebSocket is not open");
    }
    const peer = this._peer;
    if (!peer || peer.readyState === 3) return;
    if (this._side === "client") {
      peer._onMessageFromPeer?.(cloneWsBytes(data));
    } else {
      peer._deliverToClient(data);
    }
  }

  close(code = 1000, reason = "") {
    if (this.readyState === 3) return;
    this.readyState = 3;
    const peer = this._peer;
    if (this._side === "client") {
      if (peer && peer.readyState !== 3) {
        peer.readyState = 3;
        peer._onCloseFromPeer?.(code, reason, true);
      }
      queueMicrotask(() => {
        const event = new Event("close");
        event.code = code;
        event.reason = reason;
        event.wasClean = true;
        this.dispatchEvent(event);
      });
    } else {
      this._onServerClosed?.();
      if (peer && peer.readyState !== 3) {
        peer._deliverCloseToClient(code, reason);
      }
    }
  }
}

class InProcessWebSocketPair {
  constructor() {
    const client = new InProcessWebSocket("client");
    const server = new InProcessWebSocket("server");
    client._peer = server;
    server._peer = client;
    this[0] = client;
    this[1] = server;
  }
}

class InProcessWebSocketRequestResponsePair {
  constructor(request, response) {
    this.request = request;
    this.response = response;
  }
}

let globalsInstalled = false;
function installInProcessCloudflareGlobals() {
  if (globalsInstalled) return;
  globalsInstalled = true;
  if (typeof globalThis.WebSocketPair !== "function") {
    globalThis.WebSocketPair = InProcessWebSocketPair;
  }
  if (typeof globalThis.WebSocketRequestResponsePair !== "function") {
    globalThis.WebSocketRequestResponsePair = InProcessWebSocketRequestResponsePair;
  }
  const NativeResponse = globalThis.Response;
  class InProcessWebSocketResponse extends NativeResponse {
    constructor(init) {
      super(null, { status: 200, headers: init?.headers });
      this._wsStatus = 101;
      this.webSocket = init.webSocket;
    }
    get status() {
      return this._wsStatus;
    }
  }
  const PatchedResponse = new Proxy(NativeResponse, {
    construct(target, args, newTarget) {
      const init = args[1];
      if (init && init.status === 101 && init.webSocket) {
        return new InProcessWebSocketResponse(init);
      }
      return Reflect.construct(target, args, newTarget === PatchedResponse ? target : newTarget);
    },
  });
  globalThis.Response = PatchedResponse;
}

let cachedTestModulePromise = null;
async function loadTestModule() {
  if (!cachedTestModulePromise) {
    const prebundled = process.env.XMATRIX_HUB_PREBUNDLED_INPROC_ENTRY?.trim();
    cachedTestModulePromise = (async () => {
      if (prebundled) {
        const mod = await import(pathToFileURL(prebundled).href);
        if (typeof mod?.default?.fetch === "function") return mod;
      }
      return import("../../src/index-scoped-authority-test.ts");
    })();
  }
  return cachedTestModulePromise;
}

function parseR2RangeHeader(headerValue, total) {
  const match = /^bytes=(\d*)-(\d*)$/u.exec(String(headerValue).trim());
  if (!match) return null;
  const [, startText, endText] = match;
  if (!startText && !endText) return null;
  if (!startText) {
    const suffix = Math.min(total, Number(endText));
    return { offset: total - suffix, length: suffix };
  }
  const offset = Math.min(total, Number(startText));
  const end = endText ? Math.min(total - 1, Number(endText)) : total - 1;
  const length = end >= offset ? end - offset + 1 : 0;
  return { offset, length };
}

function sliceR2Bytes(bytes, range) {
  if (!range || typeof range !== "object") return { slice: bytes, rangeResult: undefined };
  const total = bytes.byteLength;
  if (range instanceof Headers || typeof range.get === "function") {
    const header = range.get("range");
    if (!header) return { slice: bytes, rangeResult: undefined };
    const parsed = parseR2RangeHeader(header, total);
    if (!parsed) return { slice: bytes, rangeResult: undefined };
    return {
      slice: bytes.subarray(parsed.offset, parsed.offset + parsed.length),
      rangeResult: parsed,
    };
  }
  if (typeof range.suffix === "number") {
    const length = Math.min(total, Math.max(0, range.suffix));
    const offset = total - length;
    return { slice: bytes.subarray(offset, total), rangeResult: { offset, length } };
  }
  const offset = Math.min(total, Math.max(0, Number(range.offset ?? 0)));
  const maxLength = total - offset;
  const length = range.length === undefined
    ? maxLength
    : Math.min(maxLength, Math.max(0, Number(range.length)));
  return { slice: bytes.subarray(offset, offset + length), rangeResult: { offset, length } };
}

function createMemoryR2Bucket() {
  const objects = new Map();
  const makeObject = (key, record, includeBody, range) => {
    const { slice, rangeResult } = includeBody ? sliceR2Bytes(record.bytes, range) : { slice: record.bytes, rangeResult: undefined };
    return {
      key,
      size: record.bytes.byteLength,
      etag: record.etag,
      httpEtag: `"${record.etag}"`,
      uploaded: record.uploaded,
      httpMetadata: record.httpMetadata,
      customMetadata: record.customMetadata,
      ...(rangeResult ? { range: rangeResult } : {}),
      writeHttpMetadata(headers) {
        if (record.httpMetadata?.contentType) headers.set("content-type", record.httpMetadata.contentType);
        if (record.httpMetadata?.contentDisposition) headers.set("content-disposition", record.httpMetadata.contentDisposition);
        if (record.httpMetadata?.cacheControl) headers.set("cache-control", record.httpMetadata.cacheControl);
      },
      ...(includeBody ? {
        get body() {
          return new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(slice));
              controller.close();
            },
          });
        },
        async arrayBuffer() {
          return slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength);
        },
        async text() {
          return new TextDecoder().decode(slice);
        },
        async json() {
          return JSON.parse(new TextDecoder().decode(slice));
        },
        async blob() {
          return new Blob([slice], { type: record.httpMetadata?.contentType || "application/octet-stream" });
        },
      } : {}),
    };
  };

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
    async get(key, options = undefined) {
      const record = objects.get(key);
      return record ? makeObject(key, record, true, options?.range) : null;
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

const MAX_NODE_TIMEOUT_MS = 2_147_483_647;

export function createMemoryDurableObjectStorage({ onAlarm } = {}) {
  const store = new Map();
  let alarmAt = null;
  let alarmTimer = null;
  let disposed = false;
  const cloneEntry = (value) => structuredClone(value);
  const clearTimer = () => {
    if (alarmTimer) {
      clearTimeout(alarmTimer);
      alarmTimer = null;
    }
  };
  const armTimer = (target) => {
    clearTimer();
    if (disposed || typeof onAlarm !== "function") return;
    const remaining = Math.max(0, target - Date.now());
    const step = Math.min(remaining, MAX_NODE_TIMEOUT_MS);
    alarmTimer = setTimeout(() => {
      alarmTimer = null;
      if (disposed || alarmAt !== target) return;
      if (Date.now() < target) {
        armTimer(target);
        return;
      }
      alarmAt = null;
      onAlarm();
    }, step);
    alarmTimer.unref?.();
  };
  const storage = {
    async get(keyOrKeys) {
      if (Array.isArray(keyOrKeys)) {
        const result = new Map();
        for (const key of keyOrKeys) {
          if (store.has(key)) result.set(key, cloneEntry(store.get(key)));
        }
        return result;
      }
      return store.has(keyOrKeys) ? cloneEntry(store.get(keyOrKeys)) : undefined;
    },
    async put(keyOrEntries, value) {
      const entries = typeof keyOrEntries === "string"
        ? [[keyOrEntries, value]]
        : keyOrEntries && typeof keyOrEntries === "object"
          ? Object.entries(keyOrEntries)
          : [];
      for (const [key, entry] of entries) store.set(key, cloneEntry(entry));
    },
    async delete(keyOrKeys) {
      if (Array.isArray(keyOrKeys)) {
        let removed = 0;
        for (const key of keyOrKeys) {
          if (store.delete(key)) removed += 1;
        }
        return removed;
      }
      return store.delete(keyOrKeys);
    },
    async deleteAll() {
      store.clear();
      alarmAt = null;
      clearTimer();
    },
    async list({ prefix, start, startAfter, end, limit, reverse = false } = {}) {
      let keys = [...store.keys()].sort();
      if (prefix !== undefined) keys = keys.filter((key) => key.startsWith(prefix));
      if (start !== undefined) keys = keys.filter((key) => key >= start);
      if (startAfter !== undefined) keys = keys.filter((key) => key > startAfter);
      if (end !== undefined) keys = keys.filter((key) => key < end);
      if (reverse) keys.reverse();
      if (typeof limit === "number") keys = keys.slice(0, limit);
      const result = new Map();
      for (const key of keys) result.set(key, cloneEntry(store.get(key)));
      return result;
    },
    async transaction(fn) {
      return fn(storage);
    },
    async getAlarm() { return alarmAt; },
    async setAlarm(scheduledTime) {
      if (disposed) return;
      const target = scheduledTime instanceof Date ? scheduledTime.getTime() : Number(scheduledTime);
      alarmAt = target;
      armTimer(target);
    },
    async deleteAlarm() {
      alarmAt = null;
      clearTimer();
    },
    _dispose() {
      disposed = true;
      alarmAt = null;
      clearTimer();
    },
  };
  return storage;
}

function createInProcessDurableObjectNamespace(DoClass, getEnv, executionCtx, disposers) {
  return createStubDurableObjectNamespace((key) => {
    const id = { toString: () => key, name: key };
    const acceptedSockets = new Map();
    let autoResponsePair = null;
    let instance = null;
    let disposed = false;
    let blockQueue = Promise.resolve();
    const storage = createMemoryDurableObjectStorage({
      onAlarm() {
        if (disposed || !instance || typeof instance.alarm !== "function") return;
        const run = Promise.resolve()
          .then(() => instance.alarm())
          .catch(() => undefined);
        executionCtx.waitUntil(run);
      },
    });
    const ctx = {
      id,
      storage,
      waitUntil: (promise) => executionCtx.waitUntil(promise),
      blockConcurrencyWhile(fn) {
        const next = blockQueue.then(() => fn());
        blockQueue = next.catch(() => undefined);
        return next;
      },
      setWebSocketAutoResponse(pair) {
        autoResponsePair = pair ?? null;
      },
      getWebSocketAutoResponse() {
        return autoResponsePair;
      },
      acceptWebSocket(socket, tags = []) {
        socket.accept();
        const tagSet = new Set(Array.isArray(tags) ? tags : []);
        acceptedSockets.set(socket, tagSet);
        let socketQueue = Promise.resolve();
        socket._onServerClosed = () => {
          acceptedSockets.delete(socket);
        };
        socket._onMessageFromPeer = (payload) => {
          if (disposed) return;
          if (
            autoResponsePair
            && typeof payload === "string"
            && payload === autoResponsePair.request
          ) {
            socket.send(autoResponsePair.response);
            return;
          }
          socketQueue = socketQueue.then(async () => {
            if (disposed || !instance || typeof instance.webSocketMessage !== "function") return;
            await instance.webSocketMessage(socket, payload);
          }).catch(() => undefined);
          executionCtx.waitUntil(socketQueue);
        };
        socket._onCloseFromPeer = (code, reason, wasClean) => {
          acceptedSockets.delete(socket);
          if (disposed) return;
          socketQueue = socketQueue.then(async () => {
            if (disposed || !instance || typeof instance.webSocketClose !== "function") return;
            await instance.webSocketClose(socket, code, reason, wasClean);
          }).catch(() => undefined);
          executionCtx.waitUntil(socketQueue);
        };
      },
      getWebSockets(tag) {
        if (tag === undefined) return [...acceptedSockets.keys()];
        const matched = [];
        for (const [socket, tags] of acceptedSockets) {
          if (tags.has(tag)) matched.push(socket);
        }
        return matched;
      },
      getTags(socket) {
        return [...(acceptedSockets.get(socket) ?? [])];
      },
    };
    disposers.push(() => {
      disposed = true;
      storage._dispose();
      const openSockets = Array.from(acceptedSockets.keys());
      for (const socket of openSockets) {
        try { socket.close(1001, "In-process worker stopped"); } catch { /* ignore */ }
      }
      acceptedSockets.clear();
    });
    globalThis[ALLOW_IN_PROCESS_DO_SYMBOL] = true;
    try {
      instance = new DoClass(ctx, getEnv());
    } finally {
      globalThis[ALLOW_IN_PROCESS_DO_SYMBOL] = false;
    }
    return new Proxy(instance, {
      get(target, property, receiver) {
        if (property === "fetch") {
          return (input, init) => {
            const request = input instanceof Request
              ? (init ? new Request(input, init) : input)
              : new Request(String(input), init);
            return blockQueue.then(() => target.fetch(request));
          };
        }
        const value = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
}

const NOOP_ANALYTICS_ENGINE = Object.freeze({ writeDataPoint() {} });

/**
 * Look up an active in-process Hub host for a WebSocket URL (`ws://127.0.0.1:<virtualPort>/...`).
 */
export function resolveInProcessWebSocketHost(url) {
  try {
    const parsed = new URL(String(url));
    return inProcessWsHosts().get(parsed.host) ?? null;
  } catch {
    return null;
  }
}

/**
 * In-process Hono + real Durable Objects + in-memory WebSocketPair + real PostgreSQL
 * Hub handle with the same `{ address, port, fetch, stop, postgresUrl }` surface as
 * `startPgHubWorker`, avoiding Wrangler/Workerd child process overhead.
 */
export async function startInProcessPgHubWorker({ vars = {}, database }) {
  installInProcessCloudflareGlobals();
  const testModule = await loadTestModule();
  const testEntrypoint = testModule.default;
  const virtualPort = nextVirtualPort++;
  const virtualHost = `127.0.0.1:${virtualPort}`;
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
  const disposers = [];
  const noopDo = createNoopDurableObjectNamespace();
  let env;
  const getEnv = () => env;
  const realDo = (DoClass) => typeof DoClass === "function"
    ? createInProcessDurableObjectNamespace(DoClass, getEnv, executionCtx, disposers)
    : noopDo;

  env = {
    ATTACHMENT_BUCKET: createMemoryR2Bucket(),
    RELAY_PAYLOAD_BUCKET: createMemoryR2Bucket(),
    DIAGNOSTICS_AE: NOOP_ANALYTICS_ENGINE,
    RELAY_AUTHORITY_OBSERVABILITY_AE: NOOP_ANALYTICS_ENGINE,
    XMATRIX_USAGE_COST_AE: NOOP_ANALYTICS_ENGINE,
    RELAY_REQUEST_ALLOWANCE: createAllowanceNamespace(),
    RELAY_RUNTIME: realDo(testModule.RelayRuntimeLive),
    RELAY_RUNTIME_ROUTE_DIRECTORY: noopDo,
    RELAY_RUNTIME_CHANNEL_FANOUT: noopDo,
    RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: realDo(testModule.RelayPostgresAgentLaunchChannel),
    RELAY_POSTGRES_BACKGROUND_ADMISSION: realDo(testModule.RelayPostgresBackgroundAdmission),
    RELAY_SPACE_DELETION_CLOCK: realDo(testModule.RelaySpaceDeletionClock),
    RELAY_SUMMON_DECISION_CLOCK: realDo(testModule.RelaySummonDecisionClock),
    RELAY_PAGE_SESSION: realDo(testModule.RelayPageSession),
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
    DEVICE_AUTH: realDo(testModule.DeviceAuthBroker),
    GITHUB_SUBSCRIPTION_INDEX: realDo(testModule.GitHubSubscriptionIndex),
    RELAY_X_UPLOAD_EXECUTOR: realDo(testModule.RelayXUploadExecutor),
    ...mergedVars,
  };

  async function dispatchFetch(input, init = undefined) {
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
  }

  async function connectWebSocket(wsUrlString, options = {}) {
    const parsed = new URL(String(wsUrlString));
    const httpUrl = new URL(`${parsed.pathname}${parsed.search}`, "https://xmatrix-hub.test").toString();
    const headers = new Headers({
      upgrade: "websocket",
      connection: "Upgrade",
      "sec-websocket-version": "13",
      "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==",
    });
    if (options.protocols !== undefined) {
      const protoValue = Array.isArray(options.protocols)
        ? options.protocols.join(", ")
        : String(options.protocols);
      if (protoValue) headers.set("sec-websocket-protocol", protoValue);
    }
    const response = await dispatchFetch(httpUrl, { method: "GET", headers });
    if (response.status !== 101 || !response.webSocket) {
      const body = await response.text().catch(() => "");
      throw new Error(`WebSocket upgrade failed (${response.status}): ${body.slice(0, 200)}`);
    }
    const client = response.webSocket;
    const negotiatedProtocol = response.headers.get("sec-websocket-protocol") ?? "";
    client._markOpen(String(wsUrlString), negotiatedProtocol);
    return client;
  }

  inProcessWsHosts().set(virtualHost, { connectWebSocket });

  const worker = {
    address: "127.0.0.1",
    port: virtualPort,
    postgresUrl: database.url,
    fetch: dispatchFetch,
    async stop() {
      inProcessWsHosts().delete(virtualHost);
      for (const dispose of disposers) dispose();
      if (pendingWaitUntil.size > 0) {
        await Promise.allSettled(pendingWaitUntil);
      }
      await database.drop();
    },
  };
  registerWorkerMockUsers(worker, mockUserIds(mergedVars));
  return worker;
}
