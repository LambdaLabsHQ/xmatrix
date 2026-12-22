///| Desktop bridge planners: window title, desktop frame class, local setup readiness,
///| mention counts, native notification selection, CLI session sync, machine reconnection,
///| updater wall checks, and local workspace/daemon action guards.

///|
#export_name("ssComputeWindowTitle")
pub fn ss_compute_window_title(
  view : String,
  hasSelectedChannel : Bool,
  selectedChannelTitle : String,
  viewLabel : String,
) -> String {
  if view == "messages" && hasSelectedChannel {
    "#" + selectedChannelTitle + " - xMatrix"
  } else {
    viewLabel + " - xMatrix"
  }
}

///|
#export_name("ssComputeDesktopFrameClass")
pub fn ss_compute_desktop_frame_class(
  platform : String?,
  isFullScreen : Bool,
) -> String? {
  match platform {
    Some(p) =>
      if p == "darwin" {
        if isFullScreen {
          Some("xmatrix-desktop-macos xmatrix-desktop-fullscreen")
        } else {
          Some("xmatrix-desktop-macos")
        }
      } else if p == "win32" {
        Some("xmatrix-desktop-windows")
      } else {
        None
      }
    None => None
  }
}

///|
pub(all) struct MbtLocalSetupReadyInput {
  hasUser : Bool
  hasLocalMachineName : Bool
  daemonState : String
  localWorkspaceCount : Int
  localManagedAgentCount : Int
}

///|
#export_name("ssComputeLocalSetupReady")
pub fn ss_compute_local_setup_ready(input : MbtLocalSetupReadyInput) -> Bool {
  input.hasUser &&
  input.hasLocalMachineName &&
  input.daemonState == "running" &&
  input.localWorkspaceCount > 0 &&
  input.localManagedAgentCount > 0
}

///|
#export_name("ssSumChannelMentionCounts")
pub fn ss_sum_channel_mention_counts(counts : FixedArray[Int]) -> Int {
  let mut total = 0
  for i = 0; i < counts.length(); i = i + 1 {
    if counts[i] > 0 {
      total = total + counts[i]
    }
  }
  total
}

///|
pub(all) struct MbtDesktopNotifEventCandidate {
  id : String
  eventType : String
  channelId : String?
  isNativeNotification : Bool
  alreadyHandled : Bool
}

///|
pub(all) struct MbtDesktopNotifSelectInput {
  hadKnownIds : Bool
  knownEventIds : FixedArray[String]
  events : FixedArray[MbtDesktopNotifEventCandidate]
  documentHidden : Bool
  documentHasFocus : Bool
  selectedChannelId : String?
}

///|
pub(all) struct MbtDesktopNotifSelectResult {
  /// -1 if none should notify, otherwise index in `events`
  notifyIndex : Int
}

///|
#export_name("ssSelectDesktopNotificationEventIndex")
pub fn ss_select_desktop_notification_event_index(
  input : MbtDesktopNotifSelectInput,
) -> MbtDesktopNotifSelectResult {
  if !input.hadKnownIds || input.events.length() == 0 {
    return { notifyIndex: -1 }
  }
  if !input.documentHidden && input.documentHasFocus {
    return { notifyIndex: -1 }
  }
  let mut latestIndex = -1
  for i = 0; i < input.events.length(); i = i + 1 {
    let ev = input.events[i]
    if array_contains_str(input.knownEventIds, ev.id) {
      continue
    }
    if !ev.isNativeNotification || ev.alreadyHandled {
      continue
    }
    let sameSelected = match (ev.channelId, input.selectedChannelId) {
      (Some(a), Some(b)) => a == b
      _ => false
    }
    if ev.eventType == "channel_mention" || !sameSelected {
      latestIndex = i
    }
  }
  { notifyIndex: latestIndex }
}

///|
#export_name("ssFormatDesktopNotificationBody")
pub fn ss_format_desktop_notification_body(
  agentName : String?,
  eventLabel : String,
) -> String {
  match agentName {
    Some(name) =>
      if name.length() > 0 {
        name + " " + eventLabel
      } else {
        eventLabel
      }
    None => eventLabel
  }
}

