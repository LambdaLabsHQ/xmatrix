///|
pub(all) struct MbtWakeDecision {
  terminal : Bool
  lastWokeAt : String?
  pendingWakeSince : String?
}

///|
pub(all) struct MbtBlockFold {
  defaultCollapsed : Bool
  kind : String
  summary : String
  updatedAt : String?
}

///|
pub(all) struct MbtSpaceFlowFeedItem {
  channelId : String
  name : String
  summary : String?
  kind : String
  at : String
}

///|
pub(all) struct MbtSpaceFlowFeedFact {
  version : Int
  spaceId : String
  scope : String
  updatedAt : String
  lastWokeAt : String?
  pendingWakeSince : String?
  latest : MbtSpaceFlowFeedItem?
  items : FixedArray[MbtSpaceFlowFeedItem]
}

///|
pub(all) struct MbtSpacePageFeedItem {
  pageId : String
  title : String
  revision : Double
  summary : String?
  resultKind : String?
  resultText : String?
  blockId : String?
  blockTitle : String?
  at : String
}

///|
pub(all) struct MbtSpacePageFeedFact {
  version : Int
  spaceId : String
  scope : String
  updatedAt : String
  lastWokeAt : String?
  pendingWakeSince : String?
  latest : MbtSpacePageFeedItem?
  items : FixedArray[MbtSpacePageFeedItem]
}

///|
pub(all) struct MbtSpaceFlowMergeResult {
  body : String
  fold : MbtBlockFold
  terminal : Bool
  unchanged : Bool
  fact : MbtSpaceFlowFeedFact
}

///|
pub(all) struct MbtSpacePageMergeResult {
  body : String
  fold : MbtBlockFold
  terminal : Bool
  unchanged : Bool
  fact : MbtSpacePageFeedFact
}

///|
pub(all) struct MbtSpaceFlowFlushResult {
  body : String
  hasMetadata : Bool
  fold : MbtBlockFold?
  terminal : Bool
  unchanged : Bool
  fact : MbtSpaceFlowFeedFact?
}

///|
pub(all) struct MbtSpacePageFlushResult {
  body : String
  hasMetadata : Bool
  fold : MbtBlockFold?
  terminal : Bool
  unchanged : Bool
  fact : MbtSpacePageFeedFact?
}

///|
fn is_js_ws(c : Int) -> Bool {
  c == 0x20 ||
  (c >= 0x09 && c <= 0x0D) ||
  c == 0x00A0 ||
  c == 0x1680 ||
  (c >= 0x2000 && c <= 0x200A) ||
  c == 0x2028 ||
  c == 0x2029 ||
  c == 0x202F ||
  c == 0x205F ||
  c == 0x3000 ||
  c == 0xFEFF
}

///|
fn slice_str(s : String, start : Int, end : Int) -> String {
  let len = s.length()
  let a = if start < 0 { 0 } else if start > len { len } else { start }
  let b = if end < a { a } else if end > len { len } else { end }
  if a == 0 && b == len {
    s
  } else {
    s.unsafe_substring(start=a, end=b)
  }
}

///|
fn trim_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  let mut end = len
  while end > start && is_js_ws(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  slice_str(s, start, end)
}

///|
fn trim_start_js(s : String) -> String {
  let len = s.length()
  let mut start = 0
  while start < len && is_js_ws(s.code_unit_at(start).to_int()) {
    start = start + 1
  }
  slice_str(s, start, len)
}

///|
fn trim_end_js(s : String) -> String {
  let len = s.length()
  let mut end = len
  while end > 0 && is_js_ws(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  slice_str(s, 0, end)
}

///|
fn collapse_ws_and_trim(s : String) -> String {
  let len = s.length()
  let buf = StringBuilder()
  let mut in_ws = true
  let mut has_any = false
  for i = 0; i < len; i = i + 1 {
    let cu = s.code_unit_at(i)
    if is_js_ws(cu.to_int()) {
      in_ws = true
    } else {
      if in_ws && has_any {
        buf.write_char(' ')
      }
      in_ws = false
      has_any = true
      buf.write_string(slice_str(s, i, i + 1))
    }
  }
  buf.to_string()
}

///|
fn compact_field_text(s : String, limit : Int) -> String? {
  let trimmed = collapse_ws_and_trim(s)
  if trimmed.length() == 0 {
    None
  } else if trimmed.length() <= limit {
    Some(trimmed)
  } else {
    Some(slice_str(trimmed, 0, limit - 1) + "…")
  }
}

///|
fn compact_field_json(v : Json?, limit : Int) -> String? {
  match v {
    Some(String(s)) => compact_field_text(s, limit)
    _ => None
  }
}

///|
fn iso_field_json(v : Json?) -> String? {
  match v {
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() > 0 {
        Some(t)
      } else {
        None
      }
    }
    _ => None
  }
}

