import * as rlm from "#mbt/relay_and_lib_models";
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
const LIVENESS_CLOSE_CODE = 4001;

interface ClientSession {
  id: string; userId: string; port: SharedWorkerPortLike; role: SharedClientRole; entry: PoolEntry | null;
  closed: boolean; missedPings: number; hasReceivedHandshake: boolean;
  lastConnectMessage: Record<string, unknown> | null;
  pendingBeforeAuth: Array<{ parsed: Record<string, unknown>; raw: string }>;
}
interface PendingRequestEntry { client: ClientSession; originalRequestId: string; createdAt: number }
interface PoolEntry {
  userId: string; url: string; focusKey: string; socket: SocketTransport; clients: Set<ClientSession>;
  idleTimer: unknown; authState: "none" | "pending" | "authenticated"; authRequestId: string | null;
  cachedConnected: Record<string, unknown> | null; cachedAgentList: Record<string, unknown> | null;
  awaitingAuth: Map<ClientSession, string | undefined>; silentAuthWaiters: Set<ClientSession>;
  pendingRequests: Map<string, PendingRequestEntry>; pingWaiters: Map<ClientSession, string | undefined>;
  pingInFlight: boolean; lastPongAt: number; packets: ReturnType<typeof createHumanFramePackets>; disposed: boolean;
}

function parseJsonObject(data: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(data);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch { return null; }
}

