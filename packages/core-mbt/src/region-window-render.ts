import type * as MoonBit from "../generated/moonbit.d.ts";
import {
  channel_block_reveal_policy,
  channel_frame_dependency_step,
  cold_start_list_paint_policy,
  cold_start_open_bundle_admission,
  decide_channel_frame,
  opening_bundle_doc_budget,
  opening_context_readiness,
  opening_shared_read_continue,
  opening_viewport_measure_needed,
  pin_opening_required_version,
  timeline_top_spacer_anchor_step_x10,
} from "#mbt";
import { nat, num } from "./primitives.js";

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
  const raw = timeline_top_spacer_anchor_step_x10(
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
  const raw = channel_block_reveal_policy(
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
  const raw = cold_start_list_paint_policy(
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
  const raw = cold_start_open_bundle_admission(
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
    evidence = channel_frame_dependency_step(
      evidence, dependency.covered, channelFrameVersionValue(dependency.requiredRevision), channelFrameVersionValue(dependency.revision),
    );
  }
  const { history, required } = input;
  const decision = decide_channel_frame(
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
  const raw = pin_opening_required_version(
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

const OPENING_CONTEXT_STATUSES = ["ready", "pending", "missing"] as const;
export type OpeningContextReadinessStatus = (typeof OPENING_CONTEXT_STATUSES)[number];
const OPENING_EDITS_STATE_CODES = { ready: 0, fetching: 1, missing: 2 } as const;

export function openingContextReadiness(input: {
  readonly hasMemory: boolean;
  readonly editsState: keyof typeof OPENING_EDITS_STATE_CODES;
  readonly missingDocs: number;
  readonly fetchingDocs: number;
  readonly missingRevs: number;
  readonly fetchingRevs: number;
}): OpeningContextReadinessStatus {
  const code = opening_context_readiness(
    input.hasMemory,
    OPENING_EDITS_STATE_CODES[input.editsState],
    nat(input.missingDocs),
    nat(input.fetchingDocs),
    nat(input.missingRevs),
    nat(input.fetchingRevs),
  );
  return OPENING_CONTEXT_STATUSES[code] ?? "missing";
}

export interface OpeningDocBudgetAllocation {
  readonly takeEdited: number;
  readonly takeEmbeds: number;
  readonly takeInlineReqs: number;
  readonly total: number;
}

export function openingBundleDocBudget(input: {
  readonly editedDocs: number;
  readonly embedDocs: number;
  readonly inlineReqDocs: number;
  readonly maxDocs: number;
}): OpeningDocBudgetAllocation {
  const raw = opening_bundle_doc_budget(
    nat(input.editedDocs),
    nat(input.embedDocs),
    nat(input.inlineReqDocs),
    nat(input.maxDocs),
  ) as {
    take_edited: number;
    take_embeds: number;
    take_inline_reqs: number;
    total: number;
  };
  return {
    takeEdited: raw.take_edited,
    takeEmbeds: raw.take_embeds,
    takeInlineReqs: raw.take_inline_reqs,
    total: raw.total,
  };
}

export interface OpeningSharedReadPolicy {
  readonly startNextInLane: boolean;
  readonly cancelSharedRead: boolean;
}

export function openingSharedReadContinue(input: {
  readonly laneAborted: boolean;
  readonly continueLane: boolean;
  readonly activeReaders: number;
}): OpeningSharedReadPolicy {
  const code = opening_shared_read_continue(
    input.laneAborted,
    input.continueLane,
    nat(input.activeReaders),
  );
  return {
    startNextInLane: code === 1,
    cancelSharedRead: code === 2,
  };
}

export function openingViewportMeasureNeeded(input: {
  readonly canFillOlder: boolean;
  readonly hasMeasuredPx: boolean;
  readonly guaranteedFilled: boolean;
}): boolean {
  return opening_viewport_measure_needed(
    input.canFillOlder,
    input.hasMeasuredPx,
    input.guaranteedFilled,
  );
}
