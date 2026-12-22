///|
/// Effect-as-Data state machine for `PostgresAgentInstancePort` block streams:
/// - Active stream tracking per Instance (`activeBlockStreams`)
/// - Bounded monotonic `liveRev` watermark ring (`lastBlockStreamLiveRev`, cap 512)
/// - Open / Delta (with DO eviction self-heal reopen) / Close (guards + DO recovery) / Abort / Disconnect release

///|
const MAX_TRACKED_BLOCK_STREAM_REVS_LIMIT : Int = 512

///|
priv struct TrackedBlockStreamEntry {
  channel_id : String
  block_id : String
  mode : String
  author_label : String
  placement_json : String
  from_json : String
  has_since : Bool
  since : Double
  has_base_body : Bool
  base_body : String
  has_expected_entity_version : Bool
  expected_entity_version : Int
  principal_json : String
  mut streamed_text : String
  mut last_seq : Int
  mut last_live_rev : Int
  mut mirror_complete : Bool
}

///|
/// Opaque block stream registry owned by `PostgresAgentInstancePort`.
pub struct BlockStreamRegistry {
  priv active : Map[String, Map[String, TrackedBlockStreamEntry]]
  priv last_live_revs : Map[String, Int]
  priv live_rev_order : Array[String]
}

///|
pub(all) struct MbtBlockStreamOpenPrep {
  minLiveRev : Int
  hasSince : Bool
  since : Double
}

///|
pub(all) struct MbtBlockStreamOpenCommitInput {
  instanceId : String
  channelId : String
  blockId : String
  mode : String
  authorLabel : String
  placementJson : String
  fromJson : String
  hasSince : Bool
  since : Double
  hasBaseBody : Bool
  baseBody : String
  hasExpectedEntityVersion : Bool
  expectedEntityVersion : Int
  principalJson : String
  initialText : String
  hasStateFrameLiveRev : Bool
  stateFrameLiveRev : Int
  minLiveRev : Int
  maxBodyBytes : Int
}

///|
pub(all) struct MbtBlockStreamDeltaInput {
  instanceId : String
  channelId : String
  blockId : String
  seq : Int
  appendText : String
  resOk : Bool
  resDuplicate : Bool
  resCode : String
  hasStateFrame : Bool
  stateFrameLiveRev : Int
  maxBodyBytes : Int
}

///|
pub(all) struct MbtBlockStreamDeltaEffect {
  action : String
  reopenChannelId : String
  reopenBlockId : String
  reopenAuthorLabel : String
  reopenMode : String
  reopenInitialText : String
  reopenInitialSeq : Int
  hasBaseBody : Bool
  reopenBaseBody : String
  hasExpectedEntityVersion : Bool
  reopenExpectedEntityVersion : Int
  reopenPlacementJson : String
  reopenFromJson : String
  hasSince : Bool
  reopenSince : Double
  reopenMinLiveRev : Int
  reopenPrincipalJson : String
}

///|
pub(all) struct MbtBlockStreamCloseGuard {
  allowed : Bool
  code : String
  error : String
}

///|
pub(all) struct MbtBlockStreamCloseRecovery {
  shouldReopen : Bool
  channelId : String
  blockId : String
  authorLabel : String
  mode : String
  initialText : String
  hasBaseBody : Bool
  baseBody : String
  hasExpectedEntityVersion : Bool
  expectedEntityVersion : Int
  placementJson : String
  fromJson : String
  hasSince : Bool
  since : Double
  minLiveRev : Int
  principalJson : String
}

///|
pub(all) struct MbtBlockStreamCloseFinish {
  cancelDisconnectAbort : Bool
  recoverStallNotice : Bool
  publishStateFrame : Bool
}

///|
pub(all) struct MbtTrackedStreamRef {
  channelId : String
  blockId : String
}

///|
pub(all) struct MbtBlockStreamResultInput {
  requestId : String
  channelId : String
  blockId : String
  action : String
  ok : Bool
  hasEntityVersion : Bool
  entityVersion : Int
  hasSequence : Bool
  sequence : Int
  hasBody : Bool
  body : String
  hasNotice : Bool
  notice : String
  code : String
  error : String
}

///|
#export_name("blockStreamRegistryCreate")
pub fn block_stream_registry_create() -> BlockStreamRegistry {
  { active: Map([]), last_live_revs: Map([]), live_rev_order: [] }
}

///|
fn record_live_rev_internal(
  reg : BlockStreamRegistry,
  block_id : String,
  live_rev : Int,
) -> Unit {
  if live_rev < 1 {
    return
  }
  let prev = reg.last_live_revs.get(block_id).unwrap_or(0)
  if live_rev <= prev {
    return
  }
  let is_new = !reg.last_live_revs.contains(block_id)
  if is_new && reg.last_live_revs.length() >= MAX_TRACKED_BLOCK_STREAM_REVS_LIMIT &&
    reg.live_rev_order.length() > 0 {
    let oldest = reg.live_rev_order.remove(0)
    reg.last_live_revs.remove(oldest)
  }
  reg.last_live_revs[block_id] = live_rev
  if is_new {
    reg.live_rev_order.push(block_id)
  }
}

