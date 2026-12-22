///|
/// Effect-as-Data pure domain planners & reducers for `channel-messages.ts`:
/// - Content authority extraction & live routing structural checks
/// - Idlest live Instance tie-breaking selector (with ISO-8601 timestamp parsing)
/// - Edit/comment work audience, live targets, resting wake plan, and
///   document work orchestration planning
/// - Birthplace-modified summon multiset subtraction
/// - Broadcast frame assembly, Yjs sync context, external edit route context,
///   move update planning, app fact command IDs & append payloads
/// - Agent delivery response reducer (woken/workDelivered/interrupted/connected
///   + fallback wake & targeted delivery verification)
/// - Channel live delivery & push notification planning, space attention
///   subject parsing, attachment owner resolution, and Agent Run work block
///   reverse selector.

///|
/// Validates `receipt.contentRevision` as a non-negative safe integer.
#export_name("extractContentAuthorityJson")
pub fn extract_content_authority_json(receipt_json : String) -> String {
  let rec = match parse_json_obj(receipt_json) {
    Some(m) => m
    None => return "null"
  }
  match obj_get_num(rec, "contentRevision") {
    Some(rev) =>
      if is_nonneg_safe_int(rev) {
        let out : Map[String, Json] = Map([])
        out.set("protocolVersion", json_int(1))
        out.set("contentRevision", json_num(rev))
        stringify_json(json_obj(out))
      } else {
        "null"
      }
    None => "null"
  }
}

///|
fn parse_digits_int(s : String, start : Int, count : Int) -> Int? {
  if start < 0 || start + count > s.length() {
    return None
  }
  let mut val = 0
  for i = 0; i < count; i = i + 1 {
    let c = cu_at(s, start + i)
    if c < 0x30 || c > 0x39 {
      return None
    }
    val = val * 10 + (c - 0x30)
  }
  Some(val)
}

///|
fn days_from_civil(year : Int, month : Int, day : Int) -> Int64 {
  let y = (if month <= 2 { year - 1 } else { year }).to_int64()
  let era = if y >= 0L { y / 400L } else { (y - 399L) / 400L }
  let yoe = y - era * 400L
  let m = month.to_int64()
  let doy = (153L * (if m > 2L { m - 3L } else { m + 9L }) + 2L) / 5L +
    day.to_int64() -
    1L
  let doe = yoe * 365L + yoe / 4L - yoe / 100L + doy
  era * 146097L + doe - 719468L
}

///|
/// Parses an ISO-8601 timestamp string (`YYYY-MM-DD[T ]HH:MM:SS[.sss](Z|+HH:MM|-HH:MM)`)
/// into epoch milliseconds (Double). Returns `Double::infinity()` when invalid,
/// matching `editNotifyTimestampMs`.
fn parse_iso_timestamp_ms(raw : String) -> Double {
  let s = trim_js(raw)
  let len = s.length()
  if len < 10 {
    return 1.0 / 0.0
  }
  let year = match parse_digits_int(s, 0, 4) { Some(v) => v; None => return 1.0 / 0.0 }
  if cu_at(s, 4) != 0x2D {
    return 1.0 / 0.0
  }
  let month = match parse_digits_int(s, 5, 2) { Some(v) => v; None => return 1.0 / 0.0 }
  if cu_at(s, 7) != 0x2D {
    return 1.0 / 0.0
  }
  let day = match parse_digits_int(s, 8, 2) { Some(v) => v; None => return 1.0 / 0.0 }
  if month < 1 || month > 12 || day < 1 || day > 31 {
    return 1.0 / 0.0
  }
  let mut hour = 0
  let mut minute = 0
  let mut second = 0
  let mut ms = 0
  let mut tz_offset_ms = 0L
  let mut pos = 10
  if pos < len {
    let sep = cu_at(s, pos)
    if sep != 0x54 && sep != 0x74 && sep != 0x20 {
      return 1.0 / 0.0
    }
    pos = pos + 1
    hour = match parse_digits_int(s, pos, 2) { Some(v) => v; None => return 1.0 / 0.0 }
    pos = pos + 2
    if pos >= len || cu_at(s, pos) != 0x3A {
      return 1.0 / 0.0
    }
    pos = pos + 1
    minute = match parse_digits_int(s, pos, 2) { Some(v) => v; None => return 1.0 / 0.0 }
    pos = pos + 2
    if pos < len && cu_at(s, pos) == 0x3A {
      pos = pos + 1
      second = match parse_digits_int(s, pos, 2) { Some(v) => v; None => return 1.0 / 0.0 }
      pos = pos + 2
      if pos < len && cu_at(s, pos) == 0x2E {
        pos = pos + 1
        let mut frac = 0
        let mut digits = 0
        while pos < len {
          let c = cu_at(s, pos)
          if c >= 0x30 && c <= 0x39 {
            if digits < 3 {
              frac = frac * 10 + (c - 0x30)
            }
            digits = digits + 1
            pos = pos + 1
          } else {
            break
          }
        }
        if digits == 0 {
          return 1.0 / 0.0
        }
        if digits == 1 {
          ms = frac * 100
        } else if digits == 2 {
          ms = frac * 10
        } else {
          ms = frac
        }
      }
    }
    if pos < len {
      let tz = cu_at(s, pos)
      if tz == 0x5A || tz == 0x7A {
        pos = pos + 1
      } else if tz == 0x2B || tz == 0x2D {
        let sign = if tz == 0x2B { 1L } else { -1L }
        pos = pos + 1
        let tzh = match parse_digits_int(s, pos, 2) { Some(v) => v; None => return 1.0 / 0.0 }
        pos = pos + 2
        let mut tzm = 0
        if pos < len {
          if cu_at(s, pos) == 0x3A {
            pos = pos + 1
          }
          tzm = match parse_digits_int(s, pos, 2) { Some(v) => v; None => return 1.0 / 0.0 }
          pos = pos + 2
        }
        tz_offset_ms = sign * ((tzh.to_int64() * 60L + tzm.to_int64()) * 60000L)
      } else {
        return 1.0 / 0.0
      }
    }
    if pos != len {
      return 1.0 / 0.0
    }
  }
  if hour > 24 || minute > 59 || second > 59 {
    return 1.0 / 0.0
  }
  let days = days_from_civil(year, month, day)
  let total_ms = days * 86400000L +
    hour.to_int64() * 3600000L +
    minute.to_int64() * 60000L +
    second.to_int64() * 1000L +
    ms.to_int64() -
    tz_offset_ms
  total_ms.to_double()
}

