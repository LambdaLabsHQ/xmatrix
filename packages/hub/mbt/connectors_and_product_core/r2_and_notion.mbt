///|
/// Pure R2 private media API validation/header/disposition logic and Notion migration
/// planning/discovery/batch validation (`relay-r2-private-api.ts` & `notion-migration.ts`).

///|
const R2_STREAM_PRIVATE_CACHE_MAX_SEC : Int = 300

///|
fn has_control_char(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    if is_ascii_control(s.code_unit_at(i).to_int()) {
      return true
    }
  }
  false
}

///|
fn r2_validate_bounded_str(val : Json?, field : String, max_bytes : Int) -> Result[String, String] {
  match val {
    Some(Json::String(s)) =>
      if s.length() == 0 || s != trim_js(s) || utf8_byte_length(s) > max_bytes || has_control_char(s) {
        Err(field + " is invalid")
      } else {
        Ok(s)
      }
    _ => Err(field + " is invalid")
  }
}

///|
pub fn r2_validate_content_type(raw_header : String) -> Bool {
  let semi = str_index_of(raw_header, ";", 0)
  let bare = if semi >= 0 { slice_str(raw_header, 0, semi) } else { raw_header }
  ascii_lower(trim_js(bare)) == "application/json"
}

///|
pub fn r2_validate_content_length(has_header : Bool, raw_header : String, max_bytes : Int) -> Bool {
  if !has_header { return true }
  match parse_json_opt(trim_js(raw_header)) {
    Some(Json::Number(n, ..)) =>
      is_safe_integer_d(n) && n >= 0.0 && n <= max_bytes.to_double()
    _ => false
  }
}

///|
pub fn r2_validate_product_media_request_json(
  body_json : String,
  has_required_channel : Bool,
  required_channel_id : String,
) -> String {
  let body = match parse_json_obj(body_json) {
    Some(o) => o
    None => return err_status_json(400, "message attachment product media request is invalid")
  }
  let channel_id = match r2_validate_bounded_str(body.get("channelId"), "channelId", 200) {
    Ok(s) => s
    Err(e) => return err_status_json(400, e)
  }
  let message_id = match r2_validate_bounded_str(body.get("messageId"), "messageId", 200) {
    Ok(s) => s
    Err(e) => return err_status_json(400, e)
  }
  let attachment_id = match r2_validate_bounded_str(body.get("attachmentId"), "attachmentId", 200) {
    Ok(s) => s
    Err(e) => return err_status_json(400, e)
  }
  let authority_channel_id = if has_required_channel && required_channel_id.length() > 0 && channel_id != required_channel_id {
    required_channel_id
  } else {
    channel_id
  }
  let out : Map[String, Json] = Map([])
  out["authorityChannelId"] = j_str(authority_channel_id)
  out["messageId"] = j_str(message_id)
  out["attachmentId"] = j_str(attachment_id)
  ok_json(out)
}

///|
fn r2_has_req_opt_keys(m : Map[String, Json], req : Array[String], opt : Array[String]) -> Bool {
  for k in req {
    if !m.contains(k) { return false }
  }
  let mut all_ok = true
  m.each(fn(k, _) {
    if !str_arr_contains(req, k) && !str_arr_contains(opt, k) {
      all_ok = false
    }
  })
  all_ok
}

