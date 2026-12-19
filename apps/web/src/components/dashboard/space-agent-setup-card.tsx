"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { agentPresetForLauncher, type AgentAccessMode, type DesktopSessionHandoff } from "@xmatrix/protocol";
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
import { ScanResults, VersionCheckHint } from "./agent-scan-results";
import { SetupCardHeader, SetupCardShell } from "./space-setup-card-chrome";
import { Face } from "./face";
import { defaultInstallPlatform, type InstallPlatform } from "./connect-machine";
import { InstalledHarnessSwitchList } from "./installed-harness-switch-list";
import { resolveInlineAccessMap, useCandidateAccessStates } from "./agent-access";
import { isCandidateSignedOut } from "./found-agents-access";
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
  platform,
  localMachineId,
  sessionHandoff,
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
  platform?: string;
  localMachineId?: string;
  sessionHandoff?: DesktopSessionHandoff;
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
  // A live process can still belong to the previous account. Local discovery
  // can stand in for a missing inventory only after this owner and Machine
  // appear together in the Hub's directory.
  const connected = Boolean(fleet?.ready && localMachineId && fleet.daemons.data?.some(
    daemon => daemon.userId === userId && daemon.machineId === localMachineId));
  // The bridge's intermediate "starting" notification also maps to daemon-stopped.
  const waiting = !connected && (state.kind === "ready-to-bind" || (state.kind === "daemon-stopped" && Boolean(busy)));
  const connection = useMachineConnection(connected, waiting, Boolean(busy), copy, fleet?.daemons.refetch, onReconnect, sessionHandoff);
  const [search, setSearch] = useState("");
  const [chosenModes, setChosenModes] = useState<ReadonlyMap<string, AgentAccessMode>>(() => new Map());
  const [resolvingAll, setResolvingAll] = useState(false);
  const fleetCandidates = useMemo(() => fleet?.candidates ?? [], [fleet?.candidates]);
  const accessById = useCandidateAccessStates(fleet?.token ?? token, fleetCandidates);
  const query = search.trim().toLowerCase();
  const findAgent = <input type="search" aria-label={copy.findAgent} placeholder={copy.findAgent} value={search}
    onChange={event => setSearch(event.target.value)}
    className="min-w-0 flex-1 rounded-lg border border-border bg-transparent px-3 py-2 text-sm" />;
  const searchPreset = agentPresetForLauncher(query);
  const matchesQuery = (name: string, runtime: string, id: string) => searchPreset?.id === id ||
    [name, runtime, id].some(value => value.toLowerCase().includes(query));
  const scanButton = (
    <button type="button" disabled={Boolean(busy) || scanning} onClick={() => {
      onRefresh();
      // A connected Machine can now report a command the local scan missed.
      if (connected) void fleet?.daemons.refetch({ cancelRefetch: false });
    }}
      className={actionClass({ variant: "secondary", size: "md" })}>
      <RefreshCw className="size-4" /> {scanning ? copy.discoveringTitle : copy.scanAgain}
    </button>
  );
  const notices = "notices" in state ? state.notices.filter(item =>
    matchesQuery(item.displayName, item.runtime, item.presetId)) : [];
  if (fleet && ((fleet.ready && fleet.candidates.length > 0) || fleet.enablingAll)) {
    const candidates = fleet.candidates.filter(({ preset }) => matchesQuery(preset.displayName, preset.runtime, preset.id));
    const reportedHere = (presetId: string) => candidates.some(c => c.key.machineId === localMachineId && c.preset.id === presetId);
    const missing = connected ? notices.filter(n => !n.runtimeAvailable && !reportedHere(n.presetId)) : [];
    const askCapableUnconfirmed = fleet.candidates.filter((candidate) => {
      const access = accessById.get(candidate.id);
      return Boolean(access && !access.confirmedMode && access.modes.includes("ask"));
    });
    const setModeFor = (id: string, mode: AgentAccessMode) => {
      setChosenModes((current) => {
        const next = new Map(current);
        next.set(id, mode);
        return next;
      });
    };
    const setModeForAll = (mode: AgentAccessMode) => {
      setChosenModes((current) => {
        const next = new Map(current);
        for (const candidate of askCapableUnconfirmed) next.set(candidate.id, mode);
        return next;
      });
    };
    const readyCandidates = fleet.candidates.filter((candidate) => !isCandidateSignedOut(candidate));
    const bulkTargets = readyCandidates.length > 0 ? readyCandidates : fleet.candidates;
    const bringAllInline = async () => {
      if (resolvingAll || !fleet.ready || Boolean(fleet.pending) || fleet.enablingAll) return;
      if (!fleet.token) {
        onBringAll();
        return;
      }
      setResolvingAll(true);
      try {
        const confirmed = await resolveInlineAccessMap(fleet.token, bulkTargets, accessById, chosenModes);
        await fleet.enableCandidates(bulkTargets, confirmed);
      } finally {
        setResolvingAll(false);
      }
    };
    return <SetupCardShell>
      <SetupCardHeader title={copy.installedTitle} body={copy.installedBody} />
      {(fleet.candidates.length > 4 || search || missing.length > 0) && <div className="mt-4 flex flex-wrap items-center gap-2">
        {findAgent}{missing.length > 0 && scanButton}
      </div>}
      {askCapableUnconfirmed.length >= 2 && !query && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 text-xs text-muted-foreground">
          <span>{copy.accessAll}</span>
          <button type="button" disabled={Boolean(fleet.pending) || fleet.enablingAll || resolvingAll}
            onClick={() => setModeForAll("full")}
            className="font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50">
            {copy.accessFull}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" disabled={Boolean(fleet.pending) || fleet.enablingAll || resolvingAll}
            onClick={() => setModeForAll("ask")}
            className="font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50">
            {copy.accessAsk}
          </button>
        </div>
      )}
      {query && candidates.length === 0 && !missing.length && <p role="status" className="mt-4 text-sm">{copy.noReportedMatch}</p>}
      {error && !fleet.error && <ErrorSlip className="mt-4" message={error} />}
      {!scanning && <ScanResults copy={copy} mac={platform === "darwin"} notices={missing} />}
      {connected && !scanning && <ScanResults copy={copy} mac={platform === "darwin"}
        notices={notices.filter(n => n.multiple && reportedHere(n.presetId))} inventory />}
      <InstalledHarnessSwitchList
        fleet={{ ...fleet, candidates }}
        accessById={accessById}
        chosenModes={chosenModes}
        onChooseMode={setModeFor}
        copy={copy}
      />
      {!query && <button type="button" disabled={!fleet.ready || Boolean(fleet.pending) || fleet.enablingAll || resolvingAll}
        onClick={() => void bringAllInline()} className={actionClass({ variant: "primary", size: "md" }, "mt-4")}>
        {(fleet.enablingAll || resolvingAll) ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Check className="size-4" />}
        {(fleet.enablingAll || resolvingAll) ? copy.enabling : copy.bringThemIn}
      </button>}
      <button type="button" onClick={onManageMachines} className={actionClass({ variant: "secondary", size: "md" }, "mt-4 ml-2")}>{copy.manageMachines}</button>
    </SetupCardShell>;
  }
  if (state.kind === "hidden") return null;
  const matches = state.kind === "ready-to-bind" || state.kind === "daemon-stopped"
    ? state.candidates.filter(candidate => matchesQuery(candidate.displayName, candidate.runtime, candidate.presetId)) : [];
  const scanResults = !scanning && "notices" in state && (
    <ScanResults notices={state.kind === "checks-failed" ? state.notices : notices} copy={copy} mac={platform === "darwin"} />
  );
  const connectFirst = waiting && Boolean(onReconnect);
  const canEnable = state.kind === "ready-to-bind" && connected && !busy;
  const daemonFailure = state.kind === "unreachable" || state.kind === "no-local-machine"
    ? null : shownDaemonFailure(daemonStatus);
  const failureNotice = daemonFailure && (
    <DaemonFailureNotice copy={copy} failure={daemonFailure} starting={daemonStatus?.state === "starting"} onRetry={onStartDaemon}
      onReport={onReportDaemonFailure ? () => onReportDaemonFailure(daemonFailure) : undefined}
      className={state.kind === "daemon-stopped" ? "mt-4" : "mb-6"} spaceId={spaceId} token={token} userId={userId} />
  );

  return (
    <SetupCardShell>
        {state.kind !== "daemon-stopped" && failureNotice}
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
        {state.kind === "checks-failed" && <>
          <SetupCardHeader title={copy.checkFailedTitle} body={copy.checkFailedBody} />
          {scanResults}
          <div className="mt-4">{scanButton}</div>
        </>}
        {state.kind === "no-runtime" && <NoRuntimePanel copy={copy} hostLabel={hostLabel} onRefresh={onRefresh} />}
        {(state.kind === "daemon-stopped" || state.kind === "ready-to-bind") && (
          <>
            <div ref={connection.header} aria-live="polite">
              <SetupCardHeader title={copy.foundOn(describeCandidates(copy, state.candidates), hostLabel)}
                body={waiting ? connection.message : copy.turnOnInstalled} />
              {waiting && fleet && (
                connection.ownerBusy ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {canRestart && !fleet.daemons.isError && onReconnect && (
                      <button type="button" disabled={Boolean(busy)} onClick={() => void connection.connect("restart")}
                        className={actionClass({ variant: "secondary", size: "md" })}>{copy.switchAndRestart}</button>
                    )}
                    <button type="button" disabled={Boolean(busy)} onClick={() => void connection.connect("connect")}
                      className={actionClass({ variant: "quiet", size: "md" })}>
                      <RefreshCw className="size-4" />
                      {busy ? copy.tryingAgain : copy.checkAgain}
                    </button>
                  </div>
                ) : connection.switching ? null : (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={Boolean(busy)} onClick={() => void connection.connect("connect")}
                    className={actionClass({ variant: "secondary", size: "md" })}>
                    <RefreshCw className="size-4" />
                    {busy ? copy.tryingAgain : onReconnect ? copy.reconnectMachine : copy.checkAgain}
                  </button>
                  {connection.showRestart && canRestart && !fleet.daemons.isError && (
                    <button type="button" disabled={Boolean(busy)} onClick={() => void connection.connect("restart")}
                      className={actionClass({ variant: "secondary", size: "md" })}>{copy.restartService}</button>
                  )}
                  {connection.delayed && <button type="button" onClick={onManageMachines}
                    className={actionClass({ variant: "secondary", size: "md" })}>{copy.manageMachines}</button>}
                </div>
                )
              )}
            </div>
            {state.kind === "daemon-stopped" && failureNotice}
            {state.kind === "daemon-stopped" && !daemonFailure && !busy && (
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
              {scanButton}
            </div>
            <div className="mt-4">
              {scanResults}
              {matches.length === 0 && !scanning && !notices.length && <p role="status" className="text-sm">
                {copy.noAgentMatch}
                {searchPreset && <VersionCheckHint presetId={searchPreset.id} copy={copy} />}
              </p>}
              {matches.map((candidate) => (
                <CandidateRow
                  key={candidate.presetId}
                  candidate={candidate}
                  copy={copy}
                  connectFirst={connectFirst}
                  disabled={connectFirst ? Boolean(busy) : !canEnable}
                  onBind={() => connectFirst ? void connection.connect("connect") : onBindAgent(candidate)}
                />
              ))}
            </div>
            {!query && connected && <button type="button" disabled={!canEnable}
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

/** Stay mounted across the desktop's starting → running notifications. A
 * temporary absence of the buttons must not discard the pending handoff. */
function useMachineConnection(connected: boolean, waiting: boolean, busy: boolean, copy: OnboardingCopy,
  refetch?: ReturnType<typeof useInstalledHarnesses>["daemons"]["refetch"],
  onReconnect?: (action: "connect" | "restart") => Promise<boolean>,
  sessionHandoff?: DesktopSessionHandoff) {
  const header = useRef<HTMLDivElement>(null);
  const [requested, setRequested] = useState<"connect" | "restart" | null>(null);
  const [delayed, setDelayed] = useState(false);
  const ownerBusy = !connected && sessionHandoff?.daemon === "owner-busy";
  const activeRuns = ownerBusy ? (sessionHandoff.activeRuns ?? 0) : 0;
  const switching = !connected && !delayed && sessionHandoff?.daemon === "restarting";
  // A later disconnect must start fresh, even if the directory updated
  // before the bridge returned from this attempt.
  if (connected && (requested || delayed)) {
    setRequested(null);
    setDelayed(false);
  }
  useEffect(() => {
    if (busy || !waiting || !refetch || ownerBusy) return;
    const checks = [500, 1500, 3500, 7500, 15000].map(delay =>
      window.setTimeout(() => void refetch({ cancelRefetch: false }), delay));
    checks.push(window.setTimeout(() => setDelayed(true), sessionHandoff?.daemon === "restarting" ? 15000 : 5000));
    return () => checks.forEach(timer => window.clearTimeout(timer));
  }, [refetch, busy, requested, waiting, ownerBusy, sessionHandoff?.daemon]);

  async function connect(action: "connect" | "restart") {
    if (busy || !waiting) return;
    if (!onReconnect) return void refetch?.({ cancelRefetch: false });
    // Old bridges restart the entire service. Never do that from a row.
    if (action === "restart") {
      const warning = ownerBusy ? copy.switchAndRestartWarning(activeRuns) : copy.restartWarning;
      if (!window.confirm(warning)) return;
    }
    header.current?.scrollIntoView({ block: "nearest" });
    setDelayed(false);
    setRequested(null);
    const saved = await onReconnect(action);
    if (saved) setRequested(action);
    else setDelayed(true);
  }
  const message = busy ? copy.tryingAgain
    : ownerBusy ? copy.ownerBusy(activeRuns)
    : switching ? copy.switchingAccount
    : !delayed ? (requested ? copy.checkingConnection : copy.waitingForMachine)
    : requested === "connect" ? copy.stillDisconnected
    : requested || !onReconnect ? copy.machineNotConnected : copy.connectionNeeded;
  return { header, message, connect, delayed, ownerBusy, switching, showRestart: !ownerBusy && delayed && requested === "connect" };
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
  connectFirst,
  disabled,
  onBind,
}: {
  candidate: SpaceAgentSetupCandidate;
  copy: OnboardingCopy;
  connectFirst: boolean;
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
          {connectFirst ? <RefreshCw className="size-4" /> : <Check className="size-4" />}
          {connectFirst ? copy.connectComputer : copy.enable}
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
