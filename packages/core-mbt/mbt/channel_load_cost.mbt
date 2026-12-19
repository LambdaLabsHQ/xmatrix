// Formal End-to-End Channel Load & Switch Critical-Path Cost Algebra.
// Proved by Z3 via `moon prove --deny-warn`.
//
// Composes correlation-free latency bounds `(lower_us, upper_us, tail_viol_bps)`:
//   - `lower_us`: necessary physical lower bound; `lower_us > target_us` proves
//     the path is mathematically INFEASIBLE without architectural change.
//   - `upper_us`: sufficient upper bound when every required stage stays within
//     its stage budget (including queueing / main-thread contention wait).
//   - `tail_viol_bps`: upper bound on `P(T > upper_us)` in basis points (`0..10_000`,
//     where `500 = 5%` for P95 and `5_000 = 50%` for P50), summed across required
//     stages via Boole's Union Bound without assuming statistical independence.

///|
pub const LOAD_VERDICT_VERIFIED : Int = 0

///|
pub const LOAD_VERDICT_UNVERIFIED_GAP : Int = 1

///|
pub const LOAD_VERDICT_INFEASIBLE : Int = 2

///|
pub const LOAD_MAX_BPS : Int = 10000

///|
pub const LOAD_MAX_STAGE_US : Int64 = 600000000L

///|
pub const LOAD_MAX_UNIT_COST_US : Int64 = 1000000L

///|
pub const LOAD_MAX_UNITS : Int64 = 1000000L

///|
pub const LOAD_MAX_BATCH_PAGES : Int = 10000

///|
pub const LOAD_MAX_BLOCKS_PER_PAGE : Int = 100000

///|
pub const LOAD_MAX_ROW_CAP : Int = 1000000000

///|
pub const LOAD_MAX_COMMIT_PASSES : Int = 4

///|
pub const LOAD_MAX_SINGLE_PASS_US : Int64 = 30000000L

///|
pub const LOAD_MAX_PORTAL_ROW_US : Int64 = 100000L

///|
pub const LOAD_MAX_OPENING_ROWS : Int64 = 1000L

///|
pub const LOAD_MAX_VSYNC_PERIOD_US : Int64 = 100000L

///|
pub const LOAD_MEDIAN_VIOL_BPS : Int = 5000

///|
pub(all) struct LoadStageBound {
  lower_us : Int64
  upper_us : Int64
  tail_viol_bps : Int
}

///|
pub(all) struct LoadBudgetDecision {
  verdict : Int
  lower_us : Int64
  upper_us : Int64
  total_viol_bps : Int
  unaccounted_us : Int64
}

///|
/// Computes a linear stage cost certificate including queueing / contention wait,
/// per-item work (rows, blocks, objects), and per-KiB wire/serialization work.
#export_name("load_stage_linear_bound")
pub fn load_stage_linear_bound(
  min_fixed_us : Int64,
  base_upper_us : Int64,
  queue_wait_us : Int64,
  per_item_us : Int64,
  item_count : Int64,
  per_kib_us : Int64,
  wire_kib : Int64,
  tail_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: min_fixed_us >= 0L &&
    base_upper_us >= min_fixed_us &&
    base_upper_us <= LOAD_MAX_STAGE_US &&
    queue_wait_us >= 0L &&
    queue_wait_us <= LOAD_MAX_STAGE_US &&
    per_item_us >= 0L &&
    per_item_us <= LOAD_MAX_UNIT_COST_US &&
    item_count >= 0L &&
    item_count <= LOAD_MAX_UNITS &&
    per_kib_us >= 0L &&
    per_kib_us <= LOAD_MAX_UNIT_COST_US &&
    wire_kib >= 0L &&
    wire_kib <= LOAD_MAX_UNITS &&
    tail_viol_bps >= 0 &&
    tail_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us == min_fixed_us &&
    res.upper_us ==
    base_upper_us +
    queue_wait_us +
    per_item_us * item_count +
    per_kib_us * wire_kib &&
    res.upper_us >= res.lower_us &&
    res.tail_viol_bps == tail_viol_bps,
} {
  let upper = base_upper_us +
    queue_wait_us +
    per_item_us * item_count +
    per_kib_us * wire_kib
  { lower_us: min_fixed_us, upper_us: upper, tail_viol_bps }
}

