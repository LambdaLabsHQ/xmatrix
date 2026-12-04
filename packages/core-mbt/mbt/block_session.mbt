// Formal Channel Block Yjs CRDT session flush & external-edit merge algebra.
// Proved by Z3 via `moon prove`.
//
// Eliminates by construction:
// - #2574: no-op Yjs flush double-wake (clean unchanged body never commits)
// - #2593 / #2607 / #2608: sole-author continuous typing never enters 3-way
//   conflict-blockquote merge; stale external versions are always ignored.
//
// Flush action codes:
//   0 = skip_keep_dirty, 1 = skip_clear_dirty, 2 = reject_empty, 3 = commit
// External edit plan codes:
//   0 = ignore_inactive, 1 = ignore_stale, 2 = direct_apply,
//   3 = sole_author_word_merge, 4 = conflict_merge
// CRDT reconnect action codes:
//   0 = sync (safe: fresh client or shared CRDT epoch),
//   1 = reset_epoch (disjoint CRDT ancestry: refuse SyncStep1 to prevent Yjs text duplication)

///|
#export_name("block_session_should_refill_after_wait")
pub fn block_session_should_refill_after_wait(
  dirty : Bool,
  notify_agents : Bool,
  unnotified_commit : Bool,
  has_selections : Bool,
) -> Bool where {
    proof_ensure: result => !(!dirty && !(notify_agents && unnotified_commit) && !has_selections) || !result,
    proof_ensure: result => !dirty || result,
    proof_ensure: result => !has_selections || result,
} {
  dirty || (notify_agents && unnotified_commit) || has_selections
}

///|
#export_name("block_session_flush_action")
pub fn block_session_flush_action(
  body_eq_committed : Bool,
  notify_agents : Bool,
  unnotified_commit : Bool,
  has_selections : Bool,
  has_editor : Bool,
  body_blank : Bool,
  epoch_unchanged : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => !(body_eq_committed && !(notify_agents && unnotified_commit) && !has_selections) || result != 3,
    proof_ensure: result => !(!has_editor) || result != 3,
    proof_ensure: result => !body_blank || result != 3,
} {
  let needs_notify = notify_agents && unnotified_commit
  if body_eq_committed && !needs_notify && !has_selections {
    if epoch_unchanged {
      1
    } else {
      0
    }
  } else if !has_editor {
    0
  } else if body_blank {
    2
  } else {
    3
  }
}

///|
#export_name("block_session_post_commit_dirty")
pub fn block_session_post_commit_dirty(
  persisted_eq_body : Bool,
  reconciled_eq_persisted : Bool,
  epoch_unchanged : Bool,
  prior_dirty : Bool,
) -> Bool where {
    proof_ensure: result => !(persisted_eq_body && epoch_unchanged) || !result,
    proof_ensure: result => !(!persisted_eq_body && reconciled_eq_persisted) || !result,
    proof_ensure: result => !(!persisted_eq_body && !reconciled_eq_persisted) || result,
} {
  if !persisted_eq_body {
    !reconciled_eq_persisted
  } else if epoch_unchanged {
    false
  } else {
    prior_dirty
  }
}

///|
#export_name("block_session_external_edit_plan")
pub fn block_session_external_edit_plan(
  session_active : Bool,
  incoming_version : Int64,
  current_version : Int64,
  dirty : Bool,
  local_eq_committed : Bool,
  local_eq_incoming : Bool,
  is_same_sole_editor : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 4,
    proof_ensure: result => if !session_active { result == 0 } else { true },
    proof_ensure: result => if session_active && incoming_version <= current_version { result == 1 } else { true },
    proof_ensure: result => if is_same_sole_editor { result != 4 } else { true },
    proof_ensure: result => if session_active && incoming_version > current_version {
      if !dirty || local_eq_committed || local_eq_incoming { result == 2 } else { true }
    } else {
      true
    },
} {
  if !session_active {
    0
  } else if incoming_version <= current_version {
    1
  } else if !dirty || local_eq_committed || local_eq_incoming {
    2
  } else if is_same_sole_editor {
    3
  } else {
    4
  }
}

///|
#export_name("block_session_crdt_reconnect_action")
pub fn block_session_crdt_reconnect_action(
  has_synced_once : Bool,
  has_server_epoch : Bool,
  epoch_matches : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 1,
    proof_ensure: result => if !has_synced_once { result == 0 } else { true },
    proof_ensure: result => if has_synced_once && has_server_epoch && epoch_matches { result == 0 } else { true },
    proof_ensure: result => if has_synced_once && !has_server_epoch { result == 1 } else { true },
    proof_ensure: result => if has_synced_once && !epoch_matches { result == 1 } else { true },
} {
  if !has_synced_once {
    0
  } else if has_server_epoch && epoch_matches {
    0
  } else {
    1
  }
}
