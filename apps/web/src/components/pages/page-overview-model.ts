import {
  pomFindResultAgentIndex,
  pomFindSuggestedActionsIndex,
  pomNormalizeSystemMachine,
  pomPlanPhoneSummary,
  pomVisibleHarnessesCount,
} from "#mbt/cache_history_models";
import {
  encodeMbtSentinelJson,
  PAGE_BRIEFING_WINDOWS,
  pageBriefingWindow,
  unshieldLoneSurrogatesInValue,
  type ChannelSnapshot,
  type LiveOverviewDigest,
  type PageBriefing,
  type PageBriefingCall,
  type PageBriefingRead,
  type PageBriefingTone,
  type PageBriefingWindowKey,
  type PageOverview,
  type PageResult,
  type SpaceLiveOverviewRead,
} from "@xmatrix/protocol";
import {
  overviewAttentionKeyJson,
  overviewBriefingDiscussionPlanJson,
  overviewCanShowLiveControl,
  overviewChangesIndicesJson,
  overviewDigestSignalsJson,
  overviewIsVirtualPageId,
  overviewKeptOrderJson,
  overviewListsIndicesJson,
  overviewNeedsByAgeIndicesJson,
  overviewNeedsOrderJson,
  overviewRankLiveFlowCandidatesJson,
  overviewResultKey,
  overviewSeenThroughIndex,
  overviewSystemCellAttention as mbtOverviewSystemCellAttention,
  overviewSystemHarnessShortName as mbtOverviewSystemHarnessShortName,
  overviewSystemStatusJson,
  overviewSystemVisibleMachinesIndicesJson,
  overviewTreeKey as mbtOverviewTreeKey,
  overviewWaitsIndicesJson,
} from "#mbt/ui_models";
import { discussionQuote, discussionTitle, type DiscussionQuote } from "../dashboard/selection-discussion";

export const OVERVIEW_PAGE_ID = "overview";
export const OVERVIEW_TITLE = "Overview";

export const DREAM_PAGE_ID = "dream";
export const DREAM_TITLE = "Memory Dream";

export function isVirtualPageId(pageId: string | null | undefined): boolean {
  return overviewIsVirtualPageId(pageId ?? undefined);
}

export const OVERVIEW_AWAY_LABEL = "While you were away";

export const resultKey = (result: Pick<PageResult, "pageId" | "revision">) =>
  overviewResultKey(result.pageId, result.revision);

export interface OverviewLists {
  problems: PageResult[];
  moving: Array<{ result: PageResult; conversationId: string }>;
}

export function overviewLists(overview: PageOverview): OverviewLists {
  const plan = unshieldLoneSurrogatesInValue(
    JSON.parse(
      overviewListsIndicesJson(
        encodeMbtSentinelJson(
          overview.results.map((r) => ({ pageId: r.pageId, revision: r.revision, kind: r.kind })),
        ),
        encodeMbtSentinelJson(overview.handled),
      ),
    ) as { problemIndices: number[]; moving: Array<{ index: number; conversationId: string }> },
  );
  return {
    problems: plan.problemIndices.map((idx) => overview.results[idx]!),
    moving: plan.moving.map((m) => ({
      result: overview.results[m.index]!,
      conversationId: m.conversationId,
    })),
  };
}

export interface OverviewWindow {
  key: PageBriefingWindowKey;
  from: string;
  to: string;
}

export function overviewWindows(now: Date): OverviewWindow[] {
  return PAGE_BRIEFING_WINDOWS.map(({ key }) => ({ key, ...pageBriefingWindow(now.getTime(), key) }));
}

export interface OverviewChange<Page> {
  page: Page;
  at: string;
  fresh: boolean;
}

export function overviewChanges<Page extends { updatedAt: string }>(
  pages: readonly Page[],
  overview: Pick<PageOverview, "seenAt">,
  now: Date,
): OverviewChange<Page>[] {
  const seenMs = overview.seenAt ? Date.parse(overview.seenAt) : Number.NaN;
  const plan = JSON.parse(
    overviewChangesIndicesJson(
      pages.map((p) => Date.parse(p.updatedAt)),
      Boolean(overview.seenAt) && Number.isFinite(seenMs),
      Number.isFinite(seenMs) ? seenMs : 0,
      now.getTime(),
    ),
  ) as Array<{ index: number; fresh: boolean }>;
  return plan.map(({ index, fresh }) => {
    const page = pages[index]!;
    return { page, at: page.updatedAt, fresh };
  });
}

