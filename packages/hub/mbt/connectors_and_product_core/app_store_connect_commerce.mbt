///|
/// Pure App Store Connect analytics, subscriptions, and sales connector logic
/// (`app-store-connect-analytics.ts`, `app-store-connect-subscriptions.ts`, `app-store-connect-sales.ts`).

///|
const ASC_ANALYTICS_USAGE : String = "use <com.example.app> [report=engagement|downloads|installs|sessions|crashes|purchases|subscriptions|subscription_state|list] [granularity=daily|weekly|monthly] [days=1-31]"

///|
const ASC_SALES_USAGE : String = "use <com.example.app|*> [vendor=<vendor number>] [by=day|month] [days=1-31] [months=1-12]"

///|
const ASC_SUB_USAGE : String = "use <com.example.app|*> [kind=summary|events|subscriber] [vendor=<vendor number>] [days=1-31]"

///|
const ASC_FINANCE_USAGE : String = "use * [vendor=<vendor number>] [region=ZZ|US|EU|JP|…] [month=YYYY-MM]"

///|
fn asc_report_preset_names() -> Array[String] {
  ["engagement", "downloads", "installs", "sessions", "crashes", "purchases", "subscriptions", "subscription_state"]
}

///|
pub fn asc_parse_analytics_options_json(input : String) -> String {
  let options = match parse_keyed_options(input, ["report", "granularity", "days"], ASC_ANALYTICS_USAGE) {
    Ok(m) => m
    Err(e) => return err_json(e)
  }
  let report = ascii_lower(options.get("report").unwrap_or("engagement"))
  if report != "list" && !str_arr_contains(asc_report_preset_names(), report) {
    return err_json(ASC_ANALYTICS_USAGE)
  }
  let gran_key = ascii_lower(options.get("granularity").unwrap_or("daily"))
  let granularity = if gran_key == "daily" {
    "DAILY"
  } else if gran_key == "weekly" {
    "WEEKLY"
  } else if gran_key == "monthly" {
    "MONTHLY"
  } else {
    return err_json("granularity must be daily, weekly or monthly")
  }
  let max_count = if granularity == "DAILY" { 31 } else { 12 }
  let default_count = if granularity == "DAILY" { "7" } else { "4" }
  let days = match parse_int_strict(options.get("days").unwrap_or(default_count)) {
    Some(d) if d >= 1 && d <= max_count => d
    _ => return err_json("days must be a whole number from 1 to " + max_count.to_string() + " for " + gran_key)
  }
  let v : Map[String, Json] = Map([])
  v["report"] = j_str(report)
  v["granularity"] = j_str(granularity)
  v["days"] = j_int(days)
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_allowed_segment_host(hostname : String) -> Bool {
  let lower = ascii_lower(hostname)
  str_ends_with(lower, ".amazonaws.com") ||
  str_ends_with(lower, ".apple.com") ||
  str_ends_with(lower, ".mzstatic.com")
}

///|
pub fn asc_pick_report_request_index(requests_json : String) -> Int {
  let rows = parse_json_arr(requests_json).unwrap_or([])
  if rows.length() == 0 {
    return -1
  }
  for i = 0; i < rows.length(); i = i + 1 {
    let attrs = json_obj_or_empty(json_obj_or_empty(Some(rows[i])).get("attributes"))
    if json_text(attrs, "accessType") == "ONGOING" && !json_bool_or(attrs, "stoppedDueToInactivity", false) {
      return i
    }
  }
  for i = 0; i < rows.length(); i = i + 1 {
    let attrs = json_obj_or_empty(json_obj_or_empty(Some(rows[i])).get("attributes"))
    if json_text(attrs, "accessType") == "ONGOING" {
      return i
    }
  }
  0
}

///|
fn asc_top_entries(m : Map[String, Double], limit : Int) -> String {
  let entries = sorted_count_entries(m, true)
  let cap = int_min(entries.length(), limit)
  let parts : Array[String] = []
  for i = 0; i < cap; i = i + 1 {
    let (name, count) = entries[i]
    parts.push(cell_str(name) + " " + format_num_smart(count))
  }
  join_strings(parts, ", ")
}

///|
fn asc_append_top_breakdowns(lines : Array[String], groups : Array[(String, Map[String, Double])]) -> Unit {
  let mut separated = false
  for g in groups {
    if g.1.length() == 0 { continue }
    let formatted = asc_top_entries(g.1, 8)
    if !separated {
      lines.push("")
      separated = true
    }
    lines.push(g.0 + ": " + formatted)
  }
}

///|
fn asc_cell_at(row : Array[String], idx : Int) -> String {
  if idx >= 0 && idx < row.length() { row[idx] } else { "" }
}

///|
pub fn asc_summarize_analytics_tsv(preset : String, tsv_chunks_json : String) -> String {
  let chunks : Array[String] = []
  for item in parse_json_arr(tsv_chunks_json).unwrap_or([]) {
    match item { Json::String(s) => chunks.push(s); _ => () }
  }
  let (columns, rows) = parse_tsv_chunks(chunks)
  if columns.length() == 0 || rows.length() == 0 {
    return "(no rows in downloaded segments)"
  }
  let date_col = col_index(columns, ["Date"])
  let territory_col = col_index(columns, ["Territory"])
  let source_col = col_index(columns, ["Source Type"])
  let device_col = col_index(columns, ["Device"])
  let version_col = col_index(columns, ["App Version"])

  if preset == "engagement" {
    let event_col = col_index(columns, ["Event"])
    let counts_col = col_index(columns, ["Counts"])
    let unique_col = col_index(columns, ["Unique Counts"])
    let by_date : Map[String, (Double, Double, Double, Double)] = Map([])
    let sources : Map[String, Double] = Map([])
    let territories : Map[String, Double] = Map([])
    let devices : Map[String, Double] = Map([])
    for r in rows {
      let d_raw = trim_js(asc_cell_at(r, date_col))
      let date = if d_raw.length() > 0 { d_raw } else { "-" }
      let ev = ascii_lower(trim_js(asc_cell_at(r, event_col)))
      let count = parse_number_or_zero(asc_cell_at(r, counts_col))
      let unique = parse_number_or_zero(asc_cell_at(r, unique_col))
      let (imp, u_imp, pv, u_pv) = by_date.get(date).unwrap_or((0.0, 0.0, 0.0, 0.0))
      if str_contains(ev, "impression") {
        by_date[date] = (imp + count, u_imp + unique, pv, u_pv)
      } else if str_contains(ev, "page view") {
        by_date[date] = (imp, u_imp, pv + count, u_pv + unique)
      } else {
        by_date[date] = (imp, u_imp, pv, u_pv)
      }
      if source_col >= 0 { add_count_map(sources, asc_cell_at(r, source_col), count) }
      if territory_col >= 0 { add_count_map(territories, asc_cell_at(r, territory_col), count) }
      if device_col >= 0 { add_count_map(devices, asc_cell_at(r, device_col), count) }
    }
    let dates : Array[(String, (Double, Double, Double, Double))] = []
    by_date.each(fn(k, v) { dates.push((k, v)) })
    dates.sort_by(fn(a, b) { if b.0 > a.0 { 1 } else if b.0 < a.0 { -1 } else { 0 } })
    let mut t_imp = 0.0
    let mut t_uimp = 0.0
    let mut t_pv = 0.0
    let mut t_upv = 0.0
    let lines : Array[String] = ["date\timpressions\tunique imp\tpage views\tunique views\tview/imp"]
    for item in dates {
      let (date, (imp, u_imp, pv, u_pv)) = item
      t_imp = t_imp + imp
      t_uimp = t_uimp + u_imp
      t_pv = t_pv + pv
      t_upv = t_upv + u_pv
      let cvr = if imp > 0.0 { format_fixed_digits((pv / imp) * 100.0, 1) + "%" } else { "-" }
      lines.push(date + "\t" + format_num_smart(imp) + "\t" + format_num_smart(u_imp) + "\t" + format_num_smart(pv) + "\t" + format_num_smart(u_pv) + "\t" + cvr)
    }
    let tot_cvr = if t_imp > 0.0 { format_fixed_digits((t_pv / t_imp) * 100.0, 1) + "%" } else { "-" }
    lines.push("TOTAL\t" + format_num_smart(t_imp) + "\t" + format_num_smart(t_uimp) + "\t" + format_num_smart(t_pv) + "\t" + format_num_smart(t_upv) + "\t" + tot_cvr)
    asc_append_top_breakdowns(lines, [("top sources", sources), ("top territories", territories), ("devices", devices)])
    return join_strings(lines, "\n")
  }

  if preset == "downloads" {
    let type_col = col_index(columns, ["Download Type"])
    let counts_col = col_index(columns, ["Counts"])
    let by_date : Map[String, (Double, Double, Double, Double)] = Map([])
    let sources : Map[String, Double] = Map([])
    let territories : Map[String, Double] = Map([])
    let versions : Map[String, Double] = Map([])
    for r in rows {
      let d_raw = trim_js(asc_cell_at(r, date_col))
      let date = if d_raw.length() > 0 { d_raw } else { "-" }
      let kind = ascii_lower(trim_js(asc_cell_at(r, type_col)))
      let count = parse_number_or_zero(asc_cell_at(r, counts_col))
      let (first, redl, upd, tot) = by_date.get(date).unwrap_or((0.0, 0.0, 0.0, 0.0))
      if str_contains(kind, "first-time") {
        by_date[date] = (first + count, redl, upd, tot + count)
      } else if str_contains(kind, "redownload") {
        by_date[date] = (first, redl + count, upd, tot + count)
      } else if str_contains(kind, "update") {
        by_date[date] = (first, redl, upd + count, tot + count)
      } else {
        by_date[date] = (first, redl, upd, tot + count)
      }
      if source_col >= 0 && str_contains(kind, "first-time") { add_count_map(sources, asc_cell_at(r, source_col), count) }
      if territory_col >= 0 { add_count_map(territories, asc_cell_at(r, territory_col), count) }
      if version_col >= 0 { add_count_map(versions, asc_cell_at(r, version_col), count) }
    }
    let dates : Array[(String, (Double, Double, Double, Double))] = []
    by_date.each(fn(k, v) { dates.push((k, v)) })
    dates.sort_by(fn(a, b) { if b.0 > a.0 { 1 } else if b.0 < a.0 { -1 } else { 0 } })
    let mut t_first = 0.0
    let mut t_redl = 0.0
    let mut t_upd = 0.0
    let mut t_tot = 0.0
    let lines : Array[String] = ["date\tfirst-time\tredownloads\tupdates\ttotal"]
    for item in dates {
      let (date, (first, redl, upd, tot)) = item
      t_first = t_first + first
      t_redl = t_redl + redl
      t_upd = t_upd + upd
      t_tot = t_tot + tot
      lines.push(date + "\t" + format_num_smart(first) + "\t" + format_num_smart(redl) + "\t" + format_num_smart(upd) + "\t" + format_num_smart(tot))
    }
    lines.push("TOTAL\t" + format_num_smart(t_first) + "\t" + format_num_smart(t_redl) + "\t" + format_num_smart(t_upd) + "\t" + format_num_smart(t_tot))
    asc_append_top_breakdowns(lines, [("first-time by source", sources), ("top territories", territories), ("top versions", versions)])
    return join_strings(lines, "\n")
  }

  let count_col = col_index(columns, ["Counts", "Sessions", "Total Session Duration", "Purchases", "Active Standard Price Subscriptions", "Quantity"])
  let secondary_col = col_index(columns, ["Unique Devices", "Unique Counts", "Active Devices", "Proceeds in USD"])
  let event_col = col_index(columns, ["Event", "State", "Purchase Type", "Download Type"])
  let by_date : Map[String, (Double, Double)] = Map([])
  let events : Map[String, Double] = Map([])
  let territories : Map[String, Double] = Map([])
  let versions : Map[String, Double] = Map([])
  for r in rows {
    let d_raw = if date_col >= 0 { trim_js(asc_cell_at(r, date_col)) } else { "" }
    let date = if d_raw.length() > 0 { d_raw } else { "-" }
    let p = if count_col >= 0 { parse_number_or_zero(asc_cell_at(r, count_col)) } else { 1.0 }
    let s = if secondary_col >= 0 { parse_number_or_zero(asc_cell_at(r, secondary_col)) } else { 0.0 }
    let (prev_p, prev_s) = by_date.get(date).unwrap_or((0.0, 0.0))
    by_date[date] = (prev_p + p, prev_s + s)
    if event_col >= 0 { add_count_map(events, asc_cell_at(r, event_col), p) }
    if territory_col >= 0 { add_count_map(territories, asc_cell_at(r, territory_col), p) }
    if version_col >= 0 { add_count_map(versions, asc_cell_at(r, version_col), p) }
  }
  let p_label = if count_col >= 0 { columns[count_col] } else { "rows" }
  let s_label = if secondary_col >= 0 { columns[secondary_col] } else { "" }
  let dates : Array[(String, (Double, Double))] = []
  by_date.each(fn(k, v) { dates.push((k, v)) })
  dates.sort_by(fn(a, b) { if b.0 > a.0 { 1 } else if b.0 < a.0 { -1 } else { 0 } })
  let mut tot_p = 0.0
  let mut tot_s = 0.0
  let lines : Array[String] = [if s_label.length() > 0 { "date\t" + p_label + "\t" + s_label } else { "date\t" + p_label }]
  for item in dates {
    let (date, (p, s)) = item
    tot_p = tot_p + p
    tot_s = tot_s + s
    lines.push(if s_label.length() > 0 { date + "\t" + format_num_smart(p) + "\t" + format_num_smart(s) } else { date + "\t" + format_num_smart(p) })
  }
  lines.push(if s_label.length() > 0 { "TOTAL\t" + format_num_smart(tot_p) + "\t" + format_num_smart(tot_s) } else { "TOTAL\t" + format_num_smart(tot_p) })
  let ev_label = if event_col >= 0 { "by " + columns[event_col] } else { "by undefined" }
  asc_append_top_breakdowns(lines, [(ev_label, events), ("top territories", territories), ("top versions", versions)])
  join_strings(lines, "\n")
}

///|
pub fn asc_format_perf_metrics_json(app_name : String, metric_type : String, payload_json : String) -> String {
  let payload = parse_json_obj(payload_json).unwrap_or(Map([]))
  let product_data = json_arr_opt(payload, "productData").unwrap_or([])
  let lines : Array[String] = []
  for prod in product_data {
    let cats = json_arr_opt(json_obj_or_empty(Some(prod)), "metricCategories").unwrap_or([])
    for cat in cats {
      let cat_o = json_obj_or_empty(Some(cat))
      let cat_id_raw = cell_text(cat_o.get("identifier"))
      let cat_id = if cat_id_raw.length() > 0 { cat_id_raw } else { "-" }
      let metrics = json_arr_opt(cat_o, "metrics").unwrap_or([])
      for metric in metrics {
        let m_o = json_obj_or_empty(Some(metric))
        let unit_o = json_obj_or_empty(m_o.get("unit"))
        let unit_d = json_text(unit_o, "displayName")
        let unit = if unit_d.length() > 0 { unit_d } else { json_text(unit_o, "identifier") }
        let datasets = json_arr_opt(m_o, "datasets").unwrap_or([])
        let mut latest : Map[String, Json]? = None
        for ds in datasets {
          let pts = json_arr_opt(json_obj_or_empty(Some(ds)), "points").unwrap_or([])
          for pt in pts {
            latest = Some(json_obj_or_empty(Some(pt)))
          }
        }
        let val = match latest {
          Some(l) => match l.get("value") {
            Some(v) => cell_text(Some(v)) + (if unit.length() > 0 { " " + unit } else { "" })
            None => "-"
          }
          None => "-"
        }
        let ver_raw = match latest { Some(l) => cell_text(l.get("version")); None => "" }
        let ver = if ver_raw.length() > 0 { ver_raw } else { "-" }
        let m_id_raw = cell_text(m_o.get("identifier"))
        let m_id = if m_id_raw.length() > 0 { m_id_raw } else { "-" }
        lines.push(cat_id + "\t" + m_id + "\t" + ver + "\t" + val)
      }
    }
  }
  let insights = json_obj_or_empty(payload.get("insights"))
  let regressions = json_arr_opt(insights, "regressions").unwrap_or([]).length()
  let trending = json_arr_opt(insights, "trendingUp").unwrap_or([]).length()
  let body = if lines.length() > 0 {
    let shown : Array[String] = ["category\tmetric\tversion\tvalue"]
    let cap = int_min(lines.length(), 60)
    for i = 0; i < cap; i = i + 1 { shown.push(lines[i]) }
    shown.push("")
    shown.push("insights: " + regressions.to_string() + " regression(s), " + trending.to_string() + " trending up")
    join_strings(shown, "\n")
  } else {
    "(no Xcode performance/power metrics available yet; insights: " + regressions.to_string() + " regression(s), " + trending.to_string() + " trending up)"
  }
  "App Store Xcode performance & power metrics for " + app_name + " (" + metric_type + "):\n" + quote_retrieved_text(body, ASC_MAX_OUTPUT)
}

///|
// --- App Store Connect Subscriptions ---

fn asc_is_product_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 100 { return false }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x2E && cu != 0x5F && cu != 0x2D { return false }
  }
  true
}

