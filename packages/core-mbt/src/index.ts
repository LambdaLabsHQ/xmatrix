import * as mbt from "#mbt";
import type * as MoonBit from "../generated/moonbit.d.ts";

function toI64(value: number): MoonBit.Int64 {
  return BigInt(Math.trunc(value)) as MoonBit.Int64;
}

function asI64(value: bigint): MoonBit.Int64 {
  return value as MoonBit.Int64;
}

function fromI64(value: bigint): number {
  return Number(value);
}

// --- 1. Single-instance Agent attention algebra (Z3-proved) ---

export type AttentionVerbCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function attentionVerbCode(verb: string): AttentionVerbCode {
  switch (verb) {
    case "idle":
      return 0;
    case "reading":
      return 1;
    case "thinking":
      return 2;
    case "tool":
      return 3;
    case "writing":
      return 4;
    case "editing":
      return 5;
    case "waiting":
      return 6;
    default:
      return 7;
  }
}

export interface AttentionFocusDecision {
  readonly action: "clear" | "keep_prev" | "emit_idle" | "emit_active";
  readonly since: number;
  readonly keepWaitingOn: boolean;
}

export function attentionDecideFocus(input: {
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
}): AttentionFocusDecision {
  const raw = mbt.attention_decide_focus(
    input.hasPrev,
    input.sameContainer,
    input.sameBlock,
    attentionVerbCode(input.prevVerb),
    toI64(input.prevSince),
    attentionVerbCode(input.nextVerb),
    input.softRead,
    input.hasResolvedBlock,
    input.explicitSince !== undefined,
    toI64(input.explicitSince ?? 0),
    toI64(input.at),
  ) as { action: number; since: bigint; keep_waiting_on: boolean };
  const action =
    raw.action === 1
      ? "keep_prev"
      : raw.action === 2
        ? "emit_idle"
        : raw.action === 3
          ? "emit_active"
          : "clear";
  return {
    action,
    since: fromI64(raw.since),
    keepWaitingOn: raw.keep_waiting_on,
  };
}

export function attentionDecideRest(input: {
  readonly hasPrev: boolean;
  readonly hasInputContainer: boolean;
  readonly sameContainer: boolean;
  readonly hasResolvedActor: boolean;
  readonly hasResolvedContainer: boolean;
  readonly hasResolvedBlock: boolean;
}): "clear" | "keep_prev" | "emit_resting" {
  const code = mbt.attention_decide_rest(
    input.hasPrev,
    input.hasInputContainer,
    input.sameContainer,
    input.hasResolvedActor,
    input.hasResolvedContainer,
    input.hasResolvedBlock,
  );
  return code === 1 ? "keep_prev" : code === 2 ? "emit_resting" : "clear";
}

export function attentionLeaveKeepsPrev(
  hasPrev: boolean,
  hasTargetContainer: boolean,
  sameContainer: boolean,
): boolean {
  return mbt.attention_leave_keeps_prev(hasPrev, hasTargetContainer, sameContainer);
}

export function attentionClassifyLocusDiff(
  hasPrev: boolean,
  hasNext: boolean,
  sameContainer: boolean,
): "noop" | "evict_prev" | "evict_and_focus" | "focus_next" {
  const code = mbt.attention_classify_locus_diff(hasPrev, hasNext, sameContainer);
  if (code === 1) return "evict_prev";
  if (code === 2) return "evict_and_focus";
  if (code === 3) return "focus_next";
  return "noop";
}

export function attentionShouldKeepChannelPresence(
  verb: string,
  isAgent: boolean,
  hasBlock: boolean,
): boolean {
  return mbt.attention_should_keep_channel_presence(attentionVerbCode(verb), isAgent, hasBlock);
}

export function attentionIsPresenceAlive(
  isUser: boolean,
  now: number,
  since: number,
  ttlMs: number,
): boolean {
  return mbt.attention_is_presence_alive(isUser, toI64(now), toI64(since), toI64(ttlMs));
}

// --- 2. Quota cache invalidation & handoff precheck algebra (Z3-proved I1-I7) ---

