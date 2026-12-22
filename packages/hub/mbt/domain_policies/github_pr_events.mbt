///| Pure GitHub pull-request webhook payload extraction and review summaries.

///|
fn ghpr_text_value(value : Json?) -> String {
  match value {
    Some(String(s)) => trim_js(s)
    Some(Number(n, ..)) => n.to_string()
    _ => ""
  }
}

///|
fn ghpr_obj_of(value : Json?) -> Map[String, Json] {
  match value {
    Some(Object(m)) => m
    _ => Map([])
  }
}

///|
fn ghpr_positive_int(value : Json?) -> Int? {
  match value {
    Some(Number(n, ..)) => {
      if is_safe_nonneg_int_double(n) && n > 0.0 && n <= 9007199254740991.0 {
        Some(n.to_int())
      } else {
        None
      }
    }
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() == 0 {
        return None
      }
      for i = 0; i < t.length(); i = i + 1 {
        if !is_ascii_digit(t.code_unit_at(i).to_int()) {
          return None
        }
      }
      try {
        let parsed = @json.parse(t)
        match parsed {
          Number(n, ..) =>
            if is_safe_nonneg_int_double(n) && n > 0.0 && n <= 9007199254740991.0 {
              Some(n.to_int())
            } else {
              None
            }
          _ => None
        }
      } catch {
        _ => None
      }
    }
    _ => None
  }
}

///|
fn ghpr_issue_number(value : Json?) -> Int? {
  let obj = ghpr_obj_of(value)
  ghpr_positive_int(obj.get("number"))
}

///|
pub fn github_webhook_issue_numbers_json(event : String, payload_json : String) -> String {
  let payload = parse_json_obj_or_empty(payload_json)
  if event == "check_suite" {
    let suite = ghpr_obj_of(payload.get("check_suite"))
    let nums : Array[Json] = []
    let seen : Array[Int] = []
    match suite.get("pull_requests") {
      Some(Array(items)) => {
        for item in items {
          match ghpr_issue_number(Some(item)) {
            Some(n) => {
              if !seen.contains(n) && nums.length() < 5 {
                seen.push(n)
                nums.push(Json::number(n.to_double()))
              }
            }
            None => ()
          }
        }
      }
      _ => ()
    }
    return Json::array(nums).stringify()
  }
  let subject = if event.has_prefix("pull_request") {
    payload.get("pull_request")
  } else {
    payload.get("issue")
  }
  match ghpr_issue_number(subject) {
    Some(n) => Json::array([Json::number(n.to_double())]).stringify()
    None => "[]"
  }
}

///|
pub fn github_pull_request_closed(event : String, action : String) -> Bool {
  event == "pull_request" && action == "closed"
}

///|
pub fn github_settled_check_suite_sha(event : String, payload_json : String) -> String? {
  if event != "check_suite" {
    return None
  }
  let payload = parse_json_obj_or_empty(payload_json)
  if ghpr_text_value(payload.get("action")) != "completed" {
    return None
  }
  let suite = ghpr_obj_of(payload.get("check_suite"))
  let sha = ghpr_text_value(suite.get("head_sha"))
  if sha.length() > 0 { Some(sha) } else { None }
}

///|
pub fn github_pull_request_running_ci_sha(event : String, payload_json : String) -> String? {
  let payload = parse_json_obj_or_empty(payload_json)
  let action = ghpr_text_value(payload.get("action"))
  if event == "check_suite" && (action == "requested" || action == "rerequested") {
    let suite = ghpr_obj_of(payload.get("check_suite"))
    let sha = ghpr_text_value(suite.get("head_sha"))
    if sha.length() > 0 { Some(sha) } else { None }
  } else if event == "pull_request" && action == "synchronize" {
    let pr = ghpr_obj_of(payload.get("pull_request"))
    let head = ghpr_obj_of(pr.get("head"))
    let sha = ghpr_text_value(head.get("sha"))
    if sha.length() > 0 { Some(sha) } else { None }
  } else {
    None
  }
}

