import { HUMAN_HEARTBEAT_PING } from "@xmatrix/protocol";
import { createHumanFramePackets, type HumanWorkerEvent } from "./human-frame-packets";
import type { ParsedSocketFrame, SocketTransport } from "./reconnecting-socket";

export type SharedClientRole = "panel" | "inline" | "app";

export type SharedHumanWorkerCommand =
  | { type: "connect"; url: string; userId: string; focusKey?: string | null; clientRole?: SharedClientRole }
  | { type: "send"; data: string }
  | { type: "close"; code?: number; reason?: string }
  | { type: "dispose" }
  | { type: "clear-user"; userId: string }
  | { type: "port-pong" };

export type SharedHumanWorkerEvent = HumanWorkerEvent | { type: "port-ping" };

export interface SharedWorkerPortLike {
  postMessage(message: SharedHumanWorkerEvent): void;
  addEventListener(type: "message", listener: (event: MessageEvent<SharedHumanWorkerCommand>) => void): void;
  start?(): void;
  close?(): void;
}

export interface SharedHumanWorkerScope {
  addEventListener(type: "connect", listener: (event: MessageEvent & { ports?: readonly SharedWorkerPortLike[] }) => void): void;
}

export interface InstallHumanSharedSocketWorkerOptions {
  open?: (url: string) => SocketTransport;
  idleKeepAliveMs?: number;
  portLivenessIntervalMs?: number;
  requestTtlMs?: number;
  now?: () => number;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  setIntervalFn?: (callback: () => void, ms: number) => unknown;
  clearIntervalFn?: (timer: unknown) => void;
}

const DEFAULT_KEY = "__default__";
const DEFAULT_IDLE_KEEPALIVE_MS = 30_000;
const DEFAULT_PORT_LIVENESS_MS = 15_000;
const DEFAULT_REQUEST_TTL_MS = 60_000;
const BROWSER_READ_DEDUP_TTL_MS = 60_000;
const PONG_COALESCE_MS = 2_000;
const LIVENESS_CLOSE_CODE = 4001;

interface ClientSession {
  id: string;
  userId: string;
  port: SharedWorkerPortLike;
  role: SharedClientRole;
  entry: PoolEntry | null;
  closed: boolean;
  missedPings: number;
  hasReceivedHandshake: boolean;
  lastConnectMessage: Record<string, unknown> | null;
  pendingBeforeAuth: Array<{ parsed: Record<string, unknown>; raw: string }>;
}

interface PendingRequestEntry {
  client: ClientSession;
  originalRequestId: string;
  createdAt: number;
}

interface PoolEntry {
  userId: string;
  url: string;
  focusKey: string;
  socket: SocketTransport;
  clients: Set<ClientSession>;
  idleTimer: unknown;
  authState: "none" | "pending" | "authenticated";
  authRequestId: string | null;
  cachedConnected: Record<string, unknown> | null;
  cachedAgentList: Record<string, unknown> | null;
  awaitingAuth: Map<ClientSession, string | undefined>;
  silentAuthWaiters: Set<ClientSession>;
  pendingRequests: Map<string, PendingRequestEntry>;
  pingWaiters: Map<ClientSession, string | undefined>;
  pingInFlight: boolean;
  lastPongAt: number;
  packets: ReturnType<typeof createHumanFramePackets>;
  disposed: boolean;
}

const poolKey = (userId: string, url: string, focusKey: string) => `${userId}\0${url}\0${focusKey}`;
const normalizeFocusKey = (focusKey: string | null | undefined) =>
  typeof focusKey === "string" && focusKey.trim() ? focusKey.trim() : DEFAULT_KEY;

