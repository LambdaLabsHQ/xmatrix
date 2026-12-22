///|
const MAX_INLINE_COMMENT_QUOTE_CHARS_MBT : Int = 240

///|
const MAX_INLINE_COMMENT_BODY_CHARS_MBT : Int = 16000

///|
const MAX_INLINE_COMMENT_CONTEXT_CHARS_MBT : Int = 400

///|
pub(all) struct RawParsedInlineComment {
  target_message_id : String
  quote : String
  has_range : Bool
  range_start : Int
  range_end : Int
  status : String
  content : String
}

///|
pub(all) struct RawCommentReplyOrderInput {
  a_has_seq : Bool
  a_seq : Double
  a_has_time : Bool
  a_time_ms : Double
  b_has_seq : Bool
  b_seq : Double
  b_has_time : Bool
  b_time_ms : Double
  id_cmp : Int
}

///|
pub(all) struct RawResolverCandidate {
  id : String
  label : String
  agent_name : String
  status : String
  is_addressable : Bool
  is_live : Bool
}

///|
pub(all) struct RawCommentAuthor {
  sender_kind : String
  sender_instance_id : String
  author : String
}

///|
pub(all) struct RawListedAgent {
  name : String
  status : String
  is_live : Bool
}

///|
pub(all) struct RawClassifiedCrystallizeTarget {
  ok : Bool
  mode : String
  resolver_name : String?
  is_auto : Bool
  error : String
}

///|
#export_name("sanitizeInlineCommentQuoteMbt")
pub fn sanitize_inline_comment_quote_mbt(raw : String) -> String {
  // Collapse whitespace runs to single space, replace runs of backticks with single `'`, trim.
  let n = raw.length()
  let sb = StringBuilder()
  let mut i = 0
  let mut pending_space = false
  let mut wrote_any = false
  while i < n {
    let c = raw.code_unit_at(i).to_int()
    if is_js_ws_code(c) {
      if wrote_any {
        pending_space = true
      }
      i = i + 1
    } else if c == 96 {
      if pending_space {
        sb.write_char(' ')
        pending_space = false
      }
      while i < n && raw.code_unit_at(i).to_int() == 96 {
        i = i + 1
      }
      sb.write_char('\'')
      wrote_any = true
    } else {
      if pending_space {
        sb.write_char(' ')
        pending_space = false
      }
      let start = i
      i = i + 1
      while i < n {
        let nc = raw.code_unit_at(i).to_int()
        if is_js_ws_code(nc) || nc == 96 {
          break
        }
        i = i + 1
      }
      sb.write_string(raw.unsafe_substring(start~, end=i))
      wrote_any = true
    }
  }
  let collapsed = sb.to_string()
  if collapsed.length() <= MAX_INLINE_COMMENT_QUOTE_CHARS_MBT {
    return collapsed
  }
  trim_js_ws_end(
    collapsed.unsafe_substring(start=0, end=MAX_INLINE_COMMENT_QUOTE_CHARS_MBT - 1),
  ) +
  "…"
}

///|
fn parse_anchor_range_str(value : String) -> (Bool, Int, Int) {
  let colon = index_of_code_unit(value, 58, 0)
  if colon <= 0 || colon + 1 >= value.length() {
    return (false, 0, 0)
  }
  let left = value.unsafe_substring(start=0, end=colon)
  let right = value.unsafe_substring(start=colon + 1, end=value.length())
  match (parse_non_neg_safe_int_str(left), parse_non_neg_safe_int_str(right)) {
    (Some(s), Some(e)) =>
      if e > s { (true, s, e) } else { (false, 0, 0) }
    _ => (false, 0, 0)
  }
}

///|
fn is_valid_comment_status(s : String) -> Bool {
  s == "open" || s == "resolving" || s == "resolved"
}

