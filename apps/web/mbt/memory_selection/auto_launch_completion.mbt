///| Auto-launch field completion, candidate filtering/ranking, round-robin
/// field interleaving, summon continuation, and fragment rewriting.

///|
pub(all) struct MbtSummonSpan {
  start : Int
  end : Int
  hasError : Bool
}

///|
pub(all) struct MbtActiveLaunchField {
  start : Int
  end : Int
  tokenEnd : Int
  query : String
}

///|
pub(all) struct MbtLaunchCandidateFilterInput {
  id : String
  name : String
  description : String
  launchField : String
  hasHarnessTag : Bool
  tagValue : String
  hasTagValue : Bool
  paramValuesJson : String
}

///|
pub(all) struct MbtLaunchCompletionEdit {
  value : String
  cursor : Int
}

///|
pub(all) struct MbtPendingSummonSpan {
  start : Int
  end : Int
}

///|
fn alc_is_auto_launch_field(field : String) -> Bool {
  field == "repo" ||
  field == "pwd" ||
  field == "machine" ||
  field == "model" ||
  field == "effort" ||
  field == "harness" ||
  field == "launch" ||
  field == "parameters" ||
  field == "goal" ||
  field == "reuse"
}

///|
fn alc_is_non_param_field(field : String) -> Bool {
  alc_is_auto_launch_field(field) && field != "parameters"
}

///|
fn alc_is_word_char_cu(cu : Int) -> Bool {
  if cu < 128 {
    is_ascii_alnum_cu(cu)
  } else {
    !is_js_ws_cu(cu) &&
    cu != 0x3001 &&
    cu != 0x3002 &&
    cu != 0xFF0C &&
    cu != 0xFF1A &&
    cu != 0xFF1B &&
    cu != 0xFF01 &&
    cu != 0xFF1F &&
    cu != 0xFF08 &&
    cu != 0xFF09 &&
    cu != 0xFF20 &&
    cu != 0x00B7
  }
}

///|
fn alc_is_field_ident_rest_cu(cu : Int) -> Bool {
  is_ascii_alnum_cu(cu) || cu == 95 || cu == 46 || cu == 45
}

///|
fn alc_is_mention_open_before_cu(cu : Int) -> Bool {
  is_js_ws_cu(cu) ||
  cu == 40 ||
  cu == 91 ||
  cu == 123 ||
  cu == 44 ||
  cu == 59 ||
  cu == 58 ||
  cu == 34 ||
  cu == 39 ||
  cu == 96
}

///|
#export_name("alcHasLeadingHorizontalSpace")
pub fn alc_has_leading_horizontal_space(text : String) -> Bool {
  text.length() > 0 && is_horizontal_space_cu(text.code_unit_at(0).to_int())
}

///|
#export_name("alcSelectSummonAtCompletion")
pub fn alc_select_summon_at_completion(
  body : String,
  token_start : Int,
  summons : FixedArray[MbtSummonSpan],
) -> Int {
  // Sort indices by `end` ascending (insertion sort preserves order for ties)
  let order = Array::makei(summons.length(), fn(i) { i })
  for i = 1; i < order.length(); i = i + 1 {
    let key = order[i]
    let key_end = summons[key].end
    let mut j = i - 1
    while j >= 0 && summons[order[j]].end > key_end {
      order[j + 1] = order[j]
      j = j - 1
    }
    order[j + 1] = key
  }
  for idx = order.length() - 1; idx >= 0; idx = idx - 1 {
    let s_idx = order[idx]
    let summon = summons[s_idx]
    if summon.end > token_start {
      continue
    }
    if summon.hasError {
      return -1
    }
    let gap_start = if summon.end < 0 { 0 } else { summon.end }
    let gap_end = if token_start > body.length() {
      body.length()
    } else {
      token_start
    }
    for k = gap_start; k < gap_end; k = k + 1 {
      if !is_horizontal_space_cu(body.code_unit_at(k).to_int()) {
        return -1
      }
    }
    return s_idx
  }
  -1
}