///|
/// Models Frame-0 client React commit amplification before Blink paints Frame 0.
/// A clean single-commit switch (`commit_passes == 1`, `unpooled_portal_row_us == 0`,
/// `sync_teardown_us == 0`, `deferred_preempt_us == 0`) preserves the isolated single-pass
/// bound, whereas pre-paint re-renders (e.g. `pendingExplicitSpaceId` ping-pong, router
/// `pushState` transitions, or pre-rAF catalog-resolve passive effects), unpooled
/// `createPortal` listener registration, synchronous `EditorView.destroy()` teardown,
/// or `useDeferredValue` `MessageChannel` transitions preempting Frame-0 completion
/// amplify the pre-paint critical path and push P50/P95 above 30/50 ms.
#export_name("load_stage_frame0_commit_bound")
pub fn load_stage_frame0_commit_bound(
  single_pass_lower_us : Int64,
  single_pass_upper_us : Int64,
  commit_passes : Int,
  unpooled_portal_row_us : Int64,
  opening_rows : Int64,
  sync_teardown_us : Int64,
  deferred_preempt_us : Int64,
  single_pass_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: single_pass_lower_us >= 0L &&
    single_pass_upper_us >= single_pass_lower_us &&
    single_pass_upper_us <= LOAD_MAX_SINGLE_PASS_US &&
    commit_passes >= 1 &&
    commit_passes <= LOAD_MAX_COMMIT_PASSES &&
    unpooled_portal_row_us >= 0L &&
    unpooled_portal_row_us <= LOAD_MAX_PORTAL_ROW_US &&
    opening_rows >= 0L &&
    opening_rows <= LOAD_MAX_OPENING_ROWS &&
    sync_teardown_us >= 0L &&
    sync_teardown_us <= LOAD_MAX_SINGLE_PASS_US &&
    deferred_preempt_us >= 0L &&
    deferred_preempt_us <= LOAD_MAX_SINGLE_PASS_US &&
    single_pass_viol_bps >= 0 &&
    single_pass_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us >= single_pass_lower_us &&
    res.upper_us >= res.lower_us &&
    res.upper_us <= LOAD_MAX_STAGE_US &&
    res.tail_viol_bps >= single_pass_viol_bps &&
    res.tail_viol_bps <= LOAD_MAX_BPS &&
    (if commit_passes == 1 &&
      unpooled_portal_row_us == 0L &&
      sync_teardown_us == 0L &&
      deferred_preempt_us == 0L {
      res.lower_us == single_pass_lower_us &&
      res.upper_us == single_pass_upper_us &&
      res.tail_viol_bps == single_pass_viol_bps
    } else {
      true
    }) &&
    (if commit_passes >= 2 {
      res.lower_us >= single_pass_lower_us + single_pass_lower_us &&
      res.upper_us >= single_pass_upper_us + single_pass_upper_us
    } else {
      true
    }) &&
    (if deferred_preempt_us > 0L {
      res.upper_us >= single_pass_upper_us + deferred_preempt_us
    } else {
      true
    }),
} {
  let lower_commits = if commit_passes == 1 {
    single_pass_lower_us
  } else if commit_passes == 2 {
    single_pass_lower_us * 2L
  } else if commit_passes == 3 {
    single_pass_lower_us * 3L
  } else {
    single_pass_lower_us * 4L
  }
  let upper_commits = if commit_passes == 1 {
    single_pass_upper_us
  } else if commit_passes == 2 {
    single_pass_upper_us * 2L
  } else if commit_passes == 3 {
    single_pass_upper_us * 3L
  } else {
    single_pass_upper_us * 4L
  }
  let lower = lower_commits + sync_teardown_us + deferred_preempt_us
  let upper = upper_commits +
    unpooled_portal_row_us * opening_rows +
    sync_teardown_us +
    deferred_preempt_us
  let raw_viol = single_pass_viol_bps * commit_passes
  let viol = if raw_viol > LOAD_MAX_BPS { LOAD_MAX_BPS } else { raw_viol }
  { lower_us: lower, upper_us: upper, tail_viol_bps: viol }
}

