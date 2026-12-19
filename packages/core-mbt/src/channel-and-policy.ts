import * as mbt from "#mbt";
import { bi64, i64, int, nat, num, toUtf16Codes } from "./primitives.js";

// --- 1. Single-instance Agent attention algebra ---

const VERB_CODES: Record<string, number> = {
  idle: 0, reading: 1, thinking: 2, tool: 3, writing: 4, editing: 5, waiting: 6,
};
const FOCUS_ACTIONS = ["clear", "keep_prev", "emit_idle", "emit_active"] as const;
const REST_ACTIONS = ["clear", "keep_prev", "emit_resting"] as const;
const DIFF_ACTIONS = ["noop", "evict_prev", "evict_and_focus", "focus_next"] as const;

export const attentionVerbCode = (verb: string): number => VERB_CODES[verb] ?? 7;

export function attentionResolvePhaseSince(i: {
  readonly hasPrev: boolean;
  readonly sameContainer: boolean;
  readonly prevVerb: string;
  readonly nextVerb: string;
  readonly sameObject: boolean;
  readonly prevSince: number;
  readonly explicitSince?: number;
  readonly at: number;
}): number {
  return num(mbt.attention_resolve_phase_since(
    i.explicitSince !== undefined,
    i64(i.explicitSince ?? 0),
    i.hasPrev,
    i.sameContainer,
    attentionVerbCode(i.prevVerb),
    attentionVerbCode(i.nextVerb),
    i.sameObject,
    i64(i.prevSince),
    i64(Math.max(0, Math.trunc(i.at))),
  ));
}

export function attentionDecideFocus(i: {
  readonly hasPrev: boolean;
  readonly sameContainer: boolean;
  readonly sameBlock: boolean;
  readonly prevVerb: string;
  readonly prevSince: number;
  readonly nextVerb: string;
  readonly sameObject: boolean;
  readonly softRead: boolean;
  readonly hasResolvedBlock: boolean;
  readonly explicitSince?: number;
  readonly at: number;
}): { readonly action: (typeof FOCUS_ACTIONS)[number]; readonly since: number; readonly keepWaitingOn: boolean } {
  const raw = mbt.attention_decide_focus(
    i.hasPrev, i.sameContainer, i.sameBlock, attentionVerbCode(i.prevVerb), i64(i.prevSince),
    attentionVerbCode(i.nextVerb), i.sameObject, i.softRead, i.hasResolvedBlock,
    i.explicitSince !== undefined, i64(i.explicitSince ?? 0), i64(Math.max(0, Math.trunc(i.at))),
  ) as { action: number; since: bigint; keep_waiting_on: boolean };
  return { action: FOCUS_ACTIONS[raw.action] ?? "clear", since: num(raw.since), keepWaitingOn: raw.keep_waiting_on };
}

export const attentionDecideRest = (i: {
  readonly hasPrev: boolean;
  readonly hasInputContainer: boolean;
  readonly sameContainer: boolean;
  readonly allowCrossContainerReturn?: boolean;
  readonly hasResolvedActor: boolean;
  readonly hasResolvedContainer: boolean;
  readonly hasResolvedBlock: boolean;
}): (typeof REST_ACTIONS)[number] =>
  REST_ACTIONS[mbt.attention_decide_rest(
    i.hasPrev, i.hasInputContainer, i.sameContainer, Boolean(i.allowCrossContainerReturn),
    i.hasResolvedActor, i.hasResolvedContainer, i.hasResolvedBlock,
  )] ?? "clear";

export const attentionLeaveKeepsPrev = (hasPrev: boolean, hasTargetContainer: boolean, sameContainer: boolean): boolean =>
  mbt.attention_leave_keeps_prev(hasPrev, hasTargetContainer, sameContainer);

export const attentionClassifyLocusDiff = (hasPrev: boolean, hasNext: boolean, sameContainer: boolean): (typeof DIFF_ACTIONS)[number] =>
  DIFF_ACTIONS[mbt.attention_classify_locus_diff(hasPrev, hasNext, sameContainer)] ?? "noop";

export const attentionShouldKeepChannelPresence = (verb: string, isAgent: boolean, hasBlock: boolean): boolean =>
  mbt.attention_should_keep_channel_presence(attentionVerbCode(verb), isAgent, hasBlock);

export const attentionIsPresenceAlive = (isUser: boolean, now: number, since: number, ttlMs: number): boolean =>
  mbt.attention_is_presence_alive(isUser, i64(now), i64(since), i64(ttlMs));

const CHAR_SPAN_MODES = ["clear", "use_input", "preserve_prev"] as const;
export type AttentionCharSpanMode = (typeof CHAR_SPAN_MODES)[number];

export const attentionResolveCharSpanMode = (i: {
  readonly hasInputOffset: boolean;
  readonly sameResolvedBlock: boolean;
  readonly nextVerb: string;
}): AttentionCharSpanMode =>
  CHAR_SPAN_MODES[mbt.attention_resolve_char_span_mode(
    i.hasInputOffset,
    i.sameResolvedBlock,
    attentionVerbCode(i.nextVerb),
  )] ?? "clear";

const LIVE_FRAME_TARGET_MODES = ["use_explicit", "keep_attention_anchor", "infer_anchor_or_fallback"] as const;
export type AttentionLiveFrameTargetMode = (typeof LIVE_FRAME_TARGET_MODES)[number];

export const attentionLiveFrameTargetMode = (i: {
  readonly hasStructuralTarget: boolean;
  readonly hasWorkingPresenceBlock: boolean;
  readonly hasAttentionAnchor: boolean;
  readonly wpMatchesWorkBlock: boolean;
  readonly wpMatchesActiveTrigger: boolean;
  readonly isWritingFrame: boolean;
}): AttentionLiveFrameTargetMode =>
  LIVE_FRAME_TARGET_MODES[mbt.attention_live_frame_target_mode(
    i.hasStructuralTarget,
    i.hasWorkingPresenceBlock,
    i.hasAttentionAnchor,
    i.wpMatchesWorkBlock,
    i.wpMatchesActiveTrigger,
    i.isWritingFrame,
  )] ?? "infer_anchor_or_fallback";

// --- 2. Quota cache invalidation & handoff precheck algebra ---

const REFUSAL_CODES = [
  "none",
  "handoff_kept_quota_exhausted",
  "handoff_kept_placement_quota_exhausted",
  "handoff_kept_placement",
  "handoff_kept_unavailable",
] as const;

export function quotaClassifyHandoffPrecheck(i: {
  readonly isUsageLimit: boolean;
  readonly isQuotaExhausted: boolean;
  readonly hasExplicitPlacement: boolean;
}): { readonly keepSource: boolean; readonly refusalCode: (typeof REFUSAL_CODES)[number]; readonly verifyQuota: boolean } {
  const raw = mbt.quota_classify_handoff_precheck(i.isUsageLimit, i.isQuotaExhausted, i.hasExplicitPlacement) as {
    keep_source: boolean; refusal_code: number; verify_quota: boolean;
  };
  return {
    keepSource: raw.keep_source,
    refusalCode: REFUSAL_CODES[raw.refusal_code] ?? "handoff_kept_unavailable",
    verifyQuota: raw.verify_quota,
  };
}

export function quotaDetectHarnessAccountDelta(i: {
  readonly prevAccount: string | undefined;
  readonly nextAccount: string | undefined;
  readonly prevLogin: string | undefined;
  readonly nextLogin: string | undefined;
  readonly nextInstalled: boolean;
  readonly nextQuotaPermitted: boolean;
}): { readonly changed: boolean; readonly shouldProbe: boolean } {
  const loginCode = (v: string | undefined) => (v === "signed_in" ? 1 : v === "signed_out" ? 2 : 0);
  const prevHas = Boolean(i.prevAccount);
  const nextHas = Boolean(i.nextAccount);
  const raw = mbt.quota_detect_harness_account_delta(
    prevHas, nextHas, prevHas && nextHas && i.prevAccount !== i.nextAccount,
    loginCode(i.prevLogin), loginCode(i.nextLogin), i.nextInstalled, i.nextQuotaPermitted,
  ) as { changed: boolean; should_probe: boolean };
  return { changed: raw.changed, shouldProbe: raw.should_probe };
}

// --- 3. Tail contiguity epoch algebra ---

export const tailNextDropEpoch = (epoch: bigint): bigint => mbt.tail_next_drop_epoch(bi64(epoch));
export const tailBeginReadMark = (live: boolean, epoch: bigint): bigint => mbt.tail_begin_read_mark(live, bi64(epoch));
export const tailClaimEpoch = (mark: bigint, epoch: bigint): bigint => mbt.tail_claim_epoch(bi64(mark), bi64(epoch));
export const tailIsContiguous = (live: boolean, claimed: bigint, epoch: bigint): boolean =>
  mbt.tail_is_contiguous(live, bi64(claimed), bi64(epoch));

// --- 4. Composer DraftBook algebra ---

export const draftClampCursor = (cursor: number, textLen: number): number =>
  mbt.draft_clamp_cursor(Number.isFinite(cursor) ? int(cursor) : textLen, nat(textLen));

export function draftPlanSendSplit(i: {
  readonly draftLen: number;
  readonly cursor: number;
  readonly hasSnapshot: boolean;
  readonly snapshotLen: number;
  readonly isPrefix: boolean;
}): { readonly remainingOffset: number; readonly remainingLen: number; readonly remainingCursor: number } {
  const dLen = nat(i.draftLen);
  const sLen = nat(i.snapshotLen);
  const raw = mbt.draft_plan_send_split(
    dLen, Number.isFinite(i.cursor) ? int(i.cursor) : dLen, i.hasSnapshot, sLen, i.isPrefix && sLen <= dLen,
  ) as { remaining_offset: number; remaining_len: number; remaining_cursor: number };
  return { remainingOffset: raw.remaining_offset, remainingLen: raw.remaining_len, remainingCursor: raw.remaining_cursor };
}

export const draftShouldClearReplyOnRecall = (hasReplyTarget: boolean, sameMessageId: boolean): boolean =>
  mbt.draft_should_clear_reply_on_recall(hasReplyTarget, sameMessageId);

export const draftNormalizeWriteTargetMode = (
  hasReplyTarget: boolean,
  mode: "reply" | "under" | null | undefined,
): "reply" | "under" | null => {
  const code = mbt.draft_normalize_write_target_mode(hasReplyTarget, mode === "reply" ? 1 : mode === "under" ? 2 : 0);
  return code === 1 ? "reply" : code === 2 ? "under" : null;
};

export function draftPlanMentionInsert(i: {
  readonly draftLen: number;
  readonly cursor: number;
  readonly targetLen: number;
  readonly needsLeadingSpace: boolean;
}): { readonly splitAt: number; readonly nextCursor: number } {
  const raw = mbt.draft_plan_mention_insert(
    nat(i.draftLen), Number.isFinite(i.cursor) ? int(i.cursor) : 0, Math.max(1, int(i.targetLen)), i.needsLeadingSpace,
  ) as { split_at: number; next_cursor: number };
  return { splitAt: raw.split_at, nextCursor: raw.next_cursor };
}

// --- 5. Channel history compaction & edit guard ---

export function historyPlanCompaction(i: {
  readonly totalLen: number;
  readonly hasOlder: boolean;
  readonly maxMessages: number;
  readonly isPinned: boolean;
}): { readonly dropCount: number; readonly keptLen: number; readonly nextHasOlder: boolean } {
  const raw = mbt.history_plan_compaction(nat(i.totalLen), i.hasOlder, Math.max(1, int(i.maxMessages)), i.isPinned) as {
    drop_count: number; kept_len: number; next_has_older: boolean;
  };
  return { dropCount: raw.drop_count, keptLen: raw.kept_len, nextHasOlder: raw.next_has_older };
}

