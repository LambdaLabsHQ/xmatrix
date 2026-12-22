import type { ChannelAttachment } from "./authority-runtime.js";
import {
  anyStr,
  arr,
  asRecord,
  bool,
  decodeRecord,
  filterArr,
  nonNegInt,
  nullableId,
  oneOf,
  opt,
  posInt,
  str,
  trimmedStr,
} from "./codec.js";
import { isPlainRecord } from "./plain-record.js";
import type { WorkingPresenceVerb } from "./working-presence.js";

/** Canonical separator inserted between adjacent storage chunks in the blockless document view. */
export const CHANNEL_DOCUMENT_SEPARATOR = "\n\n";

/**
 * Annotation namespace storing Phase 2 character-range Channel document comments
 * inside `data.message_annotations` (outside `channel_messages`, zero backfill).
 */
export const CHANNEL_DOCUMENT_COMMENT_NAMESPACE = "xmatrix.doc_comment.v1";

export type ChannelDocumentCommentStatus = "open" | "resolving" | "resolved";

/** Unified document source reference covering host Flow documents and embedded Memory Pages. */
export type UnifiedDocumentRef =
  | { readonly kind: "flow"; readonly channelId: string }
  | {
      readonly kind: "page";
      readonly spaceId: string;
      readonly pageId: string;
      readonly sectionSlug?: string;
    };

/**
 * Window-pinned addressing token binding UTF-16 document offsets to an exact
 * revision and contiguous block window so offsets from an 80-block window can
 * never silently resolve against a 200-block window.
 */
export interface DocumentWindowToken {
  readonly contentRevision: number;
  readonly firstBlockId: string | null;
  readonly lastBlockId: string | null;
  readonly totalChars: number;
}

export interface ChannelDocumentTransclusionRef {
  readonly pageId: string;
  readonly sectionSlug?: string;
  readonly rawToken: string;
  /** 0-based UTF-16 start offset of `rawToken` within the host block's `body`. */
  readonly tokenStart: number;
  /** 0-based UTF-16 end offset of `rawToken` within the host block's `body`. */
  readonly tokenEnd: number;
}

export interface ChannelDocumentBlockAttachment {
  readonly id: string;
  /** 1-based legacy slot index within this block (`attachment:<slot>`). */
  readonly slot: number;
  readonly contentHash: string;
  readonly mimeType: string;
  readonly name: string;
  readonly size: number;
  /** Canonical content-addressed media/file reference (`xmatrix:channel-media/...` or `xmatrix:channel-file/...`). */
  readonly mediaRef?: string;
}

export interface ChannelDocumentBlockSpan {
  readonly blockId: string;
  /** 0-based UTF-16 start offset in `ChannelDocumentView.text`. */
  readonly start: number;
  /** 0-based UTF-16 end offset in `ChannelDocumentView.text`. */
  readonly end: number;
  readonly entityVersion?: number;
  readonly editable: boolean;
  readonly hasAttachments: boolean;
  readonly attachments?: readonly ChannelDocumentBlockAttachment[];
  readonly transclusion?: {
    readonly pageId: string;
    readonly sectionSlug?: string;
  };
  readonly transclusions?: readonly ChannelDocumentTransclusionRef[];
}

export interface DocumentEndpoint {
  readonly blockId?: string;
  readonly charOffset?: number;
  readonly docOffset?: number;
  readonly affinity?: "before" | "after";
}

export interface DirectedDocumentRange {
  readonly anchor: DocumentEndpoint;
  readonly focus: DocumentEndpoint;
  readonly windowToken?: DocumentWindowToken;
  readonly quote?: string;
  readonly contextBefore?: string;
  readonly contextAfter?: string;
}

/** Only a verified pending upload may supply new comment media. */
export interface DocumentCommentUpload {
  readonly intentId: string;
  readonly attachmentId: string;
  readonly contentHash: string;
  readonly encodedBytes: number;
  readonly mimeType: string;
  readonly name: string;
}

/** Stable face references from the Hub. Older entries may have only a label. */
interface CommentAuthor {
  readonly authorLabel: string;
  readonly authorKind: "user" | "agent";
  readonly authorInstanceId?: string;
}

export interface ChannelDocumentCommentReply extends CommentAuthor {
  readonly authorUserId?: string;
  readonly attachments?: readonly ChannelAttachment[];
  readonly id: string;
  readonly body: string;
  readonly createdAt: string;
}

/**
 * Source-scoped span within a cross-document (Flow <-> embedded Memory Page)
 * comment. Storing each source's quote separately ensures Hub can verify
 * dual-reader access before revealing any restricted Page excerpt.
 */
export interface CrossSourceCommentSpan {
  readonly passage?: import("./pages.js").DocumentPassage;
  readonly source: UnifiedDocumentRef;
  readonly expectedRevision: number;
  readonly startBlockId?: string;
  readonly startCharOffset: number;
  readonly endBlockId?: string;
  readonly endCharOffset: number;
  readonly quote: string;
  readonly placement?: {
    readonly blockId: string;
    readonly tokenStart: number;
  };
}

