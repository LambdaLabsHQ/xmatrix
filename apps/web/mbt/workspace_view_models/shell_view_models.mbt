///| Pure ViewModels for `workspace-shell-view.tsx`:
///| active nav metadata & route settlement, mobile dock & pager state, dock tab
///| switching & system back planners, opened page bar model, space onboarding
///| visibility, channel/space permissions, voice active surface, overview
///| registration row derivation, inline mention candidates, own web pages
///| deduplication, welcome recovery flags, conversation surface layout, and
///| shortcut/preload/startup timing planners.

///|
pub(all) struct WvmActiveNavMetaInput {
  view : String
  composingConversation : Bool
  newConversationCustomName : String
  selectedChannelTitle : String?
  selectedPageId : String?
  selectedPageTitle : String?
  viewLabel : String
  messagesViewLabel : String
  pagesViewLabel : String
  overviewPageId : String
  overviewTitle : String
  dreamPageId : String
  dreamTitle : String
}

///|
pub(all) struct WvmActiveNavMeta {
  title : String
  kind : String
}

///|
#export_name("wvmDeriveActiveNavMeta")
pub fn wvm_derive_active_nav_meta(
  input : WvmActiveNavMetaInput,
) -> WvmActiveNavMeta {
  if input.view == "messages" {
    if input.composingConversation {
      let custom = wvm_trim(input.newConversationCustomName)
      return {
        title: if custom.length() > 0 { custom } else { "New flow" },
        kind: "flow",
      }
    }
    match input.selectedChannelTitle {
      Some(t) => return { title: t, kind: "flow" }
      None => return { title: input.messagesViewLabel, kind: "view" }
    }
  }
  if input.view == "pages" {
    match input.selectedPageId {
      None => return { title: input.overviewTitle, kind: "overview" }
      Some(pid) => {
        if pid.length() == 0 || pid == input.overviewPageId {
          return { title: input.overviewTitle, kind: "overview" }
        }
        if pid == input.dreamPageId {
          return { title: input.dreamTitle, kind: "page" }
        }
        let pt = match input.selectedPageTitle {
          Some(t) if t.length() > 0 => t
          _ => input.pagesViewLabel
        }
        return { title: pt, kind: "page" }
      }
    }
  }
  { title: input.viewLabel, kind: "view" }
}

///|
pub(all) struct WvmNavRouteSettledInput {
  view : String
  routeView : String
  composingConversation : Bool
  routeChannelId : String?
  selectedChannelId : String?
  selectedPageId : String?
  locationPageId : String?
  overviewPageId : String
}

///|
#export_name("wvmIsNavRouteSettled")
pub fn wvm_is_nav_route_settled(input : WvmNavRouteSettledInput) -> Bool {
  if input.view != input.routeView {
    return false
  }
  if input.view == "messages" && !input.composingConversation {
    match input.routeChannelId {
      Some(rcid) if rcid.length() > 0 => {
        match input.selectedChannelId {
          Some(scid) => if scid != rcid { return false }
          None => return false
        }
      }
      _ => ()
    }
  }
  if input.view == "pages" {
    let matches_location = input.selectedPageId == input.locationPageId
    let is_default_overview = match (input.selectedPageId, input.locationPageId) {
      (Some(spid), None) => spid == input.overviewPageId
      (Some(spid), Some(lpid)) => spid == input.overviewPageId && lpid.length() == 0
      _ => false
    }
    if !matches_location && !is_default_overview {
      return false
    }
  }
  true
}

///|
pub(all) struct WvmMobileDockStateInput {
  view : String
  dockTabView : String
  dockTabIndex : Int
  isMobileViewport : Bool
  bridgeClient : String?
  bridgePlatform : String?
  loading : Bool
  hasUser : Bool
  hasSelectedChannel : Bool
  hasSelectedChannelId : Bool
  composingConversation : Bool
  selectedPageId : String?
  overviewPageId : String
  hasAgentConfigDialog : Bool
  mobileChannelDetailsOpen : Bool
  searchSurfaceActive : Bool
  workspaceSearchOpen : Bool
  hasPageFromOverview : Bool
  isCompanion : Bool
  isDockTabView : Bool
  pageTreeEmpty : Bool
  canMovePages : Bool
}

///|
pub(all) struct WvmMobileDockState {
  isIOSNativeShell : Bool
  mobileDockPager : Bool
  mobileDockView : String
  mobileDockSlot : Int
  isMobileDockView : Bool
  mobilePagePushed : Bool
  mobileDockCoveredBeforePages : Bool
  mobilePagesEmptyMigration : Bool
  mobileDockCovered : Bool
  phonePageOpen : Bool
  phonePageConversation : Bool
  onPushedMobileScreen : Bool
  mobileTabRootVisible : Bool
  mobileDockPhase : String
  searchInMessageColumn : Bool
  listTransitionChannel : Bool
  listTransitionPage : Bool
  listTransitionFree : Bool
  listTransitionConversationOverList : Bool
  listTransitionListShowing : Bool
  dockTabRootShowing : Bool
}

