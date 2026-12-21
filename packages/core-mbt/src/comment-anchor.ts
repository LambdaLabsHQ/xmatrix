import {
  comment_anchor_transform_edit,
  comment_ast_run_map_range,
  comment_block_slot_decision,
  comment_composer_handoff_decision,
  comment_crystallize_transition,
  comment_host_ownership_step,
  comment_inline_anchor_alignment,
  comment_inline_code_raw_span,
  comment_mount_key_source,
  comment_pick_nearest_occurrence,
  comment_reply_order_cmp,
  comment_reply_placement_decision,
  comment_slot_placement_decision,
  comment_thread_visible_window,
  comment_timeline_hosting_decision,
  comment_visual_line_compare,
  comment_visual_line_slot_pos,
  markdown_next_bracket_target,
  page_comment_transition,
  read_selection_trigger_decision,
  resolve_comment_anchor_span,
  selection_bar_vertical_placement,
  selection_toolbar_capabilities,
} from "#mbt";
import { i64, num, toUtf16Codes } from "./primitives.js";

// --- Unified Comment Anchor, Slot Conservation & Page In-Place Lifecycle Algebra ---

const COMMENT_MAX_OFFSET = 100_000_000;
const COMMENT_MAX_SPAN_LEN = 10_000_000;

const clampCommentOffset = (v: number): number =>
  Math.min(COMMENT_MAX_OFFSET, Math.max(0, Math.trunc(v)));

export interface CommentMappedSpanResult {
  readonly hit: boolean;
  readonly start: number;
  readonly end: number;
}

export function commentAstRunMapRange(i: {
  readonly rawStart: number;
  readonly rawEnd: number;
  readonly runRawStart: number;
  readonly runRawEnd: number;
  readonly runRenderedStart: number;
  readonly runRenderedEnd: number;
}): CommentMappedSpanResult {
  const rawStart = clampCommentOffset(i.rawStart);
  const rawEnd = Math.max(rawStart, clampCommentOffset(i.rawEnd));
  const runRawStart = clampCommentOffset(i.runRawStart);
  const runRawEnd = Math.min(runRawStart + COMMENT_MAX_SPAN_LEN, Math.max(runRawStart, clampCommentOffset(i.runRawEnd)));
  const runRenderedStart = clampCommentOffset(i.runRenderedStart);
  const runRenderedEnd = Math.min(
    runRenderedStart + COMMENT_MAX_SPAN_LEN,
    Math.max(runRenderedStart, clampCommentOffset(i.runRenderedEnd)),
  );
  const raw = comment_ast_run_map_range(
    i64(rawStart),
    i64(rawEnd),
    i64(runRawStart),
    i64(runRawEnd),
    i64(runRenderedStart),
    i64(runRenderedEnd),
  ) as { hit: boolean; span_start: bigint; span_end: bigint };
  return {
    hit: raw.hit,
    start: num(raw.span_start),
    end: num(raw.span_end),
  };
}

export function commentPickNearestOccurrence(
  targetStart: number,
  bestStart: number,
  candidateStart: number,
): boolean {
  return comment_pick_nearest_occurrence(
    clampCommentOffset(targetStart),
    clampCommentOffset(bestStart),
    clampCommentOffset(candidateStart),
  );
}

export interface CommentSlotPlacementResult {
  readonly mode: "inline_passage" | "end_fallback";
  readonly widgetPos: number;
  readonly highlightFrom: number;
  readonly highlightTo: number;
}

