///|
const APPROVAL_MAX_DIFF_LINES : Int = 24

///|
const APPROVAL_MAX_VALUE_CHARS : Int = 160

///|
const APPROVAL_MAX_SCRUB_DEPTH : Int = 24

///|
#export_name("isForbiddenObjectKey")
pub fn is_forbidden_object_key(key : String) -> Bool {
  key == "__proto__" || key == "constructor" || key == "prototype"
}

///|
#export_name("isConnectorSecretKey")
pub fn is_connector_secret_key(key : String) -> Bool {
  let lower = ascii_to_lower(key)
  str_contains(lower, "password") ||
  str_contains(lower, "privatekey") ||
  str_contains(lower, "private_key") ||
  str_contains(lower, "authorization") ||
  str_contains(lower, "cookie") ||
  str_contains(lower, "secret") ||
  str_contains(lower, "apikey") ||
  str_contains(lower, "api_key") ||
  str_contains(lower, "apitoken") ||
  str_contains(lower, "api_token") ||
  str_contains(lower, "accesstoken") ||
  str_contains(lower, "access_token") ||
  str_contains(lower, "refreshtoken") ||
  str_contains(lower, "refresh_token") ||
  str_contains(lower, "authtoken") ||
  str_contains(lower, "auth_token") ||
  str_contains(lower, "bottoken") ||
  str_contains(lower, "bot_token") ||
  str_contains(lower, "integrationtoken") ||
  str_contains(lower, "integration_token") ||
  str_contains(lower, "oauthtoken") ||
  str_contains(lower, "oauth_token") ||
  str_contains(lower, "demoaccountname") ||
  str_contains(lower, "demoaccountpassword")
}

///|
fn find_forbidden_in_json(j : Json, depth : Int) -> String? {
  if depth > APPROVAL_MAX_SCRUB_DEPTH {
    return Some("__depth__")
  }
  match j {
    Array(arr) => {
      for i = 0; i < arr.length(); i = i + 1 {
        match find_forbidden_in_json(arr[i], depth + 1) {
          Some(hit) => return Some(hit)
          None => ()
        }
      }
      None
    }
    Object(m) => {
      for k, child in m {
        if is_forbidden_object_key(k) {
          return Some(k)
        }
        match find_forbidden_in_json(child, depth + 1) {
          Some(hit) => return Some(hit)
          None => ()
        }
      }
      None
    }
    _ => None
  }
}

///|
#export_name("findForbiddenObjectKeyJson")
pub fn find_forbidden_object_key_json(valueJson : String, depth : Int) -> String? {
  if depth > APPROVAL_MAX_SCRUB_DEPTH {
    return Some("__depth__")
  }
  match parse_json_opt(valueJson) {
    Some(j) => find_forbidden_in_json(j, depth)
    None => None
  }
}

///|
fn has_secret_key_in_json(j : Json, depth : Int) -> Bool {
  if depth > APPROVAL_MAX_SCRUB_DEPTH {
    return false
  }
  match j {
    Array(arr) => {
      for i = 0; i < arr.length(); i = i + 1 {
        if has_secret_key_in_json(arr[i], depth + 1) {
          return true
        }
      }
      false
    }
    Object(m) => {
      for k, child in m {
        if is_forbidden_object_key(k) ||
           is_connector_secret_key(k) ||
           has_secret_key_in_json(child, depth + 1) {
          return true
        }
      }
      false
    }
    _ => false
  }
}

///|
#export_name("hasSecretKeyNameJson")
pub fn has_secret_key_name_json(valueJson : String, depth : Int) -> Bool {
  if depth > APPROVAL_MAX_SCRUB_DEPTH {
    return false
  }
  match parse_json_opt(valueJson) {
    Some(j) => has_secret_key_in_json(j, depth)
    None => false
  }
}

