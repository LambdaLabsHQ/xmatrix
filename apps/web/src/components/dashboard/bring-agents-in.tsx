"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { OnboardingSurface } from "@xmatrix/protocol";
import { Check, Loader2 } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { quickStartRunbookUrl, quickStartSeedPrompt } from "@/lib/quick-start";
import { ONBOARDING_COPY, type OnboardingCopy } from "@/lib/onboarding-copy";
import { onboardingDevice, useOnboardingSteps } from "@/lib/onboarding-funnel";
import { useOnboardingCopy, useOnboardingLocale } from "@/lib/onboarding-locale";
import { useCopyToClipboard } from "@/lib/use-copy-to-clipboard";
import { cn } from "@/lib/utils";
import { CommandBlock } from "./command-block";
import { useNow } from "./agent-work-intent";
import { detectIntelMac, detectPlatform, downloads, macDownloads, type Platform } from "../landing/download-recommendation";
import {
  connectStep, defaultInstallPlatform, setupInstallCommand, setupIntentNeeded, terminalInstallPlatform,
  type ConnectStep, type InstallPlatform,
} from "./connect-machine";
import { signedOutRegistrations } from "./registration-health-derive";
import { SignedOutAgents } from "./signed-out-agents";
import { AgentInstallPicker, AgentsLine } from "./supported-agents";
import { DesktopSetupSteps, useDesktopSetupProgress } from "./desktop-setup-steps";
import { FoundAgentsList } from "./found-agents-list";
import { isCandidateSignedIn } from "./found-agents-access";
import { useInstalledHarnesses } from "./use-installed-harnesses";
import { welcomeRow } from "./welcome-row";
import { useSetupIntent } from "./use-setup-intent";

