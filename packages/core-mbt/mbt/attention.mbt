///|
/// Verified single-instance Agent attention stream algebra.
///
/// Verb codes:
///   0 = idle
///   1 = reading
///   2 = thinking
///   3 = tool
///   4 = writing
///   5 = editing
///   6 = waiting
///   7 = other active verb (forward-compatible)
///
/// Diff action codes:
///   0 = Noop (null -> null)
///   1 = EvictPrevOnly (prev -> null)
///   2 = EvictPrevAndFocusNext (prev in A -> next in B, A != B)
///   3 = FocusNextOnly (null -> next, or same-container update)

///|
#export_name("attention_is_active_verb")
pub fn attention_is_active_verb(verb : Int) -> Bool where {
  proof_ensure: res => res == (verb != 0),
} {
  verb != 0
}

///|
#export_name("attention_is_busy_verb")
pub fn attention_is_busy_verb(verb : Int) -> Bool where {
  proof_ensure: res => res == (verb >= 3 && verb <= 6),
} {
  verb >= 3 && verb <= 6
}

///|
/// Clamps an explicit timestamp into `[0, now_ms]` so host clock skew can never
/// fabricate future or negative phase start times.
#export_name("attention_clamp_since")
pub fn attention_clamp_since(raw_since : Int64, now_ms : Int64) -> Int64 where {
  proof_require: now_ms >= 0L,
  proof_ensure: res => res >= 0L && res <= now_ms,
} {
  if raw_since < 0L {
    0L
  } else if raw_since > now_ms {
    now_ms
  } else {
    raw_since
  }
}

///|
/// Pure per-phase clock law:
/// - Staying in the same active phase (`same_container && prev_verb == next_verb`
///   and for `tool`, `same_object`) preserves `prev_since`.
/// - Any phase change (including `reading -> thinking`, `tool -> thinking`,
///   `writing -> thinking`, or switching to a different tool) resets the phase
///   clock to `now_ms`, unless a bounded `explicit_since` is supplied (hydration,
///   `waiting.sinceMillis`, or a late-watch runtime `phaseSince`).
/// - Transitioning out of `reading` into active non-waiting work with an explicit
///   timestamp clamps below at `min(max(prev_since, 0), now_ms)` so pre-delivery
///   or startup latency can never leak backwards into the active phase.
#export_name("attention_resolve_phase_since")
pub fn attention_resolve_phase_since(
  has_explicit_since : Bool,
  explicit_since : Int64,
  has_prev : Bool,
  same_container : Bool,
  prev_verb : Int,
  next_verb : Int,
  same_object : Bool,
  prev_since : Int64,
  now_ms : Int64,
) -> Int64 where {
  proof_require: now_ms >= 0L,
  proof_ensure: res => if has_explicit_since {
    res >= 0L && res <= now_ms
  } else if !has_prev ||
    !same_container ||
    prev_verb == 0 ||
    next_verb == 0 ||
    prev_verb != next_verb ||
    (next_verb == 3 && !same_object) {
    res == now_ms
  } else {
    res == prev_since
  },
} {
  if has_explicit_since {
    let clamped = attention_clamp_since(explicit_since, now_ms)
    if has_prev &&
      same_container &&
      prev_verb == 1 &&
      next_verb != 1 &&
      next_verb != 6 {
      let floor = attention_clamp_since(prev_since, now_ms)
      if clamped < floor {
        floor
      } else {
        clamped
      }
    } else {
      clamped
    }
  } else if !has_prev ||
    !same_container ||
    prev_verb == 0 ||
    next_verb == 0 ||
    prev_verb != next_verb ||
    (next_verb == 3 && !same_object) {
    now_ms
  } else {
    prev_since
  }
}

///|
/// Focus decision outcome:
///   action = 0 -> ClearToNull (inactive verb with no resolved block)
///   action = 1 -> KeepPrev (softRead never downgrades busy same-block locus)
///   action = 2 -> EmitIdle (inactive verb with resolved block)
///   action = 3 -> EmitActive (active verb)
pub(all) struct AttentionFocusDecision {
  action : Int
  since : Int64
  keep_waiting_on : Bool
}

