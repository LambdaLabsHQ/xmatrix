///| Pure ViewModels for `workspace-channel-sidebar.tsx`:
///| channel list section partitioning, direct-row slicing, sidebar state & error
///| derivation, space switcher formatting & rename validation, context menu
///| positioning & labels, channel row / mobile row / inline actions models, and
///| startup shell layout planning.

///|
pub(all) struct WvmChannelActivityInput {
  updatedAt : String?
  hasUpdatedAtMs : Bool
  updatedAtMs : Double
  lastMessageSentAt : String?
  hasLastSentAtMs : Bool
  lastSentAtMs : Double
}

///|
#export_name("wvmChannelActivityAt")
pub fn wvm_channel_activity_at(input : WvmChannelActivityInput) -> String? {
  match input.lastMessageSentAt {
    None => input.updatedAt
    Some(sent_at) => {
      if input.hasUpdatedAtMs &&
        input.hasLastSentAtMs &&
        input.updatedAtMs > input.lastSentAtMs {
        input.updatedAt
      } else {
        Some(sent_at)
      }
    }
  }
}

///|
pub(all) struct WvmSidebarSectionChannelInput {
  id : String
  waitsOnReader : Bool
  pinned : Bool
}

///|
pub(all) struct WvmSidebarSectionBucket {
  kind : String
  label : String
  hasCount : Bool
  count : Int
  channelIndices : FixedArray[Int]
}

///|
#export_name("wvmPartitionChannelListSections")
pub fn wvm_partition_channel_list_sections(
  channels : FixedArray[WvmSidebarSectionChannelInput],
  needs_you_label : String,
  recent_label : String,
) -> FixedArray[WvmSidebarSectionBucket] {
  let needs_you : Array[Int] = []
  let pinned : Array[Int] = []
  let recent : Array[Int] = []
  for i = 0; i < channels.length(); i = i + 1 {
    let ch = channels[i]
    if ch.waitsOnReader {
      needs_you.push(i)
    } else if ch.pinned {
      pinned.push(i)
    } else {
      recent.push(i)
    }
  }
  let out : Array[WvmSidebarSectionBucket] = []
  if needs_you.length() > 0 {
    out.push({
      kind: "needs_you",
      label: needs_you_label,
      hasCount: true,
      count: needs_you.length(),
      channelIndices: FixedArray::from_array(needs_you),
    })
  }
  if pinned.length() > 0 {
    out.push({
      kind: "pinned",
      label: "Pinned",
      hasCount: false,
      count: pinned.length(),
      channelIndices: FixedArray::from_array(pinned),
    })
  }
  if recent.length() > 0 {
    out.push({
      kind: "recent",
      label: recent_label,
      hasCount: false,
      count: recent.length(),
      channelIndices: FixedArray::from_array(recent),
    })
  }
  FixedArray::from_array(out)
}

///|
#export_name("wvmSliceDirectSectionCounts")
pub fn wvm_slice_direct_section_counts(
  section_counts : FixedArray[Int],
  max_rows : Int,
) -> FixedArray[Int] {
  let out : Array[Int] = []
  let mut remaining = max_rows
  for i = 0; i < section_counts.length(); i = i + 1 {
    if remaining <= 0 {
      out.push(0)
    } else {
      let c = section_counts[i]
      let take = if c < remaining { c } else { remaining }
      out.push(take)
      remaining -= take
    }
  }
  FixedArray::from_array(out)
}

///|
pub(all) struct WvmSidebarViewStateInput {
  memberRole : String?
  loading : Bool
  rootCatalogLoading : Bool
  rootCatalogLoaded : Bool
  pinsReady : Bool
  paintedConfirmed : Bool
  visibleChannelCount : Int
  rootCatalogError : String?
  error : String?
  spacesError : String?
  unifiedDesktop : Bool
  orderedUnifiedCount : Int
  desktopInitialRows : Int
}

