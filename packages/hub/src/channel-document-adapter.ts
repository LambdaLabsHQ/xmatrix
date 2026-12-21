import { documentPassageTransform, markdownToPageDocSources, passageOfSourceRange } from "@xmatrix/protocol/page-document";
import {
  commentAnchorTransformEdit,
  channelDocClampCharSpan,
  channelDocDirectedRange,
  channelDocLocalOffset,
  channelDocMergeSpanBounds,
  channelDocPatchChunkSlice,
  channelDocWindowTokenMatches,
} from "@xmatrix/core-mbt";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  CHANNEL_DOCUMENT_SEPARATOR,
  channelActivityOf,
  channelFileReference,
  channelMediaReference,
  classifyChannelRecordSurface,
  compareMessagePosition,
  effectiveBlockPosition,
  extractChannelDocumentOutline,
  isDocumentBlockRecord,
  isHumanReadOnlyBlockKind,
  pageReferenceSpans,
  parseChannelDocumentCommentPayload,
  type ChannelDocumentBlockAttachment,
  type ChannelDocumentBlockSpan,
  type ChannelDocumentCommentPayload,
  type ChannelDocumentCommentView,
  type ChannelDocumentPatchRequest,
  type ChannelDocumentTransclusionRef,
  type ChannelDocumentView,
  type DirectedDocumentRange,
  type DocumentAttachmentRestoreEntry,
  type DocumentEndpoint,
  type DocumentWindowToken,
} from "@xmatrix/protocol";
import type { DocumentBlockAttachmentReplacement } from "@xmatrix/db";
import { remapAttachmentSlotRefs } from "./channel-block-attachment-refs";

export interface StorageChunkInput {
  readonly messageId: string;
  readonly sequence?: number;
  readonly position?: string | null;
  readonly entityVersion?: number;
  readonly authorKind?: string | null;
  readonly messageKind?: string | null;
  readonly body: string;
  readonly recalledAt?: string | null;
  readonly deletedAt?: string | null;
  readonly metadata?: Record<string, unknown> | null;
  readonly annotations?: readonly Record<string, unknown>[] | null;
  readonly attachments?: readonly unknown[] | null;
  readonly hasAttachments?: boolean;
}

export interface ChannelDocumentProjectionMetadata {
  readonly historyHeadSequence?: number;
  readonly contentRevision?: number;
}

export interface ChannelDocumentChunk {
  readonly chunkId: string;
  readonly sequence?: number;
  readonly entityVersion?: number;
  readonly start: number;
  readonly end: number;
  readonly body: string;
  readonly editable: boolean;
  readonly annotations?: readonly Record<string, unknown>[];
  readonly attachments?: readonly DocumentBlockAttachmentReplacement[];
  readonly hasAttachments?: boolean;
  readonly transclusions?: readonly ChannelDocumentTransclusionRef[];
}

export interface ChannelDocumentWindow {
  readonly view: ChannelDocumentView;
  readonly chunks: readonly ChannelDocumentChunk[];
  /** Latest recalled collaborative block ID when the window currently has 0 visible chunks, usable for grouped clear-undo. */
  readonly recalledCarrierBlockId?: string;
}

export interface ResolvedDocumentAnchor {
  readonly startChunkId: string;
  readonly startCharOffset: number;
  readonly endChunkId: string;
  readonly endCharOffset: number;
  readonly docStart: number;
  readonly docEnd: number;
  readonly backwards: boolean;
  readonly singleChunk: boolean;
  readonly text: string;
  readonly windowToken: DocumentWindowToken;
  /** Backward-compatible single-chunk aliases (`chunkId === startChunkId`, `charOffset === startCharOffset`). */
  readonly chunkId: string;
  readonly charOffset: number;
  readonly charEnd: number;
  readonly docOffset: number;
}

export type ChunkMutationOp =
  | {
      readonly kind: "edit";
      readonly chunkId: string;
      readonly previousBody: string;
      readonly nextBody: string;
      readonly nextAttachments?: readonly DocumentBlockAttachmentReplacement[];
    }
  | {
      readonly kind: "recall";
      readonly chunkId: string;
      readonly clearAttachments?: boolean;
      readonly expectedEntityVersion?: number;
    }
  | {
      readonly kind: "restore";
      readonly chunkId: string;
      readonly nextBody: string;
      readonly transactionClearProofOpId: string;
      readonly nextAttachments?: readonly DocumentBlockAttachmentReplacement[];
    }
  | {
      readonly kind: "append";
      readonly body: string;
    };

export type DocumentAnchorErrorCode =
  | "target_not_found"
  | "ambiguous_match"
  | "revision_conflict"
  | "window_mismatch"
  | "overlapping_spans"
  | "document_readonly";

export interface PlannedRangeInverseEdit {
  readonly removeAttachmentIds?: readonly string[];
  readonly from: number;
  readonly to: number;
  readonly expectedText: string;
  readonly restoreText: string;
  readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
}

export type ChannelDocumentPatchPlan =
  | {
      readonly ok: true;
      readonly mode: ChannelDocumentPatchRequest["mode"];
      readonly operations: readonly ChunkMutationOp[];
      readonly appliedStart: number;
      readonly appliedEnd: number;
      readonly totalChars: number;
      readonly clearsEntireWindow?: boolean;
      readonly clearedAnchorBlockId?: string;
      readonly forwardEdits?: readonly RangeEditInput[];
      readonly inverseEdits?: readonly PlannedRangeInverseEdit[];
      readonly cursorAnchor?: ResolvedDocumentAnchor;
    }
  | {
      readonly ok: false;
      readonly code: DocumentAnchorErrorCode;
      readonly error: string;
      readonly matchCount: number;
    };

const FENCE_LINE_RE = /^[ \t]{0,3}(`{3,}|~{3,})/u;

/** Use the same page reference grammar as the Web. A lone reference in
 * backticks is a live chip. Other code and fenced examples remain literal. */
export function extractBlockTransclusions(body: string): ChannelDocumentTransclusionRef[] {
  if (!/page:/iu.test(body)) return [];
  const refs: ChannelDocumentTransclusionRef[] = [];
  let fenceChar: string | null = null;
  let fenceLen = 0;
  let offset = 0;

  while (offset <= body.length) {
    const nl = body.indexOf("\n", offset);
    const lineEnd = nl === -1 ? body.length : nl;
    const rawLine = body.slice(offset, lineEnd);
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const fenceMatch = FENCE_LINE_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      if (fenceChar === null) {
        fenceChar = marker[0]!;
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && line.trim().length === marker.length) {
        fenceChar = null;
        fenceLen = 0;
      }
    } else if (fenceChar === null && /page:/iu.test(line)) {
      const masked = line.replace(/`+([^`]*)`+/gu, (code: string, inner: string) => {
        const value = inner.trim();
        const [ref] = pageReferenceSpans(value);
        return ref && ref.text === value ? code : " ".repeat(code.length);
      });
      for (const ref of pageReferenceSpans(masked)) {
        refs.push({
          pageId: ref.pageId,
          ...(ref.blockId ? { sectionSlug: ref.blockId } : {}),
          rawToken: ref.text,
          tokenStart: offset + ref.start,
          tokenEnd: offset + ref.end,
        });
      }
    }
    if (nl === -1) break;
    offset = nl + 1;
  }
  return refs;
}

export function isCollaborativeEditableDocumentChunk(chunk: StorageChunkInput): boolean {
  const authorKind = chunk.authorKind ?? undefined;
  if (authorKind !== undefined && authorKind !== "user" && authorKind !== "agent") {
    return false;
  }
  const messageKind = chunk.messageKind ?? undefined;
  if (messageKind !== undefined) {
    if (isHumanReadOnlyBlockKind(messageKind)) return false;
    if (messageKind !== "xmatrix.message.text") return false;
  }
  const meta = chunk.metadata ?? undefined;
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    if (meta.provenance === "system_fact" || meta.isEvent === true) return false;
    if (typeof meta.xmatrixQuestionnaire === "object" && meta.xmatrixQuestionnaire !== null) return false;
  }
  return true;
}

/**
 * True when an underlying Postgres storage row contributes visible prose to the
 * continuous blockless document view (skipping recalled/deleted rows, execution
 * work traces, and retired plan rows).
 */