///|
pub fn r2_validate_authority_response_json(
  ok : Bool,
  status : Int,
  payload_json : String,
  channel_id : String,
  message_id : String,
  attachment_id : String,
  has_expected_scope : Bool,
  expected_scope : String,
) -> String {
  let payload_opt = parse_json_obj(payload_json)
  if !ok {
    let is_5xx = status >= 500
    let retryable = match payload_opt {
      Some(p) => is_5xx && json_bool_or(p, "retryable", false)
      None => false
    }
    let out : Map[String, Json] = Map([])
    out["ok"] = j_bool(false)
    out["code"] = j_str(if is_5xx { "capability_security_unavailable" } else { "not_authorized" })
    out["status"] = j_int(if is_5xx { 503 } else { 403 })
    out["error"] = j_str(if is_5xx { "message attachment authority is temporarily unavailable" } else { "message attachment is not available to this principal" })
    out["retryable"] = j_bool(retryable)
    return to_json_str(j_obj(out))
  }
  let payload = match payload_opt {
    Some(o) => o
    None => return err_status_json(503, "message attachment authority returned an invalid response")
  }
  let att = match json_obj_opt(payload, "attachment") {
    Some(o) => o
    None => return err_status_json(503, "message attachment authority returned an invalid response")
  }
  let obj = match json_obj_opt(payload, "object") {
    Some(o) => o
    None => return err_status_json(503, "message attachment authority returned an invalid response")
  }
  if !is_exact_keys(payload, ["attachment", "channelId", "messageId", "object", "visibilityScopeId"]) ||
    !r2_has_req_opt_keys(att, ["id", "mimeType", "name", "size", "version"], ["durationMs", "height", "transcodingStatus", "width"]) ||
    !is_exact_keys(obj, ["checksum", "contentHash", "encodedBytes", "objectKey"]) {
    return err_status_json(503, "message attachment authority returned an invalid response")
  }
  if json_str_opt(payload, "channelId") != Some(channel_id) ||
    json_str_opt(payload, "messageId") != Some(message_id) ||
    json_str_opt(att, "id") != Some(attachment_id) {
    return err_status_json(503, "message attachment authority returned an invalid binding")
  }
  if has_expected_scope && json_str_opt(payload, "visibilityScopeId") != Some(expected_scope) {
    let out : Map[String, Json] = Map([])
    out["ok"] = j_bool(false)
    out["code"] = j_str("not_authorized")
    out["status"] = j_int(403)
    out["error"] = j_str("message attachment projection scope changed")
    return to_json_str(j_obj(out))
  }
  ok_json(Map([]))
}

///|
pub fn r2_attachment_content_disposition(name : String) -> String {
  let clean_buf = StringBuilder()
  let cap = int_min(name.length(), 180)
  for i = 0; i < cap; i = i + 1 {
    let cu = name.code_unit_at(i).to_int()
    if cu == 0x0D || cu == 0x0A || is_ascii_control(cu) {
      clean_buf.write_char('_')
    } else {
      clean_buf.write_string(slice_str(name, i, i + 1))
    }
  }
  let cleaned_raw = clean_buf.to_string()
  let cleaned = if cleaned_raw.length() > 0 { cleaned_raw } else { "attachment" }
  let ascii_buf = StringBuilder()
  for i = 0; i < cleaned.length(); i = i + 1 {
    let cu = cleaned.code_unit_at(i).to_int()
    if cu < 0x20 || cu > 0x7E || cu == 0x22 || cu == 0x5C {
      ascii_buf.write_char('_')
    } else {
      ascii_buf.write_char(Int::unsafe_to_char(cu))
    }
  }
  let ascii_trimmed = trim_js(ascii_buf.to_string())
  let ascii = if ascii_trimmed.length() > 0 { ascii_trimmed } else { "attachment" }
  // RFC 5987 percent-encoding (encodeURIComponent + !'()*)
  let base_enc = encode_uri_component_ascii(cleaned)
  let rfc_buf = StringBuilder()
  for i = 0; i < base_enc.length(); i = i + 1 {
    let cu = base_enc.code_unit_at(i).to_int()
    if cu == 0x21 { rfc_buf.write_string("%21") }
    else if cu == 0x27 { rfc_buf.write_string("%27") }
    else if cu == 0x28 { rfc_buf.write_string("%28") }
    else if cu == 0x29 { rfc_buf.write_string("%29") }
    else if cu == 0x2A { rfc_buf.write_string("%2A") }
    else { rfc_buf.write_string(slice_str(base_enc, i, i + 1)) }
  }
  "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + rfc_buf.to_string()
}

///|
pub fn r2_bare_mime_type(raw : String) -> String {
  let semi = str_index_of(raw, ";", 0)
  let part = if semi >= 0 { slice_str(raw, 0, semi) } else { raw }
  ascii_lower(trim_js(part))
}