interface ChannelDocumentCommentFields extends CommentAuthor {
  readonly passage?: import("./pages.js").DocumentPassage;
  readonly attachments?: readonly ChannelAttachment[];
  readonly quote: string;
  readonly body: string;
  readonly status: ChannelDocumentCommentStatus;
  readonly createdAt: string;
  readonly resolvedAt?: string;
  readonly resolvedBy?: string;
  readonly replies: readonly ChannelDocumentCommentReply[];
  /** Present on cross-source (Flow <-> Memory Page) comments. */
  readonly sourceSpans?: readonly CrossSourceCommentSpan[];
  readonly crossSource?: boolean;
}

export interface ChannelDocumentCommentPayload extends ChannelDocumentCommentFields {
  readonly charStart: number;
  readonly charEnd: number;
  /** End block ID when the comment range spans across storage chunks. */
  readonly endChunkId?: string;
  /** Local UTF-16 end offset inside `endChunkId` when spanning across storage chunks. */
  readonly endCharOffset?: number;
}

export interface ChannelDocumentCommentView extends ChannelDocumentCommentFields {
  readonly authorUserId?: string;
  /** When true use block endpoints only. docStart/docEnd are not valid in this window. */
  readonly outsideWindow?: boolean;
  readonly version?: number;
  readonly id: string;
  readonly docStart: number;
  readonly docEnd: number;
  readonly startBlockId?: string;
  readonly startCharOffset?: number;
  readonly endBlockId?: string;
  readonly endCharOffset?: number;
}

export interface DocumentBlockEndpointPair {
  readonly startBlockId?: string;
  readonly startCharOffset?: number;
  readonly endBlockId?: string;
  readonly endCharOffset?: number;
}

export interface ChannelDocumentCommentCreateRequest extends DocumentBlockEndpointPair {
  readonly attachments?: readonly DocumentCommentUpload[];
  readonly quote?: string;
  readonly docStart?: number;
  readonly docEnd?: number;
  readonly windowToken?: DocumentWindowToken;
  readonly range?: DirectedDocumentRange;
  readonly sourceSpans?: readonly CrossSourceCommentSpan[];
  readonly contextBefore?: string;
  readonly contextAfter?: string;
  readonly body: string;
}

export type ChannelDocumentCommentUpdateRequest =
  | { readonly action: "reply"; readonly body: string; readonly attachments?: readonly DocumentCommentUpload[] }
  | { readonly action: "crystallize"; readonly to?: string }
  | { readonly action: "resolving" }
  | { readonly action: "resolve" }
  | { readonly action: "reopen" }
  | { readonly action: "delete"; readonly source: "annotation"; readonly version: number }
  | { readonly action: "delete"; readonly source: "message"; readonly entries: readonly { id: string; version: number }[] };

export type ChannelOutlineHeadingLevel = 1 | 2 | 3;

export interface ChannelOutlineEntry {
  readonly level: ChannelOutlineHeadingLevel;
  readonly title: string;
  readonly messageId: string;
  readonly sequence: number;
  readonly position?: string;
  readonly headingIndexInMessage: number;
}

export interface ChannelOutlineResponse {
  readonly channelId: string;
  readonly entries: readonly ChannelOutlineEntry[];
}

export interface ChannelDocumentHeading {
  readonly level: 1 | 2 | 3 | 4 | 5 | 6;
  readonly title: string;
  /** 0-based UTF-16 character offset where this heading starts in the continuous document. */
  readonly docOffset: number;
  /** 0-based UTF-16 character offset where this heading line ends. */
  readonly docEnd: number;
}

export interface ChannelDocumentView {
  readonly channelId: string;
  /** Continuous Markdown text with all internal storage chunk boundaries hidden. */
  readonly text: string;
  /** Total UTF-16 character length of `text`. */
  readonly totalChars: number;
  /** True when older content exists before the current window. */
  readonly hasOlder: boolean;
  /** Legacy sequence cursor kept for rolling compatibility with older CLI builds. */
  readonly beforeCursor?: number;
  /** Canonical Base-62 position key for paging strictly before the earliest row in this window. */
  readonly beforePosition?: string;
  /** Tie-breaker block ID paired with `beforePosition` for `(position, messageId)` paging. */
  readonly beforeMessageId?: string;
  /** Earliest effective Base-62 position covered by this contiguous window. */
  readonly windowStartPosition?: string;
  /** Latest effective Base-62 position covered by this contiguous window. */
  readonly windowEndPosition?: string;
  /** Authoritative channel commit sequence head at the same PostgreSQL read snapshot. */
  readonly historyHeadSequence?: number;
  /** Authoritative channel content revision at the same PostgreSQL read snapshot. */
  readonly contentRevision?: number;
  /** Window-pinned revision and boundary token for safe offset addressing. */
  readonly windowToken?: DocumentWindowToken;
  /** Projected block spans and embedded transclusion mappings within `text`. */
  readonly blocks?: readonly ChannelDocumentBlockSpan[];
  /** Pure heading-tree outline projected directly from Markdown headings (zero separate storage). */
  readonly outline?: readonly ChannelDocumentHeading[];
}

