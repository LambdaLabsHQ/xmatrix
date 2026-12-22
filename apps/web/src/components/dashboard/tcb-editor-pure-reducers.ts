// @xmatrix-pure
/**
 * Strictly Pure Unidirectional Editor & Ledger Reducers (`tcb-editor-pure-reducers.ts`).
 *
 * Enforced at compile time by `scripts/check-unidirectional-ifc.mjs` (`analyzePurity`):
 *   - Zero `var`, zero variable/property/index mutation, zero mutating array/map methods.
 *   - Zero ambient clock/random/DOM/IO reads (all inputs are explicit immutable values).
 *   - Every state transition is a total pure function `reduce(prev, event) -> { next, effects }`.
 *   - All core safety decisions delegate to Z3-verified functions in `@xmatrix/core-mbt`
 *     and pure MoonBit helpers in `#mbt/ui_models`.
 */
import {
  ifcDslApplyAuthoredOp,
  ifcDslApplyVerifiedCheckpoint,
  ifcDslIngestHistoryWarmup,
  ifcDslIngestPersistenceAck,
  ifcDslIngestRuntimeProjection,
  ifcImeReduce,
  ifcOpFifoCanCommit,
  ifcOpLedgerReplayDecision,
  ifcRebaseInsertPos,
  ifcResolveAnchorDecision,
  ifcValidateLiveTokenPin,
  type IfcDocState,
  type IfcImeEventKind,
  type IfcImeState,
  type IfcOpDisposition,
  type IfcStepOutcome,
} from "@xmatrix/core-mbt";
import {
  tcbAnalyzeStaleSafeCompletion,
  tcbLedgerContextMatches,
  tcbPrepareSemanticLedger,
  tcbReduceImeEnvelopePlan,
} from "#mbt/ui_models";

// ============================================================================
// 0. Unified Pure Dispatcher over Z3-Proved IFC-DSL Kernel Reducers
// ============================================================================

export type UnidirectionalKernelEvent =
  | { readonly kind: "authored_op"; readonly opBodyHash: bigint; readonly opCommitNow: boolean }
  | {
      readonly kind: "verified_checkpoint";
      readonly checkpointBodyHash: bigint;
      readonly checkpointVersion: bigint;
      readonly checkpointSettledCount: number;
    }
  | { readonly kind: "history_warmup"; readonly pageBodyHash: bigint; readonly pageVersion: bigint }
  | { readonly kind: "persistence_ack"; readonly ackSeq: bigint }
  | {
      readonly kind: "runtime_projection";
      readonly chipTag: number;
      readonly branchFlag: boolean;
      readonly candidateHash: bigint;
    };

export function createInitialIfcDocState(): IfcDocState {
  return {
    authoredBodyHash: 0n,
    pendingOpCount: 0,
    activeTicketId: 0n,
    committedBodyHash: 0n,
    committedVersion: 0n,
    settledOpCount: 0,
    previewBodyHash: 0n,
    warmupVersion: 0n,
    ackedHintSeq: 0n,
    runtimeChipTag: 0,
    lowBranchFlag: false,
    imeCandidateHash: 0n,
  };
}

export function stepUnidirectionalKernel(
  state: IfcDocState,
  event: UnidirectionalKernelEvent,
): IfcStepOutcome {
  switch (event.kind) {
    case "authored_op":
      return ifcDslApplyAuthoredOp(state, event.opBodyHash, event.opCommitNow);
    case "verified_checkpoint":
      return ifcDslApplyVerifiedCheckpoint(
        state,
        event.checkpointBodyHash,
        event.checkpointVersion,
        event.checkpointSettledCount,
      );
    case "history_warmup":
      return ifcDslIngestHistoryWarmup(state, event.pageBodyHash, event.pageVersion);
    case "persistence_ack":
      return ifcDslIngestPersistenceAck(state, event.ackSeq);
    case "runtime_projection":
      return ifcDslIngestRuntimeProjection(
        state,
        event.chipTag,
        event.branchFlag,
        event.candidateHash,
      );
  }
}

