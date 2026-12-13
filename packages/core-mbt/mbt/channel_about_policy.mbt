///|
/// Formally verified Channel About scheduling, title-settling, and watermark
/// staleness/superseding algebra (Z3 via `moon prove`).
///
/// Single source of truth shared by Hub scheduling/reconciliation and Web UI
/// staleness indicators.
///
/// Event kind codes:
///   0 = first_message       (6_000 ms)
///   1 = first_message_edit  (8_000 ms)
///   2 = final_turn          (6_000 ms)
///   3 = edit                (18_000 ms)
///   4 = new_message         (25_000 ms)

///|
#export_name("channel_about_trigger_delay_ms")
pub fn channel_about_trigger_delay_ms(event_kind : Int) -> Int64 where {
  proof_require: event_kind >= 0 && event_kind <= 4,
  proof_ensure: res => res >= 6000L && res <= 25000L,
  proof_ensure: res => if event_kind == 0 {
    res == 6000L
  } else if event_kind == 1 {
    res == 8000L
  } else if event_kind == 2 {
    res == 6000L
  } else if event_kind == 3 {
    res == 18000L
  } else {
    res == 25000L
  },
} {
  if event_kind == 0 {
    6000L
  } else if event_kind == 1 {
    8000L
  } else if event_kind == 2 {
    6000L
  } else if event_kind == 3 {
    18000L
  } else {
    25000L
  }
}

///|
pub(all) struct ChannelAboutScheduleDecision {
  dirty_since_ms : Int64
  due_at_ms : Int64
}

///|
/// Coalesces a trailing-debounce schedule while capping total deferral at
/// `dirty_since_ms + max_wait_ms` so continuously edited channels cannot starve.
#export_name("channel_about_coalesce_schedule")
pub fn channel_about_coalesce_schedule(
  now_ms : Int64,
  delay_ms : Int64,
  has_existing_dirty : Bool,
  existing_dirty_since_ms : Int64,
  max_wait_ms : Int64,
) -> ChannelAboutScheduleDecision where {
  proof_require: now_ms >= 0L && now_ms <= 4000000000000L,
  proof_require: delay_ms > 0L && delay_ms <= 60000L,
  proof_require: max_wait_ms >= 1000L && max_wait_ms <= 3600000L,
  proof_require: if has_existing_dirty {
    existing_dirty_since_ms >= 0L && existing_dirty_since_ms <= now_ms
  } else {
    true
  },
  // Starvation freedom: due time never exceeds first-dirty + max_wait_ms.
  proof_ensure: res => res.due_at_ms <= res.dirty_since_ms + max_wait_ms,
  // Dirty origin is preserved across coalesced edits and never lies in the future.
  proof_ensure: res => res.dirty_since_ms >= 0L && res.dirty_since_ms <= now_ms,
  proof_ensure: res => if has_existing_dirty {
    res.dirty_since_ms == existing_dirty_since_ms
  } else {
    res.dirty_since_ms == now_ms
  },
  // Due time never precedes the dirty origin.
  proof_ensure: res => res.due_at_ms >= res.dirty_since_ms,
  // Fresh schedules fire at exactly now + delay when delay fits within max_wait.
  proof_ensure: res => if !has_existing_dirty && delay_ms <= max_wait_ms {
    res.due_at_ms == now_ms + delay_ms
  } else {
    true
  },
} {
  let dirty_since_ms = if has_existing_dirty {
    existing_dirty_since_ms
  } else {
    now_ms
  }
  let candidate_due = now_ms + delay_ms
  let cap = dirty_since_ms + max_wait_ms
  let due_at_ms = if candidate_due <= cap { candidate_due } else { cap }
  { dirty_since_ms, due_at_ms }
}

///|
pub(all) struct ChannelAboutNameDecision {
  generate_name : Bool
  preserve_existing_name : Bool
  settle_after_write : Bool
}

///|
/// Automatic title policy shared across initial naming and ongoing summary refreshes:
/// - Human-named channels (`!auto_name`) are never renamed automatically.
/// - First-message readings (`through_sequence < 2`) name without settling so the
///   first Agent reply can calibrate the title freely.
/// - Readings at `through_sequence >= 2` mark the initial auto-name as settled
///   (`settle_after_write`). Subsequent automatic refreshes on auto-named channels
///   still permit renaming (`generate_name: true`), but set `preserve_existing_name: true`
///   so the prompt keeps the current title verbatim unless the main topic substantially
///   evolved or shifted (preventing unnecessary sidebar jitter while letting long
///   channels stay accurate).
/// - Explicit manual refresh (`force_name`) freely regenerates an auto-named channel's
///   title (`preserve_existing_name: false`).
#export_name("channel_about_name_decision")
pub fn channel_about_name_decision(
  auto_name : Bool,
  auto_name_settled : Bool,
  force_name : Bool,
  through_sequence : Int,
) -> ChannelAboutNameDecision where {
  proof_require: through_sequence >= 0,
  // I1: Human-named channels are never automatically renamed, preserved, or settled.
  proof_ensure: res => if !auto_name {
    !res.generate_name && !res.preserve_existing_name && !res.settle_after_write
  } else {
    true
  },
  // I2: Auto-named channels always allow automatic title evaluation.
  proof_ensure: res => if auto_name {
    res.generate_name
  } else {
    true
  },
  // I3: Stability-preserving evolution applies strictly to automatic refreshes on
  // already-settled auto-named channels (not initial naming or manual force_name).
  proof_ensure: res => res.preserve_existing_name == (
    auto_name && auto_name_settled && !force_name
  ),
  // I4: First-message readings never mark the initial title settled prematurely.
  proof_ensure: res => if through_sequence < 2 {
    !res.settle_after_write
  } else {
    true
  },
  // I5: Settling occurs iff an auto-named channel is read at through_sequence >= 2.
  proof_ensure: res => res.settle_after_write == (
    auto_name && through_sequence >= 2
  ),
} {
  if !auto_name {
    {
      generate_name: false,
      preserve_existing_name: false,
      settle_after_write: false,
    }
  } else {
    let settle_after_write = through_sequence >= 2
    let preserve_existing_name = auto_name_settled && !force_name
    { generate_name: true, preserve_existing_name, settle_after_write }
  }
}