export interface DocumentPatchWriteMeta {
  readonly windowToken?: DocumentWindowToken;
  readonly expectedRevision?: number;
  readonly opId?: string;
}

export type ChannelDocumentPatchRequest =
  | ({
      readonly mode: "patch";
      readonly oldText: string;
      readonly newText: string;
      readonly contextBefore?: string;
      readonly contextAfter?: string;
    } & DocumentPatchWriteMeta)
  | ({
      readonly mode: "insert_after";
      readonly anchorText: string;
      readonly text: string;
      readonly contextBefore?: string;
      readonly contextAfter?: string;
    } & DocumentPatchWriteMeta)
  | {
      readonly mode: "append";
      readonly text: string;
      readonly expectedRevision?: number;
      readonly opId?: string;
    }
  | ({
      readonly mode: "replace_range";
      readonly wholeBlock?: boolean;
      readonly range: DirectedDocumentRange;
      readonly text: string;
    } & DocumentPatchWriteMeta);

export interface DocumentTransactionSpanBase extends DocumentBlockEndpointPair {
  readonly source: UnifiedDocumentRef;
  readonly expectedRevision: number;
  readonly from: number;
  readonly to: number;
  readonly windowToken?: DocumentWindowToken;
  readonly expectedText: string;
}

export interface DocumentAttachmentRestoreEntry {
  readonly slot?: number;
  readonly blockId: string;
  readonly id: string;
  readonly objectKey: string;
  readonly contentHash: string;
  readonly size: number;
  readonly mimeType: string;
  readonly name: string;
}

export interface DocumentTransactionSpan extends DocumentTransactionSpanBase {
  readonly placementId?: string;
  /** The reference we actually selected through, independent of the Page offset. */
  readonly placement?: {
    readonly windowToken: DocumentWindowToken;
    readonly blockId: string;
    readonly tokenStart: number;
  };
  /** Legacy non-inline attachment IDs explicitly selected for deletion inside this Flow span. */
  readonly removeAttachmentIds?: readonly string[];
  /**
   * When true on a pure tail insertion (`from === to === totalChars`), creates a
   * new trailing block authored by the caller without modifying the previous tail
   * block (even when that tail block belongs to another author or is read-only).
   */
  readonly appendAtTail?: boolean;
}

export interface DocumentTransactionRequest {
  readonly opId: string;
  /** Ordered visible spans; `insertText` is inserted once at `spans[0]` and remaining spans delete `[from, to)`. */
  readonly spans: readonly DocumentTransactionSpan[];
  readonly insertText: string;
}

export interface DocumentInverseSpan extends DocumentTransactionSpanBase {
  readonly removeAttachmentIds?: readonly string[];
  readonly restoreText: string;
  /** Legacy attachment descriptors removed during the forward transaction, restored atomically on undo. */
  readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
}

export interface DocumentTransactionUndoToken {
  readonly transactionGroupId: string;
  readonly inverseSpans: readonly DocumentInverseSpan[];
}

export interface DocumentTransactionFlowBlockUpdate {
  readonly blockId: string;
  readonly entityVersion: number;
  readonly body: string;
  readonly sequence?: number;
  readonly position?: string | null;
  readonly editedAt: string;
  /** Full serialized `ChannelMessage` record for direct `channel-history-book` / stream store update. */
  readonly message?: Record<string, unknown>;
}

export interface DocumentFlowRefreshFields {
  readonly windowToken?: DocumentWindowToken;
  readonly blocks?: readonly ChannelDocumentBlockSpan[];
  /** Authoritative updated or newly-restored Flow blocks after commit. */
  readonly updatedBlocks?: readonly DocumentTransactionFlowBlockUpdate[];
  /** Flow block IDs subsumed/removed during this transaction. */
  readonly removedBlockIds?: readonly string[];
  /** All Flow block IDs whose pooled Yjs / LiveBlockEditor local cache MUST be evicted before focusing. */
  readonly evictBlockIds?: readonly string[];
  readonly focusBlockId?: string;
  readonly focusCharOffset?: number;
}

export interface DocumentTransactionSourceReceipt extends DocumentFlowRefreshFields {
  readonly source: UnifiedDocumentRef;
  readonly newRevision: number;
  readonly appliedFrom: number;
  readonly appliedTo: number;
  readonly totalChars: number;
  /** Authoritative whole-page Markdown body & metadata for Page sources after commit. */
  readonly pageBody?: string;
  readonly pageTitle?: string;
  readonly updatedAt?: string;
}

export interface DocumentTransactionResponse {
  readonly ok: true;
  readonly transactionGroupId: string;
  readonly opId: string;
  readonly reused?: boolean;
  readonly results: readonly DocumentTransactionSourceReceipt[];
  readonly undo: DocumentTransactionUndoToken;
}

