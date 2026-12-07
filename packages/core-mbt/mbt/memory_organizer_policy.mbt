///|
/// Formally verified Layer-2 Memory Organizer guardrails and scheduling algebra
/// (Z3 via `moon prove`).
///
/// Single source of truth for Hub background Memory crystallization:
///   1. Privacy & Governance write guard (`memory_organizer_write_guard`):
///      - Unauthorized targets are strictly blocked (`block_unauthorized`).
///      - A closed/private Flow NEVER silently writes into an open Memory page
///        (`block_exposure_widening`).
///      - Governance pages or `agent_suggest_only` pages NEVER accept silent
///        direct overwrites — they are routed as `suggest_only`.
///   2. Idempotent quiet-Flow eligibility (`memory_organizer_run_eligibility`):
///      - Already-current watermark or zero new messages skips cleanly.
///      - In-flight runs defer without duplicate dispatch.
///      - Actively churning Flows defer until quiet for `quiet_threshold_ms`.
///   3. Strict 3-way action gate (`memory_organizer_action_gate`):
///      - `skip` -> `noop_skip`
///      - `update_section` -> requires target page + section id + non-empty body
///      - `create_page` -> requires non-empty title + non-empty body

///|
/// Write guard codes:
///   0 = block_unauthorized
///   1 = block_exposure_widening
///   2 = suggest_only
///   3 = allow_direct
#export_name("memory_organizer_write_guard")
pub fn memory_organizer_write_guard(
  flow_is_closed : Bool,
  target_is_open : Bool,
  target_is_governance : Bool,
  target_agent_suggest_only : Bool,
  target_can_edit : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if !target_can_edit {
    res == 0
  } else if flow_is_closed && target_is_open {
    res == 1
  } else if target_is_governance || target_agent_suggest_only {
    res == 2
  } else {
    res == 3
  },
} {
  if !target_can_edit {
    0
  } else if flow_is_closed && target_is_open {
    1
  } else if target_is_governance || target_agent_suggest_only {
    2
  } else {
    3
  }
}

///|
/// Run eligibility codes:
///   0 = skip_already_current
///   1 = defer_in_flight
///   2 = defer_active_churn
///   3 = run_organizer
#export_name("memory_organizer_run_eligibility")
pub fn memory_organizer_run_eligibility(
  has_new_messages : Bool,
  quiet_elapsed_ms : Int64,
  quiet_threshold_ms : Int64,
  has_in_flight : Bool,
  watermark_current : Bool,
) -> Int where {
  proof_require: quiet_elapsed_ms >= 0L && quiet_elapsed_ms <= 4000000000000L,
  proof_require: quiet_threshold_ms >= 0L && quiet_threshold_ms <= 86400000L,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if watermark_current || !has_new_messages {
    res == 0
  } else if has_in_flight {
    res == 1
  } else if quiet_elapsed_ms < quiet_threshold_ms {
    res == 2
  } else {
    res == 3
  },
} {
  if watermark_current || !has_new_messages {
    0
  } else if has_in_flight {
    1
  } else if quiet_elapsed_ms < quiet_threshold_ms {
    2
  } else {
    3
  }
}

///|
/// Action kind inputs:
///   0 = skip
///   1 = update_section
///   2 = create_page
///
/// Action gate outputs:
///   0 = noop_skip
///   1 = reject_invalid
///   2 = apply_update_section
///   3 = apply_create_page
#export_name("memory_organizer_action_gate")
pub fn memory_organizer_action_gate(
  action_kind : Int,
  has_target_page : Bool,
  has_section_id : Bool,
  has_title : Bool,
  has_non_empty_body : Bool,
) -> Int where {
  proof_require: action_kind >= 0 && action_kind <= 2,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if action_kind == 0 {
    res == 0
  } else if action_kind == 1 {
    if has_target_page && has_section_id && has_non_empty_body {
      res == 2
    } else {
      res == 1
    }
  } else if has_title && has_non_empty_body {
    res == 3
  } else {
    res == 1
  },
} {
  if action_kind == 0 {
    0
  } else if action_kind == 1 {
    if has_target_page && has_section_id && has_non_empty_body {
      2
    } else {
      1
    }
  } else if has_title && has_non_empty_body {
    3
  } else {
    1
  }
}
