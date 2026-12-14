///|
/// Formally verified Memory anti-bloat hard gates (Z3 via `moon prove`).
///
/// Two write-boundary / lifecycle decisions that replace prompt-only cleanup:
///   1. One-shot page Norn auto-retire (`memory_norn_auto_retire_decision`):
///      - Only completed page programs whose live fence still matches source,
///        after a grace window, with no stop/error reason.
///      - Governance / agent-suggest-only pages never silent-strip (`defer_human`).
///      - Routines stay `running` and never reach this gate as completed.
///   2. Agent page write budget (`memory_page_write_budget_decision`):
///      - Humans always pass.
///      - Shrink / flat edits always pass (no net page growth and no section
///        hard-budget growth).
///      - Agent net growth that pushes a section over the hard budget, or the
///        whole page over the hard budget with significant growth, is blocked.
///      - Soft overshoot with growth is allowed with a warning.

///|
/// Auto-retire codes:
///   0 = keep
///   1 = defer_human
///   2 = auto_retire
#export_name("memory_norn_auto_retire_decision")
pub fn memory_norn_auto_retire_decision(
  is_page_program : Bool,
  state_completed : Bool,
  has_stop_or_error : Bool,
  source_matches : Bool,
  is_governance : Bool,
  agent_suggest_only : Bool,
  elapsed_ms : Int64,
  grace_ms : Int64,
) -> Int where {
  proof_require: elapsed_ms >= 0L && elapsed_ms <= 4000000000000L,
  proof_require: grace_ms >= 0L && grace_ms <= 604800000L,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !is_page_program || !state_completed || has_stop_or_error || !source_matches || elapsed_ms < grace_ms {
    res == 0
  } else if is_governance || agent_suggest_only {
    res == 1
  } else {
    res == 2
  },
} {
  if !is_page_program || !state_completed || has_stop_or_error || !source_matches || elapsed_ms < grace_ms {
    0
  } else if is_governance || agent_suggest_only {
    1
  } else {
    2
  }
}

///|
/// Write-budget codes:
///   0 = allow
///   1 = allow_with_warning
///   2 = block_growth
#export_name("memory_page_write_budget_decision")
pub fn memory_page_write_budget_decision(
  principal_is_agent : Bool,
  page_net_grew : Bool,
  page_after_over_hard : Bool,
  page_growth_significant : Bool,
  section_hard_growth : Bool,
  soft_warn : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => !principal_is_agent || res == 0 || res == 1 || res == 2,
  proof_ensure: res => principal_is_agent || res == 0,
  proof_ensure: res => !(principal_is_agent && section_hard_growth) || res == 2,
  proof_ensure: res => !(principal_is_agent && page_net_grew && page_after_over_hard && page_growth_significant) || res == 2,
  proof_ensure: res => !(principal_is_agent && !section_hard_growth && !(page_net_grew && page_after_over_hard && page_growth_significant) && soft_warn) || res == 1,
  proof_ensure: res => !(principal_is_agent && !section_hard_growth && !(page_net_grew && page_after_over_hard && page_growth_significant) && !soft_warn) || res == 0,
} {
  if !principal_is_agent {
    0
  } else if section_hard_growth || (page_net_grew && page_after_over_hard && page_growth_significant) {
    2
  } else if soft_warn {
    1
  } else {
    0
  }
}