///|
pub fn github_pull_request_running_ci_started_at(event : String, payload_json : String) -> String? {
  let payload = parse_json_obj_or_empty(payload_json)
  let action = ghpr_text_value(payload.get("action"))
  if event == "check_suite" && (action == "requested" || action == "rerequested") {
    let suite = ghpr_obj_of(payload.get("check_suite"))
    let created = ghpr_text_value(suite.get("created_at"))
    if created.length() > 0 {
      Some(created)
    } else {
      let updated = ghpr_text_value(suite.get("updated_at"))
      if updated.length() > 0 { Some(updated) } else { None }
    }
  } else if event == "pull_request" && action == "synchronize" {
    let pr = ghpr_obj_of(payload.get("pull_request"))
    let updated = ghpr_text_value(pr.get("updated_at"))
    if updated.length() > 0 { Some(updated) } else { None }
  } else {
    None
  }
}

///|
fn ghpr_login(value : Json?) -> String {
  let obj = ghpr_obj_of(value)
  ghpr_text_value(obj.get("login")).to_lower()
}

///|
pub fn github_pull_request_event_by_author(event : String, payload_json : String) -> Bool {
  let payload = parse_json_obj_or_empty(payload_json)
  let subject = if event.has_prefix("pull_request") {
    ghpr_obj_of(payload.get("pull_request"))
  } else {
    ghpr_obj_of(payload.get("issue"))
  }
  let author = ghpr_login(subject.get("user"))
  let sender = ghpr_login(payload.get("sender"))
  author.length() > 0 && sender == author
}

///|
fn ghpr_strip_review_marker(line : String) -> String {
  let len = line.length()
  let mut i = 0
  // Markdown heading: #{1,6} followed by whitespace.
  if i < len && line.code_unit_at(i).to_int() == 35 {
    let mut hashes = 0
    while i + hashes < len && line.code_unit_at(i + hashes).to_int() == 35 && hashes < 6 {
      hashes += 1
    }
    if hashes > 0 && i + hashes < len && is_js_ws(line.code_unit_at(i + hashes).to_int()) {
      i += hashes
      while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
        i += 1
      }
    }
  }
  if i < len && line.code_unit_at(i).to_int() == 62 {
    i += 1
    while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
      i += 1
    }
  } else if i + 1 < len && (line.code_unit_at(i).to_int() == 45 ||
    line.code_unit_at(i).to_int() == 42 ||
    line.code_unit_at(i).to_int() == 43) &&
    is_js_ws(line.code_unit_at(i + 1).to_int()) {
    i += 2
    while i < len && is_js_ws(line.code_unit_at(i).to_int()) {
      i += 1
    }
  }
  let rest = slice_str(line, i, len)
  let out = StringBuilder(capacity=rest.length())
  for j = 0; j < rest.length(); j = j + 1 {
    let cu = rest.code_unit_at(j).to_int()
    if cu != 96 && cu != 42 && cu != 95 && cu != 126 {
      out.write_char(Int::unsafe_to_char(cu))
    }
  }
  trim_js(out.to_string())
}

///|
pub fn summarize_review_text(raw : String, fallback : String) -> String {
  let mut start = 0
  let len = raw.length()
  let mut first = ""
  let mut found = false
  while start <= len && !found {
    let mut end = start
    while end < len && raw.code_unit_at(end).to_int() != 10 && raw.code_unit_at(end).to_int() != 13 {
      end += 1
    }
    let cleaned = ghpr_strip_review_marker(slice_str(raw, start, end))
    if cleaned.length() > 0 {
      first = cleaned
      found = true
    }
    if end >= len {
      break
    }
    if raw.code_unit_at(end).to_int() == 13 && end + 1 < len && raw.code_unit_at(end + 1).to_int() == 10 {
      start = end + 2
    } else {
      start = end + 1
    }
  }
  if !found {
    return fallback
  }
  if first.length() <= 120 {
    return first
  }
  trim_js(slice_str(first, 0, 119)) + "…"
}