///|
#export_name("parseInlineCommentBlockMbt")
pub fn parse_inline_comment_block_mbt(body : String) -> RawParsedInlineComment? {
  if !starts_with_at(body, "```comment", 0) {
    return None
  }
  let n = body.length()
  let mut pos = 10
  while pos < n &&
    (body.code_unit_at(pos).to_int() == 32 || body.code_unit_at(pos).to_int() == 9) {
    pos = pos + 1
  }
  if pos < n && body.code_unit_at(pos).to_int() == 13 {
    pos = pos + 1
  }
  if pos >= n || body.code_unit_at(pos).to_int() != 10 {
    return None
  }
  let header_start = pos + 1
  // Scan forward for closing `\r?\n```(?:[ \t]*\r?\n|$)`
  let mut scan = header_start
  let mut header_end = -1
  let mut after_fence = -1
  while scan <= n {
    // Check if current line starts with ```
    if starts_with_at(body, "```", scan) && scan > header_start {
      let prev_nl = scan - 1
      if body.code_unit_at(prev_nl).to_int() == 10 {
        let mut t = scan + 3
        while t < n &&
          (body.code_unit_at(t).to_int() == 32 || body.code_unit_at(t).to_int() == 9) {
          t = t + 1
        }
        let valid_end = if t == n {
          after_fence = n
          true
        } else if body.code_unit_at(t).to_int() == 10 {
          after_fence = t + 1
          true
        } else if body.code_unit_at(t).to_int() == 13 &&
          t + 1 < n &&
          body.code_unit_at(t + 1).to_int() == 10 {
          after_fence = t + 2
          true
        } else {
          false
        }
        if valid_end {
          header_end = if prev_nl > header_start &&
            body.code_unit_at(prev_nl - 1).to_int() == 13 {
            prev_nl - 1
          } else {
            prev_nl
          }
          break
        }
      }
    }
    let next_nl = index_of_code_unit(body, 10, scan)
    if next_nl < 0 {
      break
    }
    scan = next_nl + 1
  }
  if header_end < 0 {
    return None
  }
  let header_text = body.unsafe_substring(start=header_start, end=header_end)
  let mut target_message_id = ""
  let mut quote = ""
  let mut has_range = false
  let mut range_start = 0
  let mut range_end = 0
  let mut status = "open"
  for raw_line in split_lines_crlf(header_text) {
    let colon = index_of_code_unit(raw_line, 58, 0)
    if colon <= 0 {
      continue
    }
    let key = to_lower_str(trim_js_ws(raw_line.unsafe_substring(start=0, end=colon)))
    let value = trim_js_ws(
      raw_line.unsafe_substring(start=colon + 1, end=raw_line.length()),
    )
    if key == "target" {
      target_message_id = value
    } else if key == "quote" {
      quote = value
    } else if key == "range" {
      let (ok, s, e) = parse_anchor_range_str(value)
      has_range = ok
      range_start = s
      range_end = e
    } else if key == "status" && is_valid_comment_status(value) {
      status = value
    }
  }
  if target_message_id.length() == 0 {
    return None
  }
  // Strip leading `^\r?\n+` from content
  let mut c_start = after_fence
  if c_start < n && body.code_unit_at(c_start).to_int() == 13 &&
    c_start + 1 < n && body.code_unit_at(c_start + 1).to_int() == 10 {
    c_start = c_start + 2
  }
  while c_start < n && body.code_unit_at(c_start).to_int() == 10 {
    c_start = c_start + 1
  }
  let content = body.unsafe_substring(start=c_start, end=n)
  Some({
    target_message_id,
    quote,
    has_range,
    range_start,
    range_end,
    status,
    content,
  })
}

///|
#export_name("formatInlineCommentBlockMbt")
pub fn format_inline_comment_block_mbt(
  target_message_id : String,
  quote : String,
  has_range : Bool,
  range_start : Int,
  range_end : Int,
  status : String,
  content : String,
) -> String {
  let target = trim_js_ws(target_message_id)
  let clean_quote = if quote.length() > 0 {
    sanitize_inline_comment_quote_mbt(quote)
  } else {
    ""
  }
  let eff_status = if status.length() > 0 { status } else { "open" }
  let sb = StringBuilder()
  sb.write_string("```comment\ntarget: ")
  sb.write_string(target)
  if clean_quote.length() > 0 {
    sb.write_string("\nquote: ")
    sb.write_string(clean_quote)
  }
  if has_range && range_end > range_start {
    sb.write_string("\nrange: ")
    sb.write_string(range_start.to_string())
    sb.write_char(':')
    sb.write_string(range_end.to_string())
  }
  if eff_status == "resolving" || eff_status == "resolved" {
    sb.write_string("\nstatus: ")
    sb.write_string(eff_status)
  }
  sb.write_string("\n```")
  let body = trim_js_ws(content)
  if body.length() > 0 {
    sb.write_char('\n')
    sb.write_string(body)
  }
  sb.to_string()
}