///|
pub(all) struct MbtCliSessionSyncGuardInput {
  hasSaveCliSession : Bool
  hasStartDaemon : Bool
  hasToken : Bool
  tokenMatchesLastSynced : Bool
  firstSession : Bool
  needsSessionSync : Bool
}

///|
#export_name("ssShouldStartDesktopCliSessionSync")
pub fn ss_should_start_desktop_cli_session_sync(
  input : MbtCliSessionSyncGuardInput,
) -> Bool {
  input.hasSaveCliSession &&
  input.hasStartDaemon &&
  input.hasToken &&
  !input.tokenMatchesLastSynced &&
  (input.firstSession || input.needsSessionSync)
}

///|
pub(all) struct MbtCliSessionSavedStepInput {
  savedDaemon : String?
  firstSession : Bool
}

///|
pub(all) struct MbtCliSessionSavedStepPlan {
  /// "refresh_context_only" | "start_daemon_first_session" | "verify_machine_and_start"
  action : String
}

///|
#export_name("ssPlanDesktopCliSessionSavedStep")
pub fn ss_plan_desktop_cli_session_saved_step(
  input : MbtCliSessionSavedStepInput,
) -> MbtCliSessionSavedStepPlan {
  let isBusyOrRestarting = match input.savedDaemon {
    Some(d) => d == "owner-busy" || d == "restarting"
    None => false
  }
  if isBusyOrRestarting {
    return { action: "refresh_context_only" }
  }
  if input.firstSession {
    return { action: "start_daemon_first_session" }
  }
  { action: "verify_machine_and_start" }
}

///|
pub(all) struct MbtReconnectPrecheckInput {
  action : String
  hasSaveCliSession : Bool
  hasStartDaemon : Bool
  hasRestartDaemon : Bool
  hasToken : Bool
  hasUser : Bool
  localActionBusy : Bool
}

///|
#export_name("ssCanReconnectDesktopMachine")
pub fn ss_can_reconnect_desktop_machine(
  input : MbtReconnectPrecheckInput,
) -> Bool {
  let hasActionFn = if input.action == "restart" {
    input.hasRestartDaemon
  } else {
    input.hasStartDaemon
  }
  input.hasSaveCliSession &&
  input.hasStartDaemon &&
  hasActionFn &&
  input.hasToken &&
  input.hasUser &&
  !input.localActionBusy
}

///|
pub(all) struct MbtReconnectOwnerSwitchInput {
  action : String
  handoffUserId : String?
  sessionUserId : String
  handoffDaemon : String?
}

///|
#export_name("ssShouldForceReplaceDesktopOwner")
pub fn ss_should_force_replace_desktop_owner(
  input : MbtReconnectOwnerSwitchInput,
) -> Bool {
  if input.action != "restart" {
    return false
  }
  let userMatches = match input.handoffUserId {
    Some(uid) => uid == input.sessionUserId
    None => false
  }
  let daemonBusy = match input.handoffDaemon {
    Some(d) => d == "owner-busy"
    None => false
  }
  userMatches && daemonBusy
}

///|
pub(all) struct MbtReconnectPostSaveInput {
  savedOk : Bool
  savedDaemon : String?
  savedMachineId : String?
  contextMachineId : String?
}

///|
pub(all) struct MbtReconnectPostSavePlan {
  /// "return_false_owner_busy" | "throw_update_required" | "continue"
  action : String
  machineId : String
}

///|
#export_name("ssPlanReconnectPostSave")
pub fn ss_plan_reconnect_post_save(
  input : MbtReconnectPostSaveInput,
) -> MbtReconnectPostSavePlan {
  let isOwnerBusy = match input.savedDaemon {
    Some(d) => d == "owner-busy"
    None => false
  }
  if isOwnerBusy {
    return { action: "return_false_owner_busy", machineId: "" }
  }
  let machineId = match input.contextMachineId {
    Some(m) => m
    None => ""
  }
  let savedMismatch = match input.savedMachineId {
    Some(sm) => sm.length() > 0 && sm != machineId
    None => false
  }
  if !input.savedOk || machineId.length() == 0 || savedMismatch {
    return { action: "throw_update_required", machineId: "" }
  }
  { action: "continue", machineId }
}

