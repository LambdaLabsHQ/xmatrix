"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import {
  AGENT_PRESETS, machineResourceObservation, parseHarnessInventory,
  type AgentRegistrationSummary, type ChannelSnapshot, type ObservabilityEvent,
} from "@xmatrix/protocol";

import { Button } from "@/components/ui/button";
import { useAnimationActivity } from "@/components/ui/decoration-animation";
import { ErrorNotice } from "@/components/ui/error-notice";
import { statusInkClass } from "@/components/ui/status-tone";
import { useOnboardingCopy } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";

import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { agentHarnessSelectionId, agentListGroups, type AgentListGroup } from "./agent-list-groups";
import { AGENT_USAGE_REFRESH_MS } from "./agent-quota-usage";
import { useNow } from "./agent-work-intent";
import { BringAgentsIn } from "./bring-agents-in";
import { channelTitle } from "./channel-links";
import { FleetCellEditor } from "./fleet-cell-editor";
import { FleetMatrix, type FleetMatrixCell, type FleetMatrixCellKey, type FleetMatrixEditor, type FleetMatrixRow } from "./fleet-matrix";
import {
  FLEET_HERO_TITLE_CLASS, FLEET_MATRIX_MACHINE_FACTS_CLASS, FLEET_MATRIX_MACHINE_HEADING_CLASS,
  FLEET_MATRIX_MACHINE_NAME_CLASS, MOBILE_FLEET_LIST_CONTAINER_CLASS,
} from "./fleet-matrix-frames";
import { MobileAvatarMatrix, mobileAttentionPhrase, type MobileMatrixRow } from "./fleet-mobile";
import { MachineGlyph } from "./machine-glyph";
import { machinePlatform, machineStateLine, machineUnresponsive } from "./machine-list-row";
import { machineGlanceReadings, machineLoadReadings, meterTone } from "./machine-load";
import { MachineLoadGlance } from "./machine-load-panel";
import { machineOs } from "./machine-os";
import { AgentPaper } from "./my-agents-view";
import { signedOutRegistrations, uninstalledRegistrations } from "./registration-health-derive";
import { SetupCardShell } from "./space-setup-card-chrome";
import { FleetOverview, runtimeLine, useFleetStatus, type FleetRuntime } from "./status-view";
import { ToolList, ToolPaperScroll, ToolSheet, ToolSplit } from "./tool-split";
import { useViewSelection } from "./url-query-state";
import { useInstalledHarnesses } from "./use-installed-harnesses";
import { FleetMatrixSkeleton, MobileAvatarMatrixSkeleton, ToolDetailSkeleton } from "./view-skeletons";
import {
  MachinePaper, THIS_MACHINE_SELECTION, ThisMachineTag, machineListModel, useMachineEdits, type ThisMachine,
} from "./workspace-fleet-views";
import { useIsMobileViewport, type MachineSummary } from "./workspace-shell-helpers";

export type FleetAddress = "status" | "agents" | "machines" | "local";
type AgentRow = AgentListGroup["rows"][number];

const CELL_ATTENTION_SHORT: Record<string, string> = {
  "Not installed on this machine": "Install",
  "Not available on this machine": "Unavailable",
  "Not signed in": "Sign in",
  "Not set up on its machine": "Set up",
  "Out of quota · window unavailable": "Out of quota",
  "Out of balance": "No balance",
  "Provider refusing requests": "Refused",
};

const agentRowName = (row: AgentRow): string => (row.machineInLine ? row.title : row.harness);
const cellAttention = (brief: string): string =>
  CELL_ATTENTION_SHORT[brief] ?? (brief.startsWith("Too old") ? "Update" : brief.replace(/ limit reached$/u, " limit"));