///|
#export_name("blockStreamRecordLiveRev")
pub fn block_stream_record_live_rev(
  reg : BlockStreamRegistry,
  block_id : String,
  live_rev : Int,
) -> Unit {
  record_live_rev_internal(reg, block_id, live_rev)
}

///|
#export_name("blockStreamHasActive")
pub fn block_stream_has_active(
  reg : BlockStreamRegistry,
  instance_id : String,
) -> Bool {
  reg.active.contains(instance_id)
}

///|
#export_name("blockStreamPrepareOpen")
pub fn block_stream_prepare_open(
  reg : BlockStreamRegistry,
  instance_id : String,
  block_id : String,
  mode : String,
  now_ms : Double,
) -> MbtBlockStreamOpenPrep {
  let existing_opt = match reg.active.get(instance_id) {
    Some(m) => m.get(block_id)
    None => None
  }
  let existing_rev = match existing_opt {
    Some(e) => e.last_live_rev
    None => 0
  }
  let last_rev = reg.last_live_revs.get(block_id).unwrap_or(0)
  let min_rev = if existing_rev > last_rev { existing_rev } else { last_rev }
  let (has_since, since) = if mode == "create" {
    match existing_opt {
      Some(e) => if e.has_since { (true, e.since) } else { (true, now_ms) }
      None => (true, now_ms)
    }
  } else {
    (false, 0.0)
  }
  { minLiveRev: min_rev, hasSince: has_since, since }
}

///|
#export_name("blockStreamCommitOpen")
pub fn block_stream_commit_open(
  reg : BlockStreamRegistry,
  input : MbtBlockStreamOpenCommitInput,
) -> Unit {
  let streams = match reg.active.get(input.instanceId) {
    Some(m) => m
    None => {
      let created : Map[String, TrackedBlockStreamEntry] = Map([])
      reg.active[input.instanceId] = created
      created
    }
  }
  let live_rev = if input.hasStateFrameLiveRev {
    input.stateFrameLiveRev
  } else {
    input.minLiveRev + 1
  }
  streams[input.blockId] = {
    channel_id: input.channelId,
    block_id: input.blockId,
    mode: input.mode,
    author_label: input.authorLabel,
    placement_json: input.placementJson,
    from_json: input.fromJson,
    has_since: input.hasSince,
    since: input.since,
    has_base_body: input.hasBaseBody,
    base_body: input.baseBody,
    has_expected_entity_version: input.hasExpectedEntityVersion,
    expected_entity_version: input.expectedEntityVersion,
    principal_json: input.principalJson,
    streamed_text: input.initialText,
    last_seq: 0,
    last_live_rev: live_rev,
    mirror_complete: utf8_byte_length(input.initialText) <= input.maxBodyBytes,
  }
  record_live_rev_internal(reg, input.blockId, live_rev)
}

///|
fn empty_delta_effect(action : String) -> MbtBlockStreamDeltaEffect {
  {
    action,
    reopenChannelId: "",
    reopenBlockId: "",
    reopenAuthorLabel: "",
    reopenMode: "",
    reopenInitialText: "",
    reopenInitialSeq: 0,
    hasBaseBody: false,
    reopenBaseBody: "",
    hasExpectedEntityVersion: false,
    reopenExpectedEntityVersion: 0,
    reopenPlacementJson: "",
    reopenFromJson: "",
    hasSince: false,
    reopenSince: 0.0,
    reopenMinLiveRev: 0,
    reopenPrincipalJson: "",
  }
}