///|
pub(all) struct WvmSidebarViewState {
  isMaintainer : Bool
  paintedReady : Bool
  showSkeletonActive : Bool
  showFlowError : Bool
  flowErrorMessage : String?
  canRetryFlowError : Bool
  canDismissFlowError : Bool
  showEmptyFlows : Bool
  flowPaneBounded : Bool
  virtuosoInitialItemCount : Int
}

///|
#export_name("wvmDeriveSidebarViewState")
pub fn wvm_derive_sidebar_view_state(
  input : WvmSidebarViewStateInput,
) -> WvmSidebarViewState {
  let is_maintainer = wvm_is_admin_role(input.memberRole)
  let painted_ready = input.rootCatalogLoaded && input.pinsReady
  let show_skeleton_active = !input.paintedConfirmed &&
    input.visibleChannelCount == 0 &&
    (input.loading || input.rootCatalogLoading || !input.pinsReady)
  let has_root_err = wvm_opt_non_empty(input.rootCatalogError)
  let has_non_space_err = match (input.error, input.spacesError) {
    (Some(e), Some(se)) => e.length() > 0 && e != se
    (Some(e), None) => e.length() > 0
    _ => false
  }
  let show_flow_error = !input.rootCatalogLoading && (has_root_err || has_non_space_err)
  let flow_error_message : String? = if has_root_err {
    input.rootCatalogError
  } else if has_non_space_err {
    input.error
  } else {
    None
  }
  let show_empty_flows = input.paintedConfirmed &&
    !has_root_err &&
    input.visibleChannelCount == 0
  let flow_pane_bounded = input.orderedUnifiedCount > 6
  let init_count = if input.orderedUnifiedCount < input.desktopInitialRows {
    input.orderedUnifiedCount
  } else {
    input.desktopInitialRows
  }
  {
    isMaintainer: is_maintainer,
    paintedReady: painted_ready,
    showSkeletonActive: show_skeleton_active,
    showFlowError: show_flow_error,
    flowErrorMessage: flow_error_message,
    canRetryFlowError: has_root_err,
    canDismissFlowError: !has_root_err,
    showEmptyFlows: show_empty_flows,
    flowPaneBounded: flow_pane_bounded,
    virtuosoInitialItemCount: if init_count < 0 { 0 } else { init_count },
  }
}

///|
pub(all) struct WvmContextMenuPositionInput {
  isPointerEvent : Bool
  clientX : Double
  clientY : Double
  rectLeft : Double
  rectTop : Double
  rectHeight : Double
  viewportWidth : Double
  viewportHeight : Double
}

///|
pub(all) struct WvmContextMenuPoint {
  x : Double
  y : Double
}

///|
#export_name("wvmClampChannelContextMenuPoint")
pub fn wvm_clamp_channel_context_menu_point(
  input : WvmContextMenuPositionInput,
) -> WvmContextMenuPoint {
  let raw_x = if input.isPointerEvent && input.clientX > 0.0 {
    input.clientX
  } else {
    input.rectLeft + 24.0
  }
  let raw_y = if input.isPointerEvent && input.clientX > 0.0 {
    input.clientY
  } else {
    input.rectTop + input.rectHeight + 4.0
  }
  let max_x = input.viewportWidth - 232.0
  let max_y = input.viewportHeight - 112.0
  {
    x: wvm_clamp_double(raw_x, 8.0, max_x),
    y: wvm_clamp_double(raw_y, 8.0, max_y),
  }
}

///|
pub(all) struct WvmChannelContextMenuModel {
  ariaLabel : String
  showDone : Bool
  copyLabel : String
  copyIcon : String
  copyDestructive : Bool
  supportChannelName : String
}