///|
fn ghpr_json_string(value : String) -> Json {
  Json::string(value)
}

///|
pub fn github_pull_request_event_message_json(
  event : String,
  payload_json : String,
  owner : String,
  repo : String,
  repo_url : String,
  number : Int,
  verdict_json : String,
) -> String {
  let payload = parse_json_obj_or_empty(payload_json)
  let subject = if event.has_prefix("pull_request") {
    ghpr_obj_of(payload.get("pull_request"))
  } else {
    ghpr_obj_of(payload.get("issue"))
  }
  let author = ghpr_login(subject.get("user"))
  let sender_login = {
    let sender = ghpr_obj_of(payload.get("sender"))
    ghpr_text_value(sender.get("login"))
  }
  let sender = sender_login.to_lower()
  let title = ghpr_text_value(subject.get("title"))
  let reference = owner + "/" + repo + "#" + number.to_string()
  let subject_url = ghpr_text_value(subject.get("html_url"))
  let url = if subject_url.length() > 0 {
    subject_url
  } else {
    repo_url + "/pull/" + number.to_string()
  }
  let link = "[" + reference + "](" + url + ")"
  let actor = if sender_login.length() > 0 { sender_login } else { "GitHub" }
  let own = author.length() > 0 && sender == author
  let full_repo = owner + "/" + repo
  let build_fact = fn(extra : Map[String, Json]) -> Json {
    let fact : Map[String, Json] = Map([])
    fact["repository"] = ghpr_json_string(full_repo)
    fact["number"] = Json::number(number.to_double())
    fact["url"] = ghpr_json_string(url)
    for k, v in extra {
      fact[k] = v
    }
    Json::object(fact)
  }
  let result = fn(body : String, fact : Json) -> String {
    let out : Map[String, Json] = Map([])
    out["body"] = ghpr_json_string(body)
    out["fact"] = fact
    Json::object(out).stringify()
  }
  if event == "pull_request" {
    let action = ghpr_text_value(payload.get("action"))
    if action != "closed" || own {
      return "null"
    }
    let is_merged = match subject.get("merged") {
      Some(True) => true
      _ => false
    }
    let verb = if is_merged { "merged" } else { "closed" }
    let bot = actor.has_suffix("[bot]")
    let headline = if bot {
      (if verb == "merged" { "Merged " } else { "Closed " }) + link
    } else {
      actor + " " + verb + " pull request " + link
    }
    let body = if title.length() > 0 { headline + ": " + title } else { headline }
    let extra : Map[String, Json] = Map([])
    extra["event"] = ghpr_json_string(verb)
    extra["title"] = ghpr_json_string(title)
    if !bot {
      extra["actor"] = ghpr_json_string(actor)
    }
    return result(body, build_fact(extra))
  }
  if event == "pull_request_review" {
    let action = ghpr_text_value(payload.get("action"))
    let review = ghpr_obj_of(payload.get("review"))
    if action != "submitted" || ghpr_login(review.get("user")) == author {
      return "null"
    }
    let raw_state = ghpr_text_value(review.get("state")).to_lower()
    let state_buf = StringBuilder(capacity=raw_state.length())
    for i = 0; i < raw_state.length(); i = i + 1 {
      let cu = raw_state.code_unit_at(i).to_int()
      if cu == 95 {
        state_buf.write_char(Int::unsafe_to_char(32))
      } else {
        state_buf.write_char(Int::unsafe_to_char(cu))
      }
    }
    let state = state_buf.to_string()
    let state_clean = if state.length() > 0 { state } else { "reviewed" }
    let verdict = if state_clean == "commented" { "reviewed" } else { state_clean }
    let words = ghpr_text_value(review.get("body"))
    let body = actor + " " + verdict + " " + link +
      (if words.length() > 0 { "\n\n" + words } else { "" })
    let extra : Map[String, Json] = Map([])
    extra["event"] = ghpr_json_string("reviewed")
    extra["actor"] = ghpr_json_string(actor)
    extra["verdict"] = ghpr_json_string(verdict)
    extra["words"] = ghpr_json_string(words)
    return result(body, build_fact(extra))
  }
  if event == "pull_request_review_comment" || event == "issue_comment" {
    let action = ghpr_text_value(payload.get("action"))
    let comment = ghpr_obj_of(payload.get("comment"))
    if action != "created" || ghpr_login(comment.get("user")) == author {
      return "null"
    }
    let path_val = ghpr_text_value(comment.get("path"))
    let at = ghpr_text_value(comment.get("html_url"))
    let words = ghpr_text_value(comment.get("body"))
    let mut body = actor + " commented on " + link
    if path_val.length() > 0 {
      body += " (" + path_val + ")"
    }
    if at.length() > 0 {
      body += " ([comment](" + at + "))"
    }
    if words.length() > 0 {
      body += "\n\n" + words
    }
    let extra : Map[String, Json] = Map([])
    extra["event"] = ghpr_json_string("commented")
    extra["actor"] = ghpr_json_string(actor)
    extra["words"] = ghpr_json_string(words)
    if path_val.length() > 0 {
      extra["path"] = ghpr_json_string(path_val)
    }
    if at.length() > 0 {
      extra["commentUrl"] = ghpr_json_string(at)
    }
    return result(body, build_fact(extra))
  }
  if event == "check_suite" {
    let verdict : Json = @json.parse(verdict_json) catch { _ => Json::null() }
    let (has_verdict, verdict_obj) = match verdict {
      Object(m) => (true, m)
      _ => (false, Map([]))
    }
    if !has_verdict {
      return "null"
    }
    let state = ghpr_text_value(verdict_obj.get("state"))
    if state.length() == 0 || state == "pending" {
      return "null"
    }
    let suite = ghpr_obj_of(payload.get("check_suite"))
    let head = ghpr_text_value(suite.get("head_sha"))
    let sha = if head.length() > 7 {
      head.unsafe_substring(start=0, end=7)
    } else {
      head
    }
    if state == "passed" {
      let body = "CI passed on " + link + " at " + sha + "."
      let extra : Map[String, Json] = Map([])
      extra["event"] = ghpr_json_string("ci_passed")
      extra["sha"] = ghpr_json_string(sha)
      return result(body, build_fact(extra))
    }
    let failed_items : Array[Json] = match verdict_obj.get("failed") {
      Some(Array(items)) => items
      _ => []
    }
    let shown : Array[Json] = []
    let labels : Array[String] = []
    let count = if failed_items.length() < 10 { failed_items.length() } else { 10 }
    for i = 0; i < count; i = i + 1 {
      let item = failed_items[i]
      shown.push(item)
      let check = ghpr_obj_of(Some(item))
      let name = ghpr_text_value(check.get("name"))
      let check_url = ghpr_text_value(check.get("url"))
      if check_url.length() > 0 {
        labels.push("[" + name + "](" + check_url + ")")
      } else {
        labels.push(name)
      }
    }
    let hidden = failed_items.length() - shown.length()
    let more = if hidden > 0 { ", and " + hidden.to_string() + " more" } else { "" }
    let joined = labels.join(", ")
    let body = "CI failed on " + link + " at " + sha + ": " + joined + more + "."
    let extra : Map[String, Json] = Map([])
    extra["event"] = ghpr_json_string("ci_failed")
    extra["sha"] = ghpr_json_string(sha)
    extra["failed"] = Json::array(shown)
    extra["more"] = Json::number(hidden.to_double())
    return result(body, build_fact(extra))
  }
  "null"
}