///|
/// Models Frame-0 per-row rich Markdown & passive ProseMirror `<LiveBlockEditor>`
/// mount cost during an opening switch (CEGAR v3.3 counterexample #188-rich):
///   - When `defers_passive_live_editor == false` (after idle `preloadLiveBlockEditor`
///     resolves), mounting `opening_rows` co-editable Markdown rows synchronously
///     instantiates `EditorState` + `EditorView` (`passive_live_editor_row_us * opening_rows`)
///     on Frame 0, pushing `lower_us` past 50 ms (`INFEASIBLE` for 30/50 ms switch targets).
///   - When `prewarmed_resting_ast == false`, uncached `markdownToPageJson` + `pageJsonToHast`
///     + eager author-gutter rendering adds `cold_markdown_row_us * opening_rows` to `upper_us`.
///   - When both `defers_passive_live_editor && prewarmed_resting_ast` hold, Frame-0 row
///     mounting stays equal to the prewarmed resting single-pass bound `(base_lower_us, base_upper_us)`.
#export_name("load_stage_frame0_row_mount_bound")
pub fn load_stage_frame0_row_mount_bound(
  base_lower_us : Int64,
  base_upper_us : Int64,
  opening_rows : Int64,
  passive_live_editor_row_us : Int64,
  cold_markdown_row_us : Int64,
  defers_passive_live_editor : Bool,
  prewarmed_resting_ast : Bool,
  base_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: base_lower_us >= 0L &&
    base_upper_us >= base_lower_us &&
    base_upper_us <= LOAD_MAX_SINGLE_PASS_US &&
    opening_rows >= 0L &&
    opening_rows <= LOAD_MAX_OPENING_ROWS &&
    passive_live_editor_row_us >= 0L &&
    passive_live_editor_row_us <= LOAD_MAX_PORTAL_ROW_US &&
    cold_markdown_row_us >= 0L &&
    cold_markdown_row_us <= LOAD_MAX_PORTAL_ROW_US &&
    base_viol_bps >= 0 &&
    base_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us >= base_lower_us &&
    res.upper_us >= res.lower_us &&
    res.upper_us <= LOAD_MAX_STAGE_US &&
    res.tail_viol_bps == base_viol_bps &&
    (if defers_passive_live_editor && prewarmed_resting_ast {
      res.lower_us == base_lower_us && res.upper_us == base_upper_us
    } else {
      true
    }) &&
    (if !defers_passive_live_editor {
      res.lower_us >= base_lower_us + passive_live_editor_row_us * opening_rows &&
      res.upper_us >= base_upper_us + passive_live_editor_row_us * opening_rows
    } else {
      true
    }) &&
    (if !prewarmed_resting_ast {
      res.upper_us >= base_upper_us + cold_markdown_row_us * opening_rows
    } else {
      true
    }),
} {
  let editor_cost = if defers_passive_live_editor {
    0L
  } else {
    passive_live_editor_row_us * opening_rows
  }
  let ast_cost = if prewarmed_resting_ast {
    0L
  } else {
    cold_markdown_row_us * opening_rows
  }
  {
    lower_us: base_lower_us + editor_cost,
    upper_us: base_upper_us + editor_cost + ast_cost,
    tail_viol_bps: base_viol_bps,
  }
}