///|
#export_name("withInlineCommentStatusMbt")
pub fn with_inline_comment_status_mbt(
  raw_body : String,
  status : String,
) -> String {
  match parse_inline_comment_block_mbt(raw_body) {
    None => raw_body
    Some(p) =>
      format_inline_comment_block_mbt(
        p.target_message_id,
        p.quote,
        p.has_range,
        p.range_start,
        p.range_end,
        status,
        p.content,
      )
  }
}

///|
#export_name("withInlineCommentAnchorMbt")
pub fn with_inline_comment_anchor_mbt(
  raw_body : String,
  has_quote : Bool,
  quote : String,
  has_range : Bool,
  range_start : Int,
  range_end : Int,
  clear_range : Bool,
) -> String {
  match parse_inline_comment_block_mbt(raw_body) {
    None => raw_body
    Some(p) => {
      let next_quote = if has_quote { quote } else { p.quote }
      let (next_has_range, next_start, next_end) = if clear_range {
        (false, 0, 0)
      } else if has_range {
        (true, range_start, range_end)
      } else {
        (p.has_range, p.range_start, p.range_end)
      }
      format_inline_comment_block_mbt(
        p.target_message_id,
        next_quote,
        next_has_range,
        next_start,
        next_end,
        p.status,
        p.content,
      )
    }
  }
}

///|
#export_name("prepareCommentReplyOrderMbt")
pub fn prepare_comment_reply_order_mbt(
  a_id : String,
  a_writing : Bool,
  a_has_seq : Bool,
  a_seq : Double,
  a_has_time : Bool,
  a_time_ms : Double,
  b_id : String,
  b_writing : Bool,
  b_has_seq : Bool,
  b_seq : Double,
  b_has_time : Bool,
  b_time_ms : Double,
) -> RawCommentReplyOrderInput {
  let eff_a_seq = !a_writing && a_has_seq && a_seq > 0.0
  let eff_b_seq = !b_writing && b_has_seq && b_seq > 0.0
  let id_cmp = if a_id < b_id {
    -1
  } else if a_id > b_id {
    1
  } else {
    0
  }
  {
    a_has_seq: eff_a_seq,
    a_seq: if eff_a_seq { a_seq } else { 0.0 },
    a_has_time,
    a_time_ms: if a_has_time { a_time_ms } else { 0.0 },
    b_has_seq: eff_b_seq,
    b_seq: if eff_b_seq { b_seq } else { 0.0 },
    b_has_time,
    b_time_ms: if b_has_time { b_time_ms } else { 0.0 },
    id_cmp,
  }
}

///|
fn opt_trimmed_str_field(
  obj : Map[String, Json],
  key : String,
  max_len : Int,
) -> (Bool, String?) {
  match obj.get(key) {
    None => (true, None)
    Some(Null) => (true, None)
    Some(v) =>
      if is_sentinel_undefined(v) {
        (true, None)
      } else {
        match v {
          String(s) => {
            let trimmed = trim_js_ws(s)
            if trimmed.length() == 0 {
              (true, None)
            } else if trimmed.length() > max_len {
              (false, None)
            } else {
              (true, Some(trimmed))
            }
          }
          _ => (false, None)
        }
      }
  }
}

///|
fn opt_raw_str_field(
  obj : Map[String, Json],
  key : String,
  max_len : Int,
) -> (Bool, String?) {
  match obj.get(key) {
    None => (true, None)
    Some(Null) => (true, None)
    Some(v) =>
      if is_sentinel_undefined(v) {
        (true, None)
      } else {
        match v {
          String(s) =>
            if s.length() == 0 {
              (true, None)
            } else if s.length() > max_len {
              (false, None)
            } else {
              (true, Some(s))
            }
          _ => (false, None)
        }
      }
  }
}

