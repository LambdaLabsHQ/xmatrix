///|
/// Pure policy resolution, refusal wording, approval preview building,
/// authority-failure classification, missing-credential remedies, and receipt
/// formatting for `packages/hub/src/connectors/connector-commands.ts`.

///|
pub fn cmd_resolve_action_policy(
  has_manifest : Bool,
  effect : String,
  db_mode : String,
  default_permission : String,
) -> String {
  if !has_manifest || effect.length() == 0 {
    return "disallow"
  }
  if effect == "read" {
    return "allow"
  }
  let mode = if db_mode.length() > 0 {
    db_mode
  } else if default_permission.length() > 0 {
    default_permission
  } else {
    "write"
  }
  if mode == "read" {
    "disallow"
  } else if mode == "ask" {
    "ask"
  } else {
    "allow"
  }
}

///|
pub fn cmd_action_refusal(action_id : String, mode : String) -> String {
  if mode == "disallow" {
    action_id + " is denied by this app permission"
  } else if mode == "ask" {
    action_id + " needs approval of this request by a Space admin"
  } else {
    ""
  }
}

///|
pub fn cmd_action_authority_failure(
  error_code : String,
  error_message : String,
  slack_workspace_taken_code : String,
) -> String {
  if error_code == slack_workspace_taken_code {
    return error_message
  }
  if error_code == "action_request_scope_changed" ||
    error_code == "credential_changed" {
    return "The connected account or credentials changed; review the current connection and request a new approval."
  }
  if error_code == "action_request_not_executing" ||
    error_code == "action_request_expired" {
    return "This approval is no longer executable; review the current connection and request a new approval."
  }
  if error_code == "action_request_forbidden" {
    return "Current access no longer permits this approval; a Space admin must review it."
  }
  ""
}

///|
pub fn cmd_approval_receipt(
  name : String,
  action_id : String,
  request_id : String,
  status : String,
) -> String {
  let state_word = if status == "pending" { "awaiting approval" } else { status }
  name +
  " " +
  action_id +
  ": " +
  state_word +
  "; request " +
  request_id +
  "; a Space admin answers pending requests in this channel's Pending approvals. " +
  "Approval covers this request only; repeating this command never sends it again."
}

///|
fn clip_preview_str(text : String, max_len : Int) -> String {
  if text.length() == 0 {
    ""
  } else if text.length() <= max_len {
    text
  } else {
    sub_str(text, 0, max_len) + "… (" + text.length().to_string() + " chars)"
  }
}

