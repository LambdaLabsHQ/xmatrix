import * as mbt from "#mbt";
import type * as MoonBit from "../generated/moonbit.d.ts";

const i64 = (v: number): MoonBit.Int64 => BigInt(Math.trunc(v)) as MoonBit.Int64;
const bi64 = (v: bigint): MoonBit.Int64 => v as MoonBit.Int64;
const num = (v: bigint): number => Number(v);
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

export function attentionDecideFocus(i: {
  readonly hasPrev: boolean;
  readonly sameContainer: boolean;
  readonly sameBlock: boolean;
  readonly prevVerb: string;
  readonly prevSince: number;
  readonly nextVerb: string;
  readonly softRead: boolean;
  readonly hasResolvedBlock: boolean;
  readonly explicitSince?: number;
  readonly at: number;
}): { readonly action: (typeof FOCUS_ACTIONS)[number]; readonly since: number; readonly keepWaitingOn: boolean } {
  const raw = mbt.attention_decide_focus(
    i.hasPrev, i.sameContainer, i.sameBlock, attentionVerbCode(i.prevVerb), i64(i.prevSince),
    attentionVerbCode(i.nextVerb), i.softRead, i.hasResolvedBlock,
    i.explicitSince !== undefined, i64(i.explicitSince ?? 0), i64(i.at),
  ) as { action: number; since: bigint; keep_waiting_on: boolean };
  return { action: FOCUS_ACTIONS[raw.action] ?? "clear", since: num(raw.since), keepWaitingOn: raw.keep_waiting_on };
}

export const attentionDecideRest = (i: {
  readonly hasPrev: boolean;
  readonly hasInputContainer: boolean;
  readonly sameContainer: boolean;
  readonly hasResolvedActor: boolean;
  readonly hasResolvedContainer: boolean;
  readonly hasResolvedBlock: boolean;
}): (typeof REST_ACTIONS)[number] =>
  REST_ACTIONS[mbt.attention_decide_rest(
    i.hasPrev, i.hasInputContainer, i.sameContainer, i.hasResolvedActor, i.hasResolvedContainer, i.hasResolvedBlock,
  )] ?? "clear";

export const attentionLeaveKeepsPrev = (hasPrev: boolean, hasTargetContainer: boolean, sameContainer: boolean): boolean =>
  mbt.attention_leave_keeps_prev(hasPrev, hasTargetContainer, sameContainer);

export const attentionClassifyLocusDiff = (hasPrev: boolean, hasNext: boolean, sameContainer: boolean): (typeof DIFF_ACTIONS)[number] =>
  DIFF_ACTIONS[mbt.attention_classify_locus_diff(hasPrev, hasNext, sameContainer)] ?? "noop";

export const attentionShouldKeepChannelPresence = (verb: string, isAgent: boolean, hasBlock: boolean): boolean =>
  mbt.attention_should_keep_channel_presence(attentionVerbCode(verb), isAgent, hasBlock);

export const attentionIsPresenceAlive = (isUser: boolean, now: number, since: number, ttlMs: number): boolean =>
  mbt.attention_is_presence_alive(isUser, i64(now), i64(since), i64(ttlMs));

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

export const cursorIsOffscreenNotable = (verb: string, isUser: boolean): boolean =>
  mbt.cursor_is_offscreen_notable(attentionVerbCode(verb), isUser);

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

// --- 12. Timeline scroll anchor bounded layout correction ---

export const scrollBoundedLayoutCorrection = (docTopDelta: number, relativeDrift: number): number =>
  mbt.scroll_bounded_layout_correction_x10(Math.round(docTopDelta * 10), Math.round(relativeDrift * 10)) / 10;