///|
fn opt_bool_field(obj : Map[String, Json], key : String) -> (Bool, Int) {
  // Returns (ok, 0=absent, 1=false, 2=true)
  match obj.get(key) {
    None => (true, 0)
    Some(v) =>
      if is_sentinel_undefined(v) {
        (true, 0)
      } else {
        match v {
          False => (true, 1)
          True => (true, 2)
          _ => (false, 0)
        }
      }
  }
}

///|
fn append_delivery_flags(
  obj : Map[String, Json],
  out : Map[String, Json],
) -> Bool {
  let (ok_l, launch) = opt_bool_field(obj, "launch")
  if !ok_l {
    return false
  }
  let (ok_w, wait) = opt_bool_field(obj, "wait")
  if !ok_w {
    return false
  }
  let (ok_f, final_exec) = opt_trimmed_str_field(obj, "finalForExecutionId", 200)
  if !ok_f {
    return false
  }
  if launch == 1 {
    out.set("launch", Json::boolean(false))
  } else if launch == 2 {
    out.set("launch", Json::boolean(true))
  }
  if wait == 1 {
    out.set("wait", Json::boolean(false))
  } else if wait == 2 {
    out.set("wait", Json::boolean(true))
  }
  match final_exec {
    Some(s) => out.set("finalForExecutionId", Json::string(s))
    None => ()
  }
  true
}

///|
#export_name("parseChannelInlineCommentCreateRequestJsonMbt")
pub fn parse_channel_inline_comment_create_request_json_mbt(
  raw_json : String,
) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  let obj = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  let (ok_b, body_opt) = opt_trimmed_str_field(
    obj,
    "body",
    MAX_INLINE_COMMENT_BODY_CHARS_MBT,
  )
  let body = match (ok_b, body_opt) {
    (true, Some(b)) => b
    _ => return None
  }
  let (ok_t, target_opt) = opt_trimmed_str_field(obj, "targetMessageId", 200)
  if !ok_t {
    return None
  }
  let (ok_q, quote_opt) = opt_raw_str_field(
    obj,
    "quote",
    MAX_INLINE_COMMENT_QUOTE_CHARS_MBT * 4,
  )
  let quote = match (ok_q, quote_opt) {
    (true, Some(q)) => if is_blank(q) { return None } else { q }
    _ => return None
  }
  let (ok_cb, ctx_before) = opt_raw_str_field(
    obj,
    "contextBefore",
    MAX_INLINE_COMMENT_CONTEXT_CHARS_MBT,
  )
  if !ok_cb {
    return None
  }
  let (ok_ca, ctx_after) = opt_raw_str_field(
    obj,
    "contextAfter",
    MAX_INLINE_COMMENT_CONTEXT_CHARS_MBT,
  )
  if !ok_ca {
    return None
  }
  let out : Map[String, Json] = Map([])
  match target_opt {
    Some(t) => out.set("targetMessageId", Json::string(t))
    None => ()
  }
  out.set("quote", Json::string(quote))
  match ctx_before {
    Some(s) => out.set("contextBefore", Json::string(s))
    None => ()
  }
  match ctx_after {
    Some(s) => out.set("contextAfter", Json::string(s))
    None => ()
  }
  out.set("body", Json::string(body))
  if !append_delivery_flags(obj, out) {
    return None
  }
  Some(Json::object(out).stringify())
}

///|
#export_name("parseChannelInlineCommentReplyRequestJsonMbt")
pub fn parse_channel_inline_comment_reply_request_json_mbt(
  raw_json : String,
) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  let obj = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  let (ok_b, body_opt) = opt_trimmed_str_field(
    obj,
    "body",
    MAX_INLINE_COMMENT_BODY_CHARS_MBT,
  )
  let body = match (ok_b, body_opt) {
    (true, Some(b)) => b
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("body", Json::string(body))
  if !append_delivery_flags(obj, out) {
    return None
  }
  Some(Json::object(out).stringify())
}

