"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { plainPreviewText, type ChannelSnapshot, type PageLinkAnchor, type PageOverview, type PageResult,
  type PageResultKind, type PageSummary, type PageTreeAgent } from "@xmatrix/protocol";
import { ArrowUp, Check, ChevronDown, ChevronRight, CircleCheck, Flag, LayoutDashboard, LineChart, Loader2, PenLine, Rocket,
  TriangleAlert, Wrench, type LucideIcon } from "lucide-react";

import { SkeletonBar, useEmptySurfaceSkeleton } from "@/components/dashboard/content-skeleton";
import { Face } from "@/components/dashboard/face";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import { WorkspaceHistoryNav } from "@/components/dashboard/workspace-nav-controls";
import type { DiscussionQuote } from "@/components/dashboard/selection-discussion";
import { mobileChatTimeLabel } from "@/components/dashboard/time-display";
import { NornRequestCard, nornRequestMetadata, nornRequestWords,
  type NornCardSettledOutcome, type NornRequestMetadata } from "@/components/dashboard/norn-request-card";
import { RichMessageContent } from "@/components/dashboard/workspace-shell-rich-message";
import { actionClass } from "@/components/ui/action-tone";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi, type WaitingRequest } from "@/lib/pages/page-client";
import { isEnterSubmitKeyDown, isImeKeyDown } from "@/lib/ime-keydown";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { commentBody, commentTaker } from "./page-comment";
import { BriefingSelectionPopover, OVERVIEW_CARD_CLASS, OVERVIEW_SUGGESTED_ACTIONS_TITLE,
  OverviewBriefings, OverviewSuggestedActionsCard,
  useOverviewBriefingStretches, type BriefingSelection } from "./page-overview-briefing";
import { PhoneOverviewEntry, overviewLeft, usePageOverview, useSpaceLiveOverview, useWaitingRequests } from "./page-overview-entry";
import { LiveOverviewArchiveBriefings, LiveOverviewControlButton, LiveOverviewDocumentPanel, OverviewPersonalRestrictedCard } from "./page-overview-live";
import { OVERVIEW_TITLE, canShowLiveOverviewControl, overviewBriefingDiscussion, overviewChanges,
  overviewKept, overviewLists, overviewNeeds, overviewNeedsByAge,
  overviewSeenThrough, overviewSystemHarnessShortName, overviewSystemVisibleHarnesses,
  overviewSystemVisibleMachines, overviewWaits, resultAgent, resultKey, type OverviewHandled,
  type OverviewNeed, type OverviewSystemCell, type OverviewSystemStatus } from "./page-overview-model";

export { PhoneOverviewEntry, overviewLeft, usePageOverview, useWaitingRequests };

/**
 * The Overview (docs/design/pages-overview.md): what changed in this Space
 * while the reader was away, and what they have to handle, in place of a page.
 * It is a board, not a document: a strip, then the pages that changed beside
 * what waits on the reader, every item handled where it stands.
 */

export interface PageOverviewProps {
  spaceId: string;
  token: string;
  layout: "desktop" | "phone";
  pages: readonly PageSummary[];
  /** The Agents live on each page, as the page tree knows them. */
  agentsOnPages: ReadonlyMap<string, readonly PageTreeAgent[]>;
  /** The harnesses the Space can call, for a reply that names one. */
  harnesses: readonly string[];
  /** The Space's conversations this client holds, with what waits on the reader in each. */
  channels: readonly ChannelSnapshot[];
  restricted: (pageId: string) => boolean;
  onOpenSection: (pageId: string, blockId: string | null) => void;
  /** Opens a conversation beside the Overview, at one of its messages: the Overview stays, and closing it comes back. */
  onOpenConversation: (conversationId: string, at?: { messageId: string; sequence?: number }) => void;
  /** The conversation open beside the Overview, when one is. */
  openConversationId?: string | null;
  onMarkDone: (conversationId: string) => void;
  onSend: (channel: ChannelSnapshot, body: string) => Promise<string | null>;
  conversation: (conversationId: string) => ChannelSnapshot | null;
  onResolveConversation: (conversationId: string) => Promise<ChannelSnapshot | null>;
  /** Live machines and working Agents in this Space, shown in the right-hand rail when present. */
  systemStatus?: OverviewSystemStatus | null;
  onDiscuss: (input: { spaceId: string; pageId?: string; pageIds?: readonly string[]; blockId?: string; name: string;
    restricted: boolean; anchor?: PageLinkAnchor; firstMessage?: string; quote?: DiscussionQuote; open?: boolean;
    autoName?: boolean; planned?: (conversationId: string) => void; existing?: ChannelSnapshot }) => Promise<unknown>;
  /** Navigates internal `channel:` / `page:` links inside the Live Overview document surface. */
  onOpenInternalLink?: (href: string) => boolean;
}

const NO_REQUESTS: WaitingRequest[] = [];
const EMPTY_OVERVIEW: PageOverview = { seenAt: null, results: [], handled: [] };

const KIND: Record<PageResultKind, { icon: LucideIcon; word: string; ink: string }> = {
  shipped: { icon: Rocket, word: "Shipped", ink: "text-[oklch(0.5_0.12_155)]" },
  fixed: { icon: Wrench, word: "Fixed", ink: "text-[oklch(0.5_0.12_155)]" },
  decided: { icon: Flag, word: "Decided", ink: "text-foreground" },
  number: { icon: LineChart, word: "Numbers", ink: "text-[oklch(45%_0.11_255)]" },
  problem: { icon: TriangleAlert, word: "Problem", ink: "text-destructive" },
};

const harnessOf = (address: string) => address.split(":")[0]!;
type Need = OverviewNeed<Omit<WaitingRequest, "card"> & { card: NornRequestMetadata }, ChannelSnapshot>;
const needKey = (need: Need) => need.key;

function AgentFace({ address }: { address: string }) {
  return <Face of={{ kind: "agent", name: address, harness: harnessOf(address) }} size="xs" shape="circle" glass={false}
    showKindBadge={false} className="shrink-0" />;
}

const OVERVIEW_HEADING_ROW_CLASS = "mt-6 mb-2 flex min-w-0 items-baseline justify-between gap-3 first:mt-3";
const TODO_SKELETON_ROWS = [
  { title: "8.5rem", body: "88%" },
  { title: "7rem", body: "74%" },
  { title: "9.5rem", body: "82%" },
] as const;

