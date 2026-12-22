///|
fn is_scheme_tail(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x2B || c == 0x2E || c == 0x2D
}

///|
fn is_diag_code(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_diag_id(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 192 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !is_ascii_alnum(c0) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) ||
      c == 0x3A ||
      c == 0x5F ||
      c == 0x2E ||
      c == 0x40 ||
      c == 0x2F ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_error_class_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 80 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !(is_ascii_alpha(c0) || c0 == 0x5F || c0 == 0x24) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_word(c) || c == 0x24 || c == 0x2E) {
      return false
    }
  }
  true
}

///|
fn is_frame_function_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 160 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_word(c) ||
      c == 0x24 ||
      c == 0x2E ||
      c == 0x3C ||
      c == 0x3E ||
      c == 0x5B ||
      c == 0x5D ||
      c == 0x20 ||
      c == 0x2F ||
      c == 0x2A ||
      c == 0x40 ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_code_location_tail_char(c : Int) -> Bool {
  !is_js_ws(c) &&
  c != 0x22 &&
  c != 0x27 &&
  c != 0x60 &&
  c != 0x3C &&
  c != 0x3E
}

///|
fn is_code_location_str(s : String) -> Bool {
  if s == "<anonymous>" || s == "native" {
    return true
  }
  let len = s.length()
  if len < 2 {
    return false
  }
  if s.code_unit_at(0) == '/' {
    if len - 1 > 400 {
      return false
    }
    for i = 1; i < len; i = i + 1 {
      if !is_code_location_tail_char(s.code_unit_at(i).to_int()) {
        return false
      }
    }
    return true
  }
  let c0 = s.code_unit_at(0).to_int()
  if !is_ascii_lower(c0) {
    return false
  }
  let mut i = 1
  while i < len && is_scheme_tail(s.code_unit_at(i).to_int()) {
    let ch = s.code_unit_at(i).to_int()
    if is_ascii_upper(ch) {
      return false
    }
    i = i + 1
  }
  if i >= len || s.code_unit_at(i) != ':' {
    return false
  }
  let rest_len = len - (i + 1)
  if rest_len < 1 || rest_len > 400 {
    return false
  }
  for j = i + 1; j < len; j = j + 1 {
    if !is_code_location_tail_char(s.code_unit_at(j).to_int()) {
      return false
    }
  }
  true
}

///|
fn is_label_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 120 {
    return false
  }
  if !is_ascii_alnum(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_word(c) ||
      c == 0x20 ||
      c == 0x2E ||
      c == 0x3A ||
      c == 0x2F ||
      c == 0x40 ||
      c == 0x23 ||
      c == 0x2A ||
      c == 0x28 ||
      c == 0x29 ||
      c == 0x27 ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_environment_fact_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 200 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_word(c) ||
      c == 0x20 ||
      c == 0x2E ||
      c == 0x28 ||
      c == 0x29 ||
      c == 0x2F ||
      c == 0x2B ||
      c == 0x2C ||
      c == 0x3B ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_code_identifier_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 160 {
    return false
  }
  let c0 = s.code_unit_at(0).to_int()
  if !(is_ascii_word(c0) || c0 == 0x24) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_word(c) ||
      c == 0x24 ||
      c == 0x2E ||
      c == 0x3A ||
      c == 0x3C ||
      c == 0x3E ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_code_id_list_item(s : String, start : Int, end : Int) -> Bool {
  let len = end - start
  if len == 0 || len > 120 {
    return false
  }
  let c0 = s.code_unit_at(start).to_int()
  if !(is_ascii_alpha(c0) || c0 == 0x5F || c0 == 0x24) {
    return false
  }
  for i = start + 1; i < end; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_word(c) || c == 0x24 || c == 0x2E || c == 0x3C || c == 0x3E) {
      return false
    }
  }
  true
}

///|
#export_name("isCodeIdentifierListJson")
pub fn is_code_identifier_list_json(raw_json : String) -> Bool {
  let s = match unwrap_sentinel_root(raw_json) {
    Some(String(v)) => v
    _ => return false
  }
  let len = s.length()
  let mut start = 0
  let mut count = 0
  for i = 0; i <= len; i = i + 1 {
    if i == len || s.code_unit_at(i) == ',' {
      if !is_code_id_list_item(s, start, i) {
        return false
      }
      count = count + 1
      start = i + 1
    }
  }
  count >= 2 && count <= 8
}

///|
fn is_not_slash_q_hash(c : Int) -> Bool {
  c != 0x2F && c != 0x3F && c != 0x23
}

///|
#export_name("redactAppShellLocation")
pub fn redact_app_shell_location(location : String) -> String {
  let mut cur = location
  // Pass 1: /^((?:[a-z][a-z0-9+.-]*:\/\/[^/?#]+)?)(\/?)app\/[^/?#]+/iu -> "$1$2app/*"
  let len = cur.length()
  let mut idx = 0
  if len > 0 && is_ascii_alpha(cur.code_unit_at(0).to_int()) {
    let mut j = 1
    while j < len && is_scheme_tail(cur.code_unit_at(j).to_int()) {
      j = j + 1
    }
    if starts_with_at(cur, j, "://") {
      let mut host_end = j + 3
      while host_end < len && is_not_slash_q_hash(cur.code_unit_at(host_end).to_int()) {
        host_end = host_end + 1
      }
      if host_end > j + 3 {
        idx = host_end
      }
    }
  }
  let mut slash_end = idx
  if slash_end < len && cur.code_unit_at(slash_end) == '/' {
    slash_end = slash_end + 1
  }
  if starts_with_ci_at(cur, slash_end, "app/") {
    let seg_start = slash_end + 4
    let mut seg_end = seg_start
    while seg_end < len && is_not_slash_q_hash(cur.code_unit_at(seg_end).to_int()) {
      seg_end = seg_end + 1
    }
    if seg_end > seg_start {
      cur = slice_str(cur, 0, slash_end) + "app/*" + slice_str(cur, seg_end, len)
    }
  }
  // Pass 2: /(\/channels\/)[^/?#]+/iu -> "$1*"
  let clen = cur.length()
  for i = 0; i + 10 <= clen; i = i + 1 {
    if starts_with_ci_at(cur, i, "/channels/") {
      let seg_start = i + 10
      let mut seg_end = seg_start
      while seg_end < clen && is_not_slash_q_hash(cur.code_unit_at(seg_end).to_int()) {
        seg_end = seg_end + 1
      }
      if seg_end > seg_start {
        cur = slice_str(cur, 0, seg_start) + "*" + slice_str(cur, seg_end, clen)
      }
      break
    }
  }
  cur
}