///|
/// Quantizes synchronous pre-paint main-thread work against the display VSync clock
/// (`vsync_period_us`, e.g. `16_667 us` at 60 Hz) followed by Blink Layout/Paint:
///   - At median arrival (`max_viol_bps >= 5000` = P50), remaining time to VSync #1
///     is `vsync_period_us / 2` (`8,333 us` at 60 Hz). Pre-paint work `<= vsync / 2`
///     catches VSync #1 (`<= vsync + paint_upper`), whereas `> vsync / 2` misses
///     VSync #1 onto VSync #2 (`2 * vsync + paint`, ~37-42 ms) and `> 3 * vsync / 2`
///     misses VSync #2 onto VSync #3 (`> 41.67 ms`, proving P50 <= 30 ms infeasible).
///   - At tail quantiles (`max_viol_bps < 5000`, e.g. P95), worst-case VSync arrival
///     adds up to one full `vsync_period_us` wait after `pre_paint_upper_us`.
#export_name("load_stage_vsync_paint_bound")
pub fn load_stage_vsync_paint_bound(
  pre_paint_lower_us : Int64,
  pre_paint_upper_us : Int64,
  pre_paint_viol_bps : Int,
  vsync_period_us : Int64,
  paint_lower_us : Int64,
  paint_upper_us : Int64,
  paint_viol_bps : Int,
  max_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: pre_paint_lower_us >= 0L &&
    pre_paint_upper_us >= pre_paint_lower_us &&
    pre_paint_upper_us <= LOAD_MAX_STAGE_US &&
    vsync_period_us >= 0L &&
    vsync_period_us <= LOAD_MAX_VSYNC_PERIOD_US &&
    paint_lower_us >= 0L &&
    paint_upper_us >= paint_lower_us &&
    paint_upper_us <= LOAD_MAX_STAGE_US &&
    pre_paint_viol_bps >= 0 &&
    pre_paint_viol_bps <= LOAD_MAX_BPS &&
    paint_viol_bps >= 0 &&
    paint_viol_bps <= LOAD_MAX_BPS &&
    max_viol_bps >= 0 &&
    max_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us >= pre_paint_lower_us + paint_lower_us &&
    res.upper_us >= res.lower_us &&
    res.tail_viol_bps ==
    (if pre_paint_viol_bps + paint_viol_bps > LOAD_MAX_BPS {
      LOAD_MAX_BPS
    } else {
      pre_paint_viol_bps + paint_viol_bps
    }) &&
    (if vsync_period_us == 0L {
      res.lower_us == pre_paint_lower_us + paint_lower_us &&
      res.upper_us == pre_paint_upper_us + paint_upper_us
    } else if max_viol_bps >= LOAD_MEDIAN_VIOL_BPS {
      (if pre_paint_upper_us <= vsync_period_us / 2L {
        res.upper_us == vsync_period_us + paint_upper_us
      } else if pre_paint_upper_us <= vsync_period_us / 2L + vsync_period_us {
        res.upper_us == vsync_period_us * 2L + paint_upper_us
      } else {
        res.upper_us == pre_paint_upper_us + vsync_period_us + paint_upper_us
      }) &&
      (if pre_paint_lower_us > vsync_period_us / 2L {
        res.lower_us >= vsync_period_us / 2L + vsync_period_us + paint_lower_us
      } else {
        true
      })
    } else {
      res.lower_us == pre_paint_lower_us + paint_lower_us &&
      res.upper_us == pre_paint_upper_us + vsync_period_us + paint_upper_us
    }),
} {
  let sum_bps = pre_paint_viol_bps + paint_viol_bps
  let viol = if sum_bps > LOAD_MAX_BPS { LOAD_MAX_BPS } else { sum_bps }
  if vsync_period_us == 0L {
    {
      lower_us: pre_paint_lower_us + paint_lower_us,
      upper_us: pre_paint_upper_us + paint_upper_us,
      tail_viol_bps: viol,
    }
  } else if max_viol_bps >= LOAD_MEDIAN_VIOL_BPS {
    let half = vsync_period_us / 2L
    let lower = if pre_paint_lower_us > half + vsync_period_us {
      let v3 = half + vsync_period_us * 2L + paint_lower_us
      let raw = pre_paint_lower_us + paint_lower_us
      if v3 >= raw { v3 } else { raw }
    } else if pre_paint_lower_us > half {
      half + vsync_period_us + paint_lower_us
    } else {
      pre_paint_lower_us + paint_lower_us
    }
    let upper = if pre_paint_upper_us <= half {
      vsync_period_us + paint_upper_us
    } else if pre_paint_upper_us <= half + vsync_period_us {
      vsync_period_us * 2L + paint_upper_us
    } else {
      pre_paint_upper_us + vsync_period_us + paint_upper_us
    }
    { lower_us: lower, upper_us: upper, tail_viol_bps: viol }
  } else {
    {
      lower_us: pre_paint_lower_us + paint_lower_us,
      upper_us: pre_paint_upper_us + vsync_period_us + paint_upper_us,
      tail_viol_bps: viol,
    }
  }
}

