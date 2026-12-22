///| Space administration, channel admin (rename/visibility/thread/conversation creation),
///| member permission checks, embed start/open planners, and internal link resolution planners.

///|
pub(all) struct MbtSpaceLanguagePatchResult {
  ok : Bool
  errorMessage : String
  metadataJson : String
}

///|
#export_name("ssBuildSpacePreferredLanguageMetadataJson")
pub fn ss_build_space_preferred_language_metadata_json(
  hasToken : Bool,
  hasSpace : Bool,
  existingMetadataJson : String,
  language : String,
) -> MbtSpaceLanguagePatchResult {
  if !hasToken {
    return {
      ok: false,
      errorMessage: "Sign in before updating the space",
      metadataJson: "",
    }
  }
  if !hasSpace {
    return { ok: false, errorMessage: "Space not found", metadataJson: "" }
  }
  let parsed : Map[String, Json] = match
    (try Some(@json.parse(existingMetadataJson)) catch { _ => None }) {
    Some(Json::Object(obj)) => {
      let copy : Map[String, Json] = Map([])
      obj.each(fn(k, v) { copy[k] = v })
      copy
    }
    _ => Map([])
  }
  if language.length() > 0 {
    let defaultLocale = if language == "zh" { "zh-CN" } else { "en" }
    let localeObj : Map[String, Json] = Map([])
    localeObj["defaultLocale"] = Json::string(defaultLocale)
    localeObj["supportedLocales"] = Json::array([
      Json::string("zh-CN"),
      Json::string("en"),
    ])
    parsed["locale"] = Json::object(localeObj)
    parsed["preferredLanguage"] = Json::string(language)
  } else {
    parsed.remove("locale")
    parsed.remove("preferredLanguage")
  }
  { ok: true, errorMessage: "", metadataJson: Json::object(parsed).stringify() }
}

///|
pub(all) struct MbtRenameEntityInput {
  hasToken : Bool
  busy : Bool
  rawName : String
  stripHashes : Bool
  emptyError : String
}

///|
pub(all) struct MbtRenameEntityPlan {
  /// "ignore" | "error" | "proceed"
  status : String
  errorMessage : String
  nextName : String
}

///|
#export_name("ssPlanRenameEntity")
pub fn ss_plan_rename_entity(input : MbtRenameEntityInput) -> MbtRenameEntityPlan {
  if !input.hasToken || input.busy {
    return { status: "ignore", errorMessage: "", nextName: "" }
  }
  let nextName = if input.stripHashes {
    strip_leading_hashes(input.rawName)
  } else {
    trim_ws(input.rawName)
  }
  if nextName.length() == 0 {
    return { status: "error", errorMessage: input.emptyError, nextName: "" }
  }
  { status: "proceed", errorMessage: "", nextName }
}

///|
pub(all) struct MbtAdministeredMemberInput {
  hasToken : Bool
  hasUser : Bool
  hasSpace : Bool
  canInvite : Bool
  hasMember : Bool
  memberRole : String
  ownerRefusal : String
}

///|
pub(all) struct MbtAdministeredMemberResult {
  allowed : Bool
  errorMessage : String
}

///|
#export_name("ssValidateAdministeredMember")
pub fn ss_validate_administered_member(
  input : MbtAdministeredMemberInput,
) -> MbtAdministeredMemberResult {
  if !input.hasToken || !input.hasUser {
    return { allowed: false, errorMessage: "Sign in before managing members" }
  }
  if !input.hasSpace || !input.canInvite {
    return {
      allowed: false,
      errorMessage: "Only workspace owners and admins can manage members",
    }
  }
  if !input.hasMember {
    return { allowed: false, errorMessage: "Member not found" }
  }
  if input.memberRole == "owner" {
    return { allowed: false, errorMessage: input.ownerRefusal }
  }
  { allowed: true, errorMessage: "" }
}

///|
pub(all) struct MbtInviteSpaceMembersInput {
  hasToken : Bool
  hasUser : Bool
  hasSpace : Bool
  canInvite : Bool
}

///|
#export_name("ssValidateInviteSpaceMembers")
pub fn ss_validate_invite_space_members(
  input : MbtInviteSpaceMembersInput,
) -> MbtAdministeredMemberResult {
  if !input.hasToken || !input.hasUser {
    return { allowed: false, errorMessage: "Sign in before inviting members" }
  }
  if !input.hasSpace || !input.canInvite {
    return {
      allowed: false,
      errorMessage: "Only workspace owners and admins can invite members",
    }
  }
  { allowed: true, errorMessage: "" }
}

///|
pub(all) struct MbtCreateSpacePlanInput {
  hasToken : Bool
  creatingSpace : Bool
  nameOverride : String?
  stateSpaceName : String
}

///|
pub(all) struct MbtCreateSpacePlan {
  /// "ignore" | "error" | "create"
  status : String
  errorMessage : String
  name : String
  clearStateInput : Bool
}

