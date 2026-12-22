///|
/// Effect-as-Data planners and state machines for `agent-instance-port.ts`:
/// - Model / effort control switch planning & result evaluation
/// - Turn interrupt targeting & outcome evaluation
/// - Trace history coalescing, terminal-instance ring buffer & validation
/// - Turn retry, switch continuation, inbox wake, live-output want & rehydration matchers

///|
const MAX_TERMINAL_TRACE_INSTANCES : Int = 256

///|
priv struct PendingTraceMeta {
  key : String
  socket_id : Int
  instance_id : String
  machine_id : String
  has_wait_ms : Bool
}

///|
/// Opaque registry holding terminal trace instances and active trace request metadata.
pub struct TraceRegistry {
  priv terminal_set : Map[String, Bool]
  priv terminal_order : Array[String]
  priv pending_by_req : Map[String, PendingTraceMeta]
  priv pending_order : Array[String]
  priv req_by_key : Map[String, String]
}

///|
pub(all) struct MbtControlSwitchCandidate {
  sessionIndex : Int
  channelId : String
  agentId : String
  agentName : String
  channelInstanceId : String
}

///|
pub(all) struct MbtControlSwitchSelection {
  outcome : String
  selected : String
  message : String
}

///|
pub(all) struct MbtControlSwitchResultInput {
  instanceId : String
  requestId : String
  selected : String
  current : String
  hasOptions : Bool
  includeSwitchReceipt : Bool
  hasValue : Bool
  value : String
  hasError : Bool
  error : String
  interruptedTurn : Bool
  queued : Bool
}

///|
pub(all) struct MbtTurnInterruptCandidate {
  sessionIndex : Int
  channelId : String
  instanceId : String
  agentName : String
  channelInstanceId : String
  supportsInterrupt : Bool
}

///|
pub(all) struct MbtTurnInterruptPlan {
  sessionIndex : Int
  instanceId : String
  mentionTarget : String
  action : String
  message : String
}

///|
pub(all) struct MbtTurnInterruptResultEval {
  status : String
  shouldClearLiveOutput : Bool
  executionId : String
  message : String
}

///|
pub(all) struct MbtTraceRequestPlanInput {
  instanceId : String
  matchingCount : Int
  socketId : Int
  maxEvents : Int
  maxAllowedEvents : Int
  hasSince : Bool
  since : String
  hasBefore : Bool
  before : String
  waitMs : Int
  receivedOrder : Bool
}

///|
pub(all) struct MbtTraceRequestPlan {
  action : String
  boundedMaxEvents : Int
  coalesceKey : String
  coalescedRequestId : String
}

///|
pub(all) struct MbtSocketTargetMeta {
  sessionIndex : Int
  runId : String
  instanceId : String
  ownerUserId : String
  channelId : String
  hasCapability : Bool
}

///|
pub(all) struct MbtRehydrateDecision {
  action : String
  replaceIndices : FixedArray[Int]
}

///|
#export_name("traceRegistryCreate")
pub fn trace_registry_create() -> TraceRegistry {
  {
    terminal_set: Map([]),
    terminal_order: [],
    pending_by_req: Map([]),
    pending_order: [],
    req_by_key: Map([]),
  }
}

///|
#export_name("traceRegistryRememberTerminal")
pub fn trace_registry_remember_terminal(
  reg : TraceRegistry,
  instance_id : String,
) -> Unit {
  if reg.terminal_set.contains(instance_id) {
    return
  }
  reg.terminal_set[instance_id] = true
  reg.terminal_order.push(instance_id)
  while reg.terminal_order.length() > MAX_TERMINAL_TRACE_INSTANCES {
    let expired = reg.terminal_order.remove(0)
    reg.terminal_set.remove(expired)
  }
}

///|
#export_name("traceRegistryForgetTerminal")
pub fn trace_registry_forget_terminal(
  reg : TraceRegistry,
  instance_id : String,
) -> Unit {
  if !reg.terminal_set.contains(instance_id) {
    return
  }
  reg.terminal_set.remove(instance_id)
  let mut idx = -1
  for i = 0; i < reg.terminal_order.length(); i = i + 1 {
    if reg.terminal_order[i] == instance_id {
      idx = i
      break
    }
  }
  if idx >= 0 {
    let _ = reg.terminal_order.remove(idx)
  }
}

