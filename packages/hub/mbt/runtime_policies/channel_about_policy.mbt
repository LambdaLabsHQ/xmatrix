///|
pub(all) struct MbtTextTaskModelOption {
  model : String
  names : FixedArray[String]
  description : String?
  efforts : FixedArray[String]
  isDefault : Bool
  allowed : Bool
}

///|
pub(all) struct MbtTextTaskHarnessParam {
  id : String
  category : String?
  options : FixedArray[String]
}

///|
pub(all) struct MbtLightweightTextTaskSelection {
  model : String?
  effort : String?
}

///|
const SUBSTANTIVE_EDIT_MIN_DELTA_MBT : Int = 20

///|
fn string_to_codepoints(s : String) -> Array[Int] {
  let out : Array[Int] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if c >= 0xD800 && c <= 0xDBFF && i + 1 < len {
      let lo = cu_at(s, i + 1)
      if lo >= 0xDC00 && lo <= 0xDFFF {
        out.push(0x10000 + ((c - 0xD800) << 10) + (lo - 0xDC00))
        i = i + 2
        continue
      }
    }
    out.push(c)
    i = i + 1
  }
  out
}

///|
#export_name("isSubstantiveChannelEdit")
pub fn is_substantive_channel_edit(
  previousBody : String,
  nextBody : String,
  hasSequence : Bool,
  sequence : Int,
) -> Bool {
  let prev = collapse_ws_trim(previousBody)
  let next = collapse_ws_trim(nextBody)
  if next.length() == 0 || prev == next {
    return false
  }
  if hasSequence && sequence == 1 {
    return true
  }
  let prev_chars = string_to_codepoints(prev)
  let next_chars = string_to_codepoints(next)
  let plen = prev_chars.length()
  let nlen = next_chars.length()
  let diff = if nlen >= plen { nlen - plen } else { plen - nlen }
  if diff >= SUBSTANTIVE_EDIT_MIN_DELTA_MBT {
    return true
  }
  let min_len = if plen < nlen { plen } else { nlen }
  let mut prefix = 0
  while prefix < min_len && prev_chars[prefix] == next_chars[prefix] {
    prefix = prefix + 1
  }
  let mut suffix = 0
  while suffix < min_len - prefix &&
        prev_chars[plen - 1 - suffix] == next_chars[nlen - 1 - suffix] {
    suffix = suffix + 1
  }
  let max_len = if plen > nlen { plen } else { nlen }
  let changed_span = max_len - prefix - suffix
  changed_span >= SUBSTANTIVE_EDIT_MIN_DELTA_MBT
}

///|
fn safe_option_mbt(value : String?, max_length : Int) -> String? {
  match value {
    None => None
    Some(raw) => {
      let trimmed = trim_js(raw)
      let len = trimmed.length()
      if len == 0 || len > max_length {
        return None
      }
      if !is_ascii_alnum(cu_at(trimmed, 0)) {
        return None
      }
      for i = 1; i < len; i = i + 1 {
        let c = cu_at(trimmed, i)
        if !is_ascii_alnum(c) &&
           c != 0x2E &&
           c != 0x5F &&
           c != 0x3A &&
           c != 0x40 &&
           c != 0x2F &&
           c != 0x2D {
          return None
        }
      }
      Some(trimmed)
    }
  }
}

///|
fn contains_word_token(lower_text : String, token : String, allow_leading_dash : Bool) -> Bool {
  let len = lower_text.length()
  let tlen = token.length()
  let mut pos = 0
  while pos <= len - tlen {
    let idx = str_index_of_from(lower_text, token, pos)
    if idx < 0 {
      return false
    }
    let after_idx = idx + tlen
    let after_ok = after_idx == len || !is_ascii_word(cu_at(lower_text, after_idx))
    let before_word_ok = idx == 0 || !is_ascii_word(cu_at(lower_text, idx - 1))
    let before_dash_ok = allow_leading_dash && idx > 0 && cu_at(lower_text, idx - 1) == 0x2D
    if after_ok && (before_word_ok || before_dash_ok) {
      return true
    }
    pos = idx + 1
  }
  false
}

