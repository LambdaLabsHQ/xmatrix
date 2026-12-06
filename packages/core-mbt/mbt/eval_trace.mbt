///|
/// Verified block-level evaluation trace (Proof Term) algebra.
///
/// Proves:
///   1. Monoid fold (`eval_trace_monoid_fold`): combining two evaluation trace
///      summaries is total, non-negative, bounded (overflow-safe), monotonic,
///      and satisfies the zero identity law.
///   2. Causal attachment (`eval_trace_attach_slot`): explicit `subjectBlockId`
///      ALWAYS takes precedence over legacy adjacency, and legacy traces NEVER
///      attach onto unrelated human message blocks (`unanchored = 0`).
///   3. Cursor-to-Proof exclusivity (`eval_trace_surface_mode`): a running
///      evaluation with an active live cursor renders EXCLUSIVELY on the cursor
///      (`0`), never simultaneously as a settled block badge (`1`), while
///      no-op / unanchored evaluations stay strictly out of document blocks (`2`).

///|
const MAX_EVAL_DURATION_MS : Int64 = 86_400_000_000L

///|
const MAX_EVAL_COUNT : Int = 1_000_000_000

///|
fn clamp_nonneg_i64(value : Int64, max_val : Int64) -> Int64 where {
  proof_require: max_val >= 0L,
  proof_ensure: res => res >= 0L && res <= max_val,
  proof_ensure: res => if value >= 0L && value <= max_val {
    res == value
  } else if value < 0L {
    res == 0L
  } else {
    res == max_val
  },
} {
  if value < 0L {
    0L
  } else if value > max_val {
    max_val
  } else {
    value
  }
}

///|
fn clamp_nonneg_int(value : Int, max_val : Int) -> Int where {
  proof_require: max_val >= 0,
  proof_ensure: res => res >= 0 && res <= max_val,
  proof_ensure: res => if value >= 0 && value <= max_val {
    res == value
  } else if value < 0 {
    res == 0
  } else {
    res == max_val
  },
} {
  if value < 0 {
    0
  } else if value > max_val {
    max_val
  } else {
    value
  }
}

///|
fn saturating_add_i64(a : Int64, b : Int64, max_val : Int64) -> Int64 where {
  proof_require: a >= 0L && a <= max_val,
  proof_require: b >= 0L && b <= max_val,
  proof_require: max_val >= 0L && max_val <= 1_000_000_000_000L,
  proof_ensure: res => res >= a && res >= b && res <= max_val,
  proof_ensure: res => if a + b <= max_val {
    res == a + b
  } else {
    res == max_val
  },
} {
  let rem = max_val - a
  if b > rem {
    max_val
  } else {
    a + b
  }
}

///|
fn saturating_add_int(a : Int, b : Int, max_val : Int) -> Int where {
  proof_require: a >= 0 && a <= max_val,
  proof_require: b >= 0 && b <= max_val,
  proof_require: max_val >= 0 && max_val <= 1_000_000_000,
  proof_ensure: res => res >= a && res >= b && res <= max_val,
  proof_ensure: res => if a + b <= max_val {
    res == a + b
  } else {
    res == max_val
  },
} {
  let rem = max_val - a
  if b > rem {
    max_val
  } else {
    a + b
  }
}

///|
pub(all) struct EvalTraceMetrics {
  duration_ms : Int64
  action_count : Int
  turn_count : Int
  added_lines : Int
  removed_lines : Int
}

