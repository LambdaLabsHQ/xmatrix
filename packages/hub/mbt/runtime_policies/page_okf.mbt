///|
pub(all) struct MbtOkfPageConcept {
  pageId : String
  title : String
  revision : Int
  body : String
  actor : String
  createdAt : String
  resource : String
}

///|
pub(all) struct MbtOkfFrontmatterSplit {
  frontmatter : String?
  body : String
}

///|
pub(all) struct MbtOkfIndexEntry {
  name : String
  title : String
  description : String?
  directory : Bool
}

///|
const OKF_VERSION_MBT : String = "0.2"

///|
const OKF_PAGE_TYPE_MBT : String = "xMatrix Page"

///|
#export_name("okfIsReservedFile")
pub fn okf_is_reserved_file(path : String) -> Bool {
  let slash = str_last_index_of_char(path, 0x2F)
  let base = if slash < 0 { path } else { slice_str(path, slash + 1, path.length()) }
  base == "index.md" || base == "log.md"
}

///|
fn is_unicode_letter_or_number_cp(cp : Int) -> Bool {
  if cp < 0x80 {
    return is_ascii_alnum(cp)
  }
  if (cp >= 0x00C0 && cp <= 0x02FF && cp != 0x00D7 && cp != 0x00F7) ||
     (cp >= 0x0370 && cp <= 0x1FFF && cp != 0x037E) ||
     (cp >= 0x3040 && cp <= 0x9FFF) ||
     (cp >= 0xAC00 && cp <= 0xD7AF) ||
     (cp >= 0xF900 && cp <= 0xFAFF) ||
     (cp >= 0xFF10 && cp <= 0xFF19) ||
     (cp >= 0xFF21 && cp <= 0xFF3A) ||
     (cp >= 0xFF41 && cp <= 0xFF5A) ||
     (cp >= 0x20000 && cp <= 0x2FA1F) {
    return true
  }
  false
}

///|
fn next_cp_at(s : String, i : Int) -> (Int, Int) {
  let c = cu_at(s, i)
  if c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length() {
    let lo = cu_at(s, i + 1)
    if lo >= 0xDC00 && lo <= 0xDFFF {
      return (0x10000 + ((c - 0xD800) << 10) + (lo - 0xDC00), 2)
    }
  }
  (c, 1)
}

///|
#export_name("okfAgentNameSlugRaw")
pub fn okf_agent_name_slug_raw(normalizedLabel : String) -> String {
  let len = normalizedLabel.length()
  let buf = StringBuilder()
  let mut i = 0
  let mut in_dash = false
  while i < len {
    let (cp, step) = next_cp_at(normalizedLabel, i)
    let keep = is_unicode_letter_or_number_cp(cp) ||
      cp == 0x2E ||
      cp == 0x5F ||
      cp == 0x2D
    if keep {
      in_dash = false
      buf.write_string(slice_str(normalizedLabel, i, i + step))
    } else if !in_dash {
      in_dash = true
      buf.write_char('-')
    }
    i = i + step
  }
  buf.to_string()
}

///|
#export_name("okfFormatActor")
pub fn okf_format_actor(
  kind : String,
  id : String,
  trimmedAgentName : String,
) -> String {
  if kind == "user" {
    return "human:" + id
  }
  let name = if trimmedAgentName.length() > 0 {
    trimmedAgentName
  } else {
    "agent"
  }
  name + "/xmatrix"
}

