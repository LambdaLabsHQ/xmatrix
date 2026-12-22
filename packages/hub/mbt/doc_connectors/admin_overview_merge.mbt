///|
pub(all) struct AdminActivityWindowResult {
  ok : Bool
  since : String
  before : String
  firstDay : String
  lastDay : String
}

///|
pub(all) struct AdminDayNumberResult {
  ok : Bool
  day : Int
}

///|
pub(all) struct AdminDayAfterResult {
  ok : Bool
  date : String
}

///|
fn parse_ymd_day_number(date : String) -> Int? {
  if date.length() != 10 || cu_at(date, 4) != 45 || cu_at(date, 7) != 45 {
    return None
  }
  match
    (
      parse_fixed_digits(date, 0, 4),
      parse_fixed_digits(date, 5, 2),
      parse_fixed_digits(date, 8, 2),
    ) {
    (Some(year), Some(month), Some(day)) => {
      if month < 1 || month > 12 || day < 1 || day > 31 {
        return None
      }
      Some(days_from_civil(year, month, day))
    }
    _ => None
  }
}

///|
#export_name("adminActivityUtcWindowMbt")
pub fn admin_activity_utc_window_mbt(
  now_ms : Double,
  days : Double,
) -> AdminActivityWindowResult {
  if !is_finite_double(now_ms) ||
    now_ms.abs() > 8640000000000000.0 ||
    !is_safe_int_double(days) ||
    days < 1.0 {
    return { ok: false, since: "", before: "", firstDay: "", lastDay: "" }
  }
  let today_day = (now_ms / 86400000.0).floor().to_int()
  let d = days.to_int()
  let first_day_num = today_day - (d - 1)
  let next_day_num = today_day + 1
  let first_day = format_ymd_from_days(first_day_num)
  let last_day = format_ymd_from_days(today_day)
  let next_day = format_ymd_from_days(next_day_num)
  {
    ok: true,
    since: first_day + "T00:00:00.000Z",
    before: next_day + "T00:00:00.000Z",
    firstDay: first_day,
    lastDay: last_day,
  }
}

///|
#export_name("adminDayNumberMbt")
pub fn admin_day_number_mbt(date : String) -> AdminDayNumberResult {
  match parse_ymd_day_number(date) {
    Some(day) => { ok: true, day }
    None => { ok: false, day: 0 }
  }
}

///|
#export_name("adminDayAfterMbt")
pub fn admin_day_after_mbt(date : String) -> AdminDayAfterResult {
  match parse_ymd_day_number(date) {
    Some(day) => { ok: true, date: format_ymd_from_days(day + 1) }
    None => { ok: false, date: "" }
  }
}

///|
let admin_totals_keys : Array[String] = [
  "users", "spaces", "channels", "activeChannels", "archivedChannels",
  "messages", "messagesLast24h", "messagesLast7d", "humanMessages",
  "agentMessages", "agentRegistrations", "runs", "activeRuns",
  "agentInstances", "machines", "onlineMachines", "scheduledTasks",
  "enabledScheduledTasks", "storageLogicalBytes", "archivedSegmentBytes",
]

///|
fn empty_admin_totals_map() -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  for key in admin_totals_keys {
    out[key] = Json::number(0.0)
  }
  out
}

///|
#export_name("emptyAdminPlatformTotalsJson")
pub fn empty_admin_platform_totals_json() -> String {
  Json::object(empty_admin_totals_map()).stringify()
}

///|
fn cover_active_window(
  counts : Array[Int],
  sorted_days : Array[Int],
  start : Int,
  length : Int,
  span : Int,
) -> Unit {
  let mut next = start
  let end_limit = start + length
  for day in sorted_days {
    let from = if day > next { day } else { next }
    let to_raw = day + span
    let to = if to_raw < end_limit { to_raw } else { end_limit }
    let mut at = from
    while at < to {
      if at >= start {
        counts[at - start] = counts[at - start] + 1
      }
      at = at + 1
    }
    if day + span > next {
      next = day + span
    }
  }
}