///|
fn scrub_secrets_json_val(j : Json, depth : Int) -> Json {
  if depth > APPROVAL_MAX_SCRUB_DEPTH {
    return Json::string("[depth limit]")
  }
  match j {
    Array(arr) => {
      let out : Array[Json] = []
      for i = 0; i < arr.length(); i = i + 1 {
        out.push(scrub_secrets_json_val(arr[i], depth + 1))
      }
      Json::array(out)
    }
    Object(m) => {
      let out : Map[String, Json] = Map([])
      for k, child in m {
        if is_forbidden_object_key(k) || is_connector_secret_key(k) {
          continue
        }
        out[k] = scrub_secrets_json_val(child, depth + 1)
      }
      Json::object(out)
    }
    _ => j
  }
}

///|
#export_name("scrubConnectorSecretsJson")
pub fn scrub_connector_secrets_json(valueJson : String, depth : Int) -> String {
  if depth > APPROVAL_MAX_SCRUB_DEPTH {
    return json_string_literal("[depth limit]")
  }
  match parse_json_opt(valueJson) {
    Some(j) => compact_json_stringify(scrub_secrets_json_val(j, depth))
    None => "null"
  }
}

///|
fn compact_diff_value(v : Json?) -> String {
  let raw = match v {
    None => return "(absent)"
    Some(j) => compact_json_stringify(j)
  }
  if raw.length() <= APPROVAL_MAX_VALUE_CHARS {
    raw
  } else {
    slice_str(raw, 0, APPROVAL_MAX_VALUE_CHARS - 1) + "…"
  }
}

///|
fn unwrap_data_object(j : Json) -> Json {
  match j {
    Object(m) =>
      match m.get("data") {
        Some(Object(dm)) => Json::object(dm)
        _ => j
      }
    _ => j
  }
}

///|
fn normalize_diff_pair(before : Json, requested : Json) -> (Json, Json) {
  let b = unwrap_data_object(before)
  let r = unwrap_data_object(requested)
  match (b, r) {
    (Object(bm), Object(rm)) => {
      let b_has = bm.contains("attributes") || bm.contains("relationships")
      let r_has = rm.contains("attributes") || rm.contains("relationships")
      if b_has && r_has {
        let left : Map[String, Json] = Map([])
        let right : Map[String, Json] = Map([])
        let sections : FixedArray[String] = ["attributes", "relationships"]
        for i = 0; i < sections.length(); i = i + 1 {
          let sec = sections[i]
          match rm.get(sec) {
            Some(Object(rs)) => {
              left[sec] = match bm.get(sec) {
                Some(Object(bs)) => Json::object(bs)
                _ => Json::object(Map([]))
              }
              right[sec] = Json::object(rs)
            }
            _ => ()
          }
        }
        if right.length() > 0 {
          return (Json::object(left), Json::object(right))
        }
      }
      (b, r)
    }
    _ => (b, r)
  }
}

///|
fn collect_diff_lines(
  before : Json?,
  after : Json,
  prefix : String,
  lines : Array[String],
  depth : Int,
) -> Unit {
  if lines.length() >= APPROVAL_MAX_DIFF_LINES {
    return
  }
  if depth < 4 {
    match after {
      Object(am) => {
        let base_map : Map[String, Json]? = match before {
          Some(Object(bm)) => Some(bm)
          _ => None
        }
        if am.length() == 0 && prefix.length() == 0 {
          lines.push("(empty body)")
          return
        }
        for key, next_val in am {
          if lines.length() >= APPROVAL_MAX_DIFF_LINES {
            break
          }
          let path = if prefix.length() > 0 { prefix + "." + key } else { key }
          let prev_val : Json? = match base_map {
            Some(bm) => bm.get(key)
            None => None
          }
          let recurse = match next_val {
            Object(nm) =>
              nm.length() > 0 &&
              (match prev_val {
                None | Some(Object(_)) => true
                _ => false
              })
            _ => false
          }
          if recurse {
            collect_diff_lines(prev_val, next_val, path, lines, depth + 1)
          } else {
            match prev_val {
              None => lines.push("+ " + path + ": " + compact_diff_value(Some(next_val)))
              Some(pv) =>
                if canonical_json_stringify(pv) != canonical_json_stringify(next_val) {
                  lines.push(
                    "~ " +
                    path +
                    ": " +
                    compact_diff_value(Some(pv)) +
                    " → " +
                    compact_diff_value(Some(next_val)),
                  )
                } else {
                  lines.push(
                    "= " + path + ": " + compact_diff_value(Some(next_val)) + " (unchanged)",
                  )
                }
            }
          }
        }
        return
      }
      _ => ()
    }
  }
  let label = if prefix.length() > 0 { prefix } else { "payload" }
  match before {
    None | Some(Null) => lines.push("+ " + label + ": " + compact_diff_value(Some(after)))
    Some(bv) =>
      if canonical_json_stringify(bv) != canonical_json_stringify(after) {
        lines.push(
          "~ " +
          label +
          ": " +
          compact_diff_value(Some(bv)) +
          " → " +
          compact_diff_value(Some(after)),
        )
      } else {
        lines.push("= " + label + ": " + compact_diff_value(Some(after)) + " (unchanged)")
      }
  }
}