///|
pub fn r2_build_product_media_headers_json(
  att_id : String,
  att_name : String,
  bare_mime : String,
  is_safe_inline : Bool,
  is_safe_attachment_only : Bool,
  att_version : Double,
  att_size : Double,
  content_hash : String,
  download : Bool,
) -> String {
  let (content_type, force_attachment) = if is_safe_inline {
    (bare_mime, download)
  } else if is_safe_attachment_only {
    (bare_mime, true)
  } else {
    ("application/octet-stream", true)
  }
  let hdrs : Map[String, Json] = Map([])
  hdrs["content-type"] = j_str(content_type)
  hdrs["content-security-policy"] = j_str("default-src 'none'; sandbox")
  hdrs["cache-control"] = j_str("private, no-store")
  hdrs["x-content-type-options"] = j_str("nosniff")
  hdrs["referrer-policy"] = j_str("no-referrer")
  hdrs["x-xmatrix-attachment-id"] = j_str(att_id)
  hdrs["x-xmatrix-attachment-name"] = j_str(encode_uri_component_ascii(att_name))
  hdrs["x-xmatrix-attachment-version"] = j_str(format_num_smart(att_version))
  hdrs["x-xmatrix-attachment-size"] = j_str(format_num_smart(att_size))
  hdrs["x-xmatrix-content-hash"] = j_str(content_hash)
  if force_attachment {
    hdrs["content-disposition"] = j_str(r2_attachment_content_disposition(att_name))
  }
  let out : Map[String, Json] = Map([])
  out["headers"] = j_obj(hdrs)
  out["forceAttachment"] = j_bool(force_attachment)
  to_json_str(j_obj(out))
}

///|
pub fn r2_validate_stream_ticket_claims_json(payload_json : String) -> String {
  let payload = match parse_json_obj(payload_json) {
    Some(o) => o
    None => return err_json("invalid")
  }
  let user_id = json_nonempty_str(payload, "sub").unwrap_or("")
  let media = match json_obj_opt(payload, "media") {
    Some(m) => m
    None => return err_json("invalid")
  }
  let id = json_nonempty_str(media, "attachmentId").unwrap_or("")
  let name = match json_str_opt(media, "name") {
    Some(s) if trim_js(s).length() > 0 => s
    _ => ""
  }
  let mime = json_nonempty_str(media, "mimeType").unwrap_or("")
  let content_hash = match json_str_opt(media, "contentHash") {
    Some(s) if is_hex_lower_len(s, 64) => s
    _ => ""
  }
  let object_key = json_str_opt(media, "objectKey").unwrap_or("")
  let encoded_bytes = json_num_opt(media, "encodedBytes").unwrap_or(0.0)
  let version = json_num_opt(media, "version").unwrap_or(0.0)
  if user_id.length() == 0 || id.length() == 0 || name.length() == 0 || mime.length() == 0 ||
    content_hash.length() == 0 || object_key != "objects/" + content_hash ||
    !is_safe_integer_d(encoded_bytes) || encoded_bytes < 1.0 ||
    !is_safe_integer_d(version) || version < 1.0 {
    return err_json("invalid")
  }
  let exp_sec = match json_num_opt(payload, "exp") {
    Some(e) if is_safe_integer_d(e) => e
    _ => 0.0
  }
  let att : Map[String, Json] = Map([])
  att["id"] = j_str(id)
  att["name"] = j_str(name)
  att["mimeType"] = j_str(mime)
  att["version"] = j_num(version)
  att["size"] = j_num(encoded_bytes)
  let out : Map[String, Json] = Map([])
  out["userId"] = j_str(user_id)
  out["objectKey"] = j_str(object_key)
  out["contentHash"] = j_str(content_hash)
  out["encodedBytes"] = j_num(encoded_bytes)
  out["expiresAtSec"] = j_num(exp_sec)
  out["attachment"] = j_obj(att)
  ok_json(out)
}

///|
pub fn r2_matches_if_none_match(header : String, etag : String) -> Bool {
  if header.length() == 0 { return false }
  let weak = "W/" + etag
  for token in split_char(header, 0x2C) {
    let t = trim_js(token)
    if t == "*" || t == etag || t == weak {
      return true
    }
  }
  false
}

