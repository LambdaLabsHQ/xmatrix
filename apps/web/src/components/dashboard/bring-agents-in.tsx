"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DesktopSessionHandoff, OnboardingSurface } from "@xmatrix/protocol";
import { Check, Loader2, RefreshCw } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { exchangeDesktopCliSession } from "@/lib/desktop/session-exchange";
import { userErrorMessage } from "@/lib/user-facing-error";
import { quickStartRunbookUrl, quickStartSeedPrompt } from "@/lib/quick-start";
import { ONBOARDING_COPY, type OnboardingCopy } from "@/lib/onboarding-copy";
import { onboardingDevice, useOnboardingSteps } from "@/lib/onboarding-funnel";
import { useOnboardingCopy } from "@/lib/onboarding-locale";
import { useCopyToClipboard } from "@/lib/use-copy-to-clipboard";
import { cn } from "@/lib/utils";
import { CommandBlock } from "./command-block";
import { useNow } from "./agent-work-intent";
import { detectIntelMac, detectPlatform, downloads, macDownloads, type Platform } from "../landing/download-recommendation";
import {
  connectStep, defaultInstallPlatform, setupInstallCommand, setupIntentNeeded, terminalInstallPlatform,
  type ConnectStep, type InstallPlatform,
} from "./connect-machine";
import { signedOutRegistrations } from "./harness-sign-in";
import { SignedOutAgents } from "./signed-out-agents";
import { AgentInstallPicker, AgentsLine } from "./supported-agents";
import { CandidateUpdateButton } from "./harness-update-button";
import { useInstalledHarnesses } from "./use-installed-harnesses";
import { useSetupIntent } from "./use-setup-intent";
import { resolveDesktopOnboardingPhase, syncDesktopOnboardingAccount } from "./desktop-machine-handoff";

/* Bringing agents in, wherever xMatrix asks for it: in the welcome
   conversation, on an empty Space, in Agents. One left edge, two type sizes,
   and three ruled rows (number, title, status) where only the step in
   progress opens. The command is run on the computer the agents use; the
   terminal it starts is approved here, which may be a phone in the person's
   hand. Every line is read from the facts, so a finished flow stays finished.
   On a phone there is no command to show: a command is no use there, and
   the computer signs in with the same email and shows its own. The phone
   then sees that computer's agents arrive. */

type StepState = "pending" | "active" | "done";
type Stage = 1 | 2 | 3 | 4;

function connectStage(step: ConnectStep | null): Stage {
  if (!step || step.kind === "waiting") return 1;
  return step.kind === "approval" || step.kind === "connecting" ? 2 : 3;
}

