import {
  findChunkIndicesForSpan,
  isCollaborativeEditableChunkJson,
  locateUniqueTextSpanMbt,
  planLocateDocumentAnchorJson,
  planRangeEditsExpandStepJson,
  planRangeEditsFinalizeJson,
  planRangeEditsPrepareJson,
  prepareWindowTokenAlignment,
  projectChannelDocumentWindowJson,
  scanTransclusionCandidateLinesJson,
  truncateCommentQuoteMbt,
} from "#mbt/doc_connectors";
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
  effectiveBlockPosition,
  encodeMbtSentinelJson,
  extractChannelDocumentOutline,
  isDocumentBlockRecord,
  isHumanReadOnlyBlockKind,
  pageReferenceSpans,
  parseChannelDocumentCommentPayload,
  unshieldLoneSurrogatesInValue,
  type ChannelDocumentBlockSpan,
  type ChannelDocumentCommentPayload,
  type ChannelDocumentCommentView,
  type ChannelDocumentPatchRequest,
  type ChannelDocumentTransclusionRef,
  type ChannelDocumentView,
  type DirectedDocumentRange,
  type DocumentAttachmentRestoreEntry,
  type DocumentWindowToken,
} from "@xmatrix/protocol";
import type { DocumentBlockAttachmentReplacement } from "@xmatrix/db";
import { shieldJson } from "./mbt-json";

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

function serializeShielded(value: unknown): { readonly json: string; readonly shielded: boolean } {
  return shieldJson(value);
}

function windowTokenFor(window: ChannelDocumentWindow): DocumentWindowToken {
  return window.view.windowToken ?? {
    contentRevision: window.view.contentRevision ?? 0,
    firstBlockId: window.chunks[0]?.chunkId ?? null,
    lastBlockId: window.chunks[window.chunks.length - 1]?.chunkId ?? null,
    totalChars: window.view.totalChars,
  };
}