///|
fn strip_list_marker(line : String) -> String {
  let len = line.length()
  if len == 0 {
    return line
  }
  let c0 = cu_at(line, 0)
  let mut pos = 0
  if c0 == 0x2D || c0 == 0x2A || c0 == 0x2B {
    pos = 1
  } else if is_ascii_digit(c0) {
    let mut j = 0
    while j < len && is_ascii_digit(cu_at(line, j)) {
      j = j + 1
    }
    if j < len && cu_at(line, j) == 0x2E {
      pos = j + 1
    } else {
      return line
    }
  } else {
    return line
  }
  if pos >= len || !is_js_ws(cu_at(line, pos)) {
    return line
  }
  while pos < len && is_js_ws(cu_at(line, pos)) {
    pos = pos + 1
  }
  // Optional checkbox `\[[ xX]\]\s+`
  if pos + 3 < len &&
     cu_at(line, pos) == 0x5B &&
     cu_at(line, pos + 2) == 0x5D {
    let mid = cu_at(line, pos + 1)
    if (mid == 0x20 || mid == 0x78 || mid == 0x58) &&
       is_js_ws(cu_at(line, pos + 3)) {
      pos = pos + 3
      while pos < len && is_js_ws(cu_at(line, pos)) {
        pos = pos + 1
      }
    }
  }
  slice_str(line, pos, len)
}

///|
#export_name("okfPageDescription")
pub fn okf_page_description(body : String) -> String? {
  let lines = split_char(body, 0x0A)
  let mut fenced = false
  for i = 0; i < lines.length(); i = i + 1 {
    let line = trim_js(lines[i])
    if str_starts_with(line, "```") || str_starts_with(line, "~~~") {
      fenced = !fenced
      continue
    }
    if fenced || line.length() == 0 {
      continue
    }
    let c0 = cu_at(line, 0)
    if c0 == 0x23 ||
       c0 == 0x7C ||
       c0 == 0x3E ||
       c0 == 0x3C ||
       str_starts_with(line, "---") ||
       str_starts_with(line, "![") {
      continue
    }
    let text = collapse_ws_trim(strip_list_marker(line))
    if text.length() == 0 {
      continue
    }
    if text.length() <= 200 {
      return Some(text)
    }
    let cut = slice_str(text, 0, 200)
    let last_sp = str_last_index_of_char(cut, 0x20)
    let end = if last_sp > 120 { last_sp } else { 120 }
    return Some(slice_str(cut, 0, end) + "…")
  }
  None
}

///|
fn scan_page_id(s : String, start : Int) -> Int {
  let len = s.length()
  if start >= len || !is_ascii_alnum(cu_at(s, start)) {
    return -1
  }
  let mut end = start + 1
  let limit = if start + 80 < len { start + 80 } else { len }
  while end < limit {
    let c = cu_at(s, end)
    if is_ascii_alnum(c) || c == 0x5F || c == 0x2D {
      end = end + 1
    } else {
      break
    }
  }
  end
}

///|
fn scan_okf_fragment(s : String, start : Int) -> Int {
  let len = s.length()
  if start >= len || cu_at(s, start) != 0x23 {
    return start
  }
  let mut pos = start + 1
  let mut count = 0
  while pos < len && count < 180 {
    let (cp, step) = next_cp_at(s, pos)
    if is_unicode_letter_or_number_cp(cp) || cp == 0x5F || cp == 0x2D {
      pos = pos + step
      count = count + 1
    } else {
      break
    }
  }
  if count == 0 { start } else { pos }
}

///|
fn lookup_page_file(
  file_map : Map[String, String],
  page_id : String,
  fragment : String,
) -> String? {
  match file_map.get(page_id) {
    Some(f) => Some("/" + f + fragment)
    None =>
      match file_map.get(ascii_to_lower(page_id)) {
        Some(f) => Some("/" + f + fragment)
        None => None
      }
  }
}