///|
#export_name("parseChannelInlineCommentUpdateRequestJsonMbt")
pub fn parse_channel_inline_comment_update_request_json_mbt(
  raw_json : String,
) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  let obj = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  let status = match obj.get("status") {
    Some(String(s)) => if is_valid_comment_status(s) { s } else { return None }
    _ => return None
  }
  let (ok_n, note_opt) = opt_trimmed_str_field(
    obj,
    "note",
    MAX_INLINE_COMMENT_BODY_CHARS_MBT,
  )
  if !ok_n {
    return None
  }
  let (ok_f, final_opt) = opt_trimmed_str_field(obj, "finalForExecutionId", 200)
  if !ok_f {
    return None
  }
  let out : Map[String, Json] = Map([])
  out.set("status", Json::string(status))
  match note_opt {
    Some(s) => out.set("note", Json::string(s))
    None => ()
  }
  match final_opt {
    Some(s) => out.set("finalForExecutionId", Json::string(s))
    None => ()
  }
  Some(Json::object(out).stringify())
}

///|
fn candidate_mention_name(c : RawResolverCandidate) -> String {
  let raw = if c.label.length() > 0 { c.label } else { c.agent_name }
  trim_js_ws(raw)
}

///|
fn filter_addressable_candidates(
  candidates : FixedArray[RawResolverCandidate],
  exclude_instance_id : String,
) -> Array[RawResolverCandidate] {
  let excluded = trim_js_ws(exclude_instance_id)
  let out : Array[RawResolverCandidate] = []
  for inst in candidates {
    if excluded.length() > 0 && inst.id == excluded {
      continue
    }
    if inst.is_addressable && candidate_mention_name(inst).length() > 0 {
      out.push(inst)
    }
  }
  out
}

///|
fn match_author_candidate(
  sender_kind : String,
  sender_instance_id : String,
  author : String,
  addressable : Array[RawResolverCandidate],
) -> String? {
  let inst_id = trim_js_ws(sender_instance_id)
  if inst_id.length() > 0 {
    for c in addressable {
      if c.id.length() > 0 && c.id == inst_id {
        return Some(candidate_mention_name(c))
      }
    }
  }
  let trimmed_author = trim_js_ws(author)
  if sender_kind == "agent" && trimmed_author.length() > 0 {
    let author_lower = to_lower_str(trimmed_author)
    for c in addressable {
      let name = candidate_mention_name(c)
      if to_lower_str(name) == author_lower {
        return Some(name)
      }
    }
  }
  None
}

///|
fn pick_best_addressable(addressable : Array[RawResolverCandidate]) -> String? {
  if addressable.length() == 0 {
    return None
  }
  for c in addressable {
    if c.status == "idle" || c.status == "online" {
      return Some(candidate_mention_name(c))
    }
  }
  for c in addressable {
    if c.is_live {
      return Some(candidate_mention_name(c))
    }
  }
  Some(candidate_mention_name(addressable[0]))
}

///|
#export_name("selectCommentResolverAgentMbt")
pub fn select_comment_resolver_agent_mbt(
  candidates : FixedArray[RawResolverCandidate],
  thread_messages : FixedArray[RawCommentAuthor],
  has_target : Bool,
  target_sender_kind : String,
  target_sender_instance_id : String,
  target_author : String,
  exclude_instance_id : String,
) -> String? {
  let addressable = filter_addressable_candidates(candidates, exclude_instance_id)
  if addressable.length() == 0 {
    return None
  }
  let mut i = thread_messages.length() - 1
  while i >= 0 {
    let m = thread_messages[i]
    match match_author_candidate(
      m.sender_kind,
      m.sender_instance_id,
      m.author,
      addressable,
    ) {
      Some(name) => return Some(name)
      None => ()
    }
    i = i - 1
  }
  if has_target {
    match match_author_candidate(
      target_sender_kind,
      target_sender_instance_id,
      target_author,
      addressable,
    ) {
      Some(name) => return Some(name)
      None => ()
    }
  }
  pick_best_addressable(addressable)
}

///|
#export_name("selectPageDiscussionResolverMbt")
pub fn select_page_discussion_resolver_mbt(
  candidates : FixedArray[RawResolverCandidate],
  listed : FixedArray[RawListedAgent],
  exclude_instance_id : String,
) -> String? {
  match pick_best_addressable(
    filter_addressable_candidates(candidates, exclude_instance_id),
  ) {
    Some(name) => return Some(name)
    None => ()
  }
  let non_empty : Array[RawListedAgent] = []
  for a in listed {
    if trim_js_ws(a.name).length() > 0 {
      non_empty.push(a)
    }
  }
  for a in non_empty {
    if a.status == "idle" || a.status == "online" {
      return Some(trim_js_ws(a.name))
    }
  }
  for a in non_empty {
    if a.is_live {
      return Some(trim_js_ws(a.name))
    }
  }
  None
}

