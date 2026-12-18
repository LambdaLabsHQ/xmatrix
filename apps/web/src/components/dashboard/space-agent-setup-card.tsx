"use client";

import { useEffect, useState } from "react";
import { agentPresetById } from "@xmatrix/protocol";
import { useDesktopDaemonFailureDelivered } from "@/lib/desktop-daemon-failure-report";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorSlip } from "@/components/ui/error-notice";
import { AlertTriangle, Check, CloudOff, Loader2, PlayCircle, RefreshCw, Terminal } from "lucide-react";
import { noticeClass } from "@/components/ui/status-tone";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { useOnboardingCopy, useOnboardingLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { ProblemCard } from "./problem-card";
import { SetupCardHeader, SetupCardShell } from "./space-setup-card-chrome";
import { Face } from "./face";
import { defaultInstallPlatform, type InstallPlatform } from "./connect-machine";
import { InstalledHarnessSwitchList } from "./installed-harness-switch-list";
import { AgentInstallPicker } from "./supported-agents";
import { BringAgentsIn, RemoteMachineHint } from "./bring-agents-in";
import type { useInstalledHarnesses } from "./use-installed-harnesses";
import {
  daemonFailureSentence,
  daemonProblem,
  shownDaemonFailure,
  type SpaceAgentSetupCandidate,
  type SpaceAgentSetupState,
} from "./space-agent-setup";
import type { DesktopDaemonFailure, DesktopDaemonStatus } from "@/lib/desktop/bridge";

/* The first screen of a Space that has no agent yet. It replaces the bare
   "No conversations yet" empty state: instead of asking the human to understand
   channels and directories first, it reports what is already on this machine
   and offers one action that ends in a working agent. */

/* What runs `xmatrix agent add` for this Space on another machine. The
   Space id is filled in: a placeholder would send the reader looking for an
   id the Web shows nowhere. */
export function agentAddCommand(spaceId: string | null | undefined): string {
  return `xmatrix agent add claude --space ${spaceId || "<space-id>"}`;
}

export function SpaceAgentSetupCard({
  state,
  localMachineId,
  canRestart,
  scanning,
  onReconnect,
  spaceId,
  token,
  userId,
  hostLabel,
  busy,
  error,
  onBindAgent,
  onStartDaemon,
  onRefresh,
  onRetryAgents,
  fleet,
  onBringAll,
  onManageMachines,
  daemonStatus,
  onReportDaemonFailure,
}: {
  state: SpaceAgentSetupState;
  localMachineId?: string;
  canRestart?: boolean;
  scanning?: boolean;
  onReconnect?: (action: "connect" | "restart") => Promise<boolean>;
  spaceId: string | null;
  token: string | undefined;
  userId: string | undefined;
  hostLabel: string;
  busy: string | null;
  error: string | null;
  onBindAgent: (candidate: SpaceAgentSetupCandidate) => void;
  onStartDaemon: () => void;
  onRefresh: () => void;
  onRetryAgents: () => void;
  fleet?: ReturnType<typeof useInstalledHarnesses>;
  onBringAll: () => void;
  onManageMachines: () => void;
  /** The App's background service, when this is the desktop App. */
  daemonStatus?: DesktopDaemonStatus | null;
  onReportDaemonFailure?: (failure: DesktopDaemonFailure) => void;
}) {
  const copy = useOnboardingCopy(spaceId, token, userId);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const findAgent = <input type="search" aria-label={copy.findAgent} placeholder={copy.findAgent} value={search}
    onChange={event => setSearch(event.target.value)}
    className="min-w-0 flex-1 rounded-lg border border-border bg-transparent px-3 py-2 text-sm" />;
  const matchesQuery = (...values: string[]) => values.some(value => value.toLowerCase().includes(query));
  if (fleet && ((fleet.ready && fleet.candidates.length > 0) || fleet.enablingAll)) {
    const candidates = fleet.candidates.filter(({ preset }) => matchesQuery(preset.displayName, preset.runtime, preset.id));
    return <SetupCardShell>
      <SetupCardHeader title={copy.installedTitle} body={copy.installedBody} />
      {(fleet.candidates.length > 4 || search) && <div className="mt-4 flex">{findAgent}</div>}
      {query && candidates.length === 0 && <p role="status" className="mt-4 text-sm">{copy.noReportedMatch}</p>}
      <InstalledHarnessSwitchList fleet={{ ...fleet, candidates }} />
      {!query && <button type="button" disabled={!fleet.ready || Boolean(fleet.pending) || fleet.enablingAll}
        onClick={onBringAll} className={actionClass({ variant: "primary", size: "md" }, "mt-4")}>
        {fleet.enablingAll ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Check className="size-4" />}
        {fleet.enablingAll ? copy.enabling : copy.bringThemIn}
      </button>}
      <button type="button" onClick={onManageMachines} className={actionClass({ variant: "secondary", size: "md" }, "mt-4 ml-2")}>{copy.manageMachines}</button>
    </SetupCardShell>;
  }
  if (state.kind === "hidden") return null;
  // A live process can still belong to the previous account. Local discovery
  // can stand in for a missing inventory only after this owner and Machine
  // appear together in the Hub's directory.
  const connected = fleet?.ready && localMachineId && fleet.daemons.data?.some(
    daemon => daemon.userId === userId && daemon.machineId === localMachineId);
  const matches = state.kind === "ready-to-bind" || state.kind === "daemon-stopped"
    ? state.candidates.filter(candidate => matchesQuery(candidate.displayName, candidate.runtime, candidate.presetId)) : [];
  const probe = agentPresetById(query)?.management?.version;
  const canEnable = state.kind === "ready-to-bind" && connected && !busy;
  const daemonFailure = state.kind === "unreachable" || state.kind === "no-local-machine"
    ? null : shownDaemonFailure(daemonStatus);

  return (
    <SetupCardShell>
        {daemonFailure && state.kind !== "daemon-stopped" && (
          <DaemonFailureNotice copy={copy} failure={daemonFailure} starting={daemonStatus?.state === "starting"} onRetry={onStartDaemon}
            onReport={onReportDaemonFailure ? () => onReportDaemonFailure(daemonFailure) : undefined} className="mb-6"
            spaceId={spaceId} token={token} userId={userId} />
        )}
        {state.kind === "unreachable" && <UnreachablePanel copy={copy} onRetry={onRetryAgents} />}
        {/* Web and phone: the same flow xMatrix sends in a welcome conversation. */}
        {state.kind === "no-local-machine" && <BringAgentsIn spaceId={spaceId} token={token} userId={userId} surface="space" />}
        {state.kind === "discovering" && (
          <SetupCardHeader
            icon={Loader2}
            iconClassName="animate-spin"
            title={copy.discoveringTitle}
            body={copy.discoveringBody}
          />
        )}
        {state.kind === "no-runtime" && (
          <NoRuntimePanel copy={copy} hostLabel={hostLabel} onRefresh={onRefresh} />
        )}
        {(state.kind === "daemon-stopped" || state.kind === "ready-to-bind") && (
          <>
            <SetupCardHeader
              title={copy.foundOn(describeCandidates(copy, state.candidates), hostLabel)}
              body={state.kind === "ready-to-bind" && !connected ? copy.waitingForMachine : copy.turnOnInstalled}
            />
            {state.kind === "ready-to-bind" && !connected && fleet && (
              <CheckMachineConnection key={userId} copy={copy} refetch={fleet.daemons.refetch}
                busy={Boolean(busy)} onReconnect={onReconnect} canRestart={canRestart && !fleet.daemons.isError} />
            )}
            {state.kind === "daemon-stopped" && daemonFailure && (
              <DaemonFailureNotice copy={copy} failure={daemonFailure} starting={daemonStatus?.state === "starting"} onRetry={onStartDaemon}
                onReport={onReportDaemonFailure ? () => onReportDaemonFailure(daemonFailure) : undefined} className="mt-4"
                spaceId={spaceId} token={token} userId={userId} />
            )}
            {state.kind === "daemon-stopped" && !daemonFailure && (
              <div className={noticeClass("attention", "mt-4 p-3")}>
                <p className="text-sm">
                  {copy.serviceStopped}
                </p>
                <button
                  type="button"
                  onClick={onStartDaemon}
                  className={actionClass({ variant: "primary", size: "md" }, "mt-3")}
                >
                  <PlayCircle className="size-4" />
                  {copy.startIt}
                </button>
              </div>
            )}
            {error && <ErrorSlip className="mt-4" message={error} />}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {findAgent}
              <button type="button" disabled={Boolean(busy) || scanning} onClick={onRefresh}
                className={actionClass({ variant: "secondary", size: "md" })}>
                <RefreshCw className="size-4" /> {scanning ? copy.discoveringTitle : copy.scanAgain}
              </button>
            </div>
            <div className="mt-4">
              {matches.length === 0 && !scanning && <p role="status" className="text-sm">
                {copy.noAgentMatch}
                {probe && <code className="mt-2 block">{[probe.command, ...probe.args].join(" ")}</code>}
              </p>}
              {matches.map((candidate) => (
                <CandidateRow
                  key={candidate.presetId}
                  candidate={candidate}
                  copy={copy}
                  disabled={!canEnable}
                  onBind={() => onBindAgent(candidate)}
                />
              ))}
            </div>
            {!query && <button type="button" disabled={!canEnable}
              onClick={onBringAll} className={actionClass({ variant: "primary", size: "md" }, "mt-4")}>
              <Check className="size-4" /> {copy.bringThemIn}
            </button>}
            <p className="mt-4 text-xs text-muted-foreground">
              {copy.detectedBy}
            </p>
          </>
        )}
        {error && state.kind !== "daemon-stopped" && state.kind !== "ready-to-bind" && (
          <ErrorSlip className="mt-4" message={error} />
        )}
    </SetupCardShell>
  );
}

/** A first connection may land just after the initial directory read. Recheck
 * briefly while this card is visible. Never replay an add or an access choice. */
function CheckMachineConnection({ copy, refetch, busy, onReconnect, canRestart }: {
  busy: boolean; canRestart?: boolean;
  onReconnect?: (action: "connect" | "restart") => Promise<boolean>;
  copy: OnboardingCopy; refetch: ReturnType<typeof useInstalledHarnesses>["daemons"]["refetch"];
}) {
  const [requested, setRequested] = useState(false);
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (busy) return;
    const checks = [500, 1500, 3500, 7500, 15000].map(delay =>
      window.setTimeout(() => void refetch({ cancelRefetch: false }), delay));
    if (requested) checks.push(window.setTimeout(() => setDelayed(true), 5000));
    return () => checks.forEach(timer => window.clearTimeout(timer));
  }, [refetch, busy, requested]);
  async function connect(action: "connect" | "restart") {
    if (!onReconnect) return void refetch({ cancelRefetch: false });
    // Older desktop bridges can only restart the entire service. A reconnect
    // never does this by itself, even if directory reads keep coming up empty.
    if (action === "restart" && !window.confirm(copy.restartWarning)) return;
    setDelayed(false);
    setRequested(false);
    setRequested(await onReconnect(action));
  }
  return (
    <div className="mt-4">
      {requested && <p role="status" className="mb-3 text-sm">{delayed ? copy.stillDisconnected : copy.checkingConnection}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void connect("connect")}
          className={actionClass({ variant: "secondary", size: "md" })}>
          <RefreshCw className="size-4" />
          {busy ? copy.tryingAgain : onReconnect ? copy.reconnectMachine : copy.checkAgain}
        </button>
        {requested && delayed && canRestart && <button type="button" disabled={busy} onClick={() => void connect("restart")}
          className={actionClass({ variant: "secondary", size: "md" })}>{copy.restartService}</button>}
      </div>
    </div>
  );
}

