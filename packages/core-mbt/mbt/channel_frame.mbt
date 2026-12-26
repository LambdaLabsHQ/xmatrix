///|
/// Fold the evidence for visible rows only. A checked empty edit list is
/// covered. A missing answer is not. A covered answer must match the exact
/// snapshot that requested it, including when the answer is newer.
/// 0 = ready, 1 = incomplete, 2 = incompatible. -1L means no revision
/// supplied by the protocol. Values below -1L denote malformed input.
#export_name("channel_frame_dependency_step")
pub fn channel_frame_dependency_step(
  previous : Int,
  covered : Bool,
  required : Int64,
  received : Int64,
) -> Int where {
  proof_require: previous >= 0 && previous <= 2,
  proof_ensure: res => res >= previous && res <= 2,
  proof_ensure: res => if previous == 2 {
    res == 2
  } else if !covered {
    res == 1
  } else if required < -1L || received < -1L {
    res == 2
  } else if required == -1L || received == required {
    res == previous
  } else {
    res == 2
  },
} {
  if previous == 2 {
    2
  } else if !covered {
    1
  } else if required < -1L || received < -1L {
    2
  } else if required >= 0L && received != required {
    2
  } else {
    previous
  }
}

///|
/// An opening owns one publication. After publication normal live updates
/// take over. A completion for another visit cannot initiate a new read.
/// The history head and content revision are independent lower bounds:
/// appending advances the former, editing can advance only the latter.
/// 0 = wait, 1 = refresh stale data, 2 = publish, 3 = keep the published frame.
#export_name("decide_channel_frame")
pub fn decide_channel_frame(
  required_head : Int64,
  required_revision : Int64,
  has_history : Bool,
  head : Int64,
  revision : Int64,
  dependencies : Int,
  same_opening : Bool,
  viewport_ready : Bool,
  layout_pending : Bool,
  already_revealed : Bool,
) -> Int where {
  proof_require: dependencies >= 0 && dependencies <= 2,
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => (res == 3) == already_revealed,
  proof_ensure: res => if already_revealed || !same_opening || !has_history {
    res != 1
  } else {
    (res == 1) ==
    (required_head < -1L ||
    required_revision < -1L ||
    head < required_head ||
    revision < required_revision ||
    dependencies == 2)
  },
  proof_ensure: res => (res == 2) ==
    (!already_revealed &&
    same_opening &&
    has_history &&
    required_head >= -1L &&
    required_revision >= -1L &&
    head >= required_head &&
    revision >= required_revision &&
    dependencies == 0 &&
    viewport_ready &&
    !layout_pending),
} {
  if already_revealed {
    3
  } else if !same_opening || !has_history {
    0
  } else if required_head < -1L ||
    required_revision < -1L ||
    head < required_head ||
    revision < required_revision ||
    dependencies == 2 {
    1
  } else if dependencies == 1 || !viewport_ready || layout_pending {
    0
  } else {
    2
  }
}

///|
pub(all) struct PinnedOpeningVersion {
  head : Int64
  revision : Int64
}

///|
/// Pins the required lower-bound `(head, revision)` watermark for an opening
/// visit so active Agent / GitHub streaming (`R -> R+1 -> R+2...`) cannot turn
/// the pre-reveal frame gate into a moving-target livelock (#188).
/// `-1L` denotes an unknown / provisional watermark; once a concrete (`>= 0L`)
/// bound is recorded for the current visit, later live increments during the
/// same opening leave the pre-reveal target invariant until publication, after
/// which live incremental updates stream directly on screen.
#export_name("pin_opening_required_version")
pub fn pin_opening_required_version(
  same_visit : Bool,
  already_revealed : Bool,
  pinned_head : Int64,
  pinned_revision : Int64,
  live_head : Int64,
  live_revision : Int64,
) -> PinnedOpeningVersion where {
  proof_require: pinned_head >= -1L &&
    pinned_revision >= -1L &&
    live_head >= -1L &&
    live_revision >= -1L,
  proof_ensure: res => res.head >= -1L && res.revision >= -1L,
  proof_ensure: res => if !same_visit {
    res.head == live_head && res.revision == live_revision
  } else if already_revealed {
    res.head == pinned_head && res.revision == pinned_revision
  } else {
    res.head == (if pinned_head >= 0L { pinned_head } else { live_head }) &&
    res.revision ==
    (if pinned_revision >= 0L { pinned_revision } else { live_revision })
  },
  proof_ensure: res => if same_visit &&
    pinned_head >= 0L &&
    pinned_revision >= 0L {
    res.head == pinned_head && res.revision == pinned_revision
  } else {
    true
  },
} {
  if !same_visit {
    { head: live_head, revision: live_revision }
  } else if already_revealed {
    { head: pinned_head, revision: pinned_revision }
  } else {
    let next_head = if pinned_head >= 0L { pinned_head } else { live_head }
    let next_rev = if pinned_revision >= 0L {
      pinned_revision
    } else {
      live_revision
    }
    { head: next_head, revision: next_rev }
  }
}

