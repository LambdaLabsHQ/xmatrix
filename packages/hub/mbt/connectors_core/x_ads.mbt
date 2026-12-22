///|
/// Pure X Ads API v12 argument parsing, synchronous stats window resolution,
/// metric flattening, CTR/CPC/CPM calculations, and report formatting for
/// `packages/hub/src/connectors/actions/x-ads.ts`.

///|
const X_ADS_MAX_ENTITIES : Int = 20

///|
const X_ADS_MAX_LIST_LIMIT : Int = 50

///|
const X_ADS_MAX_SYNC_DAYS : Int = 7

///|
const X_ADS_HOUR_MS : Double = 3600000.0

///|
const X_ADS_MAX_SYNC_WINDOW_MS : Double = 604800000.0

///|
fn is_x_ads_entity_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 32 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_alnum(cu_at(s, i)) {
      return false
    }
  }
  true
}

///|
fn parse_x_ads_target(
  target : String,
  action_name : String,
) -> Result[(String, String), String] {
  let parts = split_char(target, 0x2F)
  if parts.length() == 2 &&
    is_x_account_target(parts[0]) &&
    is_x_ads_entity_id(parts[1]) {
    Ok((parts[0], parts[1]))
  } else {
    Err(
      "name an explicit X account and Ads Account ID: @x:" +
      action_name +
      ":<account>/<ads account id>",
    )
  }
}

///|
fn parse_x_ads_kv(text : String) -> Result[Map[String, String], String] {
  let options : Map[String, String] = Map([])
  for token in split_ws(text) {
    let eq = str_index_of(token, "=", 0)
    if eq <= 0 || eq == token.length() - 1 {
      return Err("invalid option \"" + token + "\"; expected key=value")
    }
    let key = to_ascii_lower(sub_str(token, 0, eq))
    let value = sub_str(token, eq + 1, token.length())
    if options.contains(key) {
      return Err("duplicate option \"" + key + "\"")
    }
    options.set(key, value)
  }
  Ok(options)
}

///|
fn is_x_ads_metric_group(s : String) -> Bool {
  s == "ENGAGEMENT" ||
  s == "BILLING" ||
  s == "VIDEO" ||
  s == "MEDIA" ||
  s == "WEB_CONVERSION" ||
  s == "MOBILE_CONVERSION" ||
  s == "LIFE_TIME_VALUE_MOBILE_CONVERSION"
}

