///| Pure Human handle, display name, and fallback identity rules.

///|
const HUMAN_HANDLE_MIN_LENGTH : Int = 3

///|
const HUMAN_HANDLE_MAX_LENGTH : Int = 32

///|
const HUMAN_DISPLAY_NAME_MAX_LENGTH : Int = 200

///|
pub fn canonical_human_handle(handle : String) -> String {
  pm_lower_ascii(pm_trim(handle))
}

///|
pub fn is_reserved_human_handle(handle : String) -> Bool {
  let canonical = canonical_human_handle(handle)
  canonical == "auto" ||
  canonical == "admin" ||
  canonical == "support" ||
  canonical == "system" ||
  canonical == "xmatrix"
}

///|
fn pm_has_control_character(value : String) -> Bool {
  for i = 0; i < value.length(); i = i + 1 {
    let cu = value.code_unit_at(i).to_int()
    if cu < 0x20 || cu == 0x7F {
      return true
    }
  }
  false
}

///|
pub fn human_handle_refusal(value : String?) -> String? {
  let raw = match value {
    Some(v) => v
    None => return Some("handle_required")
  }
  let handle = canonical_human_handle(raw)
  if handle.length() == 0 {
    return Some("handle_required")
  }
  for i = 0; i < handle.length(); i = i + 1 {
    let cu = handle.code_unit_at(i).to_int()
    if !(pm_is_ascii_alnum_lower(cu) || cu == 45) {
      return Some("handle_charset")
    }
  }
  let first = handle.code_unit_at(0).to_int()
  let last = handle.code_unit_at(handle.length() - 1).to_int()
  if !pm_is_ascii_alnum_lower(first) || !pm_is_ascii_alnum_lower(last) {
    return Some("handle_boundary")
  }
  for i = 0; i + 1 < handle.length(); i = i + 1 {
    if handle.code_unit_at(i).to_int() == 45 &&
      handle.code_unit_at(i + 1).to_int() == 45 {
      return Some("handle_boundary")
    }
  }
  if handle.length() < HUMAN_HANDLE_MIN_LENGTH {
    return Some("handle_too_short")
  }
  if handle.length() > HUMAN_HANDLE_MAX_LENGTH {
    return Some("handle_too_long")
  }
  if is_reserved_human_handle(handle) {
    return Some("handle_reserved")
  }
  None
}

///|
pub fn human_display_name_refusal(value : String?) -> String? {
  let raw = match value {
    Some(v) => v
    None => return Some("display_name_required")
  }
  let display_name = pm_trim(raw)
  if display_name.length() == 0 {
    return Some("display_name_required")
  }
  if display_name.length() > HUMAN_DISPLAY_NAME_MAX_LENGTH {
    return Some("display_name_too_long")
  }
  if pm_has_control_character(display_name) {
    return Some("display_name_control_characters")
  }
  None
}

///|
pub fn is_unusable_human_identity_source(display_name : String?) -> Bool {
  let raw = match display_name {
    Some(v) => v
    None => return true
  }
  let source = pm_trim(raw)
  if source.length() == 0 {
    return true
  }
  if pm_contains_char(source, 64) {
    return true
  }
  let mut digits = 0
  let mut all_digits = true
  for i = 0; i < source.length(); i = i + 1 {
    let cu = source.code_unit_at(i).to_int()
    if pm_is_space_cu(cu) || cu == 46 || cu == 95 || cu == 45 {
      continue
    }
    if pm_is_digit(cu) {
      digits += 1
    } else {
      all_digits = false
      break
    }
  }
  all_digits && digits > 0
}

