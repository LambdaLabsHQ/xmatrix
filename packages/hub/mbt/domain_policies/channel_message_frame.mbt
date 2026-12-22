///|
pub(all) struct MbtEditMentionScope {
  body : String
  hasBroadcast : Bool
  hasExact : Bool
}

///|
pub(all) struct MbtDefaultWorkTargetInput {
  hasContainerKind : Bool
  containerKind : String
  senderKind : String
  messageKind : String
  isQuietWithVoiceHandoff : Bool
  messageId : String
  isAgentContext : Bool
  hasConnectorResultVisibility : Bool
  isScheduledAutomation : Bool
  hasCrossChannelReplyRelay : Bool
  hasConnectorWakeTarget : Bool
  hasAutoLaunch : Bool
  hasStopCommand : Bool
  hasInterruptCommand : Bool
  hasControlCommands : Bool
  hasGoalCommands : Bool
  isOnlyCollaboratorDecl : Bool
  hasBlockRevisionCommand : Bool
  hasHandoffOrReborn : Bool
  hasBroadcast : Bool
  hasExact : Bool
  hasHarnessCapability : Bool
}

///|
pub(all) struct MbtAgentDeliveryIntentInput {
  senderKind : String
  hasConnectorWakeTarget : Bool
  connectorWakeTargetInstanceId : String?
  recipientInstanceId : String?
  isStructuralContext : Bool
  isControlPlaneCommand : Bool
  hasBroadcast : Bool
  hasExact : Bool
  isScheduledAutomation : Bool
  addressesRecipient : Bool
  channelIntentIsContext : Bool
  workTarget : String?
}

///|
pub(all) struct MbtEditedWakeInput {
  senderKind : String
  hasConnectorWakeTarget : Bool
  editedByKind : String?
  editedByInstanceId : String?
  recipientInstanceId : String?
  isStructuralContext : Bool
  isControlPlaneCommand : Bool
  isScheduledAutomation : Bool
  scopeHasBroadcast : Bool
  scopeHasExact : Bool
  scopeAddressesRecipient : Bool
}

///|
pub(all) struct MbtChannelMessageFieldsInput {
  channelId : String?
  messageId : String?
  sentAt : String?
  hasBody : Bool
  bodyLength : Int
  hasSequence : Bool
  sequence : Double
  hasFrom : Bool
  position : String?
  parentMessageId : String?
  afterMessageId : String?
  replyToMessageId : String?
  hasEntityVersion : Bool
  entityVersion : Double
  editedAt : String?
  hasPreviousBody : Bool
  previousBodySameAsBody : Bool
  previousBodyLength : Int
  hasEditStart : Bool
  editStart : Double
  movedAt : String?
  recalledAt : String?
  deletedAt : String?
}

///|
pub(all) struct MbtChannelMessageFieldsResult {
  channelId : String
  messageId : String
  sentAt : String
  sequence : Int
  position : String?
  parentMessageId : String?
  afterMessageId : String?
  replyToMessageId : String?
  hasEntityVersion : Bool
  entityVersion : Int
  editedAt : String?
  keepPreviousBody : Bool
  hasValidEditStart : Bool
  editStart : Int
  movedAt : String?
  recalledAt : String?
  deletedAt : String?
}

///|
fn bounded_opt_id(v : String?) -> String? {
  match v {
    Some(s) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    None => None
  }
}

///|
#export_name("workTargetMetadataValue")
pub fn work_target_metadata_value(
  mode : String,
  targetInstanceId : String?,
) -> String {
  if mode == "all_live" {
    return "all_live"
  }
  match targetInstanceId {
    Some(id) => id
    None => "none"
  }
}

///|
#export_name("workTargetInstanceIdOf")
pub fn work_target_instance_id_of(raw : String?) -> String? {
  bounded_opt_id(raw)
}

///|
#export_name("effectiveEditMentionScope")
pub fn effective_edit_mention_scope(
  nextBody : String,
  hasPreviousBody : Bool,
  prevHasBroadcast : Bool,
  nextHasBroadcast : Bool,
  prevExactTokens : FixedArray[String],
  nextExactTokens : FixedArray[String],
  authorKind : String?,
) -> MbtEditMentionScope {
  if !hasPreviousBody {
    return {
      body: nextBody,
      hasBroadcast: nextHasBroadcast,
      hasExact: nextExactTokens.length() > 0,
    }
  }
  let added_broadcast = nextHasBroadcast && !prevHasBroadcast
  let prev_counts : Map[String, Int] = Map([])
  for i = 0; i < prevExactTokens.length(); i = i + 1 {
    let tok = prevExactTokens[i]
    prev_counts[tok] = prev_counts.get(tok).unwrap_or(0) + 1
  }
  let next_order : Array[String] = []
  let next_counts : Map[String, Int] = Map([])
  for i = 0; i < nextExactTokens.length(); i = i + 1 {
    let tok = nextExactTokens[i]
    if !next_counts.contains(tok) {
      next_order.push(tok)
    }
    next_counts[tok] = next_counts.get(tok).unwrap_or(0) + 1
  }
  let added_tokens : Array[String] = []
  for i = 0; i < next_order.length(); i = i + 1 {
    let tok = next_order[i]
    let nc = next_counts.get(tok).unwrap_or(0)
    let pc = prev_counts.get(tok).unwrap_or(0)
    if nc > pc {
      added_tokens.push("@" + tok)
    }
  }
  if added_broadcast {
    return { body: "@all", hasBroadcast: true, hasExact: added_tokens.length() > 0 }
  }
  if added_tokens.length() > 0 {
    return {
      body: join_strs(added_tokens, " "),
      hasBroadcast: false,
      hasExact: true,
    }
  }
  match authorKind {
    Some(k) =>
      if k == "agent" {
        return { body: "", hasBroadcast: false, hasExact: false }
      }
    None => ()
  }
  {
    body: nextBody,
    hasBroadcast: nextHasBroadcast,
    hasExact: nextExactTokens.length() > 0,
  }
}