///|
#export_name("wvmPlanMobileDockState")
pub fn wvm_plan_mobile_dock_state(
  input : WvmMobileDockStateInput,
) -> WvmMobileDockState {
  let client = match input.bridgeClient {
    Some(c) => c
    None => ""
  }
  let platform = match input.bridgePlatform {
    Some(p) => p
    None => ""
  }
  let is_ios = client == "ios" || platform == "ios"
  let mobile_dock_pager = input.isMobileViewport ||
    is_ios ||
    client == "android" ||
    platform == "android"
  let has_page_id = wvm_opt_non_empty(input.selectedPageId)
  let is_overview_page = match input.selectedPageId {
    Some(pid) => pid == input.overviewPageId
    None => false
  }
  let mobile_dock_view = if input.isMobileViewport &&
    input.view == "pages" &&
    is_overview_page {
    "messages"
  } else {
    input.dockTabView
  }
  let mobile_dock_slot = if mobile_dock_view == "messages" {
    0
  } else {
    input.dockTabIndex
  }
  let is_mobile_dock_view = input.view == "messages" || input.view == "more"
  let mobile_page_pushed = mobile_dock_pager && input.view == "pages" && has_page_id
  let covered_before_pages = (
    input.view == "messages" && (input.hasSelectedChannel || input.composingConversation)
  ) || mobile_page_pushed
  let phone_page_open = input.isMobileViewport && input.view == "pages" && has_page_id
  let phone_page_conversation = phone_page_open && input.hasSelectedChannel
  let on_pushed = (
    input.view == "messages" && (input.hasSelectedChannelId || input.composingConversation)
  ) || phone_page_open || input.workspaceSearchOpen
  let empty_migration = mobile_dock_pager &&
    input.view == "pages" &&
    input.isMobileViewport &&
    !has_page_id &&
    input.pageTreeEmpty &&
    input.canMovePages
  let mobile_dock_covered = covered_before_pages || empty_migration
  let tab_root_visible = !input.loading && input.hasUser && !on_pushed
  let dock_phase = if input.loading {
    if on_pushed { "hydrated_pushed_screen" } else { "hydrated_loading" }
  } else if on_pushed {
    "hydrated_pushed_screen"
  } else {
    "hydrated_tab_root"
  }
  let search_in_msg_col = !input.isMobileViewport &&
    !input.isCompanion &&
    !input.hasAgentConfigDialog &&
    input.view == "messages" &&
    input.hasSelectedChannel &&
    !input.composingConversation
  let lt_channel = input.view == "messages" && !input.composingConversation
  let lt_page = input.view == "pages" && !phone_page_conversation && !input.hasPageFromOverview
  let lt_free = input.isMobileViewport &&
    mobile_dock_pager &&
    (lt_channel || lt_page) &&
    !input.mobileChannelDetailsOpen &&
    !input.hasAgentConfigDialog &&
    !input.searchSurfaceActive
  let lt_over_list = lt_free && (if lt_channel { input.hasSelectedChannel } else { has_page_id })
  let lt_list_showing = lt_free && (if lt_channel { !input.hasSelectedChannel } else { !has_page_id })
  let dock_tab_root_showing = input.isMobileViewport &&
    mobile_dock_pager &&
    !covered_before_pages &&
    !(input.view == "pages" && has_page_id) &&
    !input.hasAgentConfigDialog &&
    !input.searchSurfaceActive &&
    input.isDockTabView
  {
    isIOSNativeShell: is_ios,
    mobileDockPager: mobile_dock_pager,
    mobileDockView: mobile_dock_view,
    mobileDockSlot: mobile_dock_slot,
    isMobileDockView: is_mobile_dock_view,
    mobilePagePushed: mobile_page_pushed,
    mobileDockCoveredBeforePages: covered_before_pages,
    mobilePagesEmptyMigration: empty_migration,
    mobileDockCovered: mobile_dock_covered,
    phonePageOpen: phone_page_open,
    phonePageConversation: phone_page_conversation,
    onPushedMobileScreen: on_pushed,
    mobileTabRootVisible: tab_root_visible,
    mobileDockPhase: dock_phase,
    searchInMessageColumn: search_in_msg_col,
    listTransitionChannel: lt_channel,
    listTransitionPage: lt_page,
    listTransitionFree: lt_free,
    listTransitionConversationOverList: lt_over_list,
    listTransitionListShowing: lt_list_showing,
    dockTabRootShowing: dock_tab_root_showing,
  }
}

///|
pub(all) struct WvmChangeDockTabInput {
  nextView : String
  currentView : String
  selectedPageId : String?
  overviewPageId : String
  composingConversation : Bool
  hasSelectedChannelId : Bool
  canCreateChannel : Bool
  nextSlot : Int
  currentSlot : Int
}

///|
pub(all) struct WvmChangeDockTabPlan {
  action : String
  clearComposing : Bool
  clearPageFromOverview : Bool
  createAvailable : Bool
  slotChanged : Bool
}

