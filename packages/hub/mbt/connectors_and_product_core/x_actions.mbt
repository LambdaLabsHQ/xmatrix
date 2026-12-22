///|
/// Pure X and X Article connector logic (`connectors/actions/x.ts` and `connectors/actions/x-article.ts`).

///|
const X_MAX_POST_CHARS : Int = 25000

///|
const X_MAX_POST_UTF8_BYTES : Int = 28000

///|
const X_MAX_POST_JSON_BYTES : Int = 30000

///|
const X_MAX_MARKDOWN_BYTES : Int = 24000

///|
const X_MAX_ARTICLE_JSON_BYTES : Int = 36000

///|
const X_MAX_ARTICLE_MEDIA : Int = 8

///|
fn x_is_id(s : String) -> Bool {
  is_digits_bounded(s, 1, 20)
}

///|
fn x_is_id19(s : String) -> Bool {
  is_digits_bounded(s, 1, 19)
}

///|
fn x_is_username(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 15 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F {
      return false
    }
  }
  true
}

///|
fn x_is_account(s : String) -> Bool {
  if str_starts_with(s, "@") {
    x_is_username(slice_str(s, 1, s.length()))
  } else {
    x_is_id(s)
  }
}

///|
fn x_is_media_receipt(s : String) -> Bool {
  if s.length() > 4096 || !str_starts_with(s, "xm1.") {
    return false
  }
  let rest = slice_str(s, 4, s.length())
  let dot = str_index_of(rest, ".", 0)
  if dot <= 0 {
    return false
  }
  let payload = slice_str(rest, 0, dot)
  let sig = slice_str(rest, dot + 1, rest.length())
  if !is_hex_lower_len(sig, 64) {
    return false
  }
  for i = 0; i < payload.length(); i = i + 1 {
    let cu = payload.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn x_is_media_key(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn x_is_source_seg(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 200 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x5F && cu != 0x2E && cu != 0x3A && cu != 0x2D {
      return false
    }
  }
  true
}

///|
fn x_parse_account_post(target : String) -> (String, String)? {
  let parts = split_char(target, 0x2F)
  if parts.length() != 2 {
    return None
  }
  if x_is_account(parts[0]) && x_is_id(parts[1]) {
    Some((parts[0], parts[1]))
  } else {
    None
  }
}

///|
fn x_matches_account(id : String, username : String, selector_val : String) -> Bool {
  if str_starts_with(selector_val, "@") {
    ascii_lower(username) == ascii_lower(slice_str(selector_val, 1, selector_val.length()))
  } else {
    id == selector_val
  }
}

///|
pub fn x_is_valid_post_text(value : String) -> Bool {
  trim_js(value).length() > 0 &&
  value.length() <= X_MAX_POST_CHARS &&
  utf8_byte_length(value) <= X_MAX_POST_UTF8_BYTES
}

///|
pub fn x_is_valid_id(value : String) -> Bool {
  x_is_id(value)
}

///|
pub fn x_validate_accounts_json(values_json : String) -> Bool {
  match parse_json_arr(values_json) {
    None => false
    Some(arr) => {
      for item in arr {
        match item {
          Json::Object(o) => {
            let id = json_str_opt(o, "id").unwrap_or("")
            let username = json_str_opt(o, "username").unwrap_or("")
            let gen = json_str_opt(o, "generation").unwrap_or("")
            if !x_is_id(id) || !x_is_username(username) || gen.length() == 0 || gen.length() > 200 {
              return false
            }
          }
          _ => return false
        }
      }
      true
    }
  }
}

///|
pub fn x_filter_retired_accounts_json(values_json : String) -> String {
  let out : Array[Json] = []
  match parse_json_arr(values_json) {
    Some(arr) =>
      for item in arr {
        match item {
          Json::Object(o) => {
            let id = json_str_opt(o, "id").unwrap_or("")
            let username = json_str_opt(o, "username").unwrap_or("")
            if x_is_id(id) && x_is_username(username) {
              out.push(item)
            }
          }
          _ => ()
        }
      }
    None => ()
  }
  to_json_str(j_arr(out))
}

///|
pub fn x_resolve_account_json(
  active_json : String,
  retired_json : String,
  account_selector : String,
) -> String {
  let active = parse_json_arr(active_json).unwrap_or([])
  let mut match_idx = -1
  let mut match_count = 0
  for i = 0; i < active.length(); i = i + 1 {
    match active[i] {
      Json::Object(o) => {
        let id = json_str_opt(o, "id").unwrap_or("")
        let username = json_str_opt(o, "username").unwrap_or("")
        if x_matches_account(id, username, account_selector) {
          match_idx = i
          match_count = match_count + 1
        }
      }
      _ => ()
    }
  }
  if match_count == 1 {
    let out : Map[String, Json] = Map([])
    out["index"] = j_int(match_idx)
    return ok_json(out)
  }
  if match_count == 0 {
    let retired = parse_json_arr(retired_json).unwrap_or([])
    let mut retired_match = false
    for item in retired {
      match item {
        Json::Object(o) => {
          let id = json_str_opt(o, "id").unwrap_or("")
          let username = json_str_opt(o, "username").unwrap_or("")
          if x_matches_account(id, username, account_selector) {
            retired_match = true
            break
          }
        }
        _ => ()
      }
    }
    if retired_match {
      let out : Map[String, Json] = Map([])
      out["ok"] = j_bool(false)
      out["remedy"] = j_bool(true)
      out["status"] = j_int(401)
      out["error"] = j_str("This X account used retired OAuth 2.0; reconnect it with your X Developer App OAuth 1.0a keys in Apps → X")
      return to_json_str(j_obj(out))
    }
    if active.length() == 0 && retired.length() > 0 {
      let out : Map[String, Json] = Map([])
      out["ok"] = j_bool(false)
      out["remedy"] = j_bool(true)
      out["status"] = j_int(401)
      out["error"] = j_str("Your X accounts used retired OAuth 2.0; reconnect them with your X Developer App OAuth 1.0a keys in Apps → X")
      return to_json_str(j_obj(out))
    }
    if active.length() == 0 {
      let out : Map[String, Json] = Map([])
      out["ok"] = j_bool(false)
      out["remedy"] = j_bool(true)
      out["status"] = j_int(409)
      out["error"] = j_str("You have no connected X accounts; add one with your X Developer App OAuth 1.0a keys in Apps → X")
      return to_json_str(j_obj(out))
    }
  }
  err_status_json(409, "Select exactly one of your connected X accounts by account ID or @handle")
}

///|
pub fn x_verify_frozen_account_json(
  active_json : String,
  account_id : String,
  account_generation : String,
  account_username : String,
) -> String {
  if account_id.length() == 0 || account_generation.length() == 0 || account_username.length() == 0 {
    return err_status_json(409, "X account approval is incomplete; request a new approval")
  }
  let active = parse_json_arr(active_json).unwrap_or([])
  let mut match_idx = -1
  let mut match_count = 0
  for i = 0; i < active.length(); i = i + 1 {
    match active[i] {
      Json::Object(o) =>
        if json_str_opt(o, "id").unwrap_or("") == account_id &&
          json_str_opt(o, "generation").unwrap_or("") == account_generation &&
          json_str_opt(o, "username").unwrap_or("") == account_username {
          match_idx = i
          match_count = match_count + 1
        }
      _ => ()
    }
  }
  if match_count != 1 {
    return err_status_json(409, "The approved X account changed or was reconnected; request a new approval")
  }
  let out : Map[String, Json] = Map([])
  out["index"] = j_int(match_idx)
  ok_json(out)
}

///|
pub fn x_parse_action_json(action : String, target : String, text : String) -> String {
  let trimmed = trim_js(text)
  if action == "accounts" {
    if target == "*" && trimmed.length() == 0 {
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(Map([]))
      return ok_json(out)
    }
    return err_json("list your connected X accounts with @x:accounts:*")
  }
  if action == "read_post" {
    if trimmed.length() > 0 {
      return err_json("read_post does not take extra text")
    }
    match x_parse_account_post(target) {
      Some((acc, post_id)) => {
        let v : Map[String, Json] = Map([])
        v["account"] = j_str(acc)
        v["postId"] = j_str(post_id)
        let out : Map[String, Json] = Map([])
        out["value"] = j_obj(v)
        return ok_json(out)
      }
      None => return err_json("name an explicit X account and post ID: <account ID or @handle>/<post ID>")
    }
  }
  if action == "delete_post" {
    if trimmed.length() > 0 {
      return err_json("delete_post does not take extra text")
    }
    match x_parse_account_post(target) {
      Some((acc, post_id)) => {
        let v : Map[String, Json] = Map([])
        v["account"] = j_str(acc)
        v["postId"] = j_str(post_id)
        let out : Map[String, Json] = Map([])
        out["value"] = j_obj(v)
        return ok_json(out)
      }
      None => return err_json("name an explicit X account and post ID: <account ID or @handle>/<post ID>")
    }
  }
  if action == "timeline" {
    if trimmed.length() > 0 {
      return err_json("timeline does not take extra text")
    }
    if x_is_account(target) {
      let v : Map[String, Json] = Map([])
      v["account"] = j_str(target)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      return ok_json(out)
    }
    return err_json("name an explicit X account ID or @handle; there is no default account")
  }
  if action == "edit_post" {
    let (acc, post_id) = match x_parse_account_post(target) {
      Some(pair) => pair
      None => return err_json("name an explicit X account and post ID: <account ID or @handle>/<post ID>")
    }
    if utf8_byte_length(text) > X_MAX_POST_JSON_BYTES {
      return err_json("edit_post input is too large")
    }
    let body = match parse_json_opt(text) {
      Some(Json::Object(o)) => o
      Some(_) => return err_json("edit_post JSON accepts only {\"text\":\"…\"}")
      None => return err_json("supply a JSON object containing text: @x:edit_post:<account>/<postId> {\"text\":\"…\"}")
    }
    let mut bad_key = false
    body.each(fn(k, _) { if k != "text" { bad_key = true } })
    if bad_key {
      return err_json("edit_post JSON accepts only {\"text\":\"…\"}")
    }
    let post_txt = match json_str_opt(body, "text") {
      Some(s) if x_is_valid_post_text(s) => s
      _ => return err_json("write a nonempty replacement post within X's character limit")
    }
    let v : Map[String, Json] = Map([])
    v["account"] = j_str(acc)
    v["postId"] = j_str(post_id)
    v["text"] = j_str(post_txt)
    let out : Map[String, Json] = Map([])
    out["value"] = j_obj(v)
    return ok_json(out)
  }
  // post or quote
  let quote = action == "quote"
  let v : Map[String, Json] = Map([])
  if quote {
    match x_parse_account_post(target) {
      Some((acc, post_id)) => {
        v["account"] = j_str(acc)
        v["postId"] = j_str(post_id)
      }
      None => return err_json("name an explicit X account and post ID: <account ID or @handle>/<post ID>")
    }
  } else {
    if !x_is_account(target) {
      return err_json("name an explicit X account ID or @handle; there is no default account")
    }
    v["account"] = j_str(target)
  }
  let max_bytes = if quote { X_MAX_POST_UTF8_BYTES } else { X_MAX_POST_JSON_BYTES }
  if utf8_byte_length(text) > max_bytes {
    return err_json("post input is too large; keep text within 25,000 characters (28,000 UTF-8 bytes)")
  }
  let mut post_txt : String? = None
  if quote {
    post_txt = Some(text)
  } else {
    let fields = match parse_json_opt(text) {
      Some(Json::Object(o)) => o
      Some(_) => return err_json("supply text and optional replyTo, mediaReceipt, or mediaReceipts; arbitrary media IDs and other post fields are not accepted")
      None => return err_json("supply a JSON object containing text")
    }
    let allowed = ["text", "mediaReceipt", "mediaReceipts", "replyTo"]
    let mut bad_key = false
    fields.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad_key = true } })
    if bad_key {
      return err_json("supply text and optional replyTo, mediaReceipt, or mediaReceipts; arbitrary media IDs and other post fields are not accepted")
    }
    post_txt = json_str_opt(fields, "text")
    if fields.contains("mediaReceipt") && fields.contains("mediaReceipts") {
      return err_json("supply either mediaReceipt or mediaReceipts, not both")
    }
    if fields.contains("mediaReceipt") {
      match json_str_opt(fields, "mediaReceipt") {
        Some(r) if x_is_media_receipt(r) => v["mediaReceipt"] = j_str(r)
        _ => return err_json("mediaReceipt must be the receipt issued by upload_media or upload_video for this account and Channel")
      }
    }
    if fields.contains("mediaReceipts") {
      match json_arr_opt(fields, "mediaReceipts") {
        Some(arr) if arr.length() >= 1 && arr.length() <= 4 => {
          let receipts : Array[Json] = []
          for item in arr {
            match item {
              Json::String(r) if x_is_media_receipt(r) => receipts.push(j_str(r))
              _ => return err_json("mediaReceipts must be an array of 1 to 4 receipts issued by upload_media or upload_video for this account and Channel")
            }
          }
          v["mediaReceipts"] = j_str(to_json_str(j_arr(receipts)))
        }
        _ => return err_json("mediaReceipts must be an array of 1 to 4 receipts issued by upload_media or upload_video for this account and Channel")
      }
    }
    if fields.contains("replyTo") {
      match json_str_opt(fields, "replyTo") {
        Some(r) if x_is_id(r) => v["replyTo"] = j_str(r)
        _ => return err_json("replyTo must be a numeric X post ID")
      }
    }
  }
  match post_txt {
    Some(t) if x_is_valid_post_text(t) => {
      v["text"] = j_str(t)
      let out : Map[String, Json] = Map([])
      out["value"] = j_obj(v)
      ok_json(out)
    }
    _ => err_json("write a nonempty post within X's 25,000-character Premium limit (280 for standard accounts)")
  }
}

