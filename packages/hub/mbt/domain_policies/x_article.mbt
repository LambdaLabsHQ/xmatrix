///|
pub(all) struct MbtXArticleMediaEntry {
  key : String
  mediaId : String
  mediaCategory : String
}

///|
pub(all) struct MbtCompileXArticleInput {
  title : String
  markdown : String
  hasCover : Bool
  coverMediaId : String
  coverMediaCategory : String
  imageMediaKeys : FixedArray[String]
  imageMediaIds : FixedArray[String]
  mediaItems : FixedArray[MbtXArticleMediaEntry]
  hasDeclaredImageKeys : Bool
  declaredImageKeys : FixedArray[String]
  declaredMediaKeys : FixedArray[String]
}

///|
pub(all) struct MbtCompileXArticleResult {
  payloadJson : String?
  referencedMediaKeys : FixedArray[String]
  referencedMediaSchemes : FixedArray[String]
  error : String?
}

///|
priv struct XInlineStyle {
  offset : Int
  length : Int
  style : String
}

///|
priv struct XEntityRange {
  offset : Int
  length : Int
  key : Int
}

///|
priv struct XBlock {
  text : String
  block_type : String
  styles : Array[XInlineStyle]
  entities : Array[XEntityRange]
}

///|
priv struct XEntity {
  key : String
  entity_type : String
  mutability : String
  data_json : String
}

///|
fn x_expected_category(scheme : String) -> String? {
  if scheme == "image" {
    Some("tweet_image")
  } else if scheme == "gif" {
    Some("tweet_gif")
  } else if scheme == "video" {
    Some("tweet_video")
  } else {
    None
  }
}

///|
fn x_placeholder_category(scheme : String) -> String {
  match x_expected_category(scheme) {
    Some(cat) => cat
    None => "tweet_image"
  }
}

///|
fn x_is_escapable_punct(c : Int) -> Bool {
  c == 0x5C || c == 0x60 || c == 0x2A || c == 0x5F || c == 0x7B || c == 0x7D ||
  c == 0x5B || c == 0x5D || c == 0x28 || c == 0x29 || c == 0x23 || c == 0x2B ||
  c == 0x2D || c == 0x2E || c == 0x21 || c == 0x7E
}

