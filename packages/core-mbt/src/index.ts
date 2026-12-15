import * as mbt from "#mbt";
import type * as MoonBit from "../generated/moonbit.d.ts";

const i64 = (v: number): MoonBit.Int64 => BigInt(Math.trunc(v)) as MoonBit.Int64;
const bi64 = (v: bigint): MoonBit.Int64 => v as MoonBit.Int64;
const num = (v: bigint): number => Number(BigInt.asIntN(64, v));
const int = (v: number): number => Math.trunc(v);
const nat = (v: number): number => Math.max(0, Math.trunc(v));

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
  dirty: boolean, notifyAgents: boolean, unnotifiedCommit: boolean, hasSelections: boolean,
): boolean => mbt.block_session_should_refill_after_wait(dirty, notifyAgents, unnotifiedCommit, hasSelections);

export const blockSessionFlushAction = (i: {
  readonly bodyEqCommitted: boolean;
  readonly notifyAgents: boolean;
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
    i.notifyAgents,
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

export const blockSessionExternalUnnotifiedAfter = (
  priorUnnotified: boolean,
  incomingNotifiesAgents: boolean,
): boolean => mbt.block_session_external_unnotified_after(priorUnnotified, incomingNotifiesAgents);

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

/** Z3-proved birthplace sync & loop-freedom planner (`notifyAgents` and `runPostCommit` are always false). */
export function collaboratorBirthplaceSyncPlan(i: {
  readonly origin: BirthplaceSyncOrigin;
  readonly actionKind: BirthplaceActionKind;
  readonly actionSucceeded: boolean;
  readonly hasBirthplace: boolean;
}): {
  readonly rewriteMode: BirthplaceSyncRewriteMode;
  readonly notifyAgents: boolean;
  readonly runPostCommit: boolean;
} {
  const raw = mbt.collaborator_birthplace_sync_plan(
    BIRTHPLACE_ORIGINS.indexOf(i.origin),
    BIRTHPLACE_ACTION_KINDS.indexOf(i.actionKind),
    i.actionSucceeded,
    i.hasBirthplace,
  ) as { rewrite_mode: number; notify_agents: boolean; run_post_commit: boolean };
  return {
    rewriteMode: BIRTHPLACE_REWRITE_MODES[raw.rewrite_mode] ?? "none",
    notifyAgents: raw.notify_agents,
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

function toUtf16Codes(text: string): number[] {
  const codes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    codes.push(text.charCodeAt(i));
  }
  return codes;
}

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

// --- 31. Wide-table horizontal scrollport, short-cell width & local cursor clip/layout ---

const LOCAL_CURSOR_PLACEMENTS = ["hidden", "above", "below"] as const;
export type LocalCursorPlacement = (typeof LOCAL_CURSOR_PLACEMENTS)[number];

const pxToX10 = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(100_000_000, Math.round(value * 10))) : 0;

const signedPxToX10 = (value: number): number =>
  Number.isFinite(value) ? Math.max(-100_000_000, Math.min(100_000_000, Math.round(value * 10))) : 0;

export const tableClampScrollLeft = (desired: number, scrollWidth: number, clientWidth: number): number =>
  mbt.table_clamp_scroll_left_x10(signedPxToX10(desired), pxToX10(scrollWidth), pxToX10(clientWidth)) / 10;

export const tableCanScrollHorizontally = (
  scrollWidth: number,
  clientWidth: number,
  tolerancePx = 1,
): boolean =>
  mbt.table_can_scroll_horizontally_x10(pxToX10(scrollWidth), pxToX10(clientWidth), pxToX10(tolerancePx));

export const tableRevealCaretScroll = (input: {
  readonly scrollLeft: number;
  readonly clientWidth: number;
  readonly scrollWidth: number;
  readonly caretLeft: number;
  readonly caretRight: number;
  readonly marginPx?: number;
}): number => {
  const left = signedPxToX10(input.caretLeft);
  const right = Math.max(left, signedPxToX10(input.caretRight));
  return mbt.table_reveal_caret_scroll_x10(
    signedPxToX10(input.scrollLeft),
    pxToX10(input.clientWidth),
    pxToX10(input.scrollWidth),
    left,
    right,
    pxToX10(input.marginPx ?? 24),
  ) / 10;
};

export const tableScrollWrapperTabIndex = (editable: boolean): number | undefined => {
  const tabIndex = mbt.table_scroll_wrapper_tabindex(editable);
  return tabIndex >= 0 ? tabIndex : undefined;
};

export const tableCellIsShort = (text: string, maxWidth = 14): boolean =>
  mbt.table_cell_is_short_codes(toUtf16Codes(text), nat(maxWidth));

export const localCursorShouldShow = (focused: boolean, editable: boolean): boolean =>
  mbt.local_cursor_should_show(focused, editable);

export const localCursorUseCustomCaret = (
  focused: boolean,
  editable: boolean,
  composing: boolean,
  finePointer: boolean,
): boolean => mbt.local_cursor_use_custom_caret(focused, editable, composing, finePointer);

export function localCursorLayout(input: {
  readonly caretLeft: number;
  readonly caretTop: number;
  readonly caretHeight: number;
  readonly containerWidth: number;
  readonly pillWidth: number;
  readonly lineHeight: number;
  readonly availableSpaceAbove: number;
  readonly horizontalClip?: { readonly left: number; readonly right: number } | null;
}): {
  readonly visible: boolean;
  readonly barLeft: number;
  readonly barTop: number;
  readonly barHeight: number;
  readonly pillLeft: number;
  readonly pillTop: number;
  readonly placement: LocalCursorPlacement;
} {
  const safeLeft = Number.isFinite(input.caretLeft) ? input.caretLeft : 0;
  const safeTop = Number.isFinite(input.caretTop) ? input.caretTop : 0;
  const safeHeight = Number.isFinite(input.caretHeight) ? Math.round(input.caretHeight * 2) : 32;
  const safeContainerW = Number.isFinite(input.containerWidth) ? Math.max(0, Math.round(input.containerWidth * 2)) : 0;
  const safePillW = Number.isFinite(input.pillWidth) && input.pillWidth > 0 ? Math.round(input.pillWidth * 2) : 0;
  const safeAbove = Number.isFinite(input.availableSpaceAbove) ? Math.round(input.availableSpaceAbove * 2) : 54;
  const clip = input.horizontalClip;
  const hasClip = Boolean(clip && Number.isFinite(clip.left) && Number.isFinite(clip.right) && clip.right > clip.left);
  const raw = mbt.local_cursor_layout_x2(
    Math.round(safeLeft * 4),
    Math.round(safeTop * 2),
    safeHeight,
    safeContainerW,
    safePillW,
    Number.isFinite(input.lineHeight) ? Math.max(0, Math.round(input.lineHeight * 2)) : Math.max(0, safeHeight),
    safeAbove,
    hasClip,
    hasClip ? Math.round(clip!.left * 2) : 0,
    hasClip ? Math.round(clip!.right * 2) : 0,
  ) as {
    visible: boolean;
    bar_left_x2: number;
    bar_top_x2: number;
    bar_height_x2: number;
    pill_left_x2: number;
    pill_top_x2: number;
    placement: number;
  };
  return {
    visible: raw.visible,
    barLeft: raw.bar_left_x2 / 2,
    barTop: raw.bar_top_x2 / 2,
    barHeight: raw.bar_height_x2 / 2,
    pillLeft: raw.pill_left_x2 / 2,
    pillTop: raw.pill_top_x2 / 2,
    placement: LOCAL_CURSOR_PLACEMENTS[raw.placement] ?? "hidden",
  };
}

// --- Channel Read-to-Edit Layout Parity Algebra ---

const CHANNEL_EDIT_ROW_SLOT_KINDS = {
  edit_diff: 0,
  goal_receipt: 1,
  pending_launch: 2,
  launch_choice: 3,
  ask_line: 4,
  attached_cursors: 5,
} as const;

export type ChannelEditRowSlotKind = keyof typeof CHANNEL_EDIT_ROW_SLOT_KINDS;

export const channelEditStreamSurfaceMode = (input: {
  readonly editRequested: boolean;
  readonly editorChunkReady: boolean;
  readonly isWritingNew: boolean;
  readonly isStreamActive: boolean;
  readonly isSmoothDraining: boolean;
  readonly wasAlreadyEditing: boolean;
}): "read" | "edit" =>
  mbt.channel_edit_stream_surface_mode(
    input.editRequested,
    input.editorChunkReady,
    input.isWritingNew,
    input.isStreamActive,
    input.isSmoothDraining,
    input.wasAlreadyEditing,
  ) === 1
    ? "edit"
    : "read";

export const channelEditRowSlotVisible = (
  slotKind: ChannelEditRowSlotKind,
  editing: boolean,
  hasCardBody: boolean,
  slotEligible: boolean,
): boolean =>
  mbt.channel_edit_row_slot_visible(
    CHANNEL_EDIT_ROW_SLOT_KINDS[slotKind],
    editing,
    hasCardBody,
    slotEligible,
  );

export const channelEditTailSlotOpen = (input: {
  readonly channelEligible: boolean;
  readonly hasTailDraftState: boolean;
  readonly hasPersistedDraft: boolean;
  readonly emptyDesktopTail: boolean;
  readonly inlineEditActive: boolean;
  readonly inlineInsertActive: boolean;
}): boolean =>
  mbt.channel_edit_tail_slot_open(
    input.channelEligible,
    input.hasTailDraftState,
    input.hasPersistedDraft,
    input.emptyDesktopTail,
    input.inlineEditActive,
    input.inlineInsertActive,
  );

export const channelEditFocusPreventScroll = (
  isEditMode: boolean,
  hasPointerCoords: boolean,
): boolean => mbt.channel_edit_focus_prevent_scroll(isEditMode, hasPointerCoords);

export type ChannelEditMediaFrameMode = "natural" | "image_tile" | "video";

export const channelEditMediaFrameMode = (
  editing: boolean,
  isAttachmentRef: boolean,
  isVideo: boolean,
): ChannelEditMediaFrameMode => {
  const mode = mbt.channel_edit_media_frame_mode(editing, isAttachmentRef, isVideo);
  if (mode === 2) return "video";
  if (mode === 1) return "image_tile";
  return "natural";
};

export type ChannelEditMediaSurfaceState =
  | "media"
  | "unavailable"
  | "download_progress"
  | "loading_skeleton"
  | "fallback_label";

export const channelEditMediaSurfaceState = (
  editing: boolean,
  isAttachmentRef: boolean,
  isVideo: boolean,
  hasUrl: boolean,
  loadFailed: boolean,
): ChannelEditMediaSurfaceState => {
  const state = mbt.channel_edit_media_surface_state(
    editing,
    isAttachmentRef,
    isVideo,
    hasUrl,
    loadFailed,
  );
  if (state === 0) return "media";
  if (state === 1) return "unavailable";
  if (state === 2) return "download_progress";
  if (state === 3) return "loading_skeleton";
  return "fallback_label";
};

export const channelEditInlineCodeRefPromoted = (
  isLoneRef: boolean,
  isRequestRef: boolean,
  caretInside: boolean,
): boolean => mbt.channel_edit_inline_code_ref_promoted(isLoneRef, isRequestRef, caretInside);

export const channelEditCodeBlockCollapsed = (input: {
  readonly lineCount: number;
  readonly threshold: number;
  readonly hasTrace: boolean;
  readonly userExpanded: boolean;
  readonly caretInside: boolean;
}): boolean =>
  mbt.channel_edit_code_block_collapsed(
    Math.max(0, Math.floor(input.lineCount)),
    Math.max(1, Math.floor(input.threshold)),
    input.hasTrace,
    input.userExpanded,
    input.caretInside,
  );

export type ChannelEditSeedPlan =
  | "block_entry_streaming"
  | "seed_from_committed"
  | "seed_from_persisted_overlay"
  | "seed_from_remote_draft";

export const channelEditSeedPlan = (input: {
  readonly isWritingNew: boolean;
  readonly isStreamActive: boolean;
  readonly isSmoothDraining: boolean;
  readonly hasPersistedOverlay: boolean;
  readonly hasRemoteDraft: boolean;
  readonly seedDiffersFromHistory: boolean;
}): ChannelEditSeedPlan => {
  const code = mbt.channel_edit_seed_plan(
    input.isWritingNew,
    input.isStreamActive,
    input.isSmoothDraining,
    input.hasPersistedOverlay,
    input.hasRemoteDraft,
    input.seedDiffersFromHistory,
  );
  if (code === 0) return "block_entry_streaming";
  if (code === 2) return "seed_from_persisted_overlay";
  if (code === 3) return "seed_from_remote_draft";
  return "seed_from_committed";
};

/** Apply only the single source-unit replacement authorized for this task. */
export function patchTaskCheckbox(
  source: string,
  item: { readonly start: number; readonly end: number },
  marker: number,
  wasChecked: boolean,
): string | null {
  const code = mbt.task_checkbox_replacement(toUtf16Codes(source), item.start, item.end, marker, wasChecked);
  return code < 0 ? null : source.slice(0, marker) + String.fromCharCode(code) + source.slice(marker + 1);
}

export function replaceMarkdownBracketTargets(
  text: string,
  options: {
    readonly isImage: boolean;
    readonly allowEmptyLabel: boolean;
    readonly replace: (label: string) => string;
  },
): string {
  if (!text || (options.isImage ? !text.includes("![") : !text.includes("["))) return text;
  const codes = toUtf16Codes(text);
  let out = "";
  let emitFrom = 0;
  let cursor = 0;
  while (cursor < codes.length) {
    const match = mbt.markdown_next_bracket_target(
      codes,
      cursor,
      options.isImage,
      options.allowEmptyLabel,
    ) as {
      found: boolean;
      span_start: number;
      label_start: number;
      label_end: number;
      span_end: number;
    };
    if (!match.found) break;
    out += text.slice(emitFrom, match.span_start) + options.replace(text.slice(match.label_start, match.label_end));
    emitFrom = match.span_end;
    cursor = match.span_end;
  }
  return emitFrom === 0 ? text : out + text.slice(emitFrom);
}

export const hasNornRunLine = (text: string): boolean =>
  Boolean(text && text.includes("norn") && text.includes("run") && mbt.has_norn_run_line(toUtf16Codes(text)));

export const hasTrailingIncompleteTrigger = (text: string): boolean =>
  Boolean(text && mbt.has_trailing_incomplete_trigger(toUtf16Codes(text)));

export const trimJsWhitespaceEndIndex = (text: string): number => {
  if (!text) return 0;
  const last = text.charCodeAt(text.length - 1);
  return last > 0x20 && last < 0x7f ? text.length : mbt.trim_js_ws_end_index(toUtf16Codes(text));
};

export const trimJsWhitespaceEnd = (text: string): string => text.slice(0, trimJsWhitespaceEndIndex(text));

export const trimAsciiSpacesEndIndex = (text: string): number => {
  if (!text) return 0;
  const last = text.charCodeAt(text.length - 1);
  return last !== 0x20 && last !== 0x09 ? text.length : mbt.trim_trailing_class_end_index(toUtf16Codes(text), 1);
};

export const trimAsciiSpacesEnd = (text: string): string => text.slice(0, trimAsciiSpacesEndIndex(text));

export const trailingAsciiSpaces = (text: string): string => text.slice(trimAsciiSpacesEndIndex(text));

export const trimTrailingNewlines = (text: string): string =>
  !text || text.charCodeAt(text.length - 1) !== 0x0a
    ? text
    : text.slice(0, mbt.trim_trailing_class_end_index(toUtf16Codes(text), 2));

export const trimOuterChar = (text: string, ch: string): string => {
  if (!text || !ch) return text;
  const code = ch.charCodeAt(0);
  if (text.charCodeAt(0) !== code && text.charCodeAt(text.length - 1) !== code) return text;
  const bounds = mbt.trim_outer_code_bounds(toUtf16Codes(text), code) as {
    span_start: number;
    span_end: number;
  };
  return text.slice(bounds.span_start, bounds.span_end);
};

export const trimTrailingChar = (text: string, ch: string): string => {
  if (!text || !ch) return text;
  const code = ch.charCodeAt(0);
  if (text.charCodeAt(text.length - 1) !== code) return text;
  return text.slice(0, mbt.trim_trailing_codes_end_index(toUtf16Codes(text), code, code));
};

export const trimTrailingChars = (text: string, chA: string, chB: string): string => {
  if (!text || !chA || !chB) return text;
  const a = chA.charCodeAt(0);
  const b = chB.charCodeAt(0);
  const last = text.charCodeAt(text.length - 1);
  if (last !== a && last !== b) return text;
  return text.slice(0, mbt.trim_trailing_codes_end_index(toUtf16Codes(text), a, b));
};

// --- Quota retry state machine, startup failure policy & Norn request policy ---

const QUOTA_RETRY_STATES = ["offered", "waiting", "dispatching", "dispatched", "cancelled"] as const;
export type QuotaRetryStateName = (typeof QUOTA_RETRY_STATES)[number];
const QUOTA_RETRY_STATE_CODES: Record<QuotaRetryStateName, number> = {
  offered: 0, waiting: 1, dispatching: 2, dispatched: 3, cancelled: 4,
};
const QUOTA_RECOVERY_ROUTES = ["resume_alt_model", "handoff_successor", "offer_wait"] as const;

export function quotaRetryDecideChoice(
  state: QuotaRetryStateName,
  action: "wait" | "cancel",
): {
  readonly nextState: QuotaRetryStateName;
  readonly httpStatus: 202 | 409;
  readonly scheduleCheck: boolean;
  readonly reconcileDispatch: boolean;
} {
  const raw = mbt.quota_retry_decide_choice(QUOTA_RETRY_STATE_CODES[state], action === "cancel" ? 1 : 0) as {
    next_state: number; http_status: number; schedule_check: boolean; reconcile_dispatch: boolean;
  };
  return {
    nextState: QUOTA_RETRY_STATES[raw.next_state] ?? state,
    httpStatus: raw.http_status === 409 ? 409 : 202,
    scheduleCheck: raw.schedule_check,
    reconcileDispatch: raw.reconcile_dispatch,
  };
}

export function quotaRetryEvaluateReadiness(i: {
  readonly quotaOpen: boolean;
  readonly newerThanFence: boolean;
  readonly modelUsedUp: boolean;
  readonly accountOpen: boolean;
  readonly holdExpired?: boolean;
}): { readonly ready: boolean; readonly doorbell: boolean } {
  return mbt.quota_retry_evaluate_readiness(
    i.quotaOpen, i.newerThanFence, i.modelUsedUp, i.accountOpen, i.holdExpired ?? false,
  ) as { ready: boolean; doorbell: boolean };
}

export function quotaRecoveryRoute(i: {
  readonly isModelScoped: boolean;
  readonly hasAltModel: boolean;
  readonly hasSuccessor: boolean;
  readonly sourceSleeping: boolean;
}): {
  readonly route: (typeof QUOTA_RECOVERY_ROUTES)[number];
  readonly emitHandoff: boolean;
  readonly stopSourceFirst: boolean;
  readonly allowSourceWake: boolean;
  readonly autoSchedule: boolean;
} {
  const raw = mbt.quota_recovery_route(i.isModelScoped, i.hasAltModel, i.hasSuccessor, i.sourceSleeping) as {
    route_code: number; emit_handoff: boolean; stop_source_first: boolean; allow_source_wake: boolean; auto_schedule: boolean;
  };
  return {
    route: QUOTA_RECOVERY_ROUTES[raw.route_code] ?? "offer_wait",
    emitHandoff: raw.emit_handoff,
    stopSourceFirst: raw.stop_source_first,
    allowSourceWake: raw.allow_source_wake,
    autoSchedule: raw.auto_schedule,
  };
}

const STARTUP_REST_STATES = ["none", "interrupted", "sleeping", "wake_failed", "stopped"] as const;
export type StartupRestStateName = (typeof STARTUP_REST_STATES)[number];
const STARTUP_REST_CODES: Record<StartupRestStateName, number> = {
  none: 0, interrupted: 1, sleeping: 2, wake_failed: 3, stopped: 4,
};
const UNANSWERED_START_VERDICTS = ["keep_live", "retry_delivery", "fail_not_answering"] as const;

export function startupNoticePlan(i: {
  readonly hasSourceMessage: boolean;
  readonly isHeldSession: boolean;
}): {
  readonly target: "channel_message" | "summon_chip";
  readonly dedupeScope: "run" | "instance";
  readonly postChannelMessage: boolean;
} {
  const raw = mbt.startup_notice_plan(i.hasSourceMessage, i.isHeldSession) as {
    target: number; dedupe_scope: number; post_channel_message: boolean;
  };
  return {
    target: raw.target === 1 ? "summon_chip" : "channel_message",
    dedupeScope: raw.dedupe_scope === 1 ? "instance" : "run",
    postChannelMessage: raw.post_channel_message,
  };
}

export function startupFailureWakeGate(i: {
  readonly isWrapperStartupFailed: boolean;
  readonly priorRestState: StartupRestStateName;
}): { readonly nextRestState: StartupRestStateName; readonly allowAutoWake: boolean } {
  const raw = mbt.startup_failure_wake_gate(i.isWrapperStartupFailed, STARTUP_REST_CODES[i.priorRestState]) as {
    next_rest_state: number; allow_auto_wake: boolean;
  };
  return {
    nextRestState: STARTUP_REST_STATES[raw.next_rest_state] ?? i.priorRestState,
    allowAutoWake: raw.allow_auto_wake,
  };
}

export function unansweredStartVerdict(i: {
  readonly attempts: number;
  readonly agentConnected: boolean;
}): { readonly verdict: (typeof UNANSWERED_START_VERDICTS)[number]; readonly emitNotice: boolean } {
  const raw = mbt.unanswered_start_verdict(nat(i.attempts), i.agentConnected) as {
    verdict: number; emit_notice: boolean;
  };
  return {
    verdict: UNANSWERED_START_VERDICTS[raw.verdict] ?? "retry_delivery",
    emitNotice: raw.emit_notice,
  };
}

const NORN_REQUEST_STATE_CODES = { open: 0, completed: 1, cancelled: 2, expired: 3 } as const;
const NORN_VERB_CODES = { ask: 0, confirm: 1, choose: 2 } as const;
const NORN_MULTI_BLOCK_OUTCOMES = ["all_failed", "partial_started", "all_started"] as const;

export function nornAnswerGate(i: {
  readonly holderIsRun: boolean;
  readonly callerIsRun: boolean;
  readonly callerMatchesHolder: boolean;
  readonly state: keyof typeof NORN_REQUEST_STATE_CODES;
}): { readonly admitted: boolean; readonly httpStatus: 200 | 403 | 404 | 409 } {
  const raw = mbt.norn_answer_gate(
    i.holderIsRun, i.callerIsRun, i.callerMatchesHolder, NORN_REQUEST_STATE_CODES[i.state],
  ) as { admitted: boolean; http_status: number };
  return {
    admitted: raw.admitted,
    httpStatus: (raw.http_status === 200 || raw.http_status === 403 || raw.http_status === 404 || raw.http_status === 409
      ? raw.http_status : 403),
  };
}

export const nornQuestionAskGate = (
  verb: keyof typeof NORN_VERB_CODES,
  distinctOptions: number,
): boolean => mbt.norn_question_ask_gate(NORN_VERB_CODES[verb], nat(distinctOptions));

export function nornMultiBlockPartition(
  totalRunnable: number,
  failedCount: number,
): {
  readonly started: number;
  readonly failed: number;
  readonly outcome: (typeof NORN_MULTI_BLOCK_OUTCOMES)[number];
} {
  const total = Math.max(1, Math.trunc(totalRunnable));
  const failed = Math.min(total, nat(failedCount));
  const raw = mbt.norn_multi_block_partition(total, failed) as {
    started: number; failed: number; outcome: number;
  };
  return {
    started: raw.started,
    failed: raw.failed,
    outcome: NORN_MULTI_BLOCK_OUTCOMES[raw.outcome] ?? "all_failed",
  };
}

export const nornBrokeHandoffGate = (
  priorHandoffs: number,
  killedByUser: boolean,
): "settle_broke_no_respawn" | "hand_on_once" =>
  mbt.norn_broke_handoff_gate(nat(priorHandoffs), killedByUser) === 1 ? "hand_on_once" : "settle_broke_no_respawn";

// --- 30. Daemon spawn outcome, stop-fence, owner-delete & reborn session-key algebra ---

const DAEMON_RUN_STATUSES = ["unchanged", "running", "failed"] as const;
const DAEMON_LAUNCH_STATES = ["spawned", "queued", "failed"] as const;

export function daemonSpawnOutcome(i: {
  readonly spawnOk: boolean;
  readonly recoverableFailure: boolean;
  readonly runStopping: boolean;
  readonly runTerminal: boolean;
}): {
  readonly runStatus: (typeof DAEMON_RUN_STATUSES)[number];
  readonly launchState: (typeof DAEMON_LAUNCH_STATES)[number];
} {
  const raw = mbt.daemon_spawn_outcome(
    i.spawnOk,
    i.recoverableFailure,
    i.runStopping,
    i.runTerminal,
  ) as { run_status: number; launch_state: number };
  return {
    runStatus: DAEMON_RUN_STATUSES[raw.run_status] ?? "unchanged",
    launchState: DAEMON_LAUNCH_STATES[raw.launch_state] ?? "failed",
  };
}

export function instanceDeletionFence(i: {
  readonly isDeleted: boolean;
  readonly hasStopFailure: boolean;
}): {
  readonly allowReborn: boolean;
  readonly accessAllowed: boolean;
  readonly processMayStillRun: boolean;
} {
  const raw = mbt.instance_deletion_fence(i.isDeleted, i.hasStopFailure) as {
    allow_reborn: boolean;
    access_allowed: boolean;
    process_may_still_run: boolean;
  };
  return {
    allowReborn: raw.allow_reborn,
    accessAllowed: raw.access_allowed,
    processMayStillRun: raw.process_may_still_run,
  };
}

export const rebornReuseSessionKey = (i: {
  readonly isDeleted: boolean;
  readonly hasPriorSessionKey: boolean;
  readonly continuityCompatible: boolean;
}): boolean =>
  mbt.reborn_reuse_session_key(i.isDeleted, i.hasPriorSessionKey, i.continuityCompatible);

// --- 31. Message tombstone authorization & cross-Space read grant algebra (Z3-proved) ---

const TOMBSTONE_VERDICTS = [
  "allow_coedit_or_admin",
  "allow_author_escalated",
  "reject_streaming",
  "reject_not_editable",
] as const;

export function tombstoneMutationGate(i: {
  readonly isOriginalAuthor: boolean;
  readonly isStreaming: boolean;
  readonly isCollaborativelyEditable: boolean;
  readonly actorIsUser: boolean;
  readonly revisionsFlagEnabled: boolean;
}): {
  readonly verdict: (typeof TOMBSTONE_VERDICTS)[number];
  readonly recordBlockRevision: boolean;
} {
  const raw = mbt.tombstone_mutation_gate(
    i.isOriginalAuthor,
    i.isStreaming,
    i.isCollaborativelyEditable,
    i.actorIsUser,
    i.revisionsFlagEnabled,
  ) as { verdict: number; record_block_revision: boolean };
  return {
    verdict: TOMBSTONE_VERDICTS[raw.verdict] ?? "reject_not_editable",
    recordBlockRevision: raw.record_block_revision,
  };
}

const CROSS_SPACE_GRANT_STATUSES = ["pending", "approved", "denied", "revoked", "expired"] as const;
export type CrossSpaceGrantStatus = (typeof CROSS_SPACE_GRANT_STATUSES)[number];
const CROSS_SPACE_GRANT_STATUS_CODES: Record<CrossSpaceGrantStatus, number> = {
  pending: 0,
  approved: 1,
  denied: 2,
  revoked: 3,
  expired: 4,
};
const CROSS_SPACE_GRANT_ACTION_CODES = { approve: 0, deny: 1, revoke: 2 } as const;
const CROSS_SPACE_GRANT_DECISION_OUTCOMES = [
  "idempotent",
  "apply",
  "reject_not_active",
  "reject_not_pending",
  "reject_scope_widening",
] as const;

export const crossSpaceGrantEffectiveStatus = (
  storedStatus: CrossSpaceGrantStatus,
  isExpired: boolean,
): CrossSpaceGrantStatus =>
  CROSS_SPACE_GRANT_STATUSES[
    mbt.cross_space_grant_effective_status(CROSS_SPACE_GRANT_STATUS_CODES[storedStatus], isExpired)
  ] ?? storedStatus;

export function crossSpaceGrantDecide(i: {
  readonly currentStatus: CrossSpaceGrantStatus;
  readonly action: keyof typeof CROSS_SPACE_GRANT_ACTION_CODES;
  readonly requestedScope?: "channel" | "space";
  readonly currentScope: "channel" | "space";
}): {
  readonly outcome: (typeof CROSS_SPACE_GRANT_DECISION_OUTCOMES)[number];
  readonly nextStatus: CrossSpaceGrantStatus;
} {
  const scopeMatches = !i.requestedScope || i.requestedScope === i.currentScope;
  const widensChannelToSpace = i.requestedScope === "space" && i.currentScope === "channel";
  const raw = mbt.cross_space_grant_decide(
    CROSS_SPACE_GRANT_STATUS_CODES[i.currentStatus],
    CROSS_SPACE_GRANT_ACTION_CODES[i.action],
    scopeMatches,
    widensChannelToSpace,
  ) as { outcome: number; next_status: number };
  return {
    outcome: CROSS_SPACE_GRANT_DECISION_OUTCOMES[raw.outcome] ?? "reject_not_pending",
    nextStatus: CROSS_SPACE_GRANT_STATUSES[raw.next_status] ?? i.currentStatus,
  };
}

// --- Blockless continuous-document coordinate & cross-chunk patch algebra ---

const CHANNEL_DOC_PATCH_ROLES = [
  "untouched",
  "single_chunk",
  "cross_first",
  "cross_middle",
  "cross_last",
] as const;

export type ChannelDocChunkPatchRole = (typeof CHANNEL_DOC_PATCH_ROLES)[number];

export function channelDocClampCharSpan(
  bodyLen: number,
  rawStart: number,
  rawEnd: number,
): { readonly start: number; readonly end: number } {
  const safeLen = nat(bodyLen);
  const s = Number.isFinite(rawStart) ? Math.trunc(rawStart) : 0;
  const e = Number.isFinite(rawEnd) ? Math.trunc(rawEnd) : s;
  const raw = mbt.channel_doc_clamp_char_span(safeLen, s, e) as { span_start: number; span_end: number };
  return { start: raw.span_start, end: raw.span_end };
}

export function channelDocLocalOffset(docOffset: number, chunkStart: number, chunkLen: number): number {
  const safeStart = nat(chunkStart);
  const safeLen = nat(chunkLen);
  const safeDoc = Number.isFinite(docOffset) ? Math.trunc(docOffset) : 0;
  return mbt.channel_doc_local_offset(safeDoc, safeStart, safeLen);
}

export function channelDocPatchChunkSlice(
  chunkStart: number,
  chunkLen: number,
  patchStart: number,
  patchEnd: number,
): { readonly role: ChannelDocChunkPatchRole; readonly localStart: number; readonly localEnd: number } {
  const safeChunkStart = nat(chunkStart);
  const safeChunkLen = nat(chunkLen);
  const safePatchStart = nat(patchStart);
  const safePatchEnd = Math.max(safePatchStart, nat(patchEnd));
  const raw = mbt.channel_doc_patch_chunk_slice(
    safeChunkStart,
    safeChunkLen,
    safePatchStart,
    safePatchEnd,
  ) as { role: number; local_start: number; local_end: number };
  return {
    role: CHANNEL_DOC_PATCH_ROLES[raw.role] ?? "untouched",
    localStart: raw.local_start,
    localEnd: raw.local_end,
  };
}

// --- 27. Registration default-model & launch backfill boundary algebra ---

const DEFAULT_MODEL_BACKFILL_SOURCES = [
  "none",
  "written",
  "authoritative_default",
  "single_model_param",
] as const;

export type DefaultModelBackfillSource = (typeof DEFAULT_MODEL_BACKFILL_SOURCES)[number];

export function defaultModelCatalogIndex(i: {
  readonly explicitDefaultIndex: number;
  readonly paramModelIndex: number;
  readonly catalogLength: number;
  readonly allowParamFallback: boolean;
}): number {
  const len = nat(i.catalogLength);
  const explicitIdx = i.explicitDefaultIndex >= 0 && i.explicitDefaultIndex < len
    ? Math.trunc(i.explicitDefaultIndex) : -1;
  const paramIdx = i.paramModelIndex >= 0 && i.paramModelIndex < len
    ? Math.trunc(i.paramModelIndex) : -1;
  return mbt.default_model_catalog_index(explicitIdx, paramIdx, len, i.allowParamFallback);
}

export function defaultModelBackfillSource(i: {
  readonly hasExplicitTag: boolean;
  readonly useRuntimeDefault: boolean;
  readonly hasWrittenModel: boolean;
  readonly supportsNativeModel: boolean;
  readonly hasAuthoritativeDefault: boolean;
  readonly catalogLength: number;
  readonly hasParamModel: boolean;
}): DefaultModelBackfillSource {
  const code = mbt.default_model_backfill_source(
    i.hasExplicitTag,
    i.useRuntimeDefault,
    i.hasWrittenModel,
    i.supportsNativeModel,
    i.hasAuthoritativeDefault,
    nat(i.catalogLength),
    i.hasParamModel,
  );
  return DEFAULT_MODEL_BACKFILL_SOURCES[code] ?? "none";
}

// --- 28. Block-level evaluation trace (Proof Term) algebra ---

export interface EvalTraceMetrics {
  readonly durationMs: number;
  readonly actionCount: number;
  readonly turnCount: number;
  readonly addedLines: number;
  readonly removedLines: number;
}

export function evalTraceMonoidFold(a: EvalTraceMetrics, b: EvalTraceMetrics): EvalTraceMetrics {
  const raw = mbt.eval_trace_monoid_fold(
    i64(a.durationMs),
    int(a.actionCount),
    int(a.turnCount),
    int(a.addedLines),
    int(a.removedLines),
    i64(b.durationMs),
    int(b.actionCount),
    int(b.turnCount),
    int(b.addedLines),
    int(b.removedLines),
  ) as {
    duration_ms: bigint;
    action_count: number;
    turn_count: number;
    added_lines: number;
    removed_lines: number;
  };
  return {
    durationMs: num(raw.duration_ms),
    actionCount: raw.action_count,
    turnCount: raw.turn_count,
    addedLines: raw.added_lines,
    removedLines: raw.removed_lines,
  };
}

const EVAL_TRACE_ATTACH_SLOTS = [
  "unanchored",
  "attach_explicit_subject",
  "attach_next_same_actor",
  "attach_next_fact",
  "attach_prev_same_actor",
  "attach_prev_fact",
] as const;

export type EvalTraceAttachSlot = (typeof EVAL_TRACE_ATTACH_SLOTS)[number];

export function evalTraceAttachSlot(i: {
  readonly hasExplicitSubject: boolean;
  readonly hasNextSameActor: boolean;
  readonly hasNextFact: boolean;
  readonly hasPrevSameActor: boolean;
  readonly hasPrevFact: boolean;
}): EvalTraceAttachSlot {
  const code = mbt.eval_trace_attach_slot(
    i.hasExplicitSubject,
    i.hasNextSameActor,
    i.hasNextFact,
    i.hasPrevSameActor,
    i.hasPrevFact,
  );
  return EVAL_TRACE_ATTACH_SLOTS[code] ?? "unanchored";
}

const EVAL_TRACE_SURFACE_MODES = [
  "cursor_only",
  "block_provenance_badge",
  "instance_popover_only",
] as const;

export type EvalTraceSurfaceMode = (typeof EVAL_TRACE_SURFACE_MODES)[number];

export function evalTraceSurfaceMode(i: {
  readonly isRunning: boolean;
  readonly hasActiveCursorForActor: boolean;
  readonly hasSubjectBlock: boolean;
}): EvalTraceSurfaceMode {
  const code = mbt.eval_trace_surface_mode(
    i.isRunning,
    i.hasActiveCursorForActor,
    i.hasSubjectBlock,
  );
  return EVAL_TRACE_SURFACE_MODES[code] ?? "instance_popover_only";
}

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
  const raw = mbt.comment_ast_run_map_range(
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
  return mbt.comment_pick_nearest_occurrence(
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
  const raw = mbt.comment_slot_placement_decision(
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
  const raw = mbt.page_comment_transition(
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
    const match = mbt.markdown_next_bracket_target(codes, cursor, false, false) as {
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
  readonly minCommentQuoteLen: number;
}): SelectionToolbarCapabilitiesResult {
  const quoteLen = Math.min(100_000, Math.max(0, Math.trunc(i.quoteLen)));
  const minCommentQuoteLen = Math.min(16, Math.max(1, Math.trunc(i.minCommentQuoteLen)));
  const codeContext = i.whollyInCodeBlock ? 2 : i.hasInlineCodeMark ? 1 : 0;
  const raw = mbt.selection_toolbar_capabilities(
    i.hasNonEmptySelection,
    i.hasFocus,
    i.isComposing,
    i.hasActiveDraft,
    codeContext,
    i.canEdit,
    i.canComment,
    quoteLen,
    minCommentQuoteLen,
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
  const raw = mbt.read_selection_trigger_decision(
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
  const raw = mbt.selection_bar_vertical_placement(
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
  const raw = mbt.resolve_comment_anchor_span(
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
  const raw = mbt.comment_inline_code_raw_span(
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
  const raw = mbt.comment_block_slot_decision(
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
  const raw = mbt.comment_timeline_hosting_decision(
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
  const raw = mbt.comment_composer_handoff_decision(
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
  const code = mbt.comment_mount_key_source(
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
  const raw = mbt.comment_reply_order_cmp(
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
  const raw = mbt.comment_reply_placement_decision(i.rootHasParent, count) as {
    mode: number;
    anchor_kind: number;
  };
  return {
    placement: raw.mode === 1 ? "under" : "after",
    anchorKind: raw.anchor_kind === 1 ? "last_confirmed_reply" : "root",
  };
}

// --- Channel About scheduling, title-settling & watermark staleness algebra ---

export type ChannelAboutTriggerKind =
  | "first_message"
  | "first_message_edit"
  | "final_turn"
  | "edit"
  | "new_message";

const CHANNEL_ABOUT_TRIGGER_CODES: Record<ChannelAboutTriggerKind, number> = {
  first_message: 0,
  first_message_edit: 1,
  final_turn: 2,
  edit: 3,
  new_message: 4,
};

const clampAboutNat = (v: number | undefined): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1_000_000_000, Math.max(0, Math.trunc(v))) : 0;

const clampAboutEpochMs = (v: number): number =>
  Number.isFinite(v) ? Math.min(4_000_000_000_000, Math.max(0, Math.trunc(v))) : 0;

export function channelAboutTriggerDelayMs(kind: ChannelAboutTriggerKind): number {
  return num(mbt.channel_about_trigger_delay_ms(CHANNEL_ABOUT_TRIGGER_CODES[kind]));
}

export function channelAboutCoalesceSchedule(i: {
  readonly nowMs: number;
  readonly delayMs: number;
  readonly existingDirtySinceMs?: number;
  readonly maxWaitMs: number;
}): { readonly dirtySinceMs: number; readonly dueAtMs: number } {
  const nowMs = clampAboutEpochMs(i.nowMs);
  const delayMs = Math.min(60_000, Math.max(1, Math.trunc(i.delayMs)));
  const maxWaitMs = Math.min(3_600_000, Math.max(1_000, Math.trunc(i.maxWaitMs)));
  const hasExisting = i.existingDirtySinceMs !== undefined && Number.isFinite(i.existingDirtySinceMs);
  const existingDirty = hasExisting ? Math.min(nowMs, clampAboutEpochMs(i.existingDirtySinceMs!)) : 0;
  const raw = mbt.channel_about_coalesce_schedule(
    i64(nowMs), i64(delayMs), hasExisting, i64(existingDirty), i64(maxWaitMs),
  ) as { dirty_since_ms: bigint; due_at_ms: bigint };
  return { dirtySinceMs: num(raw.dirty_since_ms), dueAtMs: num(raw.due_at_ms) };
}

export function channelAboutNameDecision(i: {
  readonly autoName: boolean;
  readonly autoNameSettled: boolean;
  readonly forceName: boolean;
  readonly throughSequence: number;
}): {
  readonly generateName: boolean;
  readonly preserveExistingName: boolean;
  readonly settleAfterWrite: boolean;
} {
  const raw = mbt.channel_about_name_decision(
    i.autoName, i.autoNameSettled, i.forceName, clampAboutNat(i.throughSequence),
  ) as { generate_name: boolean; preserve_existing_name: boolean; settle_after_write: boolean };
  return {
    generateName: raw.generate_name,
    preserveExistingName: raw.preserve_existing_name,
    settleAfterWrite: raw.settle_after_write,
  };
}

export function channelAboutWatermarkStaleness(i: {
  readonly hasSummary: boolean;
  readonly hasSource: boolean;
  readonly currentSequence: number;
  readonly throughSequence?: number;
  readonly currentContentRevision?: number;
  readonly throughContentRevision?: number;
}): { readonly behind: boolean; readonly newerMessages: number; readonly editedSince: boolean } {
  const hasCurrentRev = i.currentContentRevision !== undefined && Number.isSafeInteger(i.currentContentRevision);
  const hasThroughRev = i.throughContentRevision !== undefined && Number.isSafeInteger(i.throughContentRevision);
  const raw = mbt.channel_about_watermark_staleness(
    i.hasSummary,
    i.hasSource,
    clampAboutNat(i.currentSequence),
    clampAboutNat(i.throughSequence),
    hasCurrentRev,
    hasCurrentRev ? clampAboutNat(i.currentContentRevision) : 0,
    hasThroughRev,
    hasThroughRev ? clampAboutNat(i.throughContentRevision) : 0,
  ) as { behind: boolean; newer_messages: number; edited_since: boolean };
  return { behind: raw.behind, newerMessages: raw.newer_messages, editedSince: raw.edited_since };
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
  const raw = mbt.comment_inline_anchor_alignment(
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
  const raw = mbt.comment_visual_line_slot_pos(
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
  const raw = mbt.comment_host_ownership_step(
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
  const raw = mbt.comment_visual_line_compare(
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
  const raw = mbt.comment_thread_visible_window(total, maxCollapsed, Boolean(i.expanded)) as {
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
  const raw = mbt.comment_crystallize_transition(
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

// --- Unified Block Stream Monotonic Semilattice (`block_stream_v1`) ---

const BLOCK_STREAM_MERGE_ACTIONS = [
  "ignore_stale",
  "apply_full",
  "apply_delta",
  "gap_need_full",
] as const;
export type BlockStreamMergeAction = (typeof BLOCK_STREAM_MERGE_ACTIONS)[number];

const BLOCK_STREAM_DO_OP_PLANS = [
  "reject_conflict",
  "reject_not_open",
  "ignore_duplicate_seq",
  "apply",
] as const;
export type BlockStreamDoOpPlan = (typeof BLOCK_STREAM_DO_OP_PLANS)[number];

const BLOCK_STREAM_DO_OP_CODES = {
  open: 0,
  delta: 1,
  close: 2,
  abort: 3,
} as const;
export type BlockStreamDoOpKind = keyof typeof BLOCK_STREAM_DO_OP_CODES;

const clampLatticeNat = (v: number): MoonBit.Int64 => {
  if (!Number.isFinite(v) || v <= 0) return bi64(0n);
  return i64(Math.min(9007199254740989, Math.trunc(v)));
};

export function blockStreamVersionCmp(
  aEntity: number,
  aLive: number,
  bEntity: number,
  bLive: number,
): -1 | 0 | 1 {
  const res = mbt.block_stream_version_cmp(
    clampLatticeNat(aEntity),
    clampLatticeNat(aLive),
    clampLatticeNat(bEntity),
    clampLatticeNat(bLive),
  );
  return res > 0 ? 1 : res < 0 ? -1 : 0;
}

export function blockStreamMergeAction(i: {
  readonly hasLocal: boolean;
  readonly localEntity: number;
  readonly localLive: number;
  readonly incomingEntity: number;
  readonly incomingLive: number;
  readonly incomingIsDelta: boolean;
  readonly incomingBaseLive: number;
}): BlockStreamMergeAction {
  const cmp = blockStreamVersionCmp(i.incomingEntity, i.incomingLive, i.localEntity, i.localLive);
  const code = mbt.block_stream_merge_action(
    i.hasLocal,
    cmp,
    Math.trunc(i.incomingEntity) === Math.trunc(i.localEntity),
    i.incomingIsDelta,
    Math.trunc(i.incomingBaseLive) === Math.trunc(i.localLive),
  );
  return BLOCK_STREAM_MERGE_ACTIONS[code] ?? "ignore_stale";
}

export function blockStreamNextLiveRev(currentLiveRev: number): number {
  return num(mbt.block_stream_next_live_rev(clampLatticeNat(currentLiveRev)));
}

export function blockStreamCommitVersion(currentEntity: number, committedEntity: number): number {
  return num(mbt.block_stream_commit_version(clampLatticeNat(currentEntity), clampLatticeNat(committedEntity)));
}

export function blockStreamDoOpPlan(i: {
  readonly hasActiveStream: boolean;
  readonly sameOwner: boolean;
  readonly op: BlockStreamDoOpKind;
  readonly incomingSeq?: number;
  readonly lastSeq?: number;
}): BlockStreamDoOpPlan {
  const code = mbt.block_stream_do_op_plan(
    i.hasActiveStream,
    i.sameOwner,
    BLOCK_STREAM_DO_OP_CODES[i.op],
    Math.trunc(i.incomingSeq ?? 0) > Math.trunc(i.lastSeq ?? 0),
  );
  return BLOCK_STREAM_DO_OP_PLANS[code] ?? "reject_not_open";
}

// --- Memory Live Transclusion invariants (Depth = 1, home authority, safe unplace) ---

export type MemoryTransclusionRenderMode = "unavailable" | "chip_only" | "live_window";
const MEMORY_TRANSCLUSION_RENDER_MODES: readonly MemoryTransclusionRenderMode[] = [
  "unavailable",
  "chip_only",
  "live_window",
];

export type MemoryTransclusionEditAuthority = "read_only" | "suggest_only" | "direct_edit";
const MEMORY_TRANSCLUSION_EDIT_AUTHORITIES: readonly MemoryTransclusionEditAuthority[] = [
  "read_only",
  "suggest_only",
  "direct_edit",
];

export type MemoryTransclusionUnplaceEffect = "deny" | "remove_window_only";
const MEMORY_TRANSCLUSION_UNPLACE_EFFECTS: readonly MemoryTransclusionUnplaceEffect[] = [
  "deny",
  "remove_window_only",
];

export type MemoryTransclusionSliceMode = "unavailable" | "chip_only" | "live_slice";
const MEMORY_TRANSCLUSION_SLICE_MODES: readonly MemoryTransclusionSliceMode[] = [
  "unavailable",
  "chip_only",
  "live_slice",
];

export interface MemorySliceFocusWindowResult {
  readonly startBlock: number;
  readonly endBlock: number;
  readonly omittedBefore: number;
  readonly omittedAfter: number;
}

export function memoryTransclusionRenderMode(i: {
  readonly depth: number;
  readonly isSameContainer: boolean;
  readonly canReadHome: boolean;
}): MemoryTransclusionRenderMode {
  const clampedDepth = Math.max(0, Math.min(100, Math.trunc(i.depth)));
  const code = mbt.memory_transclusion_render_mode(clampedDepth, i.isSameContainer, i.canReadHome);
  return MEMORY_TRANSCLUSION_RENDER_MODES[code] ?? "unavailable";
}

export function memoryTransclusionSliceMode(i: {
  readonly depth: number;
  readonly isSameContainer: boolean;
  readonly canReadHome: boolean;
  readonly hasScopedSlice: boolean;
}): MemoryTransclusionSliceMode {
  const clampedDepth = Math.max(0, Math.min(100, Math.trunc(i.depth)));
  const code = mbt.memory_transclusion_slice_mode(
    clampedDepth,
    i.isSameContainer,
    i.canReadHome,
    i.hasScopedSlice,
  );
  return MEMORY_TRANSCLUSION_SLICE_MODES[code] ?? "unavailable";
}

export function memorySliceFocusWindow(i: {
  readonly blockCount: number;
  readonly focusStart: number;
  readonly focusEnd: number;
  readonly contextBlocks: number;
  readonly maxBlocks: number;
}): MemorySliceFocusWindowResult {
  const blockCount = Math.max(1, Math.min(100_000, Math.trunc(i.blockCount)));
  const focusStart = Math.max(0, Math.min(blockCount - 1, Math.trunc(i.focusStart)));
  const focusEnd = Math.max(focusStart, Math.min(blockCount - 1, Math.trunc(i.focusEnd)));
  const contextBlocks = Math.max(0, Math.min(1000, Math.trunc(i.contextBlocks)));
  const maxBlocks = Math.max(1, Math.min(1000, Math.trunc(i.maxBlocks)));
  const raw = mbt.memory_slice_focus_window(
    blockCount,
    focusStart,
    focusEnd,
    contextBlocks,
    maxBlocks,
  ) as {
    start_block: number;
    end_block: number;
    omitted_before: number;
    omitted_after: number;
  };
  return {
    startBlock: raw.start_block,
    endBlock: raw.end_block,
    omittedBefore: raw.omitted_before,
    omittedAfter: raw.omitted_after,
  };
}

export function memoryTransclusionEditAuthority(i: {
  readonly canEditHome: boolean;
  readonly isAgent: boolean;
  readonly agentSuggestOnly: boolean;
}): MemoryTransclusionEditAuthority {
  const code = mbt.memory_transclusion_edit_authority(i.canEditHome, i.isAgent, i.agentSuggestOnly);
  return MEMORY_TRANSCLUSION_EDIT_AUTHORITIES[code] ?? "read_only";
}

export function memoryTransclusionUnplaceEffect(i: {
  readonly isHomeContainer: boolean;
  readonly canWriteHost: boolean;
}): MemoryTransclusionUnplaceEffect {
  const code = mbt.memory_transclusion_unplace_effect(i.isHomeContainer, i.canWriteHost);
  return MEMORY_TRANSCLUSION_UNPLACE_EFFECTS[code] ?? "deny";
}

// --- Layer-2 Memory Organizer guardrails & scheduling algebra ---

export type MemoryOrganizerWriteGuard =
  | "block_unauthorized"
  | "block_exposure_widening"
  | "suggest_only"
  | "allow_direct";
const MEMORY_ORGANIZER_WRITE_GUARDS: readonly MemoryOrganizerWriteGuard[] = [
  "block_unauthorized",
  "block_exposure_widening",
  "suggest_only",
  "allow_direct",
];

export type MemoryOrganizerRunEligibility =
  | "skip_already_current"
  | "defer_in_flight"
  | "defer_active_churn"
  | "defer_cooldown"
  | "run_organizer";
const MEMORY_ORGANIZER_RUN_ELIGIBILITIES: readonly MemoryOrganizerRunEligibility[] = [
  "skip_already_current",
  "defer_in_flight",
  "defer_active_churn",
  "defer_cooldown",
  "run_organizer",
];

export type MemoryOrganizerActionKind = "skip" | "update_page" | "create_page" | "apply_sections";
const MEMORY_ORGANIZER_ACTION_CODES: Record<MemoryOrganizerActionKind, number> = {
  skip: 0,
  update_page: 1,
  create_page: 2,
  apply_sections: 3,
};

export type MemoryOrganizerActionGate =
  | "noop_skip"
  | "reject_invalid"
  | "reconcile_page"
  | "apply_create_page"
  | "apply_reconcile_sections";
const MEMORY_ORGANIZER_ACTION_GATES: readonly MemoryOrganizerActionGate[] = [
  "noop_skip",
  "reject_invalid",
  "reconcile_page",
  "apply_create_page",
  "apply_reconcile_sections",
];

export type MemoryOrganizerCreateGuard =
  | "block_invalid_parent"
  | "block_root_drift"
  | "block_duplicate_page"
  | "allow_create";
const MEMORY_ORGANIZER_CREATE_GUARDS: readonly MemoryOrganizerCreateGuard[] = [
  "block_invalid_parent",
  "block_root_drift",
  "block_duplicate_page",
  "allow_create",
];

export function memoryOrganizerWriteGuard(i: {
  readonly flowIsClosed: boolean;
  readonly targetIsOpen: boolean;
  readonly targetIsGovernance: boolean;
  readonly targetAgentSuggestOnly: boolean;
  readonly targetCanEdit: boolean;
}): MemoryOrganizerWriteGuard {
  const code = mbt.memory_organizer_write_guard(
    i.flowIsClosed,
    i.targetIsOpen,
    i.targetIsGovernance,
    i.targetAgentSuggestOnly,
    i.targetCanEdit,
  );
  return MEMORY_ORGANIZER_WRITE_GUARDS[code] ?? "block_unauthorized";
}

export function memoryOrganizerRunEligibility(i: {
  readonly hasNewMessages: boolean;
  readonly quietElapsedMs: number;
  readonly quietThresholdMs: number;
  readonly cooldownElapsedMs: number;
  readonly cooldownMs: number;
  readonly hasInFlight: boolean;
  readonly hasActiveAgent: boolean;
  readonly watermarkCurrent: boolean;
}): MemoryOrganizerRunEligibility {
  const elapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.quietElapsedMs)));
  const threshold = Math.max(0, Math.min(86_400_000, Math.trunc(i.quietThresholdMs)));
  const cooldownElapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.cooldownElapsedMs)));
  const cooldown = Math.max(0, Math.min(86_400_000, Math.trunc(i.cooldownMs)));
  const code = mbt.memory_organizer_run_eligibility(
    i.hasNewMessages,
    i64(elapsed),
    i64(threshold),
    i64(cooldownElapsed),
    i64(cooldown),
    i.hasInFlight,
    i.hasActiveAgent,
    i.watermarkCurrent,
  );
  return MEMORY_ORGANIZER_RUN_ELIGIBILITIES[code] ?? "skip_already_current";
}

export function memoryOrganizerActionGate(i: {
  readonly action: MemoryOrganizerActionKind;
  readonly hasTargetPage: boolean;
  readonly hasSectionUpdates: boolean;
  readonly hasTitle: boolean;
  readonly hasNonEmptyBody: boolean;
}): MemoryOrganizerActionGate {
  const code = mbt.memory_organizer_action_gate(
    MEMORY_ORGANIZER_ACTION_CODES[i.action],
    i.hasTargetPage,
    i.hasSectionUpdates,
    i.hasTitle,
    i.hasNonEmptyBody,
  );
  return MEMORY_ORGANIZER_ACTION_GATES[code] ?? "reject_invalid";
}

export function memoryOrganizerCreateGuard(i: {
  readonly hasParentId: boolean;
  readonly parentValidAndCompatible: boolean;
  readonly spaceHasHierarchy: boolean;
  readonly hasDuplicatePage: boolean;
}): MemoryOrganizerCreateGuard {
  const code = mbt.memory_organizer_create_guard(
    i.hasParentId,
    i.parentValidAndCompatible,
    i.spaceHasHierarchy,
    i.hasDuplicatePage,
  );
  return MEMORY_ORGANIZER_CREATE_GUARDS[code] ?? "block_invalid_parent";
}

// --- Space Memory Dream scheduling & proposal apply guardrails ---

export type MemoryDreamScheduleDecision =
  | "skip_no_pages"
  | "defer_in_flight"
  | "skip_up_to_date"
  | "defer_cooldown"
  | "defer_retry_backoff"
  | "run_dream";

const MEMORY_DREAM_SCHEDULE_DECISIONS: readonly MemoryDreamScheduleDecision[] = [
  "skip_no_pages",
  "defer_in_flight",
  "skip_up_to_date",
  "defer_cooldown",
  "defer_retry_backoff",
  "run_dream",
];

export type MemoryDreamProposalGuardKind =
  | "delete_empty"
  | "rename_page"
  | "reparent_page"
  | "delegate_agent";

const MEMORY_DREAM_PROPOSAL_KIND_CODES: Record<MemoryDreamProposalGuardKind, number> = {
  delete_empty: 0,
  rename_page: 1,
  reparent_page: 2,
  delegate_agent: 3,
};

export type MemoryDreamProposalGuard =
  | "block_unauthorized"
  | "block_privacy_boundary"
  | "block_destructive_precondition"
  | "require_agent_consolidation"
  | "allow_direct_apply";

const MEMORY_DREAM_PROPOSAL_GUARDS: readonly MemoryDreamProposalGuard[] = [
  "block_unauthorized",
  "block_privacy_boundary",
  "block_destructive_precondition",
  "require_agent_consolidation",
  "allow_direct_apply",
];

export function memoryDreamScheduleDecision(i: {
  readonly hasPages: boolean;
  readonly treeChanged: boolean;
  readonly elapsedSinceLastMs: number;
  readonly minIntervalMs: number;
  readonly hasInFlight: boolean;
  readonly manualTrigger: boolean;
  readonly failedAttempts: number;
  readonly maxAttempts: number;
  readonly retryBackoffElapsed: boolean;
}): MemoryDreamScheduleDecision {
  const elapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.elapsedSinceLastMs)));
  const interval = Math.max(0, Math.min(604_800_000, Math.trunc(i.minIntervalMs)));
  const failed = Math.max(0, Math.min(1000, Math.trunc(i.failedAttempts)));
  const maxAttempts = Math.max(1, Math.min(100, Math.trunc(i.maxAttempts)));
  const code = mbt.memory_dream_schedule_decision(
    i.hasPages,
    i.treeChanged,
    i64(elapsed),
    i64(interval),
    i.hasInFlight,
    i.manualTrigger,
    int(failed),
    int(maxAttempts),
    i.retryBackoffElapsed,
  );
  return MEMORY_DREAM_SCHEDULE_DECISIONS[code] ?? "skip_up_to_date";
}

export function memoryDreamProposalGuard(i: {
  readonly proposalKind: MemoryDreamProposalGuardKind;
  readonly targetCanEdit: boolean;
  readonly targetIsGovernance: boolean;
  readonly targetAgentSuggestOnly: boolean;
  readonly targetIsRestricted: boolean;
  readonly dreamScopeIsOpen: boolean;
  readonly targetHasChildren: boolean;
  readonly targetHasRunningPrograms: boolean;
  readonly targetIsTrulyEmpty: boolean;
  readonly parentAccessWidens: boolean;
}): MemoryDreamProposalGuard {
  const code = mbt.memory_dream_proposal_guard(
    MEMORY_DREAM_PROPOSAL_KIND_CODES[i.proposalKind],
    i.targetCanEdit,
    i.targetIsGovernance,
    i.targetAgentSuggestOnly,
    i.targetIsRestricted,
    i.dreamScopeIsOpen,
    i.targetHasChildren,
    i.targetHasRunningPrograms,
    i.targetIsTrulyEmpty,
    i.parentAccessWidens,
  );
  return MEMORY_DREAM_PROPOSAL_GUARDS[code] ?? "block_unauthorized";
}

// --- Memory anti-bloat hard gates ---

export type MemoryNornAutoRetireDecision = "keep" | "defer_human" | "auto_retire";

const MEMORY_NORN_AUTO_RETIRE_DECISIONS: readonly MemoryNornAutoRetireDecision[] = [
  "keep",
  "defer_human",
  "auto_retire",
];

export function memoryNornAutoRetireDecision(i: {
  readonly isPageProgram: boolean;
  readonly stateCompleted: boolean;
  readonly hasStopOrError: boolean;
  readonly sourceMatches: boolean;
  readonly isGovernance: boolean;
  readonly agentSuggestOnly: boolean;
  readonly elapsedMs: number;
  readonly graceMs: number;
}): MemoryNornAutoRetireDecision {
  const elapsed = Math.max(0, Math.min(4_000_000_000_000, Math.trunc(i.elapsedMs)));
  const grace = Math.max(0, Math.min(604_800_000, Math.trunc(i.graceMs)));
  const code = mbt.memory_norn_auto_retire_decision(
    i.isPageProgram,
    i.stateCompleted,
    i.hasStopOrError,
    i.sourceMatches,
    i.isGovernance,
    i.agentSuggestOnly,
    i64(elapsed),
    i64(grace),
  );
  return MEMORY_NORN_AUTO_RETIRE_DECISIONS[code] ?? "keep";
}

export type MemoryPageWriteBudgetDecision = "allow" | "allow_with_warning" | "block_growth";

const MEMORY_PAGE_WRITE_BUDGET_DECISIONS: readonly MemoryPageWriteBudgetDecision[] = [
  "allow",
  "allow_with_warning",
  "block_growth",
];

export function memoryPageWriteBudgetDecision(i: {
  readonly principalIsAgent: boolean;
  readonly pageNetGrew: boolean;
  readonly pageAfterOverHard: boolean;
  readonly pageGrowthSignificant: boolean;
  readonly sectionHardGrowth: boolean;
  readonly softWarn: boolean;
}): MemoryPageWriteBudgetDecision {
  const code = mbt.memory_page_write_budget_decision(
    i.principalIsAgent,
    i.pageNetGrew,
    i.pageAfterOverHard,
    i.pageGrowthSignificant,
    i.sectionHardGrowth,
    i.softWarn,
  );
  return MEMORY_PAGE_WRITE_BUDGET_DECISIONS[code] ?? "allow";
}

// --- Mobile Tab Dock Mutual-Exclusion Algebra ---

export type MobileDockShellKind = "browser" | "ios" | "desktop_or_android";

export type MobileDockLifecyclePhase =
  | "ssr_pre_hydration"
  | "hydrated_loading"
  | "hydrated_tab_root"
  | "hydrated_pushed_screen"
  | "swipe_back_transition"
  | "unauthenticated_gate";

const MOBILE_DOCK_SHELL_CODES: Record<MobileDockShellKind, number> = {
  browser: 0,
  ios: 1,
  desktop_or_android: 2,
};

const MOBILE_DOCK_PHASE_CODES: Record<MobileDockLifecyclePhase, number> = {
  ssr_pre_hydration: 0,
  hydrated_loading: 1,
  hydrated_tab_root: 2,
  hydrated_pushed_screen: 3,
  swipe_back_transition: 4,
  unauthenticated_gate: 5,
};

export interface MobileDockDecision {
  readonly nativeDockVisible: boolean;
  readonly webDockMounted: boolean;
  readonly webTransitionDockMounted: boolean;
  readonly webDockPainted: boolean;
  readonly dualDockConflict: boolean;
}

export function mobileDockResolve(i: {
  readonly shellKind: MobileDockShellKind;
  readonly phase: MobileDockLifecyclePhase;
  readonly companion: boolean;
  readonly signedIn: boolean;
  readonly iosCssHidesWebDock: boolean;
}): MobileDockDecision {
  const raw = mbt.mobile_dock_resolve(
    MOBILE_DOCK_SHELL_CODES[i.shellKind],
    MOBILE_DOCK_PHASE_CODES[i.phase],
    i.companion,
    i.signedIn,
    i.iosCssHidesWebDock,
  ) as {
    native_dock_visible: boolean;
    web_dock_mounted: boolean;
    web_transition_dock_mounted: boolean;
    web_dock_painted: boolean;
    dual_dock_conflict: boolean;
  };
  return {
    nativeDockVisible: raw.native_dock_visible,
    webDockMounted: raw.web_dock_mounted,
    webTransitionDockMounted: raw.web_transition_dock_mounted,
    webDockPainted: raw.web_dock_painted,
    dualDockConflict: raw.dual_dock_conflict,
  };
}

export interface MobileDockTabSwitchPlan {
  readonly startSlideImmediately: boolean;
  readonly asyncMountDuringSlide: boolean;
  readonly waitForRenderBeforeSlide: boolean;
}

export function mobileDockTabSwitchPolicy(i: {
  readonly tabRootShowing: boolean;
  readonly sameSlot: boolean;
  readonly reducedMotion: boolean;
  readonly targetMounted: boolean;
}): MobileDockTabSwitchPlan {
  const raw = mbt.mobile_dock_tab_switch_policy(
    i.tabRootShowing,
    i.sameSlot,
    i.reducedMotion,
    i.targetMounted,
  ) as {
    start_slide_immediately: boolean;
    async_mount_during_slide: boolean;
    wait_for_render_before_slide: boolean;
  };
  return {
    startSlideImmediately: raw.start_slide_immediately,
    asyncMountDuringSlide: raw.async_mount_during_slide,
    waitForRenderBeforeSlide: raw.wait_for_render_before_slide,
  };
}

// --- iOS Thermal & Runtime Energy Budget Policy ---

export interface IosThermalRuntimePlan {
  readonly effectiveClockMs: number;
  readonly allowHttpHistoryPoll: boolean;
  readonly allowComposerHintRotation: boolean;
  readonly streamCoalesceMs: number;
  readonly wsPacketCoalesceMs: number;
  readonly hubPresenceDigestMs: number;
  readonly allowBackgroundPrefetch: boolean;
  readonly allowBackdropBlur: boolean;
  readonly allowDecorativeIdleAnimation: boolean;
}

export function iosThermalRuntimePolicy(i: {
  readonly isIos: boolean;
  readonly wsPushLive: boolean;
  readonly paneActive: boolean;
  readonly requestedClockMs: number;
}): IosThermalRuntimePlan {
  const clampedClock = Math.max(100, Math.min(3_600_000, Math.trunc(i.requestedClockMs)));
  const raw = mbt.ios_thermal_runtime_policy(
    i.isIos,
    i.wsPushLive,
    i.paneActive,
    clampedClock,
  ) as {
    effective_clock_ms: number;
    allow_http_history_poll: boolean;
    allow_composer_hint_rotation: boolean;
    stream_coalesce_ms: number;
    ws_packet_coalesce_ms: number;
    hub_presence_digest_ms: number;
    allow_background_prefetch: boolean;
    allow_backdrop_blur: boolean;
    allow_decorative_idle_animation: boolean;
  };
  return {
    effectiveClockMs: raw.effective_clock_ms,
    allowHttpHistoryPoll: raw.allow_http_history_poll,
    allowComposerHintRotation: raw.allow_composer_hint_rotation,
    streamCoalesceMs: raw.stream_coalesce_ms,
    wsPacketCoalesceMs: raw.ws_packet_coalesce_ms,
    hubPresenceDigestMs: raw.hub_presence_digest_ms,
    allowBackgroundPrefetch: raw.allow_background_prefetch,
    allowBackdropBlur: raw.allow_backdrop_blur,
    allowDecorativeIdleAnimation: raw.allow_decorative_idle_animation,
  };
}

export interface HubMobileFanoutPlan {
  readonly deliverUnfocusedPresence: boolean;
  readonly deliverMessageUpdate: boolean;
  readonly deliverObservableEvent: boolean;
  readonly digestIntervalMs: number;
}

export function iosHubMobileFanoutPolicy(i: {
  readonly isMobile: boolean;
  readonly hasFocusedChannel: boolean;
  readonly sameChannel: boolean;
  readonly isEditOnlyUpdate: boolean;
  readonly isUserAttentionEvent: boolean;
}): HubMobileFanoutPlan {
  const raw = mbt.ios_hub_mobile_fanout_policy(
    i.isMobile,
    i.hasFocusedChannel,
    i.sameChannel,
    i.isEditOnlyUpdate,
    i.isUserAttentionEvent,
  ) as {
    deliver_unfocused_presence: boolean;
    deliver_message_update: boolean;
    deliver_observable_event: boolean;
    digest_interval_ms: number;
  };
  return {
    deliverUnfocusedPresence: raw.deliver_unfocused_presence,
    deliverMessageUpdate: raw.deliver_message_update,
    deliverObservableEvent: raw.deliver_observable_event,
    digestIntervalMs: raw.digest_interval_ms,
  };
}

// --- Unidirectional IFC-DSL Kernel & Pure Reducers ---

export interface IfcDocState {
  readonly authoredBodyHash: bigint;
  readonly pendingOpCount: number;
  readonly activeTicketId: bigint;
  readonly committedBodyHash: bigint;
  readonly committedVersion: bigint;
  readonly settledOpCount: number;
  readonly previewBodyHash: bigint;
  readonly warmupVersion: bigint;
  readonly ackedHintSeq: bigint;
  readonly runtimeChipTag: number;
  readonly lowBranchFlag: boolean;
  readonly imeCandidateHash: bigint;
}

export interface IfcStepOutcome {
  readonly next: IfcDocState;
  readonly writePlanKind: "no_write" | "atomic_commit_plan";
  readonly planBodyHash: bigint;
  readonly planVersion: bigint;
  readonly planSettledCount: number;
}

function toMbtIfcState(s: IfcDocState) {
  return {
    authored_body_hash: bi64(s.authoredBodyHash),
    pending_op_count: nat(s.pendingOpCount),
    active_ticket_id: bi64(s.activeTicketId),
    committed_body_hash: bi64(s.committedBodyHash),
    committed_version: bi64(s.committedVersion),
    settled_op_count: nat(s.settledOpCount),
    preview_body_hash: bi64(s.previewBodyHash),
    warmup_version: bi64(s.warmupVersion),
    acked_hint_seq: bi64(s.ackedHintSeq),
    runtime_chip_tag: int(s.runtimeChipTag),
    low_branch_flag: s.lowBranchFlag,
    ime_candidate_hash: bi64(s.imeCandidateHash),
  };
}

function fromMbtIfcOutcome(raw: {
  next: {
    authored_body_hash: bigint;
    pending_op_count: number;
    active_ticket_id: bigint;
    committed_body_hash: bigint;
    committed_version: bigint;
    settled_op_count: number;
    preview_body_hash: bigint;
    warmup_version: bigint;
    acked_hint_seq: bigint;
    runtime_chip_tag: number;
    low_branch_flag: boolean;
    ime_candidate_hash: bigint;
  };
  write_plan_kind: number;
  plan_body_hash: bigint;
  plan_version: bigint;
  plan_settled_count: number;
}): IfcStepOutcome {
  return {
    next: {
      authoredBodyHash: raw.next.authored_body_hash,
      pendingOpCount: raw.next.pending_op_count,
      activeTicketId: raw.next.active_ticket_id,
      committedBodyHash: raw.next.committed_body_hash,
      committedVersion: raw.next.committed_version,
      settledOpCount: raw.next.settled_op_count,
      previewBodyHash: raw.next.preview_body_hash,
      warmupVersion: raw.next.warmup_version,
      ackedHintSeq: raw.next.acked_hint_seq,
      runtimeChipTag: raw.next.runtime_chip_tag,
      lowBranchFlag: raw.next.low_branch_flag,
      imeCandidateHash: raw.next.ime_candidate_hash,
    },
    writePlanKind: raw.write_plan_kind === 1 ? "atomic_commit_plan" : "no_write",
    planBodyHash: raw.plan_body_hash,
    planVersion: raw.plan_version,
    planSettledCount: raw.plan_settled_count,
  };
}

export const ifcDslApplyAuthoredOp = (
  state: IfcDocState,
  opBodyHash: bigint,
  opCommitNow: boolean,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    mbt.ifc_dsl_apply_authored_op(toMbtIfcState(state), bi64(opBodyHash), opCommitNow) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslApplyVerifiedCheckpoint = (
  state: IfcDocState,
  checkpointBodyHash: bigint,
  checkpointVersion: bigint,
  checkpointSettledCount: number,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    mbt.ifc_dsl_apply_verified_checkpoint(
      toMbtIfcState(state),
      bi64(checkpointBodyHash),
      bi64(checkpointVersion),
      nat(checkpointSettledCount),
    ) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslIngestHistoryWarmup = (
  state: IfcDocState,
  pageBodyHash: bigint,
  pageVersion: bigint,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    mbt.ifc_dsl_ingest_history_warmup(toMbtIfcState(state), bi64(pageBodyHash), bi64(pageVersion)) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslIngestPersistenceAck = (
  state: IfcDocState,
  ackSeq: bigint,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    mbt.ifc_dsl_ingest_persistence_ack(toMbtIfcState(state), bi64(ackSeq)) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslIngestRuntimeProjection = (
  state: IfcDocState,
  chipTag: number,
  branchFlag: boolean,
  candidateHash: bigint,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    mbt.ifc_dsl_ingest_runtime_projection(
      toMbtIfcState(state),
      int(chipTag),
      branchFlag,
      bi64(candidateHash),
    ) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export type IfcOpDisposition =
  | "unsettled"
  | "applied"
  | "rebased_and_applied"
  | "discarded_by_user"
  | "rejected_needs_rebase";

const OP_DISPOSITION_TO_CODE: Record<IfcOpDisposition, number> = {
  unsettled: 0,
  applied: 1,
  rebased_and_applied: 2,
  discarded_by_user: 3,
  rejected_needs_rebase: 4,
};

export const ifcOpFifoCanCommit = (
  hasPrev: boolean,
  prevDisposition: IfcOpDisposition,
): boolean => mbt.ifc_op_fifo_can_commit(hasPrev, OP_DISPOSITION_TO_CODE[prevDisposition]);

const OP_REPLAY_ACTIONS = ["idempotent_ack_skip", "drop_discarded", "keep_pending"] as const;

export const ifcOpLedgerReplayDecision = (i: {
  readonly opDisposition: IfcOpDisposition;
  readonly higherSeqSettled: boolean;
  readonly undoOccurredLater: boolean;
}): (typeof OP_REPLAY_ACTIONS)[number] =>
  OP_REPLAY_ACTIONS[
    mbt.ifc_op_ledger_replay_decision(
      OP_DISPOSITION_TO_CODE[i.opDisposition],
      i.higherSeqSettled,
      i.undoOccurredLater,
    )
  ] ?? "keep_pending";

export const ifcRebaseInsertPos = (
  localPos: number,
  remotePos: number,
  remoteLen: number,
): number => mbt.ifc_rebase_insert_pos(nat(localPos), nat(remotePos), nat(remoteLen));

const ANCHOR_DECISIONS = ["apply_at_anchor", "wait_causal_gap", "orphaned_pending"] as const;

export const ifcResolveAnchorDecision = (i: {
  readonly predecessorDiscarded: boolean;
  readonly anchorItemLive: boolean;
  readonly hasCausalDiff: boolean;
  readonly contextUniqueAndMatched: boolean;
  readonly targetSpanOverlapped: boolean;
}): (typeof ANCHOR_DECISIONS)[number] =>
  ANCHOR_DECISIONS[
    mbt.ifc_resolve_anchor_decision(
      i.predecessorDiscarded,
      i.anchorItemLive,
      i.hasCausalDiff,
      i.contextUniqueAndMatched,
      i.targetSpanOverlapped,
    )
  ] ?? "orphaned_pending";

const LIVE_ANCHOR_REBASE_MODES = ["insert_at_mapped_caret", "replace_intact_selection"] as const;

export const ifcLiveAnchorRebaseMode = (i: {
  readonly isSelection: boolean;
  readonly anchorIntact: boolean;
  readonly textUnchanged: boolean;
}): (typeof LIVE_ANCHOR_REBASE_MODES)[number] =>
  LIVE_ANCHOR_REBASE_MODES[
    mbt.ifc_live_anchor_rebase_mode(
      i.isSelection,
      i.anchorIntact,
      i.textUnchanged,
    )
  ] ?? "insert_at_mapped_caret";

export const ifcNativeDeleteStart = (i: {
  readonly before: number;
  readonly after: number;
  readonly start: number;
  readonly end: number;
  readonly backward: boolean;
}): number => mbt.ifc_native_delete_start(int(i.before), int(i.after), int(i.start), int(i.end), i.backward);

const LIVE_TOKEN_PIN_VERDICTS = [
  "allow_pinned_replace",
  "reject_deleted_item",
  "reject_collapsed_or_invalid_span",
  "reject_item_identity_mismatch",
  "reject_trigger_text_mismatch",
] as const;

export const ifcValidateLiveTokenPin = (i: {
  readonly itemDeleted: boolean;
  readonly startPos: number;
  readonly endPos: number;
  readonly firstItemMatches: boolean;
  readonly triggerTextMatches: boolean;
}): (typeof LIVE_TOKEN_PIN_VERDICTS)[number] =>
  LIVE_TOKEN_PIN_VERDICTS[
    mbt.ifc_validate_live_token_pin(
      i.itemDeleted,
      nat(i.startPos),
      nat(i.endPos),
      i.firstItemMatches,
      i.triggerTextMatches,
    )
  ] ?? "reject_deleted_item";

export type IfcImePhase = "idle" | "composing" | "uncertain_candidate";
export type IfcImeEventKind =
  | "composition_start"
  | "composition_update"
  | "composition_end"
  | "composition_cancel"
  | "independent_trusted_confirm"
  | "blur";

const IME_PHASE_TO_CODE: Record<IfcImePhase, number> = {
  idle: 0,
  composing: 1,
  uncertain_candidate: 2,
};
const IME_CODE_TO_PHASE: readonly IfcImePhase[] = ["idle", "composing", "uncertain_candidate"];
const IME_EVENT_TO_CODE: Record<IfcImeEventKind, number> = {
  composition_start: 0,
  composition_update: 1,
  composition_end: 2,
  composition_cancel: 3,
  independent_trusted_confirm: 4,
  blur: 5,
};

export interface IfcImeState {
  readonly phase: IfcImePhase;
  readonly sessionId: number;
  readonly sessionCommitted: boolean;
  readonly hasCandidate: boolean;
}

export interface IfcImeReduceResult {
  readonly next: IfcImeState;
  readonly emitWrite: boolean;
}

export function ifcImeReduce(
  prev: IfcImeState,
  event: {
    readonly kind: IfcImeEventKind;
    readonly isTrusted: boolean;
    readonly isComposing: boolean;
    readonly hasData: boolean;
    readonly hasUserFocusGesture: boolean;
  },
): IfcImeReduceResult {
  const raw = mbt.ifc_ime_reduce(
    IME_PHASE_TO_CODE[prev.phase],
    nat(prev.sessionId),
    prev.sessionCommitted,
    prev.hasCandidate,
    IME_EVENT_TO_CODE[event.kind],
    event.isTrusted,
    event.isComposing,
    event.hasData,
    event.hasUserFocusGesture,
  ) as {
    next_phase: number;
    next_session_id: number;
    next_session_committed: boolean;
    next_has_candidate: boolean;
    emit_write: boolean;
  };
  return {
    next: {
      phase: IME_CODE_TO_PHASE[raw.next_phase] ?? "idle",
      sessionId: raw.next_session_id,
      sessionCommitted: raw.next_session_committed,
      hasCandidate: raw.next_has_candidate,
    },
    emitWrite: raw.emit_write,
  };
}

export const ifcHistoryRowMergeDecision = (i: {
  readonly heldRecalled: boolean;
  readonly incomingRecalled: boolean;
  readonly heldVersion: number;
  readonly incomingVersion: number;
  readonly heldEditedAt: number;
  readonly incomingEditedAt: number;
}): "keep_held" | "take_incoming" =>
  mbt.ifc_history_row_merge_decision(
    i.heldRecalled,
    i.incomingRecalled,
    i64(Math.max(0, i.heldVersion)),
    i64(Math.max(0, i.incomingVersion)),
    i64(Math.max(0, i.heldEditedAt)),
    i64(Math.max(0, i.incomingEditedAt)),
  ) === 1
    ? "take_incoming"
    : "keep_held";

export const ifcStreamPersistedMergeDecision = (i: {
  readonly hasLocal: boolean;
  readonly localEntity: number;
  readonly localLive: number;
  readonly hasExplicitEntity: boolean;
  readonly incomingEntity: number;
  readonly isTombstone: boolean;
}): "ignore_stale" | "apply_persisted" =>
  mbt.ifc_stream_persisted_merge_decision(
    i.hasLocal,
    i64(Math.max(0, i.localEntity)),
    i64(Math.max(0, i.localLive)),
    i.hasExplicitEntity,
    i64(Math.max(0, i.incomingEntity)),
    i.isTombstone,
  ) === 1
    ? "apply_persisted"
    : "ignore_stale";

// --- Desktop auto-updater lifecycle algebra ---

const DESKTOP_UPDATER_INIT_PHASES = ["uninit", "initializing", "ready", "disabled"] as const;
const DESKTOP_UPDATER_INIT_PHASE_CODES: Record<(typeof DESKTOP_UPDATER_INIT_PHASES)[number], number> = {
  uninit: 0,
  initializing: 1,
  ready: 2,
  disabled: 3,
};
const DESKTOP_UPDATER_INIT_EVENT_CODES = {
  begin_init: 0,
  init_succeeded: 1,
  init_failed: 2,
  init_aborted_quitting: 3,
} as const;
const DESKTOP_UPDATER_STATUSES = [
  "idle",
  "checking",
  "available",
  "downloading",
  "downloaded",
  "installing",
  "not-available",
  "error",
  "disabled",
] as const;
const DESKTOP_UPDATER_STATUS_CODES: Record<(typeof DESKTOP_UPDATER_STATUSES)[number], number> = {
  idle: 0,
  checking: 1,
  available: 2,
  downloading: 3,
  downloaded: 4,
  installing: 5,
  "not-available": 6,
  error: 7,
  disabled: 8,
};
const DESKTOP_UPDATER_CHECK_DECISIONS = [
  "proceed",
  "disabled",
  "already_downloaded",
  "already_downloading",
  "already_available",
  "already_checking",
] as const;
const DESKTOP_UPDATER_EVENT_CODES = {
  update_available: 0,
  update_not_available: 1,
  update_downloaded: 2,
  update_error: 3,
  install_requested: 4,
} as const;

export function desktopUpdaterInitStep(i: {
  readonly initPhase: (typeof DESKTOP_UPDATER_INIT_PHASES)[number];
  readonly event: keyof typeof DESKTOP_UPDATER_INIT_EVENT_CODES;
  readonly checksEnabled: boolean;
  readonly isQuitting: boolean;
  readonly currentStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
}): {
  readonly nextInitPhase: (typeof DESKTOP_UPDATER_INIT_PHASES)[number];
  readonly shouldRunSetup: boolean;
  readonly waitInFlight: boolean;
  readonly nextStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
  readonly statusChanged: boolean;
} {
  const raw = mbt.desktop_updater_init_step(
    DESKTOP_UPDATER_INIT_PHASE_CODES[i.initPhase],
    DESKTOP_UPDATER_INIT_EVENT_CODES[i.event],
    i.checksEnabled,
    i.isQuitting,
    DESKTOP_UPDATER_STATUS_CODES[i.currentStatus],
  ) as {
    next_init_phase: number;
    should_run_setup: boolean;
    wait_in_flight: boolean;
    next_status: number;
    status_changed: boolean;
  };
  return {
    nextInitPhase: DESKTOP_UPDATER_INIT_PHASES[raw.next_init_phase] ?? "uninit",
    shouldRunSetup: raw.should_run_setup,
    waitInFlight: raw.wait_in_flight,
    nextStatus: DESKTOP_UPDATER_STATUSES[raw.next_status] ?? i.currentStatus,
    statusChanged: raw.status_changed,
  };
}

export function desktopUpdaterCheckAdmission(i: {
  readonly checksEnabled: boolean;
  readonly currentStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
  readonly checkingInFlight: boolean;
  readonly manualCheck: boolean;
}): {
  readonly decision: (typeof DESKTOP_UPDATER_CHECK_DECISIONS)[number];
  readonly showManualNotice: boolean;
  readonly nextChecking: boolean;
} {
  const raw = mbt.desktop_updater_check_admission(
    i.checksEnabled,
    DESKTOP_UPDATER_STATUS_CODES[i.currentStatus],
    i.checkingInFlight,
    i.manualCheck,
  ) as {
    decision: number;
    show_manual_notice: boolean;
    next_checking: boolean;
  };
  return {
    decision: DESKTOP_UPDATER_CHECK_DECISIONS[raw.decision] ?? "disabled",
    showManualNotice: raw.show_manual_notice,
    nextChecking: raw.next_checking,
  };
}

export function desktopUpdaterEventStep(i: {
  readonly event: keyof typeof DESKTOP_UPDATER_EVENT_CODES;
  readonly manualCheck: boolean;
  readonly manualDownload: boolean;
  readonly currentStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
}): {
  readonly nextStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
  readonly nextManualCheck: boolean;
  readonly nextManualDownload: boolean;
  readonly showRecoveryDialog: boolean;
  readonly notifyUser: boolean;
} {
  const raw = mbt.desktop_updater_event_step(
    DESKTOP_UPDATER_EVENT_CODES[i.event],
    i.manualCheck,
    i.manualDownload,
    DESKTOP_UPDATER_STATUS_CODES[i.currentStatus],
  ) as {
    next_status: number;
    next_manual_check: boolean;
    next_manual_download: boolean;
    show_recovery_dialog: boolean;
    notify_user: boolean;
  };
  return {
    nextStatus: DESKTOP_UPDATER_STATUSES[raw.next_status] ?? i.currentStatus,
    nextManualCheck: raw.next_manual_check,
    nextManualDownload: raw.next_manual_download,
    showRecoveryDialog: raw.show_recovery_dialog,
    notifyUser: raw.notify_user,
  };
}

// --- Spatial-Region Final-State Rendering & Frame-0 Anchor Conservation ---

export interface TopSpacerAnchorPlan {
  readonly topSpacerAfterPx: number;
  readonly scrollTopAfterPx: number;
  readonly anchorViewportYBeforePx: number;
  readonly anchorViewportYAfterPx: number;
  readonly spacerRetained: boolean;
}

/** @testonly */
export function timelineTopSpacerAnchorStep(i: {
  readonly viewportHeightPx: number;
  readonly contentHeightBeforePx: number;
  readonly topSpacerBeforePx: number;
  readonly scrollTopBeforePx: number;
  readonly anchorDocTopBeforePx: number;
  readonly prependedHeightPx: number;
  readonly hasOlderAfter: boolean;
  readonly alreadyRevealed: boolean;
  readonly userDrivingScroll: boolean;
}): TopSpacerAnchorPlan {
  const viewportX10 = Math.max(10, Math.round(i.viewportHeightPx * 10));
  const contentBeforeX10 = Math.max(0, Math.round(i.contentHeightBeforePx * 10));
  const topSpacerBeforeX10 = Math.max(0, Math.round(i.topSpacerBeforePx * 10));
  const scrollTopBeforeX10 = Math.max(0, Math.round(i.scrollTopBeforePx * 10));
  const anchorDocTopBeforeX10 = Math.max(0, Math.round(i.anchorDocTopBeforePx * 10));
  const prependedX10 = Math.max(0, Math.round(i.prependedHeightPx * 10));
  const raw = mbt.timeline_top_spacer_anchor_step_x10(
    viewportX10,
    contentBeforeX10,
    topSpacerBeforeX10,
    scrollTopBeforeX10,
    anchorDocTopBeforeX10,
    prependedX10,
    i.hasOlderAfter,
    i.alreadyRevealed,
    i.userDrivingScroll,
  ) as {
    top_spacer_after_x10: number;
    scroll_top_after_x10: number;
    anchor_viewport_y_before_x10: number;
    anchor_viewport_y_after_x10: number;
    spacer_retained: boolean;
  };
  return {
    topSpacerAfterPx: raw.top_spacer_after_x10 / 10,
    scrollTopAfterPx: raw.scroll_top_after_x10 / 10,
    anchorViewportYBeforePx: raw.anchor_viewport_y_before_x10 / 10,
    anchorViewportYAfterPx: raw.anchor_viewport_y_after_x10 / 10,
    spacerRetained: raw.spacer_retained,
  };
}

export type BlockRevealAction = "hold_for_deps" | "reveal_final" | "reveal_failed" | "keep_frozen";

const BLOCK_REVEAL_ACTIONS: readonly BlockRevealAction[] = [
  "hold_for_deps",
  "reveal_final",
  "reveal_failed",
  "keep_frozen",
];

export interface BlockRevealDecision {
  readonly action: BlockRevealAction;
  readonly allowLayoutMutation: boolean;
  readonly isRealBlockWrite: boolean;
  readonly nextRevealed: boolean;
}

export function channelBlockRevealPolicy(i: {
  readonly alreadyRevealed: boolean;
  readonly layoutDepsReady: boolean;
  readonly depFailedOrTimedOut: boolean;
  readonly isCollapsedDetail: boolean;
  readonly revealedBlockVersion: number;
  readonly incomingBlockVersion: number;
  readonly revealedStreamProgress: number;
  readonly incomingStreamProgress: number;
  readonly isManualRetry: boolean;
}): BlockRevealDecision {
  const raw = mbt.channel_block_reveal_policy(
    i.alreadyRevealed,
    i.layoutDepsReady,
    i.depFailedOrTimedOut,
    i.isCollapsedDetail,
    Math.max(0, Math.trunc(i.revealedBlockVersion)),
    Math.max(0, Math.trunc(i.incomingBlockVersion)),
    Math.max(0, Math.trunc(i.revealedStreamProgress)),
    Math.max(0, Math.trunc(i.incomingStreamProgress)),
    i.isManualRetry,
  ) as {
    action: number;
    allow_layout_mutation: boolean;
    is_real_block_write: boolean;
    next_revealed: boolean;
  };
  return {
    action: BLOCK_REVEAL_ACTIONS[raw.action] ?? "keep_frozen",
    allowLayoutMutation: raw.allow_layout_mutation,
    isRealBlockWrite: raw.is_real_block_write,
    nextRevealed: raw.next_revealed,
  };
}

export type ColdStartListPaintSource =
  | "live"
  | "held"
  | "cached"
  | "empty_confirmed"
  | "loading_wait"
  | "skeleton";

export type ColdStartListRenderMode =
  | "none"
  | "direct_rows"
  | "direct_first_screen"
  | "virtual_list";

const COLD_START_LIST_SOURCES: readonly ColdStartListPaintSource[] = [
  "live",
  "held",
  "cached",
  "empty_confirmed",
  "loading_wait",
  "skeleton",
];

const COLD_START_LIST_RENDER_MODES: readonly ColdStartListRenderMode[] = [
  "none",
  "direct_rows",
  "direct_first_screen",
  "virtual_list",
];

export interface ColdStartListPaintDecision {
  readonly source: ColdStartListPaintSource;
  readonly renderMode: ColdStartListRenderMode;
  readonly showSkeleton: boolean;
  readonly confirmed: boolean;
}

export function coldStartListPaintPolicy(i: {
  readonly liveLoaded: boolean;
  readonly liveCount: number;
  readonly hasHeldRows: boolean;
  readonly heldCount: number;
  readonly cachedCount: number;
  readonly loadingOrAuthPending: boolean;
  readonly skeletonDelayElapsed: boolean;
  readonly virtualScrollRootReady: boolean;
  readonly directRowLimit: number;
}): ColdStartListPaintDecision {
  const raw = mbt.cold_start_list_paint_policy(
    i.liveLoaded,
    Math.max(0, Math.trunc(i.liveCount)),
    i.hasHeldRows,
    Math.max(0, Math.trunc(i.heldCount)),
    Math.max(0, Math.trunc(i.cachedCount)),
    i.loadingOrAuthPending,
    i.skeletonDelayElapsed,
    i.virtualScrollRootReady,
    Math.max(1, Math.trunc(i.directRowLimit)),
  ) as {
    source: number;
    render_mode: number;
    show_skeleton: boolean;
    confirmed: boolean;
  };
  return {
    source: COLD_START_LIST_SOURCES[raw.source] ?? "loading_wait",
    renderMode: COLD_START_LIST_RENDER_MODES[raw.render_mode] ?? "none",
    showSkeleton: raw.show_skeleton,
    confirmed: raw.confirmed,
  };
}

export interface ColdStartOpenBundleAdmission {
  readonly admitChannelMetadata: boolean;
  readonly admitWindowSidecars: boolean;
  readonly admitImmutableRevisions: boolean;
  readonly admitPageDocuments: boolean;
}

export function coldStartOpenBundleAdmission(i: {
  readonly ownerMatch: boolean; readonly channelMatch: boolean; readonly spaceMatch: boolean;
  readonly entryRevision: number; readonly bundleRevision: number; readonly catalogRevision: number;
  readonly entryTailSeq: number; readonly bundleTailSeq: number; readonly catalogHeadSeq: number;
}): ColdStartOpenBundleAdmission {
  const raw = mbt.cold_start_open_bundle_admission(
    i.ownerMatch, i.channelMatch, i.spaceMatch,
    Math.max(0, Math.trunc(i.entryRevision)), Math.max(0, Math.trunc(i.bundleRevision)),
    Math.max(0, Math.trunc(i.catalogRevision)), Math.max(0, Math.trunc(i.entryTailSeq)),
    Math.max(0, Math.trunc(i.bundleTailSeq)), Math.max(0, Math.trunc(i.catalogHeadSeq)),
  ) as { admit_channel_metadata: boolean; admit_window_sidecars: boolean; admit_immutable_revisions: boolean; admit_page_documents: boolean };
  return {
    admitChannelMetadata: raw.admit_channel_metadata, admitWindowSidecars: raw.admit_window_sidecars,
    admitImmutableRevisions: raw.admit_immutable_revisions, admitPageDocuments: raw.admit_page_documents,
  };
}

/** Independent history watermarks. An append need not change the revision. */
export type ChannelFrameVersion = Readonly<{
  headSequence: number | null;
  contentRevision: number | null;
}>;

/** One visible dependency. Compare revisions within the owning domain:
 * edits against the snapshot they describe, references against their Page.
 * Covered also requires the correct scope and every requested ID. An
 * authoritative empty answer is covered, a missing answer is not. */
export type ChannelFrameDependency = Readonly<{
  requiredRevision: number | null;
  revision: number | null;
  covered: boolean;
}>;

export type ChannelFrameInput = Readonly<{
  required: ChannelFrameVersion;
  history: ChannelFrameVersion | null;
  dependencies: readonly ChannelFrameDependency[];
  /** Includes the visit identity, even when revisiting the same channel. */
  sameOpening: boolean;
  /** The measured window covers the viewport or hit its bounded fill limit. */
  viewportReady: boolean;
  layoutPending: boolean;
  /** Scoped to the current visit. Subsequent live changes use normal updates. */
  alreadyRevealed: boolean;
}>;

const frameActions = ["wait", "refresh", "publish", "keep"] as const;
export type ChannelFrameDecision = (typeof frameActions)[number];

// A null requirement means no lower bound is known. Never coerce malformed
// values into that case, or truncate sequence numbers to 32 bits.
function channelFrameVersionValue(value: number | null): MoonBit.Int64 {
  if (value === null) return -1n as MoonBit.Int64;
  return (Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : -2n) as MoonBit.Int64;
}

/** Only "publish" permits the first visible frame. "refresh" rejects stale
 * evidence, "wait" defers to pending work, and "keep" leaves a revealed visit
 * alone. Data fetching, cancellation and rendering stay with the caller. */
export function decideChannelFrame(input: ChannelFrameInput): ChannelFrameDecision {
  let evidence = 0;
  for (const dependency of input.dependencies) {
    evidence = mbt.channel_frame_dependency_step(
      evidence, dependency.covered, channelFrameVersionValue(dependency.requiredRevision), channelFrameVersionValue(dependency.revision),
    );
  }
  const { history, required } = input;
  const decision = mbt.decide_channel_frame(
    channelFrameVersionValue(required.headSequence), channelFrameVersionValue(required.contentRevision),
    history !== null,
    channelFrameVersionValue(history === null ? null : history.headSequence),
    channelFrameVersionValue(history === null ? null : history.contentRevision),
    evidence, input.sameOpening, input.viewportReady, input.layoutPending, input.alreadyRevealed,
  );
  return frameActions[decision] ?? "wait";
}
