///|
let max_eval_depth : Int = 6

///|
let max_eval_list_items : Int = 100

///|
let max_eval_record_keys : Int = 64

///|
let max_eval_string_chars : Int = 4000

///|
priv struct EvalBoundState {
  mut truncated : Bool
}

///|
fn bound_eval_string(raw : String, state : EvalBoundState) -> String {
  if raw.length() <= max_eval_string_chars {
    return raw
  }
  state.truncated = true
  sub_str(raw, 0, max_eval_string_chars) + "\u{2026}"
}

///|
fn norn_val_to_plain_json(
  val : Json,
  depth : Int,
  state : EvalBoundState,
) -> Json {
  if depth > max_eval_depth {
    state.truncated = true
    return Json::string(sub_str(norn_value_show(val), 0, 120))
  }
  let m = match j_obj(val) {
    Some(o) => o
    None => return Json::null()
  }
  let typ = match j_get_str(m, "type") {
    Some(t) => t
    None => return Json::null()
  }
  match typ {
    "unit" => Json::null()
    "bool" => Json::boolean(j_get_bool(m, "value").unwrap_or(false))
    "int" => {
      let raw = j_get_str(m, "value").unwrap_or("0")
      match parse_int64_str(raw) {
        Some(n) =>
          if n >= -9007199254740991L && n <= 9007199254740991L {
            Json::number(n.to_double())
          } else {
            Json::string(raw)
          }
        None => Json::string(raw)
      }
    }
    "float" => {
      let raw = j_get_str(m, "value").unwrap_or("0")
      match parse_double_str(raw) {
        Some(n) =>
          if !n.is_nan() && !n.is_inf() {
            Json::number(n)
          } else {
            Json::string(raw)
          }
        None => Json::string(raw)
      }
    }
    "string" =>
      Json::string(bound_eval_string(j_get_str(m, "value").unwrap_or(""), state))
    "time" => {
      let ms = match j_get_str(m, "value") {
        Some(raw) => parse_double_str(raw).unwrap_or(0.0)
        None => 0.0
      }
      Json::string(format_iso_ms(ms))
    }
    "duration"
    | "participant"
    | "ref"
    | "closure"
    | "builtin"
    | "request"
    | "source" => Json::string(norn_value_show(val))
    "opaque" =>
      match m.get("value") {
        Some(inner) => norn_val_to_plain_json(inner, depth + 1, state)
        None => Json::null()
      }
    "list" | "tuple" => {
      let vals = j_get_arr(m, "values").unwrap_or([])
      let total = vals.length()
      let limit = if total > max_eval_list_items {
        state.truncated = true
        max_eval_list_items
      } else {
        total
      }
      let out : Array[Json] = []
      for i = 0; i < limit; i = i + 1 {
        out.push(norn_val_to_plain_json(vals[i], depth + 1, state))
      }
      Json::array(out)
    }
    "record" => {
      let fields = j_get_obj(m, "fields").unwrap_or(Map([]))
      let out : Map[String, Json] = Map([])
      let mut count = 0
      for k, v in fields {
        if count >= max_eval_record_keys {
          state.truncated = true
          break
        }
        out[k] = norn_val_to_plain_json(v, depth + 1, state)
        count = count + 1
      }
      Json::object(out)
    }
    "variant" => {
      let name = j_get_str(m, "name").unwrap_or("")
      let args = j_get_arr(m, "args").unwrap_or([])
      if name == "None" && args.length() == 0 {
        return Json::null()
      }
      if name == "Some" && args.length() == 1 {
        return norn_val_to_plain_json(args[0], depth + 1, state)
      }
      if args.length() == 0 {
        return Json::string(name)
      }
      let out : Map[String, Json] = Map([])
      if args.length() == 1 {
        out[name] = norn_val_to_plain_json(args[0], depth + 1, state)
      } else {
        let arr : Array[Json] = []
        for a in args {
          arr.push(norn_val_to_plain_json(a, depth + 1, state))
        }
        out[name] = Json::array(arr)
      }
      Json::object(out)
    }
    _ => Json::null()
  }
}

