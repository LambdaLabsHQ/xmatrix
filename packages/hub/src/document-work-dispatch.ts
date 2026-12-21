import {
  decideTargetedDeliveryOutcome,
  planDocumentWorkDelivery,
  type DocumentWorkActorKind,
  type DocumentWorkAudienceMode,
  type DocumentWorkDeliveryPlan,
  type DocumentWorkSurface,
} from "@xmatrix/core-mbt";

export type {
  DocumentWorkActorKind,
  DocumentWorkAudienceMode,
  DocumentWorkDeliveryPlan,
  DocumentWorkSurface,
};

/**
 * Unified immutable event describing a committed document write across
 * Channel appends, Channel edits, Flow comments, Page edits, and Page comments.
 */
export interface DocumentWorkEvent {
  readonly surface: DocumentWorkSurface;
  readonly actorKind: DocumentWorkActorKind;
  readonly isCrystallize?: boolean;
  readonly isLifecycleControl?: boolean;
  readonly hasBroadcast: boolean;
  readonly hasExactTarget: boolean;
  readonly hasNewSummon: boolean;
  readonly hasExplicitSourceFlows?: boolean;
  readonly isSourceFlow?: boolean;
  readonly crossSourceRestricted?: boolean;
}

/**
 * Authoritative live delivery attempt result for a targeted Agent Instance.
 * Distinguishes a verified socket absence from an unverified receipt so callers
 * can never silently downgrade a live delivery into a duplicate wake or launch.
 */
export type TargetedLiveAttemptResult =
  | { readonly status: "delivered_live"; readonly receiptVerified: true; readonly instanceId: string }
  | { readonly status: "socket_absent"; readonly receiptVerified: true }
  | { readonly status: "receipt_unverified"; readonly receiptVerified: false };

/** Terminal outcome of targeted delivery + resting wake + optional fresh fallback. */
export type TargetedDeliveryOutcome =
  | { readonly status: "delivered_live"; readonly instanceId: string }
  | { readonly status: "woken_resting"; readonly wokenInstanceIds: readonly string[] }
  | { readonly status: "fresh_fallback" }
  | { readonly status: "delivery_failed" }
  | { readonly status: "receipt_unverified" };

/**
 * Pure entry point computing the Z3-proved delivery-routing plan for any
 * document write event.
 */
export function planDocumentWork(event: DocumentWorkEvent): DocumentWorkDeliveryPlan {
  return planDocumentWorkDelivery({
    surface: event.surface,
    actorKind: event.actorKind,
    isCrystallize: event.isCrystallize,
    isLifecycleControl: event.isLifecycleControl,
    hasBroadcast: event.hasBroadcast,
    hasExactTarget: event.hasExactTarget,
    hasNewSummon: event.hasNewSummon,
    hasExplicitSourceFlows: event.hasExplicitSourceFlows,
    isSourceFlow: event.isSourceFlow,
    crossSourceRestricted: event.crossSourceRestricted,
  });
}

export interface TargetedDeliveryFallbackPorts<Target> {
  readonly deliverLive: (target: Target) => Promise<TargetedLiveAttemptResult>;
  readonly wakeResting: (target: Target) => Promise<readonly string[]>;
  readonly allowFreshFallback: boolean;
  readonly onFreshFallback?: (target: Target) => Promise<void>;
}

/**
 * Higher-order combinator enforcing Z3-proved exclusivity across targeted live
 * delivery, resting wake, and fresh-launch fallback. Shared by Flow comments,
 * `@target?` / `reuse:idle`, and Memory Dream.
 */
