///|
/// Effect-as-Data engine for `ChannelLiveOutput`:
/// - Active streaming `channel_block_state` snapshots (semilattice merge, first-visible flush)
/// - Human working presence records (soft TTL, per-channel cap, editing avoidance)
/// - Transient Human live block drafts (TTL, capacity, disconnect & commit clearing)
/// - Agent live-frame attention planning, host-channel & anchor tracking, routing, hydration & drop reporting

///|
const WORKING_PRESENCE_PER_CHANNEL_LIMIT : Int = 128

///|
const LIVE_BLOCK_DRAFTS_PER_CHANNEL_LIMIT : Int = 64

///|
const MAX_STORED_AGENT_ATTENTION_LIMIT : Int = 128

///|
const DROP_REPORT_INTERVAL_LIMIT_MS : Double = 60000.0

///|
priv struct HeldHumanPresenceEntry {
  record_json : String
  verb : String
  object : String
  has_object : Bool
  block_id : String
  since : Double
  has_expires_at : Bool
  expires_at : Double
}

///|
priv struct HeldLiveBlockDraftEntry {
  record_json : String
  actor_id : String
  actor_name : String
  mode : String
  block_id : String
  after_block_id : String
  under_block_id : String
  created_at : Double
  updated_at : Double
  expires_at : Double
  active : Bool
}

///|
priv struct HeldBlockStateEntry {
  frame_json : String
  entity_version : Int
  live_rev : Int
  body : String
  from_json : String
  placement_json : String
  has_since : Bool
  since : Double
}

///|
priv struct HeldAgentAnchorEntry {
  channel_id : String
  block_id : String
  has_char_offset : Bool
  char_offset : Int
  has_char_end : Bool
  char_end : Int
}

///|
/// Opaque per-cell state owned by `ChannelLiveOutput`.
pub struct LiveOutputEngine {
  priv human_presence : Map[String, Map[String, HeldHumanPresenceEntry]]
  priv live_drafts : Map[String, Map[String, HeldLiveBlockDraftEntry]]
  priv block_states : Map[String, Map[String, HeldBlockStateEntry]]
  priv agent_host_channels : Map[String, String]
  priv agent_anchors : Map[String, HeldAgentAnchorEntry]
  priv mut dropped_wrong_channel : Int
  priv mut dropped_invalid : Int
  priv mut drops_reported_at : Double
}

///|
pub(all) struct MbtBlockStateProbe {
  hasLocal : Bool
  localEntity : Int
  localLive : Int
  hadVisibleText : Bool
}

///|
pub(all) struct MbtBlockStatePublishEffect {
  recipients : FixedArray[String]
  immediate : Bool
}

///|
pub(all) struct MbtDraftExpiryProbe {
  key : String
  updatedAt : Double
  expiresAt : Double
}

///|
pub(all) struct MbtPrevHumanPresenceProbe {
  hasPrev : Bool
  verb : String
  hasObject : Bool
  object : String
  since : Double
}

///|
pub(all) struct MbtHumanPresenceApplyEffect {
  recordJson : String
  frameJson : String
  recipients : FixedArray[String]
}

///|
pub(all) struct MbtHumanDraftApplyEffect {
  recordJson : String
  frameJson : String
  recipients : FixedArray[String]
  presenceAction : String
  presenceBlockId : String
}

///|
pub(all) struct MbtClearedChannelDrafts {
  channelId : String
  clearedFramesJson : FixedArray[String]
  releasedBlockIds : FixedArray[String]
  releasedUserNames : FixedArray[String]
}

///|
pub(all) struct MbtCommitDraftClearEffect {
  recipients : FixedArray[String]
  clearedFramesJson : FixedArray[String]
  releasedBlockIds : FixedArray[String]
  releasedUserNames : FixedArray[String]
}

///|
pub(all) struct MbtAgentAnchorView {
  found : Bool
  channelId : String
  blockId : String
  hasCharOffset : Bool
  charOffset : Int
  hasCharEnd : Bool
  charEnd : Int
}

///|
pub(all) struct MbtLiveFramePrePlan {
  prevSameChannel : Bool
  attentionAnchor : String
  structuralTarget : String
  hasStructuralTarget : Bool
  hasWorkingPresenceBlock : Bool
  hasAttentionAnchor : Bool
  wpMatchesWorkBlock : Bool
  wpMatchesActiveTrigger : Bool
  isWritingFrame : Bool
  hasLastAnchor : Bool
  lastAnchorBlockId : String
  hasLastCharOffset : Bool
  lastCharOffset : Int
  hasLastCharEnd : Bool
  lastCharEnd : Int
}

///|
pub(all) struct MbtLiveFrameSanitized {
  effectiveFrameJson : String
  explicitTarget : String
  fallbackBlockId : String
  hasRestoredCharOffset : Bool
  restoredCharOffset : Int
  hasRestoredCharEnd : Bool
  restoredCharEnd : Int
  hasExplicitPhaseSince : Bool
  explicitPhaseSince : Double
}

///|
pub(all) struct MbtLiveFrameAttentionDecision {
  keepWaiting : Bool
  attentionInputJson : String
}

///|
pub(all) struct MbtAgentRestPlan {
  shouldPush : Bool
  attentionInputJson : String
}

///|
pub(all) struct MbtHydrateAttentionItem {
  instanceId : String
  hostChannelId : String
  attentionInputJson : String
}

///|
pub(all) struct MbtHydrateAttentionPlan {
  pruned : Bool
  items : FixedArray[MbtHydrateAttentionItem]
}

///|
pub(all) struct MbtDropReportEffect {
  shouldReport : Bool
  wrongChannel : Int
  invalid : Int
}

///|
pub(all) struct MbtAttentionRouteEffect {
  shouldBroadcast : Bool
  recipients : FixedArray[String]
  frameJson : String
}

///|
#export_name("liveOutputCreate")
pub fn live_output_create() -> LiveOutputEngine {
  {
    human_presence: Map([]),
    live_drafts: Map([]),
    block_states: Map([]),
    agent_host_channels: Map([]),
    agent_anchors: Map([]),
    dropped_wrong_channel: 0,
    dropped_invalid: 0,
    drops_reported_at: 0.0,
  }
}

///|
#export_name("liveOutputForgetBlockState")
pub fn live_output_forget_block_state(
  engine : LiveOutputEngine,
  channel_id : String,
  block_id : String,
) -> Bool {
  match engine.block_states.get(channel_id) {
    None => false
    Some(blocks) => {
      let existed = blocks.contains(block_id)
      blocks.remove(block_id)
      if blocks.length() == 0 {
        engine.block_states.remove(channel_id)
      }
      existed
    }
  }
}

