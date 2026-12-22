/**
 * Shared Durable Object storage chunking, batched KV operations, length-prefixed
 * binary framing, bounded TTL ticket Map helpers, WebSocket upgrade/dispatch,
 * and alarm scheduling shared by `RelayPageSession`, `ChannelBlockDoHost`, and
 * `ChannelDocumentDoHost`.
 */

export const DO_STORAGE_BATCH_LIMIT = 128;

export interface ChunkedSlotRef {
  count: number;
  gen?: string;
}

function chunkKeyPrefix(prefix: string, gen?: string): string {
  return gen ? `${prefix}${gen}:` : prefix;
}

export async function putStorageBatch<T>(
  storage: DurableObjectStorage,
  entries: readonly (readonly [string, T])[],
): Promise<void> {
  for (let i = 0; i < entries.length; i += DO_STORAGE_BATCH_LIMIT) {
    const batch: Record<string, T> = {};
    for (const [key, value] of entries.slice(i, i + DO_STORAGE_BATCH_LIMIT)) {
      batch[key] = value;
    }
    await storage.put(batch);
  }
}

export async function getStorageBatch<T>(
  storage: DurableObjectStorage,
  keys: readonly string[],
): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  for (let i = 0; i < keys.length; i += DO_STORAGE_BATCH_LIMIT) {
    const loaded = await storage.get<T>(keys.slice(i, i + DO_STORAGE_BATCH_LIMIT));
    for (const [key, value] of loaded) out.set(key, value);
  }
  return out;
}

export async function deleteStorageBatch(
  storage: DurableObjectStorage,
  keys: readonly string[],
): Promise<void> {
  for (let i = 0; i < keys.length; i += DO_STORAGE_BATCH_LIMIT) {
    await storage.delete(keys.slice(i, i + DO_STORAGE_BATCH_LIMIT));
  }
}

export async function writeByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  chunks: readonly Uint8Array[],
  gen?: string,
): Promise<void> {
  const keyPrefix = chunkKeyPrefix(prefix, gen);
  await putStorageBatch(
    storage,
    chunks.map((chunk, idx) => [`${keyPrefix}${idx}`, chunk] as const),
  );
}

export async function deleteByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  previousCount: number,
  previousGen?: string,
  fromIndex = 0,
): Promise<void> {
  if (previousCount <= fromIndex) return;
  const keyPrefix = chunkKeyPrefix(prefix, previousGen);
  const keys: string[] = [];
  for (let i = fromIndex; i < previousCount; i++) keys.push(`${keyPrefix}${i}`);
  await deleteStorageBatch(storage, keys);
}

export async function cleanupSupersededByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  prev: ChunkedSlotRef,
  nextCount: number,
  nextGen?: string,
): Promise<ChunkedSlotRef> {
  const fromIndex = nextGen && nextGen !== prev.gen ? 0 : nextCount;
  await deleteByteChunks(storage, prefix, prev.count, prev.gen, fromIndex);
  return { count: nextCount, gen: nextGen };
}

export async function loadByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  count: number,
  gen?: string,
): Promise<Uint8Array[] | null> {
  if (!Number.isInteger(count) || count <= 0) return null;
  const keyPrefix = chunkKeyPrefix(prefix, gen);
  const keys = Array.from({ length: count }, (_, idx) => `${keyPrefix}${idx}`);
  const loaded = await getStorageBatch<Uint8Array>(storage, keys);
  const out: Uint8Array[] = [];
  for (const key of keys) {
    const chunk = loaded.get(key);
    if (!(chunk instanceof Uint8Array)) return null;
    out.push(chunk);
  }
  return out;
}

export function encodeLengthPrefixedBytes(headText: string, tailBytes: Uint8Array): Uint8Array {
  const headBytes = new TextEncoder().encode(headText);
  const out = new Uint8Array(4 + headBytes.byteLength + tailBytes.byteLength);
  new DataView(out.buffer).setUint32(0, headBytes.byteLength, false);
  out.set(headBytes, 4);
  out.set(tailBytes, 4 + headBytes.byteLength);
  return out;
}

export function decodeLengthPrefixedBytes(bytes: Uint8Array): { headText: string; tailBytes: Uint8Array } | null {
  if (bytes.byteLength < 4) return null;
  const headLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  if (4 + headLen > bytes.byteLength) return null;
  return {
    headText: new TextDecoder().decode(bytes.subarray(4, 4 + headLen)),
    tailBytes: bytes.slice(4 + headLen),
  };
}

export function issueDoTicket<T extends { readonly expiresAt: number }>(
  tickets: Map<string, T>,
  key: string,
  ticket: Omit<T, "expiresAt">,
  ttlMs: number,
  maxPending: number,
  now = Date.now(),
): boolean {
  for (const [entryKey, entry] of tickets) {
    if (entry.expiresAt < now) tickets.delete(entryKey);
  }
  if (tickets.size >= maxPending) return false;
  tickets.set(key, { ...ticket, expiresAt: now + ttlMs } as T);
  return true;
}

