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
  const semver = version?.trim().replace(/^xmatrix\s+/iu, "");
  return Boolean(semver && (compareClientVersions(semver, "5.1.29-beta.53") ?? -1) >= 0);
}

const FAST_POLL_MS = 2_000;
const MEDIUM_POLL_MS = 5_000;
const SLOW_POLL_MS = 15_000;
const MEDIUM_POLL_AFTER_MS = 60_000;
const SLOW_POLL_AFTER_MS = 5 * 60_000;

/** Adaptive poll cadence while the desktop app is finishing local setup. */
export function desktopSetupPollIntervalMs(elapsedMs: number): number {
  if (elapsedMs >= SLOW_POLL_AFTER_MS) return SLOW_POLL_MS;
  if (elapsedMs >= MEDIUM_POLL_AFTER_MS) return MEDIUM_POLL_MS;
  return FAST_POLL_MS;
}

/**
 * Resolves a structured startup phase from `DesktopDaemonStatus`, falling back
 * to the legacy message strings emitted by older desktop builds.
 */
export function inferDesktopDaemonPhase(status: DesktopDaemonStatus | null): DesktopDaemonPhase | null {
  if (!status) return null;
  if (status.phase) return status.phase;
  if (status.state === "running") return "running";
  if (status.state === "stopped") return "stopped";
  if (status.state === "missing") return "missing";
  if (status.state === "error") return "error";

  const msg = (status.message ?? "").toLowerCase();
  if (msg.includes("saving your sign-in")) return "saving_session";
  if (msg.includes("installing the xmatrix cli")) return "installing_cli";
  if (msg.includes("checking for an existing")) return "checking_existing";
  if (msg.includes("launchagent") || msg.includes("scheduled task") || msg.includes("systemd")) return "starting_service";
  if (msg.includes("waiting for the background service")) return "waiting_for_service";
  if (msg.includes("starting xmatrix daemon from")) return "spawning_daemon";
  if (msg.includes("restarting") || msg.includes("retrying")) return "restarting";
  return "starting_service";
}

function startingServiceDetail(status: DesktopDaemonStatus, phase: DesktopDaemonPhase, copy: OnboardingCopy): string {
  const words = copy.desktopSetup;
  switch (phase) {
    case "installing_cli":
      return words.installingCli;
    case "checking_existing":
      return words.checkingService;
    case "waiting_for_service":
      return words.waitingForService;
    case "spawning_daemon":
      return words.spawningDaemon;
    case "restarting":
      return words.restartingService;
    case "starting_service": {
      const msg = (status.message ?? "").toLowerCase();
      if (msg.includes("launchagent")) return words.startingLaunchAgent;
      if (msg.includes("scheduled task")) return words.startingWindowsTask;
      if (msg.includes("systemd")) return words.startingSystemd;
      return words.startingService;
    }
    default:
      return words.startingService;
  }
}