export function commentSlotPlacementDecision(i: {
  readonly hasInlineRange: boolean;
  readonly fromPos: number;
  readonly toPos: number;
  readonly inTextblock: boolean;
  readonly textblockAfter: number;
  readonly docEnd: number;
}): CommentSlotPlacementResult {
  const docEnd = clampCommentOffset(i.docEnd);
  const fromPos = clampCommentOffset(i.fromPos);
  const toPos = clampCommentOffset(i.toPos);
  const textblockAfter = Math.min(docEnd, clampCommentOffset(i.textblockAfter));
  const raw = comment_slot_placement_decision(
    i.hasInlineRange,
    fromPos,
    toPos,
    i.inTextblock,
    textblockAfter,
    docEnd,
  ) as { mode: number; widget_pos: number; highlight_from: number; highlight_to: number };
  return {
    mode: raw.mode === 1 ? "inline_passage" : "end_fallback",
    widgetPos: raw.widget_pos,
    highlightFrom: raw.highlight_from,
    highlightTo: raw.highlight_to,
  };
}

export type PageCommentLifecycleStatus = "open" | "resolving" | "resolved";
export type PageCommentLifecycleAction = "reply" | "promote" | "resolve" | "force_resolve" | "reopen";

const PAGE_COMMENT_STATUS_CODES: Record<PageCommentLifecycleStatus, number> = {
  open: 0,
  resolving: 1,
  resolved: 2,
};
const PAGE_COMMENT_STATUS_NAMES: readonly PageCommentLifecycleStatus[] = ["open", "resolving", "resolved"];
const PAGE_COMMENT_ACTION_CODES: Record<PageCommentLifecycleAction, number> = {
  reply: 0,
  promote: 1,
  resolve: 2,
  force_resolve: 3,
  reopen: 4,
};

export interface PageCommentTransitionResult {
  readonly allowed: boolean;
  readonly nextStatus: PageCommentLifecycleStatus;
  readonly createsChannel: boolean;
  readonly notifiesAi: boolean;
  readonly stampsResolved: boolean;
}

export function pageCommentTransition(i: {
  readonly currentStatus: PageCommentLifecycleStatus;
  readonly action: PageCommentLifecycleAction;
  readonly canEdit: boolean;
  readonly hasAiTarget: boolean;
  readonly alreadyPromoted: boolean;
}): PageCommentTransitionResult {
  const raw = page_comment_transition(
    PAGE_COMMENT_STATUS_CODES[i.currentStatus] ?? 0,
    PAGE_COMMENT_ACTION_CODES[i.action] ?? 0,
    i.canEdit,
    i.hasAiTarget,
    i.alreadyPromoted,
  ) as {
    allowed: boolean;
    next_status: number;
    creates_channel: boolean;
    notifies_ai: boolean;
    stamps_resolved: boolean;
  };
  return {
    allowed: raw.allowed,
    nextStatus: PAGE_COMMENT_STATUS_NAMES[raw.next_status] ?? i.currentStatus,
    createsChannel: raw.creates_channel,
    notifiesAi: raw.notifies_ai,
    stampsResolved: raw.stamps_resolved,
  };
}

export interface MarkdownLinkSpan {
  readonly spanStart: number;
  readonly labelStart: number;
  readonly labelEnd: number;
  readonly spanEnd: number;
}

/**
 * Finds all non-image Markdown link spans `[label](url)` in O(n) time via the
 * Z3-proved `markdown_next_bracket_target` scanner.
 */
export function findMarkdownLinkSpans(text: string): MarkdownLinkSpan[] {
  if (!text || !text.includes("[")) return [];
  const codes = toUtf16Codes(text);
  const spans: MarkdownLinkSpan[] = [];
  let cursor = 0;
  while (cursor < codes.length) {
    const match = markdown_next_bracket_target(codes, cursor, false, false) as {
      found: boolean;
      span_start: number;
      label_start: number;
      label_end: number;
      span_end: number;
    };
    if (!match.found) break;
    // Skip image syntax `![alt](url)` where `[` is immediately preceded by `!`.
    if (match.span_start > 0 && codes[match.span_start - 1] === 0x21) {
      cursor = match.span_end;
      continue;
    }
    spans.push({
      spanStart: match.span_start,
      labelStart: match.label_start,
      labelEnd: match.label_end,
      spanEnd: match.span_end,
    });
    cursor = match.span_end;
  }
  return spans;
}

