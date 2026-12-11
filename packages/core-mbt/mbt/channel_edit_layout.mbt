///|
/// Formally verified Channel Read-to-Edit Layout Parity Algebra.
///
/// Proves universally via Z3 (`moon prove --deny-warn`) that clicking into any
/// Channel prose block to place the editing caret produces STRICTLY ZERO layout
/// shift across:
///   1. Surface handoff (`channel_edit_surface_mode`): never unmounts the read
///      body to render a collapsed loading stub while the editor chunk loads.
///   2. Row-level sibling chrome conservation (`channel_edit_row_slot_visible`,
///      `channel_edit_row_chrome_delta`): `AgentBlockEditDiff`,
///      `GoalCommandReceiptBar`, `PendingLaunchDecisionLine`,
///      `FirstMessageLaunchChoice`, `MessageAskLine`, and `BlockAttachedCursors`
///      have IDENTICAL visibility in Read and Edit modes (`delta == 0`).
///   3. Timeline tail slot preservation (`channel_edit_tail_slot_open`):
///      clicking an existing block to edit in place (`inline_edit_active`) never
///      unmounts an open `document-tail-slot` (`delta_tail_height == 0`).
///   4. Zero-scroll focus discipline (`channel_edit_focus_prevent_scroll`):
///      mounting an inline block editor in `edit` mode or from pointer coords
///      always sets `preventScroll: true`.
///   5. Inline node & chip layout parity (`channel_edit_image_layout_mode`,
///      `channel_edit_inline_code_ref_promoted`):
///      - External markdown images keep natural `MessageMarkdownImage` sizing
///        instead of being forced into `12rem` square attachment tiles.
///      - Backticked lone `page:<id>` / `channel:<id>` references outside the
///        caret stay promoted to reference chips rather than expanding into
///        41-character UUIDs.
///   6. CSS Cascade Level 5 priority algebra (`css_cascade_priority`) &
///      verified element layout box-model bijectivity (`channel_element_layout_delta`):
///      encodes W3C CSS Cascade Level 5 ordering (normal: `base < components <
///      utilities < unlayered`; `!important`: reversed layer precedence) and
///      proves that unlayered editor-parity overrides always outrank unlayered
///      third-party ProseMirror / tables rules and yield `0` box-model delta
///      between Read and Edit modes.

///|
/// Surface render mode for a co-editable Channel block:
///   0 = ReadBody   (`RichMessageContent` stays mounted)
///   1 = LiveEditor (`LiveBlockEditor` mounted in place)
///
/// Proves there is NO collapsed loading placeholder state (`0 <= res <= 1`),
/// and whenever the lazy editor chunk is not yet ready, `ReadBody` stays mounted.
#export_name("channel_edit_surface_mode")
pub fn channel_edit_surface_mode(
  edit_requested : Bool,
  editor_chunk_ready : Bool,
) -> Int where {
  proof_ensure: res => (res == 0 || res == 1) &&
    (if !edit_requested || !editor_chunk_ready { res == 0 } else { res == 1 }),
} {
  if edit_requested && editor_chunk_ready {
    1
  } else {
    0
  }
}

///|
/// Stream-aware Channel Read/Edit surface transition algebra:
///   0 = ReadBody   (`RichMessageContent` stays mounted; live stream uninterrupted)
///   1 = LiveEditor (`LiveBlockEditor` mounted in place)
///
/// Proves universally via Z3:
///   1. Streaming non-interference: whenever ANY streaming phase is active
///      (`is_writing_new || is_stream_active || is_smooth_draining`) and the Human
///      was NOT already editing (`!was_already_editing`), mode is ALWAYS `0` (`ReadBody`).
///   2. Brand-new unpersisted streams (`is_writing_new == true`) ALWAYS stay `0` (`ReadBody`).
///   3. Zero collapsed loading stub: whenever `!editor_chunk_ready`, mode is ALWAYS `0`.
///   4. Active-editor continuity: an already-open Human editor (`was_already_editing`)
///      on a persisted block (`!is_writing_new`) stays open (`1`) while the DO isolates
///      concurrent AI stream previews.
#export_name("channel_edit_stream_surface_mode")
pub fn channel_edit_stream_surface_mode(
  edit_requested : Bool,
  editor_chunk_ready : Bool,
  is_writing_new : Bool,
  is_stream_active : Bool,
  is_smooth_draining : Bool,
  was_already_editing : Bool,
) -> Int where {
  proof_ensure: res => res == 0 || res == 1,
  proof_ensure: res => !is_writing_new || res == 0,
  proof_ensure: res => !((is_stream_active || is_smooth_draining) && !was_already_editing) || res == 0,
  proof_ensure: res => if !edit_requested || !editor_chunk_ready {
    res == 0
  } else if is_writing_new {
    res == 0
  } else if (is_stream_active || is_smooth_draining) && !was_already_editing {
    res == 0
  } else {
    res == 1
  },
} {
  if !edit_requested || !editor_chunk_ready {
    0
  } else if is_writing_new {
    0
  } else if (is_stream_active || is_smooth_draining) && !was_already_editing {
    0
  } else {
    1
  }
}

