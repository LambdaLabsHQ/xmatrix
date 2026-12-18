import { agentPresetById, agentPresetForLauncher, harnessCommandLabel, harnessTooOld } from "@xmatrix/protocol";
import { ONBOARDING_COPY, type OnboardingCopy } from "@/lib/onboarding-copy";
import type {
  DesktopAgentPresetDiscovery,
  DesktopBridge,
  DesktopRuntimeCheckResult,
  DesktopDaemonFailure,
  DesktopDaemonStatus,
} from "@/lib/desktop/bridge";

/* First-run guidance for a Space that has no agent yet.
   A Space's agents are its registrations, so this is not only the "just
   registered" screen: every new Space starts here and has to add a local agent.
   The state below is derived, never stored — the same inputs the Local view
   already reads (daemon status + preset discovery) decide what to show, so a
   Space that gets its first agent silently stops showing the card.

   What this deliberately does NOT decide: whether the runtime is signed in.
   Claude's subscription credentials live in the macOS Keychain, so probing
   config files would report "not authenticated" for authenticated machines.
   A false negative there is worse than saying nothing, so the card only
   states verifiable facts (the binary runs; these directories were used
   before) and lets the first real task prove the rest. */

export type SpaceAgentSetupInput = {
  channelsLoaded: boolean;
  /* Whether the registration read for this Space has actually come back. An
     empty list is the state before the first read as much as it is the state
     of a Space with no agent, so the count alone cannot tell the two apart —
     and this card asserts the second one. */
  agentsLoaded: boolean;
  /* The read failed. Distinct from "has not answered yet": an unfinished read
     is a state to stay quiet about, a failed one is a problem to report. */
  spaceAgentsUnreachable: boolean;
  spaceAgentCount: number;
  desktopAvailable: boolean;
  discoveryAvailable: boolean;
  loadingDiscoveries: boolean;
  daemonStatus?: DesktopDaemonStatus | null;
  discoveries: DesktopAgentPresetDiscovery[];
};

export type SpaceAgentSetupCandidate = {
  presetId: string;
  displayName: string;
  runtime: string;
  /* The runtime has been used on this machine before (its config directory
     exists), which is what makes its recent directories trustworthy. */
  usedBefore: boolean;
  /* Only a count. The directories themselves are this machine's runtime
     history, which spans every organisation this person works for, so they are
     never surfaced inside a Space — the working folder is chosen explicitly. */
  knownWorkspaceCount: number;
};

/** Only display commands from the registry. A companion CLI owns its own
 * version, while a launcher alias is checked on the file the scan found. */
export function versionCheckHint(presetId: string, checkedPath?: string) {
  const preset = agentPresetById(presetId);
  const recipe = preset?.management?.version;
  if (!recipe || !preset) return undefined;
  const companion = recipe.command !== preset.runtime && !preset.launcherNames.includes(recipe.command);
  const file = checkedPath?.split(/[\\/]/u).at(-1)?.toLowerCase();
  const alias = preset.launcherNames.find(name => name === file);
  // Cursor's generic "agent" can be an unrelated program on a shell PATH.
  const launcher = preset.id === "cursor" ? preset.runtime : alias ?? preset.runtime;
  return { command: harnessCommandLabel({ ...recipe, command: companion ? recipe.command : launcher }),
    adapter: companion ? preset.runtime : undefined };
}

/** Reuse the same desktop discovery path for a single manual check. An
 * explicit custom path must never be remapped by its basename. */
export async function checkLocalHarness(bridge: Pick<DesktopBridge, "discoverAgentPresets" | "checkRuntime">,
  runtime: string): Promise<DesktopAgentPresetDiscovery | DesktopRuntimeCheckResult> {
  const preset = /[\\/]/u.test(runtime) ? undefined : agentPresetForLauncher(runtime);
  if (preset && bridge.discoverAgentPresets) {
    const rows = await bridge.discoverAgentPresets([preset]);
    const result = rows.find(row => row.presetId === preset.id);
    if (result) return result;
    return { ok: false, runtime, error: "The desktop app returned no check result." };
  }
  if (bridge.checkRuntime) return bridge.checkRuntime(runtime);
  return { ok: false, runtime, error: "This desktop app cannot check that command." };
}

/** Only surface actual checks. A missing executable and an older bridge
 * without a result give us no evidence of a timeout or launch error. */
export function localScanNotices(discoveries: DesktopAgentPresetDiscovery[]) {
  return discoveries.flatMap(({ presetId, displayName, runtime, runtimeAvailable, runtimeProbes: attempts }) => {
    if (!attempts?.length) return [];
    const passed = attempts.find(p => p.status === "ok");
    const tooOld = harnessTooOld(agentPresetById(presetId)?.management, passed?.version);
    if (runtimeAvailable && !tooOld && attempts.length === 1) return [];
    // Desktop tries each distinct file before retrying the first timeout once.
    const multiple = attempts.some(p => p.path !== attempts[0]!.path);
    const timedOut = attempts.find(p => p.status === "timeout");
    const last = attempts.at(-1);
    const retried = attempts.slice(0, -1).some(p => p.status === "timeout" && p.path === last?.path);
    return [{ presetId, displayName, runtime, runtimeAvailable, attempts, tooOld, multiple, retried, timedOut }];
  });
}