///|
fn alc_match_field_or_bare_before(
  before : String,
) -> (Int, String, Bool)? {
  let len = before.length()
  if len == 0 {
    return None
  }
  // Scan backwards for start of the last whitespace-delimited token (respecting quoted value after `:`).
  // Check both patterns from TS:
  // Pattern 1: /(?:^|[\t\p{Zs}])([a-zA-Z][a-zA-Z0-9_.-]*)(?::("(?:[^"]|"")*"?|[^\s]*))?$/u
  // Pattern 2: /(?:^|[\t\p{Zs}])([^\s@＠:"]+)$/u
  // Find candidate token start positions (0, or i+1 where before[i] is horizontal space).
  // Try Pattern 1 from rightmost valid start to 0 (matching greedy regex from right).
  let starts : Array[Int] = []
  for i = len - 1; i >= 0; i = i - 1 {
    let cu = before.code_unit_at(i).to_int()
    if cu == 10 || cu == 13 {
      break
    }
    if is_horizontal_space_cu(cu) {
      if i + 1 < len {
        starts.push(i + 1)
      }
    } else if i == 0 {
      starts.push(0)
    }
  }
  // Try Pattern 1 (from earliest start after last newline so quoted values with spaces match!)
  for s_i = starts.length() - 1; s_i >= 0; s_i = s_i - 1 {
    let st = starts[s_i]
    let c0 = before.code_unit_at(st).to_int()
    if !is_ascii_letter_cu(c0) {
      continue
    }
    let mut j = st + 1
    while j < len && alc_is_field_ident_rest_cu(before.code_unit_at(j).to_int()) {
      j = j + 1
    }
    let field = before.unsafe_substring(start=st, end=j)
    if j == len {
      return Some((st, field, false))
    }
    if before.code_unit_at(j).to_int() == 58 {
      let v_start = j + 1
      if v_start == len {
        return Some((st, field, true))
      }
      if before.code_unit_at(v_start).to_int() == 34 {
        // Quoted value: "(?:[^"]|"")*"?
        let mut q = v_start + 1
        let mut closed = false
        while q < len {
          if before.code_unit_at(q).to_int() == 34 {
            if q + 1 < len && before.code_unit_at(q + 1).to_int() == 34 {
              q = q + 2
              continue
            }
            q = q + 1
            closed = true
            break
          }
          q = q + 1
        }
        if q == len || (!closed && q == len) {
          return Some((st, field, true))
        }
      } else {
        // Unquoted value: [^\s]*
        let mut ok = true
        for k = v_start; k < len; k = k + 1 {
          if is_js_ws_cu(before.code_unit_at(k).to_int()) {
            ok = false
            break
          }
        }
        if ok {
          return Some((st, field, true))
        }
      }
    }
  }

  // Try Pattern 2: /(?:^|[\t\p{Zs}])([^\s@＠:"]+)$/u
  if starts.length() > 0 {
    let st = starts[0]
    let mut ok = true
    for k = st; k < len; k = k + 1 {
      let cu = before.code_unit_at(k).to_int()
      if is_js_ws_cu(cu) || cu == 64 || cu == 0xFF20 || cu == 58 || cu == 34 {
        ok = false
        break
      }
    }
    if ok {
      return Some((st, before.unsafe_substring(start=st, end=len), false))
    }
  }
  None
}

///|
#export_name("alcMatchLaunchFieldCandidate")
pub fn alc_match_launch_field_candidate(
  body : String,
  cursor : Int,
) -> MbtActiveLaunchField? {
  if cursor < 0 {
    return None
  }
  let clamped = if cursor > body.length() { body.length() } else { cursor }
  let before = body.unsafe_substring(start=0, end=clamped)
  let (start, field, has_colon) = match alc_match_field_or_bare_before(before) {
    Some(res) => res
    None => return None
  }
  if has_colon &&
    !str_starts_with_at(field, "param.", 0) &&
    field != "param" &&
    field != "fast" &&
    !alc_is_non_param_field(field) {
    return None
  }
  let mut token_end = clamped
  let mut quoted = false
  let mut idx = start
  while idx < body.length() {
    let cu = body.code_unit_at(idx).to_int()
    if cu == 34 {
      if quoted &&
        idx + 1 < body.length() &&
        body.code_unit_at(idx + 1).to_int() == 34 {
        idx = idx + 2
        continue
      }
      quoted = !quoted
    }
    if !quoted && is_js_ws_cu(cu) {
      token_end = if clamped > idx { clamped } else { idx }
      break
    }
    token_end = idx + 1
    idx = idx + 1
  }
  Some({
    start,
    end: clamped,
    tokenEnd: token_end,
    query: before.unsafe_substring(start~, end=clamped),
  })
}