export function isVisibleDocumentChunk(chunk: StorageChunkInput): boolean {
  if (!chunk.messageId || chunk.recalledAt || chunk.deletedAt) return false;
  const meta = chunk.metadata ?? undefined;
  const record = { messageId: chunk.messageId, body: chunk.body, metadata: meta };
  if (!isDocumentBlockRecord(record)) {
    return false;
  }
  if (classifyChannelRecordSurface(record) === "execution_activity" && channelActivityOf(meta)?.kind === "work") {
    return false;
  }
  return chunk.body.length > 0;
}

function normalizeStoredAttachments(raw: readonly unknown[] | null | undefined): DocumentBlockAttachmentReplacement[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const out: DocumentBlockAttachmentReplacement[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.id === "string" && rec.id
      && typeof rec.objectKey === "string" && rec.objectKey
      && typeof rec.contentHash === "string" && rec.contentHash
      && typeof rec.size === "number" && Number.isFinite(rec.size)
      && typeof rec.mimeType === "string" && rec.mimeType
      && typeof rec.name === "string" && rec.name
    ) {
      out.push(rec as DocumentBlockAttachmentReplacement);
    }
  }
  return out;
}

function projectBlockAttachments(
  attachments: readonly DocumentBlockAttachmentReplacement[],
): ChannelDocumentBlockAttachment[] {
  return attachments.map((att, idx) => {
    const mediaRef = channelMediaReference(att.contentHash, att.mimeType)
      ?? channelFileReference(att.contentHash, att.mimeType, att.name)
      ?? undefined;
    return {
      id: att.id,
      slot: idx + 1,
      contentHash: att.contentHash,
      mimeType: att.mimeType,
      name: att.name,
      size: att.size,
      ...(mediaRef ? { mediaRef } : {}),
    };
  });
}

/**
 * Projects ordered underlying storage chunks into a continuous Markdown document
 * with exact `[start, end)` character spans, `windowToken`, and `blocks` metadata.
 */
export function projectChannelDocumentWindow(
  channelId: string,
  messages: readonly StorageChunkInput[],
  hasOlder: boolean,
  metadata?: ChannelDocumentProjectionMetadata,
): ChannelDocumentWindow {
  const chunks: ChannelDocumentChunk[] = [];
  const blocks: ChannelDocumentBlockSpan[] = [];
  const parts: string[] = [];
  let cursor = 0;
  let earliestSequence: number | undefined;
  let earliestPosition: { readonly position: string; readonly messageId: string } | undefined;
  let latestPosition: { readonly position: string; readonly messageId: string } | undefined;
  let recalledCarrierBlockId: string | undefined;

  for (const msg of messages) {
    if (typeof msg.sequence === "number" && Number.isFinite(msg.sequence) && msg.sequence > 0) {
      if (earliestSequence === undefined || msg.sequence < earliestSequence) {
        earliestSequence = msg.sequence;
      }
    }
    const pos = effectiveBlockPosition(msg);
    if (pos !== undefined && msg.messageId) {
      const candidate = { position: pos, messageId: msg.messageId };
      if (!earliestPosition || compareMessagePosition(candidate, earliestPosition) < 0) {
        earliestPosition = candidate;
      }
      if (!latestPosition || compareMessagePosition(candidate, latestPosition) > 0) {
        latestPosition = candidate;
      }
    }
    if (msg.recalledAt && !msg.deletedAt && msg.messageId && isCollaborativeEditableDocumentChunk(msg)) {
      recalledCarrierBlockId = msg.messageId;
    }
    if (!isVisibleDocumentChunk(msg)) continue;
    if (chunks.length > 0) {
      parts.push(CHANNEL_DOCUMENT_SEPARATOR);
      cursor += CHANNEL_DOCUMENT_SEPARATOR.length;
    }
    const start = cursor;
    const end = start + msg.body.length;
    const normalizedAttachments = normalizeStoredAttachments(msg.attachments);
    const hasAttachments = msg.hasAttachments === true || (Array.isArray(msg.attachments) && msg.attachments.length > 0);
    const editable = isCollaborativeEditableDocumentChunk(msg);
    const transclusions = extractBlockTransclusions(msg.body);
    const entityVersion =
      typeof msg.entityVersion === "number" && Number.isSafeInteger(msg.entityVersion) && msg.entityVersion > 0
        ? msg.entityVersion
        : undefined;

    chunks.push({
      chunkId: msg.messageId,
      ...(typeof msg.sequence === "number" ? { sequence: msg.sequence } : {}),
      ...(entityVersion !== undefined ? { entityVersion } : {}),
      start,
      end,
      body: msg.body,
      editable,
      ...(Array.isArray(msg.annotations) && msg.annotations.length > 0 ? { annotations: msg.annotations } : {}),
      ...(normalizedAttachments.length > 0 ? { attachments: normalizedAttachments } : {}),
      ...(hasAttachments ? { hasAttachments: true } : {}),
      ...(transclusions.length > 0 ? { transclusions } : {}),
    });
    const primaryTransclusion = transclusions[0];
    blocks.push({
      blockId: msg.messageId,
      start,
      end,
      ...(entityVersion !== undefined ? { entityVersion } : {}),
      editable,
      hasAttachments,
      ...(normalizedAttachments.length > 0 ? { attachments: projectBlockAttachments(normalizedAttachments) } : {}),
      ...(primaryTransclusion
        ? {
            transclusion: {
              pageId: primaryTransclusion.pageId,
              ...(primaryTransclusion.sectionSlug ? { sectionSlug: primaryTransclusion.sectionSlug } : {}),
            },
          }
        : {}),
      ...(transclusions.length > 0 ? { transclusions } : {}),
    });
    parts.push(msg.body);
    cursor = end;
  }

  const text = parts.join("");
  const outline = extractChannelDocumentOutline(text);
  const historyHeadSequence =
    typeof metadata?.historyHeadSequence === "number" &&
    Number.isSafeInteger(metadata.historyHeadSequence) &&
    metadata.historyHeadSequence >= 0
      ? metadata.historyHeadSequence
      : undefined;
  const contentRevision =
    typeof metadata?.contentRevision === "number" &&
    Number.isSafeInteger(metadata.contentRevision) &&
    metadata.contentRevision >= 0
      ? metadata.contentRevision
      : undefined;
  const resolvedContentRevision = contentRevision ?? 0;
  const windowToken: DocumentWindowToken = {
    contentRevision: resolvedContentRevision,
    firstBlockId: chunks.length > 0 ? chunks[0]!.chunkId : null,
    lastBlockId: chunks.length > 0 ? chunks[chunks.length - 1]!.chunkId : null,
    totalChars: text.length,
  };
  return {
    view: {
      channelId,
      text,
      totalChars: text.length,
      hasOlder,
      ...(hasOlder && earliestSequence !== undefined ? { beforeCursor: earliestSequence } : {}),
      ...(hasOlder && earliestPosition
        ? {
            beforePosition: earliestPosition.position,
            beforeMessageId: earliestPosition.messageId,
          }
        : {}),
      ...(earliestPosition ? { windowStartPosition: earliestPosition.position } : {}),
      ...(latestPosition ? { windowEndPosition: latestPosition.position } : {}),
      ...(historyHeadSequence !== undefined ? { historyHeadSequence } : {}),
      contentRevision: resolvedContentRevision,
      windowToken,
      blocks,
      ...(outline.length > 0 ? { outline } : {}),
    },
    chunks,
    ...(chunks.length === 0 && recalledCarrierBlockId ? { recalledCarrierBlockId } : {}),
  };
}

/**
 * Aligns an incoming `DocumentWindowToken` (e.g. from an 80-block Web read) against
 * the authoritative loaded window (e.g. 200-block write snapshot) using the Z3-proved
 * `channelDocWindowTokenMatches` guard. Returns `offsetShift` into `window.view.text`
 * or fails closed on `revision_conflict` / `window_mismatch`.
 */