/* Bringing agents in, wherever xMatrix asks for it: in the welcome
   conversation, on an empty Space, in Agents. One left edge, two type sizes,
   and rows (number, title, status) where only the step in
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

export function BringAgentsIn({ spaceId, token, userId, surface, another = false, onAgentsEnabled }: {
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
  /** When set (e.g. under an unanswered message), immediately dispatches that message once an agent is enabled. */
  onAgentsEnabled?: (harness: string) => Promise<boolean>;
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
  const [replyOutcome, setReplyOutcome] = useState<"sent" | "fallback" | null>(null);
  useEffect(() => {
    const detected = detectPlatform();
    setOs(detected);
    setPlatformReady(true);
    if (detected === "macOS") void detectIntelMac().then(setIntelMac, () => undefined);
  }, []);
  const fleet = useInstalledHarnesses(spaceId, token, userId);
  const locale = useOnboardingLocale(spaceId, token, userId);
  const copy = useOnboardingCopy(spaceId, token, userId);
  const { listNames } = copy;
  const [platform, setPlatform] = useState<InstallPlatform>(() =>
    typeof navigator === "undefined" ? "unix" : defaultInstallPlatform(navigator.userAgent));
  const enabled = (fleet.catalog.data?.registrations ?? []).filter((registration) => registration.state === "enabled");
  const signedOut = signedOutRegistrations(enabled, userId, fleet.daemons.data);
  // In Welcome, once any enabled agent is ready the follow-up `agents-in`
  // message owns the signed-out list so it is never rendered twice.
  const showSignedOutHere = !another && (surface !== "welcome" || (enabled.length > 0 && signedOut.length === enabled.length));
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
  const inAppWaiting = Boolean(inApp && !another && !useTerminal && enabled.length === 0 && !found);
  const desktopSetup = useDesktopSetupProgress({
    active: inAppWaiting,
    token,
    userId,
    daemons: fleet.daemons.data,
    daemonsLoaded: fleet.daemons.isSuccess,
    refetchDaemons: () => fleet.daemons.refetch({ cancelRefetch: false }),
    copy,
    locale,
  });
  const desktopNoAgents = inAppWaiting ? desktopSetup.progress?.noAgentsMachineName ?? null : null;
  const stage: Stage = another
    ? connectStage(step)
    : enabled.length > 0 && !fleet.enablingAll
      ? 4
      : found || Boolean(desktopNoAgents)
        ? 3
        : connectStage(step);
  const state = (n: number): StepState => stage > n ? "done" : stage === n ? "active" : "pending";
  const spinner = <AnimatedIcon icon={Loader2} className="size-3.5 shrink-0 animate-spin" />;
  const enabledMachines = [...new Set(enabled.map(item => item.machineName))];
  const machines = listNames([...new Set([
    ...enabledMachines,
    ...fleet.candidates.map((item) => item.machineName),
    ...(desktopSetup.progress?.machineName ? [desktopSetup.progress.machineName] : []),
  ])]);
  const counted = useOnboardingSteps(token, surface);
  const count = useMemo<typeof counted>(() => another ? () => undefined : counted, [another, counted]);
  useEffect(() => { if (stage === 1 && command && !appFirst) count("command_shown"); }, [stage, command, count, appFirst]);
  useEffect(() => { if (step?.kind === "approval") count("terminal_seen"); }, [step?.kind, count]);

  const signedOutList = showSignedOutHere && <SignedOutAgents registrations={signedOut}
    token={token} userId={userId} copy={copy} compact={enabled.length > signedOut.length} />;
  const cardClass = "app-paper-card max-w-[34rem] text-[15px] leading-6";
  if (surface === "welcome" && stage === 4) return (
    <div className={cardClass} data-testid="connect-machine">
      <ol className="m-0 list-none p-0">
        <SetupRow n={1} state="done" title={copy.setupComputers(enabledMachines.length)} aside={listNames(enabledMachines)} />
        <SetupRow n={2} state="done" title={copy.setupAgents} aside={copy.enabledCount(enabled.length)} />
      </ol>
      {replyOutcome && (
        <p role="status" className="mt-2 text-[13px] leading-5 text-muted-foreground" data-testid="connect-agents-reply-outcome">
          {replyOutcome === "sent" ? copy.enabledAnswering : copy.enabledAnswerFallback}
        </p>
      )}

      {signedOutList}
    </div>
  );

  return (
    <div className={cardClass} data-testid={another ? "add-machine" : "connect-machine"}>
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
            {inApp
              ? desktopSetup.progress
                ? <DesktopSetupSteps
                    progress={desktopSetup.progress}
                    copy={copy}
                    locale={locale}
                    busy={desktopSetup.actionBusy}
                    error={desktopSetup.actionError}
                    onAction={(action) => void desktopSetup.runAction(action)}
                  />
                : <p role="status" className="flex items-center gap-1.5 text-[13px] leading-5 text-muted-foreground">
                    {spinner} {copy.settingUpHereDoes}</p>
              : <>
                <a href={app!.href} onClick={() => count("download_clicked")}
                  className={actionClass({ variant: "primary", size: "sm" })}>{app!.label}</a>
                <p className="mt-1.5 text-[13px] leading-5 text-muted-foreground">{copy.appDoes}</p>
              </>}
            <button type="button" onClick={() => setUseTerminal(true)}
              className="mt-2 text-[13px] leading-5 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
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
            <FoundAgentsList
              fleet={fleet}
              copy={copy}
              submitLabel={onAgentsEnabled
                ? (count, all) => (all ? copy.bringThemInAndReply : copy.bringSelectedInAndReply(count))
                : undefined}
              onAfterEnable={onAgentsEnabled
                ? async (enabledCandidates) => {
                  const preferred = enabledCandidates.find(isCandidateSignedIn) ?? enabledCandidates[0];
                  if (!preferred) return;
                  const sent = await onAgentsEnabled(preferred.preset.id).catch(() => false);
                  setReplyOutcome(sent ? "sent" : "fallback");
                }
                : undefined}
            />
          )}
          {stage === 3 && !found && step?.kind === "found" && (
            <p role="status">{copy.found(listNames(step.harnesses.map((harness) => harness.name)))}</p>
          )}
          {stage === 3 && !found && (step?.kind === "none-installed" || desktopNoAgents) && (
            <div role="status">
              <p>{copy.noAgentYet(step?.kind === "none-installed" ? step.machineName : desktopNoAgents!)}</p>
              <AgentInstallPicker className="mt-2" copy={copy}
                platform={terminalInstallPlatform(intent.status?.terminal?.platform) ?? platform} />
            </div>
          )}
        </SetupRow>}
      </ol>

      {replyOutcome && (
        <p role="status" className="mt-2 text-[13px] leading-5 text-muted-foreground" data-testid="connect-agents-reply-outcome">
          {replyOutcome === "sent" ? copy.enabledAnswering : copy.enabledAnswerFallback}
        </p>
      )}

      {signedOutList}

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

/* A step on the paper: the number (or a check once done), the title, and what
   is happening now on the right; space, not rules, between steps. Only the
   step in progress opens. */
function SetupRow({ n, state, title, aside, children }: {
  n: number; state: StepState; title: string; aside?: ReactNode; children?: ReactNode;
}) {
  const open = Boolean(children) && state === "active";
  return (
    <li className={cn(welcomeRow, "m-0 items-baseline px-0")}
      data-state={state}>
      <span aria-hidden="true" className="text-[13px] font-semibold tabular-nums text-muted-foreground">
        {state === "done" ? <Check className="inline size-4 align-[-2px] text-foreground" strokeWidth={3} /> : n}
      </span>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 [overflow-wrap:anywhere]">
        <p className={cn("min-w-0 font-semibold", state === "pending" && "text-muted-foreground")}>{title}</p>
        {aside && <span className="min-w-0 text-[13px] leading-5 text-muted-foreground">{aside}</span>}
      </div>
      {open && <div className="col-start-2 mt-2 min-w-0">{children}</div>}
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