export interface DocumentTransactionUndoRequest {
  readonly opId: string;
  readonly undo: DocumentTransactionUndoToken;
}

export interface ChannelDocumentPatchResponse extends DocumentFlowRefreshFields {
  readonly ok: true;
  readonly mode: ChannelDocumentPatchRequest["mode"];
  /** Continuous-document UTF-16 start offset of the applied change. */
  readonly appliedStart: number;
  /** Continuous-document UTF-16 end offset after applying the change. */
  readonly appliedEnd: number;
  /** Resulting window character length. */
  readonly totalChars: number;
  /** Number of underlying storage chunks mutated (1 for single-chunk, >1 for cross-chunk merge). */
  readonly mutatedChunks: number;
  readonly contentRevision?: number;
  readonly undo?: DocumentTransactionUndoToken;
}

export interface ChannelDocumentCursorRequest {
  readonly verb?: Extract<WorkingPresenceVerb, "reading" | "editing" | "writing">;
  /** Unique text excerpt in the continuous document to anchor the character cursor on. */
  readonly quote?: string;
  /** Optional 0-based UTF-16 character offset in the current continuous document window. */
  readonly docOffset?: number;
  /** Optional 0-based UTF-16 end character offset when highlighting a directed span. */
  readonly docEnd?: number;
  /** Optional window token binding `docOffset`/`docEnd` to the exact read window. */
  readonly windowToken?: DocumentWindowToken;
  /** Optional two-endpoint directed range (block-anchored or window-pinned). */
  readonly range?: DirectedDocumentRange;
  /** Optional single-line sanitized activity summary. */
  readonly object?: string;
}

const MAX_PATCH_TEXT_CHARS = 200_000;
const MAX_ID_LEN = 300;
const MAX_TRANSACTION_SPANS = 64;
const MAX_DOC_COMMENT_BODY_CHARS = 16_000;
const MAX_DOC_COMMENT_QUOTE_CHARS = 4_000;
const MAX_DOC_COMMENT_REPLIES = 200;
const MAX_CROSS_SOURCE_COMMENT_SPANS = 16;
const MAX_SPAN_REMOVE_ATTACHMENTS = 64;

const idStr = trimmedStr(MAX_ID_LEN);
const opIdStr = trimmedStr(200);
const nullableDocId = nullableId(MAX_ID_LEN);
const patchText = str(MAX_PATCH_TEXT_CHARS);
const anyPatchText = anyStr(MAX_PATCH_TEXT_CHARS);
const ctxText = anyStr(2_000);
const cursorVerb = oneOf(["reading", "editing", "writing"] as const);
const affinityDec = oneOf(["before", "after"] as const);
const commentStatusDec = oneOf(["open", "resolving", "resolved"] as const);
const attachmentIdStr = str(128, { pattern: /^[a-zA-Z0-9_-]+$/u });
const sha256Str = str(64, { pattern: /^[a-f0-9]{64}$/u });

const PATCH_CTX_SHAPE = { contextBefore: opt(ctxText), contextAfter: opt(ctxText) };
const BLOCK_ENDPOINTS_SHAPE = {
  startBlockId: opt(idStr),
  startCharOffset: opt(nonNegInt),
  endBlockId: opt(idStr),
  endCharOffset: opt(nonNegInt),
};

export function parseDocumentWindowToken(value: unknown): DocumentWindowToken | undefined {
  const token = decodeRecord(value, {
    contentRevision: nonNegInt,
    firstBlockId: nullableDocId,
    lastBlockId: nullableDocId,
    totalChars: nonNegInt,
  });
  return token && (token.firstBlockId === null) === (token.lastBlockId === null) ? token : undefined;
}

export function parseUnifiedDocumentRef(value: unknown): UnifiedDocumentRef | undefined {
  const rec = asRecord(value);
  if (!rec) return undefined;
  if (rec.kind === "flow") {
    const channelId = idStr(rec.channelId);
    return channelId ? { kind: "flow", channelId } : undefined;
  }
  if (rec.kind === "page") {
    const parsed = decodeRecord(rec, { spaceId: idStr, pageId: idStr, sectionSlug: opt(idStr) });
    return parsed ? { kind: "page", ...parsed } : undefined;
  }
  return undefined;
}

export function parseDocumentEndpoint(value: unknown): DocumentEndpoint | undefined {
  const ep = decodeRecord(value, {
    blockId: opt(idStr),
    charOffset: opt(nonNegInt),
    docOffset: opt(nonNegInt),
    affinity: opt(affinityDec),
  });
  if (!ep) return undefined;
  if (ep.blockId !== undefined && ep.charOffset === undefined) return undefined;
  if (ep.blockId === undefined && ep.docOffset === undefined) return undefined;
  return ep;
}

export function parseDirectedDocumentRange(value: unknown): DirectedDocumentRange | undefined {
  return decodeRecord(value, {
    anchor: parseDocumentEndpoint,
    focus: parseDocumentEndpoint,
    windowToken: opt(parseDocumentWindowToken),
    quote: opt(anyPatchText),
    ...PATCH_CTX_SHAPE,
  });
}