///|
#export_name("wvmPlanChangeDockTab")
pub fn wvm_plan_change_dock_tab(
  input : WvmChangeDockTabInput,
) -> WvmChangeDockTabPlan {
  let is_overview = match input.selectedPageId {
    Some(pid) => pid == input.overviewPageId
    None => false
  }
  let has_page = wvm_opt_non_empty(input.selectedPageId)
  if input.nextView == "messages" {
    if input.currentView == "pages" && is_overview {
      return {
        action: "close_page_to_flow",
        clearComposing: false,
        clearPageFromOverview: false,
        createAvailable: false,
        slotChanged: false,
      }
    }
    if input.currentView == "messages" && input.composingConversation {
      return {
        action: "close_composing",
        clearComposing: true,
        clearPageFromOverview: false,
        createAvailable: false,
        slotChanged: false,
      }
    }
    if input.currentView == "messages" && input.hasSelectedChannelId {
      return {
        action: "back_to_channel_list",
        clearComposing: false,
        clearPageFromOverview: false,
        createAvailable: false,
        slotChanged: false,
      }
    }
  }
  if input.nextView == "pages" && input.currentView == "pages" && has_page {
    if is_overview {
      return {
        action: "change_view_pages",
        clearComposing: false,
        clearPageFromOverview: false,
        createAvailable: false,
        slotChanged: false,
      }
    }
    return {
      action: "close_page",
      clearComposing: false,
      clearPageFromOverview: true,
      createAvailable: false,
      slotChanged: false,
    }
  }
  let create_avail = (input.nextView == "messages" && input.canCreateChannel) ||
    input.nextView == "pages"
  {
    action: "slide_or_change",
    clearComposing: input.composingConversation,
    clearPageFromOverview: true,
    createAvailable: create_avail,
    slotChanged: input.nextSlot != input.currentSlot,
  }
}

///|
#export_name("wvmPlanLeavePageAction")
pub fn wvm_plan_leave_page_action(
  selected_page_id : String?,
  page_from_overview : String?,
  is_mobile_viewport : Bool,
  overview_page_id : String,
) -> String {
  match selected_page_id {
    Some(pid) if pid.length() > 0 => {
      match page_from_overview {
        Some(from_id) if from_id == pid => "open_overview_replace"
        _ =>
          if is_mobile_viewport && pid == overview_page_id {
            "close_page_to_flow"
          } else {
            "close_page"
          }
      }
    }
    _ => "close_page"
  }
}

///|
pub(all) struct WvmMobileBackActionInput {
  mobileChannelDetailsOpen : Bool
  phonePageConversation : Bool
  phonePageOpen : Bool
  view : String
  hasSelectedChannel : Bool
  isSplitToolView : Bool
  isMoreTabView : Bool
}

///|
#export_name("wvmPlanMobileBackAction")
pub fn wvm_plan_mobile_back_action(input : WvmMobileBackActionInput) -> String {
  if input.mobileChannelDetailsOpen {
    "close_details"
  } else if input.phonePageConversation {
    "close_page_conversation"
  } else if input.phonePageOpen {
    "leave_page"
  } else if input.view == "messages" && input.hasSelectedChannel {
    "back_to_channel_list"
  } else if input.isSplitToolView {
    "try_close_split_selection"
  } else if input.view != "messages" && input.view != "more" && input.isMoreTabView {
    "back_to_more"
  } else {
    "unhandled"
  }
}

///|
pub(all) struct WvmOpenedPageBarModel {
  id : String?
  title : String
  back : String?
}

///|
#export_name("wvmResolveOpenedPageBar")
pub fn wvm_resolve_opened_page_bar(
  phone_page_open : Bool,
  selected_page_id : String?,
  selected_page_title : String?,
  phone_page_conversation : Bool,
  page_from_overview : String?,
  overview_page_id : String,
  overview_title : String,
  dream_page_id : String,
  dream_title : String,
) -> WvmOpenedPageBarModel? {
  if !phone_page_open {
    return None
  }
  let pid = match selected_page_id {
    Some(s) => s
    None => ""
  }
  if pid == overview_page_id {
    return Some({
      id: None,
      title: overview_title,
      back: Some(
        if phone_page_conversation {
          "Back to " + overview_title
        } else {
          "Back to flow"
        },
      ),
    })
  }
  if pid == dream_page_id {
    return Some({
      id: None,
      title: dream_title,
      back: Some(
        if phone_page_conversation {
          "Back to " + dream_title
        } else {
          "Back to memory"
        },
      ),
    })
  }
  let title = match selected_page_title {
    Some(t) if t.length() > 0 => t
    _ => "Page"
  }
  let back : String? = match page_from_overview {
    Some(from_id) if from_id == pid && !phone_page_conversation =>
      Some("Back to " + overview_title)
    _ => None
  }
  Some({
    id: selected_page_id,
    title,
    back,
  })
}

