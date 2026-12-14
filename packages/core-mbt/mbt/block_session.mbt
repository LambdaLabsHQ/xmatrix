// Formal Single-Authority Persistent Channel Block Yjs CRDT Session Algebra.
// Proved by Z3 via `moon prove`.
//
// Eliminates by construction:
// - #2574: no-op Yjs flush double-wake (clean unchanged body never commits)
// - #2593 / #2607 / #2608 / self-conflict & cross-author conflict markers:
//   ZERO `[Concurrent edit by ...]` blockquote injection anywhere in external-edit,
//   post-commit reconcile, or PostgreSQL merge paths — all convergence is marker-free.
// - Disjoint Y.Doc history & crdt_epoch_reset on disconnect: ordinary disconnect
//   persists and hibernates the CRDT snapshot; ONLY tombstones (recall/delete)
//   clear persisted CRDT storage.
// - Split-brain REST vs Yjs races: non-CAS external edits route through the active
//   DO single writer instead of racing PostgreSQL directly.
//
// Flush action codes:
//   0 = skip_keep_dirty, 1 = skip_clear_dirty, 2 = reject_empty, 3 = commit, 4 = tombstone_empty
// Post-commit reconcile action codes:
//   0 = noop, 1 = adopt_persisted, 2 = word_merge_prefer_live
// External edit plan codes (conflict_merge = 4 eliminated by construction):
//   0 = ignore_inactive, 1 = ignore_stale, 2 = direct_apply, 3 = crdt_word_merge
// Disconnect action codes:
//   0 = keep_active, 1 = persist_and_hibernate,
//   2 = flush_persist_and_hibernate, 3 = destroy_and_clear
// External write route codes:
//   0 = direct_pg, 1 = route_through_do, 2 = tombstone_close_do
// External submit conflict preference codes:
//   0 = prefer_live_ours (preserve live uncommitted Yjs keystrokes),
//   1 = prefer_incoming_theirs (adopt incoming REST edit when DO has no uncommitted delta)
// PostgreSQL merge mode codes:
//   0 = direct_incoming,
//   1 = same_actor_word_merge_or_incoming,
//   2 = cross_actor_converge_prefer_incoming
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
  allow_tombstone_empty : Bool,
  defer_empty_while_editing : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 4,
    proof_ensure: result => !(body_eq_committed && !(notify_agents && unnotified_commit) && !has_selections) || (result != 3 && result != 4),
    proof_ensure: result => !(!has_editor) || (result != 3 && result != 4),
    proof_ensure: result => !body_blank || result != 3,
    proof_ensure: result => !(body_blank && has_editor && !(body_eq_committed && !(notify_agents && unnotified_commit) && !has_selections) && allow_tombstone_empty) || result == 4,
    proof_ensure: result => !(body_blank && has_editor && !(body_eq_committed && !(notify_agents && unnotified_commit) && !has_selections) && !allow_tombstone_empty && defer_empty_while_editing) || result == 0,
    proof_ensure: result => !(body_blank && has_editor && !(body_eq_committed && !(notify_agents && unnotified_commit) && !has_selections) && !allow_tombstone_empty && !defer_empty_while_editing) || result == 2,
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
    if allow_tombstone_empty {
      4
    } else if defer_empty_while_editing {
      0
    } else {
      2
    }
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
/// Decides how to reconcile a live Y.Doc after `commitBlock` returns.
/// Proves by Z3 that post-commit reconciliation NEVER injects conflict markers
/// (`0 = noop`, `1 = adopt_persisted`, `2 = word_merge_prefer_live`).
#export_name("block_session_post_commit_reconcile_action")
pub fn block_session_post_commit_reconcile_action(
  persisted_eq_body : Bool,
  epoch_unchanged : Bool,
  latest_eq_body : Bool,
  latest_eq_persisted : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 2,
    proof_ensure: result => !persisted_eq_body || result == 0,
    proof_ensure: result => !latest_eq_persisted || result == 0,
    proof_ensure: result => persisted_eq_body || latest_eq_persisted || !epoch_unchanged || result == 1,
    proof_ensure: result => persisted_eq_body || latest_eq_persisted || !latest_eq_body || result == 1,
    proof_ensure: result => persisted_eq_body || latest_eq_persisted || epoch_unchanged || latest_eq_body || result == 2,
} {
  if persisted_eq_body || latest_eq_persisted {
    0
  } else if epoch_unchanged || latest_eq_body {
    1
  } else {
    2
  }
}

