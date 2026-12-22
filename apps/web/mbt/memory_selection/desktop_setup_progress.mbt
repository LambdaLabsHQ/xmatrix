///| Desktop setup progress derivation, daemon startup phase inference, and adaptive polling.

///|
let dsp_fast_poll_ms : Int = 2000

///|
let dsp_medium_poll_ms : Int = 5000

///|
let dsp_slow_poll_ms : Int = 15000

///|
let dsp_medium_poll_after_ms : Double = 60000.0

///|
let dsp_slow_poll_after_ms : Double = 300000.0

///|
pub(all) struct MbtDesktopMachineDaemon {
  userId : String
  machineId : String
  hostId : String
  status : String
  machineName : String
  name : String
  hasInventory : Bool
  installedCount : Int
}

///|
pub(all) struct MbtDesktopSetupInput {
  userId : String
  machineId : String
  hostId : String
  hostLabel : String
  hasHandoff : Bool
  handoffDaemon : String
  handoffActiveRuns : Int
  supportsPreflight : Bool
  hasDaemonStatus : Bool
  daemonPhase : String
  daemonState : String
  daemonMessage : String
  daemonFailureDetail : String?
  hasDaemonExitCode : Bool
  daemonExitCode : Int
  daemonErrorDetail : String
  bridgeSupportsDaemonStatus : Bool
  canStartDaemon : Bool
  canReconnect : Bool
  canRestart : Bool
  sessionSyncActive : Bool
  sessionSyncError : String
  sessionSyncOwnerUnconfirmed : Bool
  needsFirstSession : Bool
  needsSessionSync : Bool
  daemonsLoaded : Bool
  connectDelayed : Bool
  daemons : FixedArray[MbtDesktopMachineDaemon]
}

///|
pub(all) struct MbtDesktopSetupStrings {
  signInTitle : String
  serviceTitle : String
  connectTitle : String
  scanTitle : String
  thisComputer : String
  ownerBusyDetail : String
  ownerUnconfirmed : String
  machineNameRequired : String
  switchDelayed : String
  switchingAccount : String
  savingSession : String
  installingCli : String
  checkingService : String
  waitingForService : String
  spawningDaemon : String
  restartingService : String
  startingLaunchAgent : String
  startingWindowsTask : String
  startingSystemd : String
  startingService : String
  serviceStopped : String
  cliMissing : String
  checkingConnection : String
  connectingDelayed : String
  connectingHost : String
  scanningHost : String
}

///|
pub(all) struct MbtDesktopSetupStep {
  id : String
  state : String
  title : String
  detail : String?
  hasActions : Bool
  actions : FixedArray[String]
  failureDetail : String?
  hasExitCode : Bool
  exitCode : Int
}

///|
pub(all) struct MbtDesktopSetupProgress {
  steps : FixedArray[MbtDesktopSetupStep]
  inventoryReady : Bool
  noAgentsMachineName : String?
  machineName : String?
  shouldPollDaemons : Bool
  waitingForHubConnection : Bool
  ownerBusy : Bool
  ownerBusyActiveRuns : Int
  shouldProbeSessionHandoff : Bool
}