export function consumeDoTicket<T extends { readonly expiresAt: number }>(
  tickets: Map<string, T>,
  key: string,
  now = Date.now(),
): T | null {
  const ticket = tickets.get(key);
  tickets.delete(key);
  return ticket && ticket.expiresAt >= now ? ticket : null;
}

export function validateDoTicketUpgrade<T extends { readonly expiresAt: number }>(
  request: Request,
  ctx: DurableObjectState,
  tickets: Map<string, T>,
  options: {
    readonly header: string;
    readonly invalidMessage: string;
    readonly maxConnections?: number;
    readonly fullMessage?: string;
  },
): { readonly ok: true; readonly ticket: T } | { readonly ok: false; readonly response: Response } {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return { ok: false, response: new Response("Expected WebSocket", { status: 426 }) };
  }
  const ticket = consumeDoTicket(tickets, request.headers.get(options.header) ?? "");
  if (!ticket) {
    return { ok: false, response: new Response(options.invalidMessage, { status: 401 }) };
  }
  if (options.maxConnections !== undefined && ctx.getWebSockets().length >= options.maxConnections) {
    return { ok: false, response: new Response(options.fullMessage ?? "Session is full", { status: 503 }) };
  }
  return { ok: true, ticket };
}

export function forEachAttachedSocket<T>(
  ctx: DurableObjectState,
  guard: (att: unknown) => att is T,
  fn: (socket: WebSocket, att: T) => void,
): void {
  for (const socket of ctx.getWebSockets()) {
    const att = socket.deserializeAttachment();
    if (!guard(att)) continue;
    try {
      fn(socket, att);
    } catch {
      /* socket already closed */
    }
  }
}

export function createDoSocketPorts<T extends { readonly connectionId: string }>(
  ctx: DurableObjectState,
  guard: (att: unknown) => att is T,
  options?: {
    readonly isEligible?: (att: T) => boolean;
    readonly canBroadcastTo?: (att: T) => boolean;
  },
) {
  const dispatch = (match: (att: T) => boolean, action: (socket: WebSocket) => void) => {
    forEachAttachedSocket(ctx, guard, (socket, att) => {
      if ((!options?.isEligible || options.isEligible(att)) && match(att)) action(socket);
    });
  };
  return {
    send: (connectionId: string, data: Uint8Array) =>
      dispatch((att) => att.connectionId === connectionId, (ws) => ws.send(data)),
    broadcast: (data: Uint8Array, exceptConnectionId?: string) =>
      dispatch(
        (att) => att.connectionId !== exceptConnectionId && (!options?.canBroadcastTo || options.canBroadcastTo(att)),
        (ws) => ws.send(data),
      ),
    close: (connectionId: string, code: number, reason: string) =>
      dispatch((att) => att.connectionId === connectionId, (ws) => ws.close(code, reason)),
  };
}

export async function upgradeDoWebSocket(
  request: Request,
  ctx: DurableObjectState,
  attachment: unknown,
  onAccepted?: (server: WebSocket) => Promise<void> | void,
): Promise<Response> {
  const pair = new WebSocketPair();
  const [client, server] = [pair[0], pair[1]];
  server.serializeAttachment(attachment);
  ctx.acceptWebSocket(server);
  if (onAccepted) await onAccepted(server);
  const protocol = request.headers.get("sec-websocket-protocol")?.split(",")[0]?.trim();
  return new Response(null, {
    status: 101,
    webSocket: client,
    ...(protocol ? { headers: { "sec-websocket-protocol": protocol } } : {}),
  });
}

export async function scheduleDoAlarm(
  storage: DurableObjectStorage,
  delayMs: number,
  mode: "earliest" | "reset" | "if_absent" = "earliest",
): Promise<void> {
  const at = Date.now() + delayMs;
  if (mode === "reset") {
    await storage.setAlarm(at);
    return;
  }
  const current = await storage.getAlarm();
  if (current === null || (mode === "earliest" && current > at)) {
    await storage.setAlarm(at);
  }
}

export function scheduleDoBackground(ctx: DurableObjectState, task: Promise<unknown>): void {
  if (typeof ctx.waitUntil === "function") {
    try {
      ctx.waitUntil(task);
      return;
    } catch {
      /* test context may throw */
    }
  }
  void task;
}

export async function waitUntilOrAwait(ctx: DurableObjectState, task: Promise<unknown>): Promise<void> {
  if (typeof ctx.waitUntil === "function") {
    try {
      ctx.waitUntil(task);
      return;
    } catch {
      /* test context may throw */
    }
  }
  await task;
}
