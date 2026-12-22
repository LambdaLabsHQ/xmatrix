///|
fn default_pos_from_seq(seq : Double) -> String? {
  if seq != seq || seq < 1.0 || seq > 9007199254740991.0 {
    return None
  }
  let n = seq.trunc().to_int64()
  if n < 1L {
    return None
  }
  let s = n.to_string()
  let buf = StringBuilder()
  for _i = 0; _i < 19 - s.length(); _i = _i + 1 {
    buf.write_char('0')
  }
  buf.write_string(s)
  Some(buf.to_string())
}

///|
#export_name("effectiveBlockPosition")
pub fn effective_block_position(
  position : String?,
  has_seq : Bool,
  seq : Double,
) -> String? {
  match position {
    Some(p) => if p.length() > 0 { return Some(p) }
    None => ()
  }
  if has_seq {
    default_pos_from_seq(seq)
  } else {
    None
  }
}

///|
#export_name("compareBlockOrderCore")
pub fn compare_block_order_core(
  pos_a : String?,
  pos_b : String?,
  id_a : String,
  id_b : String,
  writing_a : Bool,
  writing_b : Bool,
  has_ms_a : Bool,
  ms_a : Double,
  has_ms_b : Bool,
  ms_b : Double,
) -> Double {
  match (pos_a, pos_b) {
    (Some(pa), Some(pb)) => {
      let c = bytewise_cmp(pa, pb)
      if c != 0 {
        return c.to_double()
      }
      return bytewise_cmp(id_a, id_b).to_double()
    }
    _ => ()
  }
  let tail_live_a = writing_a && pos_a is None
  let tail_live_b = writing_b && pos_b is None
  if tail_live_a != tail_live_b {
    return if tail_live_a { 1.0 } else { -1.0 }
  }
  if has_ms_a && has_ms_b && ms_a != ms_b {
    return ms_a - ms_b
  }
  bytewise_cmp(id_a, id_b).to_double()
}

///|
pub(all) struct BlockPlacementInsertTarget {
  found : Bool
  target_index : Int
  has_target_parent : Bool
  target_parent : String
  has_target_pos : Bool
  target_pos : String
}

///|
pub(all) struct BlockPlacementScanResult {
  lo_index : Int
  lo_block_id : String?
  lo_position : String?
  hi_position : String?
  has_hi_index : Bool
  insert_index : Int
  needs_between : Bool
}

///|
fn effective_pos_from_node(m : Map[String, Json]) -> String? {
  match get_opt_str(m, "position") {
    Some(p) => if p.length() > 0 { return Some(p) }
    None => ()
  }
  match m.get("sequence") {
    Some(Number(d, ..)) => default_pos_from_seq(d)
    _ => None
  }
}

///|
fn node_key_id_from_map(m : Map[String, Json]) -> String {
  match get_opt_str(m, "messageId") {
    Some(id) => if id.length() > 0 { return id }
    None => ()
  }
  match get_opt_str(m, "id") {
    Some(id) => id
    None => ""
  }
}

///|
fn excluded_set(excluded : FixedArray[String]) -> Map[String, Bool] {
  let set : Map[String, Bool] = Map([])
  for i = 0; i < excluded.length(); i = i + 1 {
    set[excluded[i]] = true
  }
  set
}

