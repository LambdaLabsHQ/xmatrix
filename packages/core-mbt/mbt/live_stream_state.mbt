// Formal Instance Live Stream state transitions and streaming-to-committed
// handoff consistency algebra: sequence-gap clipping, stretch monotonicity,
// abandoned-reply/edit fencing, settling continuity for both new replies and
// in-place edits, create/update commit isolation, FIFO settling-edit
// consumption, and bounded work step slicing.
// Proved universally by Z3 via `moon prove --deny-warn`.
//
// Frame action codes:
//   0 = noop, 1 = clear_held, 2 = update_seq_only,
//   3 = settle_and_clear, 4 = apply_active

///|
pub struct LiveStreamCommitPlan {
  clear_worker : Bool
  remove_matching_settling_edit : Bool
  pop_oldest_settling_edit : Bool
  clear_active_edit : Bool
  clear_settling_reply : Bool
  clear_active_reply : Bool
  fence_reply_id : Bool
  fence_stream_segment : Bool
}

///|
#export_name("live_stream_frame_action")
pub fn live_stream_frame_action(
  reply_abandoned : Bool,
  has_held : Bool,
  held_other_reply : Bool,
  is_idle_no_reply : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if reply_abandoned && !has_held { res == 0 } else { true },
  proof_ensure: res => if reply_abandoned && has_held && held_other_reply { res == 2 } else { true },
  proof_ensure: res => if reply_abandoned && has_held && !held_other_reply { res == 1 } else { true },
  proof_ensure: res => if !reply_abandoned && is_idle_no_reply && !has_held { res == 0 } else { true },
  proof_ensure: res => if !reply_abandoned && is_idle_no_reply && has_held { res == 3 } else { true },
  proof_ensure: res => if !reply_abandoned && !is_idle_no_reply { res == 4 } else { true },
} {
  if reply_abandoned {
    if !has_held {
      0
    } else if held_other_reply {
      2
    } else {
      1
    }
  } else if is_idle_no_reply {
    if !has_held {
      0
    } else {
      3
    }
  } else {
    4
  }
}

///|
#export_name("live_stream_has_seq_gap")
pub fn live_stream_has_seq_gap(
  has_held : Bool,
  prev_seq : Int64,
  next_seq : Int64,
) -> Bool where {
  proof_require: prev_seq >= 0L && prev_seq <= 4102444800000L,
  proof_require: next_seq >= 0L && next_seq <= 4102444800000L,
  proof_ensure: res => if !has_held { !res } else if next_seq == prev_seq + 1L { !res } else { res },
} {
  has_held && next_seq != prev_seq + 1L
}

///|
#export_name("live_stream_is_clipped")
pub fn live_stream_is_clipped(
  has_gap : Bool,
  same_segment : Bool,
  prev_clipped : Bool,
) -> Bool where {
  proof_ensure: res => if has_gap { res } else if same_segment && prev_clipped { res } else { !res },
} {
  has_gap || (same_segment && prev_clipped)
}

///|
#export_name("live_stream_is_new_stretch")
pub fn live_stream_is_new_stretch(
  has_named : Bool,
  same_as_current : Bool,
  same_as_ended : Bool,
) -> Bool where {
  proof_ensure: res => if !has_named || same_as_current || same_as_ended { !res } else { res },
} {
  has_named && !same_as_current && !same_as_ended
}

///|
#export_name("live_stream_step_slice_start")
pub fn live_stream_step_slice_start(total_len : Int, max_steps : Int) -> Int where {
  proof_require: total_len >= 0,
  proof_require: max_steps >= 1,
  proof_ensure: res => res >= 0 && res <= total_len && total_len - res <= max_steps,
  proof_ensure: res => if total_len <= max_steps { res == 0 } else { total_len - res == max_steps },
} {
  if total_len > max_steps {
    total_len - max_steps
  } else {
    0
  }
}