///|
pub(all) struct WvmOnboardingVisibilityInput {
  hasToken : Bool
  hasCurrentSpaceId : Bool
  loadingWorkspace : Bool
  startupRootLoaded : Bool
  hasStartupRootError : Bool
  registrationSuccess : Bool
  installedEnablingAll : Bool
  bringingLocal : Bool
  hasInstalledError : Bool
  installedCandidateCount : Int
  installedReady : Bool
  view : String
  hasSelectedChannel : Bool
  hasRouteChannelId : Bool
  hasRouteKeyOrSelectedId : Bool
  spaceAgentSetupKind : String
  spaceFirstTaskKind : String
  spaceChannelCount : Int
  welcomeQueryPending : Bool
  isMobileViewport : Bool
  spacesLoaded : Bool
  spaceCount : Int
  composingConversation : Bool
}

///|
pub(all) struct WvmOnboardingVisibility {
  channelsLoaded : Bool
  catalogPending : Bool
  keepHarnessSetup : Bool
  agentsLoaded : Bool
  resolvingConversation : Bool
  emptyLanding : Bool
  welcomeEligibility : Bool
  welcomePending : Bool
  showSpaceAgentSetup : Bool
  showSpaceFirstTask : Bool
  showMobileAgentSetup : Bool
  showZeroSpaceStart : Bool
}

///|
#export_name("wvmPlanSpaceOnboardingVisibility")
pub fn wvm_plan_space_onboarding_visibility(
  input : WvmOnboardingVisibilityInput,
) -> WvmOnboardingVisibility {
  let channels_loaded = input.hasToken &&
    input.hasCurrentSpaceId &&
    !input.loadingWorkspace &&
    input.startupRootLoaded &&
    !input.hasStartupRootError
  let catalog_pending = !channels_loaded && !input.hasStartupRootError
  let keep_harness = input.installedEnablingAll ||
    input.bringingLocal ||
    (input.hasInstalledError && input.installedCandidateCount > 0)
  let agents_loaded = input.hasToken &&
    !input.loadingWorkspace &&
    input.registrationSuccess
  let resolving = input.view == "messages" &&
    !input.hasSelectedChannel &&
    (input.hasRouteChannelId || (catalog_pending && input.hasRouteKeyOrSelectedId))
  let empty_landing = !input.hasSelectedChannel && !resolving
  let welcome_elig = input.hasToken &&
    channels_loaded &&
    agents_loaded &&
    input.spaceChannelCount == 0 &&
    input.hasCurrentSpaceId
  let welcome_pending = welcome_elig && input.welcomeQueryPending
  let show_setup = (input.spaceAgentSetupKind != "hidden" || keep_harness) &&
    empty_landing &&
    !welcome_pending
  let show_first_task = !show_setup &&
    input.spaceFirstTaskKind != "hidden" &&
    empty_landing
  let show_mobile_setup = input.isMobileViewport &&
    show_setup &&
    (
      (input.installedReady && input.installedCandidateCount > 0) ||
      (input.spaceAgentSetupKind == "no-local-machine" && input.spaceChannelCount == 0)
    )
  let show_zero_space = input.spacesLoaded &&
    input.spaceCount == 0 &&
    !input.hasSelectedChannel &&
    !input.composingConversation
  {
    channelsLoaded: channels_loaded,
    catalogPending: catalog_pending,
    keepHarnessSetup: keep_harness,
    agentsLoaded: agents_loaded,
    resolvingConversation: resolving,
    emptyLanding: empty_landing,
    welcomeEligibility: welcome_elig,
    welcomePending: welcome_pending,
    showSpaceAgentSetup: show_setup,
    showSpaceFirstTask: show_first_task,
    showMobileAgentSetup: show_mobile_setup,
    showZeroSpaceStart: show_zero_space,
  }
}

///|
pub(all) struct WvmVoiceActiveSurfaceInput {
  view : String
  selectedPageId : String?
  isSelectedPageVirtual : Bool
  selectedPageTitle : String?
  selectedPageAccessMode : String?
  hasSelectedChannel : Bool
  selectedChannelId : String?
  selectedChannelTitle : String?
  selectedChannelMode : String?
  currentSpaceId : String?
  currentSpaceName : String?
}

///|
pub(all) struct WvmVoiceActiveSurface {
  kind : String
  id : String
  title : String
  isRestricted : Bool
}

///|
#export_name("wvmPlanVoiceActiveSurface")
pub fn wvm_plan_voice_active_surface(
  input : WvmVoiceActiveSurfaceInput,
) -> WvmVoiceActiveSurface {
  if input.view == "pages" && !input.isSelectedPageVirtual {
    match input.selectedPageId {
      Some(pid) if pid.length() > 0 => {
        let title = match input.selectedPageTitle {
          Some(t) if t.length() > 0 => t
          _ => "Page"
        }
        let restricted = match input.selectedPageAccessMode {
          Some(m) => m != "open"
          None => true
        }
        return { kind: "page", id: pid, title, isRestricted: restricted }
      }
      _ => ()
    }
  }
  if input.hasSelectedChannel {
    return {
      kind: "channel",
      id: match input.selectedChannelId {
        Some(id) => id
        None => ""
      },
      title: match input.selectedChannelTitle {
        Some(t) => t
        None => ""
      },
      isRestricted: match input.selectedChannelMode {
        Some(m) => m == "closed"
        None => false
      },
    }
  }
  {
    kind: "space",
    id: match input.currentSpaceId {
      Some(id) => id
      None => ""
    },
    title: match input.currentSpaceName {
      Some(n) if n.length() > 0 => n
      _ => "Space"
    },
    isRestricted: false,
  }
}