///|
#export_name("liveOutputProbeBlockState")
pub fn live_output_probe_block_state(
  engine : LiveOutputEngine,
  channel_id : String,
  block_id : String,
) -> MbtBlockStateProbe {
  match engine.block_states.get(channel_id) {
    None =>
      { hasLocal: false, localEntity: 0, localLive: 0, hadVisibleText: false }
    Some(blocks) =>
      match blocks.get(block_id) {
        None =>
          { hasLocal: false, localEntity: 0, localLive: 0, hadVisibleText: false }
        Some(existing) =>
          {
            hasLocal: true,
            localEntity: existing.entity_version,
            localLive: existing.live_rev,
            hadVisibleText: trim_js(existing.body).length() > 0,
          }
      }
  }
}

///|
fn build_block_state_snapshot_json(
  channel_id : String,
  block_id : String,
  entity_version : Int,
  live_rev : Int,
  body : String,
  from_json : String,
  placement_json : String,
  has_since : Bool,
  since : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  out["type"] = json_str("channel_block_state")
  out["channelId"] = json_str(channel_id)
  out["blockId"] = json_str(block_id)
  out["entityVersion"] = json_int(entity_version)
  out["liveRev"] = json_int(live_rev)
  out["status"] = json_str("streaming")
  out["body"] = json_str(body)
  if from_json.length() > 0 {
    match parse_json_safe(from_json) {
      Some(v) => out["from"] = v
      None => ()
    }
  }
  if placement_json.length() > 0 {
    match parse_json_safe(placement_json) {
      Some(v) => out["placement"] = v
      None => ()
    }
  }
  map_set_opt_num(out, "since", has_since, since)
  json_stringify(json_obj(out))
}

///|
#export_name("liveOutputApplyBlockStateJson")
pub fn live_output_apply_block_state_json(
  engine : LiveOutputEngine,
  watches : LiveWatchesEngine,
  frame_json : String,
  merge_action : String,
  had_visible_text : Bool,
  now_ms : Double,
  extra_recipients : FixedArray[String],
) -> MbtBlockStatePublishEffect {
  let f = parse_json_obj(frame_json).unwrap_or(Map([]))
  let channel_id = json_get_str(f, "channelId").unwrap_or("")
  let block_id = json_get_str(f, "blockId").unwrap_or("")
  let status = json_get_str(f, "status").unwrap_or("")
  let entity_version = json_get_num(f, "entityVersion").unwrap_or(0.0).to_int()
  let live_rev = json_get_num(f, "liveRev").unwrap_or(0.0).to_int()
  let (has_body, body_in) = match json_get_str(f, "body") {
    Some(s) => (true, s)
    None => (false, "")
  }
  let append_text = json_get_str(f, "append").unwrap_or("")
  let from_in = match f.get("from") {
    Some(Object(m)) => json_stringify(json_obj(m))
    _ => ""
  }
  let placement_in = match f.get("placement") {
    Some(Object(m)) => json_stringify(json_obj(m))
    _ => ""
  }
  let (has_since_in, since_in) = match json_get_num(f, "since") {
    Some(n) => (true, n)
    None => (false, 0.0)
  }
  let mut has_visible_text = false
  if status != "streaming" {
    let _ = live_output_forget_block_state(engine, channel_id, block_id)
  } else {
    let target_opt = match engine.block_states.get(channel_id) {
      Some(m) => Some(m)
      None =>
        if engine.block_states.length() < LIVE_WATCHED_CHANNELS_LIMIT {
          let created : Map[String, HeldBlockStateEntry] = Map([])
          engine.block_states[channel_id] = created
          Some(created)
        } else {
          None
        }
    }
    match target_opt {
      Some(target) => {
        let existing_opt = target.get(block_id)
        if merge_action == "apply_full" {
          if target.contains(block_id) ||
            target.length() < LIVE_BLOCK_DRAFTS_PER_CHANNEL_LIMIT {
            let body = if has_body { body_in } else { "" }
            let from_json = if from_in.length() > 0 {
              from_in
            } else {
              match existing_opt {
                Some(ex) => ex.from_json
                None => ""
              }
            }
            let placement_json = if placement_in.length() > 0 {
              placement_in
            } else {
              match existing_opt {
                Some(ex) => ex.placement_json
                None => ""
              }
            }
            let (has_since, since) = if has_since_in {
              (true, since_in)
            } else {
              match existing_opt {
                Some(ex) => (ex.has_since, ex.since)
                None => (false, 0.0)
              }
            }
            let snap_json = build_block_state_snapshot_json(
              channel_id,
              block_id,
              entity_version,
              live_rev,
              body,
              from_json,
              placement_json,
              has_since,
              since,
            )
            target[block_id] = {
              frame_json: snap_json,
              entity_version,
              live_rev,
              body,
              from_json,
              placement_json,
              has_since,
              since,
            }
            has_visible_text = trim_js(body).length() > 0
          }
        } else if merge_action == "apply_delta" {
          match existing_opt {
            Some(existing) => {
              let next_body = existing.body + append_text
              let snap_json = build_block_state_snapshot_json(
                channel_id,
                block_id,
                entity_version,
                live_rev,
                next_body,
                existing.from_json,
                existing.placement_json,
                existing.has_since,
                existing.since,
              )
              target[block_id] = {
                frame_json: snap_json,
                entity_version,
                live_rev,
                body: next_body,
                from_json: existing.from_json,
                placement_json: existing.placement_json,
                has_since: existing.has_since,
                since: existing.since,
              }
              has_visible_text = trim_js(next_body).length() > 0
            }
            None => ()
          }
        }
      }
      None => {
        let raw = if has_body { body_in } else { append_text }
        has_visible_text = trim_js(raw).length() > 0
      }
    }
  }
  let base_watchers = live_watches_watchers(watches, channel_id, now_ms)
  let recipients = merge_unique_strings(base_watchers, extra_recipients)
  let first_visible = status == "streaming" && !had_visible_text && has_visible_text
  let immediate = status != "streaming" || first_visible
  { recipients, immediate }
}

///|
#export_name("liveOutputBlockStateSnapshotsJson")
pub fn live_output_block_state_snapshots_json(
  engine : LiveOutputEngine,
  channel_id : String,
) -> FixedArray[String] {
  match engine.block_states.get(channel_id) {
    None => []
    Some(blocks) => {
      let out : Array[String] = []
      for _, entry in blocks {
        out.push(entry.frame_json)
      }
      to_fixed_str_array(out)
    }
  }
}

///|
fn prune_human_presence_for_channel(
  engine : LiveOutputEngine,
  channel_id : String,
  now_ms : Double,
) -> Array[HeldHumanPresenceEntry] {
  match engine.human_presence.get(channel_id) {
    None => []
    Some(records) => {
      let expired : Array[String] = []
      let active : Array[HeldHumanPresenceEntry] = []
      for key, held in records {
        if held.has_expires_at && held.expires_at <= now_ms {
          expired.push(key)
        } else {
          active.push(held)
        }
      }
      for i = 0; i < expired.length(); i = i + 1 {
        records.remove(expired[i])
      }
      if records.length() == 0 {
        engine.human_presence.remove(channel_id)
      }
      active
    }
  }
}