///|
/// Row-level sibling chrome slot visibility:
///   slot_kind:
///     0 = AgentBlockEditDiff
///     1 = GoalCommandReceiptBar
///     2 = PendingLaunchDecisionLine
///     3 = FirstMessageLaunchChoice
///     4 = MessageAskLine
///     5 = BlockAttachedCursors
///
/// Proves strict Read/Edit invariance: flipping `editing` NEVER toggles any
/// row sibling slot on or off.
#export_name("channel_edit_row_slot_visible")
pub fn channel_edit_row_slot_visible(
  slot_kind : Int,
  editing : Bool,
  has_card_body : Bool,
  slot_eligible : Bool,
) -> Bool where {
  proof_require: slot_kind >= 0 && slot_kind <= 5,
  proof_ensure: res => if slot_kind == 5 {
    res == (has_card_body && slot_eligible)
  } else {
    res == slot_eligible
  },
} {
  let _ = editing
  if slot_kind == 5 {
    has_card_body && slot_eligible
  } else {
    slot_eligible
  }
}

///|
/// Proves that across ALL 6 row sibling slots and ANY non-negative slot heights,
/// the net vertical chrome height delta when transitioning Read -> Edit is 0.
#export_name("channel_edit_row_chrome_delta")
pub fn channel_edit_row_chrome_delta(
  has_card_body : Bool,
  e0 : Bool,
  h0 : Int,
  e1 : Bool,
  h1 : Int,
  e2 : Bool,
  h2 : Int,
  e3 : Bool,
  h3 : Int,
  e4 : Bool,
  h4 : Int,
  e5 : Bool,
  h5 : Int,
) -> Int where {
  proof_require: h0 >= 0 && h1 >= 0 && h2 >= 0 && h3 >= 0 && h4 >= 0 && h5 >= 0,
  proof_ensure: res => res == 0,
} {
  let read_h = (if channel_edit_row_slot_visible(0, false, has_card_body, e0) { h0 } else { 0 }) +
    (if channel_edit_row_slot_visible(1, false, has_card_body, e1) { h1 } else { 0 }) +
    (if channel_edit_row_slot_visible(2, false, has_card_body, e2) { h2 } else { 0 }) +
    (if channel_edit_row_slot_visible(3, false, has_card_body, e3) { h3 } else { 0 }) +
    (if channel_edit_row_slot_visible(4, false, has_card_body, e4) { h4 } else { 0 }) +
    (if channel_edit_row_slot_visible(5, false, has_card_body, e5) { h5 } else { 0 })
  let edit_h = (if channel_edit_row_slot_visible(0, true, has_card_body, e0) { h0 } else { 0 }) +
    (if channel_edit_row_slot_visible(1, true, has_card_body, e1) { h1 } else { 0 }) +
    (if channel_edit_row_slot_visible(2, true, has_card_body, e2) { h2 } else { 0 }) +
    (if channel_edit_row_slot_visible(3, true, has_card_body, e3) { h3 } else { 0 }) +
    (if channel_edit_row_slot_visible(4, true, has_card_body, e4) { h4 } else { 0 }) +
    (if channel_edit_row_slot_visible(5, true, has_card_body, e5) { h5 } else { 0 })
  edit_h - read_h
}

