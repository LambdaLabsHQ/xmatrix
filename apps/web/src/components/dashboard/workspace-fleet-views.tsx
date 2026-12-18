"use client";

import { CliBehind } from "./cli-update-check";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { agentLaunchExecutable } from "@xmatrix/protocol";
import { openRepositoryToStar } from "./star-prompt";
import { connectorIcon } from "./connector-icon";
import { NotionMigrationPanel } from "./notion-migration-panel";
import { registrationStatus } from "./my-agents-registrations";
import {
  EmptyToolState,
  ErrorPanel,
  MachineVersionValue,
  removeMachine,
  renameMachine,
  setMachineAutoAssign,
} from "./workspace-admin-views";

import { ScanResults, VersionCheckHint } from "./agent-scan-results";
import { localScanNotices } from "./space-agent-setup";
import { ONBOARDING_COPY } from "@/lib/onboarding-copy";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { takeGitHubConnectOutcome } from "@/lib/github-connect-return";
import { currentWebRelease } from "@/lib/web-release-meta";
import type { HumanProfile } from "@xmatrix/protocol";

import {
  EVENT_ICONS,
} from "./workspace-shell-constants";

import {
  LocalManagedAgent,
  MachineSummary,
} from "./workspace-shell-helpers";

import {
} from "./workspace-shell-helpers-extra";

import {
  AppView,
  replaceBrowserPath,
} from "./workspace-shell-navigation";

import {
  eventLabel,
  formatTime,
  relativeTime,
} from "./workspace-shell-recovered";

import { MachineLoadPanel } from "./machine-load-details";
import { MachineHarnessPanel, type MachineAgentGlance } from "./machine-harness-panel";
import { MachineWorktreesPanel } from "./machine-worktrees-panel";
import {
  machineUnresponsive, machinesWithHostsFirst,
} from "./machine-list-row";
import { machineOs } from "./machine-os";
import {
  ToolDetail, ToolDetailEmpty, ToolDetailSection, ToolFact, ToolFacts, ToolList, ToolListGroup, ToolListRow, ToolSettingRow, ToolSplit,
  ToolStateDot,
} from "./tool-split";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  AlertTriangle,
  Check,
  ChevronDown,
  Circle,
  Download,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  MessageSquareText,
  Pencil,
  PlugZap,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  Shield,
  Star,
  Terminal,
  Trash2,
  PowerOff,
  Users,
  Wrench,
} from "lucide-react";


import { Input } from "@/components/ui/input";

import { Face } from "@/components/dashboard/face";
import { ListSectionHeading } from "./list-section-heading";

import {
  workspaceKey,
} from "@/components/dashboard/agent-workspaces";


import type { WorkspaceShellModel } from "./use-workspace-shell-actions";
import {
  type DesktopWorkspaceCandidate,
} from "@/lib/desktop/bridge";

import { groupConnectorsForList, orderConnectorsForList, type AppConnectorManifest } from "@/lib/app-connectors";
import { useViewSelection } from "./url-query-state";
import { ConnectorDetailPage } from "./connector-detail";
import { connectorGeneratesCredentials } from "./connector-credentials";

import { useAuth } from "@/lib/auth-context";
import { xmatrixApiRequest, unexpectedResponse } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

import { cn } from "@/lib/utils";

import { statusChipClass } from "@/components/ui/status-tone";

import { APP_VIEW_SELECTION_FIELDS, WEB_PROXY_ROUTES } from "@xmatrix/protocol";

import type {
  ObservabilityEvent,
  SerializedAppConnectorConnection,
  SerializedAppConnectorExecution,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";

// Semantic module extracted from workspace-app-shell (AST-safe)

// Mobile overflow hub: groups workspace administration and personal settings
// without presenting the mixed collection as a personal-profile destination.
export function MoreView({
  profile,
  platformAdmin,
  onChangeView,
  onReportIssue,
}: {
  profile: HumanProfile;
  /** Hub-reported operator capability; the admin route re-checks it. */
  platformAdmin?: boolean;
  onChangeView: (view: AppView) => void;
  /** Opens the GitHub issue form for a report. */
  onReportIssue?: () => void;
}) {
  const groups: Array<{
    label: string;
    items: Array<{
      key: string;
      label: string;
      description: string;
      icon?: React.ComponentType<{ className?: string }>;
      leading?: React.ReactNode;
      onSelect: () => void;
    }>;
  }> = [];

  const viewItem = (
    view: AppView,
    label: string,
    description: string,
    icon: React.ComponentType<{ className?: string }>,
  ) => ({ key: view, label, description, icon, onSelect: () => onChangeView(view) });

  groups.push(
    {
      label: "Account",
      items: [
        {
          key: "profile",
          label: profile.displayName,
          description: profile.handle ? `@${profile.handle}` : "Set up your @handle",
          // An icon's width, so your name starts where the other rows' names do.
          leading: (
            <Face of={{ kind: "user", id: profile.userId, name: profile.displayName }} size="xs" showKindBadge={false}
              className="-mx-0.5" />
          ),
          onSelect: () => onChangeView("profile"),
        },
        viewItem("settings", "Settings", "Appearance, secrets, and sign out", Settings),
      ],
    },
    {
      label: "Workspace",
      items: [
        viewItem("activity", "Activity", "Recent events across this workspace", Radio),
        viewItem("team", "Team", "Workspaces, invitations, and roles", Users),
        viewItem("apps", "Apps", "Connected tools and scoped permissions", PlugZap),
        viewItem("import", "Import", "Bring in pages from Notion, Obsidian, Slack, T3, and more", Download),
      ],
    },
  );

  /* The desktop rail's Help menu carries these; on a phone they live here. */
  groups.push({
    label: "Support",
    items: [
      ...(onReportIssue ? [{
        key: "report-issue",
        label: "Report an issue",
        description: "Hand off to xMatrix support, or open a GitHub issue",
        icon: MessageSquareText,
        onSelect: onReportIssue,
      }] : []),
      {
        key: "star",
        label: "Star on GitHub",
        description: "Help other developers find xMatrix",
        icon: Star,
        onSelect: openRepositoryToStar,
      },
    ],
  });

  if (platformAdmin) {
    groups.push({
      label: "Platform",
      items: [
        viewItem("admin", "Platform admin", "Platform usage, users, Spaces, and the audit trail", Shield),
      ],
    });
  }

  /* Settings' list on its paper: section headings over plain list rows, no
     cards, boards or glass. You are the first row, as Slack's "You" is. */
  return (
    <div className="app-tool-detail-scroll min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl">
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <ListSectionHeading label={group.label} />
            <ul>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <ToolListRow key={item.key} selected={false} onSelect={item.onSelect}
                    leading={item.leading ?? (Icon ? <Icon className="size-4 text-muted-foreground" /> : undefined)}
                    title={item.label} subtitle={item.description} />
                );
              })}
            </ul>
          </section>
        ))}
        <WebReleaseLine />
      </div>
    </div>
  );
}

/* Which Web a phone runs, at the foot of More. An app loads its Web on each
   launch, so a store build's own version does not say whether a fix is in. */
function WebReleaseLine() {
  const version = currentWebRelease().replace(/^xmatrix-v/u, "");
  if (!version) return null;
  return (
    <p className="px-4 py-6 text-center text-xs text-muted-foreground" data-testid="web-release-version">
      <a href={`/releases/${encodeURIComponent(version)}`} className="underline-offset-2 hover:underline">
        Web {version}
      </a>
    </p>
  );
}

/* Discovery returns a path-sorted list that often includes `/` and home. Keep a
   short preview by default; the rest is one click away. */
const DISCOVERED_AGENT_WORKSPACE_COLLAPSED_LIMIT = 3;

