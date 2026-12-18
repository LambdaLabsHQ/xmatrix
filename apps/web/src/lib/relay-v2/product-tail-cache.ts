/**
 * Product tail cache: durable bounded-tail channel history validated by the
 * catalog-carried per-channel content watermark.
 *
 * A channel row arriving in a fresh authenticated catalog proves "this user
 * may see this channel right now"; a persisted entry only proves "this
 * machine saved these bytes". An entry becomes renderable only when both
 * agree: the entry's applied `contentRevision` must exactly equal the
 * catalog row's current one. The Hub moves that watermark exactly when the
 * bytes of already-served history can change (edit, recall, redaction,
 * archive drain) and never on append, so under an equal revision the only
 * possible delta is appended sequences — which the caller reconciles with one
 * afterSequence fetch from the entry's tail. A moved revision purges (the
 * bytes are provably stale and no incremental fetch can repair mutated
 * rows); everything unknown, missing, or regressed fails closed. Without a
 * known applied revision nothing is persisted and nothing is shown.
 */

import type {
  AgentInvocationQueryPage,
  BlockEvaluationTraceRecord,
  ChannelOpenBundlePageSummary,
  PageCursorTrailEntry,
  PageLink,
  PageMessageEdit,
} from "@xmatrix/protocol";

export const PRODUCT_TAIL_CACHE_SCHEMA_VERSION = 2;
export const PRODUCT_TAIL_CACHE_TOTAL_BUDGET_BYTES = 32 * 1024 * 1024;
export const PRODUCT_TAIL_CACHE_CHANNEL_BUDGET_BYTES = 512 * 1024;
export const PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES = 128 * 1024;
export const PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT = 100;

export interface PersistedChannelOpenBundle {
  spaceId: string;
  contentRevision: number;
  tailSequence: number;
  linkedPages?: PageLink[];
  memoryCursorTrail?: PageCursorTrailEntry[];
  pageSummaries?: Record<string, ChannelOpenBundlePageSummary>;
  pageEdits?: { spaceId: string; messageIds: string[]; edits: PageMessageEdit[] };
  agentLaunches?: { sourceMessageIds: string[]; page: AgentInvocationQueryPage };
  evaluationTraces?: BlockEvaluationTraceRecord[];
  pageDocIds?: string[];
  pageRevisionRefs?: Array<{ pageId: string; revision: number }>;
}

interface TailCacheMessageAttachment {
  [key: string]: unknown;
}

export interface ProductTailCacheMessage {
  messageId: string;
  sequence?: number;
  attachments?: TailCacheMessageAttachment[];
  [key: string]: unknown;
}

export interface ProductTailCacheEntry {
  schemaVersion: number;
  userId: string;
  channelId: string;
  /** Channel contentRevision these bytes were applied under. Admission
   * requires exact equality with the catalog row's current revision. */
  appliedContentRevision: number;
  tailSequence: number;
  hasOlderMessages: boolean;
  /** Optional authoritative position cursor for paging older messages without an extra position-order refetch. */
  olderPositionCursor?: { readonly beforePosition: string; readonly beforeMessageId?: string };
  messages: ProductTailCacheMessage[];
  verifiedTail: Array<[string, number]>;
  /** Optional revision-stamped sidecar snapshot hydrated on cold-start admission
   * when ownership, channel, space, and contentRevision match (strictly excludes
   * sensitive private connector results and mutable approval cards). */
  openBundle?: PersistedChannelOpenBundle;
  cachedAt: number;
  lastAccessAt: number;
  encodedBytes: number;
}

function safeCount(value: unknown, minimum = 0): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

const VOLATILE_ATTACHMENT_KEYS = [
  "dataUrl", "url", "objectKey", "thumbnailUrl", "localMediaBlob", "sourceMedia", "relayV2Upload",
] as const;

/**
 * Persisted attachments keep only stable record descriptors. Bodies, data
 * URLs, download URLs, and storage locators must never reach disk; media
 * rehydrates through the authenticated lazy retrieval path.
 */
function sanitizeMessageForDisk(message: ProductTailCacheMessage): ProductTailCacheMessage {
  if (!Array.isArray(message.attachments) || message.attachments.length === 0) return message;
  return {
    ...message,
    attachments: message.attachments.map((attachment) => {
      const sanitized = { ...attachment };
      for (const key of VOLATILE_ATTACHMENT_KEYS) delete sanitized[key];
      return sanitized;
    }),
  };
}

const UTF8_ENCODER = new TextEncoder();

