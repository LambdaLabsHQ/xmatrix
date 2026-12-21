import { desktop_updater_check_admission, desktop_updater_event_step, desktop_updater_init_step } from "#mbt";

// --- Desktop auto-updater lifecycle algebra ---

const DESKTOP_UPDATER_INIT_PHASES = ["uninit", "initializing", "ready", "disabled"] as const;
const DESKTOP_UPDATER_INIT_PHASE_CODES: Record<(typeof DESKTOP_UPDATER_INIT_PHASES)[number], number> = {
  uninit: 0,
  initializing: 1,
  ready: 2,
  disabled: 3,
};
const DESKTOP_UPDATER_INIT_EVENT_CODES = {
  begin_init: 0,
  init_succeeded: 1,
  init_failed: 2,
  init_aborted_quitting: 3,
} as const;
const DESKTOP_UPDATER_STATUSES = [
  "idle",
  "checking",
  "available",
  "downloading",
  "downloaded",
  "installing",
  "not-available",
  "error",
  "disabled",
] as const;
const DESKTOP_UPDATER_STATUS_CODES: Record<(typeof DESKTOP_UPDATER_STATUSES)[number], number> = {
  idle: 0,
  checking: 1,
  available: 2,
  downloading: 3,
  downloaded: 4,
  installing: 5,
  "not-available": 6,
  error: 7,
  disabled: 8,
};
const DESKTOP_UPDATER_CHECK_DECISIONS = [
  "proceed",
  "disabled",
  "already_downloaded",
  "already_downloading",
  "already_available",
  "already_checking",
] as const;
const DESKTOP_UPDATER_EVENT_CODES = {
  update_available: 0,
  update_not_available: 1,
  update_downloaded: 2,
  update_error: 3,
  install_requested: 4,
} as const;

export function desktopUpdaterInitStep(i: {
  readonly initPhase: (typeof DESKTOP_UPDATER_INIT_PHASES)[number];
  readonly event: keyof typeof DESKTOP_UPDATER_INIT_EVENT_CODES;
  readonly checksEnabled: boolean;
  readonly isQuitting: boolean;
  readonly currentStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
}): {
  readonly nextInitPhase: (typeof DESKTOP_UPDATER_INIT_PHASES)[number];
  readonly shouldRunSetup: boolean;
  readonly waitInFlight: boolean;
  readonly nextStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
  readonly statusChanged: boolean;
} {
  const raw = desktop_updater_init_step(
    DESKTOP_UPDATER_INIT_PHASE_CODES[i.initPhase],
    DESKTOP_UPDATER_INIT_EVENT_CODES[i.event],
    i.checksEnabled,
    i.isQuitting,
    DESKTOP_UPDATER_STATUS_CODES[i.currentStatus],
  ) as {
    next_init_phase: number;
    should_run_setup: boolean;
    wait_in_flight: boolean;
    next_status: number;
    status_changed: boolean;
  };
  return {
    nextInitPhase: DESKTOP_UPDATER_INIT_PHASES[raw.next_init_phase] ?? "uninit",
    shouldRunSetup: raw.should_run_setup,
    waitInFlight: raw.wait_in_flight,
    nextStatus: DESKTOP_UPDATER_STATUSES[raw.next_status] ?? i.currentStatus,
    statusChanged: raw.status_changed,
  };
}

export function desktopUpdaterCheckAdmission(i: {
  readonly checksEnabled: boolean;
  readonly currentStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
  readonly checkingInFlight: boolean;
  readonly manualCheck: boolean;
}): {
  readonly decision: (typeof DESKTOP_UPDATER_CHECK_DECISIONS)[number];
  readonly showManualNotice: boolean;
  readonly nextChecking: boolean;
} {
  const raw = desktop_updater_check_admission(
    i.checksEnabled,
    DESKTOP_UPDATER_STATUS_CODES[i.currentStatus],
    i.checkingInFlight,
    i.manualCheck,
  ) as {
    decision: number;
    show_manual_notice: boolean;
    next_checking: boolean;
  };
  return {
    decision: DESKTOP_UPDATER_CHECK_DECISIONS[raw.decision] ?? "disabled",
    showManualNotice: raw.show_manual_notice,
    nextChecking: raw.next_checking,
  };
}

export function desktopUpdaterEventStep(i: {
  readonly event: keyof typeof DESKTOP_UPDATER_EVENT_CODES;
  readonly manualCheck: boolean;
  readonly manualDownload: boolean;
  readonly currentStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
}): {
  readonly nextStatus: (typeof DESKTOP_UPDATER_STATUSES)[number];
  readonly nextManualCheck: boolean;
  readonly nextManualDownload: boolean;
  readonly showRecoveryDialog: boolean;
  readonly notifyUser: boolean;
} {
  const raw = desktop_updater_event_step(
    DESKTOP_UPDATER_EVENT_CODES[i.event],
    i.manualCheck,
    i.manualDownload,
    DESKTOP_UPDATER_STATUS_CODES[i.currentStatus],
  ) as {
    next_status: number;
    next_manual_check: boolean;
    next_manual_download: boolean;
    show_recovery_dialog: boolean;
    notify_user: boolean;
  };
  return {
    nextStatus: DESKTOP_UPDATER_STATUSES[raw.next_status] ?? i.currentStatus,
    nextManualCheck: raw.next_manual_check,
    nextManualDownload: raw.next_manual_download,
    showRecoveryDialog: raw.show_recovery_dialog,
    notifyUser: raw.notify_user,
  };
}
