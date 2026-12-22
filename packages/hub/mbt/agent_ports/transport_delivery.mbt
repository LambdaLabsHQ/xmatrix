///|
/// Effect-as-Data planners, validators, and state machines for
/// `agent-instance-port.ts` delivery, binding validation, edit-wake dedup,
/// inline join parsing, and connection fencing.

///|
const MAX_EDIT_WAKE_TRACKED_KEYS : Int = 256

///|
const MAX_INLINE_EDITED_VERSIONS : Int = 256

///|
const MAX_INLINE_EDITED_VERSION_KEY_LEN : Int = 300

///|
/// Per-socket edit-wake version deduplication tracker (bounded FIFO to 256 keys).
pub struct EditWakeTracker {
  priv seen : Map[String, Int]
  priv order : Array[String]
}

///|
pub(all) struct MbtRunBindingCheckInput {
  token : String
  identityId : String
  name : String
  ctxRunId : String
  ctxExecutionKey : String
  ctxAutoJoinChannelId : String
  ctxMachineId : String
  principalAgentId : String
  principalAgentName : String
  principalRunId : String
  principalExecutionKey : String
  principalChannelId : String
  principalMachineId : String
  runRunId : String
  runAgentId : String
  runExecutionKey : String
  runChannelId : String
  runMachineId : String
  runInstanceId : String
  runStatus : String
  runInstanceStatus : String
}

///|
pub(all) struct MbtPrincipalFields {
  ownerUserId : String
  agentId : String
  agentName : String
  spaceId : String
  runId : String
  executionKey : String
  channelId : String
  machineId : String
}

///|
pub(all) struct MbtBindingValidationResult {
  ok : Bool
  source : String
  field : String
}

///|
pub(all) struct MbtLiveRunVersion {
  instanceId : String
  hasConnectionVersion : Bool
  connectionVersion : Int
}

///|
pub(all) struct MbtInlineJoinParseInput {
  rawJson : String
  editedAfterDateValid : Bool
  cursorEditedAtDateValid : Bool
  cursorEditedAtIso : String
}

///|
pub(all) struct MbtInlineJoinParseResult {
  valid : Bool
  joinJson : String
  fallbackRequestId : String
}

///|
pub(all) struct MbtCatchupFrameMeta {
  frameType : String
  hasEditedAt : Bool
  hasWakeEntityVersion : Bool
  wakeEntityVersion : Int
  hasMsgEntityVersion : Bool
  msgEntityVersion : Int
  channelId : String
  messageId : String
  hasPendingEditCatchupCount : Bool
}

///|
pub(all) struct MbtCatchupDedupDecision {
  keepFlags : FixedArray[Bool]
  updateFirstJoinedCount : Bool
  newPendingEditCatchupCount : Int
}

///|
pub(all) struct MbtFanoutSessionMeta {
  index : Int
  channelId : String
  instanceId : String
  agentId : String
  agentName : String
  channelInstanceId : String
  instanceStatus : String
  runtimeStatus : String
  lastSeenAt : String
  connectedAt : String
  defaultDeliveryIntent : String
  defaultRequestsInterrupt : Bool
  defaultMaySteer : Bool
  addressesRecipient : Bool
}

///|
pub(all) struct MbtFanoutPlanInput {
  channelId : String
  isUpdate : Bool
  fromKind : String
  fromInstanceId : String
  fromAgentId : String
  fromIdentityId : String
  hasEditedBy : Bool
  editedByKind : String
  editedByInstanceId : String
  editedByAgentId : String
  editedByIdentityId : String
  relayRequesterInstanceId : String
  relayReplierInstanceId : String
  isQuiet : Bool
  isSpaceLiveSource : Bool
  hasWakeSubscribers : Bool
  wakeSubscriberInstanceIds : FixedArray[String]
  hasAttentionTargets : Bool
  attentionTargetInstanceIds : FixedArray[String]
  wakeAllLiveAgents : Bool
  wakeOnlyTargetedSubscribers : Bool
  sessions : FixedArray[MbtFanoutSessionMeta]
}

