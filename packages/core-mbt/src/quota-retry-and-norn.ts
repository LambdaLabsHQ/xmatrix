import {
  norn_answer_gate,
  norn_broke_handoff_gate,
  norn_multi_block_partition,
  norn_question_ask_gate,
  quota_recovery_route,
  quota_retry_decide_choice,
  quota_retry_evaluate_readiness,
  startup_failure_wake_gate,
  startup_notice_plan,
  unanswered_start_verdict,
} from "#mbt";
import { nat } from "./primitives.js";

// --- Quota retry state machine, startup failure policy & Norn request policy ---

const QUOTA_RETRY_STATES = ["offered", "waiting", "dispatching", "dispatched", "cancelled"] as const;
export type QuotaRetryStateName = (typeof QUOTA_RETRY_STATES)[number];
const QUOTA_RETRY_STATE_CODES: Record<QuotaRetryStateName, number> = {
  offered: 0, waiting: 1, dispatching: 2, dispatched: 3, cancelled: 4,
};
const QUOTA_RECOVERY_ROUTES = ["resume_alt_model", "handoff_successor", "offer_wait"] as const;

export function quotaRetryDecideChoice(
  state: QuotaRetryStateName,
  action: "wait" | "cancel" | "check",
): {
  readonly nextState: QuotaRetryStateName;
  readonly httpStatus: 202 | 409;
  readonly scheduleCheck: boolean;
  readonly reconcileDispatch: boolean;
} {
  const raw = quota_retry_decide_choice(QUOTA_RETRY_STATE_CODES[state], action === "cancel" ? 1 : action === "check" ? 2 : 0) as {
    next_state: number; http_status: number; schedule_check: boolean; reconcile_dispatch: boolean;
  };
  return {
    nextState: QUOTA_RETRY_STATES[raw.next_state] ?? state,
    httpStatus: raw.http_status === 409 ? 409 : 202,
    scheduleCheck: raw.schedule_check,
    reconcileDispatch: raw.reconcile_dispatch,
  };
}

export function quotaRetryEvaluateReadiness(i: {
  readonly quotaOpen: boolean;
  readonly newerThanFence: boolean;
  readonly modelUsedUp: boolean;
  readonly accountOpen: boolean;
  readonly holdExpired?: boolean;
}): { readonly ready: boolean; readonly doorbell: boolean } {
  return quota_retry_evaluate_readiness(
    i.quotaOpen, i.newerThanFence, i.modelUsedUp, i.accountOpen, i.holdExpired ?? false,
  ) as { ready: boolean; doorbell: boolean };
}

export function quotaRecoveryRoute(i: {
  readonly isModelScoped: boolean;
  readonly hasAltModel: boolean;
  readonly hasSuccessor: boolean;
  readonly sourceSleeping: boolean;
}): {
  readonly route: (typeof QUOTA_RECOVERY_ROUTES)[number];
  readonly emitHandoff: boolean;
  readonly stopSourceFirst: boolean;
  readonly allowSourceWake: boolean;
  readonly autoSchedule: boolean;
} {
  const raw = quota_recovery_route(i.isModelScoped, i.hasAltModel, i.hasSuccessor, i.sourceSleeping) as {
    route_code: number; emit_handoff: boolean; stop_source_first: boolean; allow_source_wake: boolean; auto_schedule: boolean;
  };
  return {
    route: QUOTA_RECOVERY_ROUTES[raw.route_code] ?? "offer_wait",
    emitHandoff: raw.emit_handoff,
    stopSourceFirst: raw.stop_source_first,
    allowSourceWake: raw.allow_source_wake,
    autoSchedule: raw.auto_schedule,
  };
}

const STARTUP_REST_STATES = ["none", "interrupted", "sleeping", "wake_failed", "stopped"] as const;
export type StartupRestStateName = (typeof STARTUP_REST_STATES)[number];
const STARTUP_REST_CODES: Record<StartupRestStateName, number> = {
  none: 0, interrupted: 1, sleeping: 2, wake_failed: 3, stopped: 4,
};
const UNANSWERED_START_VERDICTS = ["keep_live", "retry_delivery", "fail_not_answering"] as const;

