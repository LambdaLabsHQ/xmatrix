///|
/// Pure Cloud Monitoring v3 uptime check, notification channel, alert policy
/// validation/payload construction, updateMask merging, URL redaction, and row
/// formatting for `packages/hub/src/connectors/gcp-monitoring.ts`.

///|
fn is_gcp_mon_resource_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = cu_at(s, i)
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_gcp_project_id(s : String) -> Bool {
  let len = s.length()
  if len >= 6 && len <= 30 {
    let first = cu_at(s, 0)
    let last = cu_at(s, len - 1)
    if first >= 0x61 &&
      first <= 0x7A &&
      ((last >= 0x61 && last <= 0x7A) || is_ascii_digit(last)) {
      let mut ok = true
      for i = 1; i < len - 1; i = i + 1 {
        let c = cu_at(s, i)
        if !((c >= 0x61 && c <= 0x7A) || is_ascii_digit(c) || c == 0x2D) {
          ok = false
          break
        }
      }
      if ok {
        return true
      }
    }
  }
  if len >= 6 && len <= 20 {
    let first = cu_at(s, 0)
    if first >= 0x31 && first <= 0x39 {
      for i = 1; i < len; i = i + 1 {
        if !is_ascii_digit(cu_at(s, i)) {
          return false
        }
      }
      return true
    }
  }
  false
}

///|
fn is_gcp_duration(s : String) -> Int? {
  let len = s.length()
  if len < 2 || len > 7 || cu_at(s, len - 1) != 0x73 {
    return None
  }
  let num_str = sub_str(s, 0, len - 1)
  if cu_at(num_str, 0) < 0x31 || cu_at(num_str, 0) > 0x39 {
    return None
  }
  parse_uint_str(num_str)
}

///|
fn gcp_has_ascii_cc(s : String) -> Bool {
  for i = 0; i < s.length(); i = i + 1 {
    let c = cu_at(s, i)
    if c < 32 || c == 127 {
      return true
    }
  }
  false
}

///|
fn gcp_parse_display_name(v : Json?) -> String? {
  match v {
    Some(String(s)) => {
      let t = trim_str(s)
      if t.length() == 0 || s.length() > 200 || gcp_has_ascii_cc(s) {
        None
      } else {
        Some(t)
      }
    }
    _ => None
  }
}

///|
fn is_ipv4_shape(s : String) -> Bool {
  let parts = split_char(s, 0x2E)
  if parts.length() != 4 {
    return false
  }
  for p in parts {
    if p.length() == 0 {
      return false
    }
    for i = 0; i < p.length(); i = i + 1 {
      if !is_ascii_digit(cu_at(p, i)) {
        return false
      }
    }
  }
  true
}

///|
fn is_valid_uptime_host(host : String) -> Bool {
  let lower = to_ascii_lower(trim_str(host))
  if lower.length() == 0 || lower.length() > 253 {
    return false
  }
  if is_ipv4_shape(lower) {
    return is_public_ipv4(lower)
  }
  if !is_valid_domain(lower, 63) {
    return false
  }
  lower != "localhost" &&
  !lower.has_suffix(".localhost") &&
  !lower.has_suffix(".internal")
}

///|
fn is_gcp_period(s : String) -> Bool {
  s == "60s" || s == "300s" || s == "600s" || s == "900s"
}

///|
fn is_gcp_region(s : String) -> Bool {
  s == "USA" ||
  s == "USA_OREGON" ||
  s == "USA_IOWA" ||
  s == "USA_VIRGINIA" ||
  s == "EUROPE" ||
  s == "SOUTH_AMERICA" ||
  s == "ASIA_PACIFIC"
}

///|
fn is_gcp_combiner(s : String) -> Bool {
  s == "AND" || s == "OR" || s == "AND_WITH_MATCHING_RESOURCE"
}

///|
fn is_gcp_comparison(s : String) -> Bool {
  s == "COMPARISON_GT" ||
  s == "COMPARISON_GE" ||
  s == "COMPARISON_LT" ||
  s == "COMPARISON_LE" ||
  s == "COMPARISON_EQ" ||
  s == "COMPARISON_NE"
}

