///|
pub(all) struct MbtWorkspaceImportRawFile {
  path : String
  text : String?
  bytes : Bytes?
}

///|
pub(all) struct MbtWorkspaceImportBinary {
  path : String
  bytes : Bytes
}

///|
pub(all) struct MbtWorkspaceImportPage {
  sourceKey : String
  parentSourceKey : String?
  exportPath : String
  title : String
  rawBody : String
  sourceKind : String
  aliasPaths : FixedArray[String]
}

///|
pub(all) struct MbtWorkspaceImportResult {
  workspaceName : String
  pages : FixedArray[MbtWorkspaceImportPage]
  assetPaths : FixedArray[String]
  extractedBinaries : FixedArray[MbtWorkspaceImportBinary]
  warnings : FixedArray[String]
}

///|
pub(all) struct MbtMarkdownH1Result {
  title : String
  withoutLine : String
}

///|
priv struct DraftPage {
  source_key : String
  parent_source_key : String?
  export_path : String
  title : String
  raw_body : String
  source_kind : String
  alias_paths : Array[String]
}

///|
fn code_at(s : String, i : Int) -> Int {
  s.code_unit_at(i).to_int()
}

///|
fn substr(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len {
    s
  } else if a == b {
    ""
  } else {
    s.unsafe_substring(start=a, end=b)
  }
}

///|
fn slice_from(s : String, start : Int) -> String {
  substr(s, start, s.length())
}

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x0020 ||
  c == 0x0009 ||
  c == 0x000A ||
  c == 0x000D ||
  c == 0x000B ||
  c == 0x000C ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF
}

///|
fn is_ascii_word(c : Int) -> Bool {
  (c >= 0x41 && c <= 0x5A) ||
  (c >= 0x61 && c <= 0x7A) ||
  (c >= 0x30 && c <= 0x39) ||
  c == 0x5F
}

///|
fn lower_code_unit(c : Int) -> Int {
  if (c >= 0x41 && c <= 0x5A) ||
    (c >= 0xC0 && c <= 0xD6) ||
    (c >= 0xD8 && c <= 0xDE) {
    c + 32
  } else {
    c
  }
}

///|
fn upper_code_unit(c : Int) -> Int {
  if (c >= 0x61 && c <= 0x7A) ||
    (c >= 0xE0 && c <= 0xF6) ||
    (c >= 0xF8 && c <= 0xFE) {
    c - 32
  } else {
    c
  }
}

///|
fn append_utf16_unit(buf : StringBuilder, unit : Int) -> Unit {
  if unit >= 0xD800 && unit <= 0xDFFF {
    buf.write_char('\uFFFD')
  } else {
    buf.write_char(unit.unsafe_to_char())
  }
}

///|
fn to_lower_str(s : String) -> String {
  let len = s.length()
  let mut changed = false
  for i = 0; i < len; i = i + 1 {
    let c = code_at(s, i)
    if lower_code_unit(c) != c {
      changed = true
      break
    }
  }
  if !changed {
    return s
  }
  let buf = StringBuilder()
  let mut run_start = 0
  for i = 0; i < len; i = i + 1 {
    let c = code_at(s, i)
    let lc = lower_code_unit(c)
    if lc != c {
      if i > run_start {
        buf.write_string(substr(s, run_start, i))
      }
      append_utf16_unit(buf, lc)
      run_start = i + 1
    }
  }
  if run_start < len {
    buf.write_string(substr(s, run_start, len))
  }
  buf.to_string()
}

///|
fn capitalize_first(s : String) -> String {
  if s.length() == 0 {
    return ""
  }
  let c0 = code_at(s, 0)
  let u0 = upper_code_unit(c0)
  if u0 == c0 {
    return s
  }
  let buf = StringBuilder()
  append_utf16_unit(buf, u0)
  if s.length() > 1 {
    buf.write_string(slice_from(s, 1))
  }
  buf.to_string()
}

///|
fn trim_start_js(s : String) -> String {
  let len = s.length()
  let mut i = 0
  while i < len && is_js_ws(code_at(s, i)) {
    i = i + 1
  }
  if i == 0 {
    s
  } else {
    substr(s, i, len)
  }
}

