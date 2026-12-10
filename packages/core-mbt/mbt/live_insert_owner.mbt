///|
/// Formally verified Single-Mount In-Place Live Block Lifecycle Algebra.
///
/// Models every channel new-block / new-channel insertion as ONE persistent
/// mounted editor lifecycle with ZERO "materialization phase" unmount/remount:
///
///   phase:
///     0 = UnboundEditing (no server blockId yet; mounted editor owns visual;
///                         timeline row suppressed)
///     1 = Persisting     (first POST in flight; SAME mounted editor owns visual;
///                         timeline row suppressed)
///     2 = BoundInPlace   (server blockId bound in place on the EXACT SAME mounted
///                         editor — 0 DOM unmounts, 0 EditorView recreations,
///                         0 IME interruptions; timeline row stays suppressed
///                         while editor remains open; subsequent commits PATCH
///                         the bound blockId in place)
///     3 = Released       (user explicitly closed/blurred/navigated away; editor
///                         dismissed cleanly; timeline row owns visual)
///
/// Proved invariants (verified by Z3 via `moon prove`):
///   1. Single-owner visual exclusivity: for every valid phase `0 <= phase <= 3`
///      and any `timeline_has_row : Bool`, `rendered_copies <= 1`, and while
///      editing/persisting/bound or once the timeline holds the row, `rendered_copies == 1`.
///   2. Explicit commits (`!seamless_bind`) transition immediately to `Released`
///      (`dismiss_editor_now == true`, `suppress_timeline_row == false`),
///      eliminating dual render during the HTTP round-trip.
///   3. Seamless commits (`seamless_bind`) transition to `Persisting`
///      (`dismiss_editor_now == false`, `suppress_timeline_row == true`),
///      and resolve to `bind_in_place` when a confirmed block can be adopted.
///      The browser regression checks that the integration retains the DOM node.
///   4. Only an unbound, open editor can update the unsent draft, and
///      `window` global keydown capture is strictly forbidden while any tail draft
///      or inline edit is active.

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
  proof_ensure: res => res == (phase >= 0 && phase <= 2),
} {
  phase >= 0 && phase <= 2
}

///|
#export_name("live_insert_suppresses_timeline_row")
pub fn live_insert_suppresses_timeline_row(phase : Int) -> Bool where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res == (phase >= 0 && phase <= 2),
} {
  phase >= 0 && phase <= 2
}

///|
/// Total rendered copies of a block bound to a `clientMessageId` / `blockId`:
/// Z3 proves this is ALWAYS `<= 1` (never 2), and `== 1` whenever the editor
/// is open (Unbound, Persisting, or BoundInPlace) or the timeline holds the row.
#export_name("live_insert_rendered_copies")
pub fn live_insert_rendered_copies(
  phase : Int,
  timeline_has_row : Bool,
) -> Int where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res >= 0 &&
    res <= 1 &&
    (if phase <= 2 || timeline_has_row { res == 1 } else { res == 0 }),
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
  seamless_bind : Bool,
) -> LiveInsertCommitPlan where {
  proof_ensure: res => res.phase >= 0 &&
    res.phase <= 3 &&
    res.dismiss_editor_now == !seamless_bind &&
    res.suppress_timeline_row == seamless_bind &&
    res.silent_pending == seamless_bind &&
    (res.phase <= 2) == !res.dismiss_editor_now &&
    (res.phase <= 2) == res.suppress_timeline_row &&
    (if res.phase <= 2 { 1 } else { 0 }) +
    (if !(res.phase <= 2) { 1 } else { 0 }) ==
    1,
} {
  if seamless_bind {
    {
      phase: 1,
      dismiss_editor_now: false,
      suppress_timeline_row: true,
      silent_pending: true,
    }
  } else {
    {
      phase: 3,
      dismiss_editor_now: true,
      suppress_timeline_row: false,
      silent_pending: false,
    }
  }
}