///|
fn x_parse_public_metrics_obj(val : Json?) -> Map[String, Json]? {
  match val {
    Some(Json::Object(raw)) => {
      let keys = ["impression_count", "like_count", "retweet_count", "reply_count", "quote_count", "bookmark_count"]
      let out : Map[String, Json] = Map([])
      for k in keys {
        match json_num_opt(raw, k) {
          Some(n) if n == n => out[k] = j_num(n)
          _ => ()
        }
      }
      if out.length() > 0 { Some(out) } else { None }
    }
    _ => None
  }
}

///|
fn x_format_metrics(metrics : Map[String, Json]?) -> String {
  match metrics {
    None => ""
    Some(m) => {
      let parts : Array[String] = []
      let pairs : Array[(String, String)] = [
        ("impression_count", "views"),
        ("like_count", "likes"),
        ("retweet_count", "reposts"),
        ("reply_count", "replies"),
        ("bookmark_count", "bookmarks"),
        ("quote_count", "quotes"),
      ]
      for pair in pairs {
        match json_num_opt(m, pair.0) {
          Some(n) => {
            let s = if is_safe_integer_d(n) { n.to_int64().to_string() } else { n.to_string() }
            parts.push(pair.1 + "=" + s)
          }
          None => ()
        }
      }
      join_strings(parts, " · ")
    }
  }
}