///|
pub fn r2_plan_stream_cache_and_conditional_json(
  method_str : String,
  force_download : Bool,
  expires_at_sec : Double,
  now_sec : Double,
  has_range : Bool,
  inm_header : String,
  etag : String,
) -> String {
  let cache_max_age = if !force_download && expires_at_sec > now_sec {
    let rem = (expires_at_sec - now_sec).to_int()
    int_min(R2_STREAM_PRIVATE_CACHE_MAX_SEC, rem)
  } else {
    0
  }
  let is_304 = method_str == "GET" &&
    !force_download &&
    !has_range &&
    r2_matches_if_none_match(inm_header, etag)
  let out : Map[String, Json] = Map([])
  out["cacheControl"] = j_str(if cache_max_age > 0 {
    "private, max-age=" + cache_max_age.to_string() + ", immutable"
  } else {
    ""
  })
  out["is304"] = j_bool(is_304)
  out["isHead"] = j_bool(method_str == "HEAD")
  to_json_str(j_obj(out))
}

///|
pub fn r2_validate_stored_object_metadata(
  has_object : Bool,
  size : Double,
  has_native_sha : Bool,
  native_sha : String,
  has_custom_sha : Bool,
  custom_sha : String,
  etag : String,
  expected_bytes : Double,
  expected_hash : String,
) -> Bool {
  if !has_object || !is_safe_integer_d(size) || size < 1.0 || etag.length() == 0 {
    return false
  }
  if has_native_sha && has_custom_sha && native_sha != custom_sha {
    return false
  }
  let checksum = if has_native_sha && native_sha.length() > 0 {
    native_sha
  } else if has_custom_sha {
    custom_sha
  } else {
    ""
  }
  is_hex_lower_len(checksum, 64) && size == expected_bytes && checksum == expected_hash
}

///|
pub fn r2_is_valid_signing_secret(secret : String) -> Bool {
  utf8_byte_length(secret) >= 32
}

///|
// --- Notion Migration ---

pub fn notion_normalize_id(raw : String) -> String {
  let hex_buf = StringBuilder()
  for i = 0; i < raw.length(); i = i + 1 {
    let cu = raw.code_unit_at(i).to_int()
    if cu == 0x2D { continue }
    if is_hex_any(cu) {
      let lower_cu = if cu >= 0x41 && cu <= 0x46 { cu + 32 } else { cu }
      hex_buf.write_char(Int::unsafe_to_char(lower_cu))
    } else {
      return ""
    }
  }
  let h = hex_buf.to_string()
  if h.length() != 32 { return "" }
  slice_str(h, 0, 8) + "-" + slice_str(h, 8, 12) + "-" + slice_str(h, 12, 16) + "-" + slice_str(h, 16, 20) + "-" + slice_str(h, 20, 32)
}

///|
pub fn notion_validate_prepare_input_json(
  mode : String,
  space_name : String,
  import_key : String,
  space_id : String,
) -> String {
  if mode == "new_space" {
    let name_t = trim_js(space_name)
    let name = if name_t.length() > 120 { slice_str(name_t, 0, 120) } else { name_t }
    if name.length() == 0 {
      return err_status_json(400, "spaceName is required when creating a new Space")
    }
    let key_t = trim_js(import_key)
    let key = if key_t.length() > 200 { slice_str(key_t, 0, 200) } else { key_t }
    let out : Map[String, Json] = Map([])
    out["mode"] = j_str("new_space")
    out["spaceName"] = j_str(name)
    out["importKey"] = j_str(key)
    return ok_json(out)
  }
  if mode == "existing_space" {
    let sid = trim_js(space_id)
    if sid.length() == 0 {
      return err_status_json(400, "spaceId is required when merging into an existing Space")
    }
    let out : Map[String, Json] = Map([])
    out["mode"] = j_str("existing_space")
    out["spaceId"] = j_str(sid)
    return ok_json(out)
  }
  err_status_json(400, "mode must be new_space or existing_space")
}

