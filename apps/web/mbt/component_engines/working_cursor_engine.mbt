///| Pure state, geometry & pulse reconciliation engine for `apps/web/src/components/dashboard/use-working-cursor.ts`.

///|
pub fn wce_parse_transform_offset(transform : String) -> String {
  let out : Map[String, Json] = Map([])
  let mut dx = 0.0
  let mut dy = 0.0
  if transform.length() > 0 && transform != "none" {
    let mut inner = ""
    let mut target_x = -1
    let mut target_y = -1
    let mut expected_len = 0
    if ce_starts_with(transform, "matrix3d(") && ce_ends_with(transform, ")") {
      inner = transform.unsafe_substring(start=9, end=transform.length() - 1)
      target_x = 12
      target_y = 13
      expected_len = 16
    } else if ce_starts_with(transform, "matrix(") && ce_ends_with(transform, ")") {
      inner = transform.unsafe_substring(start=7, end=transform.length() - 1)
      target_x = 4
      target_y = 5
      expected_len = 6
    }
    if expected_len > 0 {
      let parts : Array[String] = []
      let mut start = 0
      for i = 0; i < inner.length(); i = i + 1 {
        if inner.code_unit_at(i).to_int() == 44 {
          parts.push(inner.unsafe_substring(start~, end=i))
          start = i + 1
        }
      }
      parts.push(inner.unsafe_substring(start~, end=inner.length()))
      if parts.length() == expected_len {
        dx = match ce_parse_double_prefix(parts[target_x]) {
          Some(v) => v
          None => 0.0
        }
        dy = match ce_parse_double_prefix(parts[target_y]) {
          Some(v) => v
          None => 0.0
        }
      }
    }
  }
  out.set("dx", Json::number(dx))
  out.set("dy", Json::number(dy))
  Json::object(out).stringify()
}

///|
pub fn wce_should_report_presence(
  verb : String,
  block_id : String,
  object_name : String,
  has_prev : Bool,
  prev_key : String,
  prev_at : Double,
  now : Double,
) -> String {
  let key = verb + ":" + block_id + ":" + object_name
  let skip = has_prev && prev_key == key && now - prev_at < 30000.0
  let out : Map[String, Json] = Map([])
  out.set("key", Json::string(key))
  out.set("shouldSend", Json::boolean(!skip))
  Json::object(out).stringify()
}

///|
pub fn wce_measure_block_side(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let has_el = ce_bool(m, "hasEl", false)
  let host_top = ce_num(m, "hostTop", 0.0)
  let host_height = ce_num(m, "hostHeight", 0.0)
  let out : Map[String, Json] = Map([])
  if has_el {
    let el_top = ce_num(m, "elTop", 0.0)
    let el_bottom = ce_num(m, "elBottom", 0.0)
    let top = el_top - host_top
    let bottom = el_bottom - host_top
    let side = if bottom < 0.0 {
      "above"
    } else if top > host_height {
      "below"
    } else {
      "inView"
    }
    out.set("side", Json::string(side))
    out.set("hasBounds", Json::boolean(true))
    out.set("top", Json::number(top))
    out.set("bottom", Json::number(bottom))
    return Json::object(out).stringify()
  }
  let has_idx = ce_bool(m, "hasIdx", false)
  let idx = ce_int(m, "idx", -1)
  let min_vis = ce_int(m, "minVisibleIdx", 2147483647)
  let max_vis = ce_int(m, "maxVisibleIdx", -1)
  let assume_above = ce_bool(m, "assumeUnloadedAbove", false)
  let assume_below = ce_bool(m, "assumeUnloadedBelow", false)
  if has_idx && max_vis >= 0 {
    if idx < min_vis {
      out.set("side", Json::string("above"))
      out.set("hasBounds", Json::boolean(true))
      out.set("top", Json::number(-100.0))
      out.set("bottom", Json::number(-50.0))
      return Json::object(out).stringify()
    }
    if idx > max_vis {
      out.set("side", Json::string("below"))
      out.set("hasBounds", Json::boolean(true))
      out.set("top", Json::number(host_height + 50.0))
      out.set("bottom", Json::number(host_height + 100.0))
      return Json::object(out).stringify()
    }
  }
  if !has_idx && assume_above && max_vis >= 0 {
    out.set("side", Json::string("above"))
    out.set("hasBounds", Json::boolean(true))
    out.set("top", Json::number(-100.0))
    out.set("bottom", Json::number(-50.0))
    return Json::object(out).stringify()
  }
  if !has_idx && assume_below && max_vis >= 0 {
    out.set("side", Json::string("below"))
    out.set("hasBounds", Json::boolean(true))
    out.set("top", Json::number(host_height + 50.0))
    out.set("bottom", Json::number(host_height + 100.0))
    return Json::object(out).stringify()
  }
  out.set("side", Json::string("inView"))
  out.set("hasBounds", Json::boolean(false))
  Json::object(out).stringify()
}