///|
#export_name("wvmBuildChannelContextMenuModel")
pub fn wvm_build_channel_context_menu_model(
  channel_title : String,
  waits_on_reader : Bool,
  copy_state : String,
) -> WvmChannelContextMenuModel {
  let copy_label = if copy_state == "copied" {
    "Copied"
  } else if copy_state == "failed" {
    "Copy failed"
  } else {
    "Copy channel link"
  }
  {
    ariaLabel: "Channel actions for " + channel_title,
    showDone: waits_on_reader,
    copyLabel: copy_label,
    copyIcon: if copy_state == "copied" { "check" } else { "copy" },
    copyDestructive: copy_state == "failed",
    supportChannelName: "#" + channel_title,
  }
}

///|
#export_name("wvmBuildCreateButtonTitle")
pub fn wvm_build_create_button_title(
  label : String,
  shortcut_label : String?,
) -> String {
  match shortcut_label {
    Some(s) => if s.length() > 0 { label + " (" + s + ")" } else { label }
    None => label
  }
}

///|
pub(all) struct WvmSpaceSwitcherInputItem {
  id : String
  name : String
  memberCount : Int
  roleLabel : String
  ownerLabel : String
  disambiguatorId : String
}

///|
pub(all) struct WvmSpaceSwitcherRowModel {
  id : String
  selected : Bool
  duplicateName : Bool
  memberLabel : String
  metaLabel : String
  tooltipTitle : String
}

///|
pub(all) struct WvmSpaceSwitcherViewModel {
  currentSpacePending : Bool
  renamingCurrentSpace : Bool
  showDefaultBuildingIcon : Bool
  headerDisplayName : String
  triggerAriaLabel : String?
  rows : FixedArray[WvmSpaceSwitcherRowModel]
}

///|
#export_name("wvmBuildSpaceSwitcherViewModel")
pub fn wvm_build_space_switcher_view_model(
  spaces : FixedArray[WvmSpaceSwitcherInputItem],
  current_space_id : String?,
  renaming_space_id : String?,
  has_open_in_own_window : Bool,
  is_mac_platform : Bool,
) -> WvmSpaceSwitcherViewModel {
  let counts : Map[String, Int] = Map([])
  let mut current_space : WvmSpaceSwitcherInputItem? = None
  for i = 0; i < spaces.length(); i = i + 1 {
    let sp = spaces[i]
    let key = wvm_ascii_lower(wvm_trim(sp.name))
    let prev = match counts.get(key) {
      Some(v) => v
      None => 0
    }
    counts.set(key, prev + 1)
    match current_space_id {
      Some(cid) => if sp.id == cid { current_space = Some(sp) }
      None => ()
    }
  }
  let has_current_id = wvm_opt_non_empty(current_space_id)
  let current_space_pending = has_current_id && (current_space is None)
  let renaming_current = match (current_space, renaming_space_id) {
    (Some(cs), Some(rid)) => cs.id == rid
    _ => false
  }
  let show_default_icon = (current_space is None) && !current_space_pending
  let header_name = match current_space {
    Some(cs) => if cs.name.length() > 0 { cs.name } else { "xMatrix" }
    None => "xMatrix"
  }
  let trigger_aria : String? = if current_space_pending {
    Some("Loading workspace")
  } else {
    None
  }
  let window_hint = if has_open_in_own_window {
    let mod_key = if is_mac_platform { "⌘" } else { "Ctrl" }
    " · " + mod_key + "-click opens it in a new window"
  } else {
    ""
  }
  let rows : Array[WvmSpaceSwitcherRowModel] = []
  for i = 0; i < spaces.length(); i = i + 1 {
    let sp = spaces[i]
    let selected = match current_space_id {
      Some(cid) => sp.id == cid
      None => false
    }
    let key = wvm_ascii_lower(wvm_trim(sp.name))
    let dup = match counts.get(key) {
      Some(c) => c > 1
      None => false
    }
    let member_label = sp.memberCount.to_string() +
      " member" +
      (if sp.memberCount == 1 { "" } else { "s" })
    let disamb = if dup { " · " + sp.disambiguatorId } else { "" }
    let detail = member_label + " · " + sp.roleLabel + " · owner " + sp.ownerLabel
    rows.push({
      id: sp.id,
      selected,
      duplicateName: dup,
      memberLabel: member_label,
      metaLabel: member_label + disamb,
      tooltipTitle: sp.name + " · " + detail + window_hint,
    })
  }
  {
    currentSpacePending: current_space_pending,
    renamingCurrentSpace: renaming_current,
    showDefaultBuildingIcon: show_default_icon,
    headerDisplayName: header_name,
    triggerAriaLabel: trigger_aria,
    rows: FixedArray::from_array(rows),
  }
}