///|
pub(all) struct MbtFanoutRecipientPlan {
  sessionIndex : Int
  instanceId : String
  agentId : String
  agentName : String
  channelInstanceId : String
  actorName : String
  effectiveStatus : String
  lastSeenAt : String
  connectedAt : String
  isUpdate : Bool
  shouldWakeOnUpdate : Bool
  deliveryIntent : String
  targetedWork : Bool
  interruptRequested : Bool
  steerAllowed : Bool
  cancelsActiveTurn : Bool
  explicitlyAddressed : Bool
  emitAttentionOnWork : Bool
}

///|
pub(all) struct MbtDocWindowRecipientsInput {
  channelId : String
  isUpdate : Bool
  wakeAllLiveAgents : Bool
  wakeOnlyTargetedSubscribers : Bool
  hasWakeSubscribers : Bool
  wakeSubscriberInstanceIds : FixedArray[String]
  fromKind : String
  fromInstanceId : String
  fromAgentId : String
  fromIdentityId : String
  hasEditedBy : Bool
  editedByKind : String
  editedByInstanceId : String
  editedByAgentId : String
  editedByIdentityId : String
  sessions : FixedArray[MbtFanoutSessionMeta]
}

///|
#export_name("editWakeTrackerCreate")
pub fn edit_wake_tracker_create() -> EditWakeTracker {
  { seen: Map([]), order: [] }
}

///|
#export_name("editWakeTrackerAccept")
pub fn edit_wake_tracker_accept(
  tracker : EditWakeTracker,
  has_edited_at : Bool,
  has_wake_version : Bool,
  wake_version : Int,
  has_msg_version : Bool,
  msg_version : Int,
  channel_id : String,
  message_id : String,
) -> Bool {
  if !has_edited_at {
    return true
  }
  let version = if has_wake_version && wake_version >= 1 {
    wake_version
  } else if has_msg_version && msg_version >= 1 {
    msg_version
  } else {
    return true
  }
  let key = channel_id + "\u{0000}" + message_id
  match tracker.seen.get(key) {
    Some(prev) => if version <= prev { return false }
    None => ()
  }
  let is_new = !tracker.seen.contains(key)
  tracker.seen[key] = version
  if is_new {
    tracker.order.push(key)
  }
  if tracker.seen.length() > MAX_EDIT_WAKE_TRACKED_KEYS && tracker.order.length() > 0 {
    let oldest = tracker.order.remove(0)
    tracker.seen.remove(oldest)
  }
  true
}

///|
#export_name("planCatchupEditDedup")
pub fn plan_catchup_edit_dedup(
  tracker : EditWakeTracker,
  frames : FixedArray[MbtCatchupFrameMeta],
) -> MbtCatchupDedupDecision {
  let len = frames.length()
  let keep = FixedArray::make(len, false)
  let mut first_kept_idx = -1
  let mut remaining_edit_frames = 0
  for i = 0; i < len; i = i + 1 {
    let f = frames[i]
    let kept = if f.frameType != "channel_message_received" {
      true
    } else {
      edit_wake_tracker_accept(
        tracker,
        f.hasEditedAt,
        f.hasWakeEntityVersion,
        f.wakeEntityVersion,
        f.hasMsgEntityVersion,
        f.msgEntityVersion,
        f.channelId,
        f.messageId,
      )
    }
    keep[i] = kept
    if kept {
      if first_kept_idx < 0 {
        first_kept_idx = i
      }
      if f.frameType == "channel_message_updated" ||
        (f.frameType == "channel_message_received" && f.hasEditedAt) {
        remaining_edit_frames = remaining_edit_frames + 1
      }
    }
  }
  let update_first = first_kept_idx >= 0 &&
    frames[first_kept_idx].frameType == "channel_joined" &&
    frames[first_kept_idx].hasPendingEditCatchupCount
  {
    keepFlags: keep,
    updateFirstJoinedCount: update_first,
    newPendingEditCatchupCount: remaining_edit_frames,
  }
}

///|
#export_name("classifyInboundFrameLane")
pub fn classify_inbound_frame_lane(frame_type : String) -> String {
  if frame_type == "block_stream_open" ||
    frame_type == "block_stream_delta" ||
    frame_type == "live_output" {
    "preview"
  } else if frame_type == "channel_activity" || frame_type == "presence_update" {
    "report"
  } else {
    "ordered"
  }
}

///|
#export_name("shouldIgnoreDispatchFrame")
pub fn should_ignore_dispatch_frame(
  msg_type : String,
  event_type : String,
) -> Bool {
  msg_type == "event_publish" && event_type == "llm_trace"
}