///|
/// Whether an active in-place streamed edit (`editMessageId`) held on an
/// Instance MUST transition into `settlingEdits` when a non-abandoned frame
/// arrives that does not continue the exact same `(editMessageId, segmentId)`.
///
/// Proved invariant (Z3): closing `⟦/doc⟧` emits a fast WebSocket frame
/// (`thinking` / `tool` / `idle`) ahead of the slower HTTP `PATCH` -> PG ->
/// `channel_message_updated` round-trip. Settling preserves the streamed edit
/// text across that entire gap instead of reverting the block to stale text.
#export_name("live_stream_should_settle_edit")
pub fn live_stream_should_settle_edit(
  reply_abandoned : Bool,
  held_has_edit : Bool,
  held_has_text : Bool,
  same_edit_segment : Bool,
) -> Bool where {
  proof_ensure: res => if reply_abandoned || !held_has_edit || !held_has_text {
    !res
  } else {
    res == !same_edit_segment
  },
} {
  !reply_abandoned && held_has_edit && held_has_text && !same_edit_segment
}

///|
/// Observable body source for a block undergoing an in-place streamed edit:
///   0 = stale_old_body
///   1 = active_edit
///   2 = settling_edit
///   3 = committed_new_body
///
/// Proved invariant (Z3):
///   - Whenever any of `has_active_edit`, `has_settling_edit`, or
///     `committed_updated` holds, the rendered body NEVER regresses to
///     `0` (`stale_old_body`).
///   - Active edit takes precedence over settling edit; settling edit bridges
///     the WS-vs-HTTP-PATCH gap; committed body takes over once settled.
#export_name("live_stream_edit_visible_source")
pub fn live_stream_edit_visible_source(
  has_active_edit : Bool,
  has_settling_edit : Bool,
  committed_updated : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if has_active_edit || has_settling_edit || committed_updated {
    res != 0
  } else {
    res == 0
  },
  proof_ensure: res => if has_active_edit {
    res == 1
  } else if has_settling_edit {
    res == 2
  } else if committed_updated {
    res == 3
  } else {
    res == 0
  },
} {
  if has_active_edit {
    1
  } else if has_settling_edit {
    2
  } else if committed_updated {
    3
  } else {
    0
  }
}

///|
/// Formal contrast theorem between the legacy protocol (`settling_supported =
/// false`) and the consistent handoff protocol (`settling_supported = true`)
/// when a closing WS frame (`thinking`/`tool`/`idle`) arrives before
/// `channel_message_updated` (`committed_updated = false`).
///
/// Proved by Z3:
///   - Legacy (`!settling_supported`): transitioning from a streamed edit to a
///     closing WS frame before commit ALWAYS regresses to `0` (`stale_old_body`)
///     — proving the pre-fix text disappearance is a deterministic protocol flaw.
///   - Fixed (`settling_supported`): the exact same transition ALWAYS stays at
///     `2` (`settling_edit`), preserving intermediate streamed text with zero gap.
#export_name("live_stream_edit_close_handoff_source")
pub fn live_stream_edit_close_handoff_source(
  was_streaming_edit : Bool,
  closing_ws_before_commit : Bool,
  settling_supported : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if was_streaming_edit &&
    closing_ws_before_commit &&
    !settling_supported {
    res == 0
  } else {
    true
  },
  proof_ensure: res => if was_streaming_edit &&
    closing_ws_before_commit &&
    settling_supported {
    res == 2
  } else {
    true
  },
} {
  if !was_streaming_edit {
    0
  } else if !closing_ws_before_commit {
    live_stream_edit_visible_source(false, false, true)
  } else {
    let settled = settling_supported &&
      live_stream_should_settle_edit(false, true, true, false)
    live_stream_edit_visible_source(false, settled, false)
  }
}