// ============================================================================
// 1. Pure IME Composition Reducer (`reduce(prev, event) -> { next, effects }`)
// ============================================================================

export interface ImeEnvelopeState {
  readonly core: IfcImeState;
  readonly candidateText: string;
  readonly targetFrom: number;
  readonly targetTo: number;
  readonly userFocusGesturePending: boolean;
}

export type ImeEffect =
  | {
      readonly kind: "emit_authored_insert";
      readonly from: number;
      readonly to: number;
      readonly text: string;
      readonly sessionId: number;
    }
  | { readonly kind: "emit_history_intent"; readonly direction: "undo" | "redo" };

export interface ImeInputEvent {
  readonly kind: IfcImeEventKind | "user_focus_leave_gesture" | "history_intent" | "rebase_anchor";
  readonly isTrusted: boolean;
  readonly isComposing: boolean;
  readonly data: string | null;
  readonly targetFrom: number;
  readonly targetTo: number;
  readonly historyDirection?: "undo" | "redo";
}

export interface ImeReduceOutput {
  readonly next: ImeEnvelopeState;
  readonly effects: readonly ImeEffect[];
}

export function createInitialImeEnvelopeState(): ImeEnvelopeState {
  return {
    core: {
      phase: "idle",
      sessionId: 0,
      sessionCommitted: false,
      hasCandidate: false,
    },
    candidateText: "",
    targetFrom: 0,
    targetTo: 0,
    userFocusGesturePending: false,
  };
}

export function reduceImeEnvelope(
  prev: ImeEnvelopeState,
  event: ImeInputEvent,
): ImeReduceOutput {
  if (event.kind === "user_focus_leave_gesture") {
    return {
      next: { ...prev, userFocusGesturePending: event.isTrusted },
      effects: [],
    };
  }
  if (event.kind === "rebase_anchor") {
    if (prev.core.phase === "idle") return { next: prev, effects: [] };
    return {
      next: { ...prev, targetFrom: event.targetFrom, targetTo: event.targetTo },
      effects: [],
    };
  }
  if (event.kind === "history_intent") {
    if (!event.isTrusted || !event.historyDirection) return { next: prev, effects: [] };
    return {
      next: prev,
      effects: [{ kind: "emit_history_intent", direction: event.historyDirection }],
    };
  }

  const hasData = typeof event.data === "string" && event.data.length > 0;
  const reduced = ifcImeReduce(prev.core, {
    kind: event.kind,
    isTrusted: event.isTrusted,
    isComposing: event.isComposing,
    hasData,
    hasUserFocusGesture: prev.userFocusGesturePending,
  });
  const plan = tcbReduceImeEnvelopePlan(
    event.kind,
    event.isTrusted,
    hasData,
    event.data ?? "",
    prev.core.phase,
    reduced.next.phase,
    reduced.emitWrite,
    prev.candidateText,
    prev.targetFrom,
    prev.targetTo,
    event.targetFrom,
    event.targetTo,
    prev.userFocusGesturePending,
  );
  const effects: readonly ImeEffect[] = plan.emit_insert
    ? [
        {
          kind: "emit_authored_insert",
          from: prev.targetFrom,
          to: prev.targetTo,
          text: plan.insert_text,
          sessionId: prev.core.sessionId,
        },
      ]
    : [];
  return {
    next: {
      core: reduced.next,
      candidateText: plan.next_candidate_text,
      targetFrom: plan.next_target_from,
      targetTo: plan.next_target_to,
      userFocusGesturePending: plan.next_focus_gesture,
    },
    effects,
  };
}

// ============================================================================
// 2. Pure 4-Part LiveTokenPin Completion Planner
// ============================================================================

export interface LiveTokenPinInput {
  readonly itemDeleted: boolean;
  readonly startPos: number;
  readonly endPos: number;
  readonly firstItemMatches: boolean;
  readonly expectedTriggerText: string;
}