///|
pub fn notion_check_planned_budget_json(
  existing_count : Int,
  already_imported : Int,
  max_pages : Int,
  has_planned : Bool,
  planned_total : Double,
) -> String {
  if !has_planned || !is_safe_integer_d(planned_total) || planned_total <= 0.0 {
    return ok_json(Map([]))
  }
  let est_new = int_max(0, planned_total.to_int() - already_imported)
  if existing_count + est_new > max_pages {
    let out : Map[String, Json] = Map([])
    out["ok"] = j_bool(false)
    out["estimatedNew"] = j_int(est_new)
    out["error"] = j_str("Importing " + est_new.to_string() + " new pages would exceed the Space limit of " + max_pages.to_string() + " pages (currently " + existing_count.to_string() + ")")
    return to_json_str(j_obj(out))
  }
  ok_json(Map([]))
}

///|
pub fn notion_parse_discovered_workspace_json(
  has_cursor : Bool,
  me_json : String,
  session_ws_name : String,
  search_json : String,
  titles_json : String,
) -> String {
  let mut ws_name = session_ws_name
  if !has_cursor {
    let me = parse_json_obj(me_json).unwrap_or(Map([]))
    let raw_ws = trim_js(json_str_opt(json_obj_or_empty(me.get("bot")), "workspace_name").unwrap_or(""))
    if raw_ws.length() > 0 {
      ws_name = raw_ws
    } else if ws_name.length() == 0 {
      ws_name = trim_js(json_str_opt(me, "name").unwrap_or(""))
    }
  }
  let search = parse_json_obj(search_json).unwrap_or(Map([]))
  let results = json_arr_opt(search, "results").unwrap_or([])
  let titles = parse_json_arr(titles_json).unwrap_or([])
  let items : Array[Json] = []
  for i = 0; i < results.length(); i = i + 1 {
    let obj = json_obj_or_empty(Some(results[i]))
    if json_bool_or(obj, "archived", false) || json_bool_or(obj, "in_trash", false) { continue }
    let obj_type = match json_str_opt(obj, "object") {
      Some("database") => "database"
      Some("page") => "page"
      _ => continue
    }
    let id = notion_normalize_id(json_str_opt(obj, "id").unwrap_or(""))
    if id.length() == 0 { continue }
    let parent = json_obj_or_empty(obj.get("parent"))
    let ptype = json_str_opt(parent, "type").unwrap_or("")
    let (parent_kind, parent_id) = if ptype == "workspace" {
      ("workspace", "")
    } else if ptype == "page_id" {
      ("page", notion_normalize_id(json_str_opt(parent, "page_id").unwrap_or("")))
    } else if ptype == "database_id" {
      ("database", notion_normalize_id(json_str_opt(parent, "database_id").unwrap_or("")))
    } else if ptype == "block_id" {
      ("block", notion_normalize_id(json_str_opt(parent, "block_id").unwrap_or("")))
    } else {
      ("unknown", "")
    }
    let title = if i < titles.length() {
      match titles[i] { Json::String(s) => s; _ => "Untitled" }
    } else {
      "Untitled"
    }
    let entry : Map[String, Json] = Map([])
    entry["id"] = j_str(id)
    entry["kind"] = j_str(obj_type)
    entry["title"] = j_str(title)
    entry["parentKind"] = j_str(parent_kind)
    entry["parentId"] = if parent_id.length() > 0 { j_str(parent_id) } else { Json::null() }
    entry["url"] = match json_str_opt(obj, "url") { Some(u) => j_str(u); None => Json::null() }
    entry["lastEditedTime"] = match json_str_opt(obj, "last_edited_time") { Some(t) => j_str(t); None => Json::null() }
    items.push(j_obj(entry))
  }
  let next_cursor = json_str_opt(search, "next_cursor").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["workspaceName"] = if ws_name.length() > 0 { j_str(ws_name) } else { Json::null() }
  out["items"] = j_arr(items)
  out["hasMore"] = j_bool(json_bool_or(search, "has_more", false))
  out["nextCursor"] = if next_cursor.length() > 0 { j_str(next_cursor) } else { Json::null() }
  to_json_str(j_obj(out))
}

