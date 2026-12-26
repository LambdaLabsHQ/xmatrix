///|
fn field_spec_json(name : String, typ : String, required : Bool) -> Json {
  let m : Map[String, Json] = Map([])
  m["name"] = Json::string(name)
  m["type"] = Json::string(typ)
  m["required"] = Json::boolean(required)
  Json::object(m)
}

///|
fn summary_event_json(kind : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["kind"] = Json::string(kind)
  m["fields"] = Json::array([
    field_spec_json("summary", "string", true),
    field_spec_json("url", "string", false),
  ])
  Json::object(m)
}

///|
fn action_output_fields(app : String, action_id : String) -> Array[Json] {
  let base : Array[Json] = [
    field_spec_json("summary", "string", true),
    field_spec_json("url", "string", false),
  ]
  if app == "cloudflare" && action_id == "query_database" {
    base.push(field_spec_json("rows", "json", true))
    return base
  }
  if app == "cloudflare" && action_id == "query_logs" {
    base.push(field_spec_json("counts", "json", true))
    return base
  }
  if action_id == "api_read" ||
    action_id == "graphql_read" ||
    action_id == "mcp_read" ||
    action_id == "api_write" ||
    action_id == "graphql_write" ||
    action_id == "mcp_write" {
    base.push(field_spec_json("body", "json", true))
    return base
  }
  if action_id == "api_plan" || action_id == "graphql_plan" {
    base.push(field_spec_json("digest", "string", true))
    base.push(field_spec_json("before", "json", true))
    return base
  }
  base
}

///|
fn build_manifest_actions(
  app : String,
  provider_actions : Array[Json],
) -> Array[Json] {
  if app == "github" {
    return []
  }
  let out : Array[Json] = []
  for item in provider_actions {
    if j_obj(item) is Some(am) {
      let effect = match j_get_str(am, "effect") {
        Some(e) => if e.length() > 0 { e } else { continue }
        None => continue
      }
      let id = j_get_str(am, "id").unwrap_or("")
      let spec : Map[String, Json] = Map([])
      spec["name"] = Json::string(id)
      spec["effect"] = Json::string(effect)
      if app == "x" && id == "post" {
        spec["input"] = Json::array([
          field_spec_json("account", "string", true),
          field_spec_json("text", "string", true),
        ])
        spec["output"] = Json::array([
          field_spec_json("summary", "string", true),
          field_spec_json("url", "string", false),
        ])
      } else if app == "x" && id == "publish_video" {
        spec["input"] = Json::array([
          field_spec_json("account", "string", true),
          field_spec_json("text", "string", true),
          field_spec_json("video", "string", true),
        ])
        spec["output"] = Json::array([
          field_spec_json("summary", "string", true),
          field_spec_json("url", "string", false),
        ])
      } else {
        spec["input"] = Json::array([
          field_spec_json("target", "string", true),
          field_spec_json("text", "string", true),
        ])
        spec["output"] = Json::array(action_output_fields(app, id))
      }
      out.push(Json::object(spec))
    }
  }
  out
}

