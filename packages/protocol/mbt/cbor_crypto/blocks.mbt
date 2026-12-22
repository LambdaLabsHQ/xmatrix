///|
pub(all) struct RawBlockPlacementChildDiff {
  blockId : String
  position : String
  hasEntityVersion : Bool
  entityVersion : Double
}

///|
pub(all) struct RawUnifiedBlockDiffFrame {
  frameType : String
  containerId : String
  containerKind : String
  blockId : String
  updatedAt : String
  // block_collapsed
  collapsed : Bool
  summary : String?
  // shared optional/required entityVersion
  hasEntityVersion : Bool
  entityVersion : Double
  // block_placement_changed
  homeContainerId : String?
  action : String?
  position : String?
  hasParentBlockId : Bool
  parentBlockId : String?
  role : String?
  hasLocalSequence : Bool
  localSequence : Double
  movedChildren : FixedArray[RawBlockPlacementChildDiff]?
  // block_updated
  homeContainerKind : String?
  contentHash : String?
  body : String?
  tombstone : String?
  // block_conflict
  baseRevision : Double
  hasConflict : Bool
  conflictCount : Double
}

///|
fn blk_bounded_str(v : Json?, max_len : Int) -> String? {
  match v {
    Some(String(s)) =>
      if s.length() > 0 && s.length() <= max_len {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn blk_container_kind(v : Json?) -> String? {
  match v {
    Some(String(s)) => if s == "channel" || s == "page" { Some(s) } else { None }
    _ => None
  }
}

///|
fn blk_container_role(v : Json?) -> String? {
  match v {
    Some(String(s)) =>
      if s == "body" || s == "stream" || s == "pinned" {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn blk_pos_safe_int(v : Json?) -> Double? {
  match v {
    Some(Number(n, ..)) => if is_pos_safe_int(n) { Some(n) } else { None }
    _ => None
  }
}

///|
fn parse_moved_children_json(v : Json) -> FixedArray[RawBlockPlacementChildDiff]? {
  let items = match v {
    Array(arr) => arr
    _ => return None
  }
  let len = items.length()
  if len > 500 {
    return None
  }
  let out : Array[RawBlockPlacementChildDiff] = []
  for i = 0; i < len; i = i + 1 {
    let m = match is_plain_json_object(items[i]) {
      Some(obj) => obj
      None => return None
    }
    let bid = match blk_bounded_str(m.get("blockId"), 300) {
      Some(s) => s
      None => return None
    }
    let pos = match blk_bounded_str(m.get("position"), 512) {
      Some(s) => s
      None => return None
    }
    let (has_ev, ev) : (Bool, Double) = match get_opt_defined(m, "entityVersion") {
      None => (false, 0.0)
      Some(j) =>
        match blk_pos_safe_int(Some(j)) {
          Some(n) => (true, n)
          None => return None
        }
    }
    out.push({ blockId: bid, position: pos, hasEntityVersion: has_ev, entityVersion: ev })
  }
  Some(FixedArray::from_array(out))
}

///|
#export_name("maxBlockCrossContainerPlacements")
pub fn max_block_cross_container_placements() -> Int32 {
  32
}

///|
#export_name("parseUnifiedBlockDiffFrameJson")
pub fn parse_unified_block_diff_frame_json(raw : String) -> RawUnifiedBlockDiffFrame? {
  let root = match parse_sentinel_root(raw) {
    Some(v) => v
    None => return None
  }
  let m = match is_plain_json_object(root) {
    Some(obj) => obj
    None => return None
  }
  let container_id = match blk_bounded_str(m.get("containerId"), 300) {
    Some(s) => s
    None => return None
  }
  let container_kind = match blk_container_kind(m.get("containerKind")) {
    Some(s) => s
    None => return None
  }
  let block_id = match blk_bounded_str(m.get("blockId"), 300) {
    Some(s) => s
    None => return None
  }
  let updated_at = match blk_bounded_str(m.get("updatedAt"), 64) {
    Some(s) => if is_iso_timestamp_str(s) { s } else { return None }
    None => return None
  }
  let frame_type = match m.get("type") {
    Some(String(t)) => t
    _ => return None
  }
  if frame_type == "block_collapsed" {
    let collapsed = match m.get("collapsed") {
      Some(True) => true
      Some(False) => false
      _ => return None
    }
    let summary : String? = match get_opt_defined(m, "summary") {
      None => None
      Some(j) =>
        match blk_bounded_str(Some(j), 2000) {
          Some(s) => Some(s)
          None => return None
        }
    }
    let (has_ev, entity_version) : (Bool, Double) = match get_opt_defined(m, "entityVersion") {
      None => (false, 0.0)
      Some(j) =>
        match blk_pos_safe_int(Some(j)) {
          Some(n) => (true, n)
          None => return None
        }
    }
    return Some({
      frameType: frame_type,
      containerId: container_id,
      containerKind: container_kind,
      blockId: block_id,
      updatedAt: updated_at,
      collapsed,
      summary,
      hasEntityVersion: has_ev,
      entityVersion: entity_version,
      homeContainerId: None,
      action: None,
      position: None,
      hasParentBlockId: false,
      parentBlockId: None,
      role: None,
      hasLocalSequence: false,
      localSequence: 0.0,
      movedChildren: None,
      homeContainerKind: None,
      contentHash: None,
      body: None,
      tombstone: None,
      baseRevision: 0.0,
      hasConflict: false,
      conflictCount: 0.0,
    })
  }
  if frame_type == "block_placement_changed" {
    let action = match m.get("action") {
      Some(String(s)) =>
        if s == "placed" ||
          s == "moved" ||
          s == "removed" ||
          s == "reverted" ||
          s == "home_transferred" {
          s
        } else {
          return None
        }
      _ => return None
    }
    let home_container_id : String? = match get_opt_defined(m, "homeContainerId") {
      None => None
      Some(j) =>
        match blk_bounded_str(Some(j), 300) {
          Some(s) => Some(s)
          None => return None
        }
    }
    let position : String? = match get_opt_defined(m, "position") {
      None => None
      Some(j) =>
        match blk_bounded_str(Some(j), 512) {
          Some(s) => Some(s)
          None => return None
        }
    }
    let (has_parent_block_id, parent_block_id) : (Bool, String?) = match
      get_opt_defined(m, "parentBlockId") {
      None => (false, None)
      Some(Null) => (true, None)
      Some(j) =>
        match blk_bounded_str(Some(j), 300) {
          Some(s) => (true, Some(s))
          None => return None
        }
    }
    let role : String? = match get_opt_defined(m, "role") {
      None => None
      Some(j) =>
        match blk_container_role(Some(j)) {
          Some(s) => Some(s)
          None => return None
        }
    }
    let (has_local_seq, local_sequence) : (Bool, Double) = match
      get_opt_defined(m, "localSequence") {
      None => (false, 0.0)
      Some(j) =>
        match blk_pos_safe_int(Some(j)) {
          Some(n) => (true, n)
          None => return None
        }
    }
    let moved_children : FixedArray[RawBlockPlacementChildDiff]? = match
      get_opt_defined(m, "movedChildren") {
      None => None
      Some(j) =>
        match parse_moved_children_json(j) {
          Some(arr) => Some(arr)
          None => return None
        }
    }
    return Some({
      frameType: frame_type,
      containerId: container_id,
      containerKind: container_kind,
      blockId: block_id,
      updatedAt: updated_at,
      collapsed: false,
      summary: None,
      hasEntityVersion: false,
      entityVersion: 0.0,
      homeContainerId: home_container_id,
      action: Some(action),
      position,
      hasParentBlockId: has_parent_block_id,
      parentBlockId: parent_block_id,
      role,
      hasLocalSequence: has_local_seq,
      localSequence: local_sequence,
      movedChildren: moved_children,
      homeContainerKind: None,
      contentHash: None,
      body: None,
      tombstone: None,
      baseRevision: 0.0,
      hasConflict: false,
      conflictCount: 0.0,
    })
  }
  if frame_type == "block_updated" {
    let home_container_id = match blk_bounded_str(m.get("homeContainerId"), 300) {
      Some(s) => s
      None => return None
    }
    let home_container_kind = match blk_container_kind(m.get("homeContainerKind")) {
      Some(s) => s
      None => return None
    }
    let entity_version = match blk_pos_safe_int(m.get("entityVersion")) {
      Some(n) => n
      None => return None
    }
    match m.get("readOnlyView") {
      Some(True) => ()
      _ => return None
    }
    let content_hash : String? = match get_opt_defined(m, "contentHash") {
      None => None
      Some(j) =>
        match blk_bounded_str(Some(j), 300) {
          Some(s) => Some(s)
          None => return None
        }
    }
    let body : String? = match get_opt_defined(m, "body") {
      None => None
      Some(String(s)) =>
        if s.length() <= 262144 {
          Some(s)
        } else {
          return None
        }
      _ => return None
    }
    let tombstone : String? = match get_opt_defined(m, "tombstone") {
      None => None
      Some(String(s)) =>
        if s == "recalled" || s == "deleted" {
          Some(s)
        } else {
          return None
        }
      _ => return None
    }
    return Some({
      frameType: frame_type,
      containerId: container_id,
      containerKind: container_kind,
      blockId: block_id,
      updatedAt: updated_at,
      collapsed: false,
      summary: None,
      hasEntityVersion: true,
      entityVersion: entity_version,
      homeContainerId: Some(home_container_id),
      action: None,
      position: None,
      hasParentBlockId: false,
      parentBlockId: None,
      role: None,
      hasLocalSequence: false,
      localSequence: 0.0,
      movedChildren: None,
      homeContainerKind: Some(home_container_kind),
      contentHash: content_hash,
      body,
      tombstone,
      baseRevision: 0.0,
      hasConflict: false,
      conflictCount: 0.0,
    })
  }
  if frame_type == "block_conflict" {
    let entity_version = match blk_pos_safe_int(m.get("entityVersion")) {
      Some(n) => n
      None => return None
    }
    let base_revision = match blk_pos_safe_int(m.get("baseRevision")) {
      Some(n) => n
      None => return None
    }
    let has_conflict = match m.get("hasConflict") {
      Some(True) => true
      Some(False) => false
      _ => return None
    }
    let conflict_count = match m.get("conflictCount") {
      Some(Number(n, ..)) => if is_non_neg_safe_int(n) { n } else { return None }
      _ => return None
    }
    if has_conflict && conflict_count == 0.0 {
      return None
    }
    return Some({
      frameType: frame_type,
      containerId: container_id,
      containerKind: container_kind,
      blockId: block_id,
      updatedAt: updated_at,
      collapsed: false,
      summary: None,
      hasEntityVersion: true,
      entityVersion: entity_version,
      homeContainerId: None,
      action: None,
      position: None,
      hasParentBlockId: false,
      parentBlockId: None,
      role: None,
      hasLocalSequence: false,
      localSequence: 0.0,
      movedChildren: None,
      homeContainerKind: None,
      contentHash: None,
      body: None,
      tombstone: None,
      baseRevision: base_revision,
      hasConflict: has_conflict,
      conflictCount: conflict_count,
    })
  }
  None
}