///|
pub fn wce_partition_signature(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let encode_list = fn(items : Array[Json]) -> String {
    let sb = StringBuilder()
    for i = 0; i < items.length(); i = i + 1 {
      if i > 0 {
        sb.write_char(';')
      }
      match items[i] {
        Object(rec) => {
          sb.write_string(ce_str(rec, "actorKey", ""))
          sb.write_char('|')
          sb.write_string(ce_str(rec, "actorName", ""))
          sb.write_char('|')
          sb.write_string(ce_str(rec, "blockId", ""))
          sb.write_char('|')
          sb.write_string(ce_str(rec, "charOffset", ""))
          sb.write_char(':')
          sb.write_string(ce_str(rec, "charEnd", ""))
          sb.write_char('|')
          sb.write_string(ce_str(rec, "verb", ""))
          sb.write_char('|')
          sb.write_string(ce_str(rec, "object", ""))
          sb.write_char('|')
          sb.write_string(ce_str(rec, "waitingKind", ""))
          sb.write_char(':')
          sb.write_string(ce_str(rec, "waitingId", ""))
          sb.write_char('|')
          sb.write_string(ce_num(rec, "anchorX", 0.0).round().to_int().to_string())
        }
        _ => ()
      }
    }
    sb.to_string()
  }
  let sb = StringBuilder()
  sb.write_string(encode_list(ce_arr(m, "above")))
  sb.write_char('\n')
  sb.write_string(encode_list(ce_arr(m, "below")))
  sb.write_char('\n')
  let clipped = ce_str_arr(m, "topClippedBlockIds")
  for i = 0; i < clipped.length(); i = i + 1 {
    if i > 0 {
      sb.write_char(',')
    }
    sb.write_string(clipped[i])
  }
  sb.write_char('\n')
  sb.write_string(ce_int(m, "inViewCount", 0).to_string())
  sb.to_string()
}

