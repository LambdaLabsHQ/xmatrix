///|
/// Formally verified Single-Owner Live Insert & Promotion Lifecycle Algebra.
///
/// Models every channel tail / inline block insertion as a single-owner visual
/// lifecycle so the same line can NEVER render twice (both as a timeline row
/// and inside the insert editor) and fast typing can NEVER fall through a
/// promotion handoff gap into a duplicate tail editor:
///
///   phase:
///     0 = Editing             (insert editor owns visual; timeline row suppressed)
///     1 = Promoting           (pause/keepup POST in flight or awaiting IME settle;
///                              insert editor STILL owns visual; timeline row with
///                              the same clientMessageId MUST be suppressed)
///     2 = HandedToTimeline    (explicit shortcut/blur/navigate or queued close;
///                              insert editor dismissed synchronously BEFORE await;
///                              timeline / outgoing row owns visual)
///     3 = PromotedToBlockEdit (atomic handoff to block `mode="edit"` complete;
///                              insert editor dismissed; timeline row owns visual
///                              in edit mode; window keydown capture disabled)
///
/// Proved invariants (verified by Z3 via `moon prove`):
///   1. Single-owner visual exclusivity: for every valid phase `0 <= phase <= 3`
///      and any `timeline_has_row : Bool`, `rendered_copies <= 1`, and while
///      editing/promoting or once the timeline holds the row, `rendered_copies == 1`.
///   2. Explicit commits (`!seamless_promote`) transition immediately to
///      `HandedToTimeline` (`dismiss_editor_now == true`, `suppress_timeline_row == false`),
///      eliminating dual render during the HTTP round-trip.
///   3. Seamless commits (`seamless_promote`) transition to `Promoting`
///      (`dismiss_editor_now == false`, `suppress_timeline_row == true`),
///      eliminating dual render when WS `channel_message_received` beats the
///      HTTP response or CJK IME defers promotion.
///   4. Commit resolution never promotes while `ime_busy` or when `queued_close_after`
///      is set; `queued_close_after` always dismisses cleanly instead of reopening edit.
///   5. Dismissed editors never accept trailing `onBodyChange` mutations, and
///      `window` global keydown capture is strictly forbidden while any tail draft,
///      inline edit, or promotion handoff is active.

///|
pub struct LiveInsertCommitPlan {
  phase : Int
  dismiss_editor_now : Bool
  suppress_timeline_row : Bool
  silent_pending : Bool
}

///|
#export_name("live_insert_shows_editor")
pub fn live_insert_shows_editor(phase : Int) -> Bool where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res == (phase == 0 || phase == 1),
} {
  phase == 0 || phase == 1
}

///|
#export_name("live_insert_suppresses_timeline_row")
pub fn live_insert_suppresses_timeline_row(phase : Int) -> Bool where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res == (phase == 0 || phase == 1),
} {
  phase == 0 || phase == 1
}

///|
/// Total rendered copies of a block bound to a `clientMessageId`:
/// Z3 proves this is ALWAYS `<= 1` (never 2), and `== 1` whenever the editor
/// is open or the timeline already carries the row.
#export_name("live_insert_rendered_copies")
pub fn live_insert_rendered_copies(
  phase : Int,
  timeline_has_row : Bool,
) -> Int where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res >= 0 &&
    res <= 1 &&
    (if phase == 0 || phase == 1 || timeline_has_row { res == 1 } else { res == 0 }),
} {
  let editor_copies = if live_insert_shows_editor(phase) { 1 } else { 0 }
  let timeline_copies = if timeline_has_row && !live_insert_suppresses_timeline_row(phase) {
    1
  } else {
    0
  }
  editor_copies + timeline_copies
}

///|
/// Decides the synchronous transition at the moment an insert commit begins.
#export_name("live_insert_commit_start")
pub fn live_insert_commit_start(
  seamless_promote : Bool,
) -> LiveInsertCommitPlan where {
  proof_ensure: res => res.phase >= 0 &&
    res.phase <= 3 &&
    res.dismiss_editor_now == !seamless_promote &&
    res.suppress_timeline_row == seamless_promote &&
    res.silent_pending == seamless_promote &&
    (res.phase == 0 || res.phase == 1) == !res.dismiss_editor_now &&
    (res.phase == 0 || res.phase == 1) == res.suppress_timeline_row &&
    (if res.phase == 0 || res.phase == 1 { 1 } else { 0 }) +
    (if !(res.phase == 0 || res.phase == 1) { 1 } else { 0 }) ==
    1,
} {
  if seamless_promote {
    {
      phase: 1,
      dismiss_editor_now: false,
      suppress_timeline_row: true,
      silent_pending: true,
    }
  } else {
    {
      phase: 2,
      dismiss_editor_now: true,
      suppress_timeline_row: false,
      silent_pending: false,
    }
  }
}