export function startupNoticePlan(i: {
  readonly hasSourceMessage: boolean;
  readonly isHeldSession: boolean;
}): {
  readonly target: "channel_message" | "summon_chip";
  readonly dedupeScope: "run" | "instance";
  readonly postChannelMessage: boolean;
} {
  const raw = startup_notice_plan(i.hasSourceMessage, i.isHeldSession) as {
    target: number; dedupe_scope: number; post_channel_message: boolean;
  };
  return {
    target: raw.target === 1 ? "summon_chip" : "channel_message",
    dedupeScope: raw.dedupe_scope === 1 ? "instance" : "run",
    postChannelMessage: raw.post_channel_message,
  };
}

export function startupFailureWakeGate(i: {
  readonly isWrapperStartupFailed: boolean;
  readonly priorRestState: StartupRestStateName;
}): { readonly nextRestState: StartupRestStateName; readonly allowAutoWake: boolean } {
  const raw = startup_failure_wake_gate(i.isWrapperStartupFailed, STARTUP_REST_CODES[i.priorRestState]) as {
    next_rest_state: number; allow_auto_wake: boolean;
  };
  return {
    nextRestState: STARTUP_REST_STATES[raw.next_rest_state] ?? i.priorRestState,
    allowAutoWake: raw.allow_auto_wake,
  };
}

export function unansweredStartVerdict(i: {
  readonly attempts: number;
  readonly agentConnected: boolean;
}): { readonly verdict: (typeof UNANSWERED_START_VERDICTS)[number]; readonly emitNotice: boolean } {
  const raw = unanswered_start_verdict(nat(i.attempts), i.agentConnected) as {
    verdict: number; emit_notice: boolean;
  };
  return {
    verdict: UNANSWERED_START_VERDICTS[raw.verdict] ?? "retry_delivery",
    emitNotice: raw.emit_notice,
  };
}

const NORN_REQUEST_STATE_CODES = { open: 0, completed: 1, cancelled: 2, expired: 3 } as const;
const NORN_VERB_CODES = { ask: 0, confirm: 1, choose: 2 } as const;
const NORN_MULTI_BLOCK_OUTCOMES = ["all_failed", "partial_started", "all_started"] as const;

export function nornAnswerGate(i: {
  readonly holderIsRun: boolean;
  readonly callerIsRun: boolean;
  readonly callerMatchesHolder: boolean;
  readonly state: keyof typeof NORN_REQUEST_STATE_CODES;
}): { readonly admitted: boolean; readonly httpStatus: 200 | 403 | 404 | 409 } {
  const raw = norn_answer_gate(
    i.holderIsRun, i.callerIsRun, i.callerMatchesHolder, NORN_REQUEST_STATE_CODES[i.state],
  ) as { admitted: boolean; http_status: number };
  return {
    admitted: raw.admitted,
    httpStatus: (raw.http_status === 200 || raw.http_status === 403 || raw.http_status === 404 || raw.http_status === 409
      ? raw.http_status : 403),
  };
}

export const nornQuestionAskGate = (
  verb: keyof typeof NORN_VERB_CODES,
  distinctOptions: number,
): boolean => norn_question_ask_gate(NORN_VERB_CODES[verb], nat(distinctOptions));

export function nornMultiBlockPartition(
  totalRunnable: number,
  failedCount: number,
): {
  readonly started: number;
  readonly failed: number;
  readonly outcome: (typeof NORN_MULTI_BLOCK_OUTCOMES)[number];
} {
  const total = Math.max(1, Math.trunc(totalRunnable));
  const failed = Math.min(total, nat(failedCount));
  const raw = norn_multi_block_partition(total, failed) as {
    started: number; failed: number; outcome: number;
  };
  return {
    started: raw.started,
    failed: raw.failed,
    outcome: NORN_MULTI_BLOCK_OUTCOMES[raw.outcome] ?? "all_failed",
  };
}

export const nornBrokeHandoffGate = (
  priorHandoffs: number,
  killedByUser: boolean,
): "settle_broke_no_respawn" | "hand_on_once" =>
  norn_broke_handoff_gate(nat(priorHandoffs), killedByUser) === 1 ? "hand_on_once" : "settle_broke_no_respawn";