///|
pub(all) struct MbtReconnectHostnameFallbackInput {
  hostname : String?
  hostName : String?
  savedMachineId : String?
  machineId : String
}

///|
pub(all) struct MbtReconnectHostnameFallbackPlan {
  ok : Bool
  hostname : String
}

///|
#export_name("ssResolveReconnectHostnameFallback")
pub fn ss_resolve_reconnect_hostname_fallback(
  input : MbtReconnectHostnameFallbackInput,
) -> MbtReconnectHostnameFallbackPlan {
  let h1 = match input.hostname {
    Some(s) => trim_ws(s)
    None => ""
  }
  let resolved = if h1.length() > 0 {
    h1
  } else {
    match input.hostName {
      Some(s) => trim_ws(s)
      None => ""
    }
  }
  let savedMatches = match input.savedMachineId {
    Some(sm) => sm == input.machineId
    None => false
  }
  if resolved.length() == 0 || !savedMatches {
    return { ok: false, hostname: "" }
  }
  { ok: true, hostname: resolved }
}

///|
pub(all) struct MbtAddLocalWorkspaceGuardInput {
  hasToken : Bool
  hasChooser : Bool
}

///|
pub(all) struct MbtLocalActionGuardResult {
  allowed : Bool
  errorMessage : String
}

///|
#export_name("ssCheckAddLocalWorkspace")
pub fn ss_check_add_local_workspace(
  input : MbtAddLocalWorkspaceGuardInput,
) -> MbtLocalActionGuardResult {
  if !input.hasToken {
    return {
      allowed: false,
      errorMessage: "Sign in before adding a local directory.",
    }
  }
  if !input.hasChooser {
    return {
      allowed: false,
      errorMessage: "Update the desktop app to add local directories from this screen.",
    }
  }
  { allowed: true, errorMessage: "" }
}

///|
pub(all) struct MbtDaemonStartGuardInput {
  hasBridgeMethod : Bool
  hasLocalMachineName : Bool
}

///|
pub(all) struct MbtDaemonStartGuardPlan {
  /// "ignore" | "error" | "start"
  action : String
  errorMessage : String
}

///|
#export_name("ssCheckDesktopDaemonStart")
pub fn ss_check_desktop_daemon_start(
  input : MbtDaemonStartGuardInput,
) -> MbtDaemonStartGuardPlan {
  if !input.hasBridgeMethod {
    return { action: "ignore", errorMessage: "" }
  }
  if !input.hasLocalMachineName {
    return {
      action: "error",
      errorMessage: "Name this machine before starting the daemon.",
    }
  }
  { action: "start", errorMessage: "" }
}

///|
#export_name("ssCheckAccountUnchanged")
pub fn ss_check_account_unchanged(
  sessionUserId : String,
  currentUserId : String?,
  currentAccessToken : String?,
  expectedToken : String,
) -> Bool {
  let userOk = match currentUserId {
    Some(u) => u == sessionUserId
    None => false
  }
  if !userOk {
    return false
  }
  match currentAccessToken {
    Some(tok) => tok.length() == 0 || tok == expectedToken
    None => true
  }
}

///|
#export_name("ssShouldCheckLocalRuntime")
pub fn ss_should_check_local_runtime(
  hasDesktopBridge : Bool,
  localActionBusy : Bool,
  loadingDiscoveries : Bool,
) -> Bool {
  hasDesktopBridge && !localActionBusy && !loadingDiscoveries
}

///|
#export_name("ssPlanDesktopNotificationReply")
pub fn ss_plan_desktop_notification_reply(
  hasToken : Bool,
  channelId : String,
  body : String,
) -> Bool {
  hasToken && channelId.length() > 0 && trim_ws(body).length() > 0
}