export interface QuotaHandoffDecision {
  readonly keepSource: boolean;
  readonly refusalCode:
    | "none"
    | "handoff_kept_quota_exhausted"
    | "handoff_kept_placement_quota_exhausted"
    | "handoff_kept_placement"
    | "handoff_kept_unavailable";
  readonly verifyQuota: boolean;
}

const REFUSAL_CODES: readonly QuotaHandoffDecision["refusalCode"][] = [
  "none",
  "handoff_kept_quota_exhausted",
  "handoff_kept_placement_quota_exhausted",
  "handoff_kept_placement",
  "handoff_kept_unavailable",
];

export function quotaClassifyHandoffPrecheck(input: {
  readonly isUsageLimit: boolean;
  readonly isQuotaExhausted: boolean;
  readonly hasExplicitPlacement: boolean;
}): QuotaHandoffDecision {
  const raw = mbt.quota_classify_handoff_precheck(
    input.isUsageLimit,
    input.isQuotaExhausted,
    input.hasExplicitPlacement,
  ) as { keep_source: boolean; refusal_code: number; verify_quota: boolean };
  return {
    keepSource: raw.keep_source,
    refusalCode: REFUSAL_CODES[raw.refusal_code] ?? "handoff_kept_unavailable",
    verifyQuota: raw.verify_quota,
  };
}

function loginStateCode(login: string | undefined): number {
  if (login === "signed_in") return 1;
  if (login === "signed_out") return 2;
  return 0;
}

export function quotaDetectHarnessAccountDelta(input: {
  readonly prevAccount: string | undefined;
  readonly nextAccount: string | undefined;
  readonly prevLogin: string | undefined;
  readonly nextLogin: string | undefined;
  readonly nextInstalled: boolean;
  readonly nextQuotaPermitted: boolean;
}): { readonly changed: boolean; readonly shouldProbe: boolean } {
  const prevHas = Boolean(input.prevAccount);
  const nextHas = Boolean(input.nextAccount);
  const raw = mbt.quota_detect_harness_account_delta(
    prevHas,
    nextHas,
    prevHas && nextHas && input.prevAccount !== input.nextAccount,
    loginStateCode(input.prevLogin),
    loginStateCode(input.nextLogin),
    input.nextInstalled,
    input.nextQuotaPermitted,
  ) as { changed: boolean; should_probe: boolean };
  return { changed: raw.changed, shouldProbe: raw.should_probe };
}

// --- 3. Connection-scoped tail contiguity algebra (Z3-proved) ---

export function tailNextDropEpoch(epoch: bigint): bigint {
  return mbt.tail_next_drop_epoch(asI64(epoch));
}

export function tailBeginReadMark(live: boolean, currentEpoch: bigint): bigint {
  return mbt.tail_begin_read_mark(live, asI64(currentEpoch));
}

export function tailClaimEpoch(markEpoch: bigint, currentEpoch: bigint): bigint {
  return mbt.tail_claim_epoch(asI64(markEpoch), asI64(currentEpoch));
}

export function tailIsContiguous(live: boolean, claimedEpoch: bigint, currentEpoch: bigint): boolean {
  return mbt.tail_is_contiguous(live, asI64(claimedEpoch), asI64(currentEpoch));
}

// --- 4. Composer DraftBook algebra (Z3-proved) ---

export function draftClampCursor(cursor: number, textLen: number): number {
  const safeCursor = Number.isFinite(cursor) ? Math.trunc(cursor) : textLen;
  return mbt.draft_clamp_cursor(safeCursor, Math.max(0, Math.trunc(textLen)));
}

export function draftPlanSendSplit(input: {
  readonly draftLen: number;
  readonly cursor: number;
  readonly hasSnapshot: boolean;
  readonly snapshotLen: number;
  readonly isPrefix: boolean;
}): { readonly remainingOffset: number; readonly remainingLen: number; readonly remainingCursor: number } {
  const safeDraftLen = Math.max(0, Math.trunc(input.draftLen));
  const safeSnapLen = Math.max(0, Math.trunc(input.snapshotLen));
  const raw = mbt.draft_plan_send_split(
    safeDraftLen,
    Number.isFinite(input.cursor) ? Math.trunc(input.cursor) : safeDraftLen,
    input.hasSnapshot,
    safeSnapLen,
    input.isPrefix && safeSnapLen <= safeDraftLen,
  ) as { remaining_offset: number; remaining_len: number; remaining_cursor: number };
  return {
    remainingOffset: raw.remaining_offset,
    remainingLen: raw.remaining_len,
    remainingCursor: raw.remaining_cursor,
  };
}