export type LocalScanNotice = ReturnType<typeof localScanNotices>[number];

export type SpaceAgentSetupState =
  /* An agent already exists in this Space, whether the Space has one is not
     known yet, or there is nothing to guide. */
  | { kind: "hidden" }
  /* The registration read failed. Nothing about agents can be said, but the reason
     can be — silence here reads as "your Space is empty". */
  | { kind: "unreachable" }
  /* Web or mobile: this machine cannot be inspected from here. The only
     honest next step is the remote-machine path. */
  | { kind: "no-local-machine" }
  | { kind: "discovering" }
  /* Nothing runnable found locally: install a runtime, or point at another
     machine. */
  | { kind: "no-runtime" }
  | { kind: "checks-failed"; notices: LocalScanNotice[] }
  /* Runtimes found, but the daemon that would launch them is not up. */
  | { kind: "daemon-stopped"; candidates: SpaceAgentSetupCandidate[]; notices: LocalScanNotice[] }
  | { kind: "ready-to-bind"; candidates: SpaceAgentSetupCandidate[]; notices: LocalScanNotice[] };

export function spaceAgentSetupCandidates(
  discoveries: DesktopAgentPresetDiscovery[]
): SpaceAgentSetupCandidate[] {
  return discoveries
    .filter((discovery) => discovery.runtimeAvailable)
    .map((discovery) => ({
      presetId: discovery.presetId,
      displayName: discovery.displayName,
      runtime: discovery.runtime,
      usedBefore: discovery.configDirs.length > 0,
      knownWorkspaceCount: discovery.workspaces.length,
    }))
    /* Rank by how much context we can offer: a runtime with known recent
       directories can launch a real task in one click, one without them
       still needs the human to pick a directory. */
    .sort((left, right) => {
      if (left.knownWorkspaceCount !== right.knownWorkspaceCount) {
        return right.knownWorkspaceCount - left.knownWorkspaceCount;
      }
      if (left.usedBefore !== right.usedBefore) return left.usedBefore ? -1 : 1;
      return left.displayName.localeCompare(right.displayName);
    });
}

export function spaceAgentSetupState(
  input: SpaceAgentSetupInput
): SpaceAgentSetupState {
  if (!input.channelsLoaded) return { kind: "hidden" };
  /* Every panel below tells the human this Space has no agent yet and asks
     them to produce one. None of them may run on a guess.

     A failed read gets its own screen. Showing nothing would be honest about
     agents and silent about the reason, and a human looking at an empty area
     concludes the Space is empty — the very reading this whole state machine
     exists to prevent. */
  if (input.spaceAgentsUnreachable) return { kind: "unreachable" };
  if (!input.agentsLoaded) return { kind: "hidden" };
  if (input.spaceAgentCount > 0) return { kind: "hidden" };
  if (!input.desktopAvailable || !input.discoveryAvailable) {
    return { kind: "no-local-machine" };
  }

  const candidates = spaceAgentSetupCandidates(input.discoveries);
  /* Keep showing the last discovery result while a refresh runs; only an
     empty first pass may render the spinner. */
  if (input.loadingDiscoveries && candidates.length === 0) {
    return { kind: "discovering" };
  }
  const notices = localScanNotices(input.discoveries);
  if (candidates.length === 0) return notices.length ? { kind: "checks-failed", notices } : { kind: "no-runtime" };
  if (input.daemonStatus?.state !== "running") {
    return { kind: "daemon-stopped", candidates, notices };
  }
  return { kind: "ready-to-bind", candidates, notices };
}

/* What a background-service failure means for the person (onboarding-copy.ts). */
export function daemonFailureSentence(failure: DesktopDaemonFailure, copy: OnboardingCopy = ONBOARDING_COPY.en): string {
  return copy.daemonFailure(failure.stage);
}

/** A background-service failure whose cause its own words name, so the card
 * can say how to fix it; anything else is `unknown` and is shown as written. */
export type DaemonProblem = "task_permission_denied" | "file_in_use" | "stopped_by_setup" | "unknown";

/** Windows' exit code for a process ended from outside (TerminateProcess with -1). */
const FORCE_STOPPED_EXIT_CODE = 4294967295;

export function daemonProblem(failure: DesktopDaemonFailure): DaemonProblem {
  const detail = failure.detail;
  if (/Register-ScheduledTask/iu.test(detail) && /Access is denied|PermissionDenied|0x80070005|拒绝访问/iu.test(detail)) {
    return "task_permission_denied";
  }
  if (/os error 3[23]\b|being used by another process|locked a portion of the file|另一个程序(?:正在使用|已锁定)/iu.test(detail)) {
    return "file_in_use";
  }
  if (failure.stage === "exit" && failure.exitCode === FORCE_STOPPED_EXIT_CODE && !/^error:/imu.test(detail)) return "stopped_by_setup";
  return "unknown";
}

/* The failure to show: only while the daemon is not running. */
export function shownDaemonFailure(status: DesktopDaemonStatus | null | undefined): DesktopDaemonFailure | null {
  return status && status.state !== "running" && status.failure ? status.failure : null;
}
