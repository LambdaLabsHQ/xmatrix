// Formally verified pure-function unidirectional document laws (`packages/core-mbt/mbt/unidirectional_ifc.mbt`).
// Proved universally by Z3 via `moon prove --deny-warn`.
//
// Zero mutable state machines: every decision is a total pure reducer
// `(prev_state, event) -> (next_state, effects)`.
//
// Invariant catalog:
//   U1. Exact OpId ledger & FIFO causality:
//       - `Applied` ops are permanently idempotent (never replayed even after later Undo).
//       - Unsettled ops are NEVER pruned by a higher-seq `Applied` op (no frontier hole).
//       - Strict FIFO blocks commits while predecessor is non-terminal.
//   U2. Cross-base OT rebase & fail-closed anchor verification:
//       - Remote insert before/at local insert shifts local offset cleanly (TP1).
//       - Deleted anchor, overlap, ambiguous context, or discarded predecessor ALWAYS
//         returns `OrphanedPending` (`2`) — zero nearest-position fallback, zero loss.
//   U3. 4-part LiveTokenPin completion gate:
//       - Rejects deleted-token relative-position collapse (`start == end == 0`).
//   U4. Pure IME reducer `ifc_ime_reduce`:
//       - `compositionend(isTrusted=false)` NEVER emits a write (enters `UncertainCandidate`).
//       - Same-value candidate updates NEVER emit a write.
//       - Programmatic `editor.blur()` without a trusted user focus gesture NEVER emits a write.
//       - Cancellation always clears to `Idle` with zero writes.
//       - Each composition session commits AT MOST ONCE.
//   U5. Monotonic warmup & stream-store merge gates:
//       - Late warmup v4 NEVER overwrites held v5 or resurrects `recalledAt`.
//       - Versionless `editedAt` history NEVER fabricates `local + 1` over an active live stream.

// --- U1: Exact OpId Ledger & Strict Causal FIFO ---

///|
/// Terminal disposition codes for a tracked `OpId` in `settledOps`:
///   0 = unsettled (in-flight or pending)
///   1 = applied (durably merged into authoritative history — permanent across Undo)
///   2 = rebased_and_applied (durably merged after verified OT rebase — permanent)
///   3 = discarded_by_user (explicit L3 user discard — terminal)
///   4 = rejected_needs_rebase (non-terminal; blocks FIFO until rebased or explicitly discarded)
///
/// Strict causal FIFO gate: an op with a predecessor (`has_prev == true`) may be
/// committed ONLY when `prev_disposition` is a durable terminal state (`1 | 2 | 3`).
#export_name("ifc_op_fifo_can_commit")
pub fn ifc_op_fifo_can_commit(
  has_prev : Bool,
  prev_disposition : Int,
) -> Bool where {
  proof_require: prev_disposition >= 0 && prev_disposition <= 4,
  proof_ensure: ok => if !has_prev {
    ok == true
  } else if prev_disposition == 1 || prev_disposition == 2 || prev_disposition == 3 {
    ok == true
  } else {
    ok == false
  },
} {
  if !has_prev {
    true
  } else {
    prev_disposition == 1 || prev_disposition == 2 || prev_disposition == 3
  }
}

///|
/// Exact per-OpId replay decision (eliminates contiguous-watermark frontier holes):
///   0 = idempotent_ack_skip (already `applied` or `rebased_and_applied`; NEVER re-apply, even after Undo)
///   1 = drop_discarded      (explicitly `discarded_by_user`)
///   2 = keep_pending        (unsettled or `rejected_needs_rebase`; NEVER pruned even if higher seq is settled)
///
/// Proved invariants (Z3):
///   - `op_disposition` in `{1, 2}` ALWAYS returns `0` (zero duplicate replay, even if `undo_occurred_later`).
///   - `op_disposition` in `{0, 4}` ALWAYS returns `2` regardless of `higher_seq_settled` (zero silent loss).
#export_name("ifc_op_ledger_replay_decision")
pub fn ifc_op_ledger_replay_decision(
  op_disposition : Int,
  higher_seq_settled : Bool,
  undo_occurred_later : Bool,
) -> Int where {
  proof_require: op_disposition >= 0 && op_disposition <= 4,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if op_disposition == 1 || op_disposition == 2 {
    res == 0
  } else if op_disposition == 3 {
    res == 1
  } else {
    res == 2
  },
  proof_ensure: res => !(op_disposition == 0 && higher_seq_settled) || res == 2,
  proof_ensure: res => !(op_disposition == 4 && higher_seq_settled) || res == 2,
  proof_ensure: res => !(op_disposition == 1 && undo_occurred_later) || res == 0,
} {
  let _ = higher_seq_settled
  let _ = undo_occurred_later
  if op_disposition == 1 || op_disposition == 2 {
    0
  } else if op_disposition == 3 {
    1
  } else {
    2
  }
}

