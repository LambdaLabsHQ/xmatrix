///| Pure diff class styling, scroll-target geometry, textblock segment
/// splitting, and ProseMirror recent-diff plugin/view transition planners
/// for `page-recent-diff.ts`.

///|
pub(all) struct MbtDiffScrollTarget {
  useDirectScrollTop : Bool
  shouldAssign : Bool
  nextScrollTop : Double
}

///|
pub(all) struct MbtTextblockDiffSegment {
  start : Int
  end : Int
  isAdded : Bool
  diffIndex : Int
}

///|
pub(all) struct MbtDiffViewUpdatePlan {
  clearScrollState : Bool
  scheduleRelay : Bool
  scrollAction : String
  reportSig : String
  shouldNotify : Bool
}

///|
pub(all) struct MbtShowRecentDiffPlan {
  action : String
  pendingScrollAction : String
}

///|
let diff_block_bar_base : String = "relative after:content-[''] after:pointer-events-none after:absolute after:top-[0.15em] after:bottom-[0.15em] after:-left-[14px] after:w-[3px] after:rounded-[3px]"

///|
#export_name("prdDiffClassFor")
pub fn prd_diff_class_for(
  kind : String,
  is_block : Bool,
  is_current : Bool,
) -> String {
  if kind == "added" {
    if is_block {
      if is_current {
        "\{diff_block_bar_base} page-diff-added is-block is-current rounded-[4px] bg-[oklch(0.62_0.14_148/0.20)] after:w-[4px] after:bg-[oklch(0.48_0.14_148)]"
      } else {
        "\{diff_block_bar_base} page-diff-added is-block rounded-[4px] bg-[oklch(0.62_0.14_148/0.11)] after:bg-[oklch(0.48_0.14_148)]"
      }
    } else if is_current {
      "page-diff-added is-current rounded-[3px] px-[2px] bg-[oklch(0.62_0.14_148/0.30)] text-[oklch(0.28_0.115_148)] dark:bg-[oklch(0.62_0.14_148/0.34)] dark:text-[oklch(0.84_0.12_148)] shadow-[inset_0_-1.5px_0_oklch(0.46_0.14_148/0.72)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
    } else {
      "page-diff-added rounded-[3px] px-[2px] bg-[oklch(0.62_0.14_148/0.17)] text-[oklch(0.28_0.115_148)] dark:bg-[oklch(0.62_0.14_148/0.22)] dark:text-[oklch(0.84_0.12_148)] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
    }
  } else if kind == "removed" {
    if is_block {
      if is_current {
        "\{diff_block_bar_base} page-diff-removed is-block is-current rounded-[4px] px-[6px] py-[2px] my-[0.25em] bg-[oklch(0.58_0.17_24/0.18)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through select-none [&>:first-child]:mt-0 [&>:last-child]:mb-0 after:w-[4px] after:bg-[oklch(0.53_0.175_24)]"
      } else {
        "\{diff_block_bar_base} page-diff-removed is-block rounded-[4px] px-[6px] py-[2px] my-[0.25em] bg-[oklch(0.58_0.17_24/0.10)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through select-none [&>:first-child]:mt-0 [&>:last-child]:mb-0 after:bg-[oklch(0.53_0.175_24)]"
      }
    } else if is_current {
      "page-diff-removed is-current rounded-[3px] px-[2px] mr-[0.2em] bg-[oklch(0.58_0.17_24/0.24)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through whitespace-pre-wrap select-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
    } else {
      "page-diff-removed rounded-[3px] px-[2px] mr-[0.2em] bg-[oklch(0.58_0.17_24/0.13)] text-[oklch(0.44_0.155_24)] dark:text-[oklch(0.76_0.14_24)] line-through whitespace-pre-wrap select-none [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
    }
  } else if is_current {
    "\{diff_block_bar_base} page-diff-changed-block is-current rounded-[4px] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_7%,transparent)] after:w-[4px] after:bg-[var(--m-ink-attention,var(--accent))]"
  } else {
    "\{diff_block_bar_base} page-diff-changed-block after:bg-[var(--m-ink-attention,var(--accent))]"
  }
}

///|
#export_name("prdComputeScrollTargetTop")
pub fn prd_compute_scroll_target_top(
  container_top : Double,
  container_height : Double,
  target_top : Double,
  target_height : Double,
  target_width : Double,
  scroll_top : Double,
  scroll_height : Double,
  client_height : Double,
) -> MbtDiffScrollTarget {
  if container_height <= 0.0 || (target_height <= 0.0 && target_width <= 0.0) {
    return { useDirectScrollTop: false, shouldAssign: false, nextScrollTop: scroll_top }
  }
  let half = (container_height - target_height) / 2.0
  let offset = if half > 24.0 { half } else { 24.0 }
  let desired_top = container_top + offset
  let raw_max = scroll_height - client_height
  let max_scroll = if raw_max > 0.0 { raw_max } else { 0.0 }
  let candidate = scroll_top + (target_top - desired_top)
  let clamped = if candidate < 0.0 {
    0.0
  } else if candidate > max_scroll {
    max_scroll
  } else {
    candidate
  }
  {
    useDirectScrollTop: true,
    shouldAssign: (clamped - scroll_top).abs() >= 0.5,
    nextScrollTop: clamped,
  }
}