///|
fn x_is_http_url(s : String) -> Bool {
  let lower = s.to_lower()
  let prefix_len = if str_starts_with(lower, "https://") {
    8
  } else if str_starts_with(lower, "http://") {
    7
  } else {
    return false
  }
  if s.length() <= prefix_len {
    return false
  }
  for i = prefix_len; i < s.length(); i = i + 1 {
    if is_js_ws(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn x_is_table_row(line : String) -> Bool {
  let t = trim_js(line)
  str_index_of_char_from(t, 0x7C, 0) >= 0 && !str_starts_with(t, "```")
}

///|
fn x_is_table_sep(trimmed : String) -> Bool {
  let len = trimmed.length()
  if len < 3 {
    return false
  }
  let mut pos = 0
  if trimmed.code_unit_at(pos).to_int() == 0x7C {
    pos = pos + 1
  }
  let mut pipe_count = 0
  let mut has_tail_cell = false
  while pos <= len {
    let cell_start = pos
    let pipe = str_index_of_char_from(trimmed, 0x7C, pos)
    let cell_end = if pipe >= 0 { pipe } else { len }
    let cell = trim_js(slice_str(trimmed, cell_start, cell_end))
    if pipe < 0 && cell.length() == 0 {
      break
    }
    let clen = cell.length()
    let mut a = 0
    let mut b = clen
    if a < b && cell.code_unit_at(a).to_int() == 0x3A {
      a = a + 1
    }
    if b > a && cell.code_unit_at(b - 1).to_int() == 0x3A {
      b = b - 1
    }
    if b - a < 3 {
      return false
    }
    for k = a; k < b; k = k + 1 {
      if cell.code_unit_at(k).to_int() != 0x2D {
        return false
      }
    }
    if pipe >= 0 {
      pipe_count = pipe_count + 1
      pos = pipe + 1
    } else {
      has_tail_cell = true
      break
    }
  }
  if has_tail_cell {
    pipe_count >= 1
  } else {
    pipe_count >= 2
  }
}

///|
fn x_is_fence_open(trimmed : String) -> Bool {
  if !str_starts_with(trimmed, "```") {
    return false
  }
  for i = 3; i < trimmed.length(); i = i + 1 {
    let c = trimmed.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 0x5F && c != 0x2B && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn x_is_divider_line(trimmed : String) -> Bool {
  let len = trimmed.length()
  if len < 3 {
    return false
  }
  let first = trimmed.code_unit_at(0).to_int()
  if first != 0x2D && first != 0x2A && first != 0x5F {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if trimmed.code_unit_at(i).to_int() != first {
      return false
    }
  }
  true
}

///|
fn x_match_latex_single(trimmed : String) -> String? {
  if trimmed.length() > 4 &&
    str_starts_with(trimmed, "$$") &&
    str_ends_with(trimmed, "$$") {
    Some(slice_str(trimmed, 2, trimmed.length() - 2))
  } else {
    None
  }
}

///|
fn x_match_media_embed(trimmed : String) -> (String, String, String)? {
  let len = trimmed.length()
  if len < 10 || !str_starts_with(trimmed, "![") || trimmed.code_unit_at(len - 1).to_int() != 0x29 {
    return None
  }
  let close_br = str_index_of_char_from(trimmed, 0x5D, 2)
  if close_br < 2 || close_br + 2 >= len || trimmed.code_unit_at(close_br + 1).to_int() != 0x28 {
    return None
  }
  let target = slice_str(trimmed, close_br + 2, len - 1)
  let colon = str_index_of_char_from(target, 0x3A, 0)
  if colon <= 0 {
    return None
  }
  let scheme = slice_str(target, 0, colon)
  if scheme != "image" && scheme != "gif" && scheme != "video" && scheme != "media" {
    return None
  }
  let key = slice_str(target, colon + 1, target.length())
  if key.length() < 1 || key.length() > 64 {
    return None
  }
  for i = 0; i < key.length(); i = i + 1 {
    let c = key.code_unit_at(i).to_int()
    if !is_ascii_alnum(c) && c != 0x5F && c != 0x2D {
      return None
    }
  }
  Some((trim_js(slice_str(trimmed, 2, close_br)), scheme, key))
}

///|
fn x_match_post_embed(trimmed : String) -> String? {
  let len = trimmed.length()
  if len < 10 || !str_starts_with(trimmed, "![") || trimmed.code_unit_at(len - 1).to_int() != 0x29 {
    return None
  }
  let close_br = str_index_of_char_from(trimmed, 0x5D, 2)
  if close_br < 2 || close_br + 2 >= len || trimmed.code_unit_at(close_br + 1).to_int() != 0x28 {
    return None
  }
  let target = slice_str(trimmed, close_br + 2, len - 1)
  if !str_starts_with(target, "post:") {
    return None
  }
  let post_id = slice_str(target, 5, target.length())
  if post_id.length() < 1 || post_id.length() > 19 {
    return None
  }
  for i = 0; i < post_id.length(); i = i + 1 {
    if !is_ascii_digit(post_id.code_unit_at(i).to_int()) {
      return None
    }
  }
  Some(post_id)
}

///|
fn x_is_external_image_line(trimmed : String) -> Bool {
  let len = trimmed.length()
  if len < 6 || !str_starts_with(trimmed, "![") || trimmed.code_unit_at(len - 1).to_int() != 0x29 {
    return false
  }
  let close_br = str_index_of_char_from(trimmed, 0x5D, 2)
  if close_br < 2 || close_br + 2 >= len || trimmed.code_unit_at(close_br + 1).to_int() != 0x28 {
    return false
  }
  let inner = slice_str(trimmed, close_br + 2, len - 1)
  inner.length() > 0 && str_index_of_char_from(inner, 0x29, 0) < 0
}

///|
fn x_match_heading(trimmed : String) -> (Int, String)? {
  let len = trimmed.length()
  let mut hashes = 0
  while hashes < len && hashes < 6 && trimmed.code_unit_at(hashes).to_int() == 0x23 {
    hashes = hashes + 1
  }
  if hashes == 0 || hashes >= len || !is_js_ws(trimmed.code_unit_at(hashes).to_int()) {
    return None
  }
  let mut p = hashes
  while p < len && is_js_ws(trimmed.code_unit_at(p).to_int()) {
    p = p + 1
  }
  if p >= len {
    return None
  }
  Some((hashes, slice_str(trimmed, p, len)))
}

///|
fn x_match_unordered(trimmed : String) -> String? {
  let len = trimmed.length()
  if len < 3 {
    return None
  }
  let c = trimmed.code_unit_at(0).to_int()
  if (c != 0x2D && c != 0x2A && c != 0x2B) || !is_js_ws(trimmed.code_unit_at(1).to_int()) {
    return None
  }
  let mut p = 1
  while p < len && is_js_ws(trimmed.code_unit_at(p).to_int()) {
    p = p + 1
  }
  if p >= len { None } else { Some(slice_str(trimmed, p, len)) }
}

///|
fn x_match_ordered(trimmed : String) -> String? {
  let len = trimmed.length()
  let mut p = 0
  while p < len && is_ascii_digit(trimmed.code_unit_at(p).to_int()) {
    p = p + 1
  }
  if p == 0 || p + 2 >= len || trimmed.code_unit_at(p).to_int() != 0x2E ||
    !is_js_ws(trimmed.code_unit_at(p + 1).to_int()) {
    return None
  }
  let mut q = p + 1
  while q < len && is_js_ws(trimmed.code_unit_at(q).to_int()) {
    q = q + 1
  }
  if q >= len { None } else { Some(slice_str(trimmed, q, len)) }
}

///|
fn x_match_quote(trimmed : String) -> String? {
  if trimmed.length() == 0 || trimmed.code_unit_at(0).to_int() != 0x3E {
    return None
  }
  let start = if trimmed.length() > 1 && is_js_ws(trimmed.code_unit_at(1).to_int()) {
    2
  } else {
    1
  }
  Some(trim_js(slice_str(trimmed, start, trimmed.length())))
}

///|
fn x_add_entity(
  entities : Array[XEntity],
  entity_type : String,
  mutability : String,
  data_json : String,
) -> Int {
  let key = entities.length()
  entities.push({ key: key.to_string(), entity_type, mutability, data_json })
  key
}

///|
fn x_parse_inline(
  raw : String,
  entities_out : Array[XEntity],
) -> (String, Array[XInlineStyle], Array[XEntityRange]) {
  let out = StringBuilder()
  let mut out_len = 0
  let styles : Array[XInlineStyle] = []
  let entities : Array[XEntityRange] = []
  let len = raw.length()
  let mut i = 0
  fn append_span(
    slice : String,
    style : String?,
    link_url : String?,
  ) -> Unit {
    let start = out_len
    let (inner_text, inner_styles, inner_entities) = x_parse_inline(slice, entities_out)
    out.write_string(inner_text)
    out_len = out_len + inner_text.length()
    for k = 0; k < inner_styles.length(); k = k + 1 {
      let s = inner_styles[k]
      styles.push({ offset: start + s.offset, length: s.length, style: s.style })
    }
    for k = 0; k < inner_entities.length(); k = k + 1 {
      let e = inner_entities[k]
      entities.push({ offset: start + e.offset, length: e.length, key: e.key })
    }
    if inner_text.length() > 0 {
      match style {
        Some(st) => styles.push({ offset: start, length: inner_text.length(), style: st })
        None => ()
      }
      match link_url {
        Some(url) => {
          let dbuf = StringBuilder()
          dbuf.write_string("{\"url\":")
          write_json_string(dbuf, url)
          dbuf.write_char('}')
          let key = x_add_entity(entities_out, "link", "mutable", dbuf.to_string())
          entities.push({ offset: start, length: inner_text.length(), key })
        }
        None => ()
      }
    }
  }
  while i < len {
    let c = raw.code_unit_at(i).to_int()
    if c == 0x5C && i + 1 < len && x_is_escapable_punct(raw.code_unit_at(i + 1).to_int()) {
      out.write_string(slice_str(raw, i + 1, i + 2))
      out_len = out_len + 1
      i = i + 2
      continue
    }
    if c == 0x5B {
      let close_br = str_index_of_char_from(raw, 0x5D, i + 1)
      if close_br > i + 1 && close_br + 1 < len && raw.code_unit_at(close_br + 1).to_int() == 0x28 {
        let close_paren = str_index_of_char_from(raw, 0x29, close_br + 2)
        if close_paren > close_br + 2 {
          let url = trim_js(slice_str(raw, close_br + 2, close_paren))
          if x_is_http_url(url) {
            append_span(slice_str(raw, i + 1, close_br), None, Some(url))
            i = close_paren + 1
            continue
          }
        }
      }
    }
    if c == 0x60 {
      let close = str_index_of_char_from(raw, 0x60, i + 1)
      if close > i + 1 {
        let code_text = slice_str(raw, i + 1, close)
        out.write_string(code_text)
        out_len = out_len + code_text.length()
        i = close + 1
        continue
      }
    }
    let two_style : String? = if i + 1 < len {
      let c2 = raw.code_unit_at(i + 1).to_int()
      if (c == 0x2A && c2 == 0x2A) || (c == 0x5F && c2 == 0x5F) {
        Some("bold")
      } else if c == 0x7E && c2 == 0x7E {
        Some("strikethrough")
      } else {
        None
      }
    } else {
      None
    }
    match two_style {
      Some(st) => {
        let marker = slice_str(raw, i, i + 2)
        let close = str_index_of_from(raw, marker, i + 2)
        if close > i + 2 {
          append_span(slice_str(raw, i + 2, close), Some(st), None)
          i = close + 2
          continue
        }
      }
      None => ()
    }
    if c == 0x2A && i + 1 < len {
      let next = raw.code_unit_at(i + 1).to_int()
      if next != 0x2A && next != 0x20 {
        let close = str_index_of_char_from(raw, 0x2A, i + 1)
        if close > i + 1 && raw.code_unit_at(close - 1).to_int() != 0x20 {
          append_span(slice_str(raw, i + 1, close), Some("italic"), None)
          i = close + 1
          continue
        }
      }
    }
    out.write_string(slice_str(raw, i, i + 1))
    out_len = out_len + 1
    i = i + 1
  }
  (out.to_string(), styles, entities)
}

///|
fn x_normalize_newlines(s : String) -> Array[String] {
  let lines : Array[String] = []
  let len = s.length()
  let mut start = 0
  let mut i = 0
  while i < len {
    let c = s.code_unit_at(i).to_int()
    if c == 0x0D {
      lines.push(slice_str(s, start, i))
      if i + 1 < len && s.code_unit_at(i + 1).to_int() == 0x0A {
        i = i + 2
      } else {
        i = i + 1
      }
      start = i
    } else if c == 0x0A {
      lines.push(slice_str(s, start, i))
      i = i + 1
      start = i
    } else {
      i = i + 1
    }
  }
  lines.push(slice_str(s, start, len))
  lines
}

///|
fn x_err(msg : String) -> MbtCompileXArticleResult {
  {
    payloadJson: None,
    referencedMediaKeys: [],
    referencedMediaSchemes: [],
    error: Some(msg),
  }
}

///|
fn x_is_block_starter(
  lines : Array[String],
  idx : Int,
) -> Bool {
  let current = trim_js(lines[idx])
  if current.length() == 0 ||
    x_is_fence_open(current) ||
    current == "$$" ||
    x_match_latex_single(current) is Some(_) ||
    x_is_divider_line(current) ||
    x_match_heading(current) is Some(_) ||
    x_match_unordered(current) is Some(_) ||
    x_match_ordered(current) is Some(_) ||
    x_match_quote(current) is Some(_) ||
    x_match_media_embed(current) is Some(_) ||
    x_match_post_embed(current) is Some(_) ||
    x_is_external_image_line(current) {
    return true
  }
  idx + 1 < lines.length() &&
  x_is_table_row(lines[idx]) &&
  x_is_table_sep(trim_js(lines[idx + 1]))
}

///|
#export_name("compileXArticleMarkdown")
pub fn compile_x_article_markdown(
  input : MbtCompileXArticleInput,
) -> MbtCompileXArticleResult {
  let title = trim_js(input.title)
  if title.length() == 0 || title.length() > 200 {
    return x_err("article title must be 1 to 200 characters")
  }
  let lines = x_normalize_newlines(input.markdown)
  let blocks : Array[XBlock] = []
  let entities : Array[XEntity] = []

  let image_ids_map : Map[String, String] = Map([])
  let img_pair_len = if input.imageMediaKeys.length() < input.imageMediaIds.length() {
    input.imageMediaKeys.length()
  } else {
    input.imageMediaIds.length()
  }
  for i = 0; i < img_pair_len; i = i + 1 {
    image_ids_map[input.imageMediaKeys[i]] = input.imageMediaIds[i]
  }
  let media_items_map : Map[String, (String, String)] = Map([])
  for i = 0; i < input.mediaItems.length(); i = i + 1 {
    let item = input.mediaItems[i]
    media_items_map[item.key] = (item.mediaId, item.mediaCategory)
  }

  let declared_images : Map[String, Bool] = Map([])
  if input.hasDeclaredImageKeys {
    for i = 0; i < input.declaredImageKeys.length(); i = i + 1 {
      declared_images[input.declaredImageKeys[i]] = true
    }
  } else {
    for i = 0; i < img_pair_len; i = i + 1 {
      declared_images[input.imageMediaKeys[i]] = true
    }
  }
  let declared_all : Map[String, Bool] = Map([])
  for k, _ in declared_images {
    declared_all[k] = true
  }
  for i = 0; i < input.declaredMediaKeys.length(); i = i + 1 {
    declared_all[input.declaredMediaKeys[i]] = true
  }
  for i = 0; i < input.mediaItems.length(); i = i + 1 {
    declared_all[input.mediaItems[i].key] = true
  }

  let ref_keys : Array[String] = []
  let ref_schemes : Map[String, String] = Map([])
  let mut markdown_entity_chars = 0

  fn push_text_block(block_type : String, raw : String) -> Unit {
    let (text, styles, ent_ranges) = x_parse_inline(trim_js(raw), entities)
    if text.length() == 0 {
      return
    }
    blocks.push({ text, block_type, styles, entities: ent_ranges })
  }

  fn push_atomic(
    entity_type : String,
    mutability : String,
    data_json : String,
    text : String,
  ) -> Unit {
    let key = x_add_entity(entities, entity_type, mutability, data_json)
    blocks.push({
      text,
      block_type: "atomic",
      styles: [],
      entities: [{ offset: 0, length: text.length(), key }],
    })
  }

  let mut i = 0
  while i < lines.length() {
    let line = lines[i]
    let trimmed = trim_js(line)
    if trimmed.length() == 0 {
      i = i + 1
      continue
    }
    if x_is_fence_open(trimmed) {
      let start = i
      i = i + 1
      while i < lines.length() && trim_js(lines[i]) != "```" {
        i = i + 1
      }
      if i >= lines.length() {
        return x_err("unclosed fenced code block in article markdown")
      }
      let fenced_parts : Array[String] = []
      for k = start; k <= i; k = k + 1 {
        fenced_parts.push(lines[k])
      }
      let fenced = join_strs(fenced_parts, "\n")
      markdown_entity_chars = markdown_entity_chars + fenced.length()
      if markdown_entity_chars > 10000 {
        return x_err("code blocks and tables exceed X Articles' 10,000-character markdown entity limit")
      }
      let dbuf = StringBuilder()
      dbuf.write_string("{\"markdown\":")
      write_json_string(dbuf, fenced)
      dbuf.write_char('}')
      push_atomic("markdown", "mutable", dbuf.to_string(), " ")
      i = i + 1
      continue
    }
    let is_latex_fence = trimmed == "$$"
    let single_latex = if is_latex_fence { None } else { x_match_latex_single(trimmed) }
    if is_latex_fence || single_latex is Some(_) {
      let raw_tex = match single_latex {
        Some(inner) => inner
        None => {
          let start = i + 1
          i = i + 1
          while i < lines.length() && trim_js(lines[i]) != "$$" {
            i = i + 1
          }
          if i >= lines.length() {
            return x_err("unclosed LaTeX block in article markdown")
          }
          let parts : Array[String] = []
          for k = start; k < i; k = k + 1 {
            parts.push(lines[k])
          }
          join_strs(parts, "\n")
        }
      }
      let tex = trim_js(raw_tex)
      if tex.length() == 0 {
        return x_err("LaTeX block in article markdown must be nonempty")
      }
      push_atomic("latex", "immutable", "{}", tex)
      i = i + 1
      continue
    }
    if i + 1 < lines.length() && x_is_table_row(line) && x_is_table_sep(trim_js(lines[i + 1])) {
      let start = i
      i = i + 2
      while i < lines.length() && trim_js(lines[i]).length() > 0 && x_is_table_row(lines[i]) {
        i = i + 1
      }
      let parts : Array[String] = []
      for k = start; k < i; k = k + 1 {
        parts.push(lines[k])
      }
      let table = join_strs(parts, "\n")
      markdown_entity_chars = markdown_entity_chars + table.length()
      if markdown_entity_chars > 10000 {
        return x_err("code blocks and tables exceed X Articles' 10,000-character markdown entity limit")
      }
      let dbuf = StringBuilder()
      dbuf.write_string("{\"markdown\":")
      write_json_string(dbuf, table)
      dbuf.write_char('}')
      push_atomic("markdown", "mutable", dbuf.to_string(), " ")
      continue
    }
    if x_is_divider_line(trimmed) {
      push_atomic("divider", "immutable", "{}", " ")
      i = i + 1
      continue
    }
    match x_match_media_embed(trimmed) {
      Some((caption, scheme, media_key)) => {
        if !declared_all.contains(media_key) {
          if scheme == "image" {
            return x_err("article references undeclared image:" + media_key + "; declare it in images or media")
          }
          return x_err("article references undeclared " + scheme + ":" + media_key + "; declare it in media")
        }
        if declared_images.contains(media_key) && (scheme == "video" || scheme == "gif") {
          return x_err("article references " + scheme + ":" + media_key + ", but \"" + media_key + "\" is declared in images; declare GIFs and videos in media")
        }
        match ref_schemes.get(media_key) {
          None => {
            ref_keys.push(media_key)
            ref_schemes[media_key] = scheme
          }
          Some(prev_scheme) =>
            if prev_scheme == "media" {
              ref_schemes[media_key] = scheme
            } else if scheme != "media" && scheme != prev_scheme {
              return x_err("article references \"" + media_key + "\" as both " + prev_scheme + ": and " + scheme + ":")
            }
        }
        let resolved : (String, String)? = match media_items_map.get(media_key) {
          Some(pair) => Some(pair)
          None =>
            match image_ids_map.get(media_key) {
              Some(id) => if id.length() > 0 { Some((id, "tweet_image")) } else { None }
              None => None
            }
        }
        match (resolved, x_expected_category(scheme)) {
          (Some((_, resolved_cat)), Some(expected_cat)) =>
            if resolved_cat != expected_cat {
              return x_err("article references " + scheme + ":" + media_key + ", but \"" + media_key + "\" has category " + resolved_cat + " (expected " + expected_cat + ")")
            }
          _ => ()
        }
        let (media_id, media_cat) = match resolved {
          Some((id, cat)) => (id, cat)
          None => ("0", x_placeholder_category(scheme))
        }
        let dbuf = StringBuilder()
        dbuf.write_string("{\"media_items\":[{\"media_category\":")
        write_json_string(dbuf, media_cat)
        dbuf.write_string(",\"media_id\":")
        write_json_string(dbuf, media_id)
        dbuf.write_string("}]")
        if caption.length() > 0 {
          dbuf.write_string(",\"caption\":")
          write_json_string(dbuf, caption)
        }
        dbuf.write_char('}')
        push_atomic("image", "immutable", dbuf.to_string(), " ")
        i = i + 1
        continue
      }
      None => ()
    }
    match x_match_post_embed(trimmed) {
      Some(post_id) => {
        let dbuf = StringBuilder()
        dbuf.write_string("{\"post_id\":")
        write_json_string(dbuf, post_id)
        dbuf.write_char('}')
        push_atomic("post", "immutable", dbuf.to_string(), " ")
        i = i + 1
        continue
      }
      None => ()
    }
    if x_is_external_image_line(trimmed) {
      return x_err("article media must reference declared Channel attachments or receipts as ![caption](image|gif|video|media:<key>), not external URLs")
    }
    match x_match_heading(trimmed) {
      Some((level, content)) => {
        push_text_block(if level == 1 { "header-one" } else { "header-two" }, content)
        i = i + 1
        continue
      }
      None => ()
    }
    match x_match_unordered(trimmed) {
      Some(content) => {
        push_text_block("unordered-list-item", content)
        i = i + 1
        continue
      }
      None => ()
    }
    match x_match_ordered(trimmed) {
      Some(content) => {
        push_text_block("ordered-list-item", content)
        i = i + 1
        continue
      }
      None => ()
    }
    if x_match_quote(trimmed) is Some(_) {
      let parts : Array[String] = []
      while i < lines.length() {
        match x_match_quote(trim_js(lines[i])) {
          Some(qtext) => {
            if qtext.length() > 0 {
              parts.push(qtext)
            }
            i = i + 1
          }
          None => break
        }
      }
      if parts.length() > 0 {
        push_text_block("blockquote", join_strs(parts, " "))
      }
      continue
    }
    let para : Array[String] = []
    while i < lines.length() {
      if x_is_block_starter(lines, i) {
        break
      }
      para.push(trim_js(lines[i]))
      i = i + 1
    }
    if para.length() > 0 {
      push_text_block("unstyled", join_strs(para, " "))
    }
  }

  if blocks.length() == 0 {
    return x_err("article markdown must contain at least one content block")
  }

  let out = StringBuilder()
  out.write_string("{\"title\":")
  write_json_string(out, title)
  out.write_string(",\"content_state\":{\"blocks\":[")
  for b = 0; b < blocks.length(); b = b + 1 {
    if b > 0 {
      out.write_char(',')
    }
    let blk = blocks[b]
    out.write_string("{\"text\":")
    write_json_string(out, blk.text)
    out.write_string(",\"type\":")
    write_json_string(out, blk.block_type)
    if blk.styles.length() > 0 {
      out.write_string(",\"inline_style_ranges\":[")
      for s = 0; s < blk.styles.length(); s = s + 1 {
        if s > 0 {
          out.write_char(',')
        }
        let st = blk.styles[s]
        out.write_string("{\"offset\":")
        out.write_string(st.offset.to_string())
        out.write_string(",\"length\":")
        out.write_string(st.length.to_string())
        out.write_string(",\"style\":")
        write_json_string(out, st.style)
        out.write_char('}')
      }
      out.write_char(']')
    }
    if blk.entities.length() > 0 {
      out.write_string(",\"entity_ranges\":[")
      for e = 0; e < blk.entities.length(); e = e + 1 {
        if e > 0 {
          out.write_char(',')
        }
        let er = blk.entities[e]
        out.write_string("{\"offset\":")
        out.write_string(er.offset.to_string())
        out.write_string(",\"length\":")
        out.write_string(er.length.to_string())
        out.write_string(",\"key\":")
        out.write_string(er.key.to_string())
        out.write_char('}')
      }
      out.write_char(']')
    }
    out.write_char('}')
  }
  out.write_string("],\"entities\":[")
  for e = 0; e < entities.length(); e = e + 1 {
    if e > 0 {
      out.write_char(',')
    }
    let ent = entities[e]
    out.write_string("{\"key\":")
    write_json_string(out, ent.key)
    out.write_string(",\"value\":{\"type\":")
    write_json_string(out, ent.entity_type)
    out.write_string(",\"mutability\":")
    write_json_string(out, ent.mutability)
    out.write_string(",\"data\":")
    out.write_string(ent.data_json)
    out.write_string("}}")
  }
  out.write_string("]}")
  if input.hasCover {
    out.write_string(",\"cover_media\":{\"media_category\":")
    write_json_string(out, input.coverMediaCategory)
    out.write_string(",\"media_id\":")
    write_json_string(out, input.coverMediaId)
    out.write_char('}')
  }
  out.write_char('}')

  let schemes_arr : Array[String] = []
  for k = 0; k < ref_keys.length(); k = k + 1 {
    schemes_arr.push(ref_schemes.get(ref_keys[k]).unwrap_or("media"))
  }
  {
    payloadJson: Some(out.to_string()),
    referencedMediaKeys: to_fixed_array(ref_keys),
    referencedMediaSchemes: to_fixed_array(schemes_arr),
    error: None,
  }
}
