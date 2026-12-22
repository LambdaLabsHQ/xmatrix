///|
pub(all) struct ScannedHeadingStep {
  matched : Bool
  level : Int
  title : String
  lineLength : Int
  nextFenceChar : String?
  nextFenceLen : Int
}

///|
pub(all) struct ExtractedOutlineHeading {
  level : Int
  title : String
  docOffset : Int
  docEnd : Int
}

///|
const MAX_PATCH_TEXT_CHARS : Int = 200000

///|
const MAX_ID_LEN : Int = 300

///|
const MAX_TRANSACTION_SPANS : Int = 64

///|
const MAX_DOC_COMMENT_BODY_CHARS : Int = 16000

///|
const MAX_DOC_COMMENT_QUOTE_CHARS : Int = 4000

///|
const MAX_DOC_COMMENT_REPLIES : Int = 200

///|
const MAX_CROSS_SOURCE_COMMENT_SPANS : Int = 16

///|
const MAX_SPAN_REMOVE_ATTACHMENTS : Int = 64

///|
fn is_ascii_space_or_tab(c : Int) -> Bool {
  c == 32 || c == 9
}

///|
fn is_js_ws_code(c : Int) -> Bool {
  c == 32 ||
  c == 9 ||
  c == 10 ||
  c == 11 ||
  c == 12 ||
  c == 13 ||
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
fn trim_js_ws(s : String) -> String {
  let n = s.length()
  let mut start = 0
  while start < n && is_js_ws_code(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  let mut end = n
  while end > start && is_js_ws_code(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  if start == 0 && end == n {
    s
  } else {
    s.unsafe_substring(start~, end~)
  }
}

///|
fn collapse_ws_and_trim(s : String) -> String {
  let n = s.length()
  let sb = StringBuilder()
  let mut in_ws = true
  let mut pending_space = false
  for i = 0; i < n; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if is_js_ws_code(c) {
      if !(in_ws) {
        pending_space = true
        in_ws = true
      }
    } else {
      if pending_space {
        sb.write_char(' ')
        pending_space = false
      }
      in_ws = false
      sb.write_string(s.unsafe_substring(start=i, end=i + 1))
    }
  }
  sb.to_string()
}

///|
fn is_safe_non_neg_int(n : Double) -> Bool {
  n >= 0.0 && n <= 9007199254740991.0 && n.floor() == n
}

///|
fn json_obj(v : Json) -> Map[String, Json]? {
  match v {
    Object(m) => Some(m)
    _ => None
  }
}

///|
fn parse_bounded_text(raw : Json, max_len : Int, allow_empty : Bool) -> String? {
  match raw {
    String(s) =>
      if s.length() > max_len || (!(allow_empty) && s.length() == 0) {
        None
      } else {
        Some(s)
      }
    _ => None
  }
}

///|
fn parse_non_neg_int_double(raw : Json) -> Double? {
  match raw {
    Number(n, ..) => if is_safe_non_neg_int(n) { Some(n) } else { None }
    _ => None
  }
}

///|
priv enum NullableId {
  NullId
  StrId(String)
}

///|
fn parse_nullable_id(raw : Json) -> NullableId? {
  match raw {
    Null => Some(NullId)
    String(s) => {
      let t = trim_js_ws(s)
      if t.length() == 0 || t.length() > MAX_ID_LEN {
        None
      } else {
        Some(StrId(t))
      }
    }
    _ => None
  }
}

///|
fn parse_trimmed_id_opt(m : Map[String, Json], key : String, max_len : Int) -> Result[String?, Unit] {
  match m.get(key) {
    None => Ok(None)
    Some(v) =>
      match parse_bounded_text(v, max_len, false) {
        None => Err(())
        Some(s) => {
          let t = trim_js_ws(s)
          if t.length() == 0 {
            Err(())
          } else {
            Ok(Some(t))
          }
        }
      }
  }
}

///|
fn parse_non_neg_field_opt(m : Map[String, Json], key : String) -> Result[Double?, Unit] {
  match m.get(key) {
    None => Ok(None)
    Some(v) =>
      match parse_non_neg_int_double(v) {
        None => Err(())
        Some(n) => Ok(Some(n))
      }
  }
}

///|
fn parse_window_token_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let content_rev = match m.get("contentRevision") {
    Some(rv) =>
      match parse_non_neg_int_double(rv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let total_chars = match m.get("totalChars") {
    Some(tv) =>
      match parse_non_neg_int_double(tv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let first_id = match m.get("firstBlockId") {
    Some(fv) =>
      match parse_nullable_id(fv) {
        Some(id) => id
        None => return None
      }
    None => return None
  }
  let last_id = match m.get("lastBlockId") {
    Some(lv) =>
      match parse_nullable_id(lv) {
        Some(id) => id
        None => return None
      }
    None => return None
  }
  let first_is_null = match first_id {
    NullId => true
    StrId(_) => false
  }
  let last_is_null = match last_id {
    NullId => true
    StrId(_) => false
  }
  if first_is_null != last_is_null {
    return None
  }
  let out : Map[String, Json] = Map([])
  out["contentRevision"] = Json::number(content_rev)
  out["firstBlockId"] = match first_id {
    NullId => Json::null()
    StrId(s) => Json::string(s)
  }
  out["lastBlockId"] = match last_id {
    NullId => Json::null()
    StrId(s) => Json::string(s)
  }
  out["totalChars"] = Json::number(total_chars)
  Some(out)
}

///|
fn parse_unified_ref_value(v : Json) -> (String, Map[String, Json])? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let kind = match m.get("kind") {
    Some(String(k)) => k
    _ => return None
  }
  if kind == "flow" {
    let channel_id = match m.get("channelId") {
      Some(cv) =>
        match parse_bounded_text(cv, MAX_ID_LEN, false) {
          Some(s) => trim_js_ws(s)
          None => return None
        }
      None => return None
    }
    if channel_id.length() == 0 {
      return None
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("flow")
    out["channelId"] = Json::string(channel_id)
    return Some(("flow", out))
  }
  if kind == "page" {
    let space_id = match m.get("spaceId") {
      Some(sv) =>
        match parse_bounded_text(sv, MAX_ID_LEN, false) {
          Some(s) => trim_js_ws(s)
          None => return None
        }
      None => return None
    }
    let page_id = match m.get("pageId") {
      Some(pv) =>
        match parse_bounded_text(pv, MAX_ID_LEN, false) {
          Some(s) => trim_js_ws(s)
          None => return None
        }
      None => return None
    }
    if space_id.length() == 0 || page_id.length() == 0 {
      return None
    }
    let section_slug = match parse_trimmed_id_opt(m, "sectionSlug", MAX_ID_LEN) {
      Ok(opt) => opt
      Err(_) => return None
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("page")
    out["spaceId"] = Json::string(space_id)
    out["pageId"] = Json::string(page_id)
    match section_slug {
      Some(slug) => out["sectionSlug"] = Json::string(slug)
      None => ()
    }
    return Some(("page", out))
  }
  None
}

///|
fn parse_endpoint_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let block_id = match parse_trimmed_id_opt(m, "blockId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let char_offset = match parse_non_neg_field_opt(m, "charOffset") {
    Ok(opt) => opt
    Err(_) => return None
  }
  let doc_offset = match parse_non_neg_field_opt(m, "docOffset") {
    Ok(opt) => opt
    Err(_) => return None
  }
  match (block_id, char_offset, doc_offset) {
    (Some(_), None, _) => return None
    (None, _, None) => return None
    _ => ()
  }
  let affinity : String? = match m.get("affinity") {
    None => None
    Some(String("before")) => Some("before")
    Some(String("after")) => Some("after")
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  match block_id {
    Some(b) => out["blockId"] = Json::string(b)
    None => ()
  }
  match char_offset {
    Some(c) => out["charOffset"] = Json::number(c)
    None => ()
  }
  match doc_offset {
    Some(d) => out["docOffset"] = Json::number(d)
    None => ()
  }
  match affinity {
    Some(a) => out["affinity"] = Json::string(a)
    None => ()
  }
  Some(out)
}

///|
fn apply_patch_context(src : Map[String, Json], dst : Map[String, Json]) -> Bool {
  match src.get("contextBefore") {
    None => ()
    Some(v) =>
      match parse_bounded_text(v, 2000, true) {
        Some(s) => dst["contextBefore"] = Json::string(s)
        None => return false
      }
  }
  match src.get("contextAfter") {
    None => ()
    Some(v) =>
      match parse_bounded_text(v, 2000, true) {
        Some(s) => dst["contextAfter"] = Json::string(s)
        None => return false
      }
  }
  true
}

///|
fn parse_directed_range_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let anchor = match m.get("anchor") {
    Some(av) =>
      match parse_endpoint_value(av) {
        Some(a) => a
        None => return None
      }
    None => return None
  }
  let focus = match m.get("focus") {
    Some(fv) =>
      match parse_endpoint_value(fv) {
        Some(f) => f
        None => return None
      }
    None => return None
  }
  let wt : Map[String, Json]? = match m.get("windowToken") {
    None => None
    Some(wv) =>
      match parse_window_token_value(wv) {
        Some(t) => Some(t)
        None => return None
      }
  }
  let quote : String? = match m.get("quote") {
    None => None
    Some(qv) =>
      match parse_bounded_text(qv, MAX_PATCH_TEXT_CHARS, true) {
        Some(q) => Some(q)
        None => return None
      }
  }
  let out : Map[String, Json] = Map([])
  out["anchor"] = Json::object(anchor)
  out["focus"] = Json::object(focus)
  match wt {
    Some(t) => out["windowToken"] = Json::object(t)
    None => ()
  }
  match quote {
    Some(q) => out["quote"] = Json::string(q)
    None => ()
  }
  if !(apply_patch_context(m, out)) {
    return None
  }
  Some(out)
}

///|
fn apply_patch_optional_meta(src : Map[String, Json], dst : Map[String, Json]) -> Bool {
  match src.get("windowToken") {
    None => ()
    Some(wv) =>
      match parse_window_token_value(wv) {
        Some(t) => dst["windowToken"] = Json::object(t)
        None => return false
      }
  }
  match parse_non_neg_field_opt(src, "expectedRevision") {
    Ok(Some(rev)) => dst["expectedRevision"] = Json::number(rev)
    Ok(None) => ()
    Err(_) => return false
  }
  match parse_trimmed_id_opt(src, "opId", 200) {
    Ok(Some(op)) => dst["opId"] = Json::string(op)
    Ok(None) => ()
    Err(_) => return false
  }
  true
}

///|
fn parse_patch_request_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let mode = match m.get("mode") {
    Some(String(s)) => s
    _ => return None
  }
  let meta : Map[String, Json] = Map([])
  if !(apply_patch_optional_meta(m, meta)) {
    return None
  }
  let out : Map[String, Json] = Map([])
  if mode == "patch" {
    let old_text = match m.get("oldText") {
      Some(ov) =>
        match parse_bounded_text(ov, MAX_PATCH_TEXT_CHARS, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let new_text = match m.get("newText") {
      Some(nv) =>
        match parse_bounded_text(nv, MAX_PATCH_TEXT_CHARS, true) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    out["mode"] = Json::string("patch")
    out["oldText"] = Json::string(old_text)
    out["newText"] = Json::string(new_text)
    if !(apply_patch_context(m, out)) {
      return None
    }
  } else if mode == "insert_after" {
    let anchor_text = match m.get("anchorText") {
      Some(av) =>
        match parse_bounded_text(av, MAX_PATCH_TEXT_CHARS, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let text = match m.get("text") {
      Some(tv) =>
        match parse_bounded_text(tv, MAX_PATCH_TEXT_CHARS, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    out["mode"] = Json::string("insert_after")
    out["anchorText"] = Json::string(anchor_text)
    out["text"] = Json::string(text)
    if !(apply_patch_context(m, out)) {
      return None
    }
  } else if mode == "append" {
    let text = match m.get("text") {
      Some(tv) =>
        match parse_bounded_text(tv, MAX_PATCH_TEXT_CHARS, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    if trim_js_ws(text).length() == 0 {
      return None
    }
    out["mode"] = Json::string("append")
    out["text"] = Json::string(text)
  } else if mode == "replace_range" {
    let range = match m.get("range") {
      Some(rv) =>
        match parse_directed_range_value(rv) {
          Some(r) => r
          None => return None
        }
      None => return None
    }
    let text = match m.get("text") {
      Some(tv) =>
        match parse_bounded_text(tv, MAX_PATCH_TEXT_CHARS, true) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let whole_block : Bool = match m.get("wholeBlock") {
      None => false
      Some(True) => true
      Some(False) => false
      _ => return None
    }
    out["mode"] = Json::string("replace_range")
    out["range"] = Json::object(range)
    out["text"] = Json::string(text)
    if whole_block {
      out["wholeBlock"] = Json::boolean(true)
    }
  } else {
    return None
  }
  for k, val in meta {
    out[k] = val
  }
  Some(out)
}

///|
fn parse_window_and_range(m : Map[String, Json]) -> (Map[String, Json]?, Map[String, Json]?)? {
  let wt = match m.get("windowToken") {
    None => None
    Some(wv) =>
      match parse_window_token_value(wv) {
        Some(t) => Some(t)
        None => return None
      }
  }
  let rg = match m.get("range") {
    None => None
    Some(rv) =>
      match parse_directed_range_value(rv) {
        Some(r) => Some(r)
        None => return None
      }
  }
  Some((wt, rg))
}

///|
fn parse_cursor_request_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let verb = match m.get("verb") {
    None => "reading"
    Some(String("reading")) => "reading"
    Some(String("editing")) => "editing"
    Some(String("writing")) => "writing"
    _ => return None
  }
  let quote : String? = match m.get("quote") {
    None => None
    Some(String(q)) => if q.length() == 0 || q.length() > 4000 { return None } else { Some(q) }
    _ => return None
  }
  let doc_offset = match parse_non_neg_field_opt(m, "docOffset") {
    Ok(opt) => opt
    Err(_) => return None
  }
  let doc_end = match parse_non_neg_field_opt(m, "docEnd") {
    Ok(opt) => opt
    Err(_) => return None
  }
  match (doc_offset, doc_end) {
    (Some(s), Some(e)) => if e < s { return None }
    _ => ()
  }
  let (wt, rg) = match parse_window_and_range(m) {
    Some(pair) => pair
    None => return None
  }
  if quote is None && doc_offset is None && rg is None {
    return None
  }
  let obj_text : String? = match m.get("object") {
    None => None
    Some(String(s)) => {
      let t = trim_js_ws(s)
      if t.length() == 0 || s.length() > 160 {
        return None
      }
      Some(t)
    }
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  out["verb"] = Json::string(verb)
  match quote {
    Some(q) => out["quote"] = Json::string(q)
    None => ()
  }
  match doc_offset {
    Some(d) => out["docOffset"] = Json::number(d)
    None => ()
  }
  match doc_end {
    Some(e) => out["docEnd"] = Json::number(e)
    None => ()
  }
  match wt {
    Some(t) => out["windowToken"] = Json::object(t)
    None => ()
  }
  match rg {
    Some(r) => out["range"] = Json::object(r)
    None => ()
  }
  match obj_text {
    Some(o) => out["object"] = Json::string(o)
    None => ()
  }
  Some(out)
}

///|
fn parse_cross_source_span_value(v : Json) -> (String, Map[String, Json])? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let (source_kind, source_obj) = match m.get("source") {
    Some(sv) =>
      match parse_unified_ref_value(sv) {
        Some(pair) => pair
        None => return None
      }
    None => return None
  }
  let expected_rev = match m.get("expectedRevision") {
    Some(rv) =>
      match parse_non_neg_int_double(rv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let start_char = match m.get("startCharOffset") {
    Some(sv) =>
      match parse_non_neg_int_double(sv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let end_char = match m.get("endCharOffset") {
    Some(ev) =>
      match parse_non_neg_int_double(ev) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let quote = match m.get("quote") {
    Some(qv) =>
      match parse_bounded_text(qv, MAX_DOC_COMMENT_QUOTE_CHARS, true) {
        Some(q) => q
        None => return None
      }
    None => return None
  }
  let start_block = match parse_trimmed_id_opt(m, "startBlockId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let end_block = match parse_trimmed_id_opt(m, "endBlockId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  if source_kind == "flow" && start_block is None {
    return None
  }
  if source_kind == "page" && end_char < start_char {
    return None
  }
  if source_kind == "flow" {
    let same_block = match (start_block, end_block) {
      (_, None) => true
      (Some(sb), Some(eb)) => sb == eb
      _ => false
    }
    if same_block && end_char < start_char {
      return None
    }
  }
  let placement : Map[String, Json]? = match m.get("placement") {
    None => None
    Some(pv) => {
      if source_kind != "page" {
        return None
      }
      let pm = match json_obj(pv) {
        Some(x) => x
        None => return None
      }
      let bid = match pm.get("blockId") {
        Some(bv) =>
          match parse_bounded_text(bv, MAX_ID_LEN, false) {
            Some(s) => trim_js_ws(s)
            None => return None
          }
        None => return None
      }
      let tstart = match pm.get("tokenStart") {
        Some(tv) =>
          match parse_non_neg_int_double(tv) {
            Some(n) => n
            None => return None
          }
        None => return None
      }
      if bid.length() == 0 {
        return None
      }
      let pobj : Map[String, Json] = Map([])
      pobj["blockId"] = Json::string(bid)
      pobj["tokenStart"] = Json::number(tstart)
      Some(pobj)
    }
  }
  let out : Map[String, Json] = Map([])
  out["source"] = Json::object(source_obj)
  out["expectedRevision"] = Json::number(expected_rev)
  match start_block {
    Some(sb) => out["startBlockId"] = Json::string(sb)
    None => ()
  }
  out["startCharOffset"] = Json::number(start_char)
  match end_block {
    Some(eb) => out["endBlockId"] = Json::string(eb)
    None => ()
  }
  out["endCharOffset"] = Json::number(end_char)
  out["quote"] = Json::string(quote)
  match placement {
    Some(p) => out["placement"] = Json::object(p)
    None => ()
  }
  match m.get("passage") {
    Some(Object(pm)) =>
      match pm.get("kind") {
        Some(String("detached")) => {
          let dobj : Map[String, Json] = Map([])
          dobj["kind"] = Json::string("detached")
          out["passage"] = Json::object(dobj)
        }
        _ => ()
      }
    _ => ()
  }
  Some((source_kind, out))
}

///|
fn parse_optional_cross_source_spans(m : Map[String, Json]) -> Result[(Array[Json], Bool)?, Unit] {
  match m.get("sourceSpans") {
    None => Ok(None)
    Some(Array(arr)) => {
      if arr.length() == 0 || arr.length() > MAX_CROSS_SOURCE_COMMENT_SPANS {
        return Err(())
      }
      let out : Array[Json] = []
      let mut has_page = false
      for item in arr {
        match parse_cross_source_span_value(item) {
          Some((sk, obj)) => {
            if sk == "page" {
              has_page = true
            }
            out.push(Json::object(obj))
          }
          None => return Err(())
        }
      }
      Ok(Some((out, has_page)))
    }
    Some(_) => Err(())
  }
}

///|
fn apply_comment_author(raw : Map[String, Json], author_label : String, dst : Map[String, Json]) -> Unit {
  match raw.get("authorKind") {
    Some(String("agent")) => {
      dst["authorKind"] = Json::string("agent")
      dst["authorLabel"] = Json::string(author_label)
      match raw.get("authorInstanceId") {
        Some(iv) =>
          match parse_nullable_id(iv) {
            Some(StrId(inst)) => dst["authorInstanceId"] = Json::string(inst)
            _ => ()
          }
        None => ()
      }
    }
    _ => {
      dst["authorKind"] = Json::string("user")
      dst["authorLabel"] = Json::string(author_label)
    }
  }
}

///|
fn parse_comment_reply_value(v : Json) -> Json? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let id = match m.get("id") {
    Some(iv) =>
      match parse_bounded_text(iv, 128, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let body = match m.get("body") {
    Some(bv) =>
      match parse_bounded_text(bv, MAX_DOC_COMMENT_BODY_CHARS, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let author_label = match m.get("authorLabel") {
    Some(av) =>
      match parse_bounded_text(av, 160, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let created_at = match m.get("createdAt") {
    Some(cv) =>
      match parse_bounded_text(cv, 64, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["id"] = Json::string(id)
  out["body"] = Json::string(body)
  apply_comment_author(m, author_label, out)
  match m.get("authorKind") {
    Some(String("user")) =>
      match m.get("authorUserId") {
        Some(uv) =>
          match parse_nullable_id(uv) {
            Some(StrId(uid)) => out["authorUserId"] = Json::string(uid)
            _ => ()
          }
        None => ()
      }
    _ => ()
  }
  out["createdAt"] = Json::string(created_at)
  Some(Json::object(out))
}

///|
fn parse_comment_payload_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let char_start = match m.get("charStart") {
    Some(sv) =>
      match parse_non_neg_int_double(sv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let char_end = match m.get("charEnd") {
    Some(ev) =>
      match parse_non_neg_int_double(ev) {
        Some(n) => if n < char_start { return None } else { n }
        None => return None
      }
    None => return None
  }
  let end_chunk = match parse_trimmed_id_opt(m, "endChunkId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let end_char = match parse_non_neg_field_opt(m, "endCharOffset") {
    Ok(opt) => opt
    Err(_) => return None
  }
  let quote = match m.get("quote") {
    Some(qv) =>
      match parse_bounded_text(qv, MAX_DOC_COMMENT_QUOTE_CHARS, true) {
        Some(q) => q
        None => return None
      }
    None => return None
  }
  let body = match m.get("body") {
    Some(bv) =>
      match parse_bounded_text(bv, MAX_DOC_COMMENT_BODY_CHARS, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let author_label = match m.get("authorLabel") {
    Some(av) =>
      match parse_bounded_text(av, 160, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let created_at = match m.get("createdAt") {
    Some(cv) =>
      match parse_bounded_text(cv, 64, false) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let status = match m.get("status") {
    Some(String("resolved")) => "resolved"
    Some(String("resolving")) => "resolving"
    Some(String("open")) => "open"
    _ => return None
  }
  let resolved_at : String? = match m.get("resolvedAt") {
    None => None
    Some(rv) => parse_bounded_text(rv, 64, false)
  }
  let resolved_by : String? = match m.get("resolvedBy") {
    None => None
    Some(rb) => parse_bounded_text(rb, 160, false)
  }
  let replies : Array[Json] = []
  match m.get("replies") {
    Some(Array(arr)) => {
      let cap = if arr.length() < MAX_DOC_COMMENT_REPLIES { arr.length() } else { MAX_DOC_COMMENT_REPLIES }
      for i = 0; i < cap; i = i + 1 {
        match parse_comment_reply_value(arr[i]) {
          Some(r) => replies.push(r)
          None => ()
        }
      }
    }
    _ => ()
  }
  let source_spans_info = match parse_optional_cross_source_spans(m) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let cross_source = match m.get("crossSource") {
    Some(True) => true
    _ =>
      match source_spans_info {
        Some((_, has_page)) => has_page
        None => false
      }
  }
  let out : Map[String, Json] = Map([])
  match m.get("passage") {
    Some(Object(pm)) =>
      match pm.get("kind") {
        Some(String("detached")) => {
          let p : Map[String, Json] = Map([])
          p["kind"] = Json::string("detached")
          out["passage"] = Json::object(p)
        }
        Some(String("tree")) =>
          match (pm.get("from"), pm.get("to")) {
            (Some(fv), Some(tv)) =>
              match (parse_non_neg_int_double(fv), parse_non_neg_int_double(tv)) {
                (Some(f), Some(t)) =>
                  if t > f {
                    let p : Map[String, Json] = Map([])
                    p["kind"] = Json::string("tree")
                    p["from"] = Json::number(f)
                    p["to"] = Json::number(t)
                    out["passage"] = Json::object(p)
                  }
                _ => ()
              }
            _ => ()
          }
        _ => ()
      }
    _ => ()
  }
  out["charStart"] = Json::number(char_start)
  out["charEnd"] = Json::number(char_end)
  match end_chunk {
    Some(ec) => out["endChunkId"] = Json::string(ec)
    None => ()
  }
  match end_char {
    Some(eo) => out["endCharOffset"] = Json::number(eo)
    None => ()
  }
  out["quote"] = Json::string(quote)
  out["body"] = Json::string(body)
  out["status"] = Json::string(status)
  apply_comment_author(m, author_label, out)
  out["createdAt"] = Json::string(created_at)
  match resolved_at {
    Some(ra) => out["resolvedAt"] = Json::string(ra)
    None => ()
  }
  match resolved_by {
    Some(rb) => out["resolvedBy"] = Json::string(rb)
    None => ()
  }
  match source_spans_info {
    Some((spans, _)) => out["sourceSpans"] = Json::array(spans)
    None => ()
  }
  if cross_source {
    out["crossSource"] = Json::boolean(true)
  }
  out["replies"] = Json::array(replies)
  Some(out)
}

///|
fn parse_optional_block_endpoints(m : Map[String, Json], dst : Map[String, Json]) -> Bool? {
  let sb = match parse_trimmed_id_opt(m, "startBlockId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let sc = match parse_non_neg_field_opt(m, "startCharOffset") {
    Ok(opt) => opt
    Err(_) => return None
  }
  let eb = match parse_trimmed_id_opt(m, "endBlockId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let ec = match parse_non_neg_field_opt(m, "endCharOffset") {
    Ok(opt) => opt
    Err(_) => return None
  }
  if (sb is Some(_)) != (sc is Some(_)) {
    return None
  }
  if (eb is Some(_)) != (ec is Some(_)) {
    return None
  }
  let mut has_start = false
  match (sb, sc) {
    (Some(b), Some(c)) => {
      dst["startBlockId"] = Json::string(b)
      dst["startCharOffset"] = Json::number(c)
      has_start = true
    }
    _ => ()
  }
  match (eb, ec) {
    (Some(b), Some(c)) => {
      dst["endBlockId"] = Json::string(b)
      dst["endCharOffset"] = Json::number(c)
    }
    _ => ()
  }
  Some(has_start)
}

///|
fn is_valid_attachment_id(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  for i = 0; i < s.length(); i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 48 && c <= 57) ||
      (c >= 65 && c <= 90) ||
      (c >= 97 && c <= 122) ||
      c == 95 ||
      c == 45
    if !(ok) {
      return false
    }
  }
  true
}

///|
fn is_lower_hex_64(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    let ok = (c >= 48 && c <= 57) || (c >= 97 && c <= 102)
    if !(ok) {
      return false
    }
  }
  true
}

///|
fn parse_comment_input(m : Map[String, Json]) -> (String, Array[Json])? {
  let uploads_arr : Array[Json] = match m.get("attachments") {
    None => []
    Some(Null) => []
    Some(Array(arr)) => arr
    _ => return None
  }
  if uploads_arr.length() > 16 {
    return None
  }
  let attachments : Array[Json] = []
  let seen_ids : Map[String, Bool] = Map([])
  for item in uploads_arr {
    let im = match json_obj(item) {
      Some(x) => x
      None => return None
    }
    let att_id = match im.get("attachmentId") {
      Some(v) =>
        match parse_bounded_text(v, 128, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let intent_id = match im.get("intentId") {
      Some(v) =>
        match parse_bounded_text(v, 200, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let content_hash = match im.get("contentHash") {
      Some(v) =>
        match parse_bounded_text(v, 64, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let mime_type = match im.get("mimeType") {
      Some(v) =>
        match parse_bounded_text(v, 200, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let name = match im.get("name") {
      Some(v) =>
        match parse_bounded_text(v, 512, false) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    let enc_bytes = match im.get("encodedBytes") {
      Some(v) =>
        match parse_non_neg_int_double(v) {
          Some(n) => if n > 0.0 { n } else { return None }
          None => return None
        }
      None => return None
    }
    if !(is_valid_attachment_id(att_id)) || seen_ids.contains(att_id) || !(is_lower_hex_64(content_hash)) {
      return None
    }
    seen_ids[att_id] = true
    let aobj : Map[String, Json] = Map([])
    aobj["attachmentId"] = Json::string(att_id)
    aobj["intentId"] = Json::string(intent_id)
    aobj["contentHash"] = Json::string(content_hash)
    aobj["mimeType"] = Json::string(mime_type)
    aobj["name"] = Json::string(name)
    aobj["encodedBytes"] = Json::number(enc_bytes)
    attachments.push(Json::object(aobj))
  }
  let body = match m.get("body") {
    Some(bv) =>
      match parse_bounded_text(bv, MAX_DOC_COMMENT_BODY_CHARS, true) {
        Some(s) => trim_js_ws(s)
        None => return None
      }
    None => return None
  }
  if body.length() == 0 && attachments.length() == 0 {
    return None
  }
  Some((body, attachments))
}

///|
fn parse_comment_create_request_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let (body, attachments) = match parse_comment_input(m) {
    Some(pair) => pair
    None => return None
  }
  let quote : String? = match m.get("quote") {
    None => None
    Some(qv) =>
      match parse_bounded_text(qv, MAX_DOC_COMMENT_QUOTE_CHARS, false) {
        Some(q) => Some(q)
        None => return None
      }
  }
  let doc_start = match parse_non_neg_field_opt(m, "docStart") {
    Ok(opt) => opt
    Err(_) => return None
  }
  let doc_end = match parse_non_neg_field_opt(m, "docEnd") {
    Ok(opt) => opt
    Err(_) => return None
  }
  match doc_end {
    Some(e) => {
      let base = match doc_start {
        Some(s) => s
        None => 0.0
      }
      if e < base {
        return None
      }
    }
    None => ()
  }
  let (wt, rg) = match parse_window_and_range(m) {
    Some(pair) => pair
    None => return None
  }
  let block_ep : Map[String, Json] = Map([])
  let has_start_block = match parse_optional_block_endpoints(m, block_ep) {
    Some(hs) => hs
    None => return None
  }
  let source_spans_info = match parse_optional_cross_source_spans(m) {
    Ok(opt) => opt
    Err(_) => return None
  }
  if quote is None && doc_start is None && rg is None && !(has_start_block) && source_spans_info is None {
    return None
  }
  let ctx_map : Map[String, Json] = Map([])
  if !(apply_patch_context(m, ctx_map)) {
    return None
  }
  let out : Map[String, Json] = Map([])
  match quote {
    Some(q) => out["quote"] = Json::string(q)
    None => ()
  }
  match doc_start {
    Some(ds) => out["docStart"] = Json::number(ds)
    None => ()
  }
  match doc_end {
    Some(de) => out["docEnd"] = Json::number(de)
    None => ()
  }
  match wt {
    Some(t) => out["windowToken"] = Json::object(t)
    None => ()
  }
  match rg {
    Some(r) => out["range"] = Json::object(r)
    None => ()
  }
  for k, val in block_ep {
    out[k] = val
  }
  match source_spans_info {
    Some((spans, _)) => out["sourceSpans"] = Json::array(spans)
    None => ()
  }
  for k, val in ctx_map {
    out[k] = val
  }
  out["body"] = Json::string(body)
  if attachments.length() > 0 {
    out["attachments"] = Json::array(attachments)
  }
  Some(out)
}

///|
fn parse_comment_update_request_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let action = match m.get("action") {
    Some(String(a)) => a
    _ => return None
  }
  if action == "resolve" || action == "resolving" || action == "reopen" {
    let out : Map[String, Json] = Map([])
    out["action"] = Json::string(action)
    return Some(out)
  }
  if action == "delete" {
    match m.get("source") {
      Some(String("annotation")) => {
        let ver = match m.get("version") {
          Some(vv) =>
            match parse_non_neg_int_double(vv) {
              Some(n) => if n > 0.0 { n } else { return None }
              None => return None
            }
          None => return None
        }
        let out : Map[String, Json] = Map([])
        out["action"] = Json::string("delete")
        out["source"] = Json::string("annotation")
        out["version"] = Json::number(ver)
        return Some(out)
      }
      Some(String("message")) => {
        let arr = match m.get("entries") {
          Some(Array(a)) => a
          _ => return None
        }
        if arr.length() == 0 || arr.length() > MAX_DOC_COMMENT_REPLIES + 1 {
          return None
        }
        let entries : Array[Json] = []
        for entry in arr {
          let em = match json_obj(entry) {
            Some(x) => x
            None => return None
          }
          let id = match em.get("id") {
            Some(iv) =>
              match parse_nullable_id(iv) {
                Some(StrId(s)) => s
                _ => return None
              }
            None => return None
          }
          let ver = match em.get("version") {
            Some(vv) =>
              match parse_non_neg_int_double(vv) {
                Some(n) => if n > 0.0 { n } else { return None }
                None => return None
              }
            None => return None
          }
          let eobj : Map[String, Json] = Map([])
          eobj["id"] = Json::string(id)
          eobj["version"] = Json::number(ver)
          entries.push(Json::object(eobj))
        }
        let out : Map[String, Json] = Map([])
        out["action"] = Json::string("delete")
        out["source"] = Json::string("message")
        out["entries"] = Json::array(entries)
        return Some(out)
      }
      _ => return None
    }
  }
  if action == "reply" {
    let (body, attachments) = match parse_comment_input(m) {
      Some(pair) => pair
      None => return None
    }
    let out : Map[String, Json] = Map([])
    out["action"] = Json::string("reply")
    out["body"] = Json::string(body)
    if attachments.length() > 0 {
      out["attachments"] = Json::array(attachments)
    }
    return Some(out)
  }
  if action == "crystallize" {
    let out : Map[String, Json] = Map([])
    out["action"] = Json::string("crystallize")
    match m.get("to") {
      None => return Some(out)
      Some(tv) =>
        match parse_bounded_text(tv, 160, false) {
          Some(s) => {
            let t = trim_js_ws(s)
            if t.length() == 0 {
              return None
            }
            out["to"] = Json::string(t)
            return Some(out)
          }
          None => return None
        }
    }
  }
  None
}

///|
fn parse_attachment_restore_entry(v : Json) -> Json? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let block_id = match parse_trimmed_id_opt(m, "blockId", MAX_ID_LEN) {
    Ok(Some(s)) => s
    _ => return None
  }
  let id = match parse_trimmed_id_opt(m, "id", MAX_ID_LEN) {
    Ok(Some(s)) => s
    _ => return None
  }
  let object_key = match parse_trimmed_id_opt(m, "objectKey", 2000) {
    Ok(Some(s)) => s
    _ => return None
  }
  let content_hash = match parse_trimmed_id_opt(m, "contentHash", 128) {
    Ok(Some(s)) => s
    _ => return None
  }
  let size = match m.get("size") {
    Some(sv) =>
      match parse_non_neg_int_double(sv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let mime_type = match parse_trimmed_id_opt(m, "mimeType", 300) {
    Ok(Some(s)) => s
    _ => return None
  }
  let name = match parse_trimmed_id_opt(m, "name", 1000) {
    Ok(Some(s)) => s
    _ => return None
  }
  let slot : Double? = match m.get("slot") {
    None => None
    Some(sv) =>
      match parse_non_neg_int_double(sv) {
        Some(n) => if n > 0.0 { Some(n) } else { return None }
        None => return None
      }
  }
  let out : Map[String, Json] = Map([])
  out["blockId"] = Json::string(block_id)
  out["id"] = Json::string(id)
  out["objectKey"] = Json::string(object_key)
  out["contentHash"] = Json::string(content_hash)
  out["size"] = Json::number(size)
  out["mimeType"] = Json::string(mime_type)
  out["name"] = Json::string(name)
  match slot {
    Some(s) => out["slot"] = Json::number(s)
    None => ()
  }
  Some(Json::object(out))
}

///|
fn parse_transaction_span_common(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let (source_kind, source_obj) = match m.get("source") {
    Some(sv) =>
      match parse_unified_ref_value(sv) {
        Some(pair) => pair
        None => return None
      }
    None => return None
  }
  let expected_rev = match m.get("expectedRevision") {
    Some(rv) =>
      match parse_non_neg_int_double(rv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let from_pos = match m.get("from") {
    Some(fv) =>
      match parse_non_neg_int_double(fv) {
        Some(n) => n
        None => return None
      }
    None => return None
  }
  let to_pos = match m.get("to") {
    Some(tv) =>
      match parse_non_neg_int_double(tv) {
        Some(n) => if n < from_pos { return None } else { n }
        None => return None
      }
    None => return None
  }
  let expected_text = match m.get("expectedText") {
    Some(ev) =>
      match parse_bounded_text(ev, MAX_PATCH_TEXT_CHARS, true) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let placement_id = match parse_trimmed_id_opt(m, "placementId", MAX_ID_LEN) {
    Ok(opt) => opt
    Err(_) => return None
  }
  let placement : Map[String, Json]? = match m.get("placement") {
    None => None
    Some(pv) => {
      if source_kind != "page" {
        return None
      }
      let pm = match json_obj(pv) {
        Some(x) => x
        None => return None
      }
      let bid = match pm.get("blockId") {
        Some(bv) =>
          match parse_nullable_id(bv) {
            Some(StrId(s)) => s
            _ => return None
          }
        None => return None
      }
      let tstart = match pm.get("tokenStart") {
        Some(tv) =>
          match parse_non_neg_int_double(tv) {
            Some(n) => n
            None => return None
          }
        None => return None
      }
      let host = match pm.get("windowToken") {
        Some(wv) =>
          match parse_window_token_value(wv) {
            Some(t) => t
            None => return None
          }
        None => return None
      }
      match host.get("firstBlockId") {
        Some(String(fb)) => if fb.length() == 0 { return None }
        _ => return None
      }
      let pobj : Map[String, Json] = Map([])
      pobj["windowToken"] = Json::object(host)
      pobj["blockId"] = Json::string(bid)
      pobj["tokenStart"] = Json::number(tstart)
      Some(pobj)
    }
  }
  let wt : Map[String, Json]? = match m.get("windowToken") {
    None => None
    Some(wv) =>
      match parse_window_token_value(wv) {
        Some(t) => Some(t)
        None => return None
      }
  }
  let block_ep : Map[String, Json] = Map([])
  if parse_optional_block_endpoints(m, block_ep) is None {
    return None
  }
  let remove_att_ids : Array[Json] = []
  match m.get("removeAttachmentIds") {
    None => ()
    Some(Array(arr)) => {
      if source_kind != "flow" || arr.length() > MAX_SPAN_REMOVE_ATTACHMENTS {
        return None
      }
      let seen : Map[String, Bool] = Map([])
      for raw_id in arr {
        let aid = match parse_bounded_text(raw_id, MAX_ID_LEN, false) {
          Some(s) => trim_js_ws(s)
          None => return None
        }
        if aid.length() == 0 {
          return None
        }
        if !(seen.contains(aid)) {
          seen[aid] = true
          remove_att_ids.push(Json::string(aid))
        }
      }
    }
    _ => return None
  }
  let append_at_tail : Bool = match m.get("appendAtTail") {
    None => false
    Some(True) => if source_kind != "flow" { return None } else { true }
    Some(False) => false
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  out["source"] = Json::object(source_obj)
  match placement_id {
    Some(pid) => out["placementId"] = Json::string(pid)
    None => ()
  }
  match placement {
    Some(p) => out["placement"] = Json::object(p)
    None => ()
  }
  out["expectedRevision"] = Json::number(expected_rev)
  out["from"] = Json::number(from_pos)
  out["to"] = Json::number(to_pos)
  match wt {
    Some(t) => out["windowToken"] = Json::object(t)
    None => ()
  }
  for k, val in block_ep {
    out[k] = val
  }
  if remove_att_ids.length() > 0 {
    out["removeAttachmentIds"] = Json::array(remove_att_ids)
  }
  if append_at_tail {
    out["appendAtTail"] = Json::boolean(true)
  }
  out["expectedText"] = Json::string(expected_text)
  Some(out)
}

///|
fn parse_transaction_request_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let op_id = match parse_trimmed_id_opt(m, "opId", 200) {
    Ok(Some(s)) => s
    _ => return None
  }
  let insert_text = match m.get("insertText") {
    Some(iv) =>
      match parse_bounded_text(iv, MAX_PATCH_TEXT_CHARS, true) {
        Some(s) => s
        None => return None
      }
    None => return None
  }
  let raw_spans = match m.get("spans") {
    Some(Array(a)) => a
    _ => return None
  }
  if raw_spans.length() == 0 || raw_spans.length() > MAX_TRANSACTION_SPANS {
    return None
  }
  let spans : Array[Json] = []
  for item in raw_spans {
    match parse_transaction_span_common(item) {
      Some(sp) => spans.push(Json::object(sp))
      None => return None
    }
  }
  let out : Map[String, Json] = Map([])
  out["opId"] = Json::string(op_id)
  out["spans"] = Json::array(spans)
  out["insertText"] = Json::string(insert_text)
  Some(out)
}

///|
fn parse_transaction_undo_request_value(v : Json) -> Map[String, Json]? {
  let m = match json_obj(v) {
    Some(x) => x
    None => return None
  }
  let op_id = match parse_trimmed_id_opt(m, "opId", 200) {
    Ok(Some(s)) => s
    _ => return None
  }
  let undo_m = match m.get("undo") {
    Some(uv) =>
      match json_obj(uv) {
        Some(x) => x
        None => return None
      }
    None => return None
  }
  let txg_id = match parse_trimmed_id_opt(undo_m, "transactionGroupId", 200) {
    Ok(Some(s)) => s
    _ => return None
  }
  let raw_inv = match undo_m.get("inverseSpans") {
    Some(Array(a)) => a
    _ => return None
  }
  if raw_inv.length() == 0 || raw_inv.length() > MAX_TRANSACTION_SPANS {
    return None
  }
  let inverse_spans : Array[Json] = []
  for item in raw_inv {
    let im = match json_obj(item) {
      Some(x) => x
      None => return None
    }
    let common = match parse_transaction_span_common(item) {
      Some(c) => c
      None => return None
    }
    let restore_text = match im.get("restoreText") {
      Some(rv) =>
        match parse_bounded_text(rv, MAX_PATCH_TEXT_CHARS, true) {
          Some(s) => s
          None => return None
        }
      None => return None
    }
    common["restoreText"] = Json::string(restore_text)
    match im.get("restoreAttachments") {
      None => ()
      Some(Array(arr)) => {
        if arr.length() > MAX_SPAN_REMOVE_ATTACHMENTS {
          return None
        }
        let restored : Array[Json] = []
        for re in arr {
          match parse_attachment_restore_entry(re) {
            Some(entry) => restored.push(entry)
            None => return None
          }
        }
        if restored.length() > 0 {
          common["restoreAttachments"] = Json::array(restored)
        }
      }
      _ => return None
    }
    inverse_spans.push(Json::object(common))
  }
  let undo_out : Map[String, Json] = Map([])
  undo_out["transactionGroupId"] = Json::string(txg_id)
  undo_out["inverseSpans"] = Json::array(inverse_spans)
  let out : Map[String, Json] = Map([])
  out["opId"] = Json::string(op_id)
  out["undo"] = Json::object(undo_out)
  Some(out)
}

///|
fn run_json_validator(raw_json : String, f : (Json) -> Map[String, Json]?) -> String? {
  if raw_json.length() == 0 {
    return None
  }
  let parsed = try Ok(@json.parse(raw_json)) catch { _ => Err(()) }
  match parsed {
    Ok(v) =>
      match f(v) {
        Some(obj) => Some(Json::object(obj).stringify())
        None => None
      }
    Err(_) => None
  }
}

///|
#export_name("validateDocumentWindowTokenJson")
pub fn validate_document_window_token_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_window_token_value)
}

///|
#export_name("validateUnifiedDocumentRefJson")
pub fn validate_unified_document_ref_json(raw_json : String) -> String? {
  run_json_validator(raw_json, fn(v) {
    match parse_unified_ref_value(v) {
      Some((_, obj)) => Some(obj)
      None => None
    }
  })
}

///|
#export_name("validateDocumentEndpointJson")
pub fn validate_document_endpoint_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_endpoint_value)
}

///|
#export_name("validateDirectedDocumentRangeJson")
pub fn validate_directed_document_range_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_directed_range_value)
}

///|
#export_name("validateChannelDocumentPatchRequestJson")
pub fn validate_channel_document_patch_request_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_patch_request_value)
}

///|
#export_name("validateChannelDocumentCursorRequestJson")
pub fn validate_channel_document_cursor_request_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_cursor_request_value)
}

///|
#export_name("validateCrossSourceCommentSpanJson")
pub fn validate_cross_source_comment_span_json(raw_json : String) -> String? {
  run_json_validator(raw_json, fn(v) {
    match parse_cross_source_span_value(v) {
      Some((_, obj)) => Some(obj)
      None => None
    }
  })
}

///|
#export_name("validateChannelDocumentCommentPayloadJson")
pub fn validate_channel_document_comment_payload_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_comment_payload_value)
}

///|
#export_name("validateChannelDocumentCommentCreateRequestJson")
pub fn validate_channel_document_comment_create_request_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_comment_create_request_value)
}

///|
#export_name("validateChannelDocumentCommentUpdateRequestJson")
pub fn validate_channel_document_comment_update_request_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_comment_update_request_value)
}

///|
#export_name("validateDocumentTransactionRequestJson")
pub fn validate_document_transaction_request_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_transaction_request_value)
}

///|
#export_name("validateDocumentTransactionUndoRequestJson")
pub fn validate_document_transaction_undo_request_json(raw_json : String) -> String? {
  run_json_validator(raw_json, parse_transaction_undo_request_value)
}

///|
fn parse_fence_open_marker(line : String) -> (String, Int)? {
  let n = line.length()
  let mut idx = 0
  let mut indent = 0
  while indent < 3 && idx < n && is_ascii_space_or_tab(line.code_unit_at(idx).to_int()) {
    idx = idx + 1
    indent = indent + 1
  }
  if idx >= n {
    return None
  }
  let ch = line.code_unit_at(idx).to_int()
  if ch != 96 && ch != 126 {
    return None
  }
  let start = idx
  while idx < n && line.code_unit_at(idx).to_int() == ch {
    idx = idx + 1
  }
  let run_len = idx - start
  if run_len < 3 {
    return None
  }
  Some((if ch == 96 { "`" } else { "~" }, run_len))
}

///|
fn parse_atx_heading_line(line : String) -> (Int, String)? {
  let n = line.length()
  let mut idx = 0
  let mut indent = 0
  while indent < 3 && idx < n && is_ascii_space_or_tab(line.code_unit_at(idx).to_int()) {
    idx = idx + 1
    indent = indent + 1
  }
  let hash_start = idx
  while idx < n && idx - hash_start < 6 && line.code_unit_at(idx).to_int() == 35 {
    idx = idx + 1
  }
  let level = idx - hash_start
  if level == 0 || idx >= n || !(is_ascii_space_or_tab(line.code_unit_at(idx).to_int())) {
    return None
  }
  while idx < n && is_ascii_space_or_tab(line.code_unit_at(idx).to_int()) {
    idx = idx + 1
  }
  let mut end = n
  while end > idx && line.code_unit_at(end - 1).to_int() == 35 {
    end = end - 1
  }
  while end > idx && is_ascii_space_or_tab(line.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  let title = trim_js_ws(line.unsafe_substring(start=idx, end~))
  if title.length() == 0 {
    return None
  }
  Some((level, title))
}

///|
#export_name("scanMarkdownHeadingStep")
pub fn scan_markdown_heading_step(
  raw_line : String,
  active_fence_char : String?,
  active_fence_len : Int,
) -> ScannedHeadingStep {
  let n = raw_line.length()
  let line = if n > 0 && raw_line.code_unit_at(n - 1).to_int() == 13 {
    raw_line.unsafe_substring(start=0, end=n - 1)
  } else {
    raw_line
  }
  match parse_fence_open_marker(line) {
    Some((fchar, flen)) =>
      match active_fence_char {
        None =>
          {
            matched: false,
            level: 0,
            title: "",
            lineLength: 0,
            nextFenceChar: Some(fchar),
            nextFenceLen: flen,
          }
        Some(cur_char) =>
          if fchar == cur_char && flen >= active_fence_len && trim_js_ws(line).length() == flen {
            {
              matched: false,
              level: 0,
              title: "",
              lineLength: 0,
              nextFenceChar: None,
              nextFenceLen: 0,
            }
          } else {
            {
              matched: false,
              level: 0,
              title: "",
              lineLength: 0,
              nextFenceChar: active_fence_char,
              nextFenceLen: active_fence_len,
            }
          }
      }
    None =>
      match active_fence_char {
        Some(_) =>
          {
            matched: false,
            level: 0,
            title: "",
            lineLength: 0,
            nextFenceChar: active_fence_char,
            nextFenceLen: active_fence_len,
          }
        None =>
          match parse_atx_heading_line(line) {
            Some((level, title)) =>
              {
                matched: true,
                level,
                title,
                lineLength: line.length(),
                nextFenceChar: None,
                nextFenceLen: 0,
              }
            None =>
              {
                matched: false,
                level: 0,
                title: "",
                lineLength: 0,
                nextFenceChar: None,
                nextFenceLen: 0,
              }
          }
      }
  }
}

///|
#export_name("extractChannelDocumentOutlineMbt")
pub fn extract_channel_document_outline_mbt(text : String) -> FixedArray[ExtractedOutlineHeading] {
  if text.length() == 0 {
    return []
  }
  let headings : Array[ExtractedOutlineHeading] = []
  let mut active_char : String? = None
  let mut active_len = 0
  let n = text.length()
  let mut offset = 0
  while offset <= n {
    let mut nl = -1
    let mut i = offset
    while i < n {
      if text.code_unit_at(i).to_int() == 10 {
        nl = i
        break
      }
      i = i + 1
    }
    let line_end = if nl == -1 { n } else { nl }
    let raw_line = text.unsafe_substring(start=offset, end=line_end)
    let step = scan_markdown_heading_step(raw_line, active_char, active_len)
    active_char = step.nextFenceChar
    active_len = step.nextFenceLen
    if step.matched {
      headings.push({
        level: step.level,
        title: step.title,
        docOffset: offset,
        docEnd: offset + step.lineLength,
      })
    }
    if nl == -1 {
      break
    }
    offset = nl + 1
  }
  FixedArray::from_array(headings)
}

///|
fn strip_markdown_links(src : String, bang : Bool) -> String {
  let n = src.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let can_start = if bang {
      src.code_unit_at(i).to_int() == 33 && i + 1 < n && src.code_unit_at(i + 1).to_int() == 91
    } else {
      src.code_unit_at(i).to_int() == 91
    }
    if can_start {
      let open_b = if bang { i + 1 } else { i }
      let mut j = open_b + 1
      let mut close_b = -1
      let mut bad_bracket = false
      while j < n {
        let c = src.code_unit_at(j).to_int()
        if c == 91 {
          bad_bracket = true
          break
        }
        if c == 93 {
          close_b = j
          break
        }
        j = j + 1
      }
      if !(bad_bracket) &&
        close_b >= 0 &&
        (bang || close_b > open_b + 1) &&
        close_b + 1 < n &&
        src.code_unit_at(close_b + 1).to_int() == 40 {
        let mut k = close_b + 2
        let mut close_p = -1
        let mut bad_paren = false
        while k < n {
          let c = src.code_unit_at(k).to_int()
          if c == 40 {
            bad_paren = true
            break
          }
          if c == 41 {
            close_p = k
            break
          }
          k = k + 1
        }
        if !(bad_paren) && close_p >= 0 {
          sb.write_string(src.unsafe_substring(start=open_b + 1, end=close_b))
          i = close_p + 1
          continue
        }
      }
    }
    sb.write_string(src.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  sb.to_string()
}

///|
fn strip_symmetric_delim(src : String, ch_code : Int, delim_len : Int) -> String {
  let n = src.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let mut matches_open = i + delim_len <= n
    if matches_open {
      for d = 0; d < delim_len; d = d + 1 {
        if src.code_unit_at(i + d).to_int() != ch_code {
          matches_open = false
          break
        }
      }
    }
    if matches_open {
      let content_start = i + delim_len
      let mut j = content_start
      let mut close_at = -1
      while j + delim_len <= n {
        let c = src.code_unit_at(j).to_int()
        if c == ch_code {
          if delim_len == 1 {
            close_at = j
            break
          } else if src.code_unit_at(j + 1).to_int() == ch_code {
            close_at = j
            break
          } else {
            break
          }
        }
        j = j + 1
      }
      if close_at > content_start {
        sb.write_string(src.unsafe_substring(start=content_start, end=close_at))
        i = close_at + delim_len
        continue
      }
    }
    sb.write_string(src.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  sb.to_string()
}

///|
fn is_em_after_boundary(c : Int) -> Bool {
  is_js_ws_code(c) || c == 41 || c == 46 || c == 44 || c == 33 || c == 63 || c == 58 || c == 59
}

///|
fn strip_single_star_emphasis(src : String) -> String {
  let n = src.length()
  let sb = StringBuilder()
  let mut i = 0
  while i < n {
    let c = src.code_unit_at(i).to_int()
    let prev_ok = i == 0 ||
      is_js_ws_code(src.code_unit_at(i - 1).to_int()) ||
      src.code_unit_at(i - 1).to_int() == 40
    if c == 42 && prev_ok {
      let mut j = i + 1
      let mut close_at = -1
      while j < n {
        if src.code_unit_at(j).to_int() == 42 {
          close_at = j
          break
        }
        j = j + 1
      }
      if close_at > i + 1 {
        let next_ok = close_at + 1 == n ||
          is_em_after_boundary(src.code_unit_at(close_at + 1).to_int())
        if next_ok {
          sb.write_string(src.unsafe_substring(start=i + 1, end=close_at))
          i = close_at + 1
          continue
        }
      }
    }
    sb.write_string(src.unsafe_substring(start=i, end=i + 1))
    i = i + 1
  }
  sb.to_string()
}

///|
#export_name("plainOutlineHeadingText")
pub fn plain_outline_heading_text(raw : String) -> String {
  let s1 = strip_markdown_links(raw, true)
  let s2 = strip_markdown_links(s1, false)
  let s3 = strip_symmetric_delim(s2, 96, 1)
  let s4 = strip_symmetric_delim(s3, 42, 2)
  let s5 = strip_symmetric_delim(s4, 95, 2)
  let s6 = strip_symmetric_delim(s5, 126, 2)
  let s7 = strip_single_star_emphasis(s6)
  collapse_ws_and_trim(s7)
}

///|
fn is_word_boundary_char(c : Int) -> Bool {
  !(
    (c >= 48 && c <= 57) ||
    (c >= 65 && c <= 90) ||
    (c >= 97 && c <= 122) ||
    c == 95,
  )
}

///|
fn starts_with_comment_or_norn_fence(body : String) -> Bool {
  let n = body.length()
  let mut idx = 0
  while idx < n && is_ascii_space_or_tab(body.code_unit_at(idx).to_int()) {
    idx = idx + 1
  }
  let rest = body.unsafe_substring(start=idx, end=n)
  if rest.has_prefix("```comment") {
    return rest.length() == 10 || is_word_boundary_char(rest.code_unit_at(10).to_int())
  }
  if rest.has_prefix("```norn") {
    return rest.length() == 7 || is_word_boundary_char(rest.code_unit_at(7).to_int())
  }
  false
}

///|
#export_name("isOutlineEligibleChannelBodyMbt")
pub fn is_outline_eligible_channel_body_mbt(body : String, metadata_json : String) -> Bool {
  if body.length() == 0 || starts_with_comment_or_norn_fence(body) {
    return false
  }
  if metadata_json.length() > 0 {
    let parsed = try Ok(@json.parse(metadata_json)) catch { _ => Err(()) }
    match parsed {
      Ok(Object(m)) => {
        match m.get("provenance") {
          Some(String("system_fact")) => return false
          _ => ()
        }
        match m.get("isEvent") {
          Some(True) => return false
          _ => ()
        }
        match m.get("channelActivity") {
          Some(Object(_)) => return false
          _ => ()
        }
      }
      _ => ()
    }
  }
  true
}
