"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  agentLaunchExecutable, APP_VIEW_SELECTION_FIELDS, WEB_PROXY_ROUTES,
  type HumanProfile, type ObservabilityEvent, type SerializedAppConnectorConnection,
  type SerializedAppConnectorExecution, type SerializedSpace, type SerializedWorkspace,
} from "@xmatrix/protocol";
import {
  AlertTriangle, Check, ChevronDown, Circle, Download, Folder, FolderOpen, HardDrive, Loader2,
  MessageSquareText, Pencil, PlugZap, Plus, PowerOff, Radio, RefreshCw, Settings, Shield, Star,
  Terminal, Trash2, Users, Wrench,
} from "lucide-react";

import { workspaceKey } from "@/components/dashboard/agent-workspaces";
import { Face } from "@/components/dashboard/face";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { Input } from "@/components/ui/input";
import { statusChipClass } from "@/components/ui/status-tone";
import { Switch } from "@/components/ui/switch";
import {
  groupConnectorsForList,
  orderConnectorsForList,
  type AppConnectorManifest,
} from "@/lib/app-connectors";
import { useAuth } from "@/lib/auth-context";
import { getDesktopBridge, type DesktopWorkspaceCandidate } from "@/lib/desktop/bridge";
import { takeGitHubConnectOutcome } from "@/lib/github-connect-return";
import { ONBOARDING_COPY } from "@/lib/onboarding-copy";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { unexpectedResponse, xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { currentWebRelease } from "@/lib/web-release-meta";

import { ScanResults, VersionCheckHint } from "./agent-scan-results";
import { CliBehind } from "./cli-update-check";
import { connectorGeneratesCredentials } from "./connector-credentials";
import { ConnectorDetailPage } from "./connector-detail";
import { connectorIcon } from "./connector-icon";
import { ListSectionHeading } from "./list-section-heading";
import { MachineHarnessPanel, type MachineAgentGlance } from "./machine-harness-panel";
import { machineUnresponsive, machinesWithHostsFirst } from "./machine-list-row";
import { MachineLoadPanel } from "./machine-load-details";
import { machineOs } from "./machine-os";
import { MachineWorktreesPanel } from "./machine-worktrees-panel";
import { registrationStatus } from "./my-agents-registrations";
import { NotionMigrationPanel } from "./notion-migration-panel";
import { localScanNotices } from "./space-agent-setup";
import { openRepositoryToStar } from "./star-prompt";
import {
  ToolDetail, ToolDetailEmpty, ToolDetailSection, ToolFact, ToolFacts, ToolList, ToolListGroup,
  ToolListRow, ToolSettingRow, ToolSplit, ToolStateDot,
} from "./tool-split";
import { useViewSelection } from "./url-query-state";
import type { WorkspaceShellModel } from "./use-workspace-shell-actions";
import {
  EmptyToolState,
  ErrorPanel,
  MachineVersionValue,
  removeMachine,
  renameMachine,
  setMachineAutoAssign,
} from "./workspace-admin-views";
import { EVENT_ICONS } from "./workspace-shell-constants";
import { desktopDaemonLabel } from "./workspace-shell-desktop-labels";
import type { LocalManagedAgent, MachineSummary } from "./workspace-shell-helpers";
import { replaceBrowserPath, type AppView } from "./workspace-shell-navigation";
import { eventLabel, formatTime, relativeTime } from "./workspace-shell-recovered";

export {
  daemonStatusNeedsSessionSync, desktopDaemonLabel, desktopUpdateDescription,
  desktopUpdateErrorStatus, desktopUpdateLabel,
} from "./workspace-shell-desktop-labels";

export const THIS_MACHINE_SELECTION = "this-machine";

const DISCOVERED_AGENT_WORKSPACE_COLLAPSED_LIMIT = 3;
const NO_CONNECTIONS: SerializedAppConnectorConnection[] = [];
const NO_EXECUTIONS: SerializedAppConnectorExecution[] = [];
const GITHUB_CONNECT_NOTICES: Record<string, { tone: "success" | "warning"; message: string }> = {
  connected: {
    tone: "success",
    message: "GitHub is connected. Open Configure to set channel routing, or manage repository access on GitHub.",
  },
  updated: {
    tone: "success",
    message: "GitHub access was updated. Repository selection and App permissions now match GitHub.",
  },
  pending: {
    tone: "warning",
    message: "GitHub installation approval is pending. An organization owner must approve the request before this space can connect.",
  },
  cancelled: { tone: "warning", message: "GitHub connection was cancelled before installation completed." },
  authorized: {
    tone: "success",
    message: "GitHub confirmed your accounts. Choose which ones this Space reaches under GitHub accounts.",
  },
};

export function MoreView({ profile, platformAdmin, onChangeView, onReportIssue }: {
  profile: HumanProfile;
  platformAdmin?: boolean;
  onChangeView: (view: AppView) => void;
  onReportIssue?: () => void;
}) {
  type MoreItem = {
    key: string;
    label: string;
    description: string;
    icon?: React.ComponentType<{ className?: string }>;
    leading?: React.ReactNode;
    onSelect: () => void;
  };
  const viewItem = (
    view: AppView,
    label: string,
    description: string,
    icon: React.ComponentType<{ className?: string }>,
  ): MoreItem =>
    ({ key: view, label, description, icon, onSelect: () => onChangeView(view) });

  const groups: Array<{ label: string; items: MoreItem[] }> = [
    {
      label: "Account",
      items: [
        {
          key: "profile", label: profile.displayName,
          description: profile.handle ? `@${profile.handle}` : "Set up your @handle",
          leading: <Face
            of={{ kind: "user", id: profile.userId, name: profile.displayName }}
            size="xs"
            showKindBadge={false}
            className="-mx-0.5"
          />,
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
    {
      label: "Support",
      items: [
        ...(onReportIssue ? [{
          key: "report-issue", label: "Report an issue",
          description: "Hand off to xMatrix support, or open a GitHub issue",
          icon: MessageSquareText, onSelect: onReportIssue,
        }] : []),
        {
          key: "star",
          label: "Star on GitHub",
          description: "Help other developers find xMatrix",
          icon: Star,
          onSelect: openRepositoryToStar,
        },
      ],
    },
    ...(platformAdmin ? [{
      label: "Platform",
      items: [viewItem("admin", "Platform admin", "Platform usage, users, Spaces, and the audit trail", Shield)],
    }] : []),
  ];

  const version = currentWebRelease().replace(/^xmatrix-v/u, "");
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
        {version && (
          <p
            className="px-4 py-6 text-center text-xs text-muted-foreground"
            data-testid="web-release-version"
          >
            <a
              href={`/releases/${encodeURIComponent(version)}`}
              className="underline-offset-2 hover:underline"
            >Web {version}</a>
          </p>
        )}
      </div>
    </div>
  );
}

function LocalLine({ leading, title, detail, trailing, indented, quiet }: {
  leading?: React.ReactNode; title: React.ReactNode; detail?: React.ReactNode;
  trailing?: React.ReactNode; indented?: boolean; quiet?: boolean;
}) {
  return (
    <li className={cn("group/line flex min-w-0 items-center gap-3", indented ? "py-1 pl-9" : "py-2.5")}>
      {leading && <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">{leading}</span>}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2 text-sm">{title}</div>
        {detail && <div className="mt-0.5 truncate text-xs text-muted-foreground">{detail}</div>}
      </div>
      {trailing && (
        <div className={cn("flex shrink-0 items-center gap-1", quiet && "opacity-100 md:opacity-0 md:group-hover/line:opacity-100 md:focus-within:opacity-100")}>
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
  presetId: string; workspaces: DesktopWorkspaceCandidate[]; importedWorkspacePaths: Set<string>;
  busy: string | null; onImportWorkspace: (candidate: DesktopWorkspaceCandidate) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (workspaces.length === 0) return null;
  const canExpand = workspaces.length > DISCOVERED_AGENT_WORKSPACE_COLLAPSED_LIMIT;
  const visible = canExpand && !expanded ? workspaces.slice(0, DISCOVERED_AGENT_WORKSPACE_COLLAPSED_LIMIT) : workspaces;
  return (
    <>
      {visible.map((candidate) => {
        const imported = importedWorkspacePaths.has(candidate.canonicalCwd);
        const importing = busy === `workspace:import:${candidate.canonicalCwd}`;
        return (
          <LocalLine
            key={`${presetId}:${candidate.canonicalCwd}`} indented leading={<Folder className="size-4" />}
            title={
              <>
                {candidate.displayName !== candidate.canonicalCwd && <span className="shrink-0 font-medium">{candidate.displayName}</span>}
                <span
                  className="min-w-0 truncate font-mono text-xs text-muted-foreground"
                  title={candidate.canonicalCwd}
                >{candidate.canonicalCwd}</span>
              </>
            }
            trailing={imported ? (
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
          <button type="button" onClick={() => setExpanded((c) => !c)} aria-expanded={expanded}
            className="inline-flex h-6 items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground">
            <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
            {expanded ? "Show less" : `Show ${workspaces.length - visible.length} more`}
          </button>
        </li>
      )}
    </>
  );
}

export function LocalMacView({ model, workspaces, agents, worktrees, hubRecord }: {
  model: WorkspaceShellModel;
  workspaces: SerializedWorkspace[];
  agents: LocalManagedAgent[];
  worktrees?: React.ReactNode;
  hubRecord?: MachineHubRecord | null;
}) {
  const {
    desktopContext, desktopDaemonStatus, desktopSetupStatus, agentPresetDiscoveries: discoveries,
    loadingAgentPresetDiscoveries: loadingDiscoveries, localActionBusy: busy, localActionError: error,
    runtimeCheck, localSetupReady: setupReady, localMachineName: machineName,
  } = model;
  const copy = ONBOARDING_COPY[useReaderLocale()];
  const mac = desktopContext?.platform === "darwin";
  const checks = localScanNotices(discoveries);
  const selected = runtimeCheck && "presetId" in runtimeCheck ? discoveries.find((d) => d.presetId === runtimeCheck.presetId) : undefined;
  const checkedVersion = selected?.runtimeProbes?.find((p) => p.status === "ok")?.version;
  const desktopAvailable = Boolean(model.desktopBridge);
  const [nameDraft, setNameDraft] = useState("");
  const setupComplete = Boolean(desktopSetupStatus?.completedAt) && Boolean(machineName);
  const daemonState = desktopDaemonStatus?.state;
  const daemonRunning = daemonState === "running";
  const daemonStarting = daemonState === "starting";
  const importedWorkspacePaths = new Set(workspaces.map((w) => w.canonicalCwd));
  const importedPresetIds = new Set(agents.map((a) => a.harness));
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
          action={
            <Button
              size="xs"
              disabled={!setupReady || busy === "setup:complete"}
              onClick={() => void model.completeDesktopSetup()}
            >
              {busy === "setup:complete" ? <AnimatedIcon
                icon={Loader2}
                className="animate-spin"
              /> : <Check />} Complete setup
            </Button>
          }
        >
          {!machineName && (
            <form className="mb-4 flex max-w-md items-end gap-2" onSubmit={(e) => {
              e.preventDefault();
              if (nameDraft.trim()) void model.nameLocalMachine(nameDraft.trim());
            }}>
              <label className="flex-1 space-y-1 text-sm">
                <span>Machine name</span>
                <Input
                  aria-label="Name this machine"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="For example, Laptop"
                  maxLength={64}
                  required
                  disabled={!desktopContext?.machineId || machineName === undefined || busy === "machine:name"}
                />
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
          <Button
            size="xs"
            variant="outline"
            onClick={() => void model.installDesktopCli()}
          ><Download /> Install CLI</Button>
        ) : daemonRunning ? (
          <Button
            size="xs"
            variant="ghost"
            disabled={daemonStarting}
            onClick={() => void model.restartDesktopDaemon()}
          ><RefreshCw /> Restart</Button>
        ) : (
          <Button
            size="xs"
            variant="outline"
            disabled={daemonStarting || !machineName}
            onClick={() => void model.startDesktopDaemon()}
          >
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

      <ToolDetailSection title={`Agents · ${agents.length}`} concealAction={agents.length > 0}
        action={<Button
          size="xs"
          variant="ghost"
          onClick={model.openAgentCreate}
        ><Plus /> New agent</Button>}>
        {agents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No agent on this machine in this Space yet. Add one below from what was found, or create one.</p>
        ) : (
          <ul className="app-tool-lines">
            {agents.map((agent) => {
              const agentStatus = registrationStatus(agent.registration);
              const runtime = agentLaunchExecutable(agent.harness);
              return (
                <LocalLine
                  key={agent.id} quiet
                  leading={<Face
                    of={{ kind: "agent", name: agent.name, harness: agent.harness }}
                    size="sm"
                    showKindBadge={false}
                  />}
                  title={
                    <>
                      <span className="truncate font-semibold">{agent.name}</span>
                      {agentStatus && <span className={statusChipClass(agentStatus.tone, "shrink-0")}>{agentStatus.label}</span>}
                    </>
                  }
                  detail={<span className="font-mono">{agent.harness}</span>}
                  trailing={
                    <>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className={iconButton}
                        title="Check runtime"
                        aria-label="Check runtime"
                        disabled={Boolean(busy) || loadingDiscoveries}
                        onClick={() => void model.checkLocalRuntime(runtime)}
                      >
                        {busy === `runtime:${runtime}` ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Wrench />}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className={iconButton}
                        title="Edit agent"
                        aria-label="Edit agent"
                        onClick={model.openLocalManagedAgentEdit}
                      ><Pencil /></Button>
                      {agent.registration.canConfigureSpace && agent.registration.state === "enabled" && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className={iconButton}
                          title="Disable"
                          aria-label="Disable"
                          onClick={() => void model.deleteAgent(agent)}
                        ><PowerOff /></Button>
                      )}
                    </>
                  }
                />
              );
            })}
          </ul>
        )}
        {selected && !loadingDiscoveries && (
          <>
            {selected.runtimeAvailable && (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                {selected.displayName} · {copy.probeResults.ok}{checkedVersion && ` · ${checkedVersion}`}
              </p>
            )}
            {!selected.runtimeAvailable && !selected.runtimeProbes?.length && (
              <p role="status" className="mt-2 text-sm">
                {selected.displayName} · {copy.noAgentMatch}<VersionCheckHint
                  presetId={selected.presetId}
                  copy={copy}
                />
              </p>
            )}
            <ScanResults
              notices={checks.filter((n) => n.presetId === selected.presetId)}
              copy={copy}
              mac={mac}
            />
          </>
        )}
        {runtimeCheck && "ok" in runtimeCheck && (
          <p className={cn("mt-2 text-xs", runtimeCheck.ok ? "text-muted-foreground" : "text-destructive")} role="status">
            {runtimeCheck.ok
              ? `${runtimeCheck.runtime} is available${runtimeCheck.version ? `: ${runtimeCheck.version}` : ""}`
              : `${runtimeCheck.runtime || "Runtime"} unavailable: ${runtimeCheck.error || "not found"}`}
          </p>
        )}
      </ToolDetailSection>

      <ToolDetailSection title={`Directories · ${workspaces.length}`} concealAction={workspaces.length > 0}
        action={
          <Button
            size="xs"
            variant="ghost"
            disabled={busy === "workspace:add"}
            onClick={() => void model.addLocalWorkspace()}
          >
            {busy === "workspace:add" ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Plus />} Add directory
          </Button>
        }>
        {workspaces.length === 0 ? (
          <p className="text-sm text-muted-foreground">No local directory on this machine yet. Add one, or pick one an agent already works in below.</p>
        ) : (
          <ul className="app-tool-lines">
            {workspaces.map((workspace) => {
              const removing = busy === `workspace:remove:${workspaceKey(workspace)}`;
              return (
                <LocalLine
                  key={workspaceKey(workspace)} quiet leading={<Folder className="size-4" />}
                  title={<span className="truncate font-semibold">{workspace.displayName}</span>}
                  detail={
                    <>
                      <span className="font-mono" title={workspace.canonicalCwd}>{workspace.canonicalCwd}</span>
                      {workspace.runtimesSeen?.length ? <span> · {workspace.runtimesSeen.join(", ")}</span> : null}
                    </>
                  }
                  trailing={
                    <>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className={iconButton}
                        title="Reveal in Finder"
                        aria-label="Reveal in Finder"
                        onClick={() => void model.revealLocalWorkspace(workspace)}
                      ><FolderOpen /></Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className={iconButton}
                        title="Remove local directory"
                        aria-label="Remove local directory"
                        disabled={removing}
                        onClick={() => void model.removeLocalWorkspace(workspace)}
                      >
                        {removing ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Trash2 />}
                      </Button>
                    </>
                  }
                />
              );
            })}
          </ul>
        )}
      </ToolDetailSection>

      <ToolDetailSection
        title="Found on this machine"
        concealAction={discoveries.length > 0 && !loadingDiscoveries}
        action={
          <Button
            size="icon-xs"
            variant="ghost"
            className={iconButton}
            onClick={() => void model.refreshAgentPresetDiscoveries()}
            disabled={loadingDiscoveries || Boolean(busy)}
            title="Scan again"
            aria-label="Scan again"
          >
            <AnimatedIcon icon={RefreshCw} className={cn(loadingDiscoveries && "animate-spin")} />
          </Button>
        }
      >
        {discoveries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{loadingDiscoveries ? copy.discoveringTitle : copy.noAgentMatch}</p>
        ) : (
          <ul className="app-tool-lines">
            {discoveries.map((discovery) => {
              const agentImported = importedPresetIds.has(discovery.presetId);
              const importing = busy === `agent:import:${discovery.presetId}`;
              const notice = checks.find((n) => n.presetId === discovery.presetId);
              const failed = !discovery.runtimeAvailable && Boolean(discovery.runtimeProbes?.length);
              const configDirs = discovery.configDirs.join(", ");
              return (
                <li key={discovery.presetId} className="py-1">
                  <ul>
                    <LocalLine
                      leading={<Face
                        of={{ kind: "agent", name: discovery.displayName, harness: discovery.presetId }}
                        size="sm"
                        showKindBadge={false}
                      />}
                      title={
                        <>
                          <span className="truncate font-semibold">{discovery.displayName}</span>
                          <span className="flex shrink-0 items-center gap-1.5 self-center text-xs text-muted-foreground">
                            <ToolStateDot state={discovery.runtimeAvailable ? "running" : "attention"} />
                            {discovery.runtimeAvailable ? "Installed" : failed ? copy.probeFailedLabel : copy.probeMissing}
                          </span>
                        </>
                      }
                      detail={<span
                        className="font-mono"
                        title={configDirs}
                      >{discovery.backend}{configDirs ? ` · ${configDirs}` : ""}</span>}
                      trailing={agentImported ? (
                        <span className="flex items-center gap-1 px-2 text-xs text-muted-foreground"><Check className="size-3.5" /> Added</span>
                      ) : (
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={importing}
                          onClick={() => void model.importDiscoveredAgent(discovery)}
                        >
                          {importing ? <AnimatedIcon icon={Loader2} className="animate-spin" /> : <Plus />} Add agent
                        </Button>
                      )}
                    />
                    {!loadingDiscoveries && notice && selected?.presetId !== discovery.presetId && (
                      <li><ScanResults notices={[notice]} copy={copy} mac={mac} /></li>
                    )}
                    <DiscoveredAgentWorkspaceList
                      presetId={discovery.presetId} workspaces={discovery.workspaces}
                      importedWorkspacePaths={importedWorkspacePaths} busy={busy}
                      onImportWorkspace={(c) => void model.importDiscoveredWorkspace(c)}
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

export type ThisMachine = {
  machineId?: string;
  name: string;
  summary: string;
  online: boolean;
  platform?: string;
  appBehind?: (latestVersion: string) => React.ReactNode;
  content: (hubRecord: MachineHubRecord | null) => React.ReactNode;
};

export type MachineHubRecord = { agents: React.ReactNode; facts: React.ReactNode; load: React.ReactNode; settings: React.ReactNode };

export function useMachineEdits() {
  const [renamed, setRenamed] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [assigned, setAssigned] = useState<Record<string, boolean>>({});
  return { renamed, setRenamed, removed, setRemoved, assigned, setAssigned };
}

export type MachineEdits = ReturnType<typeof useMachineEdits>;

export function machineListModel({ machines, thisMachine, edits, selectedMachineId, defaultMachineId }: {
  machines: MachineSummary[];
  thisMachine?: ThisMachine | null;
  edits: MachineEdits;
  selectedMachineId: string | null;
  defaultMachineId?: string;
}) {
  const { renamed, removed, assigned } = edits;
  const nameOf = (m: MachineSummary) => (m.machineId && renamed[m.machineId]) || m.name;
  const hostOf = (m: MachineSummary) => machines.find((h) => h.machineId && h.machineId === m.parentMachineId);
  const autoAssigned = (m: MachineSummary): boolean => (m.machineId !== undefined && m.machineId in assigned ? assigned[m.machineId]! : m.autoAssign !== false);
  const identityUnavailable = Boolean(thisMachine) && (!thisMachine?.machineId
    || /^machine:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(thisMachine.machineId));
  const isThis = (m: MachineSummary) => Boolean(thisMachine?.machineId) && m.machineId === thisMachine?.machineId;
  const listed = machinesWithHostsFirst(machines.filter((m) => !(m.machineId && removed.has(m.machineId))));
  const thisRecord = listed.find(isThis);
  const ordered: Array<MachineSummary | null> = thisMachine && !identityUnavailable && !thisRecord ? [null, ...listed] : listed;
  const chosenKey = selectedMachineId ?? defaultMachineId ?? null;
  const showingThis = Boolean(thisMachine) && (chosenKey === THIS_MACHINE_SELECTION || Boolean(thisRecord && chosenKey === thisRecord.id));
  const chosen = showingThis ? null : listed.find((m) => m.id === chosenKey);
  const shown = showingThis ? null : chosen ?? (thisMachine ? null : listed[0]);
  const showThisBeside = Boolean(thisMachine) && !showingThis && !chosen;
  const thisOs = thisMachine ? machineOs(thisMachine.platform) : "unknown";
  const thisLabel = thisOs === "macos" ? "This Mac" : thisOs === "windows" ? "This PC" : "This Machine";
  return {
    nameOf,
    hostOf,
    autoAssigned,
    identityUnavailable,
    isThis,
    listed,
    thisRecord,
    ordered,
    showingThis,
    chosen,
    shown,
    showThisBeside,
    thisLabel,
  };
}

export type MachineListModel = ReturnType<typeof machineListModel>;

export function ThisMachineTag({ label }: { label: string }) {
  return <span className="font-semibold text-foreground" data-testid="this-machine-tag">{label}</span>;
}

export function MachinePaper({
  model, edits, select, loading, token, spaceId, thisMachine, agentOn, onOpenAgent, backAlways, onBack,
}: {
  model: MachineListModel;
  edits: MachineEdits;
  select: (machineId: string | null) => void;
  loading: boolean;
  token?: string | null;
  spaceId?: string;
  thisMachine?: ThisMachine | null;
  agentOn?: (machine: MachineSummary, harness: string) => MachineAgentGlance | undefined;
  onOpenAgent?: (machine: MachineSummary, harness: string) => void;
  backAlways?: boolean;
  onBack?: () => void;
}) {
  const { setRenamed, setRemoved, setAssigned } = edits;
  const { nameOf, hostOf, autoAssigned, thisRecord, showingThis, shown, showThisBeside, listed: machines } = model;
  const [editing, setEditing] = useState<{ machineId: string; draft: string; create?: boolean } | null>(null);
  const skipSave = useRef(false);
  const nameChange = useMutation({
    mutationFn: ({ session, machineId, name, create }: { session: string; machineId: string; name: string; create?: boolean }) =>
      renameMachine(session, machineId, name, create),
    onSuccess: (name, { machineId }) => {
      setRenamed((cur) => ({ ...cur, [machineId]: name }));
      setEditing(null);
    },
  });
  const removal = useMutation({
    mutationFn: ({ session, machineId }: { session: string; machineId: string }) => removeMachine(session, machineId),
    onSuccess: (_, { machineId }) => {
      setRemoved((cur) => new Set(cur).add(machineId));
      setEditing(null);
      select(null);
    },
  });
  const assignment = useMutation({
    mutationFn: ({ session, machineId, on }: {
      session: string;
      machineId: string;
      on: boolean
    }) => setMachineAutoAssign(session, machineId, on),
    onSuccess: (saved, { machineId }) => setAssigned((cur) => ({ ...cur, [machineId]: saved })),
  });
  const removingId = removal.isPending ? removal.variables.machineId : null;
  const assignBusy = assignment.isPending ? assignment.variables.machineId : null;
  const renameError = nameChange.error ? userErrorMessage(nameChange.error, "Couldn't rename the Machine") : null;
  const removeError = removal.error ? userErrorMessage(removal.error, "Couldn't remove the Machine") : null;
  const assignError = assignment.error ? userErrorMessage(assignment.error, "Couldn't change automatic assignment") : null;

  const paneActive = useAnimationActivity();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!paneActive) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") setNow(Date.now()); }, 15_000);
    return () => window.clearInterval(timer);
  }, [paneActive]);

  const saveName = () => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!editing || !token || nameChange.isPending) return;
    const machine = machines.find((c) => c.machineId === editing.machineId);
    const next = editing.draft.trim();
    if (!next || (machine && !editing.create && next === nameOf(machine))) {
      setEditing(null);
      return;
    }
    nameChange.mutate({ session: token, machineId: editing.machineId, name: next, create: editing.create });
  };
  const remove = (machine: MachineSummary) => {
    if (!token || !machine.machineId || removingId) return;
    if (!window.confirm(`Remove ${nameOf(machine)}? Every agent running on it stops and it leaves your Machines. Run \`xmatrix login\` on it to add it back.`)) return;
    removal.mutate({ session: token, machineId: machine.machineId });
  };

  const pageMachine = showingThis || showThisBeside ? thisRecord ?? null : shown;
  const local = Boolean(thisMachine) && (showingThis || showThisBeside);
  if (!pageMachine && !local) {
    return loading ? null : (
      <ToolDetailEmpty icon={<Terminal />} title="No machines registered">
        <p>Start xmatrix daemon on a host or register a workspace from a local directory.</p>
      </ToolDetailEmpty>
    );
  }

  const machine = pageMachine;
  const host = machine ? hostOf(machine) : undefined;
  const name = machine ? nameOf(machine) : thisMachine!.name;
  const unnamed = name === "Unnamed machine";
  const renaming = Boolean(machine && editing && machine.machineId && editing.machineId === machine.machineId);
  const online = machine ? machine.status === "online" : thisMachine!.online;
  const stalled = Boolean(machine && machineUnresponsive(machine));
  const titleControl = "flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50";
  const agents = machine && (
    <MachineHarnessPanel
      key={`${spaceId}:${machine.id}`}
      daemon={machine.daemon}
      token={token}
      spaceId={spaceId}
      agentOn={agentOn ? (harness) => agentOn(machine, harness) : undefined}
      onOpenAgent={onOpenAgent ? (harness) => onOpenAgent(machine, harness) : undefined}
    />
  );
  const settings = token && machine?.machineId && (
    <ToolDetailSection title="Settings">
      <ToolSettingRow
        title="Automatic assignment"
        description={autoAssigned(machine) ? "Agents may start here whenever it suits the work." : `Agents start here only when named, e.g. machine:${name}`}
        control={<Switch checked={autoAssigned(machine)} disabled={assignBusy === machine.machineId}
          label={`Automatic assignment: ${name}`} onChange={(on) => {
            if (token && machine.machineId && !assignBusy) assignment.mutate({
              session: token,
              machineId: machine.machineId,
              on,
            });
          }} />}
      />
      {assignError && <p role="alert" className="text-sm text-destructive">{assignError}</p>}
    </ToolDetailSection>
  );

  return (
    <ToolDetail
      key={machine?.id ?? THIS_MACHINE_SELECTION}
      onBack={onBack ?? (() => select(null))} backLabel="Agents" backAlways={backAlways} context="Machine"
      title={renaming && editing ? (
        <form
          className="w-full"
          onSubmit={(e) => {
            e.preventDefault();
            (document.activeElement as HTMLElement | null)?.blur();
          }}
        >
          <input
            aria-label="Machine name"
            value={editing.draft}
            maxLength={64}
            autoFocus
            disabled={nameChange.isPending}
            placeholder="Machine name"
            onChange={(e) => setEditing({ ...editing, draft: e.target.value })}
            onBlur={saveName}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.preventDefault();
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
          <button
            type="button"
            className={titleControl}
            title={unnamed ? "Name it" : "Rename"}
            aria-label={unnamed ? "Name it" : "Rename"}
            onClick={() => {
              nameChange.reset();
              setEditing({ machineId: machine.machineId!, draft: unnamed ? "" : name, create: unnamed });
            }}
          >
            {nameChange.isPending ? <AnimatedIcon
              icon={Loader2}
              className="size-4 animate-spin"
            /> : <Pencil className="size-4" />}
          </button>
          <button
            type="button"
            className={cn(titleControl, "hover:text-destructive")}
            title={`Remove ${name}`}
            aria-label={`Remove ${name}`}
            disabled={Boolean(removingId)}
            onClick={() => remove(machine)}
          >
            {removingId === machine.machineId ? <AnimatedIcon
              icon={Loader2}
              className="size-4 animate-spin"
            /> : <Trash2 className="size-4" />}
          </button>
        </>
      ) : undefined}
      status={
        <span className="flex flex-wrap items-center gap-x-2">
          <ToolStateDot state={stalled ? "attention" : online ? "running" : "offline"} />
          <span className="capitalize text-foreground">{stalled ? "not responding" : online ? "online" : "offline"}</span>
          {local && <span>· <ThisMachineTag label={model.thisLabel} /></span>}
          {host && <span>· WSL on {nameOf(host)}</span>}
          {machine?.lastSeenAt && <span>· {online ? "connected" : "seen"} {relativeTime(machine.lastSeenAt)}</span>}
          {stalled && machine?.daemon?.unansweredSince && <span>· work waiting since {relativeTime(machine.daemon.unansweredSince)}</span>}
        </span>
      }
    >
      {renaming && renameError && <p className="text-sm text-destructive">{renameError}</p>}
      {removeError && <p role="alert" className="text-sm text-destructive">{removeError}</p>}
      {local ? thisMachine!.content(machine ? {
        agents, settings,
        facts: <MachineVersionFacts machine={machine} token={token} appBehind={thisMachine!.appBehind} />,
        load: <MachineLoadPanel machine={machine} now={now} token={token} />,
      } : null) : machine && (
        <>
          <ToolDetailSection title="Agents on this machine">{agents}</ToolDetailSection>
          <ToolDetailSection title="Load"><MachineLoadPanel
            machine={machine}
            now={now}
            token={token}
            lead
          /></ToolDetailSection>
          {settings}
          <ToolDetailSection title="xMatrix on this machine"><ToolFacts><MachineVersionFacts
            machine={machine}
            token={token}
          /></ToolFacts></ToolDetailSection>
          <MachineWorktreesPanel key={`worktrees:${machine.id}`} daemon={machine.daemon} token={token} />
          <ToolDetailSection title={`Directories · ${machine.workspaces.length}`}>
            {machine.workspaces.length === 0 ? (
              <p className="text-sm text-muted-foreground">No directories registered on this machine.</p>
            ) : (
              <ul className="app-tool-lines">
                {machine.workspaces.map((workspace) => (
                  <li
                    key={workspaceKey(workspace)}
                    className="flex min-w-0 items-center gap-2 py-1.5 text-sm"
                  >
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
}

export function AppsView({ connectors: catalog, currentSpace, spaces = [], token, onOpenSpacePages }: {
  connectors: AppConnectorManifest[];
  currentSpace: SerializedSpace | null;
  spaces?: readonly SerializedSpace[];
  token?: string;
  onOpenSpacePages?: (space: SerializedSpace) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [connectorId, selectConnector] = useViewSelection("apps");
  const setSelectedConnectorId = (id: string) => selectConnector(id, { replace: true });
  const [connectionActionError, setConnectionsError] = useState<string | null>(null);
  const [setupNotice, setSetupNotice] = useState<{ tone: "success" | "warning"; message: string } | null>(null);
  const [autoSyncPlayBucket, setAutoSyncPlayBucket] = useState(false);
  const [executionActionError, setExecutionsError] = useState<string | null>(null);

  const connectorFlow = useMutation({
    mutationFn: (flow: { kind: "connect" | "disconnect" | "remove"; providerId: string; work: () => Promise<void> }) => flow.work(),
  });
  const connectorCheck = useMutation({
    mutationFn: (check: { providerId: string; work: () => Promise<void> }) => check.work(),
  });
  const flowing = connectorFlow.isPending ? connectorFlow.variables : undefined;
  const userKey = { userId: user?.id ?? "anonymous" };
  const connectionKey = xmatrixQueryKeys.domain(userKey, "app-connections", [currentSpace?.id ?? null]);
  const executionKey = xmatrixQueryKeys.domain(userKey, "app-executions", [currentSpace?.id ?? null]);
  const queryEnabled = Boolean(token && currentSpace && user?.id);

  const connectionsQuery = useQuery({
    queryKey: connectionKey, enabled: queryEnabled,
    queryFn: ({ signal }) => xmatrixApiRequest<{ connections?: SerializedAppConnectorConnection[] }>({
      url: WEB_PROXY_ROUTES.space_app_connections(currentSpace!.id), token, signal,
    }).then((p) => p.connections ?? []),
  });
  const executionsQuery = useQuery({
    queryKey: executionKey, enabled: queryEnabled,
    queryFn: ({ signal }) => xmatrixApiRequest<{ executions?: SerializedAppConnectorExecution[] }>({
      url: WEB_PROXY_ROUTES.space_app_executions(currentSpace!.id), token, signal,
    }).then((p) => p.executions ?? []),
  });
  const oauthProvidersQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(userKey, "connector-oauth-providers", [currentSpace?.id ?? ""]),
    enabled: queryEnabled,
    queryFn: ({ signal }) => xmatrixApiRequest<{ providers?: string[]; nativeProviders?: string[] }>({
      url: currentSpace ? `${WEB_PROXY_ROUTES.connector_oauth_providers}?spaceId=${encodeURIComponent(currentSpace.id)}` : WEB_PROXY_ROUTES.connector_oauth_providers,
      token, signal,
    }).then((p) => ({ providers: p.providers ?? [], nativeProviders: p.nativeProviders ?? [] })),
  });
  const oauthProviders = oauthProvidersQuery.data?.providers ?? [];
  const nativeProviders = oauthProvidersQuery.data?.nativeProviders ?? [];
  const connectionMutation = useMutation({
    mutationKey: [...connectionKey, "command"],
    mutationFn: (
      run: () => Promise<{
        connection?: SerializedAppConnectorConnection;
        message?: string;
        url?: string
      }>,
    ) => run(),
  });

  const connections = connectionsQuery.data ?? NO_CONNECTIONS;
  const connectors = useMemo(() => orderConnectorsForList(catalog, connections), [catalog, connections]);
  const selectedConnectorId = connectorId ?? connectors[0]?.id ?? "";
  const executions = executionsQuery.data ?? NO_EXECUTIONS;
  const connectionsError = connectionActionError ?? userErrorMessage(connectionsQuery.error, "Couldn't load app connections");
  const executionsError = executionActionError ?? userErrorMessage(executionsQuery.error, "Couldn't load app actions");
  const setConnections = useCallback(
    (update: (cur: SerializedAppConnectorConnection[]) => SerializedAppConnectorConnection[]) => {
      queryClient.setQueryData<SerializedAppConnectorConnection[]>(connectionKey, (cur = []) => update(cur));
    },
    [connectionKey, queryClient],
  );
  const upsertConnection = (connection: SerializedAppConnectorConnection) =>
    setConnections((cur) => [...cur.filter((c) => c.providerId !== connection.providerId), connection]);

  const selectedConnector = connectors.find((c) => c.id === selectedConnectorId) || connectors[0];
  const connectionsByProvider = useMemo(() => new Map(connections.map((c) => [c.providerId, c])), [connections]);
  const selectedConnection = selectedConnector ? connectionsByProvider.get(selectedConnector.id) : undefined;
  const selectedExecutions = useMemo(
    () => executions.filter((e) => e.providerId === selectedConnector?.id).slice(0, 6),
    [executions, selectedConnector?.id],
  );

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("item");
    const outcome = url.searchParams.get("oauth");
    const providerId = url.searchParams.get(APP_VIEW_SELECTION_FIELDS.apps);
    if (providerId === "gmail" && (url.searchParams.has("gmailWatchState") || url.searchParams.has("gmailWatch"))) {
      if (url.searchParams.get("gmailWatch") === "failed") {
        setSetupNotice({ tone: "warning", message: "Gmail notification authorization did not finish. Turn notifications on to try again." });
        url.searchParams.delete("gmailWatch");
      }
      replaceBrowserPath(`${url.pathname}${url.search}${url.hash}`);
      return;
    }
    if (!outcome || !providerId) return;
    if (outcome === "connected" && providerId === "googleplay") setAutoSyncPlayBucket(true);
    const name = connectors.find((c) => c.id === providerId)?.name ?? providerId;
    setSetupNotice(outcome === "connected"
      ? { tone: "success", message: providerId === "x"
        ? "X account connected. Confirm its handle below and use Add X account to authorize your other account."
        : `${name} is connected. Subscribe a channel or allow its actions below.` }
      : outcome === "elsewhere"
        ? {
          tone: "warning",
          message: `This ${name} workspace is already connected to another xMatrix Space. To move it here, a Slack workspace admin removes the xMatrix app from the workspace first, then connect again.`,
        }
        : { tone: "warning", message: providerId === "x"
          ? "X authorization did not finish. Use Add X account to try again."
          : `${name} did not finish connecting. Try again, or paste a token under Credentials.` });
    url.searchParams.delete("oauth");
    replaceBrowserPath(`${url.pathname}${url.search}${url.hash}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on return from the provider
  }, []);

  useEffect(() => {
    const status = takeGitHubConnectOutcome();
    if (status) {
      setSetupNotice(GITHUB_CONNECT_NOTICES[status] ?? {
        tone: "warning", message: "GitHub did not finish connecting to this space. Try Connect GitHub again.",
      });
    }
  }, []);

  const runFlow = async (
    kind: "connect" | "disconnect" | "remove",
    connector: AppConnectorManifest,
    fallback: Parameters<typeof userErrorMessage>[1],
    detail: string,
    work: () => Promise<void>,
  ) => {
    if (!token || !currentSpace) return;
    setConnectionsError(null);
    await connectorFlow.mutateAsync({
      kind, providerId: connector.id, work: async () => {
        try { await work(); } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
          setConnectionsError(userErrorMessage(err, fallback, detail));
        }
      },
    });
  };

  async function ensureConnectionRow(connector: AppConnectorManifest) {
    if (!token || !currentSpace || connectionsByProvider.has(connector.id)) return;
    const payload = await connectionMutation.mutateAsync(() =>
      xmatrixApiRequest<{ connection?: SerializedAppConnectorConnection }>({
        url: WEB_PROXY_ROUTES.space_app_connection(currentSpace.id, connector.id),
        method: "PATCH",
        token,
        body: { providerId: connector.id, providerName: connector.name, status: "disconnected" },
      }),
    );
    if (payload.connection) upsertConnection(payload.connection);
  }

  async function patchConnectorConnection(providerId: string, body: Record<string, unknown>) {
    const payload = await connectionMutation.mutateAsync(() =>
      xmatrixApiRequest<{ connection?: SerializedAppConnectorConnection }>({
        url: WEB_PROXY_ROUTES.space_app_connection(currentSpace!.id, providerId),
        method: "PATCH",
        token,
        body,
      }),
    );
    if (!payload.connection) throw unexpectedResponse("The connection");
    upsertConnection(payload.connection);
  }

  async function checkConnector(connector: AppConnectorManifest) {
    if (!token || !currentSpace) return;
    setConnectionsError(null);
    await connectorCheck.mutateAsync({
      providerId: connector.id, work: async () => {
        try {
          const payload = await connectionMutation.mutateAsync(() =>
            xmatrixApiRequest<{ connection?: SerializedAppConnectorConnection; message?: string }>({
              url: WEB_PROXY_ROUTES.space_app_connection_check(currentSpace.id, connector.id),
              method: "POST",
              token,
            }),
          );
          if (!payload.connection) throw unexpectedResponse("The connection");
          upsertConnection(payload.connection);
          setSelectedConnectorId(connector.id);
          if (payload.connection.status === "error" && !payload.connection.error) {
            setConnectionsError(payload.message || "App connection check failed");
          }
        } catch (err) {
          setConnectionsError(userErrorMessage(err, "Couldn't check the app", `Couldn't check ${connector.name}`));
        }
      },
    });
  }

  const configureConnector = (
    connector: AppConnectorManifest,
    options?: { mode?: "add" | "manage" | "install" | "account"; installationId?: string },
  ) => runFlow("connect", connector, "Couldn't connect the app", `Couldn't connect ${connector.name}`, async () => {
    const existingConnection = connectionsByProvider.get(connector.id);
    if (connector.id === "github") {
      const installationId = options?.installationId?.trim() || githubConnectionInstallationIdsFromMetadata(existingConnection?.metadata)[0] || "";
      if (existingConnection?.status === "error" && installationId && options?.mode !== "add") {
        const checkPayload = await connectionMutation.mutateAsync(() =>
          xmatrixApiRequest<{ connection?: SerializedAppConnectorConnection }>({
            url: WEB_PROXY_ROUTES.space_app_connection_check(currentSpace!.id, connector.id),
            method: "POST",
            token,
          }),
        ).catch(() => ({ connection: undefined }));
        if (checkPayload.connection?.status === "configured") {
          upsertConnection(checkPayload.connection);
          setSelectedConnectorId(connector.id);
          return;
        }
      }
      const mode = options?.mode || (existingConnection?.status === "configured" ? "manage" : "install");
      const payload = await connectionMutation.mutateAsync(() =>
        xmatrixApiRequest<{ url?: string }>({
          url: WEB_PROXY_ROUTES.github_app_install(currentSpace!.id, {
            mode: mode === "install" ? undefined : mode,
            installationId: mode === "manage" ? installationId || undefined : undefined,
          }),
          token,
        }),
      );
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
      const started = await connectionMutation.mutateAsync(() =>
        xmatrixApiRequest<{ url?: string }>({
          url: WEB_PROXY_ROUTES.space_app_connection_oauth_start(currentSpace!.id, connector.id),
          method: "POST",
          token,
          body: {
            ...(connector.id === "googleplay" && new URLSearchParams(window.location.search).get("playStorageScope") === "1" ? { storageScope: true } : {}),
            ...(getDesktopBridge()?.connectReturn ? { returnTo: "desktop" } : {}),
            returnOrigin: window.location.origin,
          },
        }),
      );
      if (!started.url) throw unexpectedResponse("The sign-in link");
      const shell = getDesktopBridge();
      if (shell?.openConnect) await shell.openConnect(started.url);
      else window.location.assign(started.url);
      return;
    }
    await ensureConnectionRow(connector);
    if (connectorGeneratesCredentials(connector)) {
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_app_connection_credentials(currentSpace!.id, connector.id),
        method: "PUT",
        token,
        body: {},
      });
    }
    await checkConnector(connector);
  });

  const connectorRow = (connector: AppConnectorManifest) => {
    const Icon = connectorIcon(connector);
    const connection = connectionsByProvider.get(connector.id);
    const needsAttention = connection?.status === "error";
    const connected = connection?.status === "configured";
    const StateIcon = needsAttention ? AlertTriangle : connected ? Check : null;
    const stateLabel = needsAttention ? "Needs attention" : "Connected";
    return (
      <ToolListRow key={connector.id} testId="connector-row"
        selected={Boolean(connectorId) && connector.id === selectedConnector?.id}
        shownBeside={!connectorId && connector.id === selectedConnector?.id}
        onSelect={() => selectConnector(connector.id)}
        leading={<Icon className="size-7" />} title={connector.name}
        trailing={StateIcon ? (
          <span
            role="img"
            aria-label={stateLabel}
            title={stateLabel}
            className="app-tool-state-icon flex shrink-0"
            data-state={needsAttention ? "attention" : "connected"}
          >
            <StateIcon className="size-4" strokeWidth={2.5} />
          </span>
        ) : null}
        state={needsAttention ? "attention" : connected ? "running" : "paused"}
        subtitle={needsAttention ? connection?.error || "The connection needs to be authorized again" : undefined} />
    );
  };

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
    <ConnectorDetailPage
      key={connector.id}
      connector={connector}
      Icon={connectorIcon(connector)}
      connection={selectedConnection}
      spaceId={currentSpace.id}
      spaces={spaces}
      token={token}
      userId={user.id}
      members={currentSpace.members}
      onOpenSpacePages={onOpenSpacePages}
      oauth={oauthProviders.includes(connector.id)}
      native={nativeProviders.includes(connector.id)}
      executions={selectedExecutions}
      executionsLoading={executionsQuery.isFetching}
      executionsError={executionsError}
      notice={setupNotice}
      error={connectionsError}
      connecting={flowing?.providerId === connector.id}
      checking={connectorCheck.isPending && connectorCheck.variables.providerId === connector.id}
      disconnecting={flowing?.kind === "disconnect" && flowing.providerId === connector.id}
      removing={flowing?.kind === "remove" && flowing.providerId === connector.id}
      onBack={() => selectConnector(null)}
      onConnect={(options) => void configureConnector(connector, options)}
      onCheck={() => checkConnector(connector)}
      onDisconnect={() => void runFlow("disconnect", connector, "Couldn't disconnect the app", `Couldn't disconnect ${connector.name}`,
        () => patchConnectorConnection(connector.id, { providerId: connector.id, status: "disconnected" }))}
      onRemove={() => void runFlow("remove", connector, "Couldn't remove the app", `Couldn't remove ${connector.name}`, async () => {
        await connectionMutation.mutateAsync(() =>
          xmatrixApiRequest<{ connection?: SerializedAppConnectorConnection }>({
            url: WEB_PROXY_ROUTES.space_app_connection(currentSpace.id, connector.id),
            method: "DELETE",
            token,
          }),
        );
        setConnections((cur) => cur.filter((c) => c.providerId !== connector.id));
      })}
      onRefreshExecutions={() => {
        setExecutionsError(null);
        void executionsQuery.refetch();
      }}
      onSaveMetadata={(metadata) => patchConnectorConnection(connector.id, {
        providerId: connector.id,
        metadata,
      })}
      ensureConnectionRow={() => ensureConnectionRow(connector)}
      autoSyncPlayBucket={connector.id === "googleplay" && autoSyncPlayBucket}
      refreshConnections={async () => { await connectionsQuery.refetch(); }}
    />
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

export function githubConnectionInstallationIdsFromMetadata(metadata: Record<string, unknown> | undefined): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const push = (value: unknown) => {
    const id = typeof value === "string" ? value.trim() : "";
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };
  if (Array.isArray(metadata?.installationIds)) for (const item of metadata.installationIds) push(item);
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
              <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-sm font-semibold">{eventLabel(event)}</span>
                {event.agentName && <span className="min-w-0 max-w-full truncate text-xs text-muted-foreground">{event.agentName}</span>}
              </div>
              <span className="shrink-0 text-xs leading-5 tabular-nums text-muted-foreground">{formatTime(event.timestamp)}</span>
            </li>
          );
        })}
      </ul>
    </ToolDetail>
  );
}

function MachineVersionFacts({ machine, token, appBehind }: {
  machine: MachineSummary; token?: string | null; appBehind?: (latestVersion: string) => React.ReactNode;
}) {
  const cliBehind = (latestVersion: string, publishedAt?: string) => (
    <CliBehind
      token={token}
      machineId={machine.machineId}
      daemon={machine.daemon}
      latestVersion={latestVersion}
      publishedAt={publishedAt}
    />
  );
  const oneBuild = Boolean(machine.daemonVersion) && machine.daemonVersion === machine.cliVersion;
  const startupNote = machine.watchdog === true
    ? "Automatic restart watchdog (every minute)"
    : machine.watchdog === false
      ? "This computer will not restart the daemon after it exits."
      : machine.daemonServiceManager === "windows-run-key"
        ? "Windows logon only (no automatic restart watchdog; Task Scheduler access was denied)"
        : null;
  return (
    <>
      {oneBuild ? (
        <ToolFact label="CLI and daemon"><MachineVersionValue
          version={machine.cliVersion}
          component="cli"
          behind={cliBehind}
        /></ToolFact>
      ) : (
        <>
          <ToolFact label="Daemon version"><MachineVersionValue
            version={machine.daemonVersion}
            component="cli"
            behind={cliBehind}
          /></ToolFact>
          <ToolFact label="CLI version"><MachineVersionValue
            version={machine.cliVersion}
            component="cli"
            behind={cliBehind}
          /></ToolFact>
        </>
      )}
      {(machine.appVersion || appBehind) && (
        <ToolFact label="App version"><MachineVersionValue
          version={machine.appVersion}
          component="desktop"
          behind={appBehind}
        /></ToolFact>
      )}
      {startupNote && <ToolFact label="Startup"><span className="text-muted-foreground">{startupNote}</span></ToolFact>}
    </>
  );
}