export function draftShouldClearReplyOnRecall(hasReplyTarget: boolean, sameMessageId: boolean): boolean {
  return mbt.draft_should_clear_reply_on_recall(hasReplyTarget, sameMessageId);
}

export function draftNormalizeWriteTargetMode(
  hasReplyTarget: boolean,
  mode: "reply" | "under" | null | undefined,
): "reply" | "under" | null {
  const code = mbt.draft_normalize_write_target_mode(
    hasReplyTarget,
    mode === "reply" ? 1 : mode === "under" ? 2 : 0,
  );
  return code === 1 ? "reply" : code === 2 ? "under" : null;
}

export function draftPlanMentionInsert(input: {
  readonly draftLen: number;
  readonly cursor: number;
  readonly targetLen: number;
  readonly needsLeadingSpace: boolean;
}): { readonly splitAt: number; readonly nextCursor: number } {
  const raw = mbt.draft_plan_mention_insert(
    Math.max(0, Math.trunc(input.draftLen)),
    Number.isFinite(input.cursor) ? Math.trunc(input.cursor) : 0,
    Math.max(1, Math.trunc(input.targetLen)),
    input.needsLeadingSpace,
  ) as { split_at: number; next_cursor: number };
  return { splitAt: raw.split_at, nextCursor: raw.next_cursor };
}

// --- 5. Channel history compaction & edit timestamp monotonicity (Z3-proved) ---

export function historyPlanCompaction(input: {
  readonly totalLen: number;
  readonly hasOlder: boolean;
  readonly maxMessages: number;
  readonly isPinned: boolean;
}): { readonly dropCount: number; readonly keptLen: number; readonly nextHasOlder: boolean } {
  const raw = mbt.history_plan_compaction(
    Math.max(0, Math.trunc(input.totalLen)),
    input.hasOlder,
    Math.max(1, Math.trunc(input.maxMessages)),
    input.isPinned,
  ) as { drop_count: number; kept_len: number; next_has_older: boolean };
  return {
    dropCount: raw.drop_count,
    keptLen: raw.kept_len,
    nextHasOlder: raw.next_has_older,
  };
}

export function historyShouldRetainWindow(input: {
  readonly isPinned: boolean;
  readonly msgCount: number;
  readonly now: number;
  readonly cachedAt: number;
  readonly maxAgeMs: number;
}): boolean {
  return mbt.history_should_retain_window(
    input.isPinned,
    Math.max(0, Math.trunc(input.msgCount)),
    toI64(input.now),
    toI64(input.cachedAt),
    toI64(Math.max(0, input.maxAgeMs)),
  );
}

export function historyCanApplyEdit(input: {
  readonly heldRecalled: boolean;
  readonly editTimestampMs: number;
  readonly heldEditTimestampMs: number | undefined;
}): boolean {
  const editValid = Number.isFinite(input.editTimestampMs);
  const heldValid = input.heldEditTimestampMs !== undefined && Number.isFinite(input.heldEditTimestampMs);
  return mbt.history_can_apply_edit(
    input.heldRecalled,
    editValid,
    editValid ? toI64(input.editTimestampMs) : asI64(0n),
    heldValid,
    heldValid ? toI64(input.heldEditTimestampMs!) : asI64(0n),
  );
}

export function historyMergeRecallWinner(
  heldRecalled: boolean,
  incomingRecalled: boolean,
): "normal" | "incoming_recalled" | "held_recalled" {
  const code = mbt.history_merge_recall_winner(heldRecalled, incomingRecalled);
  return code === 1 ? "incoming_recalled" : code === 2 ? "held_recalled" : "normal";
}

// --- 6. Live block draft validation & TTL expiry (Z3-proved) ---

