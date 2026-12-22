///| Collaborator lifecycle planners (stop, interrupt, reborn, handoff, reborn message sender,
///| reconcile response evaluation, agent registration creation & deletion, and live trace activity).

///|
pub(all) struct MbtLifecycleGuardInput {
  hasToken : Bool
  hasSelectedChannel : Bool
  canUseSelectedChannel : Bool
  isStopping : Bool
  isReborning : Bool
}

///|
#export_name("ssIsLifecycleControlBlocked")
pub fn ss_is_lifecycle_control_blocked(input : MbtLifecycleGuardInput) -> Bool {
  !input.hasToken ||
  !input.hasSelectedChannel ||
  !input.canUseSelectedChannel ||
  input.isStopping ||
  input.isReborning
}

///|
pub(all) struct MbtStopAgentPlanInput {
  blocked : Bool
  target : String?
  channelInstanceId : String?
  instanceId : String
}

///|
pub(all) struct MbtStopAgentPlan {
  /// "ignore" | "error" | "reconcile"
  action : String
  errorMessage : String
  target : String
  hasOrdinal : Bool
  ordinal : Int
  instanceId : String
}

///|
#export_name("ssPlanStopAgentInstance")
pub fn ss_plan_stop_agent_instance(
  input : MbtStopAgentPlanInput,
) -> MbtStopAgentPlan {
  if input.blocked {
    return {
      action: "ignore",
      errorMessage: "",
      target: "",
      hasOrdinal: false,
      ordinal: 0,
      instanceId: input.instanceId,
    }
  }
  let target = match input.target {
    Some(t) => if t.length() > 0 { t } else { "" }
    None => ""
  }
  if target.length() == 0 {
    return {
      action: "error",
      errorMessage: "This instance has no channel address to stop.",
      target: "",
      hasOrdinal: false,
      ordinal: 0,
      instanceId: input.instanceId,
    }
  }
  let rawOrd = match input.channelInstanceId {
    Some(s) => s
    None => ""
  }
  let ord = parse_positive_int_strict(rawOrd)
  {
    action: "reconcile",
    errorMessage: "",
    target,
    hasOrdinal: ord > 0,
    ordinal: if ord > 0 { ord } else { 0 },
    instanceId: input.instanceId,
  }
}

///|
pub(all) struct MbtInterruptAgentPlanInput {
  hasToken : Bool
  hasSelectedChannel : Bool
  canUseSelectedChannel : Bool
  rawTarget : String
  instanceId : String?
  hasOrdinal : Bool
  ordinal : Int
}

///|
pub(all) struct MbtInterruptAgentPlan {
  canSend : Bool
  cleanTarget : String
  busyKey : String
  hasOrdinal : Bool
  ordinal : Int
  instanceId : String?
}