export function alignDocumentWindowToToken(
  window: ChannelDocumentWindow,
  token: DocumentWindowToken,
):
  | {
      readonly ok: true;
      readonly offsetShift: number;
      readonly firstChunkIndex: number;
      readonly lastChunkIndex: number;
    }
  | {
      readonly ok: false;
      readonly code: "revision_conflict" | "window_mismatch";
      readonly error: string;
    } {
  const actualRevision = window.view.contentRevision ?? 0;
  if (token.firstBlockId === null && token.lastBlockId === null) {
    const verdict = channelDocWindowTokenMatches({
      actualRevision,
      expectedRevision: token.contentRevision,
      actualTotalChars: window.view.totalChars,
      expectedTotalChars: token.totalChars,
      firstBlockMatches: window.chunks.length === 0,
      lastBlockMatches: window.chunks.length === 0,
    });
    if (verdict === "revision_conflict") {
      return { ok: false, code: "revision_conflict", error: "Document revision changed since window was read." };
    }
    if (verdict !== "match") {
      return { ok: false, code: "window_mismatch", error: "Document window is no longer empty." };
    }
    return { ok: true, offsetShift: 0, firstChunkIndex: 0, lastChunkIndex: -1 };
  }

  const firstIdx = token.firstBlockId
    ? window.chunks.findIndex((c) => c.chunkId === token.firstBlockId)
    : -1;
  const lastIdx = token.lastBlockId
    ? window.chunks.findIndex((c) => c.chunkId === token.lastBlockId)
    : -1;
  const validSubslice = firstIdx >= 0 && lastIdx >= firstIdx;
  const subsliceTotalChars = validSubslice
    ? window.chunks[lastIdx]!.end - window.chunks[firstIdx]!.start
    : -1;

  const verdict = channelDocWindowTokenMatches({
    actualRevision,
    expectedRevision: token.contentRevision,
    actualTotalChars: validSubslice ? subsliceTotalChars : window.view.totalChars,
    expectedTotalChars: token.totalChars,
    firstBlockMatches: validSubslice && window.chunks[firstIdx]!.chunkId === token.firstBlockId,
    lastBlockMatches: validSubslice && window.chunks[lastIdx]!.chunkId === token.lastBlockId,
  });

  if (verdict === "revision_conflict") {
    return { ok: false, code: "revision_conflict", error: "Document revision changed since window was read." };
  }
  if (verdict !== "match" || !validSubslice) {
    return {
      ok: false,
      code: "window_mismatch",
      error: "Document offsets belong to a different window slice; refresh the document window and retry.",
    };
  }
  return {
    ok: true,
    offsetShift: window.chunks[firstIdx]!.start,
    firstChunkIndex: firstIdx,
    lastChunkIndex: lastIdx,
  };
}

/**
 * Finds the unique UTF-16 `[start, end)` span of `needle` in `text`, optionally
 * narrowed by `contextBefore` and `contextAfter`. Fails closed on 0 or >1 matches.
 */
export function locateUniqueTextSpan(
  text: string,
  needle: string,
  contextBefore?: string,
  contextAfter?: string,
):
  | { readonly ok: true; readonly start: number; readonly end: number }
  | { readonly ok: false; readonly code: "target_not_found" | "ambiguous_match"; readonly matchCount: number } {
  if (!needle) {
    return { ok: false, code: "target_not_found", matchCount: 0 };
  }
  const matches: number[] = [];
  let searchFrom = 0;
  while (searchFrom <= text.length - needle.length) {
    const idx = text.indexOf(needle, searchFrom);
    if (idx < 0) break;
    const beforeOk = !contextBefore || text.slice(Math.max(0, idx - contextBefore.length), idx) === contextBefore;
    const endIdx = idx + needle.length;
    const afterOk = !contextAfter || text.slice(endIdx, endIdx + contextAfter.length) === contextAfter;
    if (beforeOk && afterOk) {
      matches.push(idx);
      if (matches.length > 2) break;
    }
    searchFrom = idx + 1;
  }
  if (matches.length === 0) {
    return { ok: false, code: "target_not_found", matchCount: 0 };
  }
  if (matches.length > 1) {
    return { ok: false, code: "ambiguous_match", matchCount: matches.length };
  }
  const start = matches[0]!;
  return { ok: true, start, end: start + needle.length };
}

function resolveEndpointToDocOffset(
  window: ChannelDocumentWindow,
  endpoint: DocumentEndpoint,
  slice: Extract<ReturnType<typeof resolveWindowTokenSlice>, { ok: true }>,
):
  | { readonly ok: true; readonly docOffset: number }
  | { readonly ok: false; readonly code: "target_not_found" | "window_mismatch"; readonly error: string } {
  const { offsetShift, hasValidatedToken, searchSliceStart, searchSliceEnd } = slice;
  const mismatch = { ok: false, code: "window_mismatch", error: "Endpoint disagrees with the read window." } as const;
  if (endpoint.blockId !== undefined) {
    const chunk = window.chunks.find((c) => c.chunkId === endpoint.blockId);
    if (!chunk) {
      return { ok: false, code: "target_not_found", error: `Block ${endpoint.blockId} is not in the active document window.` };
    }
    const local = endpoint.charOffset ?? 0;
    if (!Number.isSafeInteger(local) || local < 0 || local > chunk.body.length
      || chunk.start < searchSliceStart || chunk.end > searchSliceEnd) return mismatch;
    const docOffset = chunk.start + local;
    if (endpoint.docOffset !== undefined && offsetShift + endpoint.docOffset !== docOffset) return mismatch;
    return { ok: true, docOffset };
  }
  if (endpoint.docOffset !== undefined) {
    if (window.view.hasOlder && !hasValidatedToken) {
      return {
        ok: false,
        code: "window_mismatch",
        error: "Window-relative docOffset on a partial document requires windowToken or blockId.",
      };
    }
    const shifted = offsetShift + endpoint.docOffset;
    if (!Number.isSafeInteger(shifted) || shifted < searchSliceStart || shifted > searchSliceEnd) return mismatch;
    return { ok: true, docOffset: shifted };
  }
  return { ok: false, code: "target_not_found", error: "Document endpoint is missing blockId or docOffset." };
}

function buildResolvedAnchorFromDocSpan(
  window: ChannelDocumentWindow,
  rawAnchorDoc: number,
  rawFocusDoc: number,
): ResolvedDocumentAnchor {
  const directed = channelDocDirectedRange(window.view.totalChars, rawAnchorDoc, rawFocusDoc);
  const startDoc = directed.rangeStart;
  const endDoc = directed.rangeEnd;

  // Locate startChunk: largest chunk with `chunk.start <= startDoc`, or chunk 0.
  let startIdx = 0;
  for (let i = 0; i < window.chunks.length; i += 1) {
    if (window.chunks[i]!.start <= startDoc) {
      startIdx = i;
    } else {
      break;
    }
  }
  // If startDoc lies inside the separator `(chunk[startIdx].end, chunk[startIdx+1].start)`,
  // clamp local offset on `startChunk` to `body.length` while preserving exact `docStart`.
  const startChunk = window.chunks[startIdx]!;
  const startLocal = channelDocLocalOffset(startDoc, startChunk.start, startChunk.body.length);

  // Locate endChunk: smallest chunk `j >= startIdx` with `endDoc <= chunk[j].end`.
  let endIdx = window.chunks.length - 1;
  for (let j = startIdx; j < window.chunks.length; j += 1) {
    if (endDoc <= window.chunks[j]!.end) {
      endIdx = j;
      break;
    }
  }
  const endChunk = window.chunks[endIdx]!;
  const endLocal = channelDocLocalOffset(endDoc, endChunk.start, endChunk.body.length);
  const singleChunk = startChunk.chunkId === endChunk.chunkId;
  const firstChunkSpan = channelDocClampCharSpan(
    startChunk.body.length,
    startLocal,
    singleChunk ? endLocal : startChunk.body.length,
  );

  return {
    startChunkId: startChunk.chunkId,
    startCharOffset: firstChunkSpan.start,
    endChunkId: endChunk.chunkId,
    endCharOffset: endLocal,
    docStart: startDoc,
    docEnd: endDoc,
    backwards: directed.isBackwards,
    singleChunk,
    text: window.view.text.slice(startDoc, endDoc),
    windowToken: window.view.windowToken ?? {
      contentRevision: window.view.contentRevision ?? 0,
      firstBlockId: window.chunks[0]?.chunkId ?? null,
      lastBlockId: window.chunks[window.chunks.length - 1]?.chunkId ?? null,
      totalChars: window.view.totalChars,
    },
    chunkId: startChunk.chunkId,
    charOffset: firstChunkSpan.start,
    charEnd: firstChunkSpan.end,
    docOffset: startDoc,
  };
}

/**
 * Resolves a blockless continuous-document position or directed range (`quote`, `range`,
 * block-anchored endpoints, or window-pinned `docOffset`/`docEnd`) into an exact
 * two-endpoint `ResolvedDocumentAnchor`.
 *
 * Bare un-tokened `docOffset` on a partial window (`hasOlder === true`) fails closed
 * with `window_mismatch` so offsets from an 80-block window can never silently resolve
 * against a 200-block window.
 */
