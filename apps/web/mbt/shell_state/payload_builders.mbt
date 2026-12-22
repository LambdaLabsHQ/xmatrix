///| Request payload builders, list/set projection helpers, URL/key builders,
///| and Effect-as-Data helpers for `use-workspace-shell-state.ts` and `use-workspace-shell-actions.ts`.

///|
fn is_uri_component_unreserved(cu : Int) -> Bool {
  (cu >= 65 && cu <= 90) ||
  (cu >= 97 && cu <= 122) ||
  (cu >= 48 && cu <= 57) ||
  cu == 45 ||
  cu == 95 ||
  cu == 46 ||
  cu == 33 ||
  cu == 126 ||
  cu == 42 ||
  cu == 39 ||
  cu == 40 ||
  cu == 41
}

///|
fn hex_upper_digit(n : Int) -> Char {
  let d = n & 15
  Int::unsafe_to_char(if d < 10 { 48 + d } else { 55 + d })
}

///|
fn write_pct_byte(buf : StringBuilder, byte : Int) -> Unit {
  buf.write_char('%')
  buf.write_char(hex_upper_digit((byte >> 4) & 15))
  buf.write_char(hex_upper_digit(byte & 15))
}

///|
fn encode_uri_component(s : String) -> String {
  let buf = StringBuilder()
  let len = s.length()
  let mut i = 0
  while i < len {
    let cu = s.code_unit_at(i).to_int()
    if cu < 128 && is_uri_component_unreserved(cu) {
      buf.write_char(Int::unsafe_to_char(cu))
      i = i + 1
    } else if cu < 0x80 {
      write_pct_byte(buf, cu)
      i = i + 1
    } else if cu < 0x800 {
      write_pct_byte(buf, 0xC0 | (cu >> 6))
      write_pct_byte(buf, 0x80 | (cu & 0x3F))
      i = i + 1
    } else if cu >= 0xD800 && cu <= 0xDBFF && i + 1 < len {
      let lo = s.code_unit_at(i + 1).to_int()
      if lo >= 0xDC00 && lo <= 0xDFFF {
        let cp = 0x10000 + ((cu - 0xD800) << 10) + (lo - 0xDC00)
        write_pct_byte(buf, 0xF0 | (cp >> 18))
        write_pct_byte(buf, 0x80 | ((cp >> 12) & 0x3F))
        write_pct_byte(buf, 0x80 | ((cp >> 6) & 0x3F))
        write_pct_byte(buf, 0x80 | (cp & 0x3F))
        i = i + 2
      } else {
        write_pct_byte(buf, 0xE0 | (cu >> 12))
        write_pct_byte(buf, 0x80 | ((cu >> 6) & 0x3F))
        write_pct_byte(buf, 0x80 | (cu & 0x3F))
        i = i + 1
      }
    } else {
      write_pct_byte(buf, 0xE0 | (cu >> 12))
      write_pct_byte(buf, 0x80 | ((cu >> 6) & 0x3F))
      write_pct_byte(buf, 0x80 | (cu & 0x3F))
      i = i + 1
    }
  }
  buf.to_string()
}

///|
#export_name("ssBuildEmbedChannelPath")
pub fn ss_build_embed_channel_path(
  spaceId : String,
  channelId : String,
) -> String {
  "/app/" +
  encode_uri_component(spaceId) +
  "/channels/" +
  encode_uri_component(channelId)
}

///|
#export_name("ssBuildHistoryPreloadKey")
pub fn ss_build_history_preload_key(
  userId : String?,
  accessToken : String,
  channelId : String,
) -> String {
  let uJson = match userId {
    Some(u) => json_escape_string(u)
    None => "null"
  }
  "[" +
  uJson +
  "," +
  json_escape_string(accessToken) +
  "," +
  json_escape_string(channelId) +
  "]"
}

///|
#export_name("ssBuildStringTupleKey")
pub fn ss_build_string_tuple_key(parts : FixedArray[String]) -> String {
  make_json_tuple_key(parts)
}

///|
pub(all) struct MbtWorkspaceRefetchIntervalInput {
  documentHidden : Bool
  relayPushConnected : Bool
  hasWorkspaceError : Bool
  refreshIntervalMs : Int
}

///|
pub(all) struct MbtWorkspaceRefetchIntervalResult {
  enabled : Bool
  intervalMs : Int
}

///|
#export_name("ssPlanWorkspaceRefetchInterval")
pub fn ss_plan_workspace_refetch_interval(
  input : MbtWorkspaceRefetchIntervalInput,
) -> MbtWorkspaceRefetchIntervalResult {
  if input.documentHidden || (input.relayPushConnected && !input.hasWorkspaceError) {
    return { enabled: false, intervalMs: 0 }
  }
  { enabled: true, intervalMs: input.refreshIntervalMs }
}