export function BringAgentsIn({ spaceId, token, userId, surface, another = false }: {
  spaceId: string | null; token: string | null | undefined; userId: string | undefined;
  /** Where it is shown, for counting who gets through (onboarding-funnel.ts). */
  surface: OnboardingSurface;
  /**
   * One more computer for a Space that already has agents: only this
   * computer's own connection is followed (what the Space already has says
   * nothing about it), the command is shown at once since it is run
   * elsewhere, and nobody is counted through onboarding a second time.
   */
  another?: boolean;
}) {
  // Read once, before a setup command would be prepared for this screen.
  const [phone] = useState(() => onboardingDevice() === "phone");
  // Inside the desktop App the App connects its own computer; on a Mac or PC
  // browser the App is the way in and the terminal is the alternative.
  const [inApp] = useState(() => !phone && onboardingDevice() === "desktop_app");
  const [os, setOs] = useState<Platform>("unknown");
  const [platformReady, setPlatformReady] = useState(false);
  const [intelMac, setIntelMac] = useState(false);
  const [useTerminal, setUseTerminal] = useState(false);
  useEffect(() => {
    const detected = detectPlatform();
    setOs(detected);
    setPlatformReady(true);
    if (detected === "macOS") void detectIntelMac().then(setIntelMac, () => undefined);
  }, []);
  const fleet = useInstalledHarnesses(spaceId, token, userId);
  const copy = useOnboardingCopy(spaceId, token, userId);
  const { listNames } = copy;
  const [platform, setPlatform] = useState<InstallPlatform>(() =>
    typeof navigator === "undefined" ? "unix" : defaultInstallPlatform(navigator.userAgent));
  const enabled = (fleet.catalog.data?.registrations ?? []).filter((registration) => registration.state === "enabled");
  const found = fleet.ready && fleet.candidates.length > 0;
  const app = os === "macOS"
    ? macDownloads(copy)[intelMac ? "x64" : "arm64"]
    : os === "Windows"
      ? downloads(copy).Windows
      : os === "Linux"
        ? downloads(copy).Linux
        : null;
  const appFirst = !another && !phone && !useTerminal && (inApp || Boolean(app));
  const needsIntent = setupIntentNeeded({
    another,
    phone,
    appFirst,
    platformReady,
    catalogSettled: !fleet.catalog.isPending,
    daemonsSettled: !fleet.daemons.isPending,
    hasEnabledAgents: enabled.length > 0,
    hasInstalledCandidates: found,
  });
  const intent = useSetupIntent(needsIntent ? spaceId : null, token ?? undefined, userId);
  const now = useNow(1_000, Boolean(intent.status && (another || (enabled.length === 0 && !found))));
  const command = intent.intentId ? setupInstallCommand(intent.intentId, platform) : null;
  const step = intent.status ? connectStep(intent.status, now - intent.shownAt) : null;
  const stage: Stage = another ? connectStage(step) : enabled.length > 0 ? 4 : found ? 3 : connectStage(step);
  const state = (n: number): StepState => stage > n ? "done" : stage === n ? "active" : "pending";
  const spinner = <AnimatedIcon icon={Loader2} className="size-3.5 shrink-0 animate-spin" />;
  const machines = listNames([...new Set([...enabled, ...fleet.candidates].map((item) => item.machineName))]);
  const counted = useOnboardingSteps(token, surface);
  const count = useMemo<typeof counted>(() => another ? () => undefined : counted, [another, counted]);
  const desktop = useDesktopOnboardingConnection({
    active: inApp && appFirst && stage === 1 && !another && !fleet.daemons.isPending,
    token,
    userId,
    copy,
    refetchDaemons: fleet.daemons.refetch,
  });
  useEffect(() => { if (stage === 1 && command && !appFirst) count("command_shown"); }, [stage, command, count, appFirst]);
  useEffect(() => { if (step?.kind === "approval") count("terminal_seen"); }, [step?.kind, count]);

  return (
    <div className="app-paper-card max-w-[34rem] text-[15px] leading-6" data-testid={another ? "add-machine" : "connect-machine"}>
      {another ? (!phone && <p>{copy.addMachineIntro}</p>) : <>
        <p>{copy.bringAgents}</p>
        <AgentsLine className="mt-2" copy={copy} />
      </>}

      <ol className="m-0 mt-3 list-none p-0">
        {phone && (
          <SetupRow n={1} state={state(1)} title={copy.signInOnComputer} aside={stage > 1 && machines ? machines : null}>
            {stage === 1 && <p role="status" className="flex items-center gap-1.5 text-[13px] leading-5 text-muted-foreground">
              {spinner} {copy.waitingForComputer}</p>}
          </SetupRow>
        )}
        {appFirst && <SetupRow n={1} state={state(1)} title={inApp ? copy.settingUpHere : copy.getApp}
          aside={stage > 1 && machines ? machines : null}>
          {stage === 1 && <>
            {inApp ? (
              <DesktopOnboardingStatus copy={copy} desktop={desktop} spinner={spinner} />
            ) : (
              <>
                <a href={app!.href} onClick={() => count("download_clicked")}
                  className={actionClass({ variant: "primary", size: "sm" })}>{app!.label}</a>
                <p className="mt-1.5 text-[13px] leading-5 text-muted-foreground">{copy.appDoes}</p>
              </>
            )}
            <button type="button" onClick={() => setUseTerminal(true)}
              className="mt-1.5 text-[13px] leading-5 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              {copy.useTerminal}</button>
          </>}
        </SetupRow>}
        {!phone && !appFirst && <SetupRow n={1} state={state(1)} title={another ? copy.addMachineRun : copy.runCommand}
          aside={stage === 1 ? (
            <button type="button" onClick={() => setPlatform(platform === "windows" ? "unix" : "windows")}
              className="underline-offset-2 hover:text-foreground hover:underline">
              {copy.otherPlatform(platform === "windows")}
            </button>
          ) : stage > 1 && machines ? machines : null}>
          {stage === 1 && <>
            <CommandBlock command={command} copy={copy} onCopy={() => count("command_copied")} />
            {!intent.expired && (
              <div role="status" className="mt-2 text-[13px] leading-5 text-muted-foreground">
                <p className="flex items-center gap-1.5">{spinner} {copy.waitingForComputer}</p>
                {step?.kind === "waiting" && step.hint === "check-terminal" && <p>{copy.checkTerminal}</p>}
                {step?.kind === "waiting" && step.hint === "try-desktop" && <p>{copy.tryDesktop}</p>}
              </div>
            )}
          </>}
        </SetupRow>}

        {!phone && !appFirst && <SetupRow n={2} state={state(2)} title={copy.approveHere}
          aside={step?.kind === "connecting" ? <span className="flex items-center gap-1.5">{spinner} {copy.signingIn}</span>
            : null}>
          {step?.kind === "approval" && (
            <div role="status">
              <p><strong>{step.hostname}</strong>{copy.wantsToConnect[0]}<strong
                className="font-mono">{step.userCode}</strong>{copy.wantsToConnect[1]}</p>
              <p className="text-[13px] leading-5 text-muted-foreground">{copy.sameCodeOnly}</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" disabled={intent.busy} onClick={() => { count("approved"); void intent.approve(step.userCode); }}
                  className={actionClass({ variant: "primary", size: "sm" })}>{copy.approve}</button>
                <button type="button" disabled={intent.busy} onClick={() => void intent.decline()}
                  className={actionClass({ variant: "quiet", size: "sm" })}>{copy.notMine}</button>
              </div>
            </div>
          )}
        </SetupRow>}

        {another && <SetupRow n={phone ? 2 : 3} state={state(3)} title={copy.addMachineJoins}>
          {stage === 3 && <p role="status">{copy.addMachineJoined}</p>}
        </SetupRow>}
        {!another && <SetupRow n={phone || appFirst ? 2 : 3} state={state(3)} title={copy.turnOnFound}
          aside={stage === 4 ? listNames(enabled.map((registration) => registration.displayName))
            : stage === 3 && step?.kind === "looking" ? <span className="flex items-center gap-1.5">{spinner} {copy.looking}</span> : null}>
          {stage === 3 && found && (
            <div role="status">
              <p>{copy.found(listNames(fleet.candidates.map((candidate) => candidate.preset.displayName)))}</p>
              <button type="button" disabled={!fleet.ready || Boolean(fleet.pending) || fleet.enablingAll}
                onClick={() => void fleet.enableAll()} className={actionClass({ variant: "primary", size: "sm" }, "mt-2")}>
                {fleet.enablingAll ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : null}
                {copy.bringThemIn}
              </button>
              {fleet.candidates.map((candidate) => candidate.tooOld && (
                <div key={candidate.id} className="mt-3 text-[13px] leading-5 text-muted-foreground">
                  <p>{copy.tooOld(candidate.tooOld)}{copy.gap}{copy.nothingUntilUpdated}</p>
                  {candidate.daemon.status === "online" && (
                    <div className="mt-1.5"><CandidateUpdateButton fleet={fleet} candidate={candidate} tooOld={candidate.tooOld} /></div>
                  )}
                </div>
              ))}
            </div>
          )}
          {stage === 3 && !found && step?.kind === "found" && (
            <p role="status">{copy.found(listNames(step.harnesses.map((harness) => harness.name)))}</p>
          )}
          {stage === 3 && !found && step?.kind === "none-installed" && (
            <div role="status">
              <p>{copy.noAgentYet(step.machineName)}</p>
              <AgentInstallPicker className="mt-2" copy={copy}
                platform={terminalInstallPlatform(intent.status?.terminal?.platform) ?? platform} />
            </div>
          )}
        </SetupRow>}
      </ol>

      {!another && <SignedOutAgents registrations={signedOutRegistrations(enabled, userId, fleet.daemons.data)}
        token={token} userId={userId} copy={copy} />}

      {(intent.error || intent.expired) && <p role="alert" className="mt-2 text-[13px] leading-5 text-destructive">
        {intent.error ?? copy.commandExpired}{" "}
        <button type="button" disabled={intent.busy || intent.retrying} onClick={intent.retry}
          className="font-semibold underline-offset-2 hover:underline">{copy.tryAgain}</button></p>}
      {stage < 4 && !appFirst && (
        <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
          {copy.noTerminal}{copy.gap}
          {phone
            ? <>{copy.phoneDownload[0]}<span className="font-semibold text-foreground">{copy.phoneDownload[1]}</span>{copy.phoneDownload[2]}</>
            : <><a href="/download" onClick={() => count("download_clicked")}
              className="font-semibold text-foreground underline-offset-2 hover:underline">{copy.download[0]}</a>{copy.download[1]}</>}
        </p>
      )}
      {stage < 4 && !phone && <div className="text-[13px] leading-5 text-muted-foreground"><RemoteMachineHint copy={copy} /></div>}
    </div>
  );
}

