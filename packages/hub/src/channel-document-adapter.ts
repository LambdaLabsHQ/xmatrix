import {
  findChunkIndicesForSpan, isCollaborativeEditableChunkJson, locateUniqueTextSpanMbt,
  planLocateDocumentAnchorJson, planRangeEditsExpandStepJson, planRangeEditsFinalizeJson,
  planRangeEditsPrepareJson, prepareWindowTokenAlignment, projectChannelDocumentWindowJson,
  scanTransclusionCandidateLinesJson, truncateCommentQuoteMbt,
} from "#mbt/doc_connectors";
import {
  buildCommentMoveResultJson, buildDocumentCommentViewJson, buildResolvedAnchorJson,
  deriveWindowTokenJson, extractRawCommentAnnotationsJson, formatLocateTextErrorMbt,
  isEnclosingRewriteEditMbt, planChannelDocPatchPrelimJson, planTailAppendFinalJson,
  planTailAppendValidationJson, planWholeBlockConflictMbt, planWindowTokenAlignVerdictJson,
  transformZeroSpanCommentEditMbt,
} from "#mbt/runtime_transport_tail";
import { documentPassageTransform, markdownToPageDocSources, passageOfSourceRange } from "@xmatrix/protocol/page-document";
import {
  commentAnchorTransformEdit, channelDocClampCharSpan, channelDocDirectedRange,
  channelDocLocalOffset, channelDocMergeSpanBounds, channelDocPatchChunkSlice, channelDocWindowTokenMatches,
} from "@xmatrix/core-mbt";
import {
  channelActivityOf, channelFileReference, channelMediaReference, classifyChannelRecordSurface,
  effectiveBlockPosition, encodeMbtSentinelJson, extractChannelDocumentOutline, isDocumentBlockRecord,
  isHumanReadOnlyBlockKind, pageReferenceSpans, parseChannelDocumentCommentPayload,
  type ChannelDocumentBlockSpan, type ChannelDocumentCommentPayload, type ChannelDocumentCommentView,
  type ChannelDocumentPatchRequest, type ChannelDocumentTransclusionRef, type ChannelDocumentView,
  type DirectedDocumentRange, type DocumentAttachmentRestoreEntry, type DocumentWindowToken,
} from "@xmatrix/protocol";
import type { DocumentBlockAttachmentReplacement } from "@xmatrix/db";
import { shieldJson, unshieldValue } from "./mbt-json";

export interface StorageChunkInput {
  readonly messageId: string; readonly sequence?: number; readonly position?: string | null;
  readonly entityVersion?: number; readonly authorKind?: string | null; readonly messageKind?: string | null;
  readonly body: string; readonly recalledAt?: string | null; readonly deletedAt?: string | null;
  readonly metadata?: Record<string, unknown> | null; readonly annotations?: readonly Record<string, unknown>[] | null;
  readonly attachments?: readonly unknown[] | null; readonly hasAttachments?: boolean;
}
export interface ChannelDocumentProjectionMetadata { readonly historyHeadSequence?: number; readonly contentRevision?: number }
export interface ChannelDocumentChunk {
  readonly chunkId: string; readonly sequence?: number; readonly entityVersion?: number;
  readonly start: number; readonly end: number; readonly body: string; readonly editable: boolean;
  readonly annotations?: readonly Record<string, unknown>[]; readonly attachments?: readonly DocumentBlockAttachmentReplacement[];
  readonly hasAttachments?: boolean; readonly transclusions?: readonly ChannelDocumentTransclusionRef[];
}
export interface ChannelDocumentWindow {
  readonly view: ChannelDocumentView; readonly chunks: readonly ChannelDocumentChunk[]; readonly recalledCarrierBlockId?: string;
}
export interface ResolvedDocumentAnchor {
  readonly startChunkId: string; readonly startCharOffset: number; readonly endChunkId: string; readonly endCharOffset: number;
  readonly docStart: number; readonly docEnd: number; readonly backwards: boolean; readonly singleChunk: boolean;
  readonly text: string; readonly windowToken: DocumentWindowToken;
  readonly chunkId: string; readonly charOffset: number; readonly charEnd: number; readonly docOffset: number;
}
export type ChunkMutationOp =
  | { readonly kind: "edit"; readonly chunkId: string; readonly previousBody: string; readonly nextBody: string; readonly nextAttachments?: readonly DocumentBlockAttachmentReplacement[] }
  | { readonly kind: "recall"; readonly chunkId: string; readonly clearAttachments?: boolean; readonly expectedEntityVersion?: number }
  | { readonly kind: "restore"; readonly chunkId: string; readonly nextBody: string; readonly transactionClearProofOpId: string; readonly nextAttachments?: readonly DocumentBlockAttachmentReplacement[] }
  | { readonly kind: "append"; readonly body: string };
