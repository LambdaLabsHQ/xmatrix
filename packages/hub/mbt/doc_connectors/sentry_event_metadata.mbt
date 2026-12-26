///|
fn is_sentry_token(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 160 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 95 || c == 46 || c == 64 || c == 43 || c == 45) {
      return false
    }
  }
  true
}

///|
fn is_browser_error_class(s : String) -> Bool {
  if s == "string" || s == "null" {
    return true
  }
  let len = s.length()
  if len < 1 || len > 80 {
    return false
  }
  let first = cu_at(s, 0)
  if !(is_ascii_alpha(first) || first == 95 || first == 36) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 95 || c == 36 || c == 46) {
      return false
    }
  }
  true
}

///|
fn is_browser_resource_tag(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 16 {
    return false
  }
  let first = cu_at(s, 0)
  if !(first >= 65 && first <= 90) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !((c >= 65 && c <= 90) || (c >= 48 && c <= 57)) {
      return false
    }
  }
  true
}

///|
fn is_sentry_diagnostic_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 192 {
    return false
  }
  let first = cu_at(s, 0)
  if !is_ascii_alnum(first) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) ||
      c == 58 ||
      c == 95 ||
      c == 46 ||
      c == 64 ||
      c == 47 ||
      c == 45) {
      return false
    }
  }
  true
}

///|
fn is_context_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 80 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) ||
      c == 95 ||
      c == 46 ||
      c == 32 ||
      c == 43 ||
      c == 40 ||
      c == 41 ||
      c == 45) {
      return false
    }
  }
  true
}

///|
fn is_valid_iso_utc_timestamp(s : String) -> Bool {
  let len = s.length()
  if len < 20 ||
    cu_at(s, 4) != 45 ||
    cu_at(s, 7) != 45 ||
    cu_at(s, 10) != 84 ||
    cu_at(s, 13) != 58 ||
    cu_at(s, 16) != 58 ||
    cu_at(s, len - 1) != 90 {
    return false
  }
  let mut pos = 19
  if pos < len - 1 {
    if cu_at(s, pos) != 46 {
      return false
    }
    pos = pos + 1
    let frac_len = len - 1 - pos
    if frac_len < 1 || frac_len > 9 {
      return false
    }
    for i = pos; i < len - 1; i = i + 1 {
      if !is_ascii_digit(cu_at(s, i)) {
        return false
      }
    }
  }
  match
    (
      parse_fixed_digits(s, 0, 4),
      parse_fixed_digits(s, 5, 2),
      parse_fixed_digits(s, 8, 2),
      parse_fixed_digits(s, 11, 2),
      parse_fixed_digits(s, 14, 2),
      parse_fixed_digits(s, 17, 2),
    ) {
    (Some(year), Some(month), Some(day), Some(hour), Some(minute), Some(second)) =>
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= days_in_month(year, month) &&
      hour <= 23 &&
      minute <= 59 &&
      second <= 59
    _ => false
  }
}