///|
/// Pure opening-context readiness verdict across all Frame-0 dependency classes
/// (Memory links/trail + citation summaries, verified page edits, inline linked
/// PageDocuments, and historical diff/edit revisions).
/// `edits_state`: 0 = ready, 1 = fetching, 2 = missing.
/// Returns: 0 = ready (all required non-errored dependencies cached; zero Frame-0 fetches),
/// 1 = pending (no unstarted missing dependency; at least one required read in flight),
/// 2 = missing (at least one required dependency absent and not in flight).
#export_name("opening_context_readiness")
pub fn opening_context_readiness(
  has_memory : Bool,
  edits_state : Int,
  missing_docs : Int,
  fetching_docs : Int,
  missing_revs : Int,
  fetching_revs : Int,
) -> Int where {
  proof_require: edits_state >= 0 &&
    edits_state <= 2 &&
    missing_docs >= 0 &&
    fetching_docs >= 0 &&
    missing_revs >= 0 &&
    fetching_revs >= 0,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => (res == 0) ==
    (has_memory &&
    edits_state == 0 &&
    missing_docs == 0 &&
    fetching_docs == 0 &&
    missing_revs == 0 &&
    fetching_revs == 0),
  proof_ensure: res => (res == 2) ==
    (!has_memory || edits_state == 2 || missing_docs > 0 || missing_revs > 0),
  proof_ensure: res => (res == 1) ==
    (has_memory &&
    edits_state != 2 &&
    missing_docs == 0 &&
    missing_revs == 0 &&
    (edits_state == 1 || fetching_docs > 0 || fetching_revs > 0)),
} {
  if !has_memory || edits_state == 2 || missing_docs > 0 || missing_revs > 0 {
    2
  } else if edits_state == 1 || fetching_docs > 0 || fetching_revs > 0 {
    1
  } else {
    0
  }
}

///|
pub(all) struct OpeningDocBudget {
  take_edited : Int
  take_embeds : Int
  take_inline_reqs : Int
  total : Int
}

///|
/// Priority-ordered full-document budget allocator for `openBundle` packing.
/// Guarantees edited pages take first priority, explicit inline embeds second,
/// and ranked inline linked/editing-trail Memory pages third, while conserving
/// `total == take_edited + take_embeds + take_inline_reqs <= max_docs`.
#export_name("opening_bundle_doc_budget")
pub fn opening_bundle_doc_budget(
  edited_docs : Int,
  embed_docs : Int,
  inline_req_docs : Int,
  max_docs : Int,
) -> OpeningDocBudget where {
  proof_require: edited_docs >= 0 &&
    embed_docs >= 0 &&
    inline_req_docs >= 0 &&
    max_docs >= 0,
  proof_ensure: res => res.take_edited >= 0 &&
    res.take_edited <= edited_docs &&
    res.take_embeds >= 0 &&
    res.take_embeds <= embed_docs &&
    res.take_inline_reqs >= 0 &&
    res.take_inline_reqs <= inline_req_docs &&
    res.total == res.take_edited + res.take_embeds + res.take_inline_reqs &&
    res.total <= max_docs,
  proof_ensure: res => res.take_edited ==
    (if edited_docs < max_docs { edited_docs } else { max_docs }),
  proof_ensure: res => res.take_embeds ==
    (if embed_docs < max_docs - res.take_edited {
      embed_docs
    } else {
      max_docs - res.take_edited
    }),
  proof_ensure: res => res.take_inline_reqs ==
    (if inline_req_docs < max_docs - res.take_edited - res.take_embeds {
      inline_req_docs
    } else {
      max_docs - res.take_edited - res.take_embeds
    }),
} {
  let take_edited = if edited_docs < max_docs { edited_docs } else { max_docs }
  let rem1 = max_docs - take_edited
  let take_embeds = if embed_docs < rem1 { embed_docs } else { rem1 }
  let rem2 = rem1 - take_embeds
  let take_inline_reqs = if inline_req_docs < rem2 {
    inline_req_docs
  } else {
    rem2
  }
  {
    take_edited,
    take_embeds,
    take_inline_reqs,
    total: take_edited + take_embeds + take_inline_reqs,
  }
}

///|
/// Shared-read ownership boundary between a speculative background warmup lane
/// and mounted foreground / card readers:
///   0 = stop starting new lane reads, keep any shared read alive
///   1 = start next read in lane, keep shared reads alive
///   2 = stop starting new lane reads and cancel unowned shared read (active_readers == 0)
/// Proves an already-started shared read is NEVER cancelled while `active_readers > 0`.
#export_name("opening_shared_read_continue")
pub fn opening_shared_read_continue(
  lane_aborted : Bool,
  continue_lane : Bool,
  active_readers : Int,
) -> Int where {
  proof_require: active_readers >= 0,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => (res == 1) == (!lane_aborted && continue_lane),
  proof_ensure: res => (res == 2) == (lane_aborted && active_readers == 0),
  proof_ensure: res => if active_readers > 0 { res != 2 } else { true },
} {
  if !lane_aborted && continue_lane {
    1
  } else if lane_aborted && active_readers == 0 {
    2
  } else {
    0
  }
}

///|
/// Proves whether an opening Flow with older history still needs a pre-paint
/// synchronous viewport measurement before publishing Frame 0.
/// When `guaranteed_filled` already establishes via conservative lower-bound
/// row heights that the selected opening rows cover the viewport, Frame 0 can
/// publish on the first commit without forcing a hidden pre-paint Layout pass
/// or a second React commit.
#export_name("opening_viewport_measure_needed")
pub fn opening_viewport_measure_needed(
  can_fill_older : Bool,
  has_measured_px : Bool,
  guaranteed_filled : Bool,
) -> Bool where {
  proof_ensure: res => res == (can_fill_older && !has_measured_px && !guaranteed_filled),
  proof_ensure: res => if guaranteed_filled { !res } else { true },
  proof_ensure: res => if !can_fill_older || has_measured_px { !res } else { true },
} {
  can_fill_older && !has_measured_px && !guaranteed_filled
}