///|
fn norn_value_to_evaluated_value_obj(raw : Json) -> Json {
  let val = unwrap_answered_json(raw)
  let state : EvalBoundState = { truncated: false }
  let plain = norn_val_to_plain_json(val, 0, state)
  let type_label = compact_type_label(val)
  let m = j_obj(val).unwrap_or(Map([]))
  let typ = j_get_str(m, "type").unwrap_or("opaque")
  let kind = match typ {
    "float" => "number"
    "closure" | "builtin" | "request" | "source" => "opaque"
    _ => typ
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string(kind)
  out["typeLabel"] = Json::string(type_label)
  out["value"] = plain
  if typ == "variant" {
    out["variantName"] = Json::string(j_get_str(m, "name").unwrap_or(""))
  }
  if typ == "list" {
    out["totalItems"] = Json::number(
      j_get_arr(m, "values").unwrap_or([]).length().to_double(),
    )
  }
  if state.truncated {
    out["truncated"] = Json::boolean(true)
  }
  Json::object(out)
}

///|
#export_name("nornValueToEvaluatedValueJson")
pub fn norn_value_to_evaluated_value_json(raw_value_json : String) -> String {
  match parse_json_opt(raw_value_json) {
    Some(val) => norn_value_to_evaluated_value_obj(val).stringify()
    None => "{\"kind\":\"opaque\",\"typeLabel\":\"\",\"value\":null}"
  }
}

///|
fn summarize_norn_value_shape_val(val : Json) -> String? {
  let m = match j_obj(val) {
    Some(o) => o
    None => return None
  }
  let typ = match j_get_str(m, "type") {
    Some(t) => t
    None => return None
  }
  if typ == "variant" && j_get_str(m, "name") == Some("Prepared") {
    return Some("approved")
  }
  if typ == "record" {
    let fields = j_get_obj(m, "fields").unwrap_or(Map([]))
    let body = match fields.get("body") {
      Some(b) => Some(b)
      None =>
        match fields.get("before") {
          Some(b) => Some(b)
          None => fields.get("rows")
        }
    }
    match body {
      Some(b) =>
        if j_obj(b) is Some(bm) {
          let bt = j_get_str(bm, "type").unwrap_or("")
          if bt == "list" {
            return Some(
              "list<" +
              j_get_arr(bm, "values").unwrap_or([]).length().to_string() +
              ">",
            )
          }
          if bt == "record" {
            return Some(
              "record(" +
              j_get_obj(bm, "fields").unwrap_or(Map([])).length().to_string() +
              ")",
            )
          }
          if bt == "unit" {
            return Some("empty")
          }
          return Some(bt)
        }
      None => ()
    }
    match fields.get("digest") {
      Some(Null) | None => ()
      Some(_) => return Some("planned")
    }
    return Some("ok")
  }
  let lbl = compact_type_label(val)
  if lbl.length() > 0 {
    Some(lbl)
  } else {
    None
  }
}

///|
#export_name("summarizeNornValueShapeJson")
pub fn summarize_norn_value_shape_json(reply_value_json : String) -> String {
  match parse_json_opt(reply_value_json) {
    Some(val) => summarize_norn_value_shape_val(val).unwrap_or("")
    None => ""
  }
}

///|
fn is_ident_start(c : Int) -> Bool {
  is_ascii_alpha(c) || c == 95
}

///|
#export_name("extractActionBindingsJson")
pub fn extract_action_bindings_json(source : String) -> String {
  let out : Array[Json] = []
  let len = source.length()
  let mut i = 0
  while i + 3 <= len {
    if starts_with_at(source, i, "let") &&
      (i == 0 || !is_word_char(cu_at(source, i - 1))) {
      let mut p = i + 3
      let ws_start = p
      while p < len && is_js_space(cu_at(source, p)) {
        p = p + 1
      }
      if p > ws_start && p < len && is_ident_start(cu_at(source, p)) {
        let name_start = p
        p = p + 1
        while p < len && is_word_char(cu_at(source, p)) && p - name_start < 40 {
          p = p + 1
        }
        let binding = sub_str(source, name_start, p)
        // Optional type annotation `(?:\s*:[^=]+)?`
        let mut q = p
        while q < len && is_js_space(cu_at(source, q)) {
          q = q + 1
        }
        if q < len && cu_at(source, q) == 58 {
          q = q + 1
          let type_start = q
          while q < len && cu_at(source, q) != 61 {
            q = q + 1
          }
          if q > type_start {
            p = q
          }
        }
        while p < len && is_js_space(cu_at(source, p)) {
          p = p + 1
        }
        if p < len && cu_at(source, p) == 61 {
          p = p + 1
          while p < len && is_js_space(cu_at(source, p)) {
            p = p + 1
          }
          if starts_with_at(source, p, "Actions.") {
            p = p + 8
            let verb_opt : String? = if starts_with_at(source, p, "read") &&
              (p + 4 == len || !is_word_char(cu_at(source, p + 4))) {
              p = p + 4
              Some("read")
            } else if starts_with_at(source, p, "prepare") &&
              (p + 7 == len || !is_word_char(cu_at(source, p + 7))) {
              p = p + 7
              Some("prepare")
            } else if starts_with_at(source, p, "perform") &&
              (p + 7 == len || !is_word_char(cu_at(source, p + 7))) {
              p = p + 7
              Some("perform")
            } else {
              None
            }
            if verb_opt is Some(verb) {
              let entry : Map[String, Json] = Map([])
              entry["verb"] = Json::string(verb)
              entry["binding"] = Json::string(binding)
              out.push(Json::object(entry))
              i = p
              continue
            }
          }
        }
      }
    }
    i = i + 1
  }
  Json::array(out).stringify()
}

///|
fn is_forbidden_key(k : String) -> Bool {
  k == "__proto__" || k == "constructor" || k == "prototype"
}

///|
fn is_http_method_upper(s : String) -> Bool {
  s == "GET" || s == "POST" || s == "PUT" || s == "PATCH" || s == "DELETE"
}

///|
fn starts_with_method_colon_slash(s : String) -> Bool {
  let len = s.length()
  let mut i = 0
  while i < len && is_ascii_alpha(cu_at(s, i)) {
    i = i + 1
  }
  i > 0 && i + 1 < len && cu_at(s, i) == 58 && cu_at(s, i + 1) == 47
}

///|
fn parse_repl_target_simple(raw_target : String) -> (String?, String)? {
  let trimmed = js_trim(raw_target)
  let q_idx = index_of_char(trimmed, 63, 0)
  let head = if q_idx >= 0 { sub_str(trimmed, 0, q_idx) } else { trimmed }
  if q_idx >= 0 {
    let raw_query = sub_str(trimmed, q_idx + 1, trimmed.length())
    if raw_query.length() > 0 {
      // Validate query keys are non-empty and not forbidden
      let mut pos = 0
      let qlen = raw_query.length()
      while pos < qlen {
        let amp = index_of_char(raw_query, 38, pos)
        let part_end = if amp >= 0 { amp } else { qlen }
        let part = sub_str(raw_query, pos, part_end)
        if part.length() > 0 {
          let eq = index_of_char(part, 61, 0)
          let key = if eq >= 0 { sub_str(part, 0, eq) } else { part }
          if key.length() == 0 || is_forbidden_key(key) {
            return None
          }
        }
        if amp < 0 {
          break
        }
        pos = amp + 1
      }
    }
  }
  let mut cursor = head
  let mut account : String? = None
  let colon = index_of_char(cursor, 58, 0)
  if colon > 0 {
    let candidate = sub_str(cursor, 0, colon)
    let rest = sub_str(cursor, colon + 1, cursor.length())
    if !is_http_method_upper(ascii_upper(candidate)) &&
      (starts_with_at(rest, 0, "/") || starts_with_method_colon_slash(rest)) {
      account = Some(candidate)
      cursor = rest
    }
  }
  let mut http_method : String? = None
  if starts_with_method_colon_slash(cursor) {
    let c2 = index_of_char(cursor, 58, 0)
    let m_raw = sub_str(cursor, 0, c2)
    let upper = ascii_upper(m_raw)
    if !is_http_method_upper(upper) {
      return None
    }
    http_method = Some(upper)
    cursor = sub_str(cursor, c2 + 1, cursor.length())
  }
  let final_target = match account {
    Some(acc) => acc + ":" + cursor
    None => cursor
  }
  Some((http_method, final_target))
}

///|
fn is_modifier_key_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 95 || c == 46 || c == 45
}