///|
fn static_event_manifests() -> Array[(String, Array[Json])] {
  let gh_branch : Array[Json] = [
    field_spec_json("branch", "string", true),
    field_spec_json("defaultBranch", "string", true),
    field_spec_json("url", "string", true),
  ]
  let gh_events : Array[Json] = [
    Json::object({
      "kind": Json::string("issues.opened"),
      "fields": Json::array([
        field_spec_json("number", "int", true),
        field_spec_json("title", "string", true),
        field_spec_json("author", "string", true),
        field_spec_json("url", "string", true),
      ]),
    }),
    Json::object({
      "kind": Json::string("workflow_run.completed"),
      "fields": Json::array([
        field_spec_json("workflow", "string", true),
        field_spec_json("displayTitle", "string", false),
        field_spec_json("conclusion", "string", true),
        gh_branch[0],
        gh_branch[1],
        gh_branch[2],
      ]),
    }),
    Json::object({
      "kind": Json::string("pull_request.closed"),
      "fields": Json::array([
        field_spec_json("number", "int", true),
        field_spec_json("title", "string", true),
        field_spec_json("merged", "bool", true),
        gh_branch[0],
        gh_branch[1],
        gh_branch[2],
      ]),
    }),
  ]
  let gmail_events : Array[Json] = [
    Json::object({
      "kind": Json::string("message.received"),
      "fields": Json::array([
        field_spec_json("messageId", "string", true),
        field_spec_json("to", "list<string>", true),
        field_spec_json("subject", "string", true),
        field_spec_json("from", "string", false),
      ]),
    }),
  ]
  let asc_summary : Array[Json] = [
    field_spec_json("summary", "string", true),
    field_spec_json("url", "string", false),
    field_spec_json("app", "string", true),
  ]
  let asc_transition : Array[Json] = [
    asc_summary[0],
    asc_summary[1],
    asc_summary[2],
    field_spec_json("previous", "string", true),
    field_spec_json("next", "string", true),
  ]
  let asc_events : Array[Json] = [
    Json::object({
      "kind": Json::string("feedback"),
      "fields": Json::array([
        asc_summary[0],
        asc_summary[1],
        asc_summary[2],
        field_spec_json("feedbackKind", "string", true),
        field_spec_json("feedbackId", "string", true),
        field_spec_json("build", "string", true),
        field_spec_json("device", "string", true),
        field_spec_json("os", "string", true),
        field_spec_json("comment", "string", true),
      ]),
    }),
    Json::object({
      "kind": Json::string("version"),
      "fields": Json::array(asc_transition),
    }),
    Json::object({
      "kind": Json::string("build"),
      "fields": Json::array([
        asc_summary[0],
        asc_summary[1],
        asc_summary[2],
        field_spec_json("next", "string", true),
      ]),
    }),
    Json::object({
      "kind": Json::string("beta"),
      "fields": Json::array(asc_transition),
    }),
    summary_event_json("commerce"),
  ]
  let xmatrix_events : Array[Json] = [
    Json::object({
      "kind": Json::string("performance.channel_switch_alert"),
      "fields": Json::array([
        field_spec_json("alertKind", "string", true),
        field_spec_json("incidentId", "string", true),
        field_spec_json("device", "string", true),
        field_spec_json("cache", "string", true),
        field_spec_json("reason", "string", true),
        field_spec_json("slowCount", "int", true),
        field_spec_json("worstMs", "int", true),
        field_spec_json("recentP50Ms", "int", true),
        field_spec_json("baselineMedianMs", "int", true),
        field_spec_json("affectedUsers", "int", true),
        field_spec_json("appVersions", "string", true),
        field_spec_json("hubVersions", "string", true),
        field_spec_json("recoveryVerified", "bool", true),
        field_spec_json("recoverySampleCount", "int", true),
        field_spec_json("recoveryP50Ms", "int", true),
        field_spec_json("summary", "string", true),
      ]),
    }),
  ]
  [
    ("xmatrix", xmatrix_events),
    ("github", gh_events),
    ("gmail", gmail_events),
    ("webhook", [summary_event_json("delivery")]),
    (
      "cloudflare",
      [summary_event_json("fired"), summary_event_json("resolved")],
    ),
    (
      "sentry",
      [
        summary_event_json("issue.created"),
        summary_event_json("issue.regressed"),
        summary_event_json("issue.resolved"),
        summary_event_json("alert"),
      ],
    ),
    ("gcp", [summary_event_json("fired"), summary_event_json("resolved")]),
    (
      "stripe",
      [
        summary_event_json("invoice.payment_failed"),
        summary_event_json("charge.succeeded"),
      ],
    ),
    (
      "vercel",
      [
        summary_event_json("deployment.error"),
        summary_event_json("deployment.succeeded"),
      ],
    ),
    (
      "linear",
      [summary_event_json("issue.created"), summary_event_json("issue.updated")],
    ),
    ("appstoreconnect", asc_events),
  ]
}