///|
#export_name("liveOutputActiveHumanPresenceJson")
pub fn live_output_active_human_presence_json(
  engine : LiveOutputEngine,
  channel_id : String,
  now_ms : Double,
) -> FixedArray[String] {
  let active = prune_human_presence_for_channel(engine, channel_id, now_ms)
  let out : Array[String] = []
  for i = 0; i < active.length(); i = i + 1 {
    out.push(active[i].record_json)
  }
  to_fixed_str_array(out)
}

///|
#export_name("liveOutputListDraftsForExpiry")
pub fn live_output_list_drafts_for_expiry(
  engine : LiveOutputEngine,
  channel_id : String,
) -> FixedArray[MbtDraftExpiryProbe] {
  match engine.live_drafts.get(channel_id) {
    None => []
    Some(drafts) => {
      let out : Array[MbtDraftExpiryProbe] = []
      for key, held in drafts {
        out.push({ key, updatedAt: held.updated_at, expiresAt: held.expires_at })
      }
      FixedArray::from_array(out)
    }
  }
}

///|
fn prune_expired_drafts_by_keys(
  engine : LiveOutputEngine,
  channel_id : String,
  expired_keys : FixedArray[String],
) -> Array[HeldLiveBlockDraftEntry] {
  match engine.live_drafts.get(channel_id) {
    None => []
    Some(drafts) => {
      for i = 0; i < expired_keys.length(); i = i + 1 {
        drafts.remove(expired_keys[i])
      }
      let active : Array[HeldLiveBlockDraftEntry] = []
      for _, held in drafts {
        active.push(held)
      }
      if drafts.length() == 0 {
        engine.live_drafts.remove(channel_id)
      }
      active
    }
  }
}

///|
#export_name("liveOutputActiveDraftsJson")
pub fn live_output_active_drafts_json(
  engine : LiveOutputEngine,
  channel_id : String,
  expired_keys : FixedArray[String],
) -> FixedArray[String] {
  let active = prune_expired_drafts_by_keys(engine, channel_id, expired_keys)
  let out : Array[String] = []
  for i = 0; i < active.length(); i = i + 1 {
    out.push(active[i].record_json)
  }
  to_fixed_str_array(out)
}

///|
#export_name("liveOutputActiveHumanEditingBlockIds")
pub fn live_output_active_human_editing_block_ids(
  engine : LiveOutputEngine,
  channel_id : String,
  now_ms : Double,
  expired_draft_keys : FixedArray[String],
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  let active_drafts = prune_expired_drafts_by_keys(
    engine,
    channel_id,
    expired_draft_keys,
  )
  for i = 0; i < active_drafts.length(); i = i + 1 {
    let d = active_drafts[i]
    if d.active && d.mode == "edit" && d.block_id.length() > 0 && !seen.contains(d.block_id) {
      seen[d.block_id] = true
      out.push(d.block_id)
    }
  }
  let active_humans = prune_human_presence_for_channel(engine, channel_id, now_ms)
  for i = 0; i < active_humans.length(); i = i + 1 {
    let h = active_humans[i]
    if h.verb == "editing" && h.block_id.length() > 0 && !seen.contains(h.block_id) {
      seen[h.block_id] = true
      out.push(h.block_id)
    }
  }
  to_fixed_str_array(out)
}

///|
#export_name("liveOutputProbePrevHumanPresence")
pub fn live_output_probe_prev_human_presence(
  engine : LiveOutputEngine,
  channel_id : String,
  actor_key : String,
) -> MbtPrevHumanPresenceProbe {
  match engine.human_presence.get(channel_id) {
    None =>
      { hasPrev: false, verb: "idle", hasObject: false, object: "", since: 0.0 }
    Some(records) =>
      match records.get(actor_key) {
        None =>
          { hasPrev: false, verb: "idle", hasObject: false, object: "", since: 0.0 }
        Some(prev) =>
          {
            hasPrev: true,
            verb: prev.verb,
            hasObject: prev.has_object,
            object: prev.object,
            since: prev.since,
          }
      }
  }
}

///|
fn build_human_actor_json(user_id : String, user_name : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["kind"] = json_str("user")
  m["id"] = json_str(user_id)
  map_set_nonempty_str(m, "name", user_name)
  json_obj(m)
}

///|
fn build_agent_actor_json(instance_id : String, actor_name : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["kind"] = json_str("agent")
  m["id"] = json_str(instance_id)
  map_set_nonempty_str(m, "name", actor_name)
  json_obj(m)
}

///|
#export_name("liveOutputApplyHumanPresenceJson")
pub fn live_output_apply_human_presence_json(
  engine : LiveOutputEngine,
  watches : LiveWatchesEngine,
  source_json : String,
  input_json : String,
  actor_key : String,
  resolved_since : Double,
  ttl_ms : Double,
  now_ms : Double,
  extra_recipients : FixedArray[String],
) -> MbtHumanPresenceApplyEffect {
  let src = parse_json_obj(source_json).unwrap_or(Map([]))
  let inp = parse_json_obj(input_json).unwrap_or(Map([]))
  let channel_id = json_get_str(src, "channelId").unwrap_or("")
  let user_id = json_get_str(src, "userId").unwrap_or("")
  let user_name = json_get_str(src, "userName").unwrap_or("")
  let verb = json_get_str(inp, "verb").unwrap_or("idle")
  let block_id = json_get_str(inp, "blockId").unwrap_or("")
  let object_str = json_get_str(inp, "object").unwrap_or("")
  let active = is_active_working_verb(verb)
  let rec : Map[String, Json] = Map([])
  rec["actor"] = build_human_actor_json(user_id, user_name)
  rec["verb"] = json_str(verb)
  rec["since"] = json_num(resolved_since)
  if active && block_id.length() > 0 {
    rec["blockId"] = json_str(block_id)
  }
  if active && object_str.length() > 0 {
    rec["object"] = json_str(object_str)
  }
  if active && verb == "waiting" {
    match inp.get("waitingOn") {
      Some(Null) | None => ()
      Some(w) => rec["waitingOn"] = w
    }
  }
  let record_json = json_stringify(json_obj(rec))
  if !active {
    match engine.human_presence.get(channel_id) {
      Some(records) => {
        records.remove(actor_key)
        if records.length() == 0 {
          engine.human_presence.remove(channel_id)
        }
      }
      None => ()
    }
  } else {
    let channel_opt = match engine.human_presence.get(channel_id) {
      Some(m) => Some(m)
      None =>
        if engine.human_presence.length() < LIVE_WATCHED_CHANNELS_LIMIT {
          let created : Map[String, HeldHumanPresenceEntry] = Map([])
          engine.human_presence[channel_id] = created
          Some(created)
        } else {
          None
        }
    }
    match channel_opt {
      Some(records) =>
        if records.contains(actor_key) ||
          records.length() < WORKING_PRESENCE_PER_CHANNEL_LIMIT {
          records[actor_key] = {
            record_json,
            verb,
            object: object_str,
            has_object: object_str.length() > 0,
            block_id,
            since: resolved_since,
            has_expires_at: true,
            expires_at: now_ms + ttl_ms,
          }
        }
      None => ()
    }
  }
  let frame : Map[String, Json] = Map([])
  frame["type"] = json_str("working_presence")
  frame["channelId"] = json_str(channel_id)
  frame["record"] = json_obj(rec)
  let base_watchers = live_watches_watchers(watches, channel_id, now_ms)
  let recipients = merge_unique_strings(base_watchers, extra_recipients)
  { recordJson: record_json, frameJson: json_stringify(json_obj(frame)), recipients }
}