export function overviewSeenThrough(
  seenAt: string | null,
  shown: readonly Pick<PageResult, "createdAt">[],
): string | null {
  const seenMs = seenAt ? Date.parse(seenAt) : Number.NaN;
  const idx = overviewSeenThroughIndex(
    Boolean(seenAt) && Number.isFinite(seenMs),
    Number.isFinite(seenMs) ? seenMs : 0,
    shown.map((r) => Date.parse(r.createdAt)),
  );
  return idx >= 0 ? shown[idx]!.createdAt : null;
}

export function overviewNeedsByAge<Need extends { at: string }>(
  needs: readonly Need[],
  now: Date,
): { recent: Need[]; older: Need[] } {
  const plan = JSON.parse(
    overviewNeedsByAgeIndicesJson(
      needs.map((n) => Date.parse(n.at)),
      now.getTime(),
    ),
  ) as { recent: number[]; older: number[] };
  return {
    recent: plan.recent.map((idx) => needs[idx]!),
    older: plan.older.map((idx) => needs[idx]!),
  };
}

export interface OverviewHandled<Item> {
  item: Item;
  after: string | null;
}

export function overviewKept<Item>(
  current: readonly Item[],
  keyOf: (item: Item) => string,
  handled: ReadonlyMap<string, OverviewHandled<Item>>,
): Item[] {
  const handledEntries = [...handled.entries()];
  const plan = JSON.parse(
    overviewKeptOrderJson(
      current.map(keyOf),
      handledEntries.map(([key]) => key),
      handledEntries.map(([, entry]) => entry.after ?? undefined),
    ),
  ) as Array<{ source: "current" | "handled"; index: number }>;
  return plan.map((entry) =>
    entry.source === "current" ? current[entry.index]! : handledEntries[entry.index]![1].item,
  );
}

export interface OverviewWaitSource {
  id: string;
  attention?: {
    unreadAttentionCount?: number;
    lastMessageId?: string;
    lastAttentionAt?: string;
    lastMessage?: { sentAt?: string } | null;
  } | null;
}

export type OverviewNeed<Request, Channel> = { key: string; at: string } & (
  | { kind: "request"; request: Request }
  | { kind: "wait"; channel: Channel }
);

export function overviewNeeds<
  Request extends { deliveredAt: string; card: { ref: string } },
  Channel extends OverviewWaitSource,
>(requests: readonly Request[], waits: readonly Channel[]): OverviewNeed<Request, Channel>[] {
  const waitAts = waits.map(
    (ch) => ch.attention?.lastMessage?.sentAt ?? ch.attention?.lastAttentionAt ?? "",
  );
  const plan = unshieldLoneSurrogatesInValue(
    JSON.parse(
      overviewNeedsOrderJson(
        requests.map((r) => r.card.ref),
        requests.map((r) => r.deliveredAt),
        requests.map((r) => Date.parse(r.deliveredAt) || 0),
        waits.map((c) => c.id),
        waitAts,
        waitAts.map((at) => Date.parse(at) || 0),
      ),
    ) as Array<{ kind: "request" | "wait"; index: number; key: string; at: string }>,
  );
  return plan.map((entry) =>
    entry.kind === "request"
      ? { kind: "request", key: entry.key, at: entry.at, request: requests[entry.index]! }
      : { kind: "wait", key: entry.key, at: entry.at, channel: waits[entry.index]! },
  );
}

function encodeOverviewChannels(channels: readonly OverviewWaitSource[]): string {
  return encodeMbtSentinelJson(
    channels.map((ch) => ({
      id: ch.id,
      attention: ch.attention
        ? {
            unreadAttentionCount: ch.attention.unreadAttentionCount,
            lastMessageId: ch.attention.lastMessageId,
          }
        : null,
    })),
  );
}