///|
/// Decides how an external edit merges into a live or persisted Y.Doc session.
/// Proves by Z3 that `result <= 3`: conflict-blockquote injection (`4`) is
/// eliminated by construction for ALL editors (human or Agent).
#export_name("block_session_external_edit_plan")
pub fn block_session_external_edit_plan(
  session_active : Bool,
  incoming_version : Int64,
  current_version : Int64,
  dirty : Bool,
  local_eq_committed : Bool,
  local_eq_incoming : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => if !session_active { result == 0 } else { true },
    proof_ensure: result => if session_active && incoming_version <= current_version { result == 1 } else { true },
    proof_ensure: result => if session_active && incoming_version > current_version {
      if !dirty || local_eq_committed || local_eq_incoming { result == 2 } else { result == 3 }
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
  } else {
    3
  }
}

///|
/// Decides session lifecycle when a collaborator disconnects or a tombstone arrives.
/// Proves by Z3 that non-tombstone disconnects NEVER destroy persisted CRDT storage
/// (`!tombstoned => result != 3`), keeping CRDT ancestry intact across hibernation.
#export_name("block_session_disconnect_action")
pub fn block_session_disconnect_action(
  remaining_clients : Int,
  dirty : Bool,
  tombstoned : Bool,
) -> Int where {
    proof_require: remaining_clients >= 0,
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => if tombstoned { result == 3 } else { result != 3 },
    proof_ensure: result => if !tombstoned && remaining_clients > 0 { result == 0 } else { true },
    proof_ensure: result => if !tombstoned && remaining_clients == 0 && !dirty { result == 1 } else { true },
    proof_ensure: result => if !tombstoned && remaining_clients == 0 && dirty { result == 2 } else { true },
} {
  if tombstoned {
    3
  } else if remaining_clients > 0 {
    0
  } else if dirty {
    2
  } else {
    1
  }
}

///|
/// Single-writer routing decision for external block edits (`PATCH /messages/:id`).
/// Proves that non-tombstone, non-strict-CAS external writes on a live CRDT block
/// route through the DO single writer instead of racing PostgreSQL directly.
#export_name("block_session_write_route")
pub fn block_session_write_route(
  has_live_editors : Bool,
  skip_yjs_sync : Bool,
  is_tombstone : Bool,
  has_expected_version : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 2,
    proof_ensure: result => !is_tombstone || result == 2,
    proof_ensure: result => is_tombstone || skip_yjs_sync || has_expected_version || !has_live_editors || result == 1,
    proof_ensure: result => is_tombstone || !skip_yjs_sync || result == 0,
    proof_ensure: result => is_tombstone || !has_expected_version || result == 0,
    proof_ensure: result => is_tombstone || has_live_editors || result == 0,
} {
  if is_tombstone {
    2
  } else if !skip_yjs_sync && !has_expected_version && has_live_editors {
    1
  } else {
    0
  }
}

///|
/// Decides conflict-resolution preference when an external REST `PATCH`
/// arrives while a live CRDT `ChannelBlockSession` is active:
///   0 = prefer_live_ours (live Y.Doc has uncommitted keystrokes ahead of REST snapshot)
///   1 = prefer_incoming_theirs (live Y.Doc has no uncommitted delta over committedBody)
///
/// Proved by Z3: whenever `dirty && !local_eq_committed`, a slower REST snapshot
/// NEVER wins over live Yjs keystrokes (`result == 0`) — eliminating same-author
/// stale-HTTP-prefix truncation by construction.
#export_name("block_session_external_submit_prefer")
pub fn block_session_external_submit_prefer(
  dirty : Bool,
  local_eq_committed : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 1,
    proof_ensure: result => if dirty && !local_eq_committed { result == 0 } else { result == 1 },
} {
  if dirty && !local_eq_committed {
    0
  } else {
    1
  }
}