///|
#export_name("dspStripVersionPrefix")
pub fn dsp_strip_version_prefix(version : String) -> String {
  let trimmed = trim_ws(version)
  if str_starts_with_ci(trimmed, "xmatrix") && trimmed.length() > 7 {
    let mut i = 7
    while i < trimmed.length() && is_js_ws_cu(trimmed.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i > 7 {
      return trimmed.unsafe_substring(start=i, end=trimmed.length())
    }
  }
  trimmed
}

///|
#export_name("dspPollIntervalMs")
pub fn dsp_poll_interval_ms(elapsed_ms : Double) -> Int {
  if elapsed_ms >= dsp_slow_poll_after_ms {
    dsp_slow_poll_ms
  } else if elapsed_ms >= dsp_medium_poll_after_ms {
    dsp_medium_poll_ms
  } else {
    dsp_fast_poll_ms
  }
}

///|
#export_name("dspInferDaemonPhase")
pub fn dsp_infer_daemon_phase(
  has_status : Bool,
  phase : String,
  state : String,
  message : String,
) -> String? {
  if !has_status {
    return None
  }
  if phase.length() > 0 {
    return Some(phase)
  }
  if state == "running" {
    return Some("running")
  }
  if state == "stopped" {
    return Some("stopped")
  }
  if state == "missing" {
    return Some("missing")
  }
  if state == "error" {
    return Some("error")
  }
  let msg = to_ascii_lower(message)
  if str_contains(msg, "saving your sign-in") {
    return Some("saving_session")
  }
  if str_contains(msg, "installing the xmatrix cli") {
    return Some("installing_cli")
  }
  if str_contains(msg, "checking for an existing") {
    return Some("checking_existing")
  }
  if str_contains(msg, "launchagent") ||
    str_contains(msg, "scheduled task") ||
    str_contains(msg, "systemd") {
    return Some("starting_service")
  }
  if str_contains(msg, "waiting for the background service") {
    return Some("waiting_for_service")
  }
  if str_contains(msg, "starting xmatrix daemon from") {
    return Some("spawning_daemon")
  }
  if str_contains(msg, "restarting") || str_contains(msg, "retrying") {
    return Some("restarting")
  }
  Some("starting_service")
}

///|
fn dsp_starting_service_detail(
  daemon_message : String,
  phase : String,
  strings : MbtDesktopSetupStrings,
) -> String {
  match phase {
    "installing_cli" => strings.installingCli
    "checking_existing" => strings.checkingService
    "waiting_for_service" => strings.waitingForService
    "spawning_daemon" => strings.spawningDaemon
    "restarting" => strings.restartingService
    "starting_service" => {
      let msg = to_ascii_lower(daemon_message)
      if str_contains(msg, "launchagent") {
        strings.startingLaunchAgent
      } else if str_contains(msg, "scheduled task") {
        strings.startingWindowsTask
      } else if str_contains(msg, "systemd") {
        strings.startingSystemd
      } else {
        strings.startingService
      }
    }
    _ => strings.startingService
  }
}

///|
fn dsp_match_local_daemon(
  daemons : FixedArray[MbtDesktopMachineDaemon],
  user_id : String,
  machine_id : String,
  host_id : String,
) -> MbtDesktopMachineDaemon? {
  if user_id.length() == 0 || daemons.length() == 0 {
    return None
  }
  let trimmed_machine = trim_ws(machine_id)
  if trimmed_machine.length() > 0 {
    for i = 0; i < daemons.length(); i = i + 1 {
      let d = daemons[i]
      if d.userId == user_id && d.machineId == trimmed_machine {
        return Some(d)
      }
    }
    return None
  }
  let trimmed_host = trim_ws(host_id)
  if trimmed_host.length() > 0 {
    for i = 0; i < daemons.length(); i = i + 1 {
      let d = daemons[i]
      if d.userId == user_id && d.hostId == trimmed_host {
        return Some(d)
      }
    }
  }
  None
}

///|
fn dsp_simple_step(
  id : String,
  state : String,
  title : String,
  detail : String?,
  has_actions : Bool,
  actions : FixedArray[String],
) -> MbtDesktopSetupStep {
  {
    id,
    state,
    title,
    detail,
    hasActions: has_actions,
    actions,
    failureDetail: None,
    hasExitCode: false,
    exitCode: 0,
  }
}

///|
#export_name("dspDeriveSetupProgress")
pub fn dsp_derive_setup_progress(
  input : MbtDesktopSetupInput,
  strings : MbtDesktopSetupStrings,
) -> MbtDesktopSetupProgress {
  let matched = dsp_match_local_daemon(
    input.daemons,
    input.userId,
    input.machineId,
    input.hostId,
  )
  let online_daemon = match matched {
    Some(d) if d.status == "online" => Some(d)
    _ => None
  }
  let has_online = online_daemon is Some(_)
  let host_label = trim_ws(input.hostLabel)
  let machine_name : String? = match online_daemon {
    Some(d) => {
      let mn = trim_ws(d.machineName)
      if mn.length() > 0 {
        Some(mn)
      } else {
        let nm = trim_ws(d.name)
        if nm.length() > 0 {
          Some(nm)
        } else if host_label.length() > 0 {
          Some(host_label)
        } else {
          None
        }
      }
    }
    None => if host_label.length() > 0 { Some(host_label) } else { None }
  }
  let inventory_ready = match online_daemon {
    Some(d) => d.hasInventory
    None => false
  }
  let installed_count = match online_daemon {
    Some(d) if d.hasInventory => d.installedCount
    _ => 0
  }
  let no_agents_machine_name : String? = if inventory_ready &&
    installed_count == 0 {
    match machine_name {
      Some(mn) => Some(mn)
      None => Some(strings.thisComputer)
    }
  } else {
    None
  }

  let phase = dsp_infer_daemon_phase(
    input.hasDaemonStatus,
    input.daemonPhase,
    input.daemonState,
    input.daemonMessage,
  )
  let owner_busy = !has_online &&
    input.hasHandoff &&
    input.handoffDaemon == "owner-busy"
  let owner_busy_active_runs = if owner_busy { input.handoffActiveRuns } else { 0 }
  let owner_unconfirmed = !has_online &&
    !owner_busy &&
    input.sessionSyncOwnerUnconfirmed
  let switching_account = !has_online &&
    input.hasHandoff &&
    input.handoffDaemon == "restarting"
  let machine_name_required = !has_online &&
    (
      (input.hasHandoff && input.handoffDaemon == "machine-name-required") ||
      (
        input.hasDaemonStatus &&
        input.daemonState == "stopped" &&
        str_contains_ci(input.daemonMessage, "name this machine")
      )
    )
  let saving_session = !has_online &&
    (
      input.sessionSyncActive ||
      phase == Some("saving_session") ||
      input.needsFirstSession ||
      input.needsSessionSync
    )

  let steps : Array[MbtDesktopSetupStep] = []
  let has_recovery = input.daemonsLoaded && input.connectDelayed
  let recovery_actions : FixedArray[String] = if has_recovery {
    if input.canReconnect {
      ["reconnect", "check_again"]
    } else {
      ["check_again"]
    }
  } else {
    []
  }

  // Step 1: sign_in
  let mut sign_in_done = true
  if owner_unconfirmed ||
    input.bridgeSupportsDaemonStatus ||
    input.sessionSyncActive ||
    input.sessionSyncError.length() > 0 ||
    input.hasHandoff {
    let step = if has_online {
      dsp_simple_step("sign_in", "done", strings.signInTitle, None, false, [])
    } else if owner_busy {
      let acts : FixedArray[String] = if input.canRestart && input.canReconnect {
        ["switch_and_restart", "check_again"]
      } else {
        ["check_again"]
      }
      dsp_simple_step(
        "sign_in",
        "blocked",
        strings.signInTitle,
        Some(strings.ownerBusyDetail),
        true,
        acts,
      )
    } else if owner_unconfirmed {
      let acts : FixedArray[String] = if input.canReconnect {
        ["reconnect", "check_again"]
      } else {
        ["check_again"]
      }
      dsp_simple_step(
        "sign_in",
        "blocked",
        strings.signInTitle,
        Some(strings.ownerUnconfirmed),
        true,
        acts,
      )
    } else if machine_name_required {
      let acts : FixedArray[String] = if input.canReconnect {
        ["reconnect"]
      } else {
        ["check_again"]
      }
      dsp_simple_step(
        "sign_in",
        "blocked",
        strings.signInTitle,
        Some(strings.machineNameRequired),
        true,
        acts,
      )
    } else if switching_account {
      let det = if has_recovery {
        strings.switchDelayed
      } else {
        strings.switchingAccount
      }
      dsp_simple_step(
        "sign_in",
        "active",
        strings.signInTitle,
        Some(det),
        has_recovery,
        recovery_actions,
      )
    } else if saving_session {
      dsp_simple_step(
        "sign_in",
        "active",
        strings.signInTitle,
        Some(strings.savingSession),
        false,
        [],
      )
    } else if input.sessionSyncError.length() > 0 &&
      (
        !input.hasDaemonStatus ||
        input.daemonState == "error" ||
        input.daemonState == "missing"
      ) {
      let acts : FixedArray[String] = if input.canReconnect {
        ["reconnect"]
      } else {
        ["check_again"]
      }
      dsp_simple_step(
        "sign_in",
        "error",
        strings.signInTitle,
        Some(input.sessionSyncError),
        true,
        acts,
      )
    } else {
      dsp_simple_step("sign_in", "done", strings.signInTitle, None, false, [])
    }
    sign_in_done = step.state == "done"
    steps.push(step)
  }

  // Step 2: service
  let mut service_done = true
  if input.bridgeSupportsDaemonStatus {
    let step = if has_online {
      dsp_simple_step("service", "done", strings.serviceTitle, None, false, [])
    } else if !sign_in_done {
      dsp_simple_step(
        "service",
        "pending",
        strings.serviceTitle,
        None,
        false,
        [],
      )
    } else if !input.hasDaemonStatus {
      dsp_simple_step(
        "service",
        "active",
        strings.serviceTitle,
        Some(strings.checkingService),
        false,
        [],
      )
    } else if input.daemonState == "running" {
      dsp_simple_step("service", "done", strings.serviceTitle, None, false, [])
    } else if input.daemonState == "starting" {
      let ph = match phase {
        Some(p) => p
        None => "starting_service"
      }
      dsp_simple_step(
        "service",
        "active",
        strings.serviceTitle,
        Some(dsp_starting_service_detail(input.daemonMessage, ph, strings)),
        false,
        [],
      )
    } else if input.daemonState == "error" {
      let acts : FixedArray[String] = if input.canStartDaemon {
        ["start_daemon"]
      } else {
        ["check_again"]
      }
      {
        id: "service",
        state: "error",
        title: strings.serviceTitle,
        detail: Some(input.daemonErrorDetail),
        hasActions: true,
        actions: acts,
        failureDetail: input.daemonFailureDetail,
        hasExitCode: input.hasDaemonExitCode,
        exitCode: input.daemonExitCode,
      }
    } else if input.daemonState == "stopped" {
      let acts : FixedArray[String] = if input.canStartDaemon {
        ["start_daemon"]
      } else {
        ["check_again"]
      }
      dsp_simple_step(
        "service",
        "blocked",
        strings.serviceTitle,
        Some(strings.serviceStopped),
        true,
        acts,
      )
    } else {
      let acts : FixedArray[String] = if input.canStartDaemon {
        ["start_daemon"]
      } else {
        []
      }
      dsp_simple_step(
        "service",
        "error",
        strings.serviceTitle,
        Some(strings.cliMissing),
        true,
        acts,
      )
    }
    service_done = step.state == "done"
    steps.push(step)
  }

  // Step 3: connect
  let connect_step = if has_online {
    dsp_simple_step("connect", "done", strings.connectTitle, None, false, [])
  } else if !sign_in_done || !service_done {
    dsp_simple_step("connect", "pending", strings.connectTitle, None, false, [])
  } else {
    let det = if !input.daemonsLoaded {
      strings.checkingConnection
    } else if input.connectDelayed {
      strings.connectingDelayed
    } else {
      strings.connectingHost
    }
    dsp_simple_step(
      "connect",
      "active",
      strings.connectTitle,
      Some(det),
      has_recovery,
      recovery_actions,
    )
  }
  steps.push(connect_step)

  // Step 4: scan
  let scan_step = if inventory_ready {
    dsp_simple_step("scan", "done", strings.scanTitle, None, false, [])
  } else if !has_online {
    dsp_simple_step("scan", "pending", strings.scanTitle, None, false, [])
  } else {
    dsp_simple_step(
      "scan",
      "active",
      strings.scanTitle,
      Some(strings.scanningHost),
      false,
      [],
    )
  }
  steps.push(scan_step)

  let mut has_terminal_problem = false
  for i = 0; i < steps.length(); i = i + 1 {
    let st = steps[i].state
    if st == "error" || st == "blocked" {
      has_terminal_problem = true
      break
    }
  }
  let should_poll_daemons = !inventory_ready &&
    (!has_terminal_problem || owner_unconfirmed)
  let waiting_for_hub = (switching_account || connect_step.state == "active") &&
    input.daemonsLoaded
  let should_probe = waiting_for_hub &&
    input.supportsPreflight &&
    !input.hasHandoff &&
    !input.sessionSyncActive &&
    input.sessionSyncError.length() == 0 &&
    input.canReconnect &&
    input.hasDaemonStatus &&
    input.daemonState == "running"

  {
    steps: FixedArray::from_array(steps),
    inventoryReady: inventory_ready,
    noAgentsMachineName: no_agents_machine_name,
    machineName: machine_name,
    shouldPollDaemons: should_poll_daemons,
    waitingForHubConnection: waiting_for_hub,
    ownerBusy: owner_busy,
    ownerBusyActiveRuns: owner_busy_active_runs,
    shouldProbeSessionHandoff: should_probe,
  }
}