// --- U2: Cross-Base OT Rebase & Fail-Closed Anchor Verification ---

///|
/// Pure OT inclusion transform for a local insert at `local_pos` against a remote
/// insert of `remote_len` chars at `remote_pos` (TP1 remote-before-local tie-break).
/// Example: base `"abc"`, local `Insert(1, "L")`, remote `Insert(0, "x")` -> `2` (`"xaLbc"`).
#export_name("ifc_rebase_insert_pos")
pub fn ifc_rebase_insert_pos(
  local_pos : Int,
  remote_pos : Int,
  remote_len : Int,
) -> Int where {
  proof_require: local_pos >= 0 && local_pos < 1000000000 && remote_pos >= 0 && remote_len >= 0 && remote_len < 1000000000,
  proof_ensure: next_pos => next_pos >= local_pos && (if remote_pos <= local_pos {
    next_pos == local_pos + remote_len
  } else {
    next_pos == local_pos
  }),
} {
  if remote_pos <= local_pos {
    local_pos + remote_len
  } else {
    local_pos
  }
}

///|
/// Unified anchor resolution gate (applies to BOTH same-lineage CRDT AND cross-epoch OT):
///   0 = apply_at_anchor  (anchor live, predecessor not discarded, context unique & matched)
///   1 = wait_causal_gap  (missing causal diff; hold without mutating)
///   2 = orphaned_pending (predecessor discarded OR anchor item deleted OR span overlapped/ambiguous —
///                         NEVER write to nearest available position, preserve op verbatim)
#export_name("ifc_resolve_anchor_decision")
pub fn ifc_resolve_anchor_decision(
  predecessor_discarded : Bool,
  anchor_item_live : Bool,
  has_causal_diff : Bool,
  context_unique_and_matched : Bool,
  target_span_overlapped : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => !predecessor_discarded || res == 2,
  proof_ensure: res => !(!anchor_item_live) || res == 2,
  proof_ensure: res => !target_span_overlapped || res == 2,
  proof_ensure: res => !(res == 0) || (!predecessor_discarded && anchor_item_live && has_causal_diff && context_unique_and_matched && !target_span_overlapped),
} {
  if predecessor_discarded || !anchor_item_live || target_span_overlapped {
    2
  } else if !has_causal_diff {
    1
  } else if !context_unique_and_matched {
    2
  } else {
    0
  }
}

///|
/// Live CRDT collaborative anchor rebase mode (`0 = insert_at_mapped_caret`, `1 = replace_intact_selection`):
/// In a real-time collaborative document (Yjs CRDT + ProseMirror), concurrent edits NEVER
/// quarantine live typing or IME input into a manual OrphanedPending banner:
///   - A collapsed caret (`!is_selection`) ALWAYS maps to `0` (`insert_at_mapped_caret`).
///   - A non-empty selection touched or deleted by a concurrent edit (`!anchor_intact || !text_unchanged`)
///     collapses cleanly to `0` (`insert_at_mapped_caret`) at the CRDT-mapped boundary so neither
///     the collaborator's edit nor the user's input is lost or overwritten.
///   - Only an untouched non-empty selection (`is_selection && anchor_intact && text_unchanged`)
///     returns `1` (`replace_intact_selection`).
#export_name("ifc_live_anchor_rebase_mode")
pub fn ifc_live_anchor_rebase_mode(
  is_selection : Bool,
  anchor_intact : Bool,
  text_unchanged : Bool,
) -> Int where {
  proof_ensure: res => res == 0 || res == 1,
  proof_ensure: res => is_selection || res == 0,
  proof_ensure: res => (anchor_intact && text_unchanged) || res == 0,
  proof_ensure: res => !(res == 1) || (is_selection && anchor_intact && text_unchanged),
  proof_ensure: res => !(is_selection && anchor_intact && text_unchanged) || res == 1,
} {
  if is_selection && anchor_intact && text_unchanged {
    1
  } else {
    0
  }
}