///|
pub fn wce_diff_recent_offscreen_rows(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let initialized = ce_bool(m, "initialized", false)
  let prev_first = ce_str(m, "prevFirstRowId", "")
  let prev_by_id = ce_obj(m, "prevById")
  let rows = ce_arr(m, "rows")
  let out : Map[String, Json] = Map([])

  let next_by_id : Map[String, Json] = Map([])
  for k, v in prev_by_id {
    next_by_id.set(k, v)
  }

  let first_row_id = if rows.length() > 0 {
    match rows[0] {
      Object(r0) => ce_str(r0, "id", "")
      _ => ""
    }
  } else {
    ""
  }

  if !initialized {
    let init_map : Map[String, Json] = Map([])
    for item in rows {
      match item {
        Object(r) => {
          let mid = ce_str(r, "messageId", "")
          let key = if mid.length() > 0 { mid } else { ce_str(r, "id", "") }
          let rec : Map[String, Json] = Map([])
          rec.set("body", Json::string(ce_str(r, "body", "")))
          rec.set("editedAt", Json::string(ce_str(r, "editedAt", "")))
          init_map.set(key, Json::object(rec))
        }
        _ => ()
      }
    }
    out.set("firstRowId", Json::string(first_row_id))
    out.set("nextById", Json::object(init_map))
    out.set("candidates", Json::array([]))
    return Json::object(out).stringify()
  }

  let mut prepended = 0
  if prev_first.length() > 0 {
    for i = 0; i < rows.length(); i = i + 1 {
      match rows[i] {
        Object(r) =>
          if ce_str(r, "id", "") == prev_first {
            if i > 0 {
              prepended = i
            }
            break
          }
        _ => ()
      }
    }
  }

  let candidates : Array[Json] = []
  for i = 0; i < rows.length(); i = i + 1 {
    let r = match rows[i] {
      Object(o) => o
      _ => continue
    }
    let mid = ce_str(r, "messageId", "")
    let block_id = if mid.length() > 0 { mid } else { ce_str(r, "id", "") }
    let body = ce_str(r, "body", "")
    let edited_at = ce_str(r, "editedAt", "")
    let prev_entry = next_by_id.get(block_id)

    let snap : Map[String, Json] = Map([])
    snap.set("body", Json::string(body))
    snap.set("editedAt", Json::string(edited_at))
    next_by_id.set(block_id, Json::object(snap))

    let is_new = match prev_entry {
      None => true
      Some(_) => false
    }
    if is_new && i < prepended {
      continue
    }
    if ce_bool(r, "skip", false) {
      continue
    }
    let is_edited = match prev_entry {
      Some(Object(pe)) => ce_str(pe, "editedAt", "") != edited_at || ce_str(pe, "body", "") != body
      _ => false
    }
    if !is_new && !is_edited {
      continue
    }
    let cand : Map[String, Json] = Map([])
    cand.set("rowIndex", Json::number(i.to_double()))
    cand.set("blockId", Json::string(block_id))
    cand.set("kind", Json::string(if is_edited { "edited" } else { "sent" }))
    candidates.push(Json::object(cand))
  }

  out.set("firstRowId", Json::string(first_row_id))
  out.set("nextById", Json::object(next_by_id))
  out.set("candidates", Json::array(candidates))
  Json::object(out).stringify()
}

///|
pub fn wce_reconcile_offscreen_pulses(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let now = ce_num(m, "now", 0.0)
  let ttl = ce_num(m, "ttlMs", 12000.0)
  let pulses = ce_arr(m, "pulses")
  let prev = ce_arr(m, "prev")

  let drop_keys : Array[String] = []
  let kept : Array[Json] = []
  let mut min_rem = 1.0e18

  for item in pulses {
    let p = match item {
      Object(o) => o
      _ => continue
    }
    let key = ce_str(p, "key", "")
    let updated_at = ce_num(p, "updatedAt", 0.0)
    let side = ce_str(p, "side", "inView")
    let age = now - updated_at
    if age >= ttl || side == "inView" {
      drop_keys.push(key)
      continue
    }
    let rem = ttl - age
    if rem < min_rem {
      min_rem = rem
    }
    kept.push(item)
  }

  let mut unchanged = prev.length() == kept.length()
  if unchanged {
    for i = 0; i < kept.length(); i = i + 1 {
      match (prev[i], kept[i]) {
        (Object(a), Object(b)) =>
          if ce_str(a, "actorKey", "") != ce_str(b, "actorKey", "") ||
             ce_str(a, "blockId", "") != ce_str(b, "blockId", "") ||
             ce_str(a, "direction", "") != ce_str(b, "side", "") ||
             ce_str(a, "kind", "") != ce_str(b, "kind", "") ||
             ce_num(a, "anchorX", 0.0).round() != ce_num(b, "anchorX", 0.0).round() {
            unchanged = false
            break
          }
        _ => {
          unchanged = false
          break
        }
      }
    }
  }

  let next_expiry = if kept.length() == 0 {
    0.0
  } else {
    ce_max(250.0, min_rem)
  }
  let out : Map[String, Json] = Map([])
  out.set("dropKeys", ce_json_str_arr(drop_keys))
  out.set("keptKeys", ce_json_str_arr(kept.map(fn(j) {
    match j {
      Object(o) => ce_str(o, "key", "")
      _ => ""
    }
  })))
  out.set("unchanged", Json::boolean(unchanged))
  out.set("nextExpiryMs", Json::number(next_expiry))
  Json::object(out).stringify()
}