///|
#export_name("withActiveUsersJson")
pub fn with_active_users_json(
  overview_json : String,
  user_days_json : String,
) -> String {
  let overview_obj = match parse_json_opt(overview_json) {
    Some(Object(m)) => m
    _ => return ""
  }
  let activity = match j_get_arr(overview_obj, "activity") {
    Some(a) => a
    None => return overview_json
  }
  if activity.length() == 0 {
    return overview_json
  }
  let first_date = match activity[0] {
    Object(m) => j_get_str(m, "date").unwrap_or("")
    _ => ""
  }
  let start = match parse_ymd_day_number(first_date) {
    Some(d) => d
    None => return "ERR:admin activity date is invalid"
  }
  let length = activity.length()
  let daily : Array[Int] = Array::make(length, 0)
  let weekly : Array[Int] = Array::make(length, 0)
  let monthly : Array[Int] = Array::make(length, 0)

  let by_user_order : Array[String] = []
  let by_user : Map[String, Map[Int, Bool]] = Map([])
  match parse_json_opt(user_days_json) {
    Some(Array(entries)) =>
      for entry in entries {
        if entry is Object(em) {
          let user_id = j_get_str(em, "userId").unwrap_or("")
          let set = match by_user.get(user_id) {
            Some(s) => s
            None => {
              let s : Map[Int, Bool] = Map([])
              by_user[user_id] = s
              by_user_order.push(user_id)
              s
            }
          }
          match j_get_arr(em, "days") {
            Some(days_arr) =>
              for d_item in days_arr {
                if d_item is Number(n, ..) {
                  set[n.to_int()] = true
                }
              }
            None => ()
          }
        }
      }
    _ => ()
  }

  let active_days_order : Array[String] = []
  let active_days : Map[String, Array[Int]] = Map([])
  for user_id in by_user_order {
    let day_set = by_user.get(user_id).unwrap()
    let sorted : Array[Int] = []
    for day, _ in day_set {
      sorted.push(day)
    }
    sorted.sort()
    cover_active_window(daily, sorted, start, length, 1)
    cover_active_window(weekly, sorted, start, length, 7)
    cover_active_window(monthly, sorted, start, length, 30)
    let in_series : Array[Int] = []
    for day in sorted {
      if day >= start && day < start + length {
        in_series.push(day)
      }
    }
    if in_series.length() > 0 {
      active_days[user_id] = in_series
      active_days_order.push(user_id)
    }
  }

  let existing_users = j_get_arr(overview_obj, "users").unwrap_or([])
  let listed : Map[String, Bool] = Map([])
  for u in existing_users {
    if u is Object(um) {
      match j_get_str(um, "userId") {
        Some(uid) => listed[uid] = true
        None => ()
      }
    }
  }

  let unlisted_ids : Array[String] = []
  for uid in active_days_order {
    if !listed.contains(uid) {
      unlisted_ids.push(uid)
    }
  }

  let out = clone_json_map(overview_obj)
  let totals_map = match j_get_obj(overview_obj, "totals") {
    Some(tm) => clone_json_map(tm)
    None => Map([])
  }
  let prev_users = j_get_num(totals_map, "users").unwrap_or(0.0)
  totals_map["users"] = Json::number(prev_users + unlisted_ids.length().to_double())
  out["totals"] = Json::object(totals_map)

  let next_activity : Array[Json] = []
  for idx = 0; idx < length; idx = idx + 1 {
    let pt = match activity[idx] {
      Object(pm) => clone_json_map(pm)
      _ => Map([])
    }
    pt["activeUsers"] = Json::number(daily[idx].to_double())
    pt["activeUsers7d"] = Json::number(weekly[idx].to_double())
    pt["activeUsers30d"] = Json::number(monthly[idx].to_double())
    next_activity.push(Json::object(pt))
  }
  out["activity"] = Json::array(next_activity)

  let next_users : Array[Json] = []
  for u in existing_users {
    match u {
      Object(um) => {
        let uid = j_get_str(um, "userId").unwrap_or("")
        match active_days.get(uid) {
          Some(days) => {
            let copy = clone_json_map(um)
            let days_json : Array[Json] = []
            for d in days {
              days_json.push(Json::number(d.to_double()))
            }
            copy["activeDays"] = Json::array(days_json)
            next_users.push(Json::object(copy))
          }
          None => next_users.push(u)
        }
      }
      _ => next_users.push(u)
    }
  }
  for uid in unlisted_ids {
    let days = active_days.get(uid).unwrap()
    let days_json : Array[Json] = []
    for d in days {
      days_json.push(Json::number(d.to_double()))
    }
    let row : Map[String, Json] = Map([])
    row["userId"] = Json::string(uid)
    row["spaces"] = Json::number(0.0)
    row["ownedSpaces"] = Json::number(0.0)
    row["agentRegistrations"] = Json::number(0.0)
    row["machines"] = Json::number(0.0)
    row["messages"] = Json::number(0.0)
    row["activeDays"] = Json::array(days_json)
    next_users.push(Json::object(row))
  }
  out["users"] = Json::array(next_users)
  Json::object(out).stringify()
}

