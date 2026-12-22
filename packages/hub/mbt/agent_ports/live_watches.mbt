///|
/// Effect-as-Data state machine, persistence codec, and frame parsers for
/// `ChannelLiveWatches` and `live-output-watches.ts`.

///|
const LIVE_WATCHERS_PER_CHANNEL_LIMIT : Int = 64

///|
const LIVE_WATCHED_CHANNELS_LIMIT : Int = 256

///|
const SAME_CELL_WATCH_AUTH_LIMIT_MS : Double = 300000.0

///|
const LIVE_ID_MAX_CHARS : Int = 200

///|
const LIVE_CHANNEL_ID_MAX_CHARS : Int = 180

///|
priv struct HeldWatcherRecord {
  expires_at : Double
  has_auth_at : Bool
  auth_at : Double
  has_local_only : Bool
  local_only : Bool
  has_can_write : Bool
  can_write : Bool
}

///|
priv struct HeldChannelWatch {
  space_id : String
  watchers : Map[String, HeldWatcherRecord]
}

///|
/// Opaque per-cell watch store owned by `ChannelLiveWatches`.
pub struct LiveWatchesEngine {
  priv channels : Map[String, HeldChannelWatch]
}

///|
pub(all) struct MbtWatchGrantInput {
  channelId : String
  spaceId : String
  userId : String
  nowMs : Double
  watchTtlMs : Double
  hasAuthAt : Bool
  authAt : Double
  hasLocalOnly : Bool
  localOnly : Bool
  hasCanWrite : Bool
  canWrite : Bool
}

///|
pub(all) struct MbtWatchGrantEffect {
  granted : Bool
  shouldPersist : Bool
  shouldDeleteStorage : Bool
  persistEntriesJson : String
}

///|
pub(all) struct MbtWatchPersistEffect {
  changed : Bool
  shouldDeleteStorage : Bool
  persistEntriesJson : String
}

///|
pub(all) struct MbtLocalRenewalResult {
  canRenew : Bool
  spaceId : String
  authAt : Double
}

///|
pub(all) struct MbtParsedChannelLiveWatch {
  valid : Bool
  channelId : String
  spaceId : String
  userId : String
}

///|
pub(all) struct MbtLiveOutputFrameParseInput {
  rawJson : String
  appendMaxChars : Int
  toolDetailMaxChars : Int
  toolDiffMaxChars : Int
  hasWorkingPresence : Bool
  workingPresenceValid : Bool
  workingPresenceJson : String
}

///|
pub(all) struct MbtParsedLiveOutputFrame {
  valid : Bool
  frameJson : String
  channelId : String
  state : String
  editMessageId : String
  replyMessageId : String
  anchorMessageId : String
  workMessageId : String
  replyToMessageId : String
  hasPhaseSince : Bool
  phaseSince : Double
}

///|
#export_name("liveWatchesCreate")
pub fn live_watches_create() -> LiveWatchesEngine {
  { channels: Map([]) }
}

///|
fn is_known_live_output_state(state : String) -> Bool {
  state == "thinking" || state == "tool" || state == "writing" || state == "idle"
}

///|
fn is_bounded_multiline_diff_str(value : String, max_chars : Int) -> Bool {
  if trim_js(value).length() == 0 {
    return false
  }
  if unicode_code_point_count(value) > max_chars {
    return false
  }
  let len = value.length()
  for i = 0; i < len; i = i + 1 {
    let cu = value.code_unit_at(i).to_int()
    if is_control_char(cu) && cu != 0x09 && cu != 0x0A {
      return false
    }
  }
  true
}

///|
fn prune_channel_watchers(
  engine : LiveWatchesEngine,
  channel_id : String,
  now_ms : Double,
) -> Array[String] {
  match engine.channels.get(channel_id) {
    None => []
    Some(held) => {
      let expired : Array[String] = []
      let active : Array[String] = []
      for user_id, watcher in held.watchers {
        if watcher.expires_at <= now_ms {
          expired.push(user_id)
        } else {
          active.push(user_id)
        }
      }
      for i = 0; i < expired.length(); i = i + 1 {
        held.watchers.remove(expired[i])
      }
      if held.watchers.length() == 0 {
        engine.channels.remove(channel_id)
      }
      active
    }
  }
}