///|
/// Serial required composition (`A ; B`): durations add, tail violation bounds
/// add via Boole's Union Bound (`min(10_000, eps_a + eps_b)`), correlation-free.
#export_name("load_compose_serial")
pub fn load_compose_serial(
  a_lower_us : Int64,
  a_upper_us : Int64,
  a_viol_bps : Int,
  b_lower_us : Int64,
  b_upper_us : Int64,
  b_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: a_lower_us >= 0L &&
    a_upper_us >= a_lower_us &&
    a_upper_us <= LOAD_MAX_STAGE_US &&
    b_lower_us >= 0L &&
    b_upper_us >= b_lower_us &&
    b_upper_us <= LOAD_MAX_STAGE_US &&
    a_viol_bps >= 0 &&
    a_viol_bps <= LOAD_MAX_BPS &&
    b_viol_bps >= 0 &&
    b_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us == a_lower_us + b_lower_us &&
    res.upper_us == a_upper_us + b_upper_us &&
    res.upper_us >= res.lower_us &&
    res.tail_viol_bps ==
    (if a_viol_bps + b_viol_bps > LOAD_MAX_BPS {
      LOAD_MAX_BPS
    } else {
      a_viol_bps + b_viol_bps
    }) &&
    res.tail_viol_bps >= a_viol_bps &&
    res.tail_viol_bps >= b_viol_bps &&
    res.tail_viol_bps <= LOAD_MAX_BPS,
} {
  let sum_bps = a_viol_bps + b_viol_bps
  let viol = if sum_bps > LOAD_MAX_BPS { LOAD_MAX_BPS } else { sum_bps }
  {
    lower_us: a_lower_us + b_lower_us,
    upper_us: a_upper_us + b_upper_us,
    tail_viol_bps: viol,
  }
}

///|
/// Parallel all-required composition (`A || B`): waits for the slowest branch,
/// while either branch violating its stage bound can push the max above budget
/// (`P(max(A, B) > max(U_a, U_b)) <= eps_a + eps_b` without independence).
#export_name("load_compose_parallel_all")
pub fn load_compose_parallel_all(
  a_lower_us : Int64,
  a_upper_us : Int64,
  a_viol_bps : Int,
  b_lower_us : Int64,
  b_upper_us : Int64,
  b_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: a_lower_us >= 0L &&
    a_upper_us >= a_lower_us &&
    a_upper_us <= LOAD_MAX_STAGE_US &&
    b_lower_us >= 0L &&
    b_upper_us >= b_lower_us &&
    b_upper_us <= LOAD_MAX_STAGE_US &&
    a_viol_bps >= 0 &&
    a_viol_bps <= LOAD_MAX_BPS &&
    b_viol_bps >= 0 &&
    b_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us ==
    (if a_lower_us >= b_lower_us { a_lower_us } else { b_lower_us }) &&
    res.upper_us ==
    (if a_upper_us >= b_upper_us { a_upper_us } else { b_upper_us }) &&
    res.upper_us >= res.lower_us &&
    res.tail_viol_bps ==
    (if a_viol_bps + b_viol_bps > LOAD_MAX_BPS {
      LOAD_MAX_BPS
    } else {
      a_viol_bps + b_viol_bps
    }),
} {
  let lower = if a_lower_us >= b_lower_us { a_lower_us } else { b_lower_us }
  let upper = if a_upper_us >= b_upper_us { a_upper_us } else { b_upper_us }
  let sum_bps = a_viol_bps + b_viol_bps
  let viol = if sum_bps > LOAD_MAX_BPS { LOAD_MAX_BPS } else { sum_bps }
  { lower_us: lower, upper_us: upper, tail_viol_bps: viol }
}

