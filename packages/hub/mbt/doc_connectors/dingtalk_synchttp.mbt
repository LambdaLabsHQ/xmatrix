///|
priv struct DtParser {
  source : String
  len : Int
  mut at : Int
  mut tokens : Int
}

///|
priv enum DtErr {
  TooLarge
  Rejected
  Unsupported
}

///|
fn dt_err_status(err : DtErr) -> Int {
  match err {
    TooLarge => 413
    Rejected => 401
    Unsupported => 503
  }
}

///|
fn dt_err_message(err : DtErr) -> String {
  match err {
    TooLarge => "DingTalk SyncHTTP payload exceeds its bound"
    Rejected => "DingTalk SyncHTTP event was rejected"
    Unsupported => "DingTalk SyncHTTP evidence is incomplete or unsupported"
  }
}

///|
fn dt_skip_ws(p : DtParser) -> Unit {
  while p.at < p.len {
    let c = cu_at(p.source, p.at)
    if c == 32 || c == 9 || c == 13 || c == 10 {
      p.at = p.at + 1
    } else {
      break
    }
  }
}

///|
fn dt_parse_hex4(s : String, pos : Int) -> Int? {
  if pos + 4 > s.length() {
    return None
  }
  let h0 = hex_digit_val(cu_at(s, pos))
  let h1 = hex_digit_val(cu_at(s, pos + 1))
  let h2 = hex_digit_val(cu_at(s, pos + 2))
  let h3 = hex_digit_val(cu_at(s, pos + 3))
  if h0 < 0 || h1 < 0 || h2 < 0 || h3 < 0 {
    return None
  }
  Some((h0 << 12) | (h1 << 8) | (h2 << 4) | h3)
}

///|
fn dt_parse_string(p : DtParser) -> Result[String, DtErr] {
  if p.at >= p.len || cu_at(p.source, p.at) != 34 {
    return Err(Rejected)
  }
  p.at = p.at + 1
  let units : Array[Int] = []
  while true {
    if p.at >= p.len {
      return Err(Rejected)
    }
    let c = cu_at(p.source, p.at)
    if c == 34 {
      p.at = p.at + 1
      break
    }
    if c < 0x20 {
      return Err(Rejected)
    }
    if c != 92 {
      units.push(c)
      p.at = p.at + 1
      continue
    }
    p.at = p.at + 1
    if p.at >= p.len {
      return Err(Rejected)
    }
    let esc = cu_at(p.source, p.at)
    if esc == 117 {
      match dt_parse_hex4(p.source, p.at + 1) {
        Some(u) => {
          units.push(u)
          p.at = p.at + 5
        }
        None => return Err(Rejected)
      }
    } else {
      let decoded = match esc {
        34 => 34
        92 => 92
        47 => 47
        98 => 8
        102 => 12
        110 => 10
        114 => 13
        116 => 9
        _ => return Err(Rejected)
      }
      units.push(decoded)
      p.at = p.at + 1
    }
  }
  // Reject NUL, BOM, and unpaired UTF-16 surrogates.
  let sb = StringBuilder()
  let ulen = units.length()
  let mut i = 0
  while i < ulen {
    let u = units[i]
    if u == 0x0000 || u == 0xFEFF {
      return Err(Rejected)
    }
    if u >= 0xD800 && u <= 0xDBFF {
      if i + 1 >= ulen {
        return Err(Rejected)
      }
      let lo = units[i + 1]
      if lo < 0xDC00 || lo > 0xDFFF {
        return Err(Rejected)
      }
      let cp = 0x10000 + ((u - 0xD800) << 10) + (lo - 0xDC00)
      sb.write_char(Int::unsafe_to_char(cp))
      i = i + 2
    } else if u >= 0xDC00 && u <= 0xDFFF {
      return Err(Rejected)
    } else {
      sb.write_char(Int::unsafe_to_char(u))
      i = i + 1
    }
  }
  Ok(sb.to_string())
}