///|
/// PostgreSQL fallback merge decision when `baseBody` is provided on REST edit.
/// Proves by Z3 that REST fallback ONLY performs conflict-marker-free convergence:
///   0 = direct_incoming
///   1 = same_actor_word_merge_or_incoming (never concatenates same-actor voice/rewrite drafts)
///   2 = cross_actor_converge_prefer_incoming
#export_name("block_session_pg_merge_mode")
pub fn block_session_pg_merge_mode(
  base_eq_current : Bool,
  incoming_eq_current : Bool,
  same_last_writer : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 2,
    proof_ensure: result => if base_eq_current || incoming_eq_current { result == 0 } else { true },
    proof_ensure: result => if !(base_eq_current || incoming_eq_current) && same_last_writer { result == 1 } else { true },
    proof_ensure: result => if !(base_eq_current || incoming_eq_current) && !same_last_writer { result == 2 } else { true },
} {
  if base_eq_current || incoming_eq_current {
    0
  } else if same_last_writer {
    1
  } else {
    2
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

///|
/// Stream-aware disconnect lifecycle plan: extends `block_session_disconnect_action`
/// so an active Agent stream is NEVER flushed under a Human principal or destroyed
/// by `hibernate()` when the last Human socket leaves (`!tombstoned && has_active_agent_stream => 0`).
#export_name("block_session_disconnect_plan")
pub fn block_session_disconnect_plan(
  remaining_clients : Int,
  dirty : Bool,
  tombstoned : Bool,
  has_active_agent_stream : Bool,
) -> Int where {
    proof_require: remaining_clients >= 0,
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => !tombstoned || result == 3,
    proof_ensure: result => tombstoned || !(remaining_clients > 0 || has_active_agent_stream) || result == 0,
    proof_ensure: result => tombstoned || remaining_clients > 0 || has_active_agent_stream || dirty || result == 1,
    proof_ensure: result => tombstoned || remaining_clients > 0 || has_active_agent_stream || !dirty || result == 2,
} {
  if tombstoned {
    3
  } else if remaining_clients > 0 || has_active_agent_stream {
    0
  } else if dirty {
    2
  } else {
    1
  }
}

///|
/// Alarm handler decision for `ChannelBlockDoHost.onAlarm()`.
/// Action codes:
///   0 = keep_active_no_flush
///   1 = flush_dirty_keep_active
///   2 = flush_dirty_and_hibernate
///   3 = flush_unnotified_keep_active
///   4 = flush_unnotified_and_hibernate
///   5 = hibernate_clean
/// Proves by Z3 that an open Agent stream is NEVER flushed as a Human edit or
/// destroyed by hibernation (`has_active_agent_stream => result == 0`), and
/// active Human editors are NEVER hibernated.
#export_name("block_session_alarm_action")
pub fn block_session_alarm_action(
  has_active_agent_stream : Bool,
  active_clients : Int,
  has_pending_edits : Bool,
  defer_empty : Bool,
  has_unnotified_commit : Bool,
  has_incomplete_decl : Bool,
) -> Int where {
    proof_require: active_clients >= 0,
    proof_ensure: result => result >= 0 && result <= 5,
    proof_ensure: result => !has_active_agent_stream || result == 0,
    proof_ensure: result => !(active_clients > 0) || (result != 2 && result != 4 && result != 5),
} {
  if has_active_agent_stream {
    0
  } else if has_pending_edits && !defer_empty {
    if active_clients > 0 { 1 } else { 2 }
  } else if !has_pending_edits && has_unnotified_commit && !has_incomplete_decl {
    if active_clients > 0 { 3 } else { 4 }
  } else if active_clients == 0 {
    5
  } else {
    0
  }
}

///|
/// Post-mutation idle alarm & hibernation decision for `ChannelBlockDoHost`.
/// Action codes:
///   0 = schedule_dirty_alarm
///   1 = schedule_unnotified_alarm
///   2 = clear_alarm_keep_active
///   3 = clear_alarm_and_hibernate
/// Proves by Z3 that an open Agent stream or connected Human socket is NEVER
/// hibernated after `/sync` or stream close.
#export_name("block_session_idle_settle_action")
pub fn block_session_idle_settle_action(
  has_active_agent_stream : Bool,
  active_clients : Int,
  has_pending_edits : Bool,
  has_unnotified_commit : Bool,
  hibernate_if_idle : Bool,
) -> Int where {
    proof_require: active_clients >= 0,
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => !has_pending_edits || result == 0,
    proof_ensure: result => !(!has_pending_edits && has_unnotified_commit) || result == 1,
    proof_ensure: result => !(has_active_agent_stream && !has_pending_edits && !has_unnotified_commit) || result == 2,
    proof_ensure: result => !(active_clients > 0) || result != 3,
} {
  if has_pending_edits {
    0
  } else if has_unnotified_commit {
    1
  } else if hibernate_if_idle && active_clients == 0 && !has_active_agent_stream {
    3
  } else {
    2
  }
}

///|
/// Preserves pending silent-edit Agent wake across silent external edits (such as
/// birthplace metadata backfills or non-notifying REST writes).
#export_name("block_session_external_unnotified_after")
pub fn block_session_external_unnotified_after(
  prior_unnotified : Bool,
  incoming_notifies_agents : Bool,
) -> Bool where {
    proof_ensure: result => !(prior_unnotified && !incoming_notifies_agents) || result,
    proof_ensure: result => !incoming_notifies_agents || !result,
} {
  if incoming_notifies_agents {
    false
  } else {
    prior_unnotified
  }
}

///|
/// Dormant DO reload plan when a fresh client connects to a hibernated block.
/// Action codes:
///   0 = use_persisted_only
///   1 = apply_newer_head_preserve_epoch
///   2 = load_fresh_from_pg
/// Proves by Z3 that persisted CRDT storage/epoch is NEVER deleted on stale-version
/// wake (`has_persisted => result != 2`), preventing `crdt_epoch_reset` from wiping
/// reconnecting clients' buffered updates.
#export_name("block_session_dormant_reload_action")
pub fn block_session_dormant_reload_action(
  has_persisted : Bool,
  is_stale_version : Bool,
  is_clean_body_drift : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 2,
    proof_ensure: result => !has_persisted || result != 2,
    proof_ensure: result => !has_persisted || !(is_stale_version || is_clean_body_drift) || result == 1,
} {
  if !has_persisted {
    2
  } else if is_stale_version || is_clean_body_drift {
    1
  } else {
    0
  }
}

///|
/// Stream-open merge mode when an Agent opens a stream onto a block.
/// Action codes:
///   0 = preserve_local_no_wipe
///   1 = merge_with_human
///   2 = direct_write
/// Proves by Z3 that `openAgentStream` NEVER directly overwrites uncommitted Human
/// edits, including when `mode == replace` with empty `initialText`.
#export_name("block_session_stream_open_merge_mode")
pub fn block_session_stream_open_merge_mode(
  dirty : Bool,
  unpersisted : Bool,
  raw_eq_committed : Bool,
  mode_is_append : Bool,
  initial_non_empty : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 2,
    proof_ensure: result => !(dirty && !unpersisted && !raw_eq_committed) || result != 2,
    proof_ensure: result => !(dirty && !unpersisted && !raw_eq_committed && !mode_is_append && !initial_non_empty) || result == 0,
} {
  if dirty && !unpersisted && !raw_eq_committed {
    if mode_is_append || initial_non_empty {
      1
    } else {
      0
    }
  } else {
    2
  }
}

///|
/// Rollback plan when an uncommitted Agent stream aborts or fails to commit.
/// Action codes:
///   0 = abandon_unpersisted
///   1 = noop_already_clean
///   2 = restore_pre_stream_exact
///   3 = strip_stream_preserve_human_delta
/// Proves by Z3 that an aborted Agent stream is NEVER left baked into a persisted
/// block's live `Y.Doc`, even when a Human had uncommitted edits (`dirty == true`).
#export_name("block_session_stream_abort_rollback_mode")
pub fn block_session_stream_abort_rollback_mode(
  unpersisted : Bool,
  raw_eq_pre_stream : Bool,
  human_edited_during_stream : Bool,
) -> Int where {
    proof_ensure: result => result >= 0 && result <= 3,
    proof_ensure: result => !unpersisted || result == 0,
    proof_ensure: result => !(!unpersisted && !raw_eq_pre_stream && !human_edited_during_stream) || result == 2,
    proof_ensure: result => !(!unpersisted && !raw_eq_pre_stream && human_edited_during_stream) || result == 3,
} {
  if unpersisted {
    0
  } else if raw_eq_pre_stream {
    1
  } else if human_edited_during_stream {
    3
  } else {
    2
  }
}