/** Use the same page reference grammar as the Web. A lone reference in backticks is a live chip. */
export function extractBlockTransclusions(body: string): ChannelDocumentTransclusionRef[] {
  const candidates = JSON.parse(scanTransclusionCandidateLinesJson(body)) as Array<{ offset: number; line: string }>;
  if (candidates.length === 0) return [];
  const refs: ChannelDocumentTransclusionRef[] = [];
  for (const { offset, line } of candidates) {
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
  return refs;
}

export function isCollaborativeEditableDocumentChunk(chunk: StorageChunkInput): boolean {
  const readOnlyKind = chunk.messageKind !== undefined && chunk.messageKind !== null
    ? isHumanReadOnlyBlockKind(chunk.messageKind)
    : false;
  return isCollaborativeEditableChunkJson(encodeMbtSentinelJson(chunk), readOnlyKind);
}

/**
 * True when an underlying Postgres storage row contributes visible prose to the
 * continuous blockless document view.
 */
export function isVisibleDocumentChunk(chunk: StorageChunkInput): boolean {
  if (!chunk.messageId || chunk.recalledAt || chunk.deletedAt) return false;
  const meta = chunk.metadata ?? undefined;
  const record = { messageId: chunk.messageId, body: chunk.body, metadata: meta };
  if (!isDocumentBlockRecord(record)) return false;
  if (classifyChannelRecordSurface(record) === "execution_activity" && channelActivityOf(meta)?.kind === "work") {
    return false;
  }
  return chunk.body.length > 0;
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
  const prepared = messages.map((msg) => {
    const visible = isVisibleDocumentChunk(msg);
    const editable = isCollaborativeEditableDocumentChunk(msg);
    const effectivePosition = effectiveBlockPosition(msg);
    const rawAtts = Array.isArray(msg.attachments) ? msg.attachments : [];
    const attachmentMediaRefs = visible
      ? rawAtts.map((item) => {
          if (!item || typeof item !== "object" || Array.isArray(item)) return "";
          const rec = item as Record<string, unknown>;
          if (typeof rec.contentHash !== "string" || typeof rec.mimeType !== "string" || typeof rec.name !== "string") return "";
          return channelMediaReference(rec.contentHash, rec.mimeType)
            ?? channelFileReference(rec.contentHash, rec.mimeType, rec.name)
            ?? "";
        })
      : [];
    return {
      messageId: msg.messageId,
      ...(typeof msg.sequence === "number" ? { sequence: msg.sequence } : {}),
      ...(effectivePosition !== undefined ? { effectivePosition } : {}),
      ...(typeof msg.entityVersion === "number" ? { entityVersion: msg.entityVersion } : {}),
      body: msg.body,
      isRecalled: Boolean(msg.recalledAt),
      isDeleted: Boolean(msg.deletedAt),
      visible,
      editable,
      ...(Array.isArray(msg.annotations) && msg.annotations.length > 0 ? { annotations: msg.annotations } : {}),
      ...(rawAtts.length > 0 ? { attachments: rawAtts, attachmentMediaRefs } : {}),
      hasAttachments: msg.hasAttachments === true,
      ...(visible ? { transclusions: extractBlockTransclusions(msg.body) } : {}),
    };
  });

  const enc = serializeShielded(prepared);
  const raw = projectChannelDocumentWindowJson(
    channelId,
    enc.json,
    hasOlder,
    typeof metadata?.historyHeadSequence === "number",
    metadata?.historyHeadSequence ?? 0,
    typeof metadata?.contentRevision === "number",
    metadata?.contentRevision ?? 0,
  );
  const parsed = JSON.parse(raw) as {
    view: ChannelDocumentView & { blocks: ChannelDocumentBlockSpan[] };
    chunks: ChannelDocumentChunk[];
    recalledCarrierBlockId?: string;
  };
  const win = enc.shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
  const outline = extractChannelDocumentOutline(win.view.text);
  return {
    view: {
      ...win.view,
      ...(outline.length > 0 ? { outline } : {}),
    },
    chunks: win.chunks,
    ...(win.recalledCarrierBlockId ? { recalledCarrierBlockId: win.recalledCarrierBlockId } : {}),
  };
}

/**
 * Aligns an incoming `DocumentWindowToken` against the authoritative loaded window
 * using the Z3-proved `channelDocWindowTokenMatches` guard.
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
  const prep = prepareWindowTokenAlignment(
    window.chunks.map((c) => c.chunkId),
    window.chunks.map((c) => c.start),
    window.chunks.map((c) => c.end),
    window.view.totalChars,
    token.firstBlockId !== null,
    token.firstBlockId ?? "",
    token.lastBlockId !== null,
    token.lastBlockId ?? "",
  );
  const verdict = channelDocWindowTokenMatches({
    actualRevision,
    expectedRevision: token.contentRevision,
    actualTotalChars: prep.actualTotalChars,
    expectedTotalChars: token.totalChars,
    firstBlockMatches: prep.firstBlockMatches,
    lastBlockMatches: prep.lastBlockMatches,
  });
  if (verdict === "revision_conflict") {
    return { ok: false, code: "revision_conflict", error: "Document revision changed since window was read." };
  }
  if (prep.isEmptyToken) {
    if (verdict !== "match") {
      return { ok: false, code: "window_mismatch", error: "Document window is no longer empty." };
    }
    return { ok: true, offsetShift: 0, firstChunkIndex: 0, lastChunkIndex: -1 };
  }
  if (verdict !== "match" || !prep.validSubslice) {
    return {
      ok: false,
      code: "window_mismatch",
      error: "Document offsets belong to a different window slice; refresh the document window and retry.",
    };
  }
  return {
    ok: true,
    offsetShift: prep.offsetShift,
    firstChunkIndex: prep.firstChunkIndex,
    lastChunkIndex: prep.lastChunkIndex,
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
  const res = locateUniqueTextSpanMbt(
    text,
    needle,
    contextBefore !== undefined,
    contextBefore ?? "",
    contextAfter !== undefined,
    contextAfter ?? "",
  );
  if (res.ok) return { ok: true, start: res.start, end: res.end };
  return {
    ok: false,
    code: res.code === "ambiguous_match" ? "ambiguous_match" : "target_not_found",
    matchCount: res.matchCount,
  };
}

function buildResolvedAnchorFromDocSpan(
  window: ChannelDocumentWindow,
  rawAnchorDoc: number,
  rawFocusDoc: number,
): ResolvedDocumentAnchor {
  const directed = channelDocDirectedRange(window.view.totalChars, rawAnchorDoc, rawFocusDoc);
  const startDoc = directed.rangeStart;
  const endDoc = directed.rangeEnd;

  const indices = findChunkIndicesForSpan(
    window.chunks.map((c) => c.start),
    window.chunks.map((c) => c.end),
    startDoc,
    endDoc,
  );
  const startChunk = window.chunks[indices.startIdx]!;
  const startLocal = channelDocLocalOffset(startDoc, startChunk.start, startChunk.body.length);
  const endChunk = window.chunks[indices.endIdx]!;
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
    windowToken: windowTokenFor(window),
    chunkId: startChunk.chunkId,
    charOffset: firstChunkSpan.start,
    charEnd: firstChunkSpan.end,
    docOffset: startDoc,
  };
}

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

  const winEnc = serializeShielded({ view: { text: window.view.text, hasOlder: window.view.hasOlder }, chunks: window.chunks });
  const qEnc = serializeShielded(query);
  const raw = planLocateDocumentAnchorJson(
    winEnc.json,
    qEnc.json,
    slice.offsetShift,
    slice.hasValidatedToken,
    slice.searchSliceStart,
    slice.searchSliceEnd,
  );
  const plan = JSON.parse(raw) as
    | { ok: false; code: DocumentAnchorErrorCode; error: string }
    | { ok: true; clamp: boolean; rawAnchorDoc: number; rawFocusDoc: number; expectedQuotes: string[]; quoteConflictMsg: string };
  if (!plan.ok) return plan;

  const expectedQuotes = winEnc.shielded || qEnc.shielded
    ? unshieldLoneSurrogatesInValue(plan.expectedQuotes)
    : plan.expectedQuotes;

  const anchor = plan.clamp
    ? (() => {
        const clamped = channelDocClampCharSpan(window.view.totalChars, plan.rawAnchorDoc, plan.rawFocusDoc);
        return buildResolvedAnchorFromDocSpan(window, clamped.start, clamped.end);
      })()
    : buildResolvedAnchorFromDocSpan(window, plan.rawAnchorDoc, plan.rawFocusDoc);

  if (expectedQuotes.some((quote) => quote !== anchor.text)) {
    return { ok: false, code: "revision_conflict", error: plan.quoteConflictMsg };
  }
  return { ok: true, anchor };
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

  const tail = sorted.find((edit) => edit.appendAtTail);
  if (tail) {
    const totalChars = window.view.totalChars;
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

  const winEnc = serializeShielded({
    view: { text: window.view.text, totalChars: window.view.totalChars },
    chunks: window.chunks,
    ...(window.recalledCarrierBlockId ? { recalledCarrierBlockId: window.recalledCarrierBlockId } : {}),
  });
  const editsEnc = serializeShielded(rawEdits);
  const shielded = winEnc.shielded || editsEnc.shielded;

  const prep = JSON.parse(
    planRangeEditsPrepareJson(
      winEnc.json,
      editsEnc.json,
      options?.transactionClearProofPrefix !== undefined,
      options?.transactionClearProofPrefix ?? "",
    ),
  ) as
    | { stage: "done"; plan: ChannelDocumentPatchPlan }
    | {
        stage: "groups";
        sortedEdits: RangeEditInput[];
        inverseEdits: PlannedRangeInverseEdit[];
        groups: Array<{ firstIdx: number; lastIdx: number; edits: number[]; mergedBody: string; firstEditOffset: number }>;
        expandCandidate?: {
          gi: number;
          totalChars: number;
          spanStart: number;
          spanEnd: number;
          patchStart: number;
          patchEnd: number;
          hasPrevChunk: boolean;
          hasNextChunk: boolean;
        };
      };

  if (prep.stage === "done") {
    return shielded ? unshieldLoneSurrogatesInValue(prep.plan) : prep.plan;
  }

  const sortedJson = JSON.stringify(prep.sortedEdits);
  let groups = prep.groups;
  let candidate = prep.expandCandidate;
  while (candidate) {
    const decision = channelDocMergeSpanBounds({
      totalChars: candidate.totalChars,
      spanStart: candidate.spanStart,
      spanEnd: candidate.spanEnd,
      patchStart: candidate.patchStart,
      patchEnd: candidate.patchEnd,
      replacementLength: 0,
      hasPrevChunk: candidate.hasPrevChunk,
      hasNextChunk: candidate.hasNextChunk,
    });
    if (!decision.expandLeft && !decision.expandRight) break;
    const next = JSON.parse(
      planRangeEditsExpandStepJson(
        winEnc.json,
        sortedJson,
        JSON.stringify(groups),
        candidate.gi,
        decision.expandLeft,
        decision.expandRight,
      ),
    ) as { groups: typeof groups; expandCandidate?: typeof candidate };
    groups = next.groups;
    candidate = next.expandCandidate;
  }

  const singleSlices: Record<string, { localStart: number; localEnd: number }> = {};
  for (let gi = 0; gi < groups.length; gi += 1) {
    const g = groups[gi]!;
    if (g.firstIdx === g.lastIdx && g.edits.length === 1) {
      const ch = window.chunks[g.firstIdx]!;
      const only = prep.sortedEdits[g.edits[0]!]!;
      singleSlices[String(gi)] = channelDocPatchChunkSlice(ch.start, ch.body.length, only.from, only.to);
    }
  }

  const fin = JSON.parse(
    planRangeEditsFinalizeJson(
      winEnc.json,
      sortedJson,
      JSON.stringify(prep.inverseEdits),
      JSON.stringify(groups),
      JSON.stringify(singleSlices),
    ),
  ) as {
    stage: "done";
    plan: ChannelDocumentPatchPlan;
    caretCandidate?: { chunkId: string; bodyLength: number; offset: number; docPos: number };
  };

  const basePlan = shielded ? unshieldLoneSurrogatesInValue(fin.plan) : fin.plan;
  if (!basePlan.ok || !fin.caretCandidate) return basePlan;

  const cc = fin.caretCandidate;
  const clampedCaret = channelDocClampCharSpan(cc.bodyLength, cc.offset, cc.offset);
  const cursorAnchor: ResolvedDocumentAnchor = {
    startChunkId: cc.chunkId,
    startCharOffset: clampedCaret.end,
    endChunkId: cc.chunkId,
    endCharOffset: clampedCaret.end,
    docStart: cc.docPos,
    docEnd: cc.docPos,
    backwards: false,
    singleChunk: true,
    text: "",
    windowToken: windowTokenFor(window),
    chunkId: cc.chunkId,
    charOffset: clampedCaret.end,
    charEnd: clampedCaret.end,
    docOffset: cc.docPos,
  };
  return { ...basePlan, cursorAnchor };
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
      return { ok: false, code: "revision_conflict", error: "Document revision changed since you read it.", matchCount: 0 };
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
    if (!located.ok) return { ok: false, code: located.code, error: located.error, matchCount: 0 };
    if (request.wholeBlock) {
      const block = window.chunks.find((ch) => ch.chunkId === effectiveRange.anchor.blockId);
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
  if (!slice.ok) return { ok: false, code: slice.code, error: slice.error, matchCount: 0 };

  const needle = request.mode === "patch" ? request.oldText : request.anchorText;
  const located = locateUniqueTextSpan(
    window.view.text.slice(slice.searchSliceStart, slice.searchSliceEnd),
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

  const absStart = slice.searchSliceStart + located.start;
  const absEnd = slice.searchSliceStart + located.end;
  const planned = planChannelDocumentRangeEdits(window, [
    {
      from: request.mode === "patch" ? absStart : absEnd,
      to: absEnd,
      insertText: request.mode === "patch" ? request.newText : request.text,
    },
  ]);
  if (!planned.ok) return planned;
  return { ...planned, mode: request.mode };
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

export function planDocumentCommentMoves(
  before: ChannelDocumentWindow,
  after: ChannelDocumentWindow,
  edits: readonly PlannedRangeInverseEdit[],
  undo = false,
  entries = iterateDocumentCommentEntries(before),
  documents?: ReadonlyMap<string, import("@xmatrix/db").DocumentCrdt>,
) {
  if (!edits.length || !before.chunks.length) return [];
  const byId = new Map(before.chunks.map((chunk) => [chunk.chunkId, chunk]));
  const nextById = new Map(after.chunks.map((chunk) => [chunk.chunkId, chunk]));
  const transforms = new Map<string, ReturnType<typeof documentPassageTransform>>();
  const projections = new Map<string, ReturnType<typeof markdownToPageDocSources>>();
  return entries.flatMap(({ id, version, chunkId, chunkStart, payload }) => {
    const tail = payload.endChunkId ? byId.get(payload.endChunkId) : undefined;
    if (payload.endChunkId && (!tail || payload.endCharOffset === undefined)) return [];
    let start = chunkStart + payload.charStart;
    let end = tail ? tail.start + payload.endCharOffset! : chunkStart + payload.charEnd;
    let length = before.view.totalChars;
    if (start > end || end > length) return [];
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
        if (undo && payload.passage?.kind !== "detached" && !delLen && edit.from === start && edit.expectedText === payload.quote) {
          end += insLen;
          touched = true;
        } else if (edit.from < start) {
          start = end = Math.max(edit.from, start - delLen) + insLen;
        }
      } else {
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
    if (!tail && next && previous && oldRange.end > oldRange.start) {
      let move = sameDocument?.move ?? transforms.get(chunkId);
      if (!move && enclosingRewrite) {
        const project = documentPassageTransform(previous.body, next.body);
        transforms.set(chunkId, project);
        move = project;
      }
      const mapped = move?.(oldRange, payload.passage);
      if (mapped) {
        start = next.start + mapped.range.start;
        end = next.start + mapped.range.end;
        passage = mapped.passage;
        touched = true;
      } else if (mapped === null) end = start;
    }
    const point = buildResolvedAnchorFromDocSpan(after, start, end);
    const sameBlock = point.singleChunk || start === end;
    if (payload.passage && sameBlock && !passage && !documents?.has(point.startChunkId)) {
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
      quote: touched && end > start ? truncateCommentQuoteMbt(point.text) : payload.quote,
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

export function findDocumentCommentById(
  window: ChannelDocumentWindow,
  commentId: string,
): LocatedDocumentComment | undefined {
  const wanted = commentId.trim();
  if (!wanted) return undefined;
  return iterateDocumentCommentEntries(window).find((entry) => entry.id === wanted);
}