///|
/// Reverse-race fence for late/buffered `instance_live` frames whose segment
/// or reply has already committed (`channel_message_received` or
/// `channel_message_updated` won the race against `pending` rAF or cross-cell
/// 100ms batching):
///   0 = process_normally (not fenced)
///   1 = drop_noop        (fenced; no held instance state)
///   2 = advance_seq_only (fenced; advance `held.seq` to avoid spurious gaps)
///
/// Proved invariant (Z3): an already-committed segment or reply NEVER re-opens
/// live text (`res != 0`), and always advances `seq` when the Instance is held.
#export_name("live_stream_fenced_frame_action")
pub fn live_stream_fenced_frame_action(
  segment_committed : Bool,
  reply_committed : Bool,
  has_held : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !segment_committed && !reply_committed {
    res == 0
  } else if has_held {
    res == 2
  } else {
    res == 1
  },
} {
  if !segment_committed && !reply_committed {
    0
  } else if has_held {
    2
  } else {
    1
  }
}

///|
/// Authoritative commit reconciliation plan when a Channel message event lands:
///   `commit_kind`: 0 = any (legacy), 1 = create (`channel_message_received`),
///                  2 = update (`channel_message_updated`).
///
/// Proved invariants (Z3):
///   1. Create isolation: `commit_kind == 1` NEVER clears settling or active
///      in-place edits.
///   2. Update isolation: `commit_kind == 2` NEVER clears settling or active
///      new-block replies (`!clear_settling_reply && !clear_active_reply &&
///      !fence_reply_id`).
///   3. Causal segment fencing: whenever `has_stream_segment_id` is true,
///      `fence_stream_segment == true` even if no live preview frame arrived yet.
///   4. Causal active-edit protection: when `has_stream_segment_id` is true,
///      an update NEVER guesses FIFO (`!pop_oldest_settling_edit`) and NEVER
///      clears an active edit whose segment does not match (`!active_edit_matches_segment => !clear_active_edit`).
///   5. Legacy FIFO settling-edit protection: when `!has_stream_segment_id` and
///      an older edit is settling (`has_settling_edit`) while a newer edit is
///      actively streaming (`has_active_edit`), an update consumes ONLY the
///      oldest settling edit (`pop_oldest_settling_edit && !clear_active_edit`).
///   6. Mutual exclusion: at most one of `remove_matching_settling_edit`,
///      `pop_oldest_settling_edit`, `clear_active_edit` is true.
///   7. Create reply fencing: a non-worker create commit ALWAYS fences the
///      committed `replyMessageId` (`fence_reply_id == true`).
#export_name("live_stream_commit_plan")
pub fn live_stream_commit_plan(
  commit_kind : Int,
  has_worker : Bool,
  has_settling_edit : Bool,
  has_active_edit : Bool,
  has_settling_reply : Bool,
  has_active_reply : Bool,
  has_stream_segment_id : Bool,
  has_matching_settling_edit : Bool,
  active_edit_matches_segment : Bool,
) -> LiveStreamCommitPlan where {
  proof_require: commit_kind >= 0 && commit_kind <= 2,
  proof_require: !has_matching_settling_edit || (has_stream_segment_id && has_settling_edit),
  proof_require: !active_edit_matches_segment || (has_stream_segment_id && has_active_edit),
  proof_ensure: res => res.clear_worker == has_worker,
  proof_ensure: res => res.fence_stream_segment == has_stream_segment_id,
  proof_ensure: res => if commit_kind == 1 {
    !res.remove_matching_settling_edit &&
    !res.pop_oldest_settling_edit &&
    !res.clear_active_edit
  } else {
    true
  },
  proof_ensure: res => if commit_kind == 2 {
    !res.clear_settling_reply && !res.clear_active_reply && !res.fence_reply_id
  } else {
    true
  },
  proof_ensure: res => if has_stream_segment_id {
    !res.pop_oldest_settling_edit
  } else {
    !res.remove_matching_settling_edit
  },
  proof_ensure: res => if has_stream_segment_id && !active_edit_matches_segment {
    !res.clear_active_edit
  } else {
    true
  },
  proof_ensure: res => if !has_worker &&
    commit_kind != 1 &&
    has_stream_segment_id &&
    has_matching_settling_edit {
    res.remove_matching_settling_edit && !res.clear_active_edit
  } else {
    true
  },
  proof_ensure: res => if !has_worker &&
    commit_kind != 1 &&
    !has_stream_segment_id &&
    has_settling_edit {
    res.pop_oldest_settling_edit && !res.clear_active_edit
  } else {
    true
  },
  proof_ensure: res => if !has_worker &&
    commit_kind != 1 &&
    !has_stream_segment_id &&
    !has_settling_edit &&
    has_active_edit {
    res.clear_active_edit && !res.pop_oldest_settling_edit
  } else {
    true
  },
  proof_ensure: res => if !has_worker && commit_kind == 1 {
    res.fence_reply_id
  } else {
    true
  },
  proof_ensure: res => !(res.remove_matching_settling_edit && res.pop_oldest_settling_edit) &&
    !(res.remove_matching_settling_edit && res.clear_active_edit) &&
    !(res.pop_oldest_settling_edit && res.clear_active_edit),
} {
  let is_create = commit_kind == 1
  let is_update = commit_kind == 2
  let clear_settling_reply = !is_update && has_settling_reply
  if has_worker {
    {
      clear_worker: true,
      remove_matching_settling_edit: false,
      pop_oldest_settling_edit: false,
      clear_active_edit: false,
      clear_settling_reply,
      clear_active_reply: false,
      fence_reply_id: false,
      fence_stream_segment: has_stream_segment_id,
    }
  } else {
    let remove_matching_settling_edit = !is_create &&
      has_stream_segment_id &&
      has_matching_settling_edit
    let pop_oldest_settling_edit = !is_create &&
      !has_stream_segment_id &&
      has_settling_edit
    let clear_active_edit = !is_create &&
      !remove_matching_settling_edit &&
      !pop_oldest_settling_edit &&
      (if has_stream_segment_id { active_edit_matches_segment } else { has_active_edit })
    let clear_active_reply = !is_update &&
      !remove_matching_settling_edit &&
      !pop_oldest_settling_edit &&
      !clear_active_edit &&
      has_active_reply
    let fence_reply_id = !is_update &&
      (is_create || has_settling_reply || clear_active_reply)
    {
      clear_worker: false,
      remove_matching_settling_edit,
      pop_oldest_settling_edit,
      clear_active_edit,
      clear_settling_reply,
      clear_active_reply,
      fence_reply_id,
      fence_stream_segment: has_stream_segment_id,
    }
  }
}