///|
pub(all) struct WvmSpaceRenameValidation {
  shouldSubmit : Bool
  trimmedName : String
  resetToCurrentName : Bool
}

///|
#export_name("wvmValidateSpaceRename")
pub fn wvm_validate_space_rename(
  has_current_space : Bool,
  current_name : String,
  draft_name : String,
  renaming_current_space : Bool,
) -> WvmSpaceRenameValidation {
  if !has_current_space || renaming_current_space {
    return { shouldSubmit: false, trimmedName: "", resetToCurrentName: false }
  }
  let trimmed = wvm_trim(draft_name)
  if trimmed.length() == 0 || trimmed == current_name {
    return { shouldSubmit: false, trimmedName: "", resetToCurrentName: true }
  }
  { shouldSubmit: true, trimmedName: trimmed, resetToCurrentName: false }
}

///|
#export_name("wvmPlanSpaceRowClickAction")
pub fn wvm_plan_space_row_click_action(
  has_open_in_own_window : Bool,
  meta_key : Bool,
  ctrl_key : Bool,
) -> String {
  if has_open_in_own_window && (meta_key || ctrl_key) {
    "open_window"
  } else {
    "select"
  }
}

///|
pub(all) struct WvmChannelSecondLineModel {
  effectiveBadgeCount : Int
  showPresenceAvatars : Bool
  showBadge : Bool
}

///|
#export_name("wvmBuildChannelSecondLineModel")
pub fn wvm_build_channel_second_line_model(
  attention_count : Int,
  has_mention : Bool,
  badge_count : Int,
  human_member_count : Int,
  avatar_item_count : Int,
) -> WvmChannelSecondLineModel {
  let effective = if attention_count > 0 {
    attention_count
  } else if has_mention {
    if badge_count > 1 { badge_count } else { 1 }
  } else {
    0
  }
  {
    effectiveBadgeCount: effective,
    showPresenceAvatars: human_member_count > 0 || avatar_item_count > 0,
    showBadge: effective > 0,
  }
}

///|
pub(all) struct WvmChannelNavItemInput {
  channelTitle : String
  active : Bool
  unifiedDesktop : Bool
  linkedPeer : Bool
  hasUnreadMention : Bool
  isPinnedRoot : Bool
  pinnedSectionEnd : Bool
  waitsOnReader : Bool
  agentWorking : Bool
}

///|
pub(all) struct WvmChannelNavItemModel {
  pinActionLabel : String
  badgeTitle : String
  doneAriaLabel : String
  showWaitingDot : Bool
  showPinnedMark : Bool
  showHash : Bool
  showLinkedArrow : Bool
  showNeedsYouText : Bool
  showAgentWorkingDot : Bool
  showPinnedBg : Bool
  pinnedBoundaryAttr : Bool
  waitingAttr : Bool
  linkedPeerAttr : Bool
}

