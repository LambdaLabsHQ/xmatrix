/**
 * Shared server-authoritative Fresh Ink read watermark contract & monotonic
 * merge algebra across DB, Hub, and Web clients.
 */

export const FRESH_INK_MAX_SEEN_BLOCKS = 64;
const MAX_BLOCK_ID_LENGTH = 300;

export interface ChannelFreshInkReadState {
  /**
   * Monotonic server timestamp (ISO UTC) of the newest Fresh Ink update
   * explicitly acknowledged by the reader on any device.
   */
  readonly seenAt?: string;
  /**
   * Monotonic server timestamp (ISO UTC) when the reader's `readSequence`
   * last advanced on any device. Distinguishes newly created blocks read on
   * screen (`sentAt > seenAt && editedAt <= readAt`) from older blocks edited
   * in place above the viewport (`sentAt <= seenAt && editedAt > seenAt`).
   */
  readonly readAt?: string;
  /**
   * Bounded map `{ [blockId]: changeAtIso }` for individual blocks marked "已读"
   * out of order ahead of `seenAt`. Automatically pruned once `<= seenAt`.
   */
  readonly seenBlocks?: Readonly<Record<string, string>>;
}

export function parseFreshInkIsoMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function normalizeFreshInkIso(value: unknown): string | undefined {
  const ms = parseFreshInkIsoMs(value);
  return ms === null ? undefined : new Date(ms).toISOString();
}

export function maxFreshInkIso(a: unknown, b: unknown): string | undefined {
  const aMs = parseFreshInkIsoMs(a);
  const bMs = parseFreshInkIsoMs(b);
  if (aMs === null && bMs === null) return undefined;
  if (aMs === null) return new Date(bMs!).toISOString();
  if (bMs === null) return new Date(aMs).toISOString();
  return new Date(Math.max(aMs, bMs)).toISOString();
}

export function normalizeFreshInkSeenBlocks(
  raw: unknown,
  seenAtFloorMs: number | null = null,
): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entries: [string, number, string][] = [];
  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    const key = rawKey.trim();
    if (!key || key.length > MAX_BLOCK_ID_LENGTH) continue;
    const ms = parseFreshInkIsoMs(rawValue);
    if (ms === null) continue;
    if (seenAtFloorMs !== null && ms <= seenAtFloorMs) continue;
    entries.push([key, ms, new Date(ms).toISOString()]);
  }
  if (entries.length === 0) return undefined;
  entries.sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const bounded = entries.slice(0, FRESH_INK_MAX_SEEN_BLOCKS);
  const out: Record<string, string> = {};
  for (const [key, , iso] of bounded) {
    out[key] = iso;
  }
  return out;
}

function packFreshInkReadState(
  seenAt: string | undefined,
  readAt: string | undefined,
  rawSeenBlocks: unknown,
): ChannelFreshInkReadState | undefined {
  const seenBlocks = normalizeFreshInkSeenBlocks(rawSeenBlocks, parseFreshInkIsoMs(seenAt));
  if (!seenAt && !readAt && !seenBlocks) return undefined;
  return {
    ...(seenAt ? { seenAt } : {}),
    ...(readAt ? { readAt } : {}),
    ...(seenBlocks ? { seenBlocks } : {}),
  };
}

export function normalizeChannelFreshInkReadState(
  raw: unknown,
): ChannelFreshInkReadState | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const candidate = raw as Record<string, unknown>;
  return packFreshInkReadState(
    normalizeFreshInkIso(candidate.seenAt),
    normalizeFreshInkIso(candidate.readAt),
    candidate.seenBlocks,
  );
}

/**
 * Strictly monotonic join of two Fresh Ink read states for the same
 * `(user, channel)`. Commutative, associative, and idempotent so concurrent
 * multi-device updates and out-of-order catalog/WS frames never regress state.
 */
export function mergeChannelFreshInkReadState(
  current: ChannelFreshInkReadState | undefined,
  incoming: ChannelFreshInkReadState | undefined,
): ChannelFreshInkReadState | undefined {
  const left = normalizeChannelFreshInkReadState(current);
  const right = normalizeChannelFreshInkReadState(incoming);
  if (!left) return right;
  if (!right) return left;

  const combinedBlocks: Record<string, string> = {};
  for (const source of [left.seenBlocks, right.seenBlocks]) {
    if (!source) continue;
    for (const [blockId, iso] of Object.entries(source)) {
      const mergedIso = maxFreshInkIso(combinedBlocks[blockId], iso);
      if (mergedIso) combinedBlocks[blockId] = mergedIso;
    }
  }
  return packFreshInkReadState(
    maxFreshInkIso(left.seenAt, right.seenAt),
    maxFreshInkIso(left.readAt, right.readAt),
    combinedBlocks,
  );
}

export function sameChannelFreshInkReadState(
  left: ChannelFreshInkReadState | undefined,
  right: ChannelFreshInkReadState | undefined,
): boolean {
  const a = normalizeChannelFreshInkReadState(left);
  const b = normalizeChannelFreshInkReadState(right);
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.seenAt !== b.seenAt || a.readAt !== b.readAt) return false;
  const aBlocks = a.seenBlocks ?? {};
  const bBlocks = b.seenBlocks ?? {};
  const aKeys = Object.keys(aBlocks);
  const bKeys = Object.keys(bBlocks);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (aBlocks[key] !== bBlocks[key]) return false;
  }
  return true;
}
