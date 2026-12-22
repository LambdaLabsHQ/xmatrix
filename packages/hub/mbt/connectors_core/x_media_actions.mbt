///|
/// Pure parsing and summary formatting for X media upload, publish, and thread
/// actions (`packages/hub/src/connectors/actions/x-media.ts`).

///|
const X_MAX_THREAD_POSTS : Int = 10

///|
const X_MAX_THREAD_ATTACHMENTS : Int = 12

///|
fn is_x_account_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 20 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_digit(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn is_x_account_target(s : String) -> Bool {
  if is_x_account_id(s) {
    return true
  }
  let len = s.length()
  if len < 2 || len > 16 || cu_at(s, 0) != 0x40 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 0x5F) {
      return false
    }
  }
  true
}

///|
fn is_x_source_part(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 200 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x3A ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn parse_x_source_ref(s : String) -> (String, String)? {
  let parts = split_char(s, 0x2F)
  if parts.length() != 2 {
    return None
  }
  if is_x_source_part(parts[0]) && is_x_source_part(parts[1]) {
    Some((parts[0], parts[1]))
  } else {
    None
  }
}

///|
fn parse_x_media_list(v : Json) -> Result[Array[Json], String] {
  let raw : Array[Json] = match v {
    String(s) => [Json::string(s)]
    Array(arr) => arr
    _ =>
      return Err(
        "media must list 1 to 4 Channel attachments as <messageId>/<attachmentId>",
      )
  }
  if raw.length() < 1 || raw.length() > 4 {
    return Err(
      "media must list 1 to 4 Channel attachments as <messageId>/<attachmentId>",
    )
  }
  let refs : Array[Json] = []
  for item in raw {
    match item {
      String(s) =>
        match parse_x_source_ref(s) {
          Some((msg_id, att_id)) =>
            refs.push(
              Json::object(
                Map([
                  ("messageId", Json::string(msg_id)),
                  ("attachmentId", Json::string(att_id)),
                ]),
              ),
            )
          None =>
            return Err(
              "every media entry must name a Channel attachment as <messageId>/<attachmentId>",
            )
        }
      _ =>
        return Err(
          "every media entry must name a Channel attachment as <messageId>/<attachmentId>",
        )
    }
  }
  Ok(refs)
}

///|
fn has_only_keys(m : Map[String, Json], allowed : Array[String]) -> Bool {
  for k, _ in m {
    let mut ok = false
    for a in allowed {
      if k == a {
        ok = true
        break
      }
    }
    if !ok {
      return false
    }
  }
  true
}

///|
fn parse_x_account_json(
  target : String,
  text : String,
  max_bytes : Int,
  allowed_keys : Array[String],
  usage : String,
  keys_error : String,
) -> Result[Map[String, Json], String] {
  if !is_x_account_target(target) {
    return Err(
      "name an explicit X account ID or @handle; there is no default account",
    )
  }
  if utf8_byte_length(text) > max_bytes {
    return Err(
      "input is too large; keep JSON within " +
      max_bytes.to_string() +
      " UTF-8 bytes",
    )
  }
  let m = match parse_json_obj(text) {
    Some(v) => v
    None => return Err(usage)
  }
  if !has_only_keys(m, allowed_keys) {
    return Err(keys_error)
  }
  Ok(m)
}

///|
pub fn x_media_parse_action(
  action : String,
  target : String,
  text : String,
) -> PlanResult {
  if action == "upload_video" || action == "upload_media" {
    let desc = if action == "upload_video" {
      "an MP4 or MOV attachment"
    } else {
      "an image/GIF/MP4/MOV attachment"
    }
    match parse_x_source_ref(trim_str(text)) {
      Some((msg_id, att_id)) if is_x_account_target(target) =>
        plan_ok_obj(
          Map([
            ("account", Json::string(target)),
            ("messageId", Json::string(msg_id)),
            ("attachmentId", Json::string(att_id)),
          ]),
        )
      _ =>
        plan_err(
          400,
          "select an explicit account and " +
          desc +
          " in this Channel: @x:" +
          action +
          ":<account ID or @handle> <messageId>/<attachmentId>",
        )
    }
  } else if action == "publish_video" {
    let usage = "select an explicit account, the post text and an MP4 or MOV attachment in this Channel: @x:publish_video:<account ID or @handle> {\"text\":\"…\",\"video\":\"<messageId>/<attachmentId>\"}"
    if !is_x_account_target(target) || utf8_byte_length(text) > 30000 {
      return plan_err(400, usage)
    }
    let m = match parse_json_obj(text) {
      Some(v) if has_only_keys(v, ["text", "video", "replyTo"]) => v
      _ => return plan_err(400, usage)
    }
    let video_str = match m.get("video") {
      Some(String(s)) => s
      _ => return plan_err(400, usage)
    }
    let (msg_id, att_id) = match parse_x_source_ref(video_str) {
      Some(pair) => pair
      None => return plan_err(400, usage)
    }
    let reply_to = match m.get("replyTo") {
      None => ""
      Some(String(s)) if is_x_account_id(s) => s
      _ => return plan_err(400, usage)
    }
    let out : Map[String, Json] = Map([
      ("account", Json::string(target)),
      ("messageId", Json::string(msg_id)),
      ("attachmentId", Json::string(att_id)),
    ])
    match m.get("text") {
      Some(v) => out.set("textRaw", v)
      None => ()
    }
    if reply_to.length() > 0 {
      out.set("replyTo", Json::string(reply_to))
    }
    plan_ok_obj(out)
  } else if action == "publish_media" {
    let m = match
      parse_x_account_json(
        target,
        text,
        30000,
        ["text", "media", "replyTo"],
        "supply JSON: @x:publish_media:<account> {\"text\":\"…\",\"media\":[\"<messageId>/<attachmentId>\"]}",
        "publish_media accepts only text, media (1–4 attachments), and optional replyTo",
      ) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let reply_to = match m.get("replyTo") {
      None => ""
      Some(String(s)) if is_x_account_id(s) => s
      _ => return plan_err(400, "replyTo must be a numeric X post ID")
    }
    let media_val = match m.get("media") {
      Some(v) => v
      None => Json::null()
    }
    let refs = match parse_x_media_list(media_val) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let out : Map[String, Json] = Map([
      ("account", Json::string(target)),
      ("mediaRefs", Json::string(Json::array(refs).stringify())),
    ])
    match m.get("text") {
      Some(v) => out.set("textRaw", v)
      None => ()
    }
    if reply_to.length() > 0 {
      out.set("replyTo", Json::string(reply_to))
    }
    plan_ok_obj(out)
  } else if action == "thread" {
    let m = match
      parse_x_account_json(
        target,
        text,
        28000,
        ["posts", "replyTo"],
        "supply JSON: @x:thread:<account> {\"posts\":[{\"text\":\"…\",\"media\":[\"optional <msg>/<att>\"]},{\"text\":\"…\"}]}",
        "thread accepts only posts (2–10 items) and optional replyTo",
      ) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let reply_to = match m.get("replyTo") {
      None => ""
      Some(String(s)) if is_x_account_id(s) => s
      _ => return plan_err(400, "replyTo must be a numeric X post ID")
    }
    let posts_arr = match m.get("posts") {
      Some(Array(arr)) if arr.length() >= 2 &&
        arr.length() <= X_MAX_THREAD_POSTS => arr
      _ =>
        return plan_err(
          400,
          "thread requires 2 to " + X_MAX_THREAD_POSTS.to_string() + " posts",
        )
    }
    let parsed_posts : Array[Json] = []
    let mut total_media = 0
    for idx = 0; idx < posts_arr.length(); idx = idx + 1 {
      let post_obj = match posts_arr[idx] {
        Object(o) if has_only_keys(o, ["text", "media"]) => o
        _ =>
          return plan_err(
            400,
            "thread post #" +
            (idx + 1).to_string() +
            " accepts only text and optional media",
          )
      }
      let media_refs : Array[Json] = match post_obj.get("media") {
        None => []
        Some(v) =>
          match parse_x_media_list(v) {
            Ok(refs) => {
              total_media = total_media + refs.length()
              refs
            }
            Err(e) =>
              return plan_err(
                400,
                "thread post #" + (idx + 1).to_string() + ": " + e,
              )
          }
      }
      let post_entry : Map[String, Json] = Map([
        ("media", Json::array(media_refs)),
      ])
      match post_obj.get("text") {
        Some(v) => post_entry.set("text", v)
        None => ()
      }
      parsed_posts.push(Json::object(post_entry))
    }
    if total_media > X_MAX_THREAD_ATTACHMENTS {
      return plan_err(
        400,
        "thread accepts at most " +
        X_MAX_THREAD_ATTACHMENTS.to_string() +
        " total media attachments",
      )
    }
    let out : Map[String, Json] = Map([
      ("account", Json::string(target)),
      ("postCount", Json::string(parsed_posts.length().to_string())),
      ("posts", Json::array(parsed_posts)),
    ])
    if reply_to.length() > 0 {
      out.set("replyTo", Json::string(reply_to))
    }
    plan_ok_obj(out)
  } else {
    let receipt = trim_str(text)
    if is_x_account_target(target) && receipt.length() > 0 {
      plan_ok_obj(
        Map([
          ("account", Json::string(target)),
          ("receipt", Json::string(receipt)),
        ]),
      )
    } else {
      plan_err(
        400,
        "select an explicit account and its upload_media or upload_video receipt: @x:media_status:<account ID or @handle> <receipt>",
      )
    }
  }
}

///|
pub fn x_media_format_upload_summary(input_json : String) -> String {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return ""
  }
  let kind = j_str(m, "kind")
  let username = j_str(m, "username")
  let account_id = j_str(m, "accountId")
  let media_id = j_str(m, "mediaId")
  let state = j_str(m, "state")
  let check_after = j_int_opt(m, "checkAfterSeconds").unwrap_or(0)
  let msg_id = j_str(m, "messageId")
  let att_id = j_str(m, "attachmentId")
  let source_size = j_str(m, "sourceSize")
  let source_hash = j_str(m, "sourceHash")
  let source_name = j_str(m, "sourceName")
  let receipt_label = j_str(m, "receiptLabel")
  let receipt = j_str(m, "receipt")
  let check_str = if check_after > 0 {
    " Check media_status after " + check_after.to_string() + " seconds."
  } else {
    ""
  }
  "Uploaded " +
  kind +
  " as @" +
  username +
  " (X account " +
  account_id +
  "); media " +
  media_id +
  "; processing " +
  state +
  "." +
  check_str +
  "\nApproved source: " +
  msg_id +
  "/" +
  att_id +
  "; " +
  source_size +
  " bytes; SHA-256 " +
  source_hash +
  ".\nFilename:\n" +
  quote_retrieved_text(source_name, 255) +
  "\n" +
  receipt_label +
  " (valid for this account and Channel only):\n" +
  receipt
}

