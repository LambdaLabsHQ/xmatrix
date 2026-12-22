///|
/// Pure Google AdMob validation, report option parsing, request body building,
/// arbitrary-precision micros formatting, totals aggregation, and table
/// formatting for `packages/hub/src/connectors/actions/google-admob.ts`.

///|
const ADMOB_MAX_ROWS : Int = 250

///|
const ADMOB_MAX_DAYS : Int = 1095

///|
fn is_digits_between(s : String, min_len : Int, max_len : Int) -> Bool {
  let len = s.length()
  if len < min_len || len > max_len {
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
fn is_admob_prefixed_id(value : String, sep : Int) -> Bool {
  if !str_starts_with_at(value, "ca-app-pub-", 0) {
    return false
  }
  let rest = sub_str(value, 11, value.length())
  let parts = split_char(rest, sep)
  parts.length() == 2 &&
  is_digits_between(parts[0], 6, 24) &&
  is_digits_between(parts[1], 6, 20)
}

///|
pub fn admob_valid_app_id(value : String) -> Bool {
  is_admob_prefixed_id(value, 0x7E) // '~'
}

///|
pub fn admob_valid_ad_unit_id(value : String) -> Bool {
  is_admob_prefixed_id(value, 0x2F) // '/'
}

///|
fn admob_is_time_dim(d : String) -> Bool {
  d == "DATE" || d == "MONTH" || d == "WEEK"
}

///|
fn admob_dimension_lookup(report_type : String, key : String) -> String {
  match key {
    "date" => "DATE"
    "month" => "MONTH"
    "week" => "WEEK"
    "app" => "APP"
    "ad_unit" => "AD_UNIT"
    "format" => "FORMAT"
    "platform" => "PLATFORM"
    "country" => "COUNTRY"
    "os_version" => "MOBILE_OS_VERSION"
    "sdk_version" => "GMA_SDK_VERSION"
    "app_version" => "APP_VERSION_NAME"
    "serving_restriction" => "SERVING_RESTRICTION"
    "ad_type" => if report_type == "network" { "AD_TYPE" } else { "" }
    "ad_source" => if report_type == "mediation" { "AD_SOURCE" } else { "" }
    "ad_source_instance" =>
      if report_type == "mediation" { "AD_SOURCE_INSTANCE" } else { "" }
    "mediation_group" =>
      if report_type == "mediation" { "MEDIATION_GROUP" } else { "" }
    _ => ""
  }
}

///|
fn admob_dimension_keys_list(report_type : String) -> String {
  let common = "date, month, week, app, ad_unit, format, platform, country, os_version, sdk_version, app_version, serving_restriction"
  if report_type == "mediation" {
    common + ", ad_source, ad_source_instance, mediation_group"
  } else {
    common + ", ad_type"
  }
}

///|
fn parse_bounded_int(
  raw : String?,
  fallback : Int,
  min_v : Int,
  max_v : Int,
  name : String,
) -> Result[Int, String] {
  let s = match raw {
    Some(v) => v
    None => return Ok(fallback)
  }
  match parse_uint_str(s) {
    Some(n) if n >= min_v && n <= max_v => Ok(n)
    _ =>
      Err(
        name +
        " is a whole number from " +
        min_v.to_string() +
        " to " +
        max_v.to_string(),
      )
  }
}

///|
pub fn admob_parse_report_options(input : String) -> PlanResult {
  let words = split_ws(input)
  let mut include_count = 0
  let filtered : Array[String] = []
  for w in words {
    if w == "include_today" {
      include_count = include_count + 1
    } else {
      filtered.push(w)
    }
  }
  if include_count > 1 {
    return plan_err(400, "include_today is given at most once")
  }
  let include_today = include_count == 1
  let usage = "use [type=network|mediation] [by=date,app,…|none] [days=1-1095 | start=YYYY-MM-DD end=YYYY-MM-DD] [limit=1-250] [app=ca-app-pub-…~…] [ad_unit=ca-app-pub-…/…] [platform=android|ios] [include_today]"
  let options = match
    parse_keyed_options(
      join_strings(filtered, " "),
      [
        "type", "by", "days", "start", "end", "limit", "app", "ad_unit",
        "platform",
      ],
      usage,
    ) {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  let report_type = to_ascii_lower(options.get("type").unwrap_or("network"))
  if report_type != "network" && report_type != "mediation" {
    return plan_err(400, "type is network or mediation")
  }
  let by = options.get("by").unwrap_or("date")
  let dimensions : Array[String] = []
  if by != "none" {
    let names = split_char(by, 0x2C)
    if names.length() > 3 {
      return plan_err(
        400,
        "by is none or up to three of " +
        admob_dimension_keys_list(report_type),
      )
    }
    let seen : Map[String, Bool] = Map([])
    for name in names {
      let mapped = admob_dimension_lookup(report_type, name)
      if mapped.length() == 0 || seen.contains(name) {
        return plan_err(
          400,
          "by is none or up to three of " +
          admob_dimension_keys_list(report_type),
        )
      }
      seen.set(name, true)
      dimensions.push(mapped)
    }
  }
  let mut time_dims = 0
  for d in dimensions {
    if admob_is_time_dim(d) {
      time_dims = time_dims + 1
    }
  }
  if time_dims > 1 {
    return plan_err(400, "specify at most one time dimension (date, month or week)")
  }
  let start_opt = options.get("start")
  let end_opt = options.get("end")
  let has_start = match start_opt {
    Some(_) => true
    None => false
  }
  let has_end = match end_opt {
    Some(_) => true
    None => false
  }
  if has_start != has_end {
    return plan_err(400, "provide both start=YYYY-MM-DD and end=YYYY-MM-DD")
  }
  if has_start && (options.contains("days") || include_today) {
    return plan_err(
      400,
      "start/end cannot be combined with days or include_today",
    )
  }
  match (start_opt, end_opt) {
    (Some(s), Some(e)) => {
      let (sy, sm, sd) = match parse_iso_ymd(s) {
        Some(v) => v
        None =>
          return plan_err(400, "start and end must be valid YYYY-MM-DD dates")
      }
      let (ey, em, ed) = match parse_iso_ymd(e) {
        Some(v) => v
        None =>
          return plan_err(400, "start and end must be valid YYYY-MM-DD dates")
      }
      let span = ymd_to_days(ey, em, ed) - ymd_to_days(sy, sm, sd) + 1
      if span < 1 {
        return plan_err(400, "end date must be on or after start date")
      }
      if span > ADMOB_MAX_DAYS {
        return plan_err(
          400,
          "date range cannot exceed " + ADMOB_MAX_DAYS.to_string() + " days",
        )
      }
    }
    _ => ()
  }
  let days = match
    parse_bounded_int(options.get("days"), 7, 1, ADMOB_MAX_DAYS, "days") {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  let limit = match
    parse_bounded_int(options.get("limit"), 50, 1, ADMOB_MAX_ROWS, "limit") {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  let app = options.get("app")
  match app {
    Some(v) if !admob_valid_app_id(v) =>
      return plan_err(
        400,
        "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789",
      )
    _ => ()
  }
  let ad_unit = options.get("ad_unit")
  match ad_unit {
    Some(v) if !admob_valid_ad_unit_id(v) =>
      return plan_err(
        400,
        "ad_unit is an AdMob ad unit ID such as ca-app-pub-1234567890/0123456789",
      )
    _ => ()
  }
  let platform = match options.get("platform") {
    None => ""
    Some(raw_p) => {
      let lp = to_ascii_lower(raw_p)
      if lp == "android" {
        "Android"
      } else if lp == "ios" {
        "iOS"
      } else {
        return plan_err(400, "platform is android or ios")
      }
    }
  }
  let out : Map[String, Json] = Map([
    ("type", Json::string(report_type)),
    ("dimensions", json_str_array(dimensions)),
    ("days", Json::number(days.to_double())),
    ("limit", Json::number(limit.to_double())),
    ("includeToday", Json::boolean(include_today)),
  ])
  match (start_opt, end_opt) {
    (Some(s), Some(e)) => {
      out.set("start", Json::string(s))
      out.set("end", Json::string(e))
    }
    _ => ()
  }
  match app {
    Some(v) => out.set("app", Json::string(v))
    None => ()
  }
  match ad_unit {
    Some(v) => out.set("adUnit", Json::string(v))
    None => ()
  }
  if platform.length() > 0 {
    out.set("platform", Json::string(platform))
  }
  plan_ok_obj(out)
}

///|
fn admob_metrics_list(
  report_type : String,
  dimensions : Array[String],
) -> Array[String] {
  if report_type == "mediation" {
    return [
      "ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR",
      "OBSERVED_ECPM", "AD_REQUESTS", "MATCHED_REQUESTS", "MATCH_RATE",
    ]
  }
  let mut has_ad_type = false
  for d in dimensions {
    if d == "AD_TYPE" {
      has_ad_type = true
      break
    }
  }
  if has_ad_type {
    [
      "ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR",
      "MATCHED_REQUESTS", "SHOW_RATE",
    ]
  } else {
    [
      "ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "IMPRESSION_CTR",
      "IMPRESSION_RPM", "AD_REQUESTS", "MATCHED_REQUESTS", "MATCH_RATE",
      "SHOW_RATE",
    ]
  }
}

///|
fn json_to_str_array(arr : Array[Json]) -> Array[String] {
  let out : Array[String] = []
  for item in arr {
    match item {
      String(s) => out.push(s)
      _ => ()
    }
  }
  out
}

///|
pub fn admob_report_metrics(options_json : String) -> FixedArray[String] {
  let m = match parse_json_obj(options_json) {
    Some(v) => v
    None => Map([])
  }
  str_array_to_fixed(
    admob_metrics_list(j_str(m, "type"), json_to_str_array(j_arr(m, "dimensions"))),
  )
}

///|
fn ymd_to_json(y : Int, m : Int, d : Int) -> Json {
  Json::object(
    Map([
      ("year", Json::number(y.to_double())),
      ("month", Json::number(m.to_double())),
      ("day", Json::number(d.to_double())),
    ]),
  )
}

///|
pub fn admob_build_report_body(
  options_json : String,
  start : String,
  end : String,
  time_zone : String,
) -> String {
  let m = match parse_json_obj(options_json) {
    Some(v) => v
    None => return "{}"
  }
  let report_type = j_str(m, "type")
  let dimensions = json_to_str_array(j_arr(m, "dimensions"))
  let metrics = admob_metrics_list(report_type, dimensions)
  let filters : Array[Json] = []
  let add_filter = fn(dim : String, val : String) {
    if val.length() > 0 {
      filters.push(
        Json::object(
          Map([
            ("dimension", Json::string(dim)),
            (
              "matchesAny",
              Json::object(Map([("values", json_str_array([val]))])),
            ),
          ]),
        ),
      )
    }
  }
  add_filter("APP", j_str(m, "app"))
  add_filter("AD_UNIT", j_str(m, "adUnit"))
  add_filter("PLATFORM", j_str(m, "platform"))
  let sort_cond = if dimensions.length() > 0 && admob_is_time_dim(dimensions[0]) {
    Json::object(
      Map([
        ("dimension", Json::string(dimensions[0])),
        ("order", Json::string("DESCENDING")),
      ]),
    )
  } else {
    Json::object(
      Map([
        ("metric", Json::string("ESTIMATED_EARNINGS")),
        ("order", Json::string("DESCENDING")),
      ]),
    )
  }
  let (sy, sm, sd) = parse_iso_ymd(start).unwrap_or((1970, 1, 1))
  let (ey, em, ed) = parse_iso_ymd(end).unwrap_or((1970, 1, 1))
  let spec : Map[String, Json] = Map([
    (
      "dateRange",
      Json::object(
        Map([
          ("startDate", ymd_to_json(sy, sm, sd)),
          ("endDate", ymd_to_json(ey, em, ed)),
        ]),
      ),
    ),
    ("metrics", json_str_array(metrics)),
    ("sortConditions", Json::array([sort_cond])),
    ("maxReportRows", Json::number(j_int_opt(m, "limit").unwrap_or(50).to_double())),
    ("timeZone", Json::string(time_zone)),
  ])
  if dimensions.length() > 0 {
    spec.set("dimensions", json_str_array(dimensions))
  }
  if filters.length() > 0 {
    spec.set("dimensionFilters", Json::array(filters))
  }
  Json::object(Map([("reportSpec", Json::object(spec))])).stringify()
}

///|
fn is_signed_int_str(raw : String) -> Bool {
  let len = raw.length()
  if len == 0 {
    return false
  }
  let start = if cu_at(raw, 0) == 0x2D { 1 } else { 0 }
  if start >= len {
    return false
  }
  for i = start; i < len; i = i + 1 {
    if !is_ascii_digit(cu_at(raw, i)) {
      return false
    }
  }
  true
}

///|
/// Exact conversion of arbitrarily large integer micros string to decimal string.
pub fn admob_format_micros(raw : String) -> String {
  if !is_signed_int_str(raw) {
    return cell_str(raw, 300)
  }
  let negative = cu_at(raw, 0) == 0x2D
  let raw_digits = if negative { sub_str(raw, 1, raw.length()) } else { raw }
  // Strip leading zeros
  let mut start = 0
  while start < raw_digits.length() - 1 && cu_at(raw_digits, start) == 0x30 {
    start = start + 1
  }
  let digits = sub_str(raw_digits, start, raw_digits.length())
  let is_zero = digits == "0"
  let dlen = digits.length()
  let (whole, frac_raw) = if dlen <= 6 {
    let sb = StringBuilder()
    for i = 0; i < 6 - dlen; i = i + 1 {
      sb.write_char('0')
    }
    sb.write_string(digits)
    ("0", sb.to_string())
  } else {
    (sub_str(digits, 0, dlen - 6), sub_str(digits, dlen - 6, dlen))
  }
  let mut frac_end = frac_raw.length()
  while frac_end > 2 && cu_at(frac_raw, frac_end - 1) == 0x30 {
    frac_end = frac_end - 1
  }
  let frac = sub_str(frac_raw, 0, frac_end)
  (if negative && !is_zero { "-" } else { "" }) + whole + "." + frac
}

///|
fn admob_format_rate(value : Double) -> String {
  let iv = value.to_int64()
  if iv.to_double() == value {
    return iv.to_string()
  }
  let s = format_fixed(value, 4)
  let mut end = s.length()
  while end > 0 && cu_at(s, end - 1) == 0x30 {
    end = end - 1
  }
  if end > 0 && cu_at(s, end - 1) == 0x2E {
    end = end - 1
  }
  sub_str(s, 0, end)
}

///|
fn json_val_to_raw_str(v : Json) -> String {
  match v {
    String(s) => s
    Number(n, repr~) =>
      match repr {
        Some(r) => r
        None => n.to_string()
      }
    _ => ""
  }
}

///|
fn admob_format_metric_cell(entry : Json) -> String {
  let metric = match entry {
    Object(o) => o
    _ => return ""
  }
  match metric.get("microsValue") {
    Some(v) => return admob_format_micros(json_val_to_raw_str(v))
    None => ()
  }
  match metric.get("integerValue") {
    Some(v) => return cell_str(json_val_to_raw_str(v), 300)
    None => ()
  }
  match j_num_opt(metric, "doubleValue") {
    Some(n) => admob_format_rate(n)
    None => ""
  }
}

///|
fn admob_format_dim_cell(dim : String, entry : Json) -> String {
  let cell_obj = match entry {
    Object(o) => o
    _ => return ""
  }
  let value = cell_str(j_str(cell_obj, "value"), 300)
  let label = cell_str(j_str(cell_obj, "displayLabel"), 300)
  if (dim == "DATE" || dim == "WEEK") && is_digits_between(value, 8, 8) {
    return sub_str(value, 0, 4) +
      "-" +
      sub_str(value, 4, 6) +
      "-" +
      sub_str(value, 6, 8)
  }
  if dim == "MONTH" && is_digits_between(value, 6, 6) {
    return sub_str(value, 0, 4) + "-" + sub_str(value, 4, 6)
  }
  if label.length() > 0 && value.length() > 0 && label != value {
    return label + " (" + value + ")"
  }
  if label.length() > 0 { label } else { value }
}

///|
fn parse_int64_strict(s : String) -> Int64? {
  if !is_signed_int_str(s) {
    return None
  }
  let neg = cu_at(s, 0) == 0x2D
  let start = if neg { 1 } else { 0 }
  let mut acc : Int64 = 0L
  for i = start; i < s.length(); i = i + 1 {
    acc = acc * 10L + (cu_at(s, i) - 0x30).to_int64()
  }
  Some(if neg { -acc } else { acc })
}

///|
fn admob_build_total_row(
  dimensions : Array[String],
  metrics : Array[String],
  rows : Array[Map[String, Json]],
) -> Array[String]? {
  if rows.length() < 2 {
    return None
  }
  let mut earnings_micros : Int64 = 0L
  let mut has_earnings = false
  let sums : Map[String, Int64] = Map([])
  for row in rows {
    let mv = j_obj(row, "metricValues")
    let earn_obj = j_obj(mv, "ESTIMATED_EARNINGS")
    match earn_obj.get("microsValue") {
      Some(v) =>
        match parse_int64_strict(json_val_to_raw_str(v)) {
          Some(n) => {
            earnings_micros = earnings_micros + n
            has_earnings = true
          }
          None => ()
        }
      None => ()
    }
    for name in ["IMPRESSIONS", "CLICKS", "AD_REQUESTS", "MATCHED_REQUESTS"] {
      let mobj = j_obj(mv, name)
      match mobj.get("integerValue") {
        Some(v) =>
          match parse_int64_strict(json_val_to_raw_str(v)) {
            Some(n) => sums.set(name, sums.get(name).unwrap_or(0L) + n)
            None => ()
          }
        None => ()
      }
    }
  }
  let out : Array[String] = ["TOTAL"]
  for i = 1; i < dimensions.length(); i = i + 1 {
    out.push("")
  }
  let impressions = sums.get("IMPRESSIONS")
  let clicks = sums.get("CLICKS")
  let ad_requests = sums.get("AD_REQUESTS")
  let matched = sums.get("MATCHED_REQUESTS")
  for metric in metrics {
    let val = if metric == "ESTIMATED_EARNINGS" {
      if has_earnings { admob_format_micros(earnings_micros.to_string()) } else { "" }
    } else if metric == "IMPRESSIONS" ||
      metric == "CLICKS" ||
      metric == "AD_REQUESTS" ||
      metric == "MATCHED_REQUESTS" {
      match sums.get(metric) {
        Some(n) => n.to_string()
        None => ""
      }
    } else if metric == "IMPRESSION_CTR" {
      match (clicks, impressions) {
        (Some(c), Some(im)) if im > 0L =>
          admob_format_rate(c.to_double() / im.to_double())
        _ => ""
      }
    } else if metric == "IMPRESSION_RPM" || metric == "OBSERVED_ECPM" {
      match impressions {
        Some(im) if has_earnings && im > 0L =>
          admob_format_micros((earnings_micros * 1000L / im).to_string())
        _ => ""
      }
    } else if metric == "MATCH_RATE" {
      match (matched, ad_requests) {
        (Some(mr), Some(ar)) if ar > 0L =>
          admob_format_rate(mr.to_double() / ar.to_double())
        _ => ""
      }
    } else if metric == "SHOW_RATE" {
      match (impressions, matched) {
        (Some(im), Some(mr)) if mr > 0L =>
          admob_format_rate(im.to_double() / mr.to_double())
        _ => ""
      }
    } else {
      ""
    }
    out.push(val)
  }
  Some(out)
}

///|
pub fn admob_parse_list_adunits(raw : String) -> PlanResult {
  let options = match
    parse_keyed_options(
      raw,
      ["app"],
      "use @googleadmob:list_adunits:<pub-…> [app=ca-app-pub-…~…]",
    ) {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  match options.get("app") {
    Some(app) =>
      if admob_valid_app_id(app) {
        plan_ok_obj(Map([("app", Json::string(app))]))
      } else {
        plan_err(
          400,
          "app is an AdMob app ID such as ca-app-pub-1234567890~0123456789",
        )
      }
    None => plan_ok("{}")
  }
}

///|
pub fn admob_format_accounts(result_json : String) -> PlanResult {
  let m = match parse_json_obj(result_json) {
    Some(v) => v
    None => return plan_err(502, "Google did not return an AdMob account list")
  }
  let arr = match m.get("account") {
    None => []
    Some(Array(a)) => a
    _ => return plan_err(502, "Google did not return an AdMob account list")
  }
  let lines : Array[String] = []
  let limit = if arr.length() < ADMOB_MAX_ROWS {
    arr.length()
  } else {
    ADMOB_MAX_ROWS
  }
  for i = 0; i < limit; i = i + 1 {
    match arr[i] {
      Object(acc) =>
        lines.push(
          join_strings(
            [
              cell_str(j_str(acc, "name"), 300),
              cell_str(j_str(acc, "publisherId"), 300),
              cell_str(j_str(acc, "reportingTimeZone"), 300),
              cell_str(j_str(acc, "currencyCode"), 300),
            ],
            "\t",
          ),
        )
      _ => lines.push("\t\t\t")
    }
  }
  let body = if lines.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "(no AdMob accounts for the connected Google account)"
  }
  plan_ok(
    "AdMob accounts (name, publisher id, reporting time zone, currency):\n" +
    quote_retrieved_text(body, 0),
  )
}

///|
pub fn admob_format_apps(account : String, result_json : String) -> PlanResult {
  let m = match parse_json_obj(result_json) {
    Some(v) => v
    None => return plan_err(502, "Google did not return an AdMob app list")
  }
  let arr = match m.get("apps") {
    None => []
    Some(Array(a)) => a
    _ => return plan_err(502, "Google did not return an AdMob app list")
  }
  let lines : Array[String] = []
  let limit = if arr.length() < ADMOB_MAX_ROWS {
    arr.length()
  } else {
    ADMOB_MAX_ROWS
  }
  for i = 0; i < limit; i = i + 1 {
    match arr[i] {
      Object(app) => {
        let linked = j_obj(app, "linkedAppInfo")
        let manual = j_obj(app, "manualAppInfo")
        let linked_name = cell_str(j_str(linked, "displayName"), 300)
        let display_name = if linked_name.length() > 0 {
          linked_name
        } else {
          cell_str(j_str(manual, "displayName"), 300)
        }
        lines.push(
          join_strings(
            [
              cell_str(j_str(app, "appId"), 300),
              cell_str(j_str(app, "platform"), 300),
              display_name,
              cell_str(j_str(linked, "appStoreId"), 300),
              cell_str(j_str(app, "appApprovalState"), 300),
            ],
            "\t",
          ),
        )
      }
      _ => lines.push("\t\t\t\t")
    }
  }
  let body = if lines.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "(no AdMob apps for this account)"
  }
  plan_ok(
    "AdMob apps for " +
    account +
    " (app id, platform, display name, store id, approval state):\n" +
    quote_retrieved_text(body, 0),
  )
}

///|
pub fn admob_format_adunits(
  account : String,
  app_filter : String,
  result_json : String,
) -> PlanResult {
  let m = match parse_json_obj(result_json) {
    Some(v) => v
    None => return plan_err(502, "Google did not return an AdMob ad unit list")
  }
  let arr = match m.get("adUnits") {
    None => []
    Some(Array(a)) => a
    _ => return plan_err(502, "Google did not return an AdMob ad unit list")
  }
  let lines : Array[String] = []
  for item in arr {
    if lines.length() >= ADMOB_MAX_ROWS {
      break
    }
    let unit = match item {
      Object(o) => o
      _ => Map([])
    }
    if app_filter.length() > 0 && j_str(unit, "appId") != app_filter {
      continue
    }
    let ad_types : Array[String] = []
    for t in j_arr(unit, "adTypes") {
      let s = cell_str(json_val_to_raw_str(t), 300)
      if s.length() > 0 {
        ad_types.push(s)
      }
    }
    lines.push(
      join_strings(
        [
          cell_str(j_str(unit, "adUnitId"), 300),
          cell_str(j_str(unit, "displayName"), 300),
          cell_str(j_str(unit, "adFormat"), 300),
          cell_str(j_str(unit, "appId"), 300),
          join_strings(ad_types, ","),
        ],
        "\t",
      ),
    )
  }
  let filter_label = if app_filter.length() > 0 {
    " (app " + app_filter + ")"
  } else {
    ""
  }
  let body = if lines.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "(no matching AdMob ad units)"
  }
  plan_ok(
    "AdMob ad units for " +
    account +
    filter_label +
    " (ad unit id, display name, format, app id, ad types):\n" +
    quote_retrieved_text(body, 0),
  )
}

///|
pub fn admob_format_report(input_json : String) -> PlanResult {
  let m = match parse_json_obj(input_json) {
    Some(v) => v
    None => return plan_err(502, "Google did not return an AdMob report")
  }
  let account = j_str(m, "account")
  let options = j_obj(m, "options")
  let start = j_str(m, "start")
  let end = j_str(m, "end")
  let time_zone = j_str(m, "timeZone")
  let account_currency = j_str(m, "accountCurrency")
  let raw = j_obj(m, "raw")
  let items = match raw.get("items") {
    Some(Array(a)) => a
    _ => return plan_err(502, "Google did not return an AdMob report")
  }
  let mut header_obj : Map[String, Json] = Map([])
  let mut footer_obj : Map[String, Json] = Map([])
  let row_objs : Array[Map[String, Json]] = []
  for chunk in items {
    match chunk {
      Object(entry) => {
        match entry.get("header") {
          Some(Object(h)) => header_obj = h
          _ => ()
        }
        match entry.get("row") {
          Some(Object(r)) => row_objs.push(r)
          _ => ()
        }
        match entry.get("footer") {
          Some(Object(f)) => footer_obj = f
          _ => ()
        }
      }
      _ => ()
    }
  }
  let hdr_currency = cell_str(
    j_str(j_obj(header_obj, "localizationSettings"), "currencyCode"),
    300,
  )
  let currency = if hdr_currency.length() > 0 {
    hdr_currency
  } else {
    cell_str(account_currency, 300)
  }
  let report_type = j_str(options, "type")
  let dimensions = json_to_str_array(j_arr(options, "dimensions"))
  let metrics = admob_metrics_list(report_type, dimensions)
  let mut has_ad_unit_dim = false
  let mut has_app_dim = false
  let mut has_ad_type_dim = false
  for d in dimensions {
    if d == "AD_UNIT" {
      has_ad_unit_dim = true
    } else if d == "APP" {
      has_app_dim = true
    } else if d == "AD_TYPE" {
      has_ad_type_dim = true
    }
  }
  if has_ad_unit_dim && !has_app_dim {
    for r in row_objs {
      if j_obj(r, "dimensionValues").contains("APP") {
        dimensions.push("APP")
        break
      }
    }
  }
  let headers : Array[String] = []
  for d in dimensions {
    headers.push(d)
  }
  for metric in metrics {
    let is_currency = metric == "ESTIMATED_EARNINGS" ||
      metric == "IMPRESSION_RPM" ||
      metric == "OBSERVED_ECPM"
    if currency.length() > 0 && is_currency {
      headers.push(metric + " (" + currency + ")")
    } else {
      headers.push(metric)
    }
  }
  let shown_count = if row_objs.length() < ADMOB_MAX_ROWS {
    row_objs.length()
  } else {
    ADMOB_MAX_ROWS
  }
  let shown_objs : Array[Map[String, Json]] = []
  let rows : Array[String] = []
  for i = 0; i < shown_count; i = i + 1 {
    let r = row_objs[i]
    shown_objs.push(r)
    let dim_values = j_obj(r, "dimensionValues")
    let metric_values = j_obj(r, "metricValues")
    let cells : Array[String] = []
    for dim in dimensions {
      cells.push(
        admob_format_dim_cell(dim, dim_values.get(dim).unwrap_or(Json::null())),
      )
    }
    for metric in metrics {
      cells.push(
        admob_format_metric_cell(
          metric_values.get(metric).unwrap_or(Json::null()),
        ),
      )
    }
    rows.push(join_strings(cells, "\t"))
  }
  let warnings : Array[String] = []
  for w in j_arr(footer_obj, "warnings") {
    match w {
      Object(wobj) => {
        let desc = cell_str(j_str(wobj, "description"), 300)
        let s = if desc.length() > 0 {
          desc
        } else {
          cell_str(j_str(wobj, "type"), 300)
        }
        if s.length() > 0 {
          warnings.push(s)
        }
      }
      _ => ()
    }
  }
  let matching_count = match footer_obj.get("matchingRowCount") {
    Some(Number(n, ..)) => {
      let ni = n.to_int()
      if ni.to_double() == n { Some(ni) } else { None }
    }
    Some(String(s)) => parse_uint_str(s)
    _ => None
  }
  let truncated = match matching_count {
    Some(mc) => mc > rows.length()
    None => false
  }
  let total_row = if !truncated {
    admob_build_total_row(dimensions, metrics, shown_objs)
  } else {
    None
  }
  let filter_notes : Array[String] = []
  let opt_app = j_str(options, "app")
  let opt_ad_unit = j_str(options, "adUnit")
  let opt_platform = j_str(options, "platform")
  if opt_app.length() > 0 {
    filter_notes.push("app=" + opt_app)
  }
  if opt_ad_unit.length() > 0 {
    filter_notes.push("ad_unit=" + opt_ad_unit)
  }
  if opt_platform.length() > 0 {
    filter_notes.push("platform=" + opt_platform)
  }
  let notes : Array[String] = []
  if j_bool(options, "includeToday") {
    notes.push("today's figures are estimates and keep changing")
  }
  if report_type == "network" && has_ad_type_dim {
    notes.push("AD_TYPE omits AD_REQUESTS, MATCH_RATE and IMPRESSION_RPM")
  }
  if truncated {
    notes.push(
      "showing " +
      rows.length().to_string() +
      " of " +
      matching_count.unwrap_or(0).to_string() +
      " matching rows",
    )
  }
  for w in warnings {
    notes.push(w)
  }
  let lines : Array[String] = [join_strings(headers, "\t")]
  for r in rows {
    lines.push(r)
  }
  match total_row {
    Some(tr) => lines.push(join_strings(tr, "\t"))
    None => ()
  }
  let filter_suffix = if filter_notes.length() > 0 {
    " (" + join_strings(filter_notes, ", ") + ")"
  } else {
    ""
  }
  let notes_suffix = if notes.length() > 0 {
    "; " + join_strings(notes, "; ")
  } else {
    ""
  }
  let table_body = if rows.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "(no data for this range)"
  }
  plan_ok(
    "AdMob " +
    report_type +
    " report for " +
    account +
    filter_suffix +
    ", " +
    start +
    " to " +
    end +
    " in the account reporting time zone (" +
    cell_str(time_zone, 300) +
    notes_suffix +
    ").\n" +
    quote_retrieved_text(table_body, 0),
  )
}