///|
fn x_parse_response_post_val(val : Json?) -> Result[(String, String, String, Map[String, Json]?), String] {
  let post = match val {
    Some(Json::Object(o)) => o
    _ => return Err("X did not return a post")
  }
  let id = match json_str_opt(post, "id") {
    Some(s) if x_is_id(s) => s
    _ => return Err("X did not return a valid post")
  }
  let text = match json_str_opt(post, "text") {
    Some(s) => s
    None => return Err("X did not return a valid post")
  }
  let created_at = match json_nonempty_str(post, "created_at") {
    Some(s) => s
    None => ""
  }
  let metrics = x_parse_public_metrics_obj(post.get("public_metrics"))
  Ok((id, text, created_at, metrics))
}

///|
pub fn x_parse_response_post_json(payload_json : String) -> String {
  let data = match parse_json_obj(payload_json) {
    Some(o) => o.get("data")
    None => None
  }
  match x_parse_response_post_val(data) {
    Err(msg) => err_status_json(502, msg)
    Ok((id, text, created_at, metrics)) => {
      let out : Map[String, Json] = Map([])
      out["id"] = j_str(id)
      out["text"] = j_str(text)
      if created_at.length() > 0 {
        out["createdAt"] = j_str(created_at)
      }
      match metrics {
        Some(m) => out["publicMetrics"] = j_obj(m)
        None => ()
      }
      ok_json(out)
    }
  }
}

