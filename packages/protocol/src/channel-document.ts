import type { ChannelAttachment } from "./authority-runtime.js";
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

const VALID_DOC_CURSOR_VERBS = new Set(["reading", "editing", "writing"]);
const MAX_PATCH_TEXT_CHARS = 200_000;
const MAX_ID_LEN = 300;
const MAX_TRANSACTION_SPANS = 64;

function parseBoundedText(raw: unknown, maxLen: number, allowEmpty = false): string | undefined {
  if (typeof raw !== "string" || raw.length > maxLen) return undefined;
  if (!allowEmpty && raw.length === 0) return undefined;
  return raw;
}

function parseNonNegInt(raw: unknown): number | undefined {
  if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw < 0) return undefined;
  return raw;
}

function parseNullableId(raw: unknown): string | null | undefined {
  if (raw === null) return null;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_ID_LEN) return undefined;
  return trimmed;
}

export function parseDocumentWindowToken(value: unknown): DocumentWindowToken | undefined {
  if (!isPlainRecord(value)) return undefined;
  const contentRevision = parseNonNegInt(value.contentRevision);
  const totalChars = parseNonNegInt(value.totalChars);
  const firstBlockId = parseNullableId(value.firstBlockId);
  const lastBlockId = parseNullableId(value.lastBlockId);
  if (
    contentRevision === undefined ||
    totalChars === undefined ||
    firstBlockId === undefined ||
    lastBlockId === undefined
  ) {
    return undefined;
  }
  if ((firstBlockId === null) !== (lastBlockId === null)) return undefined;
  return {
    contentRevision,
    firstBlockId,
    lastBlockId,
    totalChars,
  };
}

export function parseUnifiedDocumentRef(value: unknown): UnifiedDocumentRef | undefined {
  if (!isPlainRecord(value) || typeof value.kind !== "string") return undefined;
  if (value.kind === "flow") {
    const channelId = parseBoundedText(value.channelId, MAX_ID_LEN)?.trim();
    if (!channelId) return undefined;
    return { kind: "flow", channelId };
  }
  if (value.kind === "page") {
    const spaceId = parseBoundedText(value.spaceId, MAX_ID_LEN)?.trim();
    const pageId = parseBoundedText(value.pageId, MAX_ID_LEN)?.trim();
    if (!spaceId || !pageId) return undefined;
    const sectionSlug = value.sectionSlug === undefined
      ? undefined
      : parseBoundedText(value.sectionSlug, MAX_ID_LEN)?.trim();
    if (value.sectionSlug !== undefined && !sectionSlug) return undefined;
    return {
      kind: "page",
      spaceId,
      pageId,
      ...(sectionSlug ? { sectionSlug } : {}),
    };
  }
  return undefined;
}

export function parseDocumentEndpoint(value: unknown): DocumentEndpoint | undefined {
  if (!isPlainRecord(value)) return undefined;
  const blockId = value.blockId === undefined ? undefined : parseBoundedText(value.blockId, MAX_ID_LEN)?.trim();
  if (value.blockId !== undefined && !blockId) return undefined;
  const charOffset = value.charOffset === undefined ? undefined : parseNonNegInt(value.charOffset);
  if (value.charOffset !== undefined && charOffset === undefined) return undefined;
  const docOffset = value.docOffset === undefined ? undefined : parseNonNegInt(value.docOffset);
  if (value.docOffset !== undefined && docOffset === undefined) return undefined;
  if (blockId !== undefined && charOffset === undefined) return undefined;
  if (blockId === undefined && docOffset === undefined) return undefined;
  const affinity = value.affinity === undefined
    ? undefined
    : value.affinity === "before" || value.affinity === "after"
      ? value.affinity
      : null;
  if (affinity === null) return undefined;
  return {
    ...(blockId !== undefined ? { blockId } : {}),
    ...(charOffset !== undefined ? { charOffset } : {}),
    ...(docOffset !== undefined ? { docOffset } : {}),
    ...(affinity !== undefined ? { affinity } : {}),
  };
}

