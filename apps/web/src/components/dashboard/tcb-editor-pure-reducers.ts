// @xmatrix-pure
/**
 * Strictly Pure Unidirectional Editor & Ledger Reducers (`tcb-editor-pure-reducers.ts`).
 *
 * Enforced at compile time by `scripts/check-unidirectional-ifc.mjs` (`analyzePurity`):
 *   - Zero `var`, zero variable/property/index mutation, zero mutating array/map methods.
 *   - Zero ambient clock/random/DOM/IO reads (all inputs are explicit immutable values).
 *   - Every state transition is a total pure function `reduce(prev, event) -> { next, effects }`.
 *   - All core safety decisions delegate to Z3-verified functions in `@xmatrix/core-mbt`.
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
  | { readonly kind: "runtime_projection"; readonly chipTag: number; readonly branchFlag: boolean; readonly candidateHash: bigint };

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
  readonly anchorOrphaned: boolean;
}

export type ImeEffect =
  | { readonly kind: "emit_authored_insert"; readonly from: number; readonly to: number; readonly text: string; readonly sessionId: number }
  | { readonly kind: "emit_orphaned_pending"; readonly text: string; readonly sessionId: number; readonly reason: "anchor_deleted" }
  | { readonly kind: "emit_history_intent"; readonly direction: "undo" | "redo" };

export interface ImeInputEvent {
  readonly kind: IfcImeEventKind | "user_focus_leave_gesture" | "history_intent" | "anchor_conflict";
  readonly isTrusted: boolean;
  readonly isComposing: boolean;
  readonly data: string | null;
  readonly targetFrom: number;
  readonly targetTo: number;
  readonly historyDirection?: "undo" | "redo";
  readonly anchorItemLive?: boolean;
  readonly targetSpanOverlapped?: boolean;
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
    anchorOrphaned: false,
  };
}

export function reduceImeEnvelope(
  prev: ImeEnvelopeState,
  event: ImeInputEvent,
): ImeReduceOutput {
  if (event.kind === "user_focus_leave_gesture") {
    return {
      next: {
        ...prev,
        userFocusGesturePending: event.isTrusted,
      },
      effects: [],
    };
  }

  if (event.kind === "anchor_conflict") {
    if (prev.core.phase === "idle") {
      return { next: prev, effects: [] };
    }
    const anchorItemLive = event.anchorItemLive === true;
    const targetSpanOverlapped = event.targetSpanOverlapped === true;
    const decision = ifcResolveAnchorDecision({
      predecessorDiscarded: false,
      anchorItemLive,
      hasCausalDiff: true,
      contextUniqueAndMatched: anchorItemLive && !targetSpanOverlapped,
      targetSpanOverlapped,
    });
    return {
      next: {
        ...prev,
        targetFrom: event.targetFrom,
        targetTo: event.targetTo,
        anchorOrphaned: prev.anchorOrphaned || decision !== "apply_at_anchor",
      },
      effects: [],
    };
  }

  if (event.kind === "history_intent") {
    if (!event.isTrusted || !event.historyDirection) {
      return { next: prev, effects: [] };
    }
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

  const nextCandidateText =
    event.kind === "composition_cancel"
      ? ""
      : event.kind === "composition_start"
        ? ""
        : event.kind === "composition_update" && event.isTrusted
          ? (event.data ?? "")
          : reduced.next.phase === "idle"
            ? ""
            : prev.candidateText;

  const startsNewSession =
    (event.kind === "composition_start" || prev.core.phase === "idle") && event.isTrusted;
  const nextTargetFrom = startsNewSession ? event.targetFrom : prev.targetFrom;
  const nextTargetTo = startsNewSession ? event.targetTo : prev.targetTo;
  const nextAnchorOrphaned =
    startsNewSession || reduced.next.phase === "idle" ? false : prev.anchorOrphaned;

  const committedText =
    event.kind === "composition_end" && event.isTrusted && hasData
      ? (event.data ?? prev.candidateText)
      : prev.candidateText;

  const effects: readonly ImeEffect[] =
    reduced.emitWrite && committedText.length > 0
      ? prev.anchorOrphaned
        ? [
            {
              kind: "emit_orphaned_pending",
              text: committedText,
              sessionId: prev.core.sessionId,
              reason: "anchor_deleted",
            },
          ]
        : [
            {
              kind: "emit_authored_insert",
              from: prev.targetFrom,
              to: prev.targetTo,
              text: committedText,
              sessionId: prev.core.sessionId,
            },
          ]
      : [];

  return {
    next: {
      core: reduced.next,
      candidateText: nextCandidateText,
      targetFrom: nextTargetFrom,
      targetTo: nextTargetTo,
      userFocusGesturePending: event.kind === "blur" ? false : prev.userFocusGesturePending,
      anchorOrphaned: nextAnchorOrphaned,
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

function commonPrefixLenRange(a: string, b: string, lo: number, hi: number): number {
  if (lo >= hi) return lo;
  const mid = Math.floor((lo + hi + 1) / 2);
  if (a.slice(lo, mid) === b.slice(lo, mid)) {
    return commonPrefixLenRange(a, b, mid, hi);
  }
  return commonPrefixLenRange(a, b, lo, mid - 1);
}

function commonPrefixLen(a: string, b: string): number {
  return commonPrefixLenRange(a, b, 0, Math.min(a.length, b.length));
}

function commonSuffixLenRange(a: string, b: string, lo: number, hi: number): number {
  if (lo >= hi) return lo;
  const mid = Math.floor((lo + hi + 1) / 2);
  if (a.slice(a.length - mid, a.length - lo) === b.slice(b.length - mid, b.length - lo)) {
    return commonSuffixLenRange(a, b, mid, hi);
  }
  return commonSuffixLenRange(a, b, lo, mid - 1);
}

function commonSuffixLen(a: string, b: string, prefixLen: number): number {
  const maxSuffix = Math.max(0, Math.min(a.length - prefixLen, b.length - prefixLen));
  return commonSuffixLenRange(a, b, 0, maxSuffix);
}

function tokenStartBackwardRange(text: string, lo: number, hi: number): number {
  if (lo >= hi) return hi;
  const mid = Math.floor((lo + hi) / 2);
  if (!/\s/u.test(text.slice(mid, hi))) {
    return tokenStartBackwardRange(text, lo, mid);
  }
  return tokenStartBackwardRange(text, mid + 1, hi);
}

function tokenStartBackward(text: string, idx: number): number {
  if (idx <= 0 || /\s/u.test(text[idx - 1] ?? "")) return idx;
  return tokenStartBackwardRange(text, 0, Math.min(idx, text.length));
}

function tokenEndForwardRange(text: string, lo: number, hi: number): number {
  if (lo >= hi) return lo;
  const mid = Math.floor((lo + hi + 1) / 2);
  if (!/\s/u.test(text.slice(lo, mid))) {
    return tokenEndForwardRange(text, mid, hi);
  }
  return tokenEndForwardRange(text, lo, mid - 1);
}

function tokenEndForward(text: string, idx: number): number {
  if (idx >= text.length || /\s/u.test(text[idx] ?? "")) return idx;
  return tokenEndForwardRange(text, Math.max(0, idx), text.length);
}

/**
 * Pure stale-safe completion planner (fixes Flow/Memory stale completion overwrite).
 * Given live editor text `currentDoc`, the `baseDraft` snapshot from which completion
 * computed `proposedNext`, computes the narrow enclosing trigger token diff
 * `(baseDraft -> proposedNext)` and pins it against `currentDoc` via Z3-verified
 * `planPinnedCompletion`.
 *
 * If `currentDoc` has advanced with newly typed prose (e.g. `"保留新写入的正文 @antigrav"`
 * while `baseDraft` was `"@antigrav"` and `proposedNext` is `"@antigravity"`):
 *   - Replaces ONLY the pinned trigger token -> `"保留新写入的正文 @antigravity"`.
 *   - If the trigger token was deleted or cannot be uniquely located -> fails closed
 *     and returns `currentDoc` verbatim (zero prose loss).
 */
