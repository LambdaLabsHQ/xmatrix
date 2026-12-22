import * as rlm from "#mbt/relay_and_lib_models";
import type {
  AgentInvocationQueryPage, BlockEvaluationTraceRecord, ChannelOpenBundlePageSummary,
  PageCursorTrailEntry, PageLink, PageMessageEdit,
} from "@xmatrix/protocol";

export const PRODUCT_TAIL_CACHE_SCHEMA_VERSION = 2;
export const PRODUCT_TAIL_CACHE_TOTAL_BUDGET_BYTES = 32 * 1024 * 1024;
export const PRODUCT_TAIL_CACHE_CHANNEL_BUDGET_BYTES = 512 * 1024;
export const PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES = 128 * 1024;
export const PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT = 100;

export interface PersistedChannelOpenBundle {
  spaceId: string; contentRevision: number; tailSequence: number; linkedPages?: PageLink[];
  memoryCursorTrail?: PageCursorTrailEntry[]; pageSummaries?: Record<string, ChannelOpenBundlePageSummary>;
  pageEdits?: { spaceId: string; messageIds: string[]; edits: PageMessageEdit[] };
  agentLaunches?: { sourceMessageIds: string[]; page: AgentInvocationQueryPage };
  evaluationTraces?: BlockEvaluationTraceRecord[]; pageDocIds?: string[];
  pageRevisionRefs?: Array<{ pageId: string; revision: number }>;
}
export interface ProductTailCacheMessage { messageId: string; sequence?: number; attachments?: Array<Record<string, unknown>>; [key: string]: unknown }
export interface ProductTailCacheEntry {
  schemaVersion: number; userId: string; channelId: string; appliedContentRevision: number;
  tailSequence: number; hasOlderMessages: boolean;
  olderPositionCursor?: { readonly beforePosition: string; readonly beforeMessageId?: string };
  messages: ProductTailCacheMessage[]; verifiedTail: Array<[string, number]>;
  openBundle?: PersistedChannelOpenBundle; cachedAt: number; lastAccessAt: number; encodedBytes: number;
}
export interface BuildProductTailCacheEntryInput {
  userId: string; channelId: string; messages: ProductTailCacheMessage[]; hasOlderMessages: boolean;
  olderPositionCursor?: { readonly beforePosition: string; readonly beforeMessageId?: string };
  verifiedTail?: ReadonlyMap<string, number>; openBundle?: PersistedChannelOpenBundle | null;
  cachedAt: number; contentRevision: number;
}
export interface ProductTailCacheChannelBinding { channelId: string; historyHeadSequence?: number; contentRevision?: number }

const VOLATILE_ATTACHMENT_KEYS = ["dataUrl", "url", "objectKey", "thumbnailUrl", "localMediaBlob", "sourceMedia", "relayV2Upload"] as const;
const UTF8_ENCODER = new TextEncoder();
const encodedByteLength = (value: unknown): number => UTF8_ENCODER.encode(JSON.stringify(value)).length;

function sanitizeMessageForDisk(message: ProductTailCacheMessage): ProductTailCacheMessage {
  if (!Array.isArray(message.attachments) || message.attachments.length === 0) return message;
  return {
    ...message,
    attachments: message.attachments.map((att) => {
      const sanitized = { ...att };
      for (const key of VOLATILE_ATTACHMENT_KEYS) delete sanitized[key];
      return sanitized;
    }),
  };
}

function sanitizePersistedOpenBundle(bundle: PersistedChannelOpenBundle | null | undefined, contentRevision: number, tailSequence: number): PersistedChannelOpenBundle | undefined {
  if (!bundle || typeof bundle.spaceId !== "string" || !bundle.spaceId || bundle.contentRevision !== contentRevision || bundle.tailSequence !== tailSequence) return undefined;
  const pageDocIds = Array.isArray(bundle.pageDocIds) ? rlm.tcDedupeNonEmptyStrings(bundle.pageDocIds, 24) : [];
  const rawRefs = Array.isArray(bundle.pageRevisionRefs) ? bundle.pageRevisionRefs : [];
  const pageRevisionRefs = rawRefs
    .filter((ref) => typeof ref?.pageId === "string" && ref.pageId.length > 0 && Number.isSafeInteger(ref.revision) && ref.revision >= 1)
    .slice(0, 32);
  const base: PersistedChannelOpenBundle = {
    spaceId: bundle.spaceId, contentRevision, tailSequence,
    ...(Array.isArray(bundle.linkedPages) ? { linkedPages: bundle.linkedPages } : {}),
    ...(Array.isArray(bundle.memoryCursorTrail) ? { memoryCursorTrail: bundle.memoryCursorTrail } : {}),
    ...(bundle.pageSummaries && Object.keys(bundle.pageSummaries).length > 0 ? { pageSummaries: bundle.pageSummaries } : {}),
    ...(bundle.pageEdits && Array.isArray(bundle.pageEdits.messageIds) ? { pageEdits: bundle.pageEdits } : {}),
    ...(bundle.agentLaunches && Array.isArray(bundle.agentLaunches.sourceMessageIds) ? { agentLaunches: bundle.agentLaunches } : {}),
    ...(Array.isArray(bundle.evaluationTraces) ? { evaluationTraces: bundle.evaluationTraces } : {}),
    ...(pageDocIds.length > 0 ? { pageDocIds } : {}),
    ...(pageRevisionRefs.length > 0 ? { pageRevisionRefs } : {}),
  };
  const fullBytes = encodedByteLength(base);
  if (fullBytes <= PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES) return base;
  const withoutTraces: PersistedChannelOpenBundle = { ...base };
  delete withoutTraces.evaluationTraces;
  const withoutLaunches: PersistedChannelOpenBundle = { ...withoutTraces };
  delete withoutLaunches.agentLaunches;
  const tier = rlm.tcSelectOpenBundleTier(fullBytes, encodedByteLength(withoutTraces), encodedByteLength(withoutLaunches), PRODUCT_TAIL_CACHE_OPEN_BUNDLE_BUDGET_BYTES);
  return tier === "without_traces" ? withoutTraces : tier === "without_launches" ? withoutLaunches : undefined;
}