///|
#export_name("alcLaunchFieldPrefix")
pub fn alc_launch_field_prefix(word : String) -> Bool {
  if str_contains(word, ":") {
    return true
  }
  let typed = to_ascii_lower(word)
  if str_starts_with_at(typed, "param.", 0) ||
    str_starts_with_at("param", typed, 0) ||
    str_starts_with_at("fast", typed, 0) {
    return true
  }
  let fields : FixedArray[String] = [
    "repo", "pwd", "machine", "model", "effort", "harness", "launch", "goal",
    "reuse",
  ]
  for i = 0; i < fields.length(); i = i + 1 {
    if str_starts_with_at(fields[i], typed, 0) {
      return true
    }
  }
  false
}

///|
fn alc_matches_value_at_word_boundary(value : String, typed : String) -> Bool {
  if typed.length() == 0 {
    return false
  }
  if str_starts_with_at(value, typed, 0) {
    return true
  }
  for idx = 1; idx < value.length(); idx = idx + 1 {
    let prev_cu = value.code_unit_at(idx - 1).to_int()
    let cur_cu = value.code_unit_at(idx).to_int()
    if !alc_is_word_char_cu(prev_cu) &&
      alc_is_word_char_cu(cur_cu) &&
      str_starts_with_at(value, typed, idx) {
      return true
    }
  }
  false
}

///|
fn alc_strip_leading_at(name : String) -> String {
  if name.length() > 0 {
    let cu = name.code_unit_at(0).to_int()
    if cu == 64 || cu == 0xFF20 {
      return name.unsafe_substring(start=1, end=name.length())
    }
  }
  name
}

///|
fn alc_launch_value_matches(
  cand : MbtLaunchCandidateFilterInput,
  typed : String,
) -> Bool {
  let name = alc_strip_leading_at(cand.name)
  let sep = str_index_of(name, ":", 0)
  let val = to_ascii_lower(
    if sep >= 0 {
      name.unsafe_substring(start=sep + 1, end=name.length())
    } else {
      name
    },
  )
  alc_matches_value_at_word_boundary(val, typed)
}

///|
fn alc_launch_field_key_matches(
  cand : MbtLaunchCandidateFilterInput,
  typed : String,
) -> Bool {
  if cand.launchField.length() == 0 {
    return false
  }
  if cand.launchField != "parameters" {
    return str_starts_with_at(cand.launchField, typed, 0)
  }
  let colon = str_index_of(cand.name, ":", 0)
  let key = to_ascii_lower(
    if colon >= 0 {
      cand.name.unsafe_substring(start=0, end=colon)
    } else {
      cand.name
    },
  )
  let param_id = if str_starts_with_at(key, "param.", 0) {
    key.unsafe_substring(start=6, end=key.length())
  } else {
    key
  }
  str_starts_with_at(key, typed, 0) || str_starts_with_at(param_id, typed, 0)
}

///|
fn alc_unquote_query_value(raw : String) -> String {
  let mut s = raw
  if s.length() > 0 && s.code_unit_at(0).to_int() == 34 {
    s = s.unsafe_substring(start=1, end=s.length())
  }
  if s.length() > 0 && s.code_unit_at(s.length() - 1).to_int() == 34 {
    s = s.unsafe_substring(start=0, end=s.length() - 1)
  }
  let buf = StringBuilder()
  let mut i = 0
  while i < s.length() {
    if s.code_unit_at(i).to_int() == 34 &&
      i + 1 < s.length() &&
      s.code_unit_at(i + 1).to_int() == 34 {
      buf.write_char('"')
      i = i + 2
    } else {
      buf.write_string(s.unsafe_substring(start=i, end=i + 1))
      i = i + 1
    }
  }
  to_ascii_lower(buf.to_string())
}

