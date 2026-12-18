import {
  channelDocClampCharSpan,
  channelDocLocalOffset,
  channelDocPatchChunkSlice,
} from "@xmatrix/core-mbt";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  CHANNEL_DOCUMENT_SEPARATOR,
  channelActivityOf,
  compareMessagePosition,
  effectiveBlockPosition,
  extractChannelDocumentOutline,
  isNonDocumentRuntimeRecord,
  isRetiredPlanActivity,
  parseChannelDocumentCommentPayload,
  type ChannelDocumentCommentPayload,
  type ChannelDocumentCommentView,
  type ChannelDocumentPatchRequest,
  type ChannelDocumentView,
} from "@xmatrix/protocol";

export interface StorageChunkInput {
  readonly messageId: string;
  readonly sequence?: number;
  readonly position?: string | null;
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
  readonly start: number;
  readonly end: number;
  readonly body: string;
  readonly annotations?: readonly Record<string, unknown>[];
  readonly hasAttachments?: boolean;
}

export interface ChannelDocumentWindow {
  readonly view: ChannelDocumentView;
  readonly chunks: readonly ChannelDocumentChunk[];
}

export interface ResolvedDocumentAnchor {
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
    }
  | {
      readonly kind: "recall";
      readonly chunkId: string;
    }
  | {
      readonly kind: "append";
      readonly body: string;
    };

export type ChannelDocumentPatchPlan =
  | {
      readonly ok: true;
      readonly mode: ChannelDocumentPatchRequest["mode"];
      readonly operations: readonly ChunkMutationOp[];
      readonly appliedStart: number;
      readonly appliedEnd: number;
      readonly totalChars: number;
      readonly cursorAnchor?: ResolvedDocumentAnchor;
    }
  | {
      readonly ok: false;
      readonly code: "target_not_found" | "ambiguous_match";
      readonly error: string;
      readonly matchCount: number;
    };

/**
 * True when an underlying Postgres storage row contributes visible prose to the
 * continuous blockless document view (skipping recalled/deleted rows, execution
 * work traces, and retired plan rows).
 */
export function isVisibleDocumentChunk(chunk: StorageChunkInput): boolean {
  if (!chunk.messageId || chunk.recalledAt || chunk.deletedAt) return false;
  const meta = chunk.metadata ?? undefined;
  if (isNonDocumentRuntimeRecord({ messageId: chunk.messageId, body: chunk.body, metadata: meta })) {
    return false;
  }
  if (meta) {
    if (isRetiredPlanActivity(meta)) return false;
    const activity = channelActivityOf(meta);
    if (activity?.kind === "work") return false;
  }
  return chunk.body.length > 0;
}

/**
 * Projects ordered underlying storage chunks into a continuous Markdown document
 * with exact `[start, end)` character spans and zero exposed `messageId`s.
 */