///|
fn is_leap_year(y : Int) -> Bool {
  (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
}

///|
fn days_in_month(y : Int, m : Int) -> Int {
  if m == 2 {
    if is_leap_year(y) {
      29
    } else {
      28
    }
  } else if m == 4 || m == 6 || m == 9 || m == 11 {
    30
  } else {
    31
  }
}

///|
fn days_from_civil(year : Int, month : Int, day : Int) -> Int {
  let y = if month <= 2 { year - 1 } else { year }
  let era = if y >= 0 { y / 400 } else { (y - 399) / 400 }
  let yoe = y - era * 400
  let mp = if month > 2 { month - 3 } else { month + 9 }
  let doy = (153 * mp + 2) / 5 + day - 1
  let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
  era * 146097 + doe - 719468
}

///|
fn civil_from_days(z_in : Int) -> (Int, Int, Int) {
  let z = z_in + 719468
  let era = if z >= 0 { z / 146097 } else { (z - 146096) / 146097 }
  let doe = z - era * 146097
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
fn parse_fixed_digits(s : String, pos : Int, count : Int) -> Int? {
  if pos + count > s.length() {
    return None
  }
  let mut acc = 0
  for i = 0; i < count; i = i + 1 {
    let c = s.code_unit_at(pos + i).to_int()
    if c < 0x30 || c > 0x39 {
      return None
    }
    acc = acc * 10 + (c - 0x30)
  }
  Some(acc)
}

///|
fn parse_iso_ms(raw : String) -> Double? {
  let s = trim_js(raw)
  let len = s.length()
  if len < 4 {
    return None
  }
  let mut pos = 0
  let mut year_sign = 1
  let first = s.code_unit_at(0).to_int()
  let year_digits = if first == 0x2B || first == 0x2D {
    if first == 0x2D {
      year_sign = -1
    }
    pos = 1
    6
  } else {
    4
  }
  let raw_year = match parse_fixed_digits(s, pos, year_digits) {
    Some(v) => v
    None => return None
  }
  if year_sign == -1 && raw_year == 0 {
    return None
  }
  let year = raw_year * year_sign
  pos = pos + year_digits
  let mut month = 1
  let mut day = 1
  if pos < len && s.code_unit_at(pos).to_int() == 0x2D {
    pos = pos + 1
    month = match parse_fixed_digits(s, pos, 2) {
      Some(m) => m
      None => return None
    }
    if month < 1 || month > 12 {
      return None
    }
    pos = pos + 2
    if pos < len && s.code_unit_at(pos).to_int() == 0x2D {
      pos = pos + 1
      day = match parse_fixed_digits(s, pos, 2) {
        Some(d) => d
        None => return None
      }
      if day < 1 || day > days_in_month(year, month) {
        return None
      }
      pos = pos + 2
    }
  }
  let mut hour = 0
  let mut minute = 0
  let mut second = 0
  let mut millis = 0
  let mut offset_minutes = 0
  if pos < len {
    let sep = s.code_unit_at(pos).to_int()
    if sep != 0x54 && sep != 0x74 && sep != 0x20 {
      return None
    }
    pos = pos + 1
    hour = match parse_fixed_digits(s, pos, 2) {
      Some(h) => h
      None => return None
    }
    pos = pos + 2
    if pos >= len || s.code_unit_at(pos).to_int() != 0x3A {
      return None
    }
    pos = pos + 1
    minute = match parse_fixed_digits(s, pos, 2) {
      Some(m) => m
      None => return None
    }
    pos = pos + 2
    if minute > 59 {
      return None
    }
    if pos < len && s.code_unit_at(pos).to_int() == 0x3A {
      pos = pos + 1
      second = match parse_fixed_digits(s, pos, 2) {
        Some(sec) => sec
        None => return None
      }
      if second > 59 {
        return None
      }
      pos = pos + 2
      if pos < len &&
        (
          s.code_unit_at(pos).to_int() == 0x2E ||
          s.code_unit_at(pos).to_int() == 0x2C
        ) {
        pos = pos + 1
        let frac_start = pos
        while pos < len {
          let c = s.code_unit_at(pos).to_int()
          if c >= 0x30 && c <= 0x39 {
            pos = pos + 1
          } else {
            break
          }
        }
        if pos == frac_start {
          return None
        }
        let d0 = s.code_unit_at(frac_start).to_int() - 0x30
        let d1 = if frac_start + 1 < pos {
          s.code_unit_at(frac_start + 1).to_int() - 0x30
        } else {
          0
        }
        let d2 = if frac_start + 2 < pos {
          s.code_unit_at(frac_start + 2).to_int() - 0x30
        } else {
          0
        }
        millis = d0 * 100 + d1 * 10 + d2
      }
    }
    if hour > 24 || (hour == 24 && (minute != 0 || second != 0 || millis != 0)) {
      return None
    }
    if pos < len {
      let tz = s.code_unit_at(pos).to_int()
      if tz == 0x5A || tz == 0x7A {
        pos = pos + 1
      } else if tz == 0x2B || tz == 0x2D {
        let tz_sign = if tz == 0x2B { 1 } else { -1 }
        pos = pos + 1
        let oh = match parse_fixed_digits(s, pos, 2) {
          Some(v) => v
          None => return None
        }
        pos = pos + 2
        if oh > 23 {
          return None
        }
        let mut om = 0
        if pos < len && s.code_unit_at(pos).to_int() == 0x3A {
          pos = pos + 1
          om = match parse_fixed_digits(s, pos, 2) {
            Some(v) => v
            None => return None
          }
          pos = pos + 2
        } else if pos + 2 <= len {
          om = match parse_fixed_digits(s, pos, 2) {
            Some(v) => v
            None => return None
          }
          pos = pos + 2
        }
        if om > 59 {
          return None
        }
        offset_minutes = tz_sign * (oh * 60 + om)
      } else {
        return None
      }
    }
  }
  if pos != len {
    return None
  }
  let days = days_from_civil(year, month, day)
  let day_ms = days.to_double() * 86400000.0
  let time_ms = ((hour * 3600 + minute * 60 + second) * 1000 + millis).to_double()
  let total_ms = day_ms + time_ms - offset_minutes.to_double() * 60000.0
  if total_ms.abs() > 8640000000000000.0 {
    None
  } else {
    Some(total_ms)
  }
}

///|
fn pad_int(n : Int, width : Int) -> String {
  let raw = n.to_string()
  if raw.length() >= width {
    return raw
  }
  let buf = StringBuilder()
  for i = raw.length(); i < width; i = i + 1 {
    buf.write_char('0')
  }
  buf.write_string(raw)
  buf.to_string()
}

///|
fn format_iso_ms(ms : Double) -> String {
  let day_ms = 86400000.0
  let days_f = (ms / day_ms).floor()
  let rem = (ms - days_f * day_ms).to_int()
  let (year, month, day) = civil_from_days(days_f.to_int())
  let hour = rem / 3600000
  let rem1 = rem % 3600000
  let minute = rem1 / 60000
  let rem2 = rem1 % 60000
  let second = rem2 / 1000
  let millis = rem2 % 1000
  let year_str = if year < 0 {
    "-" + pad_int(-year, 6)
  } else if year > 9999 {
    "+" + pad_int(year, 6)
  } else {
    pad_int(year, 4)
  }
  year_str +
  "-" +
  pad_int(month, 2) +
  "-" +
  pad_int(day, 2) +
  "T" +
  pad_int(hour, 2) +
  ":" +
  pad_int(minute, 2) +
  ":" +
  pad_int(second, 2) +
  "." +
  pad_int(millis, 3) +
  "Z"
}

///|
let js_sentinel_key : String = "\u0000$xm"

///|
fn j_is_sentinel(j : Json) -> Bool {
  match j {
    Object(m) => m.length() == 1 && m.contains(js_sentinel_key)
    _ => false
  }
}

///|
fn j_is_undef(j : Json) -> Bool {
  match j {
    Object(m) =>
      if m.length() == 1 {
        match m.get(js_sentinel_key) {
          Some(String(tag)) => tag == "u"
          _ => false
        }
      } else {
        false
      }
    _ => false
  }
}

///|
fn j_record(j : Json) -> Map[String, Json]? {
  match j {
    Object(m) => if j_is_sentinel(j) { None } else { Some(m) }
    _ => None
  }
}

///|
fn j_prop(m : Map[String, Json], key : String) -> Json? {
  match m.get(key) {
    Some(v) => if j_is_undef(v) { None } else { Some(v) }
    None => None
  }
}

///|
fn parse_wrapped_json(raw : String) -> Json? {
  if raw.length() == 0 {
    return None
  }
  let parsed : Result[Json, _] = try Ok(@json.parse(raw)) catch { _ => Err(()) }
  match parsed {
    Ok(Object(wrapper)) =>
      match wrapper.get("v") {
        Some(v) => if j_is_undef(v) { None } else { Some(v) }
        None => None
      }
    _ => None
  }
}

///|
let space_flow_feed_metadata_key : String = "xmatrixSpaceFlowFeed"

///|
let space_page_feed_metadata_key : String = "xmatrixSpacePageFeed"

///|
let space_flow_feed_message_prefix : String = "app:xmatrix:source:space-flows:"

///|
let space_page_feed_message_prefix : String = "app:xmatrix:source:space-pages:"

///|
let legacy_space_flow_feed_message_prefix : String = "app:xmatrix:space-flows:"

///|
let space_feed_max_items : Int = 12

///|
let space_feed_default_cooldown_ms : Double = 180000.0

///|
#export_name("spaceFlowFeedMessageId")
pub fn space_flow_feed_message_id(channelId : String) -> String {
  space_flow_feed_message_prefix + trim_js(channelId)
}

///|
#export_name("spacePageFeedMessageId")
pub fn space_page_feed_message_id(channelId : String) -> String {
  space_page_feed_message_prefix + trim_js(channelId)
}

///|
#export_name("legacySpaceFlowFeedMessageId")
pub fn legacy_space_flow_feed_message_id(channelId : String) -> String {
  legacy_space_flow_feed_message_prefix + trim_js(channelId)
}

///|
#export_name("allowsSpaceFlowFanoutEdge")
pub fn allows_space_flow_fanout_edge(
  sourceChannelId : String,
  sourceChannelMode : String,
  sourceIsSubscriber : Bool,
  targetChannelId : String,
) -> Bool {
  if sourceChannelMode != "open" {
    return false
  }
  if sourceChannelId.length() == 0 || targetChannelId.length() == 0 {
    return false
  }
  if sourceChannelId == targetChannelId {
    return false
  }
  if sourceIsSubscriber {
    return false
  }
  true
}

///|
fn wake_cooldown_elapsed(
  last_woke_at : String?,
  at : String,
  cooldown_ms : Double,
) -> Bool {
  let effective = if !(cooldown_ms.is_nan() || cooldown_ms.is_inf()) &&
    cooldown_ms > 0.0 {
    cooldown_ms
  } else {
    0.0
  }
  if effective == 0.0 {
    return true
  }
  let last_str = match last_woke_at {
    Some(s) =>
      if s.length() > 0 {
        s
      } else {
        return true
      }
    None => return true
  }
  match (parse_iso_ms(last_str), parse_iso_ms(at)) {
    (Some(last_ms), Some(now_ms)) => now_ms - last_ms >= effective
    _ => true
  }
}

///|
#export_name("decideSpaceFeedWake")
pub fn decide_space_feed_wake(
  previousLastWokeAt : String?,
  previousPendingWakeSince : String?,
  at : String,
  urgent : Bool,
  cooldownMs : Double,
) -> MbtWakeDecision {
  if urgent || wake_cooldown_elapsed(previousLastWokeAt, at, cooldownMs) {
    { terminal: true, lastWokeAt: Some(at), pendingWakeSince: None }
  } else {
    let kept_last = match previousLastWokeAt {
      Some(s) => if s.length() > 0 { Some(s) } else { None }
      None => None
    }
    let pending = match previousPendingWakeSince {
      Some(p) => p
      None => at
    }
    {
      terminal: false,
      lastWokeAt: kept_last,
      pendingWakeSince: Some(pending),
    }
  }
}

///|
fn is_page_result_kind(s : String) -> Bool {
  s == "shipped" ||
  s == "decided" ||
  s == "problem" ||
  s == "fixed" ||
  s == "number"
}

///|
fn clone_flow_item(item : MbtSpaceFlowFeedItem) -> MbtSpaceFlowFeedItem {
  {
    channelId: item.channelId,
    name: item.name,
    summary: item.summary,
    kind: item.kind,
    at: item.at,
  }
}

///|
fn clone_page_item(item : MbtSpacePageFeedItem) -> MbtSpacePageFeedItem {
  {
    pageId: item.pageId,
    title: item.title,
    revision: item.revision,
    summary: item.summary,
    resultKind: item.resultKind,
    resultText: item.resultText,
    blockId: item.blockId,
    blockTitle: item.blockTitle,
    at: item.at,
  }
}

///|
fn parse_flow_feed_item_json(v : Json) -> MbtSpaceFlowFeedItem? {
  let raw = match j_record(v) {
    Some(m) => m
    None => return None
  }
  let channel_id = match compact_field_json(j_prop(raw, "channelId"), 200) {
    Some(s) => s
    None => return None
  }
  let name = match compact_field_json(j_prop(raw, "name"), 200) {
    Some(s) => s
    None => return None
  }
  let at = match iso_field_json(j_prop(raw, "at")) {
    Some(s) => s
    None => return None
  }
  let kind = match j_prop(raw, "kind") {
    Some(String(k)) =>
      if k == "created" || k == "summary" || k == "renamed" {
        k
      } else {
        return None
      }
    _ => return None
  }
  let summary = compact_field_json(j_prop(raw, "summary"), 400)
  Some({ channelId: channel_id, name, summary, kind, at })
}

///|
fn is_safe_pos_integer(n : Double) -> Bool {
  !(n.is_nan() || n.is_inf()) &&
  n >= 1.0 &&
  n <= 9007199254740991.0 &&
  n.floor() == n
}

///|
fn build_page_feed_item_from_fields(
  page_id : String,
  title : String,
  revision : Double,
  summary_raw : Json?,
  result_kind_raw : Json?,
  result_text_raw : Json?,
  block_id_raw : Json?,
  block_title_raw : Json?,
  at : String,
) -> MbtSpacePageFeedItem {
  let summary = compact_field_json(summary_raw, 400)
  let result_kind = match result_kind_raw {
    Some(String(rk)) => if is_page_result_kind(rk) { Some(rk) } else { None }
    _ => None
  }
  let result_text = compact_field_json(result_text_raw, 260)
  let block_id = compact_field_json(block_id_raw, 200)
  let block_title = compact_field_json(block_title_raw, 200)
  {
    pageId: page_id,
    title,
    revision,
    summary,
    resultKind: result_kind,
    resultText: result_text,
    blockId: block_id,
    blockTitle: block_title,
    at,
  }
}

///|
fn parse_page_feed_item_json(v : Json) -> MbtSpacePageFeedItem? {
  let raw = match j_record(v) {
    Some(m) => m
    None => return None
  }
  let page_id = match compact_field_json(j_prop(raw, "pageId"), 200) {
    Some(s) => s
    None => return None
  }
  let title = match compact_field_json(j_prop(raw, "title"), 200) {
    Some(s) => s
    None => return None
  }
  let revision = match j_prop(raw, "revision") {
    Some(Number(n, ..)) =>
      if is_safe_pos_integer(n) {
        n
      } else {
        return None
      }
    _ => return None
  }
  let at = match iso_field_json(j_prop(raw, "at")) {
    Some(s) => s
    None => return None
  }
  Some(
    build_page_feed_item_from_fields(
      page_id,
      title,
      revision,
      j_prop(raw, "summary"),
      j_prop(raw, "resultKind"),
      j_prop(raw, "resultText"),
      j_prop(raw, "blockId"),
      j_prop(raw, "blockTitle"),
      at,
    ),
  )
}

///|
fn parse_flow_feed_fact_from_json(root_val : Json?) -> MbtSpaceFlowFeedFact? {
  let root = match root_val {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let raw = match j_prop(root, space_flow_feed_metadata_key) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  match (j_prop(raw, "version"), j_prop(raw, "scope")) {
    (Some(Number(ver, ..)), Some(String(sc))) =>
      if ver != 1.0 || sc != "open" {
        return None
      }
    _ => return None
  }
  let space_id = match compact_field_json(j_prop(raw, "spaceId"), 200) {
    Some(s) => s
    None => return None
  }
  let updated_at = match iso_field_json(j_prop(raw, "updatedAt")) {
    Some(s) => s
    None => return None
  }
  let last_woke_at = iso_field_json(j_prop(raw, "lastWokeAt"))
  let pending_wake_since = iso_field_json(j_prop(raw, "pendingWakeSince"))
  let items : Array[MbtSpaceFlowFeedItem] = []
  match j_prop(raw, "items") {
    Some(Array(arr)) =>
      for el in arr {
        if items.length() >= space_feed_max_items {
          break
        }
        match parse_flow_feed_item_json(el) {
          Some(item) => items.push(item)
          None => ()
        }
      }
    _ => ()
  }
  let parsed_latest = match j_prop(raw, "latest") {
    Some(lv) => parse_flow_feed_item_json(lv)
    None => None
  }
  let latest = match parsed_latest {
    Some(l) => Some(l)
    None =>
      if items.length() > 0 {
        Some(clone_flow_item(items[0]))
      } else {
        None
      }
  }
  Some({
    version: 1,
    spaceId: space_id,
    scope: "open",
    updatedAt: updated_at,
    lastWokeAt: last_woke_at,
    pendingWakeSince: pending_wake_since,
    latest,
    items: FixedArray::from_array(items),
  })
}

///|
fn parse_page_feed_fact_from_json(root_val : Json?) -> MbtSpacePageFeedFact? {
  let root = match root_val {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let raw = match j_prop(root, space_page_feed_metadata_key) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  match (j_prop(raw, "version"), j_prop(raw, "scope")) {
    (Some(Number(ver, ..)), Some(String(sc))) =>
      if ver != 1.0 || sc != "open" {
        return None
      }
    _ => return None
  }
  let space_id = match compact_field_json(j_prop(raw, "spaceId"), 200) {
    Some(s) => s
    None => return None
  }
  let updated_at = match iso_field_json(j_prop(raw, "updatedAt")) {
    Some(s) => s
    None => return None
  }
  let last_woke_at = iso_field_json(j_prop(raw, "lastWokeAt"))
  let pending_wake_since = iso_field_json(j_prop(raw, "pendingWakeSince"))
  let items : Array[MbtSpacePageFeedItem] = []
  match j_prop(raw, "items") {
    Some(Array(arr)) =>
      for el in arr {
        if items.length() >= space_feed_max_items {
          break
        }
        match parse_page_feed_item_json(el) {
          Some(item) => items.push(item)
          None => ()
        }
      }
    _ => ()
  }
  let parsed_latest = match j_prop(raw, "latest") {
    Some(lv) => parse_page_feed_item_json(lv)
    None => None
  }
  let latest = match parsed_latest {
    Some(l) => Some(l)
    None =>
      if items.length() > 0 {
        Some(clone_page_item(items[0]))
      } else {
        None
      }
  }
  Some({
    version: 1,
    spaceId: space_id,
    scope: "open",
    updatedAt: updated_at,
    lastWokeAt: last_woke_at,
    pendingWakeSince: pending_wake_since,
    latest,
    items: FixedArray::from_array(items),
  })
}

///|
#export_name("spaceFlowFeedFactOfJson")
pub fn space_flow_feed_fact_of_json(
  metadataJson : String,
) -> MbtSpaceFlowFeedFact? {
  parse_flow_feed_fact_from_json(parse_wrapped_json(metadataJson))
}

///|
#export_name("spacePageFeedFactOfJson")
pub fn space_page_feed_fact_of_json(
  metadataJson : String,
) -> MbtSpacePageFeedFact? {
  parse_page_feed_fact_from_json(parse_wrapped_json(metadataJson))
}

///|
#export_name("isSpaceLiveSourceMetadataJson")
pub fn is_space_live_source_metadata_json(metadataJson : String) -> Bool {
  let root = parse_wrapped_json(metadataJson)
  match parse_flow_feed_fact_from_json(root) {
    Some(_) => true
    None =>
      match parse_page_feed_fact_from_json(root) {
        Some(_) => true
        None => false
      }
  }
}

///|
fn format_space_flow_feed_line(item : MbtSpaceFlowFeedItem) -> String {
  let label = "channel:" + item.channelId + "（" + item.name + "）"
  match item.summary {
    Some(s) =>
      if s.length() > 0 {
        label + " — " + s
      } else if item.kind == "created" {
        label + "（新建 Flow）"
      } else {
        label
      }
    None => if item.kind == "created" { label + "（新建 Flow）" } else { label }
  }
}

///|
fn format_space_page_feed_line(item : MbtSpacePageFeedItem) -> String {
  let pref = match item.blockId {
    Some(bid) =>
      if bid.length() > 0 {
        "page:" + item.pageId + "#" + bid
      } else {
        "page:" + item.pageId
      }
    None => "page:" + item.pageId
  }
  let heading = match item.blockTitle {
    Some(bt) => if bt.length() > 0 { item.title + " › " + bt } else { item.title }
    None => item.title
  }
  let rev_str = item.revision.to_int64().to_string()
  let label = pref + "（" + heading + " · r" + rev_str + "）"
  let tag = match item.resultKind {
    Some(rk) => if rk.length() > 0 { "[" + rk + "] " } else { "" }
    None => ""
  }
  let detail = match item.resultText {
    Some(rt) => if rt.length() > 0 { Some(rt) } else { item.summary }
    None => item.summary
  }
  match detail {
    Some(d) => if d.length() > 0 { label + " — " + tag + d } else { label }
    None => label
  }
}

///|
#export_name("spaceFlowFeedBlockFold")
pub fn space_flow_feed_block_fold(fact : MbtSpaceFlowFeedFact) -> MbtBlockFold {
  let latest_opt = match fact.latest {
    Some(l) => Some(l)
    None => if fact.items.length() > 0 { Some(fact.items[0]) } else { None }
  }
  match latest_opt {
    None =>
      {
        defaultCollapsed: true,
        kind: "source",
        summary: "Space Flows · 实时监听公开 Flow 动态（暂无更新）",
        updatedAt: Some(fact.updatedAt),
      }
    Some(latest) => {
      let detail = match latest.summary {
        Some(s) =>
          if s.length() > 0 {
            latest.name + " — " + s
          } else if latest.kind == "created" {
            latest.name + "（新建）"
          } else {
            latest.name
          }
        None =>
          if latest.kind == "created" {
            latest.name + "（新建）"
          } else {
            latest.name
          }
      }
      let raw_summary = "Space Flows · " +
        detail +
        "（" +
        fact.items.length().to_string() +
        " 条动态）"
      let summary = match compact_field_text(raw_summary, 160) {
        Some(s) => s
        None => "Space Flows · 实时动态源"
      }
      {
        defaultCollapsed: true,
        kind: "source",
        summary,
        updatedAt: Some(fact.updatedAt),
      }
    }
  }
}

///|
#export_name("spacePageFeedBlockFold")
pub fn space_page_feed_block_fold(fact : MbtSpacePageFeedFact) -> MbtBlockFold {
  let latest_opt = match fact.latest {
    Some(l) => Some(l)
    None => if fact.items.length() > 0 { Some(fact.items[0]) } else { None }
  }
  match latest_opt {
    None =>
      {
        defaultCollapsed: true,
        kind: "source",
        summary: "Space Pages · 实时监听公开 Memory 动态（暂无更新）",
        updatedAt: Some(fact.updatedAt),
      }
    Some(latest) => {
      let detail = match latest.resultText {
        Some(rt) =>
          if rt.length() > 0 {
            let rk_tag = match latest.resultKind {
              Some(rk) => if rk.length() > 0 { "[" + rk + "] " } else { "" }
              None => ""
            }
            latest.title + " — " + rk_tag + rt
          } else {
            match latest.summary {
              Some(s) =>
                if s.length() > 0 {
                  latest.title + " — " + s
                } else {
                  latest.title
                }
              None => latest.title
            }
          }
        None =>
          match latest.summary {
            Some(s) =>
              if s.length() > 0 {
                latest.title + " — " + s
              } else {
                latest.title
              }
            None => latest.title
          }
      }
      let raw_summary = "Space Pages · " +
        detail +
        "（" +
        fact.items.length().to_string() +
        " 条动态）"
      let summary = match compact_field_text(raw_summary, 160) {
        Some(s) => s
        None => "Space Pages · 实时动态源"
      }
      {
        defaultCollapsed: true,
        kind: "source",
        summary,
        updatedAt: Some(fact.updatedAt),
      }
    }
  }
}

///|
#export_name("formatSpaceFlowFeedBody")
pub fn format_space_flow_feed_body(fact : MbtSpaceFlowFeedFact) -> String {
  if fact.items.length() == 0 {
    return "Space Flows 实时推送已开启（监听本 Space 所有公开 Flow 的新建与摘要更新）。"
  }
  let latest = match fact.latest {
    Some(l) => l
    None => fact.items[0]
  }
  let buf = StringBuilder()
  buf.write_string("Space Flows 实时推送 · 最新：")
  buf.write_string(format_space_flow_feed_line(latest))
  for item in fact.items {
    buf.write_string("\n- ")
    buf.write_string(format_space_flow_feed_line(item))
  }
  buf.to_string()
}

///|
#export_name("formatSpacePageFeedBody")
pub fn format_space_page_feed_body(fact : MbtSpacePageFeedFact) -> String {
  if fact.items.length() == 0 {
    return "Space Pages 实时推送已开启（监听本 Space 所有公开 Memory 页面的摘要与结果更新）。"
  }
  let latest = match fact.latest {
    Some(l) => l
    None => fact.items[0]
  }
  let buf = StringBuilder()
  buf.write_string("Space Pages 实时推送 · 最新：")
  buf.write_string(format_space_page_feed_line(latest))
  for item in fact.items {
    buf.write_string("\n- ")
    buf.write_string(format_space_page_feed_line(item))
  }
  buf.to_string()
}

///|
fn normalize_flow_item_from_json(m : Map[String, Json]) -> MbtSpaceFlowFeedItem {
  let raw_cid = match j_prop(m, "channelId") {
    Some(String(s)) => trim_js(s)
    _ => ""
  }
  let name = match compact_field_json(j_prop(m, "name"), 200) {
    Some(n) => n
    None => raw_cid
  }
  let summary = compact_field_json(j_prop(m, "summary"), 400)
  let kind = match j_prop(m, "kind") {
    Some(String(k)) => k
    _ => "summary"
  }
  let at = match j_prop(m, "at") {
    Some(String(a)) => a
    _ => ""
  }
  { channelId: raw_cid, name, summary, kind, at }
}

///|
fn normalize_page_item_from_json(m : Map[String, Json]) -> MbtSpacePageFeedItem {
  let raw_pid = match j_prop(m, "pageId") {
    Some(String(s)) => trim_js(s)
    _ => ""
  }
  let title = match compact_field_json(j_prop(m, "title"), 200) {
    Some(t) => t
    None => raw_pid
  }
  let revision = match j_prop(m, "revision") {
    Some(Number(n, ..)) => n
    _ => 1.0
  }
  let at = match j_prop(m, "at") {
    Some(String(a)) => a
    _ => ""
  }
  build_page_feed_item_from_fields(
    raw_pid,
    title,
    revision,
    j_prop(m, "summary"),
    j_prop(m, "resultKind"),
    j_prop(m, "resultText"),
    j_prop(m, "blockId"),
    j_prop(m, "blockTitle"),
    at,
  )
}

///|
fn opt_str_or_empty(v : String?) -> String {
  match v {
    Some(s) => s
    None => ""
  }
}

///|
fn same_flow_incoming(
  prior : MbtSpaceFlowFeedItem,
  incoming : MbtSpaceFlowFeedItem,
) -> Bool {
  prior.name == incoming.name &&
  opt_str_or_empty(prior.summary) == opt_str_or_empty(incoming.summary) &&
  (prior.kind == incoming.kind || incoming.kind == "created")
}

///|
fn same_flow_snapshot_entry(
  prior : MbtSpaceFlowFeedItem,
  next : MbtSpaceFlowFeedItem,
) -> Bool {
  prior.channelId == next.channelId &&
  prior.name == next.name &&
  opt_str_or_empty(prior.summary) == opt_str_or_empty(next.summary)
}

///|
fn same_page_content(
  prior : MbtSpacePageFeedItem,
  next : MbtSpacePageFeedItem,
) -> Bool {
  prior.pageId == next.pageId &&
  prior.revision == next.revision &&
  prior.title == next.title &&
  opt_str_or_empty(prior.summary) == opt_str_or_empty(next.summary) &&
  opt_str_or_empty(prior.resultKind) == opt_str_or_empty(next.resultKind) &&
  opt_str_or_empty(prior.resultText) == opt_str_or_empty(next.resultText)
}

///|
#export_name("mergeSpaceFlowFeedFactJson")
pub fn merge_space_flow_feed_fact_json(
  existingMetadataJson : String,
  inputJson : String,
) -> MbtSpaceFlowMergeResult {
  let previous = space_flow_feed_fact_of_json(existingMetadataJson)
  let input_map = match parse_wrapped_json(inputJson) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }
  let space_id = match j_prop(input_map, "spaceId") {
    Some(String(s)) => s
    _ => ""
  }
  let at = match j_prop(input_map, "at") {
    Some(String(s)) => s
    _ => ""
  }
  let cooldown_ms = match j_prop(input_map, "cooldownMs") {
    Some(Number(n, ..)) => n
    _ => space_feed_default_cooldown_ms
  }
  let explicit_urgent = match j_prop(input_map, "urgent") {
    Some(True) => true
    _ => false
  }
  let existing_items : Array[MbtSpaceFlowFeedItem] = []
  match previous {
    Some(prev) =>
      for it in prev.items {
        existing_items.push(it)
      }
    None => ()
  }
  match j_prop(input_map, "item") {
    Some(item_val) =>
      match j_record(item_val) {
        Some(item_map) => {
          let incoming = normalize_flow_item_from_json(item_map)
          let incoming_key = incoming.channelId
          let mut prior_opt : MbtSpaceFlowFeedItem? = None
          for entry in existing_items {
            if entry.channelId == incoming_key {
              prior_opt = Some(entry)
              break
            }
          }
          match (prior_opt, previous) {
            (Some(prior), Some(prev)) =>
              if same_flow_incoming(prior, incoming) {
                return {
                  body: format_space_flow_feed_body(prev),
                  fold: space_flow_feed_block_fold(prev),
                  terminal: false,
                  unchanged: true,
                  fact: prev,
                }
              }
            _ => ()
          }
          let merged : Array[MbtSpaceFlowFeedItem] = [incoming]
          for entry in existing_items {
            if merged.length() >= space_feed_max_items {
              break
            }
            if entry.channelId != incoming_key {
              merged.push(entry)
            }
          }
          let prev_last = match previous {
            Some(p) => p.lastWokeAt
            None => None
          }
          let prev_pending = match previous {
            Some(p) => p.pendingWakeSince
            None => None
          }
          let wake = decide_space_feed_wake(
            prev_last,
            prev_pending,
            at,
            explicit_urgent,
            cooldown_ms,
          )
          let fact : MbtSpaceFlowFeedFact = {
            version: 1,
            spaceId: space_id,
            scope: "open",
            updatedAt: at,
            lastWokeAt: wake.lastWokeAt,
            pendingWakeSince: wake.pendingWakeSince,
            latest: Some(clone_flow_item(incoming)),
            items: FixedArray::from_array(merged),
          }
          return {
            body: format_space_flow_feed_body(fact),
            fold: space_flow_feed_block_fold(fact),
            terminal: wake.terminal,
            unchanged: false,
            fact,
          }
        }
        None => ()
      }
    None => ()
  }
  let seeded : Array[MbtSpaceFlowFeedItem] = []
  match j_prop(input_map, "initialItems") {
    Some(Array(arr)) =>
      for el in arr {
        match j_record(el) {
          Some(m) => seeded.push(normalize_flow_item_from_json(m))
          None => ()
        }
      }
    _ => ()
  }
  let deduped : Array[MbtSpaceFlowFeedItem] = []
  let seen : Map[String, Bool] = Map([])
  for entry in existing_items {
    if deduped.length() >= space_feed_max_items {
      break
    }
    let key = entry.channelId
    if key.length() > 0 && !seen.contains(key) {
      seen[key] = true
      deduped.push(entry)
    }
  }
  for entry in seeded {
    if deduped.length() >= space_feed_max_items {
      break
    }
    let key = entry.channelId
    if key.length() > 0 && !seen.contains(key) {
      seen[key] = true
      deduped.push(entry)
    }
  }
  let unchanged = match previous {
    Some(prev) =>
      if prev.items.length() == deduped.length() {
        let mut all_same = true
        for i = 0; i < deduped.length(); i = i + 1 {
          if !same_flow_snapshot_entry(prev.items[i], deduped[i]) {
            all_same = false
            break
          }
        }
        all_same
      } else {
        false
      }
    None => false
  }
  let terminal = deduped.length() > 0 && !unchanged
  let last_woke_at = if terminal {
    Some(at)
  } else {
    match previous {
      Some(p) => p.lastWokeAt
      None => None
    }
  }
  let pending_wake_since = if terminal {
    None
  } else {
    match previous {
      Some(p) => p.pendingWakeSince
      None => None
    }
  }
  let updated_at = match previous {
    Some(p) => p.updatedAt
    None => at
  }
  let latest = if deduped.length() > 0 {
    Some(clone_flow_item(deduped[0]))
  } else {
    None
  }
  let fact : MbtSpaceFlowFeedFact = {
    version: 1,
    spaceId: space_id,
    scope: "open",
    updatedAt: updated_at,
    lastWokeAt: last_woke_at,
    pendingWakeSince: pending_wake_since,
    latest,
    items: FixedArray::from_array(deduped),
  }
  {
    body: format_space_flow_feed_body(fact),
    fold: space_flow_feed_block_fold(fact),
    terminal,
    unchanged,
    fact,
  }
}

///|
#export_name("mergeSpacePageFeedFactJson")
pub fn merge_space_page_feed_fact_json(
  existingMetadataJson : String,
  inputJson : String,
) -> MbtSpacePageMergeResult {
  let previous = space_page_feed_fact_of_json(existingMetadataJson)
  let input_map = match parse_wrapped_json(inputJson) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => Map([])
      }
    None => Map([])
  }
  let space_id = match j_prop(input_map, "spaceId") {
    Some(String(s)) => s
    _ => ""
  }
  let at = match j_prop(input_map, "at") {
    Some(String(s)) => s
    _ => ""
  }
  let cooldown_ms = match j_prop(input_map, "cooldownMs") {
    Some(Number(n, ..)) => n
    _ => space_feed_default_cooldown_ms
  }
  let explicit_urgent = match j_prop(input_map, "urgent") {
    Some(True) => true
    _ => false
  }
  let existing_items : Array[MbtSpacePageFeedItem] = []
  match previous {
    Some(prev) =>
      for it in prev.items {
        existing_items.push(it)
      }
    None => ()
  }
  match j_prop(input_map, "item") {
    Some(item_val) =>
      match j_record(item_val) {
        Some(item_map) => {
          let incoming = normalize_page_item_from_json(item_map)
          let incoming_key = incoming.pageId
          let mut prior_opt : MbtSpacePageFeedItem? = None
          for entry in existing_items {
            if entry.pageId == incoming_key {
              prior_opt = Some(entry)
              break
            }
          }
          match (prior_opt, previous) {
            (Some(prior), Some(prev)) =>
              if same_page_content(prior, incoming) {
                return {
                  body: format_space_page_feed_body(prev),
                  fold: space_page_feed_block_fold(prev),
                  terminal: false,
                  unchanged: true,
                  fact: prev,
                }
              }
            _ => ()
          }
          let merged : Array[MbtSpacePageFeedItem] = [incoming]
          for entry in existing_items {
            if merged.length() >= space_feed_max_items {
              break
            }
            if entry.pageId != incoming_key {
              merged.push(entry)
            }
          }
          let prev_last = match previous {
            Some(p) => p.lastWokeAt
            None => None
          }
          let prev_pending = match previous {
            Some(p) => p.pendingWakeSince
            None => None
          }
          let is_problem = match incoming.resultKind {
            Some(rk) => rk == "problem"
            None => false
          }
          let wake = decide_space_feed_wake(
            prev_last,
            prev_pending,
            at,
            explicit_urgent || is_problem,
            cooldown_ms,
          )
          let fact : MbtSpacePageFeedFact = {
            version: 1,
            spaceId: space_id,
            scope: "open",
            updatedAt: at,
            lastWokeAt: wake.lastWokeAt,
            pendingWakeSince: wake.pendingWakeSince,
            latest: Some(clone_page_item(incoming)),
            items: FixedArray::from_array(merged),
          }
          return {
            body: format_space_page_feed_body(fact),
            fold: space_page_feed_block_fold(fact),
            terminal: wake.terminal,
            unchanged: false,
            fact,
          }
        }
        None => ()
      }
    None => ()
  }
  let seeded : Array[MbtSpacePageFeedItem] = []
  match j_prop(input_map, "initialItems") {
    Some(Array(arr)) =>
      for el in arr {
        match j_record(el) {
          Some(m) => seeded.push(normalize_page_item_from_json(m))
          None => ()
        }
      }
    _ => ()
  }
  let deduped : Array[MbtSpacePageFeedItem] = []
  let seen : Map[String, Bool] = Map([])
  for entry in existing_items {
    if deduped.length() >= space_feed_max_items {
      break
    }
    let key = entry.pageId
    if key.length() > 0 && !seen.contains(key) {
      seen[key] = true
      deduped.push(entry)
    }
  }
  for entry in seeded {
    if deduped.length() >= space_feed_max_items {
      break
    }
    let key = entry.pageId
    if key.length() > 0 && !seen.contains(key) {
      seen[key] = true
      deduped.push(entry)
    }
  }
  let unchanged = match previous {
    Some(prev) =>
      if prev.items.length() == deduped.length() {
        let mut all_same = true
        for i = 0; i < deduped.length(); i = i + 1 {
          if !same_page_content(prev.items[i], deduped[i]) {
            all_same = false
            break
          }
        }
        all_same
      } else {
        false
      }
    None => false
  }
  let terminal = deduped.length() > 0 && !unchanged
  let last_woke_at = if terminal {
    Some(at)
  } else {
    match previous {
      Some(p) => p.lastWokeAt
      None => None
    }
  }
  let pending_wake_since = if terminal {
    None
  } else {
    match previous {
      Some(p) => p.pendingWakeSince
      None => None
    }
  }
  let updated_at = match previous {
    Some(p) => p.updatedAt
    None => at
  }
  let latest = if deduped.length() > 0 {
    Some(clone_page_item(deduped[0]))
  } else {
    None
  }
  let fact : MbtSpacePageFeedFact = {
    version: 1,
    spaceId: space_id,
    scope: "open",
    updatedAt: updated_at,
    lastWokeAt: last_woke_at,
    pendingWakeSince: pending_wake_since,
    latest,
    items: FixedArray::from_array(deduped),
  }
  {
    body: format_space_page_feed_body(fact),
    fold: space_page_feed_block_fold(fact),
    terminal,
    unchanged,
    fact,
  }
}

///|
#export_name("flushSpaceFlowFeedPendingWakeJson")
pub fn flush_space_flow_feed_pending_wake_json(
  existingMetadataJson : String,
  at : String,
  hasCooldownMs : Bool,
  cooldownMs : Double,
) -> MbtSpaceFlowFlushResult {
  let previous = space_flow_feed_fact_of_json(existingMetadataJson)
  match previous {
    None =>
      {
        body: "",
        hasMetadata: false,
        fold: None,
        terminal: false,
        unchanged: true,
        fact: None,
      }
    Some(prev) => {
      let has_pending = match prev.pendingWakeSince {
        Some(p) => p.length() > 0
        None => false
      }
      if !has_pending {
        return {
          body: format_space_flow_feed_body(prev),
          hasMetadata: true,
          fold: Some(space_flow_feed_block_fold(prev)),
          terminal: false,
          unchanged: true,
          fact: Some(prev),
        }
      }
      let cooldown = if hasCooldownMs {
        cooldownMs
      } else {
        space_feed_default_cooldown_ms
      }
      if !wake_cooldown_elapsed(prev.lastWokeAt, at, cooldown) {
        return {
          body: format_space_flow_feed_body(prev),
          hasMetadata: true,
          fold: Some(space_flow_feed_block_fold(prev)),
          terminal: false,
          unchanged: true,
          fact: Some(prev),
        }
      }
      let flushed : MbtSpaceFlowFeedFact = {
        version: prev.version,
        spaceId: prev.spaceId,
        scope: prev.scope,
        updatedAt: prev.updatedAt,
        lastWokeAt: Some(at),
        pendingWakeSince: None,
        latest: match prev.latest {
          Some(l) => Some(clone_flow_item(l))
          None => None
        },
        items: prev.items,
      }
      {
        body: format_space_flow_feed_body(flushed),
        hasMetadata: true,
        fold: Some(space_flow_feed_block_fold(flushed)),
        terminal: flushed.items.length() > 0,
        unchanged: false,
        fact: Some(flushed),
      }
    }
  }
}

///|
#export_name("flushSpacePageFeedPendingWakeJson")
pub fn flush_space_page_feed_pending_wake_json(
  existingMetadataJson : String,
  at : String,
  hasCooldownMs : Bool,
  cooldownMs : Double,
) -> MbtSpacePageFlushResult {
  let previous = space_page_feed_fact_of_json(existingMetadataJson)
  match previous {
    None =>
      {
        body: "",
        hasMetadata: false,
        fold: None,
        terminal: false,
        unchanged: true,
        fact: None,
      }
    Some(prev) => {
      let has_pending = match prev.pendingWakeSince {
        Some(p) => p.length() > 0
        None => false
      }
      if !has_pending {
        return {
          body: format_space_page_feed_body(prev),
          hasMetadata: true,
          fold: Some(space_page_feed_block_fold(prev)),
          terminal: false,
          unchanged: true,
          fact: Some(prev),
        }
      }
      let cooldown = if hasCooldownMs {
        cooldownMs
      } else {
        space_feed_default_cooldown_ms
      }
      if !wake_cooldown_elapsed(prev.lastWokeAt, at, cooldown) {
        return {
          body: format_space_page_feed_body(prev),
          hasMetadata: true,
          fold: Some(space_page_feed_block_fold(prev)),
          terminal: false,
          unchanged: true,
          fact: Some(prev),
        }
      }
      let flushed : MbtSpacePageFeedFact = {
        version: prev.version,
        spaceId: prev.spaceId,
        scope: prev.scope,
        updatedAt: prev.updatedAt,
        lastWokeAt: Some(at),
        pendingWakeSince: None,
        latest: match prev.latest {
          Some(l) => Some(clone_page_item(l))
          None => None
        },
        items: prev.items,
      }
      {
        body: format_space_page_feed_body(flushed),
        hasMetadata: true,
        fold: Some(space_page_feed_block_fold(flushed)),
        terminal: flushed.items.length() > 0,
        unchanged: false,
        fact: Some(flushed),
      }
    }
  }
}