///|
fn build_x_action_preview(
  action_id : String,
  prepared : Map[String, Json],
) -> Map[String, Json] {
  if action_id == "accounts" {
    return Map([
      (
        "account",
        Json::string("Connected X accounts owned by the requesting member"),
      ),
      ("text", Json::string("List handles and account IDs")),
    ])
  }
  let account = "@" +
    j_str(prepared, "accountUsername") +
    " (X account " +
    j_str(prepared, "accountId") +
    ")"
  if action_id == "edit_post" {
    return Map([
      ("account", Json::string(account)),
      ("editPost", Json::string(j_str(prepared, "postId"))),
      ("text", Json::string(clip_preview_str(j_str(prepared, "text"), 1000))),
    ])
  }
  if action_id == "delete_post" {
    return Map([
      ("account", Json::string(account)),
      ("deletePost", Json::string(j_str(prepared, "postId"))),
    ])
  }
  if action_id == "thread" {
    let lines : Array[String] = []
    match parse_json(j_str(prepared, "threadPosts")) {
      Some(Array(posts)) =>
        for idx = 0; idx < posts.length(); idx = idx + 1 {
          match posts[idx] {
            Object(p) => {
              let mcount = j_arr(p, "media").length()
              let msuf = if mcount > 0 {
                " [" + mcount.to_string() + " media]"
              } else {
                ""
              }
              lines.push(
                (idx + 1).to_string() +
                ". " +
                clip_preview_str(j_str(p, "text"), 240) +
                msuf,
              )
            }
            _ => ()
          }
        }
      _ => ()
    }
    let out : Map[String, Json] = Map([
      ("account", Json::string(account)),
      (
        "posts",
        Json::string(
          match j_str_opt(prepared, "postCount") {
            Some(c) => c
            None => "0"
          },
        ),
      ),
    ])
    let mc = j_str(prepared, "mediaCount")
    if mc.length() > 0 {
      out.set("mediaCount", Json::string(mc))
    }
    let rt = j_str(prepared, "replyTo")
    if rt.length() > 0 {
      out.set("replyTo", Json::string(rt))
    }
    out.set("text", Json::string(clip_preview_str(join_strings(lines, "\n"), 1200)))
    return out
  }
  if action_id == "draft_article" || action_id == "publish_article" {
    let draft_id = j_str(prepared, "draftId")
    if draft_id.length() > 0 {
      return Map([
        ("account", Json::string(account)),
        ("draftId", Json::string(draft_id)),
      ])
    }
    let out : Map[String, Json] = Map([
      ("account", Json::string(account)),
      ("title", Json::string(j_str(prepared, "title"))),
    ])
    let mc = j_str(prepared, "mediaCount")
    let ic = j_str(prepared, "imageCount")
    if mc.length() > 0 {
      out.set("media", Json::string(mc))
    } else if ic.length() > 0 {
      out.set("images", Json::string(ic))
    }
    out.set(
      "markdown",
      Json::string(clip_preview_str(j_str(prepared, "markdown"), 1000)),
    )
    return out
  }
  let out : Map[String, Json] = Map([
    ("account", Json::string(account)),
    ("text", Json::string(clip_preview_str(j_str(prepared, "text"), 1000))),
  ])
  let post_id = j_str(prepared, "postId")
  if post_id.length() > 0 {
    out.set("quotedPost", Json::string(post_id))
  }
  let reply_to = j_str(prepared, "replyTo")
  if reply_to.length() > 0 {
    out.set("replyTo", Json::string(reply_to))
  }
  if j_str(prepared, "mediaReceipt").length() > 0 {
    out.set(
      "media",
      Json::string(
        "Media from this account and Channel's approved upload receipt",
      ),
    )
  }
  if j_str(prepared, "mediaReceipts").length() > 0 {
    out.set(
      "media",
      Json::string("Uploaded media receipts from this account and Channel"),
    )
  }
  let media_names = j_str(prepared, "mediaNames")
  if media_names.length() > 0 {
    let mc = j_str(prepared, "mediaCount")
    out.set("mediaCount", Json::string(if mc.length() > 0 { mc } else { "1" }))
    out.set("files", Json::string(clip_preview_str(media_names, 300)))
  }
  let source_name = j_str(prepared, "sourceName")
  if source_name.length() > 0 {
    out.set("filename", Json::string(source_name))
    out.set("bytes", Json::string(j_str(prepared, "sourceSize")))
    out.set("sha256", Json::string(j_str(prepared, "sourceHash")))
    out.set(
      "attachment",
      Json::string(
        j_str(prepared, "messageId") + "/" + j_str(prepared, "attachmentId"),
      ),
    )
  }
  out
}

///|
fn build_gmail_preview(prepared : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([
    ("from", Json::string(j_str(prepared, "from"))),
    ("to", Json::string(j_str(prepared, "to"))),
    ("subject", Json::string(j_str(prepared, "subject"))),
    ("body", Json::string(j_str(prepared, "body"))),
  ])
  for key in ["cc", "bcc", "attachments", "inlineImages"] {
    let v = j_str(prepared, key)
    if v.length() > 0 {
      out.set(key, Json::string(v))
    }
  }
  let mailbox = j_str(prepared, "mailbox")
  let draft_id = j_str(prepared, "draftId")
  if mailbox.length() > 0 && draft_id.length() > 0 {
    out.set(
      "from",
      Json::string(
        j_str(prepared, "from") +
        " (draft " +
        draft_id +
        " in " +
        mailbox +
        ")",
      ),
    )
  }
  let via = j_str(prepared, "via")
  if via.length() > 0 {
    let fn_str = j_str(prepared, "fromName")
    let from_str = j_str(prepared, "from")
    let who = if fn_str.length() > 0 {
      fn_str + " <" + from_str + ">"
    } else {
      from_str
    }
    out.set("from", Json::string(who + " (through " + via + ")"))
  }
  out
}