///|
/// Parallel any-sufficient race (`A (+) B`, e.g. ready local cache vs network,
/// or HTTP `/open` vs WS `channel_focus` delivering the same valid snapshot).
/// Uses pointwise dominance `min(T_a, T_b) <= T_i` so no independence is assumed.
#export_name("load_compose_parallel_race")
pub fn load_compose_parallel_race(
  a_lower_us : Int64,
  a_upper_us : Int64,
  a_viol_bps : Int,
  b_lower_us : Int64,
  b_upper_us : Int64,
  b_viol_bps : Int,
  max_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: a_lower_us >= 0L &&
    a_upper_us >= a_lower_us &&
    a_upper_us <= LOAD_MAX_STAGE_US &&
    b_lower_us >= 0L &&
    b_upper_us >= b_lower_us &&
    b_upper_us <= LOAD_MAX_STAGE_US &&
    a_viol_bps >= 0 &&
    a_viol_bps <= LOAD_MAX_BPS &&
    b_viol_bps >= 0 &&
    b_viol_bps <= LOAD_MAX_BPS &&
    max_viol_bps >= 0 &&
    max_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us ==
    (if a_lower_us <= b_lower_us { a_lower_us } else { b_lower_us }) &&
    res.upper_us >= res.lower_us &&
    res.tail_viol_bps >= 0 &&
    res.tail_viol_bps <= LOAD_MAX_BPS &&
    (if a_viol_bps <= max_viol_bps && b_viol_bps <= max_viol_bps {
      res.tail_viol_bps <= max_viol_bps &&
      res.upper_us ==
      (if a_upper_us <= b_upper_us { a_upper_us } else { b_upper_us })
    } else if a_viol_bps <= max_viol_bps {
      res.upper_us == a_upper_us && res.tail_viol_bps == a_viol_bps
    } else if b_viol_bps <= max_viol_bps {
      res.upper_us == b_upper_us && res.tail_viol_bps == b_viol_bps
    } else {
      res.upper_us ==
      (if a_upper_us >= b_upper_us { a_upper_us } else { b_upper_us }) &&
      res.tail_viol_bps ==
      (if a_viol_bps <= b_viol_bps { a_viol_bps } else { b_viol_bps })
    }),
} {
  let lower = if a_lower_us <= b_lower_us { a_lower_us } else { b_lower_us }
  if a_viol_bps <= max_viol_bps && b_viol_bps <= max_viol_bps {
    if a_upper_us < b_upper_us ||
      (a_upper_us == b_upper_us && a_viol_bps <= b_viol_bps) {
      { lower_us: lower, upper_us: a_upper_us, tail_viol_bps: a_viol_bps }
    } else {
      { lower_us: lower, upper_us: b_upper_us, tail_viol_bps: b_viol_bps }
    }
  } else if a_viol_bps <= max_viol_bps {
    { lower_us: lower, upper_us: a_upper_us, tail_viol_bps: a_viol_bps }
  } else if b_viol_bps <= max_viol_bps {
    { lower_us: lower, upper_us: b_upper_us, tail_viol_bps: b_viol_bps }
  } else {
    let upper = if a_upper_us >= b_upper_us { a_upper_us } else { b_upper_us }
    let viol = if a_viol_bps <= b_viol_bps { a_viol_bps } else { b_viol_bps }
    { lower_us: lower, upper_us: upper, tail_viol_bps: viol }
  }
}