///|
fn asc_is_group_id(s : String) -> Bool {
  let len = s.length()
  if len < 1 || len > 128 { return false }
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x2E && cu != 0x5F && cu != 0x2D { return false }
  }
  true
}

///|
pub fn asc_parse_products_statement_json(target : String, text : String) -> String {
  let named = split_ws_nonempty(text)
  if !asc_is_bundle_id(target) || named.length() > 20 {
    return err_json("name an app and, optionally, the product ids to submit (default: every one ready to submit): <com.example.app> [<product id> …]")
  }
  for id in named {
    if !asc_is_product_id(id) {
      return err_json("name an app and, optionally, the product ids to submit (default: every one ready to submit): <com.example.app> [<product id> …]")
    }
  }
  let v : Map[String, Json] = Map([])
  v["app"] = j_str(target)
  v["products"] = j_str(join_strings(named, " "))
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_extract_inflight_version_id(message : String) -> String {
  let marker = "already an inflight version with id '"
  let idx = str_index_of(message, marker, 0)
  if idx < 0 { return "" }
  let start = idx + marker.length()
  let end = str_index_of(message, "'", start)
  if end <= start { return "" }
  let candidate = slice_str(message, start, end)
  if candidate.length() < 1 || candidate.length() > 64 { return "" }
  for i = 0; i < candidate.length(); i = i + 1 {
    let cu = candidate.code_unit_at(i).to_int()
    if !is_alnum(cu) && cu != 0x2D { return "" }
  }
  candidate
}

///|
pub fn asc_select_ready_products_json(
  rows_json : String,
  app_name : String,
  products_str : String,
  singular : String,
  plural : String,
  list_action : String,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let named = if products_str.length() > 0 { split_char(products_str, 0x20) } else { [] }
  let missing : Array[String] = []
  for id in named {
    let mut found = false
    for r in rows {
      if json_str_opt(json_obj_or_empty(Some(r)), "productId") == Some(id) {
        found = true
        break
      }
    }
    if !found { missing.push(id) }
  }
  if missing.length() > 0 {
    return err_status_json(404, app_name + " has no " + singular + " " + join_strings(missing, ", ") + "; " + list_action + " lists them")
  }
  let chosen_indices : Array[Json] = []
  let blocked : Array[String] = []
  for i = 0; i < rows.length(); i = i + 1 {
    let o = json_obj_or_empty(Some(rows[i]))
    let pid = json_str_opt(o, "productId").unwrap_or("")
    let st = json_str_opt(o, "state").unwrap_or("")
    let include_row = if named.length() > 0 { str_arr_contains(named, pid) } else { st == "READY_TO_SUBMIT" }
    if include_row {
      if st != "READY_TO_SUBMIT" {
        blocked.push(pid + " is " + st)
      }
      chosen_indices.push(j_int(i))
    }
  }
  if blocked.length() > 0 {
    return err_status_json(409, "Only READY_TO_SUBMIT " + plural + " can be submitted; " + join_strings(blocked, ", "))
  }
  let out : Map[String, Json] = Map([])
  out["indices"] = j_arr(chosen_indices)
  ok_json(out)
}

///|
pub fn asc_validate_sub_cursor_json(decoded_json : String) -> String {
  let row = match parse_json_obj(decoded_json) {
    Some(o) => o
    None => return err_status_json(400, "Invalid subscription pagination cursor")
  }
  let out : Map[String, Json] = Map([])
  for k in ["groupCursor", "groupId", "groupName", "subCursor"] {
    match row.get(k) {
      None => ()
      Some(Json::String(s)) if trim_js(s).length() > 0 && s.length() <= 1400 => out[k] = j_str(s)
      _ => return err_status_json(400, "Invalid subscription pagination cursor")
    }
  }
  match row.get("pendingGroups") {
    None => ()
    Some(Json::Array(arr)) if arr.length() <= 50 => {
      let clean : Array[Json] = []
      for item in arr {
        let o = match item { Json::Object(m) => m; _ => return err_status_json(400, "Invalid subscription pagination cursor") }
        let gid = trim_js(json_str_opt(o, "groupId").unwrap_or(""))
        let sc = trim_js(json_str_opt(o, "subCursor").unwrap_or(""))
        if !asc_is_group_id(gid) || sc.length() == 0 || sc.length() > 1400 {
          return err_status_json(400, "Invalid subscription pagination cursor")
        }
        let entry : Map[String, Json] = Map([])
        entry["groupId"] = j_str(gid)
        match json_nonempty_str(o, "groupName") {
          Some(gn) => entry["groupName"] = j_str(if gn.length() > 200 { slice_str(gn, 0, 200) } else { gn })
          None => ()
        }
        entry["subCursor"] = j_str(sc)
        clean.push(j_obj(entry))
      }
      out["pendingGroups"] = j_arr(clean)
    }
    _ => return err_status_json(400, "Invalid subscription pagination cursor")
  }
  let resp : Map[String, Json] = Map([])
  resp["state"] = j_obj(out)
  ok_json(resp)
}

///|
pub fn asc_format_subscriptions_summary(
  app_name : String,
  rows_json : String,
  incomplete : Bool,
  cursor : String,
) -> String {
  let rows = parse_json_arr(rows_json).unwrap_or([])
  let lines : Array[String] = []
  for r in rows {
    let o = json_obj_or_empty(Some(r))
    lines.push(join_strings([
      cell_text(o.get("group")),
      cell_text(o.get("productId")),
      cell_text(o.get("name")),
      cell_text(o.get("period")),
      cell_text(o.get("level")),
      cell_text(o.get("state")),
    ], "\t"))
  }
  let body = if lines.length() > 0 { "group\tproduct id\tname\tperiod\tlevel\tstate\n" + join_strings(lines, "\n") } else { "(none)" }
  "Subscriptions of " + app_name + ":\n" + quote_retrieved_text(body, 0) +
  (if incomplete {
    "\nApple returned more subscription groups or products; this list is incomplete." +
    (if cursor.length() > 0 { " Continue with cursor:" + cursor } else { "" })
  } else {
    ""
  })
}

///|
// --- App Store Connect Sales & Finance ---

fn asc_is_vendor(s : String) -> Bool {
  is_digits_bounded(s, 6, 12)
}

///|
pub fn asc_is_valid_vendor(s : String) -> Bool {
  asc_is_vendor(s)
}

///|
pub fn asc_parse_sales_options_json(input : String, now_ms : Double) -> String {
  let options = match parse_keyed_options(input, ["vendor", "by", "days", "months"], ASC_SALES_USAGE) {
    Ok(m) => m
    Err(e) => return err_json(e)
  }
  let vendor = options.get("vendor")
  match vendor {
    Some(v) if !asc_is_vendor(v) => return err_json("vendor is the number from Payments and Financial Reports: " + ASC_SALES_USAGE)
    _ => ()
  }
  let by = options.get("by").unwrap_or(if options.contains("months") { "month" } else { "day" })
  if by != "day" && by != "month" { return err_json("by is day or month") }
  if by == "day" && options.contains("months") { return err_json("months goes with by=month") }
  if by == "month" && options.contains("days") { return err_json("days goes with by=day") }
  let key_name = if by == "day" { "days" } else { "months" }
  let max_val = if by == "day" { 31 } else { 12 }
  let default_val = if by == "day" { "14" } else { "6" }
  let count = match parse_int_strict(options.get(key_name).unwrap_or(default_val)) {
    Some(c) if c >= 1 && c <= max_val => c
    _ => return err_json(key_name + " is a whole number from 1 to " + max_val.to_string())
  }
  let today = (now_ms / DAY_MS_D).floor() * DAY_MS_D
  let periods : Array[Json] = []
  for i = 0; i < count; i = i + 1 {
    if by == "day" {
      periods.push(j_str(iso_date_utc(today - (i + 1).to_double() * DAY_MS_D)))
    } else {
      periods.push(j_str(prev_month_ym(today, i + 1)))
    }
  }
  let v : Map[String, Json] = Map([])
  match vendor { Some(vn) => v["vendor"] = j_str(vn); None => () }
  v["frequency"] = j_str(if by == "day" { "DAILY" } else { "MONTHLY" })
  v["periods"] = j_arr(periods)
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_parse_sub_reports_json(target : String, text : String, now_ms : Double) -> String {
  let app = if target == "*" { "*" } else if asc_is_bundle_id(target) { target } else { return err_json(ASC_SUB_USAGE) }
  let options = match parse_keyed_options(text, ["kind", "vendor", "days"], ASC_SUB_USAGE) {
    Ok(m) => m
    Err(e) => return err_json(e)
  }
  let kind = ascii_lower(options.get("kind").unwrap_or("summary"))
  if kind != "summary" && kind != "events" && kind != "subscriber" { return err_json(ASC_SUB_USAGE) }
  let vendor = options.get("vendor")
  match vendor {
    Some(v) if !asc_is_vendor(v) => return err_json("vendor is the number from Payments and Financial Reports: " + ASC_SUB_USAGE)
    _ => ()
  }
  let days = match parse_int_strict(options.get("days").unwrap_or("7")) {
    Some(d) if d >= 1 && d <= 31 => d
    _ => return err_json("days is a whole number from 1 to 31")
  }
  let today = (now_ms / DAY_MS_D).floor() * DAY_MS_D
  let periods : Array[Json] = []
  for i = 0; i < days; i = i + 1 {
    periods.push(j_str(iso_date_utc(today - (i + 1).to_double() * DAY_MS_D)))
  }
  let v : Map[String, Json] = Map([])
  v["app"] = j_str(app)
  v["kind"] = j_str(kind)
  v["periods"] = j_str(to_json_str(j_arr(periods)))
  match vendor { Some(vn) => v["vendor"] = j_str(vn); None => () }
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_parse_finance_json(target : String, text : String, now_ms : Double) -> String {
  if target != "*" { return err_json(ASC_FINANCE_USAGE) }
  let options = match parse_keyed_options(text, ["vendor", "region", "month"], ASC_FINANCE_USAGE) {
    Ok(m) => m
    Err(e) => return err_json(e)
  }
  let vendor = options.get("vendor")
  match vendor {
    Some(v) if !asc_is_vendor(v) => return err_json("vendor is the number from Payments and Financial Reports: " + ASC_FINANCE_USAGE)
    _ => ()
  }
  let region = ascii_upper(options.get("region").unwrap_or("ZZ"))
  if region.length() != 2 || !is_upper(region.code_unit_at(0).to_int()) || !is_upper(region.code_unit_at(1).to_int()) {
    return err_json("region must be a two-letter Apple financial region code (default ZZ for all regions)")
  }
  let month = options.get("month").unwrap_or(prev_month_ym(now_ms, 1))
  let month_num_ok = match parse_int_strict(slice_str(month, 5, 7)) {
    Some(m) => m >= 1 && m <= 12
    None => false
  }
  let valid_month = month.length() == 7 &&
    str_starts_with(month, "20") &&
    is_digits_bounded(slice_str(month, 2, 4), 2, 2) &&
    month.code_unit_at(4).to_int() == 0x2D &&
    month_num_ok
  if !valid_month {
    return err_json("month must be YYYY-MM (Apple fiscal month)")
  }
  let v : Map[String, Json] = Map([])
  v["region"] = j_str(region)
  v["month"] = j_str(month)
  match vendor { Some(vn) => v["vendor"] = j_str(vn); None => () }
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
fn asc_sales_exact_col(columns : Array[String], name : String) -> Int {
  for i = 0; i < columns.length(); i = i + 1 {
    if columns[i] == name { return i }
  }
  -1
}

///|
pub fn asc_summarize_sales_reports_json(
  frequency : String,
  periods_json : String,
  reports_json : String,
  has_app : Bool,
  app_id : String,
  app_sku : String,
) -> String {
  let periods = parse_json_arr(periods_json).unwrap_or([])
  let reports = parse_json_arr(reports_json).unwrap_or([])
  let download_types = ["1", "1F", "1T", "F1", "1E", "1EP", "1EU"]
  let redownload_types = ["3", "3F", "3T", "F3"]
  let update_types = ["7", "7F", "7T", "F7"]
  let countries : Map[String, Double] = Map([])
  let proceeds : Map[String, Double] = Map([])
  let mut tot_dl = 0.0
  let mut tot_re = 0.0
  let mut tot_up = 0.0
  let mut tot_ia = 0.0
  let lines : Array[String] = [
    (if frequency == "DAILY" { "day" } else { "month" }) + "\tdownloads\tredownloads\tupdates\tin-app units",
  ]
  for i = 0; i < periods.length(); i = i + 1 {
    let period = match periods[i] { Json::String(s) => s; _ => "" }
    let tsv_opt : String? = if i < reports.length() {
      match reports[i] { Json::String(s) => Some(s); _ => None }
    } else {
      None
    }
    match tsv_opt {
      None => lines.push(period + "\t(no report)")
      Some(tsv) => {
        let (columns, rows) = parse_tsv_chunks([tsv])
        let type_c = asc_sales_exact_col(columns, "Product Type Identifier")
        let units_c = asc_sales_exact_col(columns, "Units")
        let apple_c = asc_sales_exact_col(columns, "Apple Identifier")
        let parent_c = asc_sales_exact_col(columns, "Parent Identifier")
        let country_c = asc_sales_exact_col(columns, "Country Code")
        let proceeds_c = asc_sales_exact_col(columns, "Developer Proceeds")
        let curr_c = asc_sales_exact_col(columns, "Currency of Proceeds")
        if type_c < 0 || units_c < 0 || apple_c < 0 {
          return err_status_json(502, "App Store Connect returned a sales report without the expected columns")
        }
        let mut dl = 0.0
        let mut re = 0.0
        let mut up = 0.0
        let mut ia = 0.0
        for cells in rows {
          if has_app {
            let match_apple = trim_js(asc_cell_at(cells, apple_c)) == app_id
            let match_parent = app_sku.length() > 0 && parent_c >= 0 && trim_js(asc_cell_at(cells, parent_c)) == app_sku
            if !match_apple && !match_parent { continue }
          }
          let kind = trim_js(asc_cell_at(cells, type_c))
          let count = parse_number_or_zero(asc_cell_at(cells, units_c))
          if str_arr_contains(download_types, kind) {
            dl = dl + count
            if country_c >= 0 { add_count_map(countries, asc_cell_at(cells, country_c), count) }
          } else if str_arr_contains(redownload_types, kind) {
            re = re + count
          } else if str_arr_contains(update_types, kind) {
            up = up + count
          } else if str_starts_with(kind, "IA") || kind == "FI1" {
            ia = ia + count
          }
          let earned = parse_number_or_zero(asc_cell_at(cells, proceeds_c)) * count
          if curr_c >= 0 { add_count_map(proceeds, asc_cell_at(cells, curr_c), earned) }
        }
        tot_dl = tot_dl + dl
        tot_re = tot_re + re
        tot_up = tot_up + up
        tot_ia = tot_ia + ia
        lines.push(period + "\t" + format_num_smart(dl) + "\t" + format_num_smart(re) + "\t" + format_num_smart(up) + "\t" + format_num_smart(ia))
      }
    }
  }
  lines.push("TOTAL\t" + format_num_smart(tot_dl) + "\t" + format_num_smart(tot_re) + "\t" + format_num_smart(tot_up) + "\t" + format_num_smart(tot_ia))
  let top_c = sorted_count_entries(countries, false)
  let c_parts : Array[String] = []
  for item in top_c {
    if item.1 != 0.0 && c_parts.length() < 10 {
      c_parts.push(item.0 + " " + format_num_smart(item.1))
    }
  }
  if c_parts.length() > 0 {
    lines.push("")
    lines.push("downloads by country (top 10): " + join_strings(c_parts, ", "))
  }
  let p_parts : Array[String] = []
  proceeds.each(fn(unit, amount) {
    let abs_a = if amount < 0.0 { -amount } else { amount }
    if abs_a >= 0.005 {
      p_parts.push(format_fixed_digits(amount, 2) + " " + unit)
    }
  })
  if p_parts.length() > 0 {
    lines.push("developer proceeds: " + join_strings(p_parts, ", "))
  }
  let out : Map[String, Json] = Map([])
  out["text"] = j_str(join_strings(lines, "\n"))
  ok_json(out)
}

///|
pub fn asc_summarize_subscription_tsv(
  kind : String,
  periods_json : String,
  reports_json : String,
  has_app_name : Bool,
  app_name : String,
) -> String {
  let periods = parse_json_arr(periods_json).unwrap_or([])
  let reports = parse_json_arr(reports_json).unwrap_or([])
  let by_event : Map[String, Double] = Map([])
  let by_country : Map[String, Double] = Map([])
  let lines : Array[String] = [
    if kind == "summary" { "day\tactive paid\tactive trials\tgrace/retry\trows" } else { "day\trows\tquantity/events" },
  ]
  let lower_app = ascii_lower(app_name)
  for i = 0; i < periods.length(); i = i + 1 {
    let period = match periods[i] { Json::String(s) => s; _ => "" }
    let tsv_opt : String? = if i < reports.length() {
      match reports[i] { Json::String(s) => Some(s); _ => None }
    } else {
      None
    }
    match tsv_opt {
      None => lines.push(period + "\t(no report)")
      Some(tsv) => {
        let (columns, rows) = parse_tsv_chunks([tsv])
        let app_c = col_index(columns, ["app name"])
        let country_c = col_index(columns, ["country"])
        let event_c = col_index(columns, ["event"])
        let qty_c = col_index(columns, ["quantity"])
        let paid_c = col_index(columns, ["active standard price subscriptions"])
        let trial_c = col_index(columns, ["active free trial introductory offer subscriptions"])
        let grace_c = col_index(columns, ["subscribers in grace period"])
        let retry_c = col_index(columns, ["subscribers in billing retry"])
        let mut row_count = 0
        let mut paid = 0.0
        let mut trials = 0.0
        let mut grace_retry = 0.0
        let mut qty = 0.0
        for c in rows {
          if has_app_name && app_c >= 0 && ascii_lower(trim_js(asc_cell_at(c, app_c))) != lower_app {
            continue
          }
          row_count = row_count + 1
          let q = if qty_c >= 0 { parse_number_or_zero(asc_cell_at(c, qty_c)) } else { 1.0 }
          qty = qty + q
          if paid_c >= 0 { paid = paid + parse_number_or_zero(asc_cell_at(c, paid_c)) }
          if trial_c >= 0 { trials = trials + parse_number_or_zero(asc_cell_at(c, trial_c)) }
          if grace_c >= 0 { grace_retry = grace_retry + parse_number_or_zero(asc_cell_at(c, grace_c)) }
          if retry_c >= 0 { grace_retry = grace_retry + parse_number_or_zero(asc_cell_at(c, retry_c)) }
          if event_c >= 0 { add_count_map(by_event, asc_cell_at(c, event_c), q) }
          if country_c >= 0 {
            let weight = if kind == "summary" { double_max(paid, 1.0) } else { q }
            add_count_map(by_country, asc_cell_at(c, country_c), weight)
          }
        }
        if kind == "summary" {
          lines.push(period + "\t" + format_num_smart(paid) + "\t" + format_num_smart(trials) + "\t" + format_num_smart(grace_retry) + "\t" + row_count.to_string())
        } else {
          lines.push(period + "\t" + row_count.to_string() + "\t" + format_num_smart(qty))
        }
      }
    }
  }
  let fmt_top = fn(m : Map[String, Double], lim : Int) -> String {
    let items = sorted_count_entries(m, false)
    let cap = int_min(items.length(), lim)
    let parts : Array[String] = []
    for i = 0; i < cap; i = i + 1 {
      parts.push(items[i].0 + " " + format_num_smart(items[i].1))
    }
    join_strings(parts, ", ")
  }
  if by_event.length() > 0 {
    lines.push("")
    lines.push("events: " + fmt_top(by_event, 10))
  }
  if by_country.length() > 0 {
    lines.push("top countries: " + fmt_top(by_country, 10))
  }
  join_strings(lines, "\n")
}

///|
pub fn asc_summarize_finance_tsv(tsv : String) -> String {
  let (columns, rows) = parse_tsv_chunks([tsv])
  let sku_c = col_index(columns, ["vendor identifier"])
  let title_c = col_index(columns, ["title"])
  let qty_c = col_index(columns, ["quantity"])
  let share_c = col_index(columns, ["extended partner share"])
  let curr_c = col_index(columns, ["partner share currency"])
  let totals_by_curr : Map[String, Double] = Map([])
  let by_sku : Map[String, (String, String, Double, String, Double)] = Map([])
  let mut row_count = 0
  for c in rows {
    if str_starts_with(asc_cell_at(c, 0), "Total_") || c.length() < 4 { continue }
    row_count = row_count + 1
    let units = if qty_c >= 0 { parse_number_or_zero(asc_cell_at(c, qty_c)) } else { 0.0 }
    let share = if share_c >= 0 { parse_number_or_zero(asc_cell_at(c, share_c)) } else { 0.0 }
    let curr_raw = if curr_c >= 0 { trim_js(asc_cell_at(c, curr_c)) } else { "" }
    let curr = if curr_raw.length() > 0 { curr_raw } else { "USD" }
    let sku_raw = if sku_c >= 0 { trim_js(asc_cell_at(c, sku_c)) } else { "" }
    let sku = if sku_raw.length() > 0 { sku_raw } else { "(unknown)" }
    let title_raw = if title_c >= 0 { trim_js(asc_cell_at(c, title_c)) } else { "" }
    let title = if title_raw.length() > 0 { title_raw } else { sku }
    add_count_map(totals_by_curr, curr, share)
    let key = sku + "|" + curr
    let (_, prev_title, prev_u, _, prev_s) = by_sku.get(key).unwrap_or((sku, title, 0.0, curr, 0.0))
    by_sku[key] = (sku, prev_title, prev_u + units, curr, prev_s + share)
  }
  let items : Array[(String, String, Double, String, Double)] = []
  by_sku.each(fn(_, v) { items.push(v) })
  items.sort_by(fn(a, b) { if b.4 > a.4 { 1 } else if b.4 < a.4 { -1 } else { 0 } })
  let lines : Array[String] = ["sku\ttitle\tunits\tpartner share"]
  let cap = int_min(items.length(), 25)
  for i = 0; i < cap; i = i + 1 {
    let (sku, title, units, curr, share) = items[i]
    let short_title = if title.length() > 60 { slice_str(title, 0, 60) } else { title }
    lines.push(sku + "\t" + short_title + "\t" + format_num_smart(units) + "\t" + format_fixed_digits(share, 2) + " " + curr)
  }
  let tot_parts : Array[String] = []
  totals_by_curr.each(fn(curr, amt) {
    let abs_a = if amt < 0.0 { -amt } else { amt }
    if abs_a >= 0.005 { tot_parts.push(format_fixed_digits(amt, 2) + " " + curr) }
  })
  let totals_str = join_strings(tot_parts, ", ")
  lines.push("")
  lines.push("rows: " + row_count.to_string() + (if totals_str.length() > 0 { "; total partner share: " + totals_str } else { "" }))
  join_strings(lines, "\n")
}

///|
pub fn asc_analytics_preset_json(report : String) -> String {
  let (cat, name, label) = if report == "engagement" {
    ("APP_STORE_ENGAGEMENT", "App Store Discovery and Engagement Standard", "Discovery & Engagement")
  } else if report == "downloads" {
    ("COMMERCE", "App Downloads Standard", "App Downloads")
  } else if report == "installs" {
    ("APP_USAGE", "App Store Installation and Deletion Standard", "Installations & Deletions")
  } else if report == "sessions" {
    ("APP_USAGE", "App Sessions Standard", "App Sessions")
  } else if report == "crashes" {
    ("APP_USAGE", "App Crashes", "App Crashes")
  } else if report == "purchases" {
    ("COMMERCE", "App Store Purchases Standard", "Purchases")
  } else if report == "subscriptions" {
    ("COMMERCE", "App Store Subscription Event Report Standard", "Subscription Events")
  } else if report == "subscription_state" {
    ("COMMERCE", "App Store Subscription State Report Standard", "Subscription State")
  } else {
    return err_json("unknown")
  }
  let out : Map[String, Json] = Map([])
  out["category"] = j_str(cat)
  out["reportName"] = j_str(name)
  out["label"] = j_str(label)
  ok_json(out)
}

///|
pub fn asc_parse_enable_analytics_json(target : String, text : String) -> String {
  let mode_raw = ascii_lower(trim_js(text))
  let mode = if mode_raw.length() > 0 { mode_raw } else { "ongoing" }
  if !asc_is_bundle_id(target) || (mode != "ongoing" && mode != "snapshot") {
    return err_json("use <com.example.app> [ongoing|snapshot]")
  }
  let v : Map[String, Json] = Map([])
  v["app"] = j_str(target)
  v["accessType"] = j_str(if mode == "snapshot" { "ONE_TIME_SNAPSHOT" } else { "ONGOING" })
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_parse_metrics_json(target : String, text : String) -> String {
  let usage = "use <com.example.app> [type=all|launch|hang|memory|battery|disk|animation|termination|storage]"
  if !asc_is_bundle_id(target) { return err_json(usage) }
  let options = match parse_keyed_options(text, ["type"], usage) {
    Ok(m) => m
    Err(e) => return err_json(e)
  }
  let t = ascii_lower(options.get("type").unwrap_or("all"))
  let allowed = ["all", "launch", "hang", "memory", "battery", "disk", "animation", "termination", "storage"]
  if !str_arr_contains(allowed, t) { return err_json(usage) }
  let v : Map[String, Json] = Map([])
  v["app"] = j_str(target)
  v["type"] = j_str(t)
  let out : Map[String, Json] = Map([])
  out["value"] = j_obj(v)
  ok_json(out)
}

///|
pub fn asc_format_analytics_list_json(
  app_bundle : String,
  requests_json : String,
  reports_json : String,
  incomplete : Bool,
) -> String {
  let lines : Array[String] = ["request id\taccess\tstate"]
  for item in parse_json_arr(requests_json).unwrap_or([]) {
    let r = json_obj_or_empty(Some(item))
    let a = json_obj_or_empty(r.get("attributes"))
    let st = if json_bool_or(a, "stoppedDueToInactivity", false) { "stopped" } else { "active" }
    lines.push(json_text(r, "id") + "\t" + cell_text(a.get("accessType")) + "\t" + st)
  }
  lines.push("")
  lines.push("category\treport name\treport id")
  for item in parse_json_arr(reports_json).unwrap_or([]) {
    let r = json_obj_or_empty(Some(item))
    let a = json_obj_or_empty(r.get("attributes"))
    lines.push(cell_text(a.get("category")) + "\t" + cell_text(a.get("name")) + "\t" + json_text(r, "id"))
  }
  let note = if incomplete {
    "\nNote: Apple returned more analytics requests or reports than shown; this listing is truncated."
  } else {
    ""
  }
  "App Store Analytics report requests & available reports for " + app_bundle + ":\n" +
  quote_retrieved_text(join_strings(lines, "\n"), 12000) + note
}

///|
pub fn asc_plan_next_sub_cursor_json(pending_json : String, group_cursor : String) -> String {
  let pending = parse_json_arr(pending_json).unwrap_or([])
  let out : Map[String, Json] = Map([])
  if pending.length() > 0 {
    let head = json_obj_or_empty(Some(pending[0]))
    out["groupId"] = head.get("groupId").unwrap_or(j_str(""))
    match json_nonempty_str(head, "groupName") { Some(gn) => out["groupName"] = j_str(gn); None => () }
    out["subCursor"] = head.get("subCursor").unwrap_or(j_str(""))
    if pending.length() > 1 {
      let rest : Array[Json] = []
      for i = 1; i < pending.length(); i = i + 1 { rest.push(pending[i]) }
      out["pendingGroups"] = j_arr(rest)
    }
    if group_cursor.length() > 0 { out["groupCursor"] = j_str(group_cursor) }
  } else if group_cursor.length() > 0 {
    out["groupCursor"] = j_str(group_cursor)
  } else {
    return ""
  }
  let json = to_json_str(j_obj(out))
  if json.length() <= 2400 { json } else { "" }
}

///|
pub fn asc_map_subscription_rows_json(
  group_id : String,
  group_name : String,
  rows_json : String,
) -> String {
  let out : Array[Json] = []
  for item in parse_json_arr(rows_json).unwrap_or([]) {
    let r = json_obj_or_empty(Some(item))
    let a = json_obj_or_empty(r.get("attributes"))
    let st = json_text(a, "state")
    let e : Map[String, Json] = Map([])
    e["id"] = j_str(json_text(r, "id"))
    e["groupId"] = j_str(group_id)
    e["group"] = j_str(group_name)
    e["productId"] = j_str(json_text(a, "productId"))
    e["name"] = j_str(json_text(a, "name"))
    e["state"] = j_str(if st.length() > 0 { st } else { "UNKNOWN" })
    e["level"] = j_str(json_text(a, "groupLevel"))
    e["period"] = j_str(json_text(a, "subscriptionPeriod"))
    out.push(j_obj(e))
  }
  to_json_str(j_arr(out))
}

///|
pub fn asc_build_ready_preview_json(
  app_bundle : String,
  app_id : String,
  products_json : String,
  items_json : String,
  digest : String,
) -> String {
  let prod_parts : Array[String] = []
  for item in parse_json_arr(products_json).unwrap_or([]) {
    let p = json_obj_or_empty(Some(item))
    prod_parts.push(json_text(p, "productId") + " (" + json_text(p, "id") + ")")
  }
  let ver_parts : Array[String] = []
  for item in parse_json_arr(items_json).unwrap_or([]) {
    let it = json_obj_or_empty(Some(item))
    let vid = json_text(it, "versionId")
    ver_parts.push(json_text(it, "kind") + ":" + json_text(it, "id") + (if vid.length() > 0 { "@" + vid } else { "@new" }))
  }
  let out : Map[String, Json] = Map([])
  out["app"] = j_str(app_bundle + " (" + app_id + ")")
  out["products"] = j_str(join_strings(prod_parts, ", "))
  out["versions"] = j_str(join_strings(ver_parts, ", "))
  out["digest"] = j_str(if digest.length() > 12 { slice_str(digest, 0, 12) } else { digest })
  to_json_str(j_obj(out))
}
