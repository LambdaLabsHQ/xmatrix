import {
  ifc_dsl_apply_authored_op,
  ifc_dsl_apply_verified_checkpoint,
  ifc_dsl_ingest_history_warmup,
  ifc_dsl_ingest_persistence_ack,
  ifc_dsl_ingest_runtime_projection,
  ifc_history_row_merge_decision,
  ifc_ime_reduce,
  ifc_live_anchor_rebase_mode,
  ifc_native_delete_start,
  ifc_op_fifo_can_commit,
  ifc_op_ledger_replay_decision,
  ifc_rebase_insert_pos,
  ifc_resolve_anchor_decision,
  ifc_stream_persisted_merge_decision,
  ifc_validate_live_token_pin,
} from "#mbt";
import { clampBi64, clampInt, i64, int, nat } from "./primitives.js";

const IFC_I64_MAX = 9_007_199_254_740_989n;
const IFC_INT_MAX = 999_999_999;
const ifcBi64 = (v: bigint) => clampBi64(v, 0n, IFC_I64_MAX);
const ifcNat = (v: number) => clampInt(v, 0, IFC_INT_MAX, 0);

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
    authored_body_hash: ifcBi64(s.authoredBodyHash),
    pending_op_count: ifcNat(s.pendingOpCount),
    active_ticket_id: ifcBi64(s.activeTicketId),
    committed_body_hash: ifcBi64(s.committedBodyHash),
    committed_version: ifcBi64(s.committedVersion),
    settled_op_count: ifcNat(s.settledOpCount),
    preview_body_hash: ifcBi64(s.previewBodyHash),
    warmup_version: ifcBi64(s.warmupVersion),
    acked_hint_seq: ifcBi64(s.ackedHintSeq),
    runtime_chip_tag: ifcNat(s.runtimeChipTag),
    low_branch_flag: s.lowBranchFlag,
    ime_candidate_hash: ifcBi64(s.imeCandidateHash),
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
    ifc_dsl_apply_authored_op(toMbtIfcState(state), ifcBi64(opBodyHash), opCommitNow) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslApplyVerifiedCheckpoint = (
  state: IfcDocState,
  checkpointBodyHash: bigint,
  checkpointVersion: bigint,
  checkpointSettledCount: number,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    ifc_dsl_apply_verified_checkpoint(
      toMbtIfcState(state),
      ifcBi64(checkpointBodyHash),
      ifcBi64(checkpointVersion),
      ifcNat(checkpointSettledCount),
    ) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslIngestHistoryWarmup = (
  state: IfcDocState,
  pageBodyHash: bigint,
  pageVersion: bigint,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    ifc_dsl_ingest_history_warmup(toMbtIfcState(state), ifcBi64(pageBodyHash), ifcBi64(pageVersion)) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslIngestPersistenceAck = (
  state: IfcDocState,
  ackSeq: bigint,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    ifc_dsl_ingest_persistence_ack(toMbtIfcState(state), ifcBi64(ackSeq)) as Parameters<typeof fromMbtIfcOutcome>[0],
  );

export const ifcDslIngestRuntimeProjection = (
  state: IfcDocState,
  chipTag: number,
  branchFlag: boolean,
  candidateHash: bigint,
): IfcStepOutcome =>
  fromMbtIfcOutcome(
    ifc_dsl_ingest_runtime_projection(
      toMbtIfcState(state),
      ifcNat(chipTag),
      branchFlag,
      ifcBi64(candidateHash),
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
): boolean => ifc_op_fifo_can_commit(hasPrev, OP_DISPOSITION_TO_CODE[prevDisposition]);

const OP_REPLAY_ACTIONS = ["idempotent_ack_skip", "drop_discarded", "keep_pending"] as const;

export const ifcOpLedgerReplayDecision = (i: {
  readonly opDisposition: IfcOpDisposition;
  readonly higherSeqSettled: boolean;
  readonly undoOccurredLater: boolean;
}): (typeof OP_REPLAY_ACTIONS)[number] =>
  OP_REPLAY_ACTIONS[
    ifc_op_ledger_replay_decision(
      OP_DISPOSITION_TO_CODE[i.opDisposition],
      i.higherSeqSettled,
      i.undoOccurredLater,
    )
  ] ?? "keep_pending";

export const ifcRebaseInsertPos = (
  localPos: number,
  remotePos: number,
  remoteLen: number,
): number => ifc_rebase_insert_pos(nat(localPos), nat(remotePos), nat(remoteLen));

const ANCHOR_DECISIONS = ["apply_at_anchor", "wait_causal_gap", "orphaned_pending"] as const;

export const ifcResolveAnchorDecision = (i: {
  readonly predecessorDiscarded: boolean;
  readonly anchorItemLive: boolean;
  readonly hasCausalDiff: boolean;
  readonly contextUniqueAndMatched: boolean;
  readonly targetSpanOverlapped: boolean;
}): (typeof ANCHOR_DECISIONS)[number] =>
  ANCHOR_DECISIONS[
    ifc_resolve_anchor_decision(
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
    ifc_live_anchor_rebase_mode(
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
}): number => ifc_native_delete_start(int(i.before), int(i.after), int(i.start), int(i.end), i.backward);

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
    ifc_validate_live_token_pin(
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
  const raw = ifc_ime_reduce(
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
  ifc_history_row_merge_decision(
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
  ifc_stream_persisted_merge_decision(
    i.hasLocal,
    i64(Math.max(0, i.localEntity)),
    i64(Math.max(0, i.localLive)),
    i.hasExplicitEntity,
    i64(Math.max(0, i.incomingEntity)),
    i.isTombstone,
  ) === 1
    ? "apply_persisted"
    : "ignore_stale";