///|
pub(all) struct WvmOverviewRegInput {
  activityState : String
  activityWorking : Int
  activityBrief : String?
  activityLine : String
  missingKind : String?
  isSignedOut : Bool
  hasLiveMachineOnline : Bool
  liveMachineOnline : Bool
  hasTightestUsage : Bool
  tightestUsagePercent : Double
  tightestUsageTone : String
}

///|
pub(all) struct WvmOverviewRegDerived {
  online : Bool
  state : String
  working : Int
  attentionBrief : String?
  detail : String
  hasUsage : Bool
  usagePercent : Double
  usageHigh : Bool
}

///|
#export_name("wvmDeriveOverviewRegRow")
pub fn wvm_derive_overview_reg_row(
  input : WvmOverviewRegInput,
) -> WvmOverviewRegDerived {
  let blocked : String? = if input.activityState == "running" {
    match input.missingKind {
      Some("unsupported") => Some("Not available on this machine")
      Some("missing") => Some("Not installed on this machine")
      _ => if input.isSignedOut { Some("Not signed in") } else { None }
    }
  } else {
    None
  }
  let (state, working, detail) = match blocked {
    Some(b) => ("attention", 0, b)
    None => (input.activityState, input.activityWorking, input.activityLine)
  }
  let attention_brief : String? = if state == "attention" {
    match blocked {
      Some(b) => Some(b)
      None => input.activityBrief
    }
  } else {
    None
  }
  let online = if input.hasLiveMachineOnline {
    input.liveMachineOnline
  } else {
    input.activityState != "offline"
  }
  {
    online,
    state,
    working,
    attentionBrief: attention_brief,
    detail,
    hasUsage: input.hasTightestUsage,
    usagePercent: input.tightestUsagePercent,
    usageHigh: input.hasTightestUsage && input.tightestUsageTone != "green",
  }
}

///|
#export_name("wvmBuildIssueReportClientLabel")
pub fn wvm_build_issue_report_client_label(
  has_desktop_bridge : Bool,
  bridge_client : String?,
  context_platform : String?,
  bridge_platform : String?,
  context_version : String?,
  web_build_id : String,
) -> String {
  if !has_desktop_bridge {
    return wvm_collapse_spaces("web " + web_build_id)
  }
  let client = match bridge_client {
    Some(c) if c.length() > 0 => c
    _ => "desktop"
  }
  let platform = match context_platform {
    Some(p) if p.length() > 0 => p
    _ =>
      match bridge_platform {
        Some(bp) => bp
        None => ""
      }
  }
  let version = match context_version {
    Some(v) => v
    None => ""
  }
  wvm_collapse_spaces(client + " " + platform + " " + version)
}

///|
pub(all) struct WvmMentionAgentInput {
  id : String
  agentName : String?
  label : String?
  harness : String?
  channelInstanceId : String?
}

///|
pub(all) struct WvmMentionMemberInput {
  userId : String
  name : String?
  handle : String?
}

///|
pub(all) struct WvmMentionCandidate {
  kind : String
  id : String
  token : String
  label : String
  detail : String?
  harness : String?
}

///|
#export_name("wvmBuildInlineMentionCandidates")
pub fn wvm_build_inline_mention_candidates(
  agents : FixedArray[WvmMentionAgentInput],
  members : FixedArray[WvmMentionMemberInput],
) -> FixedArray[WvmMentionCandidate] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[WvmMentionCandidate] = []
  for i = 0; i < agents.length(); i = i + 1 {
    let inst = agents[i]
    let raw_base = if wvm_opt_non_empty(inst.agentName) {
      wvm_opt_trimmed(inst.agentName)
    } else if wvm_opt_non_empty(inst.label) {
      wvm_opt_trimmed(inst.label)
    } else {
      wvm_opt_trimmed(inst.harness)
    }
    let base = wvm_strip_leading_at(raw_base)
    let ordinal = wvm_opt_trimmed(inst.channelInstanceId)
    let name = if base.length() == 0 {
      ""
    } else if ordinal.length() == 0 || wvm_ends_with(base, ":" + ordinal) {
      base
    } else {
      base + ":" + ordinal
    }
    if name.length() > 0 {
      let key = "agent:" + wvm_ascii_lower(name)
      if seen.get(key) is None {
        seen.set(key, true)
        let detail = match inst.harness {
          Some(h) if h.length() > 0 => Some(h)
          _ => None
        }
        out.push({
          kind: "agent",
          id: inst.id,
          token: name,
          label: name,
          detail,
          harness: detail,
        })
      }
    }
  }
  for i = 0; i < members.length(); i = i + 1 {
    let m = members[i]
    let name = if wvm_opt_non_empty(m.name) {
      wvm_opt_trimmed(m.name)
    } else if wvm_opt_non_empty(m.handle) {
      wvm_opt_trimmed(m.handle)
    } else {
      wvm_trim(m.userId)
    }
    if name.length() > 0 {
      let key = "user:" + m.userId
      if seen.get(key) is None {
        seen.set(key, true)
        let handle_src = match m.handle {
          Some(h) if h.length() > 0 => h
          _ => name
        }
        out.push({
          kind: "user",
          id: m.userId,
          token: wvm_strip_ws(handle_src),
          label: name,
          detail: None,
          harness: None,
        })
      }
    }
  }
  FixedArray::from_array(out)
}