///|
#export_name("agentInstanceHasLiveReplacement")
pub fn agent_instance_has_live_replacement(
  live_instance_ids : FixedArray[String],
  target_instance_id : String,
) -> Bool {
  let id = trim_js(target_instance_id)
  if id.length() == 0 {
    return false
  }
  for i = 0; i < live_instance_ids.length(); i = i + 1 {
    if live_instance_ids[i] == id {
      return true
    }
  }
  false
}

///|
#export_name("hasNewerConnection")
pub fn has_newer_connection(
  live_runs : FixedArray[MbtLiveRunVersion],
  target_instance_id : String,
  has_conn_ver : Bool,
  conn_ver : Int,
) -> Bool {
  for i = 0; i < live_runs.length(); i = i + 1 {
    let live = live_runs[i]
    if live.instanceId == target_instance_id && live.hasConnectionVersion {
      if !has_conn_ver || live.connectionVersion > conn_ver {
        return true
      }
    }
  }
  false
}

///|
#export_name("sameTraceHostSession")
pub fn same_trace_host_session(
  left_instance_id : String,
  left_machine_id : String,
  right_instance_id : String,
  right_machine_id : String,
) -> Bool {
  left_instance_id == right_instance_id && left_machine_id == right_machine_id
}

///|
#export_name("agentInstanceMentionTarget")
pub fn agent_instance_mention_target(
  agent_name : String,
  channel_instance_id : String,
) -> String {
  let name = if agent_name.length() > 0 { agent_name } else { "agent" }
  let ord = if channel_instance_id.length() > 0 { channel_instance_id } else { "1" }
  name + ":" + ord
}

///|
#export_name("validateRunBindingJson")
pub fn validate_run_binding_json(
  message_json : String,
  auth_json : String,
) -> MbtBindingValidationResult {
  let msg = parse_json_obj(message_json).unwrap_or(Map([]))
  let ctx = json_get_obj(msg, "runContext").unwrap_or(Map([]))
  let auth = parse_json_obj(auth_json).unwrap_or(Map([]))
  let principal = json_get_obj(auth, "principal").unwrap_or(Map([]))
  let run = json_get_obj(auth, "run").unwrap_or(Map([]))
  validate_run_binding({
    token: json_get_str(msg, "token").unwrap_or(""),
    identityId: json_get_str(msg, "identityId").unwrap_or(""),
    name: json_get_str(msg, "name").unwrap_or(""),
    ctxRunId: json_get_str(ctx, "runId").unwrap_or(""),
    ctxExecutionKey: json_get_str(ctx, "executionKey").unwrap_or(""),
    ctxAutoJoinChannelId: json_get_str(ctx, "autoJoinChannelId").unwrap_or(""),
    ctxMachineId: json_get_str(ctx, "machineId").unwrap_or(""),
    principalAgentId: json_get_str(principal, "agentId").unwrap_or(""),
    principalAgentName: json_get_str(principal, "agentName").unwrap_or(""),
    principalRunId: json_get_str(principal, "runId").unwrap_or(""),
    principalExecutionKey: json_get_str(principal, "executionKey").unwrap_or(""),
    principalChannelId: json_get_str(principal, "channelId").unwrap_or(""),
    principalMachineId: json_get_str(principal, "machineId").unwrap_or(""),
    runRunId: json_get_str(run, "runId").unwrap_or(""),
    runAgentId: json_get_str(run, "agentId").unwrap_or(""),
    runExecutionKey: json_get_str(run, "executionKey").unwrap_or(""),
    runChannelId: json_get_str(run, "channelId").unwrap_or(""),
    runMachineId: json_get_str(run, "machineId").unwrap_or(""),
    runInstanceId: json_get_str(run, "instanceId").unwrap_or(""),
    runStatus: json_get_str(run, "status").unwrap_or(""),
    runInstanceStatus: json_get_str(run, "instanceStatus").unwrap_or(""),
  })
}