///|
fn parse_modifier_line_simple(line : String) -> Map[String, String]? {
  let trimmed = js_trim(line)
  if trimmed.length() == 0 {
    return Some(Map([]))
  }
  if starts_with_at(trimmed, 0, "{") || starts_with_at(trimmed, 0, "[") {
    return None
  }
  let out : Map[String, String] = Map([])
  let len = trimmed.length()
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
      return None
    }
    if is_forbidden_key(key) || out.contains(key) {
      return None
    }
    i = i + 1
    let val_sb = StringBuilder()
    if i < len && (cu_at(trimmed, i) == 34 || cu_at(trimmed, i) == 39) {
      let quote = cu_at(trimmed, i)
      i = i + 1
      while i < len && cu_at(trimmed, i) != quote {
        if cu_at(trimmed, i) == 92 && i + 1 < len {
          i = i + 1
          let esc = cu_at(trimmed, i)
          if esc == 110 {
            val_sb.write_char('\n')
          } else if esc == 116 {
            val_sb.write_char('\t')
          } else {
            val_sb.write_string(sub_str(trimmed, i, i + 1))
          }
        } else {
          val_sb.write_string(sub_str(trimmed, i, i + 1))
        }
        i = i + 1
      }
      if i >= len || cu_at(trimmed, i) != quote {
        return None
      }
      i = i + 1
      if i < len && !is_js_space(cu_at(trimmed, i)) {
        return None
      }
    } else {
      let val_start = i
      while i < len && !is_js_space(cu_at(trimmed, i)) {
        i = i + 1
      }
      val_sb.write_string(sub_str(trimmed, val_start, i))
    }
    out[key] = val_sb.to_string()
  }
  Some(out)
}