/* The background service did not start. A cause its own words name gets a
   problem card that says what happened and how to fix it; anything else says
   what it means for the person. Either way the CLI's last lines (already
   redacted on this machine, and also sent to xMatrix) are folded into
   Details, and Try again starts it once more. */
function DaemonFailureNotice({
  copy,
  failure,
  starting,
  onRetry,
  onReport,
  className,
  spaceId,
  token,
  userId,
}: {
  copy: OnboardingCopy;
  failure: DesktopDaemonFailure;
  starting: boolean;
  onRetry: () => void;
  onReport?: () => void;
  className?: string;
  spaceId: string | null;
  token: string | undefined;
  userId: string | undefined;
}) {
  const delivered = useDesktopDaemonFailureDelivered(failure);
  const problemCopy = PROBLEM_COPY[useOnboardingLocale(spaceId, token, userId)];
  const problem = daemonProblem(failure);
  const known = problem === "unknown" ? null : problemCopy.daemon[problem];
  return (
    <div className={className} role="alert">
      <ProblemCard icon={<AlertTriangle className="size-[18px]" />}
        title={known?.title ?? daemonFailureSentence(failure, copy)}
        explanation={known?.explanation}
        stepsLabel={problemCopy.stepsLabel} steps={known?.steps ?? []}
        actions={<>
          <button type="button" disabled={starting} onClick={onRetry} className={actionClass({ variant: "primary", size: "md" })}>
            {starting ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            {starting ? problemCopy.daemon.tryingAgain : problemCopy.daemon.tryAgain}
          </button>
          {onReport && !delivered && (
            <button type="button" onClick={onReport} className={actionClass({ variant: "secondary", size: "md" })}>
              {copy.sendFailureReport}
            </button>
          )}
        </>}
        detailsLabel={problemCopy.detailsLabel}
        details={(failure.detail || failure.exitCode !== undefined || delivered) ? <>
          {failure.detail && <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{failure.detail}</pre>}
          {failure.exitCode !== undefined && <p>{problemCopy.daemon.exitCode(failure.exitCode)}</p>}
          {delivered && <p>{copy.failureReported}</p>}
        </> : undefined} />
    </div>
  );
}

function CandidateRow({
  candidate,
  copy,
  disabled,
  onBind,
}: {
  candidate: SpaceAgentSetupCandidate;
  copy: OnboardingCopy;
  disabled: boolean;
  onBind: () => void;
}) {
  return (
    <div className="border-b border-border py-4 last:border-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Face
            of={{ kind: "agent", name: candidate.displayName, harness: candidate.presetId }}
            size="md"
            className="app-space-agent-vendor-avatar shrink-0"
          />
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-black">{candidate.displayName}</span>
              {candidate.usedBefore && (
                <span className="app-space-agent-used-label text-xs font-bold">
                  {copy.usedHere}
                </span>
              )}
            </div>
            {/* Directory names are not listed here. They come from this machine's
                runtime history, which spans every organisation this person works
                for, and this card is rendered inside one Space. The working
                folder is chosen explicitly in the next step. */}
            <p className="mt-2 text-sm text-foreground">
              {copy.chooseFolderLater}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onBind}
          className={actionClass({ variant: "primary", size: "md" })}
        >
          <Check className="size-4" />
          {copy.enable}
        </button>
      </div>
    </div>
  );
}