///|
#export_name("ssPlanCreateSpace")
pub fn ss_plan_create_space(input : MbtCreateSpacePlanInput) -> MbtCreateSpacePlan {
  if !input.hasToken || input.creatingSpace {
    return {
      status: "ignore",
      errorMessage: "",
      name: "",
      clearStateInput: false,
    }
  }
  let (raw, clearStateInput) = match input.nameOverride {
    Some(o) => (o, false)
    None => (input.stateSpaceName, true)
  }
  let name = trim_ws(raw)
  if name.length() == 0 {
    return {
      status: "error",
      errorMessage: "Workspace name is required.",
      name: "",
      clearStateInput: false,
    }
  }
  { status: "create", errorMessage: "", name, clearStateInput }
}

///|
pub(all) struct MbtStartBlankSpacePlan {
  /// "ignore" | "create_named" | "create_personal"
  action : String
  trimmedName : String
}

///|
#export_name("ssPlanStartBlankSpace")
pub fn ss_plan_start_blank_space(
  hasToken : Bool,
  creatingSpace : Bool,
  nameOverride : String?,
) -> MbtStartBlankSpacePlan {
  if !hasToken || creatingSpace {
    return { action: "ignore", trimmedName: "" }
  }
  let trimmed = match nameOverride {
    Some(s) => trim_ws(s)
    None => ""
  }
  if trimmed.length() > 0 {
    return { action: "create_named", trimmedName: trimmed }
  }
  { action: "create_personal", trimmedName: "" }
}

///|
pub(all) struct MbtInternalLinkRouteInput {
  hasPageLink : Bool
  pageLinkPageId : String?
  pageLinkPublicId : String?
  hasChannelLink : Bool
}

///|
pub(all) struct MbtInternalLinkRoutePlan {
  /// "open_page" | "open_short_page" | "open_channel" | "unhandled"
  action : String
}

///|
#export_name("ssPlanInternalAppLink")
pub fn ss_plan_internal_app_link(
  input : MbtInternalLinkRouteInput,
) -> MbtInternalLinkRoutePlan {
  if input.hasPageLink {
    match input.pageLinkPageId {
      Some(pid) => if pid.length() > 0 { return { action: "open_page" } }
      None => ()
    }
    match input.pageLinkPublicId {
      Some(pubId) => if pubId.length() > 0 { return { action: "open_short_page" } }
      None => ()
    }
  }
  if input.hasChannelLink {
    return { action: "open_channel" }
  }
  { action: "unhandled" }
}

///|
pub(all) struct MbtInternalChannelLinkPlanInput {
  foundLocally : Bool
  hasToken : Bool
  hasFallbackHref : Bool
  hasPublicId : Bool
  hasCurrentSpaceId : Bool
  channelKey : String
}

///|
pub(all) struct MbtInternalChannelLinkPlan {
  /// "navigate_local" | "open_external_fallback" | "error_sign_in" | "resolve_public_share" | "resolve_space_uuid" | "resolve_space_token" | "fetch_full_catalog"
  action : String
  preloadUuid : Bool
}

///|
#export_name("ssPlanInternalChannelLinkResolution")
pub fn ss_plan_internal_channel_link_resolution(
  input : MbtInternalChannelLinkPlanInput,
) -> MbtInternalChannelLinkPlan {
  if input.foundLocally {
    return { action: "navigate_local", preloadUuid: false }
  }
  if !input.hasToken {
    if input.hasFallbackHref && input.hasPublicId {
      return { action: "open_external_fallback", preloadUuid: false }
    }
    return { action: "error_sign_in", preloadUuid: false }
  }
  if input.hasPublicId {
    return { action: "resolve_public_share", preloadUuid: false }
  }
  if input.hasCurrentSpaceId {
    if is_uuid_string(input.channelKey) {
      return { action: "resolve_space_uuid", preloadUuid: true }
    }
    return { action: "resolve_space_token", preloadUuid: false }
  }
  { action: "fetch_full_catalog", preloadUuid: false }
}

///|
pub(all) struct MbtCreateNewConversationInput {
  hasToken : Bool
  hasUser : Bool
  hasCurrentSpaceId : Bool
  userName : String?
  userEmail : String?
  customName : String?
  isExtensionCompanion : Bool
  hasStandbyCollaborator : Bool
}

///|
pub(all) struct MbtCreateNewConversationPlan {
  allowed : Bool
  errorMessage : String
  memberName : String
  explicitName : String
  useExplicitName : Bool
  includeCreatedByExtension : Bool
  hasExtraMeta : Bool
}

///|
#export_name("ssPlanCreateNewConversation")
pub fn ss_plan_create_new_conversation(
  input : MbtCreateNewConversationInput,
) -> MbtCreateNewConversationPlan {
  if !input.hasToken || !input.hasUser || !input.hasCurrentSpaceId {
    return {
      allowed: false,
      errorMessage: "Choose a Space first",
      memberName: "",
      explicitName: "",
      useExplicitName: false,
      includeCreatedByExtension: false,
      hasExtraMeta: false,
    }
  }
  let memberName = match input.userName {
    Some(n) =>
      if n.length() > 0 {
        n
      } else {
        match input.userEmail {
          Some(e) => if e.length() > 0 { e } else { "Human" }
          None => "Human"
        }
      }
    None =>
      match input.userEmail {
        Some(e) => if e.length() > 0 { e } else { "Human" }
        None => "Human"
      }
  }
  let explicitName = match input.customName {
    Some(c) => trim_ws(c)
    None => ""
  }
  {
    allowed: true,
    errorMessage: "",
    memberName,
    explicitName,
    useExplicitName: explicitName.length() > 0,
    includeCreatedByExtension: input.isExtensionCompanion,
    hasExtraMeta: input.isExtensionCompanion || input.hasStandbyCollaborator,
  }
}