const PATCH_META_SHAPE = {
  windowToken: opt(parseDocumentWindowToken),
  expectedRevision: opt(nonNegInt),
  opId: opt(opIdStr),
};

export function parseChannelDocumentPatchRequest(value: unknown): ChannelDocumentPatchRequest | undefined {
  const rec = asRecord(value);
  if (!rec || typeof rec.mode !== "string") return undefined;
  const meta = decodeRecord(rec, PATCH_META_SHAPE);
  if (!meta) return undefined;
  if (rec.mode === "patch") {
    const p = decodeRecord(rec, { oldText: patchText, newText: anyPatchText, ...PATCH_CTX_SHAPE });
    return p ? { mode: "patch", ...p, ...meta } : undefined;
  }
  if (rec.mode === "insert_after") {
    const p = decodeRecord(rec, { anchorText: patchText, text: patchText, ...PATCH_CTX_SHAPE });
    return p ? { mode: "insert_after", ...p, ...meta } : undefined;
  }
  if (rec.mode === "append") {
    const text = patchText(rec.text);
    return text && text.trim().length > 0 ? { mode: "append", text, ...meta } : undefined;
  }
  if (rec.mode === "replace_range") {
    const p = decodeRecord(rec, { range: parseDirectedDocumentRange, text: anyPatchText, wholeBlock: opt(bool) });
    if (!p) return undefined;
    return { mode: "replace_range", range: p.range, text: p.text, ...(p.wholeBlock ? { wholeBlock: true } : {}), ...meta };
  }
  return undefined;
}

export function parseChannelDocumentCursorRequest(value: unknown): ChannelDocumentCursorRequest | undefined {
  const p = decodeRecord(value, {
    verb: opt(cursorVerb),
    quote: opt(str(4_000)),
    docOffset: opt(nonNegInt),
    docEnd: opt(nonNegInt),
    windowToken: opt(parseDocumentWindowToken),
    range: opt(parseDirectedDocumentRange),
    object: opt(trimmedStr(160)),
  });
  if (!p) return undefined;
  if (p.docEnd !== undefined && p.docOffset !== undefined && p.docEnd < p.docOffset) return undefined;
  if (p.quote === undefined && p.docOffset === undefined && !p.range) return undefined;
  return { ...p, verb: p.verb ?? "reading" };
}

export function parseCrossSourceCommentSpan(raw: unknown): CrossSourceCommentSpan | undefined {
  const rec = asRecord(raw);
  const p = decodeRecord(rec, {
    source: parseUnifiedDocumentRef,
    expectedRevision: nonNegInt,
    startBlockId: opt(idStr),
    startCharOffset: nonNegInt,
    endBlockId: opt(idStr),
    endCharOffset: nonNegInt,
    quote: anyStr(MAX_DOC_COMMENT_QUOTE_CHARS),
  });
  if (!p || !rec) return undefined;
  if (p.source.kind === "flow" && !p.startBlockId) return undefined;
  if (p.source.kind === "page" && p.endCharOffset < p.startCharOffset) return undefined;
  if (p.source.kind === "flow" && (!p.endBlockId || p.endBlockId === p.startBlockId) && p.endCharOffset < p.startCharOffset) {
    return undefined;
  }
  let placement: CrossSourceCommentSpan["placement"];
  if (rec.placement !== undefined) {
    if (p.source.kind !== "page") return undefined;
    placement = decodeRecord(rec.placement, { blockId: idStr, tokenStart: nonNegInt });
    if (!placement) return undefined;
  }
  return {
    ...p,
    ...(placement ? { placement } : {}),
    ...(asRecord(rec.passage)?.kind === "detached" ? { passage: { kind: "detached" as const } } : {}),
  };
}

const crossSourceSpansDec = arr(parseCrossSourceCommentSpan, { min: 1, max: MAX_CROSS_SOURCE_COMMENT_SPANS });

const parseAttachmentRestoreEntry = (raw: unknown): DocumentAttachmentRestoreEntry | undefined =>
  decodeRecord(raw, {
    blockId: idStr,
    id: idStr,
    objectKey: trimmedStr(2_000),
    contentHash: trimmedStr(128),
    size: nonNegInt,
    mimeType: trimmedStr(300),
    name: trimmedStr(1_000),
    slot: opt(posInt),
  });

function parseCommentAuthor(raw: Record<string, unknown>, authorLabel: string): CommentAuthor {
  if (raw.authorKind !== "agent") return { authorKind: "user", authorLabel };
  const authorInstanceId = nullableDocId(raw.authorInstanceId);
  return { authorKind: "agent", authorLabel, ...(authorInstanceId ? { authorInstanceId } : {}) };
}

