///|
/// Formally verified Space-level Memory Dream scheduling & proposal-apply guardrails
/// (Z3 via `moon prove`).
///
/// Single source of truth for Space-wide Memory consolidation (`Memory -> Memory`):
///   1. Dream scheduling (`memory_dream_schedule_decision`):
///      - Empty Spaces skip cleanly (`skip_no_pages`).
///      - Concurrent runs defer without duplicate dispatch (`defer_in_flight`).
///      - Manual triggers bypass cooldown/watermark/retry gates once non-empty and idle.
///      - Scheduled runs require tree changes, retry-backoff clearance, and cooldown elapsed.
///   2. Proposal apply guardrail (`memory_dream_proposal_guard`):
///      - Unauthorized targets always block (`block_unauthorized`).
///      - Open Dream scope NEVER touches a restricted page, and reparenting NEVER widens
///        visibility (`block_privacy_boundary`).
///      - `delete_empty` fails closed unless the live page is truly empty, has no children,
///        and has no running Norn programs (`block_destructive_precondition`).
///      - Agent-consolidation proposals, governance pages, and `agent_suggest_only` pages
///        never apply direct overwrites (`require_agent_consolidation`).

///|
/// Dream schedule decision codes:
///   0 = skip_no_pages
///   1 = defer_in_flight
///   2 = skip_up_to_date
///   3 = defer_cooldown
///   4 = defer_retry_backoff
///   5 = run_dream
#export_name("memory_dream_schedule_decision")
pub fn memory_dream_schedule_decision(
  has_pages : Bool,
  tree_changed : Bool,
  elapsed_since_last_ms : Int64,
  min_interval_ms : Int64,
  has_in_flight : Bool,
  manual_trigger : Bool,
  failed_attempts : Int,
  max_attempts : Int,
  retry_backoff_elapsed : Bool,
) -> Int where {
  proof_require: elapsed_since_last_ms >= 0L && elapsed_since_last_ms <= 4000000000000L,
  proof_require: min_interval_ms >= 0L && min_interval_ms <= 604800000L,
  proof_require: failed_attempts >= 0 && failed_attempts <= 1000,
  proof_require: max_attempts >= 1 && max_attempts <= 100,
  proof_ensure: res => res >= 0 && res <= 5,
  proof_ensure: res => has_pages || res == 0,
  proof_ensure: res => !(has_pages && has_in_flight) || res == 1,
  proof_ensure: res => !(has_pages && !has_in_flight && manual_trigger) || res == 5,
  proof_ensure: res => !(has_pages && !has_in_flight && !manual_trigger && !tree_changed) || res == 2,
  proof_ensure: res => !(has_pages && !has_in_flight && !manual_trigger && tree_changed && failed_attempts >= max_attempts && !retry_backoff_elapsed) || res == 4,
  proof_ensure: res => !(has_pages && !has_in_flight && !manual_trigger && tree_changed && (failed_attempts < max_attempts || retry_backoff_elapsed) && elapsed_since_last_ms < min_interval_ms) || res == 3,
  proof_ensure: res => !(has_pages && !has_in_flight && !manual_trigger && tree_changed && (failed_attempts < max_attempts || retry_backoff_elapsed) && elapsed_since_last_ms >= min_interval_ms) || res == 5,
} {
  if !has_pages {
    0
  } else if has_in_flight {
    1
  } else if manual_trigger {
    5
  } else if !tree_changed {
    2
  } else if failed_attempts >= max_attempts && !retry_backoff_elapsed {
    4
  } else if elapsed_since_last_ms < min_interval_ms {
    3
  } else {
    5
  }
}

///|
/// Proposal kind codes:
///   0 = delete_empty
///   1 = rename_page
///   2 = reparent_page
///   3 = delegate_agent
///
/// Proposal guard outputs:
///   0 = block_unauthorized
///   1 = block_privacy_boundary
///   2 = block_destructive_precondition
///   3 = require_agent_consolidation
///   4 = allow_direct_apply
#export_name("memory_dream_proposal_guard")
pub fn memory_dream_proposal_guard(
  proposal_kind : Int,
  target_can_edit : Bool,
  target_is_governance : Bool,
  target_agent_suggest_only : Bool,
  target_is_restricted : Bool,
  dream_scope_is_open : Bool,
  target_has_children : Bool,
  target_has_running_programs : Bool,
  target_is_truly_empty : Bool,
  parent_access_widens : Bool,
) -> Int where {
  proof_require: proposal_kind >= 0 && proposal_kind <= 3,
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => target_can_edit || res == 0,
  proof_ensure: res => !(target_can_edit && dream_scope_is_open && target_is_restricted) || res == 1,
  proof_ensure: res => !(target_can_edit && proposal_kind == 2 && parent_access_widens) || res == 1,
  proof_ensure: res => !(target_can_edit && !(dream_scope_is_open && target_is_restricted) && proposal_kind == 0 && !target_is_truly_empty) || res == 2,
  proof_ensure: res => !(target_can_edit && !(dream_scope_is_open && target_is_restricted) && proposal_kind == 0 && target_has_children) || res == 2,
  proof_ensure: res => !(target_can_edit && !(dream_scope_is_open && target_is_restricted) && proposal_kind == 0 && target_has_running_programs) || res == 2,
  proof_ensure: res => res != 4 || (target_can_edit && !(dream_scope_is_open && target_is_restricted) && !target_is_governance && !target_agent_suggest_only && proposal_kind != 3),
  proof_ensure: res => !(res == 4 && proposal_kind == 0) || (target_is_truly_empty && !target_has_children && !target_has_running_programs),
  proof_ensure: res => !(res == 4 && proposal_kind == 2) || !parent_access_widens,
} {
  if !target_can_edit {
    0
  } else if dream_scope_is_open && target_is_restricted {
    1
  } else if proposal_kind == 2 && parent_access_widens {
    1
  } else if proposal_kind == 0 {
    if !target_is_truly_empty || target_has_children || target_has_running_programs {
      2
    } else if target_is_governance || target_agent_suggest_only {
      3
    } else {
      4
    }
  } else if proposal_kind == 3 || target_is_governance || target_agent_suggest_only {
    3
  } else {
    4
  }
}
