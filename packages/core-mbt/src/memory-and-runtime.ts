import * as mbt from "#mbt";
import type * as MoonBit from "../generated/moonbit.d.ts";
import { bi64, i64, int, nat, num } from "./primitives.js";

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

function pinVersionBound(value: number | null | undefined): MoonBit.Int64 {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
    return BigInt(value) as MoonBit.Int64;
  }
  return -1n as MoonBit.Int64;
}

function fromPinnedVersionBound(raw: unknown): number | null {
  const parsed = num(raw as Parameters<typeof num>[0]);
  return parsed >= 0 ? parsed : null;
}

export function pinOpeningRequiredVersion(input: {
  readonly sameVisit: boolean;
  readonly alreadyRevealed: boolean;
  readonly pinned: ChannelFrameVersion;
  readonly live: ChannelFrameVersion;
}): ChannelFrameVersion {
  const raw = mbt.pin_opening_required_version(
    input.sameVisit,
    input.alreadyRevealed,
    pinVersionBound(input.pinned.headSequence),
    pinVersionBound(input.pinned.contentRevision),
    pinVersionBound(input.live.headSequence),
    pinVersionBound(input.live.contentRevision),
  ) as { head: unknown; revision: unknown };
  return {
    headSequence: fromPinnedVersionBound(raw.head),
    contentRevision: fromPinnedVersionBound(raw.revision),
  };
}