function NoRuntimePanel({
  copy,
  hostLabel,
  onRefresh,
}: {
  copy: OnboardingCopy;
  hostLabel: string;
  onRefresh: () => void;
}) {
  return (
    <>
      <SetupCardHeader
        icon={Terminal}
        title={copy.noRuntimeTitle(hostLabel)}
        body={copy.noRuntimeBody}
      />
      <AgentInstallPicker className="mt-4" copy={copy} platform={localInstallPlatform()} />
      <button
        type="button"
        onClick={onRefresh}
        className={actionClass({ variant: "secondary", size: "md" }, "mt-4")}
      >
        <RefreshCw className="size-4" />
        {copy.checkAgain}
      </button>
      <div className="mt-6 text-xs text-muted-foreground"><RemoteMachineHint copy={copy} /></div>
    </>
  );
}

/* The registration read failed. This screen deliberately says nothing about
   whether the Space has agents — that is exactly what is not known — and
   reports the one thing that is known instead. */
function UnreachablePanel({ copy, onRetry }: { copy: OnboardingCopy; onRetry: () => void }) {
  return (
    <>
      <SetupCardHeader
        icon={CloudOff}
        title={copy.unreachableTitle}
        body={copy.unreachableBody}
      />
      <button
        type="button"
        onClick={onRetry}
        className={actionClass({ variant: "secondary", size: "md" }, "mt-4")}
      >
        <RefreshCw className="size-4" />
        {copy.tryAgain}
      </button>
    </>
  );
}

function localInstallPlatform(): InstallPlatform {
  return typeof navigator === "undefined" ? "unix" : defaultInstallPlatform(navigator.userAgent);
}

function describeCandidates(copy: OnboardingCopy, candidates: SpaceAgentSetupCandidate[]): string {
  const [first] = candidates;
  if (!first) return copy.anAgent;
  if (candidates.length === 1) return first.displayName;
  return copy.andMore(first.displayName, candidates.length - 1);
}