function parsePatchContext(
  value: Record<string, unknown>,
): { readonly contextBefore?: string; readonly contextAfter?: string } | null {
  const before = value.contextBefore === undefined ? undefined : parseBoundedText(value.contextBefore, 2_000, true);
  const after = value.contextAfter === undefined ? undefined : parseBoundedText(value.contextAfter, 2_000, true);
  if ((value.contextBefore !== undefined && before === undefined) || (value.contextAfter !== undefined && after === undefined)) {
    return null;
  }
  return {
    ...(before !== undefined ? { contextBefore: before } : {}),
    ...(after !== undefined ? { contextAfter: after } : {}),
  };
}

export function parseDirectedDocumentRange(value: unknown): DirectedDocumentRange | undefined {
  if (!isPlainRecord(value)) return undefined;
  const anchor = parseDocumentEndpoint(value.anchor);
  const focus = parseDocumentEndpoint(value.focus);
  if (!anchor || !focus) return undefined;
  const windowToken = value.windowToken === undefined ? undefined : parseDocumentWindowToken(value.windowToken);
  if (value.windowToken !== undefined && !windowToken) return undefined;
  const quote = value.quote === undefined ? undefined : parseBoundedText(value.quote, MAX_PATCH_TEXT_CHARS, true);
  if (value.quote !== undefined && quote === undefined) return undefined;
  const ctx = parsePatchContext(value);
  if (!ctx) return undefined;
  return {
    anchor,
    focus,
    ...(windowToken ? { windowToken } : {}),
    ...(quote !== undefined ? { quote } : {}),
    ...ctx,
  };
}

function parsePatchOptionalMeta(value: Record<string, unknown>): {
  readonly windowToken?: DocumentWindowToken;
  readonly expectedRevision?: number;
  readonly opId?: string;
} | null {
  const windowToken = value.windowToken === undefined ? undefined : parseDocumentWindowToken(value.windowToken);
  if (value.windowToken !== undefined && !windowToken) return null;
  const expectedRevision = value.expectedRevision === undefined ? undefined : parseNonNegInt(value.expectedRevision);
  if (value.expectedRevision !== undefined && expectedRevision === undefined) return null;
  const opId = value.opId === undefined ? undefined : parseBoundedText(value.opId, 200)?.trim();
  if (value.opId !== undefined && !opId) return null;
  return {
    ...(windowToken ? { windowToken } : {}),
    ...(expectedRevision !== undefined ? { expectedRevision } : {}),
    ...(opId ? { opId } : {}),
  };
}

export function parseChannelDocumentPatchRequest(value: unknown): ChannelDocumentPatchRequest | undefined {
  if (!isPlainRecord(value) || typeof value.mode !== "string") return undefined;
  const meta = parsePatchOptionalMeta(value);
  if (!meta) return undefined;
  if (value.mode === "patch") {
    const oldText = parseBoundedText(value.oldText, MAX_PATCH_TEXT_CHARS);
    const newText = parseBoundedText(value.newText, MAX_PATCH_TEXT_CHARS, true);
    const ctx = parsePatchContext(value);
    if (oldText === undefined || newText === undefined || !ctx) return undefined;
    return { mode: "patch", oldText, newText, ...ctx, ...meta };
  }
  if (value.mode === "insert_after") {
    const anchorText = parseBoundedText(value.anchorText, MAX_PATCH_TEXT_CHARS);
    const text = parseBoundedText(value.text, MAX_PATCH_TEXT_CHARS);
    const ctx = parsePatchContext(value);
    if (anchorText === undefined || text === undefined || !ctx) return undefined;
    return { mode: "insert_after", anchorText, text, ...ctx, ...meta };
  }
  if (value.mode === "append") {
    const text = parseBoundedText(value.text, MAX_PATCH_TEXT_CHARS);
    if (text === undefined || text.trim().length === 0) return undefined;
    return { mode: "append", text, ...meta };
  }
  if (value.mode === "replace_range") {
    const range = parseDirectedDocumentRange(value.range);
    const text = parseBoundedText(value.text, MAX_PATCH_TEXT_CHARS, true);
    if (!range || text === undefined) return undefined;
    if (value.wholeBlock !== undefined && typeof value.wholeBlock !== "boolean") return undefined;
    return { mode: "replace_range", range, text, ...(value.wholeBlock ? { wholeBlock: true } : {}), ...meta };
  }
  return undefined;
}