///|
#export_name("deduplicateCatchupOutputJson")
pub fn deduplicate_catchup_output_json(
  tracker : EditWakeTracker,
  output_json : String,
) -> String {
  let parsed = match parse_json_safe(output_json) {
    Some(v) => v
    None => return output_json
  }
  match parsed {
    Array(arr) => {
      let kept : Array[Json] = []
      let mut remaining_edits = 0
      for i = 0; i < arr.length(); i = i + 1 {
        let item = arr[i]
        let (should_keep, is_edit_frame) = match item {
          Object(obj) => {
            let ftype = json_get_str(obj, "type").unwrap_or("")
            if ftype == "channel_message_received" {
              let msg = json_get_obj(obj, "message").unwrap_or(Map([]))
              let has_edited_at = json_get_str(msg, "editedAt").unwrap_or("").length() > 0
              let (has_wv, wv) = match json_get_num(obj, "wakeEntityVersion") {
                Some(n) => if is_safe_pos_int_double(n) { (true, n.to_int()) } else { (false, 0) }
                None => (false, 0)
              }
              let (has_mv, mv) = match json_get_num(msg, "entityVersion") {
                Some(n) => if is_safe_pos_int_double(n) { (true, n.to_int()) } else { (false, 0) }
                None => (false, 0)
              }
              let accepted = edit_wake_tracker_accept(
                tracker,
                has_edited_at,
                has_wv,
                wv,
                has_mv,
                mv,
                json_get_str(msg, "channelId").unwrap_or(""),
                json_get_str(msg, "messageId").unwrap_or(""),
              )
              (accepted, has_edited_at)
            } else {
              (true, ftype == "channel_message_updated")
            }
          }
          _ => (true, false)
        }
        if should_keep {
          kept.push(item)
          if is_edit_frame {
            remaining_edits = remaining_edits + 1
          }
        }
      }
      if kept.length() > 0 {
        match kept[0] {
          Object(first) =>
            if json_get_str(first, "type").unwrap_or("") == "channel_joined" &&
              first.contains("pendingEditCatchupCount") {
              if remaining_edits > 0 {
                first["pendingEditCatchupCount"] = json_int(remaining_edits)
              } else {
                first.remove("pendingEditCatchupCount")
              }
              kept[0] = json_obj(first)
            }
          _ => ()
        }
      }
      json_stringify(json_arr(kept))
    }
    Object(obj) => {
      if json_get_str(obj, "type").unwrap_or("") == "channel_message_received" {
        let msg = json_get_obj(obj, "message").unwrap_or(Map([]))
        let has_edited_at = json_get_str(msg, "editedAt").unwrap_or("").length() > 0
        let (has_wv, wv) = match json_get_num(obj, "wakeEntityVersion") {
          Some(n) => if is_safe_pos_int_double(n) { (true, n.to_int()) } else { (false, 0) }
          None => (false, 0)
        }
        let (has_mv, mv) = match json_get_num(msg, "entityVersion") {
          Some(n) => if is_safe_pos_int_double(n) { (true, n.to_int()) } else { (false, 0) }
          None => (false, 0)
        }
        if !edit_wake_tracker_accept(
          tracker,
          has_edited_at,
          has_wv,
          wv,
          has_mv,
          mv,
          json_get_str(msg, "channelId").unwrap_or(""),
          json_get_str(msg, "messageId").unwrap_or(""),
        ) {
          return ""
        }
      }
      output_json
    }
    _ => output_json
  }
}

///|
#export_name("validateRunBinding")
pub fn validate_run_binding(
  input : MbtRunBindingCheckInput,
) -> MbtBindingValidationResult {
  if trim_js(input.token).length() == 0 {
    return { ok: false, source: "connect_message", field: "token" }
  }
  if input.identityId != input.principalAgentId {
    return { ok: false, source: "connect_message", field: "agentId" }
  }
  if trim_js(input.name) != input.principalAgentName {
    return { ok: false, source: "connect_message", field: "agentName" }
  }
  if input.ctxRunId != input.principalRunId {
    return { ok: false, source: "connect_message", field: "runId" }
  }
  if input.ctxExecutionKey != input.principalExecutionKey {
    return { ok: false, source: "connect_message", field: "executionKey" }
  }
  if input.ctxAutoJoinChannelId != input.principalChannelId {
    return { ok: false, source: "connect_message", field: "channelId" }
  }
  if input.ctxMachineId != input.principalMachineId {
    return { ok: false, source: "connect_message", field: "machineId" }
  }
  if input.runRunId != input.principalRunId {
    return { ok: false, source: "authority_binding", field: "runId" }
  }
  if input.runAgentId != input.principalAgentId {
    return { ok: false, source: "authority_binding", field: "agentId" }
  }
  if input.runExecutionKey != input.principalExecutionKey {
    return { ok: false, source: "authority_binding", field: "executionKey" }
  }
  if input.runChannelId != input.principalChannelId {
    return { ok: false, source: "authority_binding", field: "channelId" }
  }
  if input.runMachineId != input.principalMachineId {
    return { ok: false, source: "authority_binding", field: "machineId" }
  }
  if input.runInstanceId.length() == 0 {
    return { ok: false, source: "authority_binding", field: "instanceId" }
  }
  if input.runStatus != "starting" && input.runStatus != "running" {
    return { ok: false, source: "authority_binding", field: "status" }
  }
  if !is_live_agent_status_str(input.runInstanceStatus) {
    return { ok: false, source: "authority_binding", field: "instanceStatus" }
  }
  { ok: true, source: "", field: "" }
}

