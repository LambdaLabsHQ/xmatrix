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
  attentionClassifyLocusDiff,
  attentionDecideFocus,
  attentionDecideRest,
  attentionLeaveKeepsPrev,
  attentionResolveCharSpanMode,
} from "@xmatrix/core-mbt";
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
  readonly charOffset?: number;
  readonly charEnd?: number;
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
      readonly charOffset?: number;
      readonly charEnd?: number;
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
      readonly charOffset?: number;
      readonly charEnd?: number;
      /** True when an Agent finishes Page work and returns to rest on its host Channel. */
      readonly allowCrossContainerReturn?: boolean;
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
    a.charOffset === b.charOffset &&
    a.charEnd === b.charEnd &&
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
    ...(locus.charOffset !== undefined ? { charOffset: locus.charOffset } : {}),
    ...(locus.charEnd !== undefined ? { charEnd: locus.charEnd } : {}),
    ...(locus.object ? { object: locus.object } : {}),
    ...(locus.waitingOn ? { waitingOn: locus.waitingOn } : {}),
  };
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

function samePhaseObject(
  prevVerb: WorkingPresenceVerb | undefined,
  prevObject: string | undefined,
  nextVerb: WorkingPresenceVerb,
  nextObject: string | undefined,
): boolean {
  if (prevObject === nextObject) return true;
  // Late detail enrichment on the same active tool (`"Read"` -> `"Read · dock.tsx"`) keeps the tool's start time.
  if (
    prevVerb === "tool"
    && nextVerb === "tool"
    && Boolean(prevObject)
    && Boolean(nextObject)
    && nextObject!.startsWith(`${prevObject} · `)
  ) {
    return true;
  }
  return false;
}

function resolveLocusCharSpan(
  prev: AttentionLocus | null,
  sameTarget: boolean,
  blockId: string | undefined,
  inputOffset: number | undefined,
  inputEnd: number | undefined,
  nextVerb: WorkingPresenceVerb,
): { readonly charOffset?: number; readonly charEnd?: number } {
  const sameResolvedBlock = sameTarget && prev !== null && prev.blockId === blockId;
  const mode = attentionResolveCharSpanMode({
    hasInputOffset: inputOffset !== undefined,
    sameResolvedBlock,
    nextVerb,
  });
  if (mode === "clear") return {};
  if (mode === "use_input") {
    return {
      charOffset: inputOffset,
      ...(inputEnd !== undefined ? { charEnd: inputEnd } : {}),
    };
  }
  return {
    ...(prev?.charOffset !== undefined ? { charOffset: prev.charOffset } : {}),
    ...(prev?.charEnd !== undefined ? { charEnd: prev.charEnd } : {}),
  };
}

/**
 * Pure fold step computing the single authoritative `AttentionLocus | null` for
 * one Agent Instance via the Z3-proved `@xmatrix/core-mbt` attention algebra.
 */
function reduceAgentLocus(
  prev: AttentionLocus | null,
  input: AgentAttentionInput,
): AttentionLocus | null {
  if (input.kind === "leave") {
    const sameContainer = sameAttentionContainer(prev?.container, input.container);
    return attentionLeaveKeepsPrev(prev !== null, input.container !== undefined, sameContainer) ? prev : null;
  }

  if (input.kind === "rest") {
    const sameInputContainer = sameAttentionContainer(prev?.container, input.container);
    const container = input.container ?? prev?.container;
    const actor = mergeActor(input.actor, prev?.actor);
    const sameTarget = sameAttentionContainer(prev?.container, container);
    const blockId = input.blockId ?? (sameTarget ? prev?.blockId : undefined);
    const decision = attentionDecideRest({
      hasPrev: prev !== null,
      hasInputContainer: input.container !== undefined,
      sameContainer: sameInputContainer,
      allowCrossContainerReturn: Boolean(input.allowCrossContainerReturn),
      hasResolvedActor: actor !== undefined,
      hasResolvedContainer: container !== undefined,
      hasResolvedBlock: blockId !== undefined,
    });
    if (decision === "keep_prev") return prev;
    if (decision === "clear") return null;
    return {
      actor: actor!,
      container: container!,
      blockId: blockId!,
      ...resolveLocusCharSpan(prev, sameTarget, blockId, input.charOffset, input.charEnd, "idle"),
      verb: "idle",
      since: input.at,
    };
  }

  const sameTarget = prev !== null && sameAttentionContainer(prev.container, input.container);
  const actor = mergeActor(input.actor, prev?.actor) ?? input.actor;
  const blockId = input.blockId ?? (sameTarget ? prev.blockId : undefined) ?? input.fallbackBlockId;
  const sameObject = prev !== null && samePhaseObject(prev.verb, prev.object, input.verb, input.object);
  const decision = attentionDecideFocus({
    hasPrev: prev !== null,
    sameContainer: sameTarget,
    sameBlock: prev !== null && prev.blockId === input.blockId,
    prevVerb: prev?.verb ?? "idle",
    prevSince: prev?.since ?? 0,
    nextVerb: input.verb,
    sameObject,
    softRead: Boolean(input.softRead),
    hasResolvedBlock: blockId !== undefined,
    explicitSince: input.explicitSince,
    at: input.at,
  });
  if (decision.action === "keep_prev") return prev;
  if (decision.action === "clear") return null;
  const charSpan = resolveLocusCharSpan(prev, sameTarget, blockId, input.charOffset, input.charEnd, input.verb);
  if (decision.action === "emit_idle") {
    return {
      actor,
      container: input.container,
      blockId: blockId!,
      ...charSpan,
      verb: "idle",
      since: decision.since,
    };
  }
  return {
    actor,
    container: input.container,
    ...(blockId ? { blockId } : {}),
    ...charSpan,
    verb: input.verb,
    ...(input.object ? { object: input.object } : {}),
    ...(decision.keepWaitingOn && input.waitingOn ? { waitingOn: input.waitingOn } : {}),
    since: decision.since,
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
  const diff = attentionClassifyLocusDiff(
    prev !== null,
    next !== null,
    sameAttentionContainer(prev?.container, next?.container),
  );
  if (diff === "noop") return [];
  if (diff === "evict_prev") {
    return [
      {
        container: prev!.container,
        record: { actor: prev!.actor, verb: "idle", since: nextStep.at },
      },
    ];
  }
  if (diff === "evict_and_focus") {
    return [
      {
        container: prev!.container,
        record: { actor: prev!.actor, verb: "idle", since: nextStep.at },
      },
      {
        container: next!.container,
        record: locusToWorkingPresenceRecord(next!),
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