export const historyShouldRetainWindow = (i: {
  readonly isPinned: boolean;
  readonly msgCount: number;
  readonly now: number;
  readonly cachedAt: number;
  readonly maxAgeMs: number;
}): boolean => mbt.history_should_retain_window(i.isPinned, nat(i.msgCount), i64(i.now), i64(i.cachedAt), i64(Math.max(0, i.maxAgeMs)));

export function historyCanApplyEdit(i: {
  readonly heldRecalled: boolean;
  readonly editTimestampMs: number;
  readonly heldEditTimestampMs: number | undefined;
}): boolean {
  const editValid = Number.isFinite(i.editTimestampMs);
  const heldValid = i.heldEditTimestampMs !== undefined && Number.isFinite(i.heldEditTimestampMs);
  return mbt.history_can_apply_edit(
    i.heldRecalled, editValid, editValid ? i64(i.editTimestampMs) : bi64(0n),
    heldValid, heldValid ? i64(i.heldEditTimestampMs!) : bi64(0n),
  );
}

const RECALL_WINNERS = ["normal", "incoming_recalled", "held_recalled"] as const;
export const historyMergeRecallWinner = (heldRecalled: boolean, incomingRecalled: boolean): (typeof RECALL_WINNERS)[number] =>
  RECALL_WINNERS[mbt.history_merge_recall_winner(heldRecalled, incomingRecalled)] ?? "normal";

export const historyResolveHasOlder = (i: {
  readonly explicitHasOlder: boolean | undefined;
  readonly heldHasOlder: boolean | undefined;
  readonly firstSequence: number | undefined;
}): boolean =>
  mbt.history_resolve_has_older(
    i.explicitHasOlder !== undefined,
    i.explicitHasOlder ?? false,
    i.heldHasOlder !== undefined,
    i.heldHasOlder ?? false,
    i.firstSequence !== undefined && Number.isFinite(i.firstSequence),
    i.firstSequence !== undefined && Number.isFinite(i.firstSequence) ? int(i.firstSequence) : 0,
  );

// --- 6. Live block draft validation & TTL expiry ---

export const liveDraftValidOffsets = (i: {
  readonly bodyLen: number;
  readonly caret: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}): boolean =>
  mbt.live_draft_valid_offsets(
    nat(i.bodyLen), int(i.caret),
    i.selectionStart !== undefined, i.selectionStart !== undefined ? int(i.selectionStart) : 0,
    i.selectionEnd !== undefined, i.selectionEnd !== undefined ? int(i.selectionEnd) : 0,
  );

export const liveDraftValidAnchors = (i: {
  readonly isEdit: boolean;
  readonly hasBlock: boolean;
  readonly hasAfter: boolean;
  readonly hasUnder: boolean;
}): boolean => mbt.live_draft_valid_anchors(i.isEdit, i.hasBlock, i.hasAfter, i.hasUnder);

export const liveDraftValidTimestamps = (i: {
  readonly active: boolean;
  readonly updatedAt: number;
  readonly createdAt?: number;
  readonly expiresAt?: number;
}): boolean =>
  mbt.live_draft_valid_timestamps(
    i.active, i64(i.updatedAt),
    i.createdAt !== undefined, i.createdAt !== undefined ? i64(i.createdAt) : bi64(0n),
    i.expiresAt !== undefined, i.expiresAt !== undefined ? i64(i.expiresAt) : bi64(0n),
  );

export const liveDraftEffectiveExpiry = (updatedAt: number, expiresAt: number | undefined, ttlMs: number): number =>
  num(mbt.live_draft_effective_expiry(
    i64(Math.max(0, updatedAt)), expiresAt !== undefined && expiresAt >= updatedAt,
    expiresAt !== undefined ? i64(Math.max(0, expiresAt)) : bi64(0n), i64(Math.max(1, ttlMs)),
  ));

// --- 7. Base-62 position & 1-level block placement ---

export const positionClampMaxLen = (requested: number, hardMax: number): number =>
  mbt.position_clamp_max_len(int(requested), Math.max(1, int(hardMax)));
export const positionBase62Rank = (code: number): number => mbt.position_base62_rank(int(code));
export const positionMidDigit = (a: number, b: number): number => mbt.position_mid_digit(int(a), int(b));

const PARENT_KINDS = ["none", "target_parent", "target_self"] as const;
const REPLY_INTENTS = ["edit_replace", "edit_append", "insert_under", "insert_after", "insert_default_under", "append"] as const;

export function blockResolveOneLevelParent(isUnder: boolean, targetHasParent: boolean): {
  readonly resolvedParentKind: (typeof PARENT_KINDS)[number];
  readonly subtreeParentKind: (typeof PARENT_KINDS)[number];
} {
  const raw = mbt.block_resolve_one_level_parent(isUnder, targetHasParent) as {
    resolved_parent_kind: number; subtree_parent_kind: number;
  };
  return {
    resolvedParentKind: PARENT_KINDS[raw.resolved_parent_kind] ?? "none",
    subtreeParentKind: PARENT_KINDS[raw.subtree_parent_kind] ?? "none",
  };
}

export const blockResolveReplyIntentCode = (i: {
  readonly hasEdit: boolean;
  readonly hasCoalesced: boolean;
  readonly hasUnder: boolean;
  readonly hasAfter: boolean;
  readonly hasDefaultUnder: boolean;
}): (typeof REPLY_INTENTS)[number] =>
  REPLY_INTENTS[mbt.block_resolve_reply_intent(i.hasEdit, i.hasCoalesced, i.hasUnder, i.hasAfter, i.hasDefaultUnder)] ?? "append";

// --- 8. Working cursor viewport, priority & ink-span geometry ---

const VIEWPORT_BUCKETS = ["above", "in_view", "below", "in_view_top_clipped"] as const;

export const cursorIsOffscreenNotable = (verb: string): boolean =>
  mbt.cursor_is_offscreen_notable(attentionVerbCode(verb));

export const cursorOffscreenPriority = (waitingOnViewer: boolean, verb: string | undefined, active: boolean): number =>
  mbt.cursor_offscreen_priority(waitingOnViewer, verb ? attentionVerbCode(verb) : 0, active);

export const cursorViewportBucket = (top: number, bottom: number, vpTop: number, vpBottom: number): (typeof VIEWPORT_BUCKETS)[number] =>
  VIEWPORT_BUCKETS[mbt.cursor_viewport_bucket(int(top), int(bottom), int(vpTop), int(vpBottom))] ?? "in_view";

export function cursorInkSpanBounds(curLen: number, prefix: number, suffix: number): { readonly start: number; readonly end: number } {
  const safeLen = nat(curLen);
  const raw = mbt.cursor_ink_span_bounds(safeLen, Math.min(nat(prefix), safeLen), Math.min(nat(suffix), safeLen)) as {
    span_start: number; span_end: number;
  };
  return { start: raw.span_start, end: raw.span_end };
}

export const cursorClampAnchorX = (desired: number, width: number, availWidth: number): number =>
  mbt.cursor_clamp_anchor_x(Number.isFinite(desired) ? int(desired) : 0, nat(width), nat(availWidth));

export interface CursorHorizontalSpan {
  readonly left: number;
  readonly right: number;
  readonly width: number;
}

export function cursorIntersectSpan(
  outerLeft: number,
  outerRight: number,
  innerLeft: number,
  innerRight: number,
  inset: number,
): CursorHorizontalSpan {
  const raw = mbt.cursor_intersect_span(
    int(outerLeft),
    int(outerRight),
    int(innerLeft),
    int(innerRight),
    nat(inset),
  ) as { left: number; right: number; width: number };
  return { left: raw.left, right: raw.right, width: raw.width };
}

export const cursorRowFlagLimit = (availWidth: number, count: number, gap: number): number =>
  mbt.cursor_row_flag_limit(nat(availWidth), Math.max(1, nat(count)), nat(gap));

const AGENT_CURSOR_PLACEMENT_SLOTS = [
  "none",
  "live_memory",
  "comment_thread",
  "host_block",
  "unloaded_older_offscreen",
  "fallback_last_host",
  "tail_slot",
] as const;
export type AgentCursorPlacementSlot = (typeof AGENT_CURSOR_PLACEMENT_SLOTS)[number];

export const cursorAgentPlacementSlot = (i: {
  readonly isOnline: boolean;
  readonly isActive: boolean;
  readonly hasTargetPage: boolean;
  readonly hasCommentHost: boolean;
  readonly hasResolvedHostBlock: boolean;
  readonly isUnloadedOlderBlock: boolean;
  readonly hasLastHostBlock: boolean;
}): AgentCursorPlacementSlot =>
  AGENT_CURSOR_PLACEMENT_SLOTS[mbt.cursor_agent_placement_slot(
    i.isOnline,
    i.isActive,
    i.hasTargetPage,
    i.hasCommentHost,
    i.hasResolvedHostBlock,
    i.isUnloadedOlderBlock,
    i.hasLastHostBlock,
  )] ?? "none";

const CURSOR_FALLBACK_BLOCK_CHOICES = ["none", "last_authored", "active_message", "last_host"] as const;
export type CursorFallbackBlockChoice = (typeof CURSOR_FALLBACK_BLOCK_CHOICES)[number];

export const cursorFallbackBlockChoice = (i: {
  readonly hasLastAuthored: boolean;
  readonly lastAuthoredIdx: number;
  readonly hasActiveMsg: boolean;
  readonly activeMsgIdx: number;
  readonly hasLastHost: boolean;
}): CursorFallbackBlockChoice =>
  CURSOR_FALLBACK_BLOCK_CHOICES[mbt.cursor_fallback_block_choice(
    i.hasLastAuthored,
    nat(i.lastAuthoredIdx),
    i.hasActiveMsg,
    nat(i.activeMsgIdx),
    i.hasLastHost,
  )] ?? "none";

// --- 9. Agent routing quota headroom & clock skew ---

export function routingClampObservedMs(observed: number, now: number, maxSkewMs: number): number | undefined {
  if (!Number.isFinite(observed) || !Number.isFinite(now)) return undefined;
  const raw = mbt.routing_clamp_observed_ms(i64(observed), i64(now), i64(Math.max(0, maxSkewMs))) as {
    valid: boolean; observed_ms: bigint;
  };
  return raw.valid ? num(raw.observed_ms) : undefined;
}

export function routingWindowExpiry(i: {
  readonly observed: number;
  readonly now: number;
  readonly isExhausted: boolean;
  readonly resetMs: number;
  readonly allowed: boolean | undefined;
  readonly normalMaxAgeMs: number;
  readonly exhaustedMaxAgeMs: number;
}): { readonly counts: boolean; readonly expiresMs: number } {
  const hasReset = Number.isFinite(i.resetMs);
  const allowedCode = i.allowed === true ? 1 : i.allowed === false ? 2 : 0;
  const raw = mbt.routing_window_expiry(
    i64(i.observed), i64(i.now), i.isExhausted, hasReset, hasReset ? i64(i.resetMs) : bi64(0n),
    allowedCode, i64(i.normalMaxAgeMs), i64(i.exhaustedMaxAgeMs),
  ) as { counts: boolean; expires_ms: bigint };
  return { counts: raw.counts, expiresMs: num(raw.expires_ms) };
}

export function routingResolveHeadroomBp(i: {
  readonly allowed: boolean | undefined;
  readonly hasAccount: boolean;
  readonly accountMinBp: number;
  readonly hasScoped: boolean;
  readonly scopedMinBp: number;
  readonly hasHold: boolean;
  readonly servedFloorBp: number;
}): number {
  const allowedCode = i.allowed === true ? 1 : i.allowed === false ? 2 : 0;
  return mbt.routing_resolve_headroom_bp(
    allowedCode, i.hasAccount, Math.min(10000, nat(i.accountMinBp)),
    i.hasScoped, Math.min(10000, nat(i.scopedMinBp)), i.hasHold, Math.max(1, Math.min(10000, int(i.servedFloorBp))),
  );
}