///|
pub fn x_media_format_publish_summary(input_json : String) -> String {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return ""
  }
  let mode = j_str(m, "mode")
  let username = j_str(m, "username")
  let account_id = j_str(m, "accountId")
  let post_id = j_str(m, "postId")
  if mode == "video" {
    "Posted with video as @" +
    username +
    " (X account " +
    account_id +
    "): " +
    post_id +
    "\nApproved source: " +
    j_str(m, "messageId") +
    "/" +
    j_str(m, "attachmentId") +
    "; " +
    j_str(m, "sourceSize") +
    " bytes; SHA-256 " +
    j_str(m, "sourceHash") +
    "."
  } else {
    let items = j_arr(m, "items")
    let sources : Array[String] = []
    for item in items {
      match item {
        Object(o) =>
          sources.push(
            j_str(o, "messageId") +
            "/" +
            j_str(o, "attachmentId") +
            " (" +
            j_str(o, "sourceSize") +
            " bytes, SHA-256 " +
            j_str(o, "sourceHash") +
            ")",
          )
        _ => ()
      }
    }
    let count = items.length()
    "Posted with " +
    count.to_string() +
    " media attachment" +
    (if count == 1 { "" } else { "s" }) +
    " as @" +
    username +
    " (X account " +
    account_id +
    "): " +
    post_id +
    "\nApproved sources: " +
    join_strings(sources, "; ") +
    "."
  }
}

