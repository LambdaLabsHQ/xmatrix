///|
/// Formally verified Agent quota-retry & recovery state machine.
///
/// Proved invariants (QR1-QR5) via Z3 (`moon prove`):
///   QR1. Terminal states (`cancelled`, `dispatched`) are strictly absorbing:
///        a stale device posting `wait` after `cancel` ALWAYS gets 409 conflict,
///        never reopens, and never schedules work.
///   QR2. Opt-in wait gate: `offered` never schedules until explicit `wait` or `check`,
///        and repeated `wait` is idempotent (202, stays `waiting`).
///   QR3. Expired hold is never provider confirmation: readiness is true IFF
///        a provider observation strictly newer than the refusal fence has headroom.
///   QR4. Model-scoped exhaustion with an alternative model stays on the same
///        session (`no_handoff`) instead of triggering cross-machine handoff.
///   QR5. Account-scoped handoff ALWAYS stops a sleeping source before successor
///        dispatch and forbids automatic source wake.

///|
/// Retry state codes:
///   0 = offered
///   1 = waiting
///   2 = dispatching
///   3 = dispatched (terminal)
///   4 = cancelled  (terminal)
///
/// Choice action codes:
///   0 = wait
///   1 = cancel
///   2 = check now and wait (never disturb an active dispatch)
///
/// HTTP status codes returned:
///   202 = accepted
///   409 = terminal conflict (stale device cannot reopen cancelled/dispatched)
pub(all) struct QuotaRetryChoiceDecision {
  next_state : Int
  http_status : Int
  schedule_check : Bool
  reconcile_dispatch : Bool
}

///|
#export_name("quota_retry_decide_choice")
pub fn quota_retry_decide_choice(
  state : Int,
  action : Int,
) -> QuotaRetryChoiceDecision where {
  proof_require: state >= 0 && state <= 4 && action >= 0 && action <= 2,
  // QR1: Terminal states (cancelled=4, dispatched=3) are strictly absorbing and reject wait with 409.
  proof_ensure: res => if state == 3 || state == 4 || (state == 2 && action == 2) {
    res.next_state == state &&
    !res.schedule_check &&
    !res.reconcile_dispatch &&
    res.http_status == (if state == 4 && action == 1 { 202 } else { 409 })
  } else {
    res.http_status == 202
  },
  // QR2: Explicit wait from offered/waiting enters waiting and schedules; cancel always reaches cancelled without scheduling.
  proof_ensure: res => if state <= 2 && action == 1 {
    res.next_state == 4 && !res.schedule_check && !res.reconcile_dispatch
  } else if (state == 0 || state == 1) && action != 1 {
    res.next_state == 1 && res.schedule_check && !res.reconcile_dispatch
  } else if state == 2 && action == 0 {
    res.next_state == 2 && !res.schedule_check && res.reconcile_dispatch
  } else {
    true
  },
} {
  if state == 3 || (state == 2 && action == 2) {
    {
      next_state: state,
      http_status: 409,
      schedule_check: false,
      reconcile_dispatch: false,
    }
  } else if state == 4 {
    {
      next_state: 4,
      http_status: if action == 1 { 202 } else { 409 },
      schedule_check: false,
      reconcile_dispatch: false,
    }
  } else if action == 1 {
    {
      next_state: 4,
      http_status: 202,
      schedule_check: false,
      reconcile_dispatch: false,
    }
  } else if state == 2 {
    {
      next_state: 2,
      http_status: 202,
      schedule_check: false,
      reconcile_dispatch: true,
    }
  } else {
    {
      next_state: 1,
      http_status: 202,
      schedule_check: true,
      reconcile_dispatch: false,
    }
  }
}

///|
/// QR3: Provider observation readiness gate.
/// An expired routing hold without a newer provider headroom reading NEVER
/// satisfies readiness. `doorbell` is suppressed while the account itself is
/// open yet the retry's model remains used up (so the pool doorbell cannot
/// spin-wake before reset).
pub(all) struct QuotaRetryReadinessVerdict {
  ready : Bool
  doorbell : Bool
}

///|
#export_name("quota_retry_evaluate_readiness")
pub fn quota_retry_evaluate_readiness(
  quota_open : Bool,
  newer_than_fence : Bool,
  model_used_up : Bool,
  account_open : Bool,
  hold_expired : Bool,
) -> QuotaRetryReadinessVerdict where {
  // QR3a: Readiness is true IFF quota is open AND strictly newer than refusal fence (hold_expired alone never makes it ready).
  proof_ensure: res => res.ready == (quota_open && newer_than_fence),
  proof_ensure: res => if hold_expired && (!quota_open || !newer_than_fence) {
    !res.ready
  } else {
    true
  },
  // QR3b: Suppress account doorbell when model is used up while account is open.
  proof_ensure: res => res.doorbell == !(model_used_up && account_open),
} {
  let _ = hold_expired
  {
    ready: quota_open && newer_than_fence,
    doorbell: !(model_used_up && account_open),
  }
}

///|
/// QR4 & QR5: Recovery routing algebra after a usage-limit failure.
///
/// Route codes:
///   0 = resume_alt_model  (same session, different model with quota; no handoff)
///   1 = handoff_successor (stop source first, dispatch successor)
///   2 = offer_wait        (no successor available; explicit opt-in wait offer)
pub(all) struct QuotaRecoveryRoute {
  route_code : Int
  emit_handoff : Bool
  stop_source_first : Bool
  allow_source_wake : Bool
  auto_schedule : Bool
}

///|
#export_name("quota_recovery_route")
pub fn quota_recovery_route(
  is_model_scoped : Bool,
  has_alt_model : Bool,
  has_successor : Bool,
  source_sleeping : Bool,
) -> QuotaRecoveryRoute where {
  proof_ensure: res => res.route_code >= 0 && res.route_code <= 2,
  // QR4: Model-scoped exhaustion with an alternative model NEVER emits cross-machine handoff.
  proof_ensure: res => if is_model_scoped && has_alt_model {
    res.route_code == 0 && !res.emit_handoff && !res.auto_schedule
  } else if has_successor {
    // QR5: Handoff ALWAYS stops the source first (including sleeping sources) and forbids automatic source wake.
    res.route_code == 1 &&
    res.emit_handoff == !source_sleeping &&
    res.stop_source_first &&
    !res.allow_source_wake &&
    !res.auto_schedule
  } else {
    // Offer wait never auto-schedules before author opt-in.
    res.route_code == 2 && !res.emit_handoff && !res.auto_schedule
  },
} {
  if is_model_scoped && has_alt_model {
    {
      route_code: 0,
      emit_handoff: false,
      stop_source_first: true,
      allow_source_wake: false,
      auto_schedule: false,
    }
  } else if has_successor {
    {
      route_code: 1,
      emit_handoff: !source_sleeping,
      stop_source_first: true,
      allow_source_wake: false,
      auto_schedule: false,
    }
  } else {
    {
      route_code: 2,
      emit_handoff: false,
      stop_source_first: false,
      allow_source_wake: false,
      auto_schedule: false,
    }
  }
}