///|
#export_name("blockStreamHandleDeltaResult")
pub fn block_stream_handle_delta_result(
  reg : BlockStreamRegistry,
  input : MbtBlockStreamDeltaInput,
) -> MbtBlockStreamDeltaEffect {
  let tracked_opt = match reg.active.get(input.instanceId) {
    Some(m) => m.get(input.blockId)
    None => None
  }
  if input.resOk && !input.resDuplicate && input.hasStateFrame {
    match tracked_opt {
      Some(tracked) =>
        if input.seq > tracked.last_seq {
          tracked.last_seq = input.seq
          if tracked.mirror_complete {
            let next_text = tracked.streamed_text + input.appendText
            if utf8_byte_length(next_text) <= input.maxBodyBytes {
              tracked.streamed_text = next_text
            } else {
              tracked.mirror_complete = false
            }
          }
          if input.stateFrameLiveRev > tracked.last_live_rev {
            tracked.last_live_rev = input.stateFrameLiveRev
          }
        }
      None => ()
    }
    record_live_rev_internal(reg, input.blockId, input.stateFrameLiveRev)
    return empty_delta_effect("publish")
  }
  if !input.resOk && input.resCode == "block_stream_not_open" {
    match tracked_opt {
      Some(tracked) =>
        if tracked.channel_id == input.channelId &&
          tracked.mirror_complete &&
          input.seq == tracked.last_seq + 1 {
          let next_text = tracked.streamed_text + input.appendText
          if utf8_byte_length(next_text) <= input.maxBodyBytes {
            let last_rev = reg.last_live_revs.get(input.blockId).unwrap_or(0)
            let min_rev = if tracked.last_live_rev > last_rev {
              tracked.last_live_rev
            } else {
              last_rev
            }
            return {
              action: "reopen",
              reopenChannelId: tracked.channel_id,
              reopenBlockId: tracked.block_id,
              reopenAuthorLabel: tracked.author_label,
              reopenMode: tracked.mode,
              reopenInitialText: next_text,
              reopenInitialSeq: input.seq,
              hasBaseBody: tracked.has_base_body,
              reopenBaseBody: tracked.base_body,
              hasExpectedEntityVersion: tracked.has_expected_entity_version,
              reopenExpectedEntityVersion: tracked.expected_entity_version,
              reopenPlacementJson: tracked.placement_json,
              reopenFromJson: tracked.from_json,
              hasSince: tracked.has_since,
              reopenSince: tracked.since,
              reopenMinLiveRev: min_rev,
              reopenPrincipalJson: tracked.principal_json,
            }
          }
        }
      None => ()
    }
  }
  empty_delta_effect("none")
}

///|
#export_name("blockStreamCommitDeltaReopen")
pub fn block_stream_commit_delta_reopen(
  reg : BlockStreamRegistry,
  instance_id : String,
  block_id : String,
  next_text : String,
  seq : Int,
  has_live_rev : Bool,
  live_rev : Int,
  min_live_rev : Int,
) -> Unit {
  let next_rev = if has_live_rev { live_rev } else { min_live_rev + 1 }
  match reg.active.get(instance_id) {
    Some(m) =>
      match m.get(block_id) {
        Some(tracked) => {
          tracked.streamed_text = next_text
          tracked.last_seq = seq
          if next_rev > tracked.last_live_rev {
            tracked.last_live_rev = next_rev
          }
        }
        None => ()
      }
    None => ()
  }
  record_live_rev_internal(reg, block_id, next_rev)
}

///|
#export_name("blockStreamCheckCloseGuards")
pub fn block_stream_check_close_guards(
  has_final_body : Bool,
  has_raw_say_marker : Bool,
  launch_is_true : Bool,
  summon_mention_count : Int,
) -> MbtBlockStreamCloseGuard {
  if has_final_body && has_raw_say_marker {
    return {
      allowed: false,
      code: "raw_say_marker_in_message_body",
      error: "Refusing raw ⟦say⟧ reply markers in message body",
    }
  }
  if !launch_is_true && has_final_body && summon_mention_count > 0 {
    return {
      allowed: false,
      code: "agent_instance_required",
      error: "Mention an existing @agent:N instance or pass launch to start a new Agent",
    }
  }
  { allowed: true, code: "", error: "" }
}

///|
#export_name("blockStreamPrepareCloseRecovery")
pub fn block_stream_prepare_close_recovery(
  reg : BlockStreamRegistry,
  instance_id : String,
  block_id : String,
  channel_id : String,
  res_ok : Bool,
  res_code : String,
  has_final_body : Bool,
  final_body : String,
  max_body_bytes : Int,
) -> MbtBlockStreamCloseRecovery {
  let none_res : MbtBlockStreamCloseRecovery = {
    shouldReopen: false,
    channelId: "",
    blockId: "",
    authorLabel: "",
    mode: "",
    initialText: "",
    hasBaseBody: false,
    baseBody: "",
    hasExpectedEntityVersion: false,
    expectedEntityVersion: 0,
    placementJson: "",
    fromJson: "",
    hasSince: false,
    since: 0.0,
    minLiveRev: 0,
    principalJson: "",
  }
  if res_ok || res_code != "block_stream_not_open" {
    return none_res
  }
  let tracked = match reg.active.get(instance_id) {
    Some(m) =>
      match m.get(block_id) {
        Some(t) => t
        None => return none_res
      }
    None => return none_res
  }
  if tracked.channel_id != channel_id {
    return none_res
  }
  let recovery_body = if has_final_body {
    final_body
  } else if tracked.mirror_complete {
    tracked.streamed_text
  } else {
    return none_res
  }
  if utf8_byte_length(recovery_body) > max_body_bytes {
    return none_res
  }
  let last_rev = reg.last_live_revs.get(block_id).unwrap_or(0)
  let min_rev = if tracked.last_live_rev > last_rev {
    tracked.last_live_rev
  } else {
    last_rev
  }
  {
    shouldReopen: true,
    channelId: tracked.channel_id,
    blockId: tracked.block_id,
    authorLabel: tracked.author_label,
    mode: tracked.mode,
    initialText: recovery_body,
    hasBaseBody: tracked.has_base_body,
    baseBody: tracked.base_body,
    hasExpectedEntityVersion: tracked.has_expected_entity_version,
    expectedEntityVersion: tracked.expected_entity_version,
    placementJson: tracked.placement_json,
    fromJson: tracked.from_json,
    hasSince: tracked.has_since,
    since: tracked.since,
    minLiveRev: min_rev,
    principalJson: tracked.principal_json,
  }
}