///|
pub fn build_connector_event_manifests_json(
  provider_manifests_json : String,
) -> String {
  let providers : Array[(String, Array[Json])] = []
  let provider_actions_map : Map[String, Array[Json]] = Map([])
  match parse_json_opt(provider_manifests_json) {
    Some(Array(arr)) =>
      for item in arr {
        if j_obj(item) is Some(pm) {
          let id = j_get_str(pm, "id").unwrap_or("")
          let actions = j_get_arr(pm, "actions").unwrap_or([])
          providers.push((id, actions))
          provider_actions_map[id] = actions
        }
      }
    _ => ()
  }
  let statics = static_event_manifests()
  let known : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  for pair in statics {
    let (app, events) = pair
    known[app] = true
    let raw_actions = provider_actions_map.get(app).unwrap_or([])
    let actions = build_manifest_actions(app, raw_actions)
    if events.length() > 0 || actions.length() > 0 {
      out.push(
        Json::object({
          "app": Json::string(app),
          "events": Json::array(events),
          "actions": Json::array(actions),
        }),
      )
    }
  }
  for pair in providers {
    let (app, raw_actions) = pair
    if known.contains(app) {
      continue
    }
    let actions = build_manifest_actions(app, raw_actions)
    if actions.length() > 0 {
      out.push(
        Json::object({
          "app": Json::string(app),
          "events": Json::array([]),
          "actions": Json::array(actions),
        }),
      )
    }
  }
  Json::array(out).stringify()
}

///|
fn extract_string_field_val(fields : Map[String, Json]?, key : String) -> String? {
  match fields {
    Some(f) =>
      match f.get(key) {
        Some(Object(vm)) =>
          if j_get_str(vm, "type") == Some("string") {
            j_get_str(vm, "value")
          } else {
            None
          }
        _ => None
      }
    None => None
  }
}

///|
fn norn_action_statement_result(
  app : String,
  action : String,
  input : Json?,
) -> Result[(String, String), String] {
  let fields : Map[String, Json]? = match input {
    Some(Object(m)) =>
      if j_get_str(m, "type") == Some("record") {
        j_get_obj(m, "fields")
      } else {
        None
      }
    _ => None
  }
  if app == "x" && (action == "post" || action == "publish_video") {
    let account = extract_string_field_val(fields, "account")
    let words = extract_string_field_val(fields, "text")
    let video = extract_string_field_val(fields, "video")
    match (account, words) {
      (Some(acc), Some(w)) =>
        if action == "publish_video" {
          match video {
            Some(vid) => {
              let payload = Json::object({
                "text": Json::string(w),
                "video": Json::string(vid),
              }).stringify()
              Ok((acc, payload))
            }
            None =>
              Err(
                app +
                " " +
                action +
                " takes account, text, video as text",
              )
          }
        } else {
          let payload = Json::object({ "text": Json::string(w) }).stringify()
          Ok((acc, payload))
        }
      _ => {
        let names = if action == "post" {
          "account, text"
        } else {
          "account, text, video"
        }
        Err(app + " " + action + " takes " + names + " as text")
      }
    }
  } else {
    let target = extract_string_field_val(fields, "target")
    let words = extract_string_field_val(fields, "text")
    match (target, words) {
      (Some(t), Some(w)) => Ok((t, w))
      _ => Err(app + " " + action + " takes target, text as text")
    }
  }
}

///|
pub fn norn_action_statement_json(
  app : String,
  action : String,
  input_json : String,
) -> String {
  let input = parse_json_opt(input_json)
  match norn_action_statement_result(app, action, input) {
    Ok((target, text)) =>
      Json::object({
        "target": Json::string(target),
        "text": Json::string(text),
      }).stringify()
    Err(refusal) => Json::object({ "refusal": Json::string(refusal) }).stringify()
  }
}

///|
fn is_email_local_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 46 || c == 95 || c == 37 || c == 43 || c == 45
}

///|
fn is_email_domain_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 46 || c == 45
}

///|
fn extract_emails_from_line(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    if is_email_local_char(cu_at(s, i)) {
      let start = i
      while i < len && is_email_local_char(cu_at(s, i)) {
        i = i + 1
      }
      if i < len && cu_at(s, i) == 64 {
        let at_pos = i
        i = i + 1
        let dom_start = i
        while i < len && is_email_domain_char(cu_at(s, i)) {
          i = i + 1
        }
        let dom_end = i
        if at_pos > start && dom_end > dom_start {
          // Find last dot in domain; TLD must be >=2 ASCII letters
          let mut last_dot = -1
          for k = dom_start; k < dom_end; k = k + 1 {
            if cu_at(s, k) == 46 {
              last_dot = k
            }
          }
          if last_dot > dom_start {
            // Walk back from end if trailing non-alpha chars were consumed (regex `[A-Za-z]{2,}`)
            let mut tld_end = last_dot + 1
            while tld_end < dom_end && is_ascii_alpha(cu_at(s, tld_end)) {
              tld_end = tld_end + 1
            }
            if tld_end - (last_dot + 1) >= 2 {
              out.push(ascii_lower(sub_str(s, start, tld_end)))
              i = tld_end
              continue
            }
          }
        }
      }
    } else {
      i = i + 1
    }
  }
  out
}