///|
#export_name("wvmBuildChannelNavItemModel")
pub fn wvm_build_channel_nav_item_model(
  input : WvmChannelNavItemInput,
) -> WvmChannelNavItemModel {
  let pin_label = if input.isPinnedRoot {
    "Unpin #" + input.channelTitle
  } else {
    "Pin #" + input.channelTitle
  }
  let badge_title = if input.hasUnreadMention {
    "Unread mention in #" + input.channelTitle
  } else {
    "Unread messages in #" + input.channelTitle
  }
  {
    pinActionLabel: pin_label,
    badgeTitle: badge_title,
    doneAriaLabel: "Done with #" + input.channelTitle,
    showWaitingDot: input.unifiedDesktop && input.waitsOnReader,
    showPinnedMark: input.unifiedDesktop && input.isPinnedRoot && !input.waitsOnReader,
    showHash: !input.unifiedDesktop,
    showLinkedArrow: input.unifiedDesktop && input.linkedPeer,
    showNeedsYouText: input.unifiedDesktop && input.waitsOnReader,
    showAgentWorkingDot: input.unifiedDesktop && !input.waitsOnReader && input.agentWorking,
    showPinnedBg: !input.active && input.isPinnedRoot,
    pinnedBoundaryAttr: input.unifiedDesktop && input.pinnedSectionEnd,
    waitingAttr: input.unifiedDesktop && input.waitsOnReader,
    linkedPeerAttr: input.unifiedDesktop && input.linkedPeer,
  }
}

///|
#export_name("wvmMobilePointerExceededTolerance")
pub fn wvm_mobile_pointer_exceeded_tolerance(
  dx : Double,
  dy : Double,
  tolerance : Double,
) -> Bool {
  wvm_abs_double(dx) > tolerance || wvm_abs_double(dy) > tolerance
}

///|
#export_name("wvmClassifyMobileRowKeydown")
pub fn wvm_classify_mobile_row_keydown(
  key : String,
  shift_key : Bool,
  inside_action : Bool,
) -> String {
  if inside_action {
    return "ignore"
  }
  if key == "ContextMenu" || (shift_key && key == "F10") {
    return "open_actions"
  }
  if key == "Enter" || key == " " {
    return "open"
  }
  "ignore"
}

///|
pub(all) struct WvmMobileInlineActionItem {
  key : String
  icon : String
  label : String
  destructive : Bool
}

///|
pub(all) struct WvmMobileInlineActionsModel {
  ariaLabel : String
  items : FixedArray[WvmMobileInlineActionItem]
}

///|
#export_name("wvmBuildMobileInlineActionsModel")
pub fn wvm_build_mobile_inline_actions_model(
  channel_title : String,
  pinned : Bool,
  has_mark_done : Bool,
  copy_state : String,
) -> WvmMobileInlineActionsModel {
  let items : Array[WvmMobileInlineActionItem] = []
  if has_mark_done {
    items.push({
      key: "done",
      icon: "check_check",
      label: "Done",
      destructive: false,
    })
  }
  items.push({
    key: "pin",
    icon: if pinned { "pin_off" } else { "pin" },
    label: if pinned { "Unpin channel" } else { "Pin channel" },
    destructive: false,
  })
  let copy_label = if copy_state == "copied" {
    "Link copied"
  } else if copy_state == "failed" {
    "Copy failed — try again"
  } else {
    "Copy channel link"
  }
  items.push({
    key: "copy-link",
    icon: if copy_state == "copied" { "check" } else { "copy" },
    label: copy_label,
    destructive: copy_state == "failed",
  })
  {
    ariaLabel: "Channel actions for " + channel_title,
    items: FixedArray::from_array(items),
  }
}

///|
#export_name("wvmShouldShowMobileChannelSkeleton")
pub fn wvm_should_show_mobile_channel_skeleton(
  painted_confirmed : Bool,
  conversation_count : Int,
  page_loading : Bool,
  pins_ready : Bool,
) -> Bool {
  !painted_confirmed && conversation_count == 0 && (page_loading || !pins_ready)
}

///|
#export_name("wvmResolveMobileRowBadgeCount")
pub fn wvm_resolve_mobile_row_badge_count(
  same_channel : Bool,
  has_baseline_ready : Bool,
  listed_badge_count : Int,
  computed_unread : Int,
  attention_unread : Int,
) -> Int {
  if same_channel || !has_baseline_ready {
    listed_badge_count
  } else if computed_unread >= attention_unread {
    computed_unread
  } else {
    attention_unread
  }
}