///|
fn location_of_json(j : Json?) -> String? {
  let raw = match j {
    Some(String(s)) => s
    _ => return None
  }
  let mut cut = raw.length()
  for i = 0; i < raw.length(); i = i + 1 {
    let c = raw.code_unit_at(i).to_int()
    if c == 0x3F || c == 0x23 {
      cut = i
      break
    }
  }
  let redacted = redact_app_shell_location(slice_str(raw, 0, cut))
  if is_code_location_str(redacted) {
    Some(redacted)
  } else {
    None
  }
}

///|
fn label_of_json(j : Json?) -> String? {
  match j {
    Some(String(s)) => if is_label_str(s) { Some(s) } else { None }
    _ => None
  }
}

///|
fn frame_function_of_json(j : Json?) -> String? {
  let raw = match j {
    Some(String(s)) => s
    _ => return None
  }
  if !is_frame_function_str(raw) {
    return None
  }
  let redacted = redact_app_shell_location(raw)
  if is_frame_function_str(redacted) {
    Some(redacted)
  } else {
    None
  }
}

///|
fn is_route_template_str(s : String) -> Bool {
  let len = s.length()
  let sp = find_sub(s, " ", 0)
  if sp <= 0 {
    return false
  }
  let method_str = slice_str(s, 0, sp)
  match method_str {
    "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS" | "HEAD" => ()
    _ => return false
  }
  let path = slice_str(s, sp + 1, len)
  if path == "*" || path == "/" {
    return true
  }
  if starts_with_at(path, 0, "/.well-known/") {
    let rest = slice_str(path, 13, path.length())
    if rest.length() == 0 {
      return false
    }
    for i = 0; i < rest.length(); i = i + 1 {
      let c = rest.code_unit_at(i).to_int()
      if !(is_ascii_lower(c) || c == 0x2D) {
        return false
      }
    }
    return true
  }
  let plen = path.length()
  if plen < 2 || path.code_unit_at(0) != '/' {
    return false
  }
  let mut idx = 0
  while idx < plen {
    if path.code_unit_at(idx) != '/' {
      return false
    }
    let seg_start = idx + 1
    let mut seg_end = seg_start
    while seg_end < plen && path.code_unit_at(seg_end) != '/' {
      seg_end = seg_end + 1
    }
    if seg_end == seg_start {
      return false
    }
    let c0 = path.code_unit_at(seg_start).to_int()
    if seg_end - seg_start == 1 && c0 == 0x2A {
      // "*"
    } else if c0 == 0x3A {
      if seg_end - seg_start < 2 {
        return false
      }
      for k = seg_start + 1; k < seg_end; k = k + 1 {
        if !is_ascii_alpha(path.code_unit_at(k).to_int()) {
          return false
        }
      }
    } else if is_ascii_lower(c0) {
      for k = seg_start + 1; k < seg_end; k = k + 1 {
        let ch = path.code_unit_at(k).to_int()
        if !(is_ascii_lower(ch) || is_ascii_digit(ch) || ch == 0x2D) {
          return false
        }
      }
    } else {
      return false
    }
    idx = seg_end
  }
  true
}

///|
fn is_deadlock_edge(s : String, start : Int, end : Int) -> Bool {
  let len = end - start
  if len < 7 {
    return false
  }
  let c0 = s.code_unit_at(start).to_int()
  let c1 = s.code_unit_at(start + 1).to_int()
  let c2 = s.code_unit_at(start + 2).to_int()
  let c3 = s.code_unit_at(start + 3).to_int()
  if !(c0 >= 0x31 && c0 <= 0x38) ||
    c1 != 0x3E ||
    !(c2 >= 0x31 && c2 <= 0x38) ||
    c3 != 0x3A {
    return false
  }
  let mut idx = start + 4
  while idx < end && is_ascii_alpha(s.code_unit_at(idx).to_int()) {
    idx = idx + 1
  }
  if idx == start + 4 || idx >= end || s.code_unit_at(idx) != ':' {
    return false
  }
  let kind = slice_str(s, idx + 1, end)
  kind == "transaction" ||
  kind == "relation" ||
  kind == "tuple" ||
  kind == "object"
}

///|
fn is_postgres_conflict_locks_str(s : String) -> Bool {
  if s == "unavailable" {
    return true
  }
  let len = s.length()
  let mut start = 0
  let mut count = 0
  for i = 0; i <= len; i = i + 1 {
    if i == len || s.code_unit_at(i) == ';' {
      if !is_deadlock_edge(s, start, i) {
        return false
      }
      count = count + 1
      start = i + 1
    }
  }
  count >= 1 && count <= 4
}

