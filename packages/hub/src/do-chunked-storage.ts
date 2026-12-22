/**
 * Shared Durable Object storage chunking, length-prefixed binary framing,
 * bounded TTL ticket Map helpers, and hibernated WebSocket attachment helpers
 * shared by `RelayPageSession`, `ChannelBlockDoHost`, and `ChannelDocumentDoHost`.
 */

export const DO_STORAGE_BATCH_LIMIT = 128;

function chunkKeyPrefix(prefix: string, gen?: string): string {
  return gen ? `${prefix}${gen}:` : prefix;
}

export async function writeByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  chunks: readonly Uint8Array[],
  gen?: string,
): Promise<void> {
  const keyPrefix = chunkKeyPrefix(prefix, gen);
  for (let i = 0; i < chunks.length; i += DO_STORAGE_BATCH_LIMIT) {
    const batch: Record<string, Uint8Array> = {};
    for (let j = i; j < Math.min(i + DO_STORAGE_BATCH_LIMIT, chunks.length); j++) {
      batch[`${keyPrefix}${j}`] = chunks[j]!;
    }
    await storage.put(batch);
  }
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
  for (let i = 0; i < keys.length; i += DO_STORAGE_BATCH_LIMIT) {
    await storage.delete(keys.slice(i, i + DO_STORAGE_BATCH_LIMIT));
  }
}

export async function loadByteChunks(
  storage: DurableObjectStorage,
  prefix: string,
  count: number,
  gen?: string,
): Promise<Uint8Array[] | null> {
  if (!Number.isInteger(count) || count <= 0) return null;
  const keyPrefix = chunkKeyPrefix(prefix, gen);
  const out: Uint8Array[] = [];
  for (let i = 0; i < count; i += DO_STORAGE_BATCH_LIMIT) {
    const end = Math.min(i + DO_STORAGE_BATCH_LIMIT, count);
    const keys: string[] = [];
    for (let j = i; j < end; j++) keys.push(`${keyPrefix}${j}`);
    const loaded = await storage.get<Uint8Array>(keys);
    for (let j = i; j < end; j++) {
      const chunk = loaded.get(`${keyPrefix}${j}`);
      if (!(chunk instanceof Uint8Array)) return null;
      out.push(chunk);
    }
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
