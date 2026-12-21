import * as mbt from "#mbt";
import { i64, int, nat, num, toUtf16Codes } from "./primitives.js";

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
  action: "wait" | "cancel" | "check",
): {
  readonly nextState: QuotaRetryStateName;
  readonly httpStatus: 202 | 409;
  readonly scheduleCheck: boolean;
  readonly reconcileDispatch: boolean;
} {
  const raw = mbt.quota_retry_decide_choice(QUOTA_RETRY_STATE_CODES[state], action === "cancel" ? 1 : action === "check" ? 2 : 0) as {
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

export function channelDocDirectedRange(
  totalChars: number,
  rawAnchor: number,
  rawFocus: number,
): {
  readonly clampedAnchor: number;
  readonly clampedFocus: number;
  readonly rangeStart: number;
  readonly rangeEnd: number;
  readonly isBackwards: boolean;
} {
  const safeTotal = nat(totalChars);
  const a = Number.isFinite(rawAnchor) ? Math.trunc(rawAnchor) : 0;
  const f = Number.isFinite(rawFocus) ? Math.trunc(rawFocus) : a;
  const raw = mbt.channel_doc_directed_range(safeTotal, a, f) as {
    clamped_anchor: number;
    clamped_focus: number;
    range_start: number;
    range_end: number;
    is_backwards: boolean;
  };
  return {
    clampedAnchor: raw.clamped_anchor,
    clampedFocus: raw.clamped_focus,
    rangeStart: raw.range_start,
    rangeEnd: raw.range_end,
    isBackwards: raw.is_backwards,
  };
}

const CHANNEL_DOC_WINDOW_VERDICTS = [
  "match",
  "revision_conflict",
  "window_mismatch",
] as const;

export type ChannelDocWindowTokenVerdict = (typeof CHANNEL_DOC_WINDOW_VERDICTS)[number];

export function channelDocWindowTokenMatches(input: {
  readonly actualRevision: number;
  readonly expectedRevision: number;
  readonly actualTotalChars: number;
  readonly expectedTotalChars: number;
  readonly firstBlockMatches: boolean;
  readonly lastBlockMatches: boolean;
}): ChannelDocWindowTokenVerdict {
  const code = mbt.channel_doc_window_token_matches(
    nat(input.actualRevision),
    nat(input.expectedRevision),
    nat(input.actualTotalChars),
    nat(input.expectedTotalChars),
    Boolean(input.firstBlockMatches),
    Boolean(input.lastBlockMatches),
  );
  return CHANNEL_DOC_WINDOW_VERDICTS[code] ?? "window_mismatch";
}

export function channelDocMergeSpanBounds(input: {
  readonly totalChars: number;
  readonly spanStart: number;
  readonly spanEnd: number;
  readonly patchStart: number;
  readonly patchEnd: number;
  readonly replacementLength: number;
  readonly hasPrevChunk: boolean;
  readonly hasNextChunk: boolean;
}): {
  readonly mergedLen: number;
  readonly expandLeft: boolean;
  readonly expandRight: boolean;
  readonly appliedStart: number;
  readonly appliedEnd: number;
  readonly nextTotalChars: number;
} {
  const safeTotal = Math.min(100_000_000, nat(input.totalChars));
  const safeSpanStart = Math.min(safeTotal, nat(input.spanStart));
  const safeSpanEnd = Math.min(safeTotal, Math.max(safeSpanStart, nat(input.spanEnd)));
  const safePatchStart = Math.min(safeSpanEnd, Math.max(safeSpanStart, nat(input.patchStart)));
  const safePatchEnd = Math.min(safeSpanEnd, Math.max(safePatchStart, nat(input.patchEnd)));
  const safeRepLen = Math.min(100_000_000, nat(input.replacementLength));
  const raw = mbt.channel_doc_merge_span_bounds(
    safeTotal,
    safeSpanStart,
    safeSpanEnd,
    safePatchStart,
    safePatchEnd,
    safeRepLen,
    Boolean(input.hasPrevChunk),
    Boolean(input.hasNextChunk),
  ) as {
    merged_len: number;
    expand_left: boolean;
    expand_right: boolean;
    applied_start: number;
    applied_end: number;
    next_total_chars: number;
  };
  return {
    mergedLen: raw.merged_len,
    expandLeft: raw.expand_left,
    expandRight: raw.expand_right,
    appliedStart: raw.applied_start,
    appliedEnd: raw.applied_end,
    nextTotalChars: raw.next_total_chars,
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
}): SelectionToolbarCapabilitiesResult {
  const quoteLen = Math.min(100_000, Math.max(0, Math.trunc(i.quoteLen)));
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
  const raw = mbt.comment_anchor_transform_edit(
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



const DOCUMENT_FLUSH_PLANS = ["reject", "covered", "edit", "append", "both"] as const;
export function documentFlushPlan(input: {
  readonly stale: boolean;
  readonly sameTail: boolean;
  readonly coveredEdit: boolean;
  readonly mode?: "edit" | "append";
  readonly edits: boolean;
  readonly tail: boolean;
}) {
  return DOCUMENT_FLUSH_PLANS[mbt.document_flush_plan(
    input.stale, input.coveredEdit, input.mode === "edit", input.mode === "append", input.edits, input.tail, input.sameTail,
  )] ?? "reject";
}