///|
#export_name("traceRegistryIsTerminal")
pub fn trace_registry_is_terminal(
  reg : TraceRegistry,
  instance_id : String,
) -> Bool {
  reg.terminal_set.contains(instance_id)
}

///|
fn build_trace_coalesce_key(
  instance_id : String,
  bounded_max_events : Int,
  has_since : Bool,
  since : String,
  has_before : Bool,
  before : String,
  wait_ms : Int,
  received_order : Bool,
) -> String {
  let arr : Array[Json] = [
    json_str(instance_id),
    json_int(bounded_max_events),
    if has_since { json_str(since) } else { Json::null() },
    if has_before { json_str(before) } else { Json::null() },
    json_int(wait_ms),
    json_bool(received_order),
  ]
  json_stringify(json_arr(arr))
}

///|
#export_name("traceRegistryPlanRequest")
pub fn trace_registry_plan_request(
  reg : TraceRegistry,
  input : MbtTraceRequestPlanInput,
) -> MbtTraceRequestPlan {
  if reg.terminal_set.contains(input.instanceId) {
    return {
      action: "expired",
      boundedMaxEvents: 0,
      coalesceKey: "",
      coalescedRequestId: "",
    }
  }
  if input.matchingCount != 1 {
    return {
      action: "offline",
      boundedMaxEvents: 0,
      coalesceKey: "",
      coalescedRequestId: "",
    }
  }
  let bounded = if input.maxEvents < 1 {
    1
  } else if input.maxEvents > input.maxAllowedEvents {
    input.maxAllowedEvents
  } else {
    input.maxEvents
  }
  let key = build_trace_coalesce_key(
    input.instanceId,
    bounded,
    input.hasSince,
    input.since,
    input.hasBefore,
    input.before,
    input.waitMs,
    input.receivedOrder,
  )
  match reg.req_by_key.get(key) {
    Some(existing_req_id) =>
      match reg.pending_by_req.get(existing_req_id) {
        Some(pending) =>
          if pending.socket_id == input.socketId {
            return {
              action: "coalesce",
              boundedMaxEvents: bounded,
              coalesceKey: key,
              coalescedRequestId: existing_req_id,
            }
          } else {
            reg.req_by_key.remove(key)
          }
        None => reg.req_by_key.remove(key)
      }
    None => ()
  }
  {
    action: "start",
    boundedMaxEvents: bounded,
    coalesceKey: key,
    coalescedRequestId: "",
  }
}

///|
#export_name("traceRegistryRegisterPending")
pub fn trace_registry_register_pending(
  reg : TraceRegistry,
  request_id : String,
  key : String,
  socket_id : Int,
  instance_id : String,
  machine_id : String,
  has_wait_ms : Bool,
) -> Unit {
  if !reg.pending_by_req.contains(request_id) {
    reg.pending_order.push(request_id)
  }
  reg.pending_by_req[request_id] = {
    key,
    socket_id,
    instance_id,
    machine_id,
    has_wait_ms,
  }
  reg.req_by_key[key] = request_id
}

///|
#export_name("traceRegistryFinishPending")
pub fn trace_registry_finish_pending(
  reg : TraceRegistry,
  request_id : String,
) -> Bool {
  match reg.pending_by_req.get(request_id) {
    None => false
    Some(pending) => {
      reg.pending_by_req.remove(request_id)
      let mut idx = -1
      for i = 0; i < reg.pending_order.length(); i = i + 1 {
        if reg.pending_order[i] == request_id {
          idx = i
          break
        }
      }
      if idx >= 0 {
        let _ = reg.pending_order.remove(idx)
      }
      match reg.req_by_key.get(pending.key) {
        Some(cur) => if cur == request_id { reg.req_by_key.remove(pending.key) }
        None => ()
      }
      true
    }
  }
}

///|
#export_name("traceRegistryValidateCompletion")
pub fn trace_registry_validate_completion(
  reg : TraceRegistry,
  request_id : String,
  socket_id : Int,
  msg_instance_id : String,
  has_session : Bool,
  session_machine_id : String,
) -> Bool {
  match reg.pending_by_req.get(request_id) {
    None => false
    Some(pending) =>
      pending.socket_id == socket_id &&
      pending.instance_id == msg_instance_id &&
      has_session &&
      session_machine_id == pending.machine_id
  }
}

