///|
/// Effect-as-Data state machine, validators, and planners for
/// `postgres-agent-instance-port.ts` authentication, presentation/resting state,
/// disconnect fencing, turn failures, usage-limit handoff, parameter controls,
/// and observability metrics.

///|
/// Opaque per-port state owned by `PostgresAgentInstancePort`.
pub struct PostgresPortState {
  priv resting_by_instance : Map[String, String]
  priv presentation_digests : Map[String, String]
  priv active_stall_notices : Map[String, String]
}

///|
pub(all) struct MbtPresentationPersistInput {
  atomicInstanceConnect : Bool
  instanceId : String
  durableSnapshotJson : String
  machineOffline : Bool
  parametersReported : Bool
  catalogReported : Bool
  hasCanonicalModels : Bool
  hasCanonicalModelsObservedAt : Bool
  status : String
  hasConnectionVersion : Bool
  connectionVersion : Int
  hasPresenceSequence : Bool
  presenceSequence : Int
  runId : String
}

///|
pub(all) struct MbtPresentationPersistPlan {
  shouldPersist : Bool
  snapshotJson : String
  digest : String
  liveStatus : String
  hasOrdering : Bool
  orderingJson : String
}

///|
pub(all) struct MbtConnectErrorPreDecision {
  action : String
  errorCode : String
}

///|
pub(all) struct MbtConnectRecoveryDecision {
  action : String
  errorCode : String
  recoveredStatus : String
  recoveredVersion : Int
  setRunStatusRunning : Bool
}

///|
pub(all) struct MbtConnectedAgentInput {
  agentId : String
  instanceId : String
  channelInstanceId : String
  ownerUserId : String
  agentName : String
  runtimeKind : String
  email : String
  runId : String
  executionKey : String
  channelId : String
  machineId : String
  hostId : String
  cwd : String
  instanceStatus : String
  nowIso : String
  runContextJson : String
  summaryPresentationJson : String
  presentationJson : String
}

///|
pub(all) struct MbtUsageLimitHoldPlan {
  hasResetsAt : Bool
  resetsAt : String
  hasQuotaScope : Bool
  quotaScope : String
  hasQuotaScopeReason : Bool
  quotaScopeReason : String
  billingRefusal : Bool
  scopedBillingRefusal : Bool
}

///|
pub(all) struct MbtActivityEnvelopeInput {
  keys : FixedArray[String]
  hasAfter : Bool
  afterRaw : String
  hasUnder : Bool
  underRaw : String
  hasMessageId : Bool
  messageIdRaw : String
}

///|
pub(all) struct MbtActivityEnvelopeResult {
  ok : Bool
  errorCode : String
  errorReason : String
  afterMessageId : String
  underMessageId : String
  clientMessageId : String
}

///|
pub(all) struct MbtActivityPlacementPlan {
  inferredAfterMessageId : String
  effectiveAfterMessageId : String
  prAnchorUnder : String
}

///|
pub(all) struct MbtInboxAckValidation {
  ok : Bool
  trimmedInboxId : String
  requestId : String
}

///|
pub(all) struct MbtParameterControlNoticeInput {
  label : String
  action : String
  parameter : String
  current : String
  pending : String
  choices : FixedArray[String]
  notice : String
  error : String
}

///|
pub(all) struct MbtHistoryObservabilityParsed {
  valid : Bool
  mode : String
  limit : Int
  entryCount : Int
  afterSequence : Int
  cursorSequence : Int
  effectiveAfterSequence : Int
  replayedSequence : Int
  tailSequence : Int
  truncated : Bool
}

///|
#export_name("postgresPortStateCreate")
pub fn postgres_port_state_create() -> PostgresPortState {
  {
    resting_by_instance: Map([]),
    presentation_digests: Map([]),
    active_stall_notices: Map([]),
  }
}

///|
#export_name("postgresPortStateCheckResting")
pub fn postgres_port_state_check_resting(
  state : PostgresPortState,
  run_id : String,
  instance_id : String,
  resting : Bool,
  has_updated_at : Bool,
  updated_at : Double,
) -> Bool {
  let key = run_id + ":" + instance_id
  let observed = (if resting { "true:" } else { "false:" }) +
    (if has_updated_at { updated_at.to_string() } else { "" })
  match state.resting_by_instance.get(key) {
    Some(prev) => if prev == observed { return false }
    None => ()
  }
  state.resting_by_instance[key] = observed
  true
}