///|
pub fn cmd_action_preview(
  provider_id : String,
  action_id : String,
  prepared_json : String,
  target : String,
  text : String,
) -> String {
  let prepared = parse_json_obj(prepared_json).unwrap_or(Map([]))
  let existing_preview = j_str(prepared, "preview")
  if existing_preview.length() > 0 {
    return existing_preview
  }
  if provider_id == "gmail" {
    return Json::object(build_gmail_preview(prepared)).stringify()
  }
  if provider_id == "x" {
    return Json::object(build_x_action_preview(action_id, prepared)).stringify()
  }
  if provider_id == "cloudflare" && action_id == "put_worker_secret" {
    let script = j_str(prepared, "script")
    let worker = if script.length() > 0 { script } else { target }
    let val_len = j_str(prepared, "value").length()
    return Json::object(
      Map([
        ("worker", Json::string(worker)),
        ("secret", Json::string(j_str(prepared, "name"))),
        (
          "value",
          Json::string("<redacted, " + val_len.to_string() + " chars>"),
        ),
      ]),
    ).stringify()
  }
  if provider_id == "cloudflare" && action_id == "send_email" {
    let acc_name = j_str(prepared, "accountName")
    let acc_id = j_str(prepared, "account")
    let account = if acc_name.length() > 0 {
      acc_name + " (" + acc_id + ")"
    } else {
      acc_id
    }
    let out : Map[String, Json] = Map([
      ("account", Json::string(account)),
      ("from", Json::string(j_str(prepared, "from"))),
      ("to", Json::string(j_str(prepared, "to"))),
      ("subject", Json::string(j_str(prepared, "subject"))),
      ("body", Json::string(j_str(prepared, "body"))),
    ])
    let reply_to = j_str(prepared, "replyTo")
    if reply_to.length() > 0 {
      out.set("replyTo", Json::string(reply_to))
    }
    return Json::object(out).stringify()
  }
  Json::object(
    Map([("target", Json::string(target)), ("text", Json::string(text))]),
  ).stringify()
}

///|
pub fn cmd_check_missing_credentials(
  provider_name : String,
  requires_json : String,
  credentials_json : String,
  declared_fields_json : String,
) -> PlanResult {
  let creds = parse_json_obj(credentials_json).unwrap_or(Map([]))
  let requires = match parse_json(requires_json) {
    Some(Array(a)) => a
    _ => []
  }
  let missing : Array[String] = []
  for item in requires {
    match item {
      String(req) => {
        let options = split_char(req, 0x7C)
        let mut satisfied = false
        for opt in options {
          if j_str(creds, opt).length() > 0 {
            satisfied = true
            break
          }
        }
        if !satisfied {
          missing.push(req)
        }
      }
      _ => ()
    }
  }
  if missing.length() == 0 {
    return plan_ok("{}")
  }
  let mut typed_field = ""
  if missing.length() == 1 {
    match parse_json(declared_fields_json) {
      Some(Array(fields)) =>
        for f in fields {
          match f {
            Object(fo) =>
              if j_str(fo, "id") == missing[0] &&
                !j_bool(fo, "generated") &&
                !j_bool(fo, "managed") {
                typed_field = missing[0]
                break
              }
            _ => ()
          }
        }
      _ => ()
    }
  }
  let err_msg = "save " +
    join_strings(missing, ", ") +
    " in Apps → " +
    provider_name +
    " → Credentials"
  let fix : Map[String, Json] = if typed_field.length() > 0 {
    Map([
      ("kind", Json::string("credential")),
      ("field", Json::string(typed_field)),
    ])
  } else {
    Map([("kind", Json::string("reconnect"))])
  }
  plan_err_obj(403, err_msg, "remedy", fix)
}

///|
pub fn cmd_format_queued_receipt(
  manifest_name : String,
  action_id : String,
  request_id : String,
) -> String {
  manifest_name +
  " " +
  action_id +
  ": queued; request " +
  request_id +
  "; its result will reply in this Channel."
}

///|
pub fn cmd_format_call_outcome(
  visibility : String,
  ok : Bool,
  summary : String,
  url : String,
  is_provider_err : Bool,
  error_status : Int,
  is_remedy : Bool,
  error_msg : String,
  private_mask : String,
) -> PlanResult {
  if ok {
    let out_summary = if visibility == "private" {
      private_mask
    } else if url.length() > 0 {
      summary + " — " + url
    } else {
      summary
    }
    return plan_ok_obj(
      Map([
        ("status", Json::string("completed")),
        ("summary", Json::string(out_summary)),
      ]),
    )
  }
  let status = if is_provider_err && error_status == 403 {
    "blocked"
  } else {
    "failed"
  }
  let out_summary = if visibility == "private" {
    if is_remedy { error_msg } else { private_mask }
  } else if is_provider_err {
    error_msg
  } else {
    "The connector call failed"
  }
  plan_ok_obj(
    Map([
      ("status", Json::string(status)),
      ("summary", Json::string(out_summary)),
    ]),
  )
}