///|
/// Asymmetric race between a bare-messages branch `A` (e.g. WS `user_focus_channel`
/// without `openBundle`, which requires a serial sidecar waterfall `F` if `B` is
/// dropped) and a complete-bundle branch `B` (e.g. in-flight HTTP `preload` `/open`).
/// When `preserves_complete_branch` is false (#188 pre-fix bug), winning `A` orphans
/// `B` and incurs `A ; F`. When true, `B` stays claimed in `opening` and races `A ; F`,
/// bounding latency by `B` even when `F` spans multiple cross-region round-trips.
#export_name("load_compose_asymmetric_race")
pub fn load_compose_asymmetric_race(
  a_lower_us : Int64,
  a_upper_us : Int64,
  a_viol_bps : Int,
  f_lower_us : Int64,
  f_upper_us : Int64,
  f_viol_bps : Int,
  b_lower_us : Int64,
  b_upper_us : Int64,
  b_viol_bps : Int,
  preserves_complete_branch : Bool,
  max_viol_bps : Int,
) -> LoadStageBound where {
  proof_require: a_lower_us >= 0L &&
    a_upper_us >= a_lower_us &&
    a_upper_us <= LOAD_MAX_STAGE_US &&
    f_lower_us >= 0L &&
    f_upper_us >= f_lower_us &&
    f_upper_us <= LOAD_MAX_STAGE_US &&
    a_upper_us + f_upper_us <= LOAD_MAX_STAGE_US &&
    b_lower_us >= 0L &&
    b_upper_us >= b_lower_us &&
    b_upper_us <= LOAD_MAX_STAGE_US &&
    a_viol_bps >= 0 &&
    a_viol_bps <= LOAD_MAX_BPS &&
    f_viol_bps >= 0 &&
    f_viol_bps <= LOAD_MAX_BPS &&
    b_viol_bps >= 0 &&
    b_viol_bps <= LOAD_MAX_BPS &&
    max_viol_bps >= 0 &&
    max_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us >= 0L &&
    res.upper_us >= res.lower_us &&
    res.tail_viol_bps >= 0 &&
    res.tail_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => if !preserves_complete_branch {
    res.lower_us == a_lower_us + f_lower_us &&
    res.upper_us == a_upper_us + f_upper_us &&
    res.tail_viol_bps ==
    (if a_viol_bps + f_viol_bps > LOAD_MAX_BPS {
      LOAD_MAX_BPS
    } else {
      a_viol_bps + f_viol_bps
    })
  } else {
    res.lower_us ==
    (if a_lower_us + f_lower_us <= b_lower_us {
      a_lower_us + f_lower_us
    } else {
      b_lower_us
    }) &&
    (if b_viol_bps <= max_viol_bps {
      res.upper_us <= b_upper_us && res.tail_viol_bps <= max_viol_bps
    } else {
      true
    })
  },
} {
  let serial_af = load_compose_serial(
    a_lower_us, a_upper_us, a_viol_bps, f_lower_us, f_upper_us, f_viol_bps,
  )
  if !preserves_complete_branch {
    serial_af
  } else {
    load_compose_parallel_race(
      serial_af.lower_us,
      serial_af.upper_us,
      serial_af.tail_viol_bps,
      b_lower_us,
      b_upper_us,
      b_viol_bps,
      max_viol_bps,
    )
  }
}