const QUOTA_VERDICTS = ["unknown", "open", "usedUp"] as const;
export const routingQuotaVerdictState = (hasObs: boolean, expiresMs: number, now: number, valuePositive: boolean): (typeof QUOTA_VERDICTS)[number] =>
  QUOTA_VERDICTS[mbt.routing_quota_verdict_state(
    hasObs && Number.isFinite(expiresMs), Number.isFinite(expiresMs) ? i64(expiresMs) : bi64(0n),
    i64(now), valuePositive ? 1 : 0,
  )] ?? "unknown";

// --- 10. Client SemVer & compatibility admission ---

export const compatCompareCore = (
  a: readonly [bigint, bigint, bigint],
  b: readonly [bigint, bigint, bigint],
): number => mbt.compat_compare_core(bi64(a[0]), bi64(a[1]), bi64(a[2]), bi64(b[0]), bi64(b[1]), bi64(b[2]));

export const compatComparePrereleasePresence = (aHasPre: boolean, bHasPre: boolean): number =>
  mbt.compat_compare_prerelease_presence(aHasPre, bHasPre);

const COMPAT_REASONS = ["compatible", "identity_invalid", "protocol_unsupported", "version_too_old"] as const;
export const compatAdmitClient = (
  identityValid: boolean,
  protocolMatches: boolean,
  versionCmp: number | undefined,
): (typeof COMPAT_REASONS)[number] =>
  COMPAT_REASONS[mbt.compat_admit_client(identityValid, protocolMatches, versionCmp !== undefined, versionCmp ?? 0)] ?? "identity_invalid";

// --- 11. PR lifecycle status & review-state algebra ---

const PR_REVIEW_STATES = [undefined, "pending_review", "changes_requested", "approved", "settled"] as const;
const PR_REVIEW_CODE: Record<string, number> = { pending_review: 1, changes_requested: 2, approved: 3, settled: 4 };
const PR_VERDICT_CODE: Record<string, number> = { approved: 1, changes_requested: 2, dismissed: 3 };
const PR_STATUS_CODE: Record<string, number> = { opened: 0, ci_failed: 1, ci_passed: 2, merged: 3, closed: 4, released: 5 };
const PR_BADGE_KINDS = ["none", "changes_with_count", "pending_review", "changes_requested", "approved"] as const;

export const prReviewNextState = (
  prev: "pending_review" | "changes_requested" | "approved" | "settled" | undefined,
  verdict: string,
): "pending_review" | "changes_requested" | "approved" | "settled" | undefined =>
  PR_REVIEW_STATES[mbt.pr_review_next_state(prev ? (PR_REVIEW_CODE[prev] ?? 0) : 0, PR_VERDICT_CODE[verdict] ?? 0)];

export const prReviewBadgeKind = (
  state: "pending_review" | "changes_requested" | "approved" | "settled",
  pendingCount: number,
): (typeof PR_BADGE_KINDS)[number] =>
  PR_BADGE_KINDS[mbt.pr_review_badge_kind(PR_REVIEW_CODE[state] ?? 4, nat(pendingCount))] ?? "none";

export const prIsTerminalStatus = (status: string): boolean => mbt.pr_is_terminal_status(PR_STATUS_CODE[status] ?? 0);
export const prStatusRank = (status: string): number => mbt.pr_status_rank(PR_STATUS_CODE[status] ?? 0);
export const PR_SLIP_DEFAULT_VISIBLE_TAIL = 2;

export const prSlipCollapsedPrefixCount = (
  totalCount: number,
  visibleTail = PR_SLIP_DEFAULT_VISIBLE_TAIL,
): number =>
  mbt.pr_slip_collapsed_prefix_count(
    Math.min(1_000_000, nat(totalCount)),
    Math.min(1_000_000, Math.max(1, nat(visibleTail))),
  );

export const prSlipTailVisibleRowCount = (
  totalCount: number,
  visibleTail = PR_SLIP_DEFAULT_VISIBLE_TAIL,
  expanded = false,
): number =>
  mbt.pr_slip_tail_visible_row_count(
    Math.min(1_000_000, nat(totalCount)),
    Math.min(1_000_000, Math.max(1, nat(visibleTail))),
    expanded,
  );

// --- 12. Timeline scroll anchor & deviation stability algebra ---

const SCROLL_COMPENSATE_ACTIONS = ["noop", "capture_current", "apply_layout", "update_baseline"] as const;
const SCROLL_EVENT_ACTIONS = ["noop", "capture_current", "apply_layout", "settle_held"] as const;

export const scrollPlanReadingCompensate = (input: {
  readonly layoutDelta: number;
  readonly scrollDelta: number;
  readonly blockWriteDuringScroll: boolean;
  readonly pendingPrepend: boolean;
}): {
  readonly action: (typeof SCROLL_COMPENSATE_ACTIONS)[number];
  readonly correction: number;
  readonly captureAfter: boolean;
} => {
  const raw = mbt.scroll_plan_reading_compensate_x10(
    Math.round(input.layoutDelta * 10),
    Math.round(input.scrollDelta * 10),
    input.blockWriteDuringScroll,
    input.pendingPrepend,
  ) as { action: number; correction_x10: number; capture_after: boolean };
  return {
    action: SCROLL_COMPENSATE_ACTIONS[raw.action] ?? "noop",
    correction: raw.correction_x10 / 10,
    captureAfter: raw.capture_after,
  };
};

export const scrollPlanReadingScrollEvent = (input: {
  readonly layoutDelta: number;
  readonly scrollDelta: number;
  readonly blockWriteDuringScroll: boolean;
  readonly pendingPrepend: boolean;
}): {
  readonly action: (typeof SCROLL_EVENT_ACTIONS)[number];
  readonly correction: number;
} => {
  const raw = mbt.scroll_plan_reading_scroll_event_x10(
    Math.round(input.layoutDelta * 10),
    Math.round(input.scrollDelta * 10),
    input.blockWriteDuringScroll,
    input.pendingPrepend,
  ) as { action: number; correction_x10: number };
  return {
    action: SCROLL_EVENT_ACTIONS[raw.action] ?? "noop",
    correction: raw.correction_x10 / 10,
  };
};

// --- 13. GitHub PR & Workflow Run fact state machine ---

const GH_PR_STATES = ["open", "ci_running", "ci_failed", "ci_passed", "merged", "closed", "released"] as const;
type GhPrState = (typeof GH_PR_STATES)[number];
const GH_PR_STATE_CODE: Record<GhPrState, number> = {
  open: 0, ci_running: 1, ci_failed: 2, ci_passed: 3, merged: 4, closed: 5, released: 6,
};
const GH_REVIEW_STATES = [undefined, "pending_review", "approved", "changes_requested"] as const;
type GhReviewState = "pending_review" | "approved" | "changes_requested";
const GH_REVIEW_CODE: Record<GhReviewState, number> = { pending_review: 1, approved: 2, changes_requested: 3 };
const GH_WF_GROUP_STATES = ["running", "passed", "failed", "cancelled"] as const;
const GH_WF_ENTRY_CODE: Record<string, number> = { running: 0, passed: 1, failed: 2, cancelled: 3, handed_off: 4 };

export const ghPrIsSettled = (state: GhPrState): boolean => mbt.gh_pr_is_settled(GH_PR_STATE_CODE[state]);
export const ghPrNextStateCiRunning = (prior: GhPrState): GhPrState =>
  GH_PR_STATES[mbt.gh_pr_next_state_ci_running(GH_PR_STATE_CODE[prior])] ?? prior;
export const ghPrNextStateCiSettled = (prior: GhPrState, failed: boolean): GhPrState =>
  GH_PR_STATES[mbt.gh_pr_next_state_ci_settled(GH_PR_STATE_CODE[prior], failed)] ?? prior;
export const ghPrNextStateClosed = (prior: GhPrState, merged: boolean): GhPrState =>
  GH_PR_STATES[mbt.gh_pr_next_state_closed(GH_PR_STATE_CODE[prior], merged)] ?? prior;
export const ghPrCiShouldAlert = (failed: boolean, sameSha: boolean): boolean => mbt.gh_pr_ci_should_alert(failed, sameSha);
export const ghPrCiIsTerminal = (failed: boolean, sameSha: boolean): boolean => mbt.gh_pr_ci_is_terminal(failed, sameSha);
export const ghPrEffectivePendingCount = (state: GhPrState, rawPending: number): number =>
  mbt.gh_pr_effective_pending_count(GH_PR_STATE_CODE[state], nat(rawPending));
export const ghPrEffectiveReviewState = (
  state: GhPrState, prior: GhReviewState | undefined, pendingCount: number, explicit: GhReviewState | undefined,
): GhReviewState | undefined =>
  GH_REVIEW_STATES[mbt.gh_pr_effective_review_state(
    GH_PR_STATE_CODE[state], prior ? GH_REVIEW_CODE[prior] : 0, nat(pendingCount), explicit ? GH_REVIEW_CODE[explicit] : 0,
  )];
export const ghWorkflowGroupState = (active: number, running: number, failed: number, passed: number): (typeof GH_WF_GROUP_STATES)[number] =>
  GH_WF_GROUP_STATES[mbt.gh_workflow_group_state(nat(active), nat(running), nat(failed), nat(passed))] ?? "cancelled";
export const ghWorkflowShouldAlert = (isFailed: boolean, sameKey: boolean): boolean => mbt.gh_workflow_should_alert(isFailed, sameKey);
export const ghWorkflowIsTerminal = (status: string, sameKey: boolean): boolean =>
  mbt.gh_workflow_is_terminal(GH_WF_ENTRY_CODE[status] ?? 0, sameKey);

// --- 14. Channel Block Yjs CRDT session flush & external-edit merge ---

const FLUSH_ACTIONS = ["skip_keep_dirty", "skip_clear_dirty", "reject_empty", "commit", "tombstone_empty"] as const;
const POST_COMMIT_RECONCILE_ACTIONS = ["noop", "adopt_persisted", "word_merge_prefer_live"] as const;
const EXTERNAL_EDIT_PLANS = ["ignore_inactive", "ignore_stale", "direct_apply", "crdt_word_merge"] as const;
const DISCONNECT_ACTIONS = ["keep_active", "persist_and_hibernate", "flush_persist_and_hibernate", "destroy_and_clear"] as const;
const WRITE_ROUTES = ["direct_pg", "route_through_do", "tombstone_close_do"] as const;
const PG_MERGE_MODES = ["direct_incoming", "same_actor_word_merge_or_incoming", "cross_actor_converge_prefer_incoming"] as const;
const CRDT_RECONNECT_ACTIONS = ["sync", "reset_epoch"] as const;

export const blockSessionCrdtReconnectAction = (
  hasSyncedOnce: boolean,
  hasServerEpoch: boolean,
  epochMatches: boolean,
): (typeof CRDT_RECONNECT_ACTIONS)[number] =>
  CRDT_RECONNECT_ACTIONS[mbt.block_session_crdt_reconnect_action(hasSyncedOnce, hasServerEpoch, epochMatches)] ?? "reset_epoch";

export const blockSessionShouldRefillAfterWait = (
  dirty: boolean, unnotifiedCommit: boolean, hasSelections: boolean,
): boolean => mbt.block_session_should_refill_after_wait(dirty, unnotifiedCommit, hasSelections);

export const blockSessionFlushAction = (i: {
  readonly bodyEqCommitted: boolean;
  readonly unnotifiedCommit: boolean;
  readonly hasSelections: boolean;
  readonly hasEditor: boolean;
  readonly bodyBlank: boolean;
  readonly epochUnchanged: boolean;
  readonly allowTombstoneEmpty?: boolean;
  readonly deferEmptyWhileEditing?: boolean;
}): (typeof FLUSH_ACTIONS)[number] =>
  FLUSH_ACTIONS[mbt.block_session_flush_action(
    i.bodyEqCommitted,
    i.unnotifiedCommit,
    i.hasSelections,
    i.hasEditor,
    i.bodyBlank,
    i.epochUnchanged,
    i.allowTombstoneEmpty === true,
    i.deferEmptyWhileEditing === true,
  )] ?? "skip_keep_dirty";