///|
pub(all) struct WvmOwnWebPageInput {
  isCurrentUser : Bool
  title : String?
  href : String?
}

///|
pub(all) struct WvmOwnWebPageItem {
  title : String
  href : String
}

///|
#export_name("wvmCollectOwnWebPages")
pub fn wvm_collect_own_web_pages(
  items : FixedArray[WvmOwnWebPageInput],
  max_count : Int,
) -> FixedArray[WvmOwnWebPageItem] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[WvmOwnWebPageItem] = []
  let mut i = items.length() - 1
  while i >= 0 && out.length() < max_count {
    let item = items[i]
    if item.isCurrentUser {
      match item.href {
        Some(href) if href.length() > 0 => {
          if seen.get(href) is None {
            seen.set(href, true)
            out.push({
              title: match item.title {
                Some(t) => t
                None => ""
              },
              href,
            })
          }
        }
        _ => ()
      }
    }
    i -= 1
  }
  FixedArray::from_array(out)
}

///|
pub(all) struct WvmConversationSurfaceLayoutInput {
  placement : String
  isCompanion : Bool
  isInlinePopover : Bool
  isDesktopDetailsRailViewport : Bool
  isMainDraftChannel : Bool
  hasToken : Bool
  channelHistoryOpen : Bool
  hasSelectedChannel : Bool
  resolvingConversation : Bool
  mobileChannelDetailsOpen : Bool
  newConversationTitleBody : String
  automaticDraftTitle : String
  newConversationCustomName : String
  newConversationMode : String
  welcomeLocale : String
  channelHasPendingApprovals : Bool
  hasSpaceAllowanceNotice : Bool
  isMobileViewport : Bool
  isSpaceDreamChannel : Bool
  hasDreamActionError : Bool
  view : String
  hasAgentConfigDialog : Bool
  showSpaceAgentSetup : Bool
  showSpaceFirstTask : Bool
  selectedPageId : String?
  overviewPageId : String
  desktopFrameClass : String?
}

///|
pub(all) struct WvmConversationSurfaceLayout {
  canDockDesktopDetails : Bool
  isDraftSurface : Bool
  showingChannelHistory : Bool
  awaitingChannel : Bool
  shouldReserveDesktopRail : Bool
  draftHeadingLabel : String
  draftModeLabel : String
  topBarDraftTitle : String
  hasBottomDock : Bool
  animationScopeActive : Bool
  showStandaloneDreamError : Bool
  showMainToolClass : Bool
  showWindowsCaptionBand : Bool
  desktopOverviewSelected : Bool
  showDesktopOverviewAndMemory : Bool
}