///|
/// Decides what an insert editor does once its first-persist HTTP call resolves:
///   0 = noop
///   1 = bind_in_place (bind server blockId onto the EXACT SAME mounted editor;
///                      0 DOM unmounts, 0 EditorView recreations, safe at any
///                      millisecond even mid-CJK IME composition)
///   2 = dismiss       (queued close or missing blockId / bind handler)
#export_name("live_insert_commit_resolved_action")
pub fn live_insert_commit_resolved_action(
  is_insert : Bool,
  close_after : Bool,
  dismissed : Bool,
  queued_close_after : Bool,
  has_block_id : Bool,
  has_bind_handler : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 &&
    res <= 2 &&
    (if !is_insert || close_after || dismissed { res == 0 } else { true }) &&
    (if queued_close_after { res != 1 } else { true }) &&
    (if !has_block_id || !has_bind_handler { res != 1 } else { true }),
} {
  if !is_insert || close_after || dismissed {
    0
  } else if queued_close_after || !has_block_id || !has_bind_handler {
    2
  } else {
    1
  }
}

///|
/// A bound editor saves changes to its existing block. Publishing those changes
/// as an unsent draft would restore a second copy of the block on the next visit.
#export_name("live_insert_accepts_draft_change")
pub fn live_insert_accepts_draft_change(
  dismissed : Bool,
  bound : Bool,
) -> Bool where {
  proof_ensure: res => if dismissed || bound { !res } else { res },
} {
  !dismissed && !bound
}

///|
/// Global `window` keydown capture that auto-opens an existing channel's tail
/// draft is forbidden while a tail draft, an inline edit/insert, a promotion
/// handoff, or a new-conversation draft surface is active.
#export_name("live_insert_window_keydown_eligible")
pub fn live_insert_window_keydown_eligible(
  tail_open : Bool,
  inline_active : Bool,
  promoting_handoff : Bool,
  draft_surface_open : Bool,
) -> Bool where {
  proof_ensure: res => if tail_open ||
    inline_active ||
    promoting_handoff ||
    draft_surface_open {
    !res
  } else {
    res
  },
} {
  !tail_open && !inline_active && !promoting_handoff && !draft_surface_open
}