export function buildProductTailCacheEntry(input: BuildProductTailCacheEntryInput): ProductTailCacheEntry | null {
  const sanitized = input.messages.map(sanitizeMessageForDisk);
  const plan = rlm.tcPlanMessageWindow(
    input.contentRevision, sanitized.map((m) => (typeof m.messageId === "string" ? m.messageId : "")),
    sanitized.map((m) => (typeof m.sequence === "number" ? m.sequence : -1)), sanitized.map(encodedByteLength),
    PRODUCT_TAIL_CACHE_CHANNEL_MESSAGE_LIMIT, PRODUCT_TAIL_CACHE_CHANNEL_BUDGET_BYTES,
  );
  if (!plan.valid) return null;
  const window = plan.selected_indices.map((idx) => sanitized[idx]!);
  const windowIds = new Set(window.map((m) => m.messageId));
  const verifiedTail: Array<[string, number]> = [];
  for (const [messageId, sequence] of input.verifiedTail ?? []) if (windowIds.has(messageId)) verifiedTail.push([messageId, sequence]);
  const openBundle = sanitizePersistedOpenBundle(input.openBundle, input.contentRevision, plan.tail_sequence);
  const shell = {
    schemaVersion: PRODUCT_TAIL_CACHE_SCHEMA_VERSION, userId: input.userId, channelId: input.channelId,
    appliedContentRevision: input.contentRevision, tailSequence: plan.tail_sequence,
    hasOlderMessages: input.hasOlderMessages || plan.trimmed_for_budget,
    ...(!plan.trimmed_for_budget && input.olderPositionCursor ? { olderPositionCursor: input.olderPositionCursor } : {}),
    messages: [] as ProductTailCacheMessage[], verifiedTail, ...(openBundle ? { openBundle } : {}),
    cachedAt: input.cachedAt, lastAccessAt: input.cachedAt, encodedBytes: 0,
  };
  return { ...shell, messages: window, encodedBytes: encodedByteLength(shell) - 2 + plan.window_bytes };
}

const freezeEntry = (entry: ProductTailCacheEntry): ProductTailCacheEntry =>
  Object.freeze({ ...entry, messages: Object.freeze(entry.messages.map((r) => Object.freeze({ ...r }))) as ProductTailCacheMessage[] });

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
export type ProductTailCacheAdmission = AdmittedTail | { decision: "purge"; reason: string } | { decision: "closed"; reason: string };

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
export type ProvisionalTailCacheAdmission = ProvisionalTail | { decision: "purge"; reason: string };

const entryArrays = (entry: ProductTailCacheEntry) => ({
  ids: entry.messages.map((m) => (typeof m.messageId === "string" ? m.messageId : "")),
  seqs: entry.messages.map((m) => (typeof m.sequence === "number" ? m.sequence : -1)),
});

export function decideProvisionalTailCacheAdmission(entry: ProductTailCacheEntry, channelId: string, userId: string): ProvisionalTailCacheAdmission {
  const { ids, seqs } = entryArrays(entry);
  const res = rlm.tcDecideProvisionalAdmission(entry.schemaVersion, entry.userId, entry.channelId, entry.appliedContentRevision, entry.tailSequence, ids, seqs, channelId, userId);
  return res.decision === "provisional" ? new ProvisionalTail(provisionalKey, entry) : { decision: "purge", reason: res.reason };
}

export function decideProductTailCacheAdmission(entry: ProductTailCacheEntry, binding: ProductTailCacheChannelBinding, userId: string): ProductTailCacheAdmission {
  const { ids, seqs } = entryArrays(entry);
  const res = rlm.tcDecideAdmission(
    entry.schemaVersion, entry.userId, entry.channelId, entry.appliedContentRevision, entry.tailSequence, ids, seqs,
    binding.channelId, binding.contentRevision !== undefined, binding.contentRevision ?? -1,
    binding.historyHeadSequence !== undefined, binding.historyHeadSequence ?? -1, userId,
  );
  if (res.decision === "open") return new AdmittedTail(admissionKey, entry);
  return { decision: res.decision === "closed" ? "closed" : "purge", reason: res.reason };
}

export function planProductTailCacheEviction(entries: Array<Pick<ProductTailCacheEntry, "channelId" | "encodedBytes" | "lastAccessAt">>, totalBudgetBytes: number = PRODUCT_TAIL_CACHE_TOTAL_BUDGET_BYTES): string[] {
  return rlm.tcPlanEviction(entries.map((e) => e.channelId), entries.map((e) => e.encodedBytes), entries.map((e) => e.lastAccessAt), totalBudgetBytes);
}