function parseOptionalWindowAndRange(
  value: Record<string, unknown>,
): { windowToken?: DocumentWindowToken; range?: DirectedDocumentRange } | null {
  const windowToken = value.windowToken === undefined ? undefined : parseDocumentWindowToken(value.windowToken);
  if (value.windowToken !== undefined && !windowToken) return null;
  const range = value.range === undefined ? undefined : parseDirectedDocumentRange(value.range);
  if (value.range !== undefined && !range) return null;
  return {
    ...(windowToken ? { windowToken } : {}),
    ...(range ? { range } : {}),
  };
}

export function parseChannelDocumentCursorRequest(value: unknown): ChannelDocumentCursorRequest | undefined {
  if (!isPlainRecord(value)) return undefined;
  const verb = value.verb === undefined ? "reading" : value.verb;
  if (typeof verb !== "string" || !VALID_DOC_CURSOR_VERBS.has(verb)) return undefined;
  const quote = value.quote === undefined ? undefined : value.quote;
  if (quote !== undefined && (typeof quote !== "string" || quote.length === 0 || quote.length > 4_000)) {
    return undefined;
  }
  const docOffset = value.docOffset === undefined ? undefined : parseNonNegInt(value.docOffset);
  if (value.docOffset !== undefined && docOffset === undefined) return undefined;
  const docEnd = value.docEnd === undefined ? undefined : parseNonNegInt(value.docEnd);
  if (value.docEnd !== undefined && (docEnd === undefined || (docOffset !== undefined && docEnd < docOffset))) {
    return undefined;
  }
  const windowAndRange = parseOptionalWindowAndRange(value);
  if (!windowAndRange) return undefined;
  if (quote === undefined && docOffset === undefined && !windowAndRange.range) return undefined;
  const object = value.object === undefined ? undefined : value.object;
  if (object !== undefined && (typeof object !== "string" || object.trim().length === 0 || object.length > 160)) {
    return undefined;
  }
  return {
    verb: verb as "reading" | "editing" | "writing",
    ...(quote !== undefined ? { quote } : {}),
    ...(docOffset !== undefined ? { docOffset } : {}),
    ...(docEnd !== undefined ? { docEnd } : {}),
    ...windowAndRange,
    ...(object !== undefined ? { object: object.trim() } : {}),
  };
}

const MAX_DOC_COMMENT_BODY_CHARS = 16_000;
const MAX_DOC_COMMENT_QUOTE_CHARS = 4_000;
const MAX_DOC_COMMENT_REPLIES = 200;
const MAX_CROSS_SOURCE_COMMENT_SPANS = 16;
const MAX_SPAN_REMOVE_ATTACHMENTS = 64;