///|
fn compare_instance_ordinal_str(a : String, b : String) -> Int {
  match (parse_finite_double(a), parse_finite_double(b)) {
    (Some(na), Some(nb)) =>
      if na < nb {
        -1
      } else if na > nb {
        1
      } else {
        a.compare(b)
      }
    _ => a.compare(b)
  }
}

///|
fn compare_idlest_candidates(a : Map[String, Json], b : Map[String, Json]) -> Int {
  let st_a = match obj_get_str(a, "status") { Some(s) => s; None => "" }
  let st_b = match obj_get_str(b, "status") { Some(s) => s; None => "" }
  let tier_a = if st_a == "idle" || st_a == "online" { 0 } else { 1 }
  let tier_b = if st_b == "idle" || st_b == "online" { 0 } else { 1 }
  if tier_a != tier_b {
    return tier_a - tier_b
  }
  let seen_a = match obj_get_str(a, "lastSeenAt") {
    Some(s) => if s.length() > 0 { parse_iso_timestamp_ms(s) } else { 1.0 / 0.0 }
    None => 1.0 / 0.0
  }
  let seen_b = match obj_get_str(b, "lastSeenAt") {
    Some(s) => if s.length() > 0 { parse_iso_timestamp_ms(s) } else { 1.0 / 0.0 }
    None => 1.0 / 0.0
  }
  if seen_a != seen_b {
    return if seen_a < seen_b { -1 } else { 1 }
  }
  let conn_a = match obj_get_str(a, "connectedAt") {
    Some(s) => if s.length() > 0 { parse_iso_timestamp_ms(s) } else { 1.0 / 0.0 }
    None => 1.0 / 0.0
  }
  let conn_b = match obj_get_str(b, "connectedAt") {
    Some(s) => if s.length() > 0 { parse_iso_timestamp_ms(s) } else { 1.0 / 0.0 }
    None => 1.0 / 0.0
  }
  if conn_a != conn_b {
    return if conn_a < conn_b { -1 } else { 1 }
  }
  let ord_a = match obj_get_str(a, "channelInstanceId") { Some(s) => s; None => "" }
  let ord_b = match obj_get_str(b, "channelInstanceId") { Some(s) => s; None => "" }
  let ord_diff = compare_instance_ordinal_str(ord_a, ord_b)
  if ord_diff != 0 {
    return ord_diff
  }
  let id_a = match obj_get_str(a, "id") { Some(s) => s; None => "" }
  let id_b = match obj_get_str(b, "id") { Some(s) => s; None => "" }
  id_a.compare(id_b)
}

///|
/// Picks the index of the single idlest live Instance from a JSON array of
/// `{ id, status, channelInstanceId?, lastSeenAt?, connectedAt? }` records, or
/// `-1` when empty.
#export_name("selectIdlestLiveInstanceIndex")
pub fn select_idlest_live_instance_index(candidates_json : String) -> Int {
  let arr = match parse_json_arr(candidates_json) {
    Some(a) => a
    None => return -1
  }
  if arr.length() == 0 {
    return -1
  }
  let mut best_idx = -1
  let mut best_obj : Map[String, Json]? = None
  for i = 0; i < arr.length(); i = i + 1 {
    match arr[i] {
      Object(cur) =>
        match best_obj {
          None => {
            best_idx = i
            best_obj = Some(cur)
          }
          Some(b) =>
            if compare_idlest_candidates(cur, b) < 0 {
              best_idx = i
              best_obj = Some(cur)
            }
        }
      _ => ()
    }
  }
  best_idx
}