///|
fn trim_js(s : String) -> String {
  let len = s.length()
  let mut i = 0
  while i < len && is_js_ws(code_at(s, i)) {
    i = i + 1
  }
  let mut j = len
  while j > i && is_js_ws(code_at(s, j - 1)) {
    j = j - 1
  }
  if i == 0 && j == len {
    s
  } else {
    substr(s, i, j)
  }
}

///|
fn collapse_js_ws_trimmed(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut in_ws = true
  let mut has_any = false
  for i = 0; i < len; i = i + 1 {
    let c = code_at(s, i)
    if is_js_ws(c) {
      in_ws = true
    } else {
      if in_ws && has_any {
        buf.write_char(' ')
      }
      in_ws = false
      has_any = true
      buf.write_string(substr(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn starts_with_at(s : String, needle : String, pos : Int) -> Bool {
  let nlen = needle.length()
  if pos < 0 || pos + nlen > s.length() {
    return false
  }
  for i = 0; i < nlen; i = i + 1 {
    if code_at(s, pos + i) != code_at(needle, i) {
      return false
    }
  }
  true
}

///|
fn starts_with_ci_at(s : String, lower_needle : String, pos : Int) -> Bool {
  let nlen = lower_needle.length()
  if pos < 0 || pos + nlen > s.length() {
    return false
  }
  for i = 0; i < nlen; i = i + 1 {
    if lower_code_unit(code_at(s, pos + i)) != code_at(lower_needle, i) {
      return false
    }
  }
  true
}

///|
fn starts_with_str(s : String, prefix : String) -> Bool {
  starts_with_at(s, prefix, 0)
}

///|
fn ends_with_str(s : String, suffix : String) -> Bool {
  starts_with_at(s, suffix, s.length() - suffix.length())
}

///|
fn ends_with_ci(s : String, lower_suffix : String) -> Bool {
  starts_with_ci_at(s, lower_suffix, s.length() - lower_suffix.length())
}

///|
fn index_of_from(hay : String, needle : String, from : Int) -> Int {
  let hlen = hay.length()
  let nlen = needle.length()
  let start = if from < 0 { 0 } else { from }
  if nlen == 0 {
    return if start <= hlen { start } else { -1 }
  }
  if start + nlen > hlen {
    return -1
  }
  let first = code_at(needle, 0)
  if nlen == 1 {
    return index_of_char_from(hay, first, start)
  }
  let last = code_at(needle, nlen - 1)
  let last_off = nlen - 1
  let limit = hlen - nlen
  for i = start; i <= limit; i = i + 1 {
    if code_at(hay, i + last_off) == last && code_at(hay, i) == first {
      let mut ok = true
      for j = 1; j < last_off; j = j + 1 {
        if code_at(hay, i + j) != code_at(needle, j) {
          ok = false
          break
        }
      }
      if ok {
        return i
      }
    }
  }
  -1
}

///|
fn index_of_char_from(s : String, target : Int, from : Int) -> Int {
  let len = s.length()
  let start = if from < 0 { 0 } else { from }
  for i = start; i < len; i = i + 1 {
    if code_at(s, i) == target {
      return i
    }
  }
  -1
}

///|
fn last_index_of_char(s : String, target : Int) -> Int {
  let mut i = s.length() - 1
  while i >= 0 {
    if code_at(s, i) == target {
      return i
    }
    i = i - 1
  }
  -1
}

///|
fn contains_str(hay : String, needle : String) -> Bool {
  index_of_from(hay, needle, 0) >= 0
}

///|
fn replace_all_str(s : String, old : String, new_s : String) -> String {
  let olen = old.length()
  if olen == 0 {
    return s
  }
  let first_hit = index_of_from(s, old, 0)
  if first_hit < 0 {
    return s
  }
  let buf = StringBuilder()
  let mut cursor = 0
  let mut hit = first_hit
  while hit >= 0 {
    if hit > cursor {
      buf.write_string(substr(s, cursor, hit))
    }
    buf.write_string(new_s)
    cursor = hit + olen
    hit = index_of_from(s, old, cursor)
  }
  if cursor < s.length() {
    buf.write_string(slice_from(s, cursor))
  }
  buf.to_string()
}

///|
fn normalize_lf(s : String) -> String {
  let len = s.length()
  if index_of_char_from(s, 0x0D, 0) < 0 {
    return s
  }
  let buf = StringBuilder()
  let mut run_start = 0
  let mut i = 0
  while i < len {
    if code_at(s, i) == 0x0D {
      if i > run_start {
        buf.write_string(substr(s, run_start, i))
      }
      buf.write_char('\n')
      if i + 1 < len && code_at(s, i + 1) == 0x0A {
        i = i + 2
      } else {
        i = i + 1
      }
      run_start = i
    } else {
      i = i + 1
    }
  }
  if run_start < len {
    buf.write_string(substr(s, run_start, len))
  }
  buf.to_string()
}

///|
fn split_lines(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let c = code_at(s, i)
    if c == 0x0A {
      out.push(substr(s, start, i))
      i = i + 1
      start = i
    } else if c == 0x0D {
      out.push(substr(s, start, i))
      if i + 1 < len && code_at(s, i + 1) == 0x0A {
        i = i + 2
      } else {
        i = i + 1
      }
      start = i
    } else {
      i = i + 1
    }
  }
  out.push(substr(s, start, len))
  out
}

///|
fn split_char(s : String, delim : Int) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i < len; i = i + 1 {
    if code_at(s, i) == delim {
      out.push(substr(s, start, i))
      start = i + 1
    }
  }
  out.push(substr(s, start, len))
  out
}

///|
fn join_strs(parts : Array[String], sep : String) -> String {
  let n = parts.length()
  if n == 0 {
    return ""
  }
  if n == 1 {
    return parts[0]
  }
  let buf = StringBuilder()
  for i = 0; i < n; i = i + 1 {
    if i > 0 {
      buf.write_string(sep)
    }
    buf.write_string(parts[i])
  }
  buf.to_string()
}

///|
fn repeat_str(s : String, count : Int) -> String {
  if count <= 0 || s.length() == 0 {
    return ""
  }
  let buf = StringBuilder()
  for i = 0; i < count; i = i + 1 {
    ignore(i)
    buf.write_string(s)
  }
  buf.to_string()
}

///|
fn compare_locale_like(a : String, b : String) -> Int {
  let alen = a.length()
  let blen = b.length()
  let min_len = if alen < blen { alen } else { blen }
  let mut case_diff = 0
  for i = 0; i < min_len; i = i + 1 {
    let ca = code_at(a, i)
    let cb = code_at(b, i)
    if ca != cb {
      let la = lower_code_unit(ca)
      let lb = lower_code_unit(cb)
      if la != lb {
        return if la < lb { -1 } else { 1 }
      }
      if case_diff == 0 {
        case_diff = if ca > cb { -1 } else { 1 }
      }
    }
  }
  if alen != blen {
    return if alen < blen { -1 } else { 1 }
  }
  case_diff
}

///|
fn dedup_preserve_order(items : Array[String]) -> Array[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in items {
    if !seen.contains(item) {
      seen[item] = true
      out.push(item)
    }
  }
  out
}

///|
fn dedup_sorted(items : Array[String]) -> Array[String] {
  let unique = dedup_preserve_order(items)
  unique.sort()
  unique
}

///|
fn normalize_posix_path(path : String) -> String {
  let normalized = replace_all_str(path, "\\", "/")
  let raw_parts = split_char(normalized, 0x2F)
  let stack : Array[String] = []
  for seg in raw_parts {
    if seg.length() == 0 || seg == "." {
      continue
    }
    if seg == ".." {
      if stack.length() > 0 {
        ignore(stack.pop())
      }
    } else {
      stack.push(seg)
    }
  }
  join_strs(stack, "/")
}

///|
fn dirname_posix(path : String) -> String {
  let idx = last_index_of_char(path, 0x2F)
  if idx < 0 {
    ""
  } else {
    substr(path, 0, idx)
  }
}

///|
fn basename_posix(path : String) -> String {
  let idx = last_index_of_char(path, 0x2F)
  if idx < 0 {
    path
  } else {
    slice_from(path, idx + 1)
  }
}

///|
fn non_empty_path_segments(path : String) -> Array[String] {
  if path.length() == 0 {
    return []
  }
  let out : Array[String] = []
  for seg in split_char(path, 0x2F) {
    if seg.length() > 0 {
      out.push(seg)
    }
  }
  out
}

///|
fn relative_to_dot(from_dir : String, target_path : String) -> String {
  let from_parts : Array[String] = if from_dir.length() > 0 {
    split_char(from_dir, 0x2F)
  } else {
    []
  }
  let to_parts = non_empty_path_segments(target_path)
  let mut shared = 0
  while shared < from_parts.length() &&
        shared < to_parts.length() &&
        from_parts[shared] == to_parts[shared] {
    shared = shared + 1
  }
  let rel_parts : Array[String] = []
  for i = shared; i < from_parts.length(); i = i + 1 {
    ignore(i)
    rel_parts.push("..")
  }
  for i = shared; i < to_parts.length(); i = i + 1 {
    rel_parts.push(to_parts[i])
  }
  let rel = join_strs(rel_parts, "/")
  if rel.length() > 0 {
    rel
  } else {
    "."
  }
}

///|
fn relative_posix_or_to(from_dir : String, to_path : String) -> String {
  let from_parts = non_empty_path_segments(from_dir)
  let to_parts = non_empty_path_segments(to_path)
  let mut common = 0
  while common < from_parts.length() &&
        common < to_parts.length() &&
        from_parts[common] == to_parts[common] {
    common = common + 1
  }
  let rel_parts : Array[String] = []
  for i = common; i < from_parts.length(); i = i + 1 {
    ignore(i)
    rel_parts.push("..")
  }
  for i = common; i < to_parts.length(); i = i + 1 {
    rel_parts.push(to_parts[i])
  }
  let rel = join_strs(rel_parts, "/")
  if rel.length() > 0 {
    rel
  } else {
    to_path
  }
}

///|
fn strip_markdown_images_for_title(text : String) -> String {
  if !contains_str(text, "![") {
    return text
  }
  let len = text.length()
  let buf = StringBuilder()
  let mut emit_from = 0
  let mut scan = 0
  let mut close_b = -1
  let mut close_p = -1
  while scan < len {
    let hit = index_of_from(text, "![", scan)
    if hit < 0 {
      break
    }
    let label_start = hit + 2
    let next_b = if close_b < label_start {
      index_of_char_from(text, 0x5D, label_start)
    } else {
      close_b
    }
    if next_b < 0 {
      break
    }
    close_b = next_b
    if next_b + 1 < len && code_at(text, next_b + 1) == 0x28 {
      let url_start = next_b + 2
      let next_p = if close_p < url_start {
        index_of_char_from(text, 0x29, url_start)
      } else {
        close_p
      }
      if next_p < 0 {
        break
      }
      close_p = next_p
      if next_p > url_start {
        if hit > emit_from {
          buf.write_string(substr(text, emit_from, hit))
        }
        buf.write_char(' ')
        emit_from = next_p + 1
        scan = emit_from
        continue
      }
    }
    scan = label_start
  }
  if emit_from == 0 {
    text
  } else {
    if emit_from < len {
      buf.write_string(slice_from(text, emit_from))
    }
    buf.to_string()
  }
}

///|
fn sanitize_page_title(raw : String) -> String? {
  let stripped = strip_markdown_images_for_title(raw)
  let cleaned = if stripped != raw {
    collapse_js_ws_trimmed(stripped)
  } else {
    trim_js(raw)
  }
  if cleaned.length() > 0 {
    Some(cleaned)
  } else {
    None
  }
}

///|
fn safe_title(raw : String, fallback : String) -> String {
  let cleaned = collapse_js_ws_trimmed(raw)
  let candidate = if cleaned.length() > 0 { cleaned } else { fallback }
  match sanitize_page_title(candidate) {
    Some(t) => t
    None => fallback
  }
}

///|
fn extract_frontmatter_title_opt(yaml : String) -> String? {
  for raw_line in split_lines(yaml) {
    if raw_line.length() >= 6 &&
      to_lower_str(substr(raw_line, 0, 6)) == "title:" {
      let mut value = trim_js(slice_from(raw_line, 6))
      let vlen = value.length()
      if vlen >= 2 &&
        (
          (code_at(value, 0) == 0x22 && code_at(value, vlen - 1) == 0x22) ||
          (code_at(value, 0) == 0x27 && code_at(value, vlen - 1) == 0x27)
        ) {
        value = trim_js(substr(value, 1, vlen - 1))
      } else if vlen >= 1 &&
        (code_at(value, 0) == 0x22 || code_at(value, 0) == 0x27) {
        value = trim_js(slice_from(value, 1))
      } else if vlen >= 1 &&
        (code_at(value, vlen - 1) == 0x22 || code_at(value, vlen - 1) == 0x27) {
        value = trim_js(substr(value, 0, vlen - 1))
      }
      if value.length() > 0 {
        return Some(value)
      }
    }
  }
  None
}

///|
fn extract_first_markdown_h1_opt(markdown : String) -> MbtMarkdownH1Result? {
  let len = markdown.length()
  let mut offset = 0
  while offset <= len {
    let nl = index_of_char_from(markdown, 0x0A, offset)
    let line_end = if nl < 0 { len } else { nl }
    let raw_line = if line_end > offset &&
      code_at(markdown, line_end - 1) == 0x0D {
      substr(markdown, offset, line_end - 1)
    } else {
      substr(markdown, offset, line_end)
    }
    if raw_line.length() >= 2 &&
      code_at(raw_line, 0) == 0x23 &&
      (code_at(raw_line, 1) == 0x20 || code_at(raw_line, 1) == 0x09) {
      let title = trim_js(slice_from(raw_line, 1))
      if title.length() > 0 {
        let next_offset = if nl < 0 { len } else { nl + 1 }
        let without_line = trim_js(
          substr(markdown, 0, offset) + slice_from(markdown, next_offset),
        )
        return Some({ title, withoutLine: without_line })
      }
    }
    if nl < 0 {
      break
    }
    offset = nl + 1
  }
  None
}

///|
fn is_md_path(path : String) -> Bool {
  ends_with_ci(path, ".md") || ends_with_ci(path, ".markdown")
}

///|
fn strip_md_ext(path : String) -> String {
  if ends_with_ci(path, ".markdown") {
    substr(path, 0, path.length() - 9)
  } else if ends_with_ci(path, ".md") {
    substr(path, 0, path.length() - 3)
  } else {
    path
  }
}

///|
fn rotl32(x : UInt, n : Int) -> UInt {
  (x << n) | (x >> (32 - n))
}

///|
fn write_u32_le_hex(buf : StringBuilder, word : UInt) -> Unit {
  let hex_chars = "0123456789abcdef"
  for b_idx = 0; b_idx < 4; b_idx = b_idx + 1 {
    let byte_val = ((word >> (b_idx * 8)) & 0xFFU).reinterpret_as_int()
    let hi = (byte_val >> 4) & 0x0F
    let lo = byte_val & 0x0F
    buf.write_char(code_at(hex_chars, hi).unsafe_to_char())
    buf.write_char(code_at(hex_chars, lo).unsafe_to_char())
  }
}

///|
fn md5_hex(bytes : Bytes) -> String {
  let s : FixedArray[Int] = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5,
    9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11,
    16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10,
    15, 21,
  ]
  let k : FixedArray[UInt] = [
    0xd76aa478U, 0xe8c7b756U, 0x242070dbU, 0xc1bdceeeU, 0xf57c0fafU,
    0x4787c62aU, 0xa8304613U, 0xfd469501U, 0x698098d8U, 0x8b44f7afU,
    0xffff5bb1U, 0x895cd7beU, 0x6b901122U, 0xfd987193U, 0xa679438eU,
    0x49b40821U, 0xf61e2562U, 0xc040b340U, 0x265e5a51U, 0xe9b6c7aaU,
    0xd62f105dU, 0x02441453U, 0xd8a1e681U, 0xe7d3fbc8U, 0x21e1cde6U,
    0xc33707d6U, 0xf4d50d87U, 0x455a14edU, 0xa9e3e905U, 0xfcefa3f8U,
    0x676f02d9U, 0x8d2a4c8aU, 0xfffa3942U, 0x8771f681U, 0x6d9d6122U,
    0xfde5380cU, 0xa4beea44U, 0x4bdecfa9U, 0xf6bb4b60U, 0xbebfbc70U,
    0x289b7ec6U, 0xeaa127faU, 0xd4ef3085U, 0x04881d05U, 0xd9d4d039U,
    0xe6db99e5U, 0x1fa27cf8U, 0xc4ac5665U, 0xf4292244U, 0x432aff97U,
    0xab9423a7U, 0xfc93a039U, 0x655b59c3U, 0x8f0ccc92U,
    0xffeff47dU, 0x85845dd1U, 0x6fa87e4fU, 0xfe2ce6e0U, 0xa3014314U,
    0x4e0811a1U, 0xf7537e82U, 0xbd3af235U, 0x2ad7d2bbU, 0xeb86d391U,
  ]
  let raw_len = bytes.length()
  let bit_len = raw_len.to_uint64() * 8UL
  let padded_len = ((raw_len + 9 + 63) >> 6) << 6
  let padded : FixedArray[Byte] = FixedArray::make(padded_len, b'\x00')
  for i = 0; i < raw_len; i = i + 1 {
    padded[i] = bytes[i]
  }
  padded[raw_len] = b'\x80'
  for i = 0; i < 8; i = i + 1 {
    padded[padded_len - 8 + i] = ((bit_len >> (i * 8)) & 0xFFUL).to_byte()
  }

  let mut a0 = 0x67452301U
  let mut b0 = 0xefcdab89U
  let mut c0 = 0x98badcfeU
  let mut d0 = 0x10325476U
  let m : FixedArray[UInt] = FixedArray::make(16, 0U)

  let mut offset = 0
  while offset < padded_len {
    for i = 0; i < 16; i = i + 1 {
      let base = offset + i * 4
      let w0 = padded[base].to_int().reinterpret_as_uint()
      let w1 = padded[base + 1].to_int().reinterpret_as_uint()
      let w2 = padded[base + 2].to_int().reinterpret_as_uint()
      let w3 = padded[base + 3].to_int().reinterpret_as_uint()
      m[i] = w0 | (w1 << 8) | (w2 << 16) | (w3 << 24)
    }
    let mut a = a0
    let mut b = b0
    let mut c = c0
    let mut d = d0
    for i = 0; i < 64; i = i + 1 {
      let mut f = 0U
      let mut g = 0
      if i < 16 {
        f = (b & c) | (b.lnot() & d)
        g = i
      } else if i < 32 {
        f = (d & b) | (d.lnot() & c)
        g = (5 * i + 1) % 16
      } else if i < 48 {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | d.lnot())
        g = (7 * i) % 16
      }
      f = f + a + k[i] + m[g]
      a = d
      d = c
      c = b
      b = b + rotl32(f, s[i])
    }
    a0 = a0 + a
    b0 = b0 + b
    c0 = c0 + c
    d0 = d0 + d
    offset = offset + 64
  }
  let out = StringBuilder()
  write_u32_le_hex(out, a0)
  write_u32_le_hex(out, b0)
  write_u32_le_hex(out, c0)
  write_u32_le_hex(out, d0)
  out.to_string()
}

///|
fn b64_val(c : Int) -> Int {
  if c >= 0x41 && c <= 0x5A {
    c - 0x41
  } else if c >= 0x61 && c <= 0x7A {
    c - 0x61 + 26
  } else if c >= 0x30 && c <= 0x39 {
    c - 0x30 + 52
  } else if c == 0x2B {
    62
  } else if c == 0x2F {
    63
  } else {
    -1
  }
}

///|
fn decode_base64(data : String) -> Bytes {
  let out : Array[Byte] = []
  let mut buffer = 0
  let mut bits = 0
  let len = data.length()
  for i = 0; i < len; i = i + 1 {
    let c = code_at(data, i)
    if is_js_ws(c) {
      continue
    }
    if c == 0x3D {
      break
    }
    let v = b64_val(c)
    if v < 0 {
      continue
    }
    buffer = (buffer << 6) | v
    bits = bits + 6
    if bits >= 8 {
      bits = bits - 8
      out.push(((buffer >> bits) & 0xFF).to_byte())
    }
  }
  Bytes::from_array(out)
}