///|
pub fn x_format_accounts_summary_json(active_json : String, retired_json : String) -> String {
  let active = parse_json_arr(active_json).unwrap_or([])
  let retired = parse_json_arr(retired_json).unwrap_or([])
  let format_list = fn(items : Array[Json]) -> String {
    let lines : Array[String] = []
    for item in items {
      let o = json_obj_or_empty(Some(item))
      lines.push("@" + json_str_opt(o, "username").unwrap_or("") + " (" + json_str_opt(o, "id").unwrap_or("") + ")")
    }
    join_strings(lines, "\n")
  }
  let retired_note = if retired.length() > 0 {
    "Retired OAuth 2.0 X accounts awaiting BYO OAuth 1.0a keys in Apps → X:\n" + format_list(retired)
  } else {
    ""
  }
  if active.length() > 0 {
    let active_str = "Your connected X accounts:\n" + format_list(active)
    if retired_note.length() > 0 { active_str + "\n\n" + retired_note } else { active_str }
  } else if retired_note.length() > 0 {
    "You have no active OAuth 1.0a X accounts.\n\n" + retired_note
  } else {
    "You have no connected X accounts."
  }
}

///|
pub fn x_format_read_post_json(
  expected_post_id : String,
  account_id : String,
  account_username : String,
  payload_json : String,
) -> String {
  let data = match parse_json_obj(payload_json) {
    Some(o) => o.get("data")
    None => None
  }
  let (id, text, created_at, metrics) = match x_parse_response_post_val(data) {
    Ok(v) => v
    Err(msg) => return err_status_json(502, msg)
  }
  if id != expected_post_id {
    return err_status_json(502, "X returned a different post")
  }
  let metrics_line = x_format_metrics(metrics)
  let meta_parts : Array[String] = []
  if created_at.length() > 0 { meta_parts.push(created_at) }
  if metrics_line.length() > 0 { meta_parts.push(metrics_line) }
  let meta_prefix = join_strings(meta_parts, " | ")
  let summary = "X post " + id + ", read as @" + account_username + " (X account " + account_id + ")" +
    (if meta_prefix.length() > 0 { " [" + meta_prefix + "]" } else { "" }) +
    ":\n" + quote_retrieved_text(text, 4000)
  let data_obj : Map[String, Json] = Map([])
  data_obj["id"] = j_str(id)
  if created_at.length() > 0 { data_obj["createdAt"] = j_str(created_at) }
  match metrics {
    Some(m) => data_obj["publicMetrics"] = j_obj(m)
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out["summary"] = j_str(summary)
  out["url"] = j_str("https://x.com/i/status/" + id)
  out["data"] = j_obj(data_obj)
  ok_json(out)
}

///|
pub fn x_format_timeline_json(
  account_id : String,
  account_username : String,
  payload_json : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let rows : Array[Json] = match payload.get("data") {
    None => if payload.contains("errors") { return err_status_json(502, "X did not return a valid timeline") } else { [] }
    Some(Json::Array(a)) => a
    _ => return err_status_json(502, "X did not return a valid timeline")
  }
  let limit = int_min(rows.length(), 10)
  let sections : Array[String] = []
  let posts_data : Array[Json] = []
  for i = 0; i < limit; i = i + 1 {
    let (id, text, created_at, metrics) = match x_parse_response_post_val(Some(rows[i])) {
      Ok(v) => v
      Err(msg) => return err_status_json(502, msg)
    }
    let metrics_line = x_format_metrics(metrics)
    let hdr_parts : Array[String] = [id]
    if created_at.length() > 0 { hdr_parts.push(created_at) }
    if metrics_line.length() > 0 { hdr_parts.push(metrics_line) }
    let body_text = if text.length() > 1000 {
      slice_str(text, 0, 1000) + "\n[Post text truncated.]"
    } else {
      text
    }
    sections.push(join_strings(hdr_parts, " | ") + "\n" + body_text)
    let p : Map[String, Json] = Map([])
    p["id"] = j_str(id)
    if created_at.length() > 0 { p["createdAt"] = j_str(created_at) }
    match metrics {
      Some(m) => p["publicMetrics"] = j_obj(m)
      None => ()
    }
    posts_data.push(j_obj(p))
  }
  let content = join_strings(sections, "\n\n")
  let summary = "X timeline for @" + account_username + " (X account " + account_id + "); " +
    posts_data.length().to_string() + " posts:\n" +
    quote_retrieved_text(if content.length() > 0 { content } else { "No posts returned." }, 12000)
  let data_obj : Map[String, Json] = Map([])
  data_obj["account"] = j_str(account_username)
  data_obj["posts"] = j_arr(posts_data)
  let out : Map[String, Json] = Map([])
  out["summary"] = j_str(summary)
  out["data"] = j_obj(data_obj)
  ok_json(out)
}

///|
pub fn x_verify_delete_response(payload_json : String) -> Bool {
  match parse_json_obj(payload_json) {
    Some(o) =>
      match json_obj_opt(o, "data") {
        Some(d) => json_bool_or(d, "deleted", false)
        None => false
      }
    None => false
  }
}

///|
fn x_article_parse_media_entry(val : Json, allow : String) -> Map[String, Json]? {
  match val {
    Json::String(s) => {
      if x_is_media_receipt(s) {
        let out : Map[String, Json] = Map([])
        out["kind"] = j_str("receipt")
        out["receipt"] = j_str(s)
        out["allow"] = j_str(allow)
        return Some(out)
      }
      let parts = split_char(s, 0x2F)
      if parts.length() == 2 && x_is_source_seg(parts[0]) && x_is_source_seg(parts[1]) {
        let ref_obj : Map[String, Json] = Map([])
        ref_obj["messageId"] = j_str(parts[0])
        ref_obj["attachmentId"] = j_str(parts[1])
        let out : Map[String, Json] = Map([])
        out["kind"] = j_str("attachment")
        out["ref"] = j_obj(ref_obj)
        out["allow"] = j_str(allow)
        return Some(out)
      }
      None
    }
    _ => None
  }
}

///|
fn x_article_parse_media_record(raw : Json, field_name : String, allow : String) -> Result[Map[String, Json], String] {
  let obj = match raw {
    Json::Object(o) => o
    _ => return Err(field_name + " must be an object mapping media keys to <messageId>/<attachmentId> or upload receipts")
  }
  let parsed : Map[String, Json] = Map([])
  let mut err_msg = ""
  obj.each(fn(k, v) {
    if err_msg.length() > 0 {
      return
    }
    if !x_is_media_key(k) {
      err_msg = "invalid article media key \"" + k + "\"; use letters, digits, - or _"
      return
    }
    match x_article_parse_media_entry(v, allow) {
      Some(entry) => parsed[k] = j_obj(entry)
      None =>
        err_msg = field_name + "." + k + " must name a Channel attachment as <messageId>/<attachmentId> or an upload_media/upload_video receipt"
    }
  })
  if err_msg.length() > 0 { Err(err_msg) } else { Ok(parsed) }
}

///|
pub fn x_article_parse_statement_json(action : String, target : String, text : String) -> String {
  if action == "publish_article" {
    let parts = split_char(target, 0x2F)
    if parts.length() == 2 && x_is_account(parts[0]) && x_is_id19(parts[1]) {
      if trim_js(text).length() > 0 {
        return err_json("publishing an existing Article draft takes no extra text: @x:publish_article:<account>/<draftId>")
      }
      let out : Map[String, Json] = Map([])
      out["mode"] = j_str("existing_draft")
      out["account"] = j_str(parts[0])
      out["draftId"] = j_str(parts[1])
      return ok_json(out)
    }
  }
  if !x_is_account(target) {
    return err_json("name an explicit X account ID or @handle; there is no default account")
  }
  if utf8_byte_length(text) > X_MAX_ARTICLE_JSON_BYTES {
    return err_json("article input is too large; keep markdown within 24,000 UTF-8 bytes")
  }
  let fields = match parse_json_opt(text) {
    Some(Json::Object(o)) => o
    Some(_) => return err_json("article JSON accepts only title, markdown, optional coverImage/coverMedia, optional images, and optional media")
    None => return err_json("supply a JSON object: {\"title\":\"…\",\"markdown\":\"…\",\"coverImage\":\"optional <msg>/<att>\",\"images\":{\"key\":\"<msg>/<att>\"},\"media\":{\"key\":\"<msg>/<att> or receipt\"}}")
  }
  let allowed = ["title", "markdown", "coverImage", "coverMedia", "images", "media"]
  let mut bad_key = false
  fields.each(fn(k, _) { if !str_arr_contains(allowed, k) { bad_key = true } })
  if bad_key {
    return err_json("article JSON accepts only title, markdown, optional coverImage/coverMedia, optional images, and optional media")
  }
  let raw_title = match json_str_opt(fields, "title") {
    Some(s) if trim_js(s).length() > 0 && trim_js(s).length() <= 200 => s
    _ => return err_json("article title must be 1 to 200 characters")
  }
  let markdown = match json_str_opt(fields, "markdown") {
    Some(s) if trim_js(s).length() > 0 && utf8_byte_length(s) <= X_MAX_MARKDOWN_BYTES => s
    _ => return err_json("article markdown must be nonempty and at most 24,000 UTF-8 bytes")
  }
  if fields.contains("coverImage") && fields.contains("coverMedia") {
    return err_json("supply either coverImage or coverMedia, not both")
  }
  let mut cover : Map[String, Json]? = None
  if fields.contains("coverImage") {
    match x_article_parse_media_entry(fields.get("coverImage").unwrap_or(Json::null()), "image") {
      Some(c) => cover = Some(c)
      None => return err_json("coverImage must name a Channel image attachment as <messageId>/<attachmentId> or an upload_media receipt")
    }
  } else if fields.contains("coverMedia") {
    match x_article_parse_media_entry(fields.get("coverMedia").unwrap_or(Json::null()), "any") {
      Some(c) => cover = Some(c)
      None => return err_json("coverMedia must name a Channel media attachment as <messageId>/<attachmentId> or an upload_media/upload_video receipt")
    }
  }
  let images : Map[String, Json] = if fields.contains("images") {
    match x_article_parse_media_record(fields.get("images").unwrap_or(Json::null()), "images", "image") {
      Ok(m) => m
      Err(msg) => return err_json(msg)
    }
  } else {
    Map([])
  }
  let media : Map[String, Json] = if fields.contains("media") {
    match x_article_parse_media_record(fields.get("media").unwrap_or(Json::null()), "media", "any") {
      Ok(m) => m
      Err(msg) => return err_json(msg)
    }
  } else {
    Map([])
  }
  let mut dup_key = ""
  media.each(fn(k, _) { if dup_key.length() == 0 && images.contains(k) { dup_key = k } })
  if dup_key.length() > 0 {
    return err_json("duplicate article media key \"" + dup_key + "\" declared in both images and media")
  }
  if images.length() + media.length() > X_MAX_ARTICLE_MEDIA {
    return err_json("X Article accepts at most " + X_MAX_ARTICLE_MEDIA.to_string() + " inline media items")
  }
  let out : Map[String, Json] = Map([])
  out["mode"] = j_str("markdown")
  out["account"] = j_str(target)
  out["rawTitle"] = j_str(raw_title)
  out["title"] = j_str(trim_js(raw_title))
  out["markdown"] = j_str(markdown)
  match cover {
    Some(c) => out["cover"] = j_obj(c)
    None => ()
  }
  out["images"] = j_obj(images)
  out["media"] = j_obj(media)
  ok_json(out)
}

///|
pub fn x_article_validate_category_for_allow(category : String, allow : String, label : String) -> String {
  if allow == "image" && category != "tweet_image" {
    return "Article " + label + " must be a PNG, JPEG, or WebP image"
  }
  if allow == "gif" && category != "tweet_gif" {
    return "Article " + label + " must be a GIF"
  }
  if allow == "video" && category != "tweet_video" {
    return "Article " + label + " must be an MP4 or MOV video"
  }
  ""
}

///|
pub fn x_article_parse_response_field_json(payload_json : String, field : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let data = match json_obj_opt(payload, "data") {
    Some(d) => d
    None => return err_status_json(502, "X did not return a valid Article response")
  }
  match json_str_opt(data, field) {
    Some(v) if x_is_id19(v) => {
      let out : Map[String, Json] = Map([])
      out["value"] = j_str(v)
      ok_json(out)
    }
    _ => err_status_json(502, "X did not return a valid Article " + field)
  }
}

///|
pub fn x_article_read_frozen_media_json(
  has_frozen_media : Bool,
  frozen_media_json : String,
  has_frozen_images : Bool,
  frozen_images_json : String,
) -> String {
  if has_frozen_media {
    return frozen_media_json
  }
  if has_frozen_images {
    let legacy = parse_json_obj(frozen_images_json).unwrap_or(Map([]))
    let inline : Map[String, Json] = Map([])
    match json_obj_opt(legacy, "inline") {
      Some(m) =>
        m.each(fn(k, v) {
          let entry : Map[String, Json] = Map([])
          entry["kind"] = j_str("attachment")
          entry["prepared"] = v
          entry["allow"] = j_str("image")
          inline[k] = j_obj(entry)
        })
      None => ()
    }
    let out : Map[String, Json] = Map([])
    match legacy.get("cover") {
      Some(Json::Object(c)) => {
        let entry : Map[String, Json] = Map([])
        entry["kind"] = j_str("attachment")
        entry["prepared"] = j_obj(c)
        entry["allow"] = j_str("image")
        out["cover"] = j_obj(entry)
      }
      _ => ()
    }
    out["inline"] = j_obj(inline)
    return to_json_str(j_obj(out))
  }
  let out : Map[String, Json] = Map([])
  out["inline"] = j_obj(Map([]))
  to_json_str(j_obj(out))
}

///|
pub fn x_article_is_valid_id19(value : String) -> Bool {
  x_is_id19(value)
}