export interface SelectionToolbarCapabilitiesResult {
  readonly showToolbar: boolean;
  readonly showFormatting: boolean;
  readonly showComment: boolean;
  readonly hideLocalCursorFlag: boolean;
}

export function selectionToolbarCapabilities(i: {
  readonly hasNonEmptySelection: boolean;
  readonly hasFocus: boolean;
  readonly isComposing: boolean;
  readonly hasActiveDraft: boolean;
  readonly whollyInCodeBlock: boolean;
  readonly hasInlineCodeMark: boolean;
  readonly canEdit: boolean;
  readonly canComment: boolean;
  readonly quoteLen: number;
}): SelectionToolbarCapabilitiesResult {
  const quoteLen = Math.min(100_000, Math.max(0, Math.trunc(i.quoteLen)));
  const codeContext = i.whollyInCodeBlock ? 2 : i.hasInlineCodeMark ? 1 : 0;
  const raw = selection_toolbar_capabilities(
    i.hasNonEmptySelection,
    i.hasFocus,
    i.isComposing,
    i.hasActiveDraft,
    codeContext,
    i.canEdit,
    i.canComment,
    quoteLen,
  ) as {
    show_toolbar: boolean;
    show_formatting: boolean;
    show_comment: boolean;
    hide_local_cursor_flag: boolean;
  };
  return {
    showToolbar: raw.show_toolbar,
    showFormatting: raw.show_formatting,
    showComment: raw.show_comment,
    hideLocalCursorFlag: raw.hide_local_cursor_flag,
  };
}

export interface ReadSelectionTriggerDecisionResult {
  readonly shouldShow: boolean;
  readonly usePassageScope: boolean;
  readonly passageStart: number;
  readonly passageEnd: number;
}

export function readSelectionTriggerDecision(i: {
  readonly enabled: boolean;
  readonly inExcludedNode: boolean;
  readonly sameHost: boolean;
  readonly quoteLen: number;
  readonly hasRect: boolean;
  readonly hasPassageAttrs: boolean;
  readonly rawPassageStart: number;
  readonly rawPassageEnd: number;
}): ReadSelectionTriggerDecisionResult {
  const clampPassage = (v: number) =>
    Number.isSafeInteger(v) ? Math.min(1_000_000, Math.max(-1, v)) : -1;
  const raw = read_selection_trigger_decision(
    i.enabled,
    i.inExcludedNode,
    i.sameHost,
    Math.min(100_000, Math.max(0, Math.trunc(i.quoteLen))),
    i.hasRect,
    i.hasPassageAttrs,
    clampPassage(i.rawPassageStart),
    clampPassage(i.rawPassageEnd),
  ) as {
    should_show: boolean;
    use_passage_scope: boolean;
    passage_start: number;
    passage_end: number;
  };
  return {
    shouldShow: raw.should_show,
    usePassageScope: raw.use_passage_scope,
    passageStart: raw.passage_start,
    passageEnd: raw.passage_end,
  };
}

export interface SelectionBarVerticalPlacementResult {
  readonly placeBelow: boolean;
  readonly topPx: number;
}

export function selectionBarVerticalPlacement(i: {
  readonly selectionTopViewport: number;
  readonly selectionTopLocal: number;
  readonly selectionBottomLocal: number;
  readonly clearancePx: number;
  readonly gapPx: number;
}): SelectionBarVerticalPlacementResult {
  const clampCoord = (v: number) =>
    Number.isFinite(v) ? Math.min(100_000, Math.max(-100_000, Math.round(v))) : 0;
  const topLocal = clampCoord(i.selectionTopLocal);
  const bottomLocal = Math.max(topLocal, clampCoord(i.selectionBottomLocal));
  const raw = selection_bar_vertical_placement(
    clampCoord(i.selectionTopViewport),
    topLocal,
    bottomLocal,
    Math.min(200, Math.max(1, Math.round(i.clearancePx))),
    Math.min(64, Math.max(0, Math.round(i.gapPx))),
  ) as {
    place_below: boolean;
    top_px: number;
  };
  return {
    placeBelow: raw.place_below,
    topPx: raw.top_px,
  };
}

