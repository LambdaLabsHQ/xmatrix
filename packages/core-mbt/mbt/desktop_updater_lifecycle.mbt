///|
/// Formally verified desktop auto-updater initialization, check-admission, and
/// event-transition algebra.
///
/// Proved invariants (DU1-DU9) via Z3 (`moon prove`):
///   DU1. Singleflight deduplication: `begin_init` starts setup IFF
///        `init_phase == uninit && checks_enabled && !is_quitting`; concurrent
///        callers during `initializing` wait on the in-flight setup instead of
///        bypassing `setFeedURL` and listener registration.
///   DU2. Failure & quit recovery: `init_failed` and `init_aborted_quitting`
///        ALWAYS reset `next_init_phase` to `uninit` (0), never leaving init
///        wedged in `ready` (2).
///   DU3. Disabled absorption: `!checks_enabled` on `begin_init` from `uninit`
///        transitions to `disabled` init phase (3) and `disabled` status (8).
///   DU4. No active-state clobbering: `init_succeeded` transitions to `ready`
///        (2) and only writes `idle` (0) when `current_status == idle` (0),
///        never overwriting active `checking`/`downloading`/`downloaded`/
///        `installing` states.
///   DU5. Check-admission precedence: disabled beats active states
///        (`downloaded` > `downloading` > `available`) which beat
///        `checking_in_flight`; `proceed` (0) is admitted IFF enabled, none of
///        those active states, and not already checking.
///   DU6. Manual dialog discipline: `show_manual_notice` is true IFF
///        `manual_check && decision != 0` (background checks never pop modals).
///   DU7. Manual context handoff: `update_available` hands `manual_check` to
///        `next_manual_download`, and `update_downloaded` retains
///        `manual_download` through native macOS validation until terminal
///        install or error.
///   DU8. Error recovery completeness: `update_error` surfaces the recovery
///        dialog IFF `manual_check || manual_download || current_status == 5`
///        (`installing`) and clears both manual flags.
///   DU9. Install admission: `install_requested` enters `installing` (5) IFF
///        `current_status == 4` (`downloaded`), otherwise preserves status and
///        manual flags.

///|
/// Init phase codes:
///   0 = uninit
///   1 = initializing
///   2 = ready
///   3 = disabled
///
/// Init event codes:
///   0 = begin_init
///   1 = init_succeeded
///   2 = init_failed
///   3 = init_aborted_quitting
///
/// Update status codes:
///   0 = idle
///   1 = checking
///   2 = available
///   3 = downloading
///   4 = downloaded
///   5 = installing
///   6 = not_available
///   7 = error
///   8 = disabled
pub(all) struct DesktopUpdaterInitStep {
  next_init_phase : Int
  should_run_setup : Bool
  wait_in_flight : Bool
  next_status : Int
  status_changed : Bool
}

///|
#export_name("desktop_updater_init_step")
pub fn desktop_updater_init_step(
  init_phase : Int,
  event : Int,
  checks_enabled : Bool,
  is_quitting : Bool,
  current_status : Int,
) -> DesktopUpdaterInitStep where {
  proof_require: init_phase >= 0 &&
  init_phase <= 3 &&
  event >= 0 &&
  event <= 3 &&
  current_status >= 0 &&
  current_status <= 8,
  // DU1-DU4: Exact singleflight, failure recovery, disabled absorption, and active-state preservation.
  proof_ensure: res => res.next_init_phase >= 0 && res.next_init_phase <= 3,
  proof_ensure: res => res.next_status >= 0 && res.next_status <= 8,
  proof_ensure: res => if event == 0 {
    if init_phase == 0 {
      if !checks_enabled {
        res.next_init_phase == 3 &&
        !res.should_run_setup &&
        !res.wait_in_flight &&
        res.next_status == 8 &&
        res.status_changed
      } else if is_quitting {
        res.next_init_phase == 0 &&
        !res.should_run_setup &&
        !res.wait_in_flight &&
        res.next_status == current_status &&
        !res.status_changed
      } else {
        res.next_init_phase == 1 &&
        res.should_run_setup &&
        !res.wait_in_flight &&
        res.next_status == current_status &&
        !res.status_changed
      }
    } else if init_phase == 1 {
      res.next_init_phase == 1 &&
      !res.should_run_setup &&
      res.wait_in_flight &&
      res.next_status == current_status &&
      !res.status_changed
    } else {
      res.next_init_phase == init_phase &&
      !res.should_run_setup &&
      !res.wait_in_flight &&
      res.next_status == current_status &&
      !res.status_changed
    }
  } else if event == 1 {
    !res.should_run_setup &&
    !res.wait_in_flight &&
    (if is_quitting {
      res.next_init_phase == 0 &&
      res.next_status == current_status &&
      !res.status_changed
    } else {
      res.next_init_phase == 2 &&
      res.next_status == current_status &&
      res.status_changed == (current_status == 0)
    })
  } else {
    res.next_init_phase == 0 &&
    !res.should_run_setup &&
    !res.wait_in_flight &&
    res.next_status == current_status &&
    !res.status_changed
  },
} {
  if event == 0 {
    if init_phase == 0 {
      if !checks_enabled {
        {
          next_init_phase: 3,
          should_run_setup: false,
          wait_in_flight: false,
          next_status: 8,
          status_changed: true,
        }
      } else if is_quitting {
        {
          next_init_phase: 0,
          should_run_setup: false,
          wait_in_flight: false,
          next_status: current_status,
          status_changed: false,
        }
      } else {
        {
          next_init_phase: 1,
          should_run_setup: true,
          wait_in_flight: false,
          next_status: current_status,
          status_changed: false,
        }
      }
    } else if init_phase == 1 {
      {
        next_init_phase: 1,
        should_run_setup: false,
        wait_in_flight: true,
        next_status: current_status,
        status_changed: false,
      }
    } else {
      {
        next_init_phase: init_phase,
        should_run_setup: false,
        wait_in_flight: false,
        next_status: current_status,
        status_changed: false,
      }
    }
  } else if event == 1 {
    if is_quitting {
      {
        next_init_phase: 0,
        should_run_setup: false,
        wait_in_flight: false,
        next_status: current_status,
        status_changed: false,
      }
    } else {
      {
        next_init_phase: 2,
        should_run_setup: false,
        wait_in_flight: false,
        next_status: current_status,
        status_changed: current_status == 0,
      }
    }
  } else {
    {
      next_init_phase: 0,
      should_run_setup: false,
      wait_in_flight: false,
      next_status: current_status,
      status_changed: false,
    }
  }
}