///|
/// Computes `editWorkAudience`, `liveEditTargets`, `selectRestingWakePlanFromScope`,
/// and the `live` payload for `planDocumentWork` in one pure Effect-as-Data step.
#export_name("planDocumentWorkJson")
pub fn plan_document_work_json(
  has_scope : Bool,
  scope_has_broadcast : Bool,
  live_audience_mode : String,
  resting_audience_mode : String,
  exclude_instance_id : String?,
  instances_json : String,
  matched_instance_ids : FixedArray[String],
) -> String {
  let instances = match parse_json_arr(instances_json) {
    Some(a) => a
    None => []
  }
  // 1. Audience
  let mut audience_mode = "none"
  let target_ids : Array[String] = []
  let target_set : Map[String, Bool] = Map([])
  if has_scope && live_audience_mode != "none" {
    if live_audience_mode == "all_eligible" {
      audience_mode = "all"
    } else {
      for i = 0; i < matched_instance_ids.length(); i = i + 1 {
        let id = matched_instance_ids[i]
        if !target_set.contains(id) {
          target_set.set(id, true)
          target_ids.push(id)
        }
      }
      if target_ids.length() > 0 {
        audience_mode = "targets"
      }
    }
  }
  // 2. Live edit targets
  let live_ids : Array[String] = []
  let live_seen : Map[String, Bool] = Map([])
  if audience_mode != "none" {
    let excl = match exclude_instance_id {
      Some(e) => e
      None => ""
    }
    for i = 0; i < instances.length(); i = i + 1 {
      let rec = match instances[i] {
        Object(m) => m
        _ => continue
      }
      let id = match obj_get_str(rec, "id") { Some(s) => s; None => continue }
      if excl.length() > 0 && id == excl {
        continue
      }
      let status = match obj_get_str(rec, "status") { Some(s) => s; None => "" }
      if status == "offline" {
        continue
      }
      match obj_get_trimmed_str(rec, "offlineReason") {
        Some(_) => continue
        None => ()
      }
      if audience_mode == "targets" && !target_set.contains(id) {
        continue
      }
      if !live_seen.contains(id) {
        live_seen.set(id, true)
        live_ids.push(id)
      }
    }
  }
  // 3. Resting wake plan
  let mut resting_mode = "none"
  let resting_ids : Array[String] = []
  if audience_mode != "none" && resting_audience_mode != "none" {
    let has_targets = audience_mode == "targets"
    if scope_has_broadcast || !has_targets {
      resting_mode = "all"
    } else {
      for i = 0; i < instances.length(); i = i + 1 {
        let rec = match instances[i] {
          Object(m) => m
          _ => continue
        }
        let id = match obj_get_str(rec, "id") { Some(s) => s; None => continue }
        let status = match obj_get_str(rec, "status") { Some(s) => s; None => "" }
        let rest = match obj_get_str(rec, "rest") { Some(s) => s; None => "" }
        if status == "offline" &&
          (rest == "sleeping" || rest == "interrupted") &&
          target_set.contains(id) {
          resting_ids.push(id)
        }
      }
      if resting_ids.length() > 0 {
        resting_mode = "targets"
      }
    }
  }
  let aud_obj : Map[String, Json] = Map([])
  aud_obj.set("mode", json_str(audience_mode))
  if audience_mode == "targets" {
    aud_obj.set("instanceIds", json_str_array(target_ids))
  }
  let rest_obj : Map[String, Json] = Map([])
  rest_obj.set("mode", json_str(resting_mode))
  if resting_mode == "targets" {
    rest_obj.set("instanceIds", json_str_array(resting_ids))
  }
  let live_obj : Map[String, Json] = Map([])
  live_obj.set("wakeAllLiveAgents", json_bool(audience_mode == "all"))
  if !scope_has_broadcast {
    live_obj.set(
      "attentionTargetInstanceIds",
      json_str_array(if audience_mode == "targets" { live_ids } else { [] }),
    )
  }
  let out : Map[String, Json] = Map([])
  out.set("audience", json_obj(aud_obj))
  out.set("resting", json_obj(rest_obj))
  out.set("liveIds", json_str_array(live_ids))
  out.set("live", json_obj(live_obj))
  stringify_json(json_obj(out))
}

///|
/// Direct resting wake plan selector for exported `selectRestingWakePlanFromScope`.
#export_name("selectRestingWakePlanJson")
pub fn select_resting_wake_plan_json(
  instances_json : String,
  has_broadcast : Bool,
  has_exact : Bool,
  has_new_instance_summon : Bool,
  matched_ids : FixedArray[String],
) -> String {
  if has_broadcast || (!has_exact && !has_new_instance_summon) {
    return "{\"mode\":\"all\"}"
  }
  let matched_set : Map[String, Bool] = Map([])
  for i = 0; i < matched_ids.length(); i = i + 1 {
    matched_set.set(matched_ids[i], true)
  }
  let instances = match parse_json_arr(instances_json) {
    Some(a) => a
    None => []
  }
  let ids : Array[String] = []
  for i = 0; i < instances.length(); i = i + 1 {
    let rec = match instances[i] {
      Object(m) => m
      _ => continue
    }
    let id = match obj_get_str(rec, "id") { Some(s) => s; None => continue }
    let status = match obj_get_str(rec, "status") { Some(s) => s; None => "" }
    let rest = match obj_get_str(rec, "rest") { Some(s) => s; None => "" }
    if status == "offline" &&
      (rest == "sleeping" || rest == "interrupted") &&
      matched_set.contains(id) {
      ids.push(id)
    }
  }
  if ids.length() == 0 {
    return "{\"mode\":\"none\"}"
  }
  let out : Map[String, Json] = Map([])
  out.set("mode", json_str("targets"))
  out.set("instanceIds", json_str_array(ids))
  stringify_json(json_obj(out))
}

///|
/// Multiset subtraction removing birthplace-modified summons from newly added
/// summon texts (case-insensitive trimmed matching).
#export_name("filterLaunchableEditSummons")
pub fn filter_launchable_edit_summons(
  new_summons : FixedArray[String],
  modified_summons : FixedArray[String],
) -> FixedArray[String] {
  if modified_summons.length() == 0 {
    return new_summons
  }
  let counts : Map[String, Int] = Map([])
  for i = 0; i < modified_summons.length(); i = i + 1 {
    let key = ascii_lower(trim_js(modified_summons[i]))
    if key.length() > 0 {
      let cur = match counts.get(key) { Some(n) => n; None => 0 }
      counts.set(key, cur + 1)
    }
  }
  let remaining : Array[String] = []
  for i = 0; i < new_summons.length(); i = i + 1 {
    let raw = new_summons[i]
    let key = ascii_lower(trim_js(raw))
    let skip = match counts.get(key) { Some(n) => n; None => 0 }
    if skip > 0 {
      counts.set(key, skip - 1)
    } else {
      remaining.push(raw)
    }
  }
  str_array_to_fixed(remaining)
}

