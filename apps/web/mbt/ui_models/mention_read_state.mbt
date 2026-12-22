///|
#export_name("mentionChipLabel")
pub fn mention_chip_label(
  text : String,
  target_label : String,
  token : String?,
) -> String {
  let source = strip_leading_at(trim_js(text))
  let label = strip_leading_at(trim_js(target_label))
  if source.length() == 0 {
    return label
  }
  let tok = match token {
    Some(t) if t.length() > 0 => t
    _ => return source
  }
  if label.length() == 0 {
    return source
  }
  if source.length() < tok.length() {
    return source
  }
  let prefix = slice_str(source, 0, tok.length())
  if to_ascii_lower(prefix) != to_ascii_lower(tok) {
    return source
  }
  label + slice_str(source, tok.length(), source.length())
}

///|
#export_name("mentionAgentSubjectId")
pub fn mention_agent_subject_id(id : String) -> String {
  if str_starts_with(id, "agent:") {
    id
  } else {
    "agent:" + id
  }
}

///|
#export_name("mentionStatusSubjectId")
pub fn mention_status_subject_id(
  target_id : String,
  target_kind : String,
) -> String {
  if str_index_of(target_id, ":", 0) >= 0 {
    target_id
  } else if target_kind == "user" {
    "user:" + target_id
  } else {
    "agent:" + target_id
  }
}

///|
fn is_ordinal_boundary(c : Int) -> Bool {
  is_js_ws(c) ||
  c == 0x5D ||
  c == 0x7D ||
  c == 0x29 ||
  c == 0x2C ||
  c == 0x2E ||
  c == 0x3B ||
  c == 0x21 ||
  c == 0x3F
}

///|
#export_name("mentionHasOrdinalSuffix")
pub fn mention_has_ordinal_suffix(text : String) -> Bool {
  let len = text.length()
  for i = 0; i < len; i = i + 1 {
    let c = text.code_unit_at(i).to_int()
    if c != 0x3A && c != 0xFF1A {
      continue
    }
    let d_start = i + 1
    if d_start >= len {
      continue
    }
    let first = text.code_unit_at(d_start).to_int()
    if first < 0x31 || first > 0x39 {
      continue
    }
    let mut cur = d_start + 1
    while cur < len && is_ascii_digit(text.code_unit_at(cur).to_int()) {
      cur = cur + 1
    }
    if cur == len || is_ordinal_boundary(text.code_unit_at(cur).to_int()) {
      return true
    }
  }
  false
}

///|
#export_name("mentionExtractWrittenLaunchToken")
pub fn mention_extract_written_launch_token(
  source_mention : String?,
  instance_id : String,
) -> String? {
  let raw = match source_mention {
    Some(s) if s.length() > 0 => strip_leading_at(s)
    _ => return None
  }
  if raw == instance_id || str_starts_with(raw, instance_id + ":") {
    return Some(instance_id)
  }
  let mut end = 0
  let len = raw.length()
  while end < len {
    let c = raw.code_unit_at(end).to_int()
    if c == 0x3A || is_js_ws(c) {
      break
    }
    end = end + 1
  }
  if end == 0 {
    None
  } else {
    Some(slice_str(raw, 0, end))
  }
}

