///| Platform admin overview analytics: UTC civil-date arithmetic, range slicing,
/// activity aggregates, change/percent formatting, cumulative registered series,
/// activation funnel, weekly cohort retention, weekly bucketing, and axis ceilings.

///|
pub(all) struct MbtAdminPeriodBounds {
  currentStart : Int
  currentEnd : Int
  hasPrevious : Bool
  prevStart : Int
  prevEnd : Int
  startDay : Int
  endDay : Int
}

///|
pub(all) struct MbtAdminChangeResult {
  hasValue : Bool
  value : Double
}

///|
let short_months : FixedArray[String] = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]

///|
fn parse_int_slice(s : String, start : Int, end : Int) -> Int? {
  if end <= start || end > s.length() {
    return None
  }
  let mut acc = 0
  for i = start; i < end; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !vw_is_digit(c) {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}

///|
fn days_from_civil(y : Int, m : Int, d : Int) -> Int {
  let y0 = if m <= 2 { y - 1 } else { y }
  let era = if y0 >= 0 { y0 / 400 } else { (y0 - 399) / 400 }
  let yoe = y0 - era * 400
  let mp = if m > 2 { m - 3 } else { m + 9 }
  let doy = (153 * mp + 2) / 5 + d - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
fn civil_from_days(z : Int) -> (Int, Int, Int) {
  let z0 = z + 719468
  let era = if z0 >= 0 { z0 / 146097 } else { (z0 - 146096) / 146097 }
  let doe = z0 - era * 146097
  let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
  let y = yoe + era * 400
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
  let mp = (5 * doy + 2) / 153
  let d = doy - (153 * mp + 2) / 5 + 1
  let m = if mp < 10 { mp + 3 } else { mp - 9 }
  let year = if m <= 2 { y + 1 } else { y }
  (year, m, d)
}

///|
fn pad2(n : Int) -> String {
  if n < 10 { "0" + n.to_string() } else { n.to_string() }
}

///|
fn pad4(n : Int) -> String {
  let s = n.to_string()
  if s.length() >= 4 {
    s
  } else if s.length() == 3 {
    "0" + s
  } else if s.length() == 2 {
    "00" + s
  } else {
    "000" + s
  }
}

///|
#export_name("paDayNumber")
pub fn pa_day_number(date : String) -> Int {
  let prefix = vw_slice(date, 0, 10)
  if prefix.length() < 10 {
    return 0
  }
  match (parse_int_slice(prefix, 0, 4), parse_int_slice(prefix, 5, 7), parse_int_slice(prefix, 8, 10)) {
    (Some(y), Some(m), Some(d)) => days_from_civil(y, m, d)
    _ => 0
  }
}

///|
#export_name("paDateOf")
pub fn pa_date_of(day : Int) -> String {
  let (y, m, d) = civil_from_days(day)
  pad4(y) + "-" + pad2(m) + "-" + pad2(d)
}

///|
#export_name("paFormatAdminDay")
pub fn pa_format_admin_day(date : String) -> String {
  match (parse_int_slice(date, 0, 4), parse_int_slice(date, 5, 7), parse_int_slice(date, 8, 10)) {
    (Some(y), Some(m), Some(d)) => {
      // Normalize via civil round-trip in case day/month overflows, matching Date.UTC.
      let (_, nm, nd) = civil_from_days(days_from_civil(y, m, d))
      short_months[nm - 1] + " " + nd.to_string()
    }
    _ => date
  }
}

///|
fn parse_iso_utc_day(iso : String) -> Int? {
  let len = iso.length()
  if len < 10 {
    return None
  }
  let (y, m, d) = match
    (parse_int_slice(iso, 0, 4), parse_int_slice(iso, 5, 7), parse_int_slice(iso, 8, 10)) {
    (Some(yy), Some(mm), Some(dd)) => (yy, mm, dd)
    _ => return None
  }
  let base_day = days_from_civil(y, m, d)
  if len <= 10 || (iso.code_unit_at(10).to_int() != 0x54 && iso.code_unit_at(10).to_int() != 0x20) {
    return Some(base_day)
  }
  let hh = parse_int_slice(iso, 11, 13).unwrap_or(0)
  let mm = if len >= 16 { parse_int_slice(iso, 14, 16).unwrap_or(0) } else { 0 }
  let ss = if len >= 19 { parse_int_slice(iso, 17, 19).unwrap_or(0) } else { 0 }
  let mut tz_offset_min = 0
  let mut tz_pos = 19
  while tz_pos < len {
    let c = iso.code_unit_at(tz_pos).to_int()
    if c == 0x5A || c == 0x7A {
      break
    }
    if c == 0x2B || c == 0x2D {
      let sign = if c == 0x2B { 1 } else { -1 }
      let tzh = parse_int_slice(iso, tz_pos + 1, tz_pos + 3).unwrap_or(0)
      let tzm = if tz_pos + 6 <= len && iso.code_unit_at(tz_pos + 3).to_int() == 0x3A {
        parse_int_slice(iso, tz_pos + 4, tz_pos + 6).unwrap_or(0)
      } else if tz_pos + 5 <= len {
        parse_int_slice(iso, tz_pos + 3, tz_pos + 5).unwrap_or(0)
      } else {
        0
      }
      tz_offset_min = sign * (tzh * 60 + tzm)
      break
    }
    tz_pos += 1
  }
  let total_sec = hh * 3600 + mm * 60 + ss - tz_offset_min * 60
  let day_shift = if total_sec >= 0 {
    total_sec / 86400
  } else {
    (total_sec - 86399) / 86400
  }
  Some(base_day + day_shift)
}

///|
#export_name("paRangeDays")
pub fn pa_range_days(key : String) -> Int {
  match key {
    "7d" => 7
    "30d" => 30
    "90d" => 90
    "all" => -1
    _ => 30
  }
}

///|
#export_name("paFirstActiveDateJson")
pub fn pa_first_active_date_json(activity_json : String) -> String? {
  let root = match vw_parse_sentinel(activity_json) {
    Some(Array(arr)) => arr
    _ => return None
  }
  for item in root {
    match vw_as_obj(item) {
      Some(m) => {
        let own = vw_get_num(m, "ownMessages").unwrap_or(0.0)
        let signups = vw_get_num(m, "signups").unwrap_or(0.0)
        if own > 0.0 || signups > 0.0 {
          return vw_get_str(m, "date")
        }
      }
      None => ()
    }
  }
  for item in root {
    match vw_as_obj(item) {
      Some(m) => {
        let msgs = vw_get_num(m, "messages").unwrap_or(0.0)
        if msgs > 0.0 {
          return vw_get_str(m, "date")
        }
      }
      None => ()
    }
  }
  None
}

///|
#export_name("paPeriodBoundsJson")
pub fn pa_period_bounds_json(
  activity_json : String,
  range_key : String,
) -> MbtAdminPeriodBounds {
  let root = match vw_parse_sentinel(activity_json) {
    Some(Array(arr)) => arr
    _ =>
      return {
        currentStart: 0,
        currentEnd: 0,
        hasPrevious: false,
        prevStart: 0,
        prevEnd: 0,
        startDay: 1,
        endDay: 0,
      }
  }
  let len = root.length()
  let range_days = pa_range_days(range_key)
  let desired = if range_days > 0 {
    range_days
  } else {
    match pa_first_active_date_json(activity_json) {
      Some(first) => {
        let mut first_idx = -1
        for i = 0; i < len; i = i + 1 {
          match vw_as_obj(root[i]) {
            Some(m) =>
              if vw_get_str(m, "date") == Some(first) {
                first_idx = i
                break
              }
            None => ()
          }
        }
        len - first_idx
      }
      None => len
    }
  }
  let capped = if desired < len { desired } else { len }
  let days = if capped > 1 { capped } else { 1 }
  let cur_start = if len >= days { len - days } else { 0 }
  let cur_len = len - cur_start
  let prev_start = if len >= 2 * days { len - 2 * days } else { 0 }
  let prev_len = cur_start - prev_start
  let has_prev = range_days > 0 && prev_len == days
  let end_day = if cur_len > 0 {
    match vw_as_obj(root[len - 1]) {
      Some(m) =>
        match vw_get_str(m, "date") {
          Some(d) => pa_day_number(d)
          None => 0
        }
      None => 0
    }
  } else {
    0
  }
  {
    currentStart: cur_start,
    currentEnd: len,
    hasPrevious: has_prev,
    prevStart: prev_start,
    prevEnd: cur_start,
    startDay: end_day - cur_len + 1,
    endDay: end_day,
  }
}

///|
#export_name("paRecentActiveDays")
pub fn pa_recent_active_days(active_days : FixedArray[Int], today : Int, span : Int) -> Int {
  let lo = today - span
  let mut count = 0
  for i = 0; i < active_days.length(); i = i + 1 {
    let d = active_days[i]
    if d > lo && d <= today {
      count += 1
    }
  }
  count
}

///|
fn user_has_day_in(m : Map[String, Json], start_day : Int, end_day : Int) -> Bool {
  match vw_get_arr(m, "activeDays") {
    Some(arr) => {
      for item in arr {
        match item {
          Number(n, ..) => {
            let d = n.to_int()
            if d >= start_day && d <= end_day {
              return true
            }
          }
          _ => ()
        }
      }
      false
    }
    None => false
  }
}

///|
#export_name("paActivePeopleJson")
pub fn pa_active_people_json(users_json : String, start_day : Int, end_day : Int) -> Int {
  let users = match vw_parse_sentinel(users_json) {
    Some(Array(arr)) => arr
    _ => return 0
  }
  let mut count = 0
  for u in users {
    match vw_as_obj(u) {
      Some(m) => if user_has_day_in(m, start_day, end_day) { count += 1 }
      None => ()
    }
  }
  count
}

///|
#export_name("paPeriodFiguresJson")
pub fn pa_period_figures_json(
  points_json : String,
  users_json : String,
  start_day : Int,
  end_day : Int,
) -> String {
  let points = match vw_parse_sentinel(points_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let n = points.length()
  let complete_len = if n > 1 { n - 1 } else { n }
  let mut active_users_sum = 0.0
  let mut active_spaces_sum = 0.0
  let mut all_have_signups = true
  let mut signups_sum = 0.0
  let mut own_sum = 0.0
  let mut msgs_sum = 0.0
  let mut agent_sum = 0.0
  let mut human_sum = 0.0
  let mut runs_sum = 0.0
  let mut monthly = 0.0
  for i = 0; i < n; i = i + 1 {
    match vw_as_obj(points[i]) {
      Some(m) => {
        if i < complete_len {
          active_users_sum += vw_get_num(m, "activeUsers").unwrap_or(0.0)
          active_spaces_sum += vw_get_num(m, "activeSpaces").unwrap_or(0.0)
        }
        match vw_get_num(m, "signups") {
          Some(s) => signups_sum += s
          None => all_have_signups = false
        }
        own_sum += vw_get_num(m, "ownMessages").unwrap_or(0.0)
        msgs_sum += vw_get_num(m, "messages").unwrap_or(0.0)
        agent_sum += vw_get_num(m, "agentMessages").unwrap_or(0.0)
        human_sum += vw_get_num(m, "humanMessages").unwrap_or(0.0)
        runs_sum += vw_get_num(m, "runsStarted").unwrap_or(0.0)
        if i == n - 1 {
          monthly = vw_get_num(m, "activeUsers30d").unwrap_or(0.0)
        }
      }
      None => ()
    }
  }
  let avg_daily = if complete_len > 0 { active_users_sum / complete_len.to_double() } else { 0.0 }
  let avg_spaces = if complete_len > 0 {
    active_spaces_sum / complete_len.to_double()
  } else {
    0.0
  }
  let active_people = pa_active_people_json(users_json, start_day, end_day)
  let out : Map[String, Json] = Map([])
  out["activePeople"] = Json::number(active_people.to_double())
  out["averageDailyActive"] = Json::number(avg_daily)
  out["stickiness"] = if monthly > 0.0 {
    Json::number(avg_daily / monthly)
  } else {
    Json::null()
  }
  out["signups"] = if all_have_signups { Json::number(signups_sum) } else { Json::null() }
  out["ownMessages"] = Json::number(own_sum)
  out["messages"] = Json::number(msgs_sum)
  out["agentMessages"] = Json::number(agent_sum)
  out["humanMessages"] = Json::number(human_sum)
  out["averageActiveSpaces"] = Json::number(avg_spaces)
  out["runsStarted"] = Json::number(runs_sum)
  Json::object(out).stringify()
}

///|
#export_name("paChange")
pub fn pa_change(
  has_current : Bool,
  current : Double,
  has_previous : Bool,
  previous : Double,
) -> MbtAdminChangeResult {
  if !has_current || !has_previous || previous == 0.0 {
    return { hasValue: false, value: 0.0 }
  }
  { hasValue: true, value: (current - previous) / previous }
}

///|
#export_name("paFormatChange")
pub fn pa_format_change(has_change : Bool, change : Double) -> String? {
  if !has_change || !vw_is_finite(change) {
    return None
  }
  let pct = vw_round(change * 100.0).to_int()
  if pct == 0 {
    return Some("no change")
  }
  let sign = if pct > 0 { "+" } else { "−" }
  let abs_pct = if pct < 0 { -pct } else { pct }
  Some(sign + abs_pct.to_string() + "%")
}

///|
#export_name("paFormatPercent")
pub fn pa_format_percent(has_share : Bool, share : Double) -> String {
  if !has_share || !vw_is_finite(share) {
    return "—"
  }
  let pct = vw_round(share * 100.0).to_int()
  pct.to_string() + "%"
}

///|
#export_name("paRegisteredSeriesJson")
pub fn pa_registered_series_json(points_json : String, registered : Double) -> String {
  let points = match vw_parse_sentinel(points_json) {
    Some(Array(arr)) => arr
    _ => return "null"
  }
  let n = points.length()
  let after : Array[Double] = []
  for i = 0; i < n; i = i + 1 {
    match vw_as_obj(points[i]) {
      Some(m) =>
        match vw_get_num(m, "signups") {
          Some(s) => after.push(s)
          None => return "null"
        }
      None => return "null"
    }
  }
  let totals : Array[Double] = Array::make(n, 0.0)
  let mut later = 0.0
  for i = n - 1; i >= 0; i = i - 1 {
    totals[i] = registered - later
    later += after[i]
  }
  let arr : Array[Json] = []
  for v in totals {
    arr.push(Json::number(v))
  }
  Json::array(arr).stringify()
}

///|
#export_name("paActivationFunnelJson")
pub fn pa_activation_funnel_json(
  users_json : String,
  has_user_access : Bool,
  start_day : Int,
  end_day : Int,
) -> String {
  let users = match vw_parse_sentinel(users_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let mut registered = 0
  let mut space = 0
  let mut machine = 0
  let mut agent = 0
  let mut message = 0
  let mut active = 0
  for u in users {
    match vw_as_obj(u) {
      Some(m) => {
        let in_cohort = match vw_get_str(m, "registeredAt") {
          Some(reg) if reg.length() > 0 =>
            match parse_iso_utc_day(reg) {
              Some(day) => day >= start_day && day <= end_day
              None => false
            }
          _ => !has_user_access
        }
        if !in_cohort {
          continue
        }
        registered += 1
        if vw_get_num(m, "spaces").unwrap_or(0.0) > 0.0 {
          space += 1
        }
        if vw_get_num(m, "machines").unwrap_or(0.0) > 0.0 {
          machine += 1
        }
        if vw_get_num(m, "agentRegistrations").unwrap_or(0.0) > 0.0 {
          agent += 1
        }
        match vw_get_arr(m, "activeDays") {
          Some(days) if days.length() > 0 => {
            message += 1
            if user_has_day_in(m, end_day - 6, end_day) {
              active += 1
            }
          }
          _ => ()
        }
      }
      None => ()
    }
  }
  let make_step = fn(key : String, label : String, people : Int) -> Json {
    let o : Map[String, Json] = Map([])
    o["key"] = Json::string(key)
    o["label"] = Json::string(label)
    o["people"] = Json::number(people.to_double())
    Json::object(o)
  }
  Json::array([
    make_step("registered", "Registered", registered),
    make_step("space", "Joined or made a Space", space),
    make_step("machine", "Connected a Machine", machine),
    make_step("agent", "Added an Agent", agent),
    make_step("message", "Sent a message of their own", message),
    make_step("active", "Active in the last 7 days", active),
  ]).stringify()
}

///|
fn week_of_day(day : Int) -> Int {
  day - (day + 3) % 7
}

///|
#export_name("paWeeklyRetentionJson")
pub fn pa_weekly_retention_json(
  users_json : String,
  today : Int,
  cohorts : Int,
) -> String {
  let users = match vw_parse_sentinel(users_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let parsed_users : Array[(Int, Map[String, Json])] = []
  for u in users {
    match vw_as_obj(u) {
      Some(m) =>
        match vw_get_str(m, "registeredAt") {
          Some(reg) if reg.length() > 0 =>
            match parse_iso_utc_day(reg) {
              Some(day) => parsed_users.push((week_of_day(day), m))
              None => ()
            }
          _ => ()
        }
      None => ()
    }
  }
  let this_week = week_of_day(today)
  let rows : Array[(Int, Json)] = []
  for idx = cohorts - 1; idx >= 0; idx = idx - 1 {
    let week = this_week - idx * 7
    let cohort_users : Array[Map[String, Json]] = []
    for entry in parsed_users {
      if entry.0 == week {
        cohort_users.push(entry.1)
      }
    }
    let people_count = cohort_users.length()
    let weeks_json : Array[Json] = []
    for offset = 0; offset < cohorts; offset = offset + 1 {
      let from = week + offset * 7
      if from > today {
        weeks_json.push(Json::null())
      } else {
        let mut active = 0
        for cu in cohort_users {
          if user_has_day_in(cu, from, from + 6) {
            active += 1
          }
        }
        let share = if people_count > 0 {
          active.to_double() / people_count.to_double()
        } else {
          0.0
        }
        let cell : Map[String, Json] = Map([])
        cell["active"] = Json::number(active.to_double())
        cell["share"] = Json::number(share)
        weeks_json.push(Json::object(cell))
      }
    }
    let row : Map[String, Json] = Map([])
    row["week"] = Json::string(pa_date_of(week))
    row["people"] = Json::number(people_count.to_double())
    row["weeks"] = Json::array(weeks_json)
    rows.push((people_count, Json::object(row)))
  }
  let mut first_nonempty = 0
  for i = 0; i < rows.length(); i = i + 1 {
    if rows[i].0 > 0 {
      first_nonempty = i
      break
    }
  }
  let out : Array[Json] = []
  for i = first_nonempty; i < rows.length(); i = i + 1 {
    out.push(rows[i].1)
  }
  Json::array(out).stringify()
}

///|
#export_name("paBucketGroupsJson")
pub fn pa_bucket_groups_json(dates : FixedArray[String], max_bars : Int) -> String {
  let n = dates.length()
  if n <= max_bars {
    let single : Array[Json] = []
    for i = 0; i < n; i = i + 1 {
      single.push(Json::array([Json::number(i.to_double())]))
    }
    return Json::array(single).stringify()
  }
  let order : Array[Int] = []
  let buckets : Map[Int, Array[Int]] = Map([])
  for i = 0; i < n; i = i + 1 {
    let week = week_of_day(pa_day_number(dates[i]))
    match buckets.get(week) {
      Some(list) => list.push(i)
      None => {
        order.push(week)
        buckets[week] = [i]
      }
    }
  }
  let out : Array[Json] = []
  for wk in order {
    match buckets.get(wk) {
      Some(indices) => {
        let arr : Array[Json] = []
        for idx in indices {
          arr.push(Json::number(idx.to_double()))
        }
        out.push(Json::array(arr))
      }
      None => ()
    }
  }
  Json::array(out).stringify()
}

///|
let nice_steps : FixedArray[Double] = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0]

///|
#export_name("paNiceCeiling")
pub fn pa_nice_ceiling(value : Double) -> Double {
  if !(value > 0.0) {
    return 2.0
  }
  let half = value / 2.0
  let magnitude = @math.pow(10.0, @math.log10(half).floor())
  for i = 0; i < nice_steps.length(); i = i + 1 {
    let tick = nice_steps[i] * magnitude
    if tick >= half && tick >= 1.0 && tick.floor() == tick {
      return 2.0 * tick
    }
  }
  20.0 * magnitude
}