///|
pub fn extract_gmail_event_data_json(
  message_id : String,
  mailbox_address : String,
  has_private_detail : Bool,
  private_detail : String,
) -> String {
  let mut subject = ""
  let mut from = ""
  let to_list : Array[String] = []
  let to_seen : Map[String, Bool] = Map([])
  if has_private_detail && private_detail.length() > 0 {
    let lines = split_lines_crlf(private_detail)
    let limit = if lines.length() < 20 { lines.length() } else { 20 }
    for idx = 0; idx < limit; idx = idx + 1 {
      let raw_line = lines[idx]
      if subject.length() == 0 && starts_with_ci(raw_line, "subject:") {
        let rest = js_trim(sub_str(raw_line, 8, raw_line.length()))
        if rest.length() > 0 {
          subject = rest
        }
      } else if from.length() == 0 && starts_with_ci(raw_line, "from:") {
        let rest = js_trim(sub_str(raw_line, 5, raw_line.length()))
        if rest.length() > 0 {
          from = rest
        }
      } else if starts_with_ci(raw_line, "to:") {
        let rest = sub_str(raw_line, 3, raw_line.length())
        for email in extract_emails_from_line(rest) {
          if !to_seen.contains(email) {
            to_seen[email] = true
            to_list.push(email)
          }
        }
      } else if starts_with_ci(raw_line, "cc:") {
        let rest = sub_str(raw_line, 3, raw_line.length())
        for email in extract_emails_from_line(rest) {
          if !to_seen.contains(email) {
            to_seen[email] = true
            to_list.push(email)
          }
        }
      } else if starts_with_ci(raw_line, "delivered-to:") {
        let rest = sub_str(raw_line, 13, raw_line.length())
        for email in extract_emails_from_line(rest) {
          if !to_seen.contains(email) {
            to_seen[email] = true
            to_list.push(email)
          }
        }
      }
    }
  }
  if to_list.length() == 0 && mailbox_address.length() > 0 {
    to_list.push(ascii_lower(mailbox_address))
  }
  let to_json : Array[Json] = []
  for item in to_list {
    to_json.push(Json::string(item))
  }
  Json::object({
    "messageId": Json::string(message_id),
    "to": Json::array(to_json),
    "subject": Json::string(subject),
    "from": Json::string(from),
  }).stringify()
}

///|
pub fn norn_github_library() -> String {
  "/** GitHub repository events built on the standard Events capability. */\npub type issue = { number: int, title: string, author: string, url: string }\npub type ciFailure = { workflow: string, branch: string, conclusion: string, url: string }\npub type mergedPr = { number: int, title: string, branch: string, url: string }\n\ntype workflowData = { workflow: string, conclusion: string, branch: string, defaultBranch: string, url: string }\ntype pullData = { number: int, title: string, merged: bool, branch: string, defaultBranch: string, url: string }\n\nlet issueKind: Events.kind<issue> = Events.kind(\"github\", \"issues.opened\")\nlet workflowKind: Events.kind<workflowData> = Events.kind(\"github\", \"workflow_run.completed\")\nlet pullKind: Events.kind<pullData> = Events.kind(\"github\", \"pull_request.closed\")\n\n/** Stream of newly opened issues on `repo` (\"owner/repo\"). */\npub let issueOpened = (repo: string) =>\n  Events.events(issueKind, ~source=repo)->map(env => env.data)\n\n/** Stream of failed workflow runs on `repo`'s default branch. */\npub let ciFailed = (repo: string) =>\n  Events.events(workflowKind, ~source=repo)->filterMap(env =>\n    if env.data.conclusion == \"failure\" && env.data.branch == env.data.defaultBranch {\n      Some({ workflow: env.data.workflow, branch: env.data.branch, conclusion: env.data.conclusion, url: env.data.url })\n    } else {\n      None\n    })\n\n/** Stream of pull requests merged into `repo`'s default branch. */\npub let prMerged = (repo: string) =>\n  Events.events(pullKind, ~source=repo)->filterMap(env =>\n    if env.data.merged && env.data.branch == env.data.defaultBranch {\n      Some({ number: env.data.number, title: env.data.title, branch: env.data.branch, url: env.data.url })\n    } else {\n      None\n    })\n"
}