///|
#export_name("liveOutputApplyHumanDraftJson")
pub fn live_output_apply_human_draft_json(
  engine : LiveOutputEngine,
  watches : LiveWatchesEngine,
  source_json : String,
  input_json : String,
  draft_key : String,
  ttl_ms : Double,
  now_ms : Double,
  expired_draft_keys : FixedArray[String],
  extra_recipients : FixedArray[String],
) -> MbtHumanDraftApplyEffect {
  let src = parse_json_obj(source_json).unwrap_or(Map([]))
  let channel_id = json_get_str(src, "channelId").unwrap_or("")
  let user_id = json_get_str(src, "userId").unwrap_or("")
  let user_name = json_get_str(src, "userName").unwrap_or("")
  let rec : Map[String, Json] = parse_json_obj(input_json).unwrap_or(Map([]))
  let mode = json_get_str(rec, "mode").unwrap_or("")
  let block_id = json_get_str(rec, "blockId").unwrap_or("")
  let after_block_id = json_get_str(rec, "afterBlockId").unwrap_or("")
  let under_block_id = json_get_str(rec, "underBlockId").unwrap_or("")
  let active = json_get_bool(rec, "active").unwrap_or(false)
  let prev_opt = match engine.live_drafts.get(channel_id) {
    Some(m) => m.get(draft_key)
    None => None
  }
  let created_at = match prev_opt {
    Some(prev) => prev.created_at
    None => now_ms
  }
  let expires_at = now_ms + ttl_ms
  rec["actor"] = build_human_actor_json(user_id, user_name)
  rec["createdAt"] = json_num(created_at)
  rec["updatedAt"] = json_num(now_ms)
  if active {
    rec["expiresAt"] = json_num(expires_at)
  } else {
    rec.remove("expiresAt")
  }
  let record_json = json_stringify(json_obj(rec))
  if !active {
    match engine.live_drafts.get(channel_id) {
      Some(drafts) => {
        drafts.remove(draft_key)
        if drafts.length() == 0 {
          engine.live_drafts.remove(channel_id)
        }
      }
      None => ()
    }
  } else {
    let mut channel_opt = engine.live_drafts.get(channel_id)
    if channel_opt is None {
      if engine.live_drafts.length() < LIVE_WATCHED_CHANNELS_LIMIT {
        let created : Map[String, HeldLiveBlockDraftEntry] = Map([])
        engine.live_drafts[channel_id] = created
        channel_opt = Some(created)
      }
    }
    match channel_opt {
      Some(drafts) => {
        let mut target = drafts
        if !target.contains(draft_key) &&
          target.length() >= LIVE_BLOCK_DRAFTS_PER_CHANNEL_LIMIT {
          let _ = prune_expired_drafts_by_keys(
            engine,
            channel_id,
            expired_draft_keys,
          )
          match engine.live_drafts.get(channel_id) {
            Some(re) => target = re
            None => {
              let created : Map[String, HeldLiveBlockDraftEntry] = Map([])
              engine.live_drafts[channel_id] = created
              target = created
            }
          }
        }
        if target.contains(draft_key) ||
          target.length() < LIVE_BLOCK_DRAFTS_PER_CHANNEL_LIMIT {
          target[draft_key] = {
            record_json,
            actor_id: user_id,
            actor_name: user_name,
            mode,
            block_id,
            after_block_id,
            under_block_id,
            created_at,
            updated_at: now_ms,
            expires_at,
            active: true,
          }
        }
      }
      None => ()
    }
  }
  let frame : Map[String, Json] = Map([])
  frame["type"] = json_str("channel_live_block_draft")
  frame["channelId"] = json_str(channel_id)
  frame["draft"] = json_obj(rec)
  let base_watchers = live_watches_watchers(watches, channel_id, now_ms)
  let recipients = merge_unique_strings(base_watchers, extra_recipients)
  let (presence_action, presence_block_id) = if active &&
    mode == "edit" &&
    block_id.length() > 0 {
    ("set_editing", block_id)
  } else if !active {
    let released = if block_id.length() > 0 {
      block_id
    } else {
      match prev_opt {
        Some(prev) => prev.block_id
        None => ""
      }
    }
    if released.length() > 0 {
      ("release_editing", released)
    } else {
      ("none", "")
    }
  } else {
    ("none", "")
  }
  {
    recordJson: record_json,
    frameJson: json_stringify(json_obj(frame)),
    recipients,
    presenceAction: presence_action,
    presenceBlockId: presence_block_id,
  }
}

///|
fn build_cleared_draft_frame_json(
  channel_id : String,
  prior_record_json : String,
  now_ms : Double,
) -> String {
  let rec : Map[String, Json] = parse_json_obj(prior_record_json).unwrap_or(Map([]))
  rec.remove("expiresAt")
  rec["active"] = json_bool(false)
  rec["updatedAt"] = json_num(now_ms)
  let frame : Map[String, Json] = Map([])
  frame["type"] = json_str("channel_live_block_draft")
  frame["channelId"] = json_str(channel_id)
  frame["draft"] = json_obj(rec)
  json_stringify(json_obj(frame))
}