export interface PinnedCompletionPlan {
  readonly allowed: boolean;
  readonly verdict: ReturnType<typeof ifcValidateLiveTokenPin>;
  readonly replaceFrom: number;
  readonly replaceTo: number;
  readonly insertText: string;
}

export function planPinnedCompletion(
  pin: LiveTokenPinInput,
  currentSliceText: string,
  candidateReplacement: string,
): PinnedCompletionPlan {
  const triggerTextMatches = currentSliceText === pin.expectedTriggerText;
  const verdict = ifcValidateLiveTokenPin({
    itemDeleted: pin.itemDeleted,
    startPos: pin.startPos,
    endPos: pin.endPos,
    firstItemMatches: pin.firstItemMatches,
    triggerTextMatches,
  });
  if (verdict !== "allow_pinned_replace") {
    return {
      allowed: false,
      verdict,
      replaceFrom: pin.startPos,
      replaceTo: pin.startPos,
      insertText: "",
    };
  }
  return {
    allowed: true,
    verdict,
    replaceFrom: pin.startPos,
    replaceTo: pin.endPos,
    insertText: candidateReplacement,
  };
}

export interface StaleSafeCompletionPatch {
  readonly allowed: boolean;
  readonly verdict: ReturnType<typeof ifcValidateLiveTokenPin>;
  readonly start: number;
  readonly oldEnd: number;
  readonly insert: string;
  readonly nextText: string;
}

export function planStaleSafeCompletionPatch(
  currentDoc: string,
  baseDraft: string,
  proposedNext: string,
): StaleSafeCompletionPatch {
  const analysis = tcbAnalyzeStaleSafeCompletion(currentDoc, baseDraft, proposedNext);
  if (analysis.mode === "reject_noop" || analysis.mode === "reject_empty") {
    return {
      allowed: false,
      verdict: "reject_collapsed_or_invalid_span",
      start: 0,
      oldEnd: 0,
      insert: "",
      nextText: currentDoc,
    };
  }
  if (analysis.mode === "direct_insert") {
    return {
      allowed: true,
      verdict: "allow_pinned_replace",
      start: analysis.start_pos,
      oldEnd: analysis.end_pos,
      insert: analysis.replacement,
      nextText: proposedNext,
    };
  }
  const currentSlice = analysis.first_item_matches
    ? currentDoc.slice(analysis.start_pos, analysis.end_pos)
    : "";
  const pinned = planPinnedCompletion(
    {
      itemDeleted: analysis.item_deleted,
      startPos: analysis.start_pos,
      endPos: analysis.end_pos,
      firstItemMatches: analysis.first_item_matches,
      expectedTriggerText: analysis.trigger_token,
    },
    currentSlice,
    analysis.replacement,
  );
  if (!pinned.allowed) {
    return {
      allowed: false,
      verdict: pinned.verdict,
      start: analysis.mode === "pin_same" ? pinned.replaceFrom : 0,
      oldEnd: analysis.mode === "pin_same" ? pinned.replaceTo : 0,
      insert: "",
      nextText: currentDoc,
    };
  }
  return {
    allowed: true,
    verdict: pinned.verdict,
    start: pinned.replaceFrom,
    oldEnd: pinned.replaceTo,
    insert: pinned.insertText,
    nextText:
      currentDoc.slice(0, pinned.replaceFrom)
      + pinned.insertText
      + currentDoc.slice(pinned.replaceTo),
  };
}

// ============================================================================
// 3. Pure OpId Ledger + Cross-Base OT Rebase + Orphaned Predecessor Reducer
// ============================================================================

export interface SemanticInsertOp {
  readonly opId: string;
  readonly clientSeq: number;
  readonly prevOpId: string | null;
  readonly dependsOnOpId: string | null;
  readonly basePos: number;
  readonly insertText: string;
  readonly leftCtx: string;
  readonly rightCtx: string;
  readonly anchorItemLive: boolean;
}

export interface SettledOpEntry {
  readonly opId: string;
  readonly disposition: IfcOpDisposition;
  readonly appliedVersion: number;
}