///|
#export_name("validateSamePrincipal")
pub fn validate_same_principal(
  expected : MbtPrincipalFields,
  actual : MbtPrincipalFields,
) -> MbtBindingValidationResult {
  if actual.ownerUserId != expected.ownerUserId {
    return { ok: false, source: "refresh_principal", field: "ownerUserId" }
  }
  if actual.agentId != expected.agentId {
    return { ok: false, source: "refresh_principal", field: "agentId" }
  }
  if actual.agentName != expected.agentName {
    return { ok: false, source: "refresh_principal", field: "agentName" }
  }
  if actual.spaceId != expected.spaceId {
    return { ok: false, source: "refresh_principal", field: "spaceId" }
  }
  if actual.runId != expected.runId {
    return { ok: false, source: "refresh_principal", field: "runId" }
  }
  if actual.executionKey != expected.executionKey {
    return { ok: false, source: "refresh_principal", field: "executionKey" }
  }
  if actual.channelId != expected.channelId {
    return { ok: false, source: "refresh_principal", field: "channelId" }
  }
  if actual.machineId != expected.machineId {
    return { ok: false, source: "refresh_principal", field: "machineId" }
  }
  { ok: true, source: "", field: "" }
}

///|
fn delivery_authored_by(
  from_kind : String,
  from_instance_id : String,
  from_agent_id : String,
  from_identity_id : String,
  session_instance_id : String,
  session_agent_id : String,
) -> Bool {
  if from_kind != "agent" {
    return false
  }
  let inst = trim_js(from_instance_id)
  if inst.length() == 0 || inst != session_instance_id {
    return false
  }
  from_agent_id == session_agent_id ||
  from_identity_id == session_agent_id ||
  from_identity_id == "agent:" + session_agent_id
}

///|
#export_name("deliveryWasAuthoredBy")
pub fn delivery_was_authored_by(
  from_kind : String,
  from_instance_id : String,
  from_agent_id : String,
  from_identity_id : String,
  session_instance_id : String,
  session_agent_id : String,
) -> Bool {
  delivery_authored_by(
    from_kind,
    from_instance_id,
    from_agent_id,
    from_identity_id,
    session_instance_id,
    session_agent_id,
  )
}

///|
#export_name("planDocumentWindowRecipients")
pub fn plan_document_window_recipients(
  input : MbtDocWindowRecipientsInput,
) -> FixedArray[String] {
  let wake_set : Map[String, Bool] = Map([])
  if input.hasWakeSubscribers {
    for i = 0; i < input.wakeSubscriberInstanceIds.length(); i = i + 1 {
      wake_set[input.wakeSubscriberInstanceIds[i]] = true
    }
  }
  let seen_agents : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < input.sessions.length(); i = i + 1 {
    let s = input.sessions[i]
    if s.channelId != input.channelId {
      continue
    }
    let targeted = input.hasWakeSubscribers && wake_set.contains(s.instanceId)
    if input.wakeOnlyTargetedSubscribers && !targeted {
      continue
    }
    let include_session = if input.isUpdate {
      let authored = if input.hasEditedBy {
        delivery_authored_by(
          input.editedByKind,
          input.editedByInstanceId,
          input.editedByAgentId,
          input.editedByIdentityId,
          s.instanceId,
          s.agentId,
        )
      } else {
        delivery_authored_by(
          input.fromKind,
          input.fromInstanceId,
          input.fromAgentId,
          input.fromIdentityId,
          s.instanceId,
          s.agentId,
        )
      }
      (input.wakeAllLiveAgents || targeted) && !authored
    } else {
      let authored = delivery_authored_by(
        input.fromKind,
        input.fromInstanceId,
        input.fromAgentId,
        input.fromIdentityId,
        s.instanceId,
        s.agentId,
      )
      (!input.hasWakeSubscribers || targeted) && !authored
    }
    if include_session && !seen_agents.contains(s.agentId) {
      seen_agents[s.agentId] = true
      out.push(s.agentId)
    }
  }
  to_fixed_str_array(out)
}