///|
fn dt_parse_value(p : DtParser, depth : Int) -> Result[Json, DtErr] {
  p.tokens = p.tokens + 1
  if depth > 8 || p.tokens > 4096 {
    return Err(Rejected)
  }
  dt_skip_ws(p)
  if p.at >= p.len {
    return Err(Rejected)
  }
  let c = cu_at(p.source, p.at)
  if c == 34 {
    return match dt_parse_string(p) {
      Ok(s) => Ok(Json::string(s))
      Err(e) => Err(e)
    }
  }
  if c == 123 {
    p.at = p.at + 1
    dt_skip_ws(p)
    let obj : Map[String, Json] = Map([])
    if p.at < p.len && cu_at(p.source, p.at) == 125 {
      p.at = p.at + 1
      return Ok(Json::object(obj))
    }
    for fields = 0; fields < 64; fields = fields + 1 {
      dt_skip_ws(p)
      let key = match dt_parse_string(p) {
        Ok(k) => k
        Err(e) => return Err(e)
      }
      dt_skip_ws(p)
      if p.at >= p.len || cu_at(p.source, p.at) != 58 || obj.contains(key) {
        return Err(Rejected)
      }
      p.at = p.at + 1
      let val = match dt_parse_value(p, depth + 1) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      obj[key] = val
      dt_skip_ws(p)
      if p.at >= p.len {
        return Err(Rejected)
      }
      let next = cu_at(p.source, p.at)
      p.at = p.at + 1
      if next == 125 {
        return Ok(Json::object(obj))
      }
      if next != 44 {
        return Err(Rejected)
      }
    }
    return Err(Rejected)
  }
  if c == 91 {
    p.at = p.at + 1
    dt_skip_ws(p)
    let arr : Array[Json] = []
    if p.at < p.len && cu_at(p.source, p.at) == 93 {
      p.at = p.at + 1
      return Ok(Json::array(arr))
    }
    for entries = 0; entries < 1000; entries = entries + 1 {
      let val = match dt_parse_value(p, depth + 1) {
        Ok(v) => v
        Err(e) => return Err(e)
      }
      arr.push(val)
      dt_skip_ws(p)
      if p.at >= p.len {
        return Err(Rejected)
      }
      let next = cu_at(p.source, p.at)
      p.at = p.at + 1
      if next == 93 {
        return Ok(Json::array(arr))
      }
      if next != 44 {
        return Err(Rejected)
      }
    }
    return Err(Rejected)
  }
  if starts_with_at(p.source, p.at, "true") {
    p.at = p.at + 4
    return Ok(Json::boolean(true))
  }
  if starts_with_at(p.source, p.at, "false") {
    p.at = p.at + 5
    return Ok(Json::boolean(false))
  }
  if starts_with_at(p.source, p.at, "null") {
    p.at = p.at + 4
    return Ok(Json::null())
  }
  // Strict integer token: -?(0|[1-9][0-9]*)
  let start = p.at
  if cu_at(p.source, p.at) == 45 {
    p.at = p.at + 1
  }
  if p.at >= p.len {
    return Err(Rejected)
  }
  let first = cu_at(p.source, p.at)
  if first == 48 {
    p.at = p.at + 1
  } else if first >= 49 && first <= 57 {
    p.at = p.at + 1
    while p.at < p.len && is_ascii_digit(cu_at(p.source, p.at)) {
      p.at = p.at + 1
    }
  } else {
    return Err(Rejected)
  }
  let token = sub_str(p.source, start, p.at)
  match parse_int64_strict(token) {
    Some(n) =>
      if n >= -9007199254740991L && n <= 9007199254740991L {
        Ok(Json::number(n.to_double()))
      } else {
        Err(Rejected)
      }
    None => Err(Rejected)
  }
}

///|
fn dt_structured_json_internal(source : String) -> Result[Json, DtErr] {
  if utf8_byte_length(source) > 64 * 1024 {
    return Err(TooLarge)
  }
  let p : DtParser = { source, len: source.length(), at: 0, tokens: 0 }
  let parsed = match dt_parse_value(p, 0) {
    Ok(v) => v
    Err(e) => return Err(e)
  }
  dt_skip_ws(p)
  if p.at != p.len {
    return Err(Rejected)
  }
  Ok(parsed)
}

///|
fn dt_err_json(err : DtErr) -> String {
  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(false)
  out["status"] = Json::number(dt_err_status(err).to_double())
  out["message"] = Json::string(dt_err_message(err))
  Json::object(out).stringify()
}