///|
fn forget_expired_watches(engine : LiveWatchesEngine, now_ms : Double) -> Unit {
  let channel_ids : Array[String] = []
  for channel_id, _ in engine.channels {
    channel_ids.push(channel_id)
  }
  for i = 0; i < channel_ids.length(); i = i + 1 {
    let _ = prune_channel_watchers(engine, channel_ids[i], now_ms)
  }
}

///|
fn serialize_watches_for_storage(
  engine : LiveWatchesEngine,
  now_ms : Double,
) -> (Bool, String) {
  forget_expired_watches(engine, now_ms)
  let entries : Array[Json] = []
  for channel_id, held in engine.channels {
    let watchers : Array[Json] = []
    for user_id, watcher in held.watchers {
      if watcher.expires_at <= now_ms {
        continue
      }
      let tuple : Array[Json] = [json_str(user_id), json_num(watcher.expires_at)]
      if watcher.has_can_write {
        tuple.push(
          if watcher.has_auth_at {
            json_num(watcher.auth_at)
          } else {
            Json::null()
          },
        )
        tuple.push(json_int(if watcher.has_local_only && watcher.local_only { 1 } else { 0 }))
        tuple.push(json_int(if watcher.can_write { 1 } else { 0 }))
      } else if watcher.has_local_only && watcher.local_only {
        tuple.push(
          if watcher.has_auth_at {
            json_num(watcher.auth_at)
          } else {
            Json::null()
          },
        )
        tuple.push(json_int(1))
      } else if watcher.has_auth_at {
        tuple.push(json_num(watcher.auth_at))
      }
      watchers.push(json_arr(tuple))
    }
    if watchers.length() > 0 {
      entries.push(
        json_arr([json_str(channel_id), json_str(held.space_id), json_arr(watchers)]),
      )
    }
  }
  if entries.length() > 0 {
    (false, json_stringify(json_arr(entries)))
  } else {
    (true, "[]")
  }
}

///|
#export_name("liveWatchesHydrateJson")
pub fn live_watches_hydrate_json(
  engine : LiveWatchesEngine,
  stored_json : String,
  now_ms : Double,
) -> Int {
  let entries = match parse_json_arr(stored_json) {
    Some(arr) => arr
    None => return 0
  }
  let mut hydrated_channels = 0
  for i = 0; i < entries.length(); i = i + 1 {
    let entry = match entries[i] {
      Array(a) => a
      _ => continue
    }
    if entry.length() < 3 {
      continue
    }
    let channel_id = match entry[0] {
      String(s) => s
      _ => continue
    }
    let space_id = match entry[1] {
      String(s) => s
      _ => continue
    }
    let raw_watchers = match entry[2] {
      Array(a) => a
      _ => continue
    }
    if !bounded_text_str(channel_id, LIVE_CHANNEL_ID_MAX_CHARS) ||
      !bounded_text_str(space_id, LIVE_ID_MAX_CHARS) {
      continue
    }
    if !engine.channels.contains(channel_id) &&
      engine.channels.length() >= LIVE_WATCHED_CHANNELS_LIMIT {
      break
    }
    let watchers : Map[String, HeldWatcherRecord] = Map([])
    for j = 0; j < raw_watchers.length(); j = j + 1 {
      let raw = match raw_watchers[j] {
        Array(a) => a
        _ => continue
      }
      if raw.length() < 2 {
        continue
      }
      let user_id = match raw[0] {
        String(s) => s
        _ => continue
      }
      let expires_at = match raw[1] {
        Number(n, ..) => n
        _ => continue
      }
      if !bounded_text_str(user_id, LIVE_ID_MAX_CHARS) ||
        !is_finite_double(expires_at) ||
        expires_at <= now_ms {
        continue
      }
      if watchers.length() >= LIVE_WATCHERS_PER_CHANNEL_LIMIT {
        break
      }
      let mut has_auth_at = false
      let mut auth_at = 0.0
      if raw.length() >= 3 {
        match raw[2] {
          Number(n, ..) =>
            if is_finite_double(n) {
              has_auth_at = true
              auth_at = n
            }
          _ => ()
        }
      }
      let mut has_local_only = false
      let mut local_only = false
      if raw.length() >= 4 {
        match raw[3] {
          Number(n, ..) =>
            if n == 1.0 {
              has_local_only = true
              local_only = true
            }
          _ => ()
        }
      }
      let mut has_can_write = false
      let mut can_write = false
      if raw.length() >= 5 {
        match raw[4] {
          Number(n, ..) =>
            if n == 1.0 {
              has_can_write = true
              can_write = true
            } else if n == 0.0 {
              has_can_write = true
              can_write = false
            }
          _ => ()
        }
      }
      watchers[user_id] = {
        expires_at,
        has_auth_at,
        auth_at,
        has_local_only,
        local_only,
        has_can_write,
        can_write,
      }
    }
    if watchers.length() > 0 {
      engine.channels[channel_id] = { space_id, watchers }
      hydrated_channels = hydrated_channels + 1
    }
  }
  hydrated_channels
}

