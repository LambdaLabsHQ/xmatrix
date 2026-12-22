///| Pure page focus normalization, needle extraction, and scroll planning.

///|
fn focus_is_ascii_word(cu : Int) -> Bool {
  (cu >= 48 && cu <= 57) ||
  (cu >= 65 && cu <= 90) ||
  (cu >= 97 && cu <= 122) ||
  cu == 95
}

///|
fn focus_is_hex_or_dash(cu : Int) -> Bool {
  (cu >= 48 && cu <= 57) ||
  (cu >= 65 && cu <= 70) ||
  (cu >= 97 && cu <= 102) ||
  cu == 45
}

///|
fn focus_is_request_ident(cu : Int) -> Bool {
  focus_is_ascii_word(cu) || cu == 45
}

///|
fn focus_is_token_stop(cu : Int) -> Bool {
  pem_is_space_cu(cu) ||
  cu == 46 ||
  cu == 44 ||
  cu == 59 ||
  cu == 58 ||
  cu == 33 ||
  cu == 63 ||
  cu == 41 ||
  cu == 93
}

///|
fn focus_lower_cu(cu : Int) -> Int {
  if cu >= 65 && cu <= 90 {
    cu + 32
  } else {
    cu
  }
}

///|
fn focus_matches_ci_at(text : String, at : Int, prefix : String) -> Bool {
  let plen = prefix.length()
  if at + plen > text.length() {
    return false
  }
  for i = 0; i < plen; i = i + 1 {
    if focus_lower_cu(text.code_unit_at(at + i).to_int()) !=
      focus_lower_cu(prefix.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn focus_match_token_at(s : String, at : Int) -> Int {
  let n = s.length()
  if at > 0 && focus_is_ascii_word(s.code_unit_at(at - 1).to_int()) {
    return -1
  }
  let mut p = -1
  if focus_matches_ci_at(s, at, "channel:") {
    p = at + 8
  } else if focus_matches_ci_at(s, at, "page:") {
    p = at + 5
  }
  if p >= 0 {
    let start_hex = p
    while p < n && focus_is_hex_or_dash(s.code_unit_at(p).to_int()) {
      p += 1
    }
    if p - start_hex < 8 {
      return -1
    }
    if p < n && s.code_unit_at(p).to_int() == 35 {
      let hash_start = p + 1
      let mut q = hash_start
      while q < n && !focus_is_token_stop(s.code_unit_at(q).to_int()) {
        q += 1
      }
      if q > hash_start {
        p = q
      }
    }
    return p
  }
  if focus_matches_ci_at(s, at, "request:") {
    let start_ident = at + 8
    let mut q = start_ident
    while q < n && focus_is_request_ident(s.code_unit_at(q).to_int()) {
      q += 1
    }
    if q - start_ident >= 1 {
      return q
    }
  }
  -1
}

///|
fn focus_strip_list_prefix(s : String) -> String {
  let n = s.length()
  let mut i = 0
  while i < n && pem_is_space_cu(s.code_unit_at(i).to_int()) {
    i += 1
  }
  if i >= n {
    return s
  }
  let cu = s.code_unit_at(i).to_int()
  if cu == 45 || cu == 42 || cu == 43 {
    let mut j = i + 1
    if j < n && pem_is_space_cu(s.code_unit_at(j).to_int()) {
      while j < n && pem_is_space_cu(s.code_unit_at(j).to_int()) {
        j += 1
      }
      return s.unsafe_substring(start=j, end=n)
    }
    return s
  }
  if cu >= 48 && cu <= 57 {
    let mut j = i
    while j < n &&
      s.code_unit_at(j).to_int() >= 48 &&
      s.code_unit_at(j).to_int() <= 57 {
      j += 1
    }
    if j < n {
      let sep = s.code_unit_at(j).to_int()
      if sep == 46 || sep == 41 {
        j += 1
        if j < n && pem_is_space_cu(s.code_unit_at(j).to_int()) {
          while j < n && pem_is_space_cu(s.code_unit_at(j).to_int()) {
            j += 1
          }
          return s.unsafe_substring(start=j, end=n)
        }
      }
    }
  }
  s
}

///|
fn focus_strip_task_prefix(s : String) -> String {
  let n = s.length()
  if n >= 4 &&
    s.code_unit_at(0).to_int() == 91 &&
    s.code_unit_at(2).to_int() == 93 {
    let mark = s.code_unit_at(1).to_int()
    if (mark == 32 || mark == 120 || mark == 88) &&
      pem_is_space_cu(s.code_unit_at(3).to_int()) {
      let mut j = 3
      while j < n && pem_is_space_cu(s.code_unit_at(j).to_int()) {
        j += 1
      }
      return s.unsafe_substring(start=j, end=n)
    }
  }
  s
}

///|
pub fn normalize_page_focus_text(text : String) -> String {
  let n = text.length()
  let mut i = 0
  while i < n && pem_is_space_cu(text.code_unit_at(i).to_int()) {
    i += 1
  }
  let mut q = i
  let mut had_quote = false
  while q < n && text.code_unit_at(q).to_int() == 62 {
    had_quote = true
    q += 1
    while q < n && pem_is_space_cu(text.code_unit_at(q).to_int()) {
      q += 1
    }
  }
  let after_quote = if had_quote {
    text.unsafe_substring(start=q, end=n)
  } else {
    text
  }
  let after_list = focus_strip_list_prefix(after_quote)
  let after_task = focus_strip_task_prefix(after_list)
  @memory_selection.msm_normalize_memory_match_text(after_task)
}

///|
fn push_unique_text(out : Array[String], value : String) -> Unit {
  for i = 0; i < out.length(); i = i + 1 {
    if out[i] == value {
      return
    }
  }
  out.push(value)
}

///|
pub fn build_page_focus_needles(focusTexts : FixedArray[String]) -> FixedArray[String] {
  if focusTexts.length() == 0 {
    return FixedArray::from_array([])
  }
  let raw : Array[String] = []
  for t = 0; t < focusTexts.length(); t = t + 1 {
    let snippet = focusTexts[t]
    let full = normalize_page_focus_text(snippet)
    if full.length() >= 3 {
      raw.push(full)
    }
    let parts : Array[String] = []
    let mut cursor = 0
    let mut i = 0
    let mut found_token = false
    while i < snippet.length() {
      let end = focus_match_token_at(snippet, i)
      if end > i {
        found_token = true
        parts.push(snippet.unsafe_substring(start=cursor, end=i))
        cursor = end
        i = end
      } else {
        i += 1
      }
    }
    if found_token {
      parts.push(snippet.unsafe_substring(start=cursor, end=snippet.length()))
      let mut best = ""
      let mut best_len = 0
      for p = 0; p < parts.length(); p = p + 1 {
        let norm = normalize_page_focus_text(parts[p])
        if norm.length() >= 4 && norm.length() > best_len {
          best = norm
          best_len = norm.length()
        }
      }
      if best_len >= 4 {
        raw.push(best)
      }
    }
  }
  let result : Array[String] = []
  if raw.length() > 0 {
    for i = 0; i < raw.length(); i = i + 1 {
      push_unique_text(result, raw[i])
    }
  } else {
    for t = 0; t < focusTexts.length(); t = t + 1 {
      let full = normalize_page_focus_text(focusTexts[t])
      if full.length() > 0 {
        push_unique_text(result, full)
      }
    }
  }
  FixedArray::from_array(result)
}

///|
pub fn matches_focus_needles(
  haystack : String,
  needles : FixedArray[String],
) -> Bool {
  if haystack.length() == 0 {
    return false
  }
  for i = 0; i < needles.length(); i = i + 1 {
    let needle = needles[i]
    if pem_contains(haystack, needle) ||
      (haystack.length() >= 12 && pem_contains(needle, haystack)) {
      return true
    }
  }
  false
}

///|
pub(all) struct FocusScrollPlan {
  shouldScroll : Bool
  nextScrollTop : Double
}

///|
pub fn plan_page_focus_scroll(
  alignStart : Bool,
  kindIsHeading : Bool,
  containerTop : Double,
  containerHeight : Double,
  elementTop : Double,
  elementHeight : Double,
  scrollTop : Double,
  scrollHeight : Double,
  clientHeight : Double,
) -> FocusScrollPlan {
  let desired_top = if alignStart {
    containerTop + 16.0
  } else if kindIsHeading {
    containerTop +
    pem_min_double(88.0, pem_max_double(20.0, containerHeight * 0.18))
  } else {
    containerTop +
    pem_min_double(
      containerHeight * 0.3,
      pem_max_double(24.0, (containerHeight - elementHeight) / 2.0),
    )
  }
  let max_scroll = pem_max_double(0.0, scrollHeight - clientHeight)
  let next_scroll_top = pem_max_double(
    0.0,
    pem_min_double(max_scroll, scrollTop + (elementTop - desired_top)),
  )
  let should_scroll = pem_abs_double(next_scroll_top - scrollTop) >= 0.5
  { shouldScroll: should_scroll, nextScrollTop: next_scroll_top }
}
