import {
  decide_targeted_delivery_outcome,
  plan_document_work_delivery,
  resolve_mention_address_policy,
} from "#mbt";

export type DocumentWorkSurface =
  | "channel_append"
  | "channel_edit"
  | "channel_comment"
  | "page_edit"
  | "page_comment";

export type DocumentWorkActorKind = "user" | "agent" | "system";
export type DocumentWorkAudienceMode = "none" | "targeted_only" | "all_eligible";

const DOCUMENT_WORK_SURFACE_CODES: Record<DocumentWorkSurface, number> = {
  channel_append: 0,
  channel_edit: 1,
  channel_comment: 2,
  page_edit: 3,
  page_comment: 4,
};

const DOCUMENT_WORK_ACTOR_CODES: Record<DocumentWorkActorKind, number> = {
  user: 0,
  agent: 1,
  system: 2,
};

const DOCUMENT_WORK_AUDIENCE_MODES: readonly DocumentWorkAudienceMode[] = [
  "none",
  "targeted_only",
  "all_eligible",
];

export interface DocumentWorkDeliveryPlanInput {
  readonly surface: DocumentWorkSurface;
  readonly actorKind: DocumentWorkActorKind;
  readonly isCrystallize?: boolean;
  readonly isLifecycleControl?: boolean;
  readonly hasBroadcast?: boolean;
  readonly hasExactTarget?: boolean;
  readonly hasNewSummon?: boolean;
  readonly hasExplicitSourceFlows?: boolean;
  readonly isSourceFlow?: boolean;
  readonly crossSourceRestricted?: boolean;
}

export interface DocumentWorkDeliveryPlan {
  readonly liveAudience: DocumentWorkAudienceMode;
  readonly restingAudience: DocumentWorkAudienceMode;
  readonly deliverPassiveLive: boolean;
  readonly persistInbox: boolean;
  readonly dispatchSummons: boolean;
  readonly stripExcerpt: boolean;
  readonly notifyHumans: boolean;
}

/**
 * Z3-proved delivery-routing plan shared across Channel appends, Channel edits,
 * Flow comments, Page edits, and Page comments.
 */
export function planDocumentWorkDelivery(
  input: DocumentWorkDeliveryPlanInput,
): DocumentWorkDeliveryPlan {
  const raw = plan_document_work_delivery(
    DOCUMENT_WORK_SURFACE_CODES[input.surface] ?? 0,
    DOCUMENT_WORK_ACTOR_CODES[input.actorKind] ?? 0,
    Boolean(input.isCrystallize),
    Boolean(input.isLifecycleControl),
    Boolean(input.hasBroadcast),
    Boolean(input.hasExactTarget),
    Boolean(input.hasNewSummon),
    Boolean(input.hasExplicitSourceFlows),
    Boolean(input.isSourceFlow),
    Boolean(input.crossSourceRestricted),
  ) as {
    live_audience: number;
    resting_audience: number;
    deliver_passive_live: boolean;
    persist_inbox: boolean;
    dispatch_summons: boolean;
    strip_excerpt: boolean;
    notify_humans: boolean;
  };
  return {
    liveAudience: DOCUMENT_WORK_AUDIENCE_MODES[raw.live_audience] ?? "none",
    restingAudience: DOCUMENT_WORK_AUDIENCE_MODES[raw.resting_audience] ?? "none",
    deliverPassiveLive: Boolean(raw.deliver_passive_live),
    persistInbox: Boolean(raw.persist_inbox),
    dispatchSummons: Boolean(raw.dispatch_summons),
    stripExcerpt: Boolean(raw.strip_excerpt),
    notifyHumans: Boolean(raw.notify_humans),
  };
}

export type TargetedDeliveryStatus =
  | "delivered_live"
  | "wake_resting"
  | "woken_resting"
  | "fresh_fallback"
  | "delivery_failed"
  | "receipt_unverified";

const TARGETED_DELIVERY_STATUSES: readonly TargetedDeliveryStatus[] = [
  "delivered_live",
  "wake_resting",
  "woken_resting",
  "fresh_fallback",
  "delivery_failed",
  "receipt_unverified",
];

export interface TargetedDeliveryOutcomeInput {
  readonly receiptVerified: boolean;
  readonly liveConfirmed: boolean;
  readonly restingAttempted: boolean;
  readonly restingWoken: boolean;
  readonly allowFreshFallback: boolean;
}

export interface TargetedDeliveryDecision {
  readonly status: TargetedDeliveryStatus;
  readonly tryRestingWake: boolean;
  readonly tryFreshFallback: boolean;
  readonly reportDeliveryFailed: boolean;
}

/**
 * Z3-proved exclusivity decision for targeted live Agent delivery and fallback
 * across inline comments, `@target?` reuse, and Memory Dream.
 */
export function decideTargetedDeliveryOutcome(
  input: TargetedDeliveryOutcomeInput,
): TargetedDeliveryDecision {
  const raw = decide_targeted_delivery_outcome(
    Boolean(input.receiptVerified),
    Boolean(input.liveConfirmed),
    Boolean(input.restingAttempted),
    Boolean(input.restingWoken),
    Boolean(input.allowFreshFallback),
  ) as {
    status: number;
    try_resting_wake: boolean;
    try_fresh_fallback: boolean;
    report_delivery_failed: boolean;
  };
  return {
    status: TARGETED_DELIVERY_STATUSES[raw.status] ?? "delivery_failed",
    tryRestingWake: Boolean(raw.try_resting_wake),
    tryFreshFallback: Boolean(raw.try_fresh_fallback),
    reportDeliveryFailed: Boolean(raw.report_delivery_failed),
  };
}

export type MentionAddressResolutionKind =
  | "plain_text"
  | "exact_instance"
  | "unique_name"
  | "message_launch"
  | "unresolved_capability";

const MENTION_RESOLUTION_KINDS: readonly MentionAddressResolutionKind[] = [
  "plain_text",
  "exact_instance",
  "unique_name",
  "message_launch",
  "unresolved_capability",
];

export interface MentionAddressPolicyInput {
  readonly isOperational: boolean;
  readonly hasOrdinal: boolean;
  readonly exactInstanceExists: boolean;
  readonly sameNameCount: number;
  readonly hasMessageScopedTarget: boolean;
  readonly isBareCapability: boolean;
}

export interface MentionAddressResolution {
  readonly kind: MentionAddressResolutionKind;
  readonly highlight: boolean;
  readonly borrowReadCursor: boolean;
}

/**
 * Z3-proved instance-first mention resolution policy shared across Read, Edit,
 * and Comment surfaces.
 */
export function resolveMentionAddressPolicy(
  input: MentionAddressPolicyInput,
): MentionAddressResolution {
  const safeCount = Number.isFinite(input.sameNameCount)
    ? Math.min(10_000, Math.max(0, Math.trunc(input.sameNameCount)))
    : 0;
  const raw = resolve_mention_address_policy(
    Boolean(input.isOperational),
    Boolean(input.hasOrdinal),
    Boolean(input.exactInstanceExists),
    safeCount,
    Boolean(input.hasMessageScopedTarget),
    Boolean(input.isBareCapability),
  ) as {
    resolution_kind: number;
    highlight: boolean;
    borrow_read_cursor: boolean;
  };
  return {
    kind: MENTION_RESOLUTION_KINDS[raw.resolution_kind] ?? "plain_text",
    highlight: Boolean(raw.highlight),
    borrowReadCursor: Boolean(raw.borrow_read_cursor),
  };
}