///|
fn is_unexpected_scope_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) ||
      is_ascii_digit(c) ||
      c == 0x2E ||
      c == 0x5F ||
      c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn project_int_range(j : Json?, min_v : Int, max_v : Int) -> Json? {
  match j {
    Some(Number(d, ..)) =>
      if is_safe_int_double(d) && d >= min_v.to_double() && d <= max_v.to_double() {
        Some(Json::number(d))
      } else {
        None
      }
    _ => None
  }
}

///|
fn project_bool(j : Json?) -> Json? {
  match j {
    Some(True) => Some(Json::boolean(true))
    Some(False) => Some(Json::boolean(false))
    _ => None
  }
}

///|
fn project_code(j : Json?) -> Json? {
  match j {
    Some(String(s)) => if is_diag_code(s) { Some(Json::string(s)) } else { None }
    _ => None
  }
}

///|
fn project_identifier(j : Json?) -> Json? {
  match j {
    Some(String(s)) =>
      if is_code_identifier_str(s) { Some(Json::string(s)) } else { None }
    _ => None
  }
}

///|
fn project_remote_flag(j : Json?) -> Json? {
  match project_bool(j) {
    Some(v) => Some(v)
    None =>
      match j {
        Some(String("unavailable")) => Some(Json::string("unavailable"))
        _ => None
      }
  }
}

///|
fn project_operation_target(j : Json?) -> Json? {
  match project_identifier(j) {
    Some(v) => Some(v)
    None =>
      match j {
        Some(String(s)) =>
          if is_route_template_str(s) { Some(Json::string(s)) } else { None }
        _ => None
      }
  }
}

///|
fn project_enum(j : Json?, values : FixedArray[String]) -> Json? {
  match j {
    Some(String(s)) => {
      for i = 0; i < values.length(); i = i + 1 {
        if values[i] == s {
          return Some(Json::string(s))
        }
      }
      None
    }
    _ => None
  }
}

///|
fn project_list(
  j : Json?,
  max_items : Int,
  allow_empty : Bool,
  item_fn : (Json?) -> Json?,
) -> Json? {
  match j {
    Some(Array(items)) => {
      if items.length() == 0 {
        return if allow_empty { Some(Json::array([])) } else { None }
      }
      let out : Array[Json] = []
      let lim = if items.length() < max_items { items.length() } else { max_items }
      for i = 0; i < lim; i = i + 1 {
        match item_fn(Some(items[i])) {
          Some(kept) => out.push(kept)
          None => ()
        }
      }
      if out.length() > 0 { Some(Json::array(out)) } else { None }
    }
    _ => None
  }
}

///|
fn set_if_some(out : Map[String, Json], key : String, v : Json?) -> Unit {
  match v {
    Some(x) => out[key] = x
    None => ()
  }
}

///|
fn finalize_record(out : Map[String, Json]) -> Json? {
  if out.length() > 0 { Some(Json::object(out)) } else { None }
}