export function liveDraftValidOffsets(input: {
  readonly bodyLen: number;
  readonly caret: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}): boolean {
  return mbt.live_draft_valid_offsets(
    Math.max(0, Math.trunc(input.bodyLen)),
    Math.trunc(input.caret),
    input.selectionStart !== undefined,
    input.selectionStart !== undefined ? Math.trunc(input.selectionStart) : 0,
    input.selectionEnd !== undefined,
    input.selectionEnd !== undefined ? Math.trunc(input.selectionEnd) : 0,
  );
}

export function liveDraftValidAnchors(input: {
  readonly isEdit: boolean;
  readonly hasBlock: boolean;
  readonly hasAfter: boolean;
  readonly hasUnder: boolean;
}): boolean {
  return mbt.live_draft_valid_anchors(input.isEdit, input.hasBlock, input.hasAfter, input.hasUnder);
}

export function liveDraftValidTimestamps(input: {
  readonly active: boolean;
  readonly updatedAt: number;
  readonly createdAt?: number;
  readonly expiresAt?: number;
}): boolean {
  return mbt.live_draft_valid_timestamps(
    input.active,
    toI64(input.updatedAt),
    input.createdAt !== undefined,
    input.createdAt !== undefined ? toI64(input.createdAt) : asI64(0n),
    input.expiresAt !== undefined,
    input.expiresAt !== undefined ? toI64(input.expiresAt) : asI64(0n),
  );
}

export function liveDraftEffectiveExpiry(
  updatedAt: number,
  expiresAt: number | undefined,
  ttlMs: number,
): number {
  return fromI64(
    mbt.live_draft_effective_expiry(
      toI64(Math.max(0, updatedAt)),
      expiresAt !== undefined && expiresAt >= updatedAt,
      expiresAt !== undefined ? toI64(Math.max(0, expiresAt)) : asI64(0n),
      toI64(Math.max(1, ttlMs)),
    ),
  );
}

// --- 7. Base-62 fractional document-order position algebra (Z3-proved) ---

export function positionClampMaxLen(requested: number, hardMax: number): number {
  return mbt.position_clamp_max_len(Math.trunc(requested), Math.max(1, Math.trunc(hardMax)));
}

export function positionBase62Rank(code: number): number {
  return mbt.position_base62_rank(Math.trunc(code));
}

export function positionMidDigit(a: number, b: number): number {
  return mbt.position_mid_digit(Math.trunc(a), Math.trunc(b));
}

// --- 8. 1-level block placement & reply-intent priority (Z3-proved) ---

export type OneLevelParentKind = "none" | "target_parent" | "target_self";

function parentKindOf(code: number): OneLevelParentKind {
  return code === 1 ? "target_parent" : code === 2 ? "target_self" : "none";
}

export function blockResolveOneLevelParent(
  isUnder: boolean,
  targetHasParent: boolean,
): { readonly resolvedParentKind: OneLevelParentKind; readonly subtreeParentKind: OneLevelParentKind } {
  const raw = mbt.block_resolve_one_level_parent(isUnder, targetHasParent) as {
    resolved_parent_kind: number;
    subtree_parent_kind: number;
  };
  return {
    resolvedParentKind: parentKindOf(raw.resolved_parent_kind),
    subtreeParentKind: parentKindOf(raw.subtree_parent_kind),
  };
}

export function blockResolveReplyIntentCode(input: {
  readonly hasEdit: boolean;
  readonly hasCoalesced: boolean;
  readonly hasUnder: boolean;
  readonly hasAfter: boolean;
  readonly hasDefaultUnder: boolean;
}): "edit_replace" | "edit_append" | "insert_under" | "insert_after" | "insert_default_under" | "append" {
  const code = mbt.block_resolve_reply_intent(
    input.hasEdit,
    input.hasCoalesced,
    input.hasUnder,
    input.hasAfter,
    input.hasDefaultUnder,
  );
  if (code === 0) return "edit_replace";
  if (code === 1) return "edit_append";
  if (code === 2) return "insert_under";
  if (code === 3) return "insert_after";
  if (code === 4) return "insert_default_under";
  return "append";
}
