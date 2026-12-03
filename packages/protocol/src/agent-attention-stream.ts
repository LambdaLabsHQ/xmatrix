/**
 * Pure functional stream pipeline for a single Agent Instance's attention.
 *
 * Each Agent Instance owns its own independent pipeline composed via `pipeStream`
 * (no global singleton, no state machine, no `seq` counter):
 *   raw observations -> scan(stepAgentLocus) -> dedup -> pairwise -> flatMap(diffContainer)
 *
 * Single-cursor exclusivity is an algebraic consequence of the stream:
 *   1. Each Instance has at most one `AttentionLocus` at any step.
 *   2. Moving between containers atomically emits `[evict(prev), focus(next)]`.
 *   3. Repeating identical observations emits zero duplicate frames.
 */

import {
  dedupStream,
  flatMapStream,
  pairwiseStream,
  pipeStream,
  scanStream,
  type PipeOperator,
  type StreamEmit,
} from "./stream-pipe.js";
import {
  isActiveWorkingPresenceVerb,
  type WorkingPresenceActor,
  type WorkingPresenceRecord,
  type WorkingPresenceVerb,
  type WorkingPresenceWaitingOn,
} from "./working-presence.js";

export type AttentionContainerKind = "channel" | "page";

export interface AttentionContainer {
  readonly kind: AttentionContainerKind;
  readonly id: string;
}

export interface AttentionLocus {
  readonly actor: WorkingPresenceActor;
  readonly container: AttentionContainer;
  readonly blockId?: string;
  readonly verb: WorkingPresenceVerb;
  readonly object?: string;
  readonly waitingOn?: WorkingPresenceWaitingOn;
  readonly since: number;
}

export type AgentAttentionInput =
  | {
      readonly kind: "focus";
      readonly actor: WorkingPresenceActor;
      readonly container: AttentionContainer;
      readonly blockId?: string;
      readonly verb: WorkingPresenceVerb;
      readonly object?: string;
      readonly waitingOn?: WorkingPresenceWaitingOn;
      readonly explicitSince?: number;
      readonly at: number;
      /**
       * Soft read observation (e.g. HTTP read boundary): never downgrades an active
       * writing/editing/tool/waiting locus on the same container & block to `"reading"`.
       */
      readonly softRead?: boolean;
      /** Fallback block when neither `blockId` nor a same-container prior block exists. */
      readonly fallbackBlockId?: string;
    }
  | {
      readonly kind: "rest";
      readonly actor?: WorkingPresenceActor;
      readonly container?: AttentionContainer;
      readonly blockId?: string;
      readonly at: number;
    }
  | {
      readonly kind: "leave";
      readonly container?: AttentionContainer;
      readonly at: number;
    };

export interface ContainerAttentionEvent {
  readonly container: AttentionContainer;
  readonly record: WorkingPresenceRecord;
}

interface AgentLocusStep {
  readonly locus: AttentionLocus | null;
  readonly at: number;
}

const INITIAL_STEP: AgentLocusStep = Object.freeze({ locus: null, at: 0 });

const BUSY_VERBS = new Set<string>(["writing", "editing", "tool", "waiting"]);

function sameAttentionContainer(
  a: AttentionContainer | undefined,
  b: AttentionContainer | undefined,
): boolean {
  return Boolean(a && b && a.kind === b.kind && a.id === b.id);
}

function sameWaitingOn(
  a: WorkingPresenceWaitingOn | undefined,
  b: WorkingPresenceWaitingOn | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.kind === b.kind && a.id === b.id;
}

function sameAttentionLocus(
  a: AttentionLocus | null,
  b: AttentionLocus | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.actor.kind === b.actor.kind &&
    a.actor.id === b.actor.id &&
    a.actor.name === b.actor.name &&
    sameAttentionContainer(a.container, b.container) &&
    a.blockId === b.blockId &&
    a.verb === b.verb &&
    a.object === b.object &&
    sameWaitingOn(a.waitingOn, b.waitingOn) &&
    a.since === b.since
  );
}

export function locusToWorkingPresenceRecord(locus: AttentionLocus): WorkingPresenceRecord {
  return {
    actor: locus.actor,
    verb: locus.verb,
    since: locus.since,
    ...(locus.blockId ? { blockId: locus.blockId } : {}),
    ...(locus.object ? { object: locus.object } : {}),
    ...(locus.waitingOn ? { waitingOn: locus.waitingOn } : {}),
  };
}

function resolveContinuousSince(
  prev: AttentionLocus | null,
  nextContainer: AttentionContainer,
  nextVerb: WorkingPresenceVerb,
  explicitSince: number | undefined,
  at: number,
): number {
  if (explicitSince !== undefined) return explicitSince;
  if (
    !prev ||
    !sameAttentionContainer(prev.container, nextContainer) ||
    !isActiveWorkingPresenceVerb(prev.verb) ||
    !isActiveWorkingPresenceVerb(nextVerb)
  ) {
    return at;
  }
  if ((prev.verb === "waiting") !== (nextVerb === "waiting")) {
    return at;
  }
  return prev.since;
}