///|
fn read_record_string_field(input : Json?, key : String) -> String? {
  match input {
    Some(Object(m)) =>
      if j_get_str(m, "type") == Some("record") {
        match j_get_obj(m, "fields") {
          Some(fields) =>
            match fields.get(key) {
              Some(Object(fm)) =>
                if j_get_str(fm, "type") == Some("string") {
                  let trimmed = js_trim(j_get_str(fm, "value").unwrap_or(""))
                  if trimmed.length() > 0 {
                    Some(trimmed)
                  } else {
                    None
                  }
                } else {
                  None
                }
              _ => None
            }
          None => None
        }
      } else {
        None
      }
    _ => None
  }
}

///|
#export_name("extractAppRequestEffectJson")
pub fn extract_app_request_effect_json(
  request_json : String,
  app_name : String,
  has_binding : Bool,
  binding : String,
) -> String {
  let req = match parse_json_opt(request_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let action = match j_get_obj(req, "action") {
    Some(a) => a
    None => return ""
  }
  let verb = match j_get_str(req, "verb") {
    Some(v) =>
      if v == "read" || v == "prepare" || v == "perform" {
        v
      } else {
        return ""
      }
    None => return ""
  }
  let app_id = j_get_str(action, "app").unwrap_or("")
  let action_name = j_get_str(action, "name").unwrap_or("")
  let input_val = action.get("input")
  let raw_target = read_record_string_field(input_val, "target")
  let raw_text = read_record_string_field(input_val, "text").unwrap_or("")
  let mut http_method : String? = None
  let mut target = raw_target
  match raw_target {
    Some(rt) =>
      match parse_repl_target_simple(rt) {
        Some((m_opt, t_str)) => {
          http_method = m_opt
          target = Some(t_str)
        }
        None => target = Some(rt)
      }
    None => ()
  }
  if http_method is None {
    if action_name == "api_read" {
      http_method = Some("GET")
    } else if action_name == "graphql_read" {
      http_method = Some("QUERY")
    } else if action_name == "graphql_plan" || action_name == "graphql_write" {
      http_method = Some("MUTATION")
    } else if action_name == "mcp_read" {
      http_method = Some("MCP")
    } else if action_name == "mcp_write" {
      http_method = Some("MCP WRITE")
    }
  }
  let mut select_opt : String? = None
  let mut intent_opt : String? = None
  let lines = split_lines_crlf(raw_text)
  let first_line = if lines.length() > 0 { js_trim(lines[0]) } else { "" }
  if first_line.length() > 0 &&
    !starts_with_at(first_line, 0, "{") &&
    !starts_with_at(first_line, 0, "[") {
    if parse_modifier_line_simple(first_line) is Some(mods) {
      match mods.get("select") {
        Some(s) =>
          if s.length() > 0 {
            select_opt = Some(sub_str(s, 0, 160))
          }
        None => ()
      }
      match mods.get("intent") {
        Some(s) =>
          if s.length() > 0 {
            intent_opt = Some(sub_str(s, 0, 160))
          }
        None => ()
      }
    }
  }
  let shape_opt : String? = match j_get_obj(req, "reply") {
    Some(rm) =>
      if j_get_str(rm, "tag") == Some("Answered") {
        match rm.get("value") {
          Some(rv) => summarize_norn_value_shape_val(rv)
          None => None
        }
      } else {
        None
      }
    None => None
  }
  let out : Map[String, Json] = Map([])
  out["appId"] = Json::string(app_id)
  out["appName"] = Json::string(app_name)
  out["action"] = Json::string(action_name)
  out["verb"] = Json::string(verb)
  if has_binding && binding.length() > 0 {
    out["binding"] = Json::string(binding)
  }
  if http_method is Some(hm) {
    out["method"] = Json::string(hm)
  }
  if target is Some(t) {
    out["target"] = Json::string(sub_str(t, 0, 200))
  }
  if select_opt is Some(s) {
    out["select"] = Json::string(s)
  }
  if intent_opt is Some(s) {
    out["intent"] = Json::string(s)
  }
  if shape_opt is Some(s) {
    out["shape"] = Json::string(s)
  }
  if verb == "read" {
    out["private"] = Json::boolean(true)
  }
  Json::object(out).stringify()
}
