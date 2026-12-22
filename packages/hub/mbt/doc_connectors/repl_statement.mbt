///|
let max_repl_input_chars : Int = 32000

///|
let max_repl_scrub_depth : Int = 24

///|
fn is_forbidden_object_key(key : String) -> Bool {
  key == "__proto__" || key == "constructor" || key == "prototype"
}

///|
fn is_http_method(upper : String) -> Bool {
  upper == "GET" ||
  upper == "POST" ||
  upper == "PUT" ||
  upper == "PATCH" ||
  upper == "DELETE"
}

///|
fn is_base_envelope_key(key : String) -> Bool {
  match key {
    "path"
    | "query"
    | "body"
    | "variables"
    | "operationName"
    | "select"
    | "intent"
    | "digest"
    | "snapshot"
    | "size"
    | "contentType" => true
    _ => false
  }
}

///|
fn is_digest_hex64(s : String) -> Bool {
  if s.length() != 64 {
    return false
  }
  for i = 0; i < 64; i = i + 1 {
    let c = cu_at(s, i)
    if !((c >= 48 && c <= 57) || (c >= 97 && c <= 102)) {
      return false
    }
  }
  true
}

///|
fn find_forbidden_key_in_json(val : Json, depth : Int) -> String? {
  if depth > max_repl_scrub_depth {
    return Some("__depth__")
  }
  match val {
    Array(arr) => {
      for item in arr {
        match find_forbidden_key_in_json(item, depth + 1) {
          Some(k) => return Some(k)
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
        match find_forbidden_key_in_json(child, depth + 1) {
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
fn has_secret_substring(key : String) -> Bool {
  let low = ascii_lower(key)
  let patterns = [
    "password", "privatekey", "private_key", "authorization", "cookie",
    "secret", "apikey", "api_key", "apitoken", "api_token", "accesstoken",
    "access_token", "refreshtoken", "refresh_token", "authtoken", "auth_token",
    "bottoken", "bot_token", "integrationtoken", "integration_token",
    "oauthtoken", "oauth_token", "demoaccountname", "demoaccountpassword",
  ]
  for pat in patterns {
    if index_of_str(low, pat, 0) >= 0 {
      return true
    }
  }
  false
}

///|
fn has_secret_key_in_json(val : Json, depth : Int) -> Bool {
  if depth > max_repl_scrub_depth {
    return false
  }
  match val {
    Array(arr) => {
      for item in arr {
        if has_secret_key_in_json(item, depth + 1) {
          return true
        }
      }
      false
    }
    Object(m) => {
      for k, child in m {
        if is_forbidden_object_key(k) ||
          has_secret_substring(k) ||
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
fn decode_utf8_bytes(bytes : Array[Int]) -> String {
  let sb = StringBuilder()
  let n = bytes.length()
  let mut i = 0
  while i < n {
    let b0 = bytes[i]
    if b0 < 0x80 {
      sb.write_char(Int::unsafe_to_char(b0))
      i = i + 1
    } else if (b0 & 0xE0) == 0xC0 &&
      i + 1 < n &&
      (bytes[i + 1] & 0xC0) == 0x80 {
      let cp = ((b0 & 0x1F) << 6) | (bytes[i + 1] & 0x3F)
      if cp >= 0x80 {
        sb.write_char(Int::unsafe_to_char(cp))
      } else {
        sb.write_char('\u{FFFD}')
      }
      i = i + 2
    } else if (b0 & 0xF0) == 0xE0 &&
      i + 2 < n &&
      (bytes[i + 1] & 0xC0) == 0x80 &&
      (bytes[i + 2] & 0xC0) == 0x80 {
      let cp = ((b0 & 0x0F) << 12) |
        ((bytes[i + 1] & 0x3F) << 6) |
        (bytes[i + 2] & 0x3F)
      if cp >= 0x800 && !(cp >= 0xD800 && cp <= 0xDFFF) {
        sb.write_char(Int::unsafe_to_char(cp))
      } else {
        sb.write_char('\u{FFFD}')
      }
      i = i + 3
    } else if (b0 & 0xF8) == 0xF0 &&
      i + 3 < n &&
      (bytes[i + 1] & 0xC0) == 0x80 &&
      (bytes[i + 2] & 0xC0) == 0x80 &&
      (bytes[i + 3] & 0xC0) == 0x80 {
      let cp = ((b0 & 0x07) << 18) |
        ((bytes[i + 1] & 0x3F) << 12) |
        ((bytes[i + 2] & 0x3F) << 6) |
        (bytes[i + 3] & 0x3F)
      if cp >= 0x10000 && cp <= 0x10FFFF {
        sb.write_char(Int::unsafe_to_char(cp))
      } else {
        sb.write_char('\u{FFFD}')
      }
      i = i + 4
    } else {
      sb.write_char('\u{FFFD}')
      i = i + 1
    }
  }
  sb.to_string()
}

///|
fn decode_form_component(s : String) -> String {
  let len = s.length()
  let mut needs_decode = false
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c == 43 || c == 37 {
      needs_decode = true
      break
    }
  }
  if !needs_decode {
    return s
  }
  let sb = StringBuilder()
  let mut i = 0
  while i < len {
    let c = cu_at(s, i)
    if c == 43 {
      sb.write_char(' ')
      i = i + 1
    } else if c == 37 && i + 2 < len {
      let bytes : Array[Int] = []
      while i + 2 < len && cu_at(s, i) == 37 {
        let h0 = hex_digit_val(cu_at(s, i + 1))
        let h1 = hex_digit_val(cu_at(s, i + 2))
        if h0 >= 0 && h1 >= 0 {
          bytes.push((h0 << 4) | h1)
          i = i + 3
        } else {
          break
        }
      }
      if bytes.length() > 0 {
        sb.write_string(decode_utf8_bytes(bytes))
      } else {
        sb.write_char('%')
        i = i + 1
      }
    } else {
      sb.write_string(sub_str(s, i, i + 1))
      i = i + 1
    }
  }
  sb.to_string()
}

///|
fn starts_with_alpha_colon_slash(s : String) -> Bool {
  let len = s.length()
  let mut i = 0
  while i < len && is_ascii_alpha(cu_at(s, i)) {
    i = i + 1
  }
  i > 0 && i + 1 < len && cu_at(s, i) == 58 && cu_at(s, i + 1) == 47
}

///|
fn repl_err_json(msg : String) -> String {
  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(false)
  out["error"] = Json::string(msg)
  Json::object(out).stringify()
}

///|
priv struct ReplTargetParsed {
  raw : String
  account : String?
  http_method : String?
  resource : String
  inline_query : Array[(String, String)]
}

///|
fn parse_repl_target_internal(
  raw_target : String,
  allow_account_prefix : Bool,
) -> Result[ReplTargetParsed, String] {
  let trimmed = js_trim(raw_target)
  let q_index = index_of_char(trimmed, 63, 0)
  let head = if q_index >= 0 { sub_str(trimmed, 0, q_index) } else { trimmed }
  let raw_query = if q_index >= 0 {
    sub_str(trimmed, q_index + 1, trimmed.length())
  } else {
    ""
  }
  let inline_query : Array[(String, String)] = []
  if raw_query.length() > 0 {
    let qlen = raw_query.length()
    let mut start = 0
    while start <= qlen {
      let amp = index_of_char(raw_query, 38, start)
      let seg_end = if amp < 0 { qlen } else { amp }
      if seg_end > start {
        let seg = sub_str(raw_query, start, seg_end)
        let eq = index_of_char(seg, 61, 0)
        let key = decode_form_component(
          if eq >= 0 { sub_str(seg, 0, eq) } else { seg },
        )
        let value = if eq >= 0 {
          decode_form_component(sub_str(seg, eq + 1, seg.length()))
        } else {
          ""
        }
        if key.length() == 0 || is_forbidden_object_key(key) {
          return Err("Invalid query parameter \"" + key + "\"")
        }
        inline_query.push((key, value))
      }
      if amp < 0 {
        break
      }
      start = amp + 1
    }
  }
  let mut cursor = head
  let mut account : String? = None
  let mut http_method : String? = None
  if allow_account_prefix {
    let colon = index_of_char(cursor, 58, 0)
    if colon > 0 {
      let candidate = sub_str(cursor, 0, colon)
      let rest = sub_str(cursor, colon + 1, cursor.length())
      if !is_http_method(ascii_upper(candidate)) &&
        (starts_with_at(rest, 0, "/") || starts_with_alpha_colon_slash(rest)) {
        account = Some(candidate)
        cursor = rest
      }
    }
  }
  if starts_with_alpha_colon_slash(cursor) {
    let colon = index_of_char(cursor, 58, 0)
    let raw_method = sub_str(cursor, 0, colon)
    let upper = ascii_upper(raw_method)
    if !is_http_method(upper) {
      return Err("Unsupported HTTP method \"" + raw_method + "\"")
    }
    http_method = Some(upper)
    cursor = sub_str(cursor, colon + 1, cursor.length())
  }
  Ok({ raw: trimmed, account, http_method, resource: cursor, inline_query })
}

///|
fn repl_target_to_json(t : ReplTargetParsed) -> Json {
  let out : Map[String, Json] = Map([])
  out["raw"] = Json::string(t.raw)
  match t.account {
    Some(a) => out["account"] = Json::string(a)
    None => ()
  }
  match t.http_method {
    Some(m) => out["method"] = Json::string(m)
    None => ()
  }
  out["resource"] = Json::string(t.resource)
  let iq : Array[Json] = []
  for pair in t.inline_query {
    iq.push(Json::array([Json::string(pair.0), Json::string(pair.1)]))
  }
  out["inlineQuery"] = Json::array(iq)
  Json::object(out)
}

///|
#export_name("parseReplTargetJson")
pub fn parse_repl_target_json(
  raw_target : String,
  allow_account_prefix : Bool,
) -> String {
  match parse_repl_target_internal(raw_target, allow_account_prefix) {
    Ok(t) => {
      let out : Map[String, Json] = Map([])
      out["ok"] = Json::boolean(true)
      out["target"] = repl_target_to_json(t)
      Json::object(out).stringify()
    }
    Err(msg) => repl_err_json(msg)
  }
}

///|
fn is_modifier_key_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 95 || c == 46 || c == 45
}

///|
priv enum ModifierLineResult {
  NotModifierLine
  Modifiers(Array[(String, String)])
  ModifierError(String)
}

///|
fn parse_modifier_line_internal(line : String) -> ModifierLineResult {
  let trimmed = js_trim(line)
  let len = trimmed.length()
  if len == 0 {
    return Modifiers([])
  }
  let first = cu_at(trimmed, 0)
  if first == 123 || first == 91 {
    return NotModifierLine
  }
  let out : Array[(String, String)] = []
  let seen : Map[String, Bool] = Map([])
  let mut i = 0
  while i < len {
    while i < len && is_js_space(cu_at(trimmed, i)) {
      i = i + 1
    }
    if i >= len {
      break
    }
    let key_start = i
    while i < len && is_modifier_key_char(cu_at(trimmed, i)) {
      i = i + 1
    }
    let key = sub_str(trimmed, key_start, i)
    if key.length() == 0 || i >= len || cu_at(trimmed, i) != 61 {
      return NotModifierLine
    }
    if is_forbidden_object_key(key) {
      return ModifierError("Invalid modifier \"" + key + "\"")
    }
    if seen.contains(key) {
      return ModifierError("Duplicate modifier \"" + key + "\"")
    }
    i = i + 1
    let value = if i < len && (cu_at(trimmed, i) == 34 || cu_at(trimmed, i) == 39) {
      let quote = cu_at(trimmed, i)
      i = i + 1
      let sb = StringBuilder()
      while i < len && cu_at(trimmed, i) != quote {
        if cu_at(trimmed, i) == 92 && i + 1 < len {
          i = i + 1
          let esc = cu_at(trimmed, i)
          if esc == 110 {
            sb.write_char('\n')
          } else if esc == 116 {
            sb.write_char('\t')
          } else {
            sb.write_string(sub_str(trimmed, i, i + 1))
          }
        } else {
          sb.write_string(sub_str(trimmed, i, i + 1))
        }
        i = i + 1
      }
      if i >= len || cu_at(trimmed, i) != quote {
        return ModifierError("Unterminated quoted value for modifier \"" + key + "\"")
      }
      i = i + 1
      if i < len && !is_js_space(cu_at(trimmed, i)) {
        return ModifierError("Expected whitespace after quoted modifier \"" + key + "\"")
      }
      sb.to_string()
    } else {
      let val_start = i
      while i < len && !is_js_space(cu_at(trimmed, i)) {
        i = i + 1
      }
      sub_str(trimmed, val_start, i)
    }
    seen[key] = true
    out.push((key, value))
  }
  Modifiers(out)
}

///|
#export_name("parseModifierLineJson")
pub fn parse_modifier_line_json(line : String) -> String {
  let out : Map[String, Json] = Map([])
  match parse_modifier_line_internal(line) {
    NotModifierLine => {
      out["ok"] = Json::boolean(true)
      out["present"] = Json::boolean(false)
      Json::object(out).stringify()
    }
    Modifiers(pairs) => {
      let obj : Map[String, Json] = Map([])
      for pair in pairs {
        obj[pair.0] = Json::string(pair.1)
      }
      out["ok"] = Json::boolean(true)
      out["present"] = Json::boolean(true)
      out["modifiers"] = Json::object(obj)
      Json::object(out).stringify()
    }
    ModifierError(msg) => repl_err_json(msg)
  }
}

///|
fn parse_json_checked(raw : String, label : String) -> Result[Json, String] {
  let parsed = match parse_json_opt(raw) {
    Some(v) => v
    None => return Err(label + " must be valid JSON")
  }
  match find_forbidden_key_in_json(parsed, 0) {
    Some("__depth__") => Err("Input JSON is too deeply nested")
    Some(bad) => Err("Invalid object field \"" + bad + "\"")
    None => Ok(parsed)
  }
}

///|
fn find_graphql_divider(s : String) -> (Int, Int)? {
  let len = s.length()
  let mut i = 0
  while i < len {
    let start = i
    let mut pos = i
    if cu_at(s, pos) == 13 && pos + 1 < len && cu_at(s, pos + 1) == 10 {
      pos = pos + 2
    } else if cu_at(s, pos) == 10 {
      pos = pos + 1
    } else {
      i = i + 1
      continue
    }
    if starts_with_at(s, pos, "---") {
      pos = pos + 3
      if pos < len && cu_at(s, pos) == 13 && pos + 1 < len && cu_at(s, pos + 1) == 10 {
        return Some((start, pos + 2))
      } else if pos < len && cu_at(s, pos) == 10 {
        return Some((start, pos + 1))
      }
    }
    i = i + 1
  }
  None
}

///|
#export_name("parseReplStatementJson")
pub fn parse_repl_statement_json(
  target_raw : String,
  text : String,
  allow_account_prefix : Bool,
  is_graphql : Bool,
  extra_envelope_keys_json : String,
  require_intent : Bool,
  require_digest : Bool,
  allow_credentials_in_body : Bool,
) -> String {
  if text.length() > max_repl_input_chars {
    return repl_err_json(
      "Command input exceeds " + max_repl_input_chars.to_string() + " characters",
    )
  }
  let target = match parse_repl_target_internal(target_raw, allow_account_prefix) {
    Ok(t) => t
    Err(msg) => return repl_err_json(msg)
  }
  let query : Map[String, Json] = Map([])
  for pair in target.inline_query {
    let k = pair.0
    let v = pair.1
    match query.get(k) {
      None => query[k] = Json::string(v)
      Some(Array(existing)) => {
        let next : Array[Json] = []
        for item in existing {
          next.push(item)
        }
        next.push(Json::string(v))
        query[k] = Json::array(next)
      }
      Some(existing) => query[k] = Json::array([existing, Json::string(v)])
    }
  }

  let extra_keys : Array[String] = []
  let extra_key_set : Map[String, Bool] = Map([])
  match parse_json_opt(extra_envelope_keys_json) {
    Some(Array(arr)) =>
      for item in arr {
        if item is String(s) {
          extra_keys.push(s)
          extra_key_set[s] = true
        }
      }
    _ => ()
  }

  let raw_text = js_trim(text)
  let mut path_params : Map[String, Json]? = None
  let mut body : Json? = None
  let mut raw_body_text : String? = None
  let mut variables : Map[String, Json]? = None
  let mut snapshot : Json? = None
  let mut raw_select : Json? = None
  let mut raw_intent : Json? = None
  let mut raw_digest : Json? = None
  let mut raw_op_name : Json? = None
  let extra_envelope : Map[String, Json] = Map([])

  if raw_text.length() > 0 {
    let mut whole_envelope : Map[String, Json]? = None
    if cu_at(raw_text, 0) == 123 {
      match parse_json_checked(raw_text, "JSON body") {
        Ok(Object(cand)) => {
          let mut all_allowed = true
          for k, _ in cand {
            if !is_base_envelope_key(k) && !extra_key_set.contains(k) {
              all_allowed = false
              break
            }
          }
          if all_allowed {
            whole_envelope = Some(cand)
          }
        }
        _ => ()
      }
    }

    match whole_envelope {
      Some(env) => {
        match env.get("path") {
          None => ()
          Some(Object(pm)) => path_params = Some(pm)
          Some(_) => return repl_err_json("path must be a JSON object")
        }
        match env.get("query") {
          None => ()
          Some(String(qstr)) =>
            if is_graphql {
              raw_body_text = Some(qstr)
            } else {
              return repl_err_json("query must be a JSON object")
            }
          Some(Object(qm)) =>
            for k, v in qm {
              query[k] = v
            }
          Some(_) =>
            return repl_err_json(
              if is_graphql {
                "query must be a GraphQL string"
              } else {
                "query must be a JSON object"
              },
            )
        }
        match env.get("body") {
          Some(v) => body = Some(v)
          None => ()
        }
        match env.get("variables") {
          None => ()
          Some(Object(vm)) => variables = Some(vm)
          Some(_) => return repl_err_json("variables must be a JSON object")
        }
        raw_op_name = env.get("operationName")
        snapshot = env.get("snapshot")
        raw_select = env.get("select")
        raw_intent = env.get("intent")
        raw_digest = env.get("digest")
        for ek in extra_keys {
          match env.get(ek) {
            Some(v) => extra_envelope[ek] = v
            None => ()
          }
        }
      }
      None => {
        let nl = index_of_char(raw_text, 10, 0)
        let first_line = if nl < 0 { raw_text } else { sub_str(raw_text, 0, nl) }
        let rest_lines = if nl < 0 {
          ""
        } else {
          js_trim(sub_str(raw_text, nl + 1, raw_text.length()))
        }
        let payload_text = match parse_modifier_line_internal(first_line) {
          ModifierError(msg) => return repl_err_json(msg)
          NotModifierLine => raw_text
          Modifiers(pairs) => {
            for pair in pairs {
              let k = pair.0
              let v = pair.1
              if k == "select" {
                raw_select = Some(Json::string(v))
              } else if k == "intent" {
                raw_intent = Some(Json::string(v))
              } else if k == "digest" {
                raw_digest = Some(Json::string(v))
              } else if k == "operationName" {
                raw_op_name = Some(Json::string(v))
              } else if starts_with_at(k, 0, "query.") {
                let qk = sub_str(k, 6, k.length())
                if qk.length() == 0 || is_forbidden_object_key(qk) {
                  return repl_err_json("Invalid query modifier \"" + k + "\"")
                }
                query[qk] = Json::string(v)
              } else if extra_key_set.contains(k) {
                extra_envelope[k] = Json::string(v)
              } else {
                return repl_err_json(
                  "Unknown REPL modifier \"" +
                  k +
                  "\" (use select=..., intent=\"...\", digest=..., or query.<name>=...)",
                )
              }
            }
            rest_lines
          }
        }
        if payload_text.length() > 0 {
          if is_graphql {
            match find_graphql_divider(payload_text) {
              Some((div_start, div_end)) => {
                raw_body_text = Some(js_trim(sub_str(payload_text, 0, div_start)))
                let vars_raw = js_trim(
                  sub_str(payload_text, div_end, payload_text.length()),
                )
                match parse_json_checked(vars_raw, "GraphQL variables") {
                  Ok(Object(vm)) => variables = Some(vm)
                  Ok(_) =>
                    return repl_err_json(
                      "GraphQL variables after --- must be a JSON object",
                    )
                  Err(msg) => return repl_err_json(msg)
                }
              }
              None => raw_body_text = Some(payload_text)
            }
          } else {
            match parse_json_checked(payload_text, "Request body") {
              Ok(v) => body = Some(v)
              Err(msg) => return repl_err_json(msg)
            }
          }
        }
      }
    }
  }

  let select : String? = match raw_select {
    None => None
    Some(String(s)) => {
      let t = js_trim(s)
      if t.length() == 0 {
        return repl_err_json("select must be a non-empty projection string")
      }
      Some(t)
    }
    Some(_) =>
      return repl_err_json("select must be a non-empty projection string")
  }
  let intent : String? = match raw_intent {
    None => None
    Some(String(s)) => {
      let t = js_trim(s)
      if t.length() == 0 || t.length() > 240 {
        return repl_err_json(
          "intent must be a 1-240 character summary of the change",
        )
      }
      Some(t)
    }
    Some(_) =>
      return repl_err_json(
        "intent must be a 1-240 character summary of the change",
      )
  }
  let digest : String? = match raw_digest {
    None => None
    Some(String(s)) =>
      if !is_digest_hex64(s) {
        return repl_err_json(
          "digest must be the 64-character SHA-256 hex returned by plan",
        )
      } else {
        Some(s)
      }
    Some(_) =>
      return repl_err_json(
        "digest must be the 64-character SHA-256 hex returned by plan",
      )
  }
  let operation_name : String? = match raw_op_name {
    None => None
    Some(String(s)) => {
      let t = js_trim(s)
      if t.length() == 0 {
        return repl_err_json("operationName must be non-empty text")
      }
      Some(t)
    }
    Some(_) => return repl_err_json("operationName must be non-empty text")
  }

  if require_intent && intent is None {
    return repl_err_json(
      "Include intent=\"<short human summary>\" so the approval card and receipt state what this write does",
    )
  }
  if require_digest && digest is None {
    return repl_err_json(
      "Run the matching plan command first and supply its digest=<sha256>",
    )
  }
  if !allow_credentials_in_body {
    let has_secret = has_secret_key_in_json(Json::object(query), 0) ||
      (match path_params {
        Some(pm) => has_secret_key_in_json(Json::object(pm), 0)
        None => false
      }) ||
      (match body {
        Some(b) => has_secret_key_in_json(b, 0)
        None => false
      }) ||
      (match variables {
        Some(vm) => has_secret_key_in_json(Json::object(vm), 0)
        None => false
      })
    if has_secret {
      return repl_err_json(
        "Credentials and secret fields cannot be supplied through connector commands",
      )
    }
  }

  let stmt : Map[String, Json] = Map([])
  stmt["target"] = repl_target_to_json(target)
  match path_params {
    Some(pm) => stmt["pathParams"] = Json::object(pm)
    None => ()
  }
  stmt["query"] = Json::object(query)
  match body {
    Some(b) => stmt["body"] = b
    None => ()
  }
  match raw_body_text {
    Some(t) => stmt["rawBodyText"] = Json::string(t)
    None => ()
  }
  match variables {
    Some(vm) => stmt["variables"] = Json::object(vm)
    None => ()
  }
  match operation_name {
    Some(op) => stmt["operationName"] = Json::string(op)
    None => ()
  }
  match snapshot {
    Some(sn) => stmt["snapshot"] = sn
    None => ()
  }
  match select {
    Some(s) => stmt["select"] = Json::string(s)
    None => ()
  }
  match intent {
    Some(it) => stmt["intent"] = Json::string(it)
    None => ()
  }
  match digest {
    Some(d) => stmt["digest"] = Json::string(d)
    None => ()
  }
  stmt["extraEnvelope"] = Json::object(extra_envelope)

  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["statement"] = Json::object(stmt)
  Json::object(out).stringify()
}
