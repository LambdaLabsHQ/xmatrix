import { PAGE_BRIEFING_WINDOWS, pageBriefingWindow, type ChannelSnapshot, type LiveOverviewDigest, type PageBriefing, type PageBriefingCall, type PageBriefingRead, type PageBriefingTone, type PageBriefingWindowKey, type PageOverview, type PageResult, type SpaceLiveOverviewRead } from "@xmatrix/protocol";
import { discussionQuote, discussionTitle, type DiscussionQuote } from "../dashboard/selection-discussion";

/**
 * The Overview (docs/design/pages-overview.md) as its view reads it: what
 * changed in the week, and what a reader has to handle. Kept apart from the
 * view so it can be checked without drawing anything.
 */

/** The Overview's place among a Space's pages: opened and linked as a page is, but it is not one. */
export const OVERVIEW_PAGE_ID = "overview";
export const OVERVIEW_TITLE = "Overview";

/** The Memory Dream board's place in Memory: opened and linked as a page is, without being a document page. */
export const DREAM_PAGE_ID = "dream";
export const DREAM_TITLE = "Memory Dream";

/** Non-document surfaces routed inside the Pages shell (`overview` and `dream`). */
export function isVirtualPageId(pageId: string | null | undefined): boolean {
  return pageId === OVERVIEW_PAGE_ID || pageId === DREAM_PAGE_ID;
}

/** The label over the Overview's row in the Pages list while something there is for the reader. */
export const OVERVIEW_AWAY_LABEL = "While you were away";

const DAY_MS = 24 * 60 * 60 * 1000;
/** As far back as the Overview looks: the week's changes, and what was asked within it. */
const WEEK_MS = 7 * DAY_MS;

export const resultKey = (result: Pick<PageResult, "pageId" | "revision">) => `${result.pageId}:${result.revision}`;

export interface OverviewLists {
  /** Problems the reader has neither answered nor checked off. */
  problems: PageResult[];
  /** Problems they answered, with the conversation they answered in: the answer comes back there. */
  moving: Array<{ result: PageResult; conversationId: string }>;
}

/** The problems among the week's results, each newest first: a problem waits until it is handled. */
export function overviewLists(overview: PageOverview): OverviewLists {
  const handled = new Map(overview.handled.map((mark) => [resultKey(mark), mark]));
  const lists: OverviewLists = { problems: [], moving: [] };
  for (const result of overview.results) {
    if (result.kind !== "problem") continue;
    const mark = handled.get(resultKey(result));
    if (!mark) lists.problems.push(result);
    else if (mark.conversationId) lists.moving.push({ result, conversationId: mark.conversationId });
  }
  return lists;
}

/** One of the Overview's stretches as of a moment: the last 24 hours, 7 days, 30 days or year. */
export interface OverviewWindow {
  key: PageBriefingWindowKey;
  from: string;
  to: string;
}

/**
 * The Overview's stretches, the narrowest first: a pyramid, each told whole as one briefing
 * (docs/design/pages-overview.md §2). They end at the close of the hour, so they are the same all that hour.
 */
export function overviewWindows(now: Date): OverviewWindow[] {
  return PAGE_BRIEFING_WINDOWS.map(({ key }) => ({ key, ...pageBriefingWindow(now.getTime(), key) }));
}

/** A page that changed in the week, as the Overview counts it. */
export interface OverviewChange<Page> {
  page: Page;
  /** When it last changed. */
  at: string;
  /** It changed after the reader last looked at the Overview. */
  fresh: boolean;
}

/**
 * The pages whose head moved within the week, the newest first: how many changed since the reader last
 * looked, and how far they have seen once they leave. What the changes come to is told by the day's
 * briefing, which the Hub writes from the changes themselves.
 */