export interface CommentAnchorSpanChoiceResult {
  readonly sourceKind: "none" | "passage" | "full_body";
  readonly matchIndex: number;
}

const COMMENT_ANCHOR_SPAN_SOURCES = ["none", "passage", "full_body"] as const;

export function resolveCommentAnchorSpan(
  passageMatchCount: number,
  fallbackMatchCount: number,
  rawOccurrence: number,
): CommentAnchorSpanChoiceResult {
  const clamp = (v: number) => Math.min(100_000, Math.max(0, Math.trunc(v)));
  const raw = resolve_comment_anchor_span(
    clamp(passageMatchCount),
    clamp(fallbackMatchCount),
    clamp(rawOccurrence),
  ) as {
    source_kind: number;
    match_index: number;
  };
  return {
    sourceKind: COMMENT_ANCHOR_SPAN_SOURCES[raw.source_kind] ?? "none",
    matchIndex: raw.match_index,
  };
}

export interface InlineCodeRawSpanResult {
  readonly valid: boolean;
  readonly innerStart: number;
  readonly innerEnd: number;
}

export function commentInlineCodeRawSpan(
  elemRawStart: number,
  elemRawEnd: number,
  delimiterLen: number,
): InlineCodeRawSpanResult {
  const clampOffset = (v: number) => Math.min(1_000_000, Math.max(0, Math.trunc(v)));
  const raw = comment_inline_code_raw_span(
    clampOffset(elemRawStart),
    clampOffset(elemRawEnd),
    Math.min(16, Math.max(0, Math.trunc(delimiterLen))),
  ) as {
    valid: boolean;
    inner_start: number;
    inner_end: number;
  };
  return {
    valid: raw.valid,
    innerStart: raw.inner_start,
    innerEnd: raw.inner_end,
  };
}

export interface CommentBlockSlotDecisionResult {
  readonly shouldEmit: boolean;
  readonly reason: "none" | "highlight" | "ast_block_overlap";
}

const COMMENT_BLOCK_SLOT_REASONS = ["none", "highlight", "ast_block_overlap"] as const;

export function commentBlockSlotDecision(i: {
  readonly anchorRawStart: number;
  readonly anchorRawEnd: number;
  readonly blockHasHighlightedSpan: boolean;
  readonly blockHasPos: boolean;
  readonly blockRawStart: number;
  readonly blockRawEnd: number;
}): CommentBlockSlotDecisionResult {
  const clampOffset = (v: number) => Math.min(1_000_000, Math.max(0, Math.trunc(v)));
  const raw = comment_block_slot_decision(
    clampOffset(i.anchorRawStart),
    clampOffset(i.anchorRawEnd),
    i.blockHasHighlightedSpan,
    i.blockHasPos,
    clampOffset(i.blockRawStart),
    clampOffset(i.blockRawEnd),
  ) as {
    should_emit: boolean;
    reason: number;
  };
  return {
    shouldEmit: raw.should_emit,
    reason: COMMENT_BLOCK_SLOT_REASONS[raw.reason] ?? "none",
  };
}

export interface CommentTimelineHostingDecisionResult {
  readonly renderInInlineSlot: boolean;
  readonly filterFromMainTimeline: boolean;
  readonly renderOrphanFallback: boolean;
  readonly mutationsReady: boolean;
}