///|
#export_name("alcFilterLaunchCandidateIndices")
pub fn alc_filter_launch_candidate_indices(
  candidates : FixedArray[MbtLaunchCandidateFilterInput],
  query : String,
) -> FixedArray[Int] {
  let sep = str_index_of(query, ":", 0)
  let out : Array[Int] = []
  if sep >= 0 {
    let field = query.unsafe_substring(start=0, end=sep)
    let raw_val = query.unsafe_substring(start=sep + 1, end=query.length())
    if str_starts_with_at(field, "param.", 0) || field == "fast" {
      let id = if field == "fast" {
        "fast"
      } else {
        field.unsafe_substring(start=6, end=field.length())
      }
      let value = alc_unquote_query_value(raw_val)
      for i = 0; i < candidates.length(); i = i + 1 {
        let pjson = candidates[i].paramValuesJson
        if pjson.length() == 0 {
          continue
        }
        match parse_json_safe(pjson) {
          Some(Json::Object(m)) =>
            match json_get_string(m, id) {
              Some(selected) if str_contains_ci(selected, value) => out.push(i)
              _ => ()
            }
          _ => ()
        }
      }
      return FixedArray::from_array(out)
    }
    if alc_is_auto_launch_field(field) {
      let value = alc_unquote_query_value(raw_val)
      for i = 0; i < candidates.length(); i = i + 1 {
        let c = candidates[i]
        if c.launchField == field &&
          c.hasTagValue &&
          str_contains_ci(c.tagValue + " " + c.name, value) {
          out.push(i)
        }
      }
      return FixedArray::from_array(out)
    }
  }
  let lower_q = to_ascii_lower(query)
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if str_contains_ci(c.name + " " + c.description, lower_q) {
      out.push(i)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("alcLaunchFieldCandidateIndices")
pub fn alc_launch_field_candidate_indices(
  candidates : FixedArray[MbtLaunchCandidateFilterInput],
  query : String,
) -> FixedArray[Int] {
  if query.length() == 0 || str_contains(query, ":") {
    return alc_filter_launch_candidate_indices(candidates, query)
  }
  let typed = to_ascii_lower(query)
  let is_prefix = alc_launch_field_prefix(query)
  let by_primary : Array[Int] = []
  let by_param : Array[Int] = []
  let by_value : Array[Int] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if is_prefix &&
      c.launchField.length() > 0 &&
      c.launchField != "parameters" &&
      str_starts_with_at(c.launchField, typed, 0) {
      by_primary.push(i)
    }
    if c.launchField == "parameters" && alc_launch_field_key_matches(c, typed) {
      by_param.push(i)
    }
    if c.id != "launch:auto" && alc_launch_value_matches(c, typed) {
      by_value.push(i)
    }
  }
  let seen : Map[Int, Bool] = Map([])
  let ordered : Array[Int] = []
  let groups : FixedArray[Array[Int]] = [by_primary, by_param, by_value]
  for g = 0; g < groups.length(); g = g + 1 {
    let grp = groups[g]
    for k = 0; k < grp.length(); k = k + 1 {
      let idx = grp[k]
      if seen.get(idx) != Some(true) {
        seen.set(idx, true)
        ordered.push(idx)
      }
    }
  }
  FixedArray::from_array(ordered)
}

///|
#export_name("alcInterleaveFieldIndices")
pub fn alc_interleave_field_indices(
  keys : FixedArray[String],
) -> FixedArray[Int] {
  let group_order : Array[String] = []
  let groups : Map[String, Array[Int]] = Map([])
  for i = 0; i < keys.length(); i = i + 1 {
    let key = keys[i]
    match groups.get(key) {
      Some(arr) => arr.push(i)
      None => {
        group_order.push(key)
        groups.set(key, [i])
      }
    }
  }
  let lists = group_order.map(fn(k) { groups.get(k).unwrap() })
  let result : Array[Int] = []
  let mut round = 0
  while result.length() < keys.length() {
    for i = 0; i < lists.length(); i = i + 1 {
      if round < lists[i].length() {
        result.push(lists[i][round])
      }
    }
    round = round + 1
  }
  FixedArray::from_array(result)
}

///|
#export_name("alcSummonStartIndices")
pub fn alc_summon_start_indices(
  candidates : FixedArray[MbtLaunchCandidateFilterInput],
) -> FixedArray[Int] {
  let out : Array[Int] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if c.id == "launch:auto" || c.hasHarnessTag {
      out.push(i)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("alcSummonConditionIndices")
pub fn alc_summon_condition_indices(
  candidates : FixedArray[MbtLaunchCandidateFilterInput],
  query : String,
) -> FixedArray[Int] {
  if query.length() == 0 {
    return []
  }
  let cond_indices : Array[Int] = []
  let cond_inputs : Array[MbtLaunchCandidateFilterInput] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if c.launchField.length() > 0 && c.launchField != "harness" {
      cond_indices.push(i)
      cond_inputs.push(c)
    }
  }
  if str_contains(query, ":") {
    let filtered = alc_filter_launch_candidate_indices(
      FixedArray::from_array(cond_inputs),
      query,
    )
    return FixedArray::makei(filtered.length(), fn(i) {
      cond_indices[filtered[i]]
    })
  }
  let typed = to_ascii_lower(query)
  let out : Array[Int] = []
  for i = 0; i < cond_inputs.length(); i = i + 1 {
    let c = cond_inputs[i]
    let sep = str_index_of(c.name, ":", 0)
    let val = to_ascii_lower(
      if sep >= 0 {
        c.name.unsafe_substring(start=sep + 1, end=c.name.length())
      } else {
        c.name
      },
    )
    if alc_launch_field_key_matches(c, typed) ||
      alc_matches_value_at_word_boundary(val, typed) {
      out.push(cond_indices[i])
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("alcCompleteLaunchFragment")
pub fn alc_complete_launch_fragment(
  body : String,
  active_start : Int,
  active_token_end : Int,
  has_summon : Bool,
  summon_start : Int,
  has_picked_harness : Bool,
  has_conditions : Bool,
  formatted_canonical : String,
) -> MbtLaunchCompletionEdit {
  let suffix = body.unsafe_substring(start=active_token_end, end=body.length())
  let has_hws = alc_has_leading_horizontal_space(suffix)
  let trailing = if has_hws { "" } else { " " }
  let cursor_bump = if has_hws { 1 } else { 0 }
  if has_picked_harness {
    let start = if has_summon { summon_start } else { active_start }
    let leading_space = if !has_summon &&
      start > 0 &&
      !alc_is_mention_open_before_cu(body.code_unit_at(start - 1).to_int()) {
      " "
    } else {
      ""
    }
    let inserted = leading_space + formatted_canonical + trailing
    return {
      value: body.unsafe_substring(start=0, end=start) + inserted + suffix,
      cursor: start + inserted.length() + cursor_bump,
    }
  }
  let prefix = body.unsafe_substring(start=0, end=active_start)
  let leading_space = if !has_summon &&
    active_start > 0 &&
    !alc_is_mention_open_before_cu(body.code_unit_at(active_start - 1).to_int()) {
    " "
  } else {
    ""
  }
  let fragment = if !has_conditions {
    formatted_canonical
  } else {
    let after_auto = if str_starts_with_at(formatted_canonical, "@auto ", 0) {
      formatted_canonical.unsafe_substring(
        start=6,
        end=formatted_canonical.length(),
      )
    } else {
      formatted_canonical
    }
    (if has_summon { "" } else { "@" }) + after_auto
  }
  let inserted = leading_space + fragment + trailing
  {
    value: prefix + inserted + suffix,
    cursor: prefix.length() + inserted.length() + cursor_bump,
  }
}

///|
#export_name("alcIsSummonAlreadyLanded")
pub fn alc_is_summon_already_landed(
  summon_start : Int,
  summon_end : Int,
  pending_summons : FixedArray[MbtPendingSummonSpan],
) -> Bool {
  for i = 0; i < pending_summons.length(); i = i + 1 {
    let cmd = pending_summons[i]
    if cmd.start <= summon_start && cmd.end >= summon_end {
      return false
    }
  }
  true
}