export const blockSessionPostCommitDirty = (
  persistedEqBody: boolean, reconciledEqPersisted: boolean, epochUnchanged: boolean, priorDirty: boolean,
): boolean => mbt.block_session_post_commit_dirty(persistedEqBody, reconciledEqPersisted, epochUnchanged, priorDirty);

export const blockSessionPostCommitReconcileAction = (i: {
  readonly persistedEqBody: boolean;
  readonly epochUnchanged: boolean;
  readonly latestEqBody: boolean;
  readonly latestEqPersisted: boolean;
}): (typeof POST_COMMIT_RECONCILE_ACTIONS)[number] =>
  POST_COMMIT_RECONCILE_ACTIONS[mbt.block_session_post_commit_reconcile_action(
    i.persistedEqBody, i.epochUnchanged, i.latestEqBody, i.latestEqPersisted,
  )] ?? "noop";

export const blockSessionExternalEditPlan = (i: {
  readonly sessionActive: boolean;
  readonly incomingVersion: number;
  readonly currentVersion: number;
  readonly dirty: boolean;
  readonly localEqCommitted: boolean;
  readonly localEqIncoming: boolean;
}): (typeof EXTERNAL_EDIT_PLANS)[number] =>
  EXTERNAL_EDIT_PLANS[mbt.block_session_external_edit_plan(
    i.sessionActive, i64(i.incomingVersion), i64(i.currentVersion), i.dirty, i.localEqCommitted, i.localEqIncoming,
  )] ?? "ignore_inactive";

export const blockSessionWriteRoute = (i: {
  readonly hasLiveEditors: boolean;
  readonly skipYjsSync: boolean;
  readonly isTombstone: boolean;
  readonly hasExpectedVersion?: boolean;
}): (typeof WRITE_ROUTES)[number] =>
  WRITE_ROUTES[mbt.block_session_write_route(
    i.hasLiveEditors, i.skipYjsSync, i.isTombstone, i.hasExpectedVersion === true,
  )] ?? "direct_pg";

export const blockSessionExternalSubmitPrefer = (
  dirty: boolean,
  localEqCommitted: boolean,
): "ours" | "theirs" =>
  mbt.block_session_external_submit_prefer(dirty, localEqCommitted) === 0 ? "ours" : "theirs";

export const blockSessionPgMergeMode = (
  baseEqCurrent: boolean,
  incomingEqCurrent: boolean,
  sameLastWriter: boolean,
): (typeof PG_MERGE_MODES)[number] =>
  PG_MERGE_MODES[mbt.block_session_pg_merge_mode(baseEqCurrent, incomingEqCurrent, sameLastWriter)] ?? "direct_incoming";

const BLOCK_SESSION_ALARM_ACTIONS = [
  "keep_active_no_flush",
  "flush_dirty_keep_active",
  "flush_dirty_and_hibernate",
  "flush_unnotified_keep_active",
  "flush_unnotified_and_hibernate",
  "hibernate_clean",
] as const;
const BLOCK_SESSION_IDLE_SETTLE_ACTIONS = [
  "schedule_dirty_alarm",
  "schedule_unnotified_alarm",
  "clear_alarm_keep_active",
  "clear_alarm_and_hibernate",
] as const;
const BLOCK_SESSION_DORMANT_RELOAD_ACTIONS = [
  "use_persisted_only",
  "apply_newer_head_preserve_epoch",
  "load_fresh_from_pg",
] as const;

export const blockSessionDisconnectPlan = (i: {
  readonly remainingClients: number;
  readonly dirty: boolean;
  readonly tombstoned: boolean;
  readonly hasActiveAgentStream: boolean;
}): (typeof DISCONNECT_ACTIONS)[number] =>
  DISCONNECT_ACTIONS[mbt.block_session_disconnect_plan(
    nat(i.remainingClients), i.dirty, i.tombstoned, i.hasActiveAgentStream,
  )] ?? "keep_active";

export const blockSessionAlarmAction = (i: {
  readonly hasActiveAgentStream: boolean;
  readonly activeClients: number;
  readonly hasPendingEdits: boolean;
  readonly deferEmpty: boolean;
  readonly hasUnnotifiedCommit: boolean;
  readonly hasIncompleteDecl: boolean;
}): (typeof BLOCK_SESSION_ALARM_ACTIONS)[number] =>
  BLOCK_SESSION_ALARM_ACTIONS[mbt.block_session_alarm_action(
    i.hasActiveAgentStream,
    nat(i.activeClients),
    i.hasPendingEdits,
    i.deferEmpty,
    i.hasUnnotifiedCommit,
    i.hasIncompleteDecl,
  )] ?? "keep_active_no_flush";

export const blockSessionIdleSettleAction = (i: {
  readonly hasActiveAgentStream: boolean;
  readonly activeClients: number;
  readonly hasPendingEdits: boolean;
  readonly hasUnnotifiedCommit: boolean;
  readonly hibernateIfIdle: boolean;
}): (typeof BLOCK_SESSION_IDLE_SETTLE_ACTIONS)[number] =>
  BLOCK_SESSION_IDLE_SETTLE_ACTIONS[mbt.block_session_idle_settle_action(
    i.hasActiveAgentStream,
    nat(i.activeClients),
    i.hasPendingEdits,
    i.hasUnnotifiedCommit,
    i.hibernateIfIdle,
  )] ?? "clear_alarm_keep_active";

export const blockSessionDormantReloadAction = (i: {
  readonly hasPersisted: boolean;
  readonly isStaleVersion: boolean;
  readonly isCleanBodyDrift: boolean;
}): (typeof BLOCK_SESSION_DORMANT_RELOAD_ACTIONS)[number] =>
  BLOCK_SESSION_DORMANT_RELOAD_ACTIONS[mbt.block_session_dormant_reload_action(
    i.hasPersisted, i.isStaleVersion, i.isCleanBodyDrift,
  )] ?? "use_persisted_only";

// --- 15. Routing quota probe attribution, merge & skew ---

const QUOTA_ATTR_MODES = ["none", "sole_candidate", "sole_used_up", "account_used_up", "uniform_scope_used_up"] as const;

export const quotaResetMatches = (windowResetMs: number, refusalResetMs: number): boolean =>
  Number.isFinite(windowResetMs) && Number.isFinite(refusalResetMs) &&
  windowResetMs >= 0 && refusalResetMs >= 0 &&
  mbt.quota_reset_matches(i64(windowResetMs), i64(refusalResetMs));

export const quotaMergeUsedPercent = (incomingUsed: number, storedUsed: number, sameWindow: boolean): number => {
  if (!sameWindow) return incomingUsed;
  const inBp = Math.max(0, Math.min(100, Math.trunc(incomingUsed)));
  const stBp = Math.max(0, Math.min(100, Math.trunc(storedUsed)));
  return mbt.quota_merge_used_percent(inBp, stBp, true) === stBp && storedUsed > incomingUsed ? storedUsed : incomingUsed;
};

export const quotaRefusalAttributionMode = (i: {
  readonly wantedUnresolved: boolean;
  readonly candidateCount: number;
  readonly usedUpCount: number;
  readonly hasAccountUsedUp: boolean;
  readonly distinctUsedUpScopes: number;
}): (typeof QUOTA_ATTR_MODES)[number] =>
  QUOTA_ATTR_MODES[mbt.quota_refusal_attribution_mode(
    i.wantedUnresolved, nat(i.candidateCount), Math.min(nat(i.usedUpCount), nat(i.candidateCount)),
    i.hasAccountUsedUp, nat(i.distinctUsedUpScopes),
  )] ?? "none";

export const quotaFutureSkewSec = (observedMs: number, nowMs: number): number | undefined =>
  Number.isFinite(observedMs) && Number.isFinite(nowMs) && observedMs > nowMs
    ? num(mbt.quota_future_skew_sec(i64(Math.max(0, observedMs)), i64(Math.max(0, nowMs))))
    : undefined;

// --- 16. Instance presence merge, run lifecycle & mention read state ---

const RUN_STATUS_CODE: Record<string, number> = {
  starting: 0, running: 1, stopping: 2, stopped: 3, failed: 4, exited: 5, completed: 6,
};
const MENTION_READ_STATES = ["unknown", "unread", "read"] as const;
const MENTION_READ_CODE: Record<string, number> = { unknown: 0, unread: 1, read: 2 };

const optTs = (ms: number): readonly [boolean, ReturnType<typeof i64>] =>
  Number.isFinite(ms) ? [true, i64(ms)] : [false, bi64(0n)];

export const presenceReportApplies = (offlineNoRest: boolean, curMs: number, updMs: number): boolean =>
  mbt.presence_report_applies(offlineNoRest, ...optTs(curMs), ...optTs(updMs));
export const presenceKeepEarlierTs = (curMs: number, updMs: number): boolean =>
  mbt.presence_keep_earlier_ts(...optTs(curMs), ...optTs(updMs));
export const presenceKeepLaterTs = (curMs: number, updMs: number): boolean =>
  mbt.presence_keep_later_ts(...optTs(curMs), ...optTs(updMs));

export const runTransitionValid = (from: string, to: string): boolean => {
  const f = RUN_STATUS_CODE[from];
  const t = RUN_STATUS_CODE[to];
  return f !== undefined && t !== undefined && mbt.run_transition_valid(f, t);
};

export const mentionReadState = (i: {
  readonly unresolved: boolean;
  readonly serverState: string | undefined;
  readonly messageSequence: number | undefined;
  readonly hasMemberMap: boolean;
  readonly memberSequence: number | undefined;
}): (typeof MENTION_READ_STATES)[number] =>
  MENTION_READ_STATES[mbt.mention_read_state(
    i.unresolved,
    i.serverState ? (MENTION_READ_CODE[i.serverState] ?? 0) : 0,
    Boolean(i.messageSequence),
    i.hasMemberMap,
    i.memberSequence !== undefined,
    i.memberSequence !== undefined ? i64(i.memberSequence) : bi64(0n),
    i.messageSequence ? i64(i.messageSequence) : bi64(0n),
  )] ?? "unknown";

export const memberReadCursorAdvance = (prior: number | undefined, incoming: number): number =>
  num(mbt.member_read_cursor_advance(prior !== undefined, prior !== undefined ? i64(Math.max(0, prior)) : bi64(0n), i64(Math.max(0, incoming))));

// --- 17. Launch ranking freshness, Pareto dominance & tiering ---

export const launchNetworkFreshnessFactor = (ageMs: number, freshMs: number, decaySpanMs: number): number =>
  num(mbt.launch_network_freshness_ppm(i64(ageMs), i64(Math.max(0, freshMs)), i64(Math.max(1, decaySpanMs)))) / 1_000_000;

export const launchParetoDominates = (
  sameTier: boolean,
  a: readonly [number, number, number, number, number],
  b: readonly [number, number, number, number, number],
): boolean => {
  const s = (x: number) => Math.round(Math.max(-1000, Math.min(1000, Number.isFinite(x) ? x : 0)) * 1_000_000);
  return mbt.launch_pareto_dominates(sameTier, s(a[0]), s(a[1]), s(a[2]), s(a[3]), s(a[4]), s(b[0]), s(b[1]), s(b[2]), s(b[3]), s(b[4]));
};

export const launchTierCompare = (
  a: { readonly tripped: boolean; readonly quotaOut: boolean; readonly frontier: boolean },
  b: { readonly tripped: boolean; readonly quotaOut: boolean; readonly frontier: boolean },
): number => mbt.launch_tier_compare(a.tripped, a.quotaOut, a.frontier, b.tripped, b.quotaOut, b.frontier);

// --- 18. Image viewer gesture, zoom, swipe & dismiss algebra ---

const milli = (x: number) => i64(Math.round((Number.isFinite(x) ? x : 0) * 1000));

export const ivMaxZoom = (naturalScale: number): number => num(mbt.iv_max_zoom_milli(milli(naturalScale))) / 1000;
export const ivDoubleTapScale = (currentScale: number, naturalScale: number): number =>
  num(mbt.iv_double_tap_scale_milli(milli(currentScale), milli(naturalScale))) / 1000;