///|
/// Extracts `{ authorLabel, authorId? }` for external live block edits.
#export_name("extractExternalEditRouteContextJson")
pub fn extract_external_edit_route_context_json(input_json : String) -> String {
  let inp = match parse_json_obj(input_json) {
    Some(m) => m
    None => return "{\"authorLabel\":\"external\"}"
  }
  let snap = obj_get_obj(inp, "actorSnapshot")
  let author_label = match snap {
    Some(s) =>
      match obj_get_trimmed_str(s, "label") {
        Some(v) => v
        None =>
          match obj_get_trimmed_str(s, "agentName") {
            Some(v) => v
            None => "external"
          }
      }
    None => "external"
  }
  let author_id : String? = match obj_get_obj(inp, "principal") {
    Some(p) =>
      if obj_get_str(p, "kind") == Some("user") {
        match obj_get_str(p, "id") {
          Some(id) => if id.length() > 0 { Some(id) } else { None }
          None => None
        }
      } else {
        None
      }
    None => None
  }
  let out : Map[String, Json] = Map([])
  out.set("authorLabel", json_str(author_label))
  match author_id {
    Some(id) => out.set("authorId", json_str(id))
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
/// Extracts Yjs sync payload parameters from an edited message record, or `"null"`
/// if required fields (`messageId`, `entityVersion`, `body`) are missing.
#export_name("extractYjsEditSyncContextJson")
pub fn extract_yjs_edit_sync_context_json(
  edited_json : String,
  actor_user_id : String?,
) -> String {
  let edited = match parse_json_obj(edited_json) {
    Some(m) => m
    None => return "null"
  }
  let block_id = match obj_get_str(edited, "messageId") {
    Some(s) => s
    None => return "null"
  }
  let entity_ver = match obj_get_num(edited, "entityVersion") {
    Some(n) => n
    None => return "null"
  }
  let body = match obj_get_str(edited, "body") {
    Some(s) => s
    None => return "null"
  }
  let edited_by = obj_get_obj(edited, "editedBy")
  let from_obj = obj_get_obj(edited, "from")
  let author_label = match edited_by {
    Some(eb) =>
      match obj_get_str(eb, "label") {
        Some(l) => if l.length() > 0 { l } else { fallback_yjs_label(from_obj) }
        None => fallback_yjs_label(from_obj)
      }
    None => fallback_yjs_label(from_obj)
  }
  let author_id : String? = match actor_user_id {
    Some(u) => if u.length() > 0 { Some(u) } else { fallback_yjs_author_id(edited_by, from_obj) }
    None => fallback_yjs_author_id(edited_by, from_obj)
  }
  let out : Map[String, Json] = Map([])
  out.set("blockId", json_str(block_id))
  out.set("entityVersion", json_num(entity_ver))
  out.set("body", json_str(body))
  out.set("authorLabel", json_str(author_label))
  match author_id {
    Some(id) => out.set("authorId", json_str(id))
    None => ()
  }
  match obj_get_arr(edited, "attachments") {
    Some(atts) => out.set("hasAttachments", json_bool(atts.length() > 0))
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
fn fallback_yjs_label(from_obj : Map[String, Json]?) -> String {
  match from_obj {
    Some(f) =>
      match obj_get_str(f, "label") {
        Some(l) =>
          if l.length() > 0 {
            l
          } else {
            match obj_get_str(f, "agentName") {
              Some(a) => if a.length() > 0 { a } else { "external" }
              None => "external"
            }
          }
        None =>
          match obj_get_str(f, "agentName") {
            Some(a) => if a.length() > 0 { a } else { "external" }
            None => "external"
          }
      }
    None => "external"
  }
}

///|
fn fallback_yjs_author_id(
  edited_by : Map[String, Json]?,
  from_obj : Map[String, Json]?,
) -> String? {
  match edited_by {
    Some(eb) =>
      match obj_get_str(eb, "userId") {
        Some(u) => if u.length() > 0 { return Some(u) }
        None => ()
      }
    None => ()
  }
  match from_obj {
    Some(f) =>
      match obj_get_str(f, "userId") {
        Some(u) => if u.length() > 0 { return Some(u) }
        None => ()
      }
    None => ()
  }
  None
}

///|
/// Builds stripped broadcast update frame payloads for
/// `broadcastMessageUpdateFrames`.
#export_name("planBroadcastUpdateFramesJson")
pub fn plan_broadcast_update_frames_json(
  messages_json : String,
  wake_all : Bool,
  wake_subscriber_ids : FixedArray[String],
  has_attention_targets : Bool,
  attention_target_ids : FixedArray[String],
  content_authority_json : String,
) -> String {
  let msgs = match parse_json_arr(messages_json) {
    Some(a) => a
    None => return "[]"
  }
  let ca = parse_json_obj(content_authority_json)
  let wake_sub_arr : Array[Json] = []
  for i = 0; i < wake_subscriber_ids.length(); i = i + 1 {
    wake_sub_arr.push(json_str(wake_subscriber_ids[i]))
  }
  let attn_arr : Array[Json] = []
  for i = 0; i < attention_target_ids.length(); i = i + 1 {
    attn_arr.push(json_str(attention_target_ids[i]))
  }
  let out : Array[Json] = []
  let last_idx = msgs.length() - 1
  for i = 0; i < msgs.length(); i = i + 1 {
    let raw = match msgs[i] {
      Object(m) => copy_obj_map(m)
      _ => continue
    }
    raw.remove("attachments")
    raw.remove("reactions")
    raw.remove("annotations")
    raw.remove("thread")
    raw.set("deliveryKind", json_str("update"))
    if i == last_idx {
      match ca {
        Some(c) => raw.set("contentAuthority", json_obj(c))
        None => ()
      }
    }
    if wake_all {
      raw.set("wakeAllLiveAgents", json_bool(true))
    } else if wake_sub_arr.length() > 0 {
      raw.set("wakeSubscriberInstanceIds", json_arr(wake_sub_arr))
    }
    if has_attention_targets {
      raw.set("attentionTargetInstanceIds", json_arr(attn_arr))
    }
    out.push(json_obj(raw))
  }
  stringify_json(json_arr(out))
}

///|
/// Computes retry-attempt command ID for `upsertChannelAppFact` (max 200 chars).
#export_name("githubFactAttemptCommandId")
pub fn github_fact_attempt_command_id(command_id : String, attempt : Int) -> String {
  let base = slice_str(command_id, 0, 200)
  if attempt == 0 {
    return base
  }
  let suffix = ":r" + attempt.to_string()
  let keep = 200 - suffix.length()
  slice_str(base, 0, if keep > 0 { keep } else { 0 }) + suffix
}

///|
/// Computes work audience and cleaned subscriber IDs for `upsertChannelAppFact`.
#export_name("planAppFactWorkAudienceJson")
pub fn plan_app_fact_work_audience_json(
  terminal : Bool,
  subscribers : FixedArray[String],
) -> String {
  let clean : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < subscribers.length(); i = i + 1 {
    let t = trim_js(subscribers[i])
    if t.length() > 0 && !seen.contains(t) {
      seen.set(t, true)
      clean.push(t)
    }
  }
  if !terminal {
    return "{\"mode\":\"none\"}"
  }
  if clean.length() > 0 {
    let out : Map[String, Json] = Map([])
    out.set("mode", json_str("targets"))
    out.set("instanceIds", json_str_array(clean))
    return stringify_json(json_obj(out))
  }
  "{\"mode\":\"all\"}"
}

///|
/// Builds append command fields (`appMetadata`, `placementFields`, `residual`)
/// for `upsertChannelAppFact`.
#export_name("planAppFactAppendFieldsJson")
pub fn plan_app_fact_append_fields_json(
  outcome_metadata_json : String,
  include_activity_provenance : Bool,
  under_message_id : String?,
  after_message_id : String?,
) -> String {
  let meta : Map[String, Json] = Map([])
  if include_activity_provenance {
    meta.set("xmatrixProvenance", json_str(CHANNEL_ACTIVITY_PROVENANCE))
  }
  match parse_json_obj(outcome_metadata_json) {
    Some(om) => om.each(fn(k, v) { meta.set(k, v) })
    None => ()
  }
  let placement : Map[String, Json] = Map([])
  match under_message_id {
    Some(u) => {
      let t = trim_js(u)
      if t.length() > 0 { placement.set("underMessageId", json_str(t)) }
    }
    None => ()
  }
  let mut trimmed_after : String? = None
  match after_message_id {
    Some(a) => {
      let t = trim_js(a)
      if t.length() > 0 {
        placement.set("afterMessageId", json_str(t))
        trimmed_after = Some(t)
      }
    }
    None => ()
  }
  let residual : Map[String, Json] = Map([])
  residual.set("appMetadata", json_obj(meta))
  match trimmed_after {
    Some(a) => residual.set("afterMessageId", json_str(a))
    None => ()
  }
  let out : Map[String, Json] = Map([])
  out.set("appMetadata", json_obj(meta))
  out.set("placementFields", json_obj(placement))
  out.set("hasPlacement", json_bool(placement.length() > 0))
  out.set("residual", json_obj(residual))
  stringify_json(json_obj(out))
}

///|
/// Structural validator matching `isCommittedWorkTarget`.
#export_name("isCommittedWorkTargetJson")
pub fn is_committed_work_target_json(value_json : String) -> Bool {
  let rec = match parse_json_obj(value_json) {
    Some(m) => m
    None => return false
  }
  let mode = match obj_get_str(rec, "mode") {
    Some(s) => s
    None => return false
  }
  if mode == "none" || mode == "all_live" {
    return match rec.get("targetInstanceId") {
      Some(Null) => true
      _ => false
    }
  }
  if mode == "live" || mode == "resting" {
    return match obj_get_str(rec, "targetInstanceId") {
      Some(id) => id.length() > 0
      None => false
    }
  }
  false
}

///|
/// Structural validator matching `isLiveRouting`.
#export_name("isLiveRoutingJson")
pub fn is_live_routing_json(value_json : String) -> Bool {
  let rec = match parse_json_obj(value_json) {
    Some(m) => m
    None => return false
  }
  obj_get_arr(rec, "recipientUserIds") is Some(_) &&
  obj_get_arr(rec, "recipientNotifications") is Some(_) &&
  obj_get_arr(rec, "instanceOwnerUserIds") is Some(_)
}

///|
/// Pure Effect-as-Data planner for `deliverChannelMessage`:
/// computes audience, stamped/sanitized `deliveredPayload`, `isUpdate`,
/// `collectWoken`, `allowFallbackWake`, `humanSenderId`, `channelId`,
/// `needsOpenQuestions`, and `attachOnResponse`.
#export_name("planDeliverChannelMessageJson")
pub fn plan_deliver_channel_message_json(
  payload_json : String,
  routing_json : String,
  sanitized_metadata_json : String,
  metadata_unchanged : Bool,
  non_document_runtime_wake : Bool,
  fallback_wake_on_zero_work : Bool,
  work_target_metadata_val : String?,
) -> String {
  let payload = match parse_json_obj(payload_json) {
    Some(m) => m
    None => Map([])
  }
  let routing = match parse_json_obj(routing_json) {
    Some(m) => m
    None => Map([])
  }
  let sanitized_meta = parse_json_obj(sanitized_metadata_json)
  let recipient_user_ids = match obj_get_arr(routing, "recipientUserIds") {
    Some(a) => a
    None => []
  }
  let instance_owner_user_ids = match obj_get_arr(routing, "instanceOwnerUserIds") {
    Some(a) => a
    None => []
  }
  let has_work_target = work_target_metadata_val is Some(_)
  let delivered_payload = if !has_work_target && metadata_unchanged {
    payload
  } else {
    let next = copy_obj_map(payload)
    let stamped : Map[String, Json]? = match work_target_metadata_val {
      Some(wt) => {
        let m = match sanitized_meta {
          Some(sm) => copy_obj_map(sm)
          None => Map([])
        }
        m.set(WORK_TARGET_INSTANCE_KEY, json_str(wt))
        Some(m)
      }
      None => sanitized_meta
    }
    match stamped {
      Some(m) =>
        if m.length() > 0 {
          next.set("metadata", json_obj(m))
        } else {
          next.remove("metadata")
        }
      None => next.remove("metadata")
    }
    next
  }
  let is_update = obj_get_str(payload, "deliveryKind") == Some("update")
  let wake_sub_len = match obj_get_arr(payload, "wakeSubscriberInstanceIds") {
    Some(a) => a.length()
    None => 0
  }
  let collect_woken = obj_get_bool_or(payload, "wakeAllLiveAgents", false) ||
    wake_sub_len > 0
  let wt_mode = match obj_get_obj(routing, "workTarget") {
    Some(wt) => match obj_get_str(wt, "mode") { Some(m) => m; None => "" }
    None => ""
  }
  let allow_fallback_wake = if is_update {
    fallback_wake_on_zero_work
  } else {
    wt_mode == "live"
  }
  let payload_from = obj_get_obj(payload, "from")
  let human_sender_id = match payload_from {
    Some(pf) =>
      if obj_get_str(pf, "kind") == Some("user") {
        match obj_get_trimmed_str(pf, "userId") {
          Some(u) => u
          None =>
            match obj_get_trimmed_str(pf, "id") {
              Some(i) => i
              None => ""
            }
        }
      } else {
        ""
      }
    None => ""
  }
  let channel_id_str = match obj_get_trimmed_str(payload, "channelId") {
    Some(c) => c
    None => ""
  }
  let needs_open_questions = (!is_update || collect_woken || allow_fallback_wake) &&
    instance_owner_user_ids.length() > 0 &&
    human_sender_id.length() > 0 &&
    channel_id_str.length() > 0 &&
    !obj_is_truthy(payload, "recalledAt") &&
    !obj_is_truthy(payload, "deletedAt")
  let attach_on_response = !(is_update && !collect_woken && !allow_fallback_wake)
  let out : Map[String, Json] = Map([])
  out.set(
    "humans",
    json_arr(if non_document_runtime_wake { [] } else { recipient_user_ids }),
  )
  out.set("instanceOwners", json_arr(instance_owner_user_ids))
  out.set("deliveredPayload", json_obj(delivered_payload))
  out.set("isUpdate", json_bool(is_update))
  out.set("collectWoken", json_bool(collect_woken))
  out.set("allowFallbackWake", json_bool(allow_fallback_wake))
  out.set("humanSenderId", json_str(human_sender_id))
  out.set("channelId", json_str(channel_id_str))
  out.set("needsOpenQuestions", json_bool(needs_open_questions))
  out.set("attachOnResponse", json_bool(attach_on_response))
  stringify_json(json_obj(out))
}

///|
/// Pure Effect-as-Data reducer for all agent cell delivery responses:
/// aggregates `wokenInstanceIds`, `workDeliveredInstanceIds`,
/// `interruptedInstances`, `connectedInstances`, receipt verification stats,
/// and chooses the idlest fallback candidate when zero work was delivered!
#export_name("reduceDeliveryAgentResponsesJson")
pub fn reduce_delivery_agent_responses_json(
  responses_json : String,
  collect_woken : Bool,
  collect_interrupted : Bool,
  collect_connected : Bool,
  is_update : Bool,
  allow_fallback_wake : Bool,
  target_instance_id : String?,
) -> String {
  let responses = match parse_json_arr(responses_json) {
    Some(a) => a
    None => []
  }
  let woken_list : Array[String] = []
  let woken_set : Map[String, Bool] = Map([])
  let work_delivered_set : Map[String, Bool] = Map([])
  let interrupted_list : Array[Json] = []
  let interrupted_set : Map[String, Bool] = Map([])
  let connected_list : Array[Map[String, Json]] = []
  let connected_set : Map[String, Bool] = Map([])
  let mut valid_agent_receipts = 0
  let mut receipt_errors = 0
  let mut all_confirmed_empty = true
  for i = 0; i < responses.length(); i = i + 1 {
    let resp = match responses[i] {
      Object(m) => m
      _ => continue
    }
    let owner_user_id = match obj_get_str(resp, "ownerUserId") {
      Some(s) => s
      None => ""
    }
    if !obj_get_bool_or(resp, "ok", true) {
      receipt_errors = receipt_errors + 1
      continue
    }
    let agent = match obj_get_obj(resp, "body") {
      Some(b) => obj_get_obj(b, "agent")
      None => None
    }
    let ag = match agent {
      Some(m) => m
      None => {
        receipt_errors = receipt_errors + 1
        continue
      }
    }
    match (obj_get_num(ag, "matched"), obj_get_num(ag, "delivered")) {
      (Some(matched), Some(delivered)) => {
        valid_agent_receipts = valid_agent_receipts + 1
        if matched != 0.0 || delivered != 0.0 {
          all_confirmed_empty = false
        }
      }
      _ => receipt_errors = receipt_errors + 1
    }
    if collect_woken {
      match obj_get_arr(ag, "wokenInstanceIds") {
        Some(arr) =>
          for j = 0; j < arr.length(); j = j + 1 {
            match arr[j] {
              String(s) => {
                let t = trim_js(s)
                if t.length() > 0 && !woken_set.contains(t) {
                  woken_set.set(t, true)
                  woken_list.push(t)
                }
              }
              _ => ()
            }
          }
        None => ()
      }
    }
    match obj_get_arr(ag, "workDeliveredInstanceIds") {
      Some(arr) =>
        for j = 0; j < arr.length(); j = j + 1 {
          match arr[j] {
            String(s) => {
              let t = trim_js(s)
              if t.length() > 0 {
                work_delivered_set.set(t, true)
              }
            }
            _ => ()
          }
        }
      None => ()
    }
    if collect_connected {
      match obj_get_arr(ag, "connectedInstances") {
        Some(arr) =>
          for j = 0; j < arr.length(); j = j + 1 {
            let rec = match arr[j] {
              Object(m) => m
              _ => continue
            }
            let iid = match obj_get_trimmed_str(rec, "instanceId") {
              Some(s) => s
              None => continue
            }
            let st = match obj_get_trimmed_str(rec, "status") {
              Some(s) => s
              None => continue
            }
            if st == "offline" || connected_set.contains(iid) {
              continue
            }
            connected_set.set(iid, true)
            let cand : Map[String, Json] = Map([])
            cand.set("id", json_str(iid))
            cand.set("ownerUserId", json_str(owner_user_id))
            cand.set("status", json_str(st))
            match obj_get_trimmed_str(rec, "channelInstanceId") {
              Some(v) => cand.set("channelInstanceId", json_str(v))
              None => ()
            }
            match obj_get_trimmed_str(rec, "lastSeenAt") {
              Some(v) => cand.set("lastSeenAt", json_str(v))
              None => ()
            }
            match obj_get_trimmed_str(rec, "connectedAt") {
              Some(v) => cand.set("connectedAt", json_str(v))
              None => ()
            }
            connected_list.push(cand)
          }
        None => ()
      }
    }
    if collect_interrupted {
      match obj_get_arr(ag, "interruptedInstances") {
        Some(arr) =>
          for j = 0; j < arr.length(); j = j + 1 {
            let rec = match arr[j] {
              Object(m) => m
              _ => continue
            }
            let iid = match obj_get_trimmed_str(rec, "instanceId") {
              Some(s) => s
              None => continue
            }
            let aname = match obj_get_trimmed_str(rec, "agentName") {
              Some(s) => s
              None => continue
            }
            if interrupted_set.contains(iid) {
              continue
            }
            interrupted_set.set(iid, true)
            let entry : Map[String, Json] = Map([])
            entry.set("instanceId", json_str(iid))
            entry.set("agentName", json_str(aname))
            match obj_get_trimmed_str(rec, "channelInstanceId") {
              Some(ord) => entry.set("channelInstanceId", json_str(ord))
              None => ()
            }
            interrupted_list.push(json_obj(entry))
          }
        None => ()
      }
    }
  }
  let zero_work = if is_update {
    woken_list.length() == 0
  } else {
    work_delivered_set.length() == 0
  }
  let mut fallback_cand : Map[String, Json]? = None
  if allow_fallback_wake && zero_work && connected_list.length() > 0 {
    let mut best = connected_list[0]
    for i = 1; i < connected_list.length(); i = i + 1 {
      if compare_idlest_candidates(connected_list[i], best) < 0 {
        best = connected_list[i]
      }
    }
    fallback_cand = Some(best)
  }
  let targeted_delivered = match target_instance_id {
    Some(tid) => woken_set.contains(tid)
    None => false
  }
  let receipt_verified = targeted_delivered ||
    (valid_agent_receipts > 0 && receipt_errors == 0 && all_confirmed_empty)
  let out : Map[String, Json] = Map([])
  out.set("wokenInstanceIds", json_str_array(woken_list))
  out.set("interruptedInstances", json_arr(interrupted_list))
  out.set("zeroWorkDelivered", json_bool(zero_work))
  out.set("targetedDelivered", json_bool(targeted_delivered))
  out.set("receiptVerified", json_bool(receipt_verified))
  match fallback_cand {
    Some(fc) => out.set("fallbackCandidate", json_obj(fc))
    None => ()
  }
  stringify_json(json_obj(out))
}

///|
/// Parses a space attention `subjectId` (`user:<id>` or `agent:<id>`).
#export_name("parseSpaceAttentionSubjectJson")
pub fn parse_space_attention_subject_json(subject_id : String) -> String {
  if starts_with_str(subject_id, "user:") && subject_id.length() > 5 {
    let out : Map[String, Json] = Map([])
    out.set("kind", json_str("user"))
    out.set("id", json_str(slice_str(subject_id, 5, subject_id.length())))
    return stringify_json(json_obj(out))
  }
  if starts_with_str(subject_id, "agent:") && subject_id.length() > 6 {
    let out : Map[String, Json] = Map([])
    out.set("kind", json_str("agent"))
    out.set("id", json_str(slice_str(subject_id, 6, subject_id.length())))
    return stringify_json(json_obj(out))
  }
  "null"
}

///|
/// Resolves `actorUserId` for `sealAttachments` from `actorUserId`,
/// `authorityRootUserId`, or `senderSnapshot.userId`.
#export_name("resolveAttachmentOwnerUserIdJson")
pub fn resolve_attachment_owner_user_id_json(
  command_json : String,
) -> MbtAuthorityDecision {
  let cmd = match parse_json_obj(command_json) {
    Some(m) => m
    None =>
      return err_decision(
        "invalid_command",
        400,
        "Attachment owner is unavailable",
      )
  }
  let actor_user_id = match obj_get_str(cmd, "actorUserId") {
    Some(s) => s
    None =>
      match obj_get_str(cmd, "authorityRootUserId") {
        Some(s) => s
        None =>
          match obj_get_obj(cmd, "senderSnapshot") {
            Some(snap) =>
              match obj_get_str(snap, "userId") {
                Some(s) => s
                None => ""
              }
            None => ""
          }
      }
  }
  if actor_user_id.length() == 0 {
    return err_decision(
      "invalid_command",
      400,
      "Attachment owner is unavailable",
    )
  }
  ok_decision(stringify_json(json_str(actor_user_id)))
}

///|
/// Pure reverse selector matching `selectAgentRunWorkBlockId`:
/// picks the newest non-recalled prose work block authored by `instance_id`,
/// skipping channel activities/quiet records, connector result visibility,
/// system_fact/activity metadata, blank bodies, and standalone connector calls.
#export_name("selectAgentRunWorkBlockId")
pub fn select_agent_run_work_block_id(
  messages_json : String,
  instance_id : String,
  is_standalone_connector : FixedArray[Bool],
) -> String? {
  let target = trim_js(instance_id)
  if target.length() == 0 {
    return None
  }
  let msgs = match parse_json_arr(messages_json) {
    Some(a) => a
    None => return None
  }
  let mut i = msgs.length() - 1
  while i >= 0 {
    let msg = match msgs[i] {
      Object(m) => m
      _ => {
        i = i - 1
        continue
      }
    }
    let message_id = match obj_get_trimmed_str(msg, "messageId") {
      Some(id) => id
      None => {
        i = i - 1
        continue
      }
    }
    if obj_is_truthy(msg, "recalledAt") {
      i = i - 1
      continue
    }
    let mk = match obj_get_str(msg, "messageKind") { Some(s) => s; None => "" }
    if mk == CHANNEL_ACTIVITY_MESSAGE_KIND || mk == CHANNEL_QUIET_MESSAGE_KIND {
      i = i - 1
      continue
    }
    let from_inst = match obj_get_obj(msg, "from") {
      Some(f) => obj_get_trimmed_str(f, "instanceId")
      None => None
    }
    let snap_inst = match obj_get_obj(msg, "senderSnapshot") {
      Some(s) => obj_get_trimmed_str(s, "instanceId")
      None => None
    }
    let direct_inst = obj_get_trimmed_str(msg, "senderInstanceId")
    let msg_inst = match from_inst {
      Some(v) => v
      None =>
        match snap_inst {
          Some(v) => v
          None =>
            match direct_inst {
              Some(v) => v
              None => ""
            }
        }
    }
    if msg_inst != target {
      i = i - 1
      continue
    }
    let app_meta = match obj_get_obj(msg, "messageResidual") {
      Some(res) => obj_get_obj(res, "appMetadata")
      None => None
    }
    let skip_meta = match app_meta {
      Some(am) =>
        obj_has_key(am, "xmatrixConnectorResultVisibility") ||
        obj_get_str(am, "xmatrixProvenance") == Some("system_fact") ||
        obj_has_key(am, "xmatrixActivity")
      None => false
    }
    if skip_meta {
      i = i - 1
      continue
    }
    let body = match obj_get_str(msg, "body") { Some(b) => b; None => "" }
    if trim_js(body).length() == 0 {
      i = i - 1
      continue
    }
    if i < is_standalone_connector.length() && is_standalone_connector[i] {
      i = i - 1
      continue
    }
    return Some(message_id)
  }
  None
}

///|
/// Plans `publishChannelLiveDelivery` push notification recipients and
/// container_kind isolation.
#export_name("planChannelLiveDeliveryJson")
pub fn plan_channel_live_delivery_json(
  payload_json : String,
  routing_notifications_json : String,
  non_document_runtime_wake : Bool,
  has_push_config : Bool,
) -> String {
  let payload = match parse_json_obj(payload_json) {
    Some(m) => m
    None => Map([])
  }
  let skip = match obj_get_str(payload, "containerKind") {
    Some(ck) => ck != "channel"
    None =>
      obj_has_key(payload, "containerKind") &&
      !(match payload.get("containerKind") { Some(Null) => true; _ => false })
  }
  let addressed : Array[String] = []
  if !skip && !non_document_runtime_wake {
    match parse_json_arr(routing_notifications_json) {
      Some(notifs) =>
        for i = 0; i < notifs.length(); i = i + 1 {
          match notifs[i] {
            Object(nm) =>
              match obj_get_str(nm, "userId") {
                Some(uid) => addressed.push(uid)
                None => ()
              }
            _ => ()
          }
        }
      None => ()
    }
  }
  let message_id = match obj_get_trimmed_str(payload, "messageId") {
    Some(s) => s
    None => ""
  }
  let is_update = obj_get_str(payload, "deliveryKind") == Some("update")
  let out : Map[String, Json] = Map([])
  out.set("skipDelivery", json_bool(skip))
  out.set("addressedUserIds", json_str_array(addressed))
  out.set("shouldPush", json_bool(!skip && addressed.length() > 0 && has_push_config))
  out.set("messageId", json_str(message_id))
  out.set("canRecordInterrupt", json_bool(!skip && message_id.length() > 0 && !is_update))
  stringify_json(json_obj(out))
}

///|
/// Builds the `markCardAnswered` acknowledge commandId (<= 200 chars).
#export_name("buildCardAnsweredCommandId")
pub fn build_card_answered_command_id(
  channel_id : String,
  user_id : String,
  uuid : String,
) -> String {
  let full = "product:acknowledge-message:" +
    channel_id +
    ":" +
    user_id +
    ":responded:" +
    uuid
  if full.length() <= 200 { full } else { slice_str(full, 0, 200) }
}