///|
pub(all) struct MbtChannelReadSeqEntry {
  channelId : String
  hasReadSequence : Bool
  readSequence : Double
}

///|
pub(all) struct MbtObservedReadSeqEntry {
  channelId : String
  readSequence : Double
}

///|
pub(all) struct MbtChannelReadSeqUpdate {
  channelId : String
  readSequence : Double
}

///|
#export_name("ssDiffObservedChannelReadSequences")
pub fn ss_diff_observed_channel_read_sequences(
  channels : FixedArray[MbtChannelReadSeqEntry],
  observed : FixedArray[MbtObservedReadSeqEntry],
) -> FixedArray[MbtChannelReadSeqUpdate] {
  let updates : Array[MbtChannelReadSeqUpdate] = []
  for i = 0; i < channels.length(); i = i + 1 {
    let ch = channels[i]
    if !ch.hasReadSequence {
      continue
    }
    let mut found = false
    let mut prevSeq = 0.0
    for j = 0; j < observed.length(); j = j + 1 {
      if observed[j].channelId == ch.channelId {
        found = true
        prevSeq = observed[j].readSequence
        break
      }
    }
    if !found || prevSeq != ch.readSequence {
      updates.push({ channelId: ch.channelId, readSequence: ch.readSequence })
    }
  }
  FixedArray::makei(updates.length(), fn(i) { updates[i] })
}

///|
#export_name("ssCollectEventViewChannelIds")
pub fn ss_collect_event_view_channel_ids(
  eventChannelIds : FixedArray[String],
) -> FixedArray[String] {
  let deduped = dedup_non_empty_strings(eventChannelIds)
  FixedArray::makei(deduped.length() + 1, fn(i) {
    if i == 0 {
      ""
    } else {
      deduped[i - 1]
    }
  })
}

///|
#export_name("ssCollectAgentSenderIds")
pub fn ss_collect_agent_sender_ids(
  senderIds : FixedArray[String],
) -> FixedArray[String] {
  dedup_non_empty_strings(senderIds)
}

///|
pub(all) struct MbtOutgoingFilterItem {
  clientMessageId : String
  replyToMessageId : String?
}

///|
pub(all) struct MbtAuthorizedHistoryItem {
  messageId : String
  authorLabel : String
  body : String
  recalled : Bool
  hasSequence : Bool
  sequence : Double
}

///|
pub(all) struct MbtRenderableOutgoingMatch {
  outgoingIndex : Int
  hasReplyTarget : Bool
  replyMessageId : String
  replyAuthor : String
  replyBody : String
  hasReplySequence : Bool
  replySequence : Double
}

///|
#export_name("ssProjectRenderableOutgoing")
pub fn ss_project_renderable_outgoing(
  outgoing : FixedArray[MbtOutgoingFilterItem],
  authorized : FixedArray[MbtAuthorizedHistoryItem],
) -> FixedArray[MbtRenderableOutgoingMatch] {
  let out : Array[MbtRenderableOutgoingMatch] = []
  for i = 0; i < outgoing.length(); i = i + 1 {
    let item = outgoing[i]
    let mut alreadyInHistory = false
    for j = 0; j < authorized.length(); j = j + 1 {
      if authorized[j].messageId == item.clientMessageId {
        alreadyInHistory = true
        break
      }
    }
    if alreadyInHistory {
      continue
    }
    let mut hasReplyTarget = false
    let mut replyMessageId = ""
    let mut replyAuthor = ""
    let mut replyBody = ""
    let mut hasReplySequence = false
    let mut replySequence = 0.0
    match item.replyToMessageId {
      Some(rid) =>
        if rid.length() > 0 {
          for j = 0; j < authorized.length(); j = j + 1 {
            if authorized[j].messageId == rid {
              let target = authorized[j]
              hasReplyTarget = true
              replyMessageId = target.messageId
              replyAuthor = target.authorLabel
              replyBody = if target.recalled {
                "Message recalled"
              } else {
                target.body
              }
              hasReplySequence = target.hasSequence
              replySequence = target.sequence
              break
            }
          }
        }
      None => ()
    }
    out.push({
      outgoingIndex: i,
      hasReplyTarget,
      replyMessageId,
      replyAuthor,
      replyBody,
      hasReplySequence,
      replySequence,
    })
  }
  FixedArray::makei(out.length(), fn(i) { out[i] })
}

///|
pub(all) struct MbtRegistrationCommandBuildInput {
  commandId : String
  spaceId : String
  ownerUserId : String
  machineId : String
  harness : String
  displayName : String
  models : FixedArray[String]
  description : String
  availability : String
  capabilitiesJson : String
  launchRuntime : String
  launchRuntimeArgs : FixedArray[String]
  backend : String?
  accessJson : String?
  defaultWorkspace : String?
}

