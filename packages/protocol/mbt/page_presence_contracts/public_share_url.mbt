///|
pub(all) struct ParsedPublicShareSegment {
  public_id : String
  slug : String?
}

///|
pub(all) struct ShareCandidateSpan {
  raw : String
  start : Int
  end : Int
  is_relative : Bool
}

///|
fn is_base36_lower(c : Int) -> Bool {
  is_ascii_digit(c) || is_ascii_lower(c)
}

///|
fn is_valid_share_id_str(s : String) -> Bool {
  if s.length() != 12 {
    return false
  }
  for i = 0; i < 12; i = i + 1 {
    if !is_base36_lower(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
#export_name("isValidPublicShareIdJson")
pub fn is_valid_public_share_id_json(raw_json : String) -> Bool {
  match unwrap_sentinel_root(raw_json) {
    Some(String(s)) => is_valid_share_id_str(s)
    _ => false
  }
}

///|
fn is_uuid_lower_str(s : String) -> Bool {
  if s.length() != 36 {
    return false
  }
  for i = 0; i < 36; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if i == 8 || i == 13 || i == 18 || i == 23 {
      if c != 0x2D {
        return false
      }
    } else if !is_lower_hex(c) {
      return false
    }
  }
  true
}

///|
fn has_non_latin_script(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if (c >= 0x3000 && c <= 0x9FFF) ||
      (c >= 0xAC00 && c <= 0xD7AF) ||
      (c >= 0x0400 && c <= 0x04FF) ||
      (c >= 0x0600 && c <= 0x06FF) ||
      (c >= 0x0E00 && c <= 0x0E7F) {
      return true
    }
  }
  false
}

///|
#export_name("collapsePublicSlugFromNfkd")
pub fn collapse_public_slug_from_nfkd(nfkd : String) -> String {
  let buf = StringBuilder()
  let len = nfkd.length()
  let mut in_dash = false
  for i = 0; i < len; i = i + 1 {
    let c = nfkd.code_unit_at(i).to_int()
    if c >= 0x0300 && c <= 0x036F {
      continue
    }
    let lc = ascii_lower_char(c)
    if is_ascii_lower(lc) || is_ascii_digit(lc) {
      buf.write_char(Int::unsafe_to_char(lc))
      in_dash = false
    } else if !in_dash {
      buf.write_char('-')
      in_dash = true
    }
  }
  buf.to_string()
}

///|
#export_name("canDerivePublicSlugFromTitle")
pub fn can_derive_public_slug_from_title(title : String) -> Bool {
  let trimmed = trim_js(title)
  trimmed.length() > 0 && !has_non_latin_script(trimmed)
}

///|
#export_name("slugHasAsciiLetter")
pub fn slug_has_ascii_letter(slug : String) -> Bool {
  let len = slug.length()
  for i = 0; i < len; i = i + 1 {
    if is_ascii_lower(slug.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
#export_name("formatPublicShareSegment")
pub fn format_public_share_segment(
  public_id : String,
  normalized_slug : String?,
) -> String {
  let norm_id = to_ascii_lower(trim_js(public_id))
  match normalized_slug {
    Some(slug) =>
      if slug.length() == 0 {
        norm_id
      } else {
        let candidate = slug + "-" + norm_id
        if is_uuid_lower_str(candidate) { norm_id } else { candidate }
      }
    None => norm_id
  }
}

///|
#export_name("parsePublicShareSegment")
pub fn parse_public_share_segment(raw_segment : String) -> ParsedPublicShareSegment? {
  let normalized = to_ascii_lower(trim_js(raw_segment))
  if normalized.length() == 0 || is_uuid_lower_str(normalized) {
    return None
  }
  if is_valid_share_id_str(normalized) {
    return Some({ public_id: normalized, slug: None })
  }
  let mut last_dash = -1
  for i = normalized.length() - 1; i >= 0; i = i - 1 {
    if normalized.code_unit_at(i) == '-' {
      last_dash = i
      break
    }
  }
  if last_dash <= 0 {
    return None
  }
  let candidate_slug = slice_str(normalized, 0, last_dash)
  let candidate_id = slice_str(normalized, last_dash + 1, normalized.length())
  if !is_valid_share_id_str(candidate_id) {
    return None
  }
  Some({ public_id: candidate_id, slug: Some(candidate_slug) })
}

///|
fn is_url_stop_char(c : Int) -> Bool {
  is_js_ws(c) ||
  c == 0x3C ||
  c == 0x3E ||
  c == 0x28 ||
  c == 0x29 ||
  c == 0x5B ||
  c == 0x5D ||
  c == 0x22 ||
  c == 0x27 ||
  c == 0x60 ||
  c == 0x3002 ||
  c == 0xFF0C ||
  c == 0xFF1B ||
  c == 0xFF1A ||
  c == 0xFF01 ||
  c == 0xFF1F ||
  c == 0x3001 ||
  c == 0x300B ||
  c == 0x300D ||
  c == 0xFF09 ||
  c == 0x3011
}

///|
fn is_trailing_prose_punct(c : Int) -> Bool {
  c == 0x2C ||
  c == 0x2E ||
  c == 0x3B ||
  c == 0x3A ||
  c == 0x21 ||
  c == 0x3F ||
  c == 0x3002 ||
  c == 0xFF0C ||
  c == 0xFF1B ||
  c == 0xFF1A ||
  c == 0xFF01 ||
  c == 0xFF1F ||
  c == 0x3001 ||
  c == 0x300B ||
  c == 0x300D ||
  c == 0xFF09 ||
  c == 0x3011
}

///|
fn trim_trailing_prose(s : String) -> String {
  let mut end = s.length()
  while end > 0 && is_trailing_prose_punct(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  slice_str(s, 0, end)
}

///|
fn is_rel_lead_char(c : Int) -> Bool {
  is_js_ws(c) || c == 0x28 || c == 0x5B || c == 0x3C || c == 0x22 || c == 0x27 || c == 0x60
}

///|
#export_name("scanShareShortLinkCandidates")
pub fn scan_share_short_link_candidates(
  text : String,
  kind : String,
) -> FixedArray[ShareCandidateSpan] {
  let len = text.length()
  if len == 0 {
    return []
  }
  let target_prefix = if kind == "channel" { 0x66 } else { 0x70 }
  let out : Array[ShareCandidateSpan] = []

  // Pass 1: absolute http(s)://... candidates
  let mut i = 0
  while i < len {
    if starts_with_at(text, i, "http://") || starts_with_at(text, i, "https://") {
      let scheme_end = if text.code_unit_at(i + 4) == 's' { i + 8 } else { i + 7 }
      let mut end = scheme_end
      while end < len && !is_url_stop_char(text.code_unit_at(end).to_int()) {
        end = end + 1
      }
      if end > scheme_end {
        let trimmed = trim_trailing_prose(slice_str(text, i, end))
        if trimmed.length() > 0 {
          out.push({ raw: trimmed, start: i, end: i + trimmed.length(), is_relative: false })
        }
        i = end
        continue
      }
    }
    i = i + 1
  }

  // Pass 2: relative /p/<seg> or /f/<seg> candidates
  let mut j = 0
  while j < len {
    let at_lead = j == 0 || is_rel_lead_char(text.code_unit_at(j - 1).to_int())
    if at_lead &&
      j + 3 < len &&
      text.code_unit_at(j) == '/' &&
      text.code_unit_at(j + 1).to_int() == target_prefix &&
      text.code_unit_at(j + 2) == '/' {
      let mut k = j + 3
      while k < len {
        let ck = text.code_unit_at(k).to_int()
        if is_url_stop_char(ck) || ck == 0x23 || ck == 0x3F {
          break
        }
        k = k + 1
      }
      if k > j + 3 {
        if k < len && text.code_unit_at(k) == '?' {
          k = k + 1
          while k < len {
            let ck = text.code_unit_at(k).to_int()
            if is_url_stop_char(ck) || ck == 0x23 {
              break
            }
            k = k + 1
          }
        }
        if k < len && text.code_unit_at(k) == '#' {
          k = k + 1
          while k < len && !is_url_stop_char(text.code_unit_at(k).to_int()) {
            k = k + 1
          }
        }
        let trimmed = trim_trailing_prose(slice_str(text, j, k))
        if trimmed.length() > 0 {
          out.push({ raw: trimmed, start: j, end: j + trimmed.length(), is_relative: true })
        }
        j = k
        continue
      }
    }
    j = j + 1
  }

  // Insertion sort by start offset (matches JS `.sort((a, b) => a.start - b.start)`)
  for a = 1; a < out.length(); a = a + 1 {
    let key = out[a]
    let mut b = a - 1
    while b >= 0 && out[b].start > key.start {
      out[b + 1] = out[b]
      b = b - 1
    }
    out[b + 1] = key
  }
  FixedArray::from_array(out)
}