///|
#export_name("okfLinkPages")
pub fn okf_link_pages(
  body : String,
  fileKeys : FixedArray[String],
  fileVals : FixedArray[String],
) -> String {
  let file_map : Map[String, String] = Map([])
  let n = if fileKeys.length() < fileVals.length() {
    fileKeys.length()
  } else {
    fileVals.length()
  }
  for i = 0; i < n; i = i + 1 {
    file_map[fileKeys[i]] = fileVals[i]
  }
  // Pass 1: `](page:<PAGE_ID><FRAGMENT?>)`
  let pass1 = StringBuilder()
  let len = body.length()
  let mut i = 0
  while i < len {
    if str_starts_with_at(body, i, "](page:") {
      let id_start = i + 7
      let id_end = scan_page_id(body, id_start)
      if id_end > id_start {
        let frag_end = scan_okf_fragment(body, id_end)
        if frag_end < len && cu_at(body, frag_end) == 0x29 {
          let page_id = slice_str(body, id_start, id_end)
          let fragment = slice_str(body, id_end, frag_end)
          match lookup_page_file(file_map, page_id, fragment) {
            Some(link) => {
              pass1.write_string("](")
              pass1.write_string(link)
              pass1.write_char(')')
              i = frag_end + 1
              continue
            }
            None => ()
          }
        }
      }
    }
    pass1.write_string(slice_str(body, i, i + 1))
    i = i + 1
  }
  let mid = pass1.to_string()
  // Pass 2: `(?<![\[(\w])page:<PAGE_ID><FRAGMENT?>`
  let pass2 = StringBuilder()
  let mlen = mid.length()
  let mut j = 0
  while j < mlen {
    if str_starts_with_at(mid, j, "page:") {
      let prev_ok = if j == 0 {
        true
      } else {
        let prev = cu_at(mid, j - 1)
        prev != 0x5B && prev != 0x28 && !is_ascii_word(prev)
      }
      if prev_ok {
        let id_start = j + 5
        let id_end = scan_page_id(mid, id_start)
        if id_end > id_start {
          let frag_end = scan_okf_fragment(mid, id_end)
          let page_id = slice_str(mid, id_start, id_end)
          let fragment = slice_str(mid, id_end, frag_end)
          match lookup_page_file(file_map, page_id, fragment) {
            Some(link) => {
              let whole = slice_str(mid, j, frag_end)
              pass2.write_char('[')
              pass2.write_string(whole)
              pass2.write_string("](")
              pass2.write_string(link)
              pass2.write_char(')')
              j = frag_end
              continue
            }
            None => ()
          }
        }
      }
    }
    pass2.write_string(slice_str(mid, j, j + 1))
    j = j + 1
  }
  pass2.to_string()
}

///|
#export_name("okfResolveBundlePath")
pub fn okf_resolve_bundle_path(fromFile : String, link : String) -> String? {
  let parts : Array[String] = []
  if !str_starts_with(link, "/") {
    let from_parts = split_char(fromFile, 0x2F)
    for i = 0; i < from_parts.length() - 1; i = i + 1 {
      parts.push(from_parts[i])
    }
  }
  let mut start = 0
  while start < link.length() && cu_at(link, start) == 0x2F {
    start = start + 1
  }
  let segments = split_char(slice_str(link, start, link.length()), 0x2F)
  for i = 0; i < segments.length(); i = i + 1 {
    let seg = segments[i]
    if seg.length() == 0 || seg == "." {
      continue
    }
    if seg == ".." {
      if parts.length() == 0 {
        return None
      }
      let _ = parts.pop()
      continue
    }
    parts.push(seg)
  }
  if parts.length() == 0 { None } else { Some(join_strs(parts, "/")) }
}

///|
fn hex_val(c : Int) -> Int {
  if is_ascii_digit(c) {
    c - 0x30
  } else if c >= 0x61 && c <= 0x66 {
    c - 0x61 + 10
  } else if c >= 0x41 && c <= 0x46 {
    c - 0x41 + 10
  } else {
    -1
  }
}