export function overviewWaits<Channel extends OverviewWaitSource>(
  channels: readonly Channel[],
  requests: ReadonlyArray<{ channelId: string; messageId: string }>,
): Channel[] {
  const indices = JSON.parse(
    overviewWaitsIndicesJson(encodeOverviewChannels(channels), encodeMbtSentinelJson(requests)),
  ) as number[];
  return indices.map((idx) => channels[idx]!);
}

export function overviewAttentionKey(channels: readonly OverviewWaitSource[]): string {
  return unshieldLoneSurrogatesInValue(overviewAttentionKeyJson(encodeOverviewChannels(channels)));
}

export function resultAgent(result: Pick<PageResult, "authors">): string | null {
  const idx = pomFindResultAgentIndex(result.authors.map((a) => a.kind));
  return idx >= 0 ? result.authors[idx]!.label : null;
}

export interface OverviewDigestSignal {
  key: string;
  kind: "problem" | "need" | "change";
  text: string;
}

export function overviewDigestSignals(
  input: {
    problems: ReadonlyArray<Pick<PageResult, "pageId" | "revision" | "text">>;
    needs: ReadonlyArray<{ key: string; text: string }>;
    changes: ReadonlyArray<{
      page: { pageId: string; title: string; summary?: { text: string } | null };
      fresh: boolean;
    }>;
  },
  limit = 2,
): OverviewDigestSignal[] {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(overviewDigestSignalsJson(encodeMbtSentinelJson(input), limit)) as OverviewDigestSignal[],
  );
}

export function overviewTreeKey(
  pages: ReadonlyArray<{ headRevision: number; summary?: { revision: number } | null }>,
): string {
  return mbtOverviewTreeKey(
    pages.map((p) => p.headRevision),
    pages.map((p) => p.summary?.revision ?? 0),
  );
}

export interface BriefingDiscussionInput {
  readonly quote: string;
  readonly windowLabel: string;
  readonly partLabel?: string | null;
  readonly pageIds: readonly string[];
  readonly readablePageIds: ReadonlySet<string>;
  readonly restricted: (pageId: string) => boolean;
  readonly overviewUrl: string;
}

export interface BriefingDiscussionTarget {
  readonly name: string;
  readonly pageId?: string;
  readonly pageIds: readonly string[];
  readonly restricted: boolean;
  readonly quote: DiscussionQuote;
  readonly autoName: true;
}

export function overviewBriefingDiscussion(
  input: BriefingDiscussionInput,
): BriefingDiscussionTarget {
  const plan = unshieldLoneSurrogatesInValue(
    JSON.parse(
      overviewBriefingDiscussionPlanJson(
        input.windowLabel,
        input.partLabel ?? undefined,
        input.pageIds,
        [...input.readablePageIds],
      ),
    ) as { label: string; pageIds: string[] },
  );
  return {
    name: discussionTitle(input.quote),
    ...(plan.pageIds[0] ? { pageId: plan.pageIds[0] } : {}),
    pageIds: plan.pageIds,
    restricted: plan.pageIds.some((id) => input.restricted(id)),
    quote: discussionQuote(input.quote, { label: plan.label, href: input.overviewUrl }, false),
    autoName: true,
  };
}

export interface OverviewSuggestedActions {
  readonly windowKey: PageBriefingWindowKey;
  readonly windowLabel: string;
  readonly calls: readonly PageBriefingCall[];
}

export function overviewSuggestedActions(
  stretches: ReadonlyArray<{
    key: PageBriefingWindowKey;
    label: string;
    read: PageBriefingRead | undefined;
  }>,
): OverviewSuggestedActions | null {
  const idx = pomFindSuggestedActionsIndex(
    stretches.map((s) => s.read?.state === "written"),
    stretches.map((s) => (s.read?.state === "written" ? s.read.briefing.calls.length : 0)),
  );
  if (idx < 0) return null;
  const stretch = stretches[idx]!;
  return {
    windowKey: stretch.key,
    windowLabel: stretch.label,
    calls: (stretch.read as Extract<PageBriefingRead, { state: "written" }>).briefing.calls,
  };
}

export type OverviewSystemCellKind = "working" | "attention" | "ready" | "paused" | "absent";