///|
#export_name("liveOutputClearHumanDrafts")
pub fn live_output_clear_human_drafts(
  engine : LiveOutputEngine,
  user_id : String,
  now_ms : Double,
) -> FixedArray[MbtClearedChannelDrafts] {
  let prefix = "user:" + user_id + ":"
  let channel_ids : Array[String] = []
  for channel_id, _ in engine.live_drafts {
    channel_ids.push(channel_id)
  }
  let out : Array[MbtClearedChannelDrafts] = []
  for i = 0; i < channel_ids.length(); i = i + 1 {
    let channel_id = channel_ids[i]
    let drafts = match engine.live_drafts.get(channel_id) {
      Some(m) => m
      None => continue
    }
    let matched_keys : Array[String] = []
    let frames : Array[String] = []
    let block_ids : Array[String] = []
    let user_names : Array[String] = []
    for key, held in drafts {
      if str_starts_with(key, prefix) {
        matched_keys.push(key)
        frames.push(build_cleared_draft_frame_json(channel_id, held.record_json, now_ms))
        block_ids.push(held.block_id)
        user_names.push(held.actor_name)
      }
    }
    for j = 0; j < matched_keys.length(); j = j + 1 {
      drafts.remove(matched_keys[j])
    }
    if drafts.length() == 0 {
      engine.live_drafts.remove(channel_id)
    }
    if frames.length() > 0 {
      out.push({
        channelId: channel_id,
        clearedFramesJson: to_fixed_str_array(frames),
        releasedBlockIds: to_fixed_str_array(block_ids),
        releasedUserNames: to_fixed_str_array(user_names),
      })
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("liveOutputClearHumanDraftForCommit")
pub fn live_output_clear_human_draft_for_commit(
  engine : LiveOutputEngine,
  watches : LiveWatchesEngine,
  channel_id : String,
  user_id : String,
  mode : String,
  block_id : String,
  after_block_id : String,
  under_block_id : String,
  now_ms : Double,
  extra_recipients : FixedArray[String],
) -> MbtCommitDraftClearEffect {
  let empty : MbtCommitDraftClearEffect = {
    recipients: [],
    clearedFramesJson: [],
    releasedBlockIds: [],
    releasedUserNames: [],
  }
  let drafts = match engine.live_drafts.get(channel_id) {
    Some(m) => m
    None => return empty
  }
  let prefix = "user:" + user_id + ":"
  let matched_keys : Array[String] = []
  let frames : Array[String] = []
  let block_ids : Array[String] = []
  let user_names : Array[String] = []
  for key, held in drafts {
    if !str_starts_with(key, prefix) {
      continue
    }
    let matches = if mode == "edit" {
      held.mode == "edit" && held.block_id == block_id
    } else {
      held.mode == "insert" &&
      held.after_block_id == after_block_id &&
      held.under_block_id == under_block_id
    }
    if matches {
      matched_keys.push(key)
      frames.push(build_cleared_draft_frame_json(channel_id, held.record_json, now_ms))
      block_ids.push(held.block_id)
      user_names.push(held.actor_name)
    }
  }
  for i = 0; i < matched_keys.length(); i = i + 1 {
    drafts.remove(matched_keys[i])
  }
  if drafts.length() == 0 {
    engine.live_drafts.remove(channel_id)
  }
  if frames.length() == 0 {
    return empty
  }
  let base_watchers = live_watches_watchers(watches, channel_id, now_ms)
  let recipients = merge_unique_strings(base_watchers, extra_recipients)
  {
    recipients,
    clearedFramesJson: to_fixed_str_array(frames),
    releasedBlockIds: to_fixed_str_array(block_ids),
    releasedUserNames: to_fixed_str_array(user_names),
  }
}

///|
#export_name("liveOutputShouldReleaseEditing")
pub fn live_output_should_release_editing(
  engine : LiveOutputEngine,
  channel_id : String,
  user_id : String,
  actor_key : String,
  block_id : String,
  expired_draft_keys : FixedArray[String],
) -> Bool {
  if block_id.length() == 0 {
    return false
  }
  let current = match engine.human_presence.get(channel_id) {
    Some(records) => records.get(actor_key)
    None => None
  }
  match current {
    None => return false
    Some(cur) =>
      if cur.verb != "editing" || cur.block_id != block_id {
        return false
      }
  }
  let active = prune_expired_drafts_by_keys(
    engine,
    channel_id,
    expired_draft_keys,
  )
  for i = 0; i < active.length(); i = i + 1 {
    let d = active[i]
    if d.actor_id == user_id && d.mode == "edit" && d.block_id == block_id {
      return false
    }
  }
  true
}

///|
#export_name("liveOutputSetAgentHostChannel")
pub fn live_output_set_agent_host_channel(
  engine : LiveOutputEngine,
  instance_id : String,
  channel_id : String,
) -> Unit {
  engine.agent_host_channels[instance_id] = channel_id
}

///|
#export_name("liveOutputGetAgentHostChannel")
pub fn live_output_get_agent_host_channel(
  engine : LiveOutputEngine,
  instance_id : String,
) -> String {
  engine.agent_host_channels.get(instance_id).unwrap_or("")
}

///|
#export_name("liveOutputSyncAgentLocus")
pub fn live_output_sync_agent_locus(
  engine : LiveOutputEngine,
  instance_id : String,
  has_locus : Bool,
  container_kind : String,
  container_id : String,
  block_id : String,
  has_char_offset : Bool,
  char_offset : Int,
  has_char_end : Bool,
  char_end : Int,
) -> Unit {
  if !has_locus {
    engine.agent_host_channels.remove(instance_id)
    engine.agent_anchors.remove(instance_id)
  } else if container_kind == "channel" && block_id.length() > 0 {
    engine.agent_anchors[instance_id] = {
      channel_id: container_id,
      block_id,
      has_char_offset,
      char_offset,
      has_char_end,
      char_end,
    }
  }
}

///|
#export_name("liveOutputGetAgentAnchor")
pub fn live_output_get_agent_anchor(
  engine : LiveOutputEngine,
  instance_id : String,
  filter_channel_id : String,
) -> MbtAgentAnchorView {
  match engine.agent_anchors.get(instance_id) {
    None =>
      {
        found: false,
        channelId: "",
        blockId: "",
        hasCharOffset: false,
        charOffset: 0,
        hasCharEnd: false,
        charEnd: 0,
      }
    Some(a) =>
      if filter_channel_id.length() > 0 && a.channel_id != filter_channel_id {
        {
          found: false,
          channelId: "",
          blockId: "",
          hasCharOffset: false,
          charOffset: 0,
          hasCharEnd: false,
          charEnd: 0,
        }
      } else {
        {
          found: true,
          channelId: a.channel_id,
          blockId: a.block_id,
          hasCharOffset: a.has_char_offset,
          charOffset: a.char_offset,
          hasCharEnd: a.has_char_end,
          charEnd: a.char_end,
        }
      }
  }
}

///|
#export_name("liveOutputRouteAttentionEventJson")
pub fn live_output_route_attention_event_json(
  engine : LiveOutputEngine,
  watches : LiveWatchesEngine,
  instance_id : String,
  event_json : String,
  has_latest : Bool,
  now_ms : Double,
  extra_recipients : FixedArray[String],
) -> MbtAttentionRouteEffect {
  let empty : MbtAttentionRouteEffect = {
    shouldBroadcast: false,
    recipients: [],
    frameJson: "",
  }
  let ev = match parse_json_obj(event_json) {
    Some(m) => m
    None => return empty
  }
  let container = match json_get_obj(ev, "container") {
    Some(m) => m
    None => return empty
  }
  let rec = match json_get_obj(ev, "record") {
    Some(m) => m
    None => return empty
  }
  let kind = json_get_str(container, "kind").unwrap_or("")
  let cid = json_get_str(container, "id").unwrap_or("")
  if kind == "channel" {
    let recipients = merge_unique_strings(
      live_watches_watchers(watches, cid, now_ms),
      extra_recipients,
    )
    if recipients.length() == 0 {
      return empty
    }
    let frame : Map[String, Json] = Map([])
    frame["type"] = json_str("working_presence")
    frame["channelId"] = json_str(cid)
    frame["record"] = json_obj(rec)
    return {
      shouldBroadcast: true,
      recipients,
      frameJson: json_stringify(json_obj(frame)),
    }
  }
  let host_channel_id = engine.agent_host_channels.get(instance_id).unwrap_or("")
  if host_channel_id.length() == 0 {
    return empty
  }
  let verb = json_get_str(rec, "verb").unwrap_or("")
  if verb == "idle" && has_latest {
    return empty
  }
  let recipients = merge_unique_strings(
    live_watches_watchers(watches, host_channel_id, now_ms),
    extra_recipients,
  )
  if recipients.length() == 0 {
    return empty
  }
  if verb != "idle" {
    rec["targetPageId"] = json_str(cid)
  }
  let frame : Map[String, Json] = Map([])
  frame["type"] = json_str("working_presence")
  frame["channelId"] = json_str(host_channel_id)
  frame["record"] = json_obj(rec)
  {
    shouldBroadcast: true,
    recipients,
    frameJson: json_stringify(json_obj(frame)),
  }
}

///|
#export_name("liveOutputPrePlanFrameJson")
pub fn live_output_pre_plan_frame_json(
  engine : LiveOutputEngine,
  source_json : String,
  frame_json : String,
  prev_locus_json : String,
) -> MbtLiveFramePrePlan {
  let src = parse_json_obj(source_json).unwrap_or(Map([]))
  let frm = parse_json_obj(frame_json).unwrap_or(Map([]))
  let prev_opt = if prev_locus_json.length() > 0 {
    parse_json_obj(prev_locus_json)
  } else {
    None
  }
  let instance_id = json_get_str(src, "instanceId").unwrap_or("")
  let channel_id = json_get_str(src, "channelId").unwrap_or("")
  let active_msg_id = json_get_str(src, "activeMessageId").unwrap_or("")
  let state = json_get_str(frm, "state").unwrap_or("")
  let edit_msg_id = json_get_str(frm, "editMessageId").unwrap_or("")
  let reply_msg_id = json_get_str(frm, "replyMessageId").unwrap_or("")
  let anchor_msg_id = json_get_str(frm, "anchorMessageId").unwrap_or("")
  let work_msg_id = json_get_str(frm, "workMessageId").unwrap_or("")
  let wp_block_id = match json_get_obj(frm, "workingPresence") {
    Some(wp) => json_get_str(wp, "blockId").unwrap_or("")
    None => ""
  }
  let (prev_same_channel, prev_block_id) = match prev_opt {
    None => (false, "")
    Some(prev) => {
      let c = json_get_obj(prev, "container").unwrap_or(Map([]))
      let same = json_get_str(c, "kind").unwrap_or("") == "channel" &&
        json_get_str(c, "id").unwrap_or("") == channel_id
      (same, json_get_str(prev, "blockId").unwrap_or(""))
    }
  }
  let anchor_opt = match engine.agent_anchors.get(instance_id) {
    Some(a) => if a.channel_id == channel_id { Some(a) } else { None }
    None => None
  }
  let (has_last_anchor, last_anchor_block, has_last_off, last_off, has_last_end, last_end) = match anchor_opt {
    Some(a) =>
      (true, a.block_id, a.has_char_offset, a.char_offset, a.has_char_end, a.char_end)
    None => (false, "", false, 0, false, 0)
  }
  let attention_anchor = if prev_same_channel {
    prev_block_id
  } else {
    last_anchor_block
  }
  let structural_target = if edit_msg_id.length() > 0 {
    edit_msg_id
  } else if state == "writing" && reply_msg_id.length() > 0 {
    reply_msg_id
  } else if anchor_msg_id.length() > 0 {
    anchor_msg_id
  } else if reply_msg_id.length() > 0 {
    reply_msg_id
  } else {
    ""
  }
  {
    prevSameChannel: prev_same_channel,
    attentionAnchor: attention_anchor,
    structuralTarget: structural_target,
    hasStructuralTarget: structural_target.length() > 0,
    hasWorkingPresenceBlock: wp_block_id.length() > 0,
    hasAttentionAnchor: attention_anchor.length() > 0,
    wpMatchesWorkBlock: wp_block_id.length() > 0 &&
      work_msg_id.length() > 0 &&
      wp_block_id == work_msg_id,
    wpMatchesActiveTrigger: wp_block_id.length() > 0 &&
      active_msg_id.length() > 0 &&
      wp_block_id == active_msg_id,
    isWritingFrame: state == "writing",
    hasLastAnchor: has_last_anchor,
    lastAnchorBlockId: last_anchor_block,
    hasLastCharOffset: has_last_off,
    lastCharOffset: last_off,
    hasLastCharEnd: has_last_end,
    lastCharEnd: last_end,
  }
}

///|
#export_name("liveOutputSanitizeFrameJson")
pub fn live_output_sanitize_frame_json(
  engine : LiveOutputEngine,
  source_json : String,
  frame_json : String,
  pre : MbtLiveFramePrePlan,
  target_mode : String,
  prev_verb : String,
) -> MbtLiveFrameSanitized {
  let src = parse_json_obj(source_json).unwrap_or(Map([]))
  let obj = parse_json_obj(frame_json).unwrap_or(Map([]))
  let instance_id = json_get_str(src, "instanceId").unwrap_or("")
  let channel_id = json_get_str(src, "channelId").unwrap_or("")
  let active_msg_id = json_get_str(src, "activeMessageId").unwrap_or("")
  let wp_block_id = match json_get_obj(obj, "workingPresence") {
    Some(wp) => json_get_str(wp, "blockId").unwrap_or("")
    None => ""
  }
  let work_msg_id = json_get_str(obj, "workMessageId").unwrap_or("")
  let reply_to_msg_id = json_get_str(obj, "replyToMessageId").unwrap_or("")
  let (has_phase_since, phase_since) = match json_get_num(obj, "phaseSince") {
    Some(n) => (true, n)
    None => (false, 0.0)
  }
  let explicit_target = if target_mode == "use_explicit" {
    if pre.structuralTarget.length() > 0 { pre.structuralTarget } else { wp_block_id }
  } else {
    ""
  }
  if target_mode == "keep_attention_anchor" {
    match json_get_obj(obj, "workingPresence") {
      Some(wp) => {
        if pre.attentionAnchor.length() > 0 {
          wp["blockId"] = json_str(pre.attentionAnchor)
        } else {
          wp.remove("blockId")
        }
        obj["workingPresence"] = json_obj(wp)
      }
      None => ()
    }
  }
  let has_explicit = explicit_target.length() > 0 || reply_to_msg_id.length() > 0
  let inferred_anchor = if !has_explicit {
    if pre.attentionAnchor.length() > 0 { pre.attentionAnchor } else { active_msg_id }
  } else {
    ""
  }
  if inferred_anchor.length() > 0 {
    obj["anchorMessageId"] = json_str(inferred_anchor)
  }
  let fallback_block_id = if work_msg_id.length() > 0 {
    work_msg_id
  } else if reply_to_msg_id.length() > 0 {
    reply_to_msg_id
  } else if pre.lastAnchorBlockId.length() > 0 {
    pre.lastAnchorBlockId
  } else {
    active_msg_id
  }
  let restore_offsets = !pre.prevSameChannel &&
    explicit_target.length() == 0 &&
    pre.hasLastAnchor
  let explicit_phase_since_ok = has_phase_since &&
    (!pre.prevSameChannel || prev_verb == "idle" || prev_verb == "reading")
  engine.agent_host_channels[instance_id] = channel_id
  {
    effectiveFrameJson: json_stringify(json_obj(obj)),
    explicitTarget: explicit_target,
    fallbackBlockId: fallback_block_id,
    hasRestoredCharOffset: restore_offsets && pre.hasLastCharOffset,
    restoredCharOffset: if restore_offsets && pre.hasLastCharOffset { pre.lastCharOffset } else { 0 },
    hasRestoredCharEnd: restore_offsets && pre.hasLastCharEnd,
    restoredCharEnd: if restore_offsets && pre.hasLastCharEnd { pre.lastCharEnd } else { 0 },
    hasExplicitPhaseSince: explicit_phase_since_ok,
    explicitPhaseSince: if explicit_phase_since_ok { phase_since } else { 0.0 },
  }
}

///|
#export_name("liveOutputBuildFrameAttention")
pub fn live_output_build_frame_attention(
  preserve_waiting : Bool,
  prev_same_channel : Bool,
  prev_verb : String,
  channel_id : String,
  sanitized : MbtLiveFrameSanitized,
  derived_json : String,
  now_ms : Double,
) -> MbtLiveFrameAttentionDecision {
  let derived = parse_json_obj(derived_json).unwrap_or(Map([]))
  let verb = json_get_str(derived, "verb").unwrap_or("idle")
  let keep_waiting = preserve_waiting &&
    verb == "idle" &&
    prev_same_channel &&
    prev_verb == "waiting"
  if keep_waiting {
    return { keepWaiting: true, attentionInputJson: "" }
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = json_str("focus")
  match derived.get("actor") {
    Some(actor) => out["actor"] = actor
    None => ()
  }
  let container : Map[String, Json] = Map([])
  container["kind"] = json_str("channel")
  container["id"] = json_str(channel_id)
  out["container"] = json_obj(container)
  map_set_nonempty_str(out, "blockId", sanitized.explicitTarget)
  map_set_nonempty_str(out, "fallbackBlockId", sanitized.fallbackBlockId)
  match json_get_num(derived, "charOffset") {
    Some(n) => out["charOffset"] = json_num(n)
    None =>
      map_set_opt_int(
        out,
        "charOffset",
        sanitized.hasRestoredCharOffset,
        sanitized.restoredCharOffset,
      )
  }
  match json_get_num(derived, "charEnd") {
    Some(n) => out["charEnd"] = json_num(n)
    None =>
      map_set_opt_int(
        out,
        "charEnd",
        sanitized.hasRestoredCharEnd,
        sanitized.restoredCharEnd,
      )
  }
  out["verb"] = json_str(verb)
  match json_get_str(derived, "object") {
    Some(s) => map_set_nonempty_str(out, "object", s)
    None => ()
  }
  match derived.get("waitingOn") {
    Some(Null) | None => ()
    Some(w) => out["waitingOn"] = w
  }
  map_set_opt_num(
    out,
    "explicitSince",
    sanitized.hasExplicitPhaseSince,
    sanitized.explicitPhaseSince,
  )
  out["at"] = json_num(now_ms)
  { keepWaiting: false, attentionInputJson: json_stringify(json_obj(out)) }
}

///|
#export_name("liveOutputBuildInstanceLiveJson")
pub fn live_output_build_instance_live_json(
  effective_frame_json : String,
  instance_id : String,
  actor_name : String,
  has_current_verb : Bool,
  current_verb : String,
  current_since : Double,
) -> String {
  let out = parse_json_obj(effective_frame_json).unwrap_or(Map([]))
  out["type"] = json_str("instance_live")
  out["instanceId"] = json_str(instance_id)
  map_set_nonempty_str(out, "actorName", actor_name)
  if has_current_verb && is_active_working_verb(current_verb) {
    out["phaseSince"] = json_num(current_since)
  }
  json_stringify(json_obj(out))
}

///|
#export_name("liveOutputPlanSeedResting")
pub fn live_output_plan_seed_resting(
  engine : LiveOutputEngine,
  instance_id : String,
  channel_id : String,
  actor_name : String,
  default_block_id : String,
  has_existing_stream : Bool,
  now_ms : Double,
) -> MbtAgentRestPlan {
  engine.agent_host_channels[instance_id] = channel_id
  if has_existing_stream {
    return { shouldPush: false, attentionInputJson: "" }
  }
  let matching = match engine.agent_anchors.get(instance_id) {
    Some(a) => if a.channel_id == channel_id { Some(a) } else { None }
    None => None
  }
  let block_id = match matching {
    Some(a) => a.block_id
    None => default_block_id
  }
  if block_id.length() == 0 {
    return { shouldPush: false, attentionInputJson: "" }
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = json_str("rest")
  out["actor"] = build_agent_actor_json(instance_id, actor_name)
  let container : Map[String, Json] = Map([])
  container["kind"] = json_str("channel")
  container["id"] = json_str(channel_id)
  out["container"] = json_obj(container)
  out["blockId"] = json_str(block_id)
  match matching {
    Some(a) => {
      map_set_opt_int(out, "charOffset", a.has_char_offset, a.char_offset)
      map_set_opt_int(out, "charEnd", a.has_char_end, a.char_end)
    }
    None => ()
  }
  out["at"] = json_num(now_ms)
  { shouldPush: true, attentionInputJson: json_stringify(json_obj(out)) }
}

///|
#export_name("liveOutputPlanClearAgent")
pub fn live_output_plan_clear_agent(
  engine : LiveOutputEngine,
  instance_id : String,
  channel_id : String,
  preserve_resting : Bool,
  has_prev_locus : Bool,
  prev_container_kind : String,
  prev_container_id : String,
  now_ms : Double,
) -> MbtAgentRestPlan {
  let out : Map[String, Json] = Map([])
  let container : Map[String, Json] = Map([])
  container["kind"] = json_str("channel")
  container["id"] = json_str(channel_id)
  out["container"] = json_obj(container)
  out["at"] = json_num(now_ms)
  if !preserve_resting {
    out["kind"] = json_str("leave")
    return { shouldPush: true, attentionInputJson: json_stringify(json_obj(out)) }
  }
  out["kind"] = json_str("rest")
  let returning_from_host_page = has_prev_locus &&
    prev_container_kind == "page" &&
    engine.agent_host_channels.get(instance_id).unwrap_or("") == channel_id
  if returning_from_host_page {
    out["allowCrossContainerReturn"] = json_bool(true)
  }
  let prev_same_channel = has_prev_locus &&
    prev_container_kind == "channel" &&
    prev_container_id == channel_id
  if !prev_same_channel {
    match engine.agent_anchors.get(instance_id) {
      Some(a) =>
        if a.channel_id == channel_id {
          out["blockId"] = json_str(a.block_id)
          map_set_opt_int(out, "charOffset", a.has_char_offset, a.char_offset)
          map_set_opt_int(out, "charEnd", a.has_char_end, a.char_end)
        }
      None => ()
    }
  }
  { shouldPush: true, attentionInputJson: json_stringify(json_obj(out)) }
}

///|
#export_name("liveOutputPlanHydrateAttention")
pub fn live_output_plan_hydrate_attention(
  entries_json : FixedArray[String],
  parsed_records_json : FixedArray[String],
  has_live_filter : Bool,
  live_instance_ids : FixedArray[String],
) -> MbtHydrateAttentionPlan {
  let items : Array[MbtHydrateAttentionItem] = []
  let mut pruned = false
  let mut restored = 0
  let live_set : Map[String, Bool] = Map([])
  if has_live_filter {
    for i = 0; i < live_instance_ids.length(); i = i + 1 {
      live_set[live_instance_ids[i]] = true
    }
  }
  let count = if entries_json.length() < parsed_records_json.length() {
    entries_json.length()
  } else {
    parsed_records_json.length()
  }
  for i = 0; i < count; i = i + 1 {
    if restored >= MAX_STORED_AGENT_ATTENTION_LIMIT {
      pruned = true
      break
    }
    let entry_obj = match parse_json_obj(entries_json[i]) {
      Some(m) => m
      None => {
        pruned = true
        continue
      }
    }
    let container_obj = match json_get_obj(entry_obj, "container") {
      Some(m) => m
      None => {
        pruned = true
        continue
      }
    }
    let kind = json_get_str(container_obj, "kind").unwrap_or("")
    let container_id = json_get_str(container_obj, "id").unwrap_or("")
    if (kind != "channel" && kind != "page") ||
      !bounded_text_str(container_id, LIVE_CHANNEL_ID_MAX_CHARS) {
      pruned = true
      continue
    }
    let rec_obj = match parse_json_obj(parsed_records_json[i]) {
      Some(m) => m
      None => {
        pruned = true
        continue
      }
    }
    let actor_obj = match json_get_obj(rec_obj, "actor") {
      Some(m) => m
      None => {
        pruned = true
        continue
      }
    }
    let actor_kind = json_get_str(actor_obj, "kind").unwrap_or("")
    let actor_id = json_get_str(actor_obj, "id").unwrap_or("")
    if actor_kind != "agent" || actor_id.length() == 0 {
      pruned = true
      continue
    }
    if has_live_filter && !live_set.contains(actor_id) {
      pruned = true
      continue
    }
    let verb = json_get_str(rec_obj, "verb").unwrap_or("idle")
    let block_id = json_get_str(rec_obj, "blockId").unwrap_or("")
    let since = json_get_num(rec_obj, "since").unwrap_or(0.0)
    if verb == "idle" && block_id.length() == 0 {
      pruned = true
      continue
    }
    let inp : Map[String, Json] = Map([])
    inp["actor"] = json_obj(actor_obj)
    let container : Map[String, Json] = Map([])
    container["kind"] = json_str(kind)
    container["id"] = json_str(container_id)
    inp["container"] = json_obj(container)
    match json_get_num(rec_obj, "charOffset") {
      Some(n) => inp["charOffset"] = json_num(n)
      None => ()
    }
    match json_get_num(rec_obj, "charEnd") {
      Some(n) => inp["charEnd"] = json_num(n)
      None => ()
    }
    inp["at"] = json_num(since)
    if verb == "idle" {
      inp["kind"] = json_str("rest")
      inp["blockId"] = json_str(block_id)
    } else {
      inp["kind"] = json_str("focus")
      map_set_nonempty_str(inp, "blockId", block_id)
      inp["verb"] = json_str(verb)
      match json_get_str(rec_obj, "object") {
        Some(s) => map_set_nonempty_str(inp, "object", s)
        None => ()
      }
      match rec_obj.get("waitingOn") {
        Some(Null) | None => ()
        Some(w) => inp["waitingOn"] = w
      }
      inp["explicitSince"] = json_num(since)
    }
    items.push({
      instanceId: actor_id,
      hostChannelId: if kind == "channel" { container_id } else { "" },
      attentionInputJson: json_stringify(json_obj(inp)),
    })
    restored = restored + 1
  }
  { pruned, items: FixedArray::from_array(items) }
}

///|
#export_name("liveOutputRecordDrop")
pub fn live_output_record_drop(
  engine : LiveOutputEngine,
  reason : String,
  now_ms : Double,
) -> MbtDropReportEffect {
  if reason == "wrongChannel" {
    engine.dropped_wrong_channel = engine.dropped_wrong_channel + 1
  } else {
    engine.dropped_invalid = engine.dropped_invalid + 1
  }
  if now_ms - engine.drops_reported_at < DROP_REPORT_INTERVAL_LIMIT_MS {
    return { shouldReport: false, wrongChannel: 0, invalid: 0 }
  }
  engine.drops_reported_at = now_ms
  let wrong_channel = engine.dropped_wrong_channel
  let invalid = engine.dropped_invalid
  engine.dropped_wrong_channel = 0
  engine.dropped_invalid = 0
  { shouldReport: true, wrongChannel: wrong_channel, invalid }
}

///|
#export_name("liveOutputBuildAgentFocusJson")
pub fn live_output_build_agent_focus_json(
  engine : LiveOutputEngine,
  instance_id : String,
  actor_name : String,
  container_kind : String,
  container_id : String,
  host_channel_id : String,
  block_id : String,
  has_char_offset : Bool,
  char_offset : Int,
  has_char_end : Bool,
  char_end : Int,
  verb : String,
  object_str : String,
  now_ms : Double,
) -> String {
  if container_id.length() == 0 {
    return ""
  }
  if host_channel_id.length() > 0 {
    engine.agent_host_channels[instance_id] = host_channel_id
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = json_str("focus")
  out["actor"] = build_agent_actor_json(instance_id, actor_name)
  let container : Map[String, Json] = Map([])
  container["kind"] = json_str(if container_kind.length() > 0 { container_kind } else { "channel" })
  container["id"] = json_str(container_id)
  out["container"] = json_obj(container)
  out["blockId"] = json_str(block_id)
  map_set_opt_int(out, "charOffset", has_char_offset, char_offset)
  map_set_opt_int(out, "charEnd", has_char_end, char_end)
  out["verb"] = json_str(verb)
  map_set_nonempty_str(out, "object", object_str)
  out["softRead"] = json_bool(verb == "reading")
  out["at"] = json_num(now_ms)
  json_stringify(json_obj(out))
}

///|
#export_name("liveOutputMergeRecipients")
pub fn live_output_merge_recipients(
  watchers : FixedArray[String],
  extra : FixedArray[String],
) -> FixedArray[String] {
  merge_unique_strings(watchers, extra)
}