///|
fn decode_uri_component_mbt(raw : String) -> String? {
  let len = raw.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    let c = cu_at(raw, i)
    if c != 0x25 {
      buf.write_string(slice_str(raw, i, i + 1))
      i = i + 1
      continue
    }
    if i + 2 >= len {
      return None
    }
    let hi = hex_val(cu_at(raw, i + 1))
    let lo = hex_val(cu_at(raw, i + 2))
    if hi < 0 || lo < 0 {
      return None
    }
    let b0 = (hi << 4) | lo
    i = i + 3
    if b0 < 0x80 {
      buf.write_char(Int::unsafe_to_char(b0))
      continue
    }
    let needed = if (b0 & 0xE0) == 0xC0 {
      1
    } else if (b0 & 0xF0) == 0xE0 {
      2
    } else if (b0 & 0xF8) == 0xF0 {
      3
    } else {
      return None
    }
    let mut cp = if needed == 1 {
      b0 & 0x1F
    } else if needed == 2 {
      b0 & 0x0F
    } else {
      b0 & 0x07
    }
    for k = 0; k < needed; k = k + 1 {
      if i + 2 >= len || cu_at(raw, i) != 0x25 {
        return None
      }
      let h = hex_val(cu_at(raw, i + 1))
      let l = hex_val(cu_at(raw, i + 2))
      if h < 0 || l < 0 {
        return None
      }
      let bx = (h << 4) | l
      if (bx & 0xC0) != 0x80 {
        return None
      }
      cp = (cp << 6) | (bx & 0x3F)
      i = i + 3
    }
    if (needed == 1 && cp < 0x80) ||
       (needed == 2 && (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF))) ||
       (needed == 3 && (cp < 0x10000 || cp > 0x10FFFF)) {
      return None
    }
    buf.write_char(Int::unsafe_to_char(cp))
  }
  Some(buf.to_string())
}