///|
#export_name("dingtalkStructuredJsonMbt")
pub fn dingtalk_structured_json_mbt(source : String) -> String {
  match dt_structured_json_internal(source) {
    Ok(val) => {
      let out : Map[String, Json] = Map([])
      out["ok"] = Json::boolean(true)
      out["value"] = val
      Json::object(out).stringify()
    }
    Err(e) => dt_err_json(e)
  }
}

///|
fn is_pos_digits_1_16(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 16 {
    return false
  }
  let first = cu_at(s, 0)
  if first < 49 || first > 57 {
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
fn is_dingtalk_corp(s : String) -> Bool {
  let len = s.length()
  if len < 7 || len > 128 || !starts_with_at(s, 0, "ding") {
    return false
  }
  for i = 4; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 95 || c == 45) {
      return false
    }
  }
  true
}

///|
fn is_dingtalk_member(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 64 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 95 || c == 46 || c == 64 || c == 45) {
      return false
    }
  }
  true
}

///|
fn is_printable_ascii_range(s : String, min_len : Int, max_len : Int) -> Bool {
  let len = s.length()
  if len < min_len || len > max_len {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if c < 33 || c > 126 {
      return false
    }
  }
  true
}

///|
fn dt_json_to_js_string(val : Json?) -> String {
  match val {
    None => "undefined"
    Some(Null) => "null"
    Some(True) => "true"
    Some(False) => "false"
    Some(String(s)) => s
    Some(Number(n, ..)) =>
      if is_safe_int_double(n) {
        n.to_int64().to_string()
      } else {
        n.to_string()
      }
    Some(_) => "[object Object]"
  }
}

///|
fn dt_event_time(val : Json?, now : Double) -> Result[Double, DtErr] {
  let text = dt_json_to_js_string(val)
  let len = text.length()
  if (len != 10 && len != 13) || cu_at(text, 0) < 49 || cu_at(text, 0) > 57 {
    return Err(Rejected)
  }
  for i = 1; i < len; i = i + 1 {
    if !is_ascii_digit(cu_at(text, i)) {
      return Err(Rejected)
    }
  }
  let parsed = match parse_int64_strict(text) {
    Some(n) => n.to_double()
    None => return Err(Rejected)
  }
  let at = if len == 10 { parsed * 1000.0 } else { parsed }
  if at < now - 600000.0 || at > now + 30000.0 {
    return Err(Rejected)
  }
  Ok(at)
}