/** One line of a This machine section: a leading mark, a name over a quiet line, and what to do with it. */
function LocalLine({ leading, title, detail, trailing, indented, quiet }: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  trailing?: React.ReactNode;
  indented?: boolean;
  /** Trailing controls belong to the line: shown on hover, and always where there is no hover. */
  quiet?: boolean;
}) {
  return (
    <li className={cn("group/line flex min-w-0 items-center gap-3", indented ? "py-1 pl-9" : "py-2.5")}>
      {leading && <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">{leading}</span>}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2 text-sm">{title}</div>
        {detail && <div className="mt-0.5 truncate text-xs text-muted-foreground">{detail}</div>}
      </div>
      {trailing && (
        <div className={cn("flex shrink-0 items-center gap-1", quiet
          && "opacity-100 md:opacity-0 md:group-hover/line:opacity-100 md:focus-within:opacity-100")}>
          {trailing}
        </div>
      )}
    </li>
  );
}

function DiscoveredAgentWorkspaceList({
  presetId,
  workspaces,
  importedWorkspacePaths,
  busy,
  onImportWorkspace,
}: {
  presetId: string;
  workspaces: DesktopWorkspaceCandidate[];
  importedWorkspacePaths: Set<string>;
  busy: string | null;
  onImportWorkspace: (candidate: DesktopWorkspaceCandidate) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (workspaces.length === 0) return null;

  const canExpand = workspaces.length > DISCOVERED_AGENT_WORKSPACE_COLLAPSED_LIMIT;
  const visibleWorkspaces =
    canExpand && !expanded
      ? workspaces.slice(0, DISCOVERED_AGENT_WORKSPACE_COLLAPSED_LIMIT)
      : workspaces;
  const hiddenCount = workspaces.length - visibleWorkspaces.length;

  return (
    <>
      {visibleWorkspaces.map((candidate) => {
        const workspaceImported = importedWorkspacePaths.has(candidate.canonicalCwd);
        const importing = busy === `workspace:import:${candidate.canonicalCwd}`;
        return (
          <LocalLine
            key={`${presetId}:${candidate.canonicalCwd}`}
            indented
            leading={<Folder className="size-4" />}
            title={(
              <>
                {candidate.displayName !== candidate.canonicalCwd && (
                  <span className="shrink-0 font-medium">{candidate.displayName}</span>
                )}
                <span className="min-w-0 truncate font-mono text-xs text-muted-foreground" title={candidate.canonicalCwd}>
                  {candidate.canonicalCwd}
                </span>
              </>
            )}
            trailing={workspaceImported ? (
              <span className="flex items-center gap-1 px-2 text-xs text-muted-foreground"><Check className="size-3.5" /> Added</span>
            ) : (
              <Button size="xs" variant="ghost" disabled={importing} onClick={() => onImportWorkspace(candidate)}>
                {importing ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Plus />} Add
              </Button>
            )}
          />
        );
      })}
      {canExpand && (
        <li className="py-1.5 pl-9">
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={expanded}
            className="inline-flex h-6 items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
            {expanded ? "Show less" : `Show ${hiddenCount} more`}
          </button>
        </li>
      )}
    </>
  );
}

/** This machine, read on the paper like any other Machine: sections of lines, no cards. */
export function LocalMacView({
  model,
  workspaces,
  agents,
  worktrees,
  hubRecord,
}: {
  model: WorkspaceShellModel;
  workspaces: SerializedWorkspace[];
  agents: LocalManagedAgent[];
  /** The Machine's git worktrees; renders its own section. */
  worktrees?: React.ReactNode;
  /** The Hub's record of this machine: its agents, more daemon facts, its load and its settings. */
  hubRecord?: MachineHubRecord | null;
}) {
  const {
    desktopContext,
    desktopDaemonStatus,
    desktopSetupStatus,
    agentPresetDiscoveries: discoveries,
    loadingAgentPresetDiscoveries: loadingDiscoveries,
    localActionBusy: busy,
    localActionError: error,
    runtimeCheck,
    localSetupReady: setupReady,
    localMachineName: machineName,
  } = model;
  const copy = ONBOARDING_COPY[useReaderLocale()];
  const mac = desktopContext?.platform === "darwin";
  const checks = localScanNotices(discoveries);
  const selected = runtimeCheck && "presetId" in runtimeCheck
    ? discoveries.find(d => d.presetId === runtimeCheck.presetId) : undefined;
  const checkedVersion = selected?.runtimeProbes?.find(p => p.status === "ok")?.version;
  const desktopAvailable = Boolean(model.desktopBridge);
  const onNameMachine = (name: string) => void model.nameLocalMachine(name);
  const onStartDaemon = () => void model.startDesktopDaemon();
  const onRestartDaemon = () => void model.restartDesktopDaemon();
  const onOpenCliInstall = () => void model.installDesktopCli();
  const onRefreshDiscoveries = () => void model.refreshAgentPresetDiscoveries();
  const onAddWorkspace = () => void model.addLocalWorkspace();
  const onImportAgent = (discovery: (typeof discoveries)[number]) => void model.importDiscoveredAgent(discovery);
  const onImportWorkspace = (candidate: DesktopWorkspaceCandidate) => void model.importDiscoveredWorkspace(candidate);
  const onRemoveWorkspace = (workspace: SerializedWorkspace) => void model.removeLocalWorkspace(workspace);
  const onRevealWorkspace = (workspace: SerializedWorkspace) => void model.revealLocalWorkspace(workspace);
  const onCreateAgent = model.openAgentCreate;
  const onEditAgent = model.openLocalManagedAgentEdit;
  const onDeleteAgent = (agent: LocalManagedAgent) => void model.deleteAgent(agent);
  const onCheckRuntime = (runtime: string) => void model.checkLocalRuntime(runtime);
  const onCompleteSetup = () => void model.completeDesktopSetup();
  const [nameDraft, setNameDraft] = useState("");
  const setupComplete = Boolean(desktopSetupStatus?.completedAt) && Boolean(machineName);
  const daemonState = desktopDaemonStatus?.state;
  const daemonRunning = daemonState === "running";
  const daemonStarting = daemonState === "starting";
  const importedWorkspacePaths = new Set(workspaces.map((workspace) => workspace.canonicalCwd));
  const importedPresetIds = new Set(agents.map((agent) => agent.harness));
  const setupSteps = [
    { label: "Sign in", done: desktopAvailable },
    { label: "Name this machine", done: Boolean(machineName) },
    { label: "Start the daemon", done: daemonRunning },
    { label: "Add a local directory", done: workspaces.length > 0 },
    { label: "Add a local agent", done: agents.length > 0 },
  ];

  if (!desktopAvailable) {
    return (
      <div className="space-y-5">
        <EmptyToolState icon={HardDrive} title="Desktop bridge unavailable" body="Open xMatrix from the desktop app to manage local agents and directories." />
      </div>
    );
  }

  const iconButton = "text-muted-foreground hover:text-foreground";

  return (
    <>
      {error && <ErrorPanel title="Local action failed" error={error} />}

      {!setupComplete && (
        <ToolDetailSection
          title="Set up this machine"
          action={(
            <Button size="xs" disabled={!setupReady || busy === "setup:complete"} onClick={onCompleteSetup}>
              {busy === "setup:complete" ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Check />}
              Complete setup
            </Button>
          )}
        >
          {!machineName && (
            <form className="mb-4 flex max-w-md items-end gap-2" onSubmit={event => {
              event.preventDefault();
              if (nameDraft.trim()) onNameMachine(nameDraft.trim());
            }}>
              <label className="flex-1 space-y-1 text-sm">
                <span>Machine name</span>
                <Input aria-label="Name this machine" value={nameDraft} onChange={event => setNameDraft(event.target.value)}
                  placeholder="For example, Laptop" maxLength={64} required
                  disabled={!desktopContext?.machineId || machineName === undefined || busy === "machine:name"} />
              </label>
              <Button type="submit" size="sm" disabled={!nameDraft.trim() || machineName === undefined || busy === "machine:name"}>
                {busy === "machine:name" ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : null} Save name
              </Button>
            </form>
          )}
          <ol className="grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
            {setupSteps.map((step) => (
              <li key={step.label} className={cn("flex items-center gap-2", !step.done && "text-muted-foreground")}>
                {step.done ? <Check className="size-4 shrink-0" /> : <Circle className="size-3.5 shrink-0" />}
                {step.label}
              </li>
            ))}
          </ol>
        </ToolDetailSection>
      )}

      {hubRecord?.agents && <ToolDetailSection title="Agents on this machine">{hubRecord.agents}</ToolDetailSection>}

      <ToolDetailSection
        title="Daemon"
        action={daemonState === "missing" ? (
          <Button size="xs" variant="outline" onClick={onOpenCliInstall}><Download /> Install CLI</Button>
        ) : daemonRunning ? (
          <Button size="xs" variant="ghost" disabled={daemonStarting} onClick={onRestartDaemon}><RefreshCw /> Restart</Button>
        ) : (
          <Button size="xs" variant="outline" disabled={daemonStarting || !machineName} onClick={onStartDaemon}>
            {daemonStarting ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Radio />}
            {daemonStarting ? "Starting" : "Start"}
          </Button>
        )}
      >
        <ToolFacts>
          <ToolFact label="Status">
            <span className="flex items-center gap-2">
              <ToolStateDot state={daemonRunning ? "running" : daemonState === "error" || daemonState === "missing" ? "attention" : "offline"} />
              {desktopDaemonLabel(desktopDaemonStatus, desktopAvailable)}
            </span>
          </ToolFact>
          <ToolFact label="Hostname">{desktopContext?.hostname || desktopContext?.hostName || desktopContext?.hostId || "-"}</ToolFact>
          {hubRecord?.facts}
        </ToolFacts>
        {!daemonRunning && (
          <p className="mt-2 max-w-prose text-xs text-muted-foreground">
            {desktopDaemonStatus?.message || "The daemon keeps this machine reachable for directory launches."}
          </p>
        )}
        {hubRecord?.load}
      </ToolDetailSection>

      {hubRecord?.settings}
      {worktrees}

      <ToolDetailSection
        title={`Agents · ${agents.length}`}
        concealAction={agents.length > 0}
        action={<Button size="xs" variant="ghost" onClick={onCreateAgent}><Plus /> New agent</Button>}
      >
        {agents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No agent on this machine in this Space yet. Add one below from what was found, or create one.</p>
        ) : (
          <ul className="app-tool-lines">
            {agents.map((agent) => {
              const agentStatus = registrationStatus(agent.registration);
              const runtime = agentLaunchExecutable(agent.harness);
              return (
                <LocalLine
                  key={agent.id}
                  quiet
                  leading={(
                    <Face of={{ kind: "agent", name: agent.name, harness: agent.harness }} size="sm" showKindBadge={false} />
                  )}
                  title={(
                    <>
                      <span className="truncate font-semibold">{agent.name}</span>
                      {agentStatus && <span className={statusChipClass(agentStatus.tone, "shrink-0")}>{agentStatus.label}</span>}
                    </>
                  )}
                  detail={<span className="font-mono">{agent.harness}</span>}
                  trailing={(
                    <>
                      <Button size="icon-sm" variant="ghost" className={iconButton} title="Check runtime"
                        aria-label="Check runtime" disabled={Boolean(busy) || loadingDiscoveries} onClick={() => onCheckRuntime(runtime)}>
                        {busy === `runtime:${runtime}` ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Wrench />}
                      </Button>
                      <Button size="icon-sm" variant="ghost" className={iconButton} title="Edit agent" aria-label="Edit agent"
                        onClick={onEditAgent}>
                        <Pencil />
                      </Button>
                      {agent.registration.canConfigureSpace && agent.registration.state === "enabled" && (
                        <Button size="icon-sm" variant="ghost" className={iconButton} title="Disable" aria-label="Disable"
                          onClick={() => onDeleteAgent(agent)}>
                          <PowerOff />
                        </Button>
                      )}
                    </>
                  )}
                />
              );
            })}
          </ul>
        )}
        {selected && !loadingDiscoveries && <>
          {selected.runtimeAvailable && <p role="status" className="mt-2 text-xs text-muted-foreground">
            {selected.displayName} · {copy.probeResults.ok}{checkedVersion && ` · ${checkedVersion}`}
          </p>}
          {!selected.runtimeAvailable && !selected.runtimeProbes?.length && <p role="status" className="mt-2 text-sm">
            {selected.displayName} · {copy.noAgentMatch}
            <VersionCheckHint presetId={selected.presetId} copy={copy} />
          </p>}
          <ScanResults notices={checks.filter(n => n.presetId === selected.presetId)} copy={copy} mac={mac} />
        </>}
        {runtimeCheck && "ok" in runtimeCheck && (
          <p className={cn("mt-2 text-xs", runtimeCheck.ok ? "text-muted-foreground" : "text-destructive")} role="status">
            {runtimeCheck.ok
              ? `${runtimeCheck.runtime} is available${runtimeCheck.version ? `: ${runtimeCheck.version}` : ""}`
              : `${runtimeCheck.runtime || "Runtime"} unavailable: ${runtimeCheck.error || "not found"}`}
          </p>
        )}
      </ToolDetailSection>

      <ToolDetailSection
        title={`Directories · ${workspaces.length}`}
        concealAction={workspaces.length > 0}
        action={(
          <Button size="xs" variant="ghost" disabled={busy === "workspace:add"} onClick={onAddWorkspace}>
            {busy === "workspace:add" ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Plus />} Add directory
          </Button>
        )}
      >
        {workspaces.length === 0 ? (
          <p className="text-sm text-muted-foreground">No local directory on this machine yet. Add one, or pick one an agent already works in below.</p>
        ) : (
          <ul className="app-tool-lines">
            {workspaces.map((workspace) => {
              const removing = busy === `workspace:remove:${workspaceKey(workspace)}`;
              return (
                <LocalLine
                  key={workspaceKey(workspace)}
                  quiet
                  leading={<Folder className="size-4" />}
                  title={<span className="truncate font-semibold">{workspace.displayName}</span>}
                  detail={(
                    <>
                      <span className="font-mono" title={workspace.canonicalCwd}>{workspace.canonicalCwd}</span>
                      {workspace.runtimesSeen?.length ? <span> · {workspace.runtimesSeen.join(", ")}</span> : null}
                    </>
                  )}
                  trailing={(
                    <>
                      <Button size="icon-sm" variant="ghost" className={iconButton} title="Reveal in Finder"
                        aria-label="Reveal in Finder" onClick={() => onRevealWorkspace(workspace)}>
                        <FolderOpen />
                      </Button>
                      <Button size="icon-sm" variant="ghost" className={iconButton} title="Remove local directory"
                        aria-label="Remove local directory" disabled={removing} onClick={() => onRemoveWorkspace(workspace)}>
                        {removing ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Trash2 />}
                      </Button>
                    </>
                  )}
                />
              );
            })}
          </ul>
        )}
      </ToolDetailSection>

      <ToolDetailSection
        title="Found on this machine"
        concealAction={discoveries.length > 0 && !loadingDiscoveries}
        action={(
          <Button size="icon-xs" variant="ghost" className={iconButton} onClick={onRefreshDiscoveries}
            disabled={loadingDiscoveries || Boolean(busy)} title="Scan again" aria-label="Scan again">
            <AnimatedIcon icon={RefreshCw} className={cn(loadingDiscoveries && "animate-spin")} />
          </Button>
        )}
      >
        {discoveries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {loadingDiscoveries ? copy.discoveringTitle : copy.noAgentMatch}
          </p>
        ) : (
          <ul className="app-tool-lines">
            {discoveries.map((discovery) => {
              const agentImported = importedPresetIds.has(discovery.presetId);
              const importing = busy === `agent:import:${discovery.presetId}`;
              const notice = checks.find(n => n.presetId === discovery.presetId);
              const failed = !discovery.runtimeAvailable && Boolean(discovery.runtimeProbes?.length);
              const configDirs = discovery.configDirs.join(", ");
              return (
                <li key={discovery.presetId} className="py-1">
                  <ul>
                    <LocalLine
                      leading={(
                        <Face of={{ kind: "agent", name: discovery.displayName, harness: discovery.presetId }} size="sm"
                          showKindBadge={false} />
                      )}
                      title={(
                        <>
                          <span className="truncate font-semibold">{discovery.displayName}</span>
                          <span className="flex shrink-0 items-center gap-1.5 self-center text-xs text-muted-foreground">
                            <ToolStateDot state={discovery.runtimeAvailable ? "running" : "attention"} />
                            {discovery.runtimeAvailable ? "Installed" : failed ? copy.probeFailedLabel : copy.probeMissing}
                          </span>
                        </>
                      )}
                      detail={(
                        <span className="font-mono" title={configDirs}>
                          {discovery.backend}{configDirs ? ` · ${configDirs}` : ""}
                        </span>
                      )}
                      trailing={agentImported ? (
                        <span className="flex items-center gap-1 px-2 text-xs text-muted-foreground"><Check className="size-3.5" /> Added</span>
                      ) : (
                        <Button size="xs" variant="outline" disabled={importing} onClick={() => onImportAgent(discovery)}>
                          {importing ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Plus />} Add agent
                        </Button>
                      )}
                    />
                    {!loadingDiscoveries && notice && selected?.presetId !== discovery.presetId && <li>
                      <ScanResults notices={[notice]} copy={copy} mac={mac} />
                    </li>}
                    <DiscoveredAgentWorkspaceList
                      presetId={discovery.presetId}
                      workspaces={discovery.workspaces}
                      importedWorkspacePaths={importedWorkspacePaths}
                      busy={busy}
                      onImportWorkspace={onImportWorkspace}
                    />
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </ToolDetailSection>

      <ToolDetailSection title="From the terminal">
        <ul className="app-tool-lines text-sm">
          {[
            ["xmatrix workspace list", "The same local directories"],
            ["xmatrix agent list", "The same local agents"],
            ["~/.config/xmatrix/agents.json", "Runtimes, environment and secrets for this machine"],
          ].map(([command, description]) => (
            <li key={command} className="flex min-w-0 flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:gap-4">
              <code className="min-w-0 font-mono text-xs text-foreground sm:w-64 sm:shrink-0 [overflow-wrap:anywhere]">{command}</code>
              <span className="min-w-0 text-xs text-muted-foreground">{description}</span>
            </li>
          ))}
        </ul>
      </ToolDetailSection>
    </>
  );
}

/** The desktop app's own machine: its row's state and its page. */
export type ThisMachine = {
  machineId?: string;
  /** Its name until the Hub's record of it is listed. */
  name: string;
  summary: string;
  online: boolean;
  /** The desktop app's platform (`win32` / `darwin` / `linux`) for its OS mark. */
  platform?: string;
  /** The desktop App running here, behind its channel: what its updater is doing. */
  appBehind?: (latestVersion: string) => React.ReactNode;
  /** Its page, given what the Hub's record of it adds: its agents, its versions and load beside the daemon, its settings. */
  content: (hubRecord: MachineHubRecord | null) => React.ReactNode;
};

/** What a Machine the Hub lists adds to the desktop's own page of it. */
export type MachineHubRecord = { agents: React.ReactNode; facts: React.ReactNode; load: React.ReactNode; settings: React.ReactNode };

/** What a Machine's page changed, shown at once in the list beside it; the next Machine refresh carries it too. */
export function useMachineEdits() {
  const [renamed, setRenamed] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [assigned, setAssigned] = useState<Record<string, boolean>>({});
  return { renamed, setRenamed, removed, setRemoved, assigned, setAssigned };
}

export type MachineEdits = ReturnType<typeof useMachineEdits>;

/**
 * The Space's Machines as the list and a Machine's page both read them: each
 * host with its WSL guests under it, the desktop app's own machine a row like
 * any other, only tagged, and which one the address names.
 */
export function machineListModel({ machines, thisMachine, edits, selectedMachineId, defaultMachineId }: {
  machines: MachineSummary[];
  thisMachine?: ThisMachine | null;
  edits: MachineEdits;
  selectedMachineId: string | null;
  /** The Machine shown when the address names none (this machine, opened from setup). */
  defaultMachineId?: string;
}) {
  const { renamed, removed, assigned } = edits;
  const nameOf = (machine: MachineSummary) => (machine.machineId && renamed[machine.machineId]) || machine.name;
  const hostOf = (machine: MachineSummary) => machines.find((host) =>
    host.machineId && host.machineId === machine.parentMachineId);
  const autoAssigned = (machine: MachineSummary): boolean => machine.machineId !== undefined && machine.machineId in assigned
    ? assigned[machine.machineId]! : machine.autoAssign !== false;
  const identityUnavailable = Boolean(thisMachine) && (!thisMachine?.machineId ||
    /^machine:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(thisMachine.machineId));
  // The desktop's own record is exactly the one with its Machine id; nothing else stands in for it.
  const isThis = (machine: MachineSummary) => Boolean(thisMachine?.machineId)
    && machine.machineId === thisMachine?.machineId;
  const listed = machinesWithHostsFirst(machines.filter((machine) =>
    !(machine.machineId && removed.has(machine.machineId))));
  const thisRecord = listed.find(isThis);
  // This machine is a row like any other; until the Hub lists it, it leads the list under its own name.
  const ordered: Array<MachineSummary | null> = thisMachine && !identityUnavailable && !thisRecord ? [null, ...listed] : listed;
  const chosenKey = selectedMachineId ?? defaultMachineId ?? null;
  const showingThis = Boolean(thisMachine) && (chosenKey === THIS_MACHINE_SELECTION
    || Boolean(thisRecord && chosenKey === thisRecord.id));
  const chosen = showingThis ? null : listed.find((machine) => machine.id === chosenKey);
  const shown = showingThis ? null : chosen ?? (thisMachine ? null : listed[0]);
  const showThisBeside = Boolean(thisMachine) && !showingThis && !chosen;
  // Called what its OS calls it: This Mac, This PC; any other OS is "This Machine", capitalised alike.
  const thisOs = thisMachine ? machineOs(thisMachine.platform) : "unknown";
  const thisLabel = thisOs === "macos" ? "This Mac" : thisOs === "windows" ? "This PC" : "This Machine";
  return { nameOf, hostOf, autoAssigned, identityUnavailable, isThis, listed, thisRecord, ordered, showingThis, chosen, shown,
    showThisBeside, thisLabel };
}

export type MachineListModel = ReturnType<typeof machineListModel>;

/** This machine is said, not boxed: in ink at the head of its quiet line, where every other Machine says less. */
export function ThisMachineTag({ label }: { label: string }) {
  return <span className="font-semibold text-foreground" data-testid="this-machine-tag">{label}</span>;
}

/**
 * A Machine's page: what is set on it, its daemon and load, the agents
 * installed on it and its directories. On the desktop app its own machine's
 * page carries its local setup too: daemon, directories, local agents.
 */
export function MachinePaper({
  model,
  edits,
  select,
  loading,
  token,
  spaceId,
  thisMachine,
  agentOn,
  onOpenAgent,
  backAlways,
  onBack,
}: {
  model: MachineListModel;
  edits: MachineEdits;
  /** Writes the Machine the address names. */
  select: (machineId: string | null) => void;
  loading: boolean;
  token?: string | null;
  /** The Space being viewed: an owner turns each installed harness on or off for it. */
  spaceId?: string;
  thisMachine?: ThisMachine | null;
  /** What an agent on a Machine does in this Space, by its harness, when the Space lists it. */
  agentOn?: (machine: MachineSummary, harness: string) => MachineAgentGlance | undefined;
  /** Opens an agent that runs on this Machine, by its harness. */
  onOpenAgent?: (machine: MachineSummary, harness: string) => void;
  /** Shown without a list beside it, so its way back shows on a desktop too. */
  backAlways?: boolean;
  /** Back to what the Machine was opened from; closing the selection where nothing else is said. */
  onBack?: () => void;
}) {
  const { setRenamed, setRemoved, setAssigned } = edits;
  const { nameOf, hostOf, autoAssigned, thisRecord, showingThis, shown, showThisBeside, listed: machines } = model;
  const [editing, setEditing] = useState<{ machineId: string; draft: string; create?: boolean } | null>(null);
  const skipSave = useRef(false);
  // Renaming, removing and assigning are each one request: whether it is on its way, for which Machine, and how
  // it failed are read from it.
  const nameChange = useMutation({
    mutationFn: ({ session, machineId, name, create }: { session: string; machineId: string; name: string; create?: boolean }) =>
      renameMachine(session, machineId, name, create),
    onSuccess: (name, { machineId }) => {
      setRenamed((current) => ({ ...current, [machineId]: name }));
      setEditing(null);
    },
  });
  const renameBusy = nameChange.isPending;
  const renameError = nameChange.error ? userErrorMessage(nameChange.error, "Couldn't rename the Machine") : null;
  const removal = useMutation({
    mutationFn: ({ session, machineId }: { session: string; machineId: string }) => removeMachine(session, machineId),
    onSuccess: (_, { machineId }) => {
      setRemoved((current) => new Set(current).add(machineId));
      setEditing(null);
      select(null);
    },
  });
  const removingId = removal.isPending ? removal.variables.machineId : null;
  const removeError = removal.error ? userErrorMessage(removal.error, "Couldn't remove the Machine") : null;
  const assignment = useMutation({
    mutationFn: ({ session, machineId, on }: { session: string; machineId: string; on: boolean }) =>
      setMachineAutoAssign(session, machineId, on),
    onSuccess: (saved, { machineId }) => setAssigned((current) => ({ ...current, [machineId]: saved })),
  });
  const assignBusy = assignment.isPending ? assignment.variables.machineId : null;
  const assignError = assignment.error ? userErrorMessage(assignment.error, "Couldn't change automatic assignment") : null;
  // Load samples expire after 90 seconds; re-judge freshness between refreshes while visible.
  const paneActive = useAnimationActivity();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!paneActive) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [paneActive]);
  // Leaving the field is the one way a name is saved; Enter leaves it, so Enter and the blur it causes do not
  // both send.
  const saveName = () => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!editing || !token || nameChange.isPending) return;
    const machine = machines.find((candidate) => candidate.machineId === editing.machineId);
    const next = editing.draft.trim();
    if (!next || (machine && !editing.create && next === nameOf(machine))) {
      setEditing(null);
      return;
    }
    nameChange.mutate({ session: token, machineId: editing.machineId, name: next, create: editing.create });
  };
  const assign = (machine: MachineSummary, on: boolean) => {
    const machineId = machine.machineId;
    if (!token || !machineId || assignBusy) return;
    assignment.mutate({ session: token, machineId, on });
  };
  const remove = (machine: MachineSummary) => {
    const machineId = machine.machineId;
    if (!token || !machineId || removingId) return;
    if (!window.confirm(`Remove ${nameOf(machine)}? Every agent running on it stops and it leaves your Machines. `
      + "Run `xmatrix login` on it to add it back.")) return;
    removal.mutate({ session: token, machineId });
  };
  const thisTag = <ThisMachineTag label={model.thisLabel} />;

  // This machine's page is a Machine's page with its local controls: the Hub's record when listed, the desktop's own otherwise.
  const pageMachine = showingThis || showThisBeside ? thisRecord ?? null : shown;
  const local = Boolean(thisMachine) && (showingThis || showThisBeside);
  let detail: React.ReactNode = null;
  if (pageMachine || local) {
    const machine = pageMachine;
    const host = machine ? hostOf(machine) : undefined;
    const name = machine ? nameOf(machine) : thisMachine!.name;
    const unnamed = name === "Unnamed machine";
    const renaming = Boolean(machine && editing && machine.machineId && editing.machineId === machine.machineId);
    const online = machine ? machine.status === "online" : thisMachine!.online;
    const stalled = Boolean(machine && machineUnresponsive(machine));
    const titleControl = "flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50";
    // The agents installed here come first on every Machine's page: installing one, signing it in and turning it on happen there.
    const agents = machine && <MachineHarnessPanel key={`${spaceId}:${machine.id}`} daemon={machine.daemon} token={token} spaceId={spaceId}
      agentOn={agentOn ? (harness) => agentOn(machine, harness) : undefined}
      onOpenAgent={onOpenAgent ? (harness) => onOpenAgent(machine, harness) : undefined} />;
    const settings = token && machine?.machineId && (
      <ToolDetailSection title="Settings">
        <ToolSettingRow title="Automatic assignment"
          description={autoAssigned(machine) ? "Agents may start here whenever it suits the work."
            : `Agents start here only when named, e.g. machine:${name}`}
          control={<Switch checked={autoAssigned(machine)} disabled={assignBusy === machine.machineId}
            label={`Automatic assignment: ${name}`} onChange={(on) => assign(machine, on)} />} />
        {assignError && <p role="alert" className="text-sm text-destructive">{assignError}</p>}
      </ToolDetailSection>
    );
    detail = (
      <ToolDetail
        key={machine?.id ?? THIS_MACHINE_SELECTION}
        onBack={onBack ?? (() => select(null))}
        backLabel="Agents"
        backAlways={backAlways}
        context="Machine"
        title={renaming && editing ? (
          <form className="w-full" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
            <input
              aria-label="Machine name"
              value={editing.draft}
              maxLength={64}
              autoFocus
              disabled={renameBusy}
              placeholder="Machine name"
              onChange={(event) => setEditing({ ...editing, draft: event.target.value })}
              onBlur={saveName}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                skipSave.current = true;
                nameChange.reset();
                setEditing(null);
              }}
              className="w-full border-0 border-b border-foreground/25 bg-transparent text-2xl font-black leading-none text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-foreground"
            />
          </form>
        ) : <span className="[overflow-wrap:anywhere]">{name}</span>}
        titleAccessory={token && machine?.machineId && !renaming ? (
          <>
            <button type="button" className={titleControl}
              title={unnamed ? "Name it" : "Rename"}
              aria-label={unnamed ? "Name it" : "Rename"}
              onClick={() => { nameChange.reset(); setEditing({ machineId: machine.machineId!,
                draft: unnamed ? "" : name, create: unnamed }); }}>
              {renameBusy ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Pencil className="size-4" />}
            </button>
            <button type="button" className={cn(titleControl, "hover:text-destructive")}
              title={`Remove ${name}`}
              aria-label={`Remove ${name}`}
              disabled={Boolean(removingId)}
              onClick={() => remove(machine)}>
              {removingId === machine.machineId ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            </button>
          </>
        ) : undefined}
        status={
          <span className="flex flex-wrap items-center gap-x-2">
            <ToolStateDot state={stalled ? "attention" : online ? "running" : "offline"} />
            <span className="capitalize text-foreground">{stalled ? "not responding" : online ? "online" : "offline"}</span>
            {local && <span>· {thisTag}</span>}
            {host && <span>· WSL on {nameOf(host)}</span>}
            {/* While online, the stored time is its last connection, not a heartbeat. */}
            {machine?.lastSeenAt && <span>· {online ? "connected" : "seen"} {relativeTime(machine.lastSeenAt)}</span>}
            {stalled && machine?.daemon?.unansweredSince && <span>· work waiting since {relativeTime(machine.daemon.unansweredSince)}</span>}
          </span>
        }
      >
        {renaming && renameError && <p className="text-sm text-destructive">{renameError}</p>}
        {removeError && <p role="alert" className="text-sm text-destructive">{removeError}</p>}
        {local ? thisMachine!.content(machine ? { agents, settings,
          facts: <MachineVersionFacts machine={machine} token={token} appBehind={thisMachine!.appBehind} />,
          load: <MachineLoadPanel machine={machine} now={now} token={token} />,
        } : null) : machine && (
          <>
            <ToolDetailSection title="Agents on this machine">{agents}</ToolDetailSection>
            <ToolDetailSection title="Load">
              <MachineLoadPanel machine={machine} now={now} token={token} lead />
            </ToolDetailSection>
            {settings}
            <ToolDetailSection title="xMatrix on this machine">
              <ToolFacts><MachineVersionFacts machine={machine} token={token} /></ToolFacts>
            </ToolDetailSection>
            <MachineWorktreesPanel key={`worktrees:${machine.id}`} daemon={machine.daemon} token={token} />
            <ToolDetailSection title={`Directories · ${machine.workspaces.length}`}>
              {machine.workspaces.length === 0 ? (
                <p className="text-sm text-muted-foreground">No directories registered on this machine.</p>
              ) : (
                <ul className="app-tool-lines">
                  {machine.workspaces.map((workspace) => (
                    <li key={workspaceKey(workspace)} className="flex min-w-0 items-center gap-2 py-1.5 text-sm">
                      <Terminal className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate font-mono text-xs">{workspace.displayName}</span>
                    </li>
                  ))}
                </ul>
              )}
            </ToolDetailSection>
          </>
        )}
      </ToolDetail>
    );
  } else if (!loading) {
    detail = (
      <ToolDetailEmpty icon={<Terminal />} title="No machines registered">
        <p>Start xmatrix daemon on a host or register a workspace from a local directory.</p>
      </ToolDetailEmpty>
    );
  }

  return detail;
}

/** The address key of the desktop app's own machine in the Machines list. */
export const THIS_MACHINE_SELECTION = "this-machine";

const NO_CONNECTIONS: SerializedAppConnectorConnection[] = [];
const NO_EXECUTIONS: SerializedAppConnectorExecution[] = [];

export function AppsView({
  connectors: catalog,
  currentSpace,
  spaces = [],
  token,
  onOpenSpacePages,
}: {
  connectors: AppConnectorManifest[];
  currentSpace: SerializedSpace | null;
  spaces?: readonly SerializedSpace[];
  token?: string;
  onOpenSpacePages?: (space: SerializedSpace) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // The address is the only source of the selected connector.
  const [connectorId, selectConnector] = useViewSelection("apps");
  const setSelectedConnectorId = (id: string) => selectConnector(id, { replace: true });
  const [connectionActionError, setConnectionsError] = useState<string | null>(null);
  const [setupNotice, setSetupNotice] = useState<{ tone: "success" | "warning"; message: string } | null>(null);
  const [autoSyncPlayBucket, setAutoSyncPlayBucket] = useState(false);
  const [executionActionError, setExecutionsError] = useState<string | null>(null);
  // Connecting, disconnecting or removing an app is one flow at a time, and a check another (connecting may check):
  // which app each is for and whether it is on its way are read from it.
  const connectorFlow = useMutation({
    mutationFn: (flow: { kind: "connect" | "disconnect" | "remove"; providerId: string; work: () => Promise<void> }) => flow.work(),
  });
  const connectorCheck = useMutation({
    mutationFn: (check: { providerId: string; work: () => Promise<void> }) => check.work(),
  });
  const flowing = connectorFlow.isPending ? connectorFlow.variables : undefined;
  const updatingProviderId = flowing?.providerId ?? null;
  const disconnectingProviderId = flowing?.kind === "disconnect" ? flowing.providerId : null;
  const removingProviderId = flowing?.kind === "remove" ? flowing.providerId : null;
  const checkingProviderId = connectorCheck.isPending ? connectorCheck.variables.providerId : null;
  const connectionKey = xmatrixQueryKeys.domain(
    { userId: user?.id ?? "anonymous" }, "app-connections", [currentSpace?.id ?? null],
  );
  const executionKey = xmatrixQueryKeys.domain(
    { userId: user?.id ?? "anonymous" }, "app-executions", [currentSpace?.id ?? null],
  );
  const connectionsQuery = useQuery({
    queryKey: connectionKey,
    queryFn: ({ signal }) => xmatrixApiRequest<{
      connections?: SerializedAppConnectorConnection[];
    }>({
      url: WEB_PROXY_ROUTES.space_app_connections(currentSpace!.id), token, signal,
    }).then((payload) => payload.connections ?? []),
    enabled: Boolean(token && currentSpace && user?.id),
  });
  const executionsQuery = useQuery({
    queryKey: executionKey,
    queryFn: ({ signal }) => xmatrixApiRequest<{
      executions?: SerializedAppConnectorExecution[];
    }>({
      url: WEB_PROXY_ROUTES.space_app_executions(currentSpace!.id), token, signal,
    }).then((payload) => payload.executions ?? []),
    enabled: Boolean(token && currentSpace && user?.id),
  });
  /* Providers whose one-click OAuth this Hub has configured. */
  const oauthProvidersQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "connector-oauth-providers", [currentSpace?.id ?? ""]),
    queryFn: ({ signal }) => xmatrixApiRequest<{ providers?: string[]; nativeProviders?: string[] }>({
      url: currentSpace
        ? `${WEB_PROXY_ROUTES.connector_oauth_providers}?spaceId=${encodeURIComponent(currentSpace.id)}`
        : WEB_PROXY_ROUTES.connector_oauth_providers,
      token, signal,
    }).then((payload) => ({ providers: payload.providers ?? [], nativeProviders: payload.nativeProviders ?? [] })),
    enabled: Boolean(token && user?.id && currentSpace),
  });
  const oauthProviders = oauthProvidersQuery.data?.providers ?? [];
  const nativeProviders = oauthProvidersQuery.data?.nativeProviders ?? [];
  const connectionMutation = useMutation({
    mutationKey: [...connectionKey, "command"],
    mutationFn: (input: { url: string; method?: string; body?: unknown }) =>
      xmatrixApiRequest<{
        connection?: SerializedAppConnectorConnection;
        message?: string;
        url?: string;
      }>({
        url: input.url,
        method: input.method,
        token,
        body: input.body,
      }),
  });
  const connections = connectionsQuery.data ?? NO_CONNECTIONS;
  const connectors = useMemo(() => orderConnectorsForList(catalog, connections), [catalog, connections]);
  const selectedConnectorId = connectorId ?? connectors[0]?.id ?? "";
  const executions = executionsQuery.data ?? NO_EXECUTIONS;
  const connectionsError = connectionActionError ?? userErrorMessage(connectionsQuery.error, "Couldn't load app connections");
  const executionsError = executionActionError ?? userErrorMessage(executionsQuery.error, "Couldn't load app actions");
  const loadingExecutions = executionsQuery.isFetching;
  const setConnections = useCallback((update: (
    current: SerializedAppConnectorConnection[],
  ) => SerializedAppConnectorConnection[]) => {
    queryClient.setQueryData<SerializedAppConnectorConnection[]>(
      connectionKey, (current = []) => update(current),
    );
  }, [connectionKey, queryClient]);
  const selectedConnector = connectors.find((connector) => connector.id === selectedConnectorId) || connectors[0];
  const connectionsByProvider = useMemo(
    () => new Map(connections.map((connection) => [connection.providerId, connection])),
    [connections]
  );
  const selectedConnection = selectedConnector ? connectionsByProvider.get(selectedConnector.id) : undefined;
  const selectedExecutions = useMemo(
    () => executions.filter((execution) => execution.providerId === selectedConnector?.id).slice(0, 6),
    [executions, selectedConnector?.id]
  );

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("item");
    const outcome = url.searchParams.get("oauth");
    const providerId = url.searchParams.get(APP_VIEW_SELECTION_FIELDS.apps);
    if (providerId === "gmail" && (url.searchParams.has("gmailWatchState") || url.searchParams.has("gmailWatch"))) {
      // The mailbox view consumes its single-use code after connection data loads.
      // The connector in the address already opens Gmail; do not claim the grant completed.
      if (url.searchParams.get("gmailWatch") === "failed") {
        setSetupNotice({ tone: "warning", message: "Gmail notification authorization did not finish. Turn notifications on to try again." });
        url.searchParams.delete("gmailWatch");
      }
      replaceBrowserPath(`${url.pathname}${url.search}${url.hash}`);
      return;
    }
    if (!outcome || !providerId) return;
    if (outcome === "connected" && providerId === "googleplay") setAutoSyncPlayBucket(true);
    const name = connectors.find((connector) => connector.id === providerId)?.name ?? providerId;
    setSetupNotice(outcome === "connected"
      ? { tone: "success", message: providerId === "x"
        ? "X account connected. Confirm its handle below and use Add X account to authorize your other account."
        : `${name} is connected. Subscribe a channel or allow its actions below.` }
      : outcome === "elsewhere"
      ? { tone: "warning", message: `This ${name} workspace is already connected to another xMatrix Space. ` +
        "To move it here, a Slack workspace admin removes the xMatrix app from the workspace first, then connect again." }
      : { tone: "warning", message: providerId === "x"
        ? "X authorization did not finish. Use Add X account to try again."
        : `${name} did not finish connecting. Try again, or paste a token under Credentials.` });
    url.searchParams.delete("oauth");
    // Through the app's own address writer, so the router learns the new address: this
    // view opens after the shell, whose router would otherwise put the old one back.
    replaceBrowserPath(`${url.pathname}${url.search}${url.hash}`);
    // The connector remains the single selected detail while return flags are consumed.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on return from the provider
  }, []);

  useEffect(() => {
    const status = takeGitHubConnectOutcome();
    if (!status) return;
    if (status === "connected") {
      setSetupNotice({
        tone: "success",
        message: "GitHub is connected. Open Configure to set channel routing, or manage repository access on GitHub.",
      });
    } else if (status === "updated") {
      setSetupNotice({
        tone: "success",
        message: "GitHub access was updated. Repository selection and App permissions now match GitHub.",
      });
    } else if (status === "pending") {
      setSetupNotice({
        tone: "warning",
        message: "GitHub installation approval is pending. An organization owner must approve the request before this space can connect.",
      });
    } else if (status === "cancelled") {
      setSetupNotice({ tone: "warning", message: "GitHub connection was cancelled before installation completed." });
    } else if (status === "authorized") {
      setSetupNotice({
        tone: "success",
        message: "GitHub confirmed your accounts. Choose which ones this Space reaches under GitHub accounts.",
      });
    } else {
      setSetupNotice({
        tone: "warning",
        message: "GitHub did not finish connecting to this space. Try Connect GitHub again.",
      });
    }
  }, []);

  const loadExecutions = useCallback(async () => {
    setExecutionsError(null);
    await executionsQuery.refetch();
  }, [executionsQuery]);

  async function configureConnector(
    connector: AppConnectorManifest,
    options?: { mode?: "add" | "manage" | "install" | "account"; installationId?: string }
  ) {
    if (!token || !currentSpace) return;
    const existingConnection = connectionsByProvider.get(connector.id);
    setConnectionsError(null);
    await connectorFlow.mutateAsync({ kind: "connect", providerId: connector.id, work: async () => { try {
      if (connector.id === "github") {
        const retainedInstallationIds = githubConnectionInstallationIdsFromMetadata(existingConnection?.metadata);
        const installationId = options?.installationId?.trim()
          || retainedInstallationIds[0]
          || "";
        // Only a connection in error recovers by a check; after Disconnect,
        // Connect authorizes on GitHub again.
        if (existingConnection?.status === "error" && installationId && options?.mode !== "add") {
          const checkPayload = await connectionMutation.mutateAsync({
            url: WEB_PROXY_ROUTES.space_app_connection_check(currentSpace.id, connector.id),
            method: "POST",
          }).catch(() => ({ connection: undefined }));
          if (checkPayload.connection?.status === "configured") {
            setConnections((current) => [
              ...current.filter((connection) => connection.providerId !== connector.id),
              checkPayload.connection!,
            ]);
            setSelectedConnectorId(connector.id);
            return;
          }
        }
        const mode = options?.mode
          || (existingConnection?.status === "configured"
            ? "manage"
            : installationId
              ? "install"
              : "install");
        const payload = await connectionMutation.mutateAsync({
          url: WEB_PROXY_ROUTES.github_app_install(currentSpace.id, {
            mode: mode === "install" ? undefined : mode,
            installationId: mode === "manage" ? installationId || undefined : undefined,
          }),
        });
        if (!payload.url) throw unexpectedResponse("The GitHub install link");
        window.location.assign(payload.url);
        return;
      }

      if (["googlechat", "feishu", "telegram", "teams"].includes(connector.id) && nativeProviders.includes(connector.id)) {
        await ensureConnectionRow(connector);
        document.getElementById(connector.id === "teams" ? "teams-link-start" : `${connector.id}-room-input`)?.focus();
        return;
      }
      if (connector.id === "wecom" && nativeProviders.includes("wecom")) {
        await ensureConnectionRow(connector);
        document.getElementById("wecom-install-start")?.focus();
        return;
      }

      if (oauthProviders.includes(connector.id)) {
        const started = await connectionMutation.mutateAsync({
          url: WEB_PROXY_ROUTES.space_app_connection_oauth_start(currentSpace.id, connector.id),
          method: "POST",
          // A shell that takes the grant back says so; the browser then returns to it instead of finishing itself.
          body: { ...(connector.id === "googleplay" && new URLSearchParams(window.location.search).get("playStorageScope") === "1"
              ? { storageScope: true } : {}),
            ...(getDesktopBridge()?.connectReturn ? { returnTo: "desktop" } : {}),
            // The Hub returns a connect started on the beta Web there; it ignores any other origin.
            returnOrigin: window.location.origin },
        });
        if (!started.url) throw unexpectedResponse("The sign-in link");
        // On a phone the provider's own app signs in when it has one; the grant returns to this app either way.
        const shell = getDesktopBridge();
        if (shell?.openConnect) await shell.openConnect(started.url);
        else window.location.assign(started.url);
        return;
      }

      await connectWithCredentials(connector);
    } catch (error) {
      // Closing the sign-in sheet is not a failure.
      if (error instanceof Error && error.name === "AbortError") return;
      setConnectionsError(userErrorMessage(error, "Couldn't connect the app", `Couldn't connect ${connector.name}`));
    } } });
  }

  /* A token app is Connected only once the Hub has tried its credentials
     (Check): the row they are stored on comes first, unconnected. */
  async function ensureConnectionRow(connector: AppConnectorManifest) {
    if (!token || !currentSpace || connectionsByProvider.has(connector.id)) return;
    const payload = await connectionMutation.mutateAsync({
      url: WEB_PROXY_ROUTES.space_app_connection(currentSpace.id, connector.id),
      method: "PATCH",
      body: { providerId: connector.id, providerName: connector.name, status: "disconnected" },
    });
    if (payload.connection) setConnections((current) => [...current, payload.connection!]);
  }

  /* Apps with nothing to type: generate what the Hub mints (an ingress URL),
     then check. Apps with typed credentials connect from their Credentials form. */
  async function connectWithCredentials(connector: AppConnectorManifest) {
    if (!token || !currentSpace) return;
    await ensureConnectionRow(connector);
    if (connectorGeneratesCredentials(connector)) {
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_app_connection_credentials(currentSpace.id, connector.id),
        method: "PUT", token, body: {},
      });
    }
    await checkConnector(connector);
  }

  async function patchConnectorConnection(providerId: string, body: Record<string, unknown>) {
    const payload = await connectionMutation.mutateAsync({
      url: WEB_PROXY_ROUTES.space_app_connection(currentSpace!.id, providerId), method: "PATCH", body,
    });
    if (!payload.connection) throw unexpectedResponse("The connection");
    setConnections(current => [...current.filter(connection => connection.providerId !== providerId), payload.connection!]);
  }

  async function disconnectConnector(connector: AppConnectorManifest) {
    if (!token || !currentSpace) return;
    setConnectionsError(null);
    await connectorFlow.mutateAsync({ kind: "disconnect", providerId: connector.id, work: async () => { try {
      await patchConnectorConnection(connector.id, { providerId: connector.id, status: "disconnected" });
    } catch (error) {
      setConnectionsError(userErrorMessage(error, "Couldn't disconnect the app", `Couldn't disconnect ${connector.name}`));
    } } });
  }

  async function removeConnector(connector: AppConnectorManifest) {
    if (!token || !currentSpace) return;
    const spaceId = currentSpace.id;
    setConnectionsError(null);
    await connectorFlow.mutateAsync({ kind: "remove", providerId: connector.id, work: async () => { try {
      await connectionMutation.mutateAsync({
        url: WEB_PROXY_ROUTES.space_app_connection(spaceId, connector.id), method: "DELETE",
      });
      setConnections(current => current.filter(connection => connection.providerId !== connector.id));
    } catch (error) {
      setConnectionsError(userErrorMessage(error, "Couldn't remove the app", `Couldn't remove ${connector.name}`));
    } } });
  }

  async function checkConnector(connector: AppConnectorManifest) {
    if (!token || !currentSpace) return;
    const spaceId = currentSpace.id;
    setConnectionsError(null);
    await connectorCheck.mutateAsync({ providerId: connector.id, work: async () => { try {
      const payload = await connectionMutation.mutateAsync({
        url: WEB_PROXY_ROUTES.space_app_connection_check(spaceId, connector.id),
        method: "POST",
      });
      if (!payload.connection) throw unexpectedResponse("The connection");
      setConnections((current) => [
        ...current.filter((connection) => connection.providerId !== connector.id),
        payload.connection!,
      ]);
      setSelectedConnectorId(connector.id);
      // A failed check's reason is the connection's own error, shown once where the fix is; only a
      // failure that left none is reported here.
      if (payload.connection.status === "error" && !payload.connection.error) {
        setConnectionsError(payload.message || "App connection check failed");
      }
    } catch (error) {
      setConnectionsError(userErrorMessage(error, "Couldn't check the app", `Couldn't check ${connector.name}`));
    } } });
  }

  async function saveConnectorMetadata(connector: AppConnectorManifest, metadata: Record<string, unknown>) {
    await patchConnectorConnection(connector.id, { providerId: connector.id, metadata });
  }

  function connectorRow(connector: AppConnectorManifest) {
    const Icon = connectorIcon(connector);
    const connection = connectionsByProvider.get(connector.id);
    const needsAttention = connection?.status === "error";
    const connected = connection?.status === "configured";
    // The group says the state; a row ends in the state's mark: a green tick
    // when it works, a warning when it stopped (with what stopped under it).
    const StateIcon = needsAttention ? AlertTriangle : connected ? Check : null;
    const stateLabel = needsAttention ? "Needs attention" : "Connected";
    return (
      <ToolListRow key={connector.id} testId="connector-row"
        selected={Boolean(connectorId) && connector.id === selectedConnector?.id}
        shownBeside={!connectorId && connector.id === selectedConnector?.id}
        onSelect={() => selectConnector(connector.id)}
        leading={<Icon className="size-7" />}
        title={connector.name}
        trailing={StateIcon ? <span role="img" aria-label={stateLabel} title={stateLabel}
          className="app-tool-state-icon flex shrink-0" data-state={needsAttention ? "attention" : "connected"}>
          <StateIcon className="size-4" strokeWidth={2.5} /></span> : null}
        state={needsAttention ? "attention" : connected ? "running" : "paused"}
        subtitle={needsAttention ? connection?.error || "The connection needs to be authorized again" : undefined} />
    );
  }

  const list = (
    <ToolList title="Apps">
      <div className="app-connectors-list">
        {groupConnectorsForList(connectors, connections).map((group) => (
          <ToolListGroup key={group.title} title={group.title}>
            {group.categories
              ? group.categories.flatMap((category) => [
                  <li key={`category:${category.title}`} role="presentation"
                    className="app-tool-list-subheading pt-2 pb-0.5 pl-[var(--app-list-row-start)] pr-[var(--app-list-row-end)] text-xs font-medium text-muted-foreground">
                    {category.title}
                  </li>,
                  ...category.connectors.map(connectorRow),
                ])
              : group.connectors.map(connectorRow)}
          </ToolListGroup>
        ))}
      </div>
    </ToolList>
  );

  const connector = selectedConnector;
  const detail = connector && token && currentSpace && user?.id ? (
    <ConnectorDetailPage key={connector.id} connector={connector} Icon={connectorIcon(connector)}
      connection={selectedConnection} spaceId={currentSpace.id} spaces={spaces} token={token} userId={user.id}
      members={currentSpace.members}
      onOpenSpacePages={onOpenSpacePages}
      oauth={oauthProviders.includes(connector.id)} native={nativeProviders.includes(connector.id)}
      executions={selectedExecutions} executionsLoading={loadingExecutions} executionsError={executionsError}
      notice={setupNotice} error={connectionsError}
      connecting={updatingProviderId === connector.id} checking={checkingProviderId === connector.id}
      disconnecting={disconnectingProviderId === connector.id} removing={removingProviderId === connector.id}
      onBack={() => selectConnector(null)}
      onConnect={(options) => void configureConnector(connector, options)}
      onCheck={() => checkConnector(connector)}
      onDisconnect={() => void disconnectConnector(connector)}
      onRemove={() => void removeConnector(connector)}
      onRefreshExecutions={() => void loadExecutions()}
      onSaveMetadata={(metadata) => saveConnectorMetadata(connector, metadata)}
      ensureConnectionRow={() => ensureConnectionRow(connector)}
      autoSyncPlayBucket={connector.id === "googleplay" && autoSyncPlayBucket}
      refreshConnections={async () => { await connectionsQuery.refetch(); }} />
  ) : connector?.id === "notion" && token && user?.id ? (
    <ToolDetail title="Notion">
      <NotionMigrationPanel
        token={token}
        userId={user.id}
        spaces={spaces}
        returnView="apps"
        returnSelection="notion"
        onOpenSpacePages={onOpenSpacePages}
      />
    </ToolDetail>
  ) : null;

  return (
    <div className="app-connectors-view flex min-h-0 min-w-0 flex-1 [&_:is(h1,h2,h3,h4,p,span,button,code)]:tracking-normal! [&_:is(h1,h2,h3,h4,p,span,button,code)]:[text-rendering:geometricPrecision] [&_:is(h1,h2,h3,h4,p,span,button,code)]:[text-shadow:none]! [&_svg]:filter-none!">
      <ToolSplit label="Apps" open={Boolean(connectorId)} list={list} detail={detail} />
    </div>
  );
}