export interface OverviewSystemCell {
  readonly kind: OverviewSystemCellKind;
  readonly label: string | null;
  readonly usagePercent?: number;
  readonly usageHigh?: boolean;
  readonly working: number;
  readonly detail?: string;
  readonly agentId?: string;
}

export interface OverviewSystemMachine {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  readonly stalled?: boolean;
  readonly working: number;
  readonly loadAlert?: string;
  readonly pausedAgents?: number;
  readonly cells?: Readonly<Record<string, OverviewSystemCell>>;
}

export interface OverviewSystemRegistrationInput {
  readonly id: string;
  readonly harness: string;
  readonly machineId: string;
  readonly machineName: string;
  readonly online: boolean;
  readonly state: "running" | "paused" | "attention" | "offline";
  readonly working: number;
  readonly attentionBrief?: string;
  readonly detail?: string;
  readonly usagePercent?: number;
  readonly usageHigh?: boolean;
}

export interface OverviewSystemStatus {
  readonly onlineMachines: number;
  readonly totalMachines: number;
  readonly workingAgents: number;
  readonly busyMachines: number;
  readonly attentionCount: number;
  readonly harnesses: readonly string[];
  readonly machines: readonly OverviewSystemMachine[];
  readonly onOpenFleet?: () => void;
  readonly onOpenMachine?: (machineId: string) => void;
  readonly onOpenAgent?: (selectionId: string) => void;
}

export function overviewSystemHarnessShortName(harness: string): string {
  return mbtOverviewSystemHarnessShortName(harness);
}

/** @testonly */
export function overviewSystemCellAttention(brief: string): string {
  return mbtOverviewSystemCellAttention(brief);
}

const OVERVIEW_SYSTEM_MAX_HARNESSES = 4;
const OVERVIEW_SYSTEM_MAX_MACHINES = 6;

export function overviewSystemVisibleHarnesses(
  harnesses: readonly string[],
  limit = OVERVIEW_SYSTEM_MAX_HARNESSES,
): { readonly visible: readonly string[]; readonly hiddenCount: number } {
  const count = pomVisibleHarnessesCount(harnesses.length, limit);
  if (count.hiddenCount === 0) return { visible: harnesses, hiddenCount: 0 };
  return { visible: harnesses.slice(0, count.visibleCount), hiddenCount: count.hiddenCount };
}

export function overviewSystemVisibleMachines(
  machines: readonly OverviewSystemMachine[],
  limit = OVERVIEW_SYSTEM_MAX_MACHINES,
): { readonly visible: readonly OverviewSystemMachine[]; readonly hiddenCount: number } {
  if (machines.length <= limit) return { visible: machines, hiddenCount: 0 };
  const indices = JSON.parse(
    overviewSystemVisibleMachinesIndicesJson(encodeMbtSentinelJson(machines), limit),
  ) as number[];
  return {
    visible: indices.map((idx) => machines[idx]!),
    hiddenCount: machines.length - limit,
  };
}

export function overviewSystemStatus<
  M extends {
    id: string;
    machineId?: string;
    name: string;
    status: "online" | "offline";
    activeRuns?: number;
  },
>(input: {
  machines: readonly M[];
  workingOn: (machine: M) => number | undefined;
  workingAgents: number;
  busyMachines: number;
  stalledMachine?: (machine: M) => boolean;
  loadAlertOf?: (machine: M) => string | undefined;
  registrations?: readonly OverviewSystemRegistrationInput[];
  onOpenFleet?: () => void;
  onOpenMachine?: (machineId: string) => void;
  onOpenAgent?: (selectionId: string) => void;
}): OverviewSystemStatus | null {
  const payload = {
    machines: input.machines.map((machine) => {
      const online = machine.status === "online";
      const workingVal = online ? input.workingOn(machine) : undefined;
      const loadAlertVal = online ? input.loadAlertOf?.(machine) : undefined;
      const norm = pomNormalizeSystemMachine(
        online,
        online && Boolean(input.stalledMachine?.(machine)),
        workingVal !== undefined,
        workingVal ?? 0,
        machine.activeRuns ?? 0,
        loadAlertVal !== undefined,
      );
      return {
        id: machine.machineId ?? machine.id,
        name: machine.name,
        online: norm.online,
        stalled: norm.stalled,
        working: norm.working,
        loadAlert: norm.includeLoadAlert ? loadAlertVal : undefined,
      };
    }),
    registrations: input.registrations ?? [],
    workingAgents: input.workingAgents,
    busyMachines: input.busyMachines,
  };
  const raw = overviewSystemStatusJson(encodeMbtSentinelJson(payload));
  if (raw === undefined) return null;
  const parsed = unshieldLoneSurrogatesInValue(
    JSON.parse(raw) as Omit<OverviewSystemStatus, "onOpenFleet" | "onOpenMachine" | "onOpenAgent">,
  );
  return {
    ...parsed,
    ...(input.onOpenFleet ? { onOpenFleet: input.onOpenFleet } : {}),
    ...(input.onOpenMachine ? { onOpenMachine: input.onOpenMachine } : {}),
    ...(input.onOpenAgent ? { onOpenAgent: input.onOpenAgent } : {}),
  };
}