///|
fn format_sentry_timestamp(label : String, val : Json?) -> String? {
  match val {
    Some(String(s)) =>
      if is_valid_iso_utc_timestamp(s) {
        Some(label + ": " + s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn is_control_or_forbidden_script_char(c : Int) -> Bool {
  is_js_space(c) ||
  c <= 0x1F ||
  (c >= 0x7F && c <= 0x9F) ||
  c == 34 ||
  c == 39 ||
  c == 60 ||
  c == 62 ||
  c == 63 ||
  c == 35
}

///|
fn redact_app_shell_location(location : String) -> String {
  let len = location.length()
  let mut step1 = location
  let slash_pos = if len > 0 && cu_at(location, 0) == 47 { 1 } else { 0 }
  if slash_pos + 4 <= len &&
    ascii_lower(sub_str(location, slash_pos, slash_pos + 4)) == "app/" {
    let seg_start = slash_pos + 4
    let mut seg_end = seg_start
    while seg_end < len {
      let c = cu_at(location, seg_end)
      if c == 47 || c == 63 || c == 35 {
        break
      }
      seg_end = seg_end + 1
    }
    if seg_end > seg_start {
      step1 = sub_str(location, 0, seg_start) +
        "*" +
        sub_str(location, seg_end, len)
    }
  }
  let lower1 = ascii_lower(step1)
  let ch_idx = index_of_str(lower1, "/channels/", 0)
  if ch_idx >= 0 {
    let seg_start = ch_idx + 10
    let mut seg_end = seg_start
    let s1len = step1.length()
    while seg_end < s1len {
      let c = cu_at(step1, seg_end)
      if c == 47 || c == 63 || c == 35 {
        break
      }
      seg_end = seg_end + 1
    }
    if seg_end > seg_start {
      return sub_str(step1, 0, seg_start) +
        "*" +
        sub_str(step1, seg_end, s1len)
    }
  }
  step1
}

///|
fn is_valid_safe_browser_script_candidate(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 400 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if is_control_or_forbidden_script_char(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn safe_browser_script_relative(s : String) -> String? {
  if !is_valid_safe_browser_script_candidate(s) {
    return None
  }
  if starts_with_at(s, 0, "/") {
    if starts_with_at(s, 0, "//") {
      return None
    }
    return Some(redact_app_shell_location(s))
  }
  None
}

///|
fn is_allowed_capture_operation(op : String) -> Bool {
  match op {
    "launch.dispatch.registration"
    | "postgres.transaction-conflict"
    | "postgres.unavailable"
    | "runtime.database"
    | "runtime.machine-credential"
    | "runtime.machine-registry"
    | "runtime.agent-binding"
    | "runtime.ordered_socket_budget"
    | "machine.text-task.apply-budget"
    | "connector.oauth.callback"
    | "gmail.notification"
    | "resource.load"
    | "sw.fetch"
    | "screen.route_error"
    | "screen.global_error" => true
    _ => false
  }
}

///|
fn is_allowed_scheduled_task_name(name : String) -> Bool {
  match name {
    "Scheduled minute"
    | "Account deletion maintenance"
    | "Channel deletion maintenance"
    | "Admin activity rollup"
    | "Quota wait redelivery"
    | "App result retention sweep"
    | "Sentry event recovery"
    | "Gmail notification recovery and renewal"
    | "Gmail snapshot cleanup"
    | "Harness release watch"
    | "CLI release notice"
    | "Page briefings due"
    | "Machine load history maintenance"
    | "Apple commerce recovery"
    | "Space Memory dreams due"
    | "Completed page Norn retirement"
    | "Teams lifecycle maintenance"
    | "Google Chat lifecycle maintenance"
    | "Feishu lifecycle maintenance"
    | "Telegram lifecycle maintenance" => true
    _ => false
  }
}

///|
fn is_allowed_push_view(v : String) -> Bool {
  match v {
    "pages"
    | "messages"
    | "local"
    | "machines"
    | "automation"
    | "status"
    | "agents"
    | "apps"
    | "activity"
    | "team"
    | "profile"
    | "settings"
    | "admin"
    | "more" => true
    _ => false
  }
}

///|
fn is_allowed_push_client(v : String) -> Bool {
  v == "web" || v == "ios" || v == "android" || v == "desktop"
}

///|
fn safe_int_in_range(val : Json?, min_v : Int, max_v : Int) -> Int? {
  match val {
    Some(Number(n, ..)) =>
      if is_safe_int_double(n) &&
        n >= min_v.to_double() &&
        n <= max_v.to_double() {
        Some(n.to_int())
      } else {
        None
      }
    _ => None
  }
}

///|
fn collect_conversation_push_conditions(extra : Map[String, Json]) -> Array[String] {
  let fields : Array[String] = []
  for key in [
    "isMobileViewport", "mobileDockPager", "composingConversation",
    "mobileChannelDetailsOpen", "agentConfigDialog", "workspaceSearchOpen",
    "selectedChannel",
  ] {
    match j_get_bool(extra, key) {
      Some(b) => fields.push(key + "=" + (if b { "true" } else { "false" }))
      None => ()
    }
  }
  match j_get_str(extra, "view") {
    Some(v) => if is_allowed_push_view(v) { fields.push("view=" + v) }
    None => ()
  }
  match j_get_str(extra, "client") {
    Some(v) => if is_allowed_push_client(v) { fields.push("client=" + v) }
    None => ()
  }
  if fields.length() > 0 {
    ["Conversation push conditions: " + join_strings(fields, " \u{00b7} ")]
  } else {
    []
  }
}

///|
fn collect_browser_error_diagnostics(
  extra : Map[String, Json],
  resolved_http_script : String?,
) -> Array[String] {
  let lines : Array[String] = []
  let script : String? = match j_get_str(extra, "script") {
    Some(raw) =>
      match safe_browser_script_relative(raw) {
        Some(s) => Some(s)
        None =>
          if is_valid_safe_browser_script_candidate(raw) {
            match resolved_http_script {
              Some(s) => if s.length() > 0 { Some(s) } else { None }
              None => None
            }
          } else {
            None
          }
      }
    None => None
  }
  let line_n = safe_int_in_range(extra.get("line"), 1, 10000000)
  let col_n = safe_int_in_range(extra.get("column"), 1, 10000000)
  match script {
    Some(s) => {
      let loc = match line_n {
        Some(ln) =>
          match col_n {
            Some(cn) => s + ":" + ln.to_string() + ":" + cn.to_string()
            None => s + ":" + ln.to_string()
          }
        None => s
      }
      lines.push("Browser script: " + loc)
    }
    None => ()
  }

  let facts : Array[String] = []
  match j_get_str(extra, "resourceTag") {
    Some(v) =>
      if is_browser_resource_tag(v) {
        facts.push("resourceTag=" + v)
      }
    None => ()
  }
  match j_get_str(extra, "boundary") {
    Some(v) =>
      if v == "route" || v == "global" {
        facts.push("boundary=" + v)
      }
    None => ()
  }
  match j_get_str(extra, "buildCheck") {
    Some(v) =>
      if v == "current" || v == "stale" || v == "http_error" {
        facts.push("buildCheck=" + v)
      }
    None => ()
  }
  match safe_int_in_range(extra.get("buildCheckStatus"), 100, 599) {
    Some(n) => facts.push("buildCheckStatus=" + n.to_string())
    None => ()
  }
  match j_get_str(extra, "assetCheck") {
    Some(v) =>
      if v == "http_error" || v == "bad_mime" {
        facts.push("assetCheck=" + v)
      }
    None => ()
  }
  match safe_int_in_range(extra.get("assetCheckStatus"), 100, 599) {
    Some(n) => facts.push("assetCheckStatus=" + n.to_string())
    None => ()
  }
  for key in ["errorName", "causeName"] {
    match j_get_str(extra, key) {
      Some(v) =>
        if is_browser_error_class(v) {
          facts.push(key + "=" + v)
        }
      None => ()
    }
  }
  for key in [
    "hasError", "emptyMessage", "emptyStack", "routeFrame", "rejection",
    "domException", "hasCause", "hasDigest",
  ] {
    match j_get_bool(extra, key) {
      Some(b) => facts.push(key + "=" + (if b { "true" } else { "false" }))
      None => ()
    }
  }
  match safe_int_in_range(extra.get("messageLen"), 0, 500) {
    Some(n) => facts.push("messageLen=" + n.to_string())
    None => ()
  }
  match safe_int_in_range(extra.get("stackFrames"), 0, 50) {
    Some(n) => facts.push("stackFrames=" + n.to_string())
    None => ()
  }
  match j_get_str(extra, "digest") {
    Some(d) => if is_sentry_diagnostic_id(d) { facts.push("digest=" + d) }
    None => ()
  }
  match j_get_str(extra, "componentTrail") {
    Some(trail) =>
      if is_sentry_diagnostic_id(trail) {
        facts.push("componentTrail=" + trail)
      }
    None => ()
  }
  if facts.length() > 0 {
    lines.push("Browser error facts: " + join_strings(facts, " \u{00b7} "))
  }
  lines
}

///|
fn format_db_backend_str(b : Map[String, Json]) -> String {
  let owner = j_get_str(b, "owner").unwrap_or("")
  let state = j_get_str(b, "state").unwrap_or("")
  let wait = j_get_str(b, "wait").unwrap_or("")
  let age_ms = match j_get_num(b, "ageMs") {
    Some(n) => n.to_int64().to_string()
    None => "0"
  }
  let mut out = owner + "/" + state + "/" + wait + "/age=" + age_ms + " ms"
  match j_get_str(b, "queryName") {
    Some(qn) => if qn.length() > 0 { out = out + "/query=" + qn }
    None => ()
  }
  match j_get_num(b, "queryAgeMs") {
    Some(n) => out = out + "/query_age=" + n.to_int64().to_string() + " ms"
    None => ()
  }
  match j_get_num(b, "stateAgeMs") {
    Some(n) => out = out + "/state_age=" + n.to_int64().to_string() + " ms"
    None => ()
  }
  out
}

///|
fn format_database_failures(
  failures : Array[Json],
  lines : Array[String],
) -> Unit {
  for idx = 0; idx < failures.length(); idx = idx + 1 {
    let f = match failures[idx] {
      Object(m) => m
      _ => continue
    }
    let num = (idx + 1).to_string()
    let retry_part = match j_get_num(f, "retryAfterMs") {
      Some(n) =>
        if n != 0.0 {
          " \u{00b7} retryAfterMs=" + n.to_int64().to_string()
        } else {
          ""
        }
      None => ""
    }
    let dur = match j_get_num(f, "durationMs") {
      Some(n) => n.to_int64().to_string()
      None => "0"
    }
    lines.push(
      "Database failure " +
      num +
      ": " +
      j_get_str(f, "operation").unwrap_or("") +
      " \u{00b7} " +
      j_get_str(f, "shardId").unwrap_or("") +
      " \u{00b7} " +
      j_get_str(f, "statement").unwrap_or("") +
      " \u{00b7} " +
      j_get_str(f, "phase").unwrap_or("") +
      " \u{00b7} " +
      j_get_str(f, "queryName").unwrap_or("") +
      " \u{00b7} " +
      j_get_str(f, "code").unwrap_or("") +
      " \u{00b7} " +
      dur +
      " ms" +
      retry_part,
    )
    match j_get_str(f, "driverReason") {
      Some(dr) =>
        if dr.length() > 0 {
          lines.push("Database driver reason " + num + ": " + dr)
        }
      None => ()
    }
    match j_get_obj(f, "session") {
      Some(s) => {
        let g = fn(k : String) -> String {
          match j_get_num(s, k) {
            Some(n) => n.to_int64().to_string()
            None => "0"
          }
        }
        lines.push(
          "Database session " +
          num +
          ": wall=" +
          g("wallMs") +
          " ms \u{00b7} queue=" +
          g("queueMs") +
          " ms \u{00b7} checkout=" +
          g("checkoutMs") +
          " ms \u{00b7} begin=" +
          g("beginMs") +
          " ms \u{00b7} sql=" +
          g("sqlMs") +
          " ms \u{00b7} max_sql=" +
          g("sqlMaxMs") +
          " ms \u{00b7} commit=" +
          g("commitMs") +
          " ms \u{00b7} round_trips=" +
          g("roundTrips") +
          " \u{00b7} queries=" +
          g("queries"),
        )
      }
      None => ()
    }
    for pair in [("lock wait", "lockWait"), ("read wait", "queryWait")] {
      match j_get_obj(f, pair.1) {
        Some(wait) => {
          let status = j_get_str(wait, "status").unwrap_or("")
          let tail = match j_get_obj(wait, "waiter") {
            Some(w) => {
              let blocker_strs : Array[String] = []
              for b in j_get_arr(wait, "blockers").unwrap_or([]) {
                if b is Object(bm) {
                  blocker_strs.push(format_db_backend_str(bm))
                }
              }
              let blockers_joined = if blocker_strs.length() > 0 {
                join_strings(blocker_strs, ";")
              } else {
                "none"
              }
              " \u{00b7} waiter=" +
              format_db_backend_str(w) +
              " \u{00b7} blockers=" +
              blockers_joined
            }
            None => ""
          }
          lines.push("Database " + pair.0 + " " + num + ": " + status + tail)
        }
        None => ()
      }
    }
  }
}

///|
fn dedupe_strings_in_order(items : Array[String]) -> Array[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in items {
    if !seen.contains(item) {
      seen[item] = true
      out.push(item)
    }
  }
  out
}

///|
pub fn sentry_event_metadata_json(
  event_sentinel_json : String,
  aux_json : String,
) -> String {
  let event = match unwrap_sentinel_envelope(event_sentinel_json) {
    Some(v) => j_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let aux = match parse_json_opt(aux_json) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let lines : Array[String] = []

  match format_sentry_timestamp("Event time", event.get("dateCreated")) {
    Some(line) => lines.push(line)
    None => ()
  }
  let release_raw : Json? = match event.get("release") {
    Some(Object(rm)) => rm.get("version")
    other => other
  }
  match release_raw {
    Some(String(r)) =>
      if is_sentry_token(r) {
        lines.push("Release: " + r)
      }
    _ => ()
  }

  let http_route_ops : Map[String, Bool] = Map([])
  match j_get_arr(aux, "safeHttpOps") {
    Some(arr) =>
      for item in arr {
        if item is String(s) {
          http_route_ops[s] = true
        }
      }
    None => ()
  }
  let defect_actions : Map[String, String] = Map([])
  match j_get_obj(aux, "defectActions") {
    Some(m) =>
      for k, v in m {
        if v is String(s) {
          defect_actions[k] = s
        }
      }
    None => ()
  }

  match j_get_arr(event, "tags") {
    Some(tags) => {
      let limit = if tags.length() < 100 { tags.length() } else { 100 }
      for i = 0; i < limit; i = i + 1 {
        let tag = match tags[i] {
          Object(tm) => tm
          _ => continue
        }
        let key = j_get_str(tag, "key").unwrap_or("")
        let val = j_get_str(tag, "value")
        match (key, val) {
          ("component", Some(v)) =>
            if v == "hub" || v == "web" {
              lines.push("Component: " + v)
            }
          ("environment", Some(v)) =>
            if is_sentry_token(v) {
              lines.push("Environment: " + v)
            }
          ("operation", Some(v)) => {
            if is_allowed_capture_operation(v) || http_route_ops.contains(v) {
              lines.push("Capture operation: " + v)
            }
            if starts_with_at(v, 0, "scheduled: ") {
              let task_name = sub_str(v, 11, v.length())
              if is_allowed_scheduled_task_name(task_name) {
                lines.push("Scheduled task: " + task_name)
              }
            }
            if starts_with_at(v, 0, "browser: ") {
              lines.push("Capture boundary: browser defect endpoint")
              let suffix = sub_str(v, 9, v.length())
              match defect_actions.get(suffix) {
                Some(action) =>
                  if action.length() > 0 {
                    lines.push("Browser action: " + action)
                  }
                None => ()
              }
            }
          }
          _ => ()
        }
      }
    }
    None => ()
  }

  match j_get_obj(event, "context") {
    Some(extra) => {
      for s in j_get_arr(aux, "preExtraLines").unwrap_or([]) {
        if s is String(line) {
          lines.push(line)
        }
      }
      for l in collect_conversation_push_conditions(extra) {
        lines.push(l)
      }
      let resolved_http_script = j_get_str(aux, "resolvedHttpScript")
      for l in collect_browser_error_diagnostics(extra, resolved_http_script) {
        lines.push(l)
      }
      for s in j_get_arr(aux, "postExtraLines").unwrap_or([]) {
        if s is String(line) {
          lines.push(line)
        }
      }
    }
    None => ()
  }

  for item in j_get_arr(aux, "appleCommerce").unwrap_or([]) {
    if item is Object(ev) {
      let status_part = match j_get_num(ev, "status") {
        Some(n) =>
          if n != 0.0 {
            "HTTP " + n.to_int64().to_string()
          } else {
            "no status"
          }
        None => "no status"
      }
      let retry_part = if j_get_bool(ev, "retryRecorded") == Some(true) {
        "recorded"
      } else {
        "not recorded"
      }
      lines.push(
        "Apple commerce watch failure: " +
        j_get_str(ev, "phase").unwrap_or("") +
        " \u{00b7} " +
        j_get_str(ev, "kind").unwrap_or("") +
        " \u{00b7} " +
        status_part +
        " \u{00b7} " +
        j_get_str(ev, "code").unwrap_or("") +
        " \u{00b7} retry " +
        retry_part,
      )
    }
  }

  for item in j_get_arr(aux, "cliRelease").unwrap_or([]) {
    if item is Object(ev) {
      let attempt = match j_get_num(ev, "attempt") {
        Some(n) => n.to_int64().to_string()
        None => "0"
      }
      let dur = match j_get_num(ev, "durationMs") {
        Some(n) => n.to_int64().to_string()
        None => "0"
      }
      let status_str = match j_get_num(ev, "responseStatus") {
        Some(n) => if n != 0.0 { n.to_int64().to_string() } else { "unavailable" }
        None => "unavailable"
      }
      lines.push(
        "CLI release notice failure: " +
        j_get_str(ev, "channel").unwrap_or("") +
        " \u{00b7} " +
        j_get_str(ev, "phase").unwrap_or("") +
        " \u{00b7} attempt " +
        attempt +
        " \u{00b7} " +
        dur +
        " ms \u{00b7} HTTP " +
        status_str,
      )
    }
  }

  match j_get_obj(aux, "harnessWatch") {
    Some(ev) => {
      let dur = match j_get_num(ev, "durationMs") {
        Some(n) => n.to_int64().to_string()
        None => "0"
      }
      let status_str = match j_get_num(ev, "responseStatus") {
        Some(n) => if n != 0.0 { n.to_int64().to_string() } else { "unavailable" }
        None => "unavailable"
      }
      let retryable = if j_get_bool(ev, "retryable") == Some(true) {
        "true"
      } else {
        "false"
      }
      let overloaded = if j_get_bool(ev, "overloaded") == Some(true) {
        "true"
      } else {
        "false"
      }
      lines.push(
        "Harness release watch failure: " +
        j_get_str(ev, "phase").unwrap_or("") +
        " \u{00b7} " +
        dur +
        " ms \u{00b7} HTTP " +
        status_str +
        " \u{00b7} retryable=" +
        retryable +
        " \u{00b7} overloaded=" +
        overloaded,
      )
    }
    None => ()
  }

  match j_get_obj(aux, "scheduledMinute") {
    Some(ev) => {
      let dur = match j_get_num(ev, "durationMs") {
        Some(n) => n.to_int64().to_string()
        None => "0"
      }
      let status_str = match j_get_num(ev, "responseStatus") {
        Some(n) => if n != 0.0 { n.to_int64().to_string() } else { "unavailable" }
        None => "unavailable"
      }
      let retryable = if j_get_bool(ev, "retryable") == Some(true) {
        "true"
      } else {
        "false"
      }
      let overloaded = if j_get_bool(ev, "overloaded") == Some(true) {
        "true"
      } else {
        "false"
      }
      let remote = if j_get_bool(ev, "remote") == Some(true) {
        "true"
      } else {
        "false"
      }
      lines.push(
        "Scheduled minute failure: " +
        j_get_str(ev, "phase").unwrap_or("") +
        " \u{00b7} " +
        dur +
        " ms \u{00b7} HTTP " +
        status_str +
        " \u{00b7} retryable=" +
        retryable +
        " \u{00b7} overloaded=" +
        overloaded +
        " \u{00b7} remote=" +
        remote,
      )
    }
    None => ()
  }

  format_database_failures(j_get_arr(aux, "dbFailures").unwrap_or([]), lines)

  match j_get_obj(event, "sdk") {
    Some(sdk) =>
      match j_get_str(sdk, "name") {
        Some(name) =>
          if is_sentry_token(name) {
            let ver = match j_get_str(sdk, "version") {
              Some(v) => if is_sentry_token(v) { " " + v } else { "" }
              None => ""
            }
            lines.push("SDK: " + name + ver)
          }
        None => ()
      }
    None => ()
  }

  match j_get_obj(event, "contexts") {
    Some(contexts) =>
      for key in ["browser", "runtime"] {
        match j_get_obj(contexts, key) {
          Some(ctx) =>
            match j_get_str(ctx, "name") {
              Some(name) =>
                if is_context_name(name) {
                  let ver = match j_get_str(ctx, "version") {
                    Some(v) => if is_sentry_token(v) { " " + v } else { "" }
                    None => ""
                  }
                  lines.push(key + ": " + name + ver)
                }
              None => ()
            }
          None => ()
        }
      }
    None => ()
  }

  let deduped = dedupe_strings_in_order(lines)
  let out : Array[Json] = []
  for l in deduped {
    out.push(Json::string(l))
  }
  Json::array(out).stringify()
}

///|
fn is_digits_1_16(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 16 {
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
pub fn sentry_issue_metadata_json(issue_sentinel_json : String) -> String {
  let issue = match unwrap_sentinel_envelope(issue_sentinel_json) {
    Some(v) => j_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let out : Array[Json] = []
  match issue.get("count") {
    Some(String(s)) =>
      if is_digits_1_16(s) {
        match parse_int64_strict(s) {
          Some(n) =>
            if n >= 0L && n <= 9007199254740991L {
              out.push(Json::string("Occurrences: " + s))
            }
          None => ()
        }
      }
    Some(Number(n, ..)) =>
      if is_safe_int_double(n) && n >= 0.0 {
        out.push(Json::string("Occurrences: " + n.to_int64().to_string()))
      }
    _ => ()
  }
  match format_sentry_timestamp("First seen", issue.get("firstSeen")) {
    Some(l) => out.push(Json::string(l))
    None => ()
  }
  match format_sentry_timestamp("Last seen", issue.get("lastSeen")) {
    Some(l) => out.push(Json::string(l))
    None => ()
  }
  Json::array(out).stringify()
}

///|
pub fn sentry_exception_mechanism_str(value_sentinel_json : String) -> String {
  let value = match unwrap_sentinel_envelope(value_sentinel_json) {
    Some(v) => j_obj(v).unwrap_or(Map([]))
    None => return ""
  }
  let mech = match j_get_obj(value, "mechanism") {
    Some(m) => m
    None => return ""
  }
  let fields : Array[String] = []
  match j_get_str(mech, "type") {
    Some(t) => if is_sentry_token(t) { fields.push(t) }
    None => ()
  }
  match j_get_bool(mech, "handled") {
    Some(b) => fields.push("handled=" + (if b { "true" } else { "false" }))
    None => ()
  }
  match j_get_bool(mech, "synthetic") {
    Some(b) => fields.push("synthetic=" + (if b { "true" } else { "false" }))
    None => ()
  }
  match j_get_obj(mech, "data") {
    Some(data) =>
      if j_get_str(data, "stack_origin") == Some("capture_boundary") {
        fields.push("stack=capture boundary (origin unavailable)")
      }
    None => ()
  }
  if fields.length() == 0 {
    ""
  } else {
    "Mechanism: " + join_strings(fields, " \u{00b7} ")
  }
}