///|
#export_name("planChannelMessageFanout")
pub fn plan_channel_message_fanout(
  input : MbtFanoutPlanInput,
) -> FixedArray[MbtFanoutRecipientPlan] {
  let wake_set : Map[String, Bool] = Map([])
  if input.hasWakeSubscribers {
    for i = 0; i < input.wakeSubscriberInstanceIds.length(); i = i + 1 {
      wake_set[input.wakeSubscriberInstanceIds[i]] = true
    }
  }
  let attention_set : Map[String, Bool] = Map([])
  if input.hasAttentionTargets {
    for i = 0; i < input.attentionTargetInstanceIds.length(); i = i + 1 {
      attention_set[input.attentionTargetInstanceIds[i]] = true
    }
  }
  let mut requester_is_live = false
  if input.relayRequesterInstanceId.length() > 0 {
    for i = 0; i < input.sessions.length(); i = i + 1 {
      let s = input.sessions[i]
      if s.channelId == input.channelId &&
        s.instanceId == input.relayRequesterInstanceId {
        requester_is_live = true
        break
      }
    }
  }
  let plans : Array[MbtFanoutRecipientPlan] = []
  for i = 0; i < input.sessions.length(); i = i + 1 {
    let s = input.sessions[i]
    if s.channelId != input.channelId {
      continue
    }
    let targeted_sub = input.hasWakeSubscribers && wake_set.contains(s.instanceId)
    if input.wakeOnlyTargetedSubscribers && !targeted_sub {
      continue
    }
    if !input.isUpdate &&
      delivery_authored_by(
        input.fromKind,
        input.fromInstanceId,
        input.fromAgentId,
        input.fromIdentityId,
        s.instanceId,
        s.agentId,
      ) {
      continue
    }
    if input.relayReplierInstanceId.length() > 0 &&
      input.relayReplierInstanceId == s.instanceId {
      continue
    }
    let answer_is_anothers = requester_is_live &&
      s.instanceId != input.relayRequesterInstanceId
    let effective_status = if s.instanceStatus == "busy" ||
      s.runtimeStatus == "running" {
      "busy"
    } else {
      s.instanceStatus
    }
    let actor_name = if s.agentName.length() > 0 {
      s.agentName + ":" + (if s.channelInstanceId.length() > 0 { s.channelInstanceId } else { "1" })
    } else {
      ""
    }
    if input.isUpdate {
      let authored = if input.hasEditedBy {
        delivery_authored_by(
          input.editedByKind,
          input.editedByInstanceId,
          input.editedByAgentId,
          input.editedByIdentityId,
          s.instanceId,
          s.agentId,
        )
      } else {
        delivery_authored_by(
          input.fromKind,
          input.fromInstanceId,
          input.fromAgentId,
          input.fromIdentityId,
          s.instanceId,
          s.agentId,
        )
      }
      let should_wake = (input.wakeAllLiveAgents || targeted_sub) && !authored
      let is_fact_feed = input.fromKind == "app" ||
        input.isQuiet ||
        input.isSpaceLiveSource
      let explicitly_addressed = !is_fact_feed &&
        (if input.hasAttentionTargets {
          attention_set.contains(s.instanceId)
        } else {
          s.addressesRecipient
        })
      let interrupt_requested = !is_fact_feed
      let steer_allowed = interrupt_requested && !explicitly_addressed
      let cancels_active_turn = interrupt_requested &&
        !steer_allowed &&
        effective_status == "busy"
      plans.push({
        sessionIndex: s.index,
        instanceId: s.instanceId,
        agentId: s.agentId,
        agentName: s.agentName,
        channelInstanceId: s.channelInstanceId,
        actorName: actor_name,
        effectiveStatus: effective_status,
        lastSeenAt: s.lastSeenAt,
        connectedAt: s.connectedAt,
        isUpdate: true,
        shouldWakeOnUpdate: should_wake,
        deliveryIntent: "work",
        targetedWork: should_wake,
        interruptRequested: interrupt_requested,
        steerAllowed: steer_allowed,
        cancelsActiveTurn: cancels_active_turn,
        explicitlyAddressed: explicitly_addressed,
        emitAttentionOnWork: explicitly_addressed,
      })
    } else {
      let targeted_work = input.wakeAllLiveAgents || targeted_sub
      let delivery_intent = if input.wakeAllLiveAgents || input.hasWakeSubscribers {
        if targeted_work { "work" } else { "context" }
      } else if answer_is_anothers {
        "context"
      } else {
        s.defaultDeliveryIntent
      }
      let interrupt_requested = delivery_intent != "context" &&
        !answer_is_anothers &&
        (if targeted_work {
          input.fromKind != "app" && !input.isQuiet
        } else {
          s.defaultRequestsInterrupt
        })
      let addressed = if input.hasAttentionTargets {
        attention_set.contains(s.instanceId)
      } else {
        s.addressesRecipient
      }
      let steer_allowed = interrupt_requested &&
        (if targeted_work { !addressed } else { s.defaultMaySteer })
      let cancels_active_turn = interrupt_requested &&
        !steer_allowed &&
        effective_status == "busy"
      let emit_attention = delivery_intent == "work" &&
        input.fromKind != "app" &&
        addressed
      plans.push({
        sessionIndex: s.index,
        instanceId: s.instanceId,
        agentId: s.agentId,
        agentName: s.agentName,
        channelInstanceId: s.channelInstanceId,
        actorName: actor_name,
        effectiveStatus: effective_status,
        lastSeenAt: s.lastSeenAt,
        connectedAt: s.connectedAt,
        isUpdate: false,
        shouldWakeOnUpdate: false,
        deliveryIntent: delivery_intent,
        targetedWork: targeted_work,
        interruptRequested: interrupt_requested,
        steerAllowed: steer_allowed,
        cancelsActiveTurn: cancels_active_turn,
        explicitlyAddressed: addressed,
        emitAttentionOnWork: emit_attention,
      })
    }
  }
  FixedArray::from_array(plans)
}