export type DocumentAnchorErrorCode = "target_not_found" | "ambiguous_match" | "revision_conflict" | "window_mismatch" | "overlapping_spans" | "document_readonly";
export interface PlannedRangeInverseEdit {
  readonly removeAttachmentIds?: readonly string[]; readonly from: number; readonly to: number;
  readonly expectedText: string; readonly restoreText: string; readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
}
export type ChannelDocumentPatchPlan =
  | {
      readonly ok: true; readonly mode: ChannelDocumentPatchRequest["mode"]; readonly operations: readonly ChunkMutationOp[];
      readonly appliedStart: number; readonly appliedEnd: number; readonly totalChars: number;
      readonly clearsEntireWindow?: boolean; readonly clearedAnchorBlockId?: string;
      readonly forwardEdits?: readonly RangeEditInput[]; readonly inverseEdits?: readonly PlannedRangeInverseEdit[];
      readonly cursorAnchor?: ResolvedDocumentAnchor;
    }
  | { readonly ok: false; readonly code: DocumentAnchorErrorCode; readonly error: string; readonly matchCount: number };
export interface RangeEditInput {
  readonly from: number; readonly to: number; readonly insertText: string; readonly expectedText?: string;
  readonly removeAttachmentIds?: readonly string[]; readonly restoreAttachments?: readonly DocumentAttachmentRestoreEntry[];
  readonly appendAtTail?: boolean;
}
export interface LocatedDocumentComment {
  readonly chunkId: string; readonly chunkStart: number; readonly chunkLength: number;
  readonly version?: number; readonly id: string; readonly payload: ChannelDocumentCommentPayload;
}

function windowTokenFor(window: ChannelDocumentWindow): DocumentWindowToken {
  if (window.view.windowToken) return window.view.windowToken;
  return JSON.parse(deriveWindowTokenJson(
    false, window.view.contentRevision ?? 0, window.chunks[0]?.chunkId ?? "",
    window.chunks[window.chunks.length - 1]?.chunkId ?? "", window.view.totalChars,
  )) as DocumentWindowToken;
}