///|
fn is_delete_summary_key(k : String) -> Bool {
  match k {
    "id" | "type" | "name" | "title" | "key" | "slug" | "status" | "state" |
    "attributes" => true
    _ => false
  }
}

///|
#export_name("describeResourceDiffJson")
pub fn describe_resource_diff_json(
  httpMethod : String,
  hasBefore : Bool,
  beforeJson : String,
  hasBody : Bool,
  bodyJson : String,
) -> String {
  let clean_before : Json? = if hasBefore {
    match parse_json_opt(beforeJson) {
      Some(j) => Some(scrub_secrets_json_val(j, 0))
      None => None
    }
  } else {
    None
  }
  let clean_body : Json? = if hasBody {
    match parse_json_opt(bodyJson) {
      Some(j) => Some(scrub_secrets_json_val(j, 0))
      None => None
    }
  } else {
    None
  }
  let empty_body = match clean_body {
    None => true
    Some(Object(m)) => m.length() == 0
    _ => false
  }
  if ascii_to_upper(httpMethod) == "DELETE" && empty_body {
    match clean_before {
      Some(Null) | None => return "- delete target resource"
      Some(Object(bm)) => {
        let summary : Map[String, Json] = Map([])
        let mut count = 0
        for k, v in bm {
          if is_delete_summary_key(k) {
            summary[k] = v
            count = count + 1
            if count >= 6 {
              break
            }
          }
        }
        return "- delete target: " + compact_diff_value(Some(Json::object(summary)))
      }
      Some(other) => return "- delete target: " + compact_diff_value(Some(other))
    }
  }
  let body_val = match clean_body {
    None => return "(no request body)"
    Some(v) => v
  }
  let (norm_before, norm_after) : (Json?, Json) = match clean_before {
    Some(Null) | None => (None, body_val)
    Some(bv) => {
      let (nb, na) = normalize_diff_pair(bv, body_val)
      (Some(nb), na)
    }
  }
  let lines : Array[String] = []
  collect_diff_lines(norm_before, norm_after, "", lines, 0)
  if lines.length() >= APPROVAL_MAX_DIFF_LINES {
    lines.push("… (additional fields omitted in preview)")
  }
  let joined = join_strs(lines, "\n")
  if joined.length() > 0 { joined } else { "(no field changes)" }
}

///|
#export_name("buildApprovalPreviewJson")
pub fn build_approval_preview_json(
  intent : String?,
  httpMethod : String,
  reqPath : String,
  account : String?,
  digest : String?,
  hasBefore : Bool,
  beforeJson : String,
  hasBody : Bool,
  bodyJson : String,
) -> String {
  let out : Map[String, Json] = Map([])
  match intent {
    Some(s) => if s.length() > 0 { out["intent"] = Json::string(s) }
    None => ()
  }
  out["request"] = Json::string(ascii_to_upper(httpMethod) + " " + reqPath)
  match account {
    Some(s) => if s.length() > 0 { out["account"] = Json::string(s) }
    None => ()
  }
  match digest {
    Some(s) => if s.length() > 0 { out["digest"] = Json::string(slice_str(s, 0, 16) + "…") }
    None => ()
  }
  out["body"] = Json::string(
    describe_resource_diff_json(httpMethod, hasBefore, beforeJson, hasBody, bodyJson),
  )
  compact_json_stringify(Json::object(out))
}