export function overviewChanges<Page extends { updatedAt: string }>(pages: readonly Page[], overview: Pick<PageOverview, "seenAt">,
  now: Date): OverviewChange<Page>[] {
  const from = now.getTime() - WEEK_MS;
  const seen = overview.seenAt ? Date.parse(overview.seenAt) : Number.NEGATIVE_INFINITY;
  const changes: OverviewChange<Page>[] = [];
  for (const page of pages) {
    const time = Date.parse(page.updatedAt);
    if (time > from) changes.push({ page, at: page.updatedAt, fresh: time > seen });
  }
  return changes.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/**
 * How far the reader has now seen, once they leave: the newest of the results they were shown, when
 * that is past where they stood. Null when they were shown nothing newer.
 */
export function overviewSeenThrough(seenAt: string | null, shown: readonly Pick<PageResult, "createdAt">[]): string | null {
  let newest = seenAt ? Date.parse(seenAt) : Number.NEGATIVE_INFINITY;
  let through: string | null = null;
  for (const result of shown) {
    const at = Date.parse(result.createdAt);
    if (at > newest) { newest = at; through = result.createdAt; }
  }
  return through;
}

/**
 * What waits, by when it was asked: within the week the Overview covers, and before it. A request asked
 * without a deadline stays open until it is answered, so what was asked weeks ago can still wait; it is
 * kept apart, so it does not stand in front of the week. What has no time is taken as recent.
 */
export function overviewNeedsByAge<Need extends { at: string }>(needs: readonly Need[], now: Date): { recent: Need[]; older: Need[] } {
  const from = now.getTime() - WEEK_MS;
  const recent: Need[] = [], older: Need[] = [];
  for (const need of needs) (Date.parse(need.at) <= from ? older : recent).push(need);
  return { recent, older };
}

/** Something the reader handled on this visit: the item as it stood, and the key of the one it followed. */
export interface OverviewHandled<Item> { item: Item; after: string | null }

/**
 * A list as its reader works through it: what it holds now, with what they handled on this visit kept
 * where it stood after the list itself let it go. Nothing moves from under their hands.
 */
export function overviewKept<Item>(current: readonly Item[], keyOf: (item: Item) => string,
  handled: ReadonlyMap<string, OverviewHandled<Item>>): Item[] {
  const kept = [...current];
  for (const [key, { item, after }] of handled) {
    if (kept.some((other) => keyOf(other) === key)) continue;
    kept.splice(after === null ? 0 : kept.findIndex((other) => keyOf(other) === after) + 1, 0, item);
  }
  return kept;
}

/** A conversation whose declared wait is on the reader, as the conversation list knows it. */
export interface OverviewWaitSource {
  id: string;
  attention?: { unreadAttentionCount?: number; lastMessageId?: string; lastAttentionAt?: string;
    lastMessage?: { sentAt?: string } | null } | null;
}

/** Something that waits on the reader: a request they hold, or a conversation whose message waits on them. */
export type OverviewNeed<Request, Channel> = { key: string; at: string }
  & ({ kind: "request"; request: Request } | { kind: "wait"; channel: Channel });

/**
 * What waits on the reader as one list, the newest first: what was asked today leads what has gone
 * unanswered for weeks, and each carries when it was asked so the two are told apart.
 */
export function overviewNeeds<Request extends { deliveredAt: string; card: { ref: string } }, Channel extends OverviewWaitSource>(
  requests: readonly Request[], waits: readonly Channel[]): OverviewNeed<Request, Channel>[] {
  const needs: OverviewNeed<Request, Channel>[] = [
    ...requests.map((request) => ({ kind: "request" as const, key: `request:${request.card.ref}`, at: request.deliveredAt, request })),
    ...waits.map((channel) => ({ kind: "wait" as const, key: `wait:${channel.id}`,
      at: channel.attention?.lastMessage?.sentAt ?? channel.attention?.lastAttentionAt ?? "", channel })),
  ];
  const time = (need: { at: string }) => Date.parse(need.at) || 0;
  return needs.sort((a, b) => time(b) - time(a));
}

/**
 * The conversations that wait on the reader apart from the requests already listed: a request's card
 * is itself a wait in its conversation, and is not listed twice.
 */
export function overviewWaits<Channel extends OverviewWaitSource>(channels: readonly Channel[],
  requests: ReadonlyArray<{ channelId: string; messageId: string }>): Channel[] {
  return channels.filter((channel) => {
    const waiting = channel.attention?.unreadAttentionCount ?? 0;
    if (waiting <= 0) return false;
    const cards = requests.filter((request) => request.channelId === channel.id);
    return waiting > cards.length || !cards.some((card) => card.messageId === channel.attention?.lastMessageId);
  });
}

/** Changes whenever what waits on the reader in these conversations does: the list of their requests is read again then. */
export function overviewAttentionKey(channels: readonly OverviewWaitSource[]): string {
  return channels.filter((channel) => (channel.attention?.unreadAttentionCount ?? 0) > 0)
    .map((channel) => `${channel.id}:${channel.attention?.unreadAttentionCount}:${channel.attention?.lastMessageId ?? ""}`).join("|");
}

/** The Agent that made a change, as it is addressed (`claude:4`), when one did. */
export function resultAgent(result: Pick<PageResult, "authors">): string | null {
  return result.authors.find((author) => author.kind === "agent")?.label ?? null;
}

/** One concrete signal shown on a phone's Pages list when no briefing is written yet. */
export interface OverviewDigestSignal {
  key: string;
  kind: "problem" | "need" | "change";
  text: string;
}

/**
 * The highest-signal concrete items to surface directly on a phone when no briefing is written yet:
 * unhandled problems lead, then recent questions/waits asked this week, then pages that changed since
 * the reader last looked.
 */
export function overviewDigestSignals(input: {
  problems: ReadonlyArray<Pick<PageResult, "pageId" | "revision" | "text">>;
  needs: ReadonlyArray<{ key: string; text: string }>;
  changes: ReadonlyArray<{ page: { pageId: string; title: string; summary?: { text: string } | null }; fresh: boolean }>;
}, limit = 2): OverviewDigestSignal[] {
  const signals: OverviewDigestSignal[] = [];
  const push = (kind: OverviewDigestSignal["kind"], key: string, text: string) => {
    const clean = text.trim();
    if (!clean || signals.length >= limit) return;
    signals.push({ key, kind, text: clean });
  };
  for (const problem of input.problems) push("problem", `problem:${resultKey(problem)}`, problem.text);
  for (const need of input.needs) push("need", need.key, need.text);
  for (const change of input.changes) {
    if (!change.fresh) continue;
    const summary = change.page.summary?.text?.trim();
    push("change", `change:${change.page.pageId}`, summary ? `${change.page.title} — ${summary}` : change.page.title);
  }
  return signals;
}

/**
 * Changes whenever a page's head or its summary does. A result is written with its page's summary,
 * so the Overview is read again then: it rides the tree's refresh and has no clock of its own.
 */
export function overviewTreeKey(pages: ReadonlyArray<{ headRevision: number; summary?: { revision: number } | null }>): string {
  let heads = 0;
  let summaries = 0;
  for (const page of pages) {
    heads += page.headRevision;
    summaries += page.summary?.revision ?? 0;
  }
  return `${pages.length}:${heads}:${summaries}`;
}

/** Max cited pages automatically linked when starting a discussion from a briefing selection. */
const BRIEFING_DISCUSSION_MAX_PAGES = 3;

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

/**
 * Turns a text selection inside an Overview briefing into a real conversation started beside the Overview:
 * names it from the selected passage, seeds the composer with the passage and its Overview source label,
 * links only the readable pages cited by that part (capped to avoid linking whole-space briefings), and
 * closes the conversation whenever any linked page is restricted.
 */
export function overviewBriefingDiscussion(input: BriefingDiscussionInput): BriefingDiscussionTarget {
  const cleanWindow = input.windowLabel.trim();
  const cleanPart = input.partLabel?.trim() ?? "";
  const label = cleanPart
    ? `Overview · ${cleanWindow || "Briefing"} · ${cleanPart}`
    : cleanWindow ? `Overview · ${cleanWindow}` : "Overview";
  const linked = [...new Set(input.pageIds.map((id) => id.trim()).filter((id) => id && input.readablePageIds.has(id)))];
  const pageIds = linked.length <= BRIEFING_DISCUSSION_MAX_PAGES ? linked : [];
  return {
    name: discussionTitle(input.quote),
    ...(pageIds[0] ? { pageId: pageIds[0] } : {}),
    pageIds,
    restricted: pageIds.some((id) => input.restricted(id)),
    quote: discussionQuote(input.quote, { label, href: input.overviewUrl }, false),
    autoName: true,
  };
}

export interface OverviewSuggestedActions {
  readonly windowKey: PageBriefingWindowKey;
  readonly windowLabel: string;
  readonly calls: readonly PageBriefingCall[];
}

/**
 * Picks the freshest written briefing stretch that has suggested actions so the right-hand rail surfaces
 * them once instead of repeating a separate card inside the 24h, 7d, 30d, and year stretches.
 */
export function overviewSuggestedActions(
  stretches: ReadonlyArray<{ key: PageBriefingWindowKey; label: string; read: PageBriefingRead | undefined }>,
): OverviewSuggestedActions | null {
  for (const stretch of stretches) {
    if (stretch.read?.state !== "written") continue;
    if (stretch.read.briefing.calls.length > 0) {
      return { windowKey: stretch.key, windowLabel: stretch.label, calls: stretch.read.briefing.calls };
    }
  }
  return null;
}

export type OverviewSystemCellKind = "working" | "attention" | "ready" | "paused" | "absent";

export interface OverviewSystemCell {
  readonly kind: OverviewSystemCellKind;
  /** Short cell readout ("2 run", "Sign in", "Limit", "Ready", "Off", or null for absent). */
  readonly label: string | null;
  /** Tightest quota window used percent (0..100), when reported on an active agent. */
  readonly usagePercent?: number;
  /** True when the tightest quota reading is strained (>= 70%). */
  readonly usageHigh?: boolean;
  /** Active working instance count for this machine × harness cell. */
  readonly working: number;
  /** Human-readable detail for hover tooltip and screen readers. */
  readonly detail?: string;
  /** Agent registration id opened when the cell is clicked. */
  readonly agentId?: string;
}

export interface OverviewSystemMachine {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  readonly stalled?: boolean;
  readonly working: number;
  /** Strained machine load label (e.g. "CPU 84%"), shown only when >= 70%. */
  readonly loadAlert?: string;
  /** Number of enabled Space registrations paused while this machine is offline. */
  readonly pausedAgents?: number;
  /** Per-harness cell state for each harness in `harnesses`. */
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
  /** Short attention brief (mapped through `overviewSystemCellAttention`). */
  readonly attentionBrief?: string;
  /** Full detail text for hover tooltip / aria-label. */
  readonly detail?: string;
  /** Tightest quota window used percent (0..100), when reported. */
  readonly usagePercent?: number;
  /** True when the tightest quota reading is strained (>= 70%). */
  readonly usageHigh?: boolean;
}

export interface OverviewSystemStatus {
  readonly onlineMachines: number;
  readonly totalMachines: number;
  readonly workingAgents: number;
  readonly busyMachines: number;
  /** Total agent cells needing attention plus unresponsive online machines. */
  readonly attentionCount: number;
  /** Ordered harness columns for the compact paper mini matrix. */
  readonly harnesses: readonly string[];
  readonly machines: readonly OverviewSystemMachine[];
  readonly onOpenFleet?: () => void;
  readonly onOpenMachine?: (machineId: string) => void;
  readonly onOpenAgent?: (selectionId: string) => void;
}

const OVERVIEW_SYSTEM_HARNESS_SHORT: Record<string, string> = {
  antigravity: "agy",
  opencode: "ocode",
  commandcode: "cmd",
  codebuddy: "buddy",
};

/** Compact column label under a harness icon in the Overview mini matrix. */
export function overviewSystemHarnessShortName(harness: string): string {
  return OVERVIEW_SYSTEM_HARNESS_SHORT[harness.toLowerCase()] ?? harness;
}

/** Short paper-cell wording for an agent registration that waits on its owner (matches FleetMatrix). */
export function overviewSystemCellAttention(brief: string): string {
  if (brief === "Not installed on this machine") return "Install";
  if (brief === "Not available on this machine") return "N/A";
  if (brief === "Not signed in") return "Sign in";
  if (brief.startsWith("Too old")) return "Update";
  if (brief === "Not set up on its machine") return "Set up";
  if (brief === "Out of quota · window unavailable") return "Limit";
  if (brief === "Out of balance") return "Balance";
  if (brief === "Provider refusing requests") return "Refused";
  if (brief.endsWith(" limit reached")) return "Limit";
  return brief;
}

const OVERVIEW_SYSTEM_MAX_HARNESSES = 4;
const OVERVIEW_SYSTEM_MAX_MACHINES = 6;

/** Selects up to `limit` harnesses already ordered by live activity, attention, and footprint. */
export function overviewSystemVisibleHarnesses(
  harnesses: readonly string[],
  limit = OVERVIEW_SYSTEM_MAX_HARNESSES,
): { readonly visible: readonly string[]; readonly hiddenCount: number } {
  if (harnesses.length <= limit) return { visible: harnesses, hiddenCount: 0 };
  return { visible: harnesses.slice(0, limit), hiddenCount: harnesses.length - limit };
}

/**
 * Selects up to `limit` machines for the compact card without burying working,
 * attention, or offline machines behind "+N more". Preserves visual row order.
 */
export function overviewSystemVisibleMachines(
  machines: readonly OverviewSystemMachine[],
  limit = OVERVIEW_SYSTEM_MAX_MACHINES,
): { readonly visible: readonly OverviewSystemMachine[]; readonly hiddenCount: number } {
  if (machines.length <= limit) return { visible: machines, hiddenCount: 0 };
  const hasAttention = (machine: OverviewSystemMachine) =>
    Boolean(machine.stalled || machine.loadAlert)
    || Object.values(machine.cells ?? {}).some((cell) => cell.kind === "attention");
  const priority = (machine: OverviewSystemMachine) =>
    machine.working > 0 ? 0 : hasAttention(machine) ? 1 : !machine.online ? 2 : 3;
  const chosen = new Set(
    machines
      .map((machine, index) => ({ machine, index }))
      .sort((left, right) => priority(left.machine) - priority(right.machine) || left.index - right.index)
      .slice(0, limit)
      .map((entry) => entry.index),
  );
  return {
    visible: machines.filter((_, index) => chosen.has(index)),
    hiddenCount: machines.length - limit,
  };
}

/**
 * Builds the compact live system status summary (and optional Agent × Machine paper mini matrix)
 * for the Overview rail from the Space's already-loaded machines and registration catalog.
 */
export function overviewSystemStatus<
  M extends { id: string; machineId?: string; name: string; status: "online" | "offline"; activeRuns?: number },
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
  const registrations = input.registrations ?? [];
  if (input.machines.length === 0 && input.workingAgents === 0 && registrations.length === 0) return null;

  const harnessStats = new Map<string, { working: number; attention: number; total: number }>();
  for (const reg of registrations) {
    const stat = harnessStats.get(reg.harness) ?? { working: 0, attention: 0, total: 0 };
    stat.total += 1;
    stat.working += Math.max(0, reg.working);
    if (reg.state === "attention") stat.attention += 1;
    harnessStats.set(reg.harness, stat);
  }
  const harnesses = [...harnessStats.entries()]
    .sort(([leftName, left], [rightName, right]) =>
      Number(right.working > 0) - Number(left.working > 0)
      || Number(right.attention > 0) - Number(left.attention > 0)
      || right.total - left.total
      || leftName.localeCompare(rightName))
    .map(([harness]) => harness);

  const machineMap = new Map<string, {
    id: string;
    name: string;
    online: boolean;
    stalled: boolean;
    working: number;
    loadAlert?: string;
    regs: OverviewSystemRegistrationInput[];
  }>();
  for (const machine of input.machines) {
    const id = machine.machineId ?? machine.id;
    const online = machine.status === "online";
    const stalled = online && Boolean(input.stalledMachine?.(machine));
    const loadAlert = online ? input.loadAlertOf?.(machine) : undefined;
    machineMap.set(id, {
      id,
      name: machine.name,
      online,
      stalled,
      working: online ? Math.max(0, input.workingOn(machine) ?? machine.activeRuns ?? 0) : 0,
      ...(loadAlert ? { loadAlert } : {}),
      regs: [],
    });
  }
  for (const reg of registrations) {
    let entry = machineMap.get(reg.machineId);
    if (!entry) {
      entry = {
        id: reg.machineId,
        name: reg.machineName,
        online: reg.online,
        stalled: false,
        working: reg.online ? Math.max(0, reg.working) : 0,
        regs: [],
      };
      machineMap.set(reg.machineId, entry);
    } else if (reg.online && reg.working > 0 && entry.working === 0) {
      entry.working = Math.max(entry.working, reg.working);
    }
    entry.regs.push(reg);
  }

  let attentionCount = 0;
  const machines: OverviewSystemMachine[] = [...machineMap.values()].map((entry) => {
    if (entry.stalled) attentionCount += 1;
    let pausedAgents = 0;
    let cells: Record<string, OverviewSystemCell> | undefined;
    if (harnesses.length > 0) {
      cells = {};
      for (const harness of harnesses) {
        const matches = entry.regs.filter((reg) => reg.harness === harness);
        if (matches.length === 0) {
          cells[harness] = { kind: "absent", label: null, working: 0 };
          continue;
        }
        // Prefer working, then attention, then running, then offline/paused when multiple registrations share a cell.
        const best = [...matches].sort((a, b) =>
          b.working - a.working
          || Number(b.state === "attention") - Number(a.state === "attention")
          || Number(b.state === "running") - Number(a.state === "running"))[0]!;
        const totalWorking = matches.reduce((sum, reg) => sum + Math.max(0, reg.working), 0);
        if (!entry.online) {
          if (best.state !== "paused") pausedAgents += 1;
          cells[harness] = {
            kind: "paused",
            label: best.state === "paused" ? "Off" : "On",
            working: 0,
            detail: best.detail,
            agentId: best.id,
          };
          continue;
        }
        if (best.state === "attention") {
          attentionCount += 1;
          cells[harness] = {
            kind: "attention",
            label: overviewSystemCellAttention(best.attentionBrief ?? best.detail ?? "Needs attention"),
            working: 0,
            ...(best.usagePercent !== undefined ? { usagePercent: Math.round(best.usagePercent) } : {}),
            ...(best.usageHigh ? { usageHigh: true } : {}),
            detail: best.detail ?? best.attentionBrief,
            agentId: best.id,
          };
          continue;
        }
        if (best.state === "paused") {
          cells[harness] = {
            kind: "paused",
            label: "Off",
            working: 0,
            detail: best.detail,
            agentId: best.id,
          };
          continue;
        }
        if (totalWorking > 0) {
          cells[harness] = {
            kind: "working",
            label: `${totalWorking} run`,
            working: totalWorking,
            ...(best.usagePercent !== undefined ? { usagePercent: Math.round(best.usagePercent) } : {}),
            ...(best.usageHigh ? { usageHigh: true } : {}),
            detail: best.detail,
            agentId: best.id,
          };
          continue;
        }
        cells[harness] = {
          kind: "ready",
          label: "Ready",
          working: 0,
          ...(best.usagePercent !== undefined ? { usagePercent: Math.round(best.usagePercent) } : {}),
          ...(best.usageHigh ? { usageHigh: true } : {}),
          detail: best.detail,
          agentId: best.id,
        };
      }
    }
    return {
      id: entry.id,
      name: entry.name,
      online: entry.online,
      ...(entry.stalled ? { stalled: true } : {}),
      working: entry.working,
      ...(entry.loadAlert ? { loadAlert: entry.loadAlert } : {}),
      ...(pausedAgents > 0 ? { pausedAgents } : {}),
      ...(cells ? { cells } : {}),
    };
  }).sort((left, right) => {
    const leftAttn = Boolean(left.stalled) || Object.values(left.cells ?? {}).some((c) => c.kind === "attention");
    const rightAttn = Boolean(right.stalled) || Object.values(right.cells ?? {}).some((c) => c.kind === "attention");
    return Number(right.online) - Number(left.online)
      || right.working - left.working
      || Number(rightAttn) - Number(leftAttn)
      || left.name.localeCompare(right.name);
  });

  const onlineMachines = machines.filter((machine) => machine.online).length;
  return {
    onlineMachines,
    totalMachines: machines.length,
    workingAgents: Math.max(0, input.workingAgents),
    busyMachines: Math.max(0, input.busyMachines),
    attentionCount,
    harnesses,
    machines,
    ...(input.onOpenFleet ? { onOpenFleet: input.onOpenFleet } : {}),
    ...(input.onOpenMachine ? { onOpenMachine: input.onOpenMachine } : {}),
    ...(input.onOpenAgent ? { onOpenAgent: input.onOpenAgent } : {}),
  };
}