export function githubConnectionInstallationIdsFromMetadata(
  metadata: Record<string, unknown> | undefined
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const push = (value: unknown) => {
    if (typeof value !== "string") return;
    const id = value.trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  };
  if (Array.isArray(metadata?.installationIds)) {
    for (const item of metadata.installationIds) push(item);
  }
  push(metadata?.installationId);
  return ids;
}

export function ActivityView({ events }: { events: ObservabilityEvent[] }) {
  if (events.length === 0) {
    return (
      <ToolDetailEmpty icon={<Radio />} title="No activity yet">
        <p>Events will appear once agents start communicating.</p>
      </ToolDetailEmpty>
    );
  }
  return (
    <ToolDetail title="Activity" status="Relay events from agents and channels in this Space.">
      <ul className="app-tool-lines">
        {events.map((event) => {
          const Icon = EVENT_ICONS[event.type] || Radio;
          return (
            <li key={event.id} className="flex items-start gap-3 py-2.5">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {/* Wrap rather than truncate: on a phone the agent name alone
                  is wider than the line, and shrinking both left the event
                  label as "agent c...". */}
              <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-semibold">{eventLabel(event)}</span>
                {event.agentName && (
                  <span className="min-w-0 max-w-full truncate text-xs text-muted-foreground">{event.agentName}</span>
                )}
              </div>
              <span className="shrink-0 text-xs leading-5 tabular-nums text-muted-foreground">
                {formatTime(event.timestamp)}
              </span>
            </li>
          );
        })}
      </ul>
    </ToolDetail>
  );
}