///|
pub fn x_media_format_thread_summary(input_json : String) -> String {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return ""
  }
  let username = j_str(m, "username")
  let account_id = j_str(m, "accountId")
  let published = j_arr(m, "published")
  let lines : Array[String] = []
  for i = 0; i < published.length(); i = i + 1 {
    match published[i] {
      Object(o) =>
        lines.push(
          (i + 1).to_string() +
          ". " +
          j_str(o, "id") +
          " — " +
          j_str(o, "url"),
        )
      _ => ()
    }
  }
  "Published thread (" +
  published.length().to_string() +
  " posts) as @" +
  username +
  " (X account " +
  account_id +
  "):\n" +
  join_strings(lines, "\n")
}

///|
pub fn x_media_format_thread_partial_error(input_json : String) -> String {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return ""
  }
  let failed_index = j_int_opt(m, "failedIndex").unwrap_or(0)
  let reason = j_str(m, "reason")
  let published = j_arr(m, "published")
  let parts : Array[String] = []
  let mut last_id = ""
  for i = 0; i < published.length(); i = i + 1 {
    match published[i] {
      Object(o) => {
        let id = j_str(o, "id")
        last_id = id
        parts.push(
          "#" + (i + 1).to_string() + " " + id + " (" + j_str(o, "url") + ")",
        )
      }
      _ => ()
    }
  }
  "Thread stopped at post #" +
  (failed_index + 1).to_string() +
  " (" +
  reason +
  "). Already published: " +
  join_strings(parts, ", ") +
  ". Continue manually with replyTo \"" +
  last_id +
  "\"."
}

///|
pub fn x_media_format_status_summary(
  username : String,
  account_id : String,
  media_id : String,
  state : String,
  check_after_seconds : Int,
) -> String {
  let suffix = if check_after_seconds > 0 {
    " Check again after " + check_after_seconds.to_string() + " seconds."
  } else {
    ""
  }
  "X media " +
  media_id +
  " for @" +
  username +
  " (X account " +
  account_id +
  "): " +
  state +
  "." +
  suffix
}
