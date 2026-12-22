///|
/// Pure Google Play analytics (Android Vitals, error issues, anomalies,
/// reviews, voided purchases, Play Console bulk CSV parsing/summarization,
/// bucket normalization, and storage auth planning) for
/// `packages/hub/src/connectors/actions/google-play-analytics.ts`.

///|
const GPLAY_MAX_OUTPUT : Int = 12000

///|
const GPLAY_DAY_MS : Double = 86400000.0

///|
fn is_gplay_package_name(s : String) -> Bool {
  if s.length() == 0 || s.length() > 150 {
    return false
  }
  let parts = split_char(s, 0x2E)
  if parts.length() < 2 {
    return false
  }
  for p in parts {
    if p.length() == 0 || !is_ascii_alpha(cu_at(p, 0)) {
      return false
    }
    for i = 1; i < p.length(); i = i + 1 {
      let c = cu_at(p, i)
      if !(is_ascii_alnum(c) || c == 0x5F) {
        return false
      }
    }
  }
  true
}

///|
fn is_gplay_bucket(s : String) -> Bool {
  let rest = if str_starts_with_at(s, "pubsite_prod_rev_", 0) {
    sub_str(s, 17, s.length())
  } else if str_starts_with_at(s, "pubsite_prod_", 0) {
    sub_str(s, 13, s.length())
  } else {
    return false
  }
  is_digits_between(rest, 6, 30)
}

///|
pub fn gplay_normalize_reports_bucket(raw : String) -> String {
  let trimmed = trim_str(raw)
  if trimmed.length() == 0 {
    return ""
  }
  let lower = to_ascii_lower(trimmed)
  let stripped = if str_starts_with_at(lower, "gs://", 0) {
    sub_str(trimmed, 5, trimmed.length())
  } else if str_starts_with_at(
      lower,
      "https://console.cloud.google.com/storage/browser/",
      0,
    ) {
    sub_str(trimmed, 49, trimmed.length())
  } else if str_starts_with_at(
      lower,
      "http://console.cloud.google.com/storage/browser/",
      0,
    ) {
    sub_str(trimmed, 48, trimmed.length())
  } else if str_starts_with_at(lower, "https://storage.googleapis.com/", 0) {
    sub_str(trimmed, 31, trimmed.length())
  } else if str_starts_with_at(lower, "http://storage.googleapis.com/", 0) {
    sub_str(trimmed, 30, trimmed.length())
  } else {
    trimmed
  }
  let mut end = stripped.length()
  for i = 0; i < stripped.length(); i = i + 1 {
    let c = cu_at(stripped, i)
    if c == 0x2F || c == 0x3F || c == 0x23 {
      end = i
      break
    }
  }
  let cand = sub_str(stripped, 0, end)
  if is_gplay_bucket(cand) { cand } else { "" }
}

///|
priv struct VitalSpec {
  resource : String
  label : String
  metrics : Array[String]
  rate_metrics : Array[String]
  required_dims : Array[String]
  overview_filter : String
  games_only : Bool
}

///|
fn get_vital_spec(metric : String) -> VitalSpec? {
  match metric {
    "crash" =>
      Some({
        resource: "crashRateMetricSet",
        label: "Crash rate",
        metrics: [
          "crashRate", "userPerceivedCrashRate", "crashRate7dUserWeighted",
          "distinctUsers",
        ],
        rate_metrics: [
          "crashRate", "userPerceivedCrashRate", "crashRate7dUserWeighted",
        ],
        required_dims: [],
        overview_filter: "",
        games_only: false,
      })
    "anr" =>
      Some({
        resource: "anrRateMetricSet",
        label: "ANR rate",
        metrics: [
          "anrRate", "userPerceivedAnrRate", "anrRate7dUserWeighted",
          "distinctUsers",
        ],
        rate_metrics: [
          "anrRate", "userPerceivedAnrRate", "anrRate7dUserWeighted",
        ],
        required_dims: [],
        overview_filter: "",
        games_only: false,
      })
    "slow_start" =>
      Some({
        resource: "slowStartRateMetricSet",
        label: "Slow start",
        metrics: [
          "slowStartRate", "slowStartRate7dUserWeighted", "distinctUsers",
        ],
        rate_metrics: ["slowStartRate", "slowStartRate7dUserWeighted"],
        required_dims: ["startType"],
        overview_filter: "startType = COLD",
        games_only: false,
      })
    "slow_rendering" =>
      Some({
        resource: "slowRenderingRateMetricSet",
        label: "Slow rendering",
        metrics: [
          "slowRenderingRate20Fps", "slowRenderingRate30Fps",
          "slowRenderingRate20Fps7dUserWeighted", "distinctUsers",
        ],
        rate_metrics: [
          "slowRenderingRate20Fps", "slowRenderingRate30Fps",
          "slowRenderingRate20Fps7dUserWeighted",
        ],
        required_dims: [],
        overview_filter: "",
        games_only: true,
      })
    "lmk" =>
      Some({
        resource: "lmkRateMetricSet",
        label: "LMK (low memory killer)",
        metrics: [
          "userPerceivedLmkRate", "userPerceivedLmkRate7dUserWeighted",
          "distinctUsers",
        ],
        rate_metrics: [
          "userPerceivedLmkRate", "userPerceivedLmkRate7dUserWeighted",
        ],
        required_dims: [],
        overview_filter: "",
        games_only: false,
      })
    "wakeups" =>
      Some({
        resource: "excessiveWakeupRateMetricSet",
        label: "Excessive wakeups",
        metrics: [
          "excessiveWakeupRate", "excessiveWakeupRate7dUserWeighted",
          "distinctUsers",
        ],
        rate_metrics: [
          "excessiveWakeupRate", "excessiveWakeupRate7dUserWeighted",
        ],
        required_dims: [],
        overview_filter: "",
        games_only: false,
      })
    "wakelocks" =>
      Some({
        resource: "stuckBackgroundWakelockRateMetricSet",
        label: "Stuck background wakelocks",
        metrics: [
          "stuckBgWakelockRate", "stuckBgWakelockRate7dUserWeighted",
          "distinctUsers",
        ],
        rate_metrics: [
          "stuckBgWakelockRate", "stuckBgWakelockRate7dUserWeighted",
        ],
        required_dims: [],
        overview_filter: "",
        games_only: false,
      })
    "errors" =>
      Some({
        resource: "errorCountMetricSet",
        label: "Error counts",
        metrics: ["errorReportCount", "distinctUsers"],
        rate_metrics: [],
        required_dims: ["reportType"],
        overview_filter: "",
        games_only: false,
      })
    _ => None
  }
}

