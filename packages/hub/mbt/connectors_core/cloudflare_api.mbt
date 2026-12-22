///|
/// Pure Cloudflare account API logic: D1 read-only SQL lexical guard, all 23
/// action parsers, API error/target/grant classification, DNS & zone setting
/// change planners, aligned table & bounded JSON formatting, and list/result
/// formatters for `packages/hub/src/connectors/cloudflare-api.ts`.

///|
const CF_MAX_SECRET_BYTES : Int = 4096

///|
const CF_MAX_EMAIL : Int = 254

///|
const CF_DNS_CONTENT : Int = 2048

///|
const CF_MAX_WINDOW_MINUTES : Int = 10080

///|
const CF_LOG_GROUPS : Int = 10

///|
const CF_MAX_SQL : Int = 4000

///|
const CF_QUERY_ROWS : Int = 50

///|
const CF_QUERY_CELL : Int = 120

///|
const CF_QUERY_OUTPUT : Int = 6000

///|
const CF_QUERY_JSON_STRING : Int = 2000

///|
fn is_cf_account_id(s : String) -> Bool {
  is_hex_exact(s, 32, true)
}

///|
fn is_cf_script(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 63 {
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
fn is_cf_secret_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  let first = cu_at(s, 0)
  if !(is_ascii_alpha(first) || first == 0x5F) {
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
fn is_cf_database_name(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 64 || !is_ascii_alnum(cu_at(s, 0)) {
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
fn is_cf_dns_type(s : String) -> Bool {
  s == "A" ||
  s == "AAAA" ||
  s == "CNAME" ||
  s == "TXT" ||
  s == "MX" ||
  s == "NS" ||
  s == "CAA"
}

///|
fn is_cf_proxiable(s : String) -> Bool {
  s == "A" || s == "AAAA" || s == "CNAME"
}

///|
fn is_cf_dns_seg(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 63 {
    return false
  }
  let ok_edge = fn(c : Int) -> Bool {
    (c >= 0x61 && c <= 0x7A) || is_ascii_digit(c) || c == 0x5F
  }
  if !ok_edge(cu_at(s, 0)) || !ok_edge(cu_at(s, len - 1)) {
    return false
  }
  for i = 1; i < len - 1; i = i + 1 {
    let c = cu_at(s, i)
    if !(ok_edge(c) || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_cf_dns_label(s : String) -> Bool {
  if s == "@" || s == "*" {
    return true
  }
  let parts = split_char(s, 0x2E)
  for p in parts {
    if !is_cf_dns_seg(p) {
      return false
    }
  }
  true
}

///|
fn cf_record_name(zone : String, name : String) -> String {
  if name == "@" || name == zone {
    zone
  } else if name.has_suffix("." + zone) {
    name
  } else {
    name + "." + zone
  }
}

///|
fn cf_split_account_pair(value : String) -> (String, String) {
  let slash = str_index_of(value, "/", 0)
  if slash < 0 {
    return ("", value)
  }
  let account = to_ascii_lower(sub_str(value, 0, slash))
  if is_cf_account_id(account) {
    (account, sub_str(value, slash + 1, value.length()))
  } else {
    ("", value)
  }
}

///|
pub fn cf_split_account(value : String) -> String {
  let (acc, rest) = cf_split_account_pair(value)
  let out : Map[String, Json] = Map([("rest", Json::string(rest))])
  if acc.length() > 0 {
    out.set("account", Json::string(acc))
  }
  Json::object(out).stringify()
}

///|
fn sql_code(sql : String) -> String? {
  let sb = StringBuilder()
  let len = sql.length()
  let mut at = 0
  while at < len {
    if str_starts_with_at(sql, "--", at) {
      let end = str_index_of(sql, "\n", at + 2)
      at = if end < 0 { len } else { end + 1 }
      sb.write_char(' ')
    } else if str_starts_with_at(sql, "/*", at) {
      let end = str_index_of(sql, "*/", at + 2)
      if end < 0 {
        return None
      }
      at = end + 2
      sb.write_char(' ')
    } else {
      let c = cu_at(sql, at)
      if c == 0x27 || c == 0x22 || c == 0x60 || c == 0x5B {
        let close_c = if c == 0x5B { 0x5D } else { c }
        let close_s = Int::unsafe_to_char(close_c).to_string()
        at = at + 1
        while true {
          let end = str_index_of(sql, close_s, at)
          if end < 0 {
            return None
          }
          at = end + 1
          if close_c != 0x5D && at < len && cu_at(sql, at) == close_c {
            at = at + 1
            continue
          }
          break
        }
        sb.write_string(" _ ")
      } else {
        sb.write_string(sub_str(sql, at, at + 1))
        at = at + 1
      }
    }
  }
  Some(sb.to_string())
}

///|
fn has_sql_write_keyword(bare_upper : String) -> Bool {
  for kw in [
    "INSERT", "UPDATE", "DELETE", "UPSERT", "CREATE", "DROP", "ALTER", "ATTACH",
    "DETACH", "PRAGMA", "VACUUM", "REINDEX", "ANALYZE", "BEGIN", "COMMIT",
    "ROLLBACK", "SAVEPOINT", "RELEASE", "TRUNCATE",
  ] {
    if find_word(bare_upper, kw, 0) >= 0 {
      return true
    }
  }
  // Also check REPLACE\s+INTO
  let mut pos = 0
  while true {
    let idx = find_word(bare_upper, "REPLACE", pos)
    if idx < 0 {
      break
    }
    let mut cur = idx + 7
    let mut saw_ws = false
    while cur < bare_upper.length() && is_ws(cu_at(bare_upper, cur)) {
      saw_ws = true
      cur = cur + 1
    }
    if saw_ws &&
      str_starts_with_at(bare_upper, "INTO", cur) &&
      (cur + 4 == bare_upper.length() || !is_word_char(cu_at(bare_upper, cur + 4))) {
      return true
    }
    pos = idx + 7
  }
  false
}

///|
pub fn cf_read_only_sql(sql : String) -> String {
  let statement = trim_str(sql)
  if statement.length() == 0 {
    return "write a SELECT after the database"
  }
  if statement.length() > CF_MAX_SQL {
    return "the query is at most " + CF_MAX_SQL.to_string() + " characters"
  }
  let code = match sql_code(statement) {
    Some(c) => c
    None => return "the query has an unterminated quote or comment"
  }
  let trimmed = trim_str(code)
  let mut end = trimmed.length()
  if end > 0 && cu_at(trimmed, end - 1) == 0x3B {
    end = end - 1
    while end > 0 && is_ws(cu_at(trimmed, end - 1)) {
      end = end - 1
    }
  }
  let bare = sub_str(trimmed, 0, end)
  if str_contains(bare, ";") {
    return "run one statement at a time"
  }
  let upper = to_ascii_upper(bare)
  let starts_read = fn(kw : String) -> Bool {
    str_starts_with_at(upper, kw, 0) &&
    (upper.length() == kw.length() || !is_word_char(cu_at(upper, kw.length())))
  }
  if !(starts_read("SELECT") ||
    starts_read("WITH") ||
    starts_read("VALUES") ||
    starts_read("EXPLAIN")) {
    return "only SELECT, WITH, VALUES or EXPLAIN queries run here"
  }
  if has_sql_write_keyword(upper) {
    return "the query may only read; it names a statement that changes the database"
  }
  ""
}

///|
pub fn cf_check_api_payload(payload_json : String) -> PlanResult {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  if j_bool_opt(payload, "success") == Some(true) {
    return plan_ok("{}")
  }
  let reasons : Array[String] = []
  let mut denied = false
  for err in j_arr(payload, "errors") {
    match err {
      Object(eo) => {
        let msg = j_text(eo, "message")
        if msg.length() > 0 {
          reasons.push(msg)
        }
        let code = match eo.get("code") {
          Some(Number(n, ..)) => n.to_int()
          Some(String(s)) => parse_uint_str(s).unwrap_or(0)
          _ => 0
        }
        if code == 10000 || code == 9109 {
          denied = true
        }
      }
      _ => ()
    }
  }
  let joined = join_strings(reasons, "; ")
  let clipped = if joined.length() > 300 { sub_str(joined, 0, 300) } else { joined }
  plan_err(
    if denied { 403 } else { 502 },
    "Cloudflare refused the request" +
    (if clipped.length() > 0 { ": " + clipped } else { "" }),
    code="provider_status",
  )
}

///|
pub fn cf_select_target(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let targets = j_arr(m, "targets")
  let refused = j_str(m, "refused")
  let named = j_str(m, "named")
  let default_acc = trim_str(j_str(m, "defaultAccountId"))
  let wanted = to_ascii_lower(if named.length() > 0 { named } else { default_acc })
  let hint = if refused.length() > 0 {
    "; a connected login was refused (" +
    refused +
    "), reconnect it in Apps → Cloudflare"
  } else {
    ""
  }
  if wanted.length() > 0 {
    for i = 0; i < targets.length(); i = i + 1 {
      match targets[i] {
        Object(t) if j_str(t, "account") == wanted =>
          return plan_ok_obj(Map([("index", Json::number(i.to_double()))]))
        _ => ()
      }
    }
    let msg = (if named.length() > 0 {
        "No connected Cloudflare login reaches account " + wanted
      } else {
        "This Cloudflare login cannot reach the configured Account ID"
      }) +
      hint
    return plan_err(403, msg)
  }
  if targets.length() == 0 && refused.length() > 0 {
    return plan_err(
      403,
      "Cloudflare refused every connected login: " + refused,
    )
  }
  if targets.length() != 1 {
    return plan_err(
      400,
      "This Cloudflare connection reaches " +
      targets.length().to_string() +
      " accounts; set Account ID on the connection, or name one as <account id>/… (list them with @cloudflare:list_accounts:*)",
    )
  }
  plan_ok_obj(Map([("index", Json::number(0.0))]))
}

///|
pub fn cf_format_grant_refusal(input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let refusal_msg = j_str(m, "refusalMessage")
  let prefix = if refusal_msg.length() > 0 {
    refusal_msg
  } else {
    "Cloudflare refused the request"
  }
  let grant = j_str(m, "grant")
  let target_name = one_line(j_str(m, "targetName"), 80)
  let account = j_str(m, "account")
  let who = if target_name.length() > 0 { target_name } else { account }
  let labels = json_to_str_array(j_arr(m, "labels"))
  let token_count = j_int_opt(m, "tokenCount").unwrap_or(labels.length())
  let named = join_strings(labels, "; ")
  let reaching = if token_count == 1 {
    "the 1 connected login that reaches it (" + named + ") lacks it"
  } else {
    "none of the " +
    token_count.to_string() +
    " connected logins that reach it (" +
    named +
    ") holds it"
  }
  let zone_note = if grant == "Zone Settings Read and Write access" {
    ". Zone Settings scopes must be enabled for this OAuth client and Hub, or use a scoped API token"
  } else {
    ""
  }
  prefix +
  ". Reconnect Cloudflare in Apps to grant " +
  grant +
  " on " +
  who +
  " (" +
  reaching +
  "): sign in as a Cloudflare user of that account, select it on the consent page with full access, and check the account allows public OAuth apps (Manage Account → Members → Settings)" +
  zone_note
}

///|
fn cf_parse_worker_target(target : String, usage : String) -> PlanResult {
  let (acc, rest) = cf_split_account_pair(trim_str(target))
  let name = to_ascii_lower(rest)
  if !is_cf_script(name) {
    return plan_err(400, "name a Worker: " + usage)
  }
  let out : Map[String, Json] = Map([("script", Json::string(name))])
  if acc.length() > 0 {
    out.set("account", Json::string(acc))
  }
  plan_ok_obj(out)
}

///|
fn cf_parse_named_account(
  target : String,
  text : String,
  usage : String,
) -> PlanResult {
  if trim_str(text).length() > 0 {
    return plan_err(400, usage)
  }
  let v = to_ascii_lower(trim_str(target))
  if v == "*" {
    return plan_ok("{}")
  }
  if is_cf_account_id(v) {
    plan_ok_obj(Map([("account", Json::string(v))]))
  } else {
    plan_err(400, usage)
  }
}

///|
fn cf_parse_named_domain(
  target : String,
  text : String,
  usage : String,
) -> PlanResult {
  if trim_str(text).length() > 0 {
    return plan_err(400, usage)
  }
  let (acc, rest) = cf_split_account_pair(to_ascii_lower(trim_str(target)))
  if !is_valid_domain(rest, 24) {
    return plan_err(400, usage)
  }
  let out : Map[String, Json] = Map([("domain", Json::string(rest))])
  if acc.length() > 0 {
    out.set("account", Json::string(acc))
  }
  plan_ok_obj(out)
}

///|
fn has_any_ws(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    if is_ws(cu_at(s, i)) {
      return true
    }
  }
  false
}

///|
fn cf_parse_dns(
  operation : String,
  target : String,
  text : String,
) -> PlanResult {
  let dom_res = cf_parse_named_domain(target, "", "name an exact Cloudflare zone")
  if !dom_res.ok {
    return dom_res
  }
  let base = parse_json_obj(dom_res.payload_json).unwrap_or(Map([]))
  let domain = j_str(base, "domain")
  let raw = trim_str(text)
  if operation == "list" && raw.length() == 0 {
    return dom_res
  }
  // Parse <type> <name> [tail]
  let len = raw.length()
  let mut p1 = 0
  while p1 < len && is_ascii_alpha(cu_at(raw, p1)) {
    p1 = p1 + 1
  }
  let mut sp1 = p1
  while sp1 < len && is_ws(cu_at(raw, sp1)) {
    sp1 = sp1 + 1
  }
  let mut p2 = sp1
  while p2 < len && !is_ws(cu_at(raw, p2)) {
    p2 = p2 + 1
  }
  if p1 == 0 || sp1 == p1 || p2 == sp1 {
    return plan_err(400, "give a supported record type and name in the zone")
  }
  let typ = to_ascii_upper(sub_str(raw, 0, p1))
  let name = to_ascii_lower(sub_str(raw, sp1, p2))
  if !is_cf_dns_type(typ) ||
    !is_cf_dns_label(name) ||
    cf_record_name(domain, name).length() > 253 {
    return plan_err(400, "give a supported record type and name in the zone")
  }
  base.set("type", Json::string(typ))
  base.set("name", Json::string(name))
  let mut sp2 = p2
  while sp2 < len && is_ws(cu_at(raw, sp2)) {
    sp2 = sp2 + 1
  }
  let mut tail = sub_str(raw, sp2, len)
  if operation == "list" {
    if tail.length() > 0 {
      return plan_err(400, "filter records with <TYPE> <name>")
    }
    return plan_ok_obj(base)
  }
  if operation == "update" || operation == "delete" {
    let mut id_end = 0
    while id_end < tail.length() && !is_ws(cu_at(tail, id_end)) {
      id_end = id_end + 1
    }
    let id = to_ascii_lower(sub_str(tail, 0, id_end))
    if !is_cf_account_id(id) {
      return plan_err(
        400,
        "provide the record ID from list_dns after its type and name",
      )
    }
    base.set("id", Json::string(id))
    tail = trim_str(sub_str(tail, id_end, tail.length()))
    if operation == "delete" {
      if tail.length() > 0 {
        return plan_err(400, "delete only one record by ID")
      }
      return plan_ok_obj(base)
    }
  }
  let patch_opt = if tail.length() <= 3000 {
    if trim_str(tail).length() == 0 {
      Some(Map([]))
    } else {
      parse_json_obj(tail)
    }
  } else {
    None
  }
  let patch = match patch_opt {
    Some(p) if p.length() > 0 &&
      has_only_keys(p, ["content", "ttl", "priority", "proxied"]) => p
    _ =>
      return plan_err(
        400,
        "supply a JSON object with content, ttl, proxied or MX priority",
      )
  }
  if patch.contains("content") || operation == "upsert" {
    match j_str_opt(patch, "content") {
      Some(c) if trim_str(c).length() > 0 &&
        c.length() <= CF_DNS_CONTENT &&
        !has_cr_lf(c) &&
        !str_contains(c, "\u{0000}") &&
        (typ == "TXT" || typ == "CAA" || !has_any_ws(c)) => ()
      _ => return plan_err(400, "provide valid DNS record content")
    }
  }
  if patch.contains("priority") || (typ == "MX" && operation == "upsert") {
    match j_int_opt(patch, "priority") {
      Some(pr) if typ == "MX" && pr >= 0 && pr <= 65535 => ()
      _ =>
        return plan_err(
          400,
          "only MX records take a numeric priority from 0 to 65535, required on upsert",
        )
    }
  }
  let proxied_val = patch.get("proxied")
  match proxied_val {
    None => ()
    Some(True) | Some(False) if is_cf_proxiable(typ) => ()
    _ =>
      return plan_err(
        400,
        "proxied must be a boolean on an A, AAAA or CNAME record",
      )
  }
  let is_proxied_true = proxied_val == Some(Json::boolean(true))
  match patch.get("ttl") {
    None => ()
    Some(Number(n, ..)) if n == 1.0 => ()
    Some(_) =>
      match j_int_opt(patch, "ttl") {
        Some(t) if t >= 60 && t <= 86400 && !is_proxied_true => ()
        _ =>
          return plan_err(
            400,
            "use ttl 1 for automatic TTL or 60–86400 seconds for DNS only",
          )
      }
  }
  if is_proxied_true {
    patch.set("ttl", Json::number(1.0))
  }
  base.set("change", Json::string(Json::object(patch).stringify()))
  plan_ok_obj(base)
}

///|
fn cf_parse_setting(
  target : String,
  text : String,
  write : Bool,
) -> PlanResult {
  let dom_res = cf_parse_named_domain(target, "", "name an exact Cloudflare zone")
  if !dom_res.ok {
    return dom_res
  }
  let base = parse_json_obj(dom_res.payload_json).unwrap_or(Map([]))
  let words = split_ws(text)
  let setting = if words.length() >= 1 { words[0] } else { "" }
  let value = if words.length() >= 2 { words[1] } else { "" }
  let valid_setting = setting == "http3" ||
    setting == "http2" ||
    setting == "websockets"
  let valid_val = if write {
    words.length() == 2 && (value == "on" || value == "off")
  } else {
    words.length() == 1
  }
  if !valid_setting || !valid_val {
    return plan_err(
      400,
      "choose http3, http2 or websockets" +
      (if write { " followed by on or off" } else { "" }),
    )
  }
  base.set("setting", Json::string(setting))
  if value.length() > 0 {
    base.set("value", Json::string(value))
  }
  plan_ok_obj(base)
}

///|
pub fn cf_parse_action(
  action : String,
  target : String,
  text : String,
) -> PlanResult {
  match action {
    "list_accounts" =>
      if trim_str(target) == "*" {
        plan_ok("{}")
      } else {
        plan_err(400, "list them with @cloudflare:list_accounts:*")
      }
    "query_logs" => {
      let wt = cf_parse_worker_target(
        target,
        "@cloudflare:query_logs:[<account id>/]<worker> [minutes] [error|warn|log]",
      )
      if !wt.ok {
        return wt
      }
      let base = parse_json_obj(wt.payload_json).unwrap_or(Map([]))
      let words = split_ws(to_ascii_lower(text))
      let mut minutes = "60"
      let mut level = "error"
      let mut found_min = false
      let mut found_lvl = false
      for w in words {
        if !found_min && is_positive_numeric_id(w, 6) {
          minutes = w
          found_min = true
        }
        if !found_lvl &&
          (w == "error" || w == "warn" || w == "log" || w == "info") {
          level = w
          found_lvl = true
        }
      }
      if parse_uint_str(minutes).unwrap_or(0) > CF_MAX_WINDOW_MINUTES {
        return plan_err(
          400,
          "the window is at most " +
          CF_MAX_WINDOW_MINUTES.to_string() +
          " minutes",
        )
      }
      base.set("minutes", Json::string(minutes))
      base.set("level", Json::string(level))
      plan_ok_obj(base)
    }
    "list_deployments" =>
      cf_parse_worker_target(
        target,
        "@cloudflare:list_deployments:[<account id>/]<worker>",
      )
    "rollback" => {
      let wt = cf_parse_worker_target(
        target,
        "@cloudflare:rollback:[<account id>/]<worker> [version id] [reason]",
      )
      if !wt.ok {
        return wt
      }
      let base = parse_json_obj(wt.payload_json).unwrap_or(Map([]))
      let trimmed = trim_str(text)
      let words = split_ws(trimmed)
      let first = if words.length() > 0 { to_ascii_lower(words[0]) } else { "" }
      let version = if is_uuid_format(first, true) { first } else { "" }
      let reason_raw = if version.length() > 0 {
        let rest : Array[String] = []
        for i = 1; i < words.length(); i = i + 1 {
          rest.push(words[i])
        }
        join_strings(rest, " ")
      } else {
        trimmed
      }
      let reason = if reason_raw.length() > 100 {
        sub_str(reason_raw, 0, 100)
      } else {
        reason_raw
      }
      base.set("version", Json::string(version))
      base.set("reason", Json::string(reason))
      plan_ok_obj(base)
    }
    "list_databases" => {
      let v = to_ascii_lower(trim_str(target))
      if v == "*" {
        plan_ok("{}")
      } else if is_cf_account_id(v) {
        plan_ok_obj(Map([("account", Json::string(v))]))
      } else {
        plan_err(400, "name an account: @cloudflare:list_databases:<account id>|*")
      }
    }
    "query_database" => {
      let (acc, rest) = cf_split_account_pair(trim_str(target))
      if !is_cf_database_name(rest) {
        return plan_err(
          400,
          "name a database: @cloudflare:query_database:[<account id>/]<database> <SELECT …>",
        )
      }
      let refused = cf_read_only_sql(text)
      if refused.length() > 0 {
        return plan_err(400, refused)
      }
      let out : Map[String, Json] = Map([
        ("database", Json::string(rest)),
        ("sql", Json::string(trim_str(text))),
      ])
      if acc.length() > 0 {
        out.set("account", Json::string(acc))
      }
      plan_ok_obj(out)
    }
    "list_zones" =>
      cf_parse_named_account(
        target,
        text,
        "name an account: @cloudflare:list_zones:<account id>|*",
      )
    "create_zone" =>
      cf_parse_named_domain(
        target,
        text,
        "name a zone: @cloudflare:create_zone:[<account id>/]<domain>",
      )
    "list_dns" => cf_parse_dns("list", target, text)
    "update_dns" => cf_parse_dns("update", target, text)
    "upsert_dns" => cf_parse_dns("upsert", target, text)
    "delete_dns" => cf_parse_dns("delete", target, text)
    "read_zone_setting" => cf_parse_setting(target, text, false)
    "update_zone_setting" => cf_parse_setting(target, text, true)
    "put_dns" => {
      let usage = "name a record: @cloudflare:put_dns:[<account id>/]<zone> <TYPE> <name> <content> [proxied]"
      let (acc, rest) = cf_split_account_pair(to_ascii_lower(trim_str(target)))
      if !is_valid_domain(rest, 24) {
        return plan_err(400, usage)
      }
      let trimmed = trim_str(text)
      let len = trimmed.length()
      let mut p1 = 0
      while p1 < len && is_ascii_alpha(cu_at(trimmed, p1)) {
        p1 = p1 + 1
      }
      let mut sp1 = p1
      while sp1 < len && is_ws(cu_at(trimmed, sp1)) {
        sp1 = sp1 + 1
      }
      let mut p2 = sp1
      while p2 < len && !is_ws(cu_at(trimmed, p2)) {
        p2 = p2 + 1
      }
      let mut sp2 = p2
      while sp2 < len && is_ws(cu_at(trimmed, sp2)) {
        sp2 = sp2 + 1
      }
      if p1 == 0 || sp1 == p1 || p2 == sp1 || sp2 == p2 || sp2 >= len {
        return plan_err(400, usage)
      }
      let typ = to_ascii_upper(sub_str(trimmed, 0, p1))
      let name = to_ascii_lower(sub_str(trimmed, sp1, p2))
      let mut content = trim_str(sub_str(trimmed, sp2, len))
      let mut proxied = false
      if is_cf_proxiable(typ) {
        let cwords = split_ws(content)
        if cwords.length() == 2 && to_ascii_lower(cwords[1]) == "proxied" {
          content = cwords[0]
          proxied = true
        }
      }
      if !is_cf_dns_type(typ) ||
        !is_cf_dns_label(name) ||
        content.length() > CF_DNS_CONTENT ||
        has_cr_lf(content) ||
        (is_cf_proxiable(typ) && has_any_ws(content)) {
        return plan_err(400, usage)
      }
      let out : Map[String, Json] = Map([
        ("domain", Json::string(rest)),
        ("type", Json::string(typ)),
        ("name", Json::string(name)),
        ("content", Json::string(content)),
      ])
      if proxied {
        out.set("proxied", Json::string("1"))
      }
      if acc.length() > 0 {
        out.set("account", Json::string(acc))
      }
      plan_ok_obj(out)
    }
    "list_domains" =>
      cf_parse_named_account(
        target,
        text,
        "name an account: @cloudflare:list_domains:<account id>|*",
      )
    "check_domain" =>
      cf_parse_named_domain(
        target,
        text,
        "name a domain: @cloudflare:check_domain:[<account id>/]<domain>",
      )
    "register_domain" =>
      cf_parse_named_domain(
        target,
        text,
        "name a domain: @cloudflare:register_domain:[<account id>/]<domain>",
      )
    "list_workers" =>
      cf_parse_named_account(
        target,
        text,
        "name an account: @cloudflare:list_workers:<account id>|*",
      )
    "list_worker_secrets" =>
      cf_parse_worker_target(
        target,
        "@cloudflare:list_worker_secrets:[<account id>/]<worker>",
      )
    "put_worker_secret" => {
      let usage = "name a Worker, secret name, and value: @cloudflare:put_worker_secret:[<account id>/]<worker> <NAME> <value>"
      let wt = cf_parse_worker_target(
        target,
        "@cloudflare:put_worker_secret:[<account id>/]<worker> <NAME> <value>",
      )
      if !wt.ok {
        return wt
      }
      let base = parse_json_obj(wt.payload_json).unwrap_or(Map([]))
      let trimmed = trim_str(text)
      let mut sp = 0
      while sp < trimmed.length() && !is_ws(cu_at(trimmed, sp)) {
        sp = sp + 1
      }
      if sp == 0 || sp >= trimmed.length() {
        return plan_err(400, usage)
      }
      let name = sub_str(trimmed, 0, sp)
      let value = trim_str(sub_str(trimmed, sp, trimmed.length()))
      if !is_cf_secret_name(name) ||
        value.length() == 0 ||
        has_control_char(value) ||
        utf8_byte_length(value) > CF_MAX_SECRET_BYTES {
        return plan_err(400, usage)
      }
      base.set("name", Json::string(name))
      base.set("value", Json::string(value))
      plan_ok_obj(base)
    }
    "attach_domain" => {
      let usage = "name a hostname and Worker: @cloudflare:attach_domain:[<account id>/]<hostname> <worker>"
      let (acc, rest) = cf_split_account_pair(to_ascii_lower(trim_str(target)))
      let worker = to_ascii_lower(trim_str(text))
      if !is_valid_domain(rest, 24) || !is_cf_script(worker) {
        return plan_err(400, usage)
      }
      let out : Map[String, Json] = Map([
        ("domain", Json::string(rest)),
        ("worker", Json::string(worker)),
      ])
      if acc.length() > 0 {
        out.set("account", Json::string(acc))
      }
      plan_ok_obj(out)
    }
    _ => {
      // send_email
      let usage = "name recipient, sender, subject and body: @cloudflare:send_email:[<account id>/]<to address> from:<sender address> [reply_to:<address>] <subject>\\n<body>"
      let (acc, rest) = cf_split_account_pair(trim_str(target))
      if !is_valid_email(rest, CF_MAX_EMAIL) || trim_str(rest) != rest {
        return plan_err(400, usage)
      }
      let body_text = trim_str(text)
      if body_text.length() == 0 || body_text.length() > 4000 {
        return plan_err(400, usage)
      }
      let mut rem = body_text
      let mut from = ""
      let mut reply_to = ""
      while true {
        let lower_rem = to_ascii_lower(rem)
        let prefix_len = if str_starts_with_at(lower_rem, "from:", 0) {
          5
        } else if str_starts_with_at(lower_rem, "reply_to:", 0) {
          9
        } else {
          0
        }
        if prefix_len == 0 {
          break
        }
        let mut end = prefix_len
        while end < rem.length() && !is_ws(cu_at(rem, end)) {
          end = end + 1
        }
        let addr = sub_str(rem, prefix_len, end)
        if !is_valid_email(addr, CF_MAX_EMAIL) {
          return plan_err(400, usage)
        }
        if prefix_len == 5 {
          if from.length() > 0 {
            return plan_err(400, usage)
          }
          from = addr
        } else {
          if reply_to.length() > 0 {
            return plan_err(400, usage)
          }
          reply_to = addr
        }
        while end < rem.length() && is_ws(cu_at(rem, end)) {
          end = end + 1
        }
        rem = sub_str(rem, end, rem.length())
      }
      if from.length() == 0 {
        return plan_err(400, usage)
      }
      let (subject, body) = title_and_body(rem)
      if subject.length() == 0 ||
        body.length() == 0 ||
        has_control_char(subject) {
        return plan_err(400, usage)
      }
      let out : Map[String, Json] = Map([
        ("to", Json::string(rest)),
        ("from", Json::string(from)),
        ("subject", Json::string(subject)),
        ("body", Json::string(body)),
      ])
      if acc.length() > 0 {
        out.set("account", Json::string(acc))
      }
      if reply_to.length() > 0 {
        out.set("replyTo", Json::string(reply_to))
      }
      plan_ok_obj(out)
    }
  }
}

///|
pub fn cf_put_dns_content(dns_type : String, raw : String) -> PlanResult {
  if dns_type != "MX" {
    return plan_ok_obj(Map([("content", Json::string(raw))]))
  }
  let words = split_ws(raw)
  if words.length() != 2 || words[0].length() > 5 {
    return plan_err(400, "an MX record is <priority> <host>")
  }
  match parse_uint_str(words[0]) {
    Some(pr) =>
      plan_ok_obj(
        Map([
          ("content", Json::string(words[1])),
          ("priority", Json::number(pr.to_double())),
        ]),
      )
    None => plan_err(400, "an MX record is <priority> <host>")
  }
}

///|
pub fn cf_build_query_logs_body(
  script : String,
  level : String,
  minutes : Int,
  now_ms : Double,
) -> String {
  let from_ms = now_ms - minutes.to_double() * 60000.0
  Json::object(
    Map([
      ("queryId", Json::string("xmatrix-connector")),
      (
        "timeframe",
        Json::object(
          Map([
            ("from", Json::number(from_ms)),
            ("to", Json::number(now_ms)),
          ]),
        ),
      ),
      ("view", Json::string("calculations")),
      ("chartType", Json::string("aggregate")),
      ("ignoreSeries", Json::boolean(true)),
      ("limit", Json::number(CF_LOG_GROUPS.to_double())),
      (
        "parameters",
        Json::object(
          Map([
            ("datasets", json_str_array(["cloudflare-workers"])),
            (
              "calculations",
              Json::array([Json::object(Map([("operator", Json::string("count"))]))]),
            ),
            (
              "filters",
              Json::array([
                Json::object(
                  Map([
                    ("key", Json::string("$metadata.service")),
                    ("operation", Json::string("eq")),
                    ("type", Json::string("string")),
                    ("value", Json::string(script)),
                  ]),
                ),
                Json::object(
                  Map([
                    ("key", Json::string("$metadata.level")),
                    ("operation", Json::string("eq")),
                    ("type", Json::string("string")),
                    ("value", Json::string(level)),
                  ]),
                ),
              ]),
            ),
            (
              "groupBys",
              Json::array([
                Json::object(
                  Map([
                    ("type", Json::string("string")),
                    ("value", Json::string("$metadata.message")),
                  ]),
                ),
              ]),
            ),
          ]),
        ),
      ),
    ]),
  ).stringify()
}

///|
pub fn cf_format_query_logs(
  script : String,
  account : String,
  level : String,
  minutes : Int,
  result_json : String,
) -> String {
  let res = parse_json_obj(result_json).unwrap_or(Map([]))
  let calcs = j_arr(res, "calculations")
  let first_calc = if calcs.length() > 0 {
    match calcs[0] {
      Object(o) => o
      _ => Map([])
    }
  } else {
    Map([])
  }
  let groups : Array[(Int, String)] = []
  for item in j_arr(first_calc, "aggregates") {
    match item {
      Object(agg) => {
        let count = j_int_opt(agg, "count").unwrap_or(0)
        let gs = j_arr(agg, "groups")
        let msg = if gs.length() > 0 {
          match gs[0] {
            Object(g0) => j_text(g0, "value")
            _ => ""
          }
        } else {
          ""
        }
        groups.push((count, msg))
      }
      _ => ()
    }
  }
  // Sort descending by count
  for i = 1; i < groups.length(); i = i + 1 {
    let cur = groups[i]
    let mut j = i - 1
    while j >= 0 && groups[j].0 < cur.0 {
      groups[j + 1] = groups[j]
      j = j - 1
    }
    groups[j + 1] = cur
  }
  let cap = if groups.length() < CF_LOG_GROUPS {
    groups.length()
  } else {
    CF_LOG_GROUPS
  }
  let lines : Array[String] = []
  let counts : Array[Json] = []
  let mut total = 0
  for i = 0; i < cap; i = i + 1 {
    let (cnt, msg) = groups[i]
    total = total + cnt
    let line_msg = one_line(msg, 300)
    lines.push(cnt.to_string() + " × " + line_msg)
    counts.push(
      Json::object(
        Map([
          ("count", Json::number(cnt.to_double())),
          ("message", Json::string(line_msg)),
        ]),
      ),
    )
  }
  let summary = script +
    ": " +
    total.to_string() +
    " " +
    level +
    " events in " +
    minutes.to_string() +
    " min (sampled)" +
    (if lines.length() > 0 {
      "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
    } else {
      ""
    })
  Json::object(
    Map([
      ("summary", Json::string(summary)),
      (
        "url",
        Json::string(
          "https://dash.cloudflare.com/" +
          account +
          "/workers/services/view/" +
          script +
          "/production/observability/events",
        ),
      ),
      ("data", Json::object(Map([("counts", Json::array(counts))]))),
    ]),
  ).stringify()
}

///|
pub fn cf_parse_deployments(result_json : String) -> String {
  let res = parse_json_obj(result_json).unwrap_or(Map([]))
  let out : Array[(String, Json)] = []
  for item in j_arr(res, "deployments") {
    let dep = match item {
      Object(o) => o
      _ => continue
    }
    let versions : Array[Json] = []
    for v in j_arr(dep, "versions") {
      match v {
        Object(vo) => {
          let vid = j_text(vo, "version_id")
          let pct = j_num_opt(vo, "percentage").unwrap_or(0.0)
          if is_uuid_format(vid, true) && pct > 0.0 && pct <= 100.0 {
            versions.push(
              Json::object(
                Map([
                  ("version_id", Json::string(vid)),
                  ("percentage", Json::number(pct)),
                ]),
              ),
            )
          }
        }
        _ => ()
      }
    }
    if versions.length() == 0 {
      continue
    }
    let created_on = j_text(dep, "created_on")
    let msg = j_text(j_obj(dep, "annotations"), "workers/message")
    out.push(
      (
        created_on,
        Json::object(
          Map([
            ("id", Json::string(j_text(dep, "id"))),
            ("createdOn", Json::string(created_on)),
            ("message", Json::string(msg)),
            ("versions", Json::array(versions)),
          ]),
        ),
      ),
    )
  }
  // Sort descending by createdOn
  for i = 1; i < out.length(); i = i + 1 {
    let cur = out[i]
    let mut j = i - 1
    while j >= 0 && out[j].0 < cur.0 {
      out[j + 1] = out[j]
      j = j - 1
    }
    out[j + 1] = cur
  }
  let sorted : Array[Json] = []
  for p in out {
    sorted.push(p.1)
  }
  Json::array(sorted).stringify()
}

///|
pub fn cf_format_deployments(
  script : String,
  account : String,
  deployments_json : String,
) -> String {
  let arr = match parse_json(deployments_json) {
    Some(Array(a)) => a
    _ => []
  }
  let cap = if arr.length() < 5 { arr.length() } else { 5 }
  let lines : Array[String] = []
  for i = 0; i < cap; i = i + 1 {
    match arr[i] {
      Object(dep) => {
        let vparts : Array[String] = []
        for v in j_arr(dep, "versions") {
          match v {
            Object(vo) =>
              vparts.push(
                j_str(vo, "version_id") +
                " " +
                format_x_ads_count(j_num_opt(vo, "percentage").unwrap_or(0.0)) +
                "%",
              )
            _ => ()
          }
        }
        let msg = j_str(dep, "message")
        lines.push(
          j_str(dep, "createdOn") +
          " · " +
          join_strings(vparts, ", ") +
          (if msg.length() > 0 { " · " + one_line(msg, 120) } else { "" }),
        )
      }
      _ => ()
    }
  }
  let summary = script +
    ": " +
    cap.to_string() +
    " recent deployments" +
    (if lines.length() > 0 {
      "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
    } else {
      ""
    })
  Json::object(
    Map([
      ("summary", Json::string(summary)),
      (
        "url",
        Json::string(
          "https://dash.cloudflare.com/" +
          account +
          "/workers/services/view/" +
          script +
          "/production/deployments",
        ),
      ),
    ]),
  ).stringify()
}

///|
fn bounded_json_val(v : Json, depth : Int) -> Json {
  match v {
    Null => Json::null()
    True => Json::boolean(true)
    False => Json::boolean(false)
    Number(n, ..) => if n - n == 0.0 { v } else { Json::null() }
    String(s) =>
      if s.length() > CF_QUERY_JSON_STRING {
        Json::string(sub_str(s, 0, CF_QUERY_JSON_STRING) + "…")
      } else {
        v
      }
    Array(arr) => {
      if depth >= 4 {
        return Json::string("[…]")
      }
      let out : Array[Json] = []
      let cap = if arr.length() < CF_QUERY_ROWS { arr.length() } else { CF_QUERY_ROWS }
      for i = 0; i < cap; i = i + 1 {
        out.push(bounded_json_val(arr[i], depth + 1))
      }
      Json::array(out)
    }
    Object(obj) => {
      if depth >= 4 {
        return Json::string("{…}")
      }
      let out : Map[String, Json] = Map([])
      let mut count = 0
      for k, val in obj {
        if count >= CF_QUERY_ROWS {
          break
        }
        out.set(k, bounded_json_val(val, depth + 1))
        count = count + 1
      }
      Json::object(out)
    }
  }
}

///|
fn cf_d1_cell(v : Json?) -> String {
  let raw = match v {
    None | Some(Null) => return "NULL"
    Some(String(s)) => s
    Some(True) => "true"
    Some(False) => "false"
    Some(Number(n, repr~)) =>
      match repr {
        Some(r) => r
        None => n.to_string()
      }
    Some(other) => other.stringify()
  }
  one_line(raw, CF_QUERY_CELL)
}

///|
fn cf_aligned_table(lines : Array[Array[String]]) -> String {
  if lines.length() == 0 || lines[0].length() == 0 {
    return ""
  }
  let ncols = lines[0].length()
  let widths : Array[Int] = []
  for c = 0; c < ncols; c = c + 1 {
    let mut w = 0
    for row in lines {
      if c < row.length() && row[c].length() > w {
        w = row[c].length()
      }
    }
    widths.push(w)
  }
  let out : Array[String] = []
  for row in lines {
    let sb = StringBuilder()
    for c = 0; c < ncols; c = c + 1 {
      if c > 0 {
        sb.write_string("  ")
      }
      let val = if c < row.length() { row[c] } else { "" }
      sb.write_string(val)
      if c < ncols - 1 {
        for p = val.length(); p < widths[c]; p = p + 1 {
          sb.write_char(' ')
        }
      }
    }
    // trimEnd
    let s = sb.to_string()
    let mut end = s.length()
    while end > 0 && is_ws(cu_at(s, end - 1)) {
      end = end - 1
    }
    out.push(sub_str(s, 0, end))
  }
  join_strings(out, "\n")
}

///|
pub fn cf_format_d1_query(input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let account = j_str(m, "account")
  let db_id = j_str(m, "databaseId")
  let db_name = j_str(m, "databaseName")
  let first = match m.get("result") {
    Some(Array(a)) if a.length() > 0 =>
      match a[0] {
        Object(o) => o
        _ => Map([])
      }
    _ => Map([])
  }
  let raw_rows = j_arr(first, "results")
  let rows : Array[Map[String, Json]] = []
  let columns : Array[String] = []
  let seen_col : Map[String, Bool] = Map([])
  for r in raw_rows {
    let ro = match r {
      Object(o) => o
      _ => Map([])
    }
    rows.push(ro)
    for k, _ in ro {
      if !seen_col.contains(k) {
        seen_col.set(k, true)
        columns.push(k)
      }
    }
  }
  let shown_len = if rows.length() < CF_QUERY_ROWS {
    rows.length()
  } else {
    CF_QUERY_ROWS
  }
  let table_lines : Array[Array[String]] = []
  if columns.length() > 0 {
    let hdr : Array[String] = []
    for c in columns {
      hdr.push(cf_d1_cell(Some(Json::string(c))))
    }
    table_lines.push(hdr)
    for i = 0; i < shown_len; i = i + 1 {
      let row_cells : Array[String] = []
      for c in columns {
        row_cells.push(cf_d1_cell(rows[i].get(c)))
      }
      table_lines.push(row_cells)
    }
  }
  let table = cf_aligned_table(table_lines)
  let read_opt = j_num_opt(j_obj(first, "meta"), "rows_read")
  let read_suffix = match read_opt {
    Some(r) if r - r == 0.0 => " (" + format_x_ads_count(r) + " rows read)"
    _ => ""
  }
  let bounded_rows : Array[Json] = []
  for i = 0; i < shown_len; i = i + 1 {
    bounded_rows.push(bounded_json_val(Json::object(rows[i]), 0))
  }
  let summary = db_name +
    ": " +
    rows.length().to_string() +
    " " +
    (if rows.length() == 1 { "row" } else { "rows" }) +
    (if rows.length() > shown_len {
      ", first " + shown_len.to_string() + " shown"
    } else {
      ""
    }) +
    read_suffix +
    (if columns.length() > 0 {
      "\n" + quote_retrieved_text(table, CF_QUERY_OUTPUT)
    } else {
      ""
    })
  Json::object(
    Map([
      ("summary", Json::string(summary)),
      (
        "url",
        Json::string(
          "https://dash.cloudflare.com/" +
          account +
          "/workers/d1/databases/" +
          db_id,
        ),
      ),
      ("data", Json::object(Map([("rows", Json::array(bounded_rows))]))),
    ]),
  ).stringify()
}

///|
pub fn cf_dns_plan_change(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let operation = j_str(m, "operation")
  let zone_id = j_str(m, "zoneId")
  let zone_name = j_str(m, "zoneName")
  let rec_type = j_str(m, "type")
  let rec_name_raw = j_str(m, "name")
  let name = cf_record_name(zone_name, rec_name_raw)
  let input_id = j_str(m, "id")
  let change_str = j_str(m, "change")
  let matches = j_arr(m, "matches")
  let selected : Array[Map[String, Json]] = []
  for item in matches {
    let o = match item {
      Object(obj) => obj
      _ =>
        return plan_err(502, "Cloudflare returned an unexpected DNS record")
    }
    let item_id = j_text(o, "id")
    let item_zid = j_str_opt(o, "zone_id")
    if j_str(o, "type") != rec_type ||
      to_ascii_lower(j_text(o, "name")) != name ||
      !is_cf_account_id(item_id) ||
      (match item_zid {
        Some(zid) => zid != zone_id
        None => false
      }) {
      return plan_err(502, "Cloudflare returned an unexpected DNS record")
    }
    if input_id.length() == 0 || item_id == input_id {
      selected.push(o)
    }
  }
  if selected.length() > 1 {
    return plan_err(
      409,
      "Multiple records match. Use update_dns with a single record ID",
    )
  }
  let current = if selected.length() == 1 { Some(selected[0]) } else { None }
  if current is None && operation == "update" {
    return plan_err(404, "No matching DNS record for that ID, type and name")
  }
  let deleting = operation == "delete"
  let patch = if change_str.length() > 0 {
    parse_json_obj(change_str).unwrap_or(Map([]))
  } else {
    Map([])
  }
  match current {
    Some(cur) if j_bool_opt(cur, "proxied") == Some(true) &&
      patch.get("proxied") != Some(Json::boolean(false)) =>
      match patch.get("ttl") {
        Some(Number(n, ..)) if n != 1.0 =>
          return plan_err(
            400,
            "A proxied record needs automatic TTL. Set proxied to false for a custom TTL",
          )
        _ => ()
      }
    _ => ()
  }
  let id = match current {
    Some(cur) => j_text(cur, "id")
    None => ""
  }
  let method_name = if deleting {
    "DELETE"
  } else if current is Some(_) {
    "PATCH"
  } else {
    "POST"
  }
  let change = if deleting {
    current is Some(_)
  } else {
    match current {
      None => true
      Some(cur) => {
        let mut diff = false
        for k, v in patch {
          if cur.get(k) != Some(v) {
            diff = true
            break
          }
        }
        diff
      }
    }
  }
  let req_json : Map[String, Json] = if current is Some(_) {
    patch
  } else {
    let body : Map[String, Json] = Map([
      ("type", Json::string(rec_type)),
      ("name", Json::string(name)),
      ("ttl", Json::number(1.0)),
    ])
    for k, v in patch {
      body.set(k, v)
    }
    body
  }
  let label = rec_type + " " + name
  let path = "zones/" + zone_id + "/dns_records"
  let previous : Json = match current {
    Some(cur) =>
      Json::array([
        Json::string(id),
        cur.get("content").unwrap_or(Json::null()),
        cur.get("ttl").unwrap_or(Json::null()),
        cur.get("proxied").unwrap_or(Json::null()),
        cur.get("priority").unwrap_or(Json::null()),
        cur.get("modified_on").unwrap_or(Json::null()),
      ])
    None => Json::null()
  }
  let preview_id = if id.length() > 0 {
    id
  } else if input_id.length() > 0 {
    input_id
  } else {
    "new"
  }
  let preview : Map[String, Json] = Map([
    ("operation", Json::string(if change { method_name } else { "unchanged" })),
    ("record", Json::string(label)),
    ("id", Json::string(preview_id)),
  ])
  if change_str.length() > 0 {
    preview.set("changes", Json::string(change_str))
  }
  let out : Map[String, Json] = Map([
    ("previous", previous),
    ("preview", Json::object(preview)),
    ("change", Json::boolean(change)),
    ("hasCurrent", Json::boolean(current is Some(_))),
    ("currentId", Json::string(id)),
    ("fqdn", Json::string(name)),
    ("label", Json::string(label)),
  ])
  if change {
    let req : Map[String, Json] = Map([
      ("method", Json::string(method_name)),
      ("path", Json::string(if current is Some(_) { path + "/" + id } else { path })),
    ])
    if !deleting {
      req.set("json", Json::object(req_json))
    }
    out.set("request", Json::object(req))
  }
  plan_ok_obj(out)
}

///|
pub fn cf_dns_confirm_result(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let deleting = j_bool(m, "deleting")
  let change = j_bool(m, "change")
  let has_current = j_bool(m, "hasCurrent")
  let current_id = j_str(m, "currentId")
  let input_id = j_str(m, "inputId")
  let label = j_str(m, "label")
  let rec_type = j_str(m, "type")
  let fqdn = j_str(m, "fqdn")
  if !change {
    let which = if current_id.length() > 0 { current_id } else { input_id }
    return plan_ok(
      label +
      " " +
      which +
      " " +
      (if deleting { "already absent" } else { "unchanged" }),
    )
  }
  let resp = j_obj(m, "response")
  let confirmed = j_text(resp, "id")
  if !is_cf_account_id(confirmed) ||
    (has_current && confirmed != current_id) ||
    (!deleting &&
    (j_str(resp, "type") != rec_type ||
    to_ascii_lower(j_text(resp, "name")) != fqdn)) {
    return plan_err(
      502,
      "Cloudflare did not confirm the requested DNS record",
    )
  }
  let verb = if deleting {
    "Deleted"
  } else if has_current {
    "Updated"
  } else {
    "Added"
  }
  plan_ok(verb + " " + label + " " + confirmed)
}

///|
pub fn cf_setting_plan_change(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let setting = j_str(m, "setting")
  let value = j_str(m, "value")
  let path = j_str(m, "path")
  let current = j_obj(m, "current")
  let cur_val = j_text(current, "value")
  let editable = match j_bool_opt(current, "editable") {
    Some(b) => b
    None =>
      return plan_err(
        502,
        "Cloudflare did not confirm the requested zone setting",
      )
  }
  if j_str(current, "id") != setting || (cur_val != "on" && cur_val != "off") {
    return plan_err(502, "Cloudflare did not confirm the requested zone setting")
  }
  let change = cur_val != value
  if change && !editable {
    return plan_err(403, "This zone setting is not editable")
  }
  let out : Map[String, Json] = Map([
    ("change", Json::boolean(change)),
    (
      "previous",
      Json::array([
        Json::string(cur_val),
        current.get("modified_on").unwrap_or(Json::null()),
      ]),
    ),
    (
      "preview",
      Json::object(
        Map([
          ("setting", Json::string(setting)),
          ("from", Json::string(cur_val)),
          ("to", Json::string(value)),
        ]),
      ),
    ),
  ])
  if change {
    out.set(
      "request",
      Json::object(
        Map([
          ("path", Json::string(path)),
          ("method", Json::string("PATCH")),
          ("json", Json::object(Map([("value", Json::string(value))]))),
        ]),
      ),
    )
  }
  plan_ok_obj(out)
}

///|
pub fn cf_format_list_response(kind : String, input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let account = j_str(m, "account")
  let target_name = one_line(j_str(m, "targetName"), 80)
  let items = j_arr(m, "items")
  if kind == "accounts" {
    let fallback = to_ascii_lower(trim_str(j_str(m, "defaultAccountId")))
    let refused = j_str(m, "refused")
    let lines : Array[String] = []
    for item in items {
      match item {
        Object(t) => {
          let acc = j_str(t, "account")
          lines.push(
            acc +
            "  " +
            one_line(j_str(t, "name"), 80) +
            (if acc == fallback { "  (default)" } else { "" }),
          )
        }
        _ => ()
      }
    }
    return items.length().to_string() +
      " Cloudflare accounts reachable" +
      (if refused.length() > 0 {
        "; a connected login was refused, reconnect it in Apps → Cloudflare"
      } else {
        ""
      }) +
      (if lines.length() > 0 {
        "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
      } else {
        ""
      })
  }
  if kind == "databases" {
    let lines : Array[String] = []
    for item in items {
      match item {
        Object(db) => {
          let fsize = j_num_opt(db, "file_size").unwrap_or(0.0)
          let sz_str = if fsize > 0.0 {
            "  " + format_fixed(fsize / 1048576.0, 1) + " MiB"
          } else {
            ""
          }
          lines.push(
            one_line(j_text(db, "name"), 64) +
            "  " +
            j_text(db, "uuid") +
            sz_str,
          )
        }
        _ => ()
      }
    }
    return target_name +
      ": " +
      items.length().to_string() +
      " D1 databases" +
      (if lines.length() > 0 {
        "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
      } else {
        ""
      })
  }
  if kind == "zones" {
    let cap = if items.length() < 50 { items.length() } else { 50 }
    let lines : Array[String] = []
    for i = 0; i < cap; i = i + 1 {
      match items[i] {
        Object(z) =>
          lines.push(
            j_text(z, "name") +
            "  " +
            j_text(z, "id") +
            "  " +
            j_text(z, "status"),
          )
        _ => ()
      }
    }
    return target_name +
      ": " +
      items.length().to_string() +
      " zones" +
      (if lines.length() > 0 {
        "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
      } else {
        ""
      })
  }
  if kind == "dns" {
    let zone_name = j_str(m, "zoneName")
    let cap = if items.length() < 50 { items.length() } else { 50 }
    let lines : Array[String] = []
    for i = 0; i < cap; i = i + 1 {
      match items[i] {
        Object(r) => {
          let prox_str = match j_bool_opt(r, "proxied") {
            Some(true) => " proxied=true"
            Some(false) => " proxied=false"
            None => ""
          }
          let prio_str = match j_num_opt(r, "priority") {
            Some(p) => " priority=" + format_x_ads_count(p)
            None => ""
          }
          lines.push(
            j_text(r, "type") +
            "  " +
            j_text(r, "name") +
            "  " +
            one_line(j_text(r, "content"), 180) +
            "  id=" +
            j_text(r, "id") +
            " ttl=" +
            j_text(r, "ttl") +
            prox_str +
            prio_str,
          )
        }
        _ => ()
      }
    }
    return zone_name +
      ": " +
      items.length().to_string() +
      " DNS records" +
      (if lines.length() > 0 {
        "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
      } else {
        ""
      })
  }
  if kind == "domains" {
    let cap = if items.length() < 50 { items.length() } else { 50 }
    let lines : Array[String] = []
    for i = 0; i < cap; i = i + 1 {
      match items[i] {
        Object(d) => {
          let dn = j_text(d, "domain_name")
          let name = if dn.length() > 0 { dn } else { j_text(d, "name") }
          let exp = j_text(d, "expires_at")
          let ar = match j_bool_opt(d, "auto_renew") {
            Some(true) => "  auto-renew"
            Some(false) => "  no auto-renew"
            None => ""
          }
          lines.push(
            name +
            "  " +
            j_text(d, "status") +
            (if exp.length() > 0 { "  expires " + exp } else { "" }) +
            ar,
          )
        }
        _ => ()
      }
    }
    return target_name +
      ": " +
      items.length().to_string() +
      " registered domains" +
      (if lines.length() > 0 {
        "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
      } else {
        ""
      })
  }
  if kind == "workers" {
    let cap = if items.length() < 50 { items.length() } else { 50 }
    let lines : Array[String] = []
    for i = 0; i < cap; i = i + 1 {
      match items[i] {
        Object(s) => lines.push(j_text(s, "id"))
        _ => ()
      }
    }
    return target_name +
      ": " +
      items.length().to_string() +
      " Workers" +
      (if lines.length() > 0 {
        "\n" + quote_retrieved_text(join_strings(lines, "\n"), 0)
      } else {
        ""
      })
  }
  // worker_secrets
  let script = j_str(m, "script")
  let rows : Array[String] = []
  for item in items {
    match item {
      Object(o) => {
        let name = j_text(o, "name")
        if is_cf_secret_name(name) {
          let typ = j_text(o, "type")
          rows.push(name + "  " + (if typ.length() > 0 { typ } else { "secret_text" }))
        }
      }
      _ => ()
    }
  }
  let cap = if rows.length() < 100 { rows.length() } else { 100 }
  let shown : Array[String] = []
  for i = 0; i < cap; i = i + 1 {
    shown.push(rows[i])
  }
  let _ = account
  script +
  ": " +
  rows.length().to_string() +
  " secret" +
  (if rows.length() == 1 { "" } else { "s" }) +
  (if shown.length() > 0 {
    "\n" + quote_retrieved_text(join_strings(shown, "\n"), 0)
  } else {
    ""
  })
}

///|
fn cf_domain_price(row : Map[String, Json]) -> (String, String, String) {
  let pricing = j_obj(row, "pricing")
  let cost = j_text(pricing, "registration_cost")
  let renewal = j_text(pricing, "renewal_cost")
  let cur_raw = j_text(pricing, "currency")
  (cost, renewal, if cur_raw.length() > 0 { cur_raw } else { "USD" })
}

///|
pub fn cf_format_domain_check(domain : String, row_json : String) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let (cost, renewal, currency) = cf_domain_price(row)
  let tier = j_text(row, "tier")
  let reason = j_text(row, "reason")
  domain +
  ": " +
  (if j_bool_opt(row, "registrable") == Some(true) {
    "registrable"
  } else {
    "not registrable"
  }) +
  (if tier.length() > 0 { " " + tier } else { "" }) +
  (if reason.length() > 0 { " (" + reason + ")" } else { "" }) +
  (if cost.length() > 0 { ", " + currency + " " + cost + " to register" } else { "" }) +
  (if renewal.length() > 0 {
    ", " + currency + " " + renewal + " to renew"
  } else {
    ""
  })
}

///|
pub fn cf_plan_register_domain(domain : String, row_json : String) -> PlanResult {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  if j_bool_opt(row, "registrable") != Some(true) {
    let reason = j_text(row, "reason")
    return plan_err(
      409,
      domain +
      " is not registrable" +
      (if reason.length() > 0 { ": " + reason } else { "" }),
    )
  }
  if j_text(row, "tier") == "premium" {
    return plan_err(
      409,
      domain + " is premium; this command registers standard domains only",
    )
  }
  let (cost, renewal, currency) = cf_domain_price(row)
  plan_ok_obj(
    Map([
      ("cost", Json::string(cost)),
      ("renewal", Json::string(renewal)),
      ("currency", Json::string(currency)),
    ]),
  )
}

///|
pub fn cf_format_register_domain(
  domain : String,
  cost : String,
  renewal : String,
  currency : String,
  created_json : String,
) -> PlanResult {
  let created = parse_json_obj(created_json).unwrap_or(Map([]))
  let state_raw = j_text(created, "state")
  let state = if state_raw.length() > 0 { state_raw } else { "submitted" }
  if state == "failed" || state == "action_required" || state == "blocked" {
    let fmsg = j_text(j_obj(created, "error"), "message")
    return plan_err(
      502,
      domain +
      ": registration " +
      state +
      (if fmsg.length() > 0 { ": " + fmsg } else { "" }),
    )
  }
  plan_ok(
    domain +
    ": registration " +
    state +
    (if cost.length() > 0 { ", " + currency + " " + cost + " now" } else { "" }) +
    (if renewal.length() > 0 {
      ", renews at " + currency + " " + renewal
    } else {
      ""
    }) +
    ", auto-renew on",
  )
}

///|
pub fn cf_format_send_email_result(
  from : String,
  to : String,
  sent_json : String,
) -> PlanResult {
  let sent = parse_json_obj(sent_json).unwrap_or(Map([]))
  let slist = fn(k : String) -> Array[String] {
    let out : Array[String] = []
    for item in j_arr(sent, k) {
      let s = json_to_text(item)
      if s.length() > 0 {
        out.push(s)
      }
    }
    out
  }
  let delivered = slist("delivered")
  let queued = slist("queued")
  let bounced = slist("permanent_bounces")
  let suppressed = slist("suppressed_recipients")
  if delivered.length() == 0 &&
    queued.length() == 0 &&
    (bounced.length() > 0 || suppressed.length() > 0) {
    let reasons : Array[String] = []
    if bounced.length() > 0 {
      reasons.push("permanently bounced (" + join_strings(bounced, ", ") + ")")
    }
    if suppressed.length() > 0 {
      reasons.push("suppressed (" + join_strings(suppressed, ", ") + ")")
    }
    return plan_err(
      502,
      "Cloudflare did not accept email to " +
      to +
      ": " +
      join_strings(reasons, "; "),
    )
  }
  let status = if delivered.length() > 0 {
    "delivered"
  } else if queued.length() > 0 {
    "queued"
  } else {
    "accepted"
  }
  let msg_id = j_text(sent, "message_id")
  plan_ok(
    "Sent email via Cloudflare (" +
    status +
    (if msg_id.length() > 0 { ", message " + msg_id } else { "" }) +
    ") from " +
    from +
    " to " +
    to +
    ".",
  )
}

///|
pub fn cf_zone_suffixes(hostname : String) -> FixedArray[String] {
  let labels = split_char(hostname, 0x2E)
  let out : Array[String] = []
  let mut start = 0
  while start <= labels.length() - 2 {
    let segs : Array[String] = []
    for i = start; i < labels.length(); i = i + 1 {
      segs.push(labels[i])
    }
    out.push(join_strings(segs, "."))
    start = start + 1
  }
  str_array_to_fixed(out)
}

///|
pub fn cf_verify_exact_zone(
  domain : String,
  account : String,
  zones_json : String,
) -> PlanResult {
  let arr = match parse_json(zones_json) {
    Some(Array(a)) => a
    _ => []
  }
  let matched : Array[Map[String, Json]] = []
  for item in arr {
    match item {
      Object(z) if to_ascii_lower(j_text(z, "name")) == domain =>
        matched.push(z)
      _ => ()
    }
  }
  if matched.length() != 1 {
    return plan_err(
      404,
      "Expected one exact Cloudflare zone for " + domain + " in " + account,
    )
  }
  let z = matched[0]
  let id = j_text(z, "id")
  let acc_ok = match z.get("account") {
    None => true
    Some(_) => j_str(j_obj(z, "account"), "id") == account
  }
  if !is_cf_account_id(id) || !acc_ok {
    return plan_err(
      404,
      "Expected one exact Cloudflare zone for " + domain + " in " + account,
    )
  }
  plan_ok_obj(
    Map([("id", Json::string(id)), ("name", Json::string(domain))]),
  )
}

///|
pub fn cf_plan_rollback(
  script : String,
  account : String,
  input_version : String,
  reason : String,
  deployments_json : String,
) -> PlanResult {
  let versions : Array[Json] = if input_version.length() > 0 {
    [
      Json::object(
        Map([
          ("version_id", Json::string(input_version)),
          ("percentage", Json::number(100.0)),
        ]),
      ),
    ]
  } else {
    match parse_json(deployments_json) {
      Some(Array(a)) if a.length() >= 2 =>
        match a[1] {
          Object(d) => j_arr(d, "versions")
          _ => []
        }
      _ => []
    }
  }
  if versions.length() == 0 {
    return plan_err(
      409,
      script + " has no earlier deployment to roll back to",
    )
  }
  let vids : Array[String] = []
  for v in versions {
    match v {
      Object(vo) => vids.push(j_str(vo, "version_id"))
      _ => ()
    }
  }
  let body = Json::object(
    Map([
      ("strategy", Json::string("percentage")),
      ("versions", Json::array(versions)),
      (
        "annotations",
        Json::object(
          Map([
            (
              "workers/message",
              Json::string(
                "xMatrix rollback" +
                (if reason.length() > 0 { ": " + reason } else { "" }),
              ),
            ),
          ]),
        ),
      ),
    ]),
  )
  plan_ok_obj(
    Map([
      ("body", body),
      (
        "summary",
        Json::string(
          "Rolled " + script + " back to " + join_strings(vids, ", "),
        ),
      ),
      (
        "url",
        Json::string(
          "https://dash.cloudflare.com/" +
          account +
          "/workers/services/view/" +
          script +
          "/production/deployments",
        ),
      ),
    ]),
  )
}

///|
pub fn cf_plan_put_dns(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let account = j_str(m, "account")
  let zone_id = j_str(m, "zoneId")
  let zone_name = j_str(m, "zoneName")
  let rec_type = j_str(m, "type")
  let rec_name = j_str(m, "name")
  let raw_content = j_str(m, "content")
  let proxied = j_bool(m, "proxied")
  let fqdn = cf_record_name(zone_name, rec_name)
  let parsed = cf_put_dns_content(rec_type, raw_content)
  if !parsed.ok {
    return parsed
  }
  let written = parse_json_obj(parsed.payload_json).unwrap_or(Map([]))
  let content = j_str(written, "content")
  let prio = j_int_opt(written, "priority")
  let url = "https://dash.cloudflare.com/" +
    account +
    "/" +
    zone_id +
    "/dns/records"
  for item in j_arr(m, "listed") {
    match item {
      Object(o) =>
        if j_text(o, "content") == content {
          let prio_ok = match prio {
            None => true
            Some(p) => j_int_opt(o, "priority") == Some(p)
          }
          if prio_ok {
            return plan_ok_obj(
              Map([
                ("exists", Json::boolean(true)),
                (
                  "summary",
                  Json::string(rec_type + " " + fqdn + " already has that content"),
                ),
                ("url", Json::string(url)),
              ]),
            )
          }
        }
      _ => ()
    }
  }
  let body : Map[String, Json] = Map([
    ("type", Json::string(rec_type)),
    ("name", Json::string(fqdn)),
    ("content", Json::string(content)),
    ("ttl", Json::number(1.0)),
  ])
  match prio {
    Some(p) => body.set("priority", Json::number(p.to_double()))
    None => ()
  }
  if is_cf_proxiable(rec_type) {
    body.set("proxied", Json::boolean(proxied))
  }
  plan_ok_obj(
    Map([
      ("exists", Json::boolean(false)),
      ("body", Json::object(body)),
      (
        "summary",
        Json::string(
          "Added " +
          rec_type +
          " " +
          fqdn +
          (if proxied { " (proxied)" } else { "" }),
        ),
      ),
      ("url", Json::string(url)),
    ]),
  )
}

///|
pub fn cf_setting_confirm_result(
  zone_name : String,
  setting : String,
  value : String,
  changed : Bool,
  response_json : String,
) -> PlanResult {
  if changed {
    let resp = parse_json_obj(response_json).unwrap_or(Map([]))
    if j_str(resp, "id") != setting || j_str(resp, "value") != value {
      return plan_err(502, "Cloudflare did not confirm the setting change")
    }
  }
  plan_ok(
    zone_name +
    " " +
    setting +
    " " +
    (if changed { "set to" } else { "already" }) +
    " " +
    value,
  )
}

///|
pub fn cf_check_alert_type(alert_type : String, groups_json : String) -> String {
  let groups = parse_json_obj(groups_json).unwrap_or(Map([]))
  let known : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for _, v in groups {
    match v {
      Array(arr) =>
        for item in arr {
          match item {
            Object(o) => {
              let t = j_text(o, "type")
              if t.length() > 0 && !seen.contains(t) {
                seen.set(t, true)
                known.push(t)
              }
            }
            _ => ()
          }
        }
      _ => ()
    }
  }
  if seen.contains(alert_type) {
    return ""
  }
  let examples : Array[String] = []
  for t in known {
    if str_contains(t, "workers") ||
      str_contains(t, "incident") ||
      str_contains(t, "health") ||
      str_contains(t, "billing") ||
      str_contains(t, "ssl") {
      examples.push(t)
      if examples.length() >= 6 {
        break
      }
    }
  }
  alert_type +
  " is not a Cloudflare alert type for this account" +
  (if examples.length() > 0 {
    " (e.g. " + join_strings(examples, ", ") + ")"
  } else {
    ""
  })
}

///|
pub fn cf_plan_policy_sync(
  alert_type : String,
  space_id : String,
  hook_id : String,
  policies_json : String,
) -> String {
  let target_name = "xMatrix · " + alert_type + " · " + space_id
  let matching_ids : Array[String] = []
  let mut already_routes = false
  match parse_json(policies_json) {
    Some(Array(arr)) =>
      for item in arr {
        match item {
          Object(p) =>
            if j_text(p, "alert_type") == alert_type &&
              j_text(p, "name") == target_name {
              let pid = j_text(p, "id")
              matching_ids.push(pid)
              if hook_id.length() > 0 {
                for w in j_arr(j_obj(p, "mechanisms"), "webhooks") {
                  match w {
                    Object(wo) if j_text(wo, "id") == hook_id =>
                      already_routes = true
                    _ => ()
                  }
                }
              }
            }
          _ => ()
        }
      }
    _ => ()
  }
  let out : Map[String, Json] = Map([
    ("matchingIds", json_str_array(matching_ids)),
    ("alreadyRoutes", Json::boolean(already_routes)),
  ])
  if hook_id.length() > 0 {
    out.set(
      "createBody",
      Json::object(
        Map([
          ("name", Json::string(target_name)),
          ("alert_type", Json::string(alert_type)),
          ("enabled", Json::boolean(true)),
          (
            "description",
            Json::string("Managed by xMatrix: unsubscribe in xMatrix to remove."),
          ),
          (
            "mechanisms",
            Json::object(
              Map([
                (
                  "webhooks",
                  Json::array([Json::object(Map([("id", Json::string(hook_id))]))]),
                ),
              ]),
            ),
          ),
          ("filters", Json::object(Map([]))),
        ]),
      ),
    )
  }
  Json::object(out).stringify()
}