function encodedByteLength(value: unknown): number {
  return UTF8_ENCODER.encode(JSON.stringify(value)).length;
}

function sanitizePersistedOpenBundle(
  bundle: PersistedChannelOpenBundle | null | undefined,
  contentRevision: number,
  tailSequence: number,
): PersistedChannelOpenBundle | undefined {
  if (!bundle || typeof bundle.spaceId !== "string" || !bundle.spaceId) return undefined;
  if (!safeCount(bundle.contentRevision) || bundle.contentRevision !== contentRevision) return undefined;
  if (!safeCount(bundle.tailSequence) || bundle.tailSequence !== tailSequence) return undefined;
  const base: PersistedChannelOpenBundle = {
    spaceId: bundle.spaceId,
    contentRevision,
    tailSequence,
    ...(Array.isArray(bundle.linkedPages) ? { linkedPages: bundle.linkedPages } : {}),
    ...(Array.isArray(bundle.memoryCursorTrail) ? { memoryCursorTrail: bundle.memoryCursorTrail } : {}),
    ...(bundle.pageSummaries && Object.keys(bundle.pageSummaries).length > 0
      ? { pageSummaries: bundle.pageSummaries }
      : {}),
    ...(bundle.pageEdits && Array.isArray(bundle.pageEdits.messageIds)
      ? { pageEdits: bundle.pageEdits }
      : {}),
    ...(bundle.agentLaunches && Array.isArray(bundle.agentLaunches.sourceMessageIds)
      ? { agentLaunches: bundle.agentLaunches }
      : {}),
    ...(Array.isArray(bundle.evaluationTraces) ? { evaluationTraces: bundle.evaluationTraces } : {}),
    ...(Array.isArray(bundle.pageDocIds) && bundle.pageDocIds.length > 0
      ? { pageDocIds: [...new Set(bundle.pageDocIds)].slice(0, 24) }
      : {}),
    ...(Array.isArray(bundle.pageRevisionRefs) && bundle.pageRevisionRefs.length > 0
      ? {
        pageRevisionRefs: bundle.pageRevisionRefs
          .filter((ref) => typeof ref?.pageId === "string" && ref.pageId.length > 0 && safeCount(ref.revision, 1))
          .slice(0, 32),
      }
      : {}),
  };
  if (encodedByteLength(base) <= PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES) return base;
  // Drop heavier non-critical fields first before omitting the bundle altogether.
  const withoutTraces: PersistedChannelOpenBundle = { ...base };
  delete withoutTraces.evaluationTraces;
  if (encodedByteLength(withoutTraces) <= PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES) return withoutTraces;
  const withoutLaunches: PersistedChannelOpenBundle = { ...withoutTraces };
  delete withoutLaunches.agentLaunches;
  if (encodedByteLength(withoutLaunches) <= PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES) return withoutLaunches;
  return undefined;
}

export interface BuildProductTailCacheEntryInput {
  userId: string;
  channelId: string;
  messages: ProductTailCacheMessage[];
  hasOlderMessages: boolean;
  olderPositionCursor?: { readonly beforePosition: string; readonly beforeMessageId?: string };
  verifiedTail?: ReadonlyMap<string, number>;
  openBundle?: PersistedChannelOpenBundle | null;
  cachedAt: number;
  contentRevision: number;
}

/**
 * Builds the durable entry for one channel, or null when nothing admissible
 * can be persisted. Only server-sequenced rows are kept (pending/optimistic
 * sends have no sequence), bounded to the newest
 * PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT rows and
 * PRODUCT_TAIL_CACHE_CHANNEL_BUDGET_BYTES encoded bytes. Trimming older rows
 * for budget forces hasOlderMessages so a bounded tail is never presented as
 * complete history.
 */
