import {
  block_resolve_one_level_parent,
  block_resolve_reply_intent,
  draft_clamp_cursor,
  draft_normalize_write_target_mode,
  draft_plan_send_split,
  draft_should_clear_reply_on_recall,
  history_can_apply_edit,
  history_merge_recall_winner,
  history_plan_compaction,
  history_resolve_has_older,
  history_should_retain_window,
  live_draft_effective_expiry,
  live_draft_is_expired,
  live_draft_valid_anchors,
  live_draft_valid_offsets,
  live_draft_valid_timestamps,
  live_insert_accepts_draft_change,
  live_insert_commit_resolved_action,
  live_insert_commit_start,
  live_insert_empty_should_dismiss,
  live_insert_new_conversation_cancel_action,
  live_insert_post_commit_action,
  live_insert_scope_edit_action,
  live_insert_unmount_flush_action,
  live_insert_window_keydown_eligible,
  live_media_can_revoke_local_url,
  live_media_should_clear_editor_buffer,
  tail_begin_read_mark,
  tail_claim_epoch,
  tail_is_contiguous,
  tail_next_drop_epoch,
  position_base62_rank,
  position_clamp_max_len,
  position_mid_digit,
} from "#mbt";
import { bi64, i64, int, nat, num } from "./primitives.js";

// --- 3. Tail contiguity epoch algebra ---

export const tailNextDropEpoch = (epoch: bigint): bigint => tail_next_drop_epoch(bi64(epoch));
export const tailBeginReadMark = (live: boolean, epoch: bigint): bigint => tail_begin_read_mark(live, bi64(epoch));
export const tailClaimEpoch = (mark: bigint, epoch: bigint): bigint => tail_claim_epoch(bi64(mark), bi64(epoch));
export const tailIsContiguous = (live: boolean, claimed: bigint, epoch: bigint): boolean =>
  tail_is_contiguous(live, bi64(claimed), bi64(epoch));

// --- 4. Composer DraftBook algebra ---

export const draftClampCursor = (cursor: number, textLen: number): number =>
  draft_clamp_cursor(Number.isFinite(cursor) ? int(cursor) : textLen, nat(textLen));

export function draftPlanSendSplit(i: {
  readonly draftLen: number;
  readonly cursor: number;
  readonly hasSnapshot: boolean;
  readonly snapshotLen: number;
  readonly isPrefix: boolean;
}): { readonly remainingOffset: number; readonly remainingLen: number; readonly remainingCursor: number } {
  const dLen = nat(i.draftLen);
  const sLen = nat(i.snapshotLen);
  const raw = draft_plan_send_split(
    dLen, Number.isFinite(i.cursor) ? int(i.cursor) : dLen, i.hasSnapshot, sLen, i.isPrefix && sLen <= dLen,
  ) as { remaining_offset: number; remaining_len: number; remaining_cursor: number };
  return { remainingOffset: raw.remaining_offset, remainingLen: raw.remaining_len, remainingCursor: raw.remaining_cursor };
}

export const draftShouldClearReplyOnRecall = (hasReplyTarget: boolean, sameMessageId: boolean): boolean =>
  draft_should_clear_reply_on_recall(hasReplyTarget, sameMessageId);

export const draftNormalizeWriteTargetMode = (
  hasReplyTarget: boolean,
  mode: "reply" | "under" | null | undefined,
): "reply" | "under" | null => {
  const code = draft_normalize_write_target_mode(hasReplyTarget, mode === "reply" ? 1 : mode === "under" ? 2 : 0);
  return code === 1 ? "reply" : code === 2 ? "under" : null;
};

// --- 5. Channel history compaction & edit guard ---

export function historyPlanCompaction(i: {
  readonly totalLen: number;
  readonly hasOlder: boolean;
  readonly maxMessages: number;
  readonly isPinned: boolean;
}): { readonly dropCount: number; readonly keptLen: number; readonly nextHasOlder: boolean } {
  const raw = history_plan_compaction(nat(i.totalLen), i.hasOlder, Math.max(1, int(i.maxMessages)), i.isPinned) as {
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
}): boolean => history_should_retain_window(i.isPinned, nat(i.msgCount), i64(i.now), i64(i.cachedAt), i64(Math.max(0, i.maxAgeMs)));