function useDesktopOnboardingConnection({
  active,
  token,
  userId,
  copy,
  refetchDaemons,
}: {
  active: boolean;
  token: string | null | undefined;
  userId: string | undefined;
  copy: OnboardingCopy;
  refetchDaemons: ReturnType<typeof useInstalledHarnesses>["daemons"]["refetch"];
}) {
  const [handoff, setHandoff] = useState<DesktopSessionHandoff | null>(null);
  const [busy, setBusy] = useState(false);
  const [delayed, setDelayed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const probedKeyRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  const runAction = useCallback(async (action: "probe" | "connect" | "restart") => {
    const bridge = getDesktopBridge();
    if (!bridge || !token || !userId || busyRef.current) return;
    if (action === "restart") {
      const count = handoff?.daemon === "owner-busy" ? (handoff.activeRuns ?? 0) : 0;
      const warning = handoff?.daemon === "owner-busy" ? copy.switchAndRestartWarning(count) : copy.restartWarning;
      if (typeof window !== "undefined" && !window.confirm(warning)) return;
    }
    busyRef.current = true;
    setBusy(true);
    setError(null);
    if (action !== "probe") setDelayed(false);
    try {
      const result = await syncDesktopOnboardingAccount({
        bridge,
        userId,
        exchangeSession: () => exchangeDesktopCliSession(token),
        action,
      });
      setHandoff(result.handoff);
      if (result.shouldRefetch) {
        setAttempt(n => n + 1);
        void refetchDaemons({ cancelRefetch: false });
      }
    } catch (err) {
      setError(userErrorMessage(err, "Couldn't refresh the local daemon session") ?? "Couldn't connect this computer.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [copy, handoff, refetchDaemons, token, userId]);

  useEffect(() => {
    if (!active || !token || !userId) return;
    const key = `${userId}:${token}`;
    if (probedKeyRef.current === key) return;
    probedKeyRef.current = key;
    void runAction("probe");
  }, [active, token, userId, runAction]);

  const phase = resolveDesktopOnboardingPhase({ handoff, delayed, error });
  const switching = phase.kind === "connecting" && phase.switching;

  useEffect(() => {
    if (!active || busy || phase.kind !== "connecting") return;
    const checks = [500, 1500, 3500, 7500, 15000].map(delay =>
      window.setTimeout(() => void refetchDaemons({ cancelRefetch: false }), delay));
    checks.push(window.setTimeout(() => setDelayed(true), switching ? 15000 : 8000));
    return () => checks.forEach(timer => window.clearTimeout(timer));
  }, [active, busy, attempt, phase.kind, switching, refetchDaemons]);

  const canRestart = Boolean(getDesktopBridge()?.saveCliSession);
  return { phase, busy, canRestart, runAction };
}

function DesktopOnboardingStatus({
  copy,
  desktop,
  spinner,
}: {
  copy: OnboardingCopy;
  desktop: ReturnType<typeof useDesktopOnboardingConnection>;
  spinner: ReactNode;
}) {
  const { phase, busy, canRestart, runAction } = desktop;
  if (phase.kind === "owner-busy") {
    return (
      <div role="status" className="space-y-2 text-[13px] leading-5 text-muted-foreground">
        <p>{copy.ownerBusy(phase.activeRuns)}</p>
        <div className="flex flex-wrap gap-2">
          {canRestart && (
            <button type="button" disabled={busy} onClick={() => void runAction("restart")}
              className={actionClass({ variant: "secondary", size: "sm" })}>
              {copy.switchAndRestart}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => void runAction("connect")}
            className={actionClass({ variant: "quiet", size: "sm" })}>
            <RefreshCw className="size-3.5" /> {busy ? copy.tryingAgain : copy.checkAgain}
          </button>
        </div>
      </div>
    );
  }
  if (phase.kind === "error") {
    return (
      <div role="alert" className="space-y-2 text-[13px] leading-5 text-destructive">
        <p>{phase.message}</p>
        <button type="button" disabled={busy} onClick={() => void runAction("connect")}
          className={actionClass({ variant: "secondary", size: "sm" })}>
          {copy.tryAgain}
        </button>
      </div>
    );
  }
  if (phase.delayed) {
    return (
      <div role="status" className="space-y-2 text-[13px] leading-5 text-muted-foreground">
        <p>{copy.stillDisconnected}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void runAction("connect")}
            className={actionClass({ variant: "secondary", size: "sm" })}>
            <RefreshCw className="size-3.5" /> {busy ? copy.tryingAgain : copy.reconnectMachine}
          </button>
          {canRestart && (
            <button type="button" disabled={busy} onClick={() => void runAction("restart")}
              className={actionClass({ variant: "quiet", size: "sm" })}>
              {copy.restartService}
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <p role="status" className="flex items-center gap-1.5 text-[13px] leading-5 text-muted-foreground">
      {spinner} {phase.switching ? copy.switchingAccount : copy.settingUpHereDoes}
    </p>
  );
}

/* A step on the paper: the number (or a check once done), the title, and what
   is happening now on the right; space, not rules, between steps. Only the
   step in progress opens. */
function SetupRow({ n, state, title, aside, children }: {
  n: number; state: StepState; title: string; aside?: ReactNode; children?: ReactNode;
}) {
  const open = Boolean(children) && state === "active";
  return (
    <li className="m-0 grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-0 py-2"
      data-state={state}>
      <span aria-hidden="true" className="text-[13px] font-semibold tabular-nums text-muted-foreground">
        {state === "done" ? <Check className="inline size-3.5 align-[-2px] text-foreground" strokeWidth={3} /> : n}
      </span>
      <p className={cn("font-semibold", state === "pending" && "text-muted-foreground")}>{title}</p>
      <span className="text-right text-[13px] leading-5 text-muted-foreground">{aside}</span>
      {open && <div className="col-start-2 col-end-4 mt-2">{children}</div>}
    </li>
  );
}

/* The remote path from the landing page: a machine with no GUI (a server, a
   build box) is set up by handing this prompt to an agent that already runs
   there, so it does not need the desktop app at all. */
export function RemoteMachineHint({ copy: words = ONBOARDING_COPY.en }: { copy?: OnboardingCopy }) {
  const { copied, copy } = useCopyToClipboard(quickStartSeedPrompt);
  const [ask, action, middle, steps, end] = words.server(copied);
  return (
    <p>
      {ask}
      <button type="button" onClick={() => void copy()}
        className="font-semibold text-foreground underline-offset-2 hover:underline">
        {action}
      </button>
      {middle}
      <a href={quickStartRunbookUrl} target="_blank" rel="noreferrer"
        className="font-semibold text-foreground underline-offset-2 hover:underline">{steps}</a>{end}
    </p>
  );
}