function safePost(port: SharedWorkerPortLike, event: SharedHumanWorkerEvent): boolean {
  try { port.postMessage(event); return true; } catch { return false; }
}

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

  const clearIdleTimer = (entry: PoolEntry) => { if (entry.idleTimer !== null) { clearTimer(entry.idleTimer); entry.idleTimer = null; } };

  function destroyPoolEntry(entry: PoolEntry, closeCode?: number, closeReason?: string): void {
    if (entry.disposed) return;
    entry.disposed = true;
    clearIdleTimer(entry);
    entry.packets.dispose();
    const key = rlm.swPoolKey(entry.userId, entry.url, entry.focusKey);
    if (pool.get(key) === entry) pool.delete(key);
    try { if (closeCode !== undefined && entry.socket.readyState <= 1) entry.socket.close(closeCode, closeReason); }
    catch { /* Socket already closed. */ }
  }

  function maybeScheduleIdleClose(entry: PoolEntry): void {
    if (entry.disposed || entry.clients.size > 0) return;
    if (rlm.swShouldImmediateIdleClose(entry.focusKey, entry.authState, entry.socket.readyState)) { destroyPoolEntry(entry, 1000, "idle"); return; }
    clearIdleTimer(entry);
    entry.idleTimer = setTimer(() => { entry.idleTimer = null; if (entry.clients.size === 0) destroyPoolEntry(entry, 1000, "idle-timeout"); }, idleKeepAliveMs);
  }

  function deliverPacket(client: ClientSession, frames: readonly ParsedSocketFrame[]): void {
    if (!client.closed && !safePost(client.port, { type: "packet", frames: [...frames] })) detachClient(client, false);
  }

  function deliverJsonWithRequestId(client: ClientSession, value: Record<string, unknown>, clientReqId: string | undefined): void {
    deliverPacket(client, [{ kind: "json", value: clientReqId !== undefined ? { ...value, requestId: clientReqId } : { ...value } }]);
  }

  function closeAffectedClients(affected: readonly ClientSession[], code: number, reason: string, wasClean: boolean): void {
    for (const client of affected) {
      client.entry = null;
      if (client.closed) continue;
      client.closed = true;
      clientsById.delete(client.id);
      safePost(client.port, { type: "close", code, reason, wasClean });
    }
  }

  function pickBrowserReadClient(entry: PoolEntry): ClientSession | null {
    const all = Array.from(clientsById.values());
    const idx = rlm.swSelectBrowserReadClient(entry.userId, all.map((c) => c.closed), all.map((c) => c.userId), all.map((c) => c.role), all.map((c) => c.entry === entry), all.map((c) => c.entry !== null));
    return idx >= 0 ? all[idx]! : null;
  }

  function replayCachedHandshake(entry: PoolEntry, client: ClientSession, requestId: string | undefined): void {
    if (!entry.cachedConnected) return;
    client.hasReceivedHandshake = true;
    const frames: ParsedSocketFrame[] = [{ kind: "json", value: { ...entry.cachedConnected, ...(requestId !== undefined ? { requestId } : {}) } }];
    if (entry.cachedAgentList) frames.push({ kind: "json", value: { ...entry.cachedAgentList, ...(requestId !== undefined ? { requestId } : {}) } });
    deliverPacket(client, frames);
  }

  function flushPendingBeforeAuth(client: ClientSession): void {
    const queued = client.pendingBeforeAuth;
    if (queued.length === 0) return;
    client.pendingBeforeAuth = [];
    for (const item of queued) handleClientSend(client, item.raw);
  }

  function sendConnectOnEntry(entry: PoolEntry, client: ClientSession, parsed: Record<string, unknown>, { silent = false } = {}): void {
    const clientRequestId = typeof parsed.requestId === "string" ? parsed.requestId : undefined;
    if (entry.authState === "authenticated" && entry.cachedConnected) {
      if (!silent) replayCachedHandshake(entry, client, clientRequestId);
      flushPendingBeforeAuth(client);
      return;
    }
    if (silent) entry.silentAuthWaiters.add(client);
    else entry.awaitingAuth.set(client, clientRequestId);
    if (entry.authState === "none") {
      entry.authState = "pending";
      entry.authRequestId = `shared-auth:${nextAuthSeq++}`;
      if (entry.socket.readyState === 1) entry.socket.send(JSON.stringify({ ...parsed, requestId: entry.authRequestId }));
    }
  }

  function routeServerFrames(entry: PoolEntry, frames: readonly ParsedSocketFrame[]): void {
    if (entry.disposed) return;
    const broadcastFrames: ParsedSocketFrame[] = [];
    for (const frame of frames) {
      if (frame.kind !== "json" || !frame.value || typeof frame.value !== "object" || Array.isArray(frame.value)) { broadcastFrames.push(frame); continue; }
      const value = frame.value as Record<string, unknown>;
      const reqId = typeof value.requestId === "string" ? value.requestId : undefined;
      const authUserId = typeof (value.user as { id?: unknown } | undefined)?.id === "string" ? (value.user as { id: string }).id : "";
      const route = rlm.swClassifyServerFrame(
        typeof value.type === "string" ? value.type : "",
        reqId !== undefined, reqId ?? "",
        entry.authRequestId !== null, entry.authRequestId ?? "",
        authUserId.length > 0, authUserId, entry.userId,
        Boolean(reqId && entry.pendingRequests.has(reqId)),
      );
      if (route.action === "auth_user_mismatch") { destroyPoolEntry(entry, 4000, "user-mismatch"); continue; }
      if (route.action === "auth_connected") {
        entry.cachedConnected = value;
        entry.authState = "authenticated";
        for (const [c, cid] of entry.awaitingAuth) { c.hasReceivedHandshake = true; deliverJsonWithRequestId(c, value, cid); flushPendingBeforeAuth(c); }
        for (const sc of Array.from(entry.silentAuthWaiters)) { entry.silentAuthWaiters.delete(sc); flushPendingBeforeAuth(sc); }
        continue;
      }
      if (route.action === "auth_agent_list") {
        entry.cachedAgentList = value;
        for (const [c, cid] of entry.awaitingAuth) deliverJsonWithRequestId(c, value, cid);
        entry.awaitingAuth.clear();
        continue;
      }
      if (route.action === "auth_error") {
        const awaiting = Array.from(entry.awaitingAuth.entries());
        const silent = Array.from(entry.silentAuthWaiters);
        entry.awaitingAuth.clear();
        entry.silentAuthWaiters.clear();
        entry.authState = "none";
        entry.authRequestId = null;
        for (const [c, cid] of awaiting) deliverJsonWithRequestId(c, value, cid);
        for (const c of silent) deliverPacket(c, [{ kind: "json", value }]);
        continue;
      }
      if (route.action === "pong") {
        entry.pingInFlight = false;
        entry.lastPongAt = now();
        const waiters = Array.from(entry.pingWaiters.entries());
        entry.pingWaiters.clear();
        for (const [c, cid] of waiters) deliverJsonWithRequestId(c, value, cid);
        continue;
      }
      if (route.action === "mapped_reply" && reqId) {
        const m = entry.pendingRequests.get(reqId);
        if (m && !m.client.closed && m.client.entry === entry) deliverJsonWithRequestId(m.client, value, m.originalRequestId);
        continue;
      }
      if (route.action === "prefixed_reply") {
        const owner = clientsById.get(route.client_id);
        if (owner && !owner.closed && owner.entry === entry) deliverJsonWithRequestId(owner, value, route.original_request_id);
        continue;
      }
      if (route.action === "browser_read") {
        if (route.read_id && seenBrowserReadIds.has(route.read_id)) continue;
        if (route.read_id) seenBrowserReadIds.set(route.read_id, now());
        const target = pickBrowserReadClient(entry);
        if (target) deliverPacket(target, [frame]);
        continue;
      }
      broadcastFrames.push(frame);
    }
    if (broadcastFrames.length > 0) for (const c of Array.from(entry.clients)) deliverPacket(c, broadcastFrames);
  }

  function createPoolEntry(userId: string, url: string, focusKey: string): PoolEntry {
    const socket = openNative(url);
    const entry: PoolEntry = {
      userId, url, focusKey, socket, clients: new Set(), idleTimer: null, authState: "none", authRequestId: null,
      cachedConnected: null, cachedAgentList: null, awaitingAuth: new Map(), silentAuthWaiters: new Set(),
      pendingRequests: new Map(), pingWaiters: new Map(), pingInFlight: false, lastPongAt: 0,
      packets: createHumanFramePackets({ deliver: (frames) => routeServerFrames(entry, frames), setTimer, clearTimer }),
      disposed: false,
    };
    pool.set(rlm.swPoolKey(userId, url, focusKey), entry);
    socket.addEventListener("open", () => {
      if (entry.disposed) return;
      for (const client of Array.from(entry.clients)) {
        if (client.closed) continue;
        if (!client.hasReceivedHandshake && !safePost(client.port, { type: "open" })) { detachClient(client, false); continue; }
        if (client.lastConnectMessage) sendConnectOnEntry(entry, client, client.lastConnectMessage, { silent: client.hasReceivedHandshake });
      }
    });
    socket.addEventListener("message", (event) => { if (!entry.disposed) entry.packets.push(event.data); });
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
      for (const c of Array.from(entry.clients)) if (!c.closed) safePost(c.port, { type: "error" });
    });
    return entry;
  }

  function acquireEntry(userId: string, url: string, focusKey: string): PoolEntry {
    const exact = pool.get(rlm.swPoolKey(userId, url, focusKey));
    if (exact && !exact.disposed && exact.socket.readyState <= 1) { clearIdleTimer(exact); return exact; }
    if (focusKey !== DEFAULT_KEY) {
      const defKey = rlm.swPoolKey(userId, url, DEFAULT_KEY);
      const idleDefault = pool.get(defKey);
      if (idleDefault && !idleDefault.disposed && idleDefault.clients.size === 0 && idleDefault.socket.readyState <= 1) {
        clearIdleTimer(idleDefault);
        pool.delete(defKey);
        idleDefault.focusKey = focusKey;
        pool.set(rlm.swPoolKey(userId, url, focusKey), idleDefault);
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
    for (const [reqId, pending] of Array.from(entry.pendingRequests.entries())) if (pending.client === client) entry.pendingRequests.delete(reqId);
    maybeScheduleIdleClose(entry);
  }

  function detachClient(client: ClientSession, notifyClose: boolean, code = 1000, reason = ""): void {
    if (client.closed) return;
    client.closed = true;
    clientsById.delete(client.id);
    const entry = client.entry;
    detachClientFromEntry(client);
    if (entry && !entry.disposed && rlm.swShouldForceDestroyOnDetach(code, entry.clients.size, entry.authState)) destroyPoolEntry(entry, code, reason);
    if (notifyClose) safePost(client.port, { type: "close", code, reason, wasClean: code === 1000 });
  }

  function clearUserConnections(userId: string): void {
    for (const entry of Array.from(pool.values())) {
      if (entry.userId !== userId) continue;
      const affected = Array.from(entry.clients);
      entry.clients.clear();
      destroyPoolEntry(entry, 1000, "sign-out");
      closeAffectedClients(affected, 1000, "sign-out", true);
    }
  }

  function switchClientFocus(client: ClientSession, nextFocusKey: string): PoolEntry | null {
    const current = client.entry;
    if (!current || current.disposed) return null;
    const targetKey = rlm.swPoolKey(current.userId, current.url, nextFocusKey);
    const plan = rlm.swPlanFocusSwitch(current.focusKey, nextFocusKey, pool.has(targetKey), current.clients.size);
    if (plan === "noop") return current;
    if (plan === "rekey_in_place") {
      pool.delete(rlm.swPoolKey(current.userId, current.url, current.focusKey));
      current.focusKey = nextFocusKey;
      pool.set(targetKey, current);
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
    if (!parsed) { if (entry.socket.readyState === 1) entry.socket.send(raw); return; }
    if (parsed.type === "human_connect") { client.lastConnectMessage = parsed; sendConnectOnEntry(entry, client, parsed, { silent: false }); return; }
    if (parsed.type === "ping") {
      const reqId = typeof parsed.requestId === "string" ? parsed.requestId : undefined;
      const action = rlm.swClassifyPingSend(entry.socket.readyState, entry.pingInFlight, entry.lastPongAt, now());
      if (action === "ignore") return;
      if (action === "coalesced_pong") { deliverJsonWithRequestId(client, { type: "pong" }, reqId); return; }
      entry.pingWaiters.set(client, reqId);
      if (action === "send_ping") { entry.pingInFlight = true; entry.socket.send(HUMAN_HEARTBEAT_PING); }
      return;
    }
    let targetEntry = entry;
    if (parsed.type === "user_focus_channel") {
      const switched = switchClientFocus(client, rlm.swNormalizeFocusKey(typeof parsed.channelId === "string", typeof parsed.channelId === "string" ? parsed.channelId : ""));
      if (!switched) return;
      targetEntry = switched;
    }
    if (targetEntry.authState !== "authenticated") {
      const qPlan = rlm.swPlanPendingQueue(
        client.pendingBeforeAuth.map((i) => (typeof i.parsed.type === "string" ? i.parsed.type : "")),
        client.pendingBeforeAuth.map((i) => (typeof i.parsed.channelId === "string" ? i.parsed.channelId : "")),
        typeof parsed.type === "string" ? parsed.type : "",
        typeof parsed.channelId === "string" ? parsed.channelId : "",
        32,
      );
      if (qPlan.remove_index >= 0) client.pendingBeforeAuth.splice(qPlan.remove_index, 1);
      if (qPlan.should_push) client.pendingBeforeAuth.push({ parsed, raw });
      return;
    }
    if (targetEntry.socket.readyState !== 1) return;
    if (typeof parsed.requestId === "string" && parsed.requestId.length > 0) {
      const prefixed = `${client.id}:${parsed.requestId}`;
      targetEntry.pendingRequests.set(prefixed, { client, originalRequestId: parsed.requestId, createdAt: now() });
      targetEntry.socket.send(JSON.stringify({ ...parsed, requestId: prefixed }));
      return;
    }
    targetEntry.socket.send(raw);
  }

  const livenessTimer = setIntervalFn(() => {
    const currentNow = now();
    const clients = Array.from(clientsById.values());
    const actions = rlm.swPlanLivenessClients(clients.map((c) => c.closed), clients.map((c) => c.missedPings));
    for (let i = 0; i < clients.length; i += 1) {
      const client = clients[i]!;
      if (actions[i] === "evict") detachClient(client, true, LIVENESS_CLOSE_CODE, "port-liveness-timeout");
      else if (actions[i] === "ping") { client.missedPings += 1; if (!safePost(client.port, { type: "port-ping" })) detachClient(client, false); }
    }
    for (const entry of pool.values()) {
      const entries = Array.from(entry.pendingRequests.entries());
      for (const idx of rlm.swFindExpiredTimestamps(entries.map(([, p]) => p.createdAt), currentNow, requestTtlMs)) entry.pendingRequests.delete(entries[idx]![0]);
    }
    const reads = Array.from(seenBrowserReadIds.entries());
    for (const idx of rlm.swFindExpiredTimestamps(reads.map(([, ts]) => ts), currentNow, BROWSER_READ_DEDUP_TTL_MS)) seenBrowserReadIds.delete(reads[idx]![0]);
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
          case "port-pong": if (client) client.missedPings = 0; return;
          case "clear-user": if (typeof data.userId === "string" && data.userId) clearUserConnections(data.userId); return;
          case "connect": {
            if (client) return;
            const userId = typeof data.userId === "string" ? data.userId.trim() : "";
            if (!userId) { safePost(port, { type: "failed" }); return; }
            client = { id: `c${nextClientSeq++}`, userId, port, role: data.clientRole ?? "app", entry: null, closed: false, missedPings: 0, hasReceivedHandshake: false, lastConnectMessage: null, pendingBeforeAuth: [] };
            clientsById.set(client.id, client);
            attachClient(client, data.url, rlm.swNormalizeFocusKey(typeof data.focusKey === "string", data.focusKey ?? ""), true);
            return;
          }
          case "send": if (client && !client.closed) handleClientSend(client, data.data); return;
          case "close": if (client) detachClient(client, true, data.code, data.reason); return;
          case "dispose": if (client) detachClient(client, false); return;
        }
      } catch { if (client) detachClient(client, false); safePost(port, { type: "failed" }); }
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