///|
#export_name("canonicalEditWakeMentionScope")
pub fn canonical_edit_wake_mention_scope(
  hasBroadcast : Bool,
  hasExact : Bool,
  exactTokens : FixedArray[String],
) -> String {
  if hasBroadcast {
    return "@all"
  }
  if hasExact {
    let seen : Map[String, Bool] = Map([])
    let parts : Array[String] = []
    for i = 0; i < exactTokens.length(); i = i + 1 {
      let tok = exactTokens[i]
      if !seen.contains(tok) {
        seen[tok] = true
        parts.push("@" + tok)
      }
    }
    return join_strs(parts, " ")
  }
  ""
}

///|
#export_name("addedSummonTexts")
pub fn added_summon_texts(
  previousSummons : FixedArray[String],
  nextSummons : FixedArray[String],
) -> FixedArray[String] {
  let prev_counts : Map[String, Int] = Map([])
  for i = 0; i < previousSummons.length(); i = i + 1 {
    let full = trim_js(previousSummons[i])
    if full.length() == 0 {
      continue
    }
    let key = full.to_lower()
    prev_counts[key] = prev_counts.get(key).unwrap_or(0) + 1
  }
  let added : Array[String] = []
  for i = 0; i < nextSummons.length(); i = i + 1 {
    let full = trim_js(nextSummons[i])
    if full.length() == 0 {
      continue
    }
    let key = full.to_lower()
    let prev = prev_counts.get(key).unwrap_or(0)
    if prev > 0 {
      prev_counts[key] = prev - 1
    } else {
      added.push(full)
    }
  }
  to_fixed_array(added)
}

///|
#export_name("shouldResolveDefaultWorkTarget")
pub fn should_resolve_default_work_target(
  input : MbtDefaultWorkTargetInput,
) -> Bool {
  if input.hasContainerKind && input.containerKind != "channel" {
    return false
  }
  if input.senderKind != "user" && input.senderKind != "agent" {
    return false
  }
  if input.messageKind != "xmatrix.message.text" && !input.isQuietWithVoiceHandoff {
    return false
  }
  if str_starts_with(input.messageId, "thread-root:") {
    return false
  }
  if input.isAgentContext || input.hasConnectorResultVisibility ||
    input.isScheduledAutomation || input.hasCrossChannelReplyRelay ||
    input.hasConnectorWakeTarget || input.hasAutoLaunch ||
    input.hasStopCommand || input.hasInterruptCommand ||
    input.hasControlCommands || input.hasGoalCommands ||
    input.isOnlyCollaboratorDecl || input.hasBlockRevisionCommand ||
    input.hasHandoffOrReborn || input.hasBroadcast ||
    input.hasExact || input.hasHarnessCapability {
    return false
  }
  true
}

///|
#export_name("isStructuralContextMessage")
pub fn is_structural_context_message(
  hasContainerKind : Bool,
  containerKind : String,
  messageId : String,
  hasConnectorResultVisibility : Bool,
  isAgentContext : Bool,
) -> Bool {
  if hasContainerKind && containerKind != "channel" {
    return true
  }
  if str_starts_with(messageId, "thread-root:") {
    return true
  }
  hasConnectorResultVisibility || isAgentContext
}

///|
#export_name("channelMessageDeliveryIntent")
pub fn channel_message_delivery_intent(
  isStructuralContext : Bool,
  hasAutoLaunch : Bool,
  hasReuseHarness : Bool,
) -> String {
  if isStructuralContext || hasAutoLaunch || hasReuseHarness {
    "context"
  } else {
    "work"
  }
}