///|
pub fn suggest_human_handle(display_name : String?) -> String? {
  let raw = match display_name {
    Some(v) => v
    None => return None
  }
  let source = pm_trim(raw)
  if is_unusable_human_identity_source(Some(source)) {
    return None
  }
  let lowered = pm_lower_ascii(source)
  let slug_out = StringBuilder()
  let mut last_dash = false
  for i = 0; i < lowered.length(); i = i + 1 {
    let cu = lowered.code_unit_at(i).to_int()
    if pm_is_ascii_alnum_lower(cu) {
      slug_out.write_char(Int::unsafe_to_char(cu))
      last_dash = false
    } else if !last_dash {
      slug_out.write_char('-')
      last_dash = true
    }
  }
  let slug = slug_out.to_string()
  let mut start = 0
  while start < slug.length() && slug.code_unit_at(start).to_int() == 45 {
    start += 1
  }
  let mut end = slug.length()
  while end > start && slug.code_unit_at(end - 1).to_int() == 45 {
    end -= 1
  }
  let trimmed = slug.unsafe_substring(start=start, end=end)
  let cut = if trimmed.length() > HUMAN_HANDLE_MAX_LENGTH {
    trimmed.unsafe_substring(start=0, end=HUMAN_HANDLE_MAX_LENGTH)
  } else {
    trimmed
  }
  let mut candidate_end = cut.length()
  while candidate_end > 0 && cut.code_unit_at(candidate_end - 1).to_int() == 45 {
    candidate_end -= 1
  }
  let candidate = cut.unsafe_substring(start=0, end=candidate_end)
  let mut has_letter = false
  for i = 0; i < candidate.length(); i = i + 1 {
    if pm_is_letter_lower(candidate.code_unit_at(i).to_int()) {
      has_letter = true
      break
    }
  }
  if !has_letter {
    return None
  }
  match human_handle_refusal(Some(candidate)) {
    None => Some(candidate)
    _ => None
  }
}

///|
pub(all) struct NeutralHumanIdentity {
  displayName : String
  handle : String
}

///|
fn pm_normalize_short_code(value : String) -> String {
  let lowered = pm_lower_ascii(pm_trim(value))
  let out = StringBuilder()
  for i = 0; i < lowered.length(); i = i + 1 {
    let cu = lowered.code_unit_at(i).to_int()
    if pm_is_ascii_alnum_lower(cu) {
      out.write_char(Int::unsafe_to_char(cu))
    }
  }
  out.to_string()
}

///|
pub fn neutral_human_identity(short_code : String) -> NeutralHumanIdentity? {
  let code = pm_normalize_short_code(short_code)
  if code.length() < HUMAN_HANDLE_MIN_LENGTH {
    return None
  }
  let handle_raw = "user-" + code
  let handle = if handle_raw.length() > HUMAN_HANDLE_MAX_LENGTH {
    handle_raw.unsafe_substring(start=0, end=HUMAN_HANDLE_MAX_LENGTH)
  } else {
    handle_raw
  }
  Some({ displayName: "User " + code, handle })
}

///|
pub fn human_handle_short_code(user_id : String) -> String? {
  let code = pm_normalize_short_code(user_id)
  if code.length() < HUMAN_HANDLE_MIN_LENGTH {
    return None
  }
  let start = if code.length() > 6 { code.length() - 6 } else { 0 }
  Some(code.unsafe_substring(start=start, end=code.length()))
}

///|
pub fn is_placeholder_human_name(
  display_name : String?,
  user_id : String,
) -> Bool {
  if is_unusable_human_identity_source(display_name) {
    return true
  }
  match human_handle_short_code(user_id) {
    Some(short_code) =>
      match neutral_human_identity(short_code) {
        Some(identity) => pm_trim(display_name.unwrap_or("")) == identity.displayName
        None => false
      }
    None => false
  }
}

///|
pub fn human_handle_mint_candidates(
  display_name : String?,
  user_id : String,
) -> FixedArray[String] {
  let short_code = match human_handle_short_code(user_id) {
    Some(code) => code
    None => return FixedArray::from_array([])
  }
  let out : Array[String] = []
  let push_unique = fn(value : String) {
    let mut exists = false
    for i = 0; i < out.length(); i = i + 1 {
      if out[i] == value {
        exists = true
        break
      }
    }
    if !exists && human_handle_refusal(Some(value)) is None {
      out.push(value)
    }
  }
  match suggest_human_handle(display_name) {
    Some(suggestion) => {
      push_unique(suggestion)
      let suffix = "-" + short_code
      let prefix_len = HUMAN_HANDLE_MAX_LENGTH - suffix.length()
      let prefix = if suggestion.length() > prefix_len {
        suggestion.unsafe_substring(start=0, end=prefix_len)
      } else {
        suggestion
      }
      push_unique(prefix + suffix)
    }
    None => ()
  }
  match neutral_human_identity(short_code) {
    Some(identity) => push_unique(identity.handle)
    None => ()
  }
  FixedArray::from_array(out)
}
