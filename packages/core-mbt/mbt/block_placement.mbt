///|
/// Verified 1-level living-document block placement & reply-intent priority algebra.
///
/// Replaces standalone `docs/formal/block-ordering.tla` with directly proved
/// executable rules (Z3 via `moon prove`):
///   - Depth <= 1 invariant: inserting `under` or `after` an existing child NEVER
///     makes that child a parent (depth can never reach 2).
///   - Subtree contiguity invariant: inserting `after` a top-level block ALWAYS
///     scans past its entire child subtree (`subtree_parent = TargetSelf`).
///   - Reply intent priority: `edit > coalesced > under > after > defaultUnder > append`.

///|
/// Parent kind codes:
///   0 = None (top-level)
///   1 = TargetParent (inherit target's existing parent)
///   2 = TargetSelf (target itself becomes parent / subtree root)
pub(all) struct OneLevelPlacementPlan {
  resolved_parent_kind : Int
  subtree_parent_kind : Int
}

///|
#export_name("block_resolve_one_level_parent")
pub fn block_resolve_one_level_parent(
  is_under : Bool,
  target_has_parent : Bool,
) -> OneLevelPlacementPlan where {
  proof_ensure: res => res.resolved_parent_kind >= 0 &&
    res.resolved_parent_kind <= 2,
  proof_ensure: res => res.subtree_parent_kind >= 0 &&
    res.subtree_parent_kind <= 2,
  // Depth <= 1: a block that already has a parent NEVER becomes a parent itself.
  proof_ensure: res => if target_has_parent {
    res.resolved_parent_kind == 1
  } else {
    true
  },
  // Subtree contiguity: `after` a top-level block scans past its children and stays top-level.
  proof_ensure: res => if !is_under && !target_has_parent {
    res.resolved_parent_kind == 0 && res.subtree_parent_kind == 2
  } else {
    true
  },
  // `after` a child inserts right after that sibling without scanning a nested subtree.
  proof_ensure: res => if !is_under && target_has_parent {
    res.resolved_parent_kind == 1 && res.subtree_parent_kind == 0
  } else {
    true
  },
  // `under` always scans the resolved parent's full 1-level subtree.
  proof_ensure: res => if is_under {
    res.resolved_parent_kind == (if target_has_parent { 1 } else { 2 }) &&
    res.subtree_parent_kind == res.resolved_parent_kind
  } else {
    true
  },
} {
  if is_under {
    let kind = if target_has_parent { 1 } else { 2 }
    { resolved_parent_kind: kind, subtree_parent_kind: kind }
  } else if target_has_parent {
    { resolved_parent_kind: 1, subtree_parent_kind: 0 }
  } else {
    { resolved_parent_kind: 0, subtree_parent_kind: 2 }
  }
}

///|
/// Reply placement intent codes:
///   0 = EditReplace
///   1 = EditAppend (coalescedTargetId)
///   2 = InsertUnder
///   3 = InsertAfter
///   4 = InsertDefaultUnder
///   5 = Append
#export_name("block_resolve_reply_intent")
pub fn block_resolve_reply_intent(
  has_edit : Bool,
  has_coalesced : Bool,
  has_under : Bool,
  has_after : Bool,
  has_default_under : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 5,
  proof_ensure: res => if has_edit {
    res == 0
  } else if has_coalesced {
    res == 1
  } else if has_under {
    res == 2
  } else if has_after {
    res == 3
  } else if has_default_under {
    res == 4
  } else {
    res == 5
  },
} {
  if has_edit {
    0
  } else if has_coalesced {
    1
  } else if has_under {
    2
  } else if has_after {
    3
  } else if has_default_under {
    4
  } else {
    5
  }
}