///|
/// A native deletion may consume only the named target, or, without
/// a range, a contiguous run ending/starting exactly at the caret.
/// Lengths count UTF-16 units. The browser chooses the grapheme or word.
/// A zero width change can be a block join or deletion of an inline atom.
#export_name("ifc_native_delete_start")
pub fn ifc_native_delete_start(
  before : Int,
  after : Int,
  start : Int,
  target_end : Int,
  backward : Bool,
) -> Int where {
  proof_ensure: res => res == -1 || (0 <= res && res <= after && after <= before),
  proof_ensure: res => res < 0 || (0 <= start && start <= target_end && target_end <= before),
  proof_ensure: res => res < 0 || start == target_end || (res == start && target_end - start == before - after),
  proof_ensure: res => res < 0 || start != target_end || !backward || start - res == before - after,
  proof_ensure: res => res < 0 || start != target_end || backward || res == start,
  proof_ensure: res => !(0 <= start && start < target_end && target_end <= before && 0 <= after && before - after == target_end - start) || res == start,
  proof_ensure: res => !(start == target_end && 0 <= start && start <= before && 0 <= after && after <= before && backward && before - after <= start) || res >= 0,
  proof_ensure: res => !(start == target_end && 0 <= start && start <= after && after <= before && !backward) || res == start,
} {
  if after < 0 || after > before || start < 0 || target_end < start || target_end > before {
    -1
  } else {
    let removed = before - after
    if start < target_end {
      if target_end - start == removed { start } else { -1 }
    } else if backward {
      if removed <= start { start - removed } else { -1 }
    } else if start <= after {
      start
    } else {
      -1
    }
  }
}

// --- U3: 4-Part LiveTokenPin Completion Gate ---

///|
/// Completion ticket admission verdicts:
///   0 = allow_pinned_replace
///   1 = reject_deleted_item
///   2 = reject_collapsed_or_invalid_span
///   3 = reject_item_identity_mismatch
///   4 = reject_trigger_text_mismatch
#export_name("ifc_validate_live_token_pin")
pub fn ifc_validate_live_token_pin(
  item_deleted : Bool,
  start_pos : Int,
  end_pos : Int,
  first_item_matches : Bool,
  trigger_text_matches : Bool,
) -> Int where {
  proof_require: start_pos >= 0 && end_pos >= 0,
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => !item_deleted || res == 1,
  proof_ensure: res => !(!item_deleted && start_pos >= end_pos) || res == 2,
  proof_ensure: res => !(res == 0) || (!item_deleted && start_pos < end_pos && first_item_matches && trigger_text_matches),
} {
  if item_deleted {
    1
  } else if start_pos >= end_pos {
    2
  } else if !first_item_matches {
    3
  } else if !trigger_text_matches {
    4
  } else {
    0
  }
}

// --- U4: Pure IME Reducer `reduce(prev, event) -> { next, emit_write }` ---

///|
/// Pure IME reducer output (no mutable state machine).
/// `next_phase`:
///   0 = idle
///   1 = composing (L0 ephemeral candidate only)
///   2 = uncertain_candidate (after untrusted compositionend; preserved, NOT persisted)
pub(all) struct IfcImeStep {
  next_phase : Int
  next_session_id : Int
  next_session_committed : Bool
  next_has_candidate : Bool
  emit_write : Bool
}