///|
/// Associative, monotonic, overflow-safe Monoid fold for two evaluation trace
/// summaries belonging to the same `(subjectBlockId, actorInstanceId, evaluationId)`.
#export_name("eval_trace_monoid_fold")
pub fn eval_trace_monoid_fold(
  a_duration_ms : Int64,
  a_actions : Int,
  a_turns : Int,
  a_added : Int,
  a_removed : Int,
  b_duration_ms : Int64,
  b_actions : Int,
  b_turns : Int,
  b_added : Int,
  b_removed : Int,
) -> EvalTraceMetrics where {
  proof_ensure: res => res.duration_ms >= 0L &&
    res.duration_ms <= MAX_EVAL_DURATION_MS &&
    res.action_count >= 0 &&
    res.action_count <= MAX_EVAL_COUNT &&
    res.turn_count >= 0 &&
    res.turn_count <= MAX_EVAL_COUNT &&
    res.added_lines >= 0 &&
    res.added_lines <= MAX_EVAL_COUNT &&
    res.removed_lines >= 0 &&
    res.removed_lines <= MAX_EVAL_COUNT,
  // Identity law on the right: folding zero preserves bounded left metrics.
  proof_ensure: res => if b_duration_ms <= 0L &&
    b_actions <= 0 &&
    b_turns <= 0 &&
    b_added <= 0 &&
    b_removed <= 0 &&
    a_duration_ms >= 0L &&
    a_duration_ms <= MAX_EVAL_DURATION_MS &&
    a_actions >= 0 &&
    a_actions <= MAX_EVAL_COUNT &&
    a_turns >= 0 &&
    a_turns <= MAX_EVAL_COUNT &&
    a_added >= 0 &&
    a_added <= MAX_EVAL_COUNT &&
    a_removed >= 0 &&
    a_removed <= MAX_EVAL_COUNT {
    res.duration_ms == a_duration_ms &&
    res.action_count == a_actions &&
    res.turn_count == a_turns &&
    res.added_lines == a_added &&
    res.removed_lines == a_removed
  } else {
    true
  },
} {
  let d1 = clamp_nonneg_i64(a_duration_ms, MAX_EVAL_DURATION_MS)
  let d2 = clamp_nonneg_i64(b_duration_ms, MAX_EVAL_DURATION_MS)
  let c1 = clamp_nonneg_int(a_actions, MAX_EVAL_COUNT)
  let c2 = clamp_nonneg_int(b_actions, MAX_EVAL_COUNT)
  let t1 = clamp_nonneg_int(a_turns, MAX_EVAL_COUNT)
  let t2 = clamp_nonneg_int(b_turns, MAX_EVAL_COUNT)
  let add1 = clamp_nonneg_int(a_added, MAX_EVAL_COUNT)
  let add2 = clamp_nonneg_int(b_added, MAX_EVAL_COUNT)
  let rem1 = clamp_nonneg_int(a_removed, MAX_EVAL_COUNT)
  let rem2 = clamp_nonneg_int(b_removed, MAX_EVAL_COUNT)
  {
    duration_ms: saturating_add_i64(d1, d2, MAX_EVAL_DURATION_MS),
    action_count: saturating_add_int(c1, c2, MAX_EVAL_COUNT),
    turn_count: saturating_add_int(t1, t2, MAX_EVAL_COUNT),
    added_lines: saturating_add_int(add1, add2, MAX_EVAL_COUNT),
    removed_lines: saturating_add_int(rem1, rem2, MAX_EVAL_COUNT),
  }
}

///|
/// Causal host attachment slot for an evaluation trace.
///
/// Slot codes:
///   0 = unanchored (no explicit subject and no same-actor/fact neighbor;
///       NEVER attaches onto an unrelated human's message block)
///   1 = attach_explicit_subject (explicit `subjectBlockId` ALWAYS wins)
///   2 = attach_next_same_actor (legacy trace before this actor's output block)
///   3 = attach_next_fact (legacy trace before an external fact slip)
///   4 = attach_prev_same_actor (legacy trace after this actor's own block)
///   5 = attach_prev_fact (legacy trace after an external fact slip)
#export_name("eval_trace_attach_slot")
pub fn eval_trace_attach_slot(
  has_explicit_subject : Bool,
  has_next_same_actor : Bool,
  has_next_fact : Bool,
  has_prev_same_actor : Bool,
  has_prev_fact : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 5,
  proof_ensure: res => if has_explicit_subject {
    res == 1
  } else if has_next_same_actor {
    res == 2
  } else if has_next_fact {
    res == 3
  } else if has_prev_same_actor {
    res == 4
  } else if has_prev_fact {
    res == 5
  } else {
    res == 0
  },
} {
  if has_explicit_subject {
    1
  } else if has_next_same_actor {
    2
  } else if has_next_fact {
    3
  } else if has_prev_same_actor {
    4
  } else if has_prev_fact {
    5
  } else {
    0
  }
}

///|
/// Cursor-to-Proof exclusivity and document purity projection mode.
///
/// Surface codes:
///   0 = cursor_only (running AND active cursor for actor: shown exclusively on
///       the live cursor, never duplicated as a settled block badge)
///   1 = block_provenance_badge (anchored to a subject block, not shadowed by
///       an active cursor: renders quietly in the block provenance gutter/menu)
///   2 = instance_popover_only (no subject block, e.g. identity/no-op check:
///       never pollutes document blocks, surfaced only in instance details)
#export_name("eval_trace_surface_mode")
pub fn eval_trace_surface_mode(
  is_running : Bool,
  has_active_cursor_for_actor : Bool,
  has_subject_block : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => (res == 0) == (is_running && has_active_cursor_for_actor),
  proof_ensure: res => (res == 1) ==
    (!(is_running && has_active_cursor_for_actor) && has_subject_block),
  proof_ensure: res => (res == 2) ==
    (!(is_running && has_active_cursor_for_actor) && !has_subject_block),
} {
  if is_running && has_active_cursor_for_actor {
    0
  } else if has_subject_block {
    1
  } else {
    2
  }
}