export function commentTimelineHostingDecision(i: {
  readonly isRecalled: boolean;
  readonly hasStableId: boolean;
  readonly hasServerMessageId: boolean;
  readonly isCommentRoot: boolean;
  readonly isResolved: boolean;
  readonly hasTargetAnchor: boolean;
  readonly isHostedReply: boolean;
}): CommentTimelineHostingDecisionResult {
  const raw = comment_timeline_hosting_decision(
    i.isRecalled,
    i.hasStableId,
    i.hasServerMessageId,
    i.isCommentRoot,
    i.isResolved,
    i.hasTargetAnchor,
    i.isHostedReply,
  ) as {
    render_in_inline_slot: boolean;
    filter_from_main_timeline: boolean;
    render_orphan_fallback: boolean;
    mutations_ready: boolean;
  };
  return {
    renderInInlineSlot: raw.render_in_inline_slot,
    filterFromMainTimeline: raw.filter_from_main_timeline,
    renderOrphanFallback: raw.render_orphan_fallback,
    mutationsReady: raw.mutations_ready,
  };
}

export interface CommentComposerHandoffDecisionResult {
  readonly showDraftComposer: boolean;
  readonly clearComposerState: boolean;
  readonly showThreadChrome: boolean;
  readonly showReplyBar: boolean;
  readonly enableServerActions: boolean;
  readonly enableReplySubmit: boolean;
}

export function commentComposerHandoffDecision(i: {
  readonly hasActiveComposer: boolean;
  readonly composerMatchesRow: boolean;
  readonly hasPendingClientId: boolean;
  readonly optimisticThreadPresent: boolean;
  readonly canEdit: boolean;
  readonly canReply: boolean;
  readonly hasServerMessageId: boolean;
}): CommentComposerHandoffDecisionResult {
  const raw = comment_composer_handoff_decision(
    i.hasActiveComposer,
    i.composerMatchesRow,
    i.hasPendingClientId,
    i.optimisticThreadPresent,
    i.canEdit,
    i.canReply,
    i.hasServerMessageId,
  ) as {
    show_draft_composer: boolean;
    clear_composer_state: boolean;
    show_thread_chrome: boolean;
    show_reply_bar: boolean;
    enable_server_actions: boolean;
    enable_reply_submit: boolean;
  };
  return {
    showDraftComposer: raw.show_draft_composer,
    clearComposerState: raw.clear_composer_state,
    showThreadChrome: raw.show_thread_chrome,
    showReplyBar: raw.show_reply_bar,
    enableServerActions: raw.enable_server_actions,
    enableReplySubmit: raw.enable_reply_submit,
  };
}

const COMMENT_MOUNT_KEY_SOURCES = ["none", "client_id", "item_id", "message_id"] as const;

export function commentMountKeySource(i: {
  readonly hasClientId: boolean;
  readonly hasItemId: boolean;
  readonly hasServerMessageId: boolean;
}): (typeof COMMENT_MOUNT_KEY_SOURCES)[number] {
  const code = comment_mount_key_source(
    i.hasClientId,
    i.hasItemId,
    i.hasServerMessageId,
  );
  return COMMENT_MOUNT_KEY_SOURCES[code] ?? "none";
}
export function commentReplyOrderCmp(i: {
  readonly aHasSeq: boolean;
  readonly aSeq: number;
  readonly aHasTime: boolean;
  readonly aTimeMs: number;
  readonly bHasSeq: boolean;
  readonly bSeq: number;
  readonly bHasTime: boolean;
  readonly bTimeMs: number;
  readonly idCmp: -1 | 0 | 1;
}): -1 | 0 | 1 {
  const safeI64 = (valid: boolean, v: number) =>
    valid && Number.isFinite(v) ? i64(Math.trunc(v)) : i64(0);
  const raw = comment_reply_order_cmp(
    i.aHasSeq,
    safeI64(i.aHasSeq, i.aSeq),
    i.aHasTime,
    safeI64(i.aHasTime, i.aTimeMs),
    i.bHasSeq,
    safeI64(i.bHasSeq, i.bSeq),
    i.bHasTime,
    safeI64(i.bHasTime, i.bTimeMs),
    i.idCmp < 0 ? -1 : i.idCmp > 0 ? 1 : 0,
  ) as number;
  return raw < 0 ? -1 : raw > 0 ? 1 : 0;
}