function parseCommentReply(raw: unknown): ChannelDocumentCommentReply | undefined {
  const rec = asRecord(raw);
  const p = decodeRecord(rec, {
    id: str(128),
    body: str(MAX_DOC_COMMENT_BODY_CHARS),
    authorLabel: str(160),
    createdAt: str(64),
  });
  if (!p || !rec) return undefined;
  const authorUserId = rec.authorKind === "user" ? nullableDocId(rec.authorUserId) : undefined;
  return {
    id: p.id,
    body: p.body,
    ...parseCommentAuthor(rec, p.authorLabel),
    ...(authorUserId ? { authorUserId } : {}),
    createdAt: p.createdAt,
  };
}

export function parseChannelDocumentCommentPayload(raw: unknown): ChannelDocumentCommentPayload | undefined {
  const rec = asRecord(raw);
  const p = decodeRecord(rec, {
    charStart: nonNegInt,
    charEnd: nonNegInt,
    endChunkId: opt(idStr),
    endCharOffset: opt(nonNegInt),
    quote: anyStr(MAX_DOC_COMMENT_QUOTE_CHARS),
    body: str(MAX_DOC_COMMENT_BODY_CHARS),
    authorLabel: str(160),
    createdAt: str(64),
    status: commentStatusDec,
    sourceSpans: opt(crossSourceSpansDec),
  });
  if (!p || !rec || p.charEnd < p.charStart) return undefined;
  const resolvedAt = str(64)(rec.resolvedAt);
  const resolvedBy = str(160)(rec.resolvedBy);
  const replies = filterArr(parseCommentReply, MAX_DOC_COMMENT_REPLIES)(rec.replies) ?? [];
  const crossSource = rec.crossSource === true || Boolean(p.sourceSpans?.some((s) => s.source.kind === "page"));
  const rawPassage = asRecord(rec.passage);
  const passage = rawPassage?.kind === "detached"
    ? { kind: "detached" as const }
    : rawPassage?.kind === "tree"
      ? (() => {
          const t = decodeRecord(rawPassage, { from: nonNegInt, to: nonNegInt });
          return t && t.to > t.from ? { kind: "tree" as const, ...t } : undefined;
        })()
      : undefined;
  return {
    ...(passage ? { passage } : {}),
    charStart: p.charStart,
    charEnd: p.charEnd,
    ...(p.endChunkId ? { endChunkId: p.endChunkId } : {}),
    ...(p.endCharOffset !== undefined ? { endCharOffset: p.endCharOffset } : {}),
    quote: p.quote,
    body: p.body,
    status: p.status,
    ...parseCommentAuthor(rec, p.authorLabel),
    createdAt: p.createdAt,
    ...(resolvedAt ? { resolvedAt } : {}),
    ...(resolvedBy ? { resolvedBy } : {}),
    ...(p.sourceSpans ? { sourceSpans: p.sourceSpans } : {}),
    ...(crossSource ? { crossSource: true } : {}),
    replies,
  };
}

function parseOptionalBlockEndpoints(value: Record<string, unknown>): DocumentBlockEndpointPair | undefined {
  const ep = decodeRecord(value, BLOCK_ENDPOINTS_SHAPE);
  if (!ep) return undefined;
  if ((ep.startBlockId !== undefined) !== (ep.startCharOffset !== undefined)) return undefined;
  if ((ep.endBlockId !== undefined) !== (ep.endCharOffset !== undefined)) return undefined;
  return ep;
}

const parseCommentUpload = (item: unknown): DocumentCommentUpload | undefined =>
  decodeRecord(item, {
    attachmentId: attachmentIdStr,
    intentId: str(200),
    contentHash: sha256Str,
    mimeType: str(200),
    name: str(512),
    encodedBytes: posInt,
  });

function parseCommentInput(value: Record<string, unknown>) {
  const uploads = value.attachments === undefined
    ? []
    : arr(parseCommentUpload, { max: 16 })(value.attachments);
  if (!uploads) return undefined;
  const ids = new Set<string>();
  for (const u of uploads) {
    if (ids.has(u.attachmentId)) return undefined;
    ids.add(u.attachmentId);
  }
  const body = anyStr(MAX_DOC_COMMENT_BODY_CHARS)(value.body)?.trim();
  if (body === undefined || (!body && !uploads.length)) return undefined;
  return { body, ...(uploads.length ? { attachments: uploads } : {}) };
}

export function parseChannelDocumentCommentCreateRequest(
  value: unknown,
): ChannelDocumentCommentCreateRequest | undefined {
  const rec = asRecord(value);
  if (!rec) return undefined;
  const entry = parseCommentInput(rec);
  const p = decodeRecord(rec, {
    quote: opt(str(MAX_DOC_COMMENT_QUOTE_CHARS)),
    docStart: opt(nonNegInt),
    docEnd: opt(nonNegInt),
    windowToken: opt(parseDocumentWindowToken),
    range: opt(parseDirectedDocumentRange),
    sourceSpans: opt(crossSourceSpansDec),
    ...PATCH_CTX_SHAPE,
  });
  const blockEndpoints = parseOptionalBlockEndpoints(rec);
  if (!entry || !p || !blockEndpoints) return undefined;
  if (p.docEnd !== undefined && p.docEnd < (p.docStart ?? 0)) return undefined;
  if (p.quote === undefined && p.docStart === undefined && !p.range && !blockEndpoints.startBlockId && !p.sourceSpans) {
    return undefined;
  }
  return { ...p, ...blockEndpoints, ...entry };
}