///|
#export_name("ssPlanInterruptAgentInstance")
pub fn ss_plan_interrupt_agent_instance(
  input : MbtInterruptAgentPlanInput,
) -> MbtInterruptAgentPlan {
  if !input.hasToken || !input.hasSelectedChannel || !input.canUseSelectedChannel {
    return {
      canSend: false,
      cleanTarget: "",
      busyKey: "",
      hasOrdinal: false,
      ordinal: 0,
      instanceId: None,
    }
  }
  let cleanTarget = strip_leading_at(input.rawTarget)
  let instId = match input.instanceId {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
  let hasInst = match instId {
    Some(_) => true
    None => false
  }
  if cleanTarget.length() == 0 && !hasInst {
    return {
      canSend: false,
      cleanTarget: "",
      busyKey: "",
      hasOrdinal: false,
      ordinal: 0,
      instanceId: None,
    }
  }
  let busyKey = match instId {
    Some(id) => id
    None => cleanTarget
  }
  {
    canSend: true,
    cleanTarget,
    busyKey,
    hasOrdinal: input.hasOrdinal,
    ordinal: input.ordinal,
    instanceId: instId,
  }
}

///|
pub(all) struct MbtRebornAgentPlanInput {
  blocked : Bool
  channelInstanceId : String?
  mentionName : String
  instanceId : String
}

///|
pub(all) struct MbtRebornAgentPlan {
  /// "ignore" | "error" | "reconcile"
  action : String
  errorMessage : String
  target : String
  ordinal : Int
  instanceId : String
}

///|
#export_name("ssPlanRebornAgentInstance")
pub fn ss_plan_reborn_agent_instance(
  input : MbtRebornAgentPlanInput,
) -> MbtRebornAgentPlan {
  if input.blocked {
    return {
      action: "ignore",
      errorMessage: "",
      target: "",
      ordinal: 0,
      instanceId: input.instanceId,
    }
  }
  let rawOrd = match input.channelInstanceId {
    Some(s) => s
    None => ""
  }
  let ord = parse_positive_int_strict(rawOrd)
  if ord <= 0 {
    return {
      action: "error",
      errorMessage: "This instance has no channel instance number to reborn.",
      target: "",
      ordinal: 0,
      instanceId: input.instanceId,
    }
  }
  if input.mentionName.length() == 0 ||
    to_ascii_lower(input.mentionName) == "xmatrix" {
    return {
      action: "error",
      errorMessage: "This agent cannot be reborn from the work controls.",
      target: "",
      ordinal: 0,
      instanceId: input.instanceId,
    }
  }
  {
    action: "reconcile",
    errorMessage: "",
    target: input.mentionName + ":" + ord.to_string(),
    ordinal: ord,
    instanceId: input.instanceId,
  }
}

///|
pub(all) struct MbtHandoffAgentPlanInput {
  hasToken : Bool
  channelIdOverride : String?
  hasSelectedChannel : Bool
  canUseSelectedChannel : Bool
  requestInFlight : Bool
  channelInstanceId : String?
  parsedNaturalChannelInstanceId : String?
  parsedNaturalChannelId : String?
  selectedChannelId : String?
  mentionName : String
  instanceId : String
  rawSuccessorAgent : String?
  navigatorLanguage : String
}

///|
pub(all) struct MbtHandoffAgentPlan {
  /// "busy_error" | "invalid_error" | "reconcile"
  action : String
  errorMessage : String
  target : String
  ordinal : Int
  successorAgent : String
  targetChannelId : String?
  /// "zh" | "en"
  locale : String
}

///|
#export_name("ssPlanHandoffAgentInstance")
pub fn ss_plan_handoff_agent_instance(
  input : MbtHandoffAgentPlanInput,
) -> MbtHandoffAgentPlan {
  let locale = if starts_with_ascii_ci(input.navigatorLanguage, "zh") {
    "zh"
  } else {
    "en"
  }
  let overrideClean = match input.channelIdOverride {
    Some(s) => trim_ws(s)
    None => ""
  }
  let hasChannelAccess = input.hasToken &&
    (
      overrideClean.length() > 0 ||
      (input.hasSelectedChannel && input.canUseSelectedChannel)
    )
  if !hasChannelAccess || input.requestInFlight {
    return {
      action: "busy_error",
      errorMessage: "This instance is already busy with another lifecycle action.",
      target: "",
      ordinal: 0,
      successorAgent: "auto",
      targetChannelId: None,
      locale,
    }
  }
  let rawOrd = match input.channelInstanceId {
    Some(s) => {
      let t = trim_ws(s)
      if t.length() > 0 {
        t
      } else {
        match input.parsedNaturalChannelInstanceId {
          Some(p) => trim_ws(p)
          None => ""
        }
      }
    }
    None =>
      match input.parsedNaturalChannelInstanceId {
        Some(p) => trim_ws(p)
        None => ""
      }
  }
  let ord = parse_positive_int_strict(rawOrd)
  if ord <= 0 ||
    input.mentionName.length() == 0 ||
    to_ascii_lower(input.mentionName) == "xmatrix" {
    return {
      action: "invalid_error",
      errorMessage: "This instance cannot be handed off from the work controls.",
      target: "",
      ordinal: 0,
      successorAgent: "auto",
      targetChannelId: None,
      locale,
    }
  }
  let strippedSuccessor = match input.rawSuccessorAgent {
    Some(s) => strip_leading_at(s)
    None => ""
  }
  let successorAgent = if strippedSuccessor.length() > 0 {
    strippedSuccessor
  } else {
    "auto"
  }
  let targetChannelId : String? = if overrideClean.length() > 0 {
    Some(overrideClean)
  } else {
    match input.parsedNaturalChannelId {
      Some(s) =>
        if s.length() > 0 {
          Some(s)
        } else {
          input.selectedChannelId
        }
      None => input.selectedChannelId
    }
  }
  {
    action: "reconcile",
    errorMessage: "",
    target: input.mentionName + ":" + ord.to_string(),
    ordinal: ord,
    successorAgent,
    targetChannelId,
    locale,
  }
}

///|
pub(all) struct MbtRebornSenderPlanInput {
  hasToken : Bool
  hasSelectedChannel : Bool
  canUseSelectedChannel : Bool
  target : String?
  senderInstanceId : String?
  senderMention : String?
  messageId : String?
  author : String
}

///|
pub(all) struct MbtRebornSenderPlan {
  /// "ignore" | "error" | "reconcile"
  action : String
  errorMessage : String
  target : String
  busyKey : String
  hasOrdinal : Bool
  ordinal : Int
}

///|
#export_name("ssPlanRebornMessageSender")
pub fn ss_plan_reborn_message_sender(
  input : MbtRebornSenderPlanInput,
) -> MbtRebornSenderPlan {
  if !input.hasToken || !input.hasSelectedChannel || !input.canUseSelectedChannel {
    return {
      action: "ignore",
      errorMessage: "",
      target: "",
      busyKey: "",
      hasOrdinal: false,
      ordinal: 0,
    }
  }
  let target = match input.target {
    Some(t) => if t.length() > 0 { t } else { "" }
    None => ""
  }
  if target.length() == 0 {
    return {
      action: "error",
      errorMessage: "This message sender cannot be reborn.",
      target: "",
      busyKey: "",
      hasOrdinal: false,
      ordinal: 0,
    }
  }
  let busyKey = match input.senderInstanceId {
    Some(s) => if s.length() > 0 { s } else { "" }
    None => ""
  }
  let busyKey = if busyKey.length() > 0 {
    busyKey
  } else {
    match input.senderMention {
      Some(s) => if s.length() > 0 { s } else { "" }
      None => ""
    }
  }
  let busyKey = if busyKey.length() > 0 {
    busyKey
  } else {
    match input.messageId {
      Some(s) => if s.length() > 0 { s } else { input.author }
      None => input.author
    }
  }
  let ord = extract_trailing_ordinal(target)
  {
    action: "reconcile",
    errorMessage: "",
    target,
    busyKey,
    hasOrdinal: ord > 0,
    ordinal: if ord > 0 { ord } else { 0 },
  }
}

///|
pub(all) struct MbtReconcileAppliedEntry {
  status : String
  detail : String?
  code : String?
}

///|
pub(all) struct MbtReconcileEvalInput {
  ok : Bool
  actionKind : String
  applied : FixedArray[MbtReconcileAppliedEntry]
  firstPayloadError : String?
  fallbackError : String
}

///|
pub(all) struct MbtReconcileEvalResult {
  ok : Bool
  errorMessage : String?
  errorCode : String?
  agentName : String?
  shouldReconcileInstances : Bool
}

///|
#export_name("ssEvaluateCollaboratorReconcile")
pub fn ss_evaluate_collaborator_reconcile(
  input : MbtReconcileEvalInput,
) -> MbtReconcileEvalResult {
  if !input.ok {
    let mut failedDetail : String? = None
    let mut failedCode : String? = None
    for i = 0; i < input.applied.length(); i = i + 1 {
      let entry = input.applied[i]
      if entry.status == "error" {
        failedDetail = entry.detail
        failedCode = entry.code
        break
      }
    }
    let detailStr = match failedDetail {
      Some(d) => if d.length() > 0 { d } else { "" }
      None => ""
    }
    let payloadErrStr = match input.firstPayloadError {
      Some(e) => if e.length() > 0 { e } else { "" }
      None => ""
    }
    let firstError = if detailStr.length() > 0 {
      detailStr
    } else if payloadErrStr.length() > 0 {
      payloadErrStr
    } else {
      input.fallbackError
    }
    return {
      ok: false,
      errorMessage: Some(firstError),
      errorCode: failedCode,
      agentName: None,
      shouldReconcileInstances: false,
    }
  }
  let isStopKind = input.actionKind == "stop" || input.actionKind == "stop_all"
  let mut hasSkipped = false
  for i = 0; i < input.applied.length(); i = i + 1 {
    if input.applied[i].status == "skipped" {
      hasSkipped = true
      break
    }
  }
  let shouldReconcileInstances = isStopKind &&
    (input.applied.length() == 0 || hasSkipped)
  let agentName = if input.applied.length() > 0 {
    match input.applied[0].detail {
      Some(d) => if d.length() > 0 { Some(d) } else { None }
      None => None
    }
  } else {
    None
  }
  {
    ok: true,
    errorMessage: None,
    errorCode: None,
    agentName,
    shouldReconcileInstances,
  }
}

///|
pub(all) struct MbtLiveTraceActivityInput {
  hasInstance : Bool
  staleActivity : String?
  instanceActivity : String?
  instanceStatus : String
  hasInstanceId : Bool
}

///|
#export_name("ssResolveLiveTraceActivity")
pub fn ss_resolve_live_trace_activity(
  input : MbtLiveTraceActivityInput,
) -> String? {
  if input.hasInstance {
    match input.staleActivity {
      Some(s) => if s.length() > 0 { return Some(s) }
      None => ()
    }
    match input.instanceActivity {
      Some(s) => if s.length() > 0 { return Some(s) }
      None => ()
    }
    if input.instanceStatus == "busy" {
      return Some("Processing")
    }
    return None
  }
  if input.hasInstanceId {
    Some("Instance is no longer live")
  } else {
    None
  }
}

///|
pub(all) struct MbtOpenAgentCreateGuardInput {
  hasUser : Bool
  hasCurrentSpace : Bool
  currentSpaceName : String
  canCreateAgent : Bool
}

///|
pub(all) struct MbtOpenAgentCreateGuardResult {
  allowed : Bool
  errorMessage : String
}

///|
#export_name("ssCheckOpenAgentCreate")
pub fn ss_check_open_agent_create(
  input : MbtOpenAgentCreateGuardInput,
) -> MbtOpenAgentCreateGuardResult {
  if !input.hasUser || !input.canCreateAgent {
    let msg = if input.hasCurrentSpace {
      "Only owners and admins can add Agents to " + input.currentSpaceName + "."
    } else {
      "Choose a Space before adding an agent."
    }
    return { allowed: false, errorMessage: msg }
  }
  { allowed: true, errorMessage: "" }
}

///|
pub(all) struct MbtSaveAgentConfigValidateInput {
  hasDialog : Bool
  saving : Bool
  rawName : String
  rawRuntime : String
  presetId : String
  presetRuntime : String
  presetDisplayName : String
  hasTargetSpace : Bool
  hasUser : Bool
  canCreateAgent : Bool
  hasToken : Bool
  hasMachineId : Bool
}

///|
pub(all) struct MbtSaveAgentConfigValidation {
  /// "ignore" | "error" | "proceed"
  status : String
  errorMessage : String
  name : String
  runtime : String
  harnessSeed : String
  confirmDisplayName : String
}

///|
#export_name("ssValidateSaveAgentConfig")
pub fn ss_validate_save_agent_config(
  input : MbtSaveAgentConfigValidateInput,
) -> MbtSaveAgentConfigValidation {
  let empty : MbtSaveAgentConfigValidation = {
    status: "ignore",
    errorMessage: "",
    name: "",
    runtime: "",
    harnessSeed: "",
    confirmDisplayName: "",
  }
  if !input.hasDialog || input.saving {
    return empty
  }
  let name = trim_ws(input.rawName)
  let trimmedRuntime = trim_ws(input.rawRuntime)
  let runtime = if trimmedRuntime.length() > 0 {
    trimmedRuntime
  } else {
    input.presetRuntime
  }
  if name.length() == 0 {
    return { ..empty, status: "error", errorMessage: "Name the agent" }
  }
  if runtime.length() == 0 {
    return {
      ..empty,
      status: "error",
      errorMessage: "Choose how this agent runs",
    }
  }
  if !input.hasTargetSpace || !input.hasUser || !input.canCreateAgent {
    return {
      ..empty,
      status: "error",
      errorMessage: "Only Space owners and admins can add Agents to this Space.",
    }
  }
  if !input.hasToken || !input.hasMachineId {
    return {
      ..empty,
      status: "error",
      errorMessage: "Add an agent from the xMatrix desktop app on the machine it runs on.",
    }
  }
  let isCustom = input.presetId == "custom"
  {
    status: "proceed",
    errorMessage: "",
    name,
    runtime,
    harnessSeed: if isCustom { runtime } else { input.presetId },
    confirmDisplayName: if isCustom { name } else { input.presetDisplayName },
  }
}