export const ivSwipeDirection = (offset: number, velocity: number, pageWidth: number, projectedOffset: number): -1 | 0 | 1 => {
  const pos = Number.isFinite(pageWidth) && pageWidth > 0;
  const shown = pos ? Math.round(offset / pageWidth) : 0;
  const proj = pos ? Math.round(projectedOffset / pageWidth) : 0;
  return mbt.iv_swipe_direction(pos, int(shown), int(proj), milli(velocity)) as -1 | 0 | 1;
};
export const ivShouldDismiss = (offset: number, projected: number, viewportHeight: number): boolean =>
  Number.isFinite(viewportHeight) && viewportHeight > 0 &&
  mbt.iv_should_dismiss(milli(offset), milli(projected), milli(viewportHeight));
export const ivBurstVelocity = (delta: number): number => mbt.iv_burst_velocity_milli(milli(delta)) / 1000;

// --- 19. SettledCache TTL & LRU eviction ---

export const cacheEntryAlive = (expiresAtMs: number, nowMs: number): boolean =>
  Number.isFinite(expiresAtMs) && Number.isFinite(nowMs) && mbt.cache_entry_alive(i64(expiresAtMs), i64(nowMs));
export const cacheEvictCount = (currentSize: number, maxEntries: number): number =>
  mbt.cache_evict_count(nat(currentSize), Math.max(1, int(maxEntries)));

// --- 20. Channel Activity & Working Presence live-frame algebra ---

const PROVENANCE_CODE: Record<string, number> = { activity: 1, system_fact: 2 };
const FRAME_STATE_CODE: Record<string, number> = { idle: 0, thinking: 1, writing: 2, tool: 3 };
const DERIVED_VERBS = ["idle", "thinking", "writing", "editing", "tool"] as const;
const ANCHOR_SLOTS = ["none", "explicit", "edit", "reply_writing", "anchor", "reply", "work", "reply_to"] as const;

export const activityIsAgentContext = (provenance: unknown): boolean =>
  typeof provenance === "string" && mbt.activity_is_agent_context(PROVENANCE_CODE[provenance] ?? 0);
export const activityWorkDiffAdmits = (
  stepDiffLen: number, priorTotalDiff: number, maxStepDiff: number, maxTotalDiff: number,
): boolean => mbt.activity_work_diff_admits(nat(stepDiffLen), nat(priorTotalDiff), Math.max(1, int(maxStepDiff)), Math.max(1, int(maxTotalDiff)));
export const workingPresenceDerivedVerb = (
  state: string, hasEditId: boolean, hasAnchorId: boolean, hasReplyId: boolean,
): (typeof DERIVED_VERBS)[number] =>
  DERIVED_VERBS[mbt.working_presence_derived_verb(FRAME_STATE_CODE[state] ?? 0, hasEditId, hasAnchorId, hasReplyId)] ?? "idle";
export const workingPresenceBlockAnchorSlot = (i: {
  readonly hasExplicit: boolean;
  readonly hasEdit: boolean;
  readonly isWriting: boolean;
  readonly hasReply: boolean;
  readonly hasAnchor: boolean;
  readonly hasWork: boolean;
  readonly hasReplyTo: boolean;
}): (typeof ANCHOR_SLOTS)[number] =>
  ANCHOR_SLOTS[mbt.working_presence_block_anchor_slot(
    i.hasExplicit, i.hasEdit, i.isWriting, i.hasReply, i.hasAnchor, i.hasWork, i.hasReplyTo,
  )] ?? "none";

// --- 21. Page Doc Diff alignment & word-share invariants ---

export const pageDiffAlignBudgetOk = (removedLen: number, addedLen: number): boolean =>
  mbt.page_diff_align_budget_ok(nat(removedLen), nat(addedLen));
export const pageDiffBlockWordsOk = (aLen: number, bLen: number): boolean =>
  mbt.page_diff_block_words_ok(nat(aLen), nat(bLen));
export const pageDiffWordShareMeetsHalf = (sharedCount: number, minLen: number): boolean =>
  mbt.page_diff_word_share_meets_half(nat(sharedCount), nat(minLen));
export const pageDiffShouldBridgeKept = (keptInk: number, beforeMaxInk: number, afterMaxInk: number): boolean =>
  mbt.page_diff_should_bridge_kept(nat(keptInk), nat(beforeMaxInk), nat(afterMaxInk));

// --- 22. Base62 page-position midpoint & interactive fetch retry policy ---

export const pagePosMidpoint = (a: number, b: number): number =>
  mbt.page_pos_midpoint(Math.max(0, Math.min(62, int(a))), Math.max(0, Math.min(62, int(b))));
export const retryBackoffMs = (attempt: number): number =>
  mbt.retry_backoff_ms(Math.max(1, int(attempt)));
export const retryResponseShouldRetry = (
  ok: boolean, defersRetry: boolean, attempt: number, maxAttempts: number, isTransient: boolean,
): boolean => mbt.retry_response_should_retry(ok, defersRetry, Math.max(1, int(attempt)), Math.max(1, int(maxAttempts)), isTransient);

// --- 23. Selection range & launch intent ---

const READING_PHASES = ["expired", "visible", "fading"] as const;

export function selectionNormalizeSpan(
  start: number | undefined, end: number | undefined, maxLength?: number,
): { readonly start: number; readonly end: number } | null {
  if (typeof start !== "number" || typeof end !== "number" || !Number.isFinite(start) || !Number.isFinite(end)) return null;
  const hasMax = typeof maxLength === "number" && Number.isFinite(maxLength);
  const raw = mbt.selection_normalize_span(Math.floor(start), Math.floor(end), hasMax, hasMax ? nat(Math.floor(maxLength!)) : 0) as {
    valid: boolean; span_start: number; span_end: number;
  };
  return raw.valid ? { start: raw.span_start, end: raw.span_end } : null;
}

export const readingSelectionPhase = (
  elapsedMs: number, durationMs: number, fadeMs: number, reducedMotion: boolean,
): (typeof READING_PHASES)[number] =>
  READING_PHASES[mbt.reading_selection_phase(i64(elapsedMs), i64(Math.max(0, durationMs)), i64(Math.max(0, fadeMs)), reducedMotion)] ?? "expired";

export function flowBlockSelectionSpliceBounds(input: {
  readonly bodyLen: number;
  readonly rawStart: number;
  readonly rawEnd: number;
  readonly replacementLen?: number;
}): {
  readonly valid: boolean;
  readonly start: number;
  readonly end: number;
  readonly nextLen: number;
  readonly caretOffset: number;
} {
  const raw = mbt.flow_block_selection_splice_bounds(
    Math.min(1073741824, nat(input.bodyLen)),
    int(input.rawStart),
    int(input.rawEnd),
    Math.min(1048576, nat(input.replacementLen ?? 0)),
  ) as {
    valid: boolean;
    start: number;
    end: number;
    next_len: number;
    caret_offset: number;
  };
  return {
    valid: raw.valid,
    start: raw.start,
    end: raw.end,
    nextLen: raw.next_len,
    caretOffset: raw.caret_offset,
  };
}

export function flowCrossBlockDeletePlan(input: {
  readonly firstLen: number;
  readonly rawFirstStart: number;
  readonly lastLen: number;
  readonly rawLastEnd: number;
  readonly hasMiddleEditable: boolean;
  readonly hasMiddleBarrier: boolean;
  readonly replacementLen?: number;
}): {
  readonly valid: boolean;
  readonly firstStart: number;
  readonly lastEnd: number;
  readonly shouldMerge: boolean;
  readonly keepFirst: boolean;
  readonly keepLast: boolean;
  readonly caretInFirst: boolean;
  readonly caretOffset: number;
} {
  const raw = mbt.flow_cross_block_delete_plan(
    Math.min(536870912, nat(input.firstLen)),
    int(input.rawFirstStart),
    Math.min(536870912, nat(input.lastLen)),
    int(input.rawLastEnd),
    input.hasMiddleEditable,
    input.hasMiddleBarrier,
    Math.min(1048576, nat(input.replacementLen ?? 0)),
  ) as {
    valid: boolean;
    first_start: number;
    last_end: number;
    should_merge: boolean;
    keep_first: boolean;
    keep_last: boolean;
    caret_in_first: boolean;
    caret_offset: number;
  };
  return {
    valid: raw.valid,
    firstStart: raw.first_start,
    lastEnd: raw.last_end,
    shouldMerge: raw.should_merge,
    keepFirst: raw.keep_first,
    keepLast: raw.keep_last,
    caretInFirst: raw.caret_in_first,
    caretOffset: raw.caret_offset,
  };
}

// --- 24. Single-mount in-place live block lifecycle algebra ---

const INSERT_RESOLVED_ACTIONS = ["noop", "bind_in_place", "dismiss"] as const;

export function liveInsertCommitStart(seamlessBind: boolean): {
  readonly phase: number;
  readonly dismissEditorNow: boolean;
  readonly suppressTimelineRow: boolean;
  readonly silentPending: boolean;
} {
  const raw = mbt.live_insert_commit_start(seamlessBind) as {
    phase: number; dismiss_editor_now: boolean; suppress_timeline_row: boolean; silent_pending: boolean;
  };
  return {
    phase: raw.phase,
    dismissEditorNow: raw.dismiss_editor_now,
    suppressTimelineRow: raw.suppress_timeline_row,
    silentPending: raw.silent_pending,
  };
}

export const liveInsertCommitResolvedAction = (i: {
  readonly isInsert: boolean;
  readonly closeAfter: boolean;
  readonly dismissed: boolean;
  readonly queuedCloseAfter: boolean;
  readonly hasBlockId: boolean;
  readonly hasBindHandler: boolean;
}): (typeof INSERT_RESOLVED_ACTIONS)[number] =>
  INSERT_RESOLVED_ACTIONS[mbt.live_insert_commit_resolved_action(
    i.isInsert, i.closeAfter, i.dismissed, i.queuedCloseAfter, i.hasBlockId, i.hasBindHandler,
  )] ?? "noop";

export const liveInsertAcceptsDraftChange = (dismissed: boolean, bound: boolean): boolean =>
  mbt.live_insert_accepts_draft_change(dismissed, bound);

export const liveInsertWindowKeydownEligible = (
  tailOpen: boolean,
  inlineActive: boolean,
  promotingHandoff: boolean,
  draftSurfaceOpen = false,
): boolean => mbt.live_insert_window_keydown_eligible(tailOpen, inlineActive, promotingHandoff, draftSurfaceOpen);

export const liveInsertEmptyShouldDismiss = (
  isInsert: boolean,
  isBoundInsert: boolean,
  startsConversation: boolean,
  closeAfter: boolean,
): boolean => mbt.live_insert_empty_should_dismiss(isInsert, isBoundInsert, startsConversation, closeAfter);

const NEW_CONVERSATION_CANCEL_ACTIONS = ["close_draft", "activate_created"] as const;
export const liveInsertNewConversationCancelAction = (
  hasCreatedChannel: boolean,
): (typeof NEW_CONVERSATION_CANCEL_ACTIONS)[number] =>
  NEW_CONVERSATION_CANCEL_ACTIONS[mbt.live_insert_new_conversation_cancel_action(hasCreatedChannel)] ?? "close_draft";

const SCOPE_EDIT_ACTIONS = ["keep_current", "adopt_pending", "clear_edit"] as const;
export const liveInsertScopeEditAction = (
  scopeChanged: boolean,
  hasPendingEdit: boolean,
): (typeof SCOPE_EDIT_ACTIONS)[number] =>
  SCOPE_EDIT_ACTIONS[mbt.live_insert_scope_edit_action(scopeChanged, hasPendingEdit)] ?? "clear_edit";