///|
/// Pure IME reducer (`event_kind`):
///   0 = composition_start
///   1 = composition_update_or_beforeinput (candidate update — L0 only)
///   2 = composition_end
///   3 = composition_cancel (empty data / Escape revert)
///   4 = independent_trusted_confirm (trusted non-composing input / Send click)
///   5 = blur (requires `is_trusted && has_user_focus_gesture`; programmatic `editor.blur()` NEVER commits)
///
/// Proved invariants (Z3):
///   - `event_kind == 1` (candidate update / same-value update) ALWAYS has `emit_write == false`.
///   - `event_kind == 2 && !is_trusted` (untrusted / Blink-CDP / fake `compositionend`) ALWAYS has `emit_write == false`.
///   - `event_kind == 3` (cancel) ALWAYS resets to `next_phase == 0` with `emit_write == false`.
///   - `event_kind == 5 && !has_user_focus_gesture` (programmatic `editor.blur()`) ALWAYS has `emit_write == false`.
///   - If `session_committed == true`, `emit_write` is ALWAYS `false` (at-most-once commit per session).
#export_name("ifc_ime_reduce")
pub fn ifc_ime_reduce(
  prev_phase : Int,
  session_id : Int,
  session_committed : Bool,
  has_candidate : Bool,
  event_kind : Int,
  is_trusted : Bool,
  is_composing : Bool,
  has_data : Bool,
  has_user_focus_gesture : Bool,
) -> IfcImeStep where {
  proof_require: prev_phase >= 0 && prev_phase <= 2 && event_kind >= 0 && event_kind <= 5 && session_id >= 0 && session_id < 1000000000,
  proof_ensure: out => out.next_phase >= 0 && out.next_phase <= 2,
  proof_ensure: out => !(event_kind == 1) || !out.emit_write,
  proof_ensure: out => !(event_kind == 2 && !is_trusted) || !out.emit_write,
  proof_ensure: out => !(event_kind == 3) || (!out.emit_write && out.next_phase == 0 && !out.next_has_candidate),
  proof_ensure: out => !(event_kind == 5 && !has_user_focus_gesture) || !out.emit_write,
  proof_ensure: out => !session_committed || !out.emit_write,
  // Session ID is strictly monotonic and advances by 1 iff a trusted composition_start opens a new session.
  proof_ensure: out => if event_kind == 0 && is_trusted {
    out.next_session_id == session_id + 1 && !out.next_session_committed
  } else {
    out.next_session_id == session_id
  },
  // Any non-compositionstart write emission permanently marks the current session committed.
  proof_ensure: out => !(out.emit_write && event_kind != 0) || out.next_session_committed,
  // Cancel always resets session_committed for a clean idle session.
  proof_ensure: out => !(event_kind == 3) || !out.next_session_committed,
} {
  if event_kind == 0 {
    if !is_trusted {
      {
        next_phase: prev_phase,
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: has_candidate,
        emit_write: false,
      }
    } else if prev_phase == 2 && has_candidate && !session_committed {
      // A brand-new trusted `compositionstart` proves the previous uncertain
      // composition exited and left its confirmed text in DOM: commit previous ONCE,
      // then open the new composing session.
      {
        next_phase: 1,
        next_session_id: session_id + 1,
        next_session_committed: false,
        next_has_candidate: false,
        emit_write: true,
      }
    } else {
      {
        next_phase: 1,
        next_session_id: session_id + 1,
        next_session_committed: false,
        next_has_candidate: false,
        emit_write: false,
      }
    }
  } else if event_kind == 1 {
    if !is_trusted {
      {
        next_phase: prev_phase,
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: has_candidate,
        emit_write: false,
      }
    } else {
      // Trusted candidate update (even if previously in UncertainCandidate after fake compositionend):
      // returns to Composing (L0 only) and NEVER emits a write.
      {
        next_phase: 1,
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: has_data,
        emit_write: false,
      }
    }
  } else if event_kind == 2 {
    if prev_phase == 0 {
      {
        next_phase: 0,
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: false,
        emit_write: false,
      }
    } else if is_trusted {
      let should_commit = has_candidate && has_data && !session_committed
      {
        next_phase: 0,
        next_session_id: session_id,
        next_session_committed: session_committed || should_commit,
        next_has_candidate: false,
        emit_write: should_commit,
      }
    } else {
      // Untrusted compositionend (Blink CDP or synthetic script event):
      // NEVER emits a write; hold candidate in UncertainCandidate until independent confirmation or cancel.
      {
        next_phase: if has_candidate && has_data { 2 } else { 0 },
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: has_candidate && has_data,
        emit_write: false,
      }
    }
  } else if event_kind == 3 {
    {
      next_phase: 0,
      next_session_id: session_id,
      next_session_committed: false,
      next_has_candidate: false,
      emit_write: false,
    }
  } else if event_kind == 4 {
    if is_trusted && !is_composing && prev_phase == 2 && has_candidate && !session_committed {
      {
        next_phase: 0,
        next_session_id: session_id,
        next_session_committed: true,
        next_has_candidate: false,
        emit_write: true,
      }
    } else {
      {
        next_phase: prev_phase,
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: has_candidate,
        emit_write: false,
      }
    }
  } else {
    // event_kind == 5: blur — programmatic `editor.blur()` (without trusted user focus-leave gesture)
    // NEVER promotes UncertainCandidate to a committed write.
    if is_trusted && has_user_focus_gesture && prev_phase == 2 && has_candidate && !session_committed {
      {
        next_phase: 0,
        next_session_id: session_id,
        next_session_committed: true,
        next_has_candidate: false,
        emit_write: true,
      }
    } else {
      {
        next_phase: prev_phase,
        next_session_id: session_id,
        next_session_committed: session_committed,
        next_has_candidate: has_candidate,
        emit_write: false,
      }
    }
  }
}