///|
fn dt_parse_identifiers(
  val : Json?,
  departments : Bool,
) -> Result[Array[Json], DtErr] {
  let raw = match val {
    Some(String(s)) => s
    _ => return Err(Unsupported)
  }
  let list = match dt_structured_json_internal(raw) {
    Ok(Array(arr)) => arr
    Ok(_) => return Err(Rejected)
    Err(e) => return Err(e)
  }
  if list.length() > 1000 {
    return Err(Rejected)
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  for item in list {
    let id = match item {
      String(s) => s
      _ => return Err(Rejected)
    }
    let valid = if departments {
      is_pos_digits_1_16(id)
    } else {
      is_dingtalk_member(id)
    }
    if !valid || ascii_lower(id) == "@all" || seen.contains(id) {
      return Err(Rejected)
    }
    seen[id] = true
    out.push(Json::string(id))
  }
  Ok(out)
}

///|
fn dt_parse_safe_pos_int_str(s : String) -> Int64? {
  if !is_pos_digits_1_16(s) {
    return None
  }
  match parse_int64_strict(s) {
    Some(n) =>
      if n >= 1L && n <= 9007199254740991L { Some(n) } else { None }
    None => None
  }
}

///|
fn dt_safe_pos_int_json(val : Json?) -> Int64? {
  match val {
    Some(Number(n, ..)) =>
      if is_safe_int_double(n) && n >= 1.0 {
        Some(n.to_int64())
      } else {
        None
      }
    _ => None
  }
}

///|
#export_name("parseDingTalkSyncHttpJson")
pub fn parse_dingtalk_sync_http_json(
  source : String,
  suite_id : String,
  developer_corp_id : String,
  now : Double,
) -> String {
  if !is_pos_digits_1_16(suite_id) || !is_dingtalk_corp(developer_corp_id) {
    return dt_err_json(Unsupported)
  }
  let wrapper = match dt_structured_json_internal(source) {
    Ok(Object(m)) => m
    Ok(_) => Map([])
    Err(e) => return dt_err_json(e)
  }
  let event_type = dt_json_to_js_string(wrapper.get("EventType"))
  if event_type != "SYNC_HTTP_PUSH_HIGH" &&
    event_type != "SYNC_HTTP_PUSH_MEDIUM" {
    return dt_err_json(Rejected)
  }
  for k, _ in wrapper {
    if k != "EventType" && k != "bizData" {
      return dt_err_json(Rejected)
    }
  }
  let biz_data = match j_get_arr(wrapper, "bizData") {
    Some(arr) =>
      if arr.length() < 1 || arr.length() > 20 {
        return dt_err_json(Rejected)
      } else {
        arr
      }
    None => return dt_err_json(Rejected)
  }

  let expected_sub = suite_id + "_0"
  let seen : Map[String, Bool] = Map([])
  let events : Array[Json] = []

  for entry in biz_data {
    let row : Map[String, Json] = match entry {
      Object(m) => m
      _ => Map([])
    }
    let sub_id = match j_get_str(row, "subscribe_id") {
      Some(s) => s
      None => return dt_err_json(Rejected)
    }
    let corp_id = match j_get_str(row, "corp_id") {
      Some(s) => s
      None => return dt_err_json(Rejected)
    }
    let row_id_n = match dt_safe_pos_int_json(row.get("id")) {
      Some(n) => n
      None => return dt_err_json(Rejected)
    }
    let row_id = row_id_n.to_string()
    let biz_data_str = match j_get_str(row, "biz_data") {
      Some(s) => s
      None => return dt_err_json(Rejected)
    }
    if sub_id != expected_sub ||
      !is_dingtalk_corp(corp_id) ||
      seen.contains(row_id) {
      return dt_err_json(Rejected)
    }
    seen[row_id] = true

    let at = match dt_event_time(row.get("gmt_modified"), now) {
      Ok(v) => v
      Err(e) => return dt_err_json(e)
    }
    let event_time = format_iso_ms(at)
    let body : Map[String, Json] = match
      dt_structured_json_internal(biz_data_str) {
      Ok(Object(m)) => m
      Ok(_) => Map([])
      Err(e) => return dt_err_json(e)
    }
    let provider_id = sub_id + ":" + row_id + ":" + at.to_int64().to_string()
    let biz_id = dt_json_to_js_string(row.get("biz_id"))
    let biz_type = j_get_num(row, "biz_type")
    let sync_action = dt_json_to_js_string(body.get("syncAction"))

    if biz_type == Some(2.0) && event_type == "SYNC_HTTP_PUSH_HIGH" {
      if corp_id != developer_corp_id ||
        biz_id != suite_id ||
        sync_action != "suite_ticket" {
        return dt_err_json(Rejected)
      }
      let ticket = match j_get_str(body, "suiteTicket") {
        Some(t) =>
          if is_printable_ascii_range(t, 1, 512) {
            t
          } else {
            return dt_err_json(Rejected)
          }
        None => return dt_err_json(Rejected)
      }
      for k, _ in body {
        if k != "syncAction" && k != "suiteTicket" {
          return dt_err_json(Rejected)
        }
      }
      let ev : Map[String, Json] = Map([])
      ev["kind"] = Json::string("ticket")
      ev["ticket"] = Json::string(ticket)
      ev["eventTime"] = Json::string(event_time)
      ev["providerId"] = Json::string(provider_id)
      events.push(Json::object(ev))
      continue
    }

    if biz_type == Some(7.0) && event_type == "SYNC_HTTP_PUSH_HIGH" {
      if sync_action == "org_micro_app_stop" ||
        sync_action == "org_micro_app_restore" ||
        sync_action == "org_micro_app_remove" {
        let app_id = match dt_parse_safe_pos_int_str(biz_id) {
          Some(n) => n
          None => return dt_err_json(Rejected)
        }
        if dt_safe_pos_int_json(body.get("agentId")) is None {
          return dt_err_json(Rejected)
        }
        let ev : Map[String, Json] = Map([])
        ev["kind"] = Json::string("retirement")
        ev["corpId"] = Json::string(corp_id)
        ev["appId"] = Json::number(app_id.to_double())
        ev["eventTime"] = Json::string(event_time)
        ev["providerId"] = Json::string(provider_id)
        events.push(Json::object(ev))
        continue
      }
      if sync_action != "org_micro_app_scope_update" {
        return dt_err_json(Rejected)
      }
      let app_id = match dt_parse_safe_pos_int_str(biz_id) {
        Some(n) => n
        None => return dt_err_json(Rejected)
      }
      let agent_id = match dt_safe_pos_int_json(body.get("agentId")) {
        Some(n) => n
        None => return dt_err_json(Rejected)
      }
      match j_get_str(body, "eventId") {
        Some(s) =>
          if !is_printable_ascii_range(s, 1, 256) {
            return dt_err_json(Rejected)
          }
        None => return dt_err_json(Rejected)
      }
      match j_get_str(body, "syncSeq") {
        Some(s) =>
          if !is_printable_ascii_range(s, 1, 256) {
            return dt_err_json(Rejected)
          }
        None => return dt_err_json(Rejected)
      }
      let users = match dt_parse_identifiers(body.get("userVisibleScopes"), false) {
        Ok(u) => u
        Err(e) => return dt_err_json(e)
      }
      let depts = match dt_parse_identifiers(body.get("deptVisibleScopes"), true) {
        Ok(d) => d
        Err(e) => return dt_err_json(e)
      }
      let scope : Map[String, Json] = Map([])
      scope["corpId"] = Json::string(corp_id)
      scope["appId"] = Json::number(app_id.to_double())
      scope["agentId"] = Json::number(agent_id.to_double())
      scope["users"] = Json::array(users)
      scope["departments"] = Json::array(depts)

      let ev : Map[String, Json] = Map([])
      ev["kind"] = Json::string("visibility")
      ev["eventTime"] = Json::string(event_time)
      ev["providerId"] = Json::string(provider_id)
      ev["scope"] = Json::object(scope)
      events.push(Json::object(ev))
      continue
    }

    if biz_type == Some(4.0) && event_type == "SYNC_HTTP_PUSH_HIGH" {
      if biz_id != suite_id ||
        (sync_action != "org_suite_auth" &&
        sync_action != "org_suite_change" &&
        sync_action != "org_suite_relieve") {
        return dt_err_json(Rejected)
      }
      match j_get_obj(body, "auth_corp_info") {
        Some(company) =>
          match company.get("corpid") {
            None => ()
            Some(String(c)) =>
              if c != corp_id {
                return dt_err_json(Rejected)
              }
            Some(_) => return dt_err_json(Rejected)
          }
        None => ()
      }
      let ev : Map[String, Json] = Map([])
      ev["kind"] = Json::string("retirement")
      ev["corpId"] = Json::string(corp_id)
      ev["eventTime"] = Json::string(event_time)
      ev["providerId"] = Json::string(provider_id)
      events.push(Json::object(ev))
      continue
    }

    if biz_type == Some(13.0) && event_type == "SYNC_HTTP_PUSH_MEDIUM" {
      if !is_dingtalk_member(biz_id) ||
        ascii_lower(biz_id) == "@all" ||
        (sync_action != "user_add_org" &&
        sync_action != "user_modify_org" &&
        sync_action != "user_dept_change" &&
        sync_action != "user_role_change" &&
        sync_action != "user_active_org" &&
        sync_action != "user_leave_org") {
        return dt_err_json(Rejected)
      }
      let ev : Map[String, Json] = Map([])
      ev["kind"] = Json::string("retirement")
      ev["corpId"] = Json::string(corp_id)
      ev["eventTime"] = Json::string(event_time)
      ev["providerId"] = Json::string(provider_id)
      events.push(Json::object(ev))
      continue
    }

    return dt_err_json(Unsupported)
  }

  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["events"] = Json::array(events)
  Json::object(out).stringify()
}
