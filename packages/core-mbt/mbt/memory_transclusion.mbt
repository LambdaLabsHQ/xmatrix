///|
/// Formally verified Memory Live Transclusion invariants (Z3 via `moon prove`).
///
/// Single source of truth shared by Web live Memory windows and Hub transclusion policy:
///   1. Depth = 1 truncation: a reference rendered inside an already-transcluded Memory
///      window (`depth >= 1`) ALWAYS degrades to `chip_only` (never nested windows).
///   2. Self-reference prohibition: placing/rendering a container inside itself ALWAYS
///      degrades to `chip_only` (preventing reference cycles).
///   3. Home-container authority: write capability follows the Memory page's own
///      `can_edit_home` and `agent_suggest_only` policy, never the host Flow's permissions.
///   4. Safe unplace: removing a live window from a non-home Flow NEVER deletes the
///      underlying Memory truth; unplacing from the home container itself is forbidden.

///|
/// Transclusion render mode codes:
///   0 = unavailable  (reader lacks read access to home Memory)
///   1 = chip_only    (depth >= 1 OR self-reference)
///   2 = live_window  (depth == 0 && non-self && readable)
#export_name("memory_transclusion_render_mode")
pub fn memory_transclusion_render_mode(
  depth : Int,
  is_same_container : Bool,
  can_read_home : Bool,
) -> Int where {
  proof_require: depth >= 0 && depth <= 100,
  proof_ensure: res => res >= 0 && res <= 2,
  // Unreadable Memory never renders content or a live window.
  proof_ensure: res => if !can_read_home {
    res == 0
  } else {
    true
  },
  // Depth = 1 truncation: any nested reference (depth >= 1) never opens a live window.
  proof_ensure: res => if can_read_home && depth >= 1 {
    res == 1
  } else {
    true
  },
  // No self-reference cycles: a container referencing itself degrades to chip_only.
  proof_ensure: res => if can_read_home && is_same_container {
    res == 1
  } else {
    true
  },
  // Top-level readable cross-container reference opens as a live window.
  proof_ensure: res => if can_read_home && depth == 0 && !is_same_container {
    res == 2
  } else {
    true
  },
} {
  if !can_read_home {
    0
  } else if depth >= 1 || is_same_container {
    1
  } else {
    2
  }
}

///|
/// Live window edit authority codes:
///   0 = read_only    (caller cannot edit home Memory)
///   1 = suggest_only (Agent on a suggest-only Memory page)
///   2 = direct_edit  (direct live write-through to home Memory)
#export_name("memory_transclusion_edit_authority")
pub fn memory_transclusion_edit_authority(
  can_edit_home : Bool,
  is_agent : Bool,
  agent_suggest_only : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !can_edit_home {
    res == 0
  } else if is_agent && agent_suggest_only {
    res == 1
  } else {
    res == 2
  },
} {
  if !can_edit_home {
    0
  } else if is_agent && agent_suggest_only {
    1
  } else {
    2
  }
}

///|
/// Unplace / close-window effect codes:
///   0 = deny               (cannot unplace home truth, or caller lacks Flow write access)
///   1 = remove_window_only (detaches window from Flow while keeping Memory truth intact)
#export_name("memory_transclusion_unplace_effect")
pub fn memory_transclusion_unplace_effect(
  is_home_container : Bool,
  can_write_host : Bool,
) -> Int where {
  proof_ensure: res => res == 0 || res == 1,
  // Home container can never be unplaced via window removal (prevents accidental Memory deletion).
  proof_ensure: res => if is_home_container {
    res == 0
  } else {
    true
  },
  // Removing a window from a Flow requires write access to that host Flow.
  proof_ensure: res => if !can_write_host {
    res == 0
  } else {
    true
  },
  proof_ensure: res => if !is_home_container && can_write_host {
    res == 1
  } else {
    true
  },
} {
  if is_home_container || !can_write_host {
    0
  } else {
    1
  }
}

///|
/// Scoped slice transclusion render mode codes:
///   0 = unavailable (reader lacks read access to home Memory)
///   1 = chip_only   (depth >= 1 OR self-reference OR unscoped / missing target slice)
///   2 = live_slice  (depth == 0 && non-self && readable && resolved scoped slice)
///
/// Enforces the invariant that a Flow NEVER dumps an unscoped whole Memory page inline:
/// without a resolved target slice (`has_scoped_slice == false`), rendering degrades to
/// an intentional clickable chip rather than expanding the entire page.
#export_name("memory_transclusion_slice_mode")
pub fn memory_transclusion_slice_mode(
  depth : Int,
  is_same_container : Bool,
  can_read_home : Bool,
  has_scoped_slice : Bool,
) -> Int where {
  proof_require: depth >= 0 && depth <= 100,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if !can_read_home {
    res == 0
  } else {
    true
  },
  proof_ensure: res => if can_read_home && depth >= 1 {
    res == 1
  } else {
    true
  },
  proof_ensure: res => if can_read_home && is_same_container {
    res == 1
  } else {
    true
  },
  proof_ensure: res => if can_read_home && !has_scoped_slice {
    res == 1
  } else {
    true
  },
  proof_ensure: res => if can_read_home &&
    depth == 0 &&
    !is_same_container &&
    has_scoped_slice {
    res == 2
  } else {
    true
  },
} {
  if !can_read_home {
    0
  } else if depth >= 1 || is_same_container || !has_scoped_slice {
    1
  } else {
    2
  }
}