///|
#export_name("agentChannelMessageDeliveryIntent")
pub fn agent_channel_message_delivery_intent(
  input : MbtAgentDeliveryIntentInput,
) -> String {
  if input.senderKind == "app" || input.hasConnectorWakeTarget {
    if !input.hasConnectorWakeTarget {
      return "context"
    }
    match input.connectorWakeTargetInstanceId {
      None => return "work"
      Some(tid) =>
        if tid.length() == 0 {
          return "work"
        } else {
          return match input.recipientInstanceId {
            Some(rid) => if rid == tid { "work" } else { "context" }
            None => "context"
          }
        }
    }
  }
  if input.isStructuralContext || input.isControlPlaneCommand {
    return "context"
  }
  let addressed = input.hasExact && !input.hasBroadcast
  if input.hasBroadcast && !input.isScheduledAutomation {
    return "work"
  }
  if addressed {
    return if input.addressesRecipient { "work" } else { "context" }
  }
  if input.channelIntentIsContext {
    return "context"
  }
  if !input.isScheduledAutomation {
    match input.workTarget {
      None => return "work"
      Some(wt) => {
        if wt == "none" {
          return "context"
        }
        if wt == "all_live" {
          return "work"
        }
        return match input.recipientInstanceId {
          Some(rid) => if rid == wt { "work" } else { "context" }
          None => "context"
        }
      }
    }
  }
  if input.addressesRecipient { "work" } else { "context" }
}

///|
#export_name("agentChannelMessageRequestsInterrupt")
pub fn agent_channel_message_requests_interrupt(
  senderKind : String,
  deliveryIntent : String,
) -> Bool {
  senderKind != "app" && deliveryIntent == "work"
}

///|
#export_name("agentChannelMessageMaySteer")
pub fn agent_channel_message_may_steer(
  requestsInterrupt : Bool,
  addressesRecipient : Bool,
) -> Bool {
  requestsInterrupt && !addressesRecipient
}

///|
#export_name("agentEditedMessageShouldWake")
pub fn agent_edited_message_should_wake(
  input : MbtEditedWakeInput,
) -> Bool {
  if input.senderKind == "app" || input.hasConnectorWakeTarget {
    return false
  }
  match (input.editedByKind, input.editedByInstanceId, input.recipientInstanceId) {
    (Some(ek), Some(eid), Some(rid)) =>
      if ek == "agent" && eid.length() > 0 && rid.length() > 0 && eid == rid {
        return false
      }
    _ => ()
  }
  if input.isStructuralContext || input.isControlPlaneCommand {
    return false
  }
  if input.scopeHasBroadcast && !input.isScheduledAutomation {
    return true
  }
  let addressed = input.scopeHasExact && !input.scopeHasBroadcast
  if addressed || input.isScheduledAutomation {
    return input.scopeAddressesRecipient
  }
  true
}

///|
#export_name("agentEditedMessageMaySteer")
pub fn agent_edited_message_may_steer(
  senderKind : String,
  addressesRecipient : Bool,
) -> Bool {
  senderKind != "app" && !addressesRecipient
}

///|
#export_name("normalizeChannelMessageFields")
pub fn normalize_channel_message_fields(
  input : MbtChannelMessageFieldsInput,
) -> MbtChannelMessageFieldsResult? {
  let channel_id = match bounded_opt_id(input.channelId) {
    Some(v) => v
    None => return None
  }
  let message_id = match bounded_opt_id(input.messageId) {
    Some(v) => v
    None => return None
  }
  let sent_at = match bounded_opt_id(input.sentAt) {
    Some(v) => v
    None => return None
  }
  if !input.hasBody || !input.hasFrom || !input.hasSequence ||
    !is_safe_nonneg_int_double(input.sequence) || input.sequence < 1.0 {
    return None
  }
  let edited_at = bounded_opt_id(input.editedAt)
  let recalled_at = bounded_opt_id(input.recalledAt)
  let deleted_at = bounded_opt_id(input.deletedAt)
  let has_edited_at = edited_at is Some(_)
  let has_recalled_at = recalled_at is Some(_)
  let has_deleted_at = deleted_at is Some(_)
  let keep_prev = !has_recalled_at && !has_deleted_at && has_edited_at &&
    input.hasPreviousBody && !input.previousBodySameAsBody &&
    input.previousBodyLength <= 16384
  let valid_edit_start = input.hasEditStart &&
    is_safe_nonneg_int_double(input.editStart) &&
    input.editStart <= input.bodyLength.to_double() &&
    has_edited_at && !has_recalled_at && !has_deleted_at
  let valid_ev = input.hasEntityVersion &&
    is_safe_nonneg_int_double(input.entityVersion) &&
    input.entityVersion > 0.0
  Some({
    channelId: channel_id,
    messageId: message_id,
    sentAt: sent_at,
    sequence: input.sequence.to_int(),
    position: bounded_opt_id(input.position),
    parentMessageId: bounded_opt_id(input.parentMessageId),
    afterMessageId: bounded_opt_id(input.afterMessageId),
    replyToMessageId: bounded_opt_id(input.replyToMessageId),
    hasEntityVersion: valid_ev,
    entityVersion: if valid_ev { input.entityVersion.to_int() } else { 0 },
    editedAt: edited_at,
    keepPreviousBody: keep_prev,
    hasValidEditStart: valid_edit_start,
    editStart: if valid_edit_start { input.editStart.to_int() } else { 0 },
    movedAt: bounded_opt_id(input.movedAt),
    recalledAt: recalled_at,
    deletedAt: deleted_at,
  })
}