///|
#export_name("normalizeMessageSenderJson")
pub fn normalize_message_sender_json(raw_json : String) -> String? {
  let obj = match parse_json_obj(raw_json) {
    Some(m) => m
    None => return None
  }
  let kind = match json_get_str(obj, "kind") {
    Some(k) =>
      if k == "agent" || k == "app" || k == "user" || k == "system" {
        k
      } else {
        return None
      }
    None => return None
  }
  let label = match json_get_trimmed_nonempty(obj, "label") {
    Some(s) => s
    None =>
      match json_get_trimmed_nonempty(obj, "name") {
        Some(s) => s
        None =>
          match json_get_trimmed_nonempty(obj, "agentName") {
            Some(s) => s
            None => return None
          }
      }
  }
  let user_id = json_get_str(obj, "userId").unwrap_or("")
  let email = json_get_str(obj, "email").unwrap_or("")
  let out : Map[String, Json] = Map([])
  out["kind"] = json_str(kind)
  out["label"] = json_str(label)
  out["userId"] = json_str(user_id)
  out["email"] = json_str(email)
  map_set_opt_str(out, "identityId", json_get_trimmed_nonempty(obj, "identityId"))
  map_set_opt_str(out, "agentName", json_get_trimmed_nonempty(obj, "agentName"))
  map_set_opt_str(out, "instanceId", json_get_trimmed_nonempty(obj, "instanceId"))
  match json_get_str(obj, "avatarUrl") {
    Some(a) => if a.length() > 0 { out["avatarUrl"] = json_str(a) }
    None => ()
  }
  Some(json_stringify(json_obj(out)))
}