import {
  desktopDaemonLabel,
} from "./workspace-shell-desktop-labels";
export {
  daemonStatusNeedsSessionSync,
  desktopDaemonLabel,
  desktopUpdateDescription,
  desktopUpdateErrorStatus,
  desktopUpdateLabel,
} from "./workspace-shell-desktop-labels";

/* `appBehind` is the live update state of the desktop App running on this
   machine; the CLI's comes from its daemon, asked when seen behind. */
function MachineVersionFacts({ machine, token, appBehind }: {
  machine: MachineSummary; token?: string | null; appBehind?: (latestVersion: string) => React.ReactNode;
}) {
  const cliBehind = (latestVersion: string, publishedAt?: string) => <CliBehind token={token}
    machineId={machine.machineId} daemon={machine.daemon} latestVersion={latestVersion} publishedAt={publishedAt} />;
  // The daemon is the CLI running: two lines only when a machine really runs two builds.
  const oneBuild = Boolean(machine.daemonVersion) && machine.daemonVersion === machine.cliVersion;
  return <>
    {oneBuild
      ? <ToolFact label="CLI and daemon"><MachineVersionValue version={machine.cliVersion} component="cli" behind={cliBehind} /></ToolFact>
      : <>
        <ToolFact label="Daemon version"><MachineVersionValue version={machine.daemonVersion} component="cli" behind={cliBehind} /></ToolFact>
        <ToolFact label="CLI version"><MachineVersionValue version={machine.cliVersion} component="cli" behind={cliBehind} /></ToolFact>
      </>}
    {(machine.appVersion || appBehind) && <ToolFact label="App version">
      <MachineVersionValue version={machine.appVersion} component="desktop" behind={appBehind} />
    </ToolFact>}
    {machine.watchdog === true && <ToolFact label="Startup">
      <span className="text-muted-foreground">Automatic restart watchdog (every minute)</span>
    </ToolFact>}
    {machine.watchdog === false && <ToolFact label="Startup">
      <span className="text-muted-foreground">This computer will not restart the daemon after it exits.</span>
    </ToolFact>}
    {machine.watchdog === undefined && machine.daemonServiceManager === "windows-run-key" && <ToolFact label="Startup">
      <span className="text-muted-foreground">Windows logon only (no automatic restart watchdog; Task Scheduler access was denied)</span>
    </ToolFact>}
  </>;
}