///|
#export_name("ssBuildAgentRegistrationCommandJson")
pub fn ss_build_agent_registration_command_json(
  input : MbtRegistrationCommandBuildInput,
) -> String {
  let keyObj : Map[String, Json] = Map([])
  keyObj["spaceId"] = Json::string(input.spaceId)
  keyObj["ownerUserId"] = Json::string(input.ownerUserId)
  keyObj["machineId"] = Json::string(input.machineId)
  keyObj["harness"] = Json::string(input.harness)

  let launchObj : Map[String, Json] = Map([])
  launchObj["runtime"] = Json::string(input.launchRuntime)
  let argsArr : Array[Json] = []
  for i = 0; i < input.launchRuntimeArgs.length(); i = i + 1 {
    argsArr.push(Json::string(input.launchRuntimeArgs[i]))
  }
  launchObj["runtimeArgs"] = Json::array(argsArr)
  match input.backend {
    Some(b) => if b.length() > 0 { launchObj["backend"] = Json::string(b) }
    None => ()
  }
  match input.accessJson {
    Some(aj) =>
      if aj.length() > 0 {
        match (try Some(@json.parse(aj)) catch { _ => None }) {
          Some(parsedAccess) => launchObj["access"] = parsedAccess
          None => ()
        }
      }
    None => ()
  }

  let modelsArr : Array[Json] = []
  for i = 0; i < input.models.length(); i = i + 1 {
    modelsArr.push(Json::string(input.models[i]))
  }
  let capsJson = match (try Some(@json.parse(input.capabilitiesJson)) catch { _ => None }) {
    Some(Json::Array(arr)) => Json::array(arr)
    _ => Json::array([])
  }

  let envObj : Map[String, Json] = Map([])
  envObj["schemaVersion"] = Json::number(1.0)
  envObj["enabled"] = Json::boolean(true)
  envObj["models"] = Json::array(modelsArr)
  envObj["description"] = Json::string(input.description)
  envObj["availability"] = Json::string(input.availability)
  envObj["capabilities"] = capsJson
  envObj["launch"] = Json::object(launchObj)

  let root : Map[String, Json] = Map([])
  root["action"] = Json::string("create")
  root["commandId"] = Json::string(input.commandId)
  root["key"] = Json::object(keyObj)
  root["displayName"] = Json::string(input.displayName)
  root["environment"] = Json::object(envObj)
  match input.defaultWorkspace {
    Some(ws) =>
      if ws.length() > 0 {
        root["defaultWorkspace"] = Json::string(ws)
      }
    None => ()
  }
  Json::object(root).stringify()
}

///|
pub(all) struct MbtCollaboratorActionPayloadInput {
  kind : String
  target : String
  hasOrdinal : Bool
  ordinal : Int
  instanceId : String?
  hasTo : Bool
  toAgent : String
  toOrdinal : Int
}

///|
#export_name("ssBuildCollaboratorActionJson")
pub fn ss_build_collaborator_action_json(
  input : MbtCollaboratorActionPayloadInput,
) -> String {
  let obj : Map[String, Json] = Map([])
  obj["kind"] = Json::string(input.kind)
  obj["target"] = Json::string(input.target)
  if input.hasOrdinal {
    obj["ordinal"] = Json::number(input.ordinal.to_double())
  }
  match input.instanceId {
    Some(id) => if id.length() > 0 { obj["instanceId"] = Json::string(id) }
    None => ()
  }
  if input.hasTo {
    let toObj : Map[String, Json] = Map([])
    toObj["agent"] = Json::string(input.toAgent)
    toObj["ordinal"] = Json::number(input.toOrdinal.to_double())
    obj["to"] = Json::object(toObj)
  }
  Json::object(obj).stringify()
}

///|
pub(all) struct MbtDismissProblemPlanInput {
  hasTargetChannelId : Bool
  hasToken : Bool
  targetIdCount : Int
  retryIdCount : Int
}

///|
pub(all) struct MbtDismissProblemPlan {
  shouldRun : Bool
  cancelQuotaRetries : Bool
}

///|
#export_name("ssPlanDismissProblemMessage")
pub fn ss_plan_dismiss_problem_message(
  input : MbtDismissProblemPlanInput,
) -> MbtDismissProblemPlan {
  if !input.hasTargetChannelId || !input.hasToken || input.targetIdCount == 0 {
    return { shouldRun: false, cancelQuotaRetries: false }
  }
  { shouldRun: true, cancelQuotaRetries: input.retryIdCount > 0 }
}

///|
#export_name("ssIsDismissRecallTolerableError")
pub fn ss_is_dismiss_recall_tolerable_error(
  isApiError : Bool,
  status : Int,
) -> Bool {
  isApiError && status == 404
}