///|
pub fn x_ads_parse_action(
  action : String,
  target : String,
  text : String,
) -> PlanResult {
  if action == "ads_accounts" {
    if trim_str(text).length() > 0 {
      return plan_err(400, "ads_accounts does not take extra text")
    }
    if is_x_account_target(target) {
      return plan_ok_obj(Map([("account", Json::string(target))]))
    }
    return plan_err(
      400,
      "name an explicit X account ID or @handle: @x:ads_accounts:<account>",
    )
  }
  if action == "ads_campaigns" || action == "ads_funding" {
    let (account, ads_id) = match parse_x_ads_target(target, action) {
      Ok(p) => p
      Err(e) => return plan_err(400, e)
    }
    let options = match parse_x_ads_kv(text) {
      Ok(v) => v
      Err(e) => return plan_err(400, e)
    }
    let mut with_deleted = "false"
    let mut limit = X_ADS_MAX_LIST_LIMIT.to_string()
    for key, value in options {
      if key == "with_deleted" {
        if value != "true" && value != "false" {
          return plan_err(400, "with_deleted must be true or false")
        }
        with_deleted = value
      } else if key == "limit" {
        match parse_uint_str(value) {
          Some(n) if n >= 1 && n <= X_ADS_MAX_LIST_LIMIT =>
            limit = n.to_string()
          Some(_) =>
            return plan_err(
              400,
              "limit must be between 1 and " + X_ADS_MAX_LIST_LIMIT.to_string(),
            )
          None =>
            return plan_err(
              400,
              "limit must be an integer between 1 and " +
              X_ADS_MAX_LIST_LIMIT.to_string(),
            )
        }
      } else {
        return plan_err(400, "unknown option \"" + key + "\" for " + action)
      }
    }
    return plan_ok_obj(
      Map([
        ("account", Json::string(account)),
        ("adsAccountId", Json::string(ads_id)),
        ("withDeleted", Json::string(with_deleted)),
        ("limit", Json::string(limit)),
      ]),
    )
  }
  let (account, ads_id) = match parse_x_ads_target(target, "ads_stats") {
    Ok(p) => p
    Err(e) => return plan_err(400, e)
  }
  let options = match parse_x_ads_kv(text) {
    Ok(v) => v
    Err(e) => return plan_err(400, e)
  }
  let mut entity = "CAMPAIGN"
  let mut ids = ""
  let mut days = X_ADS_MAX_SYNC_DAYS.to_string()
  let mut start = ""
  let mut end = ""
  let mut granularity = "TOTAL"
  let mut placement = "ALL_ON_TWITTER"
  let mut metrics = "ENGAGEMENT,BILLING,VIDEO"
  for key, value in options {
    if key == "entity" {
      let u = to_ascii_upper(value)
      if u != "ACCOUNT" && u != "CAMPAIGN" && u != "LINE_ITEM" {
        return plan_err(400, "entity must be ACCOUNT, CAMPAIGN, or LINE_ITEM")
      }
      entity = u
    } else if key == "ids" {
      let raw_list = split_char(value, 0x2C)
      let clean : Array[String] = []
      for item in raw_list {
        let t = trim_str(item)
        if t.length() > 0 {
          clean.push(t)
        }
      }
      let mut all_ok = clean.length() >= 1 &&
        clean.length() <= X_ADS_MAX_ENTITIES
      if all_ok {
        for id in clean {
          if !is_x_ads_entity_id(id) {
            all_ok = false
            break
          }
        }
      }
      if !all_ok {
        return plan_err(
          400,
          "ids must be 1 to " +
          X_ADS_MAX_ENTITIES.to_string() +
          " comma-separated alphanumeric X Ads entity IDs",
        )
      }
      ids = join_strings(clean, ",")
    } else if key == "days" {
      match parse_uint_str(value) {
        Some(n) if n >= 1 && n <= X_ADS_MAX_SYNC_DAYS => days = n.to_string()
        Some(_) =>
          return plan_err(
            400,
            "days must be between 1 and " +
            X_ADS_MAX_SYNC_DAYS.to_string() +
            " (X Ads synchronous stats limit)",
          )
        None =>
          return plan_err(
            400,
            "days must be an integer between 1 and " +
            X_ADS_MAX_SYNC_DAYS.to_string(),
          )
      }
    } else if key == "start" {
      if parse_iso_ts_ms(value) is None {
        return plan_err(
          400,
          "start must be an ISO-8601 timestamp (e.g. 2026-12-16T00:00:00Z)",
        )
      }
      start = value
    } else if key == "end" {
      if parse_iso_ts_ms(value) is None {
        return plan_err(
          400,
          "end must be an ISO-8601 timestamp (e.g. 2026-12-18T00:00:00Z)",
        )
      }
      end = value
    } else if key == "granularity" {
      let u = to_ascii_upper(value)
      if u != "TOTAL" && u != "HOUR" && u != "DAY" {
        return plan_err(400, "granularity must be TOTAL, HOUR, or DAY")
      }
      granularity = u
    } else if key == "placement" {
      let u = to_ascii_upper(value)
      if u != "ALL_ON_TWITTER" && u != "PUBLISHER_NETWORK" {
        return plan_err(
          400,
          "placement must be ALL_ON_TWITTER or PUBLISHER_NETWORK",
        )
      }
      placement = u
    } else if key == "metrics" {
      let seen : Map[String, Bool] = Map([])
      let groups : Array[String] = []
      for item in split_char(value, 0x2C) {
        let g = to_ascii_upper(trim_str(item))
        if g.length() > 0 && !seen.contains(g) {
          seen.set(g, true)
          groups.push(g)
        }
      }
      let mut all_ok = groups.length() >= 1
      if all_ok {
        for g in groups {
          if !is_x_ads_metric_group(g) {
            all_ok = false
            break
          }
        }
      }
      if !all_ok {
        return plan_err(
          400,
          "metrics must be comma-separated values from: ENGAGEMENT, BILLING, VIDEO, MEDIA, WEB_CONVERSION, MOBILE_CONVERSION, LIFE_TIME_VALUE_MOBILE_CONVERSION",
        )
      }
      metrics = join_strings(groups, ",")
    } else {
      return plan_err(400, "unknown option \"" + key + "\" for ads_stats")
    }
  }
  if end.length() > 0 && start.length() == 0 {
    return plan_err(400, "specify start= when providing end=")
  }
  if start.length() > 0 && end.length() > 0 {
    let s_ms = parse_iso_ts_ms(start).unwrap_or(0.0)
    let e_ms = parse_iso_ts_ms(end).unwrap_or(0.0)
    if e_ms <= s_ms {
      return plan_err(400, "end must be after start")
    }
    if e_ms - s_ms > X_ADS_MAX_SYNC_WINDOW_MS {
      return plan_err(
        400,
        "start to end exceeds X Ads synchronous stats maximum of " +
        X_ADS_MAX_SYNC_DAYS.to_string() +
        " days",
      )
    }
  }
  let out : Map[String, Json] = Map([
    ("account", Json::string(account)),
    ("adsAccountId", Json::string(ads_id)),
    ("entity", Json::string(entity)),
    ("days", Json::string(days)),
    ("granularity", Json::string(granularity)),
    ("placement", Json::string(placement)),
    ("metrics", Json::string(metrics)),
  ])
  if ids.length() > 0 {
    out.set("ids", Json::string(ids))
  }
  if start.length() > 0 {
    out.set("start", Json::string(start))
  }
  if end.length() > 0 {
    out.set("end", Json::string(end))
  }
  plan_ok_obj(out)
}