///|
#export_name("withSignupsJson")
pub fn with_signups_json(overview_json : String) -> String {
  let overview_obj = match parse_json_opt(overview_json) {
    Some(Object(m)) => m
    _ => return overview_json
  }
  match overview_obj.get("userAccess") {
    None | Some(Null) | Some(False) => return overview_json
    _ => ()
  }
  match j_get_obj(overview_obj, "truncated") {
    Some(tr) =>
      if j_get_bool(tr, "users") == Some(true) {
        return overview_json
      }
    None => ()
  }
  let activity = match j_get_arr(overview_obj, "activity") {
    Some(a) => if a.length() == 0 { return overview_json } else { a }
    None => return overview_json
  }

  let by_date : Map[String, Int] = Map([])
  match j_get_arr(overview_obj, "users") {
    Some(users) =>
      for u in users {
        if u is Object(um) {
          match j_get_str(um, "registeredAt") {
            Some(reg) =>
              if reg.length() > 0 {
                match parse_iso_datetime_ms(reg) {
                  Some(ms) => {
                    let day = sub_str(format_iso_ms(ms), 0, 10)
                    let prev = by_date.get(day).unwrap_or(0)
                    by_date[day] = prev + 1
                  }
                  None => ()
                }
              }
            None => ()
          }
        }
      }
    None => ()
  }

  let out = clone_json_map(overview_obj)
  let next_activity : Array[Json] = []
  for item in activity {
    match item {
      Object(pm) => {
        let copy = clone_json_map(pm)
        let date = j_get_str(pm, "date").unwrap_or("")
        copy["signups"] = Json::number(by_date.get(date).unwrap_or(0).to_double())
        next_activity.push(Json::object(copy))
      }
      _ => next_activity.push(item)
    }
  }
  out["activity"] = Json::array(next_activity)
  Json::object(out).stringify()
}