function resolveWindowTokenSlice(
  window: ChannelDocumentWindow,
  token: DocumentWindowToken | undefined,
):
  | {
      readonly ok: true;
      readonly offsetShift: number;
      readonly hasValidatedToken: boolean;
      readonly searchSliceStart: number;
      readonly searchSliceEnd: number;
    }
  | { readonly ok: false; readonly code: DocumentAnchorErrorCode; readonly error: string } {
  if (!token) {
    return {
      ok: true,
      offsetShift: 0,
      hasValidatedToken: false,
      searchSliceStart: 0,
      searchSliceEnd: window.view.totalChars,
    };
  }
  const aligned = alignDocumentWindowToToken(window, token);
  if (!aligned.ok) return aligned;
  const hasSpan = aligned.firstChunkIndex >= 0 && aligned.lastChunkIndex >= aligned.firstChunkIndex;
  return {
    ok: true,
    offsetShift: aligned.offsetShift,
    hasValidatedToken: true,
    searchSliceStart: hasSpan ? window.chunks[aligned.firstChunkIndex]!.start : 0,
    searchSliceEnd: hasSpan ? window.chunks[aligned.lastChunkIndex]!.end : window.view.totalChars,
  };
}

export function locateDocumentAnchor(
  window: ChannelDocumentWindow,
  query: {
    readonly quote?: string;
    readonly docOffset?: number;
    readonly docEnd?: number;
    readonly windowToken?: DocumentWindowToken;
    readonly range?: DirectedDocumentRange;
    readonly startBlockId?: string;
    readonly startCharOffset?: number;
    readonly endBlockId?: string;
    readonly endCharOffset?: number;
    readonly contextBefore?: string;
    readonly contextAfter?: string;
  },
):
  | { readonly ok: true; readonly anchor: ResolvedDocumentAnchor }
  | { readonly ok: false; readonly code: DocumentAnchorErrorCode; readonly error: string } {
  if (window.chunks.length === 0) {
    return { ok: false, code: "target_not_found", error: "Document has no visible content yet." };
  }

  const slice = resolveWindowTokenSlice(window, query.range?.windowToken ?? query.windowToken);
  if (!slice.ok) return slice;
  const { offsetShift, hasValidatedToken, searchSliceStart, searchSliceEnd } = slice;

  const range = query.range ?? (query.startBlockId !== undefined ? {
    anchor: { blockId: query.startBlockId, charOffset: query.startCharOffset ?? 0 },
    focus: { blockId: query.endBlockId ?? query.startBlockId, charOffset: query.endCharOffset ?? query.startCharOffset ?? 0 },
  } : undefined);
  if (range) {
    const a = resolveEndpointToDocOffset(window, range.anchor, slice);
    if (!a.ok) return a;
    const b = resolveEndpointToDocOffset(window, range.focus, slice);
    if (!b.ok) return b;
    const anchor = buildResolvedAnchorFromDocSpan(window, a.docOffset, b.docOffset);
    if ([query.range?.quote, query.quote].some(quote => quote !== undefined && quote !== anchor.text)) {
      return { ok: false, code: "revision_conflict", error: "Selected passage changed since it was read." };
    }
    return { ok: true, anchor };
  }

  if (query.quote !== undefined && query.docOffset === undefined) {
    const targetText = window.view.text.slice(searchSliceStart, searchSliceEnd);
    const found = locateUniqueTextSpan(
      targetText,
      query.quote,
      query.contextBefore,
      query.contextAfter,
    );
    if (!found.ok) {
      return {
        ok: false,
        code: found.code,
        error: found.code === "ambiguous_match"
          ? "Quote matches multiple passages in the document; include more surrounding text."
          : "Quote was not found in the current document window.",
      };
    }
    return {
      ok: true,
      anchor: buildResolvedAnchorFromDocSpan(
        window,
        searchSliceStart + found.start,
        searchSliceStart + found.end,
      ),
    };
  }

  if (window.view.hasOlder && !hasValidatedToken) {
    return {
      ok: false,
      code: "window_mismatch",
      error: "Bare docOffset on a paginated document window requires windowToken so offsets never bind to the wrong passage.",
    };
  }

  const rawStart = offsetShift + (query.docOffset ?? 0);
  const rawEnd = offsetShift + (query.docEnd ?? query.docOffset ?? 0);
  if (hasValidatedToken && (rawStart < searchSliceStart || rawEnd > searchSliceEnd || rawEnd < rawStart)) {
    return {
      ok: false,
      code: "window_mismatch",
      error: "Document offsets exceed the validated windowToken bounds.",
    };
  }
  const clamped = channelDocClampCharSpan(window.view.totalChars, rawStart, rawEnd);
  const resolved = buildResolvedAnchorFromDocSpan(window, clamped.start, clamped.end);
  if (query.quote !== undefined && resolved.text !== query.quote) {
    return {
      ok: false,
      code: "revision_conflict",
      error: "Passage at requested offset does not match expected quote.",
    };
  }
  return { ok: true, anchor: resolved };
}

export interface RangeEditInput {
  readonly from: number;
  readonly to: number;
  readonly insertText: string;
  readonly expectedText?: string;
  readonly removeAttachmentIds?: readonly string[];
  readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
  readonly appendAtTail?: boolean;
}

/**
 * Partition-invariant multi-range edit planner over a `ChannelDocumentWindow`.
 *
 * Guarantees that for ANY physical chunk partitioning of the same continuous text
 * (including edits touching or starting/ending inside synthetic `\n\n` chunk
 * separators, or deleting an entire chunk while neighbors remain), re-projecting
 * the resulting chunks yields `s.slice(0, from) + insertText + s.slice(to)`
 * identically, with zero silent no-op drops and fail-closed checks on overlapping
 * spans, stale expectedText, and read-only blocks.
 */