///|
#export_name("wvmPlanConversationSurfaceLayout")
pub fn wvm_plan_conversation_surface_layout(
  input : WvmConversationSurfaceLayoutInput,
) -> WvmConversationSurfaceLayout {
  let is_main = input.placement == "main"
  let can_dock = !input.isCompanion && is_main && input.isDesktopDetailsRailViewport
  let is_draft = is_main && input.isMainDraftChannel
  let showing_history = !input.isCompanion &&
    is_main &&
    !is_draft &&
    input.channelHistoryOpen &&
    input.hasSelectedChannel &&
    input.hasToken
  let awaiting = is_main && !input.isCompanion && !is_draft && input.resolvingConversation
  let reserve_rail = !input.isCompanion &&
    is_main &&
    !can_dock &&
    !input.mobileChannelDetailsOpen &&
    (is_draft || input.hasSelectedChannel || awaiting)
  let fallback_new_flow = if input.welcomeLocale == "zh" { "新建 Flow" } else { "New flow" }
  let draft_heading = if wvm_trim(input.newConversationTitleBody).length() > 0 {
    input.automaticDraftTitle
  } else {
    fallback_new_flow
  }
  let custom_name = wvm_trim(input.newConversationCustomName)
  let top_bar_draft_title = if custom_name.length() > 0 {
    custom_name
  } else {
    draft_heading
  }
  let draft_mode_label = if input.newConversationMode == "closed" {
    "Closed: only people you add can see it"
  } else {
    "Open: everyone in the Space can see it"
  }
  let has_bottom_dock = (!is_draft && input.channelHasPendingApprovals) ||
    input.hasSpaceAllowanceNotice
  let anim_active = !input.mobileChannelDetailsOpen &&
    (!input.isMobileViewport || !is_main || input.hasSelectedChannel || is_draft)
  let standalone_dream_err = input.hasDreamActionError &&
    (!input.hasSelectedChannel || !input.isSpaceDreamChannel || input.view != "messages")
  let show_main_tool = !input.isCompanion && (
    input.hasAgentConfigDialog ||
    (input.view != "messages" && input.view != "pages") ||
    (input.view == "messages" && !input.isMainDraftChannel && (input.showSpaceAgentSetup || input.showSpaceFirstTask))
  )
  let show_win_caption = match input.desktopFrameClass {
    Some(cls) => cls == "xmatrix-desktop-windows"
    None => false
  }
  let desktop_overview_selected = input.view == "pages" &&
    (match input.selectedPageId {
      None => true
      Some(pid) => pid == input.overviewPageId
    })
  let show_desktop_om = !input.isMobileViewport &&
    (input.view == "messages" || input.view == "pages")
  {
    canDockDesktopDetails: can_dock,
    isDraftSurface: is_draft,
    showingChannelHistory: showing_history,
    awaitingChannel: awaiting,
    shouldReserveDesktopRail: reserve_rail,
    draftHeadingLabel: draft_heading,
    draftModeLabel: draft_mode_label,
    topBarDraftTitle: top_bar_draft_title,
    hasBottomDock: has_bottom_dock,
    animationScopeActive: anim_active,
    showStandaloneDreamError: standalone_dream_err,
    showMainToolClass: show_main_tool,
    showWindowsCaptionBand: show_win_caption,
    desktopOverviewSelected: desktop_overview_selected,
    showDesktopOverviewAndMemory: show_desktop_om,
  }
}

///|
pub(all) struct WvmChannelPermissionsInput {
  spaceRole : String?
  channelCreatedBy : String?
  currentUserId : String
  hasCurrentSpace : Bool
  hasSelectedChannel : Bool
  canUseSelectedChannel : Bool
  isMobileViewport : Bool
  placement : String
  hasToken : Bool
  isSpaceDreamChannel : Bool
}

///|
pub(all) struct WvmChannelPermissions {
  isSpaceAdmin : Bool
  canEditSpace : Bool
  canMovePages : Bool
  canRenameChannel : Bool
  canChangeVisibility : Bool
  canToggleShare : Bool
  canRunDesktopDream : Bool
  canToggleDesktopDreamRules : Bool
  canRunMobileDream : Bool
  canToggleMobileDreamRules : Bool
}

///|
#export_name("wvmPlanChannelPermissions")
pub fn wvm_plan_channel_permissions(
  input : WvmChannelPermissionsInput,
) -> WvmChannelPermissions {
  let is_admin = wvm_is_admin_role(input.spaceRole)
  let can_edit_space = input.hasCurrentSpace &&
    (match input.spaceRole {
      Some(r) => r != "viewer"
      None => true
    })
  let is_creator = match input.channelCreatedBy {
    Some(c) => c == input.currentUserId && input.currentUserId.length() > 0
    None => false
  }
  let is_main = input.placement == "main"
  let desktop_dream_ok = input.canUseSelectedChannel &&
    !input.isMobileViewport &&
    is_main &&
    input.isSpaceDreamChannel
  let mobile_dream_ok = input.isMobileViewport &&
    input.hasSelectedChannel &&
    input.isSpaceDreamChannel
  {
    isSpaceAdmin: is_admin,
    canEditSpace: can_edit_space,
    canMovePages: input.hasCurrentSpace && is_admin,
    canRenameChannel: can_edit_space && input.hasSelectedChannel,
    canChangeVisibility: input.hasCurrentSpace &&
      input.hasSelectedChannel &&
      (is_creator || is_admin),
    canToggleShare: input.canUseSelectedChannel && is_main && input.hasToken,
    canRunDesktopDream: desktop_dream_ok,
    canToggleDesktopDreamRules: desktop_dream_ok && input.hasToken,
    canRunMobileDream: mobile_dream_ok,
    canToggleMobileDreamRules: mobile_dream_ok && input.hasToken,
  }
}

///|
#export_name("wvmIsNewFlowShortcut")
pub fn wvm_is_new_flow_shortcut(
  default_prevented : Bool,
  is_composing : Bool,
  meta_key : Bool,
  ctrl_key : Bool,
  shift_key : Bool,
  alt_key : Bool,
  key : String,
) -> Bool {
  !default_prevented &&
  !is_composing &&
  (meta_key || ctrl_key) &&
  !shift_key &&
  !alt_key &&
  wvm_ascii_lower(key) == "n"
}