///|
#export_name("resolveAppendPlacementJson")
pub fn resolve_append_placement_json(
  ordered_json : String,
  excluded : FixedArray[String],
) -> String {
  let blocks = match parse_json_opt(ordered_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let excl = excluded_set(excluded)
  let mut lo_index = -1
  let mut lo_block_id : String? = None
  let mut lo_pos : String? = None
  for i = blocks.length() - 1; i >= 0; i = i - 1 {
    match blocks[i] {
      Object(m) => {
        let id = node_key_id_from_map(m)
        if excl.contains(id) {
          continue
        }
        lo_index = i
        lo_block_id = get_opt_str(m, "messageId")
        lo_pos = effective_pos_from_node(m)
        break
      }
      _ => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string("append")
  out["loIndex"] = Json::number(lo_index.to_double())
  match lo_block_id {
    Some(v) => out["loBlockId"] = Json::string(v)
    None => ()
  }
  match lo_pos {
    Some(v) => out["loPosition"] = Json::string(v)
    None => ()
  }
  out["insertIndex"] = Json::number(blocks.length().to_double())
  out["saturated"] = Json::boolean(false)
  Json::object(out).stringify()
}

///|
#export_name("findInsertPlacementTarget")
pub fn find_insert_placement_target(
  ordered_json : String,
  target_id : String,
  excluded : FixedArray[String],
) -> BlockPlacementInsertTarget {
  let blocks = match parse_json_opt(ordered_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let excl = excluded_set(excluded)
  for i = 0; i < blocks.length(); i = i + 1 {
    match blocks[i] {
      Object(m) =>
        if get_opt_str(m, "messageId") == Some(target_id) &&
          !excl.contains(node_key_id_from_map(m)) {
          let (has_tp, tp) = match get_opt_str(m, "parentMessageId") {
            Some(p) => (true, p)
            None => (false, "")
          }
          let (has_pos, pos) = match effective_pos_from_node(m) {
            Some(p) => (true, p)
            None => (false, "")
          }
          return {
            found: true,
            target_index: i,
            has_target_parent: has_tp,
            target_parent: tp,
            has_target_pos: has_pos,
            target_pos: pos,
          }
        }
      _ => ()
    }
  }
  {
    found: false,
    target_index: -1,
    has_target_parent: false,
    target_parent: "",
    has_target_pos: false,
    target_pos: "",
  }
}

///|
#export_name("scanInsertPlacementBounds")
pub fn scan_insert_placement_bounds(
  ordered_json : String,
  target_index : Int,
  target_pos : String?,
  subtree_parent_id : String?,
  excluded : FixedArray[String],
  lo_position_override : String?,
) -> BlockPlacementScanResult {
  let blocks = match parse_json_opt(ordered_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let excl = excluded_set(excluded)
  let mut lo_index = target_index
  let mut lo_pos = target_pos

  match subtree_parent_id {
    Some(sub_pid) =>
      for i = 0; i < blocks.length(); i = i + 1 {
        match blocks[i] {
          Object(m) => {
            if excl.contains(node_key_id_from_map(m)) {
              continue
            }
            if get_opt_str(m, "parentMessageId") != Some(sub_pid) {
              continue
            }
            let cand_pos = effective_pos_from_node(m)
            match (target_pos, cand_pos) {
              (Some(tp), Some(cp)) =>
                if bytewise_cmp(cp, tp) > 0 &&
                  (
                    match lo_pos {
                      None => true
                      Some(lp) => bytewise_cmp(cp, lp) >= 0
                    }
                  ) {
                  lo_pos = Some(cp)
                  lo_index = i
                }
              _ =>
                if i > lo_index {
                  lo_index = i
                  lo_pos = cand_pos
                }
            }
          }
          _ => ()
        }
      }
    None => ()
  }

  let effective_lo_pos = match lo_position_override {
    Some(v) => Some(v)
    None => lo_pos
  }

  let mut has_hi_index = false
  let mut hi_pos : String? = None
  for i = lo_index + 1; i < blocks.length(); i = i + 1 {
    match blocks[i] {
      Object(m) => {
        if excl.contains(node_key_id_from_map(m)) {
          continue
        }
        let cand_pos = effective_pos_from_node(m)
        match (effective_lo_pos, cand_pos) {
          (Some(lp), Some(cp)) =>
            if bytewise_cmp(cp, lp) > 0 {
              has_hi_index = true
              hi_pos = Some(cp)
              break
            }
          (None, _) => {
            has_hi_index = true
            hi_pos = cand_pos
            break
          }
          _ => ()
        }
      }
      _ => ()
    }
  }

  let needs_between = hi_pos is Some(_) && effective_lo_pos is Some(_)

  let lo_block_id : String? = if lo_index >= 0 && lo_index < blocks.length() {
    match blocks[lo_index] {
      Object(m) => get_opt_str(m, "messageId")
      _ => None
    }
  } else {
    None
  }

  {
    lo_index,
    lo_block_id,
    lo_position: effective_lo_pos,
    hi_position: hi_pos,
    has_hi_index,
    insert_index: lo_index + 1,
    needs_between,
  }
}