///|
fn pick_min_nonempty_str(a : String?, b : String?) -> String? {
  let av = match a {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
  let bv = match b {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
  match (av, bv) {
    (Some(x), Some(y)) => Some(if compare_strings(x, y) <= 0 { x } else { y })
    (Some(x), None) => Some(x)
    (None, Some(y)) => Some(y)
    (None, None) => None
  }
}

///|
fn pick_max_nonempty_str(a : String?, b : String?) -> String? {
  let av = match a {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
  let bv = match b {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
  match (av, bv) {
    (Some(x), Some(y)) => Some(if compare_strings(x, y) >= 0 { x } else { y })
    (Some(x), None) => Some(x)
    (None, Some(y)) => Some(y)
    (None, None) => None
  }
}

///|
#export_name("mergeAdminOverviewPartitionsJson")
pub fn merge_admin_overview_partitions_json(
  now : String,
  space_limit : Int,
  user_limit : Int,
  activity_days : Int,
  partitions_json : String,
) -> String {
  let partitions = match parse_json_opt(partitions_json) {
    Some(Array(arr)) => arr
    _ => []
  }

  let totals_num : Map[String, Double] = Map([])
  for key in admin_totals_keys {
    totals_num[key] = 0.0
  }

  let all_spaces : Array[Map[String, Json]] = []
  let users_order : Array[String] = []
  let users_map : Map[String, Map[String, Json]] = Map([])
  let activity_order : Array[String] = []
  let activity_map : Map[String, Map[String, Json]] = Map([])
  let storage_order : Array[String] = []
  let storage_map : Map[String, Map[String, Json]] = Map([])

  for part in partitions {
    let pm = match part {
      Object(m) => m
      _ => continue
    }
    match j_get_obj(pm, "totals") {
      Some(pt) =>
        for key in admin_totals_keys {
          let v = j_get_num(pt, key).unwrap_or(0.0)
          totals_num[key] = totals_num.get(key).unwrap_or(0.0) + v
        }
      None => ()
    }
    match j_get_arr(pm, "spaces") {
      Some(sp_arr) =>
        for sp in sp_arr {
          if sp is Object(sm) {
            all_spaces.push(sm)
          }
        }
      None => ()
    }
    match j_get_arr(pm, "users") {
      Some(u_arr) =>
        for u in u_arr {
          if u is Object(um) {
            let uid = j_get_str(um, "userId").unwrap_or("")
            match users_map.get(uid) {
              None => {
                users_map[uid] = clone_json_map(um)
                users_order.push(uid)
              }
              Some(cur) => {
                for field in [
                  "spaces", "ownedSpaces", "agentRegistrations", "machines",
                  "messages",
                ] {
                  let sum = j_get_num(cur, field).unwrap_or(0.0) +
                    j_get_num(um, field).unwrap_or(0.0)
                  cur[field] = Json::number(sum)
                }
                match
                  pick_min_nonempty_str(
                    j_get_str(cur, "firstSeenAt"),
                    j_get_str(um, "firstSeenAt"),
                  ) {
                  Some(v) => cur["firstSeenAt"] = Json::string(v)
                  None => cur.remove("firstSeenAt")
                }
                match
                  pick_max_nonempty_str(
                    j_get_str(cur, "lastMessageAt"),
                    j_get_str(um, "lastMessageAt"),
                  ) {
                  Some(v) => cur["lastMessageAt"] = Json::string(v)
                  None => cur.remove("lastMessageAt")
                }
                let cur_email = j_get_str(cur, "email").unwrap_or("")
                let next_email = j_get_str(um, "email").unwrap_or("")
                if cur_email.length() == 0 && next_email.length() > 0 {
                  cur["email"] = Json::string(next_email)
                }
              }
            }
          }
        }
      None => ()
    }
    match j_get_arr(pm, "activity") {
      Some(a_arr) =>
        for pt in a_arr {
          if pt is Object(am) {
            let date = j_get_str(am, "date").unwrap_or("")
            let cur = match activity_map.get(date) {
              Some(c) => c
              None => {
                let c : Map[String, Json] = Map([])
                c["date"] = Json::string(date)
                c["messages"] = Json::number(0.0)
                c["humanMessages"] = Json::number(0.0)
                c["agentMessages"] = Json::number(0.0)
                c["ownMessages"] = Json::number(0.0)
                c["activeSpaces"] = Json::number(0.0)
                c["runsStarted"] = Json::number(0.0)
                activity_map[date] = c
                activity_order.push(date)
                c
              }
            }
            for field in [
              "messages", "humanMessages", "agentMessages", "ownMessages",
              "activeSpaces", "runsStarted",
            ] {
              cur[field] = Json::number(
                j_get_num(cur, field).unwrap_or(0.0) +
                j_get_num(am, field).unwrap_or(0.0),
              )
            }
          }
        }
      None => ()
    }
    match j_get_arr(pm, "storage") {
      Some(st_arr) =>
        for item in st_arr {
          if item is Object(sm) {
            let cat = j_get_str(sm, "category").unwrap_or("")
            let upd = j_get_str(sm, "updatedAt").unwrap_or("")
            let cur = match storage_map.get(cat) {
              Some(c) => c
              None => {
                let c : Map[String, Json] = Map([])
                c["category"] = Json::string(cat)
                c["rows"] = Json::number(0.0)
                c["logicalBytes"] = Json::number(0.0)
                c["updatedAt"] = Json::string(upd)
                storage_map[cat] = c
                storage_order.push(cat)
                c
              }
            }
            cur["rows"] = Json::number(
              j_get_num(cur, "rows").unwrap_or(0.0) +
              j_get_num(sm, "rows").unwrap_or(0.0),
            )
            cur["logicalBytes"] = Json::number(
              j_get_num(cur, "logicalBytes").unwrap_or(0.0) +
              j_get_num(sm, "logicalBytes").unwrap_or(0.0),
            )
            let cur_upd = j_get_str(cur, "updatedAt").unwrap_or("")
            if compare_strings(upd, cur_upd) > 0 {
              cur["updatedAt"] = Json::string(upd)
            }
          }
        }
      None => ()
    }
  }

  let total_users_count = users_order.length()
  totals_num["users"] = total_users_count.to_double()

  all_spaces.sort_by(fn(left, right) {
    let c = compare_strings(
      j_get_str(right, "createdAt").unwrap_or(""),
      j_get_str(left, "createdAt").unwrap_or(""),
    )
    if c != 0 {
      c
    } else {
      compare_strings(
        j_get_str(left, "id").unwrap_or(""),
        j_get_str(right, "id").unwrap_or(""),
      )
    }
  })

  let ordered_users : Array[Map[String, Json]] = []
  for uid in users_order {
    ordered_users.push(users_map.get(uid).unwrap())
  }
  ordered_users.sort_by(fn(left, right) {
    let diff = j_get_num(right, "spaces").unwrap_or(0.0) -
      j_get_num(left, "spaces").unwrap_or(0.0)
    if diff < 0.0 {
      -1
    } else if diff > 0.0 {
      1
    } else {
      let c1 = compare_strings(
        j_get_str(left, "firstSeenAt").unwrap_or(""),
        j_get_str(right, "firstSeenAt").unwrap_or(""),
      )
      if c1 != 0 {
        c1
      } else {
        compare_strings(
          j_get_str(left, "userId").unwrap_or(""),
          j_get_str(right, "userId").unwrap_or(""),
        )
      }
    }
  })

  let ordered_activity : Array[Map[String, Json]] = []
  for d in activity_order {
    ordered_activity.push(activity_map.get(d).unwrap())
  }
  ordered_activity.sort_by(fn(left, right) {
    compare_strings(
      j_get_str(left, "date").unwrap_or(""),
      j_get_str(right, "date").unwrap_or(""),
    )
  })

  let ordered_storage : Array[Map[String, Json]] = []
  for cat in storage_order {
    ordered_storage.push(storage_map.get(cat).unwrap())
  }
  ordered_storage.sort_by(fn(left, right) {
    let diff = j_get_num(right, "logicalBytes").unwrap_or(0.0) -
      j_get_num(left, "logicalBytes").unwrap_or(0.0)
    if diff < 0.0 {
      -1
    } else if diff > 0.0 {
      1
    } else {
      compare_strings(
        j_get_str(left, "category").unwrap_or(""),
        j_get_str(right, "category").unwrap_or(""),
      )
    }
  })

  let totals_json : Map[String, Json] = Map([])
  for key in admin_totals_keys {
    totals_json[key] = Json::number(totals_num.get(key).unwrap_or(0.0))
  }

  let sp_cap = if space_limit < 0 { 0 } else { space_limit }
  let spaces_out : Array[Json] = []
  for i = 0; i < all_spaces.length() && i < sp_cap; i = i + 1 {
    spaces_out.push(Json::object(all_spaces[i]))
  }

  let u_cap = if user_limit < 0 { 0 } else { user_limit }
  let users_out : Array[Json] = []
  for i = 0; i < ordered_users.length() && i < u_cap; i = i + 1 {
    users_out.push(Json::object(ordered_users[i]))
  }

  let act_out : Array[Json] = []
  for a in ordered_activity {
    act_out.push(Json::object(a))
  }

  let st_out : Array[Json] = []
  for i = 0; i < ordered_storage.length() && i < 50; i = i + 1 {
    st_out.push(Json::object(ordered_storage[i]))
  }

  let truncated : Map[String, Json] = Map([])
  truncated["spaces"] = Json::boolean(
    totals_num.get("spaces").unwrap_or(0.0) > space_limit.to_double(),
  )
  truncated["users"] = Json::boolean(total_users_count > user_limit)

  let out : Map[String, Json] = Map([])
  out["generatedAt"] = Json::string(now)
  out["activityDays"] = Json::number(activity_days.to_double())
  out["totals"] = Json::object(totals_json)
  out["spaces"] = Json::array(spaces_out)
  out["users"] = Json::array(users_out)
  out["activity"] = Json::array(act_out)
  out["storage"] = Json::array(st_out)
  out["truncated"] = Json::object(truncated)
  Json::object(out).stringify()
}