export function parseCrossSourceCommentSpan(raw: unknown): CrossSourceCommentSpan | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const source = parseUnifiedDocumentRef(raw.source);
  const expectedRevision = parseNonNegInt(raw.expectedRevision);
  const startCharOffset = parseNonNegInt(raw.startCharOffset);
  const endCharOffset = parseNonNegInt(raw.endCharOffset);
  const quote = parseBoundedText(raw.quote, MAX_DOC_COMMENT_QUOTE_CHARS, true);
  if (!source || expectedRevision === undefined || startCharOffset === undefined || endCharOffset === undefined || quote === undefined) {
    return undefined;
  }
  const startBlockId = raw.startBlockId === undefined ? undefined : parseBoundedText(raw.startBlockId, MAX_ID_LEN)?.trim();
  const endBlockId = raw.endBlockId === undefined ? undefined : parseBoundedText(raw.endBlockId, MAX_ID_LEN)?.trim();
  if ((raw.startBlockId !== undefined && !startBlockId) || (raw.endBlockId !== undefined && !endBlockId)) {
    return undefined;
  }
  if (source.kind === "flow" && !startBlockId) return undefined;
  if (source.kind === "page" && endCharOffset < startCharOffset) return undefined;
  if (source.kind === "flow" && (!endBlockId || endBlockId === startBlockId) && endCharOffset < startCharOffset) {
    return undefined;
  }
  let placement: CrossSourceCommentSpan["placement"];
  if (raw.placement !== undefined) {
    if (source.kind !== "page" || !isPlainRecord(raw.placement)) return undefined;
    const blockId = parseBoundedText(raw.placement.blockId, MAX_ID_LEN)?.trim();
    const tokenStart = parseNonNegInt(raw.placement.tokenStart);
    if (!blockId || tokenStart === undefined) return undefined;
    placement = { blockId, tokenStart };
  }
  return {
    source,
    expectedRevision,
    ...(startBlockId ? { startBlockId } : {}),
    startCharOffset,
    ...(endBlockId ? { endBlockId } : {}),
    endCharOffset,
    quote,
    ...(placement ? { placement } : {}),
    ...(isPlainRecord(raw.passage) && raw.passage.kind === "detached" ? { passage: { kind: "detached" as const } } : {}),
  };
}

function parseOptionalCrossSourceSpans(raw: unknown): readonly CrossSourceCommentSpan[] | undefined | null {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_CROSS_SOURCE_COMMENT_SPANS) return null;
  const spans: CrossSourceCommentSpan[] = [];
  for (const item of raw) {
    const parsed = parseCrossSourceCommentSpan(item);
    if (!parsed) return null;
    spans.push(parsed);
  }
  return spans;
}

function parseAttachmentRestoreEntry(raw: unknown): DocumentAttachmentRestoreEntry | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const blockId = parseBoundedText(raw.blockId, MAX_ID_LEN)?.trim();
  const id = parseBoundedText(raw.id, MAX_ID_LEN)?.trim();
  const objectKey = parseBoundedText(raw.objectKey, 2_000)?.trim();
  const contentHash = parseBoundedText(raw.contentHash, 128)?.trim();
  const size = parseNonNegInt(raw.size);
  const mimeType = parseBoundedText(raw.mimeType, 300)?.trim();
  const name = parseBoundedText(raw.name, 1_000)?.trim();
  if (!blockId || !id || !objectKey || !contentHash || size === undefined || !mimeType || !name) return undefined;
  const slot = parseNonNegInt(raw.slot);
  if (raw.slot !== undefined && !slot) return undefined;
  return { blockId, id, objectKey, contentHash, size, mimeType, name, ...(slot ? { slot } : {}) };
}

function parseCommentAuthor(raw: Record<string, unknown>, authorLabel: string): CommentAuthor {
  if (raw.authorKind !== "agent") return { authorKind: "user", authorLabel };
  const authorInstanceId = parseNullableId(raw.authorInstanceId);
  return { authorKind: "agent", authorLabel, ...(authorInstanceId ? { authorInstanceId } : {}) };
}

function parseCommentReply(raw: unknown): ChannelDocumentCommentReply | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const id = parseBoundedText(raw.id, 128);
  const body = parseBoundedText(raw.body, MAX_DOC_COMMENT_BODY_CHARS);
  const authorLabel = parseBoundedText(raw.authorLabel, 160);
  const createdAt = parseBoundedText(raw.createdAt, 64);
  if (!id || !body || !authorLabel || !createdAt) return undefined;
  const authorUserId = raw.authorKind === "user" && parseNullableId(raw.authorUserId);
  return {
    id,
    body,
    ...parseCommentAuthor(raw, authorLabel),
    ...(authorUserId ? { authorUserId } : {}),
    createdAt,
  };
}