function parseJsonObject(data: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(data);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parseClientPrefix(prefixedId: string): { clientId: string; originalRequestId: string } | null {
  const sep = prefixedId.indexOf(":");
  if (sep <= 1 || prefixedId[0] !== "c") return null;
  const clientId = prefixedId.slice(0, sep);
  return /^c\d+$/u.test(clientId) ? { clientId, originalRequestId: prefixedId.slice(sep + 1) } : null;
}

function safePost(port: SharedWorkerPortLike, event: SharedHumanWorkerEvent): boolean {
  try {
    port.postMessage(event);
    return true;
  } catch {
    return false;
  }
}

function pruneMapByAge<K, V>(
  map: Map<K, V>,
  cutoff: number,
  getAt: (value: V) => number,
): void {
  for (const [key, value] of Array.from(map.entries())) {
    if (getAt(value) <= cutoff) map.delete(key);
  }
}

/**
 * SharedWorker hub connection pool for the Chrome extension:
 * partitioned by `(userId, url, focusedChannelId)`, clears immediately on sign-out,
 * keeps idle focused sockets hot for 30s, replays cached handshakes, routes prefixed
 * `requestId` replies, deduplicates `browser_read_requested`, and sweeps dead ports.
 */
export function installHumanSharedSocketWorker(
  scope: SharedHumanWorkerScope,
  options: InstallHumanSharedSocketWorkerOptions = {},
): { poolSize(): number; dispose(): void } {
  const openNative = options.open ?? ((url: string) => new WebSocket(url));
  const idleKeepAliveMs = options.idleKeepAliveMs ?? DEFAULT_IDLE_KEEPALIVE_MS;
  const portLivenessIntervalMs = options.portLivenessIntervalMs ?? DEFAULT_PORT_LIVENESS_MS;
  const requestTtlMs = options.requestTtlMs ?? DEFAULT_REQUEST_TTL_MS;
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((cb, ms) => setTimeout(cb, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const setIntervalFn = options.setIntervalFn ?? ((cb, ms) => setInterval(cb, ms));
  const clearIntervalFn = options.clearIntervalFn ?? ((timer) => clearInterval(timer as ReturnType<typeof setInterval>));

  const pool = new Map<string, PoolEntry>();
  const clientsById = new Map<string, ClientSession>();
  const seenBrowserReadIds = new Map<string, number>();
  let nextClientSeq = 1;
  let nextAuthSeq = 1;

  function clearIdleTimer(entry: PoolEntry): void {
    if (entry.idleTimer !== null) {
      clearTimer(entry.idleTimer);
      entry.idleTimer = null;
    }
  }

  function rekeyPoolEntry(entry: PoolEntry, nextFocusKey: string): void {
    pool.delete(poolKey(entry.userId, entry.url, entry.focusKey));
    entry.focusKey = nextFocusKey;
    pool.set(poolKey(entry.userId, entry.url, nextFocusKey), entry);
  }

  function destroyPoolEntry(entry: PoolEntry, closeCode?: number, closeReason?: string): void {
    if (entry.disposed) return;
    entry.disposed = true;
    clearIdleTimer(entry);
    entry.packets.dispose();
    const key = poolKey(entry.userId, entry.url, entry.focusKey);
    if (pool.get(key) === entry) pool.delete(key);
    try {
      if (closeCode !== undefined && entry.socket.readyState <= 1) {
        entry.socket.close(closeCode, closeReason);
      }
    } catch {}
  }

  function maybeScheduleIdleClose(entry: PoolEntry): void {
    if (entry.disposed || entry.clients.size > 0) return;
    if (entry.focusKey === DEFAULT_KEY || entry.authState !== "authenticated" || entry.socket.readyState !== 1) {
      destroyPoolEntry(entry, 1000, "idle");
      return;
    }
    clearIdleTimer(entry);
    entry.idleTimer = setTimer(() => {
      entry.idleTimer = null;
      if (entry.clients.size === 0) destroyPoolEntry(entry, 1000, "idle-timeout");
    }, idleKeepAliveMs);
  }

  function deliverPacket(client: ClientSession, frames: readonly ParsedSocketFrame[]): void {
    if (!client.closed && !safePost(client.port, { type: "packet", frames: [...frames] })) {
      detachClient(client, false);
    }
  }

  function deliverJsonWithRequestId(
    client: ClientSession,
    value: Record<string, unknown>,
    clientReqId: string | undefined,
  ): void {
    deliverPacket(client, [{
      kind: "json",
      value: clientReqId !== undefined ? { ...value, requestId: clientReqId } : { ...value },
    }]);
  }

  function closeAffectedClients(
    affected: readonly ClientSession[],
    code: number,
    reason: string,
    wasClean: boolean,
  ): void {
    for (const client of affected) {
      client.entry = null;
      if (client.closed) continue;
      client.closed = true;
      clientsById.delete(client.id);
      safePost(client.port, { type: "close", code, reason, wasClean });
    }
  }

  function pickBrowserReadClient(entry: PoolEntry): ClientSession | null {
    const pools: ReadonlyArray<Iterable<ClientSession>> = [entry.clients, clientsById.values()];
    for (const candidates of pools) {
      for (const preferPanel of [true, false]) {
        for (const client of candidates) {
          if (client.closed || client.userId !== entry.userId || !client.entry) continue;
          if (!preferPanel || client.role === "panel") return client;
        }
      }
    }
    return null;
  }

  function flushPendingBeforeAuth(client: ClientSession): void {
    if (client.pendingBeforeAuth.length === 0) return;
    const queued = client.pendingBeforeAuth;
    client.pendingBeforeAuth = [];
    for (const item of queued) handleClientSend(client, item.raw);
  }

  function sendConnectOnEntry(
    entry: PoolEntry,
    client: ClientSession,
    parsed: Record<string, unknown>,
    { silent = false } = {},
  ): void {
    const clientRequestId = typeof parsed.requestId === "string" ? parsed.requestId : undefined;
    if (entry.authState === "authenticated" && entry.cachedConnected) {
      if (!silent) {
        client.hasReceivedHandshake = true;
        const frames: ParsedSocketFrame[] = [
          {
            kind: "json",
            value: {
              ...entry.cachedConnected,
              ...(clientRequestId !== undefined ? { requestId: clientRequestId } : {}),
            },
          },
        ];
        if (entry.cachedAgentList) {
          frames.push({
            kind: "json",
            value: {
              ...entry.cachedAgentList,
              ...(clientRequestId !== undefined ? { requestId: clientRequestId } : {}),
            },
          });
        }
        deliverPacket(client, frames);
      }
      flushPendingBeforeAuth(client);
      return;
    }
    if (silent) entry.silentAuthWaiters.add(client);
    else entry.awaitingAuth.set(client, clientRequestId);
    if (entry.authState === "none") {
      entry.authState = "pending";
      entry.authRequestId = `shared-auth:${nextAuthSeq++}`;
      if (entry.socket.readyState === 1) {
        entry.socket.send(JSON.stringify({ ...parsed, requestId: entry.authRequestId }));
      }
    }
  }

  function routeServerFrames(entry: PoolEntry, frames: readonly ParsedSocketFrame[]): void {
    if (entry.disposed) return;
    const broadcastFrames: ParsedSocketFrame[] = [];

    for (const frame of frames) {
      if (frame.kind !== "json" || !frame.value || typeof frame.value !== "object" || Array.isArray(frame.value)) {
        broadcastFrames.push(frame);
        continue;
      }
      const value = frame.value as Record<string, unknown>;
      const type = typeof value.type === "string" ? value.type : "";
      const reqId = typeof value.requestId === "string" ? value.requestId : undefined;

      if (entry.authRequestId && reqId === entry.authRequestId) {
        if (type === "human_connected") {
          const authUser = value.user as { id?: unknown } | undefined;
          if (typeof authUser?.id === "string" && authUser.id && authUser.id !== entry.userId) {
            destroyPoolEntry(entry, 4000, "user-mismatch");
            continue;
          }
          entry.cachedConnected = value;
          entry.authState = "authenticated";
          for (const [client, clientReqId] of entry.awaitingAuth) {
            client.hasReceivedHandshake = true;
            deliverJsonWithRequestId(client, value, clientReqId);
            flushPendingBeforeAuth(client);
          }
          for (const silentClient of Array.from(entry.silentAuthWaiters)) {
            entry.silentAuthWaiters.delete(silentClient);
            flushPendingBeforeAuth(silentClient);
          }
          continue;
        }
        if (type === "agent_list") {
          entry.cachedAgentList = value;
          for (const [client, clientReqId] of entry.awaitingAuth) {
            deliverJsonWithRequestId(client, value, clientReqId);
          }
          entry.awaitingAuth.clear();
          continue;
        }
        if (type === "error") {
          const awaiting = Array.from(entry.awaitingAuth.entries());
          const silent = Array.from(entry.silentAuthWaiters);
          entry.awaitingAuth.clear();
          entry.silentAuthWaiters.clear();
          entry.authState = "none";
          entry.authRequestId = null;
          for (const [client, clientReqId] of awaiting) deliverJsonWithRequestId(client, value, clientReqId);
          for (const client of silent) deliverPacket(client, [{ kind: "json", value }]);
          continue;
        }
      }

      if (type === "pong") {
        entry.pingInFlight = false;
        entry.lastPongAt = now();
        const waiters = Array.from(entry.pingWaiters.entries());
        entry.pingWaiters.clear();
        for (const [client, clientReqId] of waiters) deliverJsonWithRequestId(client, value, clientReqId);
        continue;
      }

      if (reqId) {
        const mapped = entry.pendingRequests.get(reqId);
        const parsedPrefix = mapped ? null : parseClientPrefix(reqId);
        const owner = mapped ? mapped.client : parsedPrefix ? clientsById.get(parsedPrefix.clientId) : undefined;
        const originalRequestId = mapped ? mapped.originalRequestId : parsedPrefix?.originalRequestId;
        if (mapped || parsedPrefix) {
          if (owner && !owner.closed && owner.entry === entry && originalRequestId !== undefined) {
            deliverJsonWithRequestId(owner, value, originalRequestId);
          }
          continue;
        }
      }

      if (type === "browser_read_requested") {
        const readId = reqId ?? "";
        if (readId && seenBrowserReadIds.has(readId)) continue;
        if (readId) seenBrowserReadIds.set(readId, now());
        const target = pickBrowserReadClient(entry);
        if (target) deliverPacket(target, [frame]);
        continue;
      }

      broadcastFrames.push(frame);
    }

    if (broadcastFrames.length > 0) {
      for (const client of Array.from(entry.clients)) deliverPacket(client, broadcastFrames);
    }
  }

  function createPoolEntry(userId: string, url: string, focusKey: string): PoolEntry {
    const socket = openNative(url);
    const entry: PoolEntry = {
      userId,
      url,
      focusKey,
      socket,
      clients: new Set(),
      idleTimer: null,
      authState: "none",
      authRequestId: null,
      cachedConnected: null,
      cachedAgentList: null,
      awaitingAuth: new Map(),
      silentAuthWaiters: new Set(),
      pendingRequests: new Map(),
      pingWaiters: new Map(),
      pingInFlight: false,
      lastPongAt: 0,
      packets: createHumanFramePackets({
        deliver: (frames) => routeServerFrames(entry, frames),
        setTimer,
        clearTimer,
      }),
      disposed: false,
    };
    pool.set(poolKey(userId, url, focusKey), entry);

    socket.addEventListener("open", () => {
      if (entry.disposed) return;
      for (const client of Array.from(entry.clients)) {
        if (client.closed) continue;
        if (!client.hasReceivedHandshake && !safePost(client.port, { type: "open" })) {
          detachClient(client, false);
          continue;
        }
        if (client.lastConnectMessage) {
          sendConnectOnEntry(entry, client, client.lastConnectMessage, { silent: client.hasReceivedHandshake });
        }
      }
    });
    socket.addEventListener("message", (event) => {
      if (!entry.disposed) entry.packets.push(event.data);
    });
    socket.addEventListener("close", (event) => {
      if (entry.disposed) return;
      entry.packets.flush();
      const affected = Array.from(entry.clients);
      entry.clients.clear();
      destroyPoolEntry(entry);
      closeAffectedClients(affected, event.code, event.reason, event.wasClean);
    });
    socket.addEventListener("error", () => {
      if (entry.disposed) return;
      entry.packets.flush();
      for (const client of Array.from(entry.clients)) {
        if (!client.closed) safePost(client.port, { type: "error" });
      }
    });
    return entry;
  }

  function acquireEntry(userId: string, url: string, focusKey: string): PoolEntry {
    const exact = pool.get(poolKey(userId, url, focusKey));
    if (exact && !exact.disposed && exact.socket.readyState <= 1) {
      clearIdleTimer(exact);
      return exact;
    }
    if (focusKey !== DEFAULT_KEY) {
      const idleDefault = pool.get(poolKey(userId, url, DEFAULT_KEY));
      if (idleDefault && !idleDefault.disposed && idleDefault.clients.size === 0 && idleDefault.socket.readyState <= 1) {
        clearIdleTimer(idleDefault);
        rekeyPoolEntry(idleDefault, focusKey);
        return idleDefault;
      }
    }
    return createPoolEntry(userId, url, focusKey);
  }

  function attachClient(client: ClientSession, url: string, focusKey: string, emitOpen: boolean): PoolEntry {
    const entry = acquireEntry(client.userId, url, focusKey);
    clearIdleTimer(entry);
    entry.clients.add(client);
    client.entry = entry;
    if (emitOpen && entry.socket.readyState === 1) safePost(client.port, { type: "open" });
    return entry;
  }

  function detachClientFromEntry(client: ClientSession): void {
    const entry = client.entry;
    if (!entry) return;
    client.entry = null;
    entry.clients.delete(client);
    entry.awaitingAuth.delete(client);
    entry.silentAuthWaiters.delete(client);
    entry.pingWaiters.delete(client);
    for (const [reqId, pending] of Array.from(entry.pendingRequests.entries())) {
      if (pending.client === client) entry.pendingRequests.delete(reqId);
    }
    maybeScheduleIdleClose(entry);
  }

  function detachClient(client: ClientSession, notifyClose: boolean, code = 1000, reason = ""): void {
    if (client.closed) return;
    client.closed = true;
    clientsById.delete(client.id);
    const entry = client.entry;
    detachClientFromEntry(client);
    if (entry && !entry.disposed && code === 4000 && (entry.clients.size === 0 || entry.authState !== "authenticated")) {
      destroyPoolEntry(entry, code, reason);
    }
    if (notifyClose) safePost(client.port, { type: "close", code, reason, wasClean: code === 1000 });
  }

  function switchClientFocus(client: ClientSession, nextFocusKey: string): PoolEntry | null {
    const current = client.entry;
    if (!current || current.disposed) return null;
    if (current.focusKey === nextFocusKey) return current;
    if (!pool.has(poolKey(current.userId, current.url, nextFocusKey)) && current.clients.size === 1) {
      rekeyPoolEntry(current, nextFocusKey);
      return current;
    }
    const url = current.url;
    detachClientFromEntry(client);
    const nextEntry = attachClient(client, url, nextFocusKey, false);
    if (client.lastConnectMessage && nextEntry.socket.readyState === 1 && nextEntry.authState !== "authenticated") {
      sendConnectOnEntry(nextEntry, client, client.lastConnectMessage, { silent: client.hasReceivedHandshake });
    }
    return nextEntry;
  }

  function handleClientSend(client: ClientSession, raw: string): void {
    const entry = client.entry;
    if (!entry || entry.disposed) return;
    const parsed = parseJsonObject(raw);
    if (!parsed) {
      if (entry.socket.readyState === 1) entry.socket.send(raw);
      return;
    }
    if (parsed.type === "human_connect") {
      client.lastConnectMessage = parsed;
      sendConnectOnEntry(entry, client, parsed, { silent: false });
      return;
    }
    if (parsed.type === "ping") {
      const reqId = typeof parsed.requestId === "string" ? parsed.requestId : undefined;
      if (entry.socket.readyState !== 1) return;
      if (!entry.pingInFlight && entry.lastPongAt > 0 && now() - entry.lastPongAt < PONG_COALESCE_MS) {
        deliverJsonWithRequestId(client, { type: "pong" }, reqId);
        return;
      }
      entry.pingWaiters.set(client, reqId);
      if (!entry.pingInFlight) {
        entry.pingInFlight = true;
        entry.socket.send(HUMAN_HEARTBEAT_PING);
      }
      return;
    }

    let targetEntry = entry;
    if (parsed.type === "user_focus_channel") {
      const switched = switchClientFocus(
        client,
        normalizeFocusKey(typeof parsed.channelId === "string" ? parsed.channelId : null),
      );
      if (!switched) return;
      targetEntry = switched;
    }

    if (targetEntry.authState !== "authenticated") {
      if (parsed.type === "user_watch_channel_live" && typeof parsed.channelId === "string") {
        const idx = client.pendingBeforeAuth.findIndex(
          (item) => item.parsed.type === "user_watch_channel_live" && item.parsed.channelId === parsed.channelId,
        );
        if (idx >= 0) client.pendingBeforeAuth.splice(idx, 1);
      }
      if (client.pendingBeforeAuth.length < 32) client.pendingBeforeAuth.push({ parsed, raw });
      return;
    }

    if (targetEntry.socket.readyState !== 1) return;
    if (typeof parsed.requestId === "string" && parsed.requestId.length > 0) {
      const prefixed = `${client.id}:${parsed.requestId}`;
      targetEntry.pendingRequests.set(prefixed, {
        client,
        originalRequestId: parsed.requestId,
        createdAt: now(),
      });
      targetEntry.socket.send(JSON.stringify({ ...parsed, requestId: prefixed }));
      return;
    }
    targetEntry.socket.send(raw);
  }

  const livenessTimer = setIntervalFn(() => {
    const currentNow = now();
    for (const client of Array.from(clientsById.values())) {
      if (client.closed) continue;
      if (client.missedPings >= 2) {
        detachClient(client, true, LIVENESS_CLOSE_CODE, "port-liveness-timeout");
        continue;
      }
      client.missedPings += 1;
      if (!safePost(client.port, { type: "port-ping" })) detachClient(client, false);
    }
    for (const entry of pool.values()) {
      pruneMapByAge(entry.pendingRequests, currentNow - requestTtlMs, (p) => p.createdAt);
    }
    pruneMapByAge(seenBrowserReadIds, currentNow - BROWSER_READ_DEDUP_TTL_MS, (ts) => ts);
  }, portLivenessIntervalMs);

  scope.addEventListener("connect", (event) => {
    const port = event.ports?.[0];
    if (!port) return;
    port.start?.();
    let client: ClientSession | null = null;

    port.addEventListener("message", ({ data }) => {
      if (!data || typeof data !== "object") return;
      try {
        switch (data.type) {
          case "port-pong":
            if (client) client.missedPings = 0;
            return;
          case "clear-user":
            if (typeof data.userId === "string" && data.userId) {
              for (const entry of Array.from(pool.values())) {
                if (entry.userId !== data.userId) continue;
                const affected = Array.from(entry.clients);
                entry.clients.clear();
                destroyPoolEntry(entry, 1000, "sign-out");
                closeAffectedClients(affected, 1000, "sign-out", true);
              }
            }
            return;
          case "connect": {
            if (client) return;
            const userId = typeof data.userId === "string" ? data.userId.trim() : "";
            if (!userId) {
              safePost(port, { type: "failed" });
              return;
            }
            client = {
              id: `c${nextClientSeq++}`,
              userId,
              port,
              role: data.clientRole ?? "app",
              entry: null,
              closed: false,
              missedPings: 0,
              hasReceivedHandshake: false,
              lastConnectMessage: null,
              pendingBeforeAuth: [],
            };
            clientsById.set(client.id, client);
            attachClient(client, data.url, normalizeFocusKey(data.focusKey), true);
            return;
          }
          case "send":
            if (client && !client.closed) handleClientSend(client, data.data);
            return;
          case "close":
            if (client) detachClient(client, true, data.code, data.reason);
            return;
          case "dispose":
            if (client) detachClient(client, false);
            return;
        }
      } catch {
        if (client) detachClient(client, false);
        safePost(port, { type: "failed" });
      }
    });
    safePost(port, { type: "ready" });
  });

  return {
    poolSize: () => pool.size,
    dispose() {
      clearIntervalFn(livenessTimer);
      for (const entry of Array.from(pool.values())) destroyPoolEntry(entry, 1000, "worker-dispose");
      clientsById.clear();
      seenBrowserReadIds.clear();
    },
  };
}
