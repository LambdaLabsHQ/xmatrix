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