///|
/// Decides whether an end-to-end critical-path DAG satisfies a quantile latency
/// target `(target_us, max_viol_bps)` (e.g. `50_000 us` at `500 bps` = P95 <= 50 ms):
///   - `LOAD_VERDICT_INFEASIBLE (2)`: iff necessary lower bound `dag_lower_us > target_us`.
///   - `LOAD_VERDICT_VERIFIED (0)`: iff `dag_lower_us <= target_us`, zero unaccounted
///     telemetry gap (`observed_total_us <= modeled_total_us`), `upper_us <= target_us`,
///     and `dag_viol_bps + missing_sample_bps <= max_viol_bps`.
///   - `LOAD_VERDICT_UNVERIFIED_GAP (1)`: otherwise (upper bound, tail budget, or
///     unmodeled duration gap still exceeds budget and requires model/code refinement).
#export_name("load_decide_quantile_budget")
pub fn load_decide_quantile_budget(
  dag_lower_us : Int64,
  dag_upper_us : Int64,
  dag_viol_bps : Int,
  missing_sample_bps : Int,
  observed_total_us : Int64,
  modeled_total_us : Int64,
  target_us : Int64,
  max_viol_bps : Int,
) -> LoadBudgetDecision where {
  proof_require: dag_lower_us >= 0L &&
    dag_upper_us >= dag_lower_us &&
    dag_upper_us <= LOAD_MAX_STAGE_US &&
    dag_viol_bps >= 0 &&
    dag_viol_bps <= LOAD_MAX_BPS &&
    missing_sample_bps >= 0 &&
    missing_sample_bps <= LOAD_MAX_BPS &&
    observed_total_us >= 0L &&
    observed_total_us <= LOAD_MAX_STAGE_US &&
    modeled_total_us >= 0L &&
    modeled_total_us <= LOAD_MAX_STAGE_US &&
    target_us >= 0L &&
    target_us <= LOAD_MAX_STAGE_US &&
    max_viol_bps >= 0 &&
    max_viol_bps <= LOAD_MAX_BPS,
  proof_ensure: res => res.lower_us == dag_lower_us &&
    res.unaccounted_us ==
    (if observed_total_us > modeled_total_us {
      observed_total_us - modeled_total_us
    } else {
      0L
    }) &&
    res.upper_us == dag_upper_us + res.unaccounted_us &&
    res.total_viol_bps ==
    (if dag_viol_bps + missing_sample_bps > LOAD_MAX_BPS {
      LOAD_MAX_BPS
    } else {
      dag_viol_bps + missing_sample_bps
    }) &&
    (res.verdict == LOAD_VERDICT_INFEASIBLE) == (dag_lower_us > target_us) &&
    (res.verdict == LOAD_VERDICT_VERIFIED) ==
    (dag_lower_us <= target_us &&
    res.unaccounted_us == 0L &&
    res.upper_us <= target_us &&
    res.total_viol_bps <= max_viol_bps) &&
    (res.verdict == LOAD_VERDICT_UNVERIFIED_GAP) ==
    (res.verdict != LOAD_VERDICT_INFEASIBLE &&
    res.verdict != LOAD_VERDICT_VERIFIED),
} {
  let unaccounted = if observed_total_us > modeled_total_us {
    observed_total_us - modeled_total_us
  } else {
    0L
  }
  let effective_upper = dag_upper_us + unaccounted
  let sum_bps = dag_viol_bps + missing_sample_bps
  let total_bps = if sum_bps > LOAD_MAX_BPS { LOAD_MAX_BPS } else { sum_bps }
  let verdict = if dag_lower_us > target_us {
    LOAD_VERDICT_INFEASIBLE
  } else if unaccounted == 0L &&
    effective_upper <= target_us &&
    total_bps <= max_viol_bps {
    LOAD_VERDICT_VERIFIED
  } else {
    LOAD_VERDICT_UNVERIFIED_GAP
  }
  {
    verdict,
    lower_us: dag_lower_us,
    upper_us: effective_upper,
    total_viol_bps: total_bps,
    unaccounted_us: unaccounted,
  }
}

///|
/// Verifies cross-component row-cap compatibility across a batch of `page_count`
/// pages where each page may contain up to `max_blocks_per_page` blocks.
/// Prevents both per-page truncation (`per_page_limit < max_blocks_per_page`)
/// and shared outer-limit truncation (`shared_row_cap < page_count * max_blocks_per_page`).
#export_name("load_verify_batch_row_cap")
pub fn load_verify_batch_row_cap(
  page_count : Int,
  max_blocks_per_page : Int,
  per_page_limit : Int,
  has_shared_row_cap : Bool,
  shared_row_cap : Int,
) -> Bool where {
  proof_require: page_count >= 1 &&
    page_count <= LOAD_MAX_BATCH_PAGES &&
    max_blocks_per_page >= 1 &&
    max_blocks_per_page <= LOAD_MAX_BLOCKS_PER_PAGE &&
    per_page_limit >= 0 &&
    per_page_limit <= LOAD_MAX_ROW_CAP &&
    shared_row_cap >= 0 &&
    shared_row_cap <= LOAD_MAX_ROW_CAP,
  proof_ensure: res => if per_page_limit < max_blocks_per_page {
    !res
  } else if !has_shared_row_cap {
    res
  } else {
    res == (shared_row_cap >= page_count * max_blocks_per_page)
  },
} {
  if per_page_limit < max_blocks_per_page {
    false
  } else if !has_shared_row_cap {
    true
  } else {
    shared_row_cap >= page_count * max_blocks_per_page
  }
}