///|
fn ceil_hour_utc_ms(ms : Double) -> Double {
  (ms / X_ADS_HOUR_MS).ceil() * X_ADS_HOUR_MS
}

///|
pub fn x_ads_resolve_window(input_json : String, now_ms : Double) -> PlanResult {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let start = j_str(m, "start")
  if start.length() > 0 {
    let start_ms = parse_iso_ts_ms(start).unwrap_or(0.0)
    let end_raw = j_str(m, "end")
    let end_time = if end_raw.length() > 0 {
      end_raw
    } else {
      let cap = start_ms + X_ADS_MAX_SYNC_WINDOW_MS
      let bound = if now_ms < cap { now_ms } else { cap }
      format_iso_utc_ms(ceil_hour_utc_ms(bound), false)
    }
    let end_ms = parse_iso_ts_ms(end_time).unwrap_or(0.0)
    if end_ms <= start_ms || end_ms - start_ms > X_ADS_MAX_SYNC_WINDOW_MS {
      return plan_err(
        400,
        "X Ads synchronous stats window must be positive and at most " +
        X_ADS_MAX_SYNC_DAYS.to_string() +
        " days",
      )
    }
    return plan_ok_obj(
      Map([
        ("startTime", Json::string(start)),
        ("endTime", Json::string(end_time)),
      ]),
    )
  }
  let days_raw = parse_uint_str(j_str(m, "days")).unwrap_or(X_ADS_MAX_SYNC_DAYS)
  let days = if days_raw < 1 {
    1
  } else if days_raw > X_ADS_MAX_SYNC_DAYS {
    X_ADS_MAX_SYNC_DAYS
  } else {
    days_raw
  }
  let end_ms = ceil_hour_utc_ms(now_ms)
  let start_ms = end_ms - days.to_double() * 24.0 * X_ADS_HOUR_MS
  plan_ok_obj(
    Map([
      ("startTime", Json::string(format_iso_utc_ms(start_ms, false))),
      ("endTime", Json::string(format_iso_utc_ms(end_ms, false))),
    ]),
  )
}