///|
#export_name("liveWatchesGrant")
pub fn live_watches_grant(
  engine : LiveWatchesEngine,
  input : MbtWatchGrantInput,
) -> MbtWatchGrantEffect {
  let mut held_opt = engine.channels.get(input.channelId)
  match held_opt {
    Some(existing) =>
      if existing.space_id != input.spaceId {
        held_opt = None
      }
    None => ()
  }
  let held = match held_opt {
    Some(h) => h
    None => {
      if !engine.channels.contains(input.channelId) &&
        engine.channels.length() >= LIVE_WATCHED_CHANNELS_LIMIT {
        forget_expired_watches(engine, input.nowMs)
        if engine.channels.length() >= LIVE_WATCHED_CHANNELS_LIMIT {
          return {
            granted: false,
            shouldPersist: false,
            shouldDeleteStorage: false,
            persistEntriesJson: "[]",
          }
        }
      }
      let created : HeldChannelWatch = {
        space_id: input.spaceId,
        watchers: Map([]),
      }
      engine.channels[input.channelId] = created
      created
    }
  }
  if !held.watchers.contains(input.userId) &&
    held.watchers.length() >= LIVE_WATCHERS_PER_CHANNEL_LIMIT {
    let _ = prune_channel_watchers(engine, input.channelId, input.nowMs)
    if held.watchers.length() >= LIVE_WATCHERS_PER_CHANNEL_LIMIT {
      return {
        granted: false,
        shouldPersist: false,
        shouldDeleteStorage: false,
        persistEntriesJson: "[]",
      }
    }
    engine.channels[input.channelId] = held
  }
  let prev = held.watchers.get(input.userId)
  let (has_auth_at, auth_at) = if input.hasAuthAt {
    (true, input.authAt)
  } else {
    match prev {
      Some(p) => (p.has_auth_at, p.auth_at)
      None => (false, 0.0)
    }
  }
  let (has_local_only, local_only) = if input.hasLocalOnly {
    (true, input.localOnly)
  } else {
    match prev {
      Some(p) => (p.has_local_only, p.local_only)
      None => (false, false)
    }
  }
  let (has_can_write, can_write) = if input.hasCanWrite {
    (true, input.canWrite)
  } else {
    match prev {
      Some(p) => (p.has_can_write, p.can_write)
      None => (false, false)
    }
  }
  held.watchers[input.userId] = {
    expires_at: input.nowMs + input.watchTtlMs,
    has_auth_at,
    auth_at,
    has_local_only,
    local_only,
    has_can_write,
    can_write,
  }
  let (should_delete, entries_json) = serialize_watches_for_storage(
    engine,
    input.nowMs,
  )
  {
    granted: true,
    shouldPersist: true,
    shouldDeleteStorage: should_delete,
    persistEntriesJson: entries_json,
  }
}