///|
pub fn notion_format_media_replacement(
  kind : String,
  source_type : String,
  label : String,
  url : String,
  inline_image : Bool,
  filename : String,
  failed : Bool,
) -> String {
  if failed {
    return "_[Attachment could not be migrated: " + filename + "]_"
  }
  let as_image = if source_type == "file" { inline_image } else { kind == "image" }
  if as_image { "![" + label + "](" + url + ")" } else { "[" + label + "](" + url + ")" }
}

///|
pub fn notion_extract_reload_page_ids_json(pages_json : String) -> String {
  let out : Array[Json] = []
  for item in parse_json_arr(pages_json).unwrap_or([]) {
    let o = json_obj_or_empty(Some(item))
    if json_str_opt(o, "action") == Some("updated") {
      match json_str_opt(o, "pageId") {
        Some(pid) if pid.length() > 0 => out.push(j_str(pid))
        _ => ()
      }
    }
  }
  to_json_str(j_arr(out))
}

///|
pub fn notion_classify_sync_error(is_provider_err : Bool, status : Int, message : String) -> String {
  if is_provider_err {
    "Notion HTTP " + status.to_string() + ": " + message
  } else if message.length() > 0 {
    message
  } else {
    "Sync failed"
  }
}

///|
pub fn notion_block_needs_children(block_type : String, has_children : Bool, block_id : String) -> Bool {
  has_children &&
  block_id.length() > 0 &&
  block_type != "child_page" &&
  block_type != "child_database" &&
  block_type != "link_to_page"
}

///|
pub fn notion_resolve_token_plan_json(
  import_session : String,
  source_space_id : String,
  notion_token : String,
) -> String {
  let sess_tok = trim_js(import_session)
  let out : Map[String, Json] = Map([])
  if sess_tok.length() > 0 {
    out["mode"] = j_str("session")
    out["value"] = j_str(sess_tok)
    return ok_json(out)
  }
  let sid = trim_js(source_space_id)
  if sid.length() > 0 {
    out["mode"] = j_str("space")
    out["value"] = j_str(sid)
    return ok_json(out)
  }
  let direct = trim_js(notion_token)
  if direct.length() == 0 || direct.length() > 500 {
    return err_status_json(400, "Authorize Notion import, or provide a connected sourceSpaceId or Notion integration token")
  }
  out["mode"] = j_str("direct")
  out["value"] = j_str(direct)
  ok_json(out)
}

///|
pub fn notion_validate_sync_input_json(
  target_space_id : String,
  items_len : Int,
  max_items : Int,
) -> String {
  let sid = trim_js(target_space_id)
  if sid.length() == 0 {
    return err_status_json(400, "targetSpaceId is required")
  }
  if items_len <= 0 || items_len > max_items {
    return err_status_json(400, "items must contain 1-" + max_items.to_string() + " Notion objects")
  }
  let out : Map[String, Json] = Map([])
  out["targetSpaceId"] = j_str(sid)
  ok_json(out)
}

///|
pub fn r2_build_stream_ticket_media_json(
  channel_id : String,
  message_id : String,
  att_json : String,
  obj_json : String,
) -> String {
  let att = parse_json_obj(att_json).unwrap_or(Map([]))
  let obj = parse_json_obj(obj_json).unwrap_or(Map([]))
  let media : Map[String, Json] = Map([])
  media["channelId"] = j_str(channel_id)
  media["messageId"] = j_str(message_id)
  media["attachmentId"] = att.get("id").unwrap_or(j_str(""))
  media["objectKey"] = obj.get("objectKey").unwrap_or(j_str(""))
  media["contentHash"] = obj.get("contentHash").unwrap_or(j_str(""))
  media["encodedBytes"] = obj.get("encodedBytes").unwrap_or(j_int(0))
  media["mimeType"] = att.get("mimeType").unwrap_or(j_str(""))
  media["name"] = att.get("name").unwrap_or(j_str(""))
  media["version"] = att.get("version").unwrap_or(j_int(1))
  let out : Map[String, Json] = Map([])
  out["media"] = j_obj(media)
  to_json_str(j_obj(out))
}