export interface CommentReplyPlacementDecisionResult {
  readonly placement: "under" | "after";
  readonly anchorKind: "root" | "last_confirmed_reply";
}

export function commentReplyPlacementDecision(i: {
  readonly rootHasParent: boolean;
  readonly confirmedReplyCount: number;
}): CommentReplyPlacementDecisionResult {
  const count = Number.isFinite(i.confirmedReplyCount) ? Math.max(0, Math.trunc(i.confirmedReplyCount)) : 0;
  const raw = comment_reply_placement_decision(i.rootHasParent, count) as {
    mode: number;
    anchor_kind: number;
  };
  return {
    placement: raw.mode === 1 ? "under" : "after",
    anchorKind: raw.anchor_kind === 1 ? "last_confirmed_reply" : "root",
  };
}

export interface CommentInlineAnchorAlignmentResult {
  readonly cardLeft: number;
  readonly pointerLeft: number;
  readonly showPointer: boolean;
}

export function commentInlineAnchorAlignment(i: {
  readonly hasAnchor: boolean;
  readonly anchorLeft: number;
  readonly anchorRight: number;
  readonly containerWidth: number;
  readonly cardWidth: number;
  readonly pointerInset: number;
}): CommentInlineAnchorAlignmentResult {
  const clampCoord = (v: number) =>
    Number.isFinite(v) ? Math.min(100_000, Math.max(-100_000, Math.round(v))) : 0;
  const clampWidth = (v: number) =>
    Number.isFinite(v) ? Math.min(100_000, Math.max(0, Math.round(v))) : 0;
  const clampInset = (v: number) =>
    Number.isFinite(v) ? Math.min(1_000, Math.max(0, Math.round(v))) : 0;
  const raw = comment_inline_anchor_alignment(
    i.hasAnchor,
    clampCoord(i.anchorLeft),
    clampCoord(i.anchorRight),
    clampWidth(i.containerWidth),
    clampWidth(i.cardWidth),
    clampInset(i.pointerInset),
  ) as {
    card_left: number;
    pointer_left: number;
    show_pointer: boolean;
  };
  return {
    cardLeft: raw.card_left,
    pointerLeft: raw.pointer_left,
    showPointer: raw.show_pointer,
  };
}

export interface CommentVisualLineSlotResult {
  readonly splitInline: boolean;
  readonly slotPos: number;
}

export function commentVisualLineSlotPos(i: {
  readonly canSplitBlock: boolean;
  readonly anchorEndPos: number;
  readonly lineEndPos: number;
  readonly blockEndPos: number;
  readonly blockAfterPos: number;
}): CommentVisualLineSlotResult {
  const clampOffset = (v: number) =>
    Number.isFinite(v) ? Math.min(100_000_000, Math.max(0, Math.trunc(v))) : 0;
  const blockEndPos = clampOffset(i.blockEndPos);
  const blockAfterPos = Math.max(blockEndPos, clampOffset(i.blockAfterPos));
  const raw = comment_visual_line_slot_pos(
    i.canSplitBlock,
    clampOffset(i.anchorEndPos),
    clampOffset(i.lineEndPos),
    blockEndPos,
    blockAfterPos,
  ) as {
    split_inline: boolean;
    slot_pos: number;
  };
  return {
    splitInline: raw.split_inline,
    slotPos: raw.slot_pos,
  };
}

export interface CommentHostOwnershipResult {
  readonly tier: 0 | 1 | 2;
  readonly hostIndex: number;
}