///|
#export_name("postgresPortStateClearResting")
pub fn postgres_port_state_clear_resting(
  state : PostgresPortState,
  run_id : String,
  instance_id : String,
) -> Unit {
  state.resting_by_instance.remove(run_id + ":" + instance_id)
}

///|
#export_name("postgresPortStateForgetInstance")
pub fn postgres_port_state_forget_instance(
  state : PostgresPortState,
  instance_id : String,
  clear_stall_notice : Bool,
) -> Unit {
  state.presentation_digests.remove(instance_id)
  if clear_stall_notice {
    state.active_stall_notices.remove(instance_id)
  }
}

///|
#export_name("postgresPortStateGetStallNotice")
pub fn postgres_port_state_get_stall_notice(
  state : PostgresPortState,
  instance_id : String,
) -> String {
  state.active_stall_notices.get(instance_id).unwrap_or("")
}

///|
#export_name("postgresPortStateSetStallNotice")
pub fn postgres_port_state_set_stall_notice(
  state : PostgresPortState,
  instance_id : String,
  notice_json : String,
) -> Unit {
  state.active_stall_notices[instance_id] = notice_json
}

///|
#export_name("postgresPortStateTakeStallNotice")
pub fn postgres_port_state_take_stall_notice(
  state : PostgresPortState,
  instance_id : String,
) -> String {
  let existing = state.active_stall_notices.get(instance_id).unwrap_or("")
  state.active_stall_notices.remove(instance_id)
  existing
}

///|
#export_name("postgresPortStatePlanPresentationPersist")
pub fn postgres_port_state_plan_presentation_persist(
  state : PostgresPortState,
  input : MbtPresentationPersistInput,
) -> MbtPresentationPersistPlan {
  if !input.atomicInstanceConnect {
    return {
      shouldPersist: false,
      snapshotJson: "",
      digest: "",
      liveStatus: "",
      hasOrdering: false,
      orderingJson: "",
    }
  }
  let snap : Map[String, Json] = match parse_json_obj(input.durableSnapshotJson) {
    Some(m) => m
    None => Map([])
  }
  if input.machineOffline {
    snap["offlineReason"] = json_str("machine_offline")
  }
  if input.parametersReported && !snap.contains("parameters") {
    snap["parameters"] = json_arr([])
  }
  if !input.hasCanonicalModels || !input.hasCanonicalModelsObservedAt {
    if input.catalogReported {
      snap["models"] = json_arr([])
    } else {
      snap.remove("models")
    }
    snap.remove("modelsObservedAt")
  }
  let live_status = if is_live_agent_status_str(input.status) {
    input.status
  } else {
    ""
  }
  let snap_json_val = json_obj(snap)
  let digest = json_stringify(
    json_arr([
      if live_status.length() > 0 { json_str(live_status) } else { Json::null() },
      snap_json_val,
    ]),
  )
  match state.presentation_digests.get(input.instanceId) {
    Some(prev) =>
      if prev == digest {
        return {
          shouldPersist: false,
          snapshotJson: "",
          digest,
          liveStatus: live_status,
          hasOrdering: false,
          orderingJson: "",
        }
      }
    None => ()
  }
  let has_ordering = input.hasConnectionVersion && input.hasPresenceSequence
  let ordering_json = if has_ordering {
    let ord : Map[String, Json] = Map([])
    ord["expectedVersion"] = json_int(input.connectionVersion)
    ord["runId"] = json_str(input.runId)
    ord["presenceSequence"] = json_int(input.presenceSequence)
    json_stringify(json_obj(ord))
  } else {
    ""
  }
  {
    shouldPersist: true,
    snapshotJson: json_stringify(snap_json_val),
    digest,
    liveStatus: live_status,
    hasOrdering: has_ordering,
    orderingJson: ordering_json,
  }
}

///|
#export_name("postgresPortStateCommitPresentationDigest")
pub fn postgres_port_state_commit_presentation_digest(
  state : PostgresPortState,
  instance_id : String,
  digest : String,
  recorded : Bool,
) -> Unit {
  if recorded {
    state.presentation_digests[instance_id] = digest
  }
}