function Heading({ title, count, tone, note, children }: { title: string; count?: number; tone?: "attention" | "alert";
  note?: string; children?: ReactNode }) {
  return (
    <div className={OVERVIEW_HEADING_ROW_CLASS}>
      <h2 className={cn("text-[15px] font-extrabold tracking-tight", tone === "attention" && statusInkClass("attention"),
        tone === "alert" && "text-destructive")}>
        {title}{count !== undefined && <span className="ml-1.5 font-medium text-muted-foreground tabular-nums">{count}</span>}
      </h2>
      {children ?? (note ? <span className="truncate text-[13px] text-muted-foreground">{note}</span> : null)}
    </div>
  );
}

const SYSTEM_MATRIX_HEAD_RULE = "[border-bottom:1px_solid_color-mix(in_oklab,var(--foreground)_10%,transparent)]";
const SYSTEM_MATRIX_ROW_RULE = "[border-bottom:1px_solid_color-mix(in_oklab,var(--foreground)_6.5%,transparent)]";

function OverviewSystemCellReadout({ cell }: { cell: OverviewSystemCell }) {
  if (cell.kind === "absent") {
    return <span className="text-[11px] text-foreground/20" aria-hidden="true">—</span>;
  }
  if (cell.kind === "attention") {
    return (
      <span className={cn("block truncate text-[11px] font-semibold", statusInkClass("attention"))}>
        {cell.label ?? "Check"}
      </span>
    );
  }
  if (cell.kind === "paused") {
    return <span className="text-[11px] text-muted-foreground/65">{cell.label ?? "Off"}</span>;
  }
  if (cell.kind === "working") {
    return (
      <span className="inline-flex w-full max-w-[48px] flex-col items-center gap-[3px]">
        <span className="inline-flex items-center justify-center rounded-[6px] bg-foreground px-1.5 py-[1.5px] text-[10.5px] leading-[1.2] font-bold whitespace-nowrap text-[var(--app-panel-paper,var(--background))] tabular-nums">
          {cell.label}
        </span>
        {cell.usagePercent !== undefined && (
          <span className="block h-[3px] w-full overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
            <span
              className={cn("block h-full rounded-full", cell.usageHigh ? "bg-[var(--m-ink-attention,var(--accent))]" : "bg-foreground/50")}
              style={{ width: `${Math.max(cell.usagePercent, 4)}%` }}
            />
          </span>
        )}
      </span>
    );
  }
  if (cell.usagePercent !== undefined) {
    return (
      <span className="inline-flex w-full max-w-[48px] flex-col items-center gap-[3px]">
        <span className={cn("text-[11px] leading-none tabular-nums",
          cell.usageHigh ? cn("font-semibold", statusInkClass("attention")) : "font-medium text-muted-foreground")}>
          {cell.usagePercent}%
        </span>
        <span className="block h-[3px] w-full overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
          <span
            className={cn("block h-full rounded-full", cell.usageHigh ? "bg-[var(--m-ink-attention,var(--accent))]" : "bg-foreground/50")}
            style={{ width: `${Math.max(cell.usagePercent, 4)}%` }}
          />
        </span>
      </span>
    );
  }
  return <span className="text-[11px] font-medium text-muted-foreground/75">{cell.label ?? "Ready"}</span>;
}

/**
 * Compact warm-paper Agent × Machine mini matrix for the Overview right rail:
 * monochrome ink plus the single brass attention accent, showing working runs,
 * tightest quota bars, sign-in/limit blockers, and machine strain directly in cells.
 */
