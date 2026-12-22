/**
 * Pure functional stream pipeline for a single Agent Instance's attention.
 *
 * Each Agent Instance owns its own independent pipeline composed via `pipeStream`
 * (no global singleton, no state machine, no `seq` counter):
 *   raw observations -> scan(stepAgentLocus) -> dedup -> pairwise -> flatMap(diffContainer)
 */

import {
  buildAttentionDiffEventsJson,
  finalizeAttentionLocusJson,
  locusToWorkingPresenceRecordJson,
  prepareAttentionStepJson,
  sameAttentionLocusJson,
} from "#mbt/page_presence_contracts";
import {
  attentionClassifyLocusDiff,
  attentionDecideFocus,
  attentionDecideRest,
  attentionLeaveKeepsPrev,
  attentionResolveCharSpanMode,
} from "@xmatrix/core-mbt";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";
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
      readonly softRead?: boolean;
      readonly fallbackBlockId?: string;
    }
  | {
      readonly kind: "rest";
      readonly actor?: WorkingPresenceActor;
      readonly container?: AttentionContainer;
      readonly blockId?: string;
      readonly charOffset?: number;
      readonly charEnd?: number;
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

export function locusToWorkingPresenceRecord(locus: AttentionLocus): WorkingPresenceRecord {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(locusToWorkingPresenceRecordJson(encodeMbtSentinelJson(locus))) as WorkingPresenceRecord,
  );
}

interface PreparedAttentionStep {
  kind: "focus" | "rest" | "leave";
  hasPrev: boolean;
  hasInputContainer: boolean;
  sameInputContainer: boolean;
  sameTarget?: boolean;
  sameBlock?: boolean;
  sameResolvedBlock?: boolean;
  hasResolvedActor?: boolean;
  hasResolvedContainer?: boolean;
  hasResolvedBlock?: boolean;
  hasInputOffset?: boolean;
  prevVerb?: string;
  prevSince?: number;
  nextVerb?: string;
  sameObject?: boolean;
  softRead?: boolean;
  allowCrossContainerReturn?: boolean;
  explicitSince?: number;
  at?: number;
}

/**
 * Pure fold step computing the single authoritative `AttentionLocus | null` for
 * one Agent Instance via the Z3-proved `@xmatrix/core-mbt` attention algebra.
 */
function reduceAgentLocus(
  prev: AttentionLocus | null,
  input: AgentAttentionInput,
): AttentionLocus | null {
  const prevJson = encodeMbtSentinelJson(prev);
  const inputJson = encodeMbtSentinelJson(input);
  const preparedJson = prepareAttentionStepJson(prevJson, inputJson);
  const prep = JSON.parse(preparedJson) as PreparedAttentionStep;

  if (prep.kind === "leave") {
    return attentionLeaveKeepsPrev(prep.hasPrev, prep.hasInputContainer, prep.sameInputContainer) ? prev : null;
  }

  if (prep.kind === "rest") {
    const decision = attentionDecideRest({
      hasPrev: prep.hasPrev,
      hasInputContainer: prep.hasInputContainer,
      sameContainer: prep.sameInputContainer,
      allowCrossContainerReturn: Boolean(prep.allowCrossContainerReturn),
      hasResolvedActor: Boolean(prep.hasResolvedActor),
      hasResolvedContainer: Boolean(prep.hasResolvedContainer),
      hasResolvedBlock: Boolean(prep.hasResolvedBlock),
    });
    if (decision === "keep_prev") return prev;
    if (decision === "clear") return null;
    const mode = attentionResolveCharSpanMode({
      hasInputOffset: Boolean(prep.hasInputOffset),
      sameResolvedBlock: Boolean(prep.sameResolvedBlock),
      nextVerb: "idle",
    });
    return unshieldLoneSurrogatesInValue(
      JSON.parse(
        finalizeAttentionLocusJson(prevJson, inputJson, preparedJson, "idle", prep.at ?? input.at, false, mode),
      ) as AttentionLocus,
    );
  }

  const nextVerb = prep.nextVerb ?? "idle";
  const decision = attentionDecideFocus({
    hasPrev: prep.hasPrev,
    sameContainer: Boolean(prep.sameTarget),
    sameBlock: Boolean(prep.sameBlock),
    prevVerb: prep.prevVerb ?? "idle",
    prevSince: prep.prevSince ?? 0,
    nextVerb,
    sameObject: Boolean(prep.sameObject),
    softRead: Boolean(prep.softRead),
    hasResolvedBlock: Boolean(prep.hasResolvedBlock),
    explicitSince: prep.explicitSince,
    at: prep.at ?? input.at,
  });
  if (decision.action === "keep_prev") return prev;
  if (decision.action === "clear") return null;
  const mode = attentionResolveCharSpanMode({
    hasInputOffset: Boolean(prep.hasInputOffset),
    sameResolvedBlock: Boolean(prep.sameResolvedBlock),
    nextVerb,
  });
  const emitVerb = decision.action === "emit_idle" ? "idle" : nextVerb;
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      finalizeAttentionLocusJson(
        prevJson,
        inputJson,
        preparedJson,
        emitVerb,
        decision.since,
        Boolean(decision.keepWaitingOn),
        mode,
      ),
    ) as AttentionLocus,
  );
}

function stepAgentLocus(prev: AgentLocusStep, input: AgentAttentionInput): AgentLocusStep {
  return { locus: reduceAgentLocus(prev.locus, input), at: input.at };
}

function sameAgentLocusStep(a: AgentLocusStep, b: AgentLocusStep): boolean {
  if (a.locus === b.locus) return true;
  return sameAttentionLocusJson(encodeMbtSentinelJson(a.locus), encodeMbtSentinelJson(b.locus));
}

function diffAgentLocusStep(
  pair: readonly [AgentLocusStep, AgentLocusStep],
): readonly ContainerAttentionEvent[] {
  const [prevStep, nextStep] = pair;
  const prev = prevStep.locus;
  const next = nextStep.locus;
  const sameContainer = Boolean(
    prev && next && prev.container.kind === next.container.kind && prev.container.id === next.container.id,
  );
  const diff = attentionClassifyLocusDiff(prev !== null, next !== null, sameContainer);
  if (diff === "noop") return [];
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      buildAttentionDiffEventsJson(
        encodeMbtSentinelJson(prev),
        encodeMbtSentinelJson(next),
        nextStep.at,
        diff,
      ),
    ) as ContainerAttentionEvent[],
  );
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