///|
pub(all) struct ChannelAboutStaleness {
  behind : Bool
  newer_messages : Int
  edited_since : Bool
}

///|
/// Unified `(sequence, contentRevision)` staleness algebra shared by Hub
/// (`channelAboutBehind`) and Web UI (`summaryStaleness`).
#export_name("channel_about_watermark_staleness")
pub fn channel_about_watermark_staleness(
  has_summary : Bool,
  has_source : Bool,
  current_sequence : Int,
  through_sequence : Int,
  has_current_rev : Bool,
  current_rev : Int,
  has_through_rev : Bool,
  through_rev : Int,
) -> ChannelAboutStaleness where {
  proof_require: current_sequence >= 0 && current_sequence <= 1000000000,
  proof_require: through_sequence >= 0 && through_sequence <= 1000000000,
  proof_require: current_rev >= 0 && current_rev <= 1000000000,
  proof_require: through_rev >= 0 && through_rev <= 1000000000,
  proof_ensure: res => res.newer_messages >= 0,
  // Empty conversations are never behind and have zero newer messages.
  proof_ensure: res => if current_sequence < 1 {
    !res.behind && res.newer_messages == 0
  } else {
    true
  },
  // Non-empty conversations without a summary or without a source are always behind.
  proof_ensure: res => if current_sequence >= 1 && !has_summary {
    res.behind
  } else {
    true
  },
  proof_ensure: res => if current_sequence >= 1 && !has_source {
    res.behind
  } else {
    true
  },
  // Newer messages or in-place edits since the recorded watermark mark the summary behind.
  proof_ensure: res => if current_sequence >= 1 && res.newer_messages > 0 {
    res.behind
  } else {
    true
  },
  proof_ensure: res => if current_sequence >= 1 && res.edited_since {
    res.behind
  } else {
    true
  },
  // Matching watermark with an existing summary is strictly current.
  proof_ensure: res => if has_summary &&
    has_source &&
    current_sequence >= 1 &&
    current_sequence <= through_sequence {
    if !has_current_rev {
      !res.behind && res.newer_messages == 0 && !res.edited_since
    } else if has_through_rev && current_rev <= through_rev {
      !res.behind && res.newer_messages == 0 && !res.edited_since
    } else {
      true
    }
  } else {
    true
  },
} {
  let newer_messages = if has_source &&
    through_sequence > 0 &&
    current_sequence > through_sequence {
    current_sequence - through_sequence
  } else {
    0
  }
  let edited_since = has_source &&
    has_current_rev &&
    has_through_rev &&
    current_rev > through_rev
  let rev_ahead = has_current_rev &&
    current_rev > (if has_through_rev { through_rev } else { 0 })
  let behind = if current_sequence < 1 {
    false
  } else {
    !has_summary || !has_source || current_sequence > through_sequence || rev_ahead
  }
  { behind, newer_messages, edited_since }
}

///|
/// Monotonic watermark superseding rule matching `channel_about_task_superseded_v2`:
/// an incoming About reading supersedes an existing one iff it advances
/// `through_sequence`, or matches `through_sequence` with a strictly newer
/// `through_content_revision`.
#export_name("channel_about_write_supersedes")
pub fn channel_about_write_supersedes(
  incoming_seq : Int,
  incoming_has_rev : Bool,
  incoming_rev : Int,
  existing_has_seq : Bool,
  existing_seq : Int,
  existing_has_rev : Bool,
  existing_rev : Int,
) -> Bool where {
  proof_require: incoming_seq >= 0 && incoming_seq <= 1000000000,
  proof_require: incoming_rev >= 0 && incoming_rev <= 1000000000,
  proof_require: existing_seq >= 0 && existing_seq <= 1000000000,
  proof_require: existing_rev >= 0 && existing_rev <= 1000000000,
  // Never regress to an earlier message sequence.
  proof_ensure: res => if existing_has_seq && incoming_seq < existing_seq {
    !res
  } else {
    true
  },
  // First write or strict sequence advance always supersedes.
  proof_ensure: res => if !existing_has_seq { res } else { true },
  proof_ensure: res => if incoming_seq > existing_seq { res } else { true },
  // Same-sequence write supersedes iff it carries a strictly newer content revision.
  proof_ensure: res => if existing_has_seq && incoming_seq == existing_seq {
    if !incoming_has_rev {
      !res
    } else if existing_has_rev {
      res == (incoming_rev > existing_rev)
    } else {
      res == (incoming_rev > 0)
    }
  } else {
    true
  },
} {
  if !existing_has_seq || incoming_seq > existing_seq {
    true
  } else if incoming_seq < existing_seq {
    false
  } else {
    incoming_has_rev &&
    incoming_rev > (if existing_has_rev { existing_rev } else { 0 })
  }
}