///|
fn strip_leading_at_signs(s : String) -> String {
  let trimmed = trim_js_ws(s)
  let n = trimmed.length()
  let mut i = 0
  while i < n {
    let c = trimmed.code_unit_at(i).to_int()
    if c == 64 || c == 0xFF20 {
      i = i + 1
    } else {
      break
    }
  }
  trimmed.unsafe_substring(start=i, end=n)
}

///|
fn format_resolver_mention_str(resolver_agent_name : String) -> String {
  let cleaned = strip_leading_at_signs(resolver_agent_name)
  if cleaned.length() > 0 { "@" + cleaned } else { "@auto" }
}

///|
fn format_quote_suffix_str(raw_quote : String, sanitize : Bool) -> String {
  if raw_quote.length() == 0 {
    return ""
  }
  let text = if sanitize {
    sanitize_inline_comment_quote_mbt(raw_quote)
  } else {
    collapse_ws_and_trim(raw_quote)
  }
  if text.length() > 0 { "（围绕「" + text + "」）" } else { "" }
}

///|
fn append_optional_crystallize_note_str(base : String, note : String) -> String {
  let trimmed = trim_js_ws(note)
  if trimmed.length() > 0 { base + "\n\n补充说明：" + trimmed } else { base }
}

///|
fn page_ref_token_internal(page_id : String, block_id : String) -> String {
  let base = "page:" + to_lower_str(page_id)
  if block_id.length() > 0 { base + "#" + block_id } else { base }
}

///|
#export_name("formatChannelCommentResolveMessageMbt")
pub fn format_channel_comment_resolve_message_mbt(
  comment_message_id : String,
  target_message_id : String,
  quote : String,
  resolver_agent_name : String,
  note : String,
) -> String {
  let target_id = trim_js_ws(target_message_id)
  let target_part = if target_id.length() > 0 {
    "原块 `" + target_id + "`"
  } else {
    "原段正文"
  }
  let cid = trim_js_ws(comment_message_id)
  let base = format_resolver_mention_str(resolver_agent_name) +
    " 发起解决：请总结这条评论讨论" +
    format_quote_suffix_str(quote, true) +
    "，将结论结晶写入相关页面（如有）并按需更新" +
    target_part +
    "，并在原评论串 `" +
    cid +
    "` 回复说明改动位置（如有改动可附 `#doc:<id>` / `#section:<slug>` / `page:<id>#<section>` 引用），完成后将评论块 `" +
    cid +
    "` 标记为 `status: resolved`。"
  append_optional_crystallize_note_str(base, note)
}

///|
#export_name("formatPageCommentResolveMessageMbt")
pub fn format_page_comment_resolve_message_mbt(
  page_id : String,
  block_id : String,
  quote : String,
  comment_id : String,
  body : String,
  reply_authors : FixedArray[String],
  reply_bodies : FixedArray[String],
  resolver_agent_name : String,
  note : String,
) -> String {
  let target_ref = page_ref_token_internal(page_id, block_id)
  let header = format_resolver_mention_str(resolver_agent_name) +
    " 发起解决：请结合这条页面原位评论" +
    format_quote_suffix_str(quote, false) +
    "「" +
    trim_js_ws(body) +
    "」将结论结晶写入 " +
    target_ref +
    "，并在原评论串回复说明改动位置，写完后将该评论标记为已解决（comment: " +
    trim_js_ws(comment_id) +
    "）。"
  let n = min_int(reply_authors.length(), reply_bodies.length())
  let with_replies = if n > 0 {
    let sb = StringBuilder()
    sb.write_string(header)
    sb.write_string("\n\n原位回复：")
    for i = 0; i < n; i = i + 1 {
      sb.write_string("\n- ")
      sb.write_string(reply_authors[i])
      sb.write_string(": ")
      sb.write_string(trim_js_ws(reply_bodies[i]))
    }
    sb.to_string()
  } else {
    header
  }
  append_optional_crystallize_note_str(with_replies, note)
}