///|
#export_name("prdOverlapsActiveRange")
pub fn prd_overlaps_active_range(
  starts : FixedArray[Int],
  ends : FixedArray[Int],
  from : Int,
  to : Int,
) -> Bool {
  let n = if starts.length() < ends.length() { starts.length() } else { ends.length() }
  for i = 0; i < n; i = i + 1 {
    if starts[i] < to && ends[i] > from {
      return true
    }
  }
  false
}

///|
fn clamp_pos(v : Int, lo : Int, hi : Int) -> Int {
  if v < lo { lo } else if v > hi { hi } else { v }
}

///|
#export_name("prdPlanTextblockSegments")
pub fn prd_plan_textblock_segments(
  content_start : Int,
  content_end : Int,
  added_froms : FixedArray[Int],
  added_tos : FixedArray[Int],
  added_indices : FixedArray[Int],
  removed_ats : FixedArray[Int],
) -> FixedArray[MbtTextblockDiffSegment] {
  let pts : Array[Int] = [content_start, content_end]
  let add_len = added_froms.length()
  for i = 0; i < add_len; i = i + 1 {
    pts.push(clamp_pos(added_froms[i], content_start, content_end))
    pts.push(clamp_pos(added_tos[i], content_start, content_end))
  }
  for i = 0; i < removed_ats.length(); i = i + 1 {
    pts.push(clamp_pos(removed_ats[i], content_start, content_end))
  }
  // Sort ascending and deduplicate
  for i = 1; i < pts.length(); i = i + 1 {
    let key = pts[i]
    let mut j = i - 1
    while j >= 0 && pts[j] > key {
      pts[j + 1] = pts[j]
      j -= 1
    }
    pts[j + 1] = key
  }
  let sorted : Array[Int] = []
  for i = 0; i < pts.length(); i = i + 1 {
    if sorted.length() == 0 || pts[i] != sorted[sorted.length() - 1] {
      sorted.push(pts[i])
    }
  }
  let out : Array[MbtTextblockDiffSegment] = []
  for i = 0; i + 1 < sorted.length(); i = i + 1 {
    let start = sorted[i]
    let end = sorted[i + 1]
    if end <= start {
      continue
    }
    let mut hit_idx = -1
    for j = 0; j < add_len; j = j + 1 {
      if added_froms[j] <= start && added_tos[j] >= end {
        hit_idx = added_indices[j]
        break
      }
    }
    out.push({
      start,
      end,
      isAdded: hit_idx >= 0,
      diffIndex: if hit_idx >= 0 { hit_idx } else { 0 },
    })
  }
  FixedArray::from_array(out)
}

///|
#export_name("prdClampDiffIndex")
pub fn prd_clamp_diff_index(raw : Int, count : Int) -> Int {
  if count <= 0 || raw <= 0 {
    return 0
  }
  if raw >= count { count - 1 } else { raw }
}

///|
#export_name("prdPlanViewUpdate")
pub fn prd_plan_view_update(
  has_baseline : Bool,
  ready : Bool,
  hunk_count : Int,
  prev_ready : Bool,
  doc_changed : Bool,
  visible : Bool,
  has_explicit_scroll : Bool,
  explicit_smooth : Bool,
  baseline_matches_scrolled : Bool,
  current : Int,
  prev_sig : String,
) -> MbtDiffViewUpdatePlan {
  let clear_scroll_state = !has_baseline
  let schedule_relay = has_baseline && prev_ready && doc_changed
  let scroll_action = if visible {
    if has_explicit_scroll && hunk_count > 0 {
      if explicit_smooth { "explicit_smooth" } else { "explicit_instant" }
    } else if has_baseline && ready && hunk_count > 0 && !baseline_matches_scrolled {
      "initial_instant"
    } else {
      "none"
    }
  } else {
    "none"
  }
  let sig = "\{hunk_count}:\{current}:\{ready}"
  {
    clearScrollState: clear_scroll_state,
    scheduleRelay: schedule_relay,
    scrollAction: scroll_action,
    reportSig: sig,
    shouldNotify: sig != prev_sig,
  }
}

///|
#export_name("prdPlanShowRecentDiff")
pub fn prd_plan_show_recent_diff(
  same_baseline : Bool,
  has_baseline : Bool,
  has_initial_current : Bool,
  initial_current : Int,
  prev_current : Int,
  skip_initial_scroll : Bool,
) -> MbtShowRecentDiffPlan {
  if same_baseline {
    if has_baseline && has_initial_current && prev_current != initial_current {
      return { action: "set_current", pendingScrollAction: "keep" }
    }
    return { action: "noop", pendingScrollAction: "keep" }
  }
  let scroll_act = if !has_baseline {
    "keep"
  } else if skip_initial_scroll {
    "delete"
  } else {
    "set_instant"
  }
  { action: "set_baseline", pendingScrollAction: scroll_act }
}