///|
/// Bounded focus window within a Memory section's child prose blocks.
/// Exact partition (`omitted_before + visible + omitted_after == block_count`)
/// guarantees lossless prefix/suffix preservation when editing a focused slice.
pub(all) struct MemorySliceFocusWindow {
  start_block : Int
  end_block : Int
  omitted_before : Int
  omitted_after : Int
}

///|
/// Computes a bounded, non-scrolling focus window `[start_block, end_block]` around
/// `[focus_start, focus_end]` within a section of `block_count` prose blocks.
///
/// Formally proved invariants:
///   1. Valid bounds: `0 <= start_block <= end_block < block_count`.
///   2. Hard display cap: `end_block - start_block + 1 <= max_blocks`.
///   3. Focus containment: `start_block <= focus_start`, and whenever the focused range
///      fits within `max_blocks`, `end_block >= focus_end`; otherwise anchored at `focus_start`
///      with exact length `max_blocks`.
///   4. Partition conservation: `omitted_before + (end_block - start_block + 1) + omitted_after == block_count`.
///   5. No unnecessary truncation: when `block_count <= max_blocks`, the full section is shown.
#export_name("memory_slice_focus_window")
pub fn memory_slice_focus_window(
  block_count : Int,
  focus_start : Int,
  focus_end : Int,
  context_blocks : Int,
  max_blocks : Int,
) -> MemorySliceFocusWindow where {
  proof_require: block_count >= 1 && block_count <= 100000,
  proof_require: focus_start >= 0 && focus_start <= focus_end && focus_end < block_count,
  proof_require: context_blocks >= 0 && context_blocks <= 1000,
  proof_require: max_blocks >= 1 && max_blocks <= 1000,
  proof_ensure: res => res.start_block >= 0 &&
    res.start_block <= res.end_block &&
    res.end_block < block_count,
  proof_ensure: res => res.end_block - res.start_block + 1 <= max_blocks,
  proof_ensure: res => res.start_block <= focus_start,
  proof_ensure: res => if focus_end - focus_start + 1 <= max_blocks {
    res.end_block >= focus_end
  } else {
    res.start_block == focus_start &&
    res.end_block == focus_start + max_blocks - 1
  },
  proof_ensure: res => res.omitted_before == res.start_block &&
    res.omitted_after == block_count - 1 - res.end_block &&
    res.omitted_before + (res.end_block - res.start_block + 1) + res.omitted_after ==
    block_count,
  proof_ensure: res => if block_count <= max_blocks {
    res.start_block == 0 && res.end_block == block_count - 1
  } else {
    true
  },
} {
  if block_count <= max_blocks {
    {
      start_block: 0,
      end_block: block_count - 1,
      omitted_before: 0,
      omitted_after: 0,
    }
  } else {
    let focus_len = focus_end - focus_start + 1
    if focus_len >= max_blocks {
      let start_block = focus_start
      let end_block = focus_start + max_blocks - 1
      {
        start_block,
        end_block,
        omitted_before: start_block,
        omitted_after: block_count - 1 - end_block,
      }
    } else {
      let extra = max_blocks - focus_len
      let half_extra = extra / 2
      let want_before = if context_blocks < half_extra {
        context_blocks
      } else {
        half_extra
      }
      let raw_start = if focus_start > want_before {
        focus_start - want_before
      } else {
        0
      }
      let used_before = focus_start - raw_start
      let remain_after = extra - used_before
      let want_after = if context_blocks < remain_after {
        context_blocks
      } else {
        remain_after
      }
      let raw_end = if focus_end + want_after < block_count - 1 {
        focus_end + want_after
      } else {
        block_count - 1
      }
      let used_after = raw_end - focus_end
      let reclaim_budget = extra - used_before - used_after
      let need_more_before = context_blocks - used_before
      let reclaim_before = if reclaim_budget < need_more_before {
        reclaim_budget
      } else {
        need_more_before
      }
      let start_block = if reclaim_before > 0 {
        if raw_start > reclaim_before {
          raw_start - reclaim_before
        } else {
          0
        }
      } else {
        raw_start
      }
      let end_block = raw_end
      {
        start_block,
        end_block,
        omitted_before: start_block,
        omitted_after: block_count - 1 - end_block,
      }
    }
  }
}