export function planChannelDocumentRangeEdits(
  window: ChannelDocumentWindow,
  rawEdits: readonly RangeEditInput[],
  options?: { readonly transactionClearProofPrefix?: string },
): ChannelDocumentPatchPlan {
  if (rawEdits.length === 0) {
    return { ok: false, code: "target_not_found", error: "At least one range edit is required.", matchCount: 0 };
  }

  const sorted = rawEdits
    .map((e, index) => ({ ...e, index }))
    .sort((a, b) => a.from - b.from || a.to - b.to || a.index - b.index);

  const docText = window.view.text;
  const totalChars = window.view.totalChars;

  // An append always allocates a new section. Plan earlier edits against the
  // original coordinates, then anchor the inverse to their resulting tail.
  const tail = sorted.find(edit => edit.appendAtTail);
  if (tail) {
    if (tail !== sorted.at(-1) || tail.from !== totalChars || tail.to !== totalChars
      || tail.removeAttachmentIds?.length || tail.restoreAttachments?.length) {
      return { ok: false, code: "window_mismatch", error: "Append requires a single insertion at the document end.", matchCount: 0 };
    }
    if (tail.expectedText !== undefined && tail.expectedText !== "") {
      return { ok: false, code: "revision_conflict", error: "Tail append expectedText must be empty.", matchCount: 0 };
    }
    const appendedBody = tail.insertText.replace(/^\n+/u, "");
    if (!appendedBody.trim()) {
      return { ok: false, code: "target_not_found", error: "Tail append requires non-empty text.", matchCount: 0 };
    }
    const prefix = sorted.length > 1 ? planChannelDocumentRangeEdits(window, sorted.slice(0, -1)) : undefined;
    if (prefix && !prefix.ok) return prefix;
    const before = prefix?.totalChars ?? totalChars;
    const separator = (prefix ? !prefix.clearsEntireWindow : window.chunks.length > 0) ? CHANNEL_DOCUMENT_SEPARATOR : "";
    const appliedStart = before + separator.length;
    const appliedEnd = appliedStart + appendedBody.length;
    return {
      ok: true,
      mode: prefix ? "replace_range" : "append",
      operations: [...(prefix?.operations ?? []), { kind: "append", body: appendedBody }],
      appliedStart: prefix?.appliedStart ?? appliedStart,
      appliedEnd,
      totalChars: appliedEnd,
      forwardEdits: prefix?.forwardEdits ?? [],
      inverseEdits: [
        ...(prefix?.inverseEdits ?? []),
        { from: before, to: appliedEnd, expectedText: separator + appendedBody, restoreText: "" },
      ],
    };
  }

  // Empty-window restore/insert (e.g. grouped undo after clearing all visible chunks).
  if (window.chunks.length === 0) {
    if (sorted.length !== 1 || sorted[0]!.from !== 0 || sorted[0]!.to !== 0) {
      return { ok: false, code: "target_not_found", error: "Document window is empty.", matchCount: 0 };
    }
    const only = sorted[0]!;
    if (only.expectedText !== undefined && only.expectedText !== "") {
      return { ok: false, code: "revision_conflict", error: "Expected non-empty text in an empty document.", matchCount: 0 };
    }
    const restoredAtts = (only.restoreAttachments ?? []).map((a) => ({
      id: a.id,
      objectKey: a.objectKey,
      contentHash: a.contentHash,
      size: a.size,
      mimeType: a.mimeType,
      name: a.name,
    }));
    const operations: ChunkMutationOp[] = only.insertText.length === 0 && restoredAtts.length === 0
      ? []
      : window.recalledCarrierBlockId && options?.transactionClearProofPrefix
        ? [
            {
              kind: "restore",
              chunkId: window.recalledCarrierBlockId,
              nextBody: only.insertText,
              transactionClearProofOpId: `${options.transactionClearProofPrefix}:${window.recalledCarrierBlockId}`,
              ...(restoredAtts.length > 0 ? { nextAttachments: restoredAtts } : {}),
            },
          ]
        : [{ kind: "append", body: only.insertText }];
    return {
      ok: true,
      mode: "replace_range",
      operations,
      appliedStart: 0,
      appliedEnd: only.insertText.length,
      totalChars: only.insertText.length,
      inverseEdits: [
        {
          from: 0,
          to: only.insertText.length,
          expectedText: only.insertText,
          restoreText: "",
          ...(restoredAtts.length ? { removeAttachmentIds: restoredAtts.map(a => a.id) } : {}),
        },
      ],
    };
  }

  // Validate bounds, non-overlap, and expectedText across all edits first (fail-closed).
  let checkCursor = 0;
  const inverseEdits: PlannedRangeInverseEdit[] = [];
  let projectedOutCursor = 0;

  for (const edit of sorted) {
    if (edit.from < 0 || edit.to < edit.from || edit.to > totalChars) {
      return { ok: false, code: "window_mismatch", error: "Edit range is out of bounds for document window.", matchCount: 0 };
    }
    if (edit.from < checkCursor) {
      return { ok: false, code: "overlapping_spans", error: "Overlapping edit spans on the same document are refused.", matchCount: 0 };
    }
    const actualSlice = docText.slice(edit.from, edit.to);
    if (edit.expectedText !== undefined && actualSlice !== edit.expectedText) {
      return { ok: false, code: "revision_conflict", error: "Document text changed inside the selected range.", matchCount: 0 };
    }
    projectedOutCursor += edit.from - checkCursor;
    inverseEdits.push({
      from: projectedOutCursor,
      to: projectedOutCursor + edit.insertText.length,
      expectedText: edit.insertText,
      restoreText: actualSlice,
    });
    projectedOutCursor += edit.insertText.length;
    checkCursor = edit.to;
  }

  // Map each edit `[from, to)` onto minimal affected chunk interval `[firstIdx .. lastIdx]`:
  // - `firstIdx`: largest `i` with `chunks[i].start <= from` (when `from` starts inside
  //   separator `(chunks[i].end, chunks[i+1].start)`, `firstIdx = i` so the modified
  //   separator merges cleanly with `chunks[i]`).
  // - `lastIdx`: smallest `j >= firstIdx` with `to <= chunks[j].end` (when `to` extends
  //   past `chunks[firstIdx].end` into a separator, `lastIdx >= firstIdx + 1` so the
  //   modified separator merges cleanly with `chunks[lastIdx]`).
  interface ChunkGroup {
    firstIdx: number;
    lastIdx: number;
    edits: RangeEditInput[];
  }

  const groups: ChunkGroup[] = [];
  const chunks = window.chunks;

  for (const edit of sorted) {
    let firstIdx = 0;
    for (let i = 0; i < chunks.length; i += 1) {
      if (chunks[i]!.start <= edit.from) {
        firstIdx = i;
      } else {
        break;
      }
    }
    let lastIdx = chunks.length - 1;
    for (let j = firstIdx; j < chunks.length; j += 1) {
      if (edit.to <= chunks[j]!.end) {
        lastIdx = j;
        break;
      }
    }
    for (let c = firstIdx; c <= lastIdx; c += 1) {
      if (!chunks[c]!.editable) {
        return {
          ok: false,
          code: "document_readonly",
          error: "Selected range spans a read-only block that cannot be modified.",
          matchCount: 0,
        };
      }
    }
    const prev = groups[groups.length - 1];
    if (prev && firstIdx <= prev.lastIdx) {
      prev.lastIdx = Math.max(prev.lastIdx, lastIdx);
      prev.edits.push(edit);
    } else {
      groups.push({ firstIdx, lastIdx, edits: [edit] });
    }
  }

  // Legacy slots restart at 1 in each source. Map each slice independently,
  // including text saved for undo, before joining it with another paragraph.
  const readSlice = (from: number, to: number, maps?: Map<number, Map<number, number>>) => {
    if (!maps?.size) return docText.slice(from, to);
    let out = "";
    let cursor = from;
    for (const [idx, map] of maps) {
      const chunk = chunks[idx]!;
      const start = Math.max(from, chunk.start);
      const end = Math.min(to, chunk.end);
      if (start >= end) continue;
      out += docText.slice(cursor, start);
      out += remapAttachmentSlotRefs(chunk.body, map, start - chunk.start, end - chunk.start);
      cursor = end;
    }
    return out + docText.slice(cursor, to);
  };

  const computeGroupAttachments = (first: number, last: number, edits: readonly RangeEditInput[]) => {
    const remove = new Set(edits.flatMap(e => e.removeAttachmentIds ?? []));
    const restored = edits.flatMap(e => e.restoreAttachments ?? []).sort((a, b) => (a.slot ?? Infinity) - (b.slot ?? Infinity));
    const removed: DocumentAttachmentRestoreEntry[] = [];
    const kept: DocumentBlockAttachmentReplacement[] = [];
    const before = new Map<number, Map<number, number>>();
    const after = new Map<number, Map<number, number>>();
    let slot = 0;
    for (let i = first; i <= last; i++) {
      const ch = chunks[i]!;
      if (!ch.attachments?.length) continue;
      const original = new Map<number, number>();
      before.set(i, original);
      ch.attachments.forEach((att, j) => {
        original.set(j + 1, ++slot);
        if (remove.delete(att.id)) removed.push({ ...att, blockId: ch.chunkId, slot });
        else kept.push(att);
      });
    }
    if (remove.size) return null;
    for (const { blockId: _block, slot: pos, ...att } of restored) {
      if (kept.some(a => a.id === att.id) || (pos && pos > kept.length + 1)) return null;
      kept.splice(pos ? pos - 1 : kept.length, 0, att);
    }
    const slots = new Map(kept.map((a, i) => [a.id, i + 1]));
    for (const i of before.keys()) {
      const map = new Map<number, number>();
      chunks[i]!.attachments!.forEach((att, j) => {
        const target = slots.get(att.id);
        if (target && target !== j + 1) map.set(j + 1, target);
      });
      if (map.size) after.set(i, map);
    }
    return { kept, removed, restored, before, after,
      anyTouched: Boolean(removed.length || restored.length || after.size) };
  };

  // Compute merged body for each group and handle empty-group separator conservation
  // proved by `channelDocMergeSpanBounds` so unselected `\n\n` separators never vanish!
  interface ResolvedGroup {
    firstIdx: number;
    lastIdx: number;
    mergedBody: string;
    firstEditOffsetInMerged: number;
  }

  const computeGroupBody = (firstIdx: number, lastIdx: number, edits: readonly RangeEditInput[], maps?: Map<number, Map<number, number>>) => {
    if (!maps?.size && firstIdx === lastIdx && edits.length === 1) {
      const chunk = chunks[firstIdx]!;
      const only = edits[0]!;
      const slice = channelDocPatchChunkSlice(chunk.start, chunk.body.length, only.from, only.to);
      const prefix = chunk.body.slice(0, slice.localStart);
      const suffix = chunk.body.slice(slice.localEnd);
      return {
        mergedBody: `${prefix}${only.insertText}${suffix}`,
        firstEditOffsetInMerged: prefix.length + only.insertText.length,
      };
    }
    const spanStart = chunks[firstIdx]!.start;
    const spanEnd = chunks[lastIdx]!.end;
    let cursor = spanStart;
    let out = "";
    let firstEditCaret = 0;
    edits.forEach((edit, idx) => {
      out += readSlice(cursor, edit.from, maps);
      out += edit.insertText;
      if (idx === 0) {
        firstEditCaret = out.length;
      }
      cursor = edit.to;
    });
    out += readSlice(cursor, spanEnd, maps);
    return { mergedBody: out, firstEditOffsetInMerged: firstEditCaret };
  };

  // Iteratively expand any group whose `mergedBody` became empty (for non-attachment
  // prose chunks) into its adjacent editable neighbor, coalescing touching groups.
  let resolvedGroups: ResolvedGroup[] = groups.map((g) => ({
    firstIdx: g.firstIdx,
    lastIdx: g.lastIdx,
    ...computeGroupBody(g.firstIdx, g.lastIdx, g.edits),
  }));

  let changed = true;
  while (changed) {
    changed = false;
    for (let gi = 0; gi < resolvedGroups.length; gi += 1) {
      const g = resolvedGroups[gi]!;
      const survivingAtts = computeGroupAttachments(g.firstIdx, g.lastIdx, groups[gi]!.edits)?.kept ?? [];
      const hasOpaqueAttachment = chunks
        .slice(g.firstIdx, g.lastIdx + 1)
        .some((ch) => ch.hasAttachments === true && (ch.attachments?.length ?? 0) === 0);
      const carrierKeepsAttachments = survivingAtts.length > 0 || hasOpaqueAttachment;
      if (g.mergedBody.length > 0 || carrierKeepsAttachments) continue;

      const correspondingEdits = groups[gi]!.edits;
      const singleSpan = correspondingEdits.length === 1 ? correspondingEdits[0]! : null;
      const hasPrevEditable = g.firstIdx > 0 && chunks[g.firstIdx - 1]!.editable;
      const hasNextEditable = g.lastIdx + 1 < chunks.length && chunks[g.lastIdx + 1]!.editable;

      const mergeDecision = channelDocMergeSpanBounds({
        totalChars,
        spanStart: chunks[g.firstIdx]!.start,
        spanEnd: chunks[g.lastIdx]!.end,
        patchStart: singleSpan ? singleSpan.from : chunks[g.firstIdx]!.start,
        patchEnd: singleSpan ? singleSpan.to : chunks[g.lastIdx]!.end,
        replacementLength: 0,
        hasPrevChunk: hasPrevEditable,
        hasNextChunk: hasNextEditable,
      });

      if (mergeDecision.expandLeft) {
        const newFirst = g.firstIdx - 1;
        if (gi > 0 && resolvedGroups[gi - 1]!.lastIdx >= newFirst) {
          // Coalesce into previous group
          const combinedEdits = [...groups[gi - 1]!.edits, ...groups[gi]!.edits];
          const newLast = g.lastIdx;
          groups.splice(gi - 1, 2, { firstIdx: resolvedGroups[gi - 1]!.firstIdx, lastIdx: newLast, edits: combinedEdits });
          resolvedGroups.splice(gi - 1, 2, {
            firstIdx: groups[gi - 1]!.firstIdx,
            lastIdx: newLast,
            ...computeGroupBody(groups[gi - 1]!.firstIdx, newLast, combinedEdits),
          });
        } else {
          groups[gi] = { firstIdx: newFirst, lastIdx: g.lastIdx, edits: groups[gi]!.edits };
          resolvedGroups[gi] = {
            firstIdx: newFirst,
            lastIdx: g.lastIdx,
            ...computeGroupBody(newFirst, g.lastIdx, groups[gi]!.edits),
          };
        }
        changed = true;
        break;
      }
      if (mergeDecision.expandRight) {
        const newLast = g.lastIdx + 1;
        if (gi + 1 < resolvedGroups.length && resolvedGroups[gi + 1]!.firstIdx <= newLast) {
          const combinedEdits = [...groups[gi]!.edits, ...groups[gi + 1]!.edits];
          groups.splice(gi, 2, { firstIdx: g.firstIdx, lastIdx: resolvedGroups[gi + 1]!.lastIdx, edits: combinedEdits });
          resolvedGroups.splice(gi, 2, {
            firstIdx: g.firstIdx,
            lastIdx: groups[gi]!.lastIdx,
            ...computeGroupBody(g.firstIdx, groups[gi]!.lastIdx, combinedEdits),
          });
        } else {
          groups[gi] = { firstIdx: g.firstIdx, lastIdx: newLast, edits: groups[gi]!.edits };
          resolvedGroups[gi] = {
            firstIdx: g.firstIdx,
            lastIdx: newLast,
            ...computeGroupBody(g.firstIdx, newLast, groups[gi]!.edits),
          };
        }
        changed = true;
        break;
      }
    }
  }

  const operations: ChunkMutationOp[] = [];
  let cursorAnchor: ResolvedDocumentAnchor | undefined;
  let clearsEntireWindow = false;
  let clearedAnchorBlockId: string | undefined;
  let slotDelta = 0;

  for (let gi = 0; gi < resolvedGroups.length; gi += 1) {
    const g = resolvedGroups[gi]!;
    // Prefer keeping the right surviving chunk's identity when expanding right from index 0
    // and the leading chunks were completely emptied without surviving attachments.
    const firstChunk = chunks[g.firstIdx]!;
    const edits = groups[gi]!.edits;
    const attPlan = computeGroupAttachments(g.firstIdx, g.lastIdx, edits);
    if (!attPlan) return { ok: false, code: "revision_conflict", error: "Selected attachments changed.", matchCount: 0 };
    let cursor = firstChunk.start;
    for (const [j, edit] of edits.entries()) {
      const index = sorted.findIndex(e => e === edit);
      const inv = inverseEdits[index]!;
      slotDelta += readSlice(cursor, edit.from, attPlan.after).length - (edit.from - cursor);
      inverseEdits[index] = {
        ...inv, from: inv.from + slotDelta, to: inv.to + slotDelta,
        restoreText: readSlice(edit.from, edit.to, attPlan.before),
        ...(j === 0 && attPlan.removed.length ? { restoreAttachments: attPlan.removed } : {}),
        ...(j === 0 && attPlan.restored.length ? { removeAttachmentIds: attPlan.restored.map(a => a.id) } : {}),
      };
      cursor = edit.to;
    }
    const spanEnd = chunks[g.lastIdx]!.end;
    slotDelta += readSlice(cursor, spanEnd, attPlan.after).length - (spanEnd - cursor);
    const hasOpaqueGroupAttachment = chunks
      .slice(g.firstIdx, g.lastIdx + 1)
      .some((ch) => ch.hasAttachments === true && (ch.attachments?.length ?? 0) === 0);
    const groupRetainsAttachments = attPlan.kept.length > 0 || hasOpaqueGroupAttachment;

    const { mergedBody: finalMergedBody, firstEditOffsetInMerged } = attPlan.after.size
      ? computeGroupBody(g.firstIdx, g.lastIdx, edits, attPlan.after)
      : g;

    if (finalMergedBody.length === 0 && !groupRetainsAttachments) {
      // Every chunk in `[g.firstIdx .. g.lastIdx]` was deleted (e.g. entire window cleared).
      if (g.firstIdx === 0 && g.lastIdx === chunks.length - 1) {
        clearsEntireWindow = true;
        clearedAnchorBlockId = firstChunk.chunkId;
      }
      for (let c = g.firstIdx; c <= g.lastIdx; c += 1) {
        const ch = chunks[c]!;
        operations.push({
          kind: "recall",
          chunkId: ch.chunkId,
          ...(ch.hasAttachments ? { clearAttachments: true } : {}),
        });
      }
      continue;
    }

    const carrierAttachmentsChanged =
      attPlan.anyTouched
      || (attPlan.kept.length !== (firstChunk.attachments?.length ?? 0));
    if (finalMergedBody !== firstChunk.body || carrierAttachmentsChanged) {
      operations.push({
        kind: "edit",
        chunkId: firstChunk.chunkId,
        previousBody: firstChunk.body,
        nextBody: finalMergedBody,
        ...(carrierAttachmentsChanged ? { nextAttachments: attPlan.kept } : {}),
      });
    }
    if (gi === 0 && finalMergedBody.length > 0) {
      const clampedCaret = channelDocClampCharSpan(
        finalMergedBody.length,
        firstEditOffsetInMerged,
        firstEditOffsetInMerged,
      );
      const firstInv = inverseEdits[0]!;
      cursorAnchor = {
        startChunkId: firstChunk.chunkId,
        startCharOffset: clampedCaret.end,
        endChunkId: firstChunk.chunkId,
        endCharOffset: clampedCaret.end,
        docStart: firstInv.to,
        docEnd: firstInv.to,
        backwards: false,
        singleChunk: true,
        text: "",
        windowToken: window.view.windowToken ?? {
          contentRevision: window.view.contentRevision ?? 0,
          firstBlockId: chunks[0]?.chunkId ?? null,
          lastBlockId: chunks[chunks.length - 1]?.chunkId ?? null,
          totalChars,
        },
        chunkId: firstChunk.chunkId,
        charOffset: clampedCaret.end,
        charEnd: clampedCaret.end,
        docOffset: firstInv.to,
      };
    }
    for (let c = g.firstIdx + 1; c <= g.lastIdx; c += 1) {
      const subsumed = chunks[c]!;
      const hasOpaqueSubsumedAttachment =
        subsumed.hasAttachments === true && (subsumed.attachments?.length ?? 0) === 0;
      if (hasOpaqueSubsumedAttachment) {
        operations.push({
          kind: "edit",
          chunkId: subsumed.chunkId,
          previousBody: subsumed.body,
          nextBody: "",
        });
      } else {
        operations.push({
          kind: "recall",
          chunkId: subsumed.chunkId,
          ...(subsumed.hasAttachments ? { clearAttachments: true } : {}),
        });
      }
    }
  }

  let totalDelta = slotDelta;
  for (const edit of sorted) {
    totalDelta += edit.insertText.length - (edit.to - edit.from);
  }
  const nextTotalChars = Math.max(0, totalChars + totalDelta);
  const firstInv = inverseEdits[0]!;

  return {
    ok: true,
    mode: "replace_range",
    operations,
    appliedStart: firstInv.from,
    appliedEnd: firstInv.to,
    totalChars: nextTotalChars,
    ...(clearsEntireWindow ? { clearsEntireWindow: true } : {}),
    ...(clearedAnchorBlockId ? { clearedAnchorBlockId } : {}),
    forwardEdits: sorted,
    inverseEdits,
    ...(cursorAnchor ? { cursorAnchor } : {}),
  };
}