///|
pub fn norn_gmail_library() -> String {
  "/** Gmail mailbox events built on the standard Events capability. */\npub type mailRef = { messageId: string }\n\ntype mailData = { messageId: string, to: list<string>, subject: string }\n\nlet mailKind: Events.kind<mailData> = Events.kind(\"gmail\", \"message.received\")\n\n/**\n * Stream of stable message references for mail addressed to `address`\n * (and optionally matching `~subjectContains`). Filtering happens inside the\n * authorized scope; downstream requests receive only `mailRef` (zero PII).\n */\npub let receivedAt = (address: string, ~subjectContains: string=\"\") =>\n  Events.events(mailKind)->filterMap(env => {\n    let target = String.toLowerCase(address)\n    let matchedTo = List.some(env.data.to, a => String.toLowerCase(a) == target)\n    let matchedSubject = subjectContains == \"\" || String.includes(String.toLowerCase(env.data.subject), String.toLowerCase(subjectContains))\n    if matchedTo && matchedSubject {\n      Some({ messageId: env.data.messageId })\n    } else {\n      None\n    }\n  })\n"
}

///|
pub fn norn_x_library() -> String {
  "/** Posts on X, built on the standard Actions capability. */\npub type posted = { summary: string, url: option<string> }\n\ntype post = { account: string, text: string }\ntype videoPost = { account: string, text: string, video: string }\n\nlet postAction: Actions.action<post, posted> = Actions.action(\"x\", \"post\")\nlet videoAction: Actions.action<videoPost, posted> = Actions.action(\"x\", \"publish_video\")\n\n/**\n * Fixes one text post as `account` (\"@handle\" or the account ID) and has it\n * admitted under the X connection's permission. Nothing is posted yet.\n */\npub let preparePost = (account: string, text: string) =>\n  Actions.prepare(postAction, { account, text })\n\n/**\n * Fixes one post with a video: `video` is \"<message ID>/<attachment ID>\" of an\n * MP4 in the program's conversation. Nothing is uploaded or posted yet.\n */\npub let prepareVideo = (account: string, video: string, text: string) =>\n  Actions.prepare(videoAction, { account, text, video })\n\n/** Publishes what was prepared, once. The video is uploaded now. */\npub let publish = ready => Actions.perform(ready)\n"
}

///|
pub fn norn_app_store_connect_library() -> String {
  "/** App Store Connect & TestFlight events built on the standard Events capability. */\npub type feedback = {\n  summary: string,\n  feedbackKind: string,\n  feedbackId: string,\n  app: string,\n  build: string,\n  device: string,\n  os: string,\n  comment: string,\n}\n\nlet feedbackKind: Events.kind<feedback> = Events.kind(\"appstoreconnect\", \"feedback\")\n\nlet feedbackStream = (bundleId: string) =>\n  if bundleId == \"*\" {\n    Events.events(feedbackKind)\n  } else {\n    Events.events(feedbackKind, ~source=\"appstoreconnect:\" ++ String.toLowerCase(bundleId))\n  }\n\n/** Stream of TestFlight tester feedback (both crash reports and screenshot feedback) for `bundleId` (or `\"*\"` for all apps). */\npub let testflightFeedback = (bundleId: string) =>\n  feedbackStream(bundleId)->map(env => env.data)\n\n/** Stream of TestFlight crash reports for `bundleId` (or `\"*\"` for all apps). */\npub let testflightCrash = (bundleId: string) =>\n  feedbackStream(bundleId)->filterMap(env =>\n    if env.data.feedbackKind == \"crash\" {\n      Some(env.data)\n    } else {\n      None\n    })\n\n/** Stream of TestFlight screenshot feedback for `bundleId` (or `\"*\"` for all apps). */\npub let testflightScreenshot = (bundleId: string) =>\n  feedbackStream(bundleId)->filterMap(env =>\n    if env.data.feedbackKind == \"screenshot\" {\n      Some(env.data)\n    } else {\n      None\n    })\n"
}