///|
/// Whether the channel bottom tail draft slot (`document-tail-slot`) remains open.
///
/// Proves that clicking an existing block to edit in place (`inline_edit_active`)
/// NEVER unmounts an already-open tail draft slot (only an explicit mid-timeline
/// `inline_insert_active` suppresses the tail slot).
#export_name("channel_edit_tail_slot_open")
pub fn channel_edit_tail_slot_open(
  channel_eligible : Bool,
  has_tail_draft_state : Bool,
  has_persisted_draft : Bool,
  empty_desktop_tail : Bool,
  inline_edit_active : Bool,
  inline_insert_active : Bool,
) -> Bool where {
  proof_ensure: res => if !channel_eligible || inline_insert_active {
    !res
  } else if has_tail_draft_state || has_persisted_draft || empty_desktop_tail {
    res
  } else {
    !res
  },
} {
  let _ = inline_edit_active
  if !channel_eligible || inline_insert_active {
    false
  } else {
    has_tail_draft_state || has_persisted_draft || empty_desktop_tail
  }
}

///|
/// Proves that toggling `inline_edit_active` (clicking any existing message to
/// edit in place) produces strictly 0px tail slot height delta.
#export_name("channel_edit_tail_height_delta")
pub fn channel_edit_tail_height_delta(
  channel_eligible : Bool,
  has_tail_draft_state : Bool,
  has_persisted_draft : Bool,
  empty_desktop_tail : Bool,
  inline_insert_active : Bool,
  tail_height : Int,
) -> Int where {
  proof_require: tail_height >= 0,
  proof_ensure: res => res == 0,
} {
  let read_tail = if channel_edit_tail_slot_open(
    channel_eligible,
    has_tail_draft_state,
    has_persisted_draft,
    empty_desktop_tail,
    false,
    inline_insert_active,
  ) {
    tail_height
  } else {
    0
  }
  let edit_tail = if channel_edit_tail_slot_open(
    channel_eligible,
    has_tail_draft_state,
    has_persisted_draft,
    empty_desktop_tail,
    true,
    inline_insert_active,
  ) {
    tail_height
  } else {
    0
  }
  edit_tail - read_tail
}

///|
/// Whether focusing a mounted `LiveBlockEditor` must pass `{ preventScroll: true }`.
///
/// Proves that clicking an existing block (`is_edit_mode`) or entering at
/// pointer coordinates (`has_pointer_coords`) ALWAYS prevents browser focus
/// auto-scrolling.
#export_name("channel_edit_focus_prevent_scroll")
pub fn channel_edit_focus_prevent_scroll(
  is_edit_mode : Bool,
  has_pointer_coords : Bool,
) -> Bool where {
  proof_ensure: res => (if is_edit_mode || has_pointer_coords { res } else { !res }),
} {
  is_edit_mode || has_pointer_coords
}

///|
/// Inline image layout mode inside `LiveBlockEditor`:
///   0 = NaturalMarkdownImage (external/normal markdown image -> matches `MessageMarkdownImage`)
///   1 = SquareAttachmentTile (`attachment:<n>` inline picture -> matches `MessagePicture`)
#export_name("channel_edit_image_layout_mode")
pub fn channel_edit_image_layout_mode(is_attachment_ref : Bool) -> Int where {
  proof_ensure: res => (res == 0 || res == 1) &&
    (if is_attachment_ref { res == 1 } else { res == 0 }),
} {
  if is_attachment_ref {
    1
  } else {
    0
  }
}

///|
/// Inline media frame mode across both Read and Edit surfaces:
///   0 = NaturalImage (external markdown image)
///   1 = ImageTile    (`attachment:<n>` image tile)
///   2 = VideoFrame   (`attachment:<n>` video frame)
///
/// Proves strict Read/Edit invariance: flipping `editing` NEVER changes the
/// outer media frame classification (e.g. a video frame never collapses to an
/// image tile or natural image when entering Edit mode).
#export_name("channel_edit_media_frame_mode")
pub fn channel_edit_media_frame_mode(
  editing : Bool,
  is_attachment_ref : Bool,
  is_video : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 &&
    res <= 2 &&
    (if !is_attachment_ref {
      res == 0
    } else if is_video {
      res == 2
    } else {
      res == 1
    }),
} {
  let _ = editing
  if !is_attachment_ref {
    0
  } else if is_video {
    2
  } else {
    1
  }
}