///|
/// Check-admission decision codes:
///   0 = proceed
///   1 = disabled
///   2 = already_downloaded
///   3 = already_downloading
///   4 = already_available
///   5 = already_checking
pub(all) struct DesktopUpdaterCheckAdmission {
  decision : Int
  show_manual_notice : Bool
  next_checking : Bool
}

///|
#export_name("desktop_updater_check_admission")
pub fn desktop_updater_check_admission(
  checks_enabled : Bool,
  current_status : Int,
  checking_in_flight : Bool,
  manual_check : Bool,
) -> DesktopUpdaterCheckAdmission where {
  proof_require: current_status >= 0 && current_status <= 8,
  // DU5: Exact admission precedence.
  proof_ensure: res => if !checks_enabled {
    res.decision == 1
  } else if current_status == 4 {
    res.decision == 2
  } else if current_status == 3 {
    res.decision == 3
  } else if current_status == 2 {
    res.decision == 4
  } else if checking_in_flight {
    res.decision == 5
  } else {
    res.decision == 0
  },
  // DU6: Background checks never pop modal notices; checking flag tracks active checks only.
  proof_ensure: res => res.show_manual_notice == (manual_check && res.decision != 0),
  proof_ensure: res => res.next_checking == (res.decision == 0 || res.decision == 5),
} {
  let decision = if !checks_enabled {
    1
  } else if current_status == 4 {
    2
  } else if current_status == 3 {
    3
  } else if current_status == 2 {
    4
  } else if checking_in_flight {
    5
  } else {
    0
  }
  {
    decision,
    show_manual_notice: manual_check && decision != 0,
    next_checking: decision == 0 || decision == 5,
  }
}

///|
/// Event codes:
///   0 = update_available
///   1 = update_not_available
///   2 = update_downloaded
///   3 = update_error
///   4 = install_requested
pub(all) struct DesktopUpdaterEventStep {
  next_status : Int
  next_manual_check : Bool
  next_manual_download : Bool
  show_recovery_dialog : Bool
  notify_user : Bool
}

///|
#export_name("desktop_updater_event_step")
pub fn desktop_updater_event_step(
  event : Int,
  manual_check : Bool,
  manual_download : Bool,
  current_status : Int,
) -> DesktopUpdaterEventStep where {
  proof_require: event >= 0 && event <= 4 && current_status >= 0 && current_status <= 8,
  // DU7-DU9: Exact status transition, manual context handoff, and error recovery gating.
  proof_ensure: res => res.next_status >= 0 && res.next_status <= 8,
  proof_ensure: res => if event == 0 {
    res.next_status == 3 &&
    !res.next_manual_check &&
    res.next_manual_download == manual_check &&
    !res.show_recovery_dialog &&
    res.notify_user == manual_check
  } else if event == 1 {
    res.next_status == 6 &&
    !res.next_manual_check &&
    !res.next_manual_download &&
    !res.show_recovery_dialog &&
    res.notify_user == manual_check
  } else if event == 2 {
    res.next_status == 4 &&
    !res.next_manual_check &&
    res.next_manual_download == manual_download &&
    !res.show_recovery_dialog &&
    res.notify_user == manual_download
  } else if event == 3 {
    res.next_status == 7 &&
    !res.next_manual_check &&
    !res.next_manual_download &&
    res.show_recovery_dialog == (manual_check || manual_download || current_status == 5) &&
    !res.notify_user
  } else {
    res.next_status == (if current_status == 4 { 5 } else { current_status }) &&
    res.next_manual_check == manual_check &&
    res.next_manual_download == manual_download &&
    !res.show_recovery_dialog &&
    !res.notify_user
  },
} {
  if event == 0 {
    {
      next_status: 3,
      next_manual_check: false,
      next_manual_download: manual_check,
      show_recovery_dialog: false,
      notify_user: manual_check,
    }
  } else if event == 1 {
    {
      next_status: 6,
      next_manual_check: false,
      next_manual_download: false,
      show_recovery_dialog: false,
      notify_user: manual_check,
    }
  } else if event == 2 {
    {
      next_status: 4,
      next_manual_check: false,
      next_manual_download: manual_download,
      show_recovery_dialog: false,
      notify_user: manual_download,
    }
  } else if event == 3 {
    {
      next_status: 7,
      next_manual_check: false,
      next_manual_download: false,
      show_recovery_dialog: manual_check || manual_download || current_status == 5,
      notify_user: false,
    }
  } else {
    {
      next_status: if current_status == 4 { 5 } else { current_status },
      next_manual_check: manual_check,
      next_manual_download: manual_download,
      show_recovery_dialog: false,
      notify_user: false,
    }
  }
}