export function buildProductTailCacheEntry(
  input: BuildProductTailCacheEntryInput,
): ProductTailCacheEntry | null {
  if (!safeCount(input.contentRevision)) return null;
  const sequenced = input.messages
    .filter((message) =>
      typeof message.messageId === "string" && message.messageId.length > 0 &&
      safeCount(message.sequence, 1)
    )
    .map(sanitizeMessageForDisk)
    .sort((left, right) => (left.sequence as number) - (right.sequence as number));
  const deduped = sequenced.filter((message, index) =>
    index === 0 || (message.sequence as number) !== (sequenced[index - 1]!.sequence as number)
  );
  const candidates = deduped.slice(-PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT);
  let trimmedForBudget = candidates.length < deduped.length;
  // O(N) backward budget accumulation: JSON.stringify([m_k,...,m_n]) has exact
  // UTF-8 byte length `2 + sum(byteLen(m_i)) + (count - 1)` for `,` separators.
  let windowStart = candidates.length;
  let windowBytes = 2; // "[]"
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const itemBytes = encodedByteLength(candidates[index]!);
    const separatorBytes = windowStart < candidates.length ? 1 : 0;
    if (windowBytes + separatorBytes + itemBytes > PRODUCT_TAIL_CACHE_CHANNEL_BUDGET_BYTES) {
      trimmedForBudget = true;
      break;
    }
    windowBytes += separatorBytes + itemBytes;
    windowStart = index;
  }
  const window = windowStart === 0 ? candidates : candidates.slice(windowStart);
  if (window.length === 0) return null;
  const tailSequence = window[window.length - 1]!.sequence as number;
  const windowIds = new Set(window.map((message) => message.messageId));
  const verifiedTail: Array<[string, number]> = [];
  for (const [messageId, sequence] of input.verifiedTail ?? []) {
    if (windowIds.has(messageId)) verifiedTail.push([messageId, sequence]);
  }
  const openBundle = sanitizePersistedOpenBundle(input.openBundle, input.contentRevision, tailSequence);
  const envelopeShell = {
    schemaVersion: PRODUCT_TAIL_CACHE_SCHEMA_VERSION,
    userId: input.userId,
    channelId: input.channelId,
    appliedContentRevision: input.contentRevision,
    tailSequence,
    hasOlderMessages: input.hasOlderMessages || trimmedForBudget,
    ...(!trimmedForBudget && input.olderPositionCursor ? { olderPositionCursor: input.olderPositionCursor } : {}),
    messages: [],
    verifiedTail,
    ...(openBundle ? { openBundle } : {}),
    cachedAt: input.cachedAt,
    lastAccessAt: input.cachedAt,
    encodedBytes: 0,
  };
  const shellBytes = encodedByteLength(envelopeShell);
  const entry: ProductTailCacheEntry = {
    ...envelopeShell,
    messages: window,
    encodedBytes: shellBytes - 2 + windowBytes,
  };
  return entry;
}

function freezeEntry(entry: ProductTailCacheEntry): ProductTailCacheEntry {
  const messages = entry.messages.map(row => Object.freeze({ ...row }));
  Object.freeze(messages);
  return Object.freeze({ ...entry, messages });
}