///|
/// Decides whether an empty live-block editor (`!has_content` and not deleting
/// a persisted block) may dismiss on a non-Escape commit attempt (`blur` /
/// `shortcut` / `navigate`).
///
/// Proved invariant (verified by Z3 via `moon prove`):
///   - An unbound new-conversation surface (`is_insert && !is_bound_insert &&
///     starts_conversation`) NEVER dismisses into the previous channel on
///     blur or Mod+Enter (`!res`). Only explicit Escape / Back / navigation
///     may leave it.
///   - All other empty editors follow `close_after`.
#export_name("live_insert_empty_should_dismiss")
pub fn live_insert_empty_should_dismiss(
  is_insert : Bool,
  is_bound_insert : Bool,
  starts_conversation : Bool,
  close_after : Bool,
) -> Bool where {
  proof_ensure: res => if is_insert && !is_bound_insert && starts_conversation {
    !res
  } else {
    res == close_after
  },
} {
  if is_insert && !is_bound_insert && starts_conversation {
    false
  } else {
    close_after
  }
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
/// Decides the authoritative follow-up immediately after an async HTTP commit
/// settles (`committing` transitions `true -> false`):
///   0 = idle
///   1 = drain_queued_commit    (explicit blur/shortcut/navigate queued mid-flight)
///   2 = flush_unmount_snapshot (editor unmounted mid-flight with newer text and a
///                               persisted/bound block target to PATCH)
///   3 = schedule_auto_commit   (editor still open, doc or attachments diverged from
///                               baseline during the in-flight commit — never strand
///                               mid-commit typing with no follow-up timer)
///
/// Proved invariants (verified by Z3 via `moon prove`):
///   - While mounted (`!dismissed`), any dirty divergence or unsent attachment
///     ALWAYS transitions to `drain_queued_commit` (1) or `schedule_auto_commit` (3),
///     NEVER `idle` (0).
///   - After unmount (`dismissed`), any captured unmount snapshot targeting an
///     existing/bound block ALWAYS transitions to `flush_unmount_snapshot` (2).
///   - After unmount without a bound/edit target, never double-sends (`0`).
#export_name("live_insert_post_commit_action")
pub fn live_insert_post_commit_action(
  dismissed : Bool,
  has_queued_commit : Bool,
  has_unmount_snapshot : Bool,
  doc_diverged : Bool,
  has_unsent_attachments : Bool,
  has_bound_or_edit_target : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if !dismissed && has_queued_commit { res == 1 } else { true },
  proof_ensure: res => if !dismissed && !has_queued_commit && doc_diverged { res == 3 } else { true },
  proof_ensure: res => if !dismissed && !has_queued_commit && has_unsent_attachments { res == 3 } else { true },
  proof_ensure: res => if !dismissed && !has_queued_commit && !doc_diverged && !has_unsent_attachments { res == 0 } else { true },
  proof_ensure: res => if dismissed && has_unmount_snapshot && has_bound_or_edit_target { res == 2 } else { true },
  proof_ensure: res => if dismissed && !has_unmount_snapshot { res == 0 } else { true },
  proof_ensure: res => if dismissed && !has_bound_or_edit_target { res == 0 } else { true },
} {
  if dismissed {
    if !has_unmount_snapshot {
      0
    } else if has_bound_or_edit_target {
      2
    } else {
      0
    }
  } else if has_queued_commit {
    1
  } else if doc_diverged {
    3
  } else if has_unsent_attachments {
    3
  } else {
    0
  }
}

///|
/// Decides how `LiveBlockEditor` cleanup preserves uncommitted edits on unmount:
///   0 = skip                 (already dismissed, uploading, actively mid-IME preedit,
///                             or unbound new-conversation draft with no server channel yet)
///   1 = commit_now           (no commit in flight: flush dirty edits now)
///   2 = capture_for_inflight (commit currently in flight: snapshot current doc/attachments
///                             before destroying the view so `.finally()` flushes them once
///                             the in-flight POST/PATCH resolves)
///
/// Proved invariants (verified by Z3 via `moon prove`):
///   - Already-persisted blocks (`is_bound_or_edit`) and channel-bound inserts
///     (`should_commit_on_unmount`) ALWAYS flush (`1` or `2`) on unmount whenever
///     `!dismissed && !active_ime_composing && !uploading && has_dirty_content`,
///     regardless of whether `blur` fired before React unmounted (e.g. sidebar click,
///     `Cmd+K` channel switch, or `setActiveLiveInsert(null)`).
///   - An unbound insert whose first POST is already in flight (`committing`) ALWAYS
///     captures (`2`) when dirty so text typed during the first POST is never abandoned.
///   - Actively mid-IME composition (`active_ime_composing`) or active upload NEVER flushes
///     intermediate preedit (`0`).
#export_name("live_insert_unmount_flush_action")
pub fn live_insert_unmount_flush_action(
  dismissed : Bool,
  active_ime_composing : Bool,
  uploading : Bool,
  has_dirty_content : Bool,
  is_bound_or_edit : Bool,
  committing : Bool,
  should_commit_on_unmount : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if dismissed { res == 0 } else { true },
  proof_ensure: res => if active_ime_composing { res == 0 } else { true },
  proof_ensure: res => if uploading { res == 0 } else { true },
  proof_ensure: res => if !has_dirty_content { res == 0 } else { true },
  proof_ensure: res => if !dismissed && !active_ime_composing && !uploading && has_dirty_content && committing { res == 2 } else { true },
  proof_ensure: res => if !dismissed && !active_ime_composing && !uploading && has_dirty_content && !committing && is_bound_or_edit { res == 1 } else { true },
  proof_ensure: res => if !dismissed && !active_ime_composing && !uploading && has_dirty_content && !committing && should_commit_on_unmount { res == 1 } else { true },
  proof_ensure: res => if !dismissed && !active_ime_composing && !uploading && has_dirty_content && !committing && !is_bound_or_edit && !should_commit_on_unmount { res == 0 } else { true },
} {
  if dismissed {
    0
  } else if active_ime_composing {
    0
  } else if uploading {
    0
  } else if !has_dirty_content {
    0
  } else if committing {
    2
  } else if is_bound_or_edit || should_commit_on_unmount {
    1
  } else {
    0
  }
}