export function commentHostOwnershipStep(i: {
  readonly bestTier: 0 | 1 | 2;
  readonly bestIndex: number;
  readonly candHasHighlight: boolean;
  readonly candHasRawOverlap: boolean;
  readonly candIndex: number;
}): CommentHostOwnershipResult {
  const clampBest = (v: number) =>
    Number.isFinite(v) ? Math.min(100_000_000, Math.max(-1, Math.trunc(v))) : -1;
  const clampCand = (v: number) =>
    Number.isFinite(v) ? Math.min(100_000_000, Math.max(0, Math.trunc(v))) : 0;
  const raw = comment_host_ownership_step(
    i.bestTier,
    clampBest(i.bestIndex),
    i.candHasHighlight,
    i.candHasRawOverlap,
    clampCand(i.candIndex),
  ) as {
    tier: number;
    host_index: number;
  };
  return {
    tier: (raw.tier === 2 ? 2 : raw.tier === 1 ? 1 : 0) as 0 | 1 | 2,
    hostIndex: raw.host_index,
  };
}

export function commentVisualLineCompare(i: {
  readonly refTop: number;
  readonly refBottom: number;
  readonly candTop: number;
  readonly candBottom: number;
  readonly edgeTolerance?: number;
}): -1 | 0 | 1 {
  const clampY = (v: number) =>
    Number.isFinite(v) ? Math.min(99_999, Math.max(-100_000, Math.round(v))) : 0;
  const refTop = clampY(i.refTop);
  const refBottom = Math.min(100_000, Math.max(refTop + 1, clampY(i.refBottom)));
  const candTop = clampY(i.candTop);
  const candBottom = Math.min(100_000, Math.max(candTop + 1, clampY(i.candBottom)));
  const edgeTolerance = Math.min(16, Math.max(0, Math.round(i.edgeTolerance ?? 2)));
  const raw = comment_visual_line_compare(
    refTop,
    refBottom,
    candTop,
    candBottom,
    edgeTolerance,
  );
  return raw > 0 ? 1 : raw < 0 ? -1 : 0;
}

export interface CommentThreadVisibleWindow {
  readonly visibleStart: number;
  readonly visibleCount: number;
  readonly hiddenCount: number;
}

export function commentThreadVisibleWindow(i: {
  readonly totalEntries: number;
  readonly maxCollapsed?: number;
  readonly expanded: boolean;
}): CommentThreadVisibleWindow {
  const total = Number.isFinite(i.totalEntries)
    ? Math.min(100_000, Math.max(0, Math.trunc(i.totalEntries)))
    : 0;
  const maxCollapsed = Number.isFinite(i.maxCollapsed ?? 2)
    ? Math.min(100, Math.max(1, Math.trunc(i.maxCollapsed ?? 2)))
    : 2;
  const raw = comment_thread_visible_window(total, maxCollapsed, Boolean(i.expanded)) as {
    visible_start: number;
    visible_count: number;
    hidden_count: number;
  };
  return {
    visibleStart: raw.visible_start,
    visibleCount: raw.visible_count,
    hiddenCount: raw.hidden_count,
  };
}

export type CommentCrystallizeMode = "auto_delegate" | "explicit_target" | "self_crystallize";
export type CommentCrystallizeRejectCode =
  | "ok"
  | "already_resolving"
  | "already_resolved"
  | "self_mode_requires_agent"
  | "missing_target_channel";

const COMMENT_CRYSTALLIZE_MODES: readonly CommentCrystallizeMode[] = [
  "auto_delegate",
  "explicit_target",
  "self_crystallize",
];
const COMMENT_CRYSTALLIZE_REJECTS: readonly CommentCrystallizeRejectCode[] = [
  "ok",
  "already_resolving",
  "already_resolved",
  "self_mode_requires_agent",
  "missing_target_channel",
];
const COMMENT_CRYSTALLIZE_STATUSES = ["open", "resolving", "resolved"] as const;

export interface CommentCrystallizeDecision {
  readonly allowed: boolean;
  readonly rejectCode: CommentCrystallizeRejectCode;
  readonly nextStatus: (typeof COMMENT_CRYSTALLIZE_STATUSES)[number];
  readonly postsTriggerMessage: boolean;
  readonly needsLaunch: boolean;
  readonly selectsPeerResolver: boolean;
}