// Only the successful catalog comparison below issues this capability.
// Do not let a later mutation of the IDB candidate change the admitted bytes.
const admissionKey = Symbol();
class AdmittedTail {
  readonly decision = "open" as const;
  readonly #entry: ProductTailCacheEntry;
  constructor(key: typeof admissionKey, entry: ProductTailCacheEntry) {
    if (key !== admissionKey) throw new TypeError("Missing tail admission");
    this.#entry = freezeEntry(entry);
    Object.freeze(this);
  }
  get entry() { return this.#entry; }
  get revalidateAfterSequence() { return this.#entry.tailSequence; }
  static read(admission: AdmittedTail) { return admission.#entry; }
}

export const admittedHistoryEntry = AdmittedTail.read;
export type ProductTailCacheAdmission =
  | AdmittedTail
  | { decision: "purge"; reason: string }
  | { decision: "closed"; reason: string };

// Separate capability for presentation-only optimistic rendering (P0#1 exception):
// proves only local structural integrity and user/channel scoping, never Hub authority.
const provisionalKey = Symbol();
class ProvisionalTail {
  readonly decision = "provisional" as const;
  readonly #entry: ProductTailCacheEntry;
  constructor(key: typeof provisionalKey, entry: ProductTailCacheEntry) {
    if (key !== provisionalKey) throw new TypeError("Missing provisional tail admission");
    this.#entry = freezeEntry(entry);
    Object.freeze(this);
  }
  get entry() { return this.#entry; }
  static read(admission: ProvisionalTail) { return admission.#entry; }
}

export const provisionalHistoryEntry = ProvisionalTail.read;
export type ProvisionalTailCacheAdmission =
  | ProvisionalTail
  | { decision: "purge"; reason: string };

/** Current catalog facts for one channel. `contentRevision` comes from the
 * catalog row's `contentAuthority`; absent (older Hub, malformed) is no
 * signal and keeps the entry closed rather than opening or destroying it. */
export interface ProductTailCacheChannelBinding {
  channelId: string;
  historyHeadSequence?: number;
  contentRevision?: number;
}

function entryInternallyConsistent(entry: ProductTailCacheEntry): boolean {
  let previous = 0;
  for (const message of entry.messages) {
    if (typeof message.messageId !== "string" || message.messageId.length === 0) return false;
    if (!safeCount(message.sequence, 1)) return false;
    if ((message.sequence as number) <= previous) return false;
    previous = message.sequence as number;
  }
  return entry.messages.length > 0 && previous === entry.tailSequence;
}

function validateLocalEntryIntegrity(
  entry: ProductTailCacheEntry,
  channelId: string,
  userId: string,
): { decision: "purge"; reason: string } | null {
  if (entry.schemaVersion !== PRODUCT_TAIL_CACHE_SCHEMA_VERSION) {
    return { decision: "purge", reason: "schema_version" };
  }
  if (!userId || entry.userId !== userId) return { decision: "purge", reason: "user_mismatch" };
  if (!channelId || entry.channelId !== channelId) {
    return { decision: "purge", reason: "channel_binding_changed" };
  }
  if (!safeCount(entry.appliedContentRevision)) {
    return { decision: "purge", reason: "applied_revision_invalid" };
  }
  return null;
}

/**
 * Presentation-only optimistic admission for a persisted entry before the
 * authenticated Hub catalog confirms it (P0#1 exception). Verifies schema,
 * user partition, channel id, revision integer shape, and monotonic sequence
 * contiguity; never certifies current membership or revision against the Hub.
 */
export function decideProvisionalTailCacheAdmission(
  entry: ProductTailCacheEntry,
  channelId: string,
  userId: string,
): ProvisionalTailCacheAdmission {
  const invalid = validateLocalEntryIntegrity(entry, channelId, userId);
  if (invalid) return invalid;
  if (!entryInternallyConsistent(entry)) return { decision: "purge", reason: "inconsistent_window" };
  return new ProvisionalTail(provisionalKey, entry);
}

/**
 * Cold-start admission for one persisted entry against the current catalog
 * row. "open" is the only state that may render authoritatively, and it always carries
 * `revalidateAfterSequence`: appends never move the content revision, so the
 * caller must still reconcile the tail with one afterSequence fetch (a fresh
 * window simply gets an empty page back). "purge" requires durable deletion
 * before the channel is usable; "closed" keeps the entry invisible without
 * destroying it (e.g. a catalog that omitted the watermark).
 */
export function decideProductTailCacheAdmission(
  entry: ProductTailCacheEntry,
  binding: ProductTailCacheChannelBinding,
  userId: string,
): ProductTailCacheAdmission {
  const invalid = validateLocalEntryIntegrity(entry, binding.channelId, userId);
  if (invalid) return invalid;
  const revision = binding.contentRevision;
  if (revision === undefined) return { decision: "closed", reason: "content_revision_unknown" };
  if (entry.appliedContentRevision > revision) {
    return { decision: "purge", reason: "content_revision_regressed" };
  }
  if (entry.appliedContentRevision < revision) {
    // Some already-served row changed (edit, recall, redaction, archive
    // drain). afterSequence cannot repair mutated rows; the bytes are stale.
    return { decision: "purge", reason: "content_revision_moved" };
  }
  if (!entryInternallyConsistent(entry)) return { decision: "purge", reason: "inconsistent_window" };
  const head = binding.historyHeadSequence;
  if (head === undefined) return { decision: "closed", reason: "head_unknown" };
  if (!safeCount(head)) return { decision: "purge", reason: "head_invalid" };
  if (entry.tailSequence > head) return { decision: "purge", reason: "head_regressed" };
  return new AdmittedTail(admissionKey, entry);
}

/**
 * Global byte-budget plan: least-recently-accessed channels are evicted until
 * the remainder fits. Eviction is a cache miss, never a coverage claim.
 */
export function planProductTailCacheEviction(
  entries: Array<Pick<ProductTailCacheEntry, "channelId" | "encodedBytes" | "lastAccessAt">>,
  totalBudgetBytes: number = PRODUCT_TAIL_CACHE_TOTAL_BUDGET_BYTES,
): string[] {
  let total = entries.reduce((sum, entry) => sum + entry.encodedBytes, 0);
  if (total <= totalBudgetBytes) return [];
  const evictions: string[] = [];
  const byAccess = [...entries].sort((left, right) => left.lastAccessAt - right.lastAccessAt);
  for (const entry of byAccess) {
    if (total <= totalBudgetBytes) break;
    evictions.push(entry.channelId);
    total -= entry.encodedBytes;
  }
  return evictions;
}
