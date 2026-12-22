///|
/// Pure Sentry action argument parsing, stack-frame & exception metadata
/// projection, DSN validation, issue/project list formatting, and team/project
/// validation for `packages/hub/src/connectors/actions/sentry.ts`.

///|
const SENTRY_LIST_LIMIT : Int = 25

///|
const SENTRY_PROJECT_LIST_LIMIT : Int = 50

///|
fn is_sentry_short_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 61 || !is_ascii_alnum(cu_at(s, 0)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
pub fn sentry_is_group_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 32 {
    return false
  }
  let first = cu_at(s, 0)
  if first < 0x31 || first > 0x39 {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn is_all_digits(s : String) -> Bool {
  if s.length() == 0 {
    return false
  }
  for i = 0; i < s.length(); i = i + 1 {
    if !is_ascii_digit(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn is_sentry_slug(s : String, max_len : Int) -> Bool {
  let len = s.length()
  if len < 1 || len > max_len {
    return false
  }
  let first = cu_at(s, 0)
  if !((first >= 0x61 && first <= 0x7A) || is_ascii_digit(first)) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !((c >= 0x61 && c <= 0x7A) ||
      is_ascii_digit(c) ||
      c == 0x5F ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_sentry_no_cc(s : String, max_len : Int) -> Bool {
  let len = s.length()
  len >= 1 && len <= max_len && !has_control_char(s)
}

///|
fn parse_sentry_create_project_args(
  text : String,
) -> Result[Map[String, Json], String] {
  let usage = "use @sentry:create_project:<slug> [platform=<slug>] [team=<slug>] [name=<display name>]"
  let trimmed = trim_str(text)
  let out : Map[String, Json] = Map([])
  if trimmed.length() == 0 {
    return Ok(out)
  }
  let len = trimmed.length()
  let mut i = 0
  while i < len {
    while i < len && is_ws(cu_at(trimmed, i)) {
      i = i + 1
    }
    if i >= len {
      break
    }
    let eq = str_index_of(trimmed, "=", i)
    if eq <= i {
      return Err(usage)
    }
    let key = sub_str(trimmed, i, eq)
    if key != "platform" && key != "team" && key != "name" {
      return Err(usage)
    }
    if out.contains(key) {
      return Err(usage)
    }
    let mut val_start = eq + 1
    if val_start >= len {
      return Err(usage)
    }
    let quote = cu_at(trimmed, val_start)
    let raw_val = if quote == 0x22 || quote == 0x27 {
      val_start = val_start + 1
      let close = str_index_of(
        trimmed,
        if quote == 0x22 { "\"" } else { "'" },
        val_start,
      )
      if close <= val_start {
        return Err(usage)
      }
      i = close + 1
      trim_str(sub_str(trimmed, val_start, close))
    } else {
      let mut end = val_start
      while end < len && !is_ws(cu_at(trimmed, end)) {
        end = end + 1
      }
      i = end
      trim_str(sub_str(trimmed, val_start, end))
    }
    if raw_val.length() == 0 {
      return Err(usage)
    }
    if key == "platform" {
      let norm = to_ascii_lower(raw_val)
      if !is_sentry_slug(norm, 64) {
        return Err(usage)
      }
      out.set("platform", Json::string(norm))
    } else if key == "team" {
      let norm = to_ascii_lower(raw_val)
      if !is_sentry_slug(norm, 100) {
        return Err(usage)
      }
      out.set("team", Json::string(norm))
    } else {
      if !is_sentry_no_cc(raw_val, 64) {
        return Err(usage)
      }
      out.set("name", Json::string(raw_val))
    }
  }
  Ok(out)
}

///|
pub fn sentry_parse_action(
  action : String,
  target : String,
  text : String,
) -> PlanResult {
  if action == "read_issue" {
    if is_sentry_short_id(target) &&
      trim_str(text).length() == 0 &&
      (!is_all_digits(target) || sentry_is_group_id(target)) {
      plan_ok_obj(Map([("issue", Json::string(to_ascii_upper(target)))]))
    } else {
      plan_err(400, "name one issue: @sentry:read_issue:WEB-1A")
    }
  } else if action == "list_issues" {
    let project = to_ascii_lower(target)
    let search = trim_str(text)
    if (project == "*" || is_sentry_slug(project, 100)) &&
      is_sentry_no_cc(search, 300) {
      plan_ok_obj(
        Map([
          ("project", Json::string(project)),
          ("search", Json::string(search)),
        ]),
      )
    } else {
      plan_err(
        400,
        "name a project (or *) and one line of Sentry search: @sentry:list_issues:web firstRelease:xmatrix-v1.2.3",
      )
    }
  } else if action == "list_projects" {
    if trim_str(target) == "*" && trim_str(text).length() == 0 {
      plan_ok("{}")
    } else {
      plan_err(400, "use * to list projects: @sentry:list_projects:*")
    }
  } else if action == "get_dsn" {
    let project = to_ascii_lower(trim_str(target))
    if is_sentry_slug(project, 100) && trim_str(text).length() == 0 {
      plan_ok_obj(Map([("project", Json::string(project))]))
    } else {
      plan_err(400, "name one project slug: @sentry:get_dsn:billing-api")
    }
  } else if action == "create_project" {
    let project = to_ascii_lower(trim_str(target))
    if !is_sentry_slug(project, 100) {
      return plan_err(
        400,
        "name a valid project slug: @sentry:create_project:billing-api [platform=rust] [team=<slug>]",
      )
    }
    match parse_sentry_create_project_args(text) {
      Ok(args) => {
        args.set("project", Json::string(project))
        plan_ok_obj(args)
      }
      Err(e) => plan_err(400, e)
    }
  } else {
    if is_sentry_short_id(target) {
      plan_ok_obj(Map([("issue", Json::string(to_ascii_upper(target)))]))
    } else {
      plan_err(400, "name an issue: @sentry:" + action + ":WEB-1A")
    }
  }
}

///|
fn sentry_field_string(v : Json?) -> String? {
  match v {
    Some(String(s)) => Some(s)
    Some(Object(o)) =>
      match o.get("") {
        Some(String(s)) => Some(s)
        _ => None
      }
    _ => None
  }
}

///|
fn sentry_has_ws_or_cc(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    let c = cu_at(s, i)
    if is_ws(c) || (c >= 0x00 && c <= 0x1F) || (c >= 0x7F && c <= 0x9F) {
      return true
    }
  }
  false
}

///|
fn sentry_generated_location(v : Json?) -> String? {
  let s = match v {
    Some(String(str)) => str
    _ => return None
  }
  if s.length() == 0 || s.length() > 2048 || sentry_has_ws_or_cc(s) {
    return None
  }
  let scheme_idx = str_index_of(s, "://", 0)
  if scheme_idx > 0 {
    let scheme = to_ascii_lower(sub_str(s, 0, scheme_idx))
    if scheme != "http" && scheme != "https" && scheme != "app" {
      return None
    }
    let after = sub_str(s, scheme_idx + 3, s.length())
    // Find authority end (/, ?, #)
    let mut auth_end = after.length()
    for i = 0; i < after.length(); i = i + 1 {
      let c = cu_at(after, i)
      if c == 0x2F || c == 0x3F || c == 0x23 {
        auth_end = i
        break
      }
    }
    let auth = sub_str(after, 0, auth_end)
    if auth.length() == 0 || str_contains(auth, "@") {
      return None
    }
    // Strip ?query and #hash
    let mut cut = s.length()
    for i = scheme_idx + 3; i < s.length(); i = i + 1 {
      let c = cu_at(s, i)
      if c == 0x3F || c == 0x23 {
        cut = i
        break
      }
    }
    let base = sub_str(s, 0, cut)
    // Add trailing "/" for bare http(s) origin (matching `new URL(value).href`)
    if auth_end == after.length() && (scheme == "http" || scheme == "https") {
      return Some(scheme + "://" + to_ascii_lower(auth) + "/")
    }
    let path_part = sub_str(base, scheme_idx + 3 + auth_end, base.length())
    return Some(scheme + "://" + to_ascii_lower(auth) + path_part)
  }
  if s.length() > 512 {
    return None
  }
  for i = 0; i < s.length(); i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x2F ||
      c == 0x40 ||
      c == 0x2B ||
      c == 0x2D) {
      return None
    }
  }
  Some(s)
}

///|
fn is_src_caller_frame(frame : Map[String, Json]) -> Bool {
  match j_str_opt(frame, "filename") {
    Some(f) =>
      (str_starts_with_at(f, "src/", 0) || str_contains(f, "/src/")) &&
      !str_contains(f, "node_modules/")
    None => false
  }
}

///|
fn format_sentry_frame_pos(frame : Map[String, Json], label : Array[String]) -> Unit {
  let line_val = match j_int_opt(frame, "lineNo") {
    Some(v) => Some(v)
    None => j_int_opt(frame, "lineno")
  }
  let col_val = match j_int_opt(frame, "colNo") {
    Some(v) => Some(v)
    None => j_int_opt(frame, "colno")
  }
  match line_val {
    Some(l) => label.push("line " + l.to_string())
    None => ()
  }
  match col_val {
    Some(c) => label.push("column " + c.to_string())
    None => ()
  }
}

///|
pub fn sentry_extract_exception_context(
  entries_json : String,
  mechanisms_json : String,
) -> PlanResult {
  let entries = match parse_json(entries_json) {
    Some(Array(a)) => a
    _ => return plan_err(502, "Sentry did not confirm event entries")
  }
  let mechanisms = parse_json_obj(mechanisms_json).unwrap_or(Map([]))
  let lines : Array[String] = []
  let mut partial = entries.length() > 20
  let mut exceptions = 0
  let entry_limit = if entries.length() < 20 { entries.length() } else { 20 }
  for ei = 0; ei < entry_limit; ei = ei + 1 {
    let entry = match entries[ei] {
      Object(o) => o
      _ => continue
    }
    if j_str(entry, "type") != "exception" {
      continue
    }
    let data = j_obj(entry, "data")
    let values = match data.get("values") {
      Some(Array(a)) => a
      _ => {
        partial = true
        continue
      }
    }
    let remaining = 3 - exceptions
    if values.length() > remaining {
      partial = true
    }
    let val_limit = if values.length() < remaining {
      values.length()
    } else {
      remaining
    }
    for vi = 0; vi < val_limit; vi = vi + 1 {
      let value = match values[vi] {
        Object(o) => o
        _ => continue
      }
      let typ = sentry_field_string(value.get("type")).unwrap_or("")
      let message = sentry_field_string(value.get("value")).unwrap_or("")
      let mapped = j_arr(j_obj(value, "stacktrace"), "frames")
      let raw = j_arr(j_obj(value, "rawStacktrace"), "frames")
      let has_mapped = mapped.length() > 0
      let frames = if has_mapped { mapped } else { raw }
      if typ.length() == 0 && message.length() == 0 && frames.length() == 0 {
        continue
      }
      exceptions = exceptions + 1
      let headline = if typ.length() > 0 && message.length() > 0 {
        typ + ": " + message
      } else if typ.length() > 0 {
        typ
      } else {
        message
      }
      lines.push(
        "Exception " +
        exceptions.to_string() +
        (if headline.length() > 0 { ": " + headline } else { "" }),
      )
      let mech_key = ei.to_string() + ":" + vi.to_string()
      let mech = j_str(mechanisms, mech_key)
      if mech.length() > 0 {
        lines.push(mech)
      }
      if frames.length() > 20 {
        partial = true
      }
      let tail_start = if frames.length() > 20 { frames.length() - 20 } else { 0 }
      let callers : Array[Map[String, Json]] = []
      for fi = 0; fi < tail_start; fi = fi + 1 {
        match frames[fi] {
          Object(fobj) if is_src_caller_frame(fobj) => callers.push(fobj)
          _ => ()
        }
      }
      let caller_start = if callers.length() > 8 {
        callers.length() - 8
      } else {
        0
      }
      let selected : Array[Map[String, Json]] = []
      for ci = caller_start; ci < callers.length(); ci = ci + 1 {
        selected.push(callers[ci])
      }
      for fi = tail_start; fi < frames.length(); fi = fi + 1 {
        match frames[fi] {
          Object(fobj) => selected.push(fobj)
          _ => ()
        }
      }
      for frame in selected {
        let label : Array[String] = []
        if has_mapped {
          match j_str_opt(frame, "module") {
            Some(s) => label.push(s)
            None => ()
          }
          match j_str_opt(frame, "function") {
            Some(s) => label.push(s)
            None => ()
          }
          match j_str_opt(frame, "filename") {
            Some(s) => label.push(s)
            None => ()
          }
        } else {
          let loc_v = match frame.get("filename") {
            Some(Null) | None => frame.get("absPath")
            other => other
          }
          match sentry_generated_location(loc_v) {
            Some(loc) => label.push(loc)
            None => ()
          }
        }
        if label.length() == 0 {
          continue
        }
        format_sentry_frame_pos(frame, label)
        lines.push("Frame: " + join_strings(label, " · "))
      }
      if has_mapped {
        if raw.length() > 8 {
          partial = true
        }
        let raw_start = if raw.length() > 8 { raw.length() - 8 } else { 0 }
        for ri = raw_start; ri < raw.length(); ri = ri + 1 {
          match raw[ri] {
            Object(frame) => {
              let loc_v = match frame.get("filename") {
                Some(Null) | None => frame.get("absPath")
                other => other
              }
              match sentry_generated_location(loc_v) {
                Some(loc) => {
                  let label : Array[String] = [loc]
                  format_sentry_frame_pos(frame, label)
                  lines.push("Generated frame: " + join_strings(label, " · "))
                }
                None => ()
              }
            }
            _ => ()
          }
        }
      }
    }
    if exceptions == 3 {
      if ei < entries.length() - 1 {
        partial = true
      }
      break
    }
  }
  plan_ok_obj(
    Map([
      ("lines", json_str_array(lines)),
      ("partial", Json::boolean(partial)),
    ]),
  )
}

///|
pub fn sentry_validate_issue_event(
  issue_id : String,
  input_issue : String,
  issue_json : String,
  event_json : String,
) -> PlanResult {
  let issue = parse_json_obj(issue_json).unwrap_or(Map([]))
  let title = match j_str_opt(issue, "title") {
    Some(s) => s
    None => return plan_err(502, "Sentry did not confirm the selected issue")
  }
  let status = match j_str_opt(issue, "status") {
    Some(s) => s
    None => return plan_err(502, "Sentry did not confirm the selected issue")
  }
  if j_str(issue, "id") != issue_id ||
    (input_issue != issue_id && j_str(issue, "shortId") != input_issue) {
    return plan_err(502, "Sentry did not confirm the selected issue")
  }
  let event = parse_json_obj(event_json).unwrap_or(Map([]))
  let event_id = j_str(event, "eventID")
  if j_str(event, "groupID") != issue_id || !is_hex_exact(event_id, 32, false) {
    return plan_err(502, "Sentry did not confirm the issue event")
  }
  let short_id = j_str(issue, "shortId")
  let label_id = if short_id.length() > 0 { short_id } else { issue_id }
  let out : Map[String, Json] = Map([
    ("headline", Json::string("Issue " + label_id + ": " + title)),
    ("status", Json::string("Status: " + status)),
    ("eventId", Json::string("Latest event: " + event_id)),
  ])
  match j_str_opt(issue, "culprit") {
    Some(c) => out.set("culprit", Json::string("Culprit: " + c))
    None => ()
  }
  match j_str_opt(event, "platform") {
    Some(p) => out.set("platform", Json::string("Platform: " + p))
    None => ()
  }
  plan_ok_obj(out)
}

///|
fn collapse_ws(s : String) -> String {
  join_strings(split_ws(s), " ")
}

///|
fn format_sentry_issue_line(v : Json) -> String? {
  let obj = match v {
    Object(o) => o
    _ => return None
  }
  let field = fn(name : String) -> String? {
    match j_str_opt(obj, name) {
      Some(s) => {
        let c = collapse_ws(s)
        if c.length() > 0 { Some(c) } else { None }
      }
      None => None
    }
  }
  let short_id = match field("shortId") {
    Some(s) if is_sentry_short_id(s) => s
    _ => return None
  }
  let title = match field("title") {
    Some(s) => s
    None => return None
  }
  let clipped = if title.length() > 200 { sub_str(title, 0, 200) } else { title }
  let parts : Array[String] = [short_id + ": " + clipped]
  match field("level") {
    Some(s) => parts.push(s)
    None => ()
  }
  match field("status") {
    Some(s) => parts.push(s)
    None => ()
  }
  match field("count") {
    Some(c) if is_all_digits(c) => parts.push(c + " events")
    _ => ()
  }
  match j_int_opt(obj, "userCount") {
    Some(u) => parts.push(u.to_string() + " users")
    None => ()
  }
  match field("firstSeen") {
    Some(s) => parts.push("first seen " + s)
    None => ()
  }
  match field("lastSeen") {
    Some(s) => parts.push("last seen " + s)
    None => ()
  }
  Some(join_strings(parts, " · "))
}

///|
pub fn sentry_format_issue_list(
  project : String,
  search : String,
  items_json : String,
) -> PlanResult {
  let issues = match parse_json(items_json) {
    Some(Array(a)) => a
    _ => return plan_err(502, "Sentry did not return an issue list")
  }
  let shown_len = if issues.length() < SENTRY_LIST_LIMIT {
    issues.length()
  } else {
    SENTRY_LIST_LIMIT
  }
  let lines : Array[String] = []
  for i = 0; i < shown_len; i = i + 1 {
    match format_sentry_issue_line(issues[i]) {
      Some(line) => lines.push(line)
      None => ()
    }
  }
  if lines.length() != shown_len {
    return plan_err(
      502,
      "Sentry returned " +
      (shown_len - lines.length()).to_string() +
      " unreadable issue(s) of " +
      shown_len.to_string(),
    )
  }
  let scope = if project == "*" { "all projects" } else { project }
  if lines.length() == 0 {
    return plan_ok(
      "No Sentry issue in " +
      scope +
      " matches `" +
      search +
      "` (last 14 days).",
    )
  }
  let more = if issues.length() > SENTRY_LIST_LIMIT {
    ", first " + SENTRY_LIST_LIMIT.to_string()
  } else {
    ""
  }
  let out : Array[String] = [
    "Sentry issues in " +
    scope +
    " matching `" +
    search +
    "` (last 14 days, most frequent first" +
    more +
    "):",
  ]
  for l in lines {
    out.push("- " + l)
  }
  plan_ok(join_strings(out, "\n"))
}

///|
pub fn sentry_format_project_list(
  organization : String,
  items_json : String,
) -> PlanResult {
  let projects = match parse_json(items_json) {
    Some(Array(a)) => a
    _ => return plan_err(502, "Sentry did not return a project list")
  }
  let shown_len = if projects.length() < SENTRY_PROJECT_LIST_LIMIT {
    projects.length()
  } else {
    SENTRY_PROJECT_LIST_LIMIT
  }
  let lines : Array[String] = []
  for i = 0; i < shown_len; i = i + 1 {
    let rec = match projects[i] {
      Object(o) => o
      _ => continue
    }
    let slug = to_ascii_lower(trim_str(j_str(rec, "slug")))
    let name = collapse_ws(j_str(rec, "name"))
    if !is_sentry_slug(slug, 100) || name.length() == 0 {
      continue
    }
    let clipped_name = if name.length() > 80 { sub_str(name, 0, 80) } else { name }
    let parts : Array[String] = [slug, clipped_name]
    let plat = trim_str(j_str(rec, "platform"))
    if is_sentry_slug(plat, 64) {
      parts.push(plat)
    }
    lines.push(join_strings(parts, " · "))
  }
  if lines.length() != shown_len {
    return plan_err(
      502,
      "Sentry returned " +
      (shown_len - lines.length()).to_string() +
      " unreadable project(s) of " +
      shown_len.to_string(),
    )
  }
  if lines.length() == 0 {
    return plan_ok("No Sentry projects exist in this organization.")
  }
  let more = if projects.length() > SENTRY_PROJECT_LIST_LIMIT {
    " (first " +
    SENTRY_PROJECT_LIST_LIMIT.to_string() +
    " of " +
    projects.length().to_string() +
    ")"
  } else {
    ""
  }
  let out : Array[String] = ["Sentry projects in " + organization + more + ":"]
  for l in lines {
    out.push("- " + l)
  }
  plan_ok(join_strings(out, "\n"))
}

///|
fn is_valid_public_dsn(raw : String, allow_http : Bool) -> String? {
  if raw.length() == 0 || raw.length() > 512 || sentry_has_ws_or_cc(raw) {
    return None
  }
  let scheme_idx = str_index_of(raw, "://", 0)
  if scheme_idx <= 0 {
    return None
  }
  let scheme = to_ascii_lower(sub_str(raw, 0, scheme_idx))
  if scheme != "https" && !(allow_http && scheme == "http") {
    return None
  }
  let after = sub_str(raw, scheme_idx + 3, raw.length())
  if str_contains(after, "?") || str_contains(after, "#") {
    return None
  }
  let slash = str_index_of(after, "/", 0)
  if slash <= 0 {
    return None
  }
  let auth = sub_str(after, 0, slash)
  let path = sub_str(after, slash, after.length())
  let at = str_index_of(auth, "@", 0)
  if at <= 0 || at >= auth.length() - 1 {
    return None
  }
  let user_part = sub_str(auth, 0, at)
  let host_part = to_ascii_lower(sub_str(auth, at + 1, auth.length()))
  if str_contains(user_part, ":") ||
    user_part.length() < 16 ||
    user_part.length() > 128 {
    return None
  }
  for i = 0; i < user_part.length(); i = i + 1 {
    if !is_hex_any(cu_at(user_part, i)) {
      return None
    }
  }
  let proj_num = sub_str(path, 1, path.length())
  if !sentry_is_group_id(proj_num) {
    return None
  }
  Some(scheme + "://" + user_part + "@" + host_part + path)
}

///|
pub fn sentry_select_public_dsn(
  items_json : String,
  allow_http : Bool,
  project_slug : String,
) -> PlanResult {
  let keys = match parse_json(items_json) {
    Some(Array(a)) => a
    _ => return plan_err(502, "Sentry did not return project client keys")
  }
  for item in keys {
    let rec = match item {
      Object(o) => o
      _ => continue
    }
    if j_bool_opt(rec, "isActive") == Some(false) {
      continue
    }
    let dsn_obj = j_obj(rec, "dsn")
    match is_valid_public_dsn(j_str(dsn_obj, "public"), allow_http) {
      Some(public_dsn) => {
        let out : Map[String, Json] = Map([("dsn", Json::string(public_dsn))])
        let label = trim_str(j_str(rec, "label"))
        if is_sentry_no_cc(label, 64) {
          out.set("label", Json::string(label))
        }
        return plan_ok_obj(out)
      }
      None => ()
    }
  }
  plan_err(
    502,
    "Sentry did not return an active public DSN for project " + project_slug,
  )
}

///|
pub fn sentry_select_team(items_json : String, org_slug : String) -> PlanResult {
  let teams = match parse_json(items_json) {
    Some(Array(a)) => a
    _ => return plan_err(502, "Sentry did not return organization teams")
  }
  let slugs : Array[String] = []
  for item in teams {
    match item {
      Object(o) => {
        let s = to_ascii_lower(trim_str(j_str(o, "slug")))
        if is_sentry_slug(s, 100) {
          slugs.push(s)
        }
      }
      _ => ()
    }
  }
  if slugs.length() == 0 {
    return plan_err(
      400,
      "No Sentry team found in " + org_slug + "; specify team=<slug>.",
    )
  }
  if slugs.length() > 1 {
    let sample : Array[String] = []
    let cap = if slugs.length() < 10 { slugs.length() } else { 10 }
    for i = 0; i < cap; i = i + 1 {
      sample.push(slugs[i])
    }
    return plan_err(
      400,
      "Organization " +
      org_slug +
      " has multiple Sentry teams; specify team=<slug> (available: " +
      join_strings(sample, ", ") +
      ").",
    )
  }
  plan_ok(slugs[0])
}

///|
pub fn sentry_validate_created_project(
  created_json : String,
  expected_slug : String,
  fallback_name : String,
) -> PlanResult {
  let created = parse_json_obj(created_json).unwrap_or(Map([]))
  let created_slug = to_ascii_lower(trim_str(j_str(created, "slug")))
  if !is_sentry_slug(created_slug, 100) || created_slug != expected_slug {
    return plan_err(502, "Sentry did not confirm the created project slug")
  }
  let raw_name = trim_str(j_str(created, "name"))
  let name = if raw_name.length() > 0 {
    raw_name
  } else if fallback_name.length() > 0 {
    fallback_name
  } else {
    created_slug
  }
  plan_ok_obj(
    Map([("slug", Json::string(created_slug)), ("name", Json::string(name))]),
  )
}