///|
/// Unified body source precedence for rendering a timeline block:
///   0 = committed_body
///   1 = writing_reply_body
///   2 = live_block_edit
///   3 = remote_edit_draft
///   4 = optimistic_crdt_body
///
/// Proved invariant (Z3): an in-place `edit:self` stream targeting a block
/// whose initial `POST` is still settling (`writing && has_live_edit`) renders
/// `2` (`live_block_edit`) BOTH before and after `writing` flips `true -> false`
/// on create commit, eliminating the flash back to the v1 body.
#export_name("live_stream_block_body_source")
pub fn live_stream_block_body_source(
  writing : Bool,
  has_live_edit : Bool,
  has_remote_edit : Bool,
  has_optimistic_crdt : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 4,
  proof_ensure: res => if writing && has_live_edit {
    res == 2
  } else if writing && !has_live_edit {
    res == 1
  } else if !writing && has_remote_edit {
    res == 3
  } else if !writing && !has_remote_edit && has_live_edit {
    res == 2
  } else if !writing &&
    !has_remote_edit &&
    !has_live_edit &&
    has_optimistic_crdt {
    res == 4
  } else {
    res == 0
  },
} {
  if writing {
    if has_live_edit {
      2
    } else {
      1
    }
  } else if has_remote_edit {
    3
  } else if has_live_edit {
    2
  } else if has_optimistic_crdt {
    4
  } else {
    0
  }
}
