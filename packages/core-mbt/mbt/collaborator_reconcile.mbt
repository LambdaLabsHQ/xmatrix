// Formal Collaborator Declaration reconciliation (`Runtime = f(Doc)`) and
// Connector trace replay-guard algebra. Proved by Z3 via `moon prove`.
//
// Slot transition codes:
//   0 = noop
//   1 = spawn
//   2 = reconfigure
//   3 = handoff
//   4 = stop
//   5 = error_unknown_slot

///|
#export_name("collaborator_slot_transition")
pub fn collaborator_slot_transition(
  in_prev_scope : Bool,
  in_next_scope : Bool,
  has_ordinal : Bool,
  identity_changed : Bool,
  config_changed : Bool,
) -> Int where {
  proof_ensure: result => result >= 0 && result <= 5,
  proof_ensure: result => !(in_prev_scope && !in_next_scope) || result == 4,
  proof_ensure: result => !(!in_prev_scope && in_next_scope && has_ordinal) || result == 5,
  proof_ensure: result => !(!in_prev_scope && in_next_scope && !has_ordinal) || result == 1,
  proof_ensure: result => !(in_prev_scope && in_next_scope && identity_changed) || result == 3,
  proof_ensure: result => !(in_prev_scope && in_next_scope && !identity_changed && !config_changed) || result == 0,
} {
  if !in_prev_scope && !in_next_scope {
    0
  } else if in_prev_scope && !in_next_scope {
    4
  } else if !in_prev_scope && in_next_scope {
    if has_ordinal {
      5
    } else {
      1
    }
  } else if identity_changed {
    3
  } else if config_changed {
    2
  } else {
    0
  }
}

///|
#export_name("collaborator_inline_should_reconcile")
pub fn collaborator_inline_should_reconcile(
  is_human_author : Bool,
  has_prev_blocks : Bool,
  has_next_blocks : Bool,
  blocks_equal : Bool,
) -> Bool where {
  proof_ensure: result => is_human_author || !result,
  proof_ensure: result => (has_prev_blocks || has_next_blocks) || !result,
  proof_ensure: result => !blocks_equal || !result,
} {
  is_human_author && (has_prev_blocks || has_next_blocks) && !blocks_equal
}

///|
#export_name("connector_edit_should_replay")
pub fn connector_edit_should_replay(
  had_prev_connector : Bool,
  has_next_connector : Bool,
) -> Bool where {
  proof_ensure: result => !had_prev_connector || !result,
  proof_ensure: result => has_next_connector || !result,
} {
  !had_prev_connector && has_next_connector
}