export function parseChannelDocumentCommentPayload(raw: unknown): ChannelDocumentCommentPayload | undefined {
  if (!isPlainRecord(raw)) return undefined;
  if (typeof raw.charStart !== "number" || !Number.isSafeInteger(raw.charStart) || raw.charStart < 0) {
    return undefined;
  }
  if (typeof raw.charEnd !== "number" || !Number.isSafeInteger(raw.charEnd) || raw.charEnd < raw.charStart) {
    return undefined;
  }
  const endChunkId = raw.endChunkId === undefined ? undefined : parseBoundedText(raw.endChunkId, MAX_ID_LEN)?.trim();
  if (raw.endChunkId !== undefined && !endChunkId) return undefined;
  const endCharOffset = raw.endCharOffset === undefined ? undefined : parseNonNegInt(raw.endCharOffset);
  if (raw.endCharOffset !== undefined && endCharOffset === undefined) return undefined;
  const quote = parseBoundedText(raw.quote, MAX_DOC_COMMENT_QUOTE_CHARS, true);
  const body = parseBoundedText(raw.body, MAX_DOC_COMMENT_BODY_CHARS);
  const authorLabel = parseBoundedText(raw.authorLabel, 160);
  const createdAt = parseBoundedText(raw.createdAt, 64);
  const status = raw.status === "resolved"
    ? "resolved"
    : raw.status === "resolving"
      ? "resolving"
      : raw.status === "open"
        ? "open"
        : undefined;
  if (quote === undefined || !body || !authorLabel || !createdAt || !status) return undefined;
  const resolvedAt = raw.resolvedAt === undefined ? undefined : parseBoundedText(raw.resolvedAt, 64);
  const resolvedBy = raw.resolvedBy === undefined ? undefined : parseBoundedText(raw.resolvedBy, 160);
  const replies: ChannelDocumentCommentReply[] = [];
  if (Array.isArray(raw.replies)) {
    for (const item of raw.replies.slice(0, MAX_DOC_COMMENT_REPLIES)) {
      const parsed = parseCommentReply(item);
      if (parsed) replies.push(parsed);
    }
  }
  const sourceSpans = parseOptionalCrossSourceSpans(raw.sourceSpans);
  if (sourceSpans === null) return undefined;
  const crossSource = raw.crossSource === true || (sourceSpans !== undefined && sourceSpans.some((s) => s.source.kind === "page"));
  return {
    ...(isPlainRecord(raw.passage) && raw.passage.kind === "detached"
      ? { passage: { kind: "detached" as const } }
      : isPlainRecord(raw.passage) && raw.passage.kind === "tree"
        && typeof raw.passage.from === "number" && typeof raw.passage.to === "number"
        && Number.isSafeInteger(raw.passage.from) && Number.isSafeInteger(raw.passage.to)
        && raw.passage.from >= 0 && raw.passage.to > raw.passage.from
        ? { passage: { kind: "tree" as const, from: raw.passage.from, to: raw.passage.to } } : {}),
    charStart: raw.charStart,
    charEnd: raw.charEnd,
    ...(endChunkId ? { endChunkId } : {}),
    ...(endCharOffset !== undefined ? { endCharOffset } : {}),
    quote,
    body,
    status,
    ...parseCommentAuthor(raw, authorLabel),
    createdAt,
    ...(resolvedAt ? { resolvedAt } : {}),
    ...(resolvedBy ? { resolvedBy } : {}),
    ...(sourceSpans ? { sourceSpans } : {}),
    ...(crossSource ? { crossSource: true } : {}),
    replies,
  };
}