///|
pub(all) struct MbtInstallDesktopCliResultInput {
  ok : Bool
  reason : String?
}

///|
pub(all) struct MbtInstallDesktopCliResultPlan {
  /// "open_install_and_missing" | "set_missing" | "refresh_daemon_status"
  action : String
}

///|
#export_name("ssPlanInstallDesktopCliResult")
pub fn ss_plan_install_desktop_cli_result(
  input : MbtInstallDesktopCliResultInput,
) -> MbtInstallDesktopCliResultPlan {
  if !input.ok {
    let isNoSeed = match input.reason {
      Some(r) => r == "no-seed"
      None => false
    }
    return {
      action: if isNoSeed { "open_install_and_missing" } else { "set_missing" },
    }
  }
  { action: "refresh_daemon_status" }
}

///|
pub(all) struct MbtSpaceDeletePlanInput {
  hasToken : Bool
  deletingSpaceId : String
  currentSpaceId : String?
  remainingSpaceIds : FixedArray[String]
}

///|
pub(all) struct MbtSpaceDeletePlan {
  allowed : Bool
  errorMessage : String
  navigateAfterDelete : Bool
  nextSpaceId : String?
}

///|
#export_name("ssPlanDeleteSpace")
pub fn ss_plan_delete_space(
  input : MbtSpaceDeletePlanInput,
) -> MbtSpaceDeletePlan {
  if !input.hasToken {
    return {
      allowed: false,
      errorMessage: "Sign in before deleting a Space",
      navigateAfterDelete: false,
      nextSpaceId: None,
    }
  }
  let deletingCurrent = match input.currentSpaceId {
    Some(cur) => cur == input.deletingSpaceId
    None => false
  }
  let nextSpaceId = if deletingCurrent && input.remainingSpaceIds.length() > 0 {
    Some(input.remainingSpaceIds[0])
  } else {
    None
  }
  {
    allowed: true,
    errorMessage: "",
    navigateAfterDelete: deletingCurrent,
    nextSpaceId,
  }
}

///|
#export_name("ssBuildSpaceChannelsPath")
pub fn ss_build_space_channels_path(spacePath : String) -> String {
  if str_starts_with(spacePath, "/") {
    spacePath + "/channels"
  } else {
    "/" + spacePath + "/channels"
  }
}

///|
#export_name("ssBuildSpacePagesPath")
pub fn ss_build_space_pages_path(spacePath : String) -> String {
  if str_starts_with(spacePath, "/") {
    spacePath + "/pages"
  } else {
    "/" + spacePath + "/pages"
  }
}

///|
pub(all) struct MbtTimelineFastPathCheckInput {
  hasLocalEdits : Bool
  writingCount : Int
  hasChannelOutgoing : Bool
  channelChanged : Bool
  previousSameRef : Bool
  previousEmpty : Bool
}

///|
pub(all) struct MbtTimelineFastPathPlan {
  /// "clean_reset" | "clean_same_ref" | "clean_share" | "merge_overlay"
  mode : String
}

///|
#export_name("ssPlanTimelineAssemblyMode")
pub fn ss_plan_timeline_assembly_mode(
  input : MbtTimelineFastPathCheckInput,
) -> MbtTimelineFastPathPlan {
  if !input.hasLocalEdits && input.writingCount == 0 && !input.hasChannelOutgoing {
    if input.channelChanged {
      return { mode: "clean_reset" }
    }
    if input.previousSameRef {
      return { mode: "clean_same_ref" }
    }
    if input.previousEmpty {
      return { mode: "clean_reset" }
    }
    return { mode: "clean_share" }
  }
  { mode: "merge_overlay" }
}

///|
pub(all) struct MbtRecallCrdtErrorInput {
  isError : Bool
  errorMessage : String
}

///|
#export_name("ssShouldFallbackRecallAfterCrdtError")
pub fn ss_should_fallback_recall_after_crdt_error(
  input : MbtRecallCrdtErrorInput,
) -> Bool {
  input.isError && input.errorMessage == "tombstone_unconfirmed"
}

///|
pub(all) struct MbtLiveRequestCompleteInput {
  hasUserId : Bool
  hasRequestedChannelId : Bool
  hasChannel : Bool
  hasHistoryRows : Bool
  hasOutgoingForChannel : Bool
}

///|
#export_name("ssShouldRequestLiveChannelSnapshot")
pub fn ss_should_request_live_channel_snapshot(
  input : MbtLiveRequestCompleteInput,
) -> Bool {
  input.hasUserId &&
  input.hasRequestedChannelId &&
  (!input.hasChannel || (!input.hasHistoryRows && !input.hasOutgoingForChannel))
}