// --- U5: Monotonic History Warmup & Stream-Store Merge Gates ---

///|
/// Monotonic history-row merge decision (`0 = keep_held`, `1 = take_incoming`):
///   - Tombstone dominance: a recalled/deleted held row is NEVER resurrected by an un-recalled incoming row.
///   - Version monotonicity: an incoming row with `incoming_version < held_version` ALWAYS keeps held.
///   - Missing version cannot beat an explicit held version.
#export_name("ifc_history_row_merge_decision")
pub fn ifc_history_row_merge_decision(
  held_recalled : Bool,
  incoming_recalled : Bool,
  held_version : Int64,
  incoming_version : Int64,
  held_edited_at : Int64,
  incoming_edited_at : Int64,
) -> Int where {
  proof_require: held_version >= 0L && incoming_version >= 0L && held_edited_at >= 0L && incoming_edited_at >= 0L,
  proof_ensure: res => res == 0 || res == 1,
  proof_ensure: res => !(held_recalled && !incoming_recalled) || res == 0,
  proof_ensure: res => !(!held_recalled && incoming_recalled) || res == 1,
  proof_ensure: res => !(held_recalled == incoming_recalled && incoming_version < held_version) || res == 0,
  proof_ensure: res => !(held_recalled == incoming_recalled && incoming_version > held_version) || res == 1,
} {
  if held_recalled && !incoming_recalled {
    0
  } else if !held_recalled && incoming_recalled {
    1
  } else if incoming_version > held_version {
    1
  } else if incoming_version < held_version {
    0
  } else if incoming_edited_at > held_edited_at {
    1
  } else {
    0
  }
}

///|
/// Authoritative stream-store version gate for persisted history frames (`applyPersistedMessage`):
///   `0 = ignore_stale` (MUST NOT fabricate `local + 1` when `has_explicit_entity_version == false`!)
///   `1 = apply_persisted`
///
/// Proved invariants (Z3):
///   - When a local stream is active (`has_local && local_live > 0`), a versionless history frame
///     (`!has_explicit_entity_version`, even with `editedAt`) ALWAYS returns `0` (`ignore_stale`)
///     unless it is an explicit recall/delete tombstone (`is_tombstone`).
///   - With an explicit `incoming_entity`, it applies iff `!has_local || incoming_entity > local_entity || (incoming_entity == local_entity && local_live == 0)`.
#export_name("ifc_stream_persisted_merge_decision")
pub fn ifc_stream_persisted_merge_decision(
  has_local : Bool,
  local_entity : Int64,
  local_live : Int64,
  has_explicit_entity : Bool,
  incoming_entity : Int64,
  is_tombstone : Bool,
) -> Int where {
  proof_require: local_entity >= 0L && local_live >= 0L && incoming_entity >= 0L,
  proof_ensure: res => res == 0 || res == 1,
  proof_ensure: res => !(has_local && local_entity >= 1L && local_live > 0L && !has_explicit_entity && !is_tombstone) || res == 0,
  proof_ensure: res => !(has_local && local_entity >= 1L && !has_explicit_entity && !is_tombstone) || res == 0,
  proof_ensure: res => !(has_local && has_explicit_entity && incoming_entity < local_entity && !is_tombstone) || res == 0,
  proof_ensure: res => !(has_local && has_explicit_entity && incoming_entity == local_entity && local_live > 0L && !is_tombstone) || res == 0,
} {
  if is_tombstone {
    1
  } else if !has_local {
    1
  } else if !has_explicit_entity {
    if local_entity >= 1L {
      0
    } else {
      1
    }
  } else if incoming_entity > local_entity {
    1
  } else if incoming_entity == local_entity && local_live == 0L {
    1
  } else {
    0
  }
}