///|
#export_name("formatPageDiscussionResolveMessageMbt")
pub fn format_page_discussion_resolve_message_mbt(
  page_id : String,
  block_id : String,
  quote : String,
  link_id : String,
  resolver_agent_name : String,
  note : String,
) -> String {
  let page_ref = page_ref_token_internal(page_id, block_id)
  let base = format_resolver_mention_str(resolver_agent_name) +
    " 发起解决：请总结这段讨论" +
    format_quote_suffix_str(quote, false) +
    "，将结论结晶写入 " +
    page_ref +
    "，写完后标记该讨论已解决（link: " +
    trim_js_ws(link_id) +
    "）。"
  append_optional_crystallize_note_str(base, note)
}

///|
fn is_valid_crystallize_target_str(s : String) -> Bool {
  let n = s.length()
  if n == 0 || n > 120 {
    return false
  }
  let mut i = 0
  while i < n {
    let (cp, step) = next_code_point(s, i)
    let ok = is_unicode_letter_cp(cp) ||
      is_unicode_number_cp(cp) ||
      cp == 95 ||
      cp == 46 ||
      cp == 58 ||
      cp == 45
    if !ok {
      return false
    }
    i = i + step
  }
  true
}

///|
#export_name("classifyCrystallizeTargetMbt")
pub fn classify_crystallize_target_mbt(
  has_raw : Bool,
  raw_to : String,
) -> RawClassifiedCrystallizeTarget {
  if !has_raw || is_blank(raw_to) {
    return {
      ok: true,
      mode: "auto_delegate",
      resolver_name: None,
      is_auto: false,
      error: "",
    }
  }
  let normalized = strip_leading_at_signs(raw_to)
  if !is_valid_crystallize_target_str(normalized) {
    return {
      ok: false,
      mode: "",
      resolver_name: None,
      is_auto: false,
      error: "Invalid crystallize target; pass @agent:instance, @auto, or self.",
    }
  }
  let lowered = to_lower_str(normalized)
  if lowered == "self" {
    return {
      ok: true,
      mode: "self_crystallize",
      resolver_name: None,
      is_auto: false,
      error: "",
    }
  }
  {
    ok: true,
    mode: "explicit_target",
    resolver_name: Some(normalized),
    is_auto: lowered == "auto",
    error: "",
  }
}

///|
#export_name("parseCrystallizeRequestJsonMbt")
pub fn parse_crystallize_request_json_mbt(
  raw_json : String,
  disallow_self : Bool,
  allow_channel_id : Bool,
) -> String? {
  let root = match parse_sentinel_envelope(raw_json) {
    Some(v) => v
    None => return None
  }
  if root is Null || is_sentinel_undefined(root) {
    return Some("{}")
  }
  let obj = match json_plain_obj(root) {
    Some(m) => m
    None => return None
  }
  let (ok_to, to_opt) = opt_trimmed_str_field(obj, "to", 128)
  if !ok_to {
    return None
  }
  match to_opt {
    Some(to_val) => {
      let cls = classify_crystallize_target_mbt(true, to_val)
      if !cls.ok {
        return None
      }
      if disallow_self && cls.mode == "self_crystallize" {
        return None
      }
    }
    None => ()
  }
  let (ok_note, note_opt) = opt_trimmed_str_field(
    obj,
    "note",
    MAX_INLINE_COMMENT_BODY_CHARS_MBT,
  )
  if !ok_note {
    return None
  }
  let out : Map[String, Json] = Map([])
  match to_opt {
    Some(s) => out.set("to", Json::string(s))
    None => ()
  }
  match note_opt {
    Some(s) => out.set("note", Json::string(s))
    None => ()
  }
  if !append_delivery_flags(obj, out) {
    return None
  }
  if allow_channel_id {
    let (ok_ch, ch_opt) = opt_trimmed_str_field(obj, "channelId", 200)
    if !ok_ch {
      return None
    }
    match ch_opt {
      Some(s) => out.set("channelId", Json::string(s))
      None => ()
    }
  }
  Some(Json::object(out).stringify())
}