export function projectChannelDocumentWindow(
  channelId: string,
  messages: readonly StorageChunkInput[],
  hasOlder: boolean,
  metadata?: ChannelDocumentProjectionMetadata,
): ChannelDocumentWindow {
  const chunks: ChannelDocumentChunk[] = [];
  const parts: string[] = [];
  let cursor = 0;
  let earliestSequence: number | undefined;
  let earliestPosition: { readonly position: string; readonly messageId: string } | undefined;
  let latestPosition: { readonly position: string; readonly messageId: string } | undefined;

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
    if (!isVisibleDocumentChunk(msg)) continue;
    if (chunks.length > 0) {
      parts.push(CHANNEL_DOCUMENT_SEPARATOR);
      cursor += CHANNEL_DOCUMENT_SEPARATOR.length;
    }
    const start = cursor;
    const end = start + msg.body.length;
    const hasAttachments = msg.hasAttachments === true || (Array.isArray(msg.attachments) && msg.attachments.length > 0);
    chunks.push({
      chunkId: msg.messageId,
      ...(typeof msg.sequence === "number" ? { sequence: msg.sequence } : {}),
      start,
      end,
      body: msg.body,
      ...(Array.isArray(msg.annotations) && msg.annotations.length > 0 ? { annotations: msg.annotations } : {}),
      ...(hasAttachments ? { hasAttachments: true } : {}),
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
      ...(contentRevision !== undefined ? { contentRevision } : {}),
      ...(outline.length > 0 ? { outline } : {}),
    },
    chunks,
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

/**
 * Resolves a blockless continuous-document position (`quote` or `docOffset`) to an
 * internal `(chunkId, charOffset, charEnd)` anchor using the Z3-proved local offset projection.
 */
export function locateDocumentAnchor(
  window: ChannelDocumentWindow,
  query: {
    readonly quote?: string;
    readonly docOffset?: number;
    readonly docEnd?: number;
    readonly contextBefore?: string;
    readonly contextAfter?: string;
  },
):
  | { readonly ok: true; readonly anchor: ResolvedDocumentAnchor }
  | { readonly ok: false; readonly code: "target_not_found" | "ambiguous_match"; readonly error: string } {
  if (window.chunks.length === 0) {
    return { ok: false, code: "target_not_found", error: "Document has no visible content yet." };
  }

  let startDoc = 0;
  let endDoc = 0;
  if (query.quote !== undefined) {
    const found = locateUniqueTextSpan(window.view.text, query.quote, query.contextBefore, query.contextAfter);
    if (!found.ok) {
      return {
        ok: false,
        code: found.code,
        error: found.code === "ambiguous_match"
          ? "Quote matches multiple passages in the document; include more surrounding text."
          : "Quote was not found in the current document window.",
      };
    }
    startDoc = found.start;
    endDoc = found.end;
  } else {
    const clamped = channelDocClampCharSpan(
      window.view.totalChars,
      query.docOffset ?? 0,
      query.docEnd ?? query.docOffset ?? 0,
    );
    startDoc = clamped.start;
    endDoc = clamped.end;
  }

  let targetChunk = window.chunks[window.chunks.length - 1]!;
  for (const chunk of window.chunks) {
    if (startDoc <= chunk.end) {
      targetChunk = chunk;
      break;
    }
  }
  const localStart = channelDocLocalOffset(startDoc, targetChunk.start, targetChunk.body.length);
  const localEnd = channelDocLocalOffset(endDoc, targetChunk.start, targetChunk.body.length);
  const span = channelDocClampCharSpan(targetChunk.body.length, localStart, localEnd);
  return {
    ok: true,
    anchor: {
      chunkId: targetChunk.chunkId,
      charOffset: span.start,
      charEnd: span.end,
      docOffset: startDoc,
    },
  };
}

/**
 * Translates a blockless document edit (`patch`, `insert_after`, or `append`) into an
 * exact, minimal set of storage-chunk mutations verified by `channelDocPatchChunkSlice`.
 */
export function planChannelDocumentPatch(
  window: ChannelDocumentWindow,
  request: ChannelDocumentPatchRequest,
): ChannelDocumentPatchPlan {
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

  const needle = request.mode === "patch" ? request.oldText : request.anchorText;
  const located = locateUniqueTextSpan(window.view.text, needle, request.contextBefore, request.contextAfter);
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

  const patchStart = request.mode === "patch" ? located.start : located.end;
  const patchEnd = located.end;
  const replacement = request.mode === "patch" ? request.newText : request.text;
  const operations: ChunkMutationOp[] = [];
  let firstCrossChunk: { readonly chunk: ChannelDocumentChunk; readonly prefix: string } | null = null;
  let lastCrossSuffix = "";
  const subsumedChunks: ChannelDocumentChunk[] = [];
  let cursorAnchor: ResolvedDocumentAnchor | undefined;

  for (const chunk of window.chunks) {
    const slice = channelDocPatchChunkSlice(chunk.start, chunk.body.length, patchStart, patchEnd);
    if (slice.role === "untouched") continue;
    if (slice.role === "single_chunk") {
      const nextBody = `${chunk.body.slice(0, slice.localStart)}${replacement}${chunk.body.slice(slice.localEnd)}`;
      const caretOffset = slice.localStart + replacement.length;
      const clamped = channelDocClampCharSpan(nextBody.length, slice.localStart, caretOffset);
      if (nextBody.length === 0 && !chunk.hasAttachments) {
        operations.push({ kind: "recall", chunkId: chunk.chunkId });
      } else {
        operations.push({ kind: "edit", chunkId: chunk.chunkId, previousBody: chunk.body, nextBody });
        if (nextBody.length > 0) {
          cursorAnchor = {
            chunkId: chunk.chunkId,
            charOffset: clamped.end,
            charEnd: clamped.end,
            docOffset: patchStart + replacement.length,
          };
        }
      }
      break;
    }
    if (slice.role === "cross_first") {
      firstCrossChunk = { chunk, prefix: chunk.body.slice(0, slice.localStart) };
    } else if (slice.role === "cross_middle") {
      subsumedChunks.push(chunk);
    } else if (slice.role === "cross_last") {
      lastCrossSuffix = chunk.body.slice(slice.localEnd);
      subsumedChunks.push(chunk);
    }
  }

  if (firstCrossChunk) {
    const mergedBody = `${firstCrossChunk.prefix}${replacement}${lastCrossSuffix}`;
    if (mergedBody.length === 0 && !firstCrossChunk.chunk.hasAttachments) {
      operations.push({ kind: "recall", chunkId: firstCrossChunk.chunk.chunkId });
    } else {
      operations.push({
        kind: "edit",
        chunkId: firstCrossChunk.chunk.chunkId,
        previousBody: firstCrossChunk.chunk.body,
        nextBody: mergedBody,
      });
      if (mergedBody.length > 0) {
        const caret = channelDocClampCharSpan(
          mergedBody.length,
          firstCrossChunk.prefix.length,
          firstCrossChunk.prefix.length + replacement.length,
        );
        cursorAnchor = {
          chunkId: firstCrossChunk.chunk.chunkId,
          charOffset: caret.end,
          charEnd: caret.end,
          docOffset: patchStart + replacement.length,
        };
      }
    }
    for (const subsumed of subsumedChunks) {
      if (subsumed.hasAttachments) {
        operations.push({
          kind: "edit",
          chunkId: subsumed.chunkId,
          previousBody: subsumed.body,
          nextBody: "",
        });
      } else {
        operations.push({ kind: "recall", chunkId: subsumed.chunkId });
      }
    }
  }

  const nextTotalChars = Math.max(0, window.view.totalChars - (patchEnd - patchStart) + replacement.length);
  return {
    ok: true,
    mode: request.mode,
    operations,
    appliedStart: patchStart,
    appliedEnd: patchStart + replacement.length,
    totalChars: nextTotalChars,
    ...(cursorAnchor ? { cursorAnchor } : {}),
  };
}

export interface LocatedDocumentComment {
  readonly chunkId: string;
  readonly chunkStart: number;
  readonly chunkLength: number;
  readonly id: string;
  readonly payload: ChannelDocumentCommentPayload;
}

export function buildDocumentCommentView(
  id: string,
  chunkStart: number,
  chunkLength: number,
  payload: ChannelDocumentCommentPayload,
): ChannelDocumentCommentView {
  const span = channelDocClampCharSpan(chunkLength, payload.charStart, payload.charEnd);
  return {
    id,
    docStart: chunkStart + span.start,
    docEnd: chunkStart + span.end,
    quote: payload.quote,
    body: payload.body,
    status: payload.status,
    authorLabel: payload.authorLabel,
    authorKind: payload.authorKind,
    createdAt: payload.createdAt,
    ...(payload.resolvedAt ? { resolvedAt: payload.resolvedAt } : {}),
    ...(payload.resolvedBy ? { resolvedBy: payload.resolvedBy } : {}),
    replies: payload.replies,
  };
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
        id,
        payload,
      });
    }
  }
  return entries;
}

/**
 * Projects all Phase 2 character-range document comments stored in
 * `data.message_annotations` (`xmatrix.doc_comment.v1`) into blockless views
 * anchored by continuous-document UTF-16 character spans (zero `messageId`s).
 */
export function projectChannelDocumentComments(
  window: ChannelDocumentWindow,
  options?: { readonly includeResolved?: boolean },
): ChannelDocumentCommentView[] {
  const includeResolved = options?.includeResolved === true;
  return iterateDocumentCommentEntries(window)
    .filter((entry) => includeResolved || entry.payload.status === "open")
    .map((entry) =>
      buildDocumentCommentView(entry.id, entry.chunkStart, entry.chunkLength, entry.payload),
    );
}

/** Locates an existing Phase 2 document comment by its annotation ID inside the current window. */
export function findDocumentCommentById(
  window: ChannelDocumentWindow,
  commentId: string,
): LocatedDocumentComment | undefined {
  const wanted = commentId.trim();
  if (!wanted) return undefined;
  return iterateDocumentCommentEntries(window).find((entry) => entry.id === wanted);
}
