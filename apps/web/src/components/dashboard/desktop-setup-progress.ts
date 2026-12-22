import {
  dspDeriveSetupProgress,
  dspInferDaemonPhase,
  dspPollIntervalMs,
  dspStripVersionPrefix,
} from "#mbt/memory_selection";
import {
  compareClientVersions,
  parseHarnessInventory,
  type DesktopDaemonPhase,
  type DesktopDaemonStatus,
  type OnboardingLocale,
  type SerializedMachineDaemon,
} from "@xmatrix/protocol";
import type { DesktopContext } from "@/lib/desktop/bridge";
import type { DesktopSessionSyncSnapshot } from "@/lib/desktop/session-exchange";
import { ONBOARDING_COPY, type OnboardingCopy } from "@/lib/onboarding-copy";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { daemonFailureSentence, daemonProblem } from "./space-agent-setup";
import { daemonStatusNeedsSessionSync, desktopDaemonNeedsFirstSession } from "./workspace-shell-desktop-labels";

export type DesktopSetupStepId = "sign_in" | "service" | "connect" | "scan";
export type DesktopSetupStepState = "pending" | "active" | "done" | "blocked" | "error";
export type DesktopSetupAction = "start_daemon" | "reconnect" | "switch_and_restart" | "check_again";

export interface DesktopSetupStep {
  id: DesktopSetupStepId;
  state: DesktopSetupStepState;
  title: string;
  detail?: string;
  actions?: DesktopSetupAction[];
  failureDetail?: string;
  exitCode?: number;
}

export interface DesktopSetupProgressInput {
  userId?: string;
  desktopContext: DesktopContext | null;
  daemonStatus: DesktopDaemonStatus | null;
  bridgeSupportsDaemonStatus: boolean;
  canInstallCli: boolean;
  canStartDaemon: boolean;
  canReconnect: boolean;
  canRestart: boolean;
  sessionSync: DesktopSessionSyncSnapshot;
  daemons: readonly SerializedMachineDaemon[] | undefined;
  daemonsLoaded: boolean;
  connectDelayed: boolean;
  copy?: OnboardingCopy;
  locale?: OnboardingLocale;
}

export interface DesktopSetupProgress {
  steps: DesktopSetupStep[];
  /** True once this computer is online on Hub and has reported its agent inventory. */
  inventoryReady: boolean;
  /** Non-null when this computer is online and reported zero installed agents. */
  noAgentsMachineName: string | null;
  /** Matched online machine name, when known. */
  machineName: string | null;
  /** Whether Hub machine-daemon polling should stay active. */
  shouldPollDaemons: boolean;
  /** Whether the `"connect"` step is currently active (arms delayed-connect hint). */
  waitingForHubConnection: boolean;
  /** Whether another account currently owns the local daemon with active tasks. */
  ownerBusy: boolean;
  /** Active task count on the other account when `owner-busy` blocks sign-in handoff. */
  ownerBusyActiveRuns: number;
  /** True when the local daemon is running without a matching Hub machine or handoff yet (e.g. app relaunch). */
  shouldProbeSessionHandoff: boolean;
}

// Older clients accept saveCliSession but can replace a busy owner's sign-in.
// Only run an unsolicited handoff on builds containing the owner preflight.
export function supportsOwnerPreflight(version?: string): boolean {
  const semver = version ? dspStripVersionPrefix(version) : "";
  return Boolean(semver && (compareClientVersions(semver, "5.1.29-beta.53") ?? -1) >= 0);
}

/** Adaptive poll cadence while the desktop app is finishing local setup. */
export function desktopSetupPollIntervalMs(elapsedMs: number): number {
  return dspPollIntervalMs(elapsedMs);
}

/**
 * Resolves a structured startup phase from `DesktopDaemonStatus`, falling back
 * to the legacy message strings emitted by older desktop builds.
 * @testonly
 */
export function inferDesktopDaemonPhase(status: DesktopDaemonStatus | null): DesktopDaemonPhase | null {
  if (!status) return null;
  const phase = dspInferDaemonPhase(
    true,
    status.phase ?? "",
    status.state ?? "",
    status.message ?? "",
  );
  return (phase as DesktopDaemonPhase | undefined) ?? null;
}

/**
 * Pure derivation of the detailed desktop setup steps shown in `BringAgentsIn`
 * inside the desktop app. Every step reflects observed local bridge or Hub
 * facts — never fabricated timers or animations.
 */