function parseOptionalBlockEndpoints(
  value: Record<string, unknown>,
): DocumentBlockEndpointPair | null {
  const startBlockId = value.startBlockId === undefined ? undefined : parseBoundedText(value.startBlockId, MAX_ID_LEN)?.trim();
  const startCharOffset = value.startCharOffset === undefined ? undefined : parseNonNegInt(value.startCharOffset);
  const endBlockId = value.endBlockId === undefined ? undefined : parseBoundedText(value.endBlockId, MAX_ID_LEN)?.trim();
  const endCharOffset = value.endCharOffset === undefined ? undefined : parseNonNegInt(value.endCharOffset);
  if ((value.startBlockId !== undefined && !startBlockId) || (value.startCharOffset !== undefined && startCharOffset === undefined)) {
    return null;
  }
  if ((value.endBlockId !== undefined && !endBlockId) || (value.endCharOffset !== undefined && endCharOffset === undefined)) {
    return null;
  }
  if ((startBlockId !== undefined) !== (startCharOffset !== undefined)) return null;
  if ((endBlockId !== undefined) !== (endCharOffset !== undefined)) return null;
  return {
    ...(startBlockId ? { startBlockId, startCharOffset: startCharOffset! } : {}),
    ...(endBlockId ? { endBlockId, endCharOffset: endCharOffset! } : {}),
  };
}

function parseCommentInput(value: Record<string, unknown>) {
  const uploads = value.attachments ?? [];
  if (!Array.isArray(uploads) || uploads.length > 16) return undefined;
  const attachments: DocumentCommentUpload[] = [];
  const ids = new Set<string>();
  for (const item of uploads) {
    if (!isPlainRecord(item)) return undefined;
    const attachmentId = parseBoundedText(item.attachmentId, 128);
    const intentId = parseBoundedText(item.intentId, 200);
    const contentHash = parseBoundedText(item.contentHash, 64);
    const mimeType = parseBoundedText(item.mimeType, 200);
    const name = parseBoundedText(item.name, 512);
    const encodedBytes = parseNonNegInt(item.encodedBytes);
    if (!attachmentId || !/^[a-zA-Z0-9_-]+$/u.test(attachmentId) || ids.has(attachmentId)
      || !intentId || !contentHash || !/^[a-f0-9]{64}$/u.test(contentHash)
      || !mimeType || !name || !encodedBytes) return undefined;
    ids.add(attachmentId);
    attachments.push({ attachmentId, intentId, contentHash, mimeType, name, encodedBytes });
  }
  const body = parseBoundedText(value.body, MAX_DOC_COMMENT_BODY_CHARS, true)?.trim();
  if (body === undefined || (!body && !attachments.length)) return undefined;
  return { body, ...(attachments.length ? { attachments } : {}) };
}

export function parseChannelDocumentCommentCreateRequest(
  value: unknown,
): ChannelDocumentCommentCreateRequest | undefined {
  if (!isPlainRecord(value)) return undefined;
  const entry = parseCommentInput(value);
  if (!entry) return undefined;
  const quote = value.quote === undefined ? undefined : parseBoundedText(value.quote, MAX_DOC_COMMENT_QUOTE_CHARS);
  if (value.quote !== undefined && !quote) return undefined;
  const docStart = value.docStart === undefined ? undefined : parseNonNegInt(value.docStart);
  const docEnd = value.docEnd === undefined ? undefined : parseNonNegInt(value.docEnd);
  if (value.docStart !== undefined && docStart === undefined) return undefined;
  if (value.docEnd !== undefined && (docEnd === undefined || docEnd < (docStart ?? 0))) return undefined;
  const windowAndRange = parseOptionalWindowAndRange(value);
  if (!windowAndRange) return undefined;
  const blockEndpoints = parseOptionalBlockEndpoints(value);
  if (!blockEndpoints) return undefined;
  const sourceSpans = parseOptionalCrossSourceSpans(value.sourceSpans);
  if (sourceSpans === null) return undefined;
  if (quote === undefined && docStart === undefined && !windowAndRange.range && !blockEndpoints.startBlockId && !sourceSpans) {
    return undefined;
  }
  const ctx = parsePatchContext(value);
  if (!ctx) return undefined;
  return {
    ...(quote !== undefined ? { quote } : {}),
    ...(docStart !== undefined ? { docStart } : {}),
    ...(docEnd !== undefined ? { docEnd } : {}),
    ...windowAndRange,
    ...blockEndpoints,
    ...(sourceSpans ? { sourceSpans } : {}),
    ...ctx,
    ...entry,
  };
}

