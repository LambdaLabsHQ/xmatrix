/**
 * Product tail cache: durable bounded-tail channel history validated by the
 * catalog-carried per-channel content watermark.
 *
 * A channel row arriving in a fresh authenticated catalog proves "this user
 * may see this channel right now"; a persisted entry only proves "this
 * machine saved these bytes". An entry becomes renderable only when both
 * agree: the entry's applied `contentRevision` must exactly equal the
 * catalog row's current one.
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

export interface ProductTailCacheMessage {
  messageId: string;
  sequence?: number;
  attachments?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface ProductTailCacheEntry {
  schemaVersion: number;
  userId: string;
  channelId: string;
  appliedContentRevision: number;
  tailSequence: number;
  hasOlderMessages: boolean;
  olderPositionCursor?: { readonly beforePosition: string; readonly beforeMessageId?: string };
  messages: ProductTailCacheMessage[];
  verifiedTail: Array<[string, number]>;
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

/** Persisted attachments keep only stable descriptors; media rehydrates lazily via auth. */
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
const encodedByteLength = (value: unknown): number => UTF8_ENCODER.encode(JSON.stringify(value)).length;

function sanitizePersistedOpenBundle(
  bundle: PersistedChannelOpenBundle | null | undefined,
  contentRevision: number,
  tailSequence: number,
): PersistedChannelOpenBundle | undefined {
  if (!bundle || typeof bundle.spaceId !== "string" || !bundle.spaceId) return undefined;
  if (!safeCount(bundle.contentRevision) || bundle.contentRevision !== contentRevision) return undefined;
  if (!safeCount(bundle.tailSequence) || bundle.tailSequence !== tailSequence) return undefined;
  const trimmed: PersistedChannelOpenBundle = {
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
  if (encodedByteLength(trimmed) <= PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES) return trimmed;
  // Drop heavier non-critical fields in order before omitting the bundle altogether.
  for (const field of ["evaluationTraces", "agentLaunches"] as const) {
    delete trimmed[field];
    if (encodedByteLength(trimmed) <= PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES) return trimmed;
  }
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
  let windowBytes = 2;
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
  return {
    ...envelopeShell,
    messages: window,
    encodedBytes: encodedByteLength(envelopeShell) - 2 + windowBytes,
  };
}

function freezeEntry(entry: ProductTailCacheEntry): ProductTailCacheEntry {
  const messages = Object.freeze(entry.messages.map((row) => Object.freeze({ ...row })));
  return Object.freeze({ ...entry, messages: messages as ProductTailCacheMessage[] });
}

// Capability tokens: only successful admission checks below issue these wrappers.
const admissionKey = Symbol();
const provisionalKey = Symbol();

class TailCapability<D extends "open" | "provisional"> {
  readonly #entry: ProductTailCacheEntry;
  constructor(
    readonly decision: D,
    key: symbol,
    expectedKey: symbol,
    entry: ProductTailCacheEntry,
  ) {
    if (key !== expectedKey) throw new TypeError(`Missing ${decision} tail admission`);
    this.#entry = freezeEntry(entry);
    Object.freeze(this);
  }
  get entry() { return this.#entry; }
  get revalidateAfterSequence() { return this.#entry.tailSequence; }
  static read<D extends "open" | "provisional">(cap: TailCapability<D>) { return cap.#entry; }
}

type AdmittedTail = TailCapability<"open">;
type ProvisionalTail = TailCapability<"provisional">;

export const admittedHistoryEntry: (admission: AdmittedTail) => ProductTailCacheEntry = TailCapability.read;
export type ProductTailCacheAdmission =
  | AdmittedTail
  | { decision: "purge"; reason: string }
  | { decision: "closed"; reason: string };

export const provisionalHistoryEntry: (admission: ProvisionalTail) => ProductTailCacheEntry = TailCapability.read;
export type ProvisionalTailCacheAdmission =
  | ProvisionalTail
  | { decision: "purge"; reason: string };

export interface ProductTailCacheChannelBinding {
  channelId: string;
  historyHeadSequence?: number;
  contentRevision?: number;
}

function entryInternallyConsistent(entry: ProductTailCacheEntry): boolean {
  let previous = 0;
  for (const message of entry.messages) {
    if (typeof message.messageId !== "string" || !message.messageId) return false;
    if (!safeCount(message.sequence, 1) || message.sequence <= previous) return false;
    previous = message.sequence;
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

export function decideProvisionalTailCacheAdmission(
  entry: ProductTailCacheEntry,
  channelId: string,
  userId: string,
): ProvisionalTailCacheAdmission {
  const invalid = validateLocalEntryIntegrity(entry, channelId, userId);
  if (invalid) return invalid;
  if (!entryInternallyConsistent(entry)) return { decision: "purge", reason: "inconsistent_window" };
  return new TailCapability("provisional", provisionalKey, provisionalKey, entry);
}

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
    return { decision: "purge", reason: "content_revision_moved" };
  }
  if (!entryInternallyConsistent(entry)) return { decision: "purge", reason: "inconsistent_window" };
  const head = binding.historyHeadSequence;
  if (head === undefined) return { decision: "closed", reason: "head_unknown" };
  if (!safeCount(head)) return { decision: "purge", reason: "head_invalid" };
  if (entry.tailSequence > head) return { decision: "purge", reason: "head_regressed" };
  return new TailCapability("open", admissionKey, admissionKey, entry);
}

/** Least-recently-accessed channels are evicted until the remainder fits. */
export function planProductTailCacheEviction(
  entries: Array<Pick<ProductTailCacheEntry, "channelId" | "encodedBytes" | "lastAccessAt">>,
  totalBudgetBytes: number = PRODUCT_TAIL_CACHE_TOTAL_BUDGET_BYTES,
): string[] {
  let total = entries.reduce((sum, entry) => sum + entry.encodedBytes, 0);
  if (total <= totalBudgetBytes) return [];
  const evictions: string[] = [];
  for (const entry of [...entries].sort((a, b) => a.lastAccessAt - b.lastAccessAt)) {
    if (total <= totalBudgetBytes) break;
    evictions.push(entry.channelId);
    total -= entry.encodedBytes;
  }
  return evictions;
}
