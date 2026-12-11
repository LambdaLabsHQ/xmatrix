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
///      - Active running Agents or actively churning Flows defer until quiet
///        for `quiet_threshold_ms`.
///      - Recently organized Flows defer until `cooldown_ms` elapses.
///   3. Strict two-phase action gate (`memory_organizer_action_gate`):
///      - `skip` -> `noop_skip`
///      - `update_page` -> requires target page id (routes to read-before-write reconcile)
///      - `create_page` -> requires non-empty title + non-empty body
///      - `apply_sections` -> requires at least one validated section update/removal
///   4. Page creation structural guard (`memory_organizer_create_guard`):
///      - Invalid or privacy-incompatible parent ids fail closed (`block_invalid_parent`).
///      - Root-level creation in a Space with an existing hierarchy fails closed
///        (`block_root_drift`).
///      - Duplicate Space titles or repeat Flow creations fail closed (`block_duplicate_page`).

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
///   3 = defer_cooldown
///   4 = run_organizer
#export_name("memory_organizer_run_eligibility")
pub fn memory_organizer_run_eligibility(
  has_new_messages : Bool,
  quiet_elapsed_ms : Int64,
  quiet_threshold_ms : Int64,
  cooldown_elapsed_ms : Int64,
  cooldown_ms : Int64,
  has_in_flight : Bool,
  has_active_agent : Bool,
  watermark_current : Bool,
) -> Int where {
  proof_require: quiet_elapsed_ms >= 0L && quiet_elapsed_ms <= 4000000000000L,
  proof_require: quiet_threshold_ms >= 0L && quiet_threshold_ms <= 86400000L,
  proof_require: cooldown_elapsed_ms >= 0L && cooldown_elapsed_ms <= 4000000000000L,
  proof_require: cooldown_ms >= 0L && cooldown_ms <= 86400000L,
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if watermark_current || !has_new_messages {
    res == 0
  } else if has_in_flight {
    res == 1
  } else if has_active_agent || quiet_elapsed_ms < quiet_threshold_ms {
    res == 2
  } else if cooldown_elapsed_ms < cooldown_ms {
    res == 3
  } else {
    res == 4
  },
} {
  if watermark_current || !has_new_messages {
    0
  } else if has_in_flight {
    1
  } else if has_active_agent || quiet_elapsed_ms < quiet_threshold_ms {
    2
  } else if cooldown_elapsed_ms < cooldown_ms {
    3
  } else {
    4
  }
}

///|
/// Action kind inputs:
///   0 = skip
///   1 = update_page (Phase 1 triage -> Phase 2 read-before-write reconcile)
///   2 = create_page (Phase 1 triage -> guarded creation)
///   3 = apply_sections (Phase 2 reconcile -> atomic multi-section write)
///
/// Action gate outputs:
///   0 = noop_skip
///   1 = reject_invalid
///   2 = reconcile_page
///   3 = apply_create_page
///   4 = apply_reconcile_sections
#export_name("memory_organizer_action_gate")
pub fn memory_organizer_action_gate(
  action_kind : Int,
  has_target_page : Bool,
  has_section_updates : Bool,
  has_title : Bool,
  has_non_empty_body : Bool,
) -> Int where {
  proof_require: action_kind >= 0 && action_kind <= 3,
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if action_kind == 0 {
    res == 0
  } else if action_kind == 1 {
    if has_target_page {
      res == 2
    } else {
      res == 1
    }
  } else if action_kind == 2 {
    if has_title && has_non_empty_body {
      res == 3
    } else {
      res == 1
    }
  } else if has_section_updates {
    res == 4
  } else {
    res == 1
  },
} {
  if action_kind == 0 {
    0
  } else if action_kind == 1 {
    if has_target_page {
      2
    } else {
      1
    }
  } else if action_kind == 2 {
    if has_title && has_non_empty_body {
      3
    } else {
      1
    }
  } else if has_section_updates {
    4
  } else {
    1
  }
}

///|
/// Create guard codes:
///   0 = block_invalid_parent
///   1 = block_root_drift
///   2 = block_duplicate_page
///   3 = allow_create
#export_name("memory_organizer_create_guard")
pub fn memory_organizer_create_guard(
  has_parent_id : Bool,
  parent_valid_and_compatible : Bool,
  space_has_hierarchy : Bool,
  has_duplicate_page : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if has_parent_id && !parent_valid_and_compatible {
    res == 0
  } else if !has_parent_id && space_has_hierarchy {
    res == 1
  } else if has_duplicate_page {
    res == 2
  } else {
    res == 3
  },
} {
  if has_parent_id && !parent_valid_and_compatible {
    0
  } else if !has_parent_id && space_has_hierarchy {
    1
  } else if has_duplicate_page {
    2
  } else {
    3
  }
}