///|
pub(all) struct WvmEditorPreloadSchedule {
  mode : String
  delayMs : Int
}

///|
#export_name("wvmPlanEditorPreloadSchedule")
pub fn wvm_plan_editor_preload_schedule(
  composing_conversation : Bool,
  startup_background_ready : Bool,
  has_selected_channel_id : Bool,
  timeline_loading : Bool,
  is_mobile_viewport : Bool,
) -> WvmEditorPreloadSchedule {
  if composing_conversation {
    return { mode: "raf_timeout", delayMs: 0 }
  }
  if startup_background_ready && has_selected_channel_id && !timeline_loading {
    return { mode: "raf_timeout", delayMs: 120 }
  }
  if !startup_background_ready || (has_selected_channel_id && timeline_loading) || is_mobile_viewport {
    return { mode: "none", delayMs: 0 }
  }
  { mode: "idle", delayMs: 400 }
}

///|
#export_name("wvmPlanStartupReportDelayMs")
pub fn wvm_plan_startup_report_delay_ms(
  has_selected_channel_id : Bool,
  resolving_conversation : Bool,
  timeline_loading : Bool,
  has_history_error : Bool,
  settle_ms : Int,
) -> Int {
  let waiting_for_body = (has_selected_channel_id || resolving_conversation) &&
    timeline_loading &&
    !has_history_error
  if waiting_for_body { 20000 } else { settle_ms }
}

///|
#export_name("wvmResolveIosNativeActiveView")
pub fn wvm_resolve_ios_native_active_view(
  pending_view : String?,
  is_mobile_viewport : Bool,
  view : String,
  selected_page_id : String?,
  overview_page_id : String,
  is_fleet_view : Bool,
) -> String {
  match pending_view {
    Some(pv) if pv.length() > 0 => pv
    _ =>
      if is_mobile_viewport && view == "pages" {
        match selected_page_id {
          Some(pid) if pid == overview_page_id => "messages"
          _ => if is_fleet_view { "status" } else { view }
        }
      } else if is_fleet_view {
        "status"
      } else {
        view
      }
  }
}

///|
#export_name("wvmShouldOfferCreateForView")
pub fn wvm_should_offer_create_for_view(
  target_view : String,
  can_create_channel : Bool,
) -> Bool {
  (target_view == "messages" || target_view == "pages") && can_create_channel
}

///|
pub(all) struct WvmCatalogLoadState {
  channelsLoaded : Bool
  catalogPending : Bool
}

///|
#export_name("wvmDeriveCatalogLoadState")
pub fn wvm_derive_catalog_load_state(
  has_token : Bool,
  has_current_space_id : Bool,
  loading_workspace : Bool,
  startup_root_loaded : Bool,
  has_startup_root_error : Bool,
) -> WvmCatalogLoadState {
  let channels_loaded = has_token &&
    has_current_space_id &&
    !loading_workspace &&
    startup_root_loaded &&
    !has_startup_root_error
  {
    channelsLoaded: channels_loaded,
    catalogPending: !channels_loaded && !has_startup_root_error,
  }
}

///|
pub(all) struct WvmHarnessSetupFlags {
  keepHarnessSetup : Bool
  agentsLoaded : Bool
}

///|
#export_name("wvmDeriveHarnessSetupFlags")
pub fn wvm_derive_harness_setup_flags(
  has_token : Bool,
  loading_workspace : Bool,
  registration_success : Bool,
  installed_enabling_all : Bool,
  bringing_local : Bool,
  has_installed_error : Bool,
  installed_candidate_count : Int,
) -> WvmHarnessSetupFlags {
  {
    keepHarnessSetup: installed_enabling_all ||
    bringing_local ||
    (has_installed_error && installed_candidate_count > 0),
    agentsLoaded: has_token && !loading_workspace && registration_success,
  }
}

///|
#export_name("wvmIsWorkspaceAppPath")
pub fn wvm_is_workspace_app_path(pathname : String) -> Bool {
  pathname == "/app" ||
  wvm_starts_with(pathname, "/app/") ||
  pathname == "/workspace" ||
  wvm_starts_with(pathname, "/workspace/")
}

///|
#export_name("wvmHasPageSectionFocus")
pub fn wvm_has_page_section_focus(
  block_id : String?,
  has_from : Bool,
  focus_text_count : Int,
  has_initial_mode : Bool,
) -> Bool {
  wvm_opt_non_empty(block_id) || has_from || focus_text_count > 0 || has_initial_mode
}

///|
#export_name("wvmResolveToolSurfaceViews")
pub fn wvm_resolve_tool_surface_views(
  view : String,
  dock_tab : String,
  is_fleet : Bool,
) -> FixedArray[String] {
  let main_tool = if view == "messages" || view == "pages" { "more" } else { view }
  let status_tool = if is_fleet { view } else { "status" }
  let more_tool = if dock_tab == "more" && view != "pages" && view != "messages" {
    view
  } else {
    "more"
  }
  [main_tool, status_tool, more_tool]
}
