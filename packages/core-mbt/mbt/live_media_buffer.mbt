///|
/// Formally verified Single-Owner Live Media Buffer Algebra.
///
/// Models a pasted/dropped media attachment (image, video, or file) across
/// upload, COW new-channel / block commit, media-store seeding, and timeline
/// handoff so media NEVER temporarily disappears (`rendered_copies == 0`) and
/// NEVER renders twice (`rendered_copies == 2`) across the transition:
///
///   phase:
///     0 = Uploading      (local preview blob held in editor buffer with progress)
///     1 = UploadedLocal  (R2 upload landed; attachment + local blob held in editor)
///     2 = Committing     (channel create / message POST / edit PATCH in flight while
///                         editor stays mounted; editor buffer MUST retain media!)
///     3 = HandedOff      (local blob seeded in channel mediaStore + timeline owns row;
///                         editor buffer released without revoking store-owned URL)
///
/// Proved invariants (verified by Z3 via `moon prove`):
///   1. Zero disappearance & zero duplication: whenever the media is active
///      (phases 0..2 while editor is mounted, or phase 3 once timeline carries
///      the attachment), `live_media_rendered_copies == 1` and ALWAYS `<= 1`.
///   2. Buffer retention during COW commit: when `!dismiss_editor_now` (seamless
///      new-conversation / tail / inline promotion or in-place block edit),
///      `live_media_commit_start_phase(false) == 2` (`Committing`) and
///      `live_media_should_clear_editor_buffer(false, false) == false` —
///      forbidding premature `setAttachedFiles([])` before commit resolves!
///   3. Safe blob URL lifetime: `live_media_can_revoke_local_url` is strictly
///      `false` whenever the URL is still retained in the editor buffer OR
///      seeded into the channel media store.

///|
#export_name("live_media_editor_owns")
pub fn live_media_editor_owns(phase : Int, editor_mounted : Bool) -> Bool where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res == (editor_mounted && phase <= 2),
} {
  editor_mounted && phase <= 2
}

///|
#export_name("live_media_timeline_owns")
pub fn live_media_timeline_owns(
  phase : Int,
  editor_mounted : Bool,
  timeline_has_attachment : Bool,
) -> Bool where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res == (timeline_has_attachment && !(editor_mounted && phase <= 2)),
} {
  timeline_has_attachment && !live_media_editor_owns(phase, editor_mounted)
}

///|
/// Total rendered copies of one pasted/dropped media attachment across the
/// editor buffer and the timeline row. Z3 proves `0 <= res <= 1`, and `res == 1`
/// whenever either the editor buffer owns it or the timeline carries it.
#export_name("live_media_rendered_copies")
pub fn live_media_rendered_copies(
  phase : Int,
  editor_mounted : Bool,
  timeline_has_attachment : Bool,
) -> Int where {
  proof_require: phase >= 0 && phase <= 3,
  proof_ensure: res => res >= 0 &&
    res <= 1 &&
    (if (editor_mounted && phase <= 2) || timeline_has_attachment {
      res == 1
    } else {
      res == 0
    }),
} {
  let editor_copies = if live_media_editor_owns(phase, editor_mounted) { 1 } else { 0 }
  let timeline_copies = if live_media_timeline_owns(phase, editor_mounted, timeline_has_attachment) {
    1
  } else {
    0
  }
  editor_copies + timeline_copies
}

///|
/// Phase entered at the instant a commit begins for buffered media:
///   - `dismiss_editor_now == true` (explicit Cmd+Enter / blur): `3` (HandedOff
///     immediately to the outgoing timeline row + seeded media store).
///   - `dismiss_editor_now == false` (seamless pause/keepup promotion or in-place
///     block edit): `2` (Committing — editor buffer retains media until commit settles).
#export_name("live_media_commit_start_phase")
pub fn live_media_commit_start_phase(dismiss_editor_now : Bool) -> Int where {
  proof_ensure: res => res >= 2 &&
    res <= 3 &&
    (if dismiss_editor_now { res == 3 } else { res == 2 }),
} {
  if dismiss_editor_now {
    3
  } else {
    2
  }
}

///|
/// Whether the editor may clear its buffered `attachedFiles` list.
/// Strictly `false` while a commit is still in flight on a mounted editor.
#export_name("live_media_should_clear_editor_buffer")
pub fn live_media_should_clear_editor_buffer(
  dismiss_editor_now : Bool,
  commit_succeeded : Bool,
) -> Bool where {
  proof_ensure: res => res == (dismiss_editor_now || commit_succeeded) &&
    (if !dismiss_editor_now && !commit_succeeded { !res } else { res }),
} {
  dismiss_editor_now || commit_succeeded
}

///|
/// A local object URL may be revoked ONLY when neither the editor buffer nor
/// the channel media store still references it.
#export_name("live_media_can_revoke_local_url")
pub fn live_media_can_revoke_local_url(
  retained_in_editor : Bool,
  seeded_in_store : Bool,
) -> Bool where {
  proof_ensure: res => if retained_in_editor || seeded_in_store {
    !res
  } else {
    res
  },
} {
  !retained_in_editor && !seeded_in_store
}