///|
fn has_lightweight_name_token(names_joined : String) -> Bool {
  let lower = ascii_to_lower(names_joined)
  contains_word_token(lower, "haiku", true) ||
  contains_word_token(lower, "mini", true) ||
  contains_word_token(lower, "nano", true) ||
  contains_word_token(lower, "flash", true) ||
  contains_word_token(lower, "lite", true) ||
  contains_word_token(lower, "spark", true)
}

///|
fn has_lightweight_desc_hint(desc : String) -> Bool {
  let lower = ascii_to_lower(desc)
  contains_word_token(lower, "fast", false) ||
  contains_word_token(lower, "lightweight", false) ||
  contains_word_token(lower, "quick", false) ||
  contains_word_token(lower, "compact", false) ||
  contains_word_token(lower, "fastest", false)
}

///|
fn has_heavy_desc_hint(desc : String) -> Bool {
  let lower = ascii_to_lower(desc)
  contains_word_token(lower, "most capable", false) ||
  contains_word_token(lower, "flagship", false) ||
  contains_word_token(lower, "deepest", false) ||
  contains_word_token(lower, "heavy", false) ||
  contains_word_token(lower, "frontier", false)
}

///|
fn lightweight_model_score(opt : MbtTextTaskModelOption) -> Int {
  let parts : Array[String] = [opt.model]
  for i = 0; i < opt.names.length(); i = i + 1 {
    parts.push(opt.names[i])
  }
  if has_lightweight_name_token(join_strs(parts, " ")) {
    return 2
  }
  let desc = match opt.description {
    Some(d) => d
    None => ""
  }
  if has_lightweight_desc_hint(desc) && !has_heavy_desc_hint(desc) {
    return 1
  }
  0
}

///|
fn pick_lowest_observed_effort(options : FixedArray[String]) -> String? {
  let prefs : FixedArray[String] = ["minimal", "none", "low"]
  for p = 0; p < prefs.length(); p = p + 1 {
    let preferred = prefs[p]
    for i = 0; i < options.length(); i = i + 1 {
      if ascii_to_lower(trim_js(options[i])) == preferred {
        match safe_option_mbt(Some(options[i]), 40) {
          Some(safe) => return Some(safe)
          None => ()
        }
      }
    }
  }
  None
}

///|
#export_name("selectLightweightTextTaskOptions")
pub fn select_lightweight_text_task_options(
  catalog : FixedArray[MbtTextTaskModelOption],
  parameters : FixedArray[MbtTextTaskHarnessParam],
  parameterModel : String?,
) -> MbtLightweightTextTaskSelection {
  let mut chosen_idx = -1
  let mut best_score = 0
  for i = 0; i < catalog.length(); i = i + 1 {
    let opt = catalog[i]
    if !opt.allowed {
      continue
    }
    let score = lightweight_model_score(opt)
    if score > best_score {
      match safe_option_mbt(Some(opt.model), 120) {
        Some(_) => {
          best_score = score
          chosen_idx = i
        }
        None => ()
      }
    }
  }
  let model = if chosen_idx >= 0 {
    safe_option_mbt(Some(catalog[chosen_idx].model), 120)
  } else {
    None
  }
  let mut effort_idx = chosen_idx
  if effort_idx < 0 {
    match parameterModel {
      Some(pm) =>
        if pm.length() > 0 {
          for i = 0; i < catalog.length(); i = i + 1 {
            if catalog[i].model == pm {
              effort_idx = i
              break
            }
          }
        }
      None => ()
    }
  }
  if effort_idx < 0 {
    for i = 0; i < catalog.length(); i = i + 1 {
      if catalog[i].isDefault {
        effort_idx = i
        break
      }
    }
  }
  let mut effort : String? = None
  if effort_idx >= 0 && catalog[effort_idx].efforts.length() > 0 {
    effort = pick_lowest_observed_effort(catalog[effort_idx].efforts)
  } else {
    for i = 0; i < parameters.length(); i = i + 1 {
      let param = parameters[i]
      let is_effort_id = ascii_to_lower(param.id) == "effort"
      let is_thought = match param.category {
        Some(c) => c == "thought_level"
        None => false
      }
      if is_effort_id || is_thought {
        effort = pick_lowest_observed_effort(param.options)
        break
      }
    }
  }
  { model, effort }
}