export function parseChannelDocumentCommentUpdateRequest(
  value: unknown,
): ChannelDocumentCommentUpdateRequest | undefined {
  if (!isPlainRecord(value) || typeof value.action !== "string") return undefined;
  if (value.action === "resolve" || value.action === "resolving" || value.action === "reopen") {
    return { action: value.action };
  }
  if (value.action === "delete") {
    if (value.source === "annotation") {
      const version = parseNonNegInt(value.version);
      return version ? { action: "delete", source: "annotation", version } : undefined;
    }
    if (value.source !== "message" || !Array.isArray(value.entries) ||
        !value.entries.length || value.entries.length > MAX_DOC_COMMENT_REPLIES + 1) return undefined;
    const entries = [];
    for (const entry of value.entries) {
      if (!isPlainRecord(entry)) return undefined;
      const id = parseNullableId(entry.id);
      const version = parseNonNegInt(entry.version);
      if (!id || !version) return undefined;
      entries.push({ id, version });
    }
    return { action: "delete", source: "message", entries };
  }
  if (value.action === "reply") {
    const entry = parseCommentInput(value);
    return entry ? { action: "reply", ...entry } : undefined;
  }
  if (value.action === "crystallize") {
    if (value.to === undefined) return { action: "crystallize" };
    const to = parseBoundedText(value.to, 160)?.trim();
    return to ? { action: "crystallize", to } : undefined;
  }
  return undefined;
}

function parseTransactionSpanCommon(value: unknown): DocumentTransactionSpan | undefined {
  if (!isPlainRecord(value)) return undefined;
  const source = parseUnifiedDocumentRef(value.source);
  const expectedRevision = parseNonNegInt(value.expectedRevision);
  const from = parseNonNegInt(value.from);
  const to = parseNonNegInt(value.to);
  const expectedText = parseBoundedText(value.expectedText, MAX_PATCH_TEXT_CHARS, true);
  if (!source || expectedRevision === undefined || from === undefined || to === undefined || to < from || expectedText === undefined) {
    return undefined;
  }
  const placementId = value.placementId === undefined ? undefined : parseBoundedText(value.placementId, MAX_ID_LEN)?.trim();
  if (value.placementId !== undefined && !placementId) return undefined;
  let placement: DocumentTransactionSpan["placement"];
  if (value.placement !== undefined) {
    if (source.kind !== "page" || !isPlainRecord(value.placement)) return undefined;
    const blockId = parseNullableId(value.placement.blockId);
    const tokenStart = parseNonNegInt(value.placement.tokenStart);
    const host = parseDocumentWindowToken(value.placement.windowToken);
    if (!blockId || tokenStart === undefined || !host?.firstBlockId) return undefined;
    placement = { windowToken: host, blockId, tokenStart };
  }
  const windowToken = value.windowToken === undefined ? undefined : parseDocumentWindowToken(value.windowToken);
  if (value.windowToken !== undefined && !windowToken) return undefined;
  const blockEndpoints = parseOptionalBlockEndpoints(value);
  if (!blockEndpoints) return undefined;
  let removeAttachmentIds: string[] | undefined;
  if (value.removeAttachmentIds !== undefined) {
    if (
      source.kind !== "flow"
      || !Array.isArray(value.removeAttachmentIds)
      || value.removeAttachmentIds.length > MAX_SPAN_REMOVE_ATTACHMENTS
    ) {
      return undefined;
    }
    const seen = new Set<string>();
    removeAttachmentIds = [];
    for (const rawId of value.removeAttachmentIds) {
      const attId = parseBoundedText(rawId, MAX_ID_LEN)?.trim();
      if (!attId) return undefined;
      if (!seen.has(attId)) {
        seen.add(attId);
        removeAttachmentIds.push(attId);
      }
    }
  }
  const appendAtTail = value.appendAtTail === undefined
    ? undefined
    : typeof value.appendAtTail === "boolean"
      ? value.appendAtTail
      : null;
  if (appendAtTail === null || (appendAtTail === true && source.kind !== "flow")) return undefined;
  return {
    source,
    ...(placementId ? { placementId } : {}),
    ...(placement ? { placement } : {}),
    expectedRevision,
    from,
    to,
    ...(windowToken ? { windowToken } : {}),
    ...blockEndpoints,
    ...(removeAttachmentIds && removeAttachmentIds.length > 0 ? { removeAttachmentIds } : {}),
    ...(appendAtTail ? { appendAtTail: true } : {}),
    expectedText,
  };
}