export function extractBlockTransclusions(body: string): ChannelDocumentTransclusionRef[] {
  const candidates = JSON.parse(scanTransclusionCandidateLinesJson(body)) as Array<{ offset: number; line: string }>;
  const refs: ChannelDocumentTransclusionRef[] = [];
  for (const { offset, line } of candidates) {
    const masked = line.replace(/`+([^`]*)`+/gu, (code: string, inner: string) => {
      const value = inner.trim();
      const [ref] = pageReferenceSpans(value);
      return ref && ref.text === value ? code : " ".repeat(code.length);
    });
    for (const ref of pageReferenceSpans(masked)) {
      refs.push({ pageId: ref.pageId, ...(ref.blockId ? { sectionSlug: ref.blockId } : {}), rawToken: ref.text, tokenStart: offset + ref.start, tokenEnd: offset + ref.end });
    }
  }
  return refs;
}

export function isCollaborativeEditableDocumentChunk(chunk: StorageChunkInput): boolean {
  const readOnlyKind = chunk.messageKind !== undefined && chunk.messageKind !== null ? isHumanReadOnlyBlockKind(chunk.messageKind) : false;
  return isCollaborativeEditableChunkJson(encodeMbtSentinelJson(chunk), readOnlyKind);
}

export function isVisibleDocumentChunk(chunk: StorageChunkInput): boolean {
  if (!chunk.messageId || chunk.recalledAt || chunk.deletedAt) return false;
  const meta = chunk.metadata ?? undefined;
  const record = { messageId: chunk.messageId, body: chunk.body, metadata: meta };
  if (!isDocumentBlockRecord(record)) return false;
  if (classifyChannelRecordSurface(record) === "execution_activity" && channelActivityOf(meta)?.kind === "work") return false;
  return chunk.body.length > 0;
}

export function projectChannelDocumentWindow(
  channelId: string, messages: readonly StorageChunkInput[], hasOlder: boolean, metadata?: ChannelDocumentProjectionMetadata,
): ChannelDocumentWindow {
  const prepared = messages.map((msg) => {
    const visible = isVisibleDocumentChunk(msg);
    const rawAtts = Array.isArray(msg.attachments) ? msg.attachments : [];
    const attachmentMediaRefs = visible ? rawAtts.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return "";
      const r = item as Record<string, unknown>;
      if (typeof r.contentHash !== "string" || typeof r.mimeType !== "string" || typeof r.name !== "string") return "";
      return channelMediaReference(r.contentHash, r.mimeType) ?? channelFileReference(r.contentHash, r.mimeType, r.name) ?? "";
    }) : [];
    const effectivePosition = effectiveBlockPosition(msg);
    return {
      messageId: msg.messageId, ...(typeof msg.sequence === "number" ? { sequence: msg.sequence } : {}),
      ...(effectivePosition !== undefined ? { effectivePosition } : {}),
      ...(typeof msg.entityVersion === "number" ? { entityVersion: msg.entityVersion } : {}),
      body: msg.body, isRecalled: Boolean(msg.recalledAt), isDeleted: Boolean(msg.deletedAt),
      visible, editable: isCollaborativeEditableDocumentChunk(msg),
      ...(Array.isArray(msg.annotations) && msg.annotations.length > 0 ? { annotations: msg.annotations } : {}),
      ...(rawAtts.length > 0 ? { attachments: rawAtts, attachmentMediaRefs } : {}),
      hasAttachments: msg.hasAttachments === true,
      ...(visible ? { transclusions: extractBlockTransclusions(msg.body) } : {}),
    };
  });
  const enc = shieldJson(prepared);
  const win = unshieldValue(
    JSON.parse(projectChannelDocumentWindowJson(
      channelId, enc.json, hasOlder, typeof metadata?.historyHeadSequence === "number", metadata?.historyHeadSequence ?? 0,
      typeof metadata?.contentRevision === "number", metadata?.contentRevision ?? 0,
    )) as { view: ChannelDocumentView & { blocks: ChannelDocumentBlockSpan[] }; chunks: ChannelDocumentChunk[]; recalledCarrierBlockId?: string },
    enc.shielded,
  );
  const outline = extractChannelDocumentOutline(win.view.text);
  return {
    view: { ...win.view, ...(outline.length > 0 ? { outline } : {}) },
    chunks: win.chunks,
    ...(win.recalledCarrierBlockId ? { recalledCarrierBlockId: win.recalledCarrierBlockId } : {}),
  };
}

export function alignDocumentWindowToToken(window: ChannelDocumentWindow, token: DocumentWindowToken):
  | { readonly ok: true; readonly offsetShift: number; readonly firstChunkIndex: number; readonly lastChunkIndex: number }
  | { readonly ok: false; readonly code: "revision_conflict" | "window_mismatch"; readonly error: string } {
  const prep = prepareWindowTokenAlignment(
    window.chunks.map((c) => c.chunkId), window.chunks.map((c) => c.start), window.chunks.map((c) => c.end),
    window.view.totalChars, token.firstBlockId !== null, token.firstBlockId ?? "", token.lastBlockId !== null, token.lastBlockId ?? "",
  );
  const verdict = channelDocWindowTokenMatches({
    actualRevision: window.view.contentRevision ?? 0, expectedRevision: token.contentRevision,
    actualTotalChars: prep.actualTotalChars, expectedTotalChars: token.totalChars,
    firstBlockMatches: prep.firstBlockMatches, lastBlockMatches: prep.lastBlockMatches,
  });
  return JSON.parse(planWindowTokenAlignVerdictJson(
    verdict, prep.isEmptyToken, prep.validSubslice, prep.offsetShift, prep.firstChunkIndex, prep.lastChunkIndex,
  )) as
    | { readonly ok: true; readonly offsetShift: number; readonly firstChunkIndex: number; readonly lastChunkIndex: number }
    | { readonly ok: false; readonly code: "revision_conflict" | "window_mismatch"; readonly error: string };
}

export function locateUniqueTextSpan(text: string, needle: string, contextBefore?: string, contextAfter?: string):
  | { readonly ok: true; readonly start: number; readonly end: number }
  | { readonly ok: false; readonly code: "target_not_found" | "ambiguous_match"; readonly matchCount: number } {
  const res = locateUniqueTextSpanMbt(text, needle, contextBefore !== undefined, contextBefore ?? "", contextAfter !== undefined, contextAfter ?? "");
  return res.ok ? { ok: true, start: res.start, end: res.end } : { ok: false, code: res.code === "ambiguous_match" ? "ambiguous_match" : "target_not_found", matchCount: res.matchCount };
}

function buildResolvedAnchorFromDocSpan(window: ChannelDocumentWindow, rawAnchorDoc: number, rawFocusDoc: number): ResolvedDocumentAnchor {
  const directed = channelDocDirectedRange(window.view.totalChars, rawAnchorDoc, rawFocusDoc);
  const indices = findChunkIndicesForSpan(window.chunks.map((c) => c.start), window.chunks.map((c) => c.end), directed.rangeStart, directed.rangeEnd);
  const startChunk = window.chunks[indices.startIdx]!;
  const endChunk = window.chunks[indices.endIdx]!;
  const startLocal = channelDocLocalOffset(directed.rangeStart, startChunk.start, startChunk.body.length);
  const endLocal = channelDocLocalOffset(directed.rangeEnd, endChunk.start, endChunk.body.length);
  const singleChunk = startChunk.chunkId === endChunk.chunkId;
  const firstChunkSpan = channelDocClampCharSpan(startChunk.body.length, startLocal, singleChunk ? endLocal : startChunk.body.length);
  const txtEnc = shieldJson(window.view.text.slice(directed.rangeStart, directed.rangeEnd));
  return unshieldValue(
    JSON.parse(buildResolvedAnchorJson(
      startChunk.chunkId, firstChunkSpan.start, endChunk.chunkId, endLocal, directed.rangeStart, directed.rangeEnd,
      directed.isBackwards, singleChunk, JSON.parse(txtEnc.json) as string, JSON.stringify(windowTokenFor(window)), firstChunkSpan.end,
    )) as ResolvedDocumentAnchor,
    txtEnc.shielded,
  );
}

function resolveWindowTokenSlice(window: ChannelDocumentWindow, token: DocumentWindowToken | undefined) {
  if (!token) return { ok: true as const, offsetShift: 0, hasValidatedToken: false, searchSliceStart: 0, searchSliceEnd: window.view.totalChars };
  const aligned = alignDocumentWindowToToken(window, token);
  if (!aligned.ok) return aligned;
  const hasSpan = aligned.firstChunkIndex >= 0 && aligned.lastChunkIndex >= aligned.firstChunkIndex;
  return {
    ok: true as const, offsetShift: aligned.offsetShift, hasValidatedToken: true,
    searchSliceStart: hasSpan ? window.chunks[aligned.firstChunkIndex]!.start : 0,
    searchSliceEnd: hasSpan ? window.chunks[aligned.lastChunkIndex]!.end : window.view.totalChars,
  };
}

export function locateDocumentAnchor(
  window: ChannelDocumentWindow,
  query: {
    readonly quote?: string; readonly docOffset?: number; readonly docEnd?: number; readonly windowToken?: DocumentWindowToken;
    readonly range?: DirectedDocumentRange; readonly startBlockId?: string; readonly startCharOffset?: number;
    readonly endBlockId?: string; readonly endCharOffset?: number; readonly contextBefore?: string; readonly contextAfter?: string;
  },
): { readonly ok: true; readonly anchor: ResolvedDocumentAnchor } | { readonly ok: false; readonly code: DocumentAnchorErrorCode; readonly error: string } {
  if (window.chunks.length === 0) return { ok: false, code: "target_not_found", error: "Document has no visible content yet." };
  const slice = resolveWindowTokenSlice(window, query.range?.windowToken ?? query.windowToken);
  if (!slice.ok) return slice;
  const winEnc = shieldJson({ view: { text: window.view.text, hasOlder: window.view.hasOlder }, chunks: window.chunks });
  const qEnc = shieldJson(query);
  const plan = JSON.parse(planLocateDocumentAnchorJson(
    winEnc.json, qEnc.json, slice.offsetShift, slice.hasValidatedToken, slice.searchSliceStart, slice.searchSliceEnd,
  )) as { ok: false; code: DocumentAnchorErrorCode; error: string }
    | { ok: true; clamp: boolean; rawAnchorDoc: number; rawFocusDoc: number; expectedQuotes: string[]; quoteConflictMsg: string };
  if (!plan.ok) return plan;
  const expectedQuotes = unshieldValue(plan.expectedQuotes, winEnc.shielded || qEnc.shielded);
  const anchor = plan.clamp
    ? (() => { const c = channelDocClampCharSpan(window.view.totalChars, plan.rawAnchorDoc, plan.rawFocusDoc); return buildResolvedAnchorFromDocSpan(window, c.start, c.end); })()
    : buildResolvedAnchorFromDocSpan(window, plan.rawAnchorDoc, plan.rawFocusDoc);
  return expectedQuotes.some((quote) => quote !== anchor.text)
    ? { ok: false, code: "revision_conflict", error: plan.quoteConflictMsg }
    : { ok: true, anchor };
}

export function planChannelDocumentRangeEdits(
  window: ChannelDocumentWindow, rawEdits: readonly RangeEditInput[], options?: { readonly transactionClearProofPrefix?: string },
): ChannelDocumentPatchPlan {
  const editsEnc = shieldJson(rawEdits);
  const tailCheck = unshieldValue(
    JSON.parse(planTailAppendValidationJson(editsEnc.json, window.view.totalChars)) as
      | { kind: "error"; code: DocumentAnchorErrorCode; error: string }
      | { kind: "no_tail" } | { kind: "tail"; appendedBody: string; prefixEdits: RangeEditInput[] },
    editsEnc.shielded,
  );
  if (tailCheck.kind === "error") return { ok: false, code: tailCheck.code, error: tailCheck.error, matchCount: 0 };
  if (tailCheck.kind === "tail") {
    const prefix = tailCheck.prefixEdits.length > 0 ? planChannelDocumentRangeEdits(window, tailCheck.prefixEdits) : undefined;
    if (prefix && !prefix.ok) return prefix;
    const pEnc = shieldJson({ appendedBody: tailCheck.appendedBody, prefix: prefix ?? null });
    const pVals = JSON.parse(pEnc.json) as { appendedBody: string; prefix: unknown };
    return unshieldValue(JSON.parse(planTailAppendFinalJson(
      pVals.appendedBody, window.view.totalChars, window.chunks.length > 0, Boolean(prefix), JSON.stringify(pVals.prefix ?? {}),
    )) as ChannelDocumentPatchPlan, pEnc.shielded);
  }
  const winEnc = shieldJson({
    view: { text: window.view.text, totalChars: window.view.totalChars }, chunks: window.chunks,
    ...(window.recalledCarrierBlockId ? { recalledCarrierBlockId: window.recalledCarrierBlockId } : {}),
  });
  const shielded = winEnc.shielded || editsEnc.shielded;
  const prep = JSON.parse(planRangeEditsPrepareJson(
    winEnc.json, editsEnc.json, options?.transactionClearProofPrefix !== undefined, options?.transactionClearProofPrefix ?? "",
  )) as { stage: "done"; plan: ChannelDocumentPatchPlan } | {
    stage: "groups"; sortedEdits: RangeEditInput[]; inverseEdits: PlannedRangeInverseEdit[];
    groups: Array<{ firstIdx: number; lastIdx: number; edits: number[]; mergedBody: string; firstEditOffset: number }>;
    expandCandidate?: { gi: number; totalChars: number; spanStart: number; spanEnd: number; patchStart: number; patchEnd: number; hasPrevChunk: boolean; hasNextChunk: boolean };
  };
  if (prep.stage === "done") return unshieldValue(prep.plan, shielded);

  const sortedJson = JSON.stringify(prep.sortedEdits);
  let groups = prep.groups;
  let candidate = prep.expandCandidate;
  while (candidate) {
    const d = channelDocMergeSpanBounds({
      totalChars: candidate.totalChars, spanStart: candidate.spanStart, spanEnd: candidate.spanEnd,
      patchStart: candidate.patchStart, patchEnd: candidate.patchEnd, replacementLength: 0,
      hasPrevChunk: candidate.hasPrevChunk, hasNextChunk: candidate.hasNextChunk,
    });
    if (!d.expandLeft && !d.expandRight) break;
    const next = JSON.parse(planRangeEditsExpandStepJson(winEnc.json, sortedJson, JSON.stringify(groups), candidate.gi, d.expandLeft, d.expandRight)) as { groups: typeof groups; expandCandidate?: typeof candidate };
    groups = next.groups; candidate = next.expandCandidate;
  }
  const singleSlices: Record<string, { localStart: number; localEnd: number }> = {};
  for (let gi = 0; gi < groups.length; gi += 1) {
    const g = groups[gi]!;
    if (g.firstIdx === g.lastIdx && g.edits.length === 1) {
      const ch = window.chunks[g.firstIdx]!; const only = prep.sortedEdits[g.edits[0]!]!;
      singleSlices[String(gi)] = channelDocPatchChunkSlice(ch.start, ch.body.length, only.from, only.to);
    }
  }
  const fin = JSON.parse(planRangeEditsFinalizeJson(winEnc.json, sortedJson, JSON.stringify(prep.inverseEdits), JSON.stringify(groups), JSON.stringify(singleSlices))) as {
    stage: "done"; plan: ChannelDocumentPatchPlan; caretCandidate?: { chunkId: string; bodyLength: number; offset: number; docPos: number };
  };
  const basePlan = unshieldValue(fin.plan, shielded);
  if (!basePlan.ok || !fin.caretCandidate) return basePlan;
  const cc = fin.caretCandidate;
  const clamped = channelDocClampCharSpan(cc.bodyLength, cc.offset, cc.offset);
  return {
    ...basePlan,
    cursorAnchor: JSON.parse(buildResolvedAnchorJson(
      cc.chunkId, clamped.end, cc.chunkId, clamped.end, cc.docPos, cc.docPos, false, true, "", JSON.stringify(windowTokenFor(window)), clamped.end,
    )) as ResolvedDocumentAnchor,
  };
}

export function planChannelDocumentPatch(window: ChannelDocumentWindow, request: ChannelDocumentPatchRequest): ChannelDocumentPatchPlan {
  const prelim = JSON.parse(planChannelDocPatchPrelimJson(
    request.expectedRevision !== undefined, request.expectedRevision ?? 0,
    window.view.contentRevision !== undefined, window.view.contentRevision ?? 0,
    request.mode, window.view.totalChars, request.mode === "append" ? request.text : "",
  )) as { kind: "error"; code: DocumentAnchorErrorCode; error: string; matchCount: number }
    | { kind: "done"; plan: ChannelDocumentPatchPlan } | { kind: "continue" };
  if (prelim.kind === "error") return { ok: false, code: prelim.code, error: prelim.error, matchCount: prelim.matchCount };
  if (prelim.kind === "done" || request.mode === "append") return prelim.kind === "done" ? prelim.plan : { ok: false, code: "target_not_found", error: "Append failed", matchCount: 0 };

  if (request.mode === "replace_range") {
    const effectiveRange = request.windowToken && !request.range.windowToken ? { ...request.range, windowToken: request.windowToken } : request.range;
    const located = locateDocumentAnchor(window, { range: effectiveRange });
    if (!located.ok) return { ok: false, code: located.code, error: located.error, matchCount: 0 };
    if (request.wholeBlock) {
      const block = window.chunks.find((ch) => ch.chunkId === effectiveRange.anchor.blockId);
      if (planWholeBlockConflictMbt(
        Boolean(block), block?.body ?? "", effectiveRange.quote ?? "", effectiveRange.quote !== undefined,
        located.anchor.docStart, block?.start ?? -1, located.anchor.docEnd, block?.end ?? -1,
        effectiveRange.focus.blockId ?? "", block?.chunkId ?? "",
      )) return { ok: false, code: "revision_conflict", error: "The document section changed.", matchCount: 0 };
    }
    const planned = planChannelDocumentRangeEdits(window, [{
      from: located.anchor.docStart, to: located.anchor.docEnd, insertText: request.text,
      ...(effectiveRange.quote !== undefined ? { expectedText: effectiveRange.quote } : {}),
    }]);
    return planned.ok ? { ...planned, mode: "replace_range" } : planned;
  }

  const slice = resolveWindowTokenSlice(window, request.windowToken);
  if (!slice.ok) return { ok: false, code: slice.code, error: slice.error, matchCount: 0 };
  const located = locateUniqueTextSpan(
    window.view.text.slice(slice.searchSliceStart, slice.searchSliceEnd),
    request.mode === "patch" ? request.oldText : request.anchorText, request.contextBefore, request.contextAfter,
  );
  if (!located.ok) return { ok: false, code: located.code, matchCount: located.matchCount, error: formatLocateTextErrorMbt(located.code) };
  const absStart = slice.searchSliceStart + located.start;
  const absEnd = slice.searchSliceStart + located.end;
  const planned = planChannelDocumentRangeEdits(window, [{
    from: request.mode === "patch" ? absStart : absEnd, to: absEnd,
    insertText: request.mode === "patch" ? request.newText : request.text,
  }]);
  return planned.ok ? { ...planned, mode: request.mode } : planned;
}

export function buildDocumentCommentView(
  id: string, chunkStart: number, chunkLength: number, payload: ChannelDocumentCommentPayload, window?: ChannelDocumentWindow, startBlockId?: string,
): ChannelDocumentCommentView {
  const startSpan = channelDocClampCharSpan(chunkLength, payload.charStart, payload.charEnd);
  const endChunk = payload.endChunkId && payload.endCharOffset !== undefined && window
    ? window.chunks.find((c) => c.chunkId === payload.endChunkId) : undefined;
  const clampedEnd = endChunk ? channelDocClampCharSpan(endChunk.body.length, payload.endCharOffset!, payload.endCharOffset!).end : 0;
  const enc = shieldJson(payload);
  return unshieldValue(JSON.parse(buildDocumentCommentViewJson(
    id, chunkStart, startSpan.start, startSpan.end, enc.json,
    Boolean(endChunk), endChunk?.chunkId ?? "", endChunk?.start ?? 0, clampedEnd, startBlockId ?? "",
  )) as ChannelDocumentCommentView, enc.shielded);
}

export function planDocumentCommentMoves(
  before: ChannelDocumentWindow, after: ChannelDocumentWindow, edits: readonly PlannedRangeInverseEdit[],
  undo = false, entries = iterateDocumentCommentEntries(before), documents?: ReadonlyMap<string, import("@xmatrix/db").DocumentCrdt>,
) {
  if (!edits.length || !before.chunks.length) return [];
  const byId = new Map(before.chunks.map((c) => [c.chunkId, c]));
  const nextById = new Map(after.chunks.map((c) => [c.chunkId, c]));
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
      return [{ id, previousBlockId: chunkId, blockId: before.chunks[0]!.chunkId, anchor: { charStart: start, charEnd: end, quote: payload.quote }, ...(version !== undefined ? { expectedVersion: version } : {}) }];
    }
    let touched = false;
    let enclosingRewrite = false;
    for (const edit of edits) {
      const delLen = edit.restoreText.length; const insLen = edit.expectedText.length;
      if (start === end) {
        const m0 = transformZeroSpanCommentEditMbt(start, undo, payload.passage?.kind === "detached", edit.from, delLen, insLen, edit.expectedText === payload.quote);
        start = m0.nextStart; end = m0.nextEnd; touched ||= m0.touched;
      } else {
        enclosingRewrite ||= isEnclosingRewriteEditMbt(start, end, edit.from, delLen, insLen);
        const moved = commentAnchorTransformEdit({ anchorStart: start, anchorEnd: end, editStart: edit.from, delLen, insLen, oldLen: length });
        start = moved.nextStart; end = moved.nextEnd; touched ||= moved.status !== "preserved";
      }
      length += insLen - delLen;
    }
    let passage: ChannelDocumentCommentPayload["passage"];
    const previous = byId.get(chunkId); const next = nextById.get(chunkId);
    const oldRange = { start: payload.charStart, end: payload.charEnd };
    if (!tail && next && previous && oldRange.end > oldRange.start) {
      let move = documents?.get(chunkId)?.move ?? transforms.get(chunkId);
      if (!move && enclosingRewrite) { const proj = documentPassageTransform(previous.body, next.body); transforms.set(chunkId, proj); move = proj; }
      const mapped = move?.(oldRange, payload.passage);
      if (mapped) { start = next.start + mapped.range.start; end = next.start + mapped.range.end; passage = mapped.passage; touched = true; }
      else if (mapped === null) end = start;
    }
    const point = buildResolvedAnchorFromDocSpan(after, start, end);
    const sameBlock = point.singleChunk || start === end;
    if (payload.passage && sameBlock && !passage && !documents?.has(point.startChunkId)) {
      if (start === end) passage = { kind: "detached" };
      else {
        const target = nextById.get(point.startChunkId)!;
        const source = projections.get(target.chunkId) ?? (() => { const s = markdownToPageDocSources(target.body); projections.set(target.chunkId, s); return s; })();
        passage = passageOfSourceRange(source, { start: point.startCharOffset, end: point.charEnd }) ?? undefined;
      }
    }
    const committed = documents?.get(point.startChunkId);
    if (sameBlock && committed) passage = start === end ? { kind: "detached" } : committed.pin({ start: point.startCharOffset, end: point.charEnd });
    const pEnc = shieldJson(payload);
    const qEnc = shieldJson(touched && end > start ? truncateCommentQuoteMbt(point.text) : payload.quote);
    const passEnc = passage ? shieldJson(passage) : { json: "", shielded: false };
    const built = unshieldValue(
      JSON.parse(buildCommentMoveResultJson(
        id, version !== undefined, version ?? 0, chunkId, pEnc.json, point.startChunkId, point.startCharOffset,
        point.charEnd, point.endChunkId, point.endCharOffset, start === end, sameBlock, JSON.parse(qEnc.json) as string, Boolean(passage), passEnc.json,
      )) as { changed: false } | { changed: true; move: { id: string; previousBlockId: string; blockId: string; expectedVersion?: number; anchor: { passage?: ChannelDocumentCommentPayload["passage"]; charStart: number; charEnd: number; endChunkId?: string; endCharOffset?: number; quote: string } } },
      pEnc.shielded || qEnc.shielded || passEnc.shielded,
    );
    return built.changed ? [built.move] : [];
  });
}

function iterateDocumentCommentEntries(window: ChannelDocumentWindow): LocatedDocumentComment[] {
  const enc = shieldJson(window.chunks.map((c) => ({ chunkId: c.chunkId, start: c.start, bodyLength: c.body.length, annotations: c.annotations })));
  const raw = unshieldValue(
    JSON.parse(extractRawCommentAnnotationsJson(enc.json)) as Array<{ chunkId: string; chunkStart: number; chunkLength: number; version?: number; id: string; rawPayload: unknown }>,
    enc.shielded,
  );
  const entries: LocatedDocumentComment[] = [];
  for (const item of raw) {
    const payload = parseChannelDocumentCommentPayload(item.rawPayload);
    if (payload) entries.push({ chunkId: item.chunkId, chunkStart: item.chunkStart, chunkLength: item.chunkLength, ...(item.version !== undefined ? { version: item.version } : {}), id: item.id, payload });
  }
  return entries;
}

export function projectChannelDocumentComments(window: ChannelDocumentWindow, options?: { readonly includeResolved?: boolean }): ChannelDocumentCommentView[] {
  const includeResolved = options?.includeResolved === true;
  return iterateDocumentCommentEntries(window)
    .filter((entry) => includeResolved || entry.payload.status !== "resolved")
    .map((entry) => ({ ...(entry.version === undefined ? {} : { version: entry.version }), ...buildDocumentCommentView(entry.id, entry.chunkStart, entry.chunkLength, entry.payload, window, entry.chunkId) }));
}

export function findDocumentCommentById(window: ChannelDocumentWindow, commentId: string): LocatedDocumentComment | undefined {
  const wanted = commentId.trim();
  return wanted ? iterateDocumentCommentEntries(window).find((entry) => entry.id === wanted) : undefined;
}