function matchLocalMachineDaemon(
  daemons: readonly SerializedMachineDaemon[] | undefined,
  userId: string | undefined,
  context: DesktopContext | null,
): SerializedMachineDaemon | null {
  if (!userId || !daemons?.length) return null;
  const ownerDaemons = daemons.filter((daemon) => daemon.userId === userId);
  const localMachineId = context?.machineId?.trim();
  if (localMachineId) {
    return ownerDaemons.find((daemon) => daemon.machineId === localMachineId) ?? null;
  }
  const localHostId = context?.hostId?.trim();
  if (localHostId) {
    return ownerDaemons.find((daemon) => daemon.hostId === localHostId) ?? null;
  }
  return null;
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

  const matchedDaemon = matchLocalMachineDaemon(input.daemons, input.userId, input.desktopContext);
  const onlineDaemon = matchedDaemon?.status === "online" ? matchedDaemon : null;
  const machineName = onlineDaemon?.machineName?.trim() || onlineDaemon?.name?.trim() || hostLabel;
  const inventory = onlineDaemon ? parseHarnessInventory(onlineDaemon.metadata?.harnesses) : null;
  const inventoryReady = Boolean(inventory);
  const installedCount = inventory
    ? inventory.items.filter((item) => item.installed && item.id !== "custom").length
    : 0;
  const noAgentsMachineName = inventoryReady && installedCount === 0
    ? (machineName || words.thisComputer)
    : null;

  const phase = inferDesktopDaemonPhase(input.daemonStatus);
  const handoff = input.desktopContext?.sessionHandoff?.userId === input.userId
    ? input.desktopContext?.sessionHandoff
    : undefined;
  const ownerBusy = !onlineDaemon && handoff?.daemon === "owner-busy";
  const ownerBusyActiveRuns = ownerBusy ? (handoff?.activeRuns ?? 0) : 0;
  const ownerUnconfirmed = !onlineDaemon && !ownerBusy && input.sessionSync.ownerUnconfirmed;
  const switchingAccount = !onlineDaemon && handoff?.daemon === "restarting";
  const machineNameRequired = !onlineDaemon && (
    handoff?.daemon === "machine-name-required" ||
    (input.daemonStatus?.state === "stopped" && /name this machine/iu.test(input.daemonStatus.message ?? ""))
  );
  const needsFirstSession = !onlineDaemon && desktopDaemonNeedsFirstSession(input.daemonStatus, input.canInstallCli);
  const needsSessionSync = !onlineDaemon && daemonStatusNeedsSessionSync(input.daemonStatus);
  const savingSession = !onlineDaemon && (
    input.sessionSync.active ||
    phase === "saving_session" ||
    needsFirstSession ||
    needsSessionSync
  );

  const steps: DesktopSetupStep[] = [];
  const recoveryActions: DesktopSetupAction[] | undefined = input.daemonsLoaded && input.connectDelayed
    ? (input.canReconnect ? ["reconnect", "check_again"] : ["check_again"])
    : undefined;

  // Step 1: Sign in on this computer (shown whenever the bridge reports local state or session handoff).
  let signInDone = true;
  if (ownerUnconfirmed || input.bridgeSupportsDaemonStatus || input.sessionSync.active || Boolean(input.sessionSync.error) || Boolean(handoff)) {
    let signInStep: DesktopSetupStep;
    if (onlineDaemon) {
      signInStep = { id: "sign_in", state: "done", title: words.signInTitle };
    } else if (ownerBusy) {
      signInStep = {
        id: "sign_in",
        state: "blocked",
        title: words.signInTitle,
        detail: copy.ownerBusy(ownerBusyActiveRuns),
        actions: [
          ...(input.canRestart && input.canReconnect ? (["switch_and_restart"] as const) : []),
          "check_again",
        ],
      };
    } else if (ownerUnconfirmed) {
      signInStep = {
        id: "sign_in",
        state: "blocked",
        title: words.signInTitle,
        detail: words.ownerUnconfirmed,
        actions: input.canReconnect ? ["reconnect", "check_again"] : ["check_again"],
      };
    } else if (machineNameRequired) {
      signInStep = {
        id: "sign_in",
        state: "blocked",
        title: words.signInTitle,
        detail: words.machineNameRequired,
        actions: input.canReconnect ? ["reconnect"] : ["check_again"],
      };
    } else if (switchingAccount) {
      signInStep = {
        id: "sign_in",
        state: "active",
        title: words.signInTitle,
        detail: recoveryActions ? copy.switchDelayed : copy.switchingAccount,
        ...(recoveryActions && { actions: recoveryActions }),
      };
    } else if (savingSession) {
      signInStep = {
        id: "sign_in",
        state: "active",
        title: words.signInTitle,
        detail: words.savingSession,
      };
    } else if (input.sessionSync.error && (!input.daemonStatus || input.daemonStatus.state === "error" || input.daemonStatus.state === "missing")) {
      signInStep = {
        id: "sign_in",
        state: "error",
        title: words.signInTitle,
        detail: input.sessionSync.error,
        actions: input.canReconnect ? ["reconnect"] : ["check_again"],
      };
    } else {
      signInStep = { id: "sign_in", state: "done", title: words.signInTitle };
    }
    steps.push(signInStep);
    signInDone = signInStep.state === "done";
  }

  // Step 2: Install & start the local background service (when bridge exposes daemon status).
  let serviceDone = true;
  if (input.bridgeSupportsDaemonStatus) {
    let serviceStep: DesktopSetupStep;
    if (onlineDaemon) {
      serviceStep = { id: "service", state: "done", title: words.serviceTitle };
    } else if (!signInDone) {
      serviceStep = { id: "service", state: "pending", title: words.serviceTitle };
    } else if (!input.daemonStatus) {
      serviceStep = {
        id: "service",
        state: "active",
        title: words.serviceTitle,
        detail: words.checkingService,
      };
    } else if (input.daemonStatus.state === "running") {
      serviceStep = { id: "service", state: "done", title: words.serviceTitle };
    } else if (input.daemonStatus.state === "starting") {
      serviceStep = {
        id: "service",
        state: "active",
        title: words.serviceTitle,
        detail: startingServiceDetail(input.daemonStatus, phase ?? "starting_service", copy),
      };
    } else if (input.daemonStatus.state === "error") {
      const failure = input.daemonStatus.failure;
      const problem = failure ? daemonProblem(failure) : "unknown";
      const known = problem === "unknown" ? null : PROBLEM_COPY[locale].daemon[problem];
      serviceStep = {
        id: "service",
        state: "error",
        title: words.serviceTitle,
        detail: known?.title ?? (failure ? daemonFailureSentence(failure, copy) : (input.daemonStatus.message || copy.daemonFailure("exit"))),
        ...(failure?.detail ? { failureDetail: failure.detail } : {}),
        ...(failure?.exitCode !== undefined ? { exitCode: failure.exitCode } : {}),
        actions: input.canStartDaemon ? ["start_daemon"] : ["check_again"],
      };
    } else if (input.daemonStatus.state === "stopped") {
      serviceStep = {
        id: "service",
        state: "blocked",
        title: words.serviceTitle,
        detail: copy.serviceStopped,
        actions: input.canStartDaemon ? ["start_daemon"] : ["check_again"],
      };
    } else {
      serviceStep = {
        id: "service",
        state: "error",
        title: words.serviceTitle,
        detail: words.cliMissing,
        actions: input.canStartDaemon ? ["start_daemon"] : [],
      };
    }
    steps.push(serviceStep);
    serviceDone = serviceStep.state === "done";
  }

  // Step 3: Connect this computer to xMatrix (Hub confirms machine online for this account).
  let connectStep: DesktopSetupStep;
  if (onlineDaemon) {
    connectStep = { id: "connect", state: "done", title: words.connectTitle };
  } else if (!signInDone || !serviceDone) {
    connectStep = { id: "connect", state: "pending", title: words.connectTitle };
  } else {
    connectStep = {
      id: "connect",
      state: "active",
      title: words.connectTitle,
      detail: !input.daemonsLoaded
        ? words.checkingConnection
        : input.connectDelayed
          ? words.connectingDelayed(hostLabel)
          : words.connectingHost(hostLabel),
      ...(recoveryActions && { actions: recoveryActions }),
    };
  }
  steps.push(connectStep);

  // Step 4: Scan for installed agents (daemon reports harness inventory to Hub).
  const scanStep: DesktopSetupStep = inventoryReady
    ? { id: "scan", state: "done", title: words.scanTitle }
    : !onlineDaemon
      ? { id: "scan", state: "pending", title: words.scanTitle }
      : {
          id: "scan",
          state: "active",
          title: words.scanTitle,
          detail: words.scanningHost(machineName),
        };
  steps.push(scanStep);

  const hasTerminalProblem = steps.some((step) => step.state === "error" || step.state === "blocked");
  // A service can finish startup after the local handoff timed out.
  const shouldPollDaemons = !inventoryReady && (!hasTerminalProblem || Boolean(ownerUnconfirmed));
  // A restarting handoff keeps the connect step pending until the Hub
  // confirms this machine. It needs the same bounded wait as a normal start.
  const waitingForHubConnection = (switchingAccount || connectStep.state === "active") && input.daemonsLoaded;
  const shouldProbeSessionHandoff = Boolean(
    waitingForHubConnection &&
    supportsOwnerPreflight(input.desktopContext?.version) &&
    !handoff &&
    !input.sessionSync.active &&
    !input.sessionSync.error &&
    input.canReconnect &&
    input.daemonStatus?.state === "running",
  );

  return {
    steps,
    inventoryReady,
    noAgentsMachineName,
    machineName,
    shouldPollDaemons,
    waitingForHubConnection,
    ownerBusy,
    ownerBusyActiveRuns,
    shouldProbeSessionHandoff,
  };
}