export interface OverviewPhoneSummary {
  readonly source: "live" | "briefing";
  readonly label: string;
  readonly lead: string | null;
  readonly items: ReadonlyArray<{ readonly topic: string; readonly tone: PageBriefingTone; readonly figures: readonly string[]; readonly body: string }>;
  readonly notes: ReadonlyArray<{ readonly label: string | null; readonly text: string }>;
  readonly topCallTitle: string | null;
  readonly writtenAt: string;
  readonly updating: boolean;
}

/**
 * Selects the phone Flow-list header summary: prefers an enabled Space Live Overview
 * real-time digest when present, otherwise falls back seamlessly to the written
 * 24-hour or 7-day briefing.
 */
export function overviewPhoneSummary(
  liveOverview: Pick<SpaceLiveOverviewRead, "enabled" | "digest"> | null | undefined,
  briefing: { readonly label: string; readonly briefing: PageBriefing; readonly behind?: "writing" | "waiting" } | null,
): OverviewPhoneSummary | null {
  if (liveOverview?.enabled && liveOverview.digest) {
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
  if (!briefing) return null;
  const topCall = briefing.briefing.calls.find((call) => call.urgency === "now") ?? briefing.briefing.calls[0] ?? null;
  return {
    source: "briefing",
    label: briefing.label,
    lead: briefing.briefing.lead,
    items: briefing.briefing.items,
    notes: briefing.briefing.notes,
    topCallTitle: topCall?.title ?? null,
    writtenAt: briefing.briefing.writtenAt,
    updating: briefing.behind === "writing",
  };
}

/**
 * Decides whether the in-app Live Overview switch/setup control is shown in
 * Overview's header strip. External Spaces on stable `xmatrix.page` stay
 * untouched until internal dogfooding on beta graduates.
 */
export function canShowLiveOverviewControl(input: {
  readonly liveOverview: Pick<SpaceLiveOverviewRead, "canManage" | "enabled" | "channelId"> | null | undefined;
  readonly hostname?: string | null;
}): boolean {
  if (!input.liveOverview?.canManage) return false;
  if (input.liveOverview.enabled || Boolean(input.liveOverview.channelId)) return true;
  const host = (input.hostname ?? "").trim().toLowerCase();
  if (!host) return false;
  return host === "localhost"
    || host === "127.0.0.1"
    || host.startsWith("beta.")
    || host.endsWith(".pages.dev")
    || host.endsWith(".workers.dev");
}

/**
 * Ranks open Flows in `spaceId` for the Live Overview Flow picker: bound Flow
 * first, then existing Live Overview Flows (e.g. `Live Overview（实验）`), then
 * most recently active open Flows (excluding Memory Dream system Flows).
 */
export function rankLiveOverviewFlowCandidates(
  channels: readonly ChannelSnapshot[],
  spaceId: string,
  boundChannelId: string | null,
): ChannelSnapshot[] {
  const isOverviewNamed = (channel: ChannelSnapshot) =>
    channel.metadata?.createdBy === "xmatrix-live-overview"
    || /live\s*overview|实时总览/iu.test(channel.name ?? "");
  return channels
    .filter((channel) =>
      channel.spaceId === spaceId
      && channel.mode === "open"
      && channel.metadata?.createdBy !== "xmatrix-memory-dream",
    )
    .sort((left, right) => {
      const leftBound = left.id === boundChannelId ? 1 : 0;
      const rightBound = right.id === boundChannelId ? 1 : 0;
      if (leftBound !== rightBound) return rightBound - leftBound;
      const leftMatch = isOverviewNamed(left) ? 1 : 0;
      const rightMatch = isOverviewNamed(right) ? 1 : 0;
      if (leftMatch !== rightMatch) return rightMatch - leftMatch;
      return Date.parse(right.updatedAt || "") - Date.parse(left.updatedAt || "");
    });
}