///|
fn x_ads_trim_str(m : Map[String, Json], k : String) -> String? {
  match j_str_opt(m, k) {
    Some(s) => {
      let t = trim_str(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
fn x_ads_num(m : Map[String, Json], k : String) -> Double? {
  match j_num_opt(m, k) {
    Some(n) if n - n == 0.0 => Some(n)
    _ => None
  }
}

///|
fn x_ads_format_money(micro : Double?, currency : String) -> String {
  match micro {
    None => "—"
    Some(m) => {
      let amount = format_fixed(m / 1000000.0, 2)
      if currency.length() == 0 || currency == "USD" {
        "$" + amount
      } else {
        currency + " " + amount
      }
    }
  }
}

///|
fn x_ads_format_pct(num : Double, denom : Double?) -> String {
  match denom {
    Some(d) if d > 0.0 => format_fixed(num / d * 100.0, 2) + "%"
    _ => "—"
  }
}

///|
fn round_to_4(v : Double) -> Double {
  let s = format_fixed(v, 4)
  parse_double_str(s).unwrap_or(v)
}

///|
pub fn x_ads_format_accounts(
  username : String,
  payload_json : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let rows = j_arr(payload, "data")
  let limit = if rows.length() < X_ADS_MAX_LIST_LIMIT {
    rows.length()
  } else {
    X_ADS_MAX_LIST_LIMIT
  }
  let items : Array[Json] = []
  let lines : Array[String] = []
  for i = 0; i < limit; i = i + 1 {
    let row = match rows[i] {
      Object(o) => o
      _ => Map([])
    }
    let id = x_ads_trim_str(row, "id").unwrap_or("unknown")
    let name = x_ads_trim_str(row, "name").unwrap_or("(unnamed)")
    let approval = x_ads_trim_str(row, "approval_status").unwrap_or("unknown")
    let tz = x_ads_trim_str(row, "timezone").unwrap_or("unknown")
    let biz = x_ads_trim_str(row, "business_name")
    let deleted = j_bool_opt(row, "deleted") == Some(true)
    let item_obj : Map[String, Json] = Map([
      ("id", Json::string(id)),
      ("name", Json::string(name)),
      ("approvalStatus", Json::string(approval)),
      ("timezone", Json::string(tz)),
      ("deleted", Json::boolean(deleted)),
    ])
    let biz_str = match biz {
      Some(b) => {
        item_obj.set("businessName", Json::string(b))
        " | business=" + b
      }
      None => ""
    }
    items.push(Json::object(item_obj))
    lines.push(
      id +
      " | " +
      name +
      " | status=" +
      approval +
      " | tz=" +
      tz +
      biz_str +
      (if deleted { " | deleted" } else { "" }),
    )
  }
  let body = if lines.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "No X Ads accounts accessible to this X account."
  }
  Json::object(
    Map([
      (
        "summary",
        Json::string(
          "X Ads accounts for @" +
          username +
          " (" +
          items.length().to_string() +
          "):\n" +
          quote_retrieved_text(body, 6000),
        ),
      ),
      (
        "data",
        Json::object(
          Map([
            ("account", Json::string(username)),
            ("adsAccounts", Json::array(items)),
          ]),
        ),
      ),
    ]),
  ).stringify()
}

///|
pub fn x_ads_format_campaigns(
  username : String,
  ads_account_id : String,
  limit_in : Int,
  payload_json : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let rows = j_arr(payload, "data")
  let limit = if rows.length() < limit_in { rows.length() } else { limit_in }
  let items : Array[Json] = []
  let lines : Array[String] = []
  for i = 0; i < limit; i = i + 1 {
    let row = match rows[i] {
      Object(o) => o
      _ => Map([])
    }
    let id = x_ads_trim_str(row, "id").unwrap_or("unknown")
    let name = x_ads_trim_str(row, "name").unwrap_or("(unnamed)")
    let status = x_ads_trim_str(row, "entity_status").unwrap_or("unknown")
    let currency = x_ads_trim_str(row, "currency").unwrap_or("USD")
    let daily = x_ads_num(row, "daily_budget_amount_local_micro")
    let total = x_ads_num(row, "total_budget_amount_local_micro")
    let start_t = x_ads_trim_str(row, "start_time")
    let end_t = x_ads_trim_str(row, "end_time")
    let funding = x_ads_trim_str(row, "funding_instrument_id")
    let servable = j_bool_opt(row, "servable")
    let cobj : Map[String, Json] = Map([
      ("id", Json::string(id)),
      ("name", Json::string(name)),
      ("status", Json::string(status)),
      ("currency", Json::string(currency)),
    ])
    match daily {
      Some(v) => cobj.set("dailyBudgetMicro", Json::number(v))
      None => ()
    }
    match total {
      Some(v) => cobj.set("totalBudgetMicro", Json::number(v))
      None => ()
    }
    match start_t {
      Some(v) => cobj.set("startTime", Json::string(v))
      None => ()
    }
    match end_t {
      Some(v) => cobj.set("endTime", Json::string(v))
      None => ()
    }
    match funding {
      Some(v) => cobj.set("fundingInstrumentId", Json::string(v))
      None => ()
    }
    match servable {
      Some(v) => cobj.set("servable", Json::boolean(v))
      None => ()
    }
    items.push(Json::object(cobj))
    lines.push(
      id +
      " | " +
      name +
      " | " +
      status +
      " | daily=" +
      x_ads_format_money(daily, currency) +
      " | total=" +
      x_ads_format_money(total, currency) +
      " | start=" +
      start_t.unwrap_or("—") +
      " | end=" +
      end_t.unwrap_or("none") +
      (match funding {
        Some(f) => " | funding=" + f
        None => ""
      }),
    )
  }
  let body = if lines.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "No campaigns found in X Ads account " + ads_account_id + "."
  }
  Json::object(
    Map([
      (
        "summary",
        Json::string(
          "X Ads campaigns for " +
          ads_account_id +
          " via @" +
          username +
          " (" +
          items.length().to_string() +
          "):\n" +
          quote_retrieved_text(body, 10000),
        ),
      ),
      (
        "url",
        Json::string(
          "https://ads.x.com/manager/" + ads_account_id + "/campaigns",
        ),
      ),
      (
        "data",
        Json::object(
          Map([
            ("adsAccountId", Json::string(ads_account_id)),
            ("campaigns", Json::array(items)),
          ]),
        ),
      ),
    ]),
  ).stringify()
}

///|
pub fn x_ads_format_funding(
  username : String,
  ads_account_id : String,
  limit_in : Int,
  payload_json : String,
) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let rows = j_arr(payload, "data")
  let limit = if rows.length() < limit_in { rows.length() } else { limit_in }
  let items : Array[Json] = []
  let lines : Array[String] = []
  for i = 0; i < limit; i = i + 1 {
    let row = match rows[i] {
      Object(o) => o
      _ => Map([])
    }
    let id = x_ads_trim_str(row, "id").unwrap_or("unknown")
    let typ = x_ads_trim_str(row, "type").unwrap_or("unknown")
    let desc = x_ads_trim_str(row, "description").unwrap_or("")
    let status = x_ads_trim_str(row, "entity_status").unwrap_or("unknown")
    let currency = x_ads_trim_str(row, "currency").unwrap_or("USD")
    let credit_lim = x_ads_num(row, "credit_limit_local_micro")
    let funded = x_ads_num(row, "funded_amount_local_micro")
    let remaining = x_ads_num(row, "credit_remaining_local_micro")
    let able = j_bool_opt(row, "able_to_fund")
    let start_t = x_ads_trim_str(row, "start_time")
    let end_t = x_ads_trim_str(row, "end_time")
    let fobj : Map[String, Json] = Map([
      ("id", Json::string(id)),
      ("type", Json::string(typ)),
      ("description", Json::string(desc)),
      ("status", Json::string(status)),
      ("currency", Json::string(currency)),
    ])
    match credit_lim {
      Some(v) => fobj.set("creditLimitMicro", Json::number(v))
      None => ()
    }
    match funded {
      Some(v) => fobj.set("fundedAmountMicro", Json::number(v))
      None => ()
    }
    match remaining {
      Some(v) => fobj.set("creditRemainingMicro", Json::number(v))
      None => ()
    }
    match able {
      Some(v) => fobj.set("ableToFund", Json::boolean(v))
      None => ()
    }
    match start_t {
      Some(v) => fobj.set("startTime", Json::string(v))
      None => ()
    }
    match end_t {
      Some(v) => fobj.set("endTime", Json::string(v))
      None => ()
    }
    items.push(Json::object(fobj))
    let rem_str = match remaining {
      Some(_) => " | remaining=" + x_ads_format_money(remaining, currency)
      None => ""
    }
    let able_str = match able {
      Some(v) => " | able_to_fund=" + (if v { "true" } else { "false" })
      None => ""
    }
    lines.push(
      id +
      " | " +
      typ +
      (if desc.length() > 0 { " (" + desc + ")" } else { "" }) +
      " | " +
      status +
      " | limit=" +
      x_ads_format_money(credit_lim, currency) +
      " | funded=" +
      x_ads_format_money(funded, currency) +
      rem_str +
      able_str,
    )
  }
  let body = if lines.length() > 0 {
    join_strings(lines, "\n")
  } else {
    "No funding instruments found in X Ads account " + ads_account_id + "."
  }
  let note = "Note: X Ads API v12 funding_instruments reports payment/credit lines; Premium Business coupon credit balances may only appear in Ads Manager Billing."
  Json::object(
    Map([
      (
        "summary",
        Json::string(
          "X Ads funding instruments for " +
          ads_account_id +
          " via @" +
          username +
          " (" +
          items.length().to_string() +
          "):\n" +
          quote_retrieved_text(body, 8000) +
          "\n" +
          note,
        ),
      ),
      (
        "url",
        Json::string(
          "https://ads.x.com/manager/" + ads_account_id + "/billing?tab=cc",
        ),
      ),
      (
        "data",
        Json::object(
          Map([
            ("adsAccountId", Json::string(ads_account_id)),
            ("fundingInstruments", Json::array(items)),
          ]),
        ),
      ),
    ]),
  ).stringify()
}

///|
pub fn x_ads_extract_entity_meta(listed_json : String) -> String {
  let payload = parse_json_obj(listed_json).unwrap_or(Map([]))
  let rows = j_arr(payload, "data")
  let limit = if rows.length() < X_ADS_MAX_ENTITIES {
    rows.length()
  } else {
    X_ADS_MAX_ENTITIES
  }
  let ids : Array[String] = []
  let meta_by_id : Map[String, Json] = Map([])
  for i = 0; i < limit; i = i + 1 {
    let row = match rows[i] {
      Object(o) => o
      _ => continue
    }
    let id = match x_ads_trim_str(row, "id") {
      Some(s) if is_x_ads_entity_id(s) => s
      _ => continue
    }
    ids.push(id)
    let meta : Map[String, Json] = Map([("id", Json::string(id))])
    let opt_str = fn(src : String, dst : String) {
      match x_ads_trim_str(row, src) {
        Some(v) => meta.set(dst, Json::string(v))
        None => ()
      }
    }
    opt_str("campaign_id", "campaignId")
    opt_str("objective", "objective")
    opt_str("name", "name")
    opt_str("entity_status", "status")
    opt_str("currency", "currency")
    opt_str("start_time", "startTime")
    opt_str("end_time", "endTime")
    match x_ads_num(row, "daily_budget_amount_local_micro") {
      Some(v) => meta.set("dailyBudgetMicro", Json::number(v))
      None => ()
    }
    match x_ads_num(row, "total_budget_amount_local_micro") {
      Some(v) => meta.set("totalBudgetMicro", Json::number(v))
      None => ()
    }
    meta_by_id.set(id, Json::object(meta))
  }
  Json::object(
    Map([
      ("entityIds", json_str_array(ids)),
      ("metaById", Json::object(meta_by_id)),
    ]),
  ).stringify()
}

///|
fn flatten_x_ads_metrics(node : Map[String, Json]) -> Map[String, Double] {
  let flat : Map[String, Double] = Map([])
  let add_val = fn(k : String, v : Json) {
    match v {
      Array(arr) =>
        for p in arr {
          match p {
            Number(n, ..) if n - n == 0.0 =>
              flat.set(k, flat.get(k).unwrap_or(0.0) + n)
            _ => ()
          }
        }
      Number(n, ..) if n - n == 0.0 =>
        flat.set(k, flat.get(k).unwrap_or(0.0) + n)
      _ => ()
    }
  }
  for k, v in node {
    match v {
      Object(sub) =>
        for mk, mv in sub {
          add_val(mk, mv)
        }
      _ => add_val(k, v)
    }
  }
  flat
}

///|
priv struct XAdsPerf {
  spend_micro : Double?
  impressions : Double?
  clicks : Double?
  url_clicks : Double?
  engagements : Double?
}

///|
fn opt_double_json(v : Double?) -> Json {
  match v {
    Some(n) => Json::number(n)
    None => Json::null()
  }
}

///|
fn format_x_ads_count(v : Double) -> String {
  let iv = v.to_int64()
  if iv.to_double() == v { iv.to_string() } else { v.to_string() }
}

///|
fn report_x_ads_perf(
  fields : XAdsPerf,
  currency : String,
) -> (Map[String, Json], String, String, String) {
  let spend = match fields.spend_micro {
    Some(sm) => Some(sm / 1000000.0)
    None => None
  }
  let has_impr = match fields.impressions {
    Some(im) if im != 0.0 => true
    _ => false
  }
  let impr_val = fields.impressions.unwrap_or(0.0)
  let rate = fn(count : Double?) -> Double? {
    match count {
      Some(c) if has_impr => Some(round_to_4(c / impr_val * 100.0))
      _ => None
    }
  }
  let cost = fn(count : Double?) -> Double? {
    match (count, spend) {
      (Some(c), Some(sp)) if c != 0.0 => Some(sp / c)
      _ => None
    }
  }
  let rounded_opt = fn(v : Double?) -> Double? {
    match v {
      Some(n) => Some(round_to_4(n))
      None => None
    }
  }
  let cpm = match spend {
    Some(sp) if has_impr => Some(sp / impr_val * 1000.0)
    _ => None
  }
  let money_opt = fn(v : Double?) -> String {
    match v {
      Some(n) => x_ads_format_money(Some(n * 1000000.0), currency)
      None => "—"
    }
  }
  let describe = fn(count : Double?) -> String {
    match count {
      None => "—"
      Some(c) =>
        format_x_ads_count(c) +
        " (CTR " +
        x_ads_format_pct(c, fields.impressions) +
        ", CPC " +
        money_opt(cost(count)) +
        ")"
    }
  }
  let data : Map[String, Json] = Map([
    ("spendMicro", opt_double_json(fields.spend_micro)),
    ("impressions", opt_double_json(fields.impressions)),
    ("clicks", opt_double_json(fields.clicks)),
    ("urlClicks", opt_double_json(fields.url_clicks)),
    ("engagements", opt_double_json(fields.engagements)),
    ("currency", Json::string(currency)),
    ("spend", opt_double_json(spend)),
    ("cpm", opt_double_json(rounded_opt(cpm))),
    ("clickRate", opt_double_json(rate(fields.clicks))),
    ("costPerClick", opt_double_json(rounded_opt(cost(fields.clicks)))),
    ("linkCtr", opt_double_json(rate(fields.url_clicks))),
    ("linkCpc", opt_double_json(rounded_opt(cost(fields.url_clicks)))),
  ])
  let impr_str = match fields.impressions {
    Some(im) => format_int_commas(im.to_int64())
    None => "—"
  }
  let cpm_str = money_opt(cpm)
  let traffic = "Clicks: " +
    describe(fields.clicks) +
    " | Link clicks: " +
    describe(fields.url_clicks)
  (data, impr_str, cpm_str, traffic)
}

///|
fn sum_opt_doubles(vals : Array[Double?]) -> Double? {
  let mut acc = 0.0
  for v in vals {
    match v {
      Some(n) => acc = acc + n
      None => return None
    }
  }
  Some(acc)
}

///|
pub fn x_ads_format_stats_report(input_json : String) -> String {
  let m = parse_json_obj(input_json).unwrap_or(Map([]))
  let username = j_str(m, "username")
  let ads_account_id = j_str(m, "adsAccountId")
  let entity = j_str(m, "entity")
  let start_time = j_str(m, "startTime")
  let end_time = j_str(m, "endTime")
  let granularity = j_str(m, "granularity")
  let placement = j_str(m, "placement")
  let metrics_str = j_str(m, "metrics")
  let entity_ids = json_to_str_array(j_arr(m, "entityIds"))
  let meta_by_id = j_obj(m, "metaById")
  let payload = j_obj(m, "payload")
  let stats_by_id : Map[String, Map[String, Double]] = Map([])
  for item in j_arr(payload, "data") {
    let row = match item {
      Object(o) => o
      _ => continue
    }
    let id = match x_ads_trim_str(row, "id") {
      Some(s) => s
      None => continue
    }
    let combined : Map[String, Double] = Map([])
    for seg in j_arr(row, "id_data") {
      match seg {
        Object(so) => {
          let flat = flatten_x_ads_metrics(j_obj(so, "metrics"))
          for k, v in flat {
            combined.set(k, combined.get(k).unwrap_or(0.0) + v)
          }
        }
        _ => ()
      }
    }
    stats_by_id.set(id, combined)
  }
  let row_texts : Array[String] = []
  let parsed_entities : Array[Json] = []
  let spends : Array[Double?] = []
  let imprs : Array[Double?] = []
  let clicks_arr : Array[Double?] = []
  let uclicks_arr : Array[Double?] = []
  let engs : Array[Double?] = []
  let mut first_currency = "USD"
  for idx = 0; idx < entity_ids.length(); idx = idx + 1 {
    let id = entity_ids[idx]
    let meta = match meta_by_id.get(id) {
      Some(Object(o)) => Some(o)
      _ => None
    }
    let metrics = stats_by_id.get(id).unwrap_or(Map([]))
    let currency = match meta {
      Some(mo) => x_ads_trim_str(mo, "currency").unwrap_or("USD")
      None => "USD"
    }
    if idx == 0 {
      first_currency = currency
    }
    let perf : XAdsPerf = {
      spend_micro: metrics.get("billed_charge_local_micro"),
      impressions: metrics.get("impressions"),
      clicks: metrics.get("clicks"),
      url_clicks: metrics.get("url_clicks"),
      engagements: metrics.get("engagements"),
    }
    spends.push(perf.spend_micro)
    imprs.push(perf.impressions)
    clicks_arr.push(perf.clicks)
    uclicks_arr.push(perf.url_clicks)
    engs.push(perf.engagements)
    let (perf_data, impr_str, cpm_str, traffic) = report_x_ads_perf(
      perf,
      currency,
    )
    let likes = metrics.get("likes").unwrap_or(0.0)
    let retweets = metrics.get("retweets").unwrap_or(0.0)
    let replies = metrics.get("replies").unwrap_or(0.0)
    let follows = metrics.get("follows").unwrap_or(0.0)
    let v_starts = metrics.get("video_content_starts").unwrap_or(0.0)
    let v_mrc = metrics.get("video_mrc_views").unwrap_or(0.0)
    let v_total = metrics.get("video_total_views").unwrap_or(0.0)
    let v25 = metrics.get("video_views_25").unwrap_or(0.0)
    let v50 = metrics.get("video_views_50").unwrap_or(0.0)
    let v75 = metrics.get("video_views_75").unwrap_or(0.0)
    let v100 = metrics.get("video_views_100").unwrap_or(0.0)
    let header = match meta {
      Some(mo) =>
        match x_ads_trim_str(mo, "name") {
          Some(nm) =>
            id +
            " (" +
            nm +
            ")" +
            (match x_ads_trim_str(mo, "status") {
              Some(st) => " [" + st + "]"
              None => ""
            })
          None => id
        }
      None => id
    }
    let cap_str = match meta {
      Some(mo) =>
        match x_ads_num(mo, "totalBudgetMicro") {
          Some(tb) => " / " + x_ads_format_money(Some(tb), currency) + " cap"
          None => ""
        }
      None => ""
    }
    let eng_str = match perf.engagements {
      None => "—"
      Some(e) =>
        format_x_ads_count(e) +
        " (" +
        x_ads_format_pct(e, perf.impressions) +
        ")"
    }
    let lines : Array[String] = [
      header,
      "  Spend: " +
      x_ads_format_money(perf.spend_micro, currency) +
      cap_str +
      " | Impressions: " +
      impr_str +
      " | CPM: " +
      cpm_str,
      "  " + traffic + " | Engagements: " + eng_str,
      "  Social: likes=" +
      format_x_ads_count(likes) +
      ", reposts=" +
      format_x_ads_count(retweets) +
      ", replies=" +
      format_x_ads_count(replies) +
      ", follows=" +
      format_x_ads_count(follows),
    ]
    match meta {
      Some(mo) =>
        match x_ads_trim_str(mo, "campaignId") {
          Some(cid) =>
            lines.push(
              "  Ad group: campaign=" +
              cid +
              " | objective=" +
              x_ads_trim_str(mo, "objective").unwrap_or("—") +
              " | daily=" +
              x_ads_format_money(x_ads_num(mo, "dailyBudgetMicro"), currency) +
              " | start=" +
              x_ads_trim_str(mo, "startTime").unwrap_or("—") +
              " | end=" +
              x_ads_trim_str(mo, "endTime").unwrap_or("—"),
            )
          None => ()
        }
      None => ()
    }
    if v_starts > 0.0 || v_total > 0.0 || v100 > 0.0 {
      lines.push(
        "  Video: starts=" +
        format_x_ads_count(v_starts) +
        ", 2s(MRC)=" +
        format_x_ads_count(v_mrc) +
        ", views=" +
        format_x_ads_count(v_total) +
        ", 25%=" +
        format_x_ads_count(v25) +
        ", 50%=" +
        format_x_ads_count(v50) +
        ", 75%=" +
        format_x_ads_count(v75) +
        ", 100%=" +
        format_x_ads_count(v100) +
        " (complete " +
        x_ads_format_pct(v100, perf.impressions) +
        " impr / " +
        x_ads_format_pct(v100, Some(v_starts)) +
        " starts)",
      )
    }
    row_texts.push(join_strings(lines, "\n"))
    let entity_obj : Map[String, Json] = Map([("id", Json::string(id))])
    match meta {
      Some(mo) =>
        for k, v in mo {
          entity_obj.set(k, v)
        }
      None => ()
    }
    for k, v in perf_data {
      entity_obj.set(k, v)
    }
    entity_obj.set("likes", Json::number(likes))
    entity_obj.set("retweets", Json::number(retweets))
    entity_obj.set("replies", Json::number(replies))
    entity_obj.set("follows", Json::number(follows))
    entity_obj.set("videoStarts", Json::number(v_starts))
    entity_obj.set("videoMrcViews", Json::number(v_mrc))
    entity_obj.set("videoTotalViews", Json::number(v_total))
    entity_obj.set("video25", Json::number(v25))
    entity_obj.set("video50", Json::number(v50))
    entity_obj.set("video75", Json::number(v75))
    entity_obj.set("video100", Json::number(v100))
    parsed_entities.push(Json::object(entity_obj))
  }
  let total_perf : XAdsPerf = {
    spend_micro: sum_opt_doubles(spends),
    impressions: sum_opt_doubles(imprs),
    clicks: sum_opt_doubles(clicks_arr),
    url_clicks: sum_opt_doubles(uclicks_arr),
    engagements: sum_opt_doubles(engs),
  }
  let (tot_data, tot_impr, tot_cpm, tot_traffic) = report_x_ads_perf(
    total_perf,
    first_currency,
  )
  let tot_eng = match total_perf.engagements {
    Some(e) => format_x_ads_count(e)
    None => "—"
  }
  let totals_line = "Total (" +
    entity_ids.length().to_string() +
    " " +
    to_ascii_lower(entity) +
    "): Spend " +
    x_ads_format_money(total_perf.spend_micro, first_currency) +
    " | Impressions " +
    tot_impr +
    " | CPM " +
    tot_cpm +
    " | " +
    tot_traffic +
    " | Engagements " +
    tot_eng
  let report_parts : Array[String] = [
    totals_line,
    "X reports clicks and url_clicks separately. A dash indicates an unavailable value.",
  ]
  for rt in row_texts {
    report_parts.push(rt)
  }
  Json::object(
    Map([
      (
        "summary",
        Json::string(
          "X Ads stats for " +
          ads_account_id +
          " via @" +
          username +
          " (" +
          start_time +
          " → " +
          end_time +
          ", " +
          granularity +
          ", " +
          placement +
          "):\n" +
          quote_retrieved_text(join_strings(report_parts, "\n\n"), 12000),
        ),
      ),
      (
        "url",
        Json::string(
          "https://ads.x.com/manager/" + ads_account_id + "/campaigns",
        ),
      ),
      (
        "data",
        Json::object(
          Map([
            ("adsAccountId", Json::string(ads_account_id)),
            ("entity", Json::string(entity)),
            ("startTime", Json::string(start_time)),
            ("endTime", Json::string(end_time)),
            ("granularity", Json::string(granularity)),
            ("placement", Json::string(placement)),
            ("metricGroups", json_str_array(split_char(metrics_str, 0x2C))),
            ("totals", Json::object(tot_data)),
            ("entities", Json::array(parsed_entities)),
          ]),
        ),
      ),
    ]),
  ).stringify()
}