/**
 * Translates a blockless document edit (`patch`, `insert_after`, `append`, or `replace_range`)
 * into an exact, partition-invariant set of storage-chunk mutations.
 */
export function planChannelDocumentPatch(
  window: ChannelDocumentWindow,
  request: ChannelDocumentPatchRequest,
): ChannelDocumentPatchPlan {
  if (request.expectedRevision !== undefined && window.view.contentRevision !== undefined) {
    if (request.expectedRevision !== window.view.contentRevision) {
      return {
        ok: false,
        code: "revision_conflict",
        error: "Document revision changed since you read it.",
        matchCount: 0,
      };
    }
  }

  if (request.mode === "append") {
    const baseLen = window.view.totalChars;
    const sepLen = baseLen > 0 ? CHANNEL_DOCUMENT_SEPARATOR.length : 0;
    const appliedStart = baseLen + sepLen;
    const appliedEnd = appliedStart + request.text.length;
    return {
      ok: true,
      mode: "append",
      operations: [{ kind: "append", body: request.text }],
      appliedStart,
      appliedEnd,
      totalChars: appliedEnd,
    };
  }

  if (request.mode === "replace_range") {
    const effectiveRange = request.windowToken && !request.range.windowToken
      ? { ...request.range, windowToken: request.windowToken }
      : request.range;
    const located = locateDocumentAnchor(window, { range: effectiveRange });
    if (!located.ok) {
      return { ok: false, code: located.code, error: located.error, matchCount: 0 };
    }
    if (request.wholeBlock) {
      const block = window.chunks.find(ch => ch.chunkId === effectiveRange.anchor.blockId);
      if (!block || block.body !== effectiveRange.quote || located.anchor.docStart !== block.start ||
          located.anchor.docEnd !== block.end || effectiveRange.focus.blockId !== block.chunkId) {
        return { ok: false, code: "revision_conflict", error: "The document section changed.", matchCount: 0 };
      }
    }
    const planned = planChannelDocumentRangeEdits(window, [
      {
        from: located.anchor.docStart,
        to: located.anchor.docEnd,
        insertText: request.text,
        ...(effectiveRange.quote !== undefined ? { expectedText: effectiveRange.quote } : {}),
      },
    ]);
    if (!planned.ok) return planned;
    return { ...planned, mode: "replace_range" };
  }

  const slice = resolveWindowTokenSlice(window, request.windowToken);
  if (!slice.ok) {
    return { ok: false, code: slice.code, error: slice.error, matchCount: 0 };
  }
  const { searchSliceStart, searchSliceEnd } = slice;

  const needle = request.mode === "patch" ? request.oldText : request.anchorText;
  const located = locateUniqueTextSpan(
    window.view.text.slice(searchSliceStart, searchSliceEnd),
    needle,
    request.contextBefore,
    request.contextAfter,
  );
  if (!located.ok) {
    return {
      ok: false,
      code: located.code,
      matchCount: located.matchCount,
      error: located.code === "ambiguous_match"
        ? "Target text matched multiple places in the document; include more context so the edit is unambiguous."
        : "Target text was not found in the current document window.",
    };
  }

  const absStart = searchSliceStart + located.start;
  const absEnd = searchSliceStart + located.end;
  const patchStart = request.mode === "patch" ? absStart : absEnd;
  const patchEnd = absEnd;
  const replacement = request.mode === "patch" ? request.newText : request.text;

  const planned = planChannelDocumentRangeEdits(window, [
    { from: patchStart, to: patchEnd, insertText: replacement },
  ]);
  if (!planned.ok) return planned;
  return {
    ...planned,
    mode: request.mode,
  };
}