///|
#export_name("liveWatchesHas")
pub fn live_watches_has(
  engine : LiveWatchesEngine,
  channel_id : String,
  user_id : String,
  now_ms : Double,
) -> Bool {
  match engine.channels.get(channel_id) {
    None => false
    Some(held) =>
      match held.watchers.get(user_id) {
        None => false
        Some(w) => w.expires_at > now_ms
      }
  }
}

///|
#export_name("liveWatchesCanWrite")
pub fn live_watches_can_write(
  engine : LiveWatchesEngine,
  channel_id : String,
  user_id : String,
  now_ms : Double,
) -> Bool {
  match engine.channels.get(channel_id) {
    None => false
    Some(held) =>
      match held.watchers.get(user_id) {
        None => false
        Some(w) => w.expires_at > now_ms && w.has_can_write && w.can_write
      }
  }
}

///|
#export_name("liveWatchesCanRenewLocally")
pub fn live_watches_can_renew_locally(
  engine : LiveWatchesEngine,
  channel_id : String,
  user_id : String,
  now_ms : Double,
) -> MbtLocalRenewalResult {
  match engine.channels.get(channel_id) {
    None => { canRenew: false, spaceId: "", authAt: 0.0 }
    Some(held) =>
      match held.watchers.get(user_id) {
        None => { canRenew: false, spaceId: "", authAt: 0.0 }
        Some(w) =>
          if w.expires_at <= now_ms ||
            !w.has_local_only ||
            !w.local_only ||
            !w.has_auth_at ||
            now_ms - w.auth_at >= SAME_CELL_WATCH_AUTH_LIMIT_MS {
            { canRenew: false, spaceId: "", authAt: 0.0 }
          } else {
            { canRenew: true, spaceId: held.space_id, authAt: w.auth_at }
          }
      }
  }
}

///|
#export_name("liveWatchesWatchers")
pub fn live_watches_watchers(
  engine : LiveWatchesEngine,
  channel_id : String,
  now_ms : Double,
) -> FixedArray[String] {
  to_fixed_str_array(prune_channel_watchers(engine, channel_id, now_ms))
}

///|
#export_name("liveWatchesRemainingMs")
pub fn live_watches_remaining_ms(
  engine : LiveWatchesEngine,
  channel_id : String,
  now_ms : Double,
) -> Double {
  match engine.channels.get(channel_id) {
    None => 0.0
    Some(held) => {
      let mut latest = 0.0
      for _, w in held.watchers {
        if w.expires_at > latest {
          latest = w.expires_at
        }
      }
      let rem = latest - now_ms
      if rem > 0.0 { rem } else { 0.0 }
    }
  }
}

///|
#export_name("liveWatchesForgetSpace")
pub fn live_watches_forget_space(
  engine : LiveWatchesEngine,
  space_id : String,
  now_ms : Double,
) -> MbtWatchPersistEffect {
  let to_remove : Array[String] = []
  for channel_id, held in engine.channels {
    if held.space_id == space_id {
      to_remove.push(channel_id)
    }
  }
  if to_remove.length() == 0 {
    return {
      changed: false,
      shouldDeleteStorage: false,
      persistEntriesJson: "[]",
    }
  }
  for i = 0; i < to_remove.length(); i = i + 1 {
    engine.channels.remove(to_remove[i])
  }
  let (should_delete, entries_json) = serialize_watches_for_storage(
    engine,
    now_ms,
  )
  {
    changed: true,
    shouldDeleteStorage: should_delete,
    persistEntriesJson: entries_json,
  }
}

///|
#export_name("boundedTextCheck")
pub fn bounded_text_check(value : String, limit : Int) -> Bool {
  bounded_text_str(value, limit)
}