///|
#export_name("wvmShouldStartLongPress")
pub fn wvm_should_start_long_press(
  is_primary : Bool,
  pointer_type : String,
  button : Int,
) -> Bool {
  is_primary && !(pointer_type == "mouse" && button != 0)
}

///|
pub(all) struct WvmMobileRowModel {
  ariaLabel : String
  badgeTitle : String
}

///|
#export_name("wvmBuildMobileRowModel")
pub fn wvm_build_mobile_row_model(
  channel_title : String,
  has_mention : Bool,
) -> WvmMobileRowModel {
  {
    ariaLabel: "Open #" + channel_title,
    badgeTitle: if has_mention { "Unread mention" } else { "Unread messages" },
  }
}

///|
pub(all) struct WvmMobileChannelListStateInput {
  paintedConfirmed : Bool
  conversationCount : Int
  pageLoading : Bool
  pinsReady : Bool
  hasPageError : Bool
  showChannelSkeleton : Bool
  foldedCount : Int
  earlierFlowsOpen : Bool
  mobileRecentVisibleLimit : Int
}

///|
pub(all) struct WvmMobileChannelListState {
  skeletonInputActive : Bool
  showOverview : Bool
  showEmpty : Bool
  showEarlierToggle : Bool
  earlierToggleLabel : String
  showEarlierCollapse : Bool
}

///|
#export_name("wvmDeriveMobileChannelListState")
pub fn wvm_derive_mobile_channel_list_state(
  input : WvmMobileChannelListStateInput,
) -> WvmMobileChannelListState {
  let skeleton_input = !input.paintedConfirmed &&
    input.conversationCount == 0 &&
    (input.pageLoading || !input.pinsReady)
  let show_overview = !input.showChannelSkeleton && !input.hasPageError
  let show_empty = input.paintedConfirmed &&
    !input.hasPageError &&
    input.conversationCount == 0
  let show_earlier_toggle = input.foldedCount > 0
  let earlier_label = "Earlier flows (" + input.foldedCount.to_string() + ")"
  let show_earlier_collapse = input.earlierFlowsOpen &&
    input.conversationCount > input.mobileRecentVisibleLimit
  {
    skeletonInputActive: skeleton_input,
    showOverview: show_overview,
    showEmpty: show_empty,
    showEarlierToggle: show_earlier_toggle,
    earlierToggleLabel: earlier_label,
    showEarlierCollapse: show_earlier_collapse,
  }
}

///|
pub(all) struct WvmStartupShellLayoutInput {
  view : String
  viewLabel : String
  hidesDesktopSidebar : Bool
  desktopFrameClass : String?
}

///|
pub(all) struct WvmStartupShellLayout {
  hidesDesktopSidebar : Bool
  isToolLayout : Bool
  mobileTitle : String
  showWindowsCaptionBand : Bool
  surfaceMode : String
}

///|
#export_name("wvmPlanStartupShellLayout")
pub fn wvm_plan_startup_shell_layout(
  input : WvmStartupShellLayoutInput,
) -> WvmStartupShellLayout {
  let is_tool = input.view != "messages" && input.view != "pages"
  let mobile_title = if input.view == "messages" {
    "Workspace"
  } else {
    input.viewLabel
  }
  let show_win = match input.desktopFrameClass {
    Some(cls) => cls == "xmatrix-desktop-windows"
    None => false
  }
  let mode = if input.view == "messages" {
    "messages"
  } else if input.view == "pages" {
    "pages"
  } else {
    "tool"
  }
  {
    hidesDesktopSidebar: input.hidesDesktopSidebar,
    isToolLayout: is_tool,
    mobileTitle: mobile_title,
    showWindowsCaptionBand: show_win,
    surfaceMode: mode,
  }
}