///|
#export_name("shouldObserveQuotaFromUsageJson")
pub fn should_observe_quota_from_usage_json(
  has_usage : Bool,
  usage_json : String,
) -> Bool {
  if !has_usage || usage_json.length() == 0 {
    return false
  }
  match parse_json_obj(usage_json) {
    Some(m) => json_get_str(m, "quotaSource").unwrap_or("") == "provider_api"
    None => false
  }
}

///|
#export_name("shouldClearActiveStallNotice")
pub fn should_clear_active_stall_notice(
  prev_status : String,
  next_status : String,
  prev_issue_kind : String,
) -> Bool {
  prev_status == "running" &&
  next_status != "running" &&
  prev_issue_kind != "stalled"
}

///|
#export_name("classifyTransportOfflineError")
pub fn classify_transport_offline_error(
  is_circuit_open : Bool,
  is_control_error : Bool,
  error_code : String,
  error_retryable : Bool,
  attempt : Int,
) -> String {
  if is_control_error &&
    !error_retryable &&
    (error_code == "conflict" ||
      error_code == "not_found" ||
      error_code == "space_not_found") {
    return "ignore_expected_fence"
  }
  let should_retry = if is_circuit_open {
    false
  } else if is_control_error {
    error_retryable
  } else {
    true
  }
  if attempt == 0 && should_retry {
    "retry"
  } else {
    "report"
  }
}

///|
#export_name("validateLiveRunStatus")
pub fn validate_live_run_status(status : String) -> Bool {
  status == "starting" || status == "running"
}

///|
#export_name("validateLiveInstanceStatus")
pub fn validate_live_instance_status(status : String) -> Bool {
  is_live_agent_status_str(status)
}

///|
#export_name("validateRefreshClaim")
pub fn validate_refresh_claim(
  has_conn_version : Bool,
  conn_version : Int,
  session_instance_id : String,
  row_instance_id : String,
  has_row_version : Bool,
  row_version : Int,
) -> Bool {
  has_conn_version &&
  row_instance_id == session_instance_id &&
  has_row_version &&
  row_version == conn_version
}

///|
#export_name("shouldClaimConnectVersion")
pub fn should_claim_connect_version(
  has_connect_msg : Bool,
  atomic_connect : Bool,
  instance_status : String,
  run_status : String,
  instance_id : String,
) -> Bool {
  has_connect_msg &&
  (atomic_connect || instance_status == "offline") &&
  (run_status == "starting" || run_status == "running") &&
  trim_js(instance_id).length() > 0
}

///|
#export_name("classifyConnectTransitionError")
pub fn classify_connect_transition_error(
  is_control_error : Bool,
  error_code : String,
  error_status : Int,
) -> MbtConnectErrorPreDecision {
  if is_control_error {
    if error_code == "agent_run_not_live" {
      return { action: "client_error", errorCode: "agent_run_not_live" }
    }
    if error_code == "agent_instance_not_live" {
      return { action: "client_error", errorCode: "agent_instance_not_live" }
    }
    if error_status >= 400 && error_status < 500 && error_code != "conflict" {
      return { action: "rethrow", errorCode: "" }
    }
  }
  { action: "retry_read", errorCode: "" }
}

///|
#export_name("evaluateConnectErrorRecovery")
pub fn evaluate_connect_error_recovery(
  recovered_status : String,
  recovered_instance_id : String,
  orig_instance_id : String,
  recovered_instance_status : String,
  has_recovered_version : Bool,
  recovered_version : Int,
  atomic_connect : Bool,
  expected_version : Int,
) -> MbtConnectRecoveryDecision {
  if recovered_status != "starting" && recovered_status != "running" {
    return {
      action: "client_error",
      errorCode: "agent_run_not_live",
      recoveredStatus: "",
      recoveredVersion: 0,
      setRunStatusRunning: false,
    }
  }
  let min_version = if atomic_connect { expected_version + 1 } else { 1 }
  if recovered_instance_id == orig_instance_id &&
    is_live_agent_status_str(recovered_instance_status) &&
    has_recovered_version &&
    recovered_version >= min_version {
    {
      action: "recover",
      errorCode: "",
      recoveredStatus: recovered_instance_status,
      recoveredVersion: recovered_version,
      setRunStatusRunning: atomic_connect,
    }
  } else {
    {
      action: "rethrow",
      errorCode: "",
      recoveredStatus: "",
      recoveredVersion: 0,
      setRunStatusRunning: false,
    }
  }
}