///|
#export_name("blockStreamUntrack")
pub fn block_stream_untrack(
  reg : BlockStreamRegistry,
  instance_id : String,
  block_id : String,
) -> Bool {
  match reg.active.get(instance_id) {
    None => false
    Some(streams) => {
      streams.remove(block_id)
      if streams.length() == 0 {
        reg.active.remove(instance_id)
        true
      } else {
        false
      }
    }
  }
}

///|
#export_name("blockStreamFinishClose")
pub fn block_stream_finish_close(
  reg : BlockStreamRegistry,
  instance_id : String,
  block_id : String,
  ok : Bool,
  code : String,
  has_state_frame : Bool,
  state_frame_live_rev : Int,
) -> MbtBlockStreamCloseFinish {
  let cancel_abort = if code != "block_stream_prefix_mismatch" {
    block_stream_untrack(reg, instance_id, block_id)
  } else {
    false
  }
  if ok {
    reg.last_live_revs.remove(block_id)
  } else if has_state_frame {
    record_live_rev_internal(reg, block_id, state_frame_live_rev)
  }
  {
    cancelDisconnectAbort: cancel_abort,
    recoverStallNotice: ok,
    publishStateFrame: has_state_frame,
  }
}

///|
#export_name("blockStreamTakeAllForInstance")
pub fn block_stream_take_all_for_instance(
  reg : BlockStreamRegistry,
  instance_id : String,
) -> FixedArray[MbtTrackedStreamRef] {
  let streams = match reg.active.get(instance_id) {
    Some(m) => m
    None => return []
  }
  reg.active.remove(instance_id)
  let out : Array[MbtTrackedStreamRef] = []
  for _, tracked in streams {
    out.push({ channelId: tracked.channel_id, blockId: tracked.block_id })
  }
  FixedArray::from_array(out)
}

///|
#export_name("buildBlockStreamResultJson")
pub fn build_block_stream_result_json(
  input : MbtBlockStreamResultInput,
) -> String {
  let out : Map[String, Json] = Map([])
  out["type"] = json_str("block_stream_result")
  map_set_nonempty_str(out, "requestId", input.requestId)
  out["channelId"] = json_str(input.channelId)
  out["blockId"] = json_str(input.blockId)
  out["action"] = json_str(input.action)
  out["ok"] = json_bool(input.ok)
  map_set_opt_int(out, "entityVersion", input.hasEntityVersion, input.entityVersion)
  map_set_opt_int(out, "sequence", input.hasSequence, input.sequence)
  if input.hasBody {
    out["body"] = json_str(input.body)
  }
  if input.hasNotice {
    out["notice"] = json_str(input.notice)
  }
  map_set_nonempty_str(out, "code", input.code)
  map_set_nonempty_str(out, "error", input.error)
  json_stringify(json_obj(out))
}

///|
#export_name("agentStreamAuthorLabel")
pub fn agent_stream_author_label(
  agent_name : String,
  channel_instance_id : String,
) -> String {
  if channel_instance_id.length() > 0 {
    agent_name + ":" + channel_instance_id
  } else {
    agent_name
  }
}

///|
#export_name("buildAgentStreamSenderJson")
pub fn build_agent_stream_sender_json(
  agent_id : String,
  agent_name : String,
  owner_user_id : String,
  instance_id : String,
  channel_instance_id : String,
  git_branch : String,
  model : String,
  effort : String,
) -> String {
  let out : Map[String, Json] = Map([])
  out["kind"] = json_str("agent")
  out["identityId"] = json_str(agent_id)
  out["label"] = json_str(agent_name)
  out["agentName"] = json_str(agent_name)
  out["userId"] = json_str(owner_user_id)
  out["email"] = json_str("")
  out["instanceId"] = json_str(instance_id)
  map_set_nonempty_str(out, "channelInstanceId", channel_instance_id)
  map_set_nonempty_str(out, "gitBranch", git_branch)
  map_set_nonempty_str(out, "model", model)
  map_set_nonempty_str(out, "effort", effort)
  json_stringify(json_obj(out))
}