export function historyCanApplyEdit(i: {
  readonly heldRecalled: boolean;
  readonly editTimestampMs: number;
  readonly heldEditTimestampMs: number | undefined;
}): boolean {
  const editValid = Number.isFinite(i.editTimestampMs);
  const heldValid = i.heldEditTimestampMs !== undefined && Number.isFinite(i.heldEditTimestampMs);
  return history_can_apply_edit(
    i.heldRecalled, editValid, editValid ? i64(i.editTimestampMs) : bi64(0n),
    heldValid, heldValid ? i64(i.heldEditTimestampMs!) : bi64(0n),
  );
}

const RECALL_WINNERS = ["normal", "incoming_recalled", "held_recalled"] as const;
export const historyMergeRecallWinner = (heldRecalled: boolean, incomingRecalled: boolean): (typeof RECALL_WINNERS)[number] =>
  RECALL_WINNERS[history_merge_recall_winner(heldRecalled, incomingRecalled)] ?? "normal";

export const historyResolveHasOlder = (i: {
  readonly explicitHasOlder: boolean | undefined;
  readonly heldHasOlder: boolean | undefined;
  readonly firstSequence: number | undefined;
}): boolean =>
  history_resolve_has_older(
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
  live_draft_valid_offsets(
    nat(i.bodyLen), int(i.caret),
    i.selectionStart !== undefined, i.selectionStart !== undefined ? int(i.selectionStart) : 0,
    i.selectionEnd !== undefined, i.selectionEnd !== undefined ? int(i.selectionEnd) : 0,
  );

export const liveDraftValidAnchors = (i: {
  readonly isEdit: boolean;
  readonly hasBlock: boolean;
  readonly hasAfter: boolean;
  readonly hasUnder: boolean;
}): boolean => live_draft_valid_anchors(i.isEdit, i.hasBlock, i.hasAfter, i.hasUnder);

export const liveDraftValidTimestamps = (i: {
  readonly active: boolean;
  readonly updatedAt: number;
  readonly createdAt?: number;
  readonly expiresAt?: number;
}): boolean =>
  live_draft_valid_timestamps(
    i.active, i64(i.updatedAt),
    i.createdAt !== undefined, i.createdAt !== undefined ? i64(i.createdAt) : bi64(0n),
    i.expiresAt !== undefined, i.expiresAt !== undefined ? i64(i.expiresAt) : bi64(0n),
  );

export const liveDraftEffectiveExpiry = (updatedAt: number, expiresAt: number | undefined, ttlMs: number): number =>
  num(live_draft_effective_expiry(
    i64(Math.max(0, updatedAt)), expiresAt !== undefined && expiresAt >= updatedAt,
    expiresAt !== undefined ? i64(Math.max(0, expiresAt)) : bi64(0n), i64(Math.max(1, ttlMs)),
  ));

export const liveDraftIsExpired = (
  now: number,
  updatedAt: number,
  expiresAt: number | undefined,
  ttlMs: number,
): boolean =>
  live_draft_is_expired(
    i64(now),
    i64(Math.max(0, updatedAt)),
    expiresAt !== undefined && expiresAt >= updatedAt,
    expiresAt !== undefined ? i64(Math.max(0, expiresAt)) : bi64(0n),
    i64(Math.max(1, ttlMs)),
  );

// --- 7. Base-62 position & 1-level block placement ---

/** @dormant Formal-kernel Base-62 export retained in the core-mbt bridge; protocol position math now lives in MoonBit. */
export const positionClampMaxLen = (requested: number, hardMax: number): number =>
  position_clamp_max_len(int(requested), Math.max(1, int(hardMax)));
/** @dormant Formal-kernel Base-62 export retained in the core-mbt bridge. */
export const positionBase62Rank = (code: number): number => position_base62_rank(int(code));
/** @dormant Formal-kernel Base-62 export retained in the core-mbt bridge. */
export const positionMidDigit = (a: number, b: number): number => position_mid_digit(int(a), int(b));



const PARENT_KINDS = ["none", "target_parent", "target_self"] as const;
const REPLY_INTENTS = ["edit_replace", "edit_append", "insert_under", "insert_after", "insert_default_under", "append"] as const;

export function blockResolveOneLevelParent(isUnder: boolean, targetHasParent: boolean): {
  readonly resolvedParentKind: (typeof PARENT_KINDS)[number];
  readonly subtreeParentKind: (typeof PARENT_KINDS)[number];
} {
  const raw = block_resolve_one_level_parent(isUnder, targetHasParent) as {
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
  REPLY_INTENTS[block_resolve_reply_intent(i.hasEdit, i.hasCoalesced, i.hasUnder, i.hasAfter, i.hasDefaultUnder)] ?? "append";

// --- 24. Single-mount in-place live block lifecycle algebra ---

const INSERT_RESOLVED_ACTIONS = ["noop", "bind_in_place", "dismiss"] as const;

export function liveInsertCommitStart(seamlessBind: boolean): {
  readonly phase: number;
  readonly dismissEditorNow: boolean;
  readonly suppressTimelineRow: boolean;
  readonly silentPending: boolean;
} {
  const raw = live_insert_commit_start(seamlessBind) as {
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
  INSERT_RESOLVED_ACTIONS[live_insert_commit_resolved_action(
    i.isInsert, i.closeAfter, i.dismissed, i.queuedCloseAfter, i.hasBlockId, i.hasBindHandler,
  )] ?? "noop";

export const liveInsertAcceptsDraftChange = (dismissed: boolean, bound: boolean): boolean =>
  live_insert_accepts_draft_change(dismissed, bound);

export const liveInsertWindowKeydownEligible = (
  tailOpen: boolean,
  inlineActive: boolean,
  promotingHandoff: boolean,
  draftSurfaceOpen = false,
): boolean => live_insert_window_keydown_eligible(tailOpen, inlineActive, promotingHandoff, draftSurfaceOpen);

export const liveInsertEmptyShouldDismiss = (
  isInsert: boolean,
  isBoundInsert: boolean,
  startsConversation: boolean,
  closeAfter: boolean,
): boolean => live_insert_empty_should_dismiss(isInsert, isBoundInsert, startsConversation, closeAfter);

const NEW_CONVERSATION_CANCEL_ACTIONS = ["close_draft", "activate_created"] as const;
export const liveInsertNewConversationCancelAction = (
  hasCreatedChannel: boolean,
): (typeof NEW_CONVERSATION_CANCEL_ACTIONS)[number] =>
  NEW_CONVERSATION_CANCEL_ACTIONS[live_insert_new_conversation_cancel_action(hasCreatedChannel)] ?? "close_draft";

const SCOPE_EDIT_ACTIONS = ["keep_current", "adopt_pending", "clear_edit"] as const;
export const liveInsertScopeEditAction = (
  scopeChanged: boolean,
  hasPendingEdit: boolean,
): (typeof SCOPE_EDIT_ACTIONS)[number] =>
  SCOPE_EDIT_ACTIONS[live_insert_scope_edit_action(scopeChanged, hasPendingEdit)] ?? "clear_edit";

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
  POST_COMMIT_ACTIONS[live_insert_post_commit_action(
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
  UNMOUNT_FLUSH_ACTIONS[live_insert_unmount_flush_action(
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
): boolean => live_media_should_clear_editor_buffer(dismissEditorNow, commitSucceeded);

export const liveMediaCanRevokeLocalUrl = (
  retainedInEditor: boolean,
  seededInStore: boolean,
): boolean => live_media_can_revoke_local_url(retainedInEditor, seededInStore);