export interface OverviewPhoneSummary {
  readonly source: "live" | "briefing";
  readonly label: string;
  readonly lead: string | null;
  readonly items: ReadonlyArray<{
    readonly topic: string;
    readonly tone: PageBriefingTone;
    readonly figures: readonly string[];
    readonly body: string;
  }>;
  readonly notes: ReadonlyArray<{ readonly label: string | null; readonly text: string }>;
  readonly topCallTitle: string | null;
  readonly writtenAt: string;
  readonly updating: boolean;
}

export function overviewPhoneSummary(
  liveOverview: Pick<SpaceLiveOverviewRead, "enabled" | "digest"> | null | undefined,
  briefing: {
    readonly label: string;
    readonly briefing: PageBriefing;
    readonly behind?: "writing" | "waiting";
  } | null,
): OverviewPhoneSummary | null {
  const plan = pomPlanPhoneSummary(
    Boolean(liveOverview?.enabled && liveOverview.digest),
    Boolean(briefing),
    briefing ? briefing.briefing.calls.map((c) => c.urgency) : [],
    briefing?.behind ?? "",
  );
  if (plan.source === "live" && liveOverview?.digest) {
    const digest: LiveOverviewDigest = liveOverview.digest;
    return {
      source: "live",
      label: "Live Overview",
      lead: digest.lead,
      items: digest.items,
      notes: [],
      topCallTitle: digest.topCall?.title ?? null,
      writtenAt: digest.updatedAt,
      updating: false,
    };
  }
  if (plan.source !== "briefing" || !briefing) return null;
  const topCall = plan.topCallIndex >= 0 ? briefing.briefing.calls[plan.topCallIndex] ?? null : null;
  return {
    source: "briefing",
    label: briefing.label,
    lead: briefing.briefing.lead,
    items: briefing.briefing.items,
    notes: briefing.briefing.notes,
    topCallTitle: topCall?.title ?? null,
    writtenAt: briefing.briefing.writtenAt,
    updating: plan.updating,
  };
}

export function canShowLiveOverviewControl(input: {
  readonly liveOverview: Pick<SpaceLiveOverviewRead, "canManage" | "enabled" | "channelId"> | null | undefined;
  readonly hostname?: string | null;
}): boolean {
  return overviewCanShowLiveControl(
    Boolean(input.liveOverview?.canManage),
    Boolean(input.liveOverview?.enabled),
    Boolean(input.liveOverview?.channelId),
    input.hostname ?? undefined,
  );
}

export function rankLiveOverviewFlowCandidates(
  channels: readonly ChannelSnapshot[],
  spaceId: string,
  boundChannelId: string | null,
): ChannelSnapshot[] {
  const indices = JSON.parse(
    overviewRankLiveFlowCandidatesJson(
      encodeMbtSentinelJson(
        channels.map((ch) => ({
          id: ch.id,
          spaceId: ch.spaceId,
          mode: ch.mode,
          name: ch.name ?? "",
          createdBy: ch.metadata?.createdBy ?? "",
          updatedAtMs: Date.parse(ch.updatedAt || "") || 0,
        })),
      ),
      spaceId,
      boundChannelId ?? undefined,
    ),
  ) as number[];
  return indices.map((idx) => channels[idx]!);
}