///|
fn is_gcp_aligner(s : String) -> Bool {
  s == "ALIGN_NONE" ||
  s == "ALIGN_DELTA" ||
  s == "ALIGN_RATE" ||
  s == "ALIGN_MEAN" ||
  s == "ALIGN_MIN" ||
  s == "ALIGN_MAX" ||
  s == "ALIGN_SUM" ||
  s == "ALIGN_COUNT" ||
  s == "ALIGN_COUNT_TRUE" ||
  s == "ALIGN_COUNT_FALSE" ||
  s == "ALIGN_FRACTION_TRUE"
}

///|
fn is_gcp_reducer(s : String) -> Bool {
  s == "REDUCE_NONE" ||
  s == "REDUCE_MEAN" ||
  s == "REDUCE_MIN" ||
  s == "REDUCE_MAX" ||
  s == "REDUCE_SUM" ||
  s == "REDUCE_COUNT" ||
  s == "REDUCE_COUNT_TRUE" ||
  s == "REDUCE_COUNT_FALSE"
}

///|
fn is_gcp_notification_channel_name(s : String) -> Bool {
  let parts = split_char(s, 0x2F)
  parts.length() == 4 &&
  parts[0] == "projects" &&
  is_gcp_project_id(parts[1]) &&
  parts[2] == "notificationChannels" &&
  is_gcp_mon_resource_id(parts[3])
}

///|
fn validate_gcp_timeout(v : Json?) -> String? {
  match v {
    Some(String(s)) =>
      match is_gcp_duration(s) {
        Some(sec) if sec >= 1 && sec <= 60 => Some(s)
        _ => None
      }
    _ => None
  }
}