export function deriveDesktopSetupProgress(input: DesktopSetupProgressInput): DesktopSetupProgress {
  const copy = input.copy ?? ONBOARDING_COPY.en;
  const locale: OnboardingLocale = input.locale ?? (copy === ONBOARDING_COPY.zh ? "zh" : "en");
  const words = copy.desktopSetup;
  const hostLabel = input.desktopContext?.hostname?.trim() || input.desktopContext?.hostName?.trim() || null;

  const handoff = input.desktopContext?.sessionHandoff?.userId === input.userId
    ? input.desktopContext?.sessionHandoff
    : undefined;

  const failure = input.daemonStatus?.state === "error" ? input.daemonStatus.failure : undefined;
  const problem = failure ? daemonProblem(failure) : "unknown";
  const known = problem === "unknown" ? null : PROBLEM_COPY[locale].daemon[problem];
  const daemonErrorDetail =
    known?.title ??
    (failure ? daemonFailureSentence(failure, copy) : (input.daemonStatus?.message || copy.daemonFailure("exit")));

  const mbtDaemons = (input.daemons ?? []).map((daemon) => {
    const inventory = daemon.status === "online" ? parseHarnessInventory(daemon.metadata?.harnesses) : null;
    const installedCount = inventory
      ? inventory.items.filter((item) => item.installed && item.id !== "custom").length
      : 0;
    return {
      userId: daemon.userId ?? "",
      machineId: daemon.machineId ?? "",
      hostId: daemon.hostId ?? "",
      status: daemon.status ?? "",
      machineName: daemon.machineName ?? "",
      name: daemon.name ?? "",
      hasInventory: Boolean(inventory),
      installedCount,
    };
  });

  const ownerBusyRunsHint = handoff?.daemon === "owner-busy" ? (handoff.activeRuns ?? 0) : 0;

  const res = dspDeriveSetupProgress(
    {
      userId: input.userId ?? "",
      machineId: input.desktopContext?.machineId ?? "",
      hostId: input.desktopContext?.hostId ?? "",
      hostLabel: hostLabel ?? "",
      hasHandoff: Boolean(handoff),
      handoffDaemon: handoff?.daemon ?? "",
      handoffActiveRuns: handoff?.activeRuns ?? 0,
      supportsPreflight: supportsOwnerPreflight(input.desktopContext?.version),
      hasDaemonStatus: Boolean(input.daemonStatus),
      daemonPhase: input.daemonStatus?.phase ?? "",
      daemonState: input.daemonStatus?.state ?? "",
      daemonMessage: input.daemonStatus?.message ?? "",
      daemonFailureDetail: failure?.detail || undefined,
      hasDaemonExitCode: failure?.exitCode !== undefined,
      daemonExitCode: failure?.exitCode ?? 0,
      daemonErrorDetail,
      bridgeSupportsDaemonStatus: Boolean(input.bridgeSupportsDaemonStatus),
      canStartDaemon: Boolean(input.canStartDaemon),
      canReconnect: Boolean(input.canReconnect),
      canRestart: Boolean(input.canRestart),
      sessionSyncActive: Boolean(input.sessionSync.active),
      sessionSyncError: input.sessionSync.error ?? "",
      sessionSyncOwnerUnconfirmed: Boolean(input.sessionSync.ownerUnconfirmed),
      needsFirstSession: desktopDaemonNeedsFirstSession(input.daemonStatus, input.canInstallCli),
      needsSessionSync: daemonStatusNeedsSessionSync(input.daemonStatus),
      daemonsLoaded: Boolean(input.daemonsLoaded),
      connectDelayed: Boolean(input.connectDelayed),
      daemons: mbtDaemons,
    },
    {
      signInTitle: words.signInTitle,
      serviceTitle: words.serviceTitle,
      connectTitle: words.connectTitle,
      scanTitle: words.scanTitle,
      thisComputer: words.thisComputer,
      ownerBusyDetail: copy.ownerBusy(ownerBusyRunsHint),
      ownerUnconfirmed: words.ownerUnconfirmed,
      machineNameRequired: words.machineNameRequired,
      switchDelayed: copy.switchDelayed,
      switchingAccount: copy.switchingAccount,
      savingSession: words.savingSession,
      installingCli: words.installingCli,
      checkingService: words.checkingService,
      waitingForService: words.waitingForService,
      spawningDaemon: words.spawningDaemon,
      restartingService: words.restartingService,
      startingLaunchAgent: words.startingLaunchAgent,
      startingWindowsTask: words.startingWindowsTask,
      startingSystemd: words.startingSystemd,
      startingService: words.startingService,
      serviceStopped: copy.serviceStopped,
      cliMissing: words.cliMissing,
      checkingConnection: words.checkingConnection,
      connectingDelayed: words.connectingDelayed(hostLabel),
      connectingHost: words.connectingHost(hostLabel),
      scanningHost: "",
    },
  );

  const resolvedMachineName = res.machineName ?? null;
  const steps: DesktopSetupStep[] = res.steps.map((step) => {
    const detail = step.id === "scan" && step.state === "active"
      ? words.scanningHost(resolvedMachineName)
      : step.detail;
    return {
      id: step.id as DesktopSetupStepId,
      state: step.state as DesktopSetupStepState,
      title: step.title,
      ...(detail !== undefined ? { detail } : {}),
      ...(step.hasActions ? { actions: step.actions as DesktopSetupAction[] } : {}),
      ...(step.failureDetail !== undefined ? { failureDetail: step.failureDetail } : {}),
      ...(step.hasExitCode ? { exitCode: step.exitCode } : {}),
    };
  });

  return {
    steps,
    inventoryReady: res.inventoryReady,
    noAgentsMachineName: res.noAgentsMachineName ?? null,
    machineName: resolvedMachineName,
    shouldPollDaemons: res.shouldPollDaemons,
    waitingForHubConnection: res.waitingForHubConnection,
    ownerBusy: res.ownerBusy,
    ownerBusyActiveRuns: res.ownerBusyActiveRuns,
    shouldProbeSessionHandoff: res.shouldProbeSessionHandoff,
  };
}