///|
#export_name("attention_decide_focus")
pub fn attention_decide_focus(
  has_prev : Bool,
  same_container : Bool,
  same_block : Bool,
  prev_verb : Int,
  prev_since : Int64,
  next_verb : Int,
  same_object : Bool,
  soft_read : Bool,
  has_resolved_block : Bool,
  has_explicit_since : Bool,
  explicit_since : Int64,
  now_ms : Int64,
) -> AttentionFocusDecision where {
  proof_require: now_ms >= 0L,
  proof_ensure: res => res.action >= 0 && res.action <= 3,
  proof_ensure: res => if soft_read &&
    next_verb == 1 &&
    has_prev &&
    same_container &&
    same_block &&
    prev_verb >= 3 &&
    prev_verb <= 6 {
    res.action == 1
  } else if next_verb == 0 && !has_resolved_block {
    res.action == 0
  } else if next_verb == 0 && has_resolved_block {
    res.action == 2
  } else {
    res.action == 3
  },
  proof_ensure: res => if res.action == 3 {
    res.keep_waiting_on == (next_verb == 6)
  } else {
    !res.keep_waiting_on
  },
  proof_ensure: res => if res.action == 0 {
    res.since == now_ms
  } else if res.action == 1 {
    res.since == prev_since
  } else if res.action == 2 {
    res.since >= 0L && res.since <= now_ms
  } else if has_explicit_since {
    res.since >= 0L && res.since <= now_ms
  } else {
    res.since == now_ms || res.since == prev_since
  },
} {
  let prev_busy = prev_verb >= 3 && prev_verb <= 6
  if soft_read &&
    next_verb == 1 &&
    has_prev &&
    same_container &&
    same_block &&
    prev_busy {
    { action: 1, since: prev_since, keep_waiting_on: false }
  } else if next_verb == 0 {
    if !has_resolved_block {
      { action: 0, since: now_ms, keep_waiting_on: false }
    } else {
      let s = if has_explicit_since {
        attention_clamp_since(explicit_since, now_ms)
      } else {
        now_ms
      }
      { action: 2, since: s, keep_waiting_on: false }
    }
  } else {
    let s = attention_resolve_phase_since(
      has_explicit_since, explicit_since, has_prev, same_container, prev_verb,
      next_verb, same_object, prev_since, now_ms,
    )
    { action: 3, since: s, keep_waiting_on: next_verb == 6 }
  }
}

///|
/// Rest decision outcome:
///   0 = ClearToNull (missing actor, container, or block -> never fabricate phantom resting cursor)
///   1 = KeepPrev (rest targeted an unrelated container -> cross-container isolation)
///   2 = EmitResting (idle locus on resolved container & block)
#export_name("attention_decide_rest")
pub fn attention_decide_rest(
  has_prev : Bool,
  has_input_container : Bool,
  same_container : Bool,
  allow_cross_container_return : Bool,
  has_resolved_actor : Bool,
  has_resolved_container : Bool,
  has_resolved_block : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if has_input_container &&
    has_prev &&
    !same_container &&
    !allow_cross_container_return {
    res == 1
  } else if !has_resolved_actor ||
    !has_resolved_container ||
    !has_resolved_block {
    res == 0
  } else {
    res == 2
  },
} {
  if has_input_container &&
    has_prev &&
    !same_container &&
    !allow_cross_container_return {
    1
  } else if !has_resolved_actor ||
    !has_resolved_container ||
    !has_resolved_block {
    0
  } else {
    2
  }
}

///|
/// Returns true iff leave targets a different container than prev (so prev stays intact).
#export_name("attention_leave_keeps_prev")
pub fn attention_leave_keeps_prev(
  has_prev : Bool,
  has_target_container : Bool,
  same_container : Bool,
) -> Bool where {
  proof_ensure: res => res ==
    (has_prev && has_target_container && !same_container),
} {
  has_prev && has_target_container && !same_container
}

///|
/// Atomic cross-container eviction algebra:
///   0 = Noop
///   1 = EvictPrevOnly
///   2 = EvictPrevAndFocusNext (guaranteed whenever container switches!)
///   3 = FocusNextOnly
#export_name("attention_classify_locus_diff")
pub fn attention_classify_locus_diff(
  has_prev : Bool,
  has_next : Bool,
  same_container : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 3,
  proof_ensure: res => if !has_prev && !has_next {
    res == 0
  } else if has_prev && !has_next {
    res == 1
  } else if has_prev && has_next && !same_container {
    res == 2
  } else {
    res == 3
  },
} {
  if !has_prev && !has_next {
    0
  } else if has_prev && !has_next {
    1
  } else if has_prev && has_next && !same_container {
    2
  } else {
    3
  }
}