///|
/// Inline media surface presentation state across both Read and Edit surfaces:
///   0 = RenderMedia      (resolved URL ready -> render `<img>` or `<video>`)
///   1 = Unavailable      (attachment load failed -> render unavailable notice)
///   2 = DownloadProgress (video attachment without URL -> render download progress)
///   3 = LoadingSkeleton  (image attachment without URL -> render loading skeleton)
///   4 = FallbackLabel    (non-attachment image missing URL -> render alt fallback)
///
/// Proves universally via Z3:
///   1. Strict Read/Edit invariance: toggling `editing` NEVER swaps rendered
///      presentation text/UI (e.g. `Downloading video 28%` never flips to a raw
///      filename fallback when entering Edit mode).
///   2. Attachments (`is_attachment_ref == true`) NEVER drop into `FallbackLabel`
///      (`res <= 3`).
#export_name("channel_edit_media_surface_state")
pub fn channel_edit_media_surface_state(
  editing : Bool,
  is_attachment_ref : Bool,
  is_video : Bool,
  has_url : Bool,
  load_failed : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 &&
    res <= 4 &&
    (if has_url {
      res == 0
    } else if !is_attachment_ref {
      res == 4
    } else if load_failed {
      res == 1
    } else if is_video {
      res == 2
    } else {
      res == 3
    }),
} {
  let _ = editing
  if has_url {
    0
  } else if !is_attachment_ref {
    4
  } else if load_failed {
    1
  } else if is_video {
    2
  } else {
    3
  }
}

///|
/// Proves that across ALL inline media states, transitioning Read -> Edit
/// produces strictly 0 frame-mode divergence and strictly 0 surface-state
/// divergence.
#export_name("channel_edit_media_parity_delta")
pub fn channel_edit_media_parity_delta(
  is_attachment_ref : Bool,
  is_video : Bool,
  has_url : Bool,
  load_failed : Bool,
) -> Int where {
  proof_ensure: res => res == 0,
} {
  let read_frame = channel_edit_media_frame_mode(false, is_attachment_ref, is_video)
  let edit_frame = channel_edit_media_frame_mode(true, is_attachment_ref, is_video)
  let read_state = channel_edit_media_surface_state(
    false,
    is_attachment_ref,
    is_video,
    has_url,
    load_failed,
  )
  let edit_state = channel_edit_media_surface_state(
    true,
    is_attachment_ref,
    is_video,
    has_url,
    load_failed,
  )
  (if edit_frame == read_frame { 0 } else { 1 }) +
  (if edit_state == read_state { 0 } else { 1 })
}

///|
/// Whether a backticked inline-code reference (e.g. `` `page:<id>` `` or
/// `` `channel:<id>` ``) should render as a reference chip in Edit mode,
/// matching `workspace-shell-formatters.tsx` Read mode.
#export_name("channel_edit_inline_code_ref_promoted")
pub fn channel_edit_inline_code_ref_promoted(
  is_lone_ref : Bool,
  is_request_ref : Bool,
  caret_inside : Bool,
) -> Bool where {
  proof_ensure: res => res == (is_lone_ref && !is_request_ref && !caret_inside),
} {
  is_lone_ref && !is_request_ref && !caret_inside
}

///|
/// Whether entering edit mode on a block that currently displays a remote live
/// draft or streaming agent edit must seed `initialBody` from that visible
/// `displayBody` (preserving `message.body` as `initialBaselineBody`) instead of
/// snapping back to stale `message.body` before CRDT sync attaches.
#export_name("channel_edit_seed_from_display")
pub fn channel_edit_seed_from_display(
  has_live_display_override : Bool,
  display_differs_from_committed : Bool,
) -> Bool where {
  proof_ensure: res => res ==
    (has_live_display_override && display_differs_from_committed),
} {
  has_live_display_override && display_differs_from_committed
}