///|
/// Decides what an insert editor does once its commit HTTP call resolves
/// (or when CJK IME finishes settling for a pending promotion):
///   0 = noop
///   1 = defer_ime (keep editor open & timeline row suppressed until IME settles)
///   2 = promote   (atomic handoff to block `mode="edit"`)
///   3 = dismiss   (close insert editor & release timeline row without edit mode)
#export_name("live_insert_commit_resolved_action")
pub fn live_insert_commit_resolved_action(
  is_insert : Bool,
  close_after : Bool,
  dismissed : Bool,
  queued_close_after : Bool,
  has_block_id : Bool,
  has_promote_handler : Bool,
  ime_busy : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 &&
    res <= 3 &&
    (if !is_insert || close_after || dismissed { res == 0 } else { true }) &&
    (if queued_close_after { res != 1 && res != 2 } else { true }) &&
    (if ime_busy { res != 2 } else { true }) &&
    (if !has_block_id || !has_promote_handler { res != 1 && res != 2 } else { true }),
} {
  if !is_insert || close_after || dismissed {
    0
  } else if queued_close_after || !has_block_id || !has_promote_handler {
    3
  } else if ime_busy {
    1
  } else {
    2
  }
}

///|
/// Trailing DOM/IME transactions on an already-dismissed insert editor must
/// never write back into `composerDraftAtom` and resurrect the tail draft.
#export_name("live_insert_accepts_body_change")
pub fn live_insert_accepts_body_change(dismissed : Bool) -> Bool where {
  proof_ensure: res => res == !dismissed,
} {
  !dismissed
}

///|
/// Global `window` keydown capture that auto-opens a tail draft is forbidden
/// while a tail draft, an inline edit/insert, or a promotion handoff is active.
#export_name("live_insert_window_keydown_eligible")
pub fn live_insert_window_keydown_eligible(
  tail_open : Bool,
  inline_active : Bool,
  promoting_handoff : Bool,
) -> Bool where {
  proof_ensure: res => if tail_open || inline_active || promoting_handoff {
    !res
  } else {
    res
  },
} {
  !tail_open && !inline_active && !promoting_handoff
}

///|
/// When a new-conversation draft editor dismisses/cancels, a channel already
/// created during a deferred seamless commit MUST be activated rather than dropped:
///   0 = close_draft
///   1 = activate_created
#export_name("live_insert_new_conversation_cancel_action")
pub fn live_insert_new_conversation_cancel_action(
  has_created_channel : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 &&
    res <= 1 &&
    (if has_created_channel { res == 1 } else { res == 0 }),
} {
  if has_created_channel {
    1
  } else {
    0
  }
}

///|
/// Reconciles `MessageTimeline`'s `activeLiveEdit` across mount and channel/scope
/// transitions:
///   0 = keep_current  (initial mount: never wipe an edit seeded from promotion handoff)
///   1 = adopt_pending (channel switch carrying a promoted first-block edit handoff)
///   2 = clear_edit    (normal channel/scope switch with no pending handoff)
#export_name("live_insert_scope_edit_action")
pub fn live_insert_scope_edit_action(
  scope_changed : Bool,
  has_pending_edit : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 &&
    res <= 2 &&
    (if !scope_changed {
      res == 0
    } else if has_pending_edit {
      res == 1
    } else {
      res == 2
    }),
} {
  if !scope_changed {
    0
  } else if has_pending_edit {
    1
  } else {
    2
  }
}

///|
/// Computes how long (ms) a resolved insert promotion (`NewConversation` or
/// tail/inline insert -> block `mode="edit"`) MUST wait before unmounting the
/// draft `contenteditable` DOM node so active Chinese/CJK IME composition or
/// rapid inter-word typing is never interrupted:
///   - `-1`: IME composition / key-grace is active -> wait for IME settle event.
///   - `> 0`: user typed within `quiet_ms` -> wait remaining `quiet_ms - since_last_input_ms`.
///   - `0`: safe to promote immediately.
#export_name("live_insert_promotion_wait_ms")
pub fn live_insert_promotion_wait_ms(
  ime_busy : Bool,
  since_last_input_ms : Int,
  quiet_ms : Int,
) -> Int where {
  proof_require: since_last_input_ms >= 0,
  proof_require: quiet_ms >= 0,
  proof_ensure: res => res >= -1 &&
    (if ime_busy {
      res == -1
    } else if since_last_input_ms < quiet_ms {
      res == quiet_ms - since_last_input_ms && res > 0
    } else {
      res == 0
    }),
} {
  if ime_busy {
    -1
  } else if since_last_input_ms < quiet_ms {
    quiet_ms - since_last_input_ms
  } else {
    0
  }
}