const POST_COMMIT_ACTIONS = [
  "idle",
  "drain_queued_commit",
  "flush_unmount_snapshot",
  "schedule_auto_commit",
] as const;
export const liveInsertPostCommitAction = (i: {
  readonly dismissed: boolean;
  readonly hasQueuedCommit: boolean;
  readonly hasUnmountSnapshot: boolean;
  readonly docDiverged: boolean;
  readonly hasUnsentAttachments: boolean;
  readonly hasBoundOrEditTarget: boolean;
}): (typeof POST_COMMIT_ACTIONS)[number] =>
  POST_COMMIT_ACTIONS[mbt.live_insert_post_commit_action(
    i.dismissed,
    i.hasQueuedCommit,
    i.hasUnmountSnapshot,
    i.docDiverged,
    i.hasUnsentAttachments,
    i.hasBoundOrEditTarget,
  )] ?? "idle";

const UNMOUNT_FLUSH_ACTIONS = ["skip", "commit_now", "capture_for_inflight"] as const;
export const liveInsertUnmountFlushAction = (i: {
  readonly dismissed: boolean;
  readonly activeImeComposing: boolean;
  readonly uploading: boolean;
  readonly hasDirtyContent: boolean;
  readonly isBoundOrEdit: boolean;
  readonly committing: boolean;
  readonly shouldCommitOnUnmount: boolean;
}): (typeof UNMOUNT_FLUSH_ACTIONS)[number] =>
  UNMOUNT_FLUSH_ACTIONS[mbt.live_insert_unmount_flush_action(
    i.dismissed,
    i.activeImeComposing,
    i.uploading,
    i.hasDirtyContent,
    i.isBoundOrEdit,
    i.committing,
    i.shouldCommitOnUnmount,
  )] ?? "skip";

// --- 24b. Single-owner live media buffer algebra ---

export const liveMediaShouldClearEditorBuffer = (
  dismissEditorNow: boolean,
  commitSucceeded: boolean,
): boolean => mbt.live_media_should_clear_editor_buffer(dismissEditorNow, commitSucceeded);

export const liveMediaCanRevokeLocalUrl = (
  retainedInEditor: boolean,
  seededInStore: boolean,
): boolean => mbt.live_media_can_revoke_local_url(retainedInEditor, seededInStore);

// --- 25. Collaborator Declaration reconciliation & Connector replay-guard algebra ---

const COLLABORATOR_SLOT_TRANSITIONS = [
  "noop",
  "spawn",
  "reconfigure",
  "handoff",
  "stop",
  "error_unknown_slot",
] as const;

export const collaboratorSlotTransition = (i: {
  readonly inPrevScope: boolean;
  readonly inNextScope: boolean;
  readonly hasOrdinal: boolean;
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
}): (typeof COLLABORATOR_SLOT_TRANSITIONS)[number] =>
  COLLABORATOR_SLOT_TRANSITIONS[
    mbt.collaborator_slot_transition(
      i.inPrevScope,
      i.inNextScope,
      i.hasOrdinal,
      i.identityChanged,
      i.configChanged,
    )
  ] ?? "noop";

export const collaboratorInlineShouldReconcile = (i: {
  readonly isHumanAuthor: boolean;
  readonly hasPrevBlocks: boolean;
  readonly hasNextBlocks: boolean;
  readonly blocksEqual: boolean;
}): boolean =>
  mbt.collaborator_inline_should_reconcile(
    i.isHumanAuthor,
    i.hasPrevBlocks,
    i.hasNextBlocks,
    i.blocksEqual,
  );

export const connectorEditShouldReplay = (
  hadPrevConnector: boolean,
  hasNextConnector: boolean,
): boolean => mbt.connector_edit_should_replay(hadPrevConnector, hasNextConnector);

const BIRTHPLACE_ORIGINS = ["reconcile_api", "doc_edit", "agent_message"] as const;
const BIRTHPLACE_ACTION_KINDS = [
  "noop",
  "spawn",
  "reconfigure",
  "handoff",
  "stop",
  "interrupt",
  "reborn",
  "bind_ordinal",
] as const;
const BIRTHPLACE_REWRITE_MODES = ["none", "update", "remove", "bind"] as const;

export type BirthplaceSyncOrigin = (typeof BIRTHPLACE_ORIGINS)[number];
export type BirthplaceActionKind = (typeof BIRTHPLACE_ACTION_KINDS)[number];
export type BirthplaceSyncRewriteMode = (typeof BIRTHPLACE_REWRITE_MODES)[number];

/** Z3-proved birthplace sync & loop-freedom planner (system rewrites never run post-commit). */
export function collaboratorBirthplaceSyncPlan(i: {
  readonly origin: BirthplaceSyncOrigin;
  readonly actionKind: BirthplaceActionKind;
  readonly actionSucceeded: boolean;
  readonly hasBirthplace: boolean;
}): {
  readonly rewriteMode: BirthplaceSyncRewriteMode;
  readonly runPostCommit: boolean;
} {
  const raw = mbt.collaborator_birthplace_sync_plan(
    BIRTHPLACE_ORIGINS.indexOf(i.origin),
    BIRTHPLACE_ACTION_KINDS.indexOf(i.actionKind),
    i.actionSucceeded,
    i.hasBirthplace,
  ) as { rewrite_mode: number; run_post_commit: boolean };
  return {
    rewriteMode: BIRTHPLACE_REWRITE_MODES[raw.rewrite_mode] ?? "none",
    runPostCommit: raw.run_post_commit,
  };
}

const BIRTHPLACE_EDIT_ACTIONS: Record<number, "noop" | "reconfigure" | "handoff" | "stop"> = {
  0: "noop",
  2: "reconfigure",
  3: "handoff",
  4: "stop",
};

/** Z3-proved birthplace edit dispatcher guaranteeing mutual exclusion against double-launch. */
export function collaboratorBirthplaceEditDispatch(i: {
  readonly isHumanAuthor: boolean;
  readonly isLiveBornInstance: boolean;
  readonly summonRemoved: boolean;
  readonly identityChanged: boolean;
  readonly configChanged: boolean;
  readonly isNewlyAddedSummon: boolean;
}): {
  readonly reconcileAction: "noop" | "reconfigure" | "handoff" | "stop";
  readonly allowNewLaunch: boolean;
} {
  const raw = mbt.collaborator_birthplace_edit_dispatch(
    i.isHumanAuthor,
    i.isLiveBornInstance,
    i.summonRemoved,
    i.identityChanged,
    i.configChanged,
    i.isNewlyAddedSummon,
  ) as { reconcile_action: number; allow_new_launch: boolean };
  return {
    reconcileAction: BIRTHPLACE_EDIT_ACTIONS[raw.reconcile_action] ?? "noop",
    allowNewLaunch: raw.allow_new_launch,
  };
}

// --- 26. Problem-surface presentation (codes never become the primary reading) ---

const PROBLEM_SURFACE_PRIMARY_KINDS = [
  "launch",
  "startup",
  "reborn",
  "routing",
  "generic",
  "prose",
] as const;

export type ProblemSurfacePrimaryKind = (typeof PROBLEM_SURFACE_PRIMARY_KINDS)[number];

export function problemReasonIsCodeShaped(i: {
  readonly len: number;
  readonly allTokenChars: boolean;
  readonly hasSeparator: boolean;
  readonly isUpperCode: boolean;
  readonly isLowerWord: boolean;
  readonly hasColonDetail: boolean;
  readonly isKnownCode: boolean;
}): boolean {
  return mbt.problem_reason_is_code_shaped(
    i.len,
    i.allTokenChars,
    i.hasSeparator,
    i.isUpperCode,
    i.isLowerWord,
    i.hasColonDetail,
    i.isKnownCode,
  );
}

export function problemSurfaceDecide(i: {
  readonly hasLaunchWords: boolean;
  readonly hasStartupWords: boolean;
  readonly hasRebornWords: boolean;
  readonly hasRoutingWords: boolean;
  readonly reasonIsCodeShaped: boolean;
  readonly hasProse: boolean;
}): {
  readonly primaryKind: ProblemSurfacePrimaryKind;
  readonly detailsHoldCode: boolean;
} {
  const raw = mbt.problem_surface_decide(
    i.hasLaunchWords,
    i.hasStartupWords,
    i.hasRebornWords,
    i.hasRoutingWords,
    i.reasonIsCodeShaped,
    i.hasProse,
  ) as { primary_kind: number; details_hold_code: boolean };
  return {
    primaryKind: PROBLEM_SURFACE_PRIMARY_KINDS[raw.primary_kind] ?? "generic",
    detailsHoldCode: raw.details_hold_code,
  };
}

// --- 27. Zero-delay channel switch, per-space/page cache admission & warmup dispatch ---

const CHANNEL_SWITCH_READ_ACTIONS = [
  "skip_already_fresh",
  "http_immediate",
  "wait_socket_painted_grace",
] as const;

export type ChannelSwitchReadAction = (typeof CHANNEL_SWITCH_READ_ACTIONS)[number];

export const decideChannelSwitchRead = (i: {
  readonly forceRefresh: boolean;
  readonly hasManifestGap: boolean;
  readonly focusAnswered: boolean;
  readonly hasPreload: boolean;
  readonly hasPaintedWindow: boolean;
  readonly socketWillServe: boolean;
}): ChannelSwitchReadAction =>
  CHANNEL_SWITCH_READ_ACTIONS[
    mbt.decide_channel_switch_read(
      i.forceRefresh,
      i.hasManifestGap,
      i.focusAnswered,
      i.hasPreload,
      i.hasPaintedWindow,
      i.socketWillServe,
    )
  ] ?? "http_immediate";

export const spaceCatalogCacheAdmitted = (i: {
  readonly ownerMatch: boolean;
  readonly spaceMatch: boolean;
  readonly channelCount: number;
}): boolean => mbt.space_catalog_cache_admitted(i.ownerMatch, i.spaceMatch, nat(i.channelCount));

export const pageCacheAdmitted = (i: {
  readonly ownerMatch: boolean;
  readonly spaceMatch: boolean;
  readonly pageMatch: boolean;
  readonly knownServerRevision?: number;
  readonly cachedRevision: number;
}): boolean =>
  mbt.page_cache_admitted(
    i.ownerMatch,
    i.spaceMatch,
    i.pageMatch,
    i.knownServerRevision !== undefined,
    nat(i.cachedRevision),
    nat(i.knownServerRevision ?? 0),
  );

export const warmupDispatchCount = (i: {
  readonly eligibleCount: number;
  readonly inFlight: number;
  readonly maxConcurrency: number;
  readonly maxChannels: number;
}): number =>
  mbt.warmup_dispatch_count(
    nat(i.eligibleCount),
    nat(i.inFlight),
    Math.max(1, int(i.maxConcurrency)),
    nat(i.maxChannels),
  );

// --- 28. Agent turn capacity-retry state machine (Z3-proved backoff & budget) ---

export const TURN_RETRY_STATES = [
  "waiting",
  "issued",
  "completed",
  "cancelled",
  "exhausted",
  "unsafe",
  "expired",
  "ineligible",
] as const;

export type TurnRetryState = (typeof TURN_RETRY_STATES)[number];

export function turnRetryIsActive(state: TurnRetryState): boolean {
  const code = TURN_RETRY_STATES.indexOf(state);
  return code >= 0 ? mbt.turn_retry_is_active(code) : false;
}

export function turnRetryFailureTransition(i: {
  readonly isCapacity: boolean;
  readonly safeToContinue: boolean;
  readonly used: number;
}): {
  readonly state: TurnRetryState;
  readonly attempt: number;
  readonly delayMs: number;
} {
  const clampedUsed = Number.isInteger(i.used) ? Math.max(0, Math.min(3, i.used)) : 3;
  const stateCode = mbt.turn_retry_failure_state(i.isCapacity, i.safeToContinue, clampedUsed);
  const attempt = mbt.turn_retry_next_attempt(stateCode, clampedUsed);
  const delayMs = stateCode === 0 ? num(mbt.turn_retry_delay_ms(clampedUsed)) : 0;
  return {
    state: TURN_RETRY_STATES[stateCode] ?? "ineligible",
    attempt,
    delayMs,
  };
}

