import {
  extractChannelDocumentOutlineMbt,
  isOutlineEligibleChannelBodyMbt,
  plainOutlineHeadingText as plainOutlineHeadingTextMbt,
  scanMarkdownHeadingStep,
  validateChannelDocumentCommentCreateRequestJson,
  validateChannelDocumentCommentPayloadJson,
  validateChannelDocumentCommentUpdateRequestJson,
  validateChannelDocumentCursorRequestJson,
  validateChannelDocumentPatchRequestJson,
  validateCrossSourceCommentSpanJson,
  validateDirectedDocumentRangeJson,
  validateDocumentTransactionRequestJson,
  validateDocumentTransactionUndoRequestJson,
  validateDocumentWindowTokenJson,
} from "#mbt/channel_doc";
import type { ChannelAttachment } from "./authority-runtime.js";
import { isPlainRecord, shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue } from "./plain-record.js";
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

function toPlainRecordJson(value: unknown): { readonly raw: string; readonly shieldedSurrogates: boolean } {
  if (!isPlainRecord(value)) return { raw: "", shieldedSurrogates: false };
  let shieldedSurrogates = false;
  try {
    const raw =
      JSON.stringify(value, (_k, v) => {
        if (typeof v === "number" && !Number.isFinite(v)) {
          return { __nonFiniteNumber: true };
        }
        if (typeof v === "string") {
          const res = shieldLoneSurrogatesInString(v);
          if (res.shielded) shieldedSurrogates = true;
          return res.text;
        }
        if (v !== null && typeof v === "object" && !Array.isArray(v) && !isPlainRecord(v)) {
          return { __nonPlainObject: true };
        }
        return v;
      }) ?? "";
    return { raw, shieldedSurrogates };
  } catch {
    return { raw: "", shieldedSurrogates: false };
  }
}

function runJsonParser<T>(value: unknown, validator: (rawJson: string) => string | undefined): T | undefined {
  const { raw, shieldedSurrogates } = toPlainRecordJson(value);
  if (!raw) return undefined;
  const out = validator(raw);
  if (out === undefined) return undefined;
  const parsed = JSON.parse(out) as T;
  return shieldedSurrogates ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

/** @testonly */
export const parseDocumentWindowToken = (value: unknown): DocumentWindowToken | undefined =>
  runJsonParser<DocumentWindowToken>(value, validateDocumentWindowTokenJson);

/** @testonly */
export const parseDirectedDocumentRange = (value: unknown): DirectedDocumentRange | undefined =>
  runJsonParser<DirectedDocumentRange>(value, validateDirectedDocumentRangeJson);

export const parseChannelDocumentPatchRequest = (value: unknown): ChannelDocumentPatchRequest | undefined =>
  runJsonParser<ChannelDocumentPatchRequest>(value, validateChannelDocumentPatchRequestJson);

export const parseChannelDocumentCursorRequest = (value: unknown): ChannelDocumentCursorRequest | undefined =>
  runJsonParser<ChannelDocumentCursorRequest>(value, validateChannelDocumentCursorRequestJson);

/** @testonly */
export const parseCrossSourceCommentSpan = (raw: unknown): CrossSourceCommentSpan | undefined =>
  runJsonParser<CrossSourceCommentSpan>(raw, validateCrossSourceCommentSpanJson);

export const parseChannelDocumentCommentPayload = (raw: unknown): ChannelDocumentCommentPayload | undefined =>
  runJsonParser<ChannelDocumentCommentPayload>(raw, validateChannelDocumentCommentPayloadJson);

export const parseChannelDocumentCommentCreateRequest = (
  value: unknown,
): ChannelDocumentCommentCreateRequest | undefined =>
  runJsonParser<ChannelDocumentCommentCreateRequest>(value, validateChannelDocumentCommentCreateRequestJson);

export const parseChannelDocumentCommentUpdateRequest = (
  value: unknown,
): ChannelDocumentCommentUpdateRequest | undefined =>
  runJsonParser<ChannelDocumentCommentUpdateRequest>(value, validateChannelDocumentCommentUpdateRequestJson);

export const parseDocumentTransactionRequest = (value: unknown): DocumentTransactionRequest | undefined =>
  runJsonParser<DocumentTransactionRequest>(value, validateDocumentTransactionRequestJson);

export const parseDocumentTransactionUndoRequest = (value: unknown): DocumentTransactionUndoRequest | undefined =>
  runJsonParser<DocumentTransactionUndoRequest>(value, validateDocumentTransactionUndoRequestJson);

export interface MarkdownFenceTracker {
  activeFenceChar: string | null;
  activeFenceLen: number;
}

/** @testonly */
export function scanMarkdownHeadingLine(
  rawLine: string,
  fenceState: MarkdownFenceTracker,
): { readonly level: 1 | 2 | 3 | 4 | 5 | 6; readonly title: string; readonly lineLength: number } | null {
  const step = scanMarkdownHeadingStep(
    rawLine,
    fenceState.activeFenceChar ?? undefined,
    fenceState.activeFenceLen,
  );
  fenceState.activeFenceChar = step.nextFenceChar ?? null;
  fenceState.activeFenceLen = step.nextFenceLen;
  if (!step.matched) return null;
  return {
    level: step.level as 1 | 2 | 3 | 4 | 5 | 6,
    title: step.title,
    lineLength: step.lineLength,
  };
}

export const extractChannelDocumentOutline = (text: string): ChannelDocumentHeading[] =>
  extractChannelDocumentOutlineMbt(text) as ChannelDocumentHeading[];

export const plainOutlineHeadingText = (raw: string): string => plainOutlineHeadingTextMbt(raw);

export function isOutlineEligibleChannelBody(
  body: string,
  metadata?: Record<string, unknown> | null,
): boolean {
  if (!body) return false;
  const metaJson = metadata && isPlainRecord(metadata) ? toPlainRecordJson(metadata).raw : "";
  return isOutlineEligibleChannelBodyMbt(body, metaJson);
}