///|
fn is_positive_ordinal_token(token : String) -> Bool {
  let len = token.length()
  let mut last_colon = -1
  for i = len - 1; i >= 0; i = i - 1 {
    if token.code_unit_at(i).to_int() == 0x3A {
      last_colon = i
      break
    }
  }
  if last_colon <= 0 || last_colon + 1 >= len {
    return false
  }
  let first = token.code_unit_at(last_colon + 1).to_int()
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = last_colon + 2; i < len; i = i + 1 {
    if !is_ascii_digit(token.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("mentionDirectoryPartitionJson")
pub fn mention_directory_partition_json(
  by_token_keys : FixedArray[String],
  all_tokens : FixedArray[String],
  broadcast_names : FixedArray[String],
) -> String {
  let by_token_set : Map[String, Bool] = Map([])
  let broadcast_set : Map[String, Bool] = Map([])
  for b in broadcast_names {
    broadcast_set.set(b, true)
  }
  let instance_keys : Array[Json] = []
  let name_keys : Array[Json] = []
  let ambiguous_names : Array[Json] = []
  for key in by_token_keys {
    by_token_set.set(key, true)
    if is_positive_ordinal_token(key) {
      instance_keys.push(Json::string(key))
    } else {
      name_keys.push(Json::string(key))
    }
  }
  for tok in all_tokens {
    if !by_token_set.contains(tok) && !broadcast_set.contains(tok) {
      ambiguous_names.push(Json::string(tok))
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("instanceKeys", Json::array(instance_keys))
  out.set("nameKeys", Json::array(name_keys))
  out.set("ambiguousNames", Json::array(ambiguous_names))
  Json::object(out).stringify()
}

///|
#export_name("mentionSplitSegmentsPlanJson")
pub fn mention_split_segments_plan_json(
  text_len : Int,
  matches_json : String,
) -> String {
  let out : Array[Json] = []
  let mut plain_from = 0
  match parse_sentinel_root(matches_json) {
    Some(Array(matches)) =>
      for i = 0; i < matches.length(); i = i + 1 {
        match as_plain_obj(matches[i]) {
          Some(mo) => {
            let start = obj_get_num(mo, "start").unwrap_or(0.0).to_int()
            let end = obj_get_num(mo, "end").unwrap_or(0.0).to_int()
            let valid = obj_get_bool(mo, "valid").unwrap_or(false)
            if !valid {
              continue
            }
            if start > plain_from {
              let t : Map[String, Json] = Map([])
              t.set("kind", Json::string("text"))
              t.set("start", Json::number(plain_from.to_double()))
              t.set("end", Json::number(start.to_double()))
              out.push(Json::object(t))
            }
            let m : Map[String, Json] = Map([])
            m.set("kind", Json::string("mention"))
            m.set("start", Json::number(start.to_double()))
            m.set("end", Json::number(end.to_double()))
            m.set("matchIndex", Json::number(i.to_double()))
            out.push(Json::object(m))
            plain_from = end
          }
          None => ()
        }
      }
    _ => ()
  }
  if plain_from < text_len {
    let t : Map[String, Json] = Map([])
    t.set("kind", Json::string("text"))
    t.set("start", Json::number(plain_from.to_double()))
    t.set("end", Json::number(text_len.to_double()))
    out.push(Json::object(t))
  }
  Json::array(out).stringify()
}

///|
#export_name("mentionMergeInvocationTargetsJson")
pub fn mention_merge_invocation_targets_json(input_json : String) -> String {
  let root = match parse_sentinel_root(input_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => return "{\"conflicts\":[],\"bound\":[]}"
  }
  let bound_profile : Map[String, String] = Map([])
  let bound_launch_idx : Map[String, Int] = Map([])
  let bound_order : Array[String] = []
  let conflicts : Map[String, Bool] = Map([])
  let conflict_order : Array[String] = []

  match obj_get_arr(root, "entries") {
    Some(entries) =>
      for entry in entries {
        match as_plain_obj(entry) {
          Some(eo) => {
            let launch_idx = obj_get_num(eo, "launchIndex").unwrap_or(0.0).to_int()
            let profile = obj_get_str(eo, "profile").unwrap_or("")
            match obj_get_arr(eo, "tokens") {
              Some(tokens) =>
                for tv in tokens {
                  match tv {
                    String(tok) => {
                      if conflicts.contains(tok) {
                        continue
                      }
                      match bound_profile.get(tok) {
                        Some(existing_prof) =>
                          if existing_prof != profile {
                            bound_profile.remove(tok)
                            bound_launch_idx.remove(tok)
                            conflicts.set(tok, true)
                            conflict_order.push(tok)
                          }
                        None => {
                          bound_profile.set(tok, profile)
                          bound_launch_idx.set(tok, launch_idx)
                          bound_order.push(tok)
                        }
                      }
                    }
                    _ => ()
                  }
                }
              None => ()
            }
          }
          None => ()
        }
      }
    None => ()
  }

  let conflicts_json : Array[Json] = []
  for tok in conflict_order {
    conflicts_json.push(Json::string(tok))
  }
  let bound_json : Array[Json] = []
  for tok in bound_order {
    if conflicts.contains(tok) {
      continue
    }
    match bound_launch_idx.get(tok) {
      Some(idx) => {
        let m : Map[String, Json] = Map([])
        m.set("token", Json::string(tok))
        m.set("launchIndex", Json::number(idx.to_double()))
        bound_json.push(Json::object(m))
      }
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out.set("conflicts", Json::array(conflicts_json))
  out.set("bound", Json::array(bound_json))
  Json::object(out).stringify()
}

///|
#export_name("mentionPlanComposerSpansJson")
pub fn mention_plan_composer_spans_json(input_json : String) -> String {
  let root = match parse_sentinel_root(input_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => return "[]"
  }
  // Each span is (start, end, span_json)
  let spans : Array[(Int, Int, Json)] = []
  let handoff_ranges : Array[(Int, Int)] = []

  let overlaps_any = fn(
    ranges : Array[(Int, Int)],
    start : Int,
    end : Int,
  ) -> Bool {
    for r in ranges {
      if r.0 < end && start < r.1 {
        return true
      }
    }
    false
  }

  let inside_handoff = fn(start : Int) -> Bool {
    for r in handoff_ranges {
      if start >= r.0 && start < r.1 {
        return true
      }
    }
    false
  }

  match obj_get_arr(root, "handoffs") {
    Some(arr) =>
      for item in arr {
        match as_plain_obj(item) {
          Some(o) => {
            let s = obj_get_num(o, "start").unwrap_or(0.0).to_int()
            let e = obj_get_num(o, "end").unwrap_or(0.0).to_int()
            handoff_ranges.push((s, e))
            spans.push((s, e, item))
          }
          None => ()
        }
      }
    None => ()
  }
  match obj_get_arr(root, "autoLaunches") {
    Some(arr) =>
      for item in arr {
        match as_plain_obj(item) {
          Some(o) => {
            let s = obj_get_num(o, "start").unwrap_or(0.0).to_int()
            let e = obj_get_num(o, "end").unwrap_or(0.0).to_int()
            if !inside_handoff(s) {
              spans.push((s, e, item))
            }
          }
          None => ()
        }
      }
    None => ()
  }
  match obj_get_arr(root, "boundDeclarations") {
    Some(arr) =>
      for item in arr {
        match as_plain_obj(item) {
          Some(o) => {
            let s = obj_get_num(o, "start").unwrap_or(0.0).to_int()
            let e = obj_get_num(o, "end").unwrap_or(0.0).to_int()
            if !inside_handoff(s) {
              spans.push((s, e, item))
            }
          }
          None => ()
        }
      }
    None => ()
  }

  let claimed_ranges : Array[(Int, Int)] = []
  for sp in spans {
    claimed_ranges.push((sp.0, sp.1))
  }

  match obj_get_arr(root, "memberSpans") {
    Some(arr) =>
      for item in arr {
        match as_plain_obj(item) {
          Some(o) => {
            let s = obj_get_num(o, "start").unwrap_or(0.0).to_int()
            let e = obj_get_num(o, "end").unwrap_or(0.0).to_int()
            if !overlaps_any(claimed_ranges, s, e) {
              claimed_ranges.push((s, e))
              spans.push((s, e, item))
            }
          }
          None => ()
        }
      }
    None => ()
  }
  match obj_get_arr(root, "broadcastSpans") {
    Some(arr) =>
      for item in arr {
        match as_plain_obj(item) {
          Some(o) => {
            let s = obj_get_num(o, "start").unwrap_or(0.0).to_int()
            let e = obj_get_num(o, "end").unwrap_or(0.0).to_int()
            if !overlaps_any(claimed_ranges, s, e) {
              claimed_ranges.push((s, e))
              spans.push((s, e, item))
            }
          }
          None => ()
        }
      }
    None => ()
  }

  // Stable sort by start ascending
  for i = 1; i < spans.length(); i = i + 1 {
    let key = spans[i]
    let mut j = i - 1
    while j >= 0 && spans[j].0 > key.0 {
      spans[j + 1] = spans[j]
      j = j - 1
    }
    spans[j + 1] = key
  }

  let out : Array[Json] = []
  for sp in spans {
    out.push(sp.2)
  }
  Json::array(out).stringify()
}