///|
fn has_uri_scheme(s : String) -> Bool {
  let len = s.length()
  if len < 2 || !is_ascii_alpha(cu_at(s, 0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c == 0x3A {
      return true
    }
    if !is_ascii_alnum(c) && c != 0x2B && c != 0x2E && c != 0x2D {
      return false
    }
  }
  false
}

///|
#export_name("okfUnlinkPages")
pub fn okf_unlink_pages(
  body : String,
  file : String,
  pageKeys : FixedArray[String],
  pageVals : FixedArray[String],
) -> String {
  let page_map : Map[String, String] = Map([])
  let n = if pageKeys.length() < pageVals.length() {
    pageKeys.length()
  } else {
    pageVals.length()
  }
  for i = 0; i < n; i = i + 1 {
    page_map[pageKeys[i]] = pageVals[i]
  }
  // Pass 1: `[(page:<PAGE_ID><FRAGMENT?>)]([^)\s]*)` -> `$1`
  let pass1 = StringBuilder()
  let len = body.length()
  let mut i = 0
  while i < len {
    if str_starts_with_at(body, i, "[page:") {
      let id_start = i + 6
      let id_end = scan_page_id(body, id_start)
      if id_end > id_start {
        let frag_end = scan_okf_fragment(body, id_end)
        if str_starts_with_at(body, frag_end, "](") {
          let mut k = frag_end + 2
          while k < len && cu_at(body, k) != 0x29 && !is_js_ws(cu_at(body, k)) {
            k = k + 1
          }
          if k < len && cu_at(body, k) == 0x29 {
            pass1.write_string(slice_str(body, i + 1, frag_end))
            i = k + 1
            continue
          }
        }
      }
    }
    pass1.write_string(slice_str(body, i, i + 1))
    i = i + 1
  }
  let mid = pass1.to_string()
  // Pass 2: `]((?![a-z][a-z0-9+.-]*:)([^)\s]+?\.md)(#[^)\s]*)?)`
  let pass2 = StringBuilder()
  let mlen = mid.length()
  let mut j = 0
  while j < mlen {
    if str_starts_with_at(mid, j, "](") {
      let mut k = j + 2
      while k < mlen && cu_at(mid, k) != 0x29 && !is_js_ws(cu_at(mid, k)) {
        k = k + 1
      }
      if k < mlen && cu_at(mid, k) == 0x29 {
        let raw_target = slice_str(mid, j + 2, k)
        if !has_uri_scheme(raw_target) {
          let hash_idx = str_index_of_from(raw_target, "#", 0)
          let link_part = if hash_idx < 0 {
            raw_target
          } else {
            slice_str(raw_target, 0, hash_idx)
          }
          let frag_part = if hash_idx < 0 {
            ""
          } else {
            slice_str(raw_target, hash_idx, raw_target.length())
          }
          if link_part.length() > 3 && str_ends_with(ascii_to_lower(link_part), ".md") {
            match decode_uri_component_mbt(link_part) {
              Some(decoded) =>
                match okf_resolve_bundle_path(file, decoded) {
                  Some(resolved) =>
                    match page_map.get(resolved) {
                      Some(page_id) => {
                        pass2.write_string("](page:")
                        pass2.write_string(page_id)
                        pass2.write_string(frag_part)
                        pass2.write_char(')')
                        j = k + 1
                        continue
                      }
                      None => ()
                    }
                  None => ()
                }
              None => ()
            }
          }
        }
      }
    }
    pass2.write_string(slice_str(mid, j, j + 1))
    j = j + 1
  }
  pass2.to_string()
}

///|
#export_name("okfConceptDocument")
pub fn okf_concept_document(
  page : MbtOkfPageConcept,
  fileKeys : FixedArray[String],
  fileVals : FixedArray[String],
) -> String {
  let lines : Array[String] = [
    "---",
    "type: " + OKF_PAGE_TYPE_MBT,
    "title: " + json_string_literal(page.title),
  ]
  match okf_page_description(page.body) {
    Some(desc) => lines.push("description: " + json_string_literal(desc))
    None => ()
  }
  lines.push("resource: " + json_string_literal(page.resource))
  lines.push(
    "generated: { by: " +
    json_string_literal(page.actor) +
    ", at: " +
    page.createdAt +
    " }",
  )
  lines.push("xmatrix_page: " + json_string_literal(page.pageId))
  lines.push("xmatrix_revision: " + page.revision.to_string())
  lines.push("---")
  join_strs(lines, "\n") + "\n" + okf_link_pages(page.body, fileKeys, fileVals)
}

///|
#export_name("okfSplitFrontmatter")
pub fn okf_split_frontmatter(text : String) -> MbtOkfFrontmatterSplit {
  let normalized = if text.length() > 0 && cu_at(text, 0) == 0xFEFF {
    slice_str(text, 1, text.length())
  } else {
    text
  }
  let open_len = if str_starts_with(normalized, "---\r\n") {
    5
  } else if str_starts_with(normalized, "---\n") {
    4
  } else {
    return { frontmatter: None, body: text }
  }
  let nlen = normalized.length()
  let mut line_start = open_len
  while line_start <= nlen {
    if str_starts_with_at(normalized, line_start, "---") {
      let mut p = line_start + 3
      while p < nlen && (cu_at(normalized, p) == 0x20 || cu_at(normalized, p) == 0x09) {
        p = p + 1
      }
      if p == nlen {
        return {
          frontmatter: Some(slice_str(normalized, 0, p)),
          body: slice_str(normalized, p, nlen),
        }
      }
      if cu_at(normalized, p) == 0x0A {
        return {
          frontmatter: Some(slice_str(normalized, 0, p + 1)),
          body: slice_str(normalized, p + 1, nlen),
        }
      }
      if cu_at(normalized, p) == 0x0D && p + 1 < nlen && cu_at(normalized, p + 1) == 0x0A {
        return {
          frontmatter: Some(slice_str(normalized, 0, p + 2)),
          body: slice_str(normalized, p + 2, nlen),
        }
      }
    }
    let next_nl = str_index_of_from(normalized, "\n", line_start)
    if next_nl < 0 {
      break
    }
    line_start = next_nl + 1
  }
  { frontmatter: None, body: text }
}

///|
#export_name("okfFrontmatterTitle")
pub fn okf_frontmatter_title(frontmatter : String?) -> String? {
  let fm = match frontmatter {
    Some(s) => s
    None => return None
  }
  let lines = split_char(fm, 0x0A)
  let mut raw_opt : String? = None
  for i = 0; i < lines.length(); i = i + 1 {
    let mut line = lines[i]
    if line.length() > 0 && cu_at(line, line.length() - 1) == 0x0D {
      line = slice_str(line, 0, line.length() - 1)
    }
    if str_starts_with(line, "title:") {
      let mut s = 6
      while s < line.length() && (cu_at(line, s) == 0x20 || cu_at(line, s) == 0x09) {
        s = s + 1
      }
      let mut e = line.length()
      while e > s && (cu_at(line, e - 1) == 0x20 || cu_at(line, e - 1) == 0x09) {
        e = e - 1
      }
      if e > s {
        raw_opt = Some(slice_str(line, s, e))
        break
      }
    }
  }
  let raw = match raw_opt {
    Some(r) => r
    None => return None
  }
  if str_starts_with(raw, "\"") {
    match parse_json_opt(raw) {
      Some(String(s)) => return Some(s)
      Some(Number(n, ..)) => return Some(Json::number(n).stringify())
      Some(True) => return Some("true")
      Some(False) => return Some("false")
      Some(Null) => return Some("null")
      _ => return None
    }
  }
  if str_starts_with(raw, "'") && str_ends_with(raw, "'") && raw.length() > 1 {
    let inner = slice_str(raw, 1, raw.length() - 1)
    let buf = StringBuilder()
    let ilen = inner.length()
    let mut idx = 0
    while idx < ilen {
      if idx + 1 < ilen && cu_at(inner, idx) == 0x27 && cu_at(inner, idx + 1) == 0x27 {
        buf.write_char('\'')
        idx = idx + 2
      } else {
        buf.write_string(slice_str(inner, idx, idx + 1))
        idx = idx + 1
      }
    }
    return Some(buf.to_string())
  }
  // Strip `\s+#.*$`
  let rlen = raw.length()
  let mut cut = rlen
  for idx = 0; idx < rlen; idx = idx + 1 {
    if is_js_ws(cu_at(raw, idx)) {
      let mut k = idx
      while k < rlen && is_js_ws(cu_at(raw, k)) {
        k = k + 1
      }
      if k < rlen && cu_at(raw, k) == 0x23 {
        cut = idx
        break
      }
    }
  }
  let out = slice_str(raw, 0, cut)
  if out.length() > 0 { Some(out) } else { None }
}

///|
fn sanitize_index_label(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c == 0x5B || c == 0x5D || c == 0x0A {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn replace_newlines_with_space(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  for i = 0; i < len; i = i + 1 {
    if cu_at(s, i) == 0x0A {
      buf.write_char(' ')
    } else {
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
#export_name("okfIndexDocument")
pub fn okf_index_document(
  heading : String,
  entries : FixedArray[MbtOkfIndexEntry],
  root : Bool,
) -> String {
  let lines : Array[String] = []
  for i = 0; i < entries.length(); i = i + 1 {
    let e = entries[i]
    let href = if e.directory { e.name + "/" } else { e.name }
    let label = sanitize_index_label(e.title)
    let suffix = match e.description {
      Some(d) => if d.length() > 0 { " - " + d } else { "" }
      None => ""
    }
    lines.push("* [" + label + "](" + href + ")" + suffix)
  }
  let head = if root {
    "---\nokf_version: " + json_string_literal(OKF_VERSION_MBT) + "\n---\n"
  } else {
    ""
  }
  let body = join_strs(lines, "\n")
  let tail = if lines.length() > 0 { "\n" } else { "" }
  head + "# " + replace_newlines_with_space(heading) + "\n\n" + body + tail
}