///|
#export_name("attention_should_keep_channel_presence")
pub fn attention_should_keep_channel_presence(
  verb : Int,
  is_agent : Bool,
  has_block : Bool,
) -> Bool where {
  proof_ensure: res => res == (verb != 0 || (is_agent && has_block)),
} {
  verb != 0 || (is_agent && has_block)
}

///|
#export_name("attention_is_presence_alive")
pub fn attention_is_presence_alive(
  is_user : Bool,
  now : Int64,
  since : Int64,
  ttl_ms : Int64,
) -> Bool where {
  proof_require: ttl_ms > 0L,
  proof_ensure: res => if !is_user {
    res
  } else {
    res == (now - since < ttl_ms)
  },
} {
  if !is_user {
    true
  } else {
    now - since < ttl_ms
  }
}

///|
/// Intra-block character span resolution policy for `reduceAgentLocus`:
///   0 = clear (drop charOffset/charEnd -> render at block tail)
///   1 = use_input (use explicitly supplied charOffset/charEnd)
///   2 = preserve_prev (keep prev charOffset/charEnd on the same resolved block)
///
/// Law:
/// - Explicit input offset always wins (`1`).
/// - Without an explicit input offset, moving to a different block clears (`0`).
/// - On the same resolved block, an offset-less write/edit (`verb == 4 || verb == 5`)
///   clears stale prior offsets (`0`) so appending at the bottom never stays pinned
///   to an older upper offset; non-write phases (`idle`, `reading`, `thinking`,
///   `tool`, `waiting`) preserve the last known offset (`2`).
#export_name("attention_resolve_char_span_mode")
pub fn attention_resolve_char_span_mode(
  has_input_offset : Bool,
  same_resolved_block : Bool,
  next_verb : Int,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if has_input_offset {
    res == 1
  } else if !same_resolved_block || next_verb == 4 || next_verb == 5 {
    res == 0
  } else {
    res == 2
  },
} {
  if has_input_offset {
    1
  } else if !same_resolved_block || next_verb == 4 || next_verb == 5 {
    0
  } else {
    2
  }
}

///|
/// Monotonic live-frame block target selection for Hub `live-output-watches`:
///   0 = use_explicit (honor the frame's explicit target block)
///   1 = keep_attention_anchor (ignore ephemeral work/trigger fallback and keep existing Channel trace)
///   2 = infer_anchor_or_fallback (no explicit target; infer from attention anchor -> activeMessageId)
///
/// Law:
/// - Concrete structural targets (`editMessageId`, `replyMessageId`, `anchorMessageId`)
///   always win (`0`).
/// - When a frame only carries `workingPresence.blockId`:
///   - If an attention anchor already exists in this Channel AND the candidate equals
///     either an ephemeral `workMessageId` OR (during a non-writing frame) the triggering
///     `activeMessageId`, keep the existing attention anchor (`1`) so thinking/tool frames
///     never regress the cursor back up to the triggering prompt.
///   - Otherwise honor `workingPresence.blockId` (`0`).
/// - Otherwise infer from attention anchor or fallback (`2`).
#export_name("attention_live_frame_target_mode")
pub fn attention_live_frame_target_mode(
  has_structural_target : Bool,
  has_working_presence_block : Bool,
  has_attention_anchor : Bool,
  wp_matches_work_block : Bool,
  wp_matches_active_trigger : Bool,
  is_writing_frame : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if has_structural_target {
    res == 0
  } else if has_working_presence_block {
    if (has_attention_anchor && wp_matches_work_block) ||
      (has_attention_anchor && !is_writing_frame && wp_matches_active_trigger) {
      res == 1
    } else {
      res == 0
    }
  } else {
    res == 2
  },
} {
  if has_structural_target {
    0
  } else if has_working_presence_block {
    if (has_attention_anchor && wp_matches_work_block) ||
      (has_attention_anchor && !is_writing_frame && wp_matches_active_trigger) {
      1
    } else {
      0
    }
  } else {
    2
  }
}