export function FleetView({
  view, spaceId, token, currentUserId, machines, channels, events, error,
  addsOnThisMachine, thisMachine, onChangeView, onOpenConversation,
}: {
  view: FleetAddress;
  spaceId: string | null;
  token: string | undefined;
  currentUserId: string;
  machines: MachineSummary[];
  channels: readonly ChannelSnapshot[];
  events: ObservabilityEvent[];
  error: string | null;
  addsOnThisMachine: boolean;
  thisMachine?: ThisMachine | null;
  onChangeView: (view: FleetAddress, selection?: string) => void;
  onOpenConversation: (channelId: string) => void;
}) {
  const phone = useIsMobileViewport();
  const paneActive = useAnimationActivity();
  const [cell, setCell] = useState<FleetMatrixCellKey | null>(null);
  const [doing, setDoing] = useState<Record<string, string>>({});
  const [addedColumns, setAddedColumns] = useState<string[]>([]);
  const [addingMachine, setAddingMachine] = useState(false);

  const ready = Boolean(spaceId && token);
  const catalog = useAgentRegistrationCatalog(spaceId ?? "", token ?? "", ready && paneActive, { live: paneActive });
  const fleet = useInstalledHarnesses(spaceId, token, currentUserId, paneActive);
  const copy = useOnboardingCopy(spaceId, token, currentUserId);
  const now = useNow(AGENT_USAGE_REFRESH_MS, paneActive);
  const status = useFleetStatus({ catalog: catalog.data, machines, channels, events, active: paneActive });
  const [selectedAgentId, selectAgent] = useViewSelection("agents");
  const [selectedMachineId, selectMachine] = useViewSelection("machines");
  const edits = useMachineEdits();
  const onMachines = view === "machines" || view === "local";
  const model = machineListModel({
    machines, thisMachine, edits,
    selectedMachineId: onMachines ? selectedMachineId : null,
    defaultMachineId: view === "local" ? THIS_MACHINE_SELECTION : undefined,
  });

  const openMachine = (machine: MachineSummary | null) => {
    const id = !machine || model.isThis(machine) ? THIS_MACHINE_SELECTION : machine.id;
    if (onMachines) selectMachine(id);
    else onChangeView("machines", id);
  };
  const conversationTitle = (channelId: string) => {
    const channel = channels.find((c) => c.id === channelId);
    return channel ? channelTitle(channel) : undefined;
  };
  const candidateId = (r: AgentRegistrationSummary) => JSON.stringify([r.key.spaceId, r.key.ownerUserId, r.key.machineId, r.key.harness]);
  const tooOld = new Set(fleet.candidates.filter((c) => c.tooOld).map((c) => c.id));
  const listed = agentListGroups(catalog.data, { conversationTitle, now, working: status.workingInstanceIds });
  const listedRegistrations = listed.flatMap((g) => g.rows.map((r) => r.registration));
  const uninstalled = uninstalledRegistrations(listedRegistrations, currentUserId, fleet.daemons.data);
  const signedOut = new Set(signedOutRegistrations(listedRegistrations, currentUserId, fleet.daemons.data));

  const groups = listed.map((group) => ({
    ...group,
    rows: group.rows.map((row) => {
      if (row.activity.state !== "running") return row;
      const missing = uninstalled.get(row.registration);
      const blocked = missing === "unsupported" ? "Not available on this machine"
        : missing === "missing" ? "Not installed on this machine"
          : tooOld.has(candidateId(row.registration)) ? "Too old for xMatrix: update it"
            : signedOut.has(row.registration) ? "Not signed in" : null;
      return blocked ? {
        ...row,
        activity: {
          ...row.activity,
          state: "attention" as const,
          line: blocked,
          brief: blocked,
          rank: 2,
          working: 0,
        },
      } : row;
    }),
  }));
  const rows = groups.flatMap((g) => g.rows)
    .sort((l, r) => l.activity.rank - r.activity.rank || agentRowName(l).localeCompare(agentRowName(r)));
  const runtimes: FleetRuntime[] = groups.map((group) => ({
    harness: group.harness,
    working: group.rows.reduce((sum, r) => sum + r.activity.working, 0),
    busyMachines: group.rows.filter((r) => r.activity.working > 0).length,
    ready: group.rows.filter((r) => r.activity.state === "running" && r.activity.working === 0).length,
    blocked: group.rows.filter((r) => r.activity.state === "attention").length,
    offline: group.rows.filter((r) => r.activity.state === "offline" || r.activity.state === "paused").length,
    total: group.rows.length,
  })).sort((l, r) => r.working - l.working || l.harness.localeCompare(r.harness));
  const loading = ready && !catalog.data && !catalog.isError;

  const placed = new Set<string>();
  for (const machine of model.ordered) {
    const machineId = machine ? machine.machineId : thisMachine?.machineId;
    for (const row of rows) {
      if (!placed.has(row.id) && (machineId ? row.registration.key.machineId === machineId : Boolean(machine) && row.registration.machineName === machine!.name)) {
        placed.add(row.id);
      }
    }
  }
  const elsewhere = rows.filter((r) => !placed.has(r.id)).reduce<Array<{
    key: string;
    name: string;
    platform?: string;
    agents: AgentRow[]
  }>>(
    (sections, row) => {
      const key = row.registration.key.machineId;
      const section = sections.find((c) => c.key === key);
      if (section) section.agents.push(row);
      else sections.push({ key, name: row.registration.machineName, platform: row.registration.live?.machine.platform, agents: [row] });
      return sections;
    }, [],
  );
  const ownedByReader = (section: (typeof elsewhere)[number]) => section.agents.some((r) => r.registration.key.ownerUserId === currentUserId);
  const newCandidates = fleet.candidates.filter((c) => !c.registration);
  const machineOf = (r: AgentRegistrationSummary) => model.listed.find((m) => m.machineId === r.key.machineId);
  const rowOn = (machine: MachineSummary, harness: string) => {
    const there = rows.filter((r) => r.harness === harness && r.registration.key.machineId === machine.machineId);
    return there.find((r) => r.registration.key.ownerUserId === currentUserId) ?? there[0];
  };
  const rowLine = (row: AgentRow) => (row.usage.length ? row.activity.brief : row.activity.line);

  const inventoryOf = (m: MachineSummary) => (m.daemon?.userId === currentUserId ? parseHarnessInventory(m.daemon.metadata.harnesses)?.items : undefined);
  const cellKey = (row: string, harness: string) => `${row}|${harness}`;
  const agentCell = (row: AgentRow, account?: string): FleetMatrixCell => ({
    kind: "agent", state: row.activity.state, working: row.activity.working, usage: row.usage,
    detail: rowLine(row), name: row.machineInLine ? row.title : undefined, ...(account ? { account } : {}),
    label: row.activity.state === "running" ? (row.activity.working > 0 ? `${row.activity.working} working` : "Ready")
      : row.activity.state === "offline" ? "On" : row.activity.state === "paused" ? "Off" : cellAttention(row.activity.brief),
  });

  const present = new Set(groups.map((g) => g.harness));
  for (const machine of model.listed) {
    for (const item of inventoryOf(machine) ?? []) if (item.installed && item.id !== "custom") present.add(item.id);
  }
  const runtimeOf = (harness: string) => runtimes.find((r) => r.harness === harness);
  const added = addedColumns.filter((h) => !present.has(h));
  const offered = AGENT_PRESETS.filter((p) => p.id !== "custom" && !present.has(p.id) && !added.includes(p.id));
  const harnesses = [
    ...[...present].sort((l, r) => (runtimeOf(r)?.total ?? 0) - (runtimeOf(l)?.total ?? 0) || l.localeCompare(r)),
    ...added,
  ];
  const columns = harnesses.map((harness) => {
    const runtime = runtimeOf(harness);
    return {
      harness,
      summary: runtime ? `${runtime.working > 0 ? `${runtime.working} working · ` : ""}${runtimeLine(runtime)}`
        : present.has(harness) ? "Installed, and off in this Space" : "Not installed on any of your machines",
      onOpen: runtime ? () => onChangeView("agents", agentHarnessSelectionId(harness)) : undefined,
    };
  });
  const cellsOf = (rowKey: string, pick: (harness: string) => FleetMatrixCell) => Object.fromEntries(harnesses.map((harness) => {
    const busy = doing[cellKey(rowKey, harness)];
    const found = pick(harness);
    return [harness, busy && found.kind !== "unknown" && found.kind !== "unsupported" ? { ...found, busy } : found];
  }));

  type RowSubject = { name: string; machine?: MachineSummary; own: boolean; rowOf: (harness: string) => AgentRow | undefined };
  const subjects = new Map<string, RowSubject>();
  const attentionTextOf = (cells: Record<string, FleetMatrixCell>): string | null => {
    const items = harnesses.flatMap((harness) => {
      const entry = cells[harness];
      return entry?.kind === "agent" && entry.state === "attention" ? [{ harness, phrase: mobileAttentionPhrase(harness, entry.label) }] : [];
    });
    return !items.length ? null : items.length === 1 ? items[0]!.phrase : `${items.map((i) => i.harness).join(", ")} need you`;
  };

  const mobileRows: MobileMatrixRow[] = [];
  const matrixRows: FleetMatrixRow[] = [];
  for (const machine of model.ordered) {
    const local = !machine || model.isThis(machine);
    const key = machine?.id ?? THIS_MACHINE_SELECTION;
    const name = machine ? model.nameOf(machine) : thisMachine!.name;
    const host = machine ? model.hostOf(machine) : undefined;
    const online = machine ? machine.status === "online" : thisMachine!.online;
    const stalled = Boolean(machine && machineUnresponsive(machine));
    const items = machine ? inventoryOf(machine) : undefined;
    const machineId = machine ? machine.machineId : thisMachine?.machineId;
    const rowOf = (harness: string) => rows.find((c) => c.harness === harness && Boolean(machineId) && c.registration.key.machineId === machineId);
    const cells = cellsOf(key, (harness) => {
      const item = items?.find((e) => e.id === harness);
      const account = item?.installed && item.login !== "signed_out" ? item.loginAccount : undefined;
      const row = rowOf(harness);
      if (row) return agentCell(row, account);
      if (!machine || !item) return { kind: "unknown" };
      return item.installed ? { kind: "off", ...(account ? { account } : {}) }
        : item.probeStatus === "unsupported" ? { kind: "unsupported" } : { kind: "absent" };
    });
    const os = machineOs(local ? thisMachine!.platform : machinePlatform(machine!));
    const openThisMachine = () => { setCell(null); openMachine(machine); };
    subjects.set(key, { name, machine: machine ?? undefined, own: Boolean(items), rowOf });
    if (phone) {
      const loadAlerts = machine && online && machine.daemon
        ? machineGlanceReadings(machineLoadReadings(machineResourceObservation(machine.daemon.metadata?.machineResources, now)))
          .filter((r) => meterTone(r.percent) !== "green")
        : [];
      mobileRows.push({
        key, name, os, own: Boolean(items), online, stalled, dimmed: !online,
        localTag: local ? <ThisMachineTag label={model.thisLabel} /> : undefined,
        exception: stalled ? "Not responding" : attentionTextOf(cells),
        loadAlerts,
        quietNote: !online ? (machine ? machineStateLine(machine, 0) : "Offline") : host ? `WSL on ${model.nameOf(host)}` : null,
        onOpenMachine: openThisMachine, cells,
      });
    } else {
      const facts = [
        host ? `WSL on ${model.nameOf(host)}` : null,
        machine ? machineStateLine(machine, status.workingOn(machine)) : thisMachine!.summary,
        machine && !model.autoAssigned(machine) ? "Named only" : null,
      ].filter(Boolean).join(" · ");
      matrixRows.push({
        key, name, dimmed: !online, cells,
        heading: (
          <button type="button" data-testid="machine-row" onClick={openThisMachine}
            className={cn(FLEET_MATRIX_MACHINE_HEADING_CLASS, "rounded-md transition-colors hover:bg-foreground/5", host && "pl-5")}>
            <span className="app-tool-state-icon shrink-0" data-state={stalled ? "attention" : online ? "running" : "offline"}
              aria-label={`${name}: ${stalled ? "not responding" : online ? "online" : "offline"}`} role="img">
              <MachineGlyph os={os} />
            </span>
            <span className="min-w-0 flex-1">
              <span className={FLEET_MATRIX_MACHINE_NAME_CLASS}>{name}</span>
              <span className={FLEET_MATRIX_MACHINE_FACTS_CLASS}>
                {local && <ThisMachineTag label={model.thisLabel} />}{local && facts ? " · " : null}{facts}
              </span>
              {machine && <span className="mt-1.5 block empty:hidden"><MachineLoadGlance machine={machine} now={now} /></span>}
            </span>
          </button>
        ),
      });
    }
  }

  for (const section of [...elsewhere.filter(ownedByReader), ...elsewhere.filter((s) => !ownedByReader(s))]) {
    const mine = ownedByReader(section);
    const up = section.agents.some((r) => r.registration.live?.machine.online);
    const owners = [...new Set(section.agents.map((r) => r.registration.ownerName))].join(", ");
    const rowOf = (harness: string) => section.agents.find((c) => c.harness === harness);
    const cells = cellsOf(section.key, (harness) => {
      const r = rowOf(harness);
      return r ? agentCell(r) : { kind: "unknown" };
    });
    const os = machineOs(section.platform);
    const quiet = [mine ? null : owners, up ? null : "Offline"].filter(Boolean).join(" · ");
    subjects.set(section.key, { name: section.name, own: false, rowOf });
    if (phone) {
      mobileRows.push({
        key: section.key, name: section.name, os, own: false, online: up, dimmed: !up,
        group: mine ? undefined : "Teammates' machines", exception: attentionTextOf(cells),
        loadAlerts: [], quietNote: quiet || null, cells,
      });
    } else {
      matrixRows.push({
        key: section.key,
        name: section.name,
        dimmed: !up,
        group: mine ? undefined : "Teammates' machines",
        cells,
        heading: (
          <span className={FLEET_MATRIX_MACHINE_HEADING_CLASS}>
            <span
              className="app-tool-state-icon shrink-0"
              data-state={up ? "running" : "offline"}
              aria-hidden="true"
            ><MachineGlyph os={os} /></span>
            <span className="min-w-0 flex-1">
              <span className={FLEET_MATRIX_MACHINE_NAME_CLASS}>{section.name}</span>
              <span className={FLEET_MATRIX_MACHINE_FACTS_CLASS}>{quiet}</span>
            </span>
          </span>
        ),
      });
    }
  }

  const editing = [...new Set([...(cell ? [cellKey(cell.row, cell.harness)] : []), ...Object.keys(doing)])];
  const editors: FleetMatrixEditor[] = editing.flatMap((id) => {
    const at = id.lastIndexOf("|");
    const rowKey = id.slice(0, at);
    const harness = id.slice(at + 1);
    const subject = subjects.get(rowKey);
    if (!subject) return [];
    const row = subject.rowOf(harness);
    return [{
      row: rowKey, harness, label: `${harness} on ${subject.name}`,
      node: (
        <FleetCellEditor
          harness={harness}
          machineName={subject.name}
          machine={subject.machine}
          own={subject.own}
          row={row}
          token={token}
          spaceId={spaceId}
          now={now}
          working={status.workingInstanceIds}
          conversationTitle={conversationTitle}
          onOperation={(what) => setDoing((cur) => {
            if ((cur[id] ?? null) === what) return cur;
            const next = { ...cur };
            if (what) next[id] = what;
            else delete next[id];
            return next;
          })}
          onOpenAgent={() => { setCell(null); if (row) onChangeView("agents", row.id); }}
          onOpenMachine={() => { setCell(null); if (subject.machine) openMachine(subject.machine); }}
          onOpenConversation={onOpenConversation}
          onClose={() => setCell(null)}
        />
      ),
    }];
  });

  const attentionCount = model.listed.filter(machineUnresponsive).length + rows.filter((r) => r.activity.state === "attention").length;
  const attentionNote = attentionCount > 0 && (
    <span className={statusInkClass("attention", "font-medium")} data-testid="fleet-attention-count">
      {" · "}{attentionCount} {attentionCount === 1 ? "needs" : "need"} attention
    </span>
  );

  const empty = Boolean(catalog.data) && rows.length === 0;
  const firstOwn = model.listed.find((m) => newCandidates.some((c) => c.key.machineId === m.machineId))
    ?? (thisMachine ? null : model.listed.find((m) => m.daemon?.userId === currentUserId));
  const setup = empty && newCandidates.length === 0 && !addsOnThisMachine && model.ordered.length === 0 && elsewhere.length === 0;
  const bringIn = paneActive ? <SetupCardShell><BringAgentsIn
    spaceId={spaceId}
    token={token}
    userId={currentUserId}
    surface="agents"
  /></SetupCardShell> : null;
  const turnOn = empty ? (
    <div className="space-y-3 text-sm text-muted-foreground" data-testid="fleet-empty">
      <p className="font-bold text-foreground">{newCandidates.length ? copy.enableInstalledTitle : copy.connectAgentsTitle}</p>
      <p>{copy.enableOrInstall}</p>
      {firstOwn !== undefined && (
        <Button size="sm" variant="outline" onClick={() => openMachine(firstOwn)}>
          <Plus /> {firstOwn ? `Open ${model.nameOf(firstOwn)}` : `Open ${model.thisLabel}`}
        </Button>
      )}
    </div>
  ) : undefined;
  const addColumnConfig = {
    options: offered.map((p) => ({ harness: p.id, name: p.displayName })),
    onAdd: (harness: string) => setAddedColumns((cur) => (cur.includes(harness) ? cur : [...cur, harness])),
  };
  const addRowConfig = {
    open: addingMachine,
    onToggle: () => setAddingMachine((v) => !v),
    content: <BringAgentsIn
      spaceId={spaceId}
      token={token}
      userId={currentUserId}
      surface="agents"
      another
    />,
  };
  const catalogError = paneActive && catalog.isError && (
    <ErrorNotice
      error={catalog.error}
      action="Couldn't load the agent list"
      onRetry={() => void catalog.refetch()}
      className={statusInkClass("alert", "text-sm")}
    />
  );

  const chosenRow = view === "agents" ? rows.find((r) => r.id === selectedAgentId) : undefined;
  const chosenGroup = view === "agents" && !chosenRow ? groups.find((g) => agentHarnessSelectionId(g.harness) === selectedAgentId) : undefined;
  const awaitingAgent = view === "agents" && Boolean(selectedAgentId) && !chosenRow && !chosenGroup && loading;
  const showsOverview = view === "status" || (view === "agents" && !chosenRow && !chosenGroup && !awaitingAgent)
    || (!phone && view === "machines" && !selectedMachineId);
  const back = phone ? undefined : () => onChangeView("status");

  const notices = (
    <>
      {error && <p role="alert" className="mb-4 text-xs font-medium text-destructive">{error}</p>}
      {model.identityUnavailable && (
        <p role="status" className="mb-4 text-xs text-muted-foreground">
          Update xMatrix to identify this computer and show its controls on the registered Machine.
        </p>
      )}
    </>
  );

  const page = awaitingAgent ? (
    <ToolDetailSkeleton label="Loading agent" context="Agent" backLabel="Agents" backAlways={!phone} />
  ) : view === "agents" ? (
    <AgentPaper
      spaceId={spaceId}
      token={token}
      currentUserId={currentUserId}
      chosen={chosenRow}
      group={chosenGroup}
      now={now}
      working={status.workingInstanceIds}
      fleet={fleet}
      conversationTitle={conversationTitle}
      machineOf={machineOf}
      backAlways={!phone}
      onBack={back ?? (() => selectAgent(null))}
      onRefetch={() => catalog.refetch()}
      onOpenMachine={openMachine}
      onOpenConversation={onOpenConversation}
    />
  ) : (
    <MachinePaper model={model} edits={edits} select={selectMachine} loading={false} token={token}
      spaceId={spaceId ?? undefined} thisMachine={thisMachine} backAlways={!phone} onBack={back}
      agentOn={(machine, harness) => {
        const r = rowOn(machine, harness);
        return r && { state: r.activity.state, line: rowLine(r), usage: r.usage };
      }}
      onOpenAgent={(machine, harness) => {
        const r = rowOn(machine, harness);
        if (r) onChangeView("agents", r.id);
      }} />
  );

  if (phone) {
    const open = view === "agents" ? Boolean(chosenRow || chosenGroup || awaitingAgent) : onMachines ? Boolean(selectedMachineId) : false;
    const list = (
      <ToolList title="Agents">
        <div className={MOBILE_FLEET_LIST_CONTAINER_CLASS}>
          {setup ? bringIn : (
            <div className="space-y-4">
              {notices}{catalogError}{turnOn}
              {mobileRows.length === 0 ? (loading
                ? <MobileAvatarMatrixSkeleton label="Loading machines and agents" />
                : <p className="text-sm text-muted-foreground">{ready ? "No machines yet." : "Choose a Space to see its machines and agents."}</p>)
                : <MobileAvatarMatrix
                  columns={columns}
                  rows={mobileRows}
                  ownMachineCount={model.ordered.length}
                  attentionCount={attentionCount}
                  workingCount={status.workingCount}
                  selected={cell}
                  onSelect={setCell}
                  editors={editors}
                  addColumn={addColumnConfig}
                  addRow={addRowConfig}
                />}
            </div>
          )}
        </div>
      </ToolList>
    );
    return <ToolSplit label="Agents" open={open} list={list} detail={showsOverview ? null : page} />;
  }

  if (!showsOverview) return <ToolSheet label="Agents">{page}</ToolSheet>;
  return (
    <ToolSheet label="Agents">
      <ToolPaperScroll full>
        {setup ? (
          <div className="mx-auto max-w-3xl">
            <h1 className={cn("mb-6", FLEET_HERO_TITLE_CLASS)}>System Overview</h1>
            {bringIn}
          </div>
        ) : (
          <>
            {notices}
            <FleetOverview
              status={status}
              loading={loading && matrixRows.length === 0}
              attention={[]}
              note={attentionNote}
            >
              {catalogError}{turnOn}
              <section aria-label="Machines and agents" className="space-y-4">
                {matrixRows.length === 0 ? (loading
                  ? <FleetMatrixSkeleton label="Loading machines and agents" />
                  : <p className="text-sm text-muted-foreground">{ready ? "No machines yet." : "Choose a Space to see its machines and agents."}</p>)
                  : loading && columns.length === 0
                    ? <FleetMatrixSkeleton label="Loading machines and agents" knownRows={matrixRows} />
                    : <FleetMatrix
                      columns={columns}
                      rows={matrixRows}
                      selected={cell}
                      onSelect={setCell}
                      editors={editors}
                      addColumn={addColumnConfig}
                      addRow={addRowConfig}
                    />}
                {matrixRows.length > 0 && columns.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground/80">
                    <span>Choose a cell to edit.</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="size-2 shrink-0 rounded-full border border-current"
                        aria-hidden="true"
                      />
                      <span className="font-medium text-foreground/70">Off</span>
                      <span>installed, off in this Space</span>
                    </span>
                    <span className="inline-flex items-center gap-1"><Plus
                      className="size-3 shrink-0"
                      aria-hidden="true"
                    /><span>not installed</span></span>
                    <span className="inline-flex items-center gap-1"><span
                      className="font-medium text-foreground/70"
                      aria-hidden="true"
                    >—</span><span>cannot run there</span></span>
                    <span className="text-muted-foreground/65">Use + after the last column to add an agent.</span>
                  </div>
                )}
              </section>
            </FleetOverview>
          </>
        )}
      </ToolPaperScroll>
    </ToolSheet>
  );
}
