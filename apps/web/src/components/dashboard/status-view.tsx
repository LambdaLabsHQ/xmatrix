"use client";

import { ChevronRight } from "lucide-react";
import { useCallback, useMemo, type ReactNode } from "react";
import {
  type AgentCapabilitySummary,
  type LiveChannel,
  type ObservabilityEvent,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

import { cn } from "@/lib/utils";
import { statusInkClass } from "@/components/ui/status-tone";

import { SkeletonBar } from "./content-skeleton";
import { Face } from "./face";
import { FLEET_HERO_CLASS, FLEET_HERO_SUMMARY_CLASS, FLEET_HERO_TITLE_CLASS } from "./fleet-matrix-frames";
import { MachineGlyph } from "./machine-glyph";
import { registrationListed } from "./my-agents-registrations";
import { ToolDetailSection } from "./tool-split";
import { channelWorkInHand } from "./workspace-shell-chrome";
import { useLiveChannelsSelection } from "./realtime-channels";
import type { MachineSummary } from "./workspace-shell-helpers";

function sameIdSet(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  if (left.size !== right.size) return false;
  for (const id of left) if (!right.has(id)) return false;
  return true;
}

/** What the Space is doing now, counted once for the list and the overview beside it. */
export function useFleetStatus({ catalog, machines, channels, events, active = true }: {
  catalog: { capabilities: AgentCapabilitySummary[] } | undefined;
  machines: MachineSummary[];
  channels: readonly ChannelSnapshot[];
  events: ObservabilityEvent[];
  active?: boolean;
}) {
  // Working is an Instance with work in hand in some conversation: a live
  // process waiting for its next message runs but does not work.
  // The list copies hold no Instances: work in hand is read from the live Channels,
  // projected down to working instance IDs so activity text never re-renders the view.
  const listedIds = useMemo(() => new Set(channels.map((channel) => channel.id)), [channels]);
  const selectWorking = useCallback((liveChannels: readonly LiveChannel[]): ReadonlySet<string> => {
    const ids = new Set<string>();
    for (const channel of liveChannels) {
      if (!listedIds.has(channel.id)) continue;
      for (const work of channelWorkInHand(channel, events)) ids.add(work.instance.id);
    }
    return ids;
  }, [listedIds, events]);
  const working = useLiveChannelsSelection(selectWorking, sameIdSet, active);

  // What works on a Machine is the work in hand of the registrations on it.
  const registrations = useMemo(
    () => (catalog?.capabilities ?? []).flatMap((group) => group.locations.filter(registrationListed)),
    [catalog],
  );
  const workingOn = useCallback((machine: MachineSummary): number | undefined => {
    // Active Runs count idle processes too; without the catalog nothing says who works.
    if (!catalog) return undefined;
    return registrations
      .filter((registration) => machine.machineId ? registration.key.machineId === machine.machineId
        : registration.machineName === machine.name)
      .reduce((sum, registration) => sum + (registration.live?.running.filter((instance) => working.has(instance.instanceId)).length ?? 0), 0);
  }, [catalog, registrations, working]);
  const up = machines.filter((machine) => machine.status === "online");
  const busy = up.filter((machine) => (workingOn(machine) ?? machine.activeRuns ?? 0) > 0).length;
  const workingCount = catalog
    ? registrations.reduce((sum, registration) => sum + (registration.live?.running.filter((instance) => working.has(instance.instanceId)).length ?? 0), 0)
    : up.reduce((sum, machine) => sum + (machine.activeRuns ?? 0), 0);
  return { online: up.length, machineCount: machines.length, busy, workingCount, workingInstanceIds: working, workingOn };
}

export type FleetStatus = ReturnType<typeof useFleetStatus>;

/** One line of the overview that opens what it names: something waiting on its owner. */
export type FleetOverviewLine = {
  key: string;
  /** The agent it is about; a line about a Machine alone has none. */
  harness?: string;
  title: string;
  line: string;
  onOpen: () => void;
};

/**
 * The head of the Agents destination: how many agents are working and what
 * waits on a person. What follows it says each machine and agent once: the
 * matrix on a desktop, the agents across their machines above the list on a
 * phone.
 */
export function FleetOverview({ title = "System Overview", status, attention, note, loading = false, children }: {
  title?: string;
  status: FleetStatus;
  /** Said after the count's own line: what waits on a person, where no list of it follows. */
  note?: ReactNode;
  /** What cannot take work until someone acts: signed out, out of quota, unconfirmed access, a machine not answering. */
  attention: FleetOverviewLine[];
  /** While the Space's machines and agents are still arriving, hold the summary line's height without guessing counts. */
  loading?: boolean;
  children?: ReactNode;
}) {
  const { online, busy, workingCount } = status;
  return (
    <>
      <header className={FLEET_HERO_CLASS} data-testid="status-hero">
        <h1 className={FLEET_HERO_TITLE_CLASS}>{title}</h1>
        <p className={FLEET_HERO_SUMMARY_CLASS}>
          {loading ? <SkeletonBar width="11rem" /> : (
            <>
              <span className={cn("tabular-nums", workingCount > 0 ? "font-semibold text-foreground" : "font-medium text-foreground/80")}
                data-testid="status-working">{workingCount}</span>{" "}
              <span className={workingCount > 0 ? "font-medium text-foreground" : undefined}>
                {workingCount === 1 ? "agent working" : "agents working"}
              </span>
              {workingCount > 0 && " "}
              <span data-testid="status-summary">
                {workingCount > 0 ? `on ${busy} ${busy === 1 ? "machine" : "machines"}`
                  : online > 0 ? null : " · No machine online"}
                {note}
              </span>
            </>
          )}
        </p>
      </header>

      <div className="space-y-6">
        {attention.length > 0 && (
          <ToolDetailSection title={`Needs attention · ${attention.length}`}>
            <ul className="app-tool-lines">
              {attention.map((item) => (
                <li key={item.key}>
                  <button type="button" onClick={item.onOpen} data-testid="status-attention"
                    className="flex w-full min-w-0 items-center gap-3 py-2 text-left text-sm">
                    {item.harness
                      ? <Face of={{ kind: "agent", name: item.harness, harness: item.harness }} size="xs" showKindBadge={false} className="shrink-0" />
                      : <span className="app-tool-state-icon flex size-5 shrink-0 items-center justify-center" data-state="attention" aria-hidden="true">
                        <MachineGlyph os="unknown" className="size-4" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{item.title}</span>
                      <span className={cn("block truncate text-xs", statusInkClass("attention"))}>{item.line}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </ToolDetailSection>
        )}
        {children}
      </div>
    </>
  );
}

/** One agent over every machine it runs on: how many of it work, on how many machines, and what the rest are doing. */
export type FleetRuntime = { harness: string; working: number; busyMachines: number; ready: number; blocked: number; offline: number; total: number };

/** What a runtime's locations are doing, beyond the count of its working agents. */
export function runtimeLine(runtime: FleetRuntime): string {
  return [
    runtime.working > 0 ? `on ${runtime.busyMachines} ${runtime.busyMachines === 1 ? "machine" : "machines"}` : null,
    runtime.ready > 0 ? `${runtime.ready} ready` : null,
    runtime.blocked > 0 ? `${runtime.blocked} ${runtime.blocked === 1 ? "needs" : "need"} attention` : null,
    runtime.offline > 0 ? `${runtime.offline} offline` : null,
  ].filter(Boolean).join(" · ") || `${runtime.total} ${runtime.total === 1 ? "machine" : "machines"}`;
}