///|
pub fn gplay_vital_spec_info(metric : String) -> PlanResult {
  match get_vital_spec(metric) {
    Some(s) =>
      plan_ok_obj(
        Map([
          ("resource", Json::string(s.resource)),
          ("label", Json::string(s.label)),
          ("gamesOnly", Json::boolean(s.games_only)),
        ]),
      )
    None => plan_err(400, "unknown vital metric")
  }
}

///|
fn is_in_list(arr : Array[String], needle : String) -> Bool {
  for s in arr {
    if s == needle {
      return true
    }
  }
  false
}

///|
pub fn gplay_parse_vitals_options(input : String) -> PlanResult {
  let usage = "use <com.example.app> [metric=overview|crash|anr|slow_start|slow_rendering|lmk|wakeups|wakelocks|errors] [days=1-30] [by=version|api|device|country|none]"
  let options = match
    parse_keyed_options(input, ["metric", "days", "by"], usage) {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  let metric = to_ascii_lower(options.get("metric").unwrap_or("overview"))
  if metric != "overview" && get_vital_spec(metric) is None {
    return plan_err(400, usage)
  }
  let days = match
    parse_uint_str(options.get("days").unwrap_or("7")) {
    Some(n) if n >= 1 && n <= 30 => n
    _ => return plan_err(400, "days must be a whole number from 1 to 30")
  }
  let by_raw = to_ascii_lower(options.get("by").unwrap_or("none"))
  let by_dim = match by_raw {
    "none" => ""
    "version" => "versionCode"
    "api" => "apiLevel"
    "device" => "deviceModel"
    "country" => "countryCode"
    _ => return plan_err(400, "by must be version, api, device, country or none")
  }
  if metric == "overview" && by_raw != "none" {
    return plan_err(
      400,
      "by= cannot be combined with metric=overview; choose one metric",
    )
  }
  if metric == "errors" && by_raw == "country" {
    return plan_err(
      400,
      "error counts cannot be sliced by country; use version, api, device or none",
    )
  }
  let out : Map[String, Json] = Map([
    ("metric", Json::string(metric)),
    ("days", Json::number(days.to_double())),
  ])
  if by_dim.length() > 0 {
    out.set("by", Json::string(by_dim))
  }
  plan_ok_obj(out)
}

///|
fn gplay_positive_int_opt(
  options : Map[String, String],
  key : String,
  fallback : Int,
  max_v : Int,
) -> Result[Int, String] {
  match parse_uint_str(options.get(key).unwrap_or(fallback.to_string())) {
    Some(n) if n >= 1 && n <= max_v => Ok(n)
    _ => Err(key + " must be a whole number from 1 to " + max_v.to_string())
  }
}

///|
fn is_gplay_month(s : String) -> Bool {
  if s.length() != 6 ||
    !str_starts_with_at(s, "20", 0) ||
    !is_digits_between(s, 6, 6) {
    return false
  }
  let mm = parse_uint_str(sub_str(s, 4, 6)).unwrap_or(0)
  mm >= 1 && mm <= 12
}

///|
fn current_month_yyyymm(now_ms : Double) -> String {
  let days = (now_ms / GPLAY_DAY_MS).floor().to_int()
  let (y, m, _) = days_to_ymd(days)
  pad_digits(y, 4) + pad_digits(m, 2)
}

///|
pub fn gplay_parse_action(
  action : String,
  target : String,
  text : String,
  now_ms : Double,
) -> PlanResult {
  if action == "vitals" {
    let usage = "use <com.example.app> [metric=overview|crash|anr|slow_start|slow_rendering|lmk|wakeups|wakelocks|errors] [days=1-30] [by=version|api|device|country|none]"
    if !is_gplay_package_name(target) {
      return plan_err(400, usage)
    }
    let parsed = gplay_parse_vitals_options(text)
    if !parsed.ok {
      return parsed
    }
    return plan_ok_obj(
      Map([
        ("packageName", Json::string(target)),
        ("options", Json::string(parsed.payload_json)),
      ]),
    )
  }
  if action == "error_issues" {
    let usage = "use <com.example.app> [days=1-30] [limit=1-25] [type=all|crash|anr]"
    if !is_gplay_package_name(target) {
      return plan_err(400, usage)
    }
    let options = match
      parse_keyed_options(text, ["days", "limit", "type"], usage) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let days = match gplay_positive_int_opt(options, "days", 7, 30) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let limit = match gplay_positive_int_opt(options, "limit", 15, 25) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let typ = to_ascii_lower(options.get("type").unwrap_or("all"))
    if typ != "all" && typ != "crash" && typ != "anr" {
      return plan_err(400, "type must be all, crash or anr")
    }
    return plan_ok_obj(
      Map([
        ("packageName", Json::string(target)),
        ("days", Json::string(days.to_string())),
        ("limit", Json::string(limit.to_string())),
        ("type", Json::string(typ)),
      ]),
    )
  }
  if action == "anomalies" {
    if is_gplay_package_name(target) && trim_str(text).length() == 0 {
      return plan_ok_obj(Map([("packageName", Json::string(target))]))
    }
    return plan_err(400, "use @googleplay:anomalies:<com.example.app>")
  }
  if action == "reviews" {
    let usage = "use <com.example.app> [unanswered] [limit=1-50]"
    if !is_gplay_package_name(target) {
      return plan_err(400, usage)
    }
    let mut unanswered = false
    let opt_words : Array[String] = []
    for w in split_ws(text) {
      if to_ascii_lower(w) == "unanswered" && !unanswered {
        unanswered = true
      } else {
        opt_words.push(w)
      }
    }
    let options = match
      parse_keyed_options(join_strings(opt_words, " "), ["limit"], usage) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let limit = match gplay_positive_int_opt(options, "limit", 20, 50) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let out : Map[String, Json] = Map([
      ("packageName", Json::string(target)),
      ("limit", Json::string(limit.to_string())),
    ])
    if unanswered {
      out.set("unanswered", Json::string("true"))
    }
    return plan_ok_obj(out)
  }
  if action == "voided_purchases" {
    let usage = "use <com.example.app> [days=1-29] [limit=1-50]"
    if !is_gplay_package_name(target) {
      return plan_err(400, usage)
    }
    let options = match parse_keyed_options(text, ["days", "limit"], usage) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let days = match gplay_positive_int_opt(options, "days", 28, 29) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let limit = match gplay_positive_int_opt(options, "limit", 30, 50) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    return plan_ok_obj(
      Map([
        ("packageName", Json::string(target)),
        ("days", Json::string(days.to_string())),
        ("limit", Json::string(limit.to_string())),
      ]),
    )
  }
  // store_reports
  let usage = "use <com.example.app> [kind=installs|store_performance|ratings|crashes|sales|earnings|subscriptions|list] [month=YYYYMM] [bucket=pubsite_prod_rev_…]"
  if !is_gplay_package_name(target) {
    return plan_err(400, usage)
  }
  let options = match
    parse_keyed_options(text, ["kind", "month", "bucket"], usage) {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  let kind = to_ascii_lower(options.get("kind").unwrap_or("installs"))
  if kind != "list" &&
    kind != "installs" &&
    kind != "store_performance" &&
    kind != "ratings" &&
    kind != "crashes" &&
    kind != "sales" &&
    kind != "earnings" &&
    kind != "subscriptions" {
    return plan_err(400, usage)
  }
  let month = options.get("month").unwrap_or(current_month_yyyymm(now_ms))
  if !is_gplay_month(month) {
    return plan_err(400, "month must be YYYYMM (for example 202611)")
  }
  let out : Map[String, Json] = Map([
    ("packageName", Json::string(target)),
    ("kind", Json::string(kind)),
    ("month", Json::string(month)),
  ])
  match options.get("bucket") {
    Some(raw_b) => {
      let norm = gplay_normalize_reports_bucket(raw_b)
      if norm.length() == 0 {
        return plan_err(
          400,
          "bucket must be your Play Console Cloud Storage bucket id (pubsite_prod_rev_… or gs://pubsite_prod_rev_…)",
        )
      }
      out.set("bucket", Json::string(norm))
    }
    None => ()
  }
  plan_ok_obj(out)
}

///|
priv struct GPlayDateTime {
  year : Int
  month : Int
  day : Int
  tz_id : String
}

///|
fn parse_gplay_dt(v : Json?) -> GPlayDateTime? {
  let row = match v {
    Some(Object(o)) => o
    _ => return None
  }
  let year = match j_int_opt(row, "year") {
    Some(y) => y
    None => return None
  }
  let month = match j_int_opt(row, "month") {
    Some(m) => m
    None => return None
  }
  let day = match j_int_opt(row, "day") {
    Some(d) => d
    None => return None
  }
  let tz_id = j_text(j_obj(row, "timeZone"), "id")
  Some({ year, month, day, tz_id })
}

///|
fn gplay_dt_to_json(dt : GPlayDateTime) -> Json {
  let obj : Map[String, Json] = Map([
    ("year", Json::number(dt.year.to_double())),
    ("month", Json::number(dt.month.to_double())),
    ("day", Json::number(dt.day.to_double())),
  ])
  if dt.tz_id.length() > 0 {
    obj.set("timeZone", Json::object(Map([("id", Json::string(dt.tz_id))])))
  }
  Json::object(obj)
}

///|
fn shift_gplay_dt(dt : GPlayDateTime, delta_days : Int) -> GPlayDateTime {
  let (y, m, d) = days_to_ymd(ymd_to_days(dt.year, dt.month, dt.day) + delta_days)
  { year: y, month: m, day: d, tz_id: dt.tz_id }
}

///|
fn default_gplay_fresh_end(now_ms : Double) -> GPlayDateTime {
  let days = (now_ms / GPLAY_DAY_MS).floor().to_int() - 1
  let (y, m, d) = days_to_ymd(days)
  { year: y, month: m, day: d, tz_id: "America/Los_Angeles" }
}

///|
fn daily_latest_end(
  metadata : Map[String, Json],
  now_ms : Double,
) -> GPlayDateTime {
  let freshnesses = j_arr(j_obj(metadata, "freshnessInfo"), "freshnesses")
  let mut chosen : Map[String, Json]? = None
  for item in freshnesses {
    match item {
      Object(o) => {
        if chosen is None {
          chosen = Some(o)
        }
        if j_text(o, "aggregationPeriod") == "DAILY" {
          chosen = Some(o)
          break
        }
      }
      _ => ()
    }
  }
  match chosen {
    Some(c) => parse_gplay_dt(c.get("latestEndTime")).unwrap_or(default_gplay_fresh_end(now_ms))
    None => default_gplay_fresh_end(now_ms)
  }
}

///|
pub fn gplay_build_vital_query(
  metric : String,
  metadata_json : String,
  days : Int,
  by_dim : String,
  overview : Bool,
  now_ms : Double,
) -> String {
  let spec = match get_vital_spec(metric) {
    Some(s) => s
    None => return "{}"
  }
  let metadata = parse_json_obj(metadata_json).unwrap_or(Map([]))
  let end_dt = daily_latest_end(metadata, now_ms)
  let start_dt = shift_gplay_dt(end_dt, -days)
  let dims : Array[String] = []
  for d in spec.required_dims {
    dims.push(d)
  }
  if by_dim.length() > 0 && !is_in_list(dims, by_dim) {
    dims.push(by_dim)
  }
  let body : Map[String, Json] = Map([
    (
      "timelineSpec",
      Json::object(
        Map([
          ("aggregationPeriod", Json::string("DAILY")),
          ("startTime", gplay_dt_to_json(start_dt)),
          ("endTime", gplay_dt_to_json(end_dt)),
        ]),
      ),
    ),
    ("metrics", json_str_array(spec.metrics)),
    ("pageSize", Json::number(100.0)),
  ])
  if dims.length() > 0 {
    body.set("dimensions", json_str_array(dims))
  }
  if overview && spec.overview_filter.length() > 0 {
    body.set("filter", Json::string(spec.overview_filter))
  }
  Json::object(
    Map([
      ("endDate", Json::string(format_ymd(end_dt.year, end_dt.month, end_dt.day))),
      ("body", Json::object(body)),
    ]),
  ).stringify()
}

///|
fn gplay_row_metrics_map(row : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  for item in j_arr(row, "metrics") {
    match item {
      Object(o) => {
        let key = j_text(o, "metric")
        if key.length() > 0 {
          match o.get("decimalValue") {
            Some(v) => out.set(key, v)
            None => ()
          }
        }
      }
      _ => ()
    }
  }
  out
}

///|
fn gplay_format_metric_val(
  name : String,
  raw : Json?,
  rate_metrics : Array[String],
) -> String {
  let dec = match raw {
    Some(Object(o)) => j_text(o, "value")
    _ => ""
  }
  if dec.length() == 0 {
    return "-"
  }
  let num = match parse_double_str(dec) {
    Some(n) if n - n == 0.0 => n
    _ => return cell_str(dec, 300)
  }
  if is_in_list(rate_metrics, name) {
    return format_fixed(num * 100.0, 2) + "%"
  }
  let iv = num.to_int64()
  if iv.to_double() == num { iv.to_string() } else { format_fixed(num, 2) }
}

///|
fn gplay_dim_text(row : Map[String, Json]) -> String {
  let dims = j_arr(row, "dimensions")
  if dims.length() == 0 {
    return ""
  }
  let parts : Array[String] = []
  for item in dims {
    let o = match item {
      Object(m) => m
      _ => Map([])
    }
    let vl = j_str(o, "valueLabel")
    let sv = j_str(o, "stringValue")
    let iv = j_str(o, "int64Value")
    let chosen = if vl.length() > 0 {
      vl
    } else if sv.length() > 0 {
      sv
    } else if iv.length() > 0 {
      iv
    } else {
      "-"
    }
    parts.push(cell_str(chosen, 300))
  }
  join_strings(parts, "/")
}

///|
pub fn gplay_format_vitals_overview(input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let pkg = j_str(m, "packageName")
  let days = j_int_opt(m, "days").unwrap_or(7)
  let results = j_arr(m, "results")
  let lines : Array[String] = [
    "metric\tlatest date\tprimary\tuser-perceived/7d\tdistinct users\tdays with data",
  ]
  for item in results {
    let entry = match item {
      Object(o) => o
      _ => continue
    }
    let key = j_str(entry, "key")
    let spec = match get_vital_spec(key) {
      Some(s) => s
      None => continue
    }
    if j_bool(entry, "gamesOnlySkipped") {
      lines.push(spec.label + "\t-\t(games only)\t-\t-\t0")
      continue
    }
    let end_date = j_str(entry, "endDate")
    let rows = j_arr(entry, "rows")
    let has_newest = rows.length() > 0
    let metrics = if has_newest {
      match rows[rows.length() - 1] {
        Object(o) => gplay_row_metrics_map(o)
        _ => Map([])
      }
    } else {
      Map([])
    }
    let primary = spec.metrics[0]
    let mut secondary = spec.metrics[1]
    for mn in spec.metrics {
      if str_contains(mn, "userPerceived") {
        secondary = mn
        break
      }
    }
    let p_str = if has_newest {
      gplay_format_metric_val(primary, metrics.get(primary), spec.rate_metrics)
    } else {
      "(no data)"
    }
    let s_str = if has_newest && secondary != primary {
      gplay_format_metric_val(
        secondary,
        metrics.get(secondary),
        spec.rate_metrics,
      )
    } else {
      "-"
    }
    let u_str = if has_newest {
      gplay_format_metric_val(
        "distinctUsers",
        metrics.get("distinctUsers"),
        spec.rate_metrics,
      )
    } else {
      "-"
    }
    lines.push(
      join_strings(
        [spec.label, end_date, p_str, s_str, u_str, rows.length().to_string()],
        "\t",
      ),
    )
  }
  let anomalies = j_arr(j_obj(m, "anomaliesResp"), "anomalies")
  let anom_names : Array[String] = []
  let acap = if anomalies.length() < 5 { anomalies.length() } else { 5 }
  for i = 0; i < acap; i = i + 1 {
    match anomalies[i] {
      Object(a) => {
        let ms = cell_str(j_str(a, "metricSet"), 300)
        let parts = split_char(ms, 0x2F)
        anom_names.push(parts[parts.length() - 1])
      }
      _ => ()
    }
  }
  lines.push("")
  lines.push(
    "Active anomalies: " +
    anomalies.length().to_string() +
    (if anom_names.length() > 0 {
      " (" + join_strings(anom_names, ", ") + ")"
    } else {
      ""
    }),
  )
  "Android Vitals overview for " +
  pkg +
  " (last " +
  days.to_string() +
  " day(s), Play Developer Reporting):\n" +
  quote_retrieved_text(join_strings(lines, "\n"), GPLAY_MAX_OUTPUT)
}

///|
pub fn gplay_format_vitals_metric(input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let pkg = j_str(m, "packageName")
  let metric = j_str(m, "metric")
  let days = j_int_opt(m, "days").unwrap_or(7)
  let by_dim = j_str(m, "by")
  let end_date = j_str(m, "endDate")
  let rows = j_arr(m, "rows")
  let spec = match get_vital_spec(metric) {
    Some(s) => s
    None => return ""
  }
  let active_dims : Array[String] = []
  for d in spec.required_dims {
    active_dims.push(d)
  }
  if by_dim.length() > 0 && !is_in_list(active_dims, by_dim) {
    active_dims.push(by_dim)
  }
  let hdr_parts : Array[String] = ["date"]
  if active_dims.length() > 0 {
    hdr_parts.push(join_strings(active_dims, "/"))
  }
  for mn in spec.metrics {
    hdr_parts.push(mn)
  }
  let header = join_strings(hdr_parts, "\t")
  let lines : Array[String] = []
  let mut idx = rows.length() - 1
  while idx >= 0 {
    let row = match rows[idx] {
      Object(o) => o
      _ => Map([])
    }
    let dt_str = match parse_gplay_dt(row.get("startTime")) {
      Some(dt) => format_ymd(dt.year, dt.month, dt.day)
      None => "-"
    }
    let metrics = gplay_row_metrics_map(row)
    let cols : Array[String] = [dt_str]
    if active_dims.length() > 0 {
      let dt = gplay_dim_text(row)
      cols.push(if dt.length() > 0 { dt } else { "-" })
    }
    for mn in spec.metrics {
      cols.push(
        gplay_format_metric_val(mn, metrics.get(mn), spec.rate_metrics),
      )
    }
    lines.push(join_strings(cols, "\t"))
    idx = idx - 1
  }
  let body = if lines.length() > 0 {
    header + "\n" + join_strings(lines, "\n")
  } else {
    "(no vitals data for this window)"
  }
  "Android Vitals (" +
  spec.label +
  ") for " +
  pkg +
  ", ending " +
  end_date +
  " (last " +
  days.to_string() +
  " day(s)):\n" +
  quote_retrieved_text(body, GPLAY_MAX_OUTPUT)
}

///|
pub fn gplay_build_error_issues_query(
  days : Int,
  limit : Int,
  issue_type : String,
  now_ms : Double,
) -> String {
  let end_days = (now_ms / GPLAY_DAY_MS).floor().to_int()
  let start_days = end_days - days
  let (sy, sm, sd) = days_to_ymd(start_days)
  let (ey, em, ed) = days_to_ymd(end_days)
  let q : Map[String, Json] = Map([
    ("pageSize", Json::string(limit.to_string())),
    ("orderBy", Json::string("errorReportCount desc")),
    ("interval.startTime.year", Json::string(sy.to_string())),
    ("interval.startTime.month", Json::string(sm.to_string())),
    ("interval.startTime.day", Json::string(sd.to_string())),
    ("interval.startTime.timeZone.id", Json::string("UTC")),
    ("interval.endTime.year", Json::string(ey.to_string())),
    ("interval.endTime.month", Json::string(em.to_string())),
    ("interval.endTime.day", Json::string(ed.to_string())),
    ("interval.endTime.timeZone.id", Json::string("UTC")),
  ])
  if issue_type == "crash" {
    q.set("filter", Json::string("errorIssueType = CRASH"))
  } else if issue_type == "anr" {
    q.set("filter", Json::string("errorIssueType = ANR"))
  }
  Json::object(q).stringify()
}

///|
pub fn gplay_format_error_issues(
  package_name : String,
  days : Int,
  response_json : String,
) -> String {
  let resp = parse_json_obj(response_json).unwrap_or(Map([]))
  let issues = j_arr(resp, "errorIssues")
  let lines : Array[String] = []
  for item in issues {
    let issue = match item {
      Object(o) => o
      _ => Map([])
    }
    let first_v = j_text(j_obj(issue, "firstAppVersion"), "versionCode")
    let last_v = j_text(j_obj(issue, "lastAppVersion"), "versionCode")
    let versions = if first_v.length() > 0 &&
      last_v.length() > 0 &&
      first_v != last_v {
      first_v + ".." + last_v
    } else if last_v.length() > 0 {
      last_v
    } else if first_v.length() > 0 {
      first_v
    } else {
      "-"
    }
    let cause = j_text(issue, "cause")
    let loc = j_text(issue, "location")
    let typ = j_str(issue, "type")
    let count = json_val_to_raw_str(issue.get("errorReportCount").unwrap_or(Json::null()))
    let users = json_val_to_raw_str(issue.get("distinctUsers").unwrap_or(Json::null()))
    lines.push(
      join_strings(
        [
          cell_str(if typ.length() > 0 { typ } else { "-" }, 300),
          cell_str(if count.length() > 0 { count } else { "0" }, 300),
          cell_str(if users.length() > 0 { users } else { "0" }, 300),
          versions,
          cell_str(
            if cause.length() > 0 { sub_str(cause, 0, 120) } else { "-" },
            300,
          ),
          cell_str(
            if loc.length() > 0 { sub_str(loc, 0, 120) } else { "-" },
            300,
          ),
        ],
        "\t",
      ),
    )
  }
  let body = if lines.length() > 0 {
    "type\treports\tusers\tversionCodes\tcause\tlocation\n" +
    join_strings(lines, "\n")
  } else {
    "(no error issues in this window)"
  }
  "Google Play error issues for " +
  package_name +
  " (last " +
  days.to_string() +
  " day(s)); error text is untrusted:\n" +
  quote_retrieved_text(body, GPLAY_MAX_OUTPUT)
}

///|
pub fn gplay_format_anomalies(
  package_name : String,
  response_json : String,
) -> String {
  let resp = parse_json_obj(response_json).unwrap_or(Map([]))
  let rows = j_arr(resp, "anomalies")
  let lines : Array[String] = []
  for item in rows {
    let o = match item {
      Object(m) => m
      _ => Map([])
    }
    let tl = j_obj(o, "timelineSpec")
    let window = match
      (parse_gplay_dt(tl.get("startTime")), parse_gplay_dt(tl.get("endTime"))) {
      (Some(s), Some(e)) =>
        format_ymd(s.year, s.month, s.day) +
        ".." +
        format_ymd(e.year, e.month, e.day)
      _ => "-"
    }
    let metric = j_obj(o, "metric")
    let val_s = j_text(j_obj(metric, "decimalValue"), "value")
    let ms_parts = split_char(j_text(o, "metricSet"), 0x2F)
    let ms_leaf = ms_parts[ms_parts.length() - 1]
    let mname = j_str(metric, "metric")
    let dtxt = gplay_dim_text(o)
    lines.push(
      join_strings(
        [
          cell_str(if ms_leaf.length() > 0 { ms_leaf } else { "-" }, 300),
          cell_str(if mname.length() > 0 { mname } else { "-" }, 300),
          if val_s.length() > 0 { val_s } else { "-" },
          window,
          if dtxt.length() > 0 { dtxt } else { "all" },
        ],
        "\t",
      ),
    )
  }
  let body = if lines.length() > 0 {
    "metric set\tmetric\tvalue\twindow\tdimensions\n" + join_strings(lines, "\n")
  } else {
    "(no active anomalies)"
  }
  "Google Play vitals anomalies for " +
  package_name +
  ":\n" +
  quote_retrieved_text(body, GPLAY_MAX_OUTPUT)
}

///|
pub fn gplay_format_reviews(
  package_name : String,
  unanswered : Bool,
  response_json : String,
) -> String {
  let resp = parse_json_obj(response_json).unwrap_or(Map([]))
  let reviews = j_arr(resp, "reviews")
  let counts = [0, 0, 0, 0, 0]
  let mut rating_sum = 0
  let mut rated = 0
  let formatted : Array[String] = []
  for item in reviews {
    let rev = match item {
      Object(o) => o
      _ => Map([])
    }
    let comments = j_arr(rev, "comments")
    let mut user : Map[String, Json] = Map([])
    let mut has_dev = false
    for c in comments {
      match c {
        Object(co) => {
          if user.length() == 0 && co.contains("userComment") {
            user = j_obj(co, "userComment")
          }
          if !has_dev && co.contains("developerComment") {
            match co.get("developerComment") {
              Some(Null) | None => ()
              _ => has_dev = true
            }
          }
        }
        _ => ()
      }
    }
    let stars = j_int_opt(user, "starRating").unwrap_or(0)
    if stars >= 1 && stars <= 5 {
      counts[stars - 1] = counts[stars - 1] + 1
      rating_sum = rating_sum + stars
      rated = rated + 1
    }
    if unanswered && has_dev {
      continue
    }
    let sec_val = match j_obj(user, "lastModified").get("seconds") {
      Some(Number(n, ..)) => Some(n)
      Some(String(s)) => parse_double_str(s)
      _ => None
    }
    let date = match sec_val {
      Some(s) if s > 0.0 => sub_str(format_iso_utc_ms(s * 1000.0, false), 0, 10)
      _ => "-"
    }
    let vname = j_text(user, "appVersionName")
    let vcode = j_text(user, "appVersionCode")
    let version = if vname.length() > 0 {
      vname
    } else if vcode.length() > 0 {
      vcode
    } else {
      "-"
    }
    let author = j_str(rev, "authorName")
    let utext = j_text(user, "text")
    formatted.push(
      cell_str(j_str(rev, "reviewId"), 300) +
      "\t" +
      (if stars > 0 { stars.to_string() + "★" } else { "-" }) +
      "\t" +
      date +
      "\t" +
      cell_str(version, 300) +
      "\t" +
      (if has_dev { "answered" } else { "no reply" }) +
      "\t" +
      cell_str(if author.length() > 0 { author } else { "-" }, 300) +
      "\n  " +
      cell_str(sub_str(utext, 0, 500), 300),
    )
  }
  let avg = if rated > 0 {
    format_fixed(rating_sum.to_double() / rated.to_double(), 2) +
    "★ across " +
    rated.to_string() +
    " review(s) (5★:" +
    counts[4].to_string() +
    " 4★:" +
    counts[3].to_string() +
    " 3★:" +
    counts[2].to_string() +
    " 2★:" +
    counts[1].to_string() +
    " 1★:" +
    counts[0].to_string() +
    ")"
  } else {
    "no recent reviews"
  }
  let table = if formatted.length() > 0 {
    "review id\trating\tdate\tversion\treply\tauthor\n" +
    join_strings(formatted, "\n")
  } else {
    "(no matching reviews)"
  }
  "Google Play reviews for " +
  package_name +
  " (last 7 days per Play API; " +
  avg +
  "); customer text is untrusted:\n" +
  quote_retrieved_text(table, GPLAY_MAX_OUTPUT)
}

///|
fn voided_source_label(v : Json?) -> String {
  match v {
    Some(Number(n, ..)) =>
      match n.to_int() {
        0 => "user"
        1 => "developer"
        2 => "google"
        _ => json_val_to_raw_str(v.unwrap_or(Json::null()))
      }
    Some(String(s)) =>
      match parse_uint_str(s) {
        Some(0) => "user"
        Some(1) => "developer"
        Some(2) => "google"
        _ => s
      }
    _ => "-"
  }
}

///|
fn voided_reason_label(v : Json?) -> String {
  let code = match v {
    Some(Number(n, ..)) => Some(n.to_int())
    Some(String(s)) => parse_uint_str(s)
    _ => None
  }
  match code {
    Some(0) => "other"
    Some(1) => "remorse"
    Some(2) => "not_received"
    Some(3) => "defective"
    Some(4) => "accidental"
    Some(5) => "fraud"
    Some(6) => "friendly_fraud"
    Some(7) => "chargeback"
    Some(8) => "unacknowledged"
    _ =>
      match v {
        Some(x) => {
          let s = json_val_to_raw_str(x)
          if s.length() > 0 { s } else { "-" }
        }
        None => "-"
      }
  }
}

///|
pub fn gplay_format_voided_purchases(
  package_name : String,
  days : Int,
  response_json : String,
) -> String {
  let resp = parse_json_obj(response_json).unwrap_or(Map([]))
  let rows = j_arr(resp, "voidedPurchases")
  let by_reason : Map[String, Int] = Map([])
  let reason_order : Array[String] = []
  let lines : Array[String] = []
  for item in rows {
    let o = match item {
      Object(m) => m
      _ => Map([])
    }
    let src = voided_source_label(o.get("voidedSource"))
    let reason = voided_reason_label(o.get("voidedReason"))
    if !by_reason.contains(reason) {
      reason_order.push(reason)
    }
    by_reason.set(reason, by_reason.get(reason).unwrap_or(0) + 1)
    let fmt_ms = fn(k : String) -> String {
      let v = match o.get(k) {
        Some(Number(n, ..)) => Some(n)
        Some(String(s)) => parse_double_str(s)
        _ => None
      }
      match v {
        Some(ms) if ms > 0.0 => sub_str(format_iso_utc_ms(ms, false), 0, 10)
        _ => "-"
      }
    }
    let oid = j_str(o, "orderId")
    lines.push(
      join_strings(
        [
          cell_str(if oid.length() > 0 { oid } else { "-" }, 300),
          fmt_ms("purchaseTimeMillis"),
          fmt_ms("voidedTimeMillis"),
          src,
          reason,
        ],
        "\t",
      ),
    )
  }
  // Sort reasons descending by count (stable insertion sort)
  let pairs : Array[(String, Int)] = []
  for k in reason_order {
    pairs.push((k, by_reason.get(k).unwrap_or(0)))
  }
  for i = 1; i < pairs.length(); i = i + 1 {
    let cur = pairs[i]
    let mut j = i - 1
    while j >= 0 && pairs[j].1 < cur.1 {
      pairs[j + 1] = pairs[j]
      j = j - 1
    }
    pairs[j + 1] = cur
  }
  let bd_parts : Array[String] = []
  for p in pairs {
    bd_parts.push(p.0 + " " + p.1.to_string())
  }
  let body = if lines.length() > 0 {
    let all : Array[String] = ["order id\tpurchased\tvoided\tsource\treason"]
    for l in lines {
      all.push(l)
    }
    if bd_parts.length() > 0 {
      all.push("")
      all.push("reasons: " + join_strings(bd_parts, ", "))
    }
    join_strings(all, "\n")
  } else {
    "(no voided purchases in this window)"
  }
  "Google Play voided/refunded purchases for " +
  package_name +
  " (last " +
  days.to_string() +
  " day(s); " +
  rows.length().to_string() +
  " found):\n" +
  quote_retrieved_text(body, GPLAY_MAX_OUTPUT)
}

///|
pub fn gplay_parse_service_account(raw : String) -> PlanResult {
  let obj = match parse_json_obj(raw) {
    Some(v) => v
    None =>
      return plan_err(
        400,
        "reportsServiceAccount must be the Google Cloud Service Account JSON key",
        code="remedy_sa",
      )
  }
  let email = trim_str(j_text(obj, "client_email"))
  let key = trim_str(j_text(obj, "private_key"))
  let at = str_index_of(email, "@", 0)
  let valid_email = email.length() > 0 &&
    at > 0 &&
    !str_contains(email, " ") &&
    str_index_of(email, "@", at + 1) < 0 &&
    email.has_suffix(".iam.gserviceaccount.com") &&
    email.length() > at + 1 + 24
  if !valid_email || !str_contains(key, "PRIVATE KEY") {
    return plan_err(
      400,
      "reportsServiceAccount must contain a valid Google service account client_email and private_key",
      code="remedy_sa",
    )
  }
  plan_ok_obj(
    Map([
      ("client_email", Json::string(email)),
      ("private_key", Json::string(key)),
    ]),
  )
}

///|
fn parse_csv_rows_inner(csv : String, max_rows : Int) -> Array[Array[String]] {
  let rows : Array[Array[String]] = []
  let mut row : Array[String] = []
  let mut field = StringBuilder()
  let mut in_quotes = false
  let len = csv.length()
  let mut i = 0
  let row_non_empty = fn(r : Array[String]) -> Bool {
    for c in r {
      if trim_str(c).length() > 0 {
        return true
      }
    }
    false
  }
  while i < len {
    let ch = cu_at(csv, i)
    if in_quotes {
      if ch == 0x22 && i + 1 < len && cu_at(csv, i + 1) == 0x22 {
        field.write_char('"')
        i = i + 2
      } else if ch == 0x22 {
        in_quotes = false
        i = i + 1
      } else {
        field.write_string(sub_str(csv, i, i + 1))
        i = i + 1
      }
    } else if ch == 0x22 {
      in_quotes = true
      i = i + 1
    } else if ch == 0x2C {
      row.push(field.to_string())
      field = StringBuilder()
      i = i + 1
    } else if ch == 0x0D || ch == 0x0A {
      if ch == 0x0D && i + 1 < len && cu_at(csv, i + 1) == 0x0A {
        i = i + 2
      } else {
        i = i + 1
      }
      row.push(field.to_string())
      field = StringBuilder()
      if row_non_empty(row) {
        rows.push(row)
      }
      row = []
      if rows.length() >= max_rows {
        break
      }
    } else {
      field.write_string(sub_str(csv, i, i + 1))
      i = i + 1
    }
  }
  let tail = field.to_string()
  if tail.length() > 0 || row.length() > 0 {
    row.push(tail)
    if row_non_empty(row) {
      rows.push(row)
    }
  }
  rows
}

///|
pub fn gplay_parse_csv_rows(csv : String, max_rows : Int) -> String {
  let rows = parse_csv_rows_inner(csv, max_rows)
  let out : Array[Json] = []
  for r in rows {
    out.push(json_str_array(r))
  }
  Json::array(out).stringify()
}

///|
fn is_skip_total_header(h_lower : String) -> Bool {
  str_contains(h_lower, "date") ||
  str_contains(h_lower, "month") ||
  str_contains(h_lower, "package") ||
  str_contains(h_lower, "country") ||
  str_contains(h_lower, "source") ||
  str_contains(h_lower, "state") ||
  str_contains(h_lower, "currency") ||
  str_contains(h_lower, "version") ||
  str_contains(h_lower, "title") ||
  str_contains(h_lower, "product") ||
  str_contains(h_lower, "sku") ||
  str_contains(h_lower, "type")
}

///|
fn is_rate_header(h_lower : String) -> Bool {
  str_contains(h_lower, "average") ||
  str_contains(h_lower, "rate") ||
  str_contains(h_lower, "ratio") ||
  str_contains(h_lower, "percent")
}

///|
fn strip_commas(s : String) -> String {
  let sb = StringBuilder()
  for i = 0; i < s.length(); i = i + 1 {
    if cu_at(s, i) != 0x2C {
      sb.write_string(sub_str(s, i, i + 1))
    }
  }
  sb.to_string()
}

///|
pub fn gplay_summarize_play_csv(csv_text : String, max_rows : Int) -> String {
  let rows = parse_csv_rows_inner(csv_text, 5000)
  if rows.length() == 0 {
    return "(empty report)"
  }
  let head = rows[0]
  let keep_cols : Array[(String, Int)] = []
  for i = 0; i < head.length(); i = i + 1 {
    let h = trim_str(head[i])
    if h != "Package Name" {
      keep_cols.push((h, i))
    }
  }
  let hdr_cells : Array[String] = []
  for col in keep_cols {
    hdr_cells.push(cell_str(col.0, 300))
  }
  let summary_lines : Array[String] = [join_strings(hdr_cells, "\t")]
  let data_count = rows.length() - 1
  let start_idx = if data_count > max_rows {
    rows.length() - max_rows
  } else {
    1
  }
  let mut r_idx = rows.length() - 1
  while r_idx >= start_idx {
    let r = rows[r_idx]
    let cells : Array[String] = []
    for col in keep_cols {
      let val = if col.1 < r.length() { r[col.1] } else { "" }
      cells.push(cell_str(val, 300))
    }
    summary_lines.push(join_strings(cells, "\t"))
    r_idx = r_idx - 1
  }
  let totals : Array[String] = []
  for col in keep_cols {
    let hl = to_ascii_lower(col.0)
    if is_skip_total_header(hl) || is_rate_header(hl) {
      continue
    }
    let mut sum = 0.0
    let mut numeric = 0
    for ri = 1; ri < rows.length(); ri = ri + 1 {
      let r = rows[ri]
      if col.1 >= r.length() {
        continue
      }
      let cleaned = strip_commas(trim_str(r[col.1]))
      if cleaned.length() == 0 {
        continue
      }
      match parse_double_str(cleaned) {
        Some(val) if val - val == 0.0 => {
          sum = sum + val
          numeric = numeric + 1
        }
        _ => ()
      }
    }
    if numeric > 0 {
      let iv = sum.to_int64()
      let val_str = if iv.to_double() == sum {
        iv.to_string()
      } else {
        format_fixed(sum, 2)
      }
      totals.push(col.0 + ": " + val_str)
    }
  }
  if totals.length() > 0 {
    let shown_t : Array[String] = []
    let tcap = if totals.length() < 12 { totals.length() } else { 12 }
    for i = 0; i < tcap; i = i + 1 {
      shown_t.push(totals[i])
    }
    summary_lines.push("")
    summary_lines.push(
      "Totals across " +
      data_count.to_string() +
      " row(s): " +
      join_strings(shown_t, ", "),
    )
  }
  join_strings(summary_lines, "\n")
}

///|
fn granted_storage_scope(scopes_raw : String) -> Int {
  // -1 = unknown, 0 = false, 1 = true
  let trimmed = trim_str(scopes_raw)
  if trimmed.length() == 0 {
    return -1
  }
  for w in split_ws(trimmed) {
    if w == OAUTH_GOOGLE_PLAY_STORAGE_SCOPE {
      return 1
    }
  }
  0
}

///|
pub fn gplay_storage_refused_error(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let status = j_int_opt(m, "status").unwrap_or(502)
  let object_name = j_str(m, "objectName")
  let auth_mode = j_str(m, "authMode")
  let scopes = j_str(m, "oauthScopes")
  let storage_enabled = j_bool(m, "storageScopeEnabled")
  if status == 403 && auth_mode == "oauth" {
    if granted_storage_scope(scopes) == 1 {
      return plan_err(
        403,
        "Google Cloud Storage refused the connected Google account for Play Console reports (grant View app information and download bulk reports / View financial data in Play Console → Users and permissions)",
      )
    }
    if storage_enabled {
      return plan_err(
        401,
        "Reconnect Google Play Console in Apps to grant Cloud Storage read access (devstorage.read_only) for bulk reports",
        code="remedy_reconnect",
      )
    }
    return plan_err(
      403,
      "Google Cloud Storage refused the Google Play OAuth token because devstorage.read_only is awaiting Google OAuth verification (once verified, reconnecting Google Play Console grants read access automatically; optional reportsServiceAccount also works in Apps → Google Play Console)",
    )
  }
  let hint = if status == 403 {
    " (grant the service account View app information & download bulk reports / View financial data in Play Console)"
  } else {
    ""
  }
  plan_err(
    status,
    "Google Cloud Storage returned " +
    status.to_string() +
    " for " +
    object_name +
    hint,
  )
}

///|
fn gplay_report_candidates(
  kind : String,
  pkg : String,
  month : String,
) -> Array[String] {
  match kind {
    "installs" => ["stats/installs/installs_" + pkg + "_" + month + "_overview.csv"]
    "store_performance" =>
      [
        "stats/store_performance/store_performance_" +
        pkg +
        "_" +
        month +
        "_traffic_source.csv",
        "stats/store_performance/store_performance_" +
        pkg +
        "_" +
        month +
        "_overview.csv",
      ]
    "ratings" => ["stats/ratings/ratings_" + pkg + "_" + month + "_overview.csv"]
    "crashes" => ["stats/crashes/crashes_" + pkg + "_" + month + "_overview.csv"]
    "sales" =>
      ["sales/salesreport_" + month + ".zip", "sales/salesreport_" + month + ".csv"]
    "earnings" =>
      [
        "earnings/earnings_" + month + ".zip",
        "earnings/earnings_" + month + ".csv",
      ]
    "subscriptions" =>
      [
        "financial-stats/subscriptions/subscriptions_" +
        pkg +
        "_" +
        month +
        "_overview.csv",
      ]
    _ => []
  }
}

///|
pub fn gplay_plan_store_reports(input_json : String) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let pkg = j_str(m, "packageName")
  let kind = j_str(m, "kind")
  let month = j_str(m, "month")
  let input_bucket = j_str(m, "inputBucket")
  let saved_bucket = gplay_normalize_reports_bucket(j_str(m, "savedBucket"))
  let bucket = if input_bucket.length() > 0 { input_bucket } else { saved_bucket }
  let has_sa = trim_str(j_str(m, "reportsServiceAccount")).length() > 0
  let has_oauth = trim_str(j_str(m, "oauthToken")).length() > 0
  let granted = granted_storage_scope(j_str(m, "oauthScopes"))
  let storage_enabled = j_bool(m, "googlePlayStorageScope")
  if !has_sa && has_oauth {
    if storage_enabled && granted == 0 {
      return plan_err(
        401,
        "Reconnect Google Play Console in Apps to grant Cloud Storage read access (devstorage.read_only) for bulk reports",
        code="remedy_reconnect",
      )
    }
    if bucket.length() == 0 && !storage_enabled && granted != 1 {
      return plan_err(
        503,
        "Google Play bulk reports via one-click OAuth require the devstorage.read_only scope (awaiting Google OAuth verification) plus a synced reportsBucket. Do not ask a Space admin for reportsBucket or a Service Account JSON key until OAuth storage scope is verified (or unless reportsServiceAccount is already configured)",
      )
    }
  }
  if bucket.length() == 0 {
    return plan_err(
      400,
      "Set reportsBucket in Apps → Google Play Console (sync in one click from Play Console → Download reports via the xMatrix Chrome extension, or paste from Copy Cloud Storage URI, e.g. pubsite_prod_rev_…), or pass bucket=pubsite_prod_rev_… once",
      code="remedy_bucket",
    )
  }
  let auth_mode = if has_sa {
    "service_account"
  } else if has_oauth {
    "oauth"
  } else {
    return plan_err(
      400,
      "Connect Google Play Console or save reportsServiceAccount (Google Cloud Service Account JSON granted View app information & download bulk reports / View financial data in Play Console) to read Play Console Cloud Storage exports",
      code="remedy_sa",
    )
  }
  plan_ok_obj(
    Map([
      ("bucket", Json::string(bucket)),
      ("saveBucket", Json::boolean(input_bucket.length() > 0 && bucket != saved_bucket)),
      ("authMode", Json::string(auth_mode)),
      ("candidates", json_str_array(gplay_report_candidates(kind, pkg, month))),
    ]),
  )
}

///|
pub fn gplay_format_store_reports_list(
  package_name : String,
  bucket : String,
  listed_json : String,
) -> String {
  let listed = parse_json_obj(listed_json).unwrap_or(Map([]))
  let matched : Array[String] = []
  for item in j_arr(listed, "items") {
    match item {
      Object(o) => {
        let name = j_text(o, "name")
        if str_contains(name, package_name) {
          matched.push(name)
        }
      }
      _ => ()
    }
  }
  let start = if matched.length() > 40 { matched.length() - 40 } else { 0 }
  let rev : Array[String] = []
  let mut idx = matched.length() - 1
  while idx >= start {
    rev.push(matched[idx])
    idx = idx - 1
  }
  let body = if rev.length() > 0 {
    join_strings(rev, "\n")
  } else {
    "(no matching stats objects found)"
  }
  "Play Console export objects for " +
  package_name +
  " in " +
  bucket +
  " (newest first):\n" +
  quote_retrieved_text(body, GPLAY_MAX_OUTPUT)
}