export function parseChannelDocumentCommentUpdateRequest(
  value: unknown,
): ChannelDocumentCommentUpdateRequest | undefined {
  const rec = asRecord(value);
  if (!rec || typeof rec.action !== "string") return undefined;
  if (rec.action === "resolve" || rec.action === "resolving" || rec.action === "reopen") {
    return { action: rec.action };
  }
  if (rec.action === "delete") {
    if (rec.source === "annotation") {
      const version = posInt(rec.version);
      return version ? { action: "delete", source: "annotation", version } : undefined;
    }
    if (rec.source !== "message") return undefined;
    const entries = arr(
      (e) => decodeRecord(e, { id: idStr, version: posInt }),
      { min: 1, max: MAX_DOC_COMMENT_REPLIES + 1 },
    )(rec.entries);
    return entries ? { action: "delete", source: "message", entries } : undefined;
  }
  if (rec.action === "reply") {
    const entry = parseCommentInput(rec);
    return entry ? { action: "reply", ...entry } : undefined;
  }
  if (rec.action === "crystallize") {
    if (rec.to === undefined) return { action: "crystallize" };
    const to = trimmedStr(160)(rec.to);
    return to ? { action: "crystallize", to } : undefined;
  }
  return undefined;
}

function parseTransactionSpanCommon(value: unknown): DocumentTransactionSpan | undefined {
  const rec = asRecord(value);
  const p = decodeRecord(rec, {
    source: parseUnifiedDocumentRef,
    placementId: opt(idStr),
    expectedRevision: nonNegInt,
    from: nonNegInt,
    to: nonNegInt,
    windowToken: opt(parseDocumentWindowToken),
    appendAtTail: opt(bool),
    expectedText: anyPatchText,
  });
  if (!p || !rec || p.to < p.from) return undefined;
  if (p.appendAtTail === true && p.source.kind !== "flow") return undefined;
  let placement: DocumentTransactionSpan["placement"];
  if (rec.placement !== undefined) {
    if (p.source.kind !== "page") return undefined;
    const pl = decodeRecord(rec.placement, {
      blockId: idStr,
      tokenStart: nonNegInt,
      windowToken: parseDocumentWindowToken,
    });
    if (!pl || !pl.windowToken.firstBlockId) return undefined;
    placement = pl;
  }
  const blockEndpoints = parseOptionalBlockEndpoints(rec);
  if (!blockEndpoints) return undefined;
  let removeAttachmentIds: string[] | undefined;
  if (rec.removeAttachmentIds !== undefined) {
    if (p.source.kind !== "flow") return undefined;
    const parsedIds = arr(idStr, { max: MAX_SPAN_REMOVE_ATTACHMENTS })(rec.removeAttachmentIds);
    if (!parsedIds) return undefined;
    removeAttachmentIds = [...new Set(parsedIds)];
  }
  return {
    source: p.source,
    ...(p.placementId ? { placementId: p.placementId } : {}),
    ...(placement ? { placement } : {}),
    expectedRevision: p.expectedRevision,
    from: p.from,
    to: p.to,
    ...(p.windowToken ? { windowToken: p.windowToken } : {}),
    ...blockEndpoints,
    ...(removeAttachmentIds?.length ? { removeAttachmentIds } : {}),
    ...(p.appendAtTail ? { appendAtTail: true } : {}),
    expectedText: p.expectedText,
  };
}

export function parseDocumentTransactionRequest(value: unknown): DocumentTransactionRequest | undefined {
  return decodeRecord(value, {
    opId: opIdStr,
    spans: arr(parseTransactionSpanCommon, { min: 1, max: MAX_TRANSACTION_SPANS }),
    insertText: anyPatchText,
  });
}

const parseInverseSpan = (item: unknown): DocumentInverseSpan | undefined => {
  const rec = asRecord(item);
  const common = parseTransactionSpanCommon(rec);
  const extra = decodeRecord(rec, {
    restoreText: anyPatchText,
    restoreAttachments: opt(arr(parseAttachmentRestoreEntry, { max: MAX_SPAN_REMOVE_ATTACHMENTS })),
  });
  if (!common || !extra) return undefined;
  return {
    ...common,
    restoreText: extra.restoreText,
    ...(extra.restoreAttachments?.length ? { restoreAttachments: extra.restoreAttachments } : {}),
  };
};

export function parseDocumentTransactionUndoRequest(value: unknown): DocumentTransactionUndoRequest | undefined {
  return decodeRecord(value, {
    opId: opIdStr,
    undo: (u) => decodeRecord(u, {
      transactionGroupId: opIdStr,
      inverseSpans: arr(parseInverseSpan, { min: 1, max: MAX_TRANSACTION_SPANS }),
    }),
  });
}

const FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})/u;

function parseAtxHeadingLine(
  line: string,
): { readonly level: 1 | 2 | 3 | 4 | 5 | 6; readonly title: string } | null {
  let idx = 0;
  let indent = 0;
  while (indent < 3 && idx < line.length && (line[idx] === " " || line[idx] === "\t")) {
    idx += 1;
    indent += 1;
  }
  const hashStart = idx;
  while (idx < line.length && idx - hashStart < 6 && line[idx] === "#") {
    idx += 1;
  }
  const level = idx - hashStart;
  if (level === 0 || idx >= line.length || (line[idx] !== " " && line[idx] !== "\t")) {
    return null;
  }
  while (idx < line.length && (line[idx] === " " || line[idx] === "\t")) {
    idx += 1;
  }
  let end = line.length;
  while (end > idx && line[end - 1] === "#") {
    end -= 1;
  }
  while (end > idx && (line[end - 1] === " " || line[end - 1] === "\t")) {
    end -= 1;
  }
  const title = line.slice(idx, end).trim();
  if (!title) return null;
  return { level: level as 1 | 2 | 3 | 4 | 5 | 6, title };
}

export interface MarkdownFenceTracker {
  activeFenceChar: string | null;
  activeFenceLen: number;
}

/**
 * Advances fence state by one line and returns an ATX heading `{ level, title, lineLength }`
 * iff the line is outside any fenced code block (including fences opened in an earlier chunk!).
 */
export function scanMarkdownHeadingLine(
  rawLine: string,
  fenceState: MarkdownFenceTracker,
): { readonly level: 1 | 2 | 3 | 4 | 5 | 6; readonly title: string; readonly lineLength: number } | null {
  const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
  const fenceMatch = FENCE_OPEN_RE.exec(line);
  if (fenceMatch) {
    const marker = fenceMatch[1]!;
    const fenceChar = marker[0]!;
    if (fenceState.activeFenceChar === null) {
      fenceState.activeFenceChar = fenceChar;
      fenceState.activeFenceLen = marker.length;
    } else if (
      fenceChar === fenceState.activeFenceChar &&
      marker.length >= fenceState.activeFenceLen &&
      line.trim().length === marker.length
    ) {
      fenceState.activeFenceChar = null;
      fenceState.activeFenceLen = 0;
    }
    return null;
  }
  if (fenceState.activeFenceChar !== null) return null;
  const heading = parseAtxHeadingLine(line);
  if (!heading) return null;
  return { level: heading.level, title: heading.title, lineLength: line.length };
}

/**
 * Projects a live hierarchical outline directly from Markdown ATX headings in
 * continuous document text, skipping fenced code blocks so shell/Python comments
 * never leak into the heading tree. Zero separate storage required.
 */
export function extractChannelDocumentOutline(text: string): ChannelDocumentHeading[] {
  if (!text) return [];
  const headings: ChannelDocumentHeading[] = [];
  const fenceState: MarkdownFenceTracker = { activeFenceChar: null, activeFenceLen: 0 };
  let offset = 0;

  while (offset <= text.length) {
    const newlineIdx = text.indexOf("\n", offset);
    const lineEnd = newlineIdx === -1 ? text.length : newlineIdx;
    const rawLine = text.slice(offset, lineEnd);
    const heading = scanMarkdownHeadingLine(rawLine, fenceState);
    if (heading) {
      headings.push({
        level: heading.level,
        title: heading.title,
        docOffset: offset,
        docEnd: offset + heading.lineLength,
      });
    }

    if (newlineIdx === -1) break;
    offset = newlineIdx + 1;
  }
  return headings;
}

const INLINE_COMMENT_OR_NORN_FENCE_RE = /^[ \t]*```(?:comment|norn)\b/u;

/**
 * Strips common inline Markdown formatting from an ATX heading title so the
 * projected Table of Contents reads like rendered prose while preserving code
 * identifiers (including underscores inside snake_case names).
 */
export function plainOutlineHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^[\]]*)\]\([^()]*\)/gu, "$1")
    .replace(/\[([^[\]]+)\]\([^()]*\)/gu, "$1")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/\*\*([^*]+)\*\*/gu, "$1")
    .replace(/__([^_]+)__/gu, "$1")
    .replace(/~~([^~]+)~~/gu, "$1")
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/gu, "$1$2")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * True when a raw Channel message body + metadata may contribute headings to
 * the projected Table of Contents (skipping empty bodies, inline comment/norn
 * fences, system facts, events, and channel activity rows).
 */
export function isOutlineEligibleChannelBody(
  body: string,
  metadata?: Record<string, unknown> | null,
): boolean {
  if (!body) return false;
  if (INLINE_COMMENT_OR_NORN_FENCE_RE.test(body)) return false;
  if (metadata && isPlainRecord(metadata)) {
    if (metadata.provenance === "system_fact" || metadata.isEvent === true) return false;
    if (isPlainRecord(metadata.channelActivity)) return false;
  }
  return true;
}