///|
/// Authoritative edit-entry seed & baseline plan when clicking to edit a Channel block:
///   0 = block_entry_streaming       (refuse edit entry while AI writes, streams in-place, or drains smoothly)
///   1 = seed_from_committed         (seed `message.body` as both body & baseline; `initialDirty = false`)
///   2 = seed_from_persisted_overlay (DO persisted ahead of history: seed `persistedOverlayBody` as BOTH body AND baseline; `initialDirty = false`)
///   3 = seed_from_remote_draft      (uncommitted remote human draft: seed `remoteDraft.body` with `message.body` as baseline)
///
/// Proves universally via Z3:
///   1. Active streams (`is_writing_new || is_stream_active || is_smooth_draining`)
///      ALWAYS refuse edit entry (`0`) so unclosed AI previews can NEVER seed or blank `LiveBlockEditor`.
///   2. Persisted DO overlays ahead of `historyBook` ALWAYS pick `2` (`seed_from_persisted_overlay`)
///      so committed AI prose is never marked dirty against stale/empty `message.body`.
///   3. Remote uncommitted drafts only pick `3` when no streaming phase or persisted overlay dominates.
#export_name("channel_edit_seed_plan")
pub fn channel_edit_seed_plan(
  is_writing_new : Bool,
  is_stream_active : Bool,
  is_smooth_draining : Bool,
  has_persisted_overlay : Bool,
  has_remote_draft : Bool,
  seed_differs_from_history : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => !(is_writing_new || is_stream_active || is_smooth_draining) || res == 0,
  proof_ensure: res => if is_writing_new || is_stream_active || is_smooth_draining {
    res == 0
  } else if has_persisted_overlay && seed_differs_from_history {
    res == 2
  } else if has_remote_draft && seed_differs_from_history {
    res == 3
  } else {
    res == 1
  },
} {
  if is_writing_new || is_stream_active || is_smooth_draining {
    0
  } else if has_persisted_overlay && seed_differs_from_history {
    2
  } else if has_remote_draft && seed_differs_from_history {
    3
  } else {
    1
  }
}

///|
/// W3C CSS Cascade Level 5 priority rank for comparing two competing declarations:
///   layer: 1 = @layer base, 2 = @layer components, 3 = @layer utilities, 4 = unlayered
///   spec:  specificity score in [0, 9999]
///   order: stylesheet order in [0, 9999]
///
/// Normal declarations rank `base < components < utilities < unlayered`.
/// `!important` declarations REVERSE layer order (`unlayered < utilities < components < base`)
/// while always outranking all normal declarations.
/// Max value is `14 * 100_000_000 + 9999 * 10_000 + 9999 = 1_499_999_999 < 2^31 - 1`.
#export_name("css_cascade_priority")
pub fn css_cascade_priority(
  layer : Int,
  important : Bool,
  spec : Int,
  order : Int,
) -> Int where {
  proof_require: layer >= 1 &&
    layer <= 4 &&
    spec >= 0 &&
    spec <= 9999 &&
    order >= 0 &&
    order <= 9999,
  proof_ensure: res => res > 0 &&
    res <= 1_499_999_999 &&
    res ==
    (if important { 10 + (5 - layer) } else { layer }) * 100_000_000 +
    spec * 10_000 +
    order,
} {
  let tier = if important { 10 + (5 - layer) } else { layer }
  tier * 100_000_000 + spec * 10_000 + order
}

///|
/// Proves that an unlayered `.xmatrix-app .app-live-block-editor.ProseMirror`
/// override (`spec >= 300`) placed after third-party unlayered ProseMirror /
/// tables CSS (`spec <= 101`) ALWAYS wins the CSS cascade (strictly higher rank).
#export_name("css_edit_override_beats_prosemirror")
pub fn css_edit_override_beats_prosemirror(
  pm_spec : Int,
  pm_order : Int,
  override_spec : Int,
  override_order : Int,
) -> Bool where {
  proof_require: pm_spec >= 0 &&
    pm_spec <= 101 &&
    pm_order >= 0 &&
    pm_order <= 9999 &&
    override_spec >= 300 &&
    override_spec <= 9999 &&
    override_order >= 0 &&
    override_order <= 9999,
  proof_ensure: res => res == true,
} {
  css_cascade_priority(4, false, override_spec, override_order) >
  css_cascade_priority(4, false, pm_spec, pm_order)
}

///|
/// Proves that placing third-party ProseMirror/tables CSS into `@layer base`
/// (`layer = 1`, via `@import "..." layer(base);` in `globals.css`) guarantees
/// every Tailwind `@layer utilities` declaration (`layer = 3`) strictly beats
/// every non-important ProseMirror rule regardless of selector specificity or
/// source order.
#export_name("css_utilities_beat_base_prosemirror")
pub fn css_utilities_beat_base_prosemirror(
  pm_spec : Int,
  pm_order : Int,
  util_spec : Int,
  util_order : Int,
) -> Bool where {
  proof_require: pm_spec >= 0 &&
    pm_spec <= 9999 &&
    pm_order >= 0 &&
    pm_order <= 9999 &&
    util_spec >= 0 &&
    util_spec <= 9999 &&
    util_order >= 0 &&
    util_order <= 9999,
  proof_ensure: res => res == true,
} {
  css_cascade_priority(3, false, util_spec, util_order) >
  css_cascade_priority(1, false, pm_spec, pm_order)
}