///|
#export_name("parseChannelLiveWatchJson")
pub fn parse_channel_live_watch_json(
  raw_json : String,
) -> MbtParsedChannelLiveWatch {
  let invalid : MbtParsedChannelLiveWatch = {
    valid: false,
    channelId: "",
    spaceId: "",
    userId: "",
  }
  let obj = match parse_json_obj(raw_json) {
    Some(m) => m
    None => return invalid
  }
  let channel_id = match json_get_str(obj, "channelId") {
    Some(s) => s
    None => return invalid
  }
  let space_id = match json_get_str(obj, "spaceId") {
    Some(s) => s
    None => return invalid
  }
  let user_id = match json_get_str(obj, "userId") {
    Some(s) => s
    None => return invalid
  }
  if !bounded_text_str(channel_id, LIVE_CHANNEL_ID_MAX_CHARS) ||
    !bounded_text_str(space_id, LIVE_ID_MAX_CHARS) ||
    !bounded_text_str(user_id, LIVE_ID_MAX_CHARS) {
    return invalid
  }
  { valid: true, channelId: channel_id, spaceId: space_id, userId: user_id }
}

///|
fn parse_optional_bounded_id(
  obj : Map[String, Json],
  key : String,
) -> (Bool, String?) {
  if json_is_absent_or_null(obj, key) {
    return (true, None)
  }
  match json_get_str(obj, key) {
    Some(s) =>
      if bounded_text_str(s, LIVE_ID_MAX_CHARS) {
        (true, Some(s))
      } else {
        (false, None)
      }
    None => (false, None)
  }
}