function mergeActor(
  incoming: WorkingPresenceActor | undefined,
  previous: WorkingPresenceActor | undefined,
): WorkingPresenceActor | undefined {
  if (!incoming) return previous;
  const name = incoming.name ?? previous?.name;
  return {
    kind: incoming.kind,
    id: incoming.id,
    ...(name ? { name } : {}),
  };
}

/**
 * Pure fold step computing the single authoritative `AttentionLocus | null` for
 * one Agent Instance from its previous locus and next observation.
 */
function reduceAgentLocus(
  prev: AttentionLocus | null,
  input: AgentAttentionInput,
): AttentionLocus | null {
  if (input.kind === "leave") {
    if (input.container && prev && !sameAttentionContainer(prev.container, input.container)) {
      return prev;
    }
    return null;
  }

  if (input.kind === "rest") {
    if (input.container && prev && !sameAttentionContainer(prev.container, input.container)) {
      return prev;
    }
    const container = input.container ?? prev?.container;
    const actor = mergeActor(input.actor, prev?.actor);
    const sameTarget = prev && container ? sameAttentionContainer(prev.container, container) : false;
    const blockId = input.blockId ?? (sameTarget ? prev?.blockId : undefined);
    if (!actor || !container || !blockId) return null;
    return {
      actor,
      container,
      blockId,
      verb: "idle",
      since: input.at,
    };
  }

  const sameTarget = prev !== null && sameAttentionContainer(prev.container, input.container);
  if (
    input.softRead &&
    input.verb === "reading" &&
    sameTarget &&
    prev.blockId === input.blockId &&
    BUSY_VERBS.has(prev.verb)
  ) {
    return prev;
  }

  const actor = mergeActor(input.actor, prev?.actor) ?? input.actor;
  const blockId = input.blockId ?? (sameTarget ? prev.blockId : undefined) ?? input.fallbackBlockId;
  if (!isActiveWorkingPresenceVerb(input.verb)) {
    if (!blockId) return null;
    return {
      actor,
      container: input.container,
      blockId,
      verb: "idle",
      since: input.explicitSince ?? input.at,
    };
  }

  const since = resolveContinuousSince(prev, input.container, input.verb, input.explicitSince, input.at);
  return {
    actor,
    container: input.container,
    ...(blockId ? { blockId } : {}),
    verb: input.verb,
    ...(input.object ? { object: input.object } : {}),
    ...(input.verb === "waiting" && input.waitingOn ? { waitingOn: input.waitingOn } : {}),
    since,
  };
}

function stepAgentLocus(prev: AgentLocusStep, input: AgentAttentionInput): AgentLocusStep {
  return { locus: reduceAgentLocus(prev.locus, input), at: input.at };
}

function sameAgentLocusStep(a: AgentLocusStep, b: AgentLocusStep): boolean {
  return sameAttentionLocus(a.locus, b.locus);
}

function diffAgentLocusStep(
  pair: readonly [AgentLocusStep, AgentLocusStep],
): readonly ContainerAttentionEvent[] {
  const [prevStep, nextStep] = pair;
  const prev = prevStep.locus;
  const next = nextStep.locus;
  if (prev === null && next === null) return [];
  if (prev !== null && next === null) {
    return [
      {
        container: prev.container,
        record: { actor: prev.actor, verb: "idle", since: nextStep.at },
      },
    ];
  }
  if (prev !== null && next !== null && !sameAttentionContainer(prev.container, next.container)) {
    return [
      {
        container: prev.container,
        record: { actor: prev.actor, verb: "idle", since: nextStep.at },
      },
      {
        container: next.container,
        record: locusToWorkingPresenceRecord(next),
      },
    ];
  }
  return [
    {
      container: next!.container,
      record: locusToWorkingPresenceRecord(next!),
    },
  ];
}

export interface AgentAttentionStreamHandle {
  readonly push: StreamEmit<AgentAttentionInput>;
  readonly current: () => AttentionLocus | null;
}

/**
 * Instantiates a single Agent Instance's attention stream wired to `sink`
 * (`scan |> dedup |> pairwise |> flatMap(diffContainer)`), exposing its latest
 * `AttentionLocus | null` directly from the stream's scan step. Zero singletons.
 */
export function createAgentAttentionStream(
  sink: StreamEmit<ContainerAttentionEvent>,
): AgentAttentionStreamHandle {
  let latest: AttentionLocus | null = null;
  const tapLatest: PipeOperator<AgentLocusStep, AgentLocusStep> = (next) => (step) => {
    latest = step.locus;
    next(step);
  };
  const push = pipeStream(
    scanStream(stepAgentLocus, INITIAL_STEP),
    dedupStream(sameAgentLocusStep),
    tapLatest,
    pairwiseStream(INITIAL_STEP),
    flatMapStream(diffAgentLocusStep),
  )(sink);
  return {
    push,
    current: () => latest,
  };
}