///|
fn validate_gcp_regions(v : Json) -> Result[Array[String], String] {
  let arr = match v {
    Array(a) if a.length() >= 1 && a.length() <= 7 => a
    _ => return Err("selectedRegions must list 1-7 GCP uptime regions")
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in arr {
    match item {
      String(s) if is_gcp_region(s) =>
        if !seen.contains(s) {
          seen.set(s, true)
          out.push(s)
        }
      _ =>
        return Err(
          "selectedRegions entries must be one of USA, USA_OREGON, USA_IOWA, USA_VIRGINIA, EUROPE, SOUTH_AMERICA, ASIA_PACIFIC",
        )
    }
  }
  Ok(out)
}

///|
fn validate_gcp_status_codes(v : Json) -> Result[Array[Json], String] {
  let arr = match v {
    Array(a) if a.length() >= 1 && a.length() <= 10 => a
    _ =>
      return Err(
        "acceptedResponseStatusCodes must list 1-10 HTTP status codes",
      )
  }
  let codes : Array[Json] = []
  for item in arr {
    match item {
      Number(n, ..) => {
        let ni = n.to_int()
        if ni.to_double() != n || ni < 100 || ni > 599 {
          return Err("each status code must be a whole number from 100 to 599")
        }
        codes.push(Json::object(Map([("statusValue", Json::number(n))])))
      }
      _ => return Err("each status code must be a whole number from 100 to 599")
    }
  }
  Ok(codes)
}

///|
fn validate_gcp_notification_channels(v : Json) -> Result[Array[String], String] {
  let arr = match v {
    Array(a) if a.length() <= 20 => a
    _ =>
      return Err(
        "notificationChannels must list at most 20 channel resource names",
      )
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in arr {
    match item {
      String(s) if is_gcp_notification_channel_name(s) =>
        if !seen.contains(s) {
          seen.set(s, true)
          out.push(s)
        }
      _ =>
        return Err(
          "each notificationChannel must match projects/<project>/notificationChannels/<id>",
        )
    }
  }
  Ok(out)
}

///|
fn build_gcp_uptime_condition(
  check_id : String,
  duration : String,
  threshold : Double,
  comparison : String,
  display_name : String,
) -> Json {
  let filter = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\" AND metric.label.\"check_id\"=" +
    Json::string(check_id).stringify()
  Json::object(
    Map([
      ("displayName", Json::string(display_name)),
      (
        "conditionThreshold",
        Json::object(
          Map([
            ("filter", Json::string(filter)),
            ("comparison", Json::string(comparison)),
            ("thresholdValue", Json::number(threshold)),
            ("duration", Json::string(duration)),
            (
              "aggregations",
              Json::array([
                Json::object(
                  Map([
                    ("alignmentPeriod", Json::string("60s")),
                    ("perSeriesAligner", Json::string("ALIGN_NEXT_OLDER")),
                    ("crossSeriesReducer", Json::string("REDUCE_COUNT_FALSE")),
                    ("groupByFields", json_str_array(["resource.label.*"])),
                  ]),
                ),
              ]),
            ),
          ]),
        ),
      ),
    ]),
  )
}

///|
fn validate_gcp_conditions(v : Json) -> Result[Array[Json], String] {
  let arr = match v {
    Array(a) if a.length() >= 1 && a.length() <= 5 => a
    _ => return Err("conditions must list 1-5 alert conditions")
  }
  let allowed = [
    "displayName", "filter", "comparison", "thresholdValue", "duration",
    "alignmentPeriod", "perSeriesAligner", "crossSeriesReducer",
  ]
  let out : Array[Json] = []
  for entry in arr {
    let row = match entry {
      Object(o) => o
      _ => return Err("each condition must be an object")
    }
    if !has_only_keys(row, allowed) {
      return Err(
        "condition options are displayName, filter, comparison, thresholdValue, duration, alignmentPeriod, perSeriesAligner, crossSeriesReducer",
      )
    }
    let name = match gcp_parse_display_name(row.get("displayName")) {
      Some(s) => s
      None => return Err("condition.displayName must be 1-200 characters")
    }
    let filter_raw = match j_str_opt(row, "filter") {
      Some(s) if trim_str(s).length() > 0 &&
        s.length() <= 1000 &&
        !gcp_has_ascii_cc(s) => trim_str(s)
      _ =>
        return Err(
          "condition.filter must be a non-empty Monitoring filter up to 1000 characters",
        )
    }
    let comparison = j_str(row, "comparison")
    if !is_gcp_comparison(comparison) {
      return Err(
        "condition.comparison must be one of COMPARISON_GT, COMPARISON_GE, COMPARISON_LT, COMPARISON_LE, COMPARISON_EQ, COMPARISON_NE",
      )
    }
    let threshold = match j_num_opt(row, "thresholdValue") {
      Some(n) if n - n == 0.0 => n
      _ => return Err("condition.thresholdValue must be a finite number")
    }
    let duration = match j_str_opt(row, "duration") {
      Some(s) if is_gcp_duration(s) is Some(_) => s
      _ => return Err("condition.duration must be seconds like 60s or 300s")
    }
    let agg : Map[String, Json] = Map([])
    match row.get("alignmentPeriod") {
      None => ()
      Some(String(s)) if is_gcp_duration(s) is Some(_) =>
        agg.set("alignmentPeriod", Json::string(s))
      _ => return Err("condition.alignmentPeriod must be seconds like 60s")
    }
    match row.get("perSeriesAligner") {
      None => ()
      Some(String(s)) if is_gcp_aligner(s) =>
        agg.set("perSeriesAligner", Json::string(s))
      _ =>
        return Err(
          "condition.perSeriesAligner must be one of ALIGN_NONE, ALIGN_DELTA, ALIGN_RATE, ALIGN_MEAN, ALIGN_MIN, ALIGN_MAX, ALIGN_SUM, ALIGN_COUNT, ALIGN_COUNT_TRUE, ALIGN_COUNT_FALSE, ALIGN_FRACTION_TRUE",
        )
    }
    match row.get("crossSeriesReducer") {
      None => ()
      Some(String(s)) if is_gcp_reducer(s) =>
        agg.set("crossSeriesReducer", Json::string(s))
      _ =>
        return Err(
          "condition.crossSeriesReducer must be one of REDUCE_NONE, REDUCE_MEAN, REDUCE_MIN, REDUCE_MAX, REDUCE_SUM, REDUCE_COUNT, REDUCE_COUNT_TRUE, REDUCE_COUNT_FALSE",
        )
    }
    let ct : Map[String, Json] = Map([
      ("filter", Json::string(filter_raw)),
      ("comparison", Json::string(comparison)),
      ("thresholdValue", Json::number(threshold)),
      ("duration", Json::string(duration)),
    ])
    if agg.length() > 0 {
      ct.set("aggregations", Json::array([Json::object(agg)]))
    }
    out.push(
      Json::object(
        Map([
          ("displayName", Json::string(name)),
          ("conditionThreshold", Json::object(ct)),
        ]),
      ),
    )
  }
  Ok(out)
}

///|
pub fn gcp_mon_parse_create_uptime_check(
  project : String,
  raw_json : String,
) -> PlanResult {
  let raw = match parse_json_obj(raw_json) {
    Some(v) => v
    None => return plan_err(400, "options must be a JSON object")
  }
  let display_name = match gcp_parse_display_name(raw.get("displayName")) {
    Some(s) => s
    None =>
      return plan_err(
        400,
        "displayName must be 1-200 characters without control characters",
      )
  }
  let host = match j_str_opt(raw, "host") {
    Some(s) if is_valid_uptime_host(s) => to_ascii_lower(trim_str(s))
    _ =>
      return plan_err(400, "host must be a public hostname or public IPv4 address")
  }
  let protocol = match raw.get("protocol") {
    None => "https"
    Some(String(s)) => to_ascii_lower(s)
    _ => "https"
  }
  if protocol != "https" && protocol != "http" && protocol != "tcp" {
    return plan_err(400, "protocol must be https, http or tcp")
  }
  let port = match raw.get("port") {
    None => if protocol == "http" { 80 } else { 443 }
    Some(_) =>
      match j_int_opt(raw, "port") {
        Some(p) if p >= 1 && p <= 65535 => p
        _ => return plan_err(400, "port must be a whole number from 1 to 65535")
      }
  }
  let period = match raw.get("period") {
    None => "60s"
    Some(String(s)) if is_gcp_period(s) => s
    _ => return plan_err(400, "period must be one of 60s, 300s, 600s, 900s")
  }
  let timeout_val = match raw.get("timeout") {
    None => Some(Json::string("10s"))
    other => other
  }
  let timeout = match validate_gcp_timeout(timeout_val) {
    Some(s) => s
    None => return plan_err(400, "timeout must be seconds from 1s to 60s")
  }
  let config : Map[String, Json] = Map([
    ("displayName", Json::string(display_name)),
    (
      "monitoredResource",
      Json::object(
        Map([
          ("type", Json::string("uptime_url")),
          (
            "labels",
            Json::object(
              Map([
                ("project_id", Json::string(project)),
                ("host", Json::string(host)),
              ]),
            ),
          ),
        ]),
      ),
    ),
    ("period", Json::string(period)),
    ("timeout", Json::string(timeout)),
  ])
  if protocol == "tcp" {
    config.set(
      "tcpCheck",
      Json::object(Map([("port", Json::number(port.to_double()))])),
    )
  } else {
    let path = match raw.get("path") {
      None => "/"
      Some(String(s)) if str_starts_with_at(s, "/", 0) &&
        s.length() <= 500 &&
        !gcp_has_ascii_cc(s) => s
      _ =>
        return plan_err(
          400,
          "path must start with / and be at most 500 characters",
        )
    }
    let http_check : Map[String, Json] = Map([
      ("requestMethod", Json::string("GET")),
      ("path", Json::string(path)),
      ("port", Json::number(port.to_double())),
      ("useSsl", Json::boolean(protocol == "https")),
      ("validateSsl", Json::boolean(protocol == "https")),
    ])
    match raw.get("acceptedResponseStatusCodes") {
      Some(v) =>
        match validate_gcp_status_codes(v) {
          Ok(codes) =>
            http_check.set("acceptedResponseStatusCodes", Json::array(codes))
          Err(e) => return plan_err(400, e)
        }
      None => ()
    }
    config.set("httpCheck", Json::object(http_check))
  }
  match raw.get("selectedRegions") {
    Some(v) =>
      match validate_gcp_regions(v) {
        Ok(regions) => config.set("selectedRegions", json_str_array(regions))
        Err(e) => return plan_err(400, e)
      }
    None => ()
  }
  plan_ok_obj(
    Map([
      ("project", Json::string(project)),
      ("body", Json::string(Json::object(config).stringify())),
    ]),
  )
}

///|
pub fn gcp_mon_parse_update_uptime_check(
  project : String,
  id : String,
  raw_json : String,
) -> PlanResult {
  let raw = match parse_json_obj(raw_json) {
    Some(v) => v
    None => return plan_err(400, "options must be a JSON object")
  }
  let patch : Map[String, Json] = Map([])
  match raw.get("displayName") {
    Some(v) =>
      match gcp_parse_display_name(Some(v)) {
        Some(name) => patch.set("displayName", Json::string(name))
        None =>
          return plan_err(
            400,
            "displayName must be 1-200 characters without control characters",
          )
      }
    None => ()
  }
  match raw.get("port") {
    Some(_) =>
      match j_int_opt(raw, "port") {
        Some(p) if p >= 1 && p <= 65535 =>
          patch.set("port", Json::number(p.to_double()))
        _ => return plan_err(400, "port must be a whole number from 1 to 65535")
      }
    None => ()
  }
  match raw.get("path") {
    Some(String(s)) if str_starts_with_at(s, "/", 0) &&
      s.length() <= 500 &&
      !gcp_has_ascii_cc(s) => patch.set("path", Json::string(s))
    Some(_) =>
      return plan_err(400, "path must start with / and be at most 500 characters")
    None => ()
  }
  match raw.get("period") {
    Some(String(s)) if is_gcp_period(s) => patch.set("period", Json::string(s))
    Some(_) =>
      return plan_err(400, "period must be one of 60s, 300s, 600s, 900s")
    None => ()
  }
  match raw.get("timeout") {
    Some(v) =>
      match validate_gcp_timeout(Some(v)) {
        Some(t) => patch.set("timeout", Json::string(t))
        None => return plan_err(400, "timeout must be seconds from 1s to 60s")
      }
    None => ()
  }
  match raw.get("selectedRegions") {
    Some(v) =>
      match validate_gcp_regions(v) {
        Ok(regions) => patch.set("selectedRegions", json_str_array(regions))
        Err(e) => return plan_err(400, e)
      }
    None => ()
  }
  match raw.get("acceptedResponseStatusCodes") {
    Some(v) =>
      match validate_gcp_status_codes(v) {
        Ok(codes) =>
          patch.set("acceptedResponseStatusCodes", Json::array(codes))
        Err(e) => return plan_err(400, e)
      }
    None => ()
  }
  if patch.length() == 0 {
    return plan_err(400, "provide at least one field to update")
  }
  plan_ok_obj(
    Map([
      ("project", Json::string(project)),
      ("id", Json::string(id)),
      ("patch", Json::string(Json::object(patch).stringify())),
    ]),
  )
}

///|
pub fn gcp_mon_merge_update_uptime_check(
  current_json : String,
  patch_json : String,
) -> PlanResult {
  let current = parse_json_obj(current_json).unwrap_or(Map([]))
  let patch = parse_json_obj(patch_json).unwrap_or(Map([]))
  let body : Map[String, Json] = Map([])
  let mask : Array[String] = []
  match patch.get("displayName") {
    Some(v) => {
      body.set("displayName", v)
      mask.push("display_name")
    }
    None => ()
  }
  match patch.get("period") {
    Some(v) => {
      body.set("period", v)
      mask.push("period")
    }
    None => ()
  }
  match patch.get("timeout") {
    Some(v) => {
      body.set("timeout", v)
      mask.push("timeout")
    }
    None => ()
  }
  match patch.get("selectedRegions") {
    Some(v) => {
      body.set("selectedRegions", v)
      mask.push("selected_regions")
    }
    None => ()
  }
  let has_check_patch = patch.contains("port") ||
    patch.contains("path") ||
    patch.contains("acceptedResponseStatusCodes")
  if has_check_patch {
    match current.get("tcpCheck") {
      Some(Object(tcp)) => {
        if patch.contains("path") || patch.contains("acceptedResponseStatusCodes") {
          return plan_err(
            400,
            "path and acceptedResponseStatusCodes apply only to HTTP/HTTPS uptime checks",
          )
        }
        let next_tcp : Map[String, Json] = Map([])
        for k, v in tcp {
          next_tcp.set(k, v)
        }
        match patch.get("port") {
          Some(v) => next_tcp.set("port", v)
          None => ()
        }
        body.set("tcpCheck", Json::object(next_tcp))
        mask.push("tcp_check")
      }
      _ =>
        match current.get("httpCheck") {
          Some(Object(http)) => {
            let next_http : Map[String, Json] = Map([])
            for k, v in http {
              next_http.set(k, v)
            }
            match patch.get("port") {
              Some(v) => next_http.set("port", v)
              None => ()
            }
            match patch.get("path") {
              Some(v) => next_http.set("path", v)
              None => ()
            }
            match patch.get("acceptedResponseStatusCodes") {
              Some(v) => next_http.set("acceptedResponseStatusCodes", v)
              None => ()
            }
            body.set("httpCheck", Json::object(next_http))
            mask.push("http_check")
          }
          _ =>
            return plan_err(
              409,
              "Uptime check has neither httpCheck nor tcpCheck",
            )
        }
    }
  }
  plan_ok_obj(
    Map([
      ("body", Json::object(body)),
      ("mask", Json::string(join_strings(mask, ","))),
      ("maskDisplay", Json::string(join_strings(mask, ", "))),
    ]),
  )
}

///|
pub fn gcp_mon_parse_create_notification_channel(
  project : String,
  raw_json : String,
) -> PlanResult {
  let raw = match parse_json_obj(raw_json) {
    Some(v) => v
    None => return plan_err(400, "options must be a JSON object")
  }
  let typ = j_str(raw, "type")
  if typ != "webhook_tokenauth" && typ != "email" {
    return plan_err(400, "type must be webhook_tokenauth or email")
  }
  let display_name = match gcp_parse_display_name(raw.get("displayName")) {
    Some(s) => s
    None =>
      return plan_err(
        400,
        "displayName must be 1-200 characters without control characters",
      )
  }
  let enabled = match raw.get("enabled") {
    None => true
    Some(True) => true
    Some(False) => false
    Some(_) => return plan_err(400, "enabled must be a boolean")
  }
  if typ == "webhook_tokenauth" {
    if raw.contains("emailAddress") {
      return plan_err(400, "emailAddress applies only to email channels")
    }
    let use_space = j_str(raw, "target") == "xmatrix"
    if raw.contains("target") && !use_space {
      return plan_err(400, "target must be \"xmatrix\"")
    }
    if use_space && raw.contains("url") {
      return plan_err(400, "specify either target:\"xmatrix\" or url, not both")
    }
    if use_space {
      let body = Json::object(
        Map([
          ("type", Json::string(typ)),
          ("displayName", Json::string(display_name)),
          ("enabled", Json::boolean(enabled)),
          ("labels", Json::object(Map([]))),
        ]),
      ).stringify()
      return plan_ok_obj(
        Map([
          ("project", Json::string(project)),
          ("target", Json::string("xmatrix")),
          ("body", Json::string(body)),
        ]),
      )
    }
    let url = match j_str_opt(raw, "url") {
      Some(u) if u.length() <= 2000 => u
      _ =>
        return plan_err(
          400,
          "webhook_tokenauth requires target:\"xmatrix\" or a credential-free public https url",
        )
    }
    return plan_ok_obj(
      Map([
        ("project", Json::string(project)),
        ("checkPublicHttpsUrl", Json::string(url)),
        ("displayName", Json::string(display_name)),
        ("enabled", Json::boolean(enabled)),
      ]),
    )
  }
  if raw.contains("target") || raw.contains("url") {
    return plan_err(400, "target and url apply only to webhook_tokenauth channels")
  }
  let email = match j_str_opt(raw, "emailAddress") {
    Some(e) if e.length() <= 254 && is_valid_email(trim_str(e), 254) =>
      trim_str(e)
    _ => return plan_err(400, "email channel requires a valid emailAddress")
  }
  let body = Json::object(
    Map([
      ("type", Json::string(typ)),
      ("displayName", Json::string(display_name)),
      ("enabled", Json::boolean(enabled)),
      ("labels", Json::object(Map([("email_address", Json::string(email))]))),
    ]),
  ).stringify()
  plan_ok_obj(
    Map([("project", Json::string(project)), ("body", Json::string(body))]),
  )
}

///|
pub fn gcp_mon_parse_alert_policy(
  project : String,
  id : String,
  raw_json : String,
  is_update : Bool,
) -> PlanResult {
  let raw = match parse_json_obj(raw_json) {
    Some(v) => v
    None => return plan_err(400, "options must be a JSON object")
  }
  let body : Map[String, Json] = Map([])
  let mask : Array[String] = []
  match raw.get("displayName") {
    Some(v) =>
      match gcp_parse_display_name(Some(v)) {
        Some(name) => {
          body.set("displayName", Json::string(name))
          mask.push("display_name")
        }
        None =>
          return plan_err(
            400,
            "displayName must be 1-200 characters without control characters",
          )
      }
    None => if !is_update { return plan_err(400, "displayName is required") }
  }
  match raw.get("combiner") {
    Some(String(s)) if is_gcp_combiner(s) => {
      body.set("combiner", Json::string(s))
      mask.push("combiner")
    }
    Some(_) =>
      return plan_err(
        400,
        "combiner must be one of AND, OR, AND_WITH_MATCHING_RESOURCE",
      )
    None => if !is_update { body.set("combiner", Json::string("OR")) }
  }
  match raw.get("enabled") {
    Some(True) => {
      body.set("enabled", Json::boolean(true))
      mask.push("enabled")
    }
    Some(False) => {
      body.set("enabled", Json::boolean(false))
      mask.push("enabled")
    }
    Some(_) => return plan_err(400, "enabled must be a boolean")
    None => if !is_update { body.set("enabled", Json::boolean(true)) }
  }
  match raw.get("notificationChannels") {
    Some(v) =>
      match validate_gcp_notification_channels(v) {
        Ok(ch) => {
          body.set("notificationChannels", json_str_array(ch))
          mask.push("notification_channels")
        }
        Err(e) => return plan_err(400, e)
      }
    None => ()
  }
  match raw.get("documentation") {
    Some(String(doc)) if doc.length() <= 2000 => {
      body.set(
        "documentation",
        Json::object(
          Map([
            ("content", Json::string(doc)),
            ("mimeType", Json::string("text/markdown")),
          ]),
        ),
      )
      mask.push("documentation")
    }
    Some(_) =>
      return plan_err(400, "documentation must be a string up to 2000 characters")
    None => ()
  }
  match raw.get("autoClose") {
    Some(String(ac)) =>
      match is_gcp_duration(ac) {
        Some(sec) if sec >= 1800 => {
          body.set(
            "alertStrategy",
            Json::object(Map([("autoClose", Json::string(ac))])),
          )
          mask.push("alert_strategy")
        }
        _ =>
          return plan_err(
            400,
            "autoClose must be a duration in seconds of at least 1800s",
          )
      }
    Some(_) =>
      return plan_err(
        400,
        "autoClose must be a duration in seconds of at least 1800s",
      )
    None => ()
  }
  if raw.contains("uptimeCheckId") && raw.contains("conditions") {
    return plan_err(400, "specify either uptimeCheckId or conditions, not both")
  }
  if raw.contains("uptimeCheckId") {
    let check_id = match j_str_opt(raw, "uptimeCheckId") {
      Some(s) if is_gcp_mon_resource_id(s) => s
      _ => return plan_err(400, "uptimeCheckId must be a valid uptime check ID")
    }
    let duration = match raw.get("duration") {
      None => "120s"
      Some(String(s)) if is_gcp_duration(s) is Some(_) => s
      _ => return plan_err(400, "duration must be seconds like 60s or 120s")
    }
    let threshold = match raw.get("thresholdValue") {
      None => 1.0
      Some(_) =>
        match j_num_opt(raw, "thresholdValue") {
          Some(n) if n - n == 0.0 => n
          _ => return plan_err(400, "thresholdValue must be a finite number")
        }
    }
    let comparison = match raw.get("comparison") {
      None => "COMPARISON_GT"
      Some(String(s)) if is_gcp_comparison(s) => s
      _ =>
        return plan_err(
          400,
          "comparison must be one of COMPARISON_GT, COMPARISON_GE, COMPARISON_LT, COMPARISON_LE, COMPARISON_EQ, COMPARISON_NE",
        )
    }
    body.set(
      "conditions",
      Json::array([
        build_gcp_uptime_condition(
          check_id,
          duration,
          threshold,
          comparison,
          "Uptime check " + check_id + " failed",
        ),
      ]),
    )
    mask.push("conditions")
  } else if raw.contains("conditions") {
    match validate_gcp_conditions(raw.get("conditions").unwrap_or(Json::null())) {
      Ok(conds) => {
        body.set("conditions", Json::array(conds))
        mask.push("conditions")
      }
      Err(e) => return plan_err(400, e)
    }
  } else if !is_update {
    return plan_err(400, "specify uptimeCheckId or conditions")
  }
  if is_update && mask.length() == 0 {
    return plan_err(400, "provide at least one alert policy field to update")
  }
  let out : Map[String, Json] = Map([
    ("project", Json::string(project)),
    ("body", Json::string(Json::object(body).stringify())),
  ])
  if is_update {
    out.set("id", Json::string(id))
    out.set("mask", Json::string(join_strings(mask, ",")))
  }
  plan_ok_obj(out)
}

///|
pub fn gcp_mon_redact_url(raw : String) -> String {
  let value = trim_str(raw)
  if value.length() == 0 {
    return "-"
  }
  let scheme_idx = str_index_of(value, "://", 0)
  if scheme_idx <= 0 {
    return "(invalid-url)"
  }
  let scheme = to_ascii_lower(sub_str(value, 0, scheme_idx))
  let after = sub_str(value, scheme_idx + 3, value.length())
  let mut auth_end = after.length()
  for i = 0; i < after.length(); i = i + 1 {
    let c = cu_at(after, i)
    if c == 0x2F || c == 0x3F || c == 0x23 {
      auth_end = i
      break
    }
  }
  let auth = sub_str(after, 0, auth_end)
  if auth.length() == 0 {
    return "(invalid-url)"
  }
  let at = str_index_of(auth, "@", 0)
  let host_port = to_ascii_lower(
    if at >= 0 { sub_str(auth, at + 1, auth.length()) } else { auth },
  )
  let rest = sub_str(after, auth_end, after.length())
  let hash_idx = str_index_of(rest, "#", 0)
  let no_hash = if hash_idx >= 0 { sub_str(rest, 0, hash_idx) } else { rest }
  let q_idx = str_index_of(no_hash, "?", 0)
  let raw_path = if q_idx >= 0 { sub_str(no_hash, 0, q_idx) } else { no_hash }
  let has_search = q_idx >= 0 && q_idx + 1 < no_hash.length()
  let norm_path = if raw_path.length() == 0 { "/" } else { raw_path }
  let safe_path = if str_starts_with_at(
      norm_path,
      "/api/connectors/gcp/events/",
      0,
    ) {
    "/api/connectors/gcp/events/[redacted]"
  } else {
    norm_path
  }
  scheme +
  "://" +
  host_port +
  safe_path +
  (if has_search { "?[redacted]" } else { "" })
}

///|
pub fn gcp_mon_format_list_row(resource : String, row_json : String) -> String {
  let row = parse_json_obj(row_json).unwrap_or(Map([]))
  let col = fn(s : String) -> String { one_line(s, 400) }
  if resource == "uptimeCheckConfigs" {
    let host_raw = j_text(j_obj(j_obj(row, "monitoredResource"), "labels"), "host")
    let host = if host_raw.length() > 0 { host_raw } else { "-" }
    let probe = if row.contains("tcpCheck") {
      "tcp:" + j_text(j_obj(row, "tcpCheck"), "port")
    } else if row.contains("httpCheck") {
      let hc = j_obj(row, "httpCheck")
      let proto = if j_bool(hc, "useSsl") { "https" } else { "http" }
      let p = j_text(hc, "path")
      proto + ":" + j_text(hc, "port") + (if p.length() > 0 { p } else { "/" })
    } else {
      "-"
    }
    join_strings(
      [
        col(j_text(row, "name")),
        col(j_text(row, "displayName")),
        col(host),
        col(probe),
        col(j_text(row, "period")),
        col(j_text(row, "timeout")),
      ],
      "\t",
    )
  } else {
    let labels = j_obj(row, "labels")
    let url_raw = j_text(labels, "url")
    let dest = if url_raw.length() > 0 {
      gcp_mon_redact_url(url_raw)
    } else {
      let em = j_text(labels, "email_address")
      if em.length() > 0 { em } else { "-" }
    }
    let status = if j_bool_opt(row, "enabled") == Some(false) {
      "disabled"
    } else {
      "enabled"
    }
    join_strings(
      [
        col(j_text(row, "name")),
        col(j_text(row, "type")),
        col(j_text(row, "displayName")),
        col(status),
        col(dest),
      ],
      "\t",
    )
  }
}