///|
#export_name("parseLiveOutputFrameJson")
pub fn parse_live_output_frame_json(
  input : MbtLiveOutputFrameParseInput,
) -> MbtParsedLiveOutputFrame {
  let invalid : MbtParsedLiveOutputFrame = {
    valid: false,
    frameJson: "",
    channelId: "",
    state: "",
    editMessageId: "",
    replyMessageId: "",
    anchorMessageId: "",
    workMessageId: "",
    replyToMessageId: "",
    hasPhaseSince: false,
    phaseSince: 0.0,
  }
  let obj = match parse_json_obj(input.rawJson) {
    Some(m) => m
    None => return invalid
  }
  if input.hasWorkingPresence && !input.workingPresenceValid {
    return invalid
  }
  let channel_id = match json_get_str(obj, "channelId") {
    Some(s) => if bounded_text_str(s, LIVE_CHANNEL_ID_MAX_CHARS) { s } else { return invalid }
    None => return invalid
  }
  let segment_id = match json_get_str(obj, "segmentId") {
    Some(s) => if bounded_text_str(s, LIVE_ID_MAX_CHARS) { s } else { return invalid }
    None => return invalid
  }
  let seq = match json_get_num(obj, "seq") {
    Some(n) => if is_safe_nonneg_int_double(n) { n } else { return invalid }
    None => return invalid
  }
  let state = match json_get_str(obj, "state") {
    Some(s) => if is_known_live_output_state(s) { s } else { return invalid }
    None => return invalid
  }
  let append_opt : String? = if json_is_absent_or_null(obj, "append") {
    None
  } else {
    match json_get_str(obj, "append") {
      Some(s) =>
        if s.length() <= input.appendMaxChars {
          if s.length() > 0 { Some(s) } else { None }
        } else {
          return invalid
        }
      None => return invalid
    }
  }
  let (ok_tool_name, tool_name) = parse_optional_bounded_id(obj, "toolName")
  let (ok_work_id, work_message_id) = parse_optional_bounded_id(obj, "workMessageId")
  let (ok_anchor_id, anchor_message_id) = parse_optional_bounded_id(obj, "anchorMessageId")
  let (ok_reply_id, reply_message_id) = parse_optional_bounded_id(obj, "replyMessageId")
  let (ok_reply_to_id, reply_to_message_id) = parse_optional_bounded_id(obj, "replyToMessageId")
  let (ok_reply_after_id, reply_after_message_id) = parse_optional_bounded_id(obj, "replyAfterMessageId")
  let (ok_reply_under_id, reply_under_message_id) = parse_optional_bounded_id(obj, "replyUnderMessageId")
  let (ok_edit_id, edit_message_id) = parse_optional_bounded_id(obj, "editMessageId")
  if !ok_tool_name ||
    !ok_work_id ||
    !ok_anchor_id ||
    !ok_reply_id ||
    !ok_reply_to_id ||
    !ok_reply_after_id ||
    !ok_reply_under_id ||
    !ok_edit_id {
    return invalid
  }
  match (reply_after_message_id, reply_under_message_id) {
    (Some(_), Some(_)) => return invalid
    _ => ()
  }
  let mut has_phase_since = false
  let mut phase_since = 0.0
  if !json_is_absent_or_null(obj, "phaseSince") {
    match json_get_num(obj, "phaseSince") {
      Some(n) =>
        if is_safe_nonneg_int_double(n) {
          has_phase_since = true
          phase_since = n
        } else {
          return invalid
        }
      None => return invalid
    }
  }
  let edit_mode : String? = if json_is_absent_or_null(obj, "editMode") {
    None
  } else {
    match (edit_message_id, json_get_str(obj, "editMode")) {
      (Some(_), Some(m)) =>
        if m == "replace" || m == "append" { Some(m) } else { return invalid }
      _ => return invalid
    }
  }
  let tool_detail : String? = if json_is_absent_or_null(obj, "toolDetail") {
    None
  } else {
    match json_get_str(obj, "toolDetail") {
      Some(s) =>
        if state == "tool" && bounded_single_line_str(s, input.toolDetailMaxChars) {
          Some(s)
        } else {
          return invalid
        }
      None => return invalid
    }
  }
  let tool_diff : String? = if json_is_absent_or_null(obj, "toolDiff") {
    None
  } else {
    match json_get_str(obj, "toolDiff") {
      Some(s) =>
        if state == "tool" && is_bounded_multiline_diff_str(s, input.toolDiffMaxChars) {
          Some(s)
        } else {
          return invalid
        }
      None => return invalid
    }
  }
  let mut has_reply_abandoned = false
  let mut reply_abandoned = false
  if !json_is_absent_or_null(obj, "replyAbandoned") {
    match json_get_bool(obj, "replyAbandoned") {
      Some(b) => {
        has_reply_abandoned = true
        reply_abandoned = b
      }
      None => return invalid
    }
  }
  let out : Map[String, Json] = Map([])
  out["channelId"] = json_str(channel_id)
  out["seq"] = json_num(seq)
  out["segmentId"] = json_str(segment_id)
  out["state"] = json_str(state)
  map_set_opt_str(out, "append", append_opt)
  map_set_opt_str(out, "toolName", tool_name)
  map_set_opt_str(out, "toolDetail", tool_detail)
  map_set_opt_str(out, "toolDiff", tool_diff)
  map_set_opt_str(out, "workMessageId", work_message_id)
  map_set_opt_str(out, "anchorMessageId", anchor_message_id)
  map_set_opt_num(out, "phaseSince", has_phase_since, phase_since)
  map_set_opt_str(out, "replyMessageId", reply_message_id)
  map_set_opt_str(out, "replyToMessageId", reply_to_message_id)
  map_set_opt_str(out, "replyAfterMessageId", reply_after_message_id)
  map_set_opt_str(out, "replyUnderMessageId", reply_under_message_id)
  map_set_opt_str(out, "editMessageId", edit_message_id)
  map_set_opt_str(out, "editMode", edit_mode)
  map_set_opt_bool(out, "replyAbandoned", has_reply_abandoned, reply_abandoned)
  if input.hasWorkingPresence {
    match parse_json_safe(input.workingPresenceJson) {
      Some(wp) => out["workingPresence"] = wp
      None => return invalid
    }
  }
  {
    valid: true,
    frameJson: json_stringify(json_obj(out)),
    channelId: channel_id,
    state,
    editMessageId: edit_message_id.unwrap_or(""),
    replyMessageId: reply_message_id.unwrap_or(""),
    anchorMessageId: anchor_message_id.unwrap_or(""),
    workMessageId: work_message_id.unwrap_or(""),
    replyToMessageId: reply_to_message_id.unwrap_or(""),
    hasPhaseSince: has_phase_since,
    phaseSince: phase_since,
  }
}