export interface LocatedDocumentComment {
  readonly chunkId: string;
  readonly chunkStart: number;
  readonly chunkLength: number;
  readonly version?: number;
  readonly id: string;
  readonly payload: ChannelDocumentCommentPayload;
}

export function buildDocumentCommentView(
  id: string,
  chunkStart: number,
  chunkLength: number,
  payload: ChannelDocumentCommentPayload,
  window?: ChannelDocumentWindow,
  startBlockId?: string,
): ChannelDocumentCommentView {
  const startSpan = channelDocClampCharSpan(chunkLength, payload.charStart, payload.charEnd);
  let docEnd = chunkStart + startSpan.end;
  let resolvedEndBlockId = startBlockId;
  let resolvedEndCharOffset = startSpan.end;

  if (payload.endChunkId && payload.endCharOffset !== undefined && window) {
    const endChunk = window.chunks.find((c) => c.chunkId === payload.endChunkId);
    if (endChunk) {
      const clampedEnd = channelDocClampCharSpan(endChunk.body.length, payload.endCharOffset, payload.endCharOffset);
      const candidateEnd = endChunk.start + clampedEnd.end;
      if (candidateEnd >= chunkStart + startSpan.start) {
        docEnd = candidateEnd;
        resolvedEndBlockId = endChunk.chunkId;
        resolvedEndCharOffset = clampedEnd.end;
      }
    }
  }

  return {
    id,
    docStart: chunkStart + startSpan.start,
    docEnd,
    ...(startBlockId ? { startBlockId, startCharOffset: startSpan.start } : {}),
    ...(resolvedEndBlockId ? { endBlockId: resolvedEndBlockId, endCharOffset: resolvedEndCharOffset } : {}),
    ...(payload.passage ? { passage: payload.passage } : {}),
    quote: payload.quote,
    body: payload.body,
    status: payload.status,
    authorLabel: payload.authorLabel,
    authorKind: payload.authorKind,
    ...(payload.authorInstanceId ? { authorInstanceId: payload.authorInstanceId } : {}),
    createdAt: payload.createdAt,
    ...(payload.resolvedAt ? { resolvedAt: payload.resolvedAt } : {}),
    ...(payload.resolvedBy ? { resolvedBy: payload.resolvedBy } : {}),
    replies: payload.replies,
  };
}

/**
 * Inverse edit starts already include the length deltas of preceding edits.
 * Transform in that same coordinate space before resolving storage carriers.
 * A quote lookup would be ambiguous when adjacent paragraphs repeat.
 */