export function withTargetedDeliveryFallback<Target>(
  ports: TargetedDeliveryFallbackPorts<Target>,
): (target: Target) => Promise<TargetedDeliveryOutcome> {
  return async (target: Target): Promise<TargetedDeliveryOutcome> => {
    const live = await ports.deliverLive(target);
    const afterLive = decideTargetedDeliveryOutcome({
      receiptVerified: live.receiptVerified,
      liveConfirmed: live.status === "delivered_live",
      restingAttempted: false,
      restingWoken: false,
      allowFreshFallback: ports.allowFreshFallback,
    });
    if (afterLive.status === "receipt_unverified") {
      return { status: "receipt_unverified" };
    }
    if (afterLive.status === "delivered_live" && live.status === "delivered_live") {
      return { status: "delivered_live", instanceId: live.instanceId };
    }
    if (!afterLive.tryRestingWake) {
      return { status: "delivery_failed" };
    }

    const wokenInstanceIds = await ports.wakeResting(target);
    const afterWake = decideTargetedDeliveryOutcome({
      receiptVerified: true,
      liveConfirmed: false,
      restingAttempted: true,
      restingWoken: wokenInstanceIds.length > 0,
      allowFreshFallback: ports.allowFreshFallback,
    });
    if (afterWake.status === "woken_resting") {
      return { status: "woken_resting", wokenInstanceIds };
    }
    if (afterWake.tryFreshFallback) {
      await ports.onFreshFallback?.(target);
      return { status: "fresh_fallback" };
    }
    return { status: "delivery_failed" };
  };
}

export interface DocumentWorkDispatchPorts<Event extends DocumentWorkEvent> {
  readonly deliverLive: (
    event: Event,
    plan: DocumentWorkDeliveryPlan,
  ) => Promise<readonly string[]>;
  readonly persistInbox?: (
    event: Event,
    plan: DocumentWorkDeliveryPlan,
  ) => Promise<void>;
  readonly wakeResting: (
    event: Event,
    plan: DocumentWorkDeliveryPlan,
    liveDeliveredIds: readonly string[],
  ) => Promise<readonly string[]>;
  readonly dispatchSummons?: (
    event: Event,
    plan: DocumentWorkDeliveryPlan,
  ) => Promise<void>;
  readonly notifyHumans?: (
    event: Event,
    plan: DocumentWorkDeliveryPlan,
  ) => Promise<void>;
}

export interface DocumentWorkDispatchResult {
  readonly plan: DocumentWorkDeliveryPlan;
  readonly liveDeliveredIds: readonly string[];
  readonly restingWokenIds: readonly string[];
  readonly inboxPersisted: boolean;
  readonly summonsDispatched: boolean;
  readonly humansNotified: boolean;
}

/**
 * Higher-order orchestrator for post-commit document work delivery. Evaluates
 * the Z3-proved `DocumentWorkDeliveryPlan` once, persists durable inbox work
 * before live/resting fanout when required, deduplicates resting wakes against
 * live deliveries, and dispatches summons and human notifications uniformly.
 */
export function createDocumentWorkDispatcher<Event extends DocumentWorkEvent>(
  ports: DocumentWorkDispatchPorts<Event>,
): (event: Event) => Promise<DocumentWorkDispatchResult> {
  return async (event: Event): Promise<DocumentWorkDispatchResult> => {
    const plan = planDocumentWork(event);
    let inboxPersisted = false;
    if (plan.persistInbox && ports.persistInbox) {
      await ports.persistInbox(event, plan);
      inboxPersisted = true;
    }
    const shouldCallLive = plan.liveAudience !== "none" || plan.deliverPassiveLive;
    const liveDeliveredIds = shouldCallLive
      ? await ports.deliverLive(event, plan)
      : [];
    const restingWokenIds = plan.restingAudience !== "none"
      ? await ports.wakeResting(event, plan, liveDeliveredIds)
      : [];
    let summonsDispatched = false;
    if (plan.dispatchSummons && ports.dispatchSummons) {
      await ports.dispatchSummons(event, plan);
      summonsDispatched = true;
    }
    let humansNotified = false;
    if (plan.notifyHumans && ports.notifyHumans) {
      await ports.notifyHumans(event, plan);
      humansNotified = true;
    }
    return {
      plan,
      liveDeliveredIds,
      restingWokenIds,
      inboxPersisted,
      summonsDispatched,
      humansNotified,
    };
  };
}