export function turnRetryTerminalActionState(i: {
  readonly prevState: TurnRetryState;
  readonly sameOperation: boolean;
  readonly action: "completed" | "cancelled";
}): TurnRetryState {
  const prevCode = TURN_RETRY_STATES.indexOf(i.prevState);
  if (prevCode < 0) return i.prevState;
  const actionCode = i.action === "completed" ? 0 : 1;
  const nextCode = mbt.turn_retry_terminal_action_state(prevCode, i.sameOperation, actionCode);
  return TURN_RETRY_STATES[nextCode] ?? i.prevState;
}

// --- 29. Space governance participation & Agent Run Space boundary policy (Z3-proved) ---

const GOVERNANCE_PARTICIPATION_DECISIONS = [
  "keep_existing_role",
  "grant_participant",
  "deny_space_not_open",
  "deny_github_required",
] as const;

export type GovernanceParticipationDecision = (typeof GOVERNANCE_PARTICIPATION_DECISIONS)[number];

const SPACE_ROLE_CODES: Record<string, number> = {
  participant: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export function spaceGovernanceParticipationDecision(i: {
  readonly existingRole: string | null | undefined;
  readonly openParticipation: boolean;
  readonly hasGitHub: boolean;
}): GovernanceParticipationDecision {
  const roleCode = i.existingRole ? (SPACE_ROLE_CODES[i.existingRole] ?? 1) : 0;
  const code = mbt.space_governance_participation_decision(roleCode, i.openParticipation, i.hasGitHub);
  return GOVERNANCE_PARTICIPATION_DECISIONS[code] ?? "deny_space_not_open";
}

export function spaceAgentRunChannelCreateAllowed(i: {
  readonly requestedSpaceId: string;
  readonly runSpaceId: string;
}): boolean {
  const requested = i.requestedSpaceId.trim();
  return mbt.space_agent_run_channel_create_allowed(requested.length > 0, requested === i.runSpaceId);
}

export function spaceAgentRunChannelMoveAllowed(i: {
  readonly isAgentRun: boolean;
  readonly hasSpacePatch: boolean;
}): boolean {
  return mbt.space_agent_run_channel_move_allowed(i.isAgentRun, i.hasSpacePatch);
}

// --- 31. Hub access, member creation, personal Space, run attribution & readThrough validation ---

const SPACE_MEMBER_CREATION_DECISIONS = [
  "allow",
  "deny_owner_required",
  "deny_creation_restricted",
] as const;

const PERSONAL_SPACE_CREATE_DECISIONS = [
  "deny_agent",
  "noop_has_space",
  "create_personal",
] as const;

export function platformAdminAccessAllowed(i: {
  readonly isAgentRun: boolean;
  readonly emailInAllowlist: boolean;
  readonly hasPinnedSpace: boolean;
  readonly isPinnedSpaceMember: boolean;
}): boolean {
  return mbt.platform_admin_access_allowed(
    i.isAgentRun,
    i.emailInAllowlist,
    i.hasPinnedSpace,
    i.isPinnedSpaceMember,
  );
}

export function spaceMemberCreationDecision(i: {
  readonly isMachineOwner: boolean;
  readonly role: string | null | undefined;
  readonly byAgent: boolean;
  readonly policyAdminsOnly: boolean;
}): (typeof SPACE_MEMBER_CREATION_DECISIONS)[number] {
  const roleCode = i.role ? (SPACE_ROLE_CODES[i.role] ?? 1) : 0;
  const code = mbt.space_member_creation_decision(
    i.isMachineOwner,
    roleCode,
    i.byAgent,
    i.policyAdminsOnly,
  );
  return SPACE_MEMBER_CREATION_DECISIONS[code] ?? "deny_creation_restricted";
}

export function personalSpaceCreateDecision(i: {
  readonly isAgentRun: boolean;
  readonly existingSpaceCount: number;
}): (typeof PERSONAL_SPACE_CREATE_DECISIONS)[number] {
  const code = mbt.personal_space_create_decision(i.isAgentRun, nat(i.existingSpaceCount));
  return PERSONAL_SPACE_CREATE_DECISIONS[code] ?? "deny_agent";
}

export function runAttributionIdentityMatches(i: {
  readonly hasPrincipal: boolean;
  readonly agentMatch: boolean;
  readonly runMatch: boolean;
  readonly execKeyMatch: boolean;
  readonly instanceMatch: boolean;
}): boolean {
  return mbt.run_attribution_identity_matches(
    i.hasPrincipal,
    i.agentMatch,
    i.runMatch,
    i.execKeyMatch,
    i.instanceMatch,
  );
}

export function readThroughSequenceValid(value: unknown): boolean {
  if (value === undefined) return mbt.read_through_sequence_valid(false, false, i64(0));
  const isSafe = typeof value === "number" && Number.isSafeInteger(value);
  return mbt.read_through_sequence_valid(true, isSafe, isSafe ? i64(value) : i64(-1));
}

// --- 32. Device login, setup intent, page publication & workspace target policies ---

const SETUP_INTENT_PHASES = [
  "waiting",
  "approval",
  "connecting",
  "connected",
] as const;

export function deviceWaitingRequestStatus(i: {
  readonly exists: boolean;
  readonly expired: boolean;
  readonly codeMatches: boolean;
  readonly isPending: boolean;
}): 200 | 404 | 409 {
  const status = mbt.device_waiting_request_status(i.exists, i.expired, i.codeMatches, i.isPending);
  return status === 200 || status === 409 ? status : 404;
}

export function deviceApproveGateStatus(i: {
  readonly exists: boolean;
  readonly expired: boolean;
  readonly codeMatches: boolean;
  readonly ownerMatches: boolean;
  readonly otherUserApproved: boolean;
}): 200 | 403 | 404 | 409 | 410 {
  const status = mbt.device_approve_gate_status(
    i.exists,
    i.expired,
    i.codeMatches,
    i.ownerMatches,
    i.otherUserApproved,
  );
  return status === 200 || status === 403 || status === 409 || status === 410 ? status : 404;
}

export function setupIntentAttachStatus(i: {
  readonly intentExists: boolean;
  readonly hasPendingTerminal: boolean;
}): 200 | 404 | 409 {
  const status = mbt.setup_intent_attach_status(i.intentExists, i.hasPendingTerminal);
  return status === 200 || status === 409 ? status : 404;
}

export function setupIntentPhase(i: {
  readonly hasMachine: boolean;
  readonly daemonFound: boolean;
  readonly hasTerminal: boolean;
  readonly terminalApproved: boolean;
}): (typeof SETUP_INTENT_PHASES)[number] {
  const code = mbt.setup_intent_phase_code(
    i.hasMachine,
    i.daemonFound,
    i.hasTerminal,
    i.terminalApproved,
  );
  return SETUP_INTENT_PHASES[code] ?? "waiting";
}

export function pagePublishGateStatus(i: {
  readonly isAdminOrOwner: boolean;
  readonly pageExists: boolean;
  readonly requestedPublish: boolean;
  readonly openToEveryMember: boolean;
}): 200 | 403 | 404 | 409 {
  const status = mbt.page_publish_gate_status(
    i.isAdminOrOwner,
    i.pageExists,
    i.requestedPublish,
    i.openToEveryMember,
  );
  return status === 200 || status === 403 || status === 409 ? status : 404;
}

export function workspaceLaunchTargetAllowed(isXmatrixOwnedDir: boolean): boolean {
  return mbt.workspace_launch_target_allowed(isXmatrixOwnedDir);
}

const PAGE_SECTION_EDIT_GATES = ["allow", "deny_heading_required", "deny_section_not_found"] as const;
const PAGE_GITHUB_FILE_READ_GATES = [
  "allow",
  "deny_invalid_ref",
  "deny_not_referenced",
  "deny_connection_required",
] as const;

export function pageSectionEditGate(i: {
  readonly hasSectionId: boolean;
  readonly hasHeadingLine: boolean;
  readonly sectionFound: boolean;
}): (typeof PAGE_SECTION_EDIT_GATES)[number] {
  const code = mbt.page_section_edit_gate(i.hasSectionId, i.hasHeadingLine, i.sectionFound);
  return PAGE_SECTION_EDIT_GATES[code] ?? "deny_section_not_found";
}

export function pageGitHubFileReadGate(i: {
  readonly hasValidRef: boolean;
  readonly isReferenced: boolean;
  readonly hasConfiguredConnection: boolean;
}): (typeof PAGE_GITHUB_FILE_READ_GATES)[number] {
  const code = mbt.page_github_file_read_gate(i.hasValidRef, i.isReferenced, i.hasConfiguredConnection);
  return PAGE_GITHUB_FILE_READ_GATES[code] ?? "deny_invalid_ref";
}

// --- Formally verified O(n) single-pass text scanners (Z3-proved termination & bounds) ---

export type MarkdownFenceKind = "none" | "backtick" | "tilde";

const FENCE_KINDS = ["none", "backtick", "tilde"] as const;

export function markdownParseFenceLine(line: string): {
  readonly kind: MarkdownFenceKind;
  readonly kindCode: number;
  readonly markerLen: number;
  readonly info: string;
  readonly isCloseOnly: boolean;
} {
  const raw = mbt.markdown_parse_fence_line(toUtf16Codes(line)) as {
    kind: number;
    marker_len: number;
    info_start: number;
    info_end: number;
    is_close_only: boolean;
  };
  return {
    kind: FENCE_KINDS[raw.kind] ?? "none",
    kindCode: raw.kind,
    markerLen: raw.marker_len,
    info: raw.kind > 0 && raw.info_start < raw.info_end ? line.slice(raw.info_start, raw.info_end) : "",
    isCloseOnly: raw.is_close_only,
  };
}

export function collaboratorFenceStep(i: {
  readonly openKindCode: number;
  readonly openLen: number;
  readonly activeStart: number;
  readonly lineIndex: number;
  readonly lineKindCode: number;
  readonly lineMarkerLen: number;
  readonly lineIsCloseOnly: boolean;
  readonly lineIsCollabInfo: boolean;
}): {
  readonly nextOpenKindCode: number;
  readonly nextOpenLen: number;
  readonly nextActiveStart: number;
  readonly emittedSpan: boolean;
  readonly spanStart: number;
  readonly spanEnd: number;
} {
  const raw = mbt.collaborator_fence_step(
    int(i.openKindCode),
    nat(i.openLen),
    int(i.activeStart),
    nat(i.lineIndex),
    int(i.lineKindCode),
    nat(i.lineMarkerLen),
    i.lineIsCloseOnly,
    i.lineIsCollabInfo,
  ) as {
    next_open_kind: number;
    next_open_len: number;
    next_active_start: number;
    emitted_span: boolean;
    span_start: number;
    span_end: number;
  };
  return {
    nextOpenKindCode: raw.next_open_kind,
    nextOpenLen: raw.next_open_len,
    nextActiveStart: raw.next_active_start,
    emittedSpan: raw.emitted_span,
    spanStart: raw.span_start,
    spanEnd: raw.span_end,
  };
}

export function nornStripTrailingRecommended(text: string): {
  readonly matched: boolean;
  readonly text: string;
} {
  if (!text) return { matched: false, text };
  const res = mbt.norn_strip_trailing_recommended_end(toUtf16Codes(text)) as {
    matched: boolean;
    trimmed_end: number;
  };
  return res.matched
    ? { matched: true, text: text.slice(0, res.trimmed_end) }
    : { matched: false, text };
}

export function nornSplitAnswerTokens(
  text: string,
  options: { readonly allowNewline: boolean; readonly allowIdeographicComma: boolean },
): string[] {
  if (!text) return [];
  const codes = toUtf16Codes(text);
  const tokens: string[] = [];
  let cursor = 0;
  while (cursor < codes.length) {
    const step = mbt.norn_split_next_token(
      codes,
      cursor,
      options.allowNewline,
      options.allowIdeographicComma,
    ) as {
      found: boolean;
      token_start: number;
      token_end: number;
      next_index: number;
    };
    if (!step.found) break;
    tokens.push(text.slice(step.token_start, step.token_end));
    cursor = step.next_index;
  }
  return tokens;
}

function sliceScanBounds(
  text: string,
  scan: (codes: number[]) => unknown,
): string | null {
  const bounds = scan(toUtf16Codes(text)) as { span_start: number; span_end: number };
  return bounds.span_end > bounds.span_start ? text.slice(bounds.span_start, bounds.span_end) : null;
}

export const scanTrailingFieldPrefixWord = (text: string): string | null =>
  text ? sliceScanBounds(text, mbt.scan_trailing_field_prefix_word) : null;

export const hasTrailingHandoffIncomplete = (text: string): boolean =>
  Boolean(text && text.includes(":handoff:") && mbt.has_trailing_handoff_incomplete(toUtf16Codes(text)));

export const findTrailingConditionSummonField = (text: string): string | null =>
  text && text.includes(":") ? sliceScanBounds(text, mbt.find_trailing_condition_summon_field) : null;


// --- Channel Load & Switch Critical-Path Cost Algebra ---

export type LoadBudgetVerdict = "verified" | "unverified_gap" | "infeasible";
const LOAD_BUDGET_VERDICTS: readonly LoadBudgetVerdict[] = ["verified", "unverified_gap", "infeasible"];

export interface LoadStageBound {
  readonly lowerUs: number;
  readonly upperUs: number;
  readonly tailViolBps: number;
}

export interface LoadBudgetDecision {
  readonly verdict: LoadBudgetVerdict;
  readonly lowerUs: number;
  readonly upperUs: number;
  readonly totalViolBps: number;
  readonly unaccountedUs: number;
}

const clampStageNum = (us: number): number =>
  Math.max(0, Math.min(600_000_000, Math.round(Number.isFinite(us) ? us : 0)));
const clampUnitNum = (us: number): number =>
  Math.max(0, Math.min(1_000_000, Math.round(Number.isFinite(us) ? us : 0)));
const clampBps = (bps: number): number =>
  Math.max(0, Math.min(10_000, Math.round(Number.isFinite(bps) ? bps : 0)));

function mapLoadStageBound(raw: { lower_us: unknown; upper_us: unknown; tail_viol_bps: number }): LoadStageBound {
  return {
    lowerUs: num(raw.lower_us as Parameters<typeof num>[0]),
    upperUs: num(raw.upper_us as Parameters<typeof num>[0]),
    tailViolBps: raw.tail_viol_bps,
  };
}

export function loadStageLinearBound(input: {
  readonly minFixedUs: number;
  readonly baseUpperUs: number;
  readonly queueWaitUs: number;
  readonly perItemUs: number;
  readonly itemCount: number;
  readonly perKibUs: number;
  readonly wireKib: number;
  readonly tailViolBps: number;
}): LoadStageBound {
  const minFixed = clampStageNum(input.minFixedUs);
  const baseUpper = Math.max(minFixed, clampStageNum(input.baseUpperUs));
  const raw = mbt.load_stage_linear_bound(
    i64(minFixed),
    i64(baseUpper),
    i64(clampStageNum(input.queueWaitUs)),
    i64(clampUnitNum(input.perItemUs)),
    i64(clampUnitNum(input.itemCount)),
    i64(clampUnitNum(input.perKibUs)),
    i64(clampUnitNum(input.wireKib)),
    clampBps(input.tailViolBps),
  );
  return mapLoadStageBound(raw);
}

export function loadStageFrame0CommitBound(input: {
  readonly singlePass: LoadStageBound;
  readonly commitPasses: number;
  readonly unpooledPortalRowUs: number;
  readonly openingRows: number;
  readonly syncTeardownUs: number;
  readonly deferredPreemptUs?: number;
}): LoadStageBound {
  const low = Math.min(30_000_000, clampStageNum(input.singlePass.lowerUs));
  const up = Math.max(low, Math.min(30_000_000, clampStageNum(input.singlePass.upperUs)));
  const passes = Math.max(1, Math.min(4, Math.trunc(Number.isFinite(input.commitPasses) ? input.commitPasses : 1)));
  const portalRowUs = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.unpooledPortalRowUs) ? input.unpooledPortalRowUs : 0)));
  const rows = Math.max(0, Math.min(1_000, Math.round(Number.isFinite(input.openingRows) ? input.openingRows : 0)));
  const teardownUs = Math.max(0, Math.min(30_000_000, Math.round(Number.isFinite(input.syncTeardownUs) ? input.syncTeardownUs : 0)));
  const preemptUs = Math.max(0, Math.min(30_000_000, Math.round(Number.isFinite(input.deferredPreemptUs) ? (input.deferredPreemptUs ?? 0) : 0)));
  return mapLoadStageBound(
    mbt.load_stage_frame0_commit_bound(
      i64(low),
      i64(up),
      passes,
      i64(portalRowUs),
      i64(rows),
      i64(teardownUs),
      i64(preemptUs),
      clampBps(input.singlePass.tailViolBps),
    ),
  );
}