export function planDocumentCommentMoves(
  before: ChannelDocumentWindow,
  after: ChannelDocumentWindow,
  edits: readonly PlannedRangeInverseEdit[],
  undo = false,
  entries = iterateDocumentCommentEntries(before),
  documents?: ReadonlyMap<string, import("@xmatrix/db").DocumentCrdt>,
  operations?: ReadonlyMap<string, readonly import("@xmatrix/db").TreeEdit[]>,
) {
  if (!edits.length || !before.chunks.length) return [];
  const byId = new Map(before.chunks.map(chunk => [chunk.chunkId, chunk]));
  const nextById = new Map(after.chunks.map(chunk => [chunk.chunkId, chunk]));
  const transforms = new Map<string, ReturnType<typeof documentPassageTransform>>();
  const projections = new Map<string, ReturnType<typeof markdownToPageDocSources>>();
  return entries.flatMap(({ id, version, chunkId, chunkStart, payload }) => {
    const tail = payload.endChunkId ? byId.get(payload.endChunkId) : undefined;
    if (payload.endChunkId && (!tail || payload.endCharOffset === undefined)) return [];
    let start = chunkStart + payload.charStart;
    let end = tail ? tail.start + payload.endCharOffset! : chunkStart + payload.charEnd;
    let length = before.view.totalChars;
    if (start > end || end > length) return [];
    // Clear has a single dormant carrier. Its authenticated inverse restores
    // the entire window into that carrier, with no original storage breaks.
    if (!after.chunks.length) {
      return [{
        id, previousBlockId: chunkId, blockId: before.chunks[0]!.chunkId,
        anchor: { charStart: start, charEnd: end, quote: payload.quote },
        ...(version !== undefined ? { expectedVersion: version } : {}),
      }];
    }
    let touched = false;
    let enclosingRewrite = false;
    for (const edit of edits) {
      const delLen = edit.restoreText.length;
      const insLen = edit.expectedText.length;
      if (start === end) {
        // A deleted range is a point. Never expand it onto the next character.
        if (undo && payload.passage?.kind !== "detached" && !delLen && edit.from === start && edit.expectedText === payload.quote) {
          end += insLen;
          touched = true;
        } else if (edit.from < start) {
          start = end = Math.max(edit.from, start - delLen) + insLen;
        }
      } else {
        // A flush can package unrelated edits into one replacement. An
        // explicit insertion/deletion still has stronger occurrence evidence.
        enclosingRewrite ||= insLen > 0 && delLen > 0 && edit.from < end && edit.from + delLen > start
          && (edit.from < start || edit.from + delLen > end);
        const moved = commentAnchorTransformEdit({
          anchorStart: start, anchorEnd: end, editStart: edit.from, delLen, insLen, oldLen: length,
        });
        start = moved.nextStart;
        end = moved.nextEnd;
        touched ||= moved.status !== "preserved";
      }
      length += insLen - delLen;
    }
    let passage: ChannelDocumentCommentPayload["passage"];
    const previous = byId.get(chunkId);
    const next = nextById.get(chunkId);
    const sameDocument = documents?.get(chunkId);
    const oldRange = { start: payload.charStart, end: payload.charEnd };
    const relative = payload.passage?.kind === "tree" ? payload.passage.relative
      : !payload.passage && !tail ? sameDocument?.pinPrevious?.(oldRange)?.relative : undefined;
    const located = relative && relative.epoch === sameDocument?.epoch
      ? (sameDocument.locatePrevious ?? sameDocument.locate)(relative) : undefined;
    const live = operations?.get(chunkId);
    const operation = !tail && live?.length && payload.charStart < payload.charEnd
      ? sameDocument?.operationRange?.(oldRange) : undefined;
    if (next && operation) {
      start = next.start + operation.start;
      end = next.start + operation.end;
      touched = true;
    } else if (operation === null || located === "ambiguous") {
      end = start;
    } else if (!tail && next && located && (start !== end || live?.length)) {
      start = next.start + located.range.start;
      end = next.start + located.range.end;
      passage = located.passage;
    } else if (!tail && next && located === null && live?.length) {
      end = start;
    } else if (enclosingRewrite && !tail && previous && next && payload.charEnd > payload.charStart) {
      let project = transforms.get(chunkId);
      if (!project) {
        project = documentPassageTransform(previous.body, next.body);
        transforms.set(chunkId, project);
      }
      const mapped = project({ start: payload.charStart, end: payload.charEnd }, payload.passage);
      if (mapped) {
        start = next.start + mapped.range.start;
        end = next.start + mapped.range.end;
        passage = mapped.passage;
      } else if (mapped === null) {
        end = start;
      }
    }
    const point = buildResolvedAnchorFromDocSpan(after, start, end);
    const sameBlock = point.singleChunk || start === end;
    if (payload.passage && sameBlock && !passage) {
      if (start === end) passage = { kind: "detached" };
      else {
        const target = nextById.get(point.startChunkId)!;
        let source = projections.get(target.chunkId);
        if (!source) {
          source = markdownToPageDocSources(target.body);
          projections.set(target.chunkId, source);
        }
        passage = passageOfSourceRange(source, { start: point.startCharOffset, end: point.charEnd }) ?? undefined;
      }
    }
    const committed = documents?.get(point.startChunkId);
    if (sameBlock && committed) {
      passage = start === end ? { kind: "detached" }
        : committed.pin({ start: point.startCharOffset, end: point.charEnd });
    }
    const anchor = {
      ...(passage ? { passage } : {}),
      charStart: point.startCharOffset,
      charEnd: start === end ? point.startCharOffset : point.charEnd,
      ...(!sameBlock ? { endChunkId: point.endChunkId, endCharOffset: point.endCharOffset } : {}),
      quote: touched && end > start ? point.text.slice(0, 4_000).replace(/[\uD800-\uDBFF]$/, "") : payload.quote,
    };
    if (chunkId === point.startChunkId && anchor.charStart === payload.charStart && anchor.charEnd === payload.charEnd
        && anchor.endChunkId === payload.endChunkId && anchor.endCharOffset === payload.endCharOffset
        && anchor.quote === payload.quote && JSON.stringify(passage) === JSON.stringify(payload.passage)) return [];
    return [{
      id, previousBlockId: chunkId, blockId: point.startChunkId, anchor,
      ...(version !== undefined ? { expectedVersion: version } : {}),
    }];
  });
}

function iterateDocumentCommentEntries(window: ChannelDocumentWindow): LocatedDocumentComment[] {
  const entries: LocatedDocumentComment[] = [];
  for (const chunk of window.chunks) {
    if (!chunk.annotations) continue;
    for (const raw of chunk.annotations) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      if (raw.namespace !== CHANNEL_DOCUMENT_COMMENT_NAMESPACE) continue;
      const id = typeof raw.id === "string" ? raw.id.trim() : "";
      if (!id) continue;
      const payload = parseChannelDocumentCommentPayload(raw.payload);
      if (!payload) continue;
      entries.push({
        chunkId: chunk.chunkId,
        chunkStart: chunk.start,
        chunkLength: chunk.body.length,
        ...(typeof raw.version === "number" ? { version: raw.version } : {}),
        id,
        payload,
      });
    }
  }
  return entries;
}

/**
 * Projects all character-range document comments stored in
 * `data.message_annotations` (`xmatrix.doc_comment.v1`) into continuous
 * UTF-16 character spans (including comments spanning across multiple blocks!).
 */
export function projectChannelDocumentComments(
  window: ChannelDocumentWindow,
  options?: { readonly includeResolved?: boolean },
): ChannelDocumentCommentView[] {
  const includeResolved = options?.includeResolved === true;
  return iterateDocumentCommentEntries(window)
    .filter((entry) => includeResolved || entry.payload.status !== "resolved")
    .map((entry) => ({
      ...(entry.version === undefined ? {} : { version: entry.version }),
      ...buildDocumentCommentView(
        entry.id,
        entry.chunkStart,
        entry.chunkLength,
        entry.payload,
        window,
        entry.chunkId,
      ),
    }));
}

/** Locates an existing Phase 2 document comment by its annotation ID inside the current window. */
export function findDocumentCommentById(
  window: ChannelDocumentWindow,
  commentId: string,
): LocatedDocumentComment | undefined {
  const wanted = commentId.trim();
  if (!wanted) return undefined;
  return iterateDocumentCommentEntries(window).find((entry) => itemMatchesCommentId(entry, wanted));
}

function itemMatchesCommentId(entry: LocatedDocumentComment, wanted: string): boolean {
  return entry.id === wanted;
}