///|
#export_name("buildConnectedAgentJson")
pub fn build_connected_agent_json(input : MbtConnectedAgentInput) -> String {
  let channel_inst_id = if input.channelInstanceId.length() > 0 {
    input.channelInstanceId
  } else {
    "1"
  }
  let meta : Map[String, Json] = match parse_json_obj(input.runContextJson) {
    Some(m) => m
    None => Map([])
  }
  meta["runId"] = json_str(input.runId)
  meta["executionKey"] = json_str(input.executionKey)
  let inst : Map[String, Json] = Map([])
  inst["id"] = json_str(input.instanceId)
  inst["channelInstanceId"] = json_str(channel_inst_id)
  inst["channelId"] = json_str(input.channelId)
  inst["label"] = json_str(
    (if input.agentName.length() > 0 { input.agentName } else { "agent" }) +
    ":" +
    channel_inst_id,
  )
  inst["connectedAt"] = json_str(input.nowIso)
  inst["lastSeenAt"] = json_str(input.nowIso)
  inst["status"] = json_str(input.instanceStatus)
  map_set_nonempty_str(inst, "machineId", input.machineId)
  map_set_nonempty_str(inst, "hostId", input.hostId)
  map_set_nonempty_str(inst, "cwd", input.cwd)
  if input.presentationJson.length() > 0 {
    match parse_json_obj(input.presentationJson) {
      Some(pm) =>
        for k, v in pm {
          inst[k] = v
        }
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["id"] = json_str(input.agentId)
  out["instanceId"] = json_str(input.instanceId)
  out["channelInstanceId"] = json_str(channel_inst_id)
  out["userId"] = json_str(input.ownerUserId)
  out["name"] = json_str(input.agentName)
  out["type"] = json_str(input.runtimeKind)
  out["lifetime"] = json_str("short")
  out["email"] = json_str(input.email)
  out["metadata"] = json_obj(meta)
  out["connectedAt"] = json_str(input.nowIso)
  out["lastSeenAt"] = json_str(input.nowIso)
  out["status"] = json_str(input.instanceStatus)
  if input.summaryPresentationJson.length() > 0 {
    match parse_json_obj(input.summaryPresentationJson) {
      Some(sm) =>
        for k, v in sm {
          out[k] = v
        }
      None => ()
    }
  }
  out["instances"] = json_arr([json_obj(inst)])
  json_stringify(json_obj(out))
}

///|
#export_name("validateBoundChannel")
pub fn validate_bound_channel(
  has_channel_id : Bool,
  msg_channel_id : String,
  bound_channel_id : String,
) -> Bool {
  !has_channel_id || msg_channel_id == bound_channel_id
}

///|
let agent_append_allowed_keys : FixedArray[String] = [
  "appMentions",
  "body",
  "channelId",
  "metadata",
  "replyToMessageId",
  "requestId",
  "type",
]

///|
#export_name("validateAgentAppendEnvelopeKeys")
pub fn validate_agent_append_envelope_keys(keys : FixedArray[String]) -> Bool {
  for i = 0; i < keys.length(); i = i + 1 {
    if !fixed_str_contains(agent_append_allowed_keys, keys[i]) {
      return false
    }
  }
  true
}

///|
let activity_allowed_keys : FixedArray[String] = [
  "activity",
  "afterMessageId",
  "channelId",
  "messageId",
  "requestId",
  "type",
  "underMessageId",
]

///|
#export_name("validateChannelActivityEnvelope")
pub fn validate_channel_activity_envelope(
  input : MbtActivityEnvelopeInput,
) -> MbtActivityEnvelopeResult {
  for i = 0; i < input.keys.length(); i = i + 1 {
    if !fixed_str_contains(activity_allowed_keys, input.keys[i]) {
      return {
        ok: false,
        errorCode: "invalid_agent_message_fields",
        errorReason: "",
        afterMessageId: "",
        underMessageId: "",
        clientMessageId: "",
      }
    }
  }
  let after_id = if input.hasAfter {
    let t = trim_js(input.afterRaw)
    if t.length() == 0 || t.length() > 160 || str_has_whitespace(t) {
      return {
        ok: false,
        errorCode: "invalid_channel_activity",
        errorReason: "after_message_id",
        afterMessageId: "",
        underMessageId: "",
        clientMessageId: "",
      }
    }
    t
  } else {
    ""
  }
  let under_id = if input.hasUnder {
    let t = trim_js(input.underRaw)
    if t.length() == 0 || t.length() > 160 || str_has_whitespace(t) {
      return {
        ok: false,
        errorCode: "invalid_channel_activity",
        errorReason: "under_message_id",
        afterMessageId: "",
        underMessageId: "",
        clientMessageId: "",
      }
    }
    t
  } else {
    ""
  }
  if input.hasAfter && input.hasUnder {
    return {
      ok: false,
      errorCode: "invalid_channel_activity",
      errorReason: "placement_conflict",
      afterMessageId: "",
      underMessageId: "",
      clientMessageId: "",
    }
  }
  let msg_id = if input.hasMessageId {
    if !is_valid_activity_message_id(input.messageIdRaw) {
      return {
        ok: false,
        errorCode: "invalid_channel_activity",
        errorReason: "activity_message_id",
        afterMessageId: "",
        underMessageId: "",
        clientMessageId: "",
      }
    }
    input.messageIdRaw
  } else {
    ""
  }
  {
    ok: true,
    errorCode: "",
    errorReason: "",
    afterMessageId: after_id,
    underMessageId: under_id,
    clientMessageId: msg_id,
  }
}

///|
#export_name("planActivityPlacement")
pub fn plan_activity_placement(
  activity_kind : String,
  explicit_after : String,
  explicit_under : String,
  has_active_channel : Bool,
  active_channel_id : String,
  msg_channel_id : String,
  active_message_id : String,
) -> MbtActivityPlacementPlan {
  let inferred_after = if (activity_kind == "work" || activity_kind == "pull_request") &&
    explicit_after.length() == 0 &&
    explicit_under.length() == 0 &&
    (!has_active_channel || active_channel_id == msg_channel_id) {
    active_message_id
  } else {
    ""
  }
  let effective_after = if explicit_after.length() > 0 {
    explicit_after
  } else {
    inferred_after
  }
  let pr_anchor_under = if explicit_under.length() > 0 {
    explicit_under
  } else {
    effective_after
  }
  {
    inferredAfterMessageId: inferred_after,
    effectiveAfterMessageId: effective_after,
    prAnchorUnder: pr_anchor_under,
  }
}

///|
#export_name("validateWithdrawQuestionId")
pub fn validate_withdraw_question_id(card_request_id : String) -> Bool {
  is_valid_card_request_id(card_request_id)
}

///|
#export_name("validateSettleQueuedSwitch")
pub fn validate_settle_queued_switch(
  switch_request_id : String,
  kind : String,
  selected : String,
) -> Bool {
  trim_js(switch_request_id).length() > 0 &&
  (kind == "model" || kind == "effort") &&
  trim_js(selected).length() > 0
}

///|
#export_name("validateParameterControlInput")
pub fn validate_parameter_control_input(
  msg_channel_id : String,
  bound_channel_id : String,
  source_message_id : String,
) -> Bool {
  msg_channel_id == bound_channel_id &&
  trim_js(source_message_id).length() > 0 &&
  source_message_id.length() <= 300
}

///|
#export_name("validateInboxAckInput")
pub fn validate_inbox_ack_input(
  msg_channel_id : String,
  bound_channel_id : String,
  instance_id : String,
  inbox_id_raw : String,
) -> MbtInboxAckValidation {
  let trimmed = trim_js(inbox_id_raw)
  if msg_channel_id != bound_channel_id ||
    trimmed.length() == 0 ||
    trimmed.length() > 300 {
    return { ok: false, trimmedInboxId: "", requestId: "" }
  }
  let req_id = truncate_str("agent-inbox-ack:" + instance_id + ":" + trimmed, 200)
  { ok: true, trimmedInboxId: trimmed, requestId: req_id }
}

///|
#export_name("planUsageLimitHold")
pub fn plan_usage_limit_hold(
  billing_refusal : Bool,
  scoped_billing_refusal : Bool,
  has_explicit_scope : Bool,
  explicit_scope : String,
  has_quota_scope_reason : Bool,
  quota_scope_reason : String,
  inferred_scope : String,
  has_resets_at : Bool,
  resets_at : String,
) -> MbtUsageLimitHoldPlan {
  let scoped = billing_refusal && scoped_billing_refusal
  let scope = if has_explicit_scope {
    truncate_str(explicit_scope, 64)
  } else if scoped && inferred_scope.length() > 0 {
    truncate_str(inferred_scope, 64)
  } else {
    ""
  }
  let reason = if has_quota_scope_reason {
    truncate_str(quota_scope_reason, 64)
  } else {
    ""
  }
  let resets = if has_resets_at { truncate_str(resets_at, 64) } else { "" }
  {
    hasResetsAt: has_resets_at,
    resetsAt: resets,
    hasQuotaScope: scope.length() > 0,
    quotaScope: scope,
    hasQuotaScopeReason: reason.length() > 0,
    quotaScopeReason: reason,
    billingRefusal: billing_refusal,
    scopedBillingRefusal: scoped,
  }
}

///|
#export_name("planTurnFailurePostCommit")
pub fn plan_turn_failure_post_commit(
  usage_limited : Bool,
  used_up : String,
  has_target : Bool,
  holds_norn : Bool,
) -> String {
  if !usage_limited {
    return "none"
  }
  if used_up == "scope" || used_up == "unresolved" {
    return "offer_retry"
  }
  if has_target && !holds_norn {
    "handoff"
  } else {
    "none"
  }
}

///|
#export_name("shouldCheckRepeatBeforeAppend")
pub fn should_check_repeat_before_append(
  usage_limited : Bool,
  used_up : String,
) -> Bool {
  !usage_limited || used_up == "scope" || used_up == "unresolved"
}

///|
#export_name("formatParameterControlNotice")
pub fn format_parameter_control_notice(
  input : MbtParameterControlNoticeInput,
) -> String {
  let who = sanitize_parameter_label(input.label)
  let parameter = replace_at_signs_fullwidth(input.parameter)
  let named = if parameter.length() > 0 {
    "`" + parameter + "`"
  } else {
    "a parameter"
  }
  let err_text = replace_at_signs_fullwidth(input.error)
  if err_text.length() > 0 {
    let verb = if input.action == "query" { "read" } else { "change" }
    return "Could not " + verb + " " + named + " for " + who + ": " + err_text
  }
  let raw_current = replace_at_signs_fullwidth(input.current)
  let current = if raw_current.length() > 0 { raw_current } else { "not reported" }
  let pending = replace_at_signs_fullwidth(input.pending)
  let filtered_choices : Array[String] = []
  let max_choices = if input.choices.length() > 25 { 25 } else { input.choices.length() }
  for i = 0; i < max_choices; i = i + 1 {
    let c = replace_at_signs_fullwidth(input.choices[i])
    if c.length() > 0 {
      filtered_choices.push(c)
    }
  }
  let raw_notice = replace_at_signs_fullwidth(input.notice)
  let provider_note = if raw_notice.length() > 0 {
    " (" + raw_notice + ")"
  } else {
    ""
  }
  if input.action == "query" {
    let buf = StringBuilder()
    buf.write_string(who)
    buf.write_string(" ")
    buf.write_string(named)
    buf.write_string(": `")
    buf.write_string(current)
    buf.write_string("`")
    buf.write_string(provider_note)
    buf.write_string(".")
    if pending.length() > 0 {
      buf.write_string(" Pending selection: `")
      buf.write_string(pending)
      buf.write_string("`.")
    }
    if filtered_choices.length() > 0 {
      buf.write_string(" Choices: ")
      for i = 0; i < filtered_choices.length(); i = i + 1 {
        if i > 0 {
          buf.write_string(", ")
        }
        buf.write_string(filtered_choices[i])
      }
      buf.write_string(".")
    }
    return buf.to_string()
  }
  if pending.length() > 0 {
    return "Selected " +
      named +
      " to `" +
      pending +
      "` for " +
      who +
      "; awaiting provider confirmation (current: `" +
      current +
      "`)" +
      provider_note +
      "."
  }
  if raw_current.length() == 0 {
    return "The provider has not reported " +
      named +
      " for " +
      who +
      provider_note +
      "."
  }
  "Set " + named + " to `" + current + "` for " + who + provider_note + "."
}

///|
fn parse_history_observability_obj(
  obs : Map[String, Json],
) -> MbtHistoryObservabilityParsed {
  let invalid : MbtHistoryObservabilityParsed = {
    valid: false,
    mode: "",
    limit: 0,
    entryCount: 0,
    afterSequence: 0,
    cursorSequence: 0,
    effectiveAfterSequence: 0,
    replayedSequence: 0,
    tailSequence: 0,
    truncated: false,
  }
  let entry_count = match json_get_num(obs, "entryCount") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let after_seq = match json_get_num(obs, "afterSequence") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let cursor_seq = match json_get_num(obs, "cursorSequence") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let eff_after = match json_get_num(obs, "effectiveAfterSequence") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let replayed_seq = match json_get_num(obs, "replayedSequence") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let tail_seq = match json_get_num(obs, "tailSequence") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let limit = match json_get_num(obs, "limit") {
    Some(n) => if is_safe_integer_double(n) { n.to_int() } else { return invalid }
    None => return invalid
  }
  let mode = json_get_str(obs, "mode").unwrap_or("afterSequence")
  let truncated = json_get_bool(obs, "truncated").unwrap_or(false)
  {
    valid: true,
    mode,
    limit,
    entryCount: entry_count,
    afterSequence: after_seq,
    cursorSequence: cursor_seq,
    effectiveAfterSequence: eff_after,
    replayedSequence: replayed_seq,
    tailSequence: tail_seq,
    truncated,
  }
}

///|
fn build_after_sequence_metric_json(obs : MbtHistoryObservabilityParsed) -> String {
  let out : Map[String, Json] = Map([])
  out["mode"] = json_str("afterSequence")
  out["limit"] = json_int(obs.limit)
  out["entryCount"] = json_int(obs.entryCount)
  out["afterSequence"] = json_int(obs.afterSequence)
  out["cursorSequence"] = json_int(obs.cursorSequence)
  out["effectiveAfterSequence"] = json_int(obs.effectiveAfterSequence)
  out["replayedSequence"] = json_int(obs.replayedSequence)
  out["tailSequence"] = json_int(obs.tailSequence)
  out["truncated"] = json_bool(obs.truncated)
  json_stringify(json_obj(out))
}

///|
#export_name("planJoinBirthMetricsJson")
pub fn plan_join_birth_metrics_json(
  has_after_sequence : Bool,
  history_limit : Int,
  observability_json : String,
) -> FixedArray[String] {
  if has_after_sequence {
    return []
  }
  let out : Array[String] = []
  let birth : Map[String, Json] = Map([])
  birth["mode"] = json_str("join_birth")
  birth["limit"] = json_int(history_limit)
  birth["entryCount"] = json_int(0)
  birth["cursorSequence"] = json_int(0)
  birth["tailSequence"] = json_int(0)
  birth["truncated"] = json_bool(false)
  out.push(json_stringify(json_obj(birth)))
  if observability_json.length() > 0 {
    match parse_json_obj(observability_json) {
      Some(m) => {
        let parsed = parse_history_observability_obj(m)
        if parsed.valid && parsed.entryCount > 0 {
          out.push(build_after_sequence_metric_json(parsed))
        }
      }
      None => ()
    }
  }
  to_fixed_str_array(out)
}

///|
#export_name("planReplayMetricJson")
pub fn plan_replay_metric_json(
  history_limit : Int,
  after_sequence : Int,
  observability_json : String,
  replayed_count : Int,
  max_replayed_seq : Int,
) -> String {
  if observability_json.length() > 0 {
    match parse_json_obj(observability_json) {
      Some(m) => {
        let parsed = parse_history_observability_obj(m)
        if parsed.valid {
          return build_after_sequence_metric_json(parsed)
        }
      }
      None => ()
    }
  }
  let out : Map[String, Json] = Map([])
  out["mode"] = json_str("afterSequence")
  out["limit"] = json_int(history_limit)
  out["entryCount"] = json_int(replayed_count)
  out["afterSequence"] = json_int(after_sequence)
  out["cursorSequence"] = json_int(after_sequence)
  out["replayedSequence"] = json_int(max_replayed_seq)
  out["tailSequence"] = json_int(max_replayed_seq)
  out["truncated"] = json_bool(false)
  json_stringify(json_obj(out))
}