///|
#export_name("traceRegistryFindOldestWait")
pub fn trace_registry_find_oldest_wait(
  reg : TraceRegistry,
  instance_id : String,
) -> String {
  for i = 0; i < reg.pending_order.length(); i = i + 1 {
    let req_id = reg.pending_order[i]
    match reg.pending_by_req.get(req_id) {
      Some(p) =>
        if p.instance_id == instance_id && p.has_wait_ms {
          return req_id
        }
      None => ()
    }
  }
  ""
}

///|
#export_name("traceRegistryFindRequestsForSocket")
pub fn trace_registry_find_requests_for_socket(
  reg : TraceRegistry,
  socket_id : Int,
) -> FixedArray[String] {
  let out : Array[String] = []
  for i = 0; i < reg.pending_order.length(); i = i + 1 {
    let req_id = reg.pending_order[i]
    match reg.pending_by_req.get(req_id) {
      Some(p) => if p.socket_id == socket_id { out.push(req_id) }
      None => ()
    }
  }
  to_fixed_str_array(out)
}

///|
#export_name("matchControlSwitchTarget")
pub fn match_control_switch_target(
  channel_id : String,
  target : String,
  candidates : FixedArray[MbtControlSwitchCandidate],
) -> FixedArray[Int] {
  let wanted = to_ascii_lower(trim_js(target))
  let out : Array[Int] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if c.channelId != channel_id {
      continue
    }
    let mention = to_ascii_lower(
      agent_instance_mention_target(c.agentName, c.channelInstanceId),
    )
    let id_target = to_ascii_lower(
      c.agentId + ":" + (if c.channelInstanceId.length() > 0 { c.channelInstanceId } else { "undefined" }),
    )
    if mention == wanted || id_target == wanted {
      out.push(c.sessionIndex)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("resolveControlSwitchOption")
pub fn resolve_control_switch_option(
  kind : String,
  target : String,
  has_value : Bool,
  value : String,
  matched_model_option : String,
  options : FixedArray[String],
  has_await_control : Bool,
) -> MbtControlSwitchSelection {
  if !has_value || value.length() == 0 {
    return { outcome: "catalog", selected: "", message: "" }
  }
  let selected = if kind == "model" {
    if matched_model_option.length() > 0 {
      matched_model_option
    } else if options.length() == 0 {
      trim_js(value)
    } else {
      ""
    }
  } else {
    let lowered = to_ascii_lower(value)
    let mut found = ""
    for i = 0; i < options.length(); i = i + 1 {
      if to_ascii_lower(options[i]) == lowered {
        found = options[i]
        break
      }
    }
    if found.length() > 0 {
      found
    } else if options.length() == 0 {
      trim_js(value)
    } else {
      ""
    }
  }
  if selected.length() == 0 {
    let buf = StringBuilder()
    buf.write_string("`")
    buf.write_string(value)
    buf.write_string("` is not one @")
    buf.write_string(target)
    buf.write_string(" offers. It offers ")
    for i = 0; i < options.length(); i = i + 1 {
      if i > 0 {
        buf.write_string(", ")
      }
      buf.write_string("`")
      buf.write_string(options[i])
      buf.write_string("`")
    }
    buf.write_string(".")
    return { outcome: "error", selected: "", message: buf.to_string() }
  }
  if !has_await_control {
    return {
      outcome: "error",
      selected: "",
      message: "This Runtime cannot apply live switches.",
    }
  }
  { outcome: "send", selected, message: "" }
}

///|
#export_name("evaluateControlSwitchResultJson")
pub fn evaluate_control_switch_result_json(
  input : MbtControlSwitchResultInput,
) -> String {
  let out : Map[String, Json] = Map([])
  if input.interruptedTurn {
    let cont : Map[String, Json] = Map([])
    cont["instanceId"] = json_str(input.instanceId)
    cont["requestId"] = json_str(input.requestId)
    out["continuation"] = json_obj(cont)
  }
  let err_trimmed = if input.hasError { trim_js(input.error) } else { "" }
  if err_trimmed.length() > 0 {
    out["status"] = json_str("error")
    out["message"] = json_str(err_trimmed)
    return json_stringify(json_obj(out))
  }
  let confirmed = if input.hasValue { trim_js(input.value) } else { "" }
  if confirmed.length() == 0 {
    out["status"] = json_str("error")
    out["message"] = json_str("The instance did not confirm a selection.")
    return json_stringify(json_obj(out))
  }
  if input.hasOptions &&
    to_ascii_lower(confirmed) != to_ascii_lower(input.selected) {
    out["status"] = json_str("error")
    out["message"] = json_str(
      "the instance confirmed `" +
      confirmed +
      "` instead of `" +
      input.selected +
      "`.",
    )
    return json_stringify(json_obj(out))
  }
  out["status"] = json_str("switched")
  out["selected"] = json_str(confirmed)
  if input.queued {
    out["instanceId"] = json_str(input.instanceId)
    out["nextTurn"] = json_bool(true)
    out["switchRequestId"] = json_str(input.requestId)
    map_set_nonempty_str(out, "previousValue", input.current)
    out["summary"] = json_str("下一轮起用 " + confirmed)
  } else if input.includeSwitchReceipt {
    out["instanceId"] = json_str(input.instanceId)
    out["switchRequestId"] = json_str(input.requestId)
    map_set_nonempty_str(out, "previousValue", input.current)
  }
  json_stringify(json_obj(out))
}

///|
#export_name("planTurnInterruptTargets")
pub fn plan_turn_interrupt_targets(
  channel_id : String,
  requested_instance_ids : FixedArray[String],
  candidates : FixedArray[MbtTurnInterruptCandidate],
  has_await_control : Bool,
) -> FixedArray[MbtTurnInterruptPlan] {
  let allowed : Map[String, Bool] = Map([])
  for i = 0; i < requested_instance_ids.length(); i = i + 1 {
    let id = trim_js(requested_instance_ids[i])
    if id.length() > 0 {
      allowed[id] = true
    }
  }
  if allowed.length() == 0 {
    return []
  }
  let plans : Array[MbtTurnInterruptPlan] = []
  for i = 0; i < candidates.length(); i = i + 1 {
    let c = candidates[i]
    if c.channelId != channel_id || !allowed.contains(c.instanceId) {
      continue
    }
    let mention = agent_instance_mention_target(c.agentName, c.channelInstanceId)
    if !c.supportsInterrupt {
      plans.push({
        sessionIndex: c.sessionIndex,
        instanceId: c.instanceId,
        mentionTarget: mention,
        action: "unsupported",
        message: "@" +
        mention +
        " 当前 CLI 版本不支持中断本轮（可升级 CLI 或在 Collaborators 面板停止该实例）。",
      })
    } else if !has_await_control {
      plans.push({
        sessionIndex: c.sessionIndex,
        instanceId: c.instanceId,
        mentionTarget: mention,
        action: "error",
        message: "This Runtime cannot interrupt turns.",
      })
    } else {
      plans.push({
        sessionIndex: c.sessionIndex,
        instanceId: c.instanceId,
        mentionTarget: mention,
        action: "send",
        message: "",
      })
    }
  }
  FixedArray::from_array(plans)
}

///|
#export_name("formatTurnInterruptTimeoutMessage")
pub fn format_turn_interrupt_timeout_message(mention_target : String) -> String {
  "@" +
  mention_target +
  " 仍在运行（15 秒内未完成中断结算，实例保持运行中，未自动停止）。"
}

///|
#export_name("evaluateTurnInterruptResult")
pub fn evaluate_turn_interrupt_result(
  has_outcome : Bool,
  outcome : String,
  execution_id : String,
  error_text : String,
) -> MbtTurnInterruptResultEval {
  let status = if has_outcome && outcome.length() > 0 { outcome } else { "error" }
  let should_clear = status == "interrupted" || status == "idle"
  {
    status,
    shouldClearLiveOutput: should_clear,
    executionId: execution_id,
    message: trim_js(error_text),
  }
}

///|
#export_name("findUniqueTurnRetryTarget")
pub fn find_unique_turn_retry_target(
  action : String,
  has_input : Bool,
  run_id : String,
  instance_id : String,
  owner_user_id : String,
  channel_id : String,
  sessions : FixedArray[MbtSocketTargetMeta],
) -> Int {
  if action != "stop" || has_input {
    return -1
  }
  let mut matched = -1
  let mut count = 0
  for i = 0; i < sessions.length(); i = i + 1 {
    let s = sessions[i]
    if s.runId == run_id &&
      s.instanceId == instance_id &&
      s.ownerUserId == owner_user_id &&
      s.channelId == channel_id &&
      s.hasCapability {
      matched = s.sessionIndex
      count = count + 1
    }
  }
  if count == 1 { matched } else { -1 }
}

///|
#export_name("findUniqueSwitchContinuationTarget")
pub fn find_unique_switch_continuation_target(
  channel_id : String,
  instance_id : String,
  sessions : FixedArray[MbtSocketTargetMeta],
) -> Int {
  let mut matched = -1
  let mut count = 0
  for i = 0; i < sessions.length(); i = i + 1 {
    let s = sessions[i]
    if s.instanceId == instance_id &&
      s.channelId == channel_id &&
      s.hasCapability {
      matched = s.sessionIndex
      count = count + 1
    }
  }
  if count == 1 { matched } else { -1 }
}

///|
#export_name("findInboxWakeTargets")
pub fn find_inbox_wake_targets(
  channel_id : String,
  instance_id : String,
  wake_channel_id : String,
  sessions : FixedArray[MbtSocketTargetMeta],
) -> FixedArray[Int] {
  if wake_channel_id != channel_id {
    return []
  }
  let out : Array[Int] = []
  for i = 0; i < sessions.length(); i = i + 1 {
    let s = sessions[i]
    if s.channelId == channel_id && s.instanceId == instance_id {
      out.push(s.sessionIndex)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("findWantLiveOutputTargets")
pub fn find_want_live_output_targets(
  channel_id : String,
  for_ms : Double,
  sessions : FixedArray[MbtSocketTargetMeta],
) -> FixedArray[Int] {
  if for_ms <= 0.0 {
    return []
  }
  let out : Array[Int] = []
  for i = 0; i < sessions.length(); i = i + 1 {
    let s = sessions[i]
    if s.channelId == channel_id && s.hasCapability {
      out.push(s.sessionIndex)
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("buildTraceRequestWireJson")
pub fn build_trace_request_wire_json(
  request_id : String,
  instance_id : String,
  bounded_max_events : Int,
  max_bytes : Int,
  has_since : Bool,
  since : String,
  has_before : Bool,
  before : String,
  wait_ms : Int,
  received_order : Bool,
  owner_user_id : String,
  agent_id : String,
  agent_name : String,
  channel_id : String,
  run_id : String,
  machine_id : String,
  host_id : String,
) -> String {
  let wire : Map[String, Json] = Map([])
  wire["type"] = json_str("trace_history_requested")
  if received_order {
    wire["receivedOrder"] = json_bool(true)
  }
  wire["requestId"] = json_str(request_id)
  wire["instanceId"] = json_str(instance_id)
  wire["maxEvents"] = json_int(bounded_max_events)
  wire["maxBytes"] = json_int(max_bytes)
  if has_since && since.length() > 0 {
    wire["since"] = json_str(since)
  }
  if has_before && before.length() > 0 {
    wire["before"] = json_str(before)
  }
  if wait_ms > 0 {
    wire["waitMs"] = json_int(wait_ms)
  }
  let binding : Map[String, Json] = Map([])
  binding["instanceId"] = json_str(instance_id)
  binding["ownerUserId"] = json_str(owner_user_id)
  binding["agentId"] = json_str(agent_id)
  binding["agentName"] = json_str(agent_name)
  binding["channelId"] = json_str(channel_id)
  binding["allowedChannelIds"] = json_arr([json_str(channel_id)])
  binding["runId"] = json_str(run_id)
  binding["machineId"] = json_str(machine_id)
  binding["hostId"] = json_str(host_id)
  let out : Map[String, Json] = Map([])
  out["wire"] = json_obj(wire)
  out["binding"] = json_obj(binding)
  json_stringify(json_obj(out))
}

///|
#export_name("planRehydrateAction")
pub fn plan_rehydrate_action(
  compatible : Bool,
  refused_by_cell : Bool,
  has_newer : Bool,
  target_instance_id : String,
  target_machine_id : String,
  live_instance_ids : FixedArray[String],
  live_machine_ids : FixedArray[String],
  is_same_socket : FixedArray[Bool],
) -> MbtRehydrateDecision {
  if !compatible {
    return { action: "close_upgrade", replaceIndices: [] }
  }
  if refused_by_cell {
    return { action: "refused", replaceIndices: [] }
  }
  if has_newer {
    return { action: "close_superseded", replaceIndices: [] }
  }
  let replace : Array[Int] = []
  let len = live_instance_ids.length()
  for i = 0; i < len; i = i + 1 {
    if !is_same_socket[i] &&
      same_trace_host_session(
        live_instance_ids[i],
        live_machine_ids[i],
        target_instance_id,
        target_machine_id,
      ) {
      replace.push(i)
    }
  }
  { action: "restore", replaceIndices: FixedArray::from_array(replace) }
}