///|
fn project_backend(j : Json?) -> Json? {
  let m = match j {
    Some(x) =>
      match as_plain_obj(x) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  set_if_some(
    out,
    "state",
    project_enum(
      m.get("state"),
      [
        "active",
        "idle in transaction",
        "idle in transaction (aborted)",
        "idle",
        "unknown",
      ],
    ),
  )
  set_if_some(out, "wait", project_identifier(m.get("wait")))
  set_if_some(out, "owner", project_identifier(m.get("owner")))
  set_if_some(out, "ageMs", project_int_range(m.get("ageMs"), 0, 120000))
  set_if_some(out, "queryName", project_code(m.get("queryName")))
  set_if_some(out, "queryAgeMs", project_int_range(m.get("queryAgeMs"), 0, 120000))
  set_if_some(out, "stateAgeMs", project_int_range(m.get("stateAgeMs"), 0, 120000))
  finalize_record(out)
}

///|
fn project_lock_wait(j : Json?) -> Json? {
  let m = match j {
    Some(x) =>
      match as_plain_obj(x) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  set_if_some(out, "status", project_code(m.get("status")))
  set_if_some(out, "waiter", project_backend(m.get("waiter")))
  set_if_some(out, "blockers", project_list(m.get("blockers"), 4, true, project_backend))
  finalize_record(out)
}

///|
fn project_socket_failure(j : Json?) -> Json? {
  let m = match j {
    Some(x) =>
      match as_plain_obj(x) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  set_if_some(out, "cell", project_code(m.get("cell")))
  set_if_some(out, "durationMs", project_int_range(m.get("durationMs"), 0, 120000))
  set_if_some(out, "remote", project_remote_flag(m.get("remote")))
  set_if_some(out, "reason", project_code(m.get("reason")))
  finalize_record(out)
}

///|
fn project_database_failure_item(j : Json?) -> Json? {
  let m = match j {
    Some(x) =>
      match as_plain_obj(x) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  set_if_some(out, "operation", project_identifier(m.get("operation")))
  set_if_some(out, "shardId", project_identifier(m.get("shardId")))
  set_if_some(out, "statement", project_code(m.get("statement")))
  set_if_some(out, "phase", project_code(m.get("phase")))
  set_if_some(out, "queryName", project_identifier(m.get("queryName")))
  set_if_some(out, "code", project_identifier(m.get("code")))
  set_if_some(out, "durationMs", project_int_range(m.get("durationMs"), 0, 120000))
  set_if_some(out, "retryAfterMs", project_int_range(m.get("retryAfterMs"), 0, 120000))
  set_if_some(out, "driverReason", project_code(m.get("driverReason")))
  set_if_some(out, "lockWait", project_lock_wait(m.get("lockWait")))
  set_if_some(out, "queryWait", project_lock_wait(m.get("queryWait")))
  match m.get("session") {
    Some(sj) =>
      match as_plain_obj(sj) {
        Some(sm) => {
          let sout : Map[String, Json] = Map([])
          for sk in [
            "wallMs",
            "queueMs",
            "checkoutMs",
            "beginMs",
            "sqlMs",
            "sqlMaxMs",
            "commitMs",
            "roundTrips",
            "queries",
          ] {
            set_if_some(sout, sk, project_int_range(sm.get(sk), 0, 120000))
          }
          set_if_some(out, "session", finalize_record(sout))
        }
        None => ()
      }
    None => ()
  }
  finalize_record(out)
}

///|
fn project_server_extra_value(key : String, parsed : Json) -> Json? {
  match key {
    "database_failure_attempts" =>
      project_list(Some(parsed), 4, false, project_database_failure_item)
    "database_failure_1"
    | "database_failure_2"
    | "database_failure_3"
    | "database_failure_4" => project_database_failure_item(Some(parsed))
    "database_lock_wait_1"
    | "database_lock_wait_2"
    | "database_lock_wait_3"
    | "database_lock_wait_4"
    | "database_read_wait_1"
    | "database_read_wait_2"
    | "database_read_wait_3"
    | "database_read_wait_4" => project_lock_wait(Some(parsed))
    "message_search_failure" => {
      let m = match as_plain_obj(parsed) {
        Some(obj) => obj
        None => return None
      }
      let out : Map[String, Json] = Map([])
      set_if_some(out, "channelFiltered", project_bool(m.get("channelFiltered")))
      set_if_some(out, "authorFilter", project_code(m.get("authorFilter")))
      set_if_some(out, "resumed", project_bool(m.get("resumed")))
      set_if_some(out, "cursorPresent", project_bool(m.get("cursorPresent")))
      set_if_some(out, "scanned", project_int_range(m.get("scanned"), 0, 20000))
      set_if_some(out, "requested", project_int_range(m.get("requested"), 0, 1000))
      finalize_record(out)
    }
    "cli_release_notice_failure" =>
      project_list(Some(parsed), 32, false, fn(item) {
        let m = match item {
          Some(x) =>
            match as_plain_obj(x) {
              Some(obj) => obj
              None => return None
            }
          None => return None
        }
        let out : Map[String, Json] = Map([])
        set_if_some(out, "channel", project_code(m.get("channel")))
        set_if_some(out, "phase", project_code(m.get("phase")))
        set_if_some(out, "attempt", project_int_range(m.get("attempt"), 1, 2))
        set_if_some(out, "durationMs", project_int_range(m.get("durationMs"), 0, 120000))
        set_if_some(
          out,
          "responseStatus",
          project_int_range(m.get("responseStatus"), 0, 599),
        )
        finalize_record(out)
      })
    "apple_commerce_watch_failure" =>
      project_list(Some(parsed), 8, false, fn(item) {
        let m = match item {
          Some(x) =>
            match as_plain_obj(x) {
              Some(obj) => obj
              None => return None
            }
          None => return None
        }
        let out : Map[String, Json] = Map([])
        set_if_some(out, "phase", project_code(m.get("phase")))
        set_if_some(out, "status", project_int_range(m.get("status"), 0, 599))
        set_if_some(out, "kind", project_code(m.get("kind")))
        set_if_some(out, "code", project_identifier(m.get("code")))
        set_if_some(out, "retryRecorded", project_bool(m.get("retryRecorded")))
        finalize_record(out)
      })
    "harness_release_watch_failure" => {
      let m = match as_plain_obj(parsed) {
        Some(obj) => obj
        None => return None
      }
      let out : Map[String, Json] = Map([])
      set_if_some(out, "phase", project_code(m.get("phase")))
      set_if_some(out, "durationMs", project_int_range(m.get("durationMs"), 0, 120000))
      set_if_some(
        out,
        "responseStatus",
        project_int_range(m.get("responseStatus"), 0, 599),
      )
      set_if_some(out, "retryable", project_bool(m.get("retryable")))
      set_if_some(out, "overloaded", project_bool(m.get("overloaded")))
      finalize_record(out)
    }
    "scheduled_minute_failure" => {
      let m = match as_plain_obj(parsed) {
        Some(obj) => obj
        None => return None
      }
      let out : Map[String, Json] = Map([])
      set_if_some(out, "phase", project_code(m.get("phase")))
      set_if_some(out, "durationMs", project_int_range(m.get("durationMs"), 0, 120000))
      set_if_some(
        out,
        "responseStatus",
        project_int_range(m.get("responseStatus"), 0, 599),
      )
      set_if_some(out, "retryable", project_bool(m.get("retryable")))
      set_if_some(out, "overloaded", project_bool(m.get("overloaded")))
      set_if_some(out, "remote", project_remote_flag(m.get("remote")))
      finalize_record(out)
    }
    "durable_object_failure" => {
      let m = match as_plain_obj(parsed) {
        Some(obj) => obj
        None => return None
      }
      let out : Map[String, Json] = Map([])
      set_if_some(out, "operation", project_operation_target(m.get("operation")))
      set_if_some(out, "retryable", project_bool(m.get("retryable")))
      set_if_some(out, "overloaded", project_bool(m.get("overloaded")))
      set_if_some(out, "socket", project_socket_failure(m.get("socket")))
      finalize_record(out)
    }
    "platform_failure" => {
      let m = match as_plain_obj(parsed) {
        Some(obj) => obj
        None => return None
      }
      let out : Map[String, Json] = Map([])
      set_if_some(out, "operation", project_operation_target(m.get("operation")))
      set_if_some(out, "retryable", project_bool(m.get("retryable")))
      set_if_some(out, "overloaded", project_bool(m.get("overloaded")))
      set_if_some(out, "remote", project_remote_flag(m.get("remote")))
      set_if_some(out, "socket", project_socket_failure(m.get("socket")))
      finalize_record(out)
    }
    "connector_oauth_failure" => {
      let m = match as_plain_obj(parsed) {
        Some(obj) => obj
        None => return None
      }
      let out : Map[String, Json] = Map([])
      set_if_some(out, "provider", project_code(m.get("provider")))
      set_if_some(out, "phase", project_enum(m.get("phase"), ["initial", "refresh"]))
      set_if_some(out, "reasons", project_list(m.get("reasons"), 7, false, project_code))
      set_if_some(
        out,
        "tokenType",
        project_enum(m.get("tokenType"), ["bearer", "other", "missing"]),
      )
      set_if_some(
        out,
        "expiresIn",
        project_enum(
          m.get("expiresIn"),
          ["valid", "non_positive", "too_long", "invalid"],
        ),
      )
      set_if_some(
        out,
        "refreshToken",
        project_enum(m.get("refreshToken"), ["present", "missing"]),
      )
      set_if_some(out, "grantedScopes", project_int_range(m.get("grantedScopes"), 0, 50))
      set_if_some(
        out,
        "missingRequired",
        project_int_range(m.get("missingRequired"), 0, 50),
      )
      set_if_some(
        out,
        "unexpectedCount",
        project_int_range(m.get("unexpectedCount"), 0, 50),
      )
      set_if_some(
        out,
        "unexpectedScopes",
        project_list(m.get("unexpectedScopes"), 4, false, fn(item) {
          match item {
            Some(String(s)) =>
              if is_unexpected_scope_str(s) { Some(Json::string(s)) } else { None }
            _ => None
          }
        }),
      )
      finalize_record(out)
    }
    _ => None
  }
}

///|
fn is_server_extra_key(key : String) -> Bool {
  match key {
    "database_failure_attempts"
    | "database_failure_1"
    | "database_failure_2"
    | "database_failure_3"
    | "database_failure_4"
    | "database_lock_wait_1"
    | "database_lock_wait_2"
    | "database_lock_wait_3"
    | "database_lock_wait_4"
    | "database_read_wait_1"
    | "database_read_wait_2"
    | "database_read_wait_3"
    | "database_read_wait_4"
    | "message_search_failure"
    | "cli_release_notice_failure"
    | "apple_commerce_watch_failure"
    | "harness_release_watch_failure"
    | "scheduled_minute_failure"
    | "durable_object_failure"
    | "platform_failure"
    | "connector_oauth_failure"
    | "postgres_conflict_locks" => true
    _ => false
  }
}

///|
fn is_extra_key_name(key : String) -> Bool {
  let len = key.length()
  if len == 0 || len > 40 {
    return false
  }
  if !is_ascii_alpha(key.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_word(key.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn scrub_quoted_values(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    let c = text.code_unit_at(i).to_int()
    if c == 0x22 || c == 0x27 || c == 0x60 {
      let mut j = i + 1
      let limit = if i + 1 + 500 < len { i + 1 + 500 } else { len }
      let mut found = -1
      while j <= limit && j < len {
        let cj = text.code_unit_at(j).to_int()
        if cj == c {
          found = j
          break
        }
        if cj == 0x0A || j == limit {
          break
        }
        j = j + 1
      }
      if found >= 0 {
        buf.write_char(Int::unsafe_to_char(c))
        buf.write_char('…')
        buf.write_char(Int::unsafe_to_char(c))
        i = found + 1
        continue
      }
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn scrub_pg_key_details(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    if text.code_unit_at(i) == '(' {
      let mut j = i + 1
      let lim1 = if i + 1 + 200 < len { i + 1 + 200 } else { len }
      while j < lim1 && text.code_unit_at(j) != '(' && text.code_unit_at(j) != ')' {
        j = j + 1
      }
      if starts_with_at(text, j, ")=(") {
        let mut k = j + 3
        let lim2 = if k + 500 < len { k + 500 } else { len }
        while k < lim2 && text.code_unit_at(k) != '(' && text.code_unit_at(k) != ')' {
          k = k + 1
        }
        if k < len && text.code_unit_at(k) == ')' {
          buf.write_string("(…)=(…)")
          i = k + 1
          continue
        }
      }
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn is_email_local_char(c : Int) -> Bool {
  is_ascii_word(c) || c == 0x2E || c == 0x2B || c == 0x2D
}

///|
fn is_email_domain_char(c : Int) -> Bool {
  is_ascii_word(c) || c == 0x2D
}

///|
fn scrub_emails(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    if is_email_local_char(text.code_unit_at(i).to_int()) {
      let mut j = i
      while j < len && is_email_local_char(text.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if j < len && text.code_unit_at(j) == '@' {
        let mut k = j + 1
        let d_start = k
        while k < len && is_email_domain_char(text.code_unit_at(k).to_int()) {
          k = k + 1
        }
        if k > d_start {
          let mut dot_segs = 0
          let mut end_pos = k
          while end_pos < len && text.code_unit_at(end_pos) == '.' {
            let mut m = end_pos + 1
            while m < len && is_email_domain_char(text.code_unit_at(m).to_int()) {
              m = m + 1
            }
            if m > end_pos + 1 {
              dot_segs = dot_segs + 1
              end_pos = m
            } else {
              break
            }
          }
          if dot_segs > 0 {
            buf.write_string("<email>")
            i = end_pos
            continue
          }
        }
      }
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn scrub_url_queries(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    let c = text.code_unit_at(i).to_int()
    let word_boundary = i == 0 || !is_ascii_word(text.code_unit_at(i - 1).to_int())
    if word_boundary && is_ascii_alpha(c) {
      let mut j = i + 1
      while j < len && is_scheme_tail(text.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if starts_with_at(text, j, "://") {
        let mut k = j + 3
        while k < len {
          let ck = text.code_unit_at(k).to_int()
          if is_js_ws(ck) || ck == 0x3F || ck == 0x23 {
            break
          }
          k = k + 1
        }
        if k > j + 3 && k < len {
          let ck = text.code_unit_at(k).to_int()
          if ck == 0x3F || ck == 0x23 {
            let mut m = k + 1
            while m < len && !is_js_ws(text.code_unit_at(m).to_int()) {
              m = m + 1
            }
            buf.write_string(slice_str(text, i, k))
            buf.write_string("?…")
            i = m
            continue
          }
        }
      }
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn scrub_home_paths(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    let mut prefix_len = 0
    if starts_with_at(text, i, "/Users/") {
      prefix_len = 7
    } else if starts_with_at(text, i, "/home/") {
      prefix_len = 6
    } else if i + 9 <= len &&
      is_ascii_alpha(text.code_unit_at(i).to_int()) &&
      starts_with_at(text, i + 1, ":\\Users\\") {
      prefix_len = 9
    }
    if prefix_len > 0 {
      let seg_start = i + prefix_len
      let mut seg_end = seg_start
      while seg_end < len {
        let ch = text.code_unit_at(seg_end).to_int()
        if ch == 0x2F || ch == 0x5C || is_js_ws(ch) {
          break
        }
        seg_end = seg_end + 1
      }
      if seg_end > seg_start {
        buf.write_string(slice_str(text, i, seg_start))
        buf.write_char('…')
        i = seg_end
        continue
      }
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn match_secret_keyword_len(text : String, pos : Int) -> Int {
  for kw in ["password", "bearer", "secret", "token", "key"] {
    if starts_with_ci_at(text, pos, kw) {
      return kw.length()
    }
  }
  0
}

///|
fn is_secret_val_char(c : Int) -> Bool {
  !is_js_ws(c) && c != 0x22 && c != 0x27 && c != 0x2C && c != 0x3B
}

///|
fn scrub_secret_assignments(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    let word_boundary = i == 0 || !is_ascii_word(text.code_unit_at(i - 1).to_int())
    if word_boundary {
      let kw_len = match_secret_keyword_len(text, i)
      if kw_len > 0 {
        let sep_start = i + kw_len
        // Try branch 1: ["']?\s*[:=]\s*["']?
        let mut p = sep_start
        if p < len && (text.code_unit_at(p) == '"' || text.code_unit_at(p) == '\'') {
          p = p + 1
        }
        while p < len && is_js_ws(text.code_unit_at(p).to_int()) {
          p = p + 1
        }
        let mut sep_end = -1
        if p < len && (text.code_unit_at(p) == ':' || text.code_unit_at(p) == '=') {
          p = p + 1
          while p < len && is_js_ws(text.code_unit_at(p).to_int()) {
            p = p + 1
          }
          if p < len && (text.code_unit_at(p) == '"' || text.code_unit_at(p) == '\'') {
            p = p + 1
          }
          sep_end = p
        } else {
          // Try branch 2: \s+
          let mut q = sep_start
          while q < len && is_js_ws(text.code_unit_at(q).to_int()) {
            q = q + 1
          }
          if q > sep_start {
            sep_end = q
          }
        }
        if sep_end >= 0 {
          let mut val_end = sep_end
          while val_end < len && is_secret_val_char(text.code_unit_at(val_end).to_int()) {
            val_end = val_end + 1
          }
          if val_end > sep_end {
            buf.write_string(slice_str(text, i, sep_end))
            buf.write_char('…')
            i = val_end
            continue
          }
        }
      }
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn is_token_body_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F || c == 0x2D || c == 0x2B || c == 0x2F
}

///|
fn scrub_long_mixed_tokens(text : String) -> String {
  let buf = StringBuilder()
  let len = text.length()
  let mut i = 0
  while i < len {
    if is_token_body_char(text.code_unit_at(i).to_int()) {
      let mut j = i
      let mut has_digit = false
      let mut has_alpha = false
      while j < len && is_token_body_char(text.code_unit_at(j).to_int()) {
        let ch = text.code_unit_at(j).to_int()
        if is_ascii_digit(ch) {
          has_digit = true
        } else if is_ascii_alpha(ch) {
          has_alpha = true
        }
        j = j + 1
      }
      if j - i >= 32 && has_digit && has_alpha {
        let mut eq = 0
        while j < len && eq < 2 && text.code_unit_at(j) == '=' {
          j = j + 1
          eq = eq + 1
        }
        buf.write_char('…')
        i = j
        continue
      }
      buf.write_string(slice_str(text, i, j))
      i = j
      continue
    }
    buf.write_string(slice_str(text, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
#export_name("scrubDiagnosticText")
pub fn scrub_diagnostic_text(text : String) -> String {
  let s1 = scrub_quoted_values(text)
  let s2 = scrub_pg_key_details(s1)
  let s3 = scrub_emails(s2)
  let s4 = scrub_url_queries(s3)
  let s5 = scrub_home_paths(s4)
  let s6 = scrub_secret_assignments(s5)
  let s7 = scrub_long_mixed_tokens(s6)
  slice_str(s7, 0, 400)
}

///|
fn strip_sentinels_json(j : Json) -> Json? {
  if is_any_sentinel(j) {
    return None
  }
  match j {
    Object(m) => {
      let out : Map[String, Json] = Map([])
      for k, v in m {
        match strip_sentinels_json(v) {
          Some(cv) => out[k] = cv
          None => ()
        }
      }
      Some(Json::object(out))
    }
    Array(items) => {
      let out : Array[Json] = []
      for item in items {
        match strip_sentinels_json(item) {
          Some(cv) => out.push(cv)
          None => out.push(Json::null())
        }
      }
      Some(Json::array(out))
    }
    _ => Some(j)
  }
}

///|
fn rebuild_frame(j : Json) -> Json {
  let out : Map[String, Json] = Map([])
  match as_plain_obj(j) {
    Some(m) => {
      match location_of_json(m.get("filename")) {
        Some(v) => out["filename"] = Json::string(v)
        None => ()
      }
      match location_of_json(m.get("abs_path")) {
        Some(v) => out["abs_path"] = Json::string(v)
        None => ()
      }
      match frame_function_of_json(m.get("function")) {
        Some(v) => out["function"] = Json::string(v)
        None => ()
      }
      match m.get("lineno") {
        Some(Number(d, ..)) =>
          if is_safe_int_double(d) {
            out["lineno"] = Json::number(d)
          }
        _ => ()
      }
      match m.get("colno") {
        Some(Number(d, ..)) =>
          if is_safe_int_double(d) {
            out["colno"] = Json::number(d)
          }
        _ => ()
      }
      match project_bool(m.get("in_app")) {
        Some(v) => out["in_app"] = v
        None => ()
      }
    }
    None => ()
  }
  Json::object(out)
}

///|
fn rebuild_exception(j : Json, value_opt : String?) -> Json {
  let out : Map[String, Json] = Map([])
  let m = match as_plain_obj(j) {
    Some(obj) => obj
    None => {
      out["type"] = Json::string("Error")
      match value_opt {
        Some(v) => out["value"] = Json::string(v)
        None => ()
      }
      return Json::object(out)
    }
  }
  let typ = match get_opt_str(m, "type") {
    Some(t) => if is_error_class_str(t) { t } else { "Error" }
    None => "Error"
  }
  out["type"] = Json::string(typ)
  match value_opt {
    Some(v) => out["value"] = Json::string(v)
    None => ()
  }
  match m.get("mechanism") {
    Some(mj) =>
      match as_plain_obj(mj) {
        Some(mm) => {
          let mout : Map[String, Json] = Map([])
          mout["type"] = Json::string(
            match label_of_json(mm.get("type")) {
              Some(v) => v
              None => "generic"
            },
          )
          set_if_some(mout, "handled", project_bool(mm.get("handled")))
          set_if_some(mout, "synthetic", project_bool(mm.get("synthetic")))
          match mm.get("data") {
            Some(dj) =>
              match as_plain_obj(dj) {
                Some(dm) =>
                  match get_opt_str(dm, "stack_origin") {
                    Some("capture_boundary") => {
                      let dout : Map[String, Json] = Map([])
                      dout["stack_origin"] = Json::string("capture_boundary")
                      mout["data"] = Json::object(dout)
                    }
                    _ => ()
                  }
                None => ()
              }
            None => ()
          }
          out["mechanism"] = Json::object(mout)
        }
        None => ()
      }
    None => ()
  }
  match m.get("stacktrace") {
    Some(sj) =>
      match as_plain_obj(sj) {
        Some(sm) =>
          match sm.get("frames") {
            Some(Array(frames)) => {
              let fout : Array[Json] = []
              for f in frames {
                fout.push(rebuild_frame(f))
              }
              let st : Map[String, Json] = Map([])
              st["frames"] = Json::array(fout)
              out["stacktrace"] = Json::object(st)
            }
            _ => ()
          }
        None => ()
      }
    None => ()
  }
  Json::object(out)
}

///|
fn rebuild_extra(extra_opt : Json?, structured : Bool) -> Json? {
  let m = match extra_opt {
    Some(ej) =>
      match as_plain_obj(ej) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let kept : Map[String, Json] = Map([])
  for key, value in m {
    if !is_extra_key_name(key) {
      continue
    }
    if structured && is_server_extra_key(key) {
      if key == "postgres_conflict_locks" {
        match value {
          String(s) =>
            if is_postgres_conflict_locks_str(s) {
              kept[key] = Json::string(s)
            }
          _ => ()
        }
      } else {
        match value {
          String(s) =>
            if s.length() <= 16384 {
              match parse_json_opt(s) {
                Some(parsed) =>
                  match project_server_extra_value(key, parsed) {
                    Some(proj) => kept[key] = Json::string(proj.stringify())
                    None => ()
                  }
                None => ()
              }
            }
          _ => ()
        }
      }
    } else {
      match value {
        True | False | Number(_, ..) => kept[key] = value
        String(s) =>
          if is_diag_id(s) {
            kept[key] = Json::string(s)
          } else if key == "script" {
            match location_of_json(Some(value)) {
              Some(loc) => kept[key] = Json::string(loc)
              None => ()
            }
          }
        _ => ()
      }
    }
  }
  finalize_record(kept)
}

///|
fn rebuild_contexts(ctx_opt : Json?) -> Json? {
  let m = match ctx_opt {
    Some(cj) =>
      match as_plain_obj(cj) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let kept : Map[String, Json] = Map([])
  for name in ["os", "browser", "runtime", "device"] {
    match m.get(name) {
      Some(nj) =>
        match as_plain_obj(nj) {
          Some(nm) => {
            let facts : Map[String, Json] = Map([])
            for fk in ["name", "version", "family", "model"] {
              match get_opt_str(nm, fk) {
                Some(s) =>
                  if is_environment_fact_str(s) {
                    facts[fk] = Json::string(s)
                  }
                None => ()
              }
            }
            if facts.length() > 0 {
              kept[name] = Json::object(facts)
            }
          }
          None => ()
        }
      None => ()
    }
  }
  finalize_record(kept)
}

///|
fn rebuild_error_report(
  m : Map[String, Json],
  is_server : Bool,
  client_code : String?,
) -> Json {
  let out : Map[String, Json] = Map([])
  for passthrough in [
    "event_id",
    "timestamp",
    "platform",
    "level",
    "release",
    "dist",
    "environment",
    "sdk",
    "debug_meta",
  ] {
    match m.get(passthrough) {
      Some(v) =>
        match strip_sentinels_json(v) {
          Some(cv) => out[passthrough] = cv
          None => ()
        }
      None => ()
    }
  }
  match label_of_json(m.get("logger")) {
    Some(v) => out["logger"] = Json::string(v)
    None => ()
  }
  match m.get("fingerprint") {
    Some(Array(parts)) => {
      let mut all_ok = true
      let fout : Array[Json] = []
      for p in parts {
        match p {
          String(s) =>
            if is_label_str(s) || s == "{{ default }}" {
              fout.push(Json::string(s))
            } else {
              all_ok = false
              break
            }
          _ => {
            all_ok = false
            break
          }
        }
      }
      if all_ok {
        out["fingerprint"] = Json::array(fout)
      }
    }
    _ => ()
  }
  if is_server {
    match get_opt_str(m, "message") {
      Some(msg) => out["message"] = Json::string(scrub_diagnostic_text(msg))
      None => ()
    }
  }
  match m.get("exception") {
    Some(ej) =>
      match as_plain_obj(ej) {
        Some(em) =>
          match em.get("values") {
            Some(Array(vals)) =>
              if vals.length() > 0 {
                let vout : Array[Json] = []
                let last_idx = vals.length() - 1
                for i = 0; i < vals.length(); i = i + 1 {
                  let val_text : String? = if is_server {
                    match as_plain_obj(vals[i]) {
                      Some(vm) =>
                        match get_opt_str(vm, "value") {
                          Some(s) => Some(scrub_diagnostic_text(s))
                          None => None
                        }
                      None => None
                    }
                  } else if i == last_idx {
                    client_code
                  } else {
                    None
                  }
                  vout.push(rebuild_exception(vals[i], val_text))
                }
                let eobj : Map[String, Json] = Map([])
                eobj["values"] = Json::array(vout)
                out["exception"] = Json::object(eobj)
              }
            _ => ()
          }
        None => ()
      }
    None => ()
  }
  match m.get("tags") {
    Some(tj) =>
      match as_plain_obj(tj) {
        Some(tm) => {
          let tags : Map[String, Json] = Map([])
          for tk in ["component", "operation"] {
            match label_of_json(tm.get(tk)) {
              Some(v) => tags[tk] = Json::string(v)
              None => ()
            }
          }
          if tags.length() > 0 {
            out["tags"] = Json::object(tags)
          }
        }
        None => ()
      }
    None => ()
  }
  set_if_some(out, "extra", rebuild_extra(m.get("extra"), is_server))
  set_if_some(out, "contexts", rebuild_contexts(m.get("contexts")))
  match m.get("request") {
    Some(rj) =>
      match as_plain_obj(rj) {
        Some(rm) =>
          match rm.get("headers") {
            Some(hj) =>
              match as_plain_obj(hj) {
                Some(hm) => {
                  let ua = match get_opt_str(hm, "User-Agent") {
                    Some(v) => Some(v)
                    None => get_opt_str(hm, "user-agent")
                  }
                  match ua {
                    Some(u) =>
                      if is_environment_fact_str(u) {
                        let hout : Map[String, Json] = Map([])
                        hout["User-Agent"] = Json::string(u)
                        let rout : Map[String, Json] = Map([])
                        rout["headers"] = Json::object(hout)
                        out["request"] = Json::object(rout)
                      }
                    None => ()
                  }
                }
                None => ()
              }
            None => ()
          }
        None => ()
      }
    None => ()
  }
  Json::object(out)
}

///|
#export_name("clientErrorReportJson")
pub fn client_error_report_json(
  event_json : String,
  original_code : String?,
) -> String? {
  let m = match unwrap_sentinel_root(event_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return None
      }
    None => return None
  }
  let has_exc = match m.get("exception") {
    Some(ej) =>
      match as_plain_obj(ej) {
        Some(em) =>
          match em.get("values") {
            Some(Array(vals)) => vals.length() > 0
            _ => false
          }
        None => false
      }
    None => false
  }
  if !has_exc {
    return None
  }
  let valid_code = match original_code {
    Some(c) => if is_diag_code(c) { Some(c) } else { None }
    None => None
  }
  Some(rebuild_error_report(m, false, valid_code).stringify())
}

///|
#export_name("serverErrorReportJson")
pub fn server_error_report_json(event_json : String) -> String {
  let m = match unwrap_sentinel_root(event_json) {
    Some(j) =>
      match as_plain_obj(j) {
        Some(obj) => obj
        None => return "{}"
      }
    None => return "{}"
  }
  rebuild_error_report(m, true, None).stringify()
}