export function planStaleSafeCompletionPatch(
  currentDoc: string,
  baseDraft: string,
  proposedNext: string,
): StaleSafeCompletionPatch {
  if (currentDoc === proposedNext) {
    return {
      allowed: false,
      verdict: "reject_collapsed_or_invalid_span",
      start: 0,
      oldEnd: 0,
      insert: "",
      nextText: currentDoc,
    };
  }
  const rawPrefix = commonPrefixLen(baseDraft, proposedNext);
  const rawSuffix = commonSuffixLen(baseDraft, proposedNext, rawPrefix);
  const rawBaseOldEnd = baseDraft.length - rawSuffix;
  const tokenStart = tokenStartBackward(baseDraft, rawPrefix);
  const tokenEnd = tokenEndForward(baseDraft, rawBaseOldEnd);
  const nextTokenEnd = proposedNext.length - (baseDraft.length - tokenEnd);
  const triggerToken = baseDraft.slice(tokenStart, tokenEnd);
  const replacement = proposedNext.slice(tokenStart, Math.max(tokenStart, nextTokenEnd));

  if (currentDoc === baseDraft) {
    if (tokenStart === tokenEnd) {
      return {
        allowed: true,
        verdict: "allow_pinned_replace",
        start: rawPrefix,
        oldEnd: rawBaseOldEnd,
        insert: proposedNext.slice(rawPrefix, proposedNext.length - rawSuffix),
        nextText: proposedNext,
      };
    }
    const pinned = planPinnedCompletion(
      {
        itemDeleted: false,
        startPos: tokenStart,
        endPos: tokenEnd,
        firstItemMatches: true,
        expectedTriggerText: triggerToken,
      },
      currentDoc.slice(tokenStart, tokenEnd),
      replacement,
    );
    return {
      allowed: pinned.allowed,
      verdict: pinned.verdict,
      start: pinned.replaceFrom,
      oldEnd: pinned.replaceTo,
      insert: pinned.insertText,
      nextText: pinned.allowed
        ? currentDoc.slice(0, pinned.replaceFrom) + pinned.insertText + currentDoc.slice(pinned.replaceTo)
        : currentDoc,
    };
  }

  // `currentDoc` diverged from `baseDraft`: NEVER diff `currentDoc` against stale `proposedNext`!
  // Only replace the trigger token if it is non-empty and uniquely anchored in `currentDoc`.
  if (triggerToken.length === 0) {
    return {
      allowed: false,
      verdict: "reject_collapsed_or_invalid_span",
      start: 0,
      oldEnd: 0,
      insert: "",
      nextText: currentDoc,
    };
  }
  const firstIdx = currentDoc.indexOf(triggerToken);
  // Keep the search forward on long repetitive drafts. A second match can overlap the first.
  const uniquelyMatched = firstIdx >= 0 && currentDoc.indexOf(triggerToken, firstIdx + 1) === -1;
  const startPos = uniquelyMatched ? firstIdx : 0;
  const endPos = uniquelyMatched ? firstIdx + triggerToken.length : 0;
  const pinned = planPinnedCompletion(
    {
      itemDeleted: firstIdx < 0,
      startPos,
      endPos,
      firstItemMatches: uniquelyMatched,
      expectedTriggerText: triggerToken,
    },
    uniquelyMatched ? currentDoc.slice(startPos, endPos) : "",
    replacement,
  );
  if (!pinned.allowed) {
    return {
      allowed: false,
      verdict: pinned.verdict,
      start: 0,
      oldEnd: 0,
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

function findSettled(
  settled: readonly SettledOpEntry[],
  opId: string,
): SettledOpEntry | undefined {
  return settled.find((entry) => entry.opId === opId);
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
  const existing = findSettled(input.settled, input.op.opId);
  const existingDisp: IfcOpDisposition = existing?.disposition ?? "unsettled";
  const higherSeqSettled = input.settled.some((e) => e.disposition === "applied" || e.disposition === "rebased_and_applied");
  const replayAction = ifcOpLedgerReplayDecision({
    opDisposition: existingDisp,
    higherSeqSettled,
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

  // Strict FIFO check against predecessor opId
  const prevEntry = input.op.prevOpId ? findSettled(input.settled, input.op.prevOpId) : undefined;
  const fifoOk = ifcOpFifoCanCommit(
    input.op.prevOpId !== null,
    prevEntry?.disposition ?? "unsettled",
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

  // Causal dependency check: if op depends on an earlier op that was explicitly discarded by user,
  // its anchor is gone (even in same CRDT lineage!) -> MUST fail closed to orphaned_pending.
  const depEntry = input.op.dependsOnOpId ? findSettled(input.settled, input.op.dependsOnOpId) : undefined;
  const predecessorDiscarded = depEntry?.disposition === "discarded_by_user";

  // Transform basePos through remote insert diffs via Z3-proved TP1 `ifcRebaseInsertPos`
  const transformedPos = input.remoteDiffsSinceBase.reduce(
    (pos, diff) => ifcRebaseInsertPos(pos, diff.pos, diff.text.length),
    input.op.basePos,
  );

  const leftSlice =
    transformedPos >= input.op.leftCtx.length
      ? input.currentDoc.slice(transformedPos - input.op.leftCtx.length, transformedPos)
      : "";
  const rightSlice = input.currentDoc.slice(transformedPos, transformedPos + input.op.rightCtx.length);
  const contextUniqueAndMatched =
    transformedPos <= input.currentDoc.length
    && leftSlice === input.op.leftCtx
    && rightSlice === input.op.rightCtx;

  const anchorDecision = ifcResolveAnchorDecision({
    predecessorDiscarded,
    anchorItemLive: input.op.anchorItemLive && !predecessorDiscarded,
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