export function parseDocumentTransactionRequest(value: unknown): DocumentTransactionRequest | undefined {
  if (!isPlainRecord(value)) return undefined;
  const opId = parseBoundedText(value.opId, 200)?.trim();
  const insertText = parseBoundedText(value.insertText, MAX_PATCH_TEXT_CHARS, true);
  if (!opId || insertText === undefined || !Array.isArray(value.spans) || value.spans.length === 0 || value.spans.length > MAX_TRANSACTION_SPANS) {
    return undefined;
  }
  const spans: DocumentTransactionSpan[] = [];
  for (const item of value.spans) {
    const parsed = parseTransactionSpanCommon(item);
    if (!parsed) return undefined;
    spans.push(parsed);
  }
  return { opId, spans, insertText };
}

export function parseDocumentTransactionUndoRequest(value: unknown): DocumentTransactionUndoRequest | undefined {
  if (!isPlainRecord(value)) return undefined;
  const opId = parseBoundedText(value.opId, 200)?.trim();
  if (!opId || !isPlainRecord(value.undo)) return undefined;
  const transactionGroupId = parseBoundedText(value.undo.transactionGroupId, 200)?.trim();
  const rawInverse = value.undo.inverseSpans;
  if (!transactionGroupId || !Array.isArray(rawInverse) || rawInverse.length === 0 || rawInverse.length > MAX_TRANSACTION_SPANS) {
    return undefined;
  }
  const inverseSpans: DocumentInverseSpan[] = [];
  for (const item of rawInverse) {
    if (!isPlainRecord(item)) return undefined;
    const common = parseTransactionSpanCommon(item);
    const restoreText = parseBoundedText(item.restoreText, MAX_PATCH_TEXT_CHARS, true);
    if (!common || restoreText === undefined) return undefined;
    let restoreAttachments: DocumentAttachmentRestoreEntry[] | undefined;
    if (item.restoreAttachments !== undefined) {
      if (!Array.isArray(item.restoreAttachments) || item.restoreAttachments.length > MAX_SPAN_REMOVE_ATTACHMENTS) {
        return undefined;
      }
      restoreAttachments = [];
      for (const rawEntry of item.restoreAttachments) {
        const parsedEntry = parseAttachmentRestoreEntry(rawEntry);
        if (!parsedEntry) return undefined;
        restoreAttachments.push(parsedEntry);
      }
    }
    inverseSpans.push({
      ...common,
      restoreText,
      ...(restoreAttachments && restoreAttachments.length > 0 ? { restoreAttachments } : {}),
    });
  }
  return {
    opId,
    undo: {
      transactionGroupId,
      inverseSpans,
    },
  };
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