function OverviewSystemStatusCard({ systemStatus }: { systemStatus: OverviewSystemStatus }) {
  const { visible: harnesses, hiddenCount: hiddenHarnesses } = overviewSystemVisibleHarnesses(systemStatus.harnesses);
  const { visible: machines, hiddenCount: hiddenMachines } = overviewSystemVisibleMachines(systemStatus.machines);
  const showMatrix = harnesses.length > 0 && machines.length > 0;
  const summaryPrimary = systemStatus.workingAgents > 0
    ? `${systemStatus.workingAgents} working`
    : systemStatus.onlineMachines > 0 ? "All agents idle" : "No machine online";
  const onlineFraction = `${systemStatus.onlineMachines}/${systemStatus.totalMachines} online`;
  const overflowParts = [
    hiddenMachines > 0 ? `+${hiddenMachines} more ${hiddenMachines === 1 ? "machine" : "machines"}` : null,
    hiddenHarnesses > 0 ? `+${hiddenHarnesses} more ${hiddenHarnesses === 1 ? "agent" : "agents"}` : null,
  ].filter(Boolean);

  return (
    <section data-testid="overview-system-status">
      <Heading title="System status">
        {systemStatus.onOpenFleet ? (
          <button type="button" onClick={systemStatus.onOpenFleet}
            className="inline-flex items-center gap-0.5 text-[13px] text-muted-foreground hover:text-foreground">
            <span>Agents</span>
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        ) : (
          <span className="truncate text-[13px] text-muted-foreground tabular-nums">
            {onlineFraction}
          </span>
        )}
      </Heading>
      <div className={OVERVIEW_CARD_CLASS}>
        <div className="flex min-w-0 items-baseline justify-between gap-2 text-[12.5px] text-muted-foreground tabular-nums">
          <span className="min-w-0 truncate">
            <strong className="font-semibold text-foreground">{summaryPrimary}</strong>
            {(systemStatus.workingAgents > 0 || systemStatus.attentionCount > 0) && systemStatus.totalMachines > 0 && (
              <> · {onlineFraction}</>
            )}
          </span>
          {systemStatus.attentionCount > 0 ? (
            <span className={cn("shrink-0 font-semibold", statusInkClass("attention"))} data-testid="overview-system-attention">
              {systemStatus.attentionCount} {systemStatus.attentionCount === 1 ? "needs" : "need"} attention
            </span>
          ) : systemStatus.workingAgents === 0 && systemStatus.totalMachines > 0 ? (
            <span className="shrink-0">{onlineFraction}</span>
          ) : null}
        </div>

        {showMatrix ? (
          <table className="mt-2.5 w-full table-fixed border-collapse tabular-nums" data-testid="overview-system-matrix">
            <thead>
              <tr>
                <th scope="col" className={cn("w-[34%] pb-1.5 pr-1.5 text-left align-bottom text-[11px] font-semibold text-muted-foreground/80", SYSTEM_MATRIX_HEAD_RULE)}>
                  Machine
                </th>
                {harnesses.map((harness) => {
                  const shortLabel = overviewSystemHarnessShortName(harness);
                  const headContent = (
                    <>
                      <Face of={{ kind: "agent", name: harness, harness }} size="xs" glass={false} showKindBadge={false}
                        className="mx-auto mb-0.5 shrink-0" />
                      <span className="block truncate text-[10px] leading-[1.1] font-medium text-muted-foreground/80">
                        {shortLabel}
                      </span>
                    </>
                  );
                  return (
                    <th key={harness} scope="col" className={cn("px-0.5 pb-1.5 text-center align-bottom font-normal", SYSTEM_MATRIX_HEAD_RULE)}>
                      {systemStatus.onOpenAgent ? (
                        <button type="button" onClick={() => systemStatus.onOpenAgent?.(`agent:${harness}`)}
                          title={harness} aria-label={`Open ${harness}`}
                          className="mx-auto block w-full rounded-md py-0.5 transition-colors hover:bg-foreground/[0.045]">
                          {headContent}
                        </button>
                      ) : (
                        <span title={harness} className="block py-0.5">{headContent}</span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {machines.map((machine, index) => {
                const rowRule = index < machines.length - 1 ? SYSTEM_MATRIX_ROW_RULE : undefined;
                const dotClass = !machine.online
                  ? "bg-transparent shadow-[inset_0_0_0_1.3px_var(--muted-foreground)] opacity-60"
                  : machine.stalled
                    ? "bg-[var(--m-ink-attention,var(--accent))]"
                    : "bg-foreground";
                const machineLabel = (
                  <div className="min-w-0">
                    <div className={cn("flex min-w-0 items-center gap-1.5 text-[12.5px] leading-tight",
                      machine.online ? "font-semibold text-foreground" : "font-medium text-muted-foreground/75")}>
                      <span className={cn("size-[5.5px] shrink-0 rounded-full", dotClass)} aria-hidden="true" />
                      <span className="min-w-0 truncate">{machine.name}</span>
                    </div>
                    {machine.online && (machine.stalled || machine.loadAlert) && (
                      <div className={cn("mt-0.5 truncate pl-[11.5px] text-[10px] leading-tight font-semibold", statusInkClass("attention"))}>
                        {machine.stalled ? "Unresponsive" : machine.loadAlert}
                      </div>
                    )}
                  </div>
                );
                return (
                  <tr key={machine.id} data-testid="overview-system-machine-row">
                    <th scope="row" className={cn("py-2 pr-1.5 text-left align-middle font-normal", rowRule)}>
                      {systemStatus.onOpenMachine ? (
                        <button type="button" onClick={() => systemStatus.onOpenMachine?.(machine.id)}
                          className="-mx-1 block w-[calc(100%+0.5rem)] rounded-md px-1 py-0.5 text-left transition-colors hover:bg-foreground/[0.045]">
                          {machineLabel}
                        </button>
                      ) : machineLabel}
                    </th>
                    {!machine.online ? (
                      <td colSpan={harnesses.length} className={cn("py-2 pl-1 text-right align-middle text-[11px] text-muted-foreground/75", rowRule)}>
                        {machine.pausedAgents && machine.pausedAgents > 0
                          ? `offline · ${machine.pausedAgents} paused`
                          : "offline"}
                      </td>
                    ) : harnesses.map((harness) => {
                      const cell: OverviewSystemCell = machine.cells?.[harness] ?? { kind: "absent", label: null, working: 0 };
                      const cellTitle = cell.detail
                        ? `${harness} on ${machine.name}: ${cell.detail}`
                        : cell.kind === "absent"
                          ? `${harness} not on ${machine.name}`
                          : `${harness} on ${machine.name}: ${cell.usagePercent !== undefined ? `${cell.usagePercent}% used` : (cell.label ?? "Ready")}`;
                      return (
                        <td key={harness} className={cn("px-0.5 py-2 text-center align-middle", rowRule)}>
                          {cell.agentId && systemStatus.onOpenAgent ? (
                            <button type="button" onClick={() => systemStatus.onOpenAgent?.(cell.agentId!)}
                              title={cellTitle} aria-label={cellTitle}
                              className="mx-auto flex w-full items-center justify-center rounded-md py-0.5 transition-colors hover:bg-foreground/[0.05]">
                              <OverviewSystemCellReadout cell={cell} />
                            </button>
                          ) : (
                            <span title={cellTitle} className="flex w-full items-center justify-center py-0.5">
                              <OverviewSystemCellReadout cell={cell} />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : machines.length > 0 ? (
          <ul className="mt-2 min-w-0 divide-y divide-foreground/10">
            {machines.map((machine) => {
              const dotClass = !machine.online
                ? "bg-transparent shadow-[inset_0_0_0_1.3px_var(--muted-foreground)] opacity-60"
                : machine.stalled
                  ? "bg-[var(--m-ink-attention,var(--accent))]"
                  : "bg-foreground";
              const rowContent = (
                <>
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <span className={cn("size-[6px] shrink-0 rounded-full", dotClass)} aria-hidden="true" />
                    <span className={cn("truncate font-medium", !machine.online && "text-muted-foreground")}>{machine.name}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">
                    {machine.working > 0 ? (
                      <span className="inline-flex items-center rounded-[6px] bg-foreground px-1.5 py-[1px] text-[10.5px] font-bold text-[var(--app-panel-paper,var(--background))]">
                        {machine.working} run
                      </span>
                    ) : machine.stalled ? (
                      <span className={cn("font-semibold", statusInkClass("attention"))}>Unresponsive</span>
                    ) : machine.online ? "Ready" : "offline"}
                  </span>
                </>
              );
              return (
                <li key={machine.id} className="min-w-0">
                  {systemStatus.onOpenMachine ? (
                    <button type="button" onClick={() => systemStatus.onOpenMachine?.(machine.id)}
                      className="-mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left text-[13px] hover:bg-foreground/[0.045]">
                      {rowContent}
                    </button>
                  ) : (
                    <div className="flex min-w-0 items-center justify-between gap-2 py-1.5 text-[13px]">
                      {rowContent}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}

        {overflowParts.length > 0 && systemStatus.onOpenFleet && (
          <button type="button" onClick={systemStatus.onOpenFleet}
            className="mt-1.5 text-[12px] text-muted-foreground hover:text-foreground">
            {overflowParts.join(" · ")}
          </button>
        )}
      </div>
    </section>
  );
}

/** Right-rail / phone-todo placeholder aligned to Heading + OVERVIEW_CARD_CLASS divided rows. */
function OverviewTodoSkeleton() {
  return (
    <section className="app-skeleton-inert" role="status" aria-label="Loading overview">
      <div className={OVERVIEW_HEADING_ROW_CLASS} aria-hidden="true">
        <span className="text-[15px]"><SkeletonBar width="7.5rem" /></span>
        <span className="text-[13px]"><SkeletonBar width="4.5rem" /></span>
      </div>
      <div className={OVERVIEW_CARD_CLASS} aria-hidden="true">
        <ul className="min-w-0 divide-y divide-foreground/10">
          {TODO_SKELETON_ROWS.map((row, index) => (
            <li key={index} className="min-w-0 py-2.5 first:pt-0.5 last:pb-0.5">
              <div className="text-[15px]"><SkeletonBar width={row.title} /></div>
              <div className="mt-1 text-[14px]"><SkeletonBar width={row.body} /></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A line of the reader's own words, written where the thing they answer stands. */
function Write({ placeholder, busy, onSend, onCancel, face }: { placeholder: string; busy: boolean;
  onSend: (text: string) => void; onCancel: () => void; face?: ReactNode }) {
  const [words, setWords] = useState("");
  const text = words.trim();
  return (
    <div className="mt-2 flex min-w-0 items-center gap-2 rounded-full bg-background/70 py-1 pr-1 pl-3">
      {face}
      <input autoFocus value={words} disabled={busy} placeholder={placeholder} aria-label={placeholder}
        onChange={(event) => setWords(event.target.value)}
        onKeyDown={(event) => {
          if (isImeKeyDown(event.nativeEvent)) return;
          if (isEnterSubmitKeyDown(event) && !busy && text) { event.preventDefault(); onSend(text); }
          if (event.key === "Escape") onCancel();
        }}
        className="h-7 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm outline-none placeholder:text-muted-foreground" />
      <button type="button" title="Send" aria-label="Send" disabled={busy || !text} onClick={() => onSend(text)}
        className={actionClass({ variant: "primary", size: "icon-sm" }, "rounded-full")}>
        {busy ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <ArrowUp className="size-4" />}
      </button>
    </div>
  );
}

/**
 * A list the reader works through: what they handle here stays where it stood, as a receipt of what they
 * did, for as long as they stay. It counts as handled, no longer as left.
 */
function useWorked<Item>(current: readonly Item[], keyOf: (item: Item) => string) {
  const [handled, setHandled] = useState<ReadonlyMap<string, OverviewHandled<Item> & { receipt: ReactNode }>>(() => new Map());
  const rows = useMemo(() => overviewKept(current, keyOf, handled), [current, keyOf, handled]);
  const handle = (item: Item, receipt: ReactNode) => setHandled((before) => {
    const key = keyOf(item);
    if (before.has(key)) return before;
    const at = rows.findIndex((row) => keyOf(row) === key);
    return new Map(before).set(key, { item, after: at > 0 ? keyOf(rows[at - 1]!) : null, receipt });
  });
  return { rows, handled, handle, left: rows.length - handled.size };
}

const Strong = ({ children }: { children: ReactNode }) => <b className="font-semibold text-foreground">{children}</b>;

/** What the reader did with an item, in the item's place. */
function Receipt({ children, card = false }: { children: ReactNode; card?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 text-sm text-muted-foreground",
        card ? "app-paper-card rounded-[10px] bg-foreground/[0.035] px-4 py-2.5" : "px-3 py-2",
      )}
      data-testid="overview-receipt"
    >
      <CircleCheck className="size-4 shrink-0 text-[oklch(0.5_0.12_155)]" aria-hidden="true" />
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}

const rowClass = "grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl px-3 py-2 hover:bg-foreground/[0.045]";
/** Active calm tint when a Needs-you card's conversation is open beside the Overview. */
const OVERVIEW_NEED_OPEN_TINT =
  "[--app-ask-tint:color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_17%,var(--app-panel-paper,oklch(0.976_0.005_85)))]";
const OVERVIEW_NEED_OLDER_TINT =
  "[--app-ask-tint:color-mix(in_oklch,var(--foreground)_4%,var(--app-panel-paper,oklch(0.976_0.005_85)))]";
const INLINE_PREVIEW_CODE_CLASS =
  "[&_code]:rounded-[4px] [&_code]:bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] [&_code]:px-[0.35em] [&_code]:font-mono [&_code]:text-[0.86em]";

/** A click on a row opens it, unless it lands on one of the row's own controls or drags a text selection. */
const opensRow = (event: { target: EventTarget | null }) => {
  if (event.target instanceof Element && event.target.closest("button, input, textarea, a, [role='button'], [role='radio'], [role='checkbox']")) {
    return false;
  }
  if (typeof window !== "undefined" && window.getSelection()?.toString().trim()) {
    return false;
  }
  return true;
};

/**
 * Where something that waits was asked, by whom and when. A row is one sentence out of a conversation:
 * this is what tells a question of today from one left for weeks, and names where its context is.
 */
function NeedMeta({ where, who, agent, at, inline = false }: {
  where: string | null; who: string | null; agent: boolean; at: string; inline?: boolean;
}) {
  return (
    <p
      className={cn(
        "flex min-w-0 items-center gap-1.5 text-[12.5px] text-muted-foreground",
        inline ? "m-0" : "mt-1",
      )}
      data-testid="overview-need-meta"
    >
      {where && <span className="min-w-0 truncate">{where}</span>}
      {where && who && <span aria-hidden="true">·</span>}
      {who && agent && <AgentFace address={who} />}
      {who && <span className="shrink-0">{who}</span>}
      {at && (who || where) && <span aria-hidden="true">·</span>}
      {at && <time className="shrink-0 tabular-nums" dateTime={at} title={new Date(at).toLocaleString()}>{mobileChatTimeLabel(at)}</time>}
    </p>
  );
}

/**
 * One request that waits on the reader: rendered with the exact rich NornRequestCard
 * (Markdown prose, rich options, multi-select, multi-question forms, suggestions,
 * Other, Delegate, Decline) so Overview cards match Channel cards 1:1 while still
 * opening the source conversation beside the Overview on click.
 */
function RequestRow({
  request,
  channelId,
  where,
  at,
  open,
  older = false,
  token,
  userId,
  onOpen,
  onOpenInternalLink,
  onSettled,
}: {
  request: NornRequestMetadata;
  channelId: string;
  where: string | null;
  at: string;
  open: boolean;
  older?: boolean;
  token: string;
  userId: string;
  onOpen: () => void;
  onOpenInternalLink?: (href: string) => boolean;
  onSettled: (receipt: ReactNode) => void;
}) {
  const { asked } = nornRequestWords(request.text);
  const openLabel = plainPreviewText(asked) || where || "Open conversation";
  const closes = request.by ? mobileChatTimeLabel(request.by) : null;
  return (
    <NornRequestCard
      request={request}
      channelId={channelId}
      token={token}
      userId={userId}
      render={(text) => <RichMessageContent body={text} onOpenInternalAppLink={onOpenInternalLink} />}
      collapseFreeformComposer
      hideDeadlineFootnote={Boolean(closes)}
      cardDataTestId="overview-request"
      cardDataOpen={open}
      cardVisualState={older ? "settled" : "open"}
      cardClassName={cn(
        "mt-0 cursor-pointer",
        older && OVERVIEW_NEED_OLDER_TINT,
        open && OVERVIEW_NEED_OPEN_TINT,
      )}
      onCardClick={(event) => { if (opensRow(event)) onOpen(); }}
      cardTopRight={(
        <>
          {closes && (
            <span className={statusChipClass("attention")} title={`Closes ${new Date(request.by!).toLocaleString()}`}>
              Closes {closes}
            </span>
          )}
          <button
            type="button"
            onClick={onOpen}
            aria-expanded={open}
            aria-label={openLabel}
            title="Open conversation"
            className={actionClass({ variant: "quiet", size: "icon-sm" }, "-mt-1 -mr-1.5 shrink-0 text-muted-foreground hover:text-foreground")}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </>
      )}
      cardFooterLeft={<NeedMeta where={where} who={request.asker} agent at={at} inline />}
      onSettled={(settled: NornCardSettledOutcome) => {
        if (settled.outcome === "answered") {
          onSettled(<>You answered <Strong>{settled.text}</Strong></>);
        } else if (settled.outcome === "delegated") {
          onSettled(<>Delegated to <Strong>{(settled.delegatedTo ?? settled.text).replace(/^@/u, "")}</Strong></>);
        } else if (request.delegatedBy) {
          onSettled(<>You gave it back to <Strong>{request.delegatedBy.replace(/^@/u, "")}</Strong></>);
        } else {
          onSettled("You declined");
        }
      }}
    />
  );
}

/** A conversation whose message waits on the reader: opened at that message, answered in a line, or marked done. */
function WaitRow({ channel, at, open, older = false, onOpen, onDone, onReply }: { channel: ChannelSnapshot; at: string; open: boolean;
  older?: boolean; onOpen: () => void; onDone: () => void; onReply: (body: string) => Promise<void> }) {
  const [writing, setWriting] = useState(false);
  // The reply is one request: whether it is on its way and how it failed are read from it.
  const reply = useMutation({ mutationFn: (text: string) => onReply(text) });
  const busy = reply.isPending;
  const error = reply.error ? userErrorMessage(reply.error, "Couldn't send the message") : null;
  const waiting = channel.attention?.lastMessage;
  return (
    <div
      className={cn(
        "app-paper-card app-ask-card grid min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 transition-[background-color] duration-150",
        older && OVERVIEW_NEED_OLDER_TINT,
        open && OVERVIEW_NEED_OPEN_TINT,
      )}
      data-ask-card={older ? "settled" : "open"}
      data-testid="overview-wait"
      data-open={open || undefined}
      onClick={(event) => { if (opensRow(event)) onOpen(); }}
    >
      <div className="min-w-0">
        <button type="button" onClick={onOpen} aria-expanded={open}
          className={cn("line-clamp-2 text-left text-[15px] leading-[1.5] font-semibold [overflow-wrap:anywhere]", INLINE_PREVIEW_CODE_CLASS)}>
          {waiting?.bodyPreview ? <InlineRowPreview text={waiting.bodyPreview} /> : channel.name}
        </button>
        <NeedMeta where={channel.name ?? null} who={waiting?.from.label ?? null} agent={waiting?.from.kind === "agent"} at={at} />
        {writing ? (
          <Write placeholder={`Reply to ${waiting?.from.label ?? "them"}…`} busy={busy} onCancel={() => setWriting(false)}
            onSend={(text) => reply.mutate(text)} />
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setWriting(true)} className={actionClass({ variant: "primary", size: "sm" })}>
              <PenLine className="size-3.5" />Reply…</button>
            <button type="button" onClick={onDone} className={actionClass({ variant: "secondary", size: "sm" })}>Done</button>
          </div>
        )}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <ChevronRight className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
    </div>
  );
}

function ResultIcon({ kind, className }: { kind: PageResultKind; className?: string }) {
  const Icon = KIND[kind].icon;
  return <Icon className={cn("mt-[3px] shrink-0", KIND[kind].ink, className)} aria-hidden="true" />;
}

function ResultMeta({ result }: { result: PageResult }) {
  const agent = resultAgent(result);
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[12.5px] text-muted-foreground">
      <span className="truncate">{result.title}{result.block ? ` › ${result.block.title}` : ""}</span>
      {agent && <><span aria-hidden="true">·</span><AgentFace address={agent} /><span>{agent}</span></>}
      <span aria-hidden="true">·</span><span className="tabular-nums">{mobileChatTimeLabel(result.createdAt)}</span>
    </p>
  );
}

/** A problem: answered in a line that goes to whoever made the change, or checked off. */
function ProblemRow({ result, onOpen, onReply, onGotIt }: { result: PageResult; onOpen: () => void;
  onReply: (text: string) => Promise<void>; onGotIt: () => Promise<void> }) {
  const [replying, setReplying] = useState(false);
  const agent = resultAgent(result);
  // A reply or a check-off, one at a time: whether it is on its way and how it failed are read from it.
  const action = useMutation({ mutationFn: (work: Promise<void>) => work });
  const busy = action.isPending;
  const error = action.error ? userErrorMessage(action.error, "Couldn't send the message") : null;
  const act = (work: Promise<void>) => action.mutate(work);
  return (
    <div className={cn(rowClass, "grid-cols-[1.5rem_minmax(0,1fr)_auto]")} data-testid="overview-problem">
      <ResultIcon kind="problem" className="size-[17px]" />
      <div className="min-w-0">
        <button type="button" onClick={onOpen} className="block text-left text-[15px] leading-normal [overflow-wrap:anywhere]">
          {result.text}
        </button>
        <ResultMeta result={result} />
        {replying && (
          <Write placeholder={agent ? `Tell ${agent} what to do…` : "Say what should happen…"} busy={busy}
            face={agent ? <AgentFace address={agent} /> : undefined} onCancel={() => setReplying(false)}
            onSend={(text) => act(onReply(text))} />
        )}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex items-center gap-2 pl-2">
        {!replying && <button type="button" disabled={busy} onClick={() => setReplying(true)}
          className={actionClass({ variant: "quiet", size: "sm" })}>Reply</button>}
        <button type="button" disabled={busy} title="Got it" aria-label="Got it"
          onClick={() => act(onGotIt())}
          className={actionClass({ variant: "secondary", size: "icon-sm" }, "rounded-full")}><Check className="size-4" /></button>
      </div>
    </div>
  );
}

export function PageOverviewView({ spaceId, token, layout, pages, agentsOnPages, harnesses, channels, restricted, onOpenSection,
  onOpenConversation, openConversationId = null, onMarkDone, onSend, conversation, onResolveConversation,
  systemStatus = null, onDiscuss, onOpenInternalLink }: PageOverviewProps) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const phone = layout === "phone";
  const queryClient = useQueryClient();
  const overviewQuery = usePageOverview(spaceId, token, pages);
  const requestsQuery = useWaitingRequests(spaceId, token, channels);
  const liveOverviewQuery = useSpaceLiveOverview(spaceId, token, Boolean(spaceId && token));
  const liveOverview = liveOverviewQuery.data ?? null;
  const hybridLiveActive = Boolean(liveOverview?.enabled && liveOverview.channelId);
  // Where the reader stood when the Overview opened. What is new stays new for the whole visit, though
  // turning away from the tab already records it as seen.
  const [stood, setStood] = useState<{ seenAt: string | null } | null>(null);
  if (!stood && overviewQuery.data) setStood({ seenAt: overviewQuery.data.seenAt });
  const overview = useMemo(() => {
    const read = overviewQuery.data ?? EMPTY_OVERVIEW;
    return stood && stood.seenAt !== read.seenAt ? { ...read, seenAt: stood.seenAt } : read;
  }, [overviewQuery.data, stood]);
  const requests = requestsQuery.data ?? NO_REQUESTS;
  // The reader's day does not move while they look: the lists keep their order under their hands.
  const [now] = useState(() => new Date());
  const lists = useMemo(() => overviewLists(overview), [overview]);
  const changes = useMemo(() => overviewChanges(pages, overview, now), [pages, overview, now]);
  const waits = useMemo(() => overviewWaits(channels, requests), [channels, requests]);
  const cards = useMemo(() => requests.flatMap((item) => {
    const card = nornRequestMetadata({ nornRequest: item.card });
    return card ? [{ ...item, card }] : [];
  }), [requests]);
  const needed = useWorked<Need>(useMemo(() => overviewNeeds(cards, waits), [cards, waits]), needKey);
  const problems = useWorked(lists.problems, resultKey);
  const handled = needed.handled.size + problems.handled.size;
  // What was asked before the week does not stand in front of it: it is folded under one line until asked for.
  const { recent, older } = useMemo(() => overviewNeedsByAge(needed.rows, now), [needed.rows, now]);
  const [showOlder, setShowOlder] = useState(false);
  const open_ = (rows: readonly Need[]) => rows.filter((need) => !needed.handled.has(need.key)).length;
  const needs = open_(recent);
  const left = needs + problems.left;
  // A conversation opens beside the Overview once this client holds it: one outside the loaded list is read first.
  const open = (conversationId: string, at?: { messageId: string; sequence?: number }) => {
    if (conversation(conversationId)) onOpenConversation(conversationId, at);
    else void onResolveConversation(conversationId).then((found) => { if (found) onOpenConversation(conversationId, at); });
  };
  // The row the reader opened, among the several one conversation may hold. A conversation opened another way
  // (a link, a reload) marks every row it holds.
  const [opened, setOpened] = useState<string | null>(null);
  const openNeed = (need: Need, conversationId: string, at?: { messageId: string; sequence?: number }) => {
    setOpened(need.key);
    open(conversationId, at);
  };
  const isOpen = (need: Need, conversationId: string) => openConversationId === conversationId
    && (opened === null || !needed.rows.some((row) => row.key === opened) || opened === need.key);
  // Both lists are read again once something is handled: the count on the Overview's row in the list follows.
  const refresh = () => void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(spaceId)
    && (queryKey.includes("page-overview") || queryKey.includes("page-overview-requests")) });

  // Leaving the Overview, or the tab it is in, moves how far the reader has seen to the newest result it showed.
  const read = overviewQuery.data;
  const newest = changes[0]?.at;
  const shown = useRef<{ seenAt: string | null; results: Array<{ createdAt: string }> } | undefined>(undefined);
  useEffect(() => {
    shown.current = read ? { seenAt: read.seenAt, results: [...read.results, ...(newest ? [{ createdAt: newest }] : [])] } : undefined;
  }, [read, newest]);
  useEffect(() => {
    let marked: string | null = null;
    const mark = () => {
      const through = shown.current ? overviewSeenThrough(shown.current.seenAt, shown.current.results) : null;
      if (!through || through === marked) return;
      marked = through;
      void pageApi.markOverviewSeen(spaceId, token, through).then(() => queryClient.invalidateQueries({
        predicate: ({ queryKey }) => queryKey.includes("page-overview") && queryKey.includes(spaceId) }), () => undefined);
    };
    const turnedAway = () => { if (document.visibilityState === "hidden") mark(); };
    document.addEventListener("visibilitychange", turnedAway);
    return () => {
      document.removeEventListener("visibilitychange", turnedAway);
      mark();
    };
  }, [queryClient, spaceId, token]);

  const reply = async (result: PageResult, text: string) => {
    const blockId = result.block?.id ?? "";
    const live = [...(agentsOnPages.get(result.pageId) ?? [])];
    const author = resultAgent(result);
    const taker = commentTaker(live.filter((agent) => agent.name === author), blockId, (id) => Boolean(conversation(id)))
      ?? commentTaker(live, blockId, (id) => Boolean(conversation(id)));
    const origin = result.conversationIds.length === 1 ? result.conversationIds[0] : undefined;
    // No Agent is at work on the page: the reply calls one of the kind that made the change.
    const called = !taker && !origin && author && harnesses.includes(harnessOf(author)) ? `@${harnessOf(author)} ${text}` : text;
    const { body, taker: named, conversationId } = commentBody(called, harnesses, taker, live, origin);
    const target = named?.conversationId ?? conversationId;
    const home = target ? conversation(target) ?? await onResolveConversation(target) : null;
    let started = home?.id ?? null;
    await onDiscuss({ spaceId, pageId: result.pageId, blockId,
      name: result.block ? `${result.title} › ${result.block.title}` : result.title, restricted: restricted(result.pageId),
      firstMessage: body, open: false, planned: (id) => { started = id; }, ...(home ? { existing: home } : {}) });
    await pageApi.markResultHandled(spaceId, token, { pageId: result.pageId, revision: result.revision,
      ...(started ? { conversationId: started } : {}) });
    problems.handle(result, <>Sent to <Strong>{named?.name ?? author ?? "an Agent"}</Strong></>);
    refresh();
  };
  const gotIt = async (result: PageResult) => {
    await pageApi.markResultHandled(spaceId, token, { pageId: result.pageId, revision: result.revision });
    problems.handle(result, "Got it");
    refresh();
  };

  const needRow = (need: Need, older = false) => {
    const done = needed.handled.get(need.key);
    if (done) return <Receipt key={need.key} card>{done.receipt}</Receipt>;
    if (need.kind === "request") {
      const { card, channelId, messageId, pageName } = need.request;
      return <RequestRow key={need.key} request={card} channelId={channelId} at={need.at}
        where={conversation(channelId)?.name ?? pageName} open={isOpen(need, channelId)} older={older}
        token={token} userId={userId} onOpen={() => openNeed(need, channelId, { messageId })}
        onOpenInternalLink={onOpenInternalLink}
        onSettled={(receipt) => { needed.handle(need, receipt); refresh(); }} />;
    }
    const { channel } = need;
    const waiting = channel.attention;
    return <WaitRow key={need.key} channel={channel} at={need.at} open={isOpen(need, channel.id)} older={older}
      onOpen={() => openNeed(need, channel.id, waiting?.lastMessageId
        ? { messageId: waiting.lastMessageId, sequence: waiting.lastMessageSequence } : undefined)}
      onDone={() => { needed.handle(need, <>Marked <Strong>{channel.name}</Strong> done</>); onMarkDone(channel.id); }}
      onReply={async (body) => {
        if (await onSend(channel, body) === null) throw new Error("The message was not confirmed");
        needed.handle(need, <>You replied in <Strong>{channel.name}</Strong></>);
        onMarkDone(channel.id);
      }} />;
  };
  const loading = overviewQuery.isLoading || requestsQuery.isLoading;
  const skeleton = useEmptySurfaceSkeleton(loading);
  const briefingState = useOverviewBriefingStretches({ spaceId, token, now, pages });
  const titles = useMemo(() => new Map(pages.map((page) => [page.pageId, page.title])), [pages]);
  const readablePageIds = useMemo(() => new Set(pages.map((page) => page.pageId)), [pages]);
  const titleOf = (pageId: string) => titles.get(pageId) ?? null;
  const discussBriefingSelection = (selection: BriefingSelection) => {
    const target = overviewBriefingDiscussion({
      quote: selection.quote,
      windowLabel: selection.windowLabel,
      partLabel: selection.partLabel,
      pageIds: selection.pageIds,
      readablePageIds,
      restricted,
      overviewUrl: typeof window === "undefined" ? "/pages?page=overview" : window.location.href,
    });
    void onDiscuss({
      spaceId,
      ...(target.pageId ? { pageId: target.pageId } : {}),
      ...(target.pageIds.length > 0 ? { pageIds: target.pageIds } : {}),
      blockId: "",
      name: target.name,
      restricted: target.restricted,
      quote: target.quote,
      autoName: target.autoName,
    });
  };
  // A problem answered on this visit stands as its receipt above; it is in motion from the next visit on.
  const moving = lists.moving.filter(({ result }) => !problems.handled.has(resultKey(result)));
  const hasSystemStatus = Boolean(systemStatus && (systemStatus.totalMachines > 0 || systemStatus.workingAgents > 0));
  const hasPersonalRestricted = Boolean(
    hybridLiveActive && liveOverview
    && (liveOverview.personalRestricted.flows.length > 0 || liveOverview.personalRestricted.pages.length > 0),
  );
  const todo = (
    <div className="min-w-0" data-testid="overview-todo">
      {skeleton && <OverviewTodoSkeleton />}
      {briefingState.suggestedActions && (
        <section>
          <Heading title={OVERVIEW_SUGGESTED_ACTIONS_TITLE} count={briefingState.suggestedActions.calls.length}
            tone="attention" note={briefingState.suggestedActions.windowLabel} />
          <OverviewSuggestedActionsCard
            suggestedActions={briefingState.suggestedActions}
            title={titleOf}
            onOpen={(pageId) => onOpenSection(pageId, null)}
          />
        </section>
      )}
      {hasSystemStatus && systemStatus && (
        <OverviewSystemStatusCard systemStatus={systemStatus} />
      )}
      {needed.rows.length > 0 && (
        <section>
          <Heading title="Needs you" count={needs} tone={needs > 0 ? "attention" : undefined} note="asked this week" />
          {recent.length > 0 && (
            <div className="flex flex-col gap-2.5" data-testid="overview-needs-list">
              {recent.map((need) => needRow(need, false))}
            </div>
          )}
          {older.length > 0 && (
            <button type="button" aria-expanded={showOlder} onClick={() => setShowOlder((shown) => !shown)} data-testid="overview-older"
              className="mt-2 flex w-full items-center gap-1.5 rounded-lg px-3 py-1.5 text-left text-[13px] text-muted-foreground hover:bg-foreground/[0.045]">
              <ChevronRight className={cn("size-4 shrink-0 transition-transform", showOlder && "rotate-90")} aria-hidden="true" />
              {open_(older)} asked more than a week ago
            </button>
          )}
          {showOlder && older.length > 0 && (
            <div className="mt-1.5 flex flex-col gap-2" data-testid="overview-older-list">
              {older.map((need) => needRow(need, true))}
            </div>
          )}
        </section>
      )}
      {problems.rows.length > 0 && (
        <section>
          <Heading title="Problems" count={problems.left} tone={problems.left > 0 ? "alert" : undefined}
            note="reply to send it back, or check it off" />
          <div className="-mx-3">
            {problems.rows.map((result) => problems.handled.has(resultKey(result))
              ? <Receipt key={resultKey(result)}>{problems.handled.get(resultKey(result))!.receipt}</Receipt>
              : <ProblemRow key={resultKey(result)} result={result}
                onOpen={() => onOpenSection(result.pageId, result.block?.id ?? null)}
                onReply={(text) => reply(result, text)} onGotIt={() => gotIt(result)} />)}
          </div>
        </section>
      )}
      {hasPersonalRestricted && liveOverview && (
        <OverviewPersonalRestrictedCard
          personalRestricted={liveOverview.personalRestricted}
          onOpenConversation={(conversationId) => open(conversationId)}
          onOpenSection={onOpenSection}
        />
      )}
      {!loading && left === 0 && !briefingState.suggestedActions && !hasSystemStatus && !hasPersonalRestricted && (
        <div className="mt-3 flex items-start gap-3 rounded-2xl bg-foreground/[0.04] px-5 py-4 text-sm text-muted-foreground"
          data-testid="overview-clear">
          <CircleCheck className="size-6 shrink-0 text-[oklch(0.5_0.12_155)]" aria-hidden="true" />
          <p><b className="block text-base text-foreground">Nothing left to handle.</b>
            New things show up here as your Agents ask or run into trouble.</p>
        </div>
      )}
      {moving.length > 0 && (
        <section>
          <Heading title="In motion" count={moving.length} note="the answers come back here" />
          <div className="-mx-3">
            {moving.map(({ result, conversationId }) => (
              <button key={resultKey(result)} type="button" onClick={() => open(conversationId)}
                className={cn(rowClass, "w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] text-left")} data-testid="overview-moving">
                <ResultIcon kind="problem" className="size-[17px] text-muted-foreground" />
                <span className="min-w-0"><span className="block text-[15px] leading-normal">{result.text}</span><ResultMeta result={result} /></span>
                <ChevronRight className="mt-1 size-4 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const todoSectionRef = useRef<HTMLDivElement | null>(null);
  const total = handled + left;
  const showLiveOverviewControl = canShowLiveOverviewControl({
    liveOverview,
    hostname: typeof window !== "undefined" ? window.location.hostname : null,
  });
  const strip = (
    <div className="flex min-w-0 flex-1 items-center gap-3 text-sm" data-testid="overview-strip">
      {!phone && (
        <span className="inline-flex items-center gap-1.5 text-[17px] font-extrabold tracking-tight">
          <WorkspaceHistoryNav className="mr-0.5 font-normal tracking-normal" />
          <LayoutDashboard className="size-[17px]" aria-hidden="true" />{OVERVIEW_TITLE}
        </span>
      )}
      <span className="ml-auto inline-flex items-center gap-3 text-[13.5px] text-muted-foreground">
        {showLiveOverviewControl && liveOverview && (
          <LiveOverviewControlButton
            spaceId={spaceId}
            token={token}
            liveOverview={liveOverview}
            channels={channels}
            pages={pages}
            onOpenConversation={(conversationId) => open(conversationId)}
            onOpenSection={onOpenSection}
          />
        )}
        {left === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-[oklch(0.45_0.12_155)]">
            <CircleCheck className="size-[17px]" aria-hidden="true" />All caught up
          </span>
        ) : phone ? (
          <button
            type="button"
            onClick={() => todoSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="inline-flex items-center gap-1 rounded-full bg-foreground/[0.05] px-2.5 py-0.5 font-semibold whitespace-nowrap text-foreground transition-colors active:bg-foreground/[0.1]"
            data-testid="overview-left"
          >
            <b className={cn("mr-1 text-[17px] font-extrabold tracking-tight", statusInkClass("attention"))}>{left}</b>to handle
            <ChevronDown className="ml-0.5 size-3.5 text-muted-foreground" aria-hidden="true" />
          </button>
        ) : (
          <span className="font-semibold whitespace-nowrap text-foreground" data-testid="overview-left">
            <b className={cn("mr-1 text-[19px] font-extrabold tracking-tight", statusInkClass("attention"))}>{left}</b>to handle
          </span>
        )}
        {!phone && (
          <span className="h-1.5 w-40 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
            <span className="block h-full rounded-full bg-foreground transition-[width] duration-500"
              style={{ width: `${total ? Math.round((handled / total) * 100) : 0}%` }} />
          </span>
        )}
        {!phone && <span className="whitespace-nowrap tabular-nums">{handled} handled</span>}
      </span>
    </div>
  );

  return (
    <div className={cn("app-page-overview relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden", phone && "pb-[env(safe-area-inset-bottom)]")}
      data-testid="pages-overview">
      {!phone && (
        <div className="app-page-band shrink-0 px-6 lg:px-12">
          <header className="app-band-header mx-auto flex w-full max-w-[1040px] items-center">{strip}</header>
        </div>
      )}
      {/* Bottom padding lives on the inner wrapper, not the scroll container, so bottom-docked stretch headings
          stick flush to the scrollport bottom with no content peeking underneath. */}
      <div ref={scrollerRef} className={phone
        ? "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain touch-pan-y px-6"
        : "app-page-article @container min-h-0 min-w-0 flex-1 overflow-y-auto px-6 lg:px-12"}>
        {/* Where the surface has the width for both, what changed takes the wide column and what waits stands
            beside it. Under that width, and on a phone, it is one column. */}
        <div className={cn("mx-auto w-full max-w-[1040px]", phone ? "pt-1 pb-10"
          : "items-start gap-x-9 pb-24 @[760px]:grid @[760px]:grid-flow-dense @[760px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]")}>
          {phone && <div className="flex h-10 items-center">{strip}</div>}
          {/* In one column what changed leads, as it does beside: except while a conversation is open, when the
              reader is working through what waits. */}
          {openConversationId && <div className="min-w-0 @[760px]:col-start-2">{todo}</div>}
          <div className="min-w-0 @[760px]:col-start-1">
            {hybridLiveActive && liveOverview ? (
              <>
                <LiveOverviewDocumentPanel
                  spaceId={spaceId}
                  token={token}
                  liveOverview={liveOverview}
                  onOpenConversation={(conversationId) => open(conversationId)}
                  onOpenInternalLink={onOpenInternalLink}
                />
                <LiveOverviewArchiveBriefings
                  windows={briefingState.windows}
                  opened={briefingState.opened}
                  onToggle={briefingState.toggle}
                  reads={briefingState.reads}
                  title={titleOf}
                  onOpenSection={onOpenSection}
                  scrollerRef={scrollerRef}
                />
              </>
            ) : (
              <OverviewBriefings windows={briefingState.windows} opened={briefingState.opened} onToggle={briefingState.toggle}
                reads={briefingState.reads} title={titleOf} onOpenSection={onOpenSection} scrollerRef={scrollerRef} />
            )}
          </div>
          {!openConversationId && <div ref={todoSectionRef} className="min-w-0 @[760px]:col-start-2">{todo}</div>}
        </div>
        <BriefingSelectionPopover containerRef={scrollerRef} onDiscuss={discussBriefingSelection} />
      </div>
    </div>
  );
}