export function commentCrystallizeTransition(i: {
  readonly currentStatus: "open" | "resolving" | "resolved";
  readonly callerIsAgent: boolean;
  readonly mode: CommentCrystallizeMode;
  readonly hasPeerResolver: boolean;
  readonly targetIsAutoOrUnaddressed: boolean;
  readonly hasTargetChannel: boolean;
}): CommentCrystallizeDecision {
  const statusCode = i.currentStatus === "resolving" ? 1 : i.currentStatus === "resolved" ? 2 : 0;
  const modeCode = Math.max(0, COMMENT_CRYSTALLIZE_MODES.indexOf(i.mode));
  const raw = comment_crystallize_transition(
    statusCode,
    Boolean(i.callerIsAgent),
    modeCode,
    Boolean(i.hasPeerResolver),
    Boolean(i.targetIsAutoOrUnaddressed),
    Boolean(i.hasTargetChannel),
  ) as {
    allowed: boolean;
    reject_code: number;
    next_status: number;
    posts_trigger_message: boolean;
    needs_launch: boolean;
    selects_peer_resolver: boolean;
  };
  return {
    allowed: Boolean(raw.allowed),
    rejectCode: COMMENT_CRYSTALLIZE_REJECTS[raw.reject_code] ?? "already_resolving",
    nextStatus: COMMENT_CRYSTALLIZE_STATUSES[raw.next_status] ?? i.currentStatus,
    postsTriggerMessage: Boolean(raw.posts_trigger_message),
    needsLaunch: Boolean(raw.needs_launch),
    selectsPeerResolver: Boolean(raw.selects_peer_resolver),
  };
}

export type CommentAnchorTransformStatus = "preserved" | "updated" | "deleted";

export interface CommentAnchorTransformResult {
  readonly status: CommentAnchorTransformStatus;
  readonly nextStart: number;
  readonly nextEnd: number;
}

const COMMENT_ANCHOR_TRANSFORM_STATUSES: readonly CommentAnchorTransformStatus[] = [
  "preserved",
  "updated",
  "deleted",
];

/**
 * Z3-proved range transform for an inline comment anchor `[anchorStart, anchorEnd)`
 * across one atomic text edit `[editStart, editStart + delLen) -> insLen`.
 */
export function commentAnchorTransformEdit(i: {
  readonly anchorStart: number;
  readonly anchorEnd: number;
  readonly editStart: number;
  readonly delLen: number;
  readonly insLen: number;
  readonly oldLen: number;
}): CommentAnchorTransformResult {
  const safeOldLen = Math.max(1, Math.min(100_000_000, Math.floor(i.oldLen)));
  const safeAnchorStart = Math.max(0, Math.min(safeOldLen - 1, Math.floor(i.anchorStart)));
  const safeAnchorEnd = Math.max(safeAnchorStart + 1, Math.min(safeOldLen, Math.floor(i.anchorEnd)));
  const safeEditStart = Math.max(0, Math.min(safeOldLen, Math.floor(i.editStart)));
  const safeDelLen = Math.max(0, Math.min(safeOldLen - safeEditStart, Math.floor(i.delLen)));
  const safeInsLen = Math.max(0, Math.min(100_000_000, Math.floor(i.insLen)));
  const raw = comment_anchor_transform_edit(
    safeAnchorStart,
    safeAnchorEnd,
    safeEditStart,
    safeDelLen,
    safeInsLen,
    safeOldLen,
  ) as {
    status: number;
    next_start: number;
    next_end: number;
  };
  return {
    status: COMMENT_ANCHOR_TRANSFORM_STATUSES[raw.status] ?? "deleted",
    nextStart: raw.next_start,
    nextEnd: raw.next_end,
  };
}