export function loadStageFrame0RowMountBound(input: {
  readonly base: LoadStageBound;
  readonly openingRows: number;
  readonly passiveLiveEditorRowUs: number;
  readonly coldMarkdownRowUs: number;
  readonly defersPassiveLiveEditor: boolean;
  readonly prewarmedRestingAst: boolean;
}): LoadStageBound {
  const low = Math.min(30_000_000, clampStageNum(input.base.lowerUs));
  const up = Math.max(low, Math.min(30_000_000, clampStageNum(input.base.upperUs)));
  const rows = Math.max(0, Math.min(1_000, Math.round(Number.isFinite(input.openingRows) ? input.openingRows : 0)));
  const editorRowUs = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.passiveLiveEditorRowUs) ? input.passiveLiveEditorRowUs : 0)));
  const astRowUs = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.coldMarkdownRowUs) ? input.coldMarkdownRowUs : 0)));
  return mapLoadStageBound(
    mbt.load_stage_frame0_row_mount_bound(
      i64(low),
      i64(up),
      i64(rows),
      i64(editorRowUs),
      i64(astRowUs),
      Boolean(input.defersPassiveLiveEditor),
      Boolean(input.prewarmedRestingAst),
      clampBps(input.base.tailViolBps),
    ),
  );
}

export function loadStageVsyncPaintBound(input: {
  readonly prePaint: LoadStageBound;
  readonly vsyncPeriodUs: number;
  readonly paint: LoadStageBound;
  readonly maxViolBps: number;
}): LoadStageBound {
  const preLow = clampStageNum(input.prePaint.lowerUs);
  const preUp = Math.max(preLow, clampStageNum(input.prePaint.upperUs));
  const paintLow = clampStageNum(input.paint.lowerUs);
  const paintUp = Math.max(paintLow, clampStageNum(input.paint.upperUs));
  const vsync = Math.max(0, Math.min(100_000, Math.round(Number.isFinite(input.vsyncPeriodUs) ? input.vsyncPeriodUs : 16_667)));
  return mapLoadStageBound(
    mbt.load_stage_vsync_paint_bound(
      i64(preLow),
      i64(preUp),
      clampBps(input.prePaint.tailViolBps),
      i64(vsync),
      i64(paintLow),
      i64(paintUp),
      clampBps(input.paint.tailViolBps),
      clampBps(input.maxViolBps),
    ),
  );
}

function clampPairArgs(a: LoadStageBound, b: LoadStageBound) {
  const aLow = clampStageNum(a.lowerUs);
  const aUp = Math.max(aLow, clampStageNum(a.upperUs));
  const bLow = clampStageNum(b.lowerUs);
  const bUp = Math.max(bLow, clampStageNum(b.upperUs));
  return [i64(aLow), i64(aUp), clampBps(a.tailViolBps), i64(bLow), i64(bUp), clampBps(b.tailViolBps)] as const;
}

export function loadComposeSerial(a: LoadStageBound, b: LoadStageBound): LoadStageBound {
  return mapLoadStageBound(mbt.load_compose_serial(...clampPairArgs(a, b)));
}

export function loadComposeParallelAll(a: LoadStageBound, b: LoadStageBound): LoadStageBound {
  return mapLoadStageBound(mbt.load_compose_parallel_all(...clampPairArgs(a, b)));
}

export function loadComposeParallelRace(a: LoadStageBound, b: LoadStageBound, maxViolBps: number): LoadStageBound {
  return mapLoadStageBound(mbt.load_compose_parallel_race(...clampPairArgs(a, b), clampBps(maxViolBps)));
}

export function loadComposeAsymmetricRace(input: {
  readonly incompleteBranch: LoadStageBound;
  readonly fallbackWaterfall: LoadStageBound;
  readonly completeBranch: LoadStageBound;
  readonly preservesCompleteBranch: boolean;
  readonly maxViolBps: number;
}): LoadStageBound {
  const aLow = clampStageNum(input.incompleteBranch.lowerUs);
  const aUp = Math.max(aLow, clampStageNum(input.incompleteBranch.upperUs));
  const maxFallback = Math.max(0, 600_000_000 - aUp);
  const fLow = Math.min(maxFallback, clampStageNum(input.fallbackWaterfall.lowerUs));
  const fUp = Math.max(fLow, Math.min(maxFallback, clampStageNum(input.fallbackWaterfall.upperUs)));
  const bLow = clampStageNum(input.completeBranch.lowerUs);
  const bUp = Math.max(bLow, clampStageNum(input.completeBranch.upperUs));
  return mapLoadStageBound(
    mbt.load_compose_asymmetric_race(
      i64(aLow),
      i64(aUp),
      clampBps(input.incompleteBranch.tailViolBps),
      i64(fLow),
      i64(fUp),
      clampBps(input.fallbackWaterfall.tailViolBps),
      i64(bLow),
      i64(bUp),
      clampBps(input.completeBranch.tailViolBps),
      input.preservesCompleteBranch,
      clampBps(input.maxViolBps),
    ),
  );
}

export function loadDecideQuantileBudget(input: {
  readonly dag: LoadStageBound;
  readonly missingSampleBps: number;
  readonly observedTotalUs: number;
  readonly modeledTotalUs: number;
  readonly targetUs: number;
  readonly maxViolBps: number;
}): LoadBudgetDecision {
  const low = clampStageNum(input.dag.lowerUs);
  const up = Math.max(low, clampStageNum(input.dag.upperUs));
  const raw = mbt.load_decide_quantile_budget(
    i64(low),
    i64(up),
    clampBps(input.dag.tailViolBps),
    clampBps(input.missingSampleBps),
    i64(clampStageNum(input.observedTotalUs)),
    i64(clampStageNum(input.modeledTotalUs)),
    i64(clampStageNum(input.targetUs)),
    clampBps(input.maxViolBps),
  );
  return {
    verdict: LOAD_BUDGET_VERDICTS[raw.verdict] ?? "unverified_gap",
    lowerUs: num(raw.lower_us),
    upperUs: num(raw.upper_us),
    totalViolBps: raw.total_viol_bps,
    unaccountedUs: num(raw.unaccounted_us),
  };
}

export function loadVerifyBatchRowCap(input: {
  readonly pageCount: number;
  readonly maxBlocksPerPage: number;
  readonly perPageLimit: number;
  readonly sharedRowCap: number | null;
}): boolean {
  const pages = Math.max(1, Math.min(10_000, Math.trunc(input.pageCount)));
  const maxBlocks = Math.max(1, Math.min(100_000, Math.trunc(input.maxBlocksPerPage)));
  const perPage = Math.max(0, Math.min(1_000_000_000, Math.trunc(input.perPageLimit)));
  const hasShared = input.sharedRowCap !== null;
  const shared = hasShared ? Math.max(0, Math.min(1_000_000_000, Math.trunc(input.sharedRowCap!))) : 0;
  return mbt.load_verify_batch_row_cap(pages, maxBlocks, perPage, hasShared, shared);
}