///|
let inline_join_allowed_keys : FixedArray[String] = [
  "requestId",
  "channelId",
  "historyLimit",
  "afterSequence",
  "afterContentRevision",
  "editedAfter",
  "snapshotFromSequence",
  "editedVersions",
  "editCatchupCursor",
]

///|
#export_name("parseInlineJoinChannelJson")
pub fn parse_inline_join_channel_json(
  input : MbtInlineJoinParseInput,
) -> MbtInlineJoinParseResult {
  let obj = match parse_json_obj(input.rawJson) {
    Some(m) => m
    None => return { valid: false, joinJson: "", fallbackRequestId: "" }
  }
  let fallback_req_id = json_get_str(obj, "requestId").unwrap_or("")
  let invalid : MbtInlineJoinParseResult = {
    valid: false,
    joinJson: "",
    fallbackRequestId: fallback_req_id,
  }
  if !json_keys_all_allowed(obj, inline_join_allowed_keys) {
    return invalid
  }
  let channel_id = match json_get_str(obj, "channelId") {
    Some(s) => if trim_js(s).length() > 0 { s } else { return invalid }
    None => return invalid
  }
  let history_limit = match json_get_num(obj, "historyLimit") {
    Some(n) => n
    None => return invalid
  }
  let out : Map[String, Json] = Map([])
  out["type"] = json_str("join_channel")
  out["channelId"] = json_str(channel_id)
  out["historyLimit"] = json_num(history_limit)
  match obj.get("requestId") {
    None => ()
    Some(String(s)) => out["requestId"] = json_str(s)
    Some(_) => return invalid
  }
  match obj.get("afterSequence") {
    None => ()
    Some(Number(n, ..)) =>
      if is_finite_double(n) {
        out["afterSequence"] = json_num(n)
      } else {
        return invalid
      }
    Some(_) => return invalid
  }
  match obj.get("afterContentRevision") {
    None => ()
    Some(Number(n, ..)) =>
      if is_safe_nonneg_int_double(n) {
        out["afterContentRevision"] = json_num(n)
      } else {
        return invalid
      }
    Some(_) => return invalid
  }
  match obj.get("editedAfter") {
    None => ()
    Some(String(s)) =>
      if input.editedAfterDateValid {
        out["editedAfter"] = json_str(s)
      } else {
        return invalid
      }
    Some(_) => return invalid
  }
  match obj.get("snapshotFromSequence") {
    None => ()
    Some(Number(n, ..)) =>
      if is_safe_nonneg_int_double(n) {
        out["snapshotFromSequence"] = json_num(n)
      } else {
        return invalid
      }
    Some(_) => return invalid
  }
  match obj.get("editedVersions") {
    None => ()
    Some(Object(ev_map)) => {
      if ev_map.length() > MAX_INLINE_EDITED_VERSIONS {
        return invalid
      }
      let ev_out : Map[String, Json] = Map([])
      for k, v in ev_map {
        if trim_js(k).length() == 0 || k.length() > MAX_INLINE_EDITED_VERSION_KEY_LEN {
          return invalid
        }
        match v {
          Number(n, ..) =>
            if is_safe_pos_int_double(n) {
              ev_out[k] = json_num(n)
            } else {
              return invalid
            }
          _ => return invalid
        }
      }
      out["editedVersions"] = json_obj(ev_out)
    }
    Some(_) => return invalid
  }
  match obj.get("editCatchupCursor") {
    None => ()
    Some(Object(cursor_map)) => {
      for k, _ in cursor_map {
        if k != "editedAt" && k != "sequence" {
          return invalid
        }
      }
      match (cursor_map.get("editedAt"), cursor_map.get("sequence")) {
        (Some(String(_)), Some(Number(seq, ..))) => {
          if !input.cursorEditedAtDateValid ||
            input.cursorEditedAtIso.length() == 0 ||
            !is_safe_nonneg_int_double(seq) {
            return invalid
          }
          let cur_out : Map[String, Json] = Map([])
          cur_out["editedAt"] = json_str(input.cursorEditedAtIso)
          cur_out["sequence"] = json_num(seq)
          out["editCatchupCursor"] = json_obj(cur_out)
        }
        _ => return invalid
      }
    }
    Some(_) => return invalid
  }
  {
    valid: true,
    joinJson: json_stringify(json_obj(out)),
    fallbackRequestId: fallback_req_id,
  }
}