///|
pub(all) struct MbtEmbedStartPlanInput {
  alreadyClaimed : Bool
  hasToken : Bool
  hasUser : Bool
  startSpaceId : String?
  currentSpaceId : String?
  userName : String?
  userEmail : String?
  startTitle : String?
}

///|
pub(all) struct MbtEmbedStartPlan {
  /// "skip" | "queue_pending" | "start_with_title" | "start_with_body"
  action : String
  targetSpaceId : String
  memberName : String
}

///|
#export_name("ssPlanEmbedStartConversation")
pub fn ss_plan_embed_start_conversation(
  input : MbtEmbedStartPlanInput,
) -> MbtEmbedStartPlan {
  if input.alreadyClaimed {
    return { action: "skip", targetSpaceId: "", memberName: "" }
  }
  let targetSpaceId = match input.startSpaceId {
    Some(s) =>
      if s.length() > 0 {
        s
      } else {
        match input.currentSpaceId {
          Some(c) => c
          None => ""
        }
      }
    None =>
      match input.currentSpaceId {
        Some(c) => c
        None => ""
      }
  }
  if !input.hasToken || !input.hasUser || targetSpaceId.length() == 0 {
    return { action: "queue_pending", targetSpaceId: "", memberName: "" }
  }
  let memberName = match input.userName {
    Some(n) =>
      if n.length() > 0 {
        n
      } else {
        match input.userEmail {
          Some(e) => if e.length() > 0 { e } else { "Human" }
          None => "Human"
        }
      }
    None =>
      match input.userEmail {
        Some(e) => if e.length() > 0 { e } else { "Human" }
        None => "Human"
      }
  }
  let hasTitle = match input.startTitle {
    Some(t) => t.length() > 0
    None => false
  }
  {
    action: if hasTitle { "start_with_title" } else { "start_with_body" },
    targetSpaceId,
    memberName,
  }
}

///|
pub(all) struct MbtEmbedOpenPlan {
  /// "new_conversation" | "open_link"
  action : String
  channelIdFromPath : String?
}

///|
#export_name("ssPlanEmbedOpenPath")
pub fn ss_plan_embed_open_path(path : String) -> MbtEmbedOpenPlan {
  if path == "/app/new" || path == "/app" {
    return { action: "new_conversation", channelIdFromPath: None }
  }
  let hashIdx = str_index_of(path, "#", 0)
  let base = if hashIdx >= 0 {
    path.unsafe_substring(start=0, end=hashIdx)
  } else {
    path
  }
  let marker = "/channels/"
  let idx = str_index_of(base, marker, 0)
  if idx < 0 {
    return { action: "open_link", channelIdFromPath: None }
  }
  let rest = base.unsafe_substring(start=idx + marker.length(), end=base.length())
  if rest.length() == 0 {
    return { action: "open_link", channelIdFromPath: None }
  }
  { action: "open_link", channelIdFromPath: Some(rest) }
}

///|
pub(all) struct MbtChannelVisibilityGuardInput {
  hasToken : Bool
  updatingVisibility : Bool
  currentMode : String
  nextMode : String
}

///|
#export_name("ssCanUpdateChannelVisibility")
pub fn ss_can_update_channel_visibility(
  input : MbtChannelVisibilityGuardInput,
) -> Bool {
  input.hasToken && !input.updatingVisibility && input.currentMode != input.nextMode
}

///|
pub(all) struct MbtCreateReceiptSeedInput {
  historyHeadSequence : Double
  historyBookHasChannel : Bool
}

///|
#export_name("ssShouldSeedEmptyCreatedChannel")
pub fn ss_should_seed_empty_created_channel(
  input : MbtCreateReceiptSeedInput,
) -> Bool {
  input.historyHeadSequence == 0.0 && !input.historyBookHasChannel
}

///|
pub(all) struct MbtBeginConversationRecoverInput {
  hasConfirmed : Bool
  hasResolveResult : Bool
  isApiError : Bool
  apiErrorStatus : Int
}

///|
pub(all) struct MbtBeginConversationRecoverPlan {
  /// "return_confirmed" | "cleanup_and_rethrow" | "rethrow"
  action : String
}

///|
#export_name("ssPlanBeginConversationRecovery")
pub fn ss_plan_begin_conversation_recovery(
  input : MbtBeginConversationRecoverInput,
) -> MbtBeginConversationRecoverPlan {
  if input.hasConfirmed {
    return { action: "return_confirmed" }
  }
  if input.hasResolveResult &&
    is_permanent_http_outbox_refusal(input.isApiError, input.apiErrorStatus) {
    return { action: "cleanup_and_rethrow" }
  }
  { action: "rethrow" }
}
