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
