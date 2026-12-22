///| Pure protocol validation, parsing, bounding, and state helpers for `extension-embed.ts`.

///|
fn is_id_char(cu : Int) -> Bool {
  (cu >= 65 && cu <= 90) ||
  (cu >= 97 && cu <= 122) ||
  (cu >= 48 && cu <= 57) ||
  cu == 95 ||
  cu == 45
}

///|
fn is_msg_id_char(cu : Int) -> Bool {
  is_id_char(cu) || cu == 46 || cu == 58
}

///|
fn is_anchor_char(cu : Int) -> Bool {
  is_msg_id_char(cu) || cu == 37 || cu == 126
}

///|
fn match_segment(s : String, start : Int, end : Int, min_len : Int, max_len : Int, pred : (Int) -> Bool) -> Bool {
  let len = end - start
  if len < min_len || len > max_len {
    return false
  }
  for i = start; i < end; i = i + 1 {
    if !pred(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn strip_postgres_invalid_units(s : String) -> String {
  let n = s.length()
  let mut dirty = false
  let mut i = 0
  while i < n {
    let cu = s.code_unit_at(i).to_int()
    if cu == 0 {
      dirty = true
      break
    }
    if cu >= 0xD800 && cu <= 0xDBFF {
      if i + 1 < n {
        let lo = s.code_unit_at(i + 1).to_int()
        if lo >= 0xDC00 && lo <= 0xDFFF {
          i += 2
          continue
        }
      }
      dirty = true
      break
    }
    if cu >= 0xDC00 && cu <= 0xDFFF {
      dirty = true
      break
    }
    i += 1
  }
  if !dirty {
    return s
  }
  let buf = StringBuilder(capacity=n)
  let mut j = 0
  while j < n {
    let cu = s.code_unit_at(j).to_int()
    if cu == 0 {
      j += 1
    } else if cu >= 0xD800 && cu <= 0xDBFF {
      if j + 1 < n {
        let lo = s.code_unit_at(j + 1).to_int()
        if lo >= 0xDC00 && lo <= 0xDFFF {
          buf.write_string(s.unsafe_substring(start=j, end=j + 2))
          j += 2
          continue
        }
      }
      j += 1
    } else if cu >= 0xDC00 && cu <= 0xDFFF {
      j += 1
    } else {
      buf.write_string(s.unsafe_substring(start=j, end=j + 1))
      j += 1
    }
  }
  buf.to_string()
}

///|
pub fn ee_is_app_conversation_path(path : String) -> Bool {
  if !rlm_starts_with(path, "/app/") {
    return false
  }
  let ch_idx = rlm_index_of(path, "/channels/", 5)
  if ch_idx < 0 {
    return false
  }
  match_segment(path, 5, ch_idx, 1, 128, is_id_char) &&
  match_segment(path, ch_idx + 10, path.length(), 1, 128, is_id_char)
}

///|
pub fn ee_is_app_conversation_open_path(path : String) -> Bool {
  let hash = rlm_index_of(path, "#", 0)
  if hash < 0 {
    return ee_is_app_conversation_path(path)
  }
  if !ee_is_app_conversation_path(path.unsafe_substring(start=0, end=hash)) {
    return false
  }
  let frag = path.unsafe_substring(start=hash + 1, end=path.length())
  let prefix_len = if rlm_starts_with(frag, "doc:") {
    4
  } else if rlm_starts_with(frag, "section:") {
    8
  } else if rlm_starts_with(frag, "message:") {
    8
  } else {
    -1
  }
  if prefix_len < 0 {
    return false
  }
  match_segment(frag, prefix_len, frag.length(), 1, 256, is_anchor_char)
}

///|
pub fn ee_is_valid_message_id(id : String) -> Bool {
  match_segment(id, 0, id.length(), 1, 128, is_msg_id_char)
}

///|
pub fn ee_is_valid_client_message_id(id : String) -> Bool {
  match_segment(id, 0, id.length(), 8, 128, is_id_char)
}

///|
pub fn ee_is_play_bucket(s : String) -> Bool {
  let prefix_len = if rlm_starts_with(s, "pubsite_prod_rev_") {
    17
  } else if rlm_starts_with(s, "pubsite_prod_") {
    13
  } else {
    -1
  }
  if prefix_len < 0 {
    return false
  }
  let digits = s.length() - prefix_len
  if digits < 6 || digits > 30 {
    return false
  }
  for i = prefix_len; i < s.length(); i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if cu < 48 || cu > 57 {
      return false
    }
  }
  true
}

///|
pub fn ee_format_embed_title(raw : String) -> String {
  let trimmed = rlm_trim(raw)
  let bounded = if trimmed.length() > 300 {
    rlm_slice_code_units_safe(trimmed, 299) + "…"
  } else {
    trimmed
  }
  strip_postgres_invalid_units(bounded)
}

///|
pub(all) struct MbtEmbedUserResult {
  valid : Bool
  id : String
  email : String
  name : String
  avatar_url : String
}

///|
pub fn ee_validate_user(
  has_id : Bool,
  id : String,
  has_email : Bool,
  email : String,
  has_name : Bool,
  name : String,
  has_avatar : Bool,
  avatar : String,
) -> MbtEmbedUserResult {
  if !has_id || id.length() == 0 || id.length() > 128 || !has_email || email.length() == 0 || email.length() > 320 {
    return { valid: false, id: "", email: "", name: "", avatar_url: "" }
  }
  let clean_name = if has_name && name.length() <= 300 { name } else { "" }
  let clean_avatar = if has_avatar && avatar.length() <= 2000 { avatar } else { "" }
  { valid: true, id, email, name: clean_name, avatar_url: clean_avatar }
}

///|
pub fn ee_classify_session_reply(
  msg_type : String,
  has_token : Bool,
  token_len : Int,
) -> String {
  if msg_type == "session" && has_token && token_len < 8192 {
    "session"
  } else if msg_type == "signed-out" {
    "signed-out"
  } else if msg_type == "session-unavailable" {
    "session-unavailable"
  } else {
    "ignore"
  }
}

///|
pub fn ee_validate_opened_channel(
  id : String,
  space_id : String,
  path : String,
  serialized_len : Int,
) -> Bool {
  if id.length() == 0 || space_id.length() == 0 || serialized_len > 256000 {
    return false
  }
  let hash = rlm_index_of(path, "#", 0)
  let base_path = if hash >= 0 { path.unsafe_substring(start=0, end=hash) } else { path }
  rlm_ends_with(base_path, "/channels/" + id)
}

///|
pub fn ee_is_play_console_url(protocol : String, hostname : String, pathname : String) -> Bool {
  protocol == "https:" &&
  hostname == "play.google.com" &&
  (pathname == "/console" || rlm_starts_with(pathname, "/console/"))
}

///|
pub fn ee_filter_play_buckets(raw_buckets : FixedArray[String]) -> FixedArray[String] {
  let out : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < raw_buckets.length(); i = i + 1 {
    let b = raw_buckets[i]
    if ee_is_play_bucket(b) && !seen.contains(b) {
      seen[b] = true
      out.push(b)
      if out.length() >= 10 {
        break
      }
    }
  }
  rlm_to_fixed_str(out)
}

///|
pub fn ee_clamp_pending_sends(count : Double) -> Int {
  if count.is_nan() || count.is_inf() || count <= 0.0 {
    return 0
  }
  count.floor().to_int()
}

///|
pub fn ee_clamp_content_height(height : Double) -> Int {
  if height.is_nan() || height.is_inf() || height <= 0.0 {
    return 0
  }
  height.ceil().to_int()
}

///|
pub fn ee_parse_positive_int_param(raw : String) -> Int {
  let v = rlm_parse_uint_str(rlm_trim(raw))
  if v > 0 { v } else { -1 }
}

///|
pub fn ee_is_plain_left_click(
  button : Int,
  meta_key : Bool,
  ctrl_key : Bool,
  shift_key : Bool,
  alt_key : Bool,
) -> Bool {
  button == 0 && !meta_key && !ctrl_key && !shift_key && !alt_key
}

///|
pub(all) struct MbtStageQuoteResult {
  valid : Bool
  id : Double
  text : String
  label : String
  href : String
  has_html : Bool
  html : String
}

///|
pub fn ee_build_stage_quote(
  raw_text : String,
  clean_href : String,
  fallback_host : String,
  raw_label : String,
  has_html : Bool,
  raw_html : String,
  has_id : Bool,
  raw_id : Double,
  now_ms : Double,
) -> MbtStageQuoteResult {
  let trimmed = rlm_trim(raw_text)
  if trimmed.length() == 0 || clean_href.length() == 0 {
    return { valid: false, id: 0.0, text: "", label: "", href: "", has_html: false, html: "" }
  }
  let text = if trimmed.length() > 20000 {
    rlm_slice_code_units_safe(trimmed, 20000)
  } else {
    trimmed
  }
  let formatted_label = ee_format_embed_title(raw_label)
  let label = if formatted_label.length() > 0 {
    formatted_label
  } else if fallback_host.length() > 0 {
    fallback_host
  } else {
    "source"
  }
  let keep_html = has_html && raw_html.length() > 0 && raw_html.length() <= 65536
  let id = if has_id && !raw_id.is_nan() && !raw_id.is_inf() { raw_id } else { now_ms }
  {
    valid: true,
    id,
    text,
    label,
    href: clean_href,
    has_html: keep_html,
    html: if keep_html { raw_html } else { "" },
  }
}

///|
pub(all) struct MbtStartConvValidation {
  valid : Bool
  has_request_key : Bool
  has_client_message_id : Bool
  has_raw_question : Bool
  has_title : Bool
  title : String
  has_space_id : Bool
  has_label : Bool
  label : String
}

///|
pub fn ee_validate_start_conversation(
  id : String,
  body : String,
  has_request_key : Bool,
  request_key : String,
  has_client_message_id : Bool,
  client_message_id : String,
  has_raw_question : Bool,
  raw_question_len : Int,
  has_title : Bool,
  raw_title : String,
  has_space_id : Bool,
  space_id : String,
  has_label : Bool,
  raw_label : String,
) -> MbtStartConvValidation {
  if id.length() == 0 || id.length() > 128 || rlm_trim(body).length() == 0 || body.length() > 65536 {
    return {
      valid: false,
      has_request_key: false,
      has_client_message_id: false,
      has_raw_question: false,
      has_title: false,
      title: "",
      has_space_id: false,
      has_label: false,
      label: "",
    }
  }
  {
    valid: true,
    has_request_key: has_request_key && request_key.length() >= 8 && request_key.length() <= 128,
    has_client_message_id: has_client_message_id && client_message_id.length() >= 8 && client_message_id.length() <= 128,
    has_raw_question: has_raw_question && raw_question_len <= 20000,
    has_title,
    title: if has_title { ee_format_embed_title(raw_title) } else { "" },
    has_space_id: has_space_id && space_id.length() <= 128,
    has_label,
    label: if has_label { ee_format_embed_title(raw_label) } else { "" },
  }
}

///|
pub(all) struct MbtRecentItem {
  path : String
  title : String
  href : String
}

///|
pub fn ee_filter_recent_items(
  paths : FixedArray[String],
  clean_hrefs : FixedArray[String],
  raw_titles : FixedArray[String],
) -> FixedArray[MbtRecentItem] {
  let limit = if paths.length() < 10 { paths.length() } else { 10 }
  let out : Array[MbtRecentItem] = []
  for i = 0; i < limit; i = i + 1 {
    if ee_is_app_conversation_path(paths[i]) && clean_hrefs[i].length() > 0 {
      out.push({ path: paths[i], title: ee_format_embed_title(raw_titles[i]), href: clean_hrefs[i] })
    }
  }
  FixedArray::makei(out.length(), fn(i) { out[i] })
}

///|
pub(all) struct MbtBoundTabItem {
  tab_id : Int
  title : String
  href : String
  current : Bool
  active : Bool
}

///|
pub fn ee_filter_bound_tabs(
  tab_ids : FixedArray[Double],
  clean_hrefs : FixedArray[String],
  raw_titles : FixedArray[String],
  currents : FixedArray[Bool],
  actives : FixedArray[Bool],
) -> FixedArray[MbtBoundTabItem] {
  let limit = if tab_ids.length() < 12 { tab_ids.length() } else { 12 }
  let out : Array[MbtBoundTabItem] = []
  let seen : Map[Int, Bool] = Map([])
  for i = 0; i < limit; i = i + 1 {
    let tid = tab_ids[i]
    if rlm_is_safe_count(tid, 1.0) && clean_hrefs[i].length() > 0 {
      let id_int = tid.to_int()
      if !seen.contains(id_int) {
        seen[id_int] = true
        out.push({
          tab_id: id_int,
          title: ee_format_embed_title(raw_titles[i]),
          href: clean_hrefs[i],
          current: currents[i],
          active: actives[i],
        })
      }
    }
  }
  FixedArray::makei(out.length(), fn(i) { out[i] })
}

///|
pub(all) struct MbtDeliverSignInResult {
  ok : Bool
  error : String
}

///|
pub fn ee_classify_deliver_sign_in(
  has_last_error : Bool,
  last_error_msg : String,
  response_ok : Bool,
  has_resp_error : Bool,
  resp_error : String,
) -> MbtDeliverSignInResult {
  if has_last_error {
    let msg = if last_error_msg.length() > 0 {
      last_error_msg
    } else {
      "Couldn't reach the xMatrix Chrome extension."
    }
    return { ok: false, error: msg }
  }
  if response_ok {
    return { ok: true, error: "" }
  }
  let err = if has_resp_error {
    resp_error
  } else {
    "The xMatrix Chrome extension rejected this sign-in."
  }
  { ok: false, error: err }
}

///|
pub(all) struct MbtEarlyInputDecision {
  valid : Bool
  focus : Bool
  append_at_end : Bool
}

///|
pub fn ee_validate_early_input(
  text_len : Int,
  want_focus : Bool,
  shell_composing : Bool,
  append_at_end : Bool,
) -> MbtEarlyInputDecision {
  if text_len <= 0 || text_len > 20000 {
    return { valid: false, focus: false, append_at_end: false }
  }
  { valid: true, focus: want_focus && !shell_composing, append_at_end }
}
