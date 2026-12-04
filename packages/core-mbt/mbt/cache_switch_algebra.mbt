// Formal zero-delay channel switch, per-space catalog/page cache admission,
// and bounded history warmup dispatch invariants. Proved by Z3 via `moon prove`.

///|
/// Decides how entering/switching to a Channel should acquire its latest window:
///   0 = SkipAlreadyFresh (live socket already answered current focus; no force/gap)
///   1 = HttpImmediate (start direct-to-Hub HTTP read at once, racing with WS)
///   2 = WaitSocketPaintedGrace (a painted window is already on screen while WS catches up)
#export_name("decide_channel_switch_read")
pub fn decide_channel_switch_read(
  force_refresh : Bool,
  has_manifest_gap : Bool,
  focus_answered : Bool,
  has_preload : Bool,
  has_painted_window : Bool,
  socket_will_serve : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !has_painted_window { res != 2 } else { true },
  proof_ensure: res => if force_refresh || has_manifest_gap { res == 1 } else { true },
  proof_ensure: res => if !force_refresh && !has_manifest_gap && focus_answered { res == 0 } else { true },
  proof_ensure: res => if !force_refresh && !has_manifest_gap && !focus_answered && has_preload { res == 1 } else { true },
} {
  if force_refresh || has_manifest_gap {
    1
  } else if focus_answered {
    0
  } else if !has_preload && has_painted_window && socket_will_serve {
    2
  } else {
    1
  }
}

///|
/// Fail-closed admission for per-Space presentation catalog snapshots.
#export_name("space_catalog_cache_admitted")
pub fn space_catalog_cache_admitted(
  owner_match : Bool,
  space_match : Bool,
  channel_count : Int,
) -> Bool where {
  proof_require: channel_count >= 0,
  proof_ensure: res => if !owner_match || !space_match || channel_count == 0 { !res } else { res },
} {
  owner_match && space_match && channel_count > 0
}

///|
/// Fail-closed admission & revision monotonicity for cached Page documents.
/// Never admits a cached copy belonging to another user/Space/Page or older
/// than a known server head revision.
#export_name("page_cache_admitted")
pub fn page_cache_admitted(
  owner_match : Bool,
  space_match : Bool,
  page_match : Bool,
  has_known_server_rev : Bool,
  cached_rev : Int,
  server_rev : Int,
) -> Bool where {
  proof_require: cached_rev >= 0,
  proof_require: server_rev >= 0,
  proof_ensure: res => if !owner_match || !space_match || !page_match { !res } else { true },
  proof_ensure: res => if has_known_server_rev && cached_rev < server_rev { !res } else { true },
} {
  if !owner_match || !space_match || !page_match {
    false
  } else if has_known_server_rev && cached_rev < server_rev {
    false
  } else {
    true
  }
}

///|
/// Bounded warmup batch dispatch count for background Channel history preloading.
#export_name("warmup_dispatch_count")
pub fn warmup_dispatch_count(
  eligible_count : Int,
  in_flight : Int,
  max_concurrency : Int,
  max_channels : Int,
) -> Int where {
  proof_require: eligible_count >= 0,
  proof_require: in_flight >= 0,
  proof_require: max_concurrency >= 1,
  proof_require: max_channels >= 0,
  proof_ensure: res => res >= 0 && res <= eligible_count && res <= max_channels,
  proof_ensure: res => if in_flight >= max_concurrency { res == 0 } else { in_flight + res <= max_concurrency },
} {
  if in_flight >= max_concurrency {
    0
  } else {
    let free = max_concurrency - in_flight
    let capped_by_eligible = if eligible_count < free { eligible_count } else { free }
    if capped_by_eligible < max_channels {
      capped_by_eligible
    } else {
      max_channels
    }
  }
}