export interface RemoteInsertDiff {
  readonly pos: number;
  readonly text: string;
}

export interface OpRebaseOutcome {
  readonly status: "applied" | "idempotent_skip" | "dropped_discarded" | "blocked_fifo" | "orphaned_pending";
  readonly nextDoc: string;
  readonly nextVersion: number;
  readonly nextSettled: readonly SettledOpEntry[];
  readonly orphanedOp: SemanticInsertOp | null;
}

export function applySemanticInsertWithLedger(input: {
  readonly currentDoc: string;
  readonly currentVersion: number;
  readonly settled: readonly SettledOpEntry[];
  readonly op: SemanticInsertOp;
  readonly remoteDiffsSinceBase: readonly RemoteInsertDiff[];
  readonly hasCausalDiff: boolean;
  readonly targetSpanOverlapped: boolean;
  readonly undoOccurredLater: boolean;
}): OpRebaseOutcome {
  const prep = tcbPrepareSemanticLedger(
    input.op.opId,
    input.op.prevOpId ?? undefined,
    input.op.dependsOnOpId ?? undefined,
    input.settled.map((entry) => entry.opId),
    input.settled.map((entry) => entry.disposition),
  );
  const replayAction = ifcOpLedgerReplayDecision({
    opDisposition: prep.existing_disp as IfcOpDisposition,
    higherSeqSettled: prep.higher_seq_settled,
    undoOccurredLater: input.undoOccurredLater,
  });

  if (replayAction === "idempotent_ack_skip") {
    return {
      status: "idempotent_skip",
      nextDoc: input.currentDoc,
      nextVersion: input.currentVersion,
      nextSettled: input.settled,
      orphanedOp: null,
    };
  }
  if (replayAction === "drop_discarded") {
    return {
      status: "dropped_discarded",
      nextDoc: input.currentDoc,
      nextVersion: input.currentVersion,
      nextSettled: input.settled,
      orphanedOp: null,
    };
  }

  const fifoOk = ifcOpFifoCanCommit(
    input.op.prevOpId !== null,
    prep.prev_disp as IfcOpDisposition,
  );
  if (!fifoOk) {
    return {
      status: "blocked_fifo",
      nextDoc: input.currentDoc,
      nextVersion: input.currentVersion,
      nextSettled: input.settled,
      orphanedOp: null,
    };
  }

  const transformedPos = input.remoteDiffsSinceBase.reduce(
    (pos, diff) => ifcRebaseInsertPos(pos, diff.pos, diff.text.length),
    input.op.basePos,
  );
  const contextUniqueAndMatched = tcbLedgerContextMatches(
    input.currentDoc,
    transformedPos,
    input.op.leftCtx,
    input.op.rightCtx,
  );
  const anchorDecision = ifcResolveAnchorDecision({
    predecessorDiscarded: prep.predecessor_discarded,
    anchorItemLive: input.op.anchorItemLive && !prep.predecessor_discarded,
    hasCausalDiff: input.hasCausalDiff,
    contextUniqueAndMatched,
    targetSpanOverlapped: input.targetSpanOverlapped,
  });

  if (anchorDecision !== "apply_at_anchor") {
    return {
      status: "orphaned_pending",
      nextDoc: input.currentDoc,
      nextVersion: input.currentVersion,
      nextSettled: input.settled,
      orphanedOp: input.op,
    };
  }

  const nextDoc =
    input.currentDoc.slice(0, transformedPos)
    + input.op.insertText
    + input.currentDoc.slice(transformedPos);
  const nextVersion = input.currentVersion + 1;
  const disposition: IfcOpDisposition =
    input.remoteDiffsSinceBase.length > 0 ? "rebased_and_applied" : "applied";
  const nextSettled: readonly SettledOpEntry[] = [
    ...input.settled.filter((e) => e.opId !== input.op.opId),
    { opId: input.op.opId, disposition, appliedVersion: nextVersion },
  ];

  return {
    status: "applied",
    nextDoc,
    nextVersion,
    nextSettled,
    orphanedOp: null,
  };
}
