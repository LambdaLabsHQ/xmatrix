"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  PageSummary,
  SpaceDreamFindingKind,
  SpaceDreamMetrics,
  SpaceDreamProposal,
  SpaceDreamRead,
  SpaceDreamRecord,
} from "@xmatrix/protocol";
import { Check, FileText, Loader2, MoonStar, Sparkles, X } from "lucide-react";

import { SkeletonBar } from "@/components/dashboard/content-skeleton";
import { actionClass } from "@/components/ui/action-tone";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { useAuth } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { BRIEFING_LEAD_CLASS, formatBriefingAsOf } from "./page-overview-briefing";
import { DREAM_TITLE, overviewTreeKey } from "./page-overview-model";

const RUNNING_POLL_MS = 4_000;

export function spaceDreamQueryKey(userId: string | null | undefined, spaceId: string | null, treeKey: string) {
  return xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "space-dream", [spaceId, treeKey]);
}

function activeDreamOf(data: SpaceDreamRead | undefined): SpaceDreamRecord | null {
  if (!data) return null;
  if (data.state === "done") return data.dream;
  if (data.state === "running" || data.state === "failed") return data.earlier;
  return null;
}

function openDreamProposalCount(dream: SpaceDreamRecord | null): number {
  const proposals = dream?.report?.proposals;
  if (!proposals) return 0;
  return proposals.filter((proposal) => !dream.proposalStates[proposal.id]).length;
}

/**
 * Memory header entry button for Space-level Memory Dream: sits directly inside
 * the Memory section header (desktop sidebar & mobile Memory tab) and observes
 * the cached Dream state without issuing eager cold-start requests.
 */
export function MemoryDreamHeaderButton({
  spaceId,
  token,
  pages,
  active,
  compact = false,
  onOpen,
}: {
  spaceId: string | null;
  token: string;
  pages: readonly PageSummary[];
  active: boolean;
  compact?: boolean;
  onOpen: () => void;
}) {
  const { user } = useAuth();
  const treeKey = useMemo(() => overviewTreeKey(pages), [pages]);
  const dreamQuery = useQuery<SpaceDreamRead>({
    queryKey: spaceDreamQueryKey(user?.id, spaceId, treeKey),
    enabled: false,
    queryFn: ({ signal }) => pageApi.dream(spaceId!, token, signal),
  });
  const data = dreamQuery.data;
  const running = data?.state === "running";
  const openCount = openDreamProposalCount(activeDreamOf(data));
  const label = running ? "Memory Dream running" : openCount > 0 ? `Memory Dream (${openCount} suggested)` : "Memory Dream";

  return (
    <button
      type="button"
      data-testid="memory-dream-entry"
      data-active={active ? "true" : "false"}
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={onOpen}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 border-0! [box-shadow:none]! backdrop-blur-none! transition-colors before:content-none! after:content-none!",
        compact
          ? "h-[22px] rounded-[5px] px-1.5 text-[11.5px] font-semibold"
          : "h-7 -my-1 rounded-[6px] px-2 text-[12.5px] font-semibold",
        active
          ? "bg-foreground/[0.11]! text-[var(--app-panel-ink,var(--foreground))]!"
          : "bg-transparent! text-[var(--app-panel-ink-muted,var(--muted-foreground))]! hover:bg-foreground/[0.06]! hover:text-[var(--app-panel-ink,var(--foreground))]!",
      )}
    >
      {running ? (
        <Loader2 className={cn(compact ? "size-3" : "size-3.5", "shrink-0 animate-spin")} aria-hidden="true" />
      ) : (
        <MoonStar className={cn(compact ? "size-3" : "size-3.5", "shrink-0")} aria-hidden="true" />
      )}
      <span>{running ? "Dreaming" : "Dream"}</span>
      {!running && openCount > 0 && (
        <span
          className={cn(statusChipClass("attention"), "px-1.5 py-0 text-[10.5px] leading-[15px] tabular-nums")}
          data-testid="memory-dream-entry-count"
        >
          {openCount}
        </span>
      )}
    </button>
  );
}

const FINDING_LABELS: Record<SpaceDreamFindingKind, { label: string; tone: "attention" | "alert" | "settled" }> = {
  contradiction: { label: "Contradiction", tone: "alert" },
  stale: { label: "Stale", tone: "attention" },
  duplicate: { label: "Duplicate", tone: "attention" },
  bloat: { label: "Bloated", tone: "settled" },
  orphan: { label: "Orphan", tone: "settled" },
  structure: { label: "Structure", tone: "settled" },
};

export function isDirectDreamProposal(proposal: SpaceDreamProposal): boolean {
  return proposal.kind === "delete_empty" || proposal.kind === "rename_page" || proposal.kind === "reparent_page";
}

export function buildDreamConsolidationPrompt(proposal: SpaceDreamProposal): string {
  const refs = [proposal.targetPageId, ...proposal.sourcePageIds]
    .filter((id, idx, arr) => arr.indexOf(id) === idx)
    .map((id) => `page:${id}`)
    .join(" ");
  const brief = proposal.agentBrief?.trim() || proposal.rationale;
  return `@auto [Memory Dream] ${proposal.title}\n\nRelated pages: ${refs}\n\nTask: ${brief}\n\nPlease read the referenced pages, reconcile or distill them cleanly in place (keeping current truth, key decisions, and open work; avoiding noise), and report what changed.`;
}

function MetricPills({ metrics }: { metrics: SpaceDreamMetrics }) {
  const pills: Array<{ text: string; warn?: boolean }> = [
    { text: `${metrics.pageCount} pages` },
    ...(metrics.bloatedPages > 0 ? [{ text: `${metrics.bloatedPages} bloated`, warn: true }] : []),
    ...(metrics.emptyOrphanPages > 0 ? [{ text: `${metrics.emptyOrphanPages} empty`, warn: true }] : []),
    ...(metrics.untitledPages > 0 ? [{ text: `${metrics.untitledPages} untitled` }] : []),
    ...(metrics.duplicateTitleClusters > 0 ? [{ text: `${metrics.duplicateTitleClusters} duplicate sets`, warn: true }] : []),
    ...(metrics.stalePages > 0 ? [{ text: `${metrics.stalePages} stale`, warn: true }] : []),
  ];
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="overview-dream-metrics">
      {pills.map((pill) => (
        <span
          key={pill.text}
          className={pill.warn
            ? cn(statusChipClass("attention"), "text-[11.5px] tabular-nums")
            : "rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[11.5px] font-semibold text-muted-foreground tabular-nums"}
        >
          {pill.text}
        </span>
      ))}
    </div>
  );
}

function DreamPageChips({
  ids,
  titleById,
  onOpen,
}: {
  ids: readonly string[];
  titleById: ReadonlyMap<string, string>;
  onOpen: (pageId: string) => void;
}) {
  const known = ids.flatMap((id) => {
    const title = titleById.get(id);
    return title ? [{ id, title }] : [];
  });
  if (known.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {known.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onOpen(item.id)}
          className="inline-flex max-w-full items-center gap-1 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[12px] text-muted-foreground hover:bg-foreground/[0.1] hover:text-foreground"
        >
          <FileText className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{item.title}</span>
        </button>
      ))}
    </div>
  );
}

export interface MemoryDreamViewProps {
  spaceId: string;
  token: string;
  layout: "desktop" | "phone";
  pages: readonly PageSummary[];
  onOpenSection: (pageId: string, blockId: string | null) => void;
  onOpenConversation: (conversationId: string) => void;
  onDiscuss: (input: {
    spaceId: string;
    pageId: string;
    blockId: string;
    name: string;
    restricted: boolean;
    firstMessage?: string;
    open?: boolean;
    planned?: (conversationId: string) => void;
  }) => Promise<unknown>;
}

/**
 * Space-level Memory Dream consolidation board opened directly from Memory:
 * pins the "Dream now" trigger in the top band and surfaces deterministic tree
 * health metrics, actionable cleanups (Apply / Consolidate / Dismiss), and
 * cross-page findings without burying them beneath Overview briefings.
 */
export function MemoryDreamView({
  spaceId,
  token,
  layout,
  pages,
  onOpenSection,
  onOpenConversation,
  onDiscuss,
}: MemoryDreamViewProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const phone = layout === "phone";
  const treeKey = useMemo(() => overviewTreeKey(pages), [pages]);
  const titleById = useMemo(() => new Map(pages.map((p) => [p.pageId, p.title || "Untitled"])), [pages]);
  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const dreamQueryKey = useMemo(
    () => spaceDreamQueryKey(user?.id, spaceId, treeKey),
    [spaceId, treeKey, user?.id],
  );

  const dreamQuery = useQuery<SpaceDreamRead>({
    queryKey: dreamQueryKey,
    enabled: Boolean(spaceId && token && user?.id),
    refetchInterval: ({ state: { data } }) => (data?.state === "running" ? RUNNING_POLL_MS : false),
    queryFn: ({ signal }) => pageApi.dream(spaceId, token, signal),
  });

  const invalidateDreamAndTree = () => {
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey.includes(spaceId) && (queryKey.includes("space-dream") || queryKey.includes("page-tree") || queryKey.includes("page-overview")),
    });
  };

  const runMutation = useMutation({
    mutationFn: () => pageApi.runDream(spaceId, token),
    onSuccess: (next) => {
      setActionError(null);
      queryClient.setQueryData(dreamQueryKey, next);
    },
    onError: (err) => setActionError(userErrorMessage(err, "That didn't work")),
  });

  const data = dreamQuery.data;
  const activeDream = activeDreamOf(data);
  const running = data?.state === "running" || runMutation.isPending;
  const behind = data?.state === "done" && data.behind;
  const metrics = data?.state === "none" ? data.metrics : (activeDream?.metrics ?? data?.dream?.metrics ?? null);

  const handleApply = async (dreamId: string, proposal: SpaceDreamProposal) => {
    setBusyProposalId(proposal.id);
    setActionError(null);
    try {
      await pageApi.applyDreamProposal(spaceId, dreamId, proposal.id, token);
      invalidateDreamAndTree();
    } catch (err) {
      setActionError(userErrorMessage(err, "That didn't work"));
    } finally {
      setBusyProposalId(null);
    }
  };

  const handleDelegate = async (dreamId: string, proposal: SpaceDreamProposal) => {
    setBusyProposalId(proposal.id);
    setActionError(null);
    try {
      let createdConversationId: string | undefined;
      await onDiscuss({
        spaceId,
        pageId: proposal.targetPageId,
        blockId: "",
        name: `Dream · ${proposal.title}`.slice(0, 80),
        restricted: false,
        firstMessage: buildDreamConsolidationPrompt(proposal),
        open: true,
        planned: (id) => {
          createdConversationId = id;
        },
      });
      await pageApi.markDreamProposal(spaceId, dreamId, proposal.id, token, {
        status: "delegated",
        ...(createdConversationId ? { conversationId: createdConversationId } : {}),
        note: "Delegated to Agent consolidation Flow",
      });
      invalidateDreamAndTree();
    } catch (err) {
      setActionError(userErrorMessage(err, "That didn't work"));
    } finally {
      setBusyProposalId(null);
    }
  };

  const handleDismiss = async (dreamId: string, proposalId: string) => {
    setBusyProposalId(proposalId);
    setActionError(null);
    try {
      await pageApi.markDreamProposal(spaceId, dreamId, proposalId, token, { status: "dismissed" });
      invalidateDreamAndTree();
    } catch (err) {
      setActionError(userErrorMessage(err, "That didn't work"));
    } finally {
      setBusyProposalId(null);
    }
  };

  const proposals = activeDream?.report?.proposals ?? [];
  const openProposals = proposals.filter((p) => !activeDream?.proposalStates[p.id]);
  const resolvedProposals = proposals.filter((p) => Boolean(activeDream?.proposalStates[p.id]));

  const strip = (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 text-sm" data-testid="memory-dream-strip">
      {!phone && (
        <span className="inline-flex items-center gap-1.5 text-[17px] font-extrabold tracking-tight">
          <MoonStar className="size-[17px]" aria-hidden="true" />
          {DREAM_TITLE}
        </span>
      )}
      {openProposals.length > 0 && (
        <span className={statusChipClass("attention")} data-testid="overview-dream-open-count">
          {openProposals.length}
        </span>
      )}
      {activeDream?.completedAt && (
        <span className="truncate text-[12.5px] text-muted-foreground tabular-nums">
          {formatBriefingAsOf(activeDream.completedAt)}
          {behind ? " · tree changed" : ""}
        </span>
      )}
      <button
        type="button"
        disabled={running || pages.length === 0}
        onClick={() => runMutation.mutate()}
        data-testid="overview-dream-run-button"
        className={cn(actionClass({ variant: "primary", size: "sm" }), "ml-auto shrink-0")}
      >
        {running ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="size-3.5" aria-hidden="true" />}
        <span>{running ? "Dreaming…" : "Dream now"}</span>
      </button>
    </div>
  );

  return (
    <div
      className={cn(
        "app-page-overview relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
        phone && "pb-[env(safe-area-inset-bottom)]",
      )}
      data-testid="overview-dream"
    >
      {!phone && (
        <div className="app-page-band shrink-0 px-6 lg:px-12">
          <header className="app-band-header mx-auto flex w-full max-w-[840px] items-center">{strip}</header>
        </div>
      )}
      <div
        className={phone
          ? "min-h-0 min-w-0 flex-1 overflow-y-auto px-6"
          : "app-page-article min-h-0 min-w-0 flex-1 overflow-y-auto px-6 lg:px-12"}
      >
        <div className={cn("mx-auto flex w-full max-w-[840px] flex-col gap-4", phone ? "pt-1 pb-10" : "pt-5 pb-24")}>
          {phone && <div className="flex min-h-10 items-center">{strip}</div>}

          {metrics && metrics.pageCount > 0 && <MetricPills metrics={metrics} />}

          {actionError && (
            <p role="alert" className="text-[13px] text-destructive">
              {actionError}
            </p>
          )}

          {dreamQuery.isLoading && (
            <div className={cn(BRIEFING_LEAD_CLASS, "app-skeleton-inert flex flex-col gap-1.5 text-[14.5px]")} role="status" aria-label="Loading Memory Dream">
              <SkeletonBar width="90%" />
              <SkeletonBar width="68%" />
            </div>
          )}

          {running && (
            <div className="rounded-2xl bg-foreground/[0.04] px-4 py-3 text-[13.5px] text-muted-foreground" data-testid="overview-dream-running">
              Consolidating open Memory tree across {metrics?.pageCount ?? pages.length} pages…
            </div>
          )}

          {data?.state === "failed" && !running && (
            <div className="rounded-2xl bg-destructive/8 px-4 py-3 text-[13px] text-destructive" data-testid="overview-dream-failed">
              Last Memory Dream did not complete ({data.dream.errorText ?? "unknown error"}). Click &ldquo;Dream now&rdquo; to retry.
            </div>
          )}

          {data?.state === "none" && !running && (
            <div className="rounded-2xl bg-foreground/[0.04] px-4 py-3.5 text-[13.5px] text-muted-foreground" data-testid="overview-dream-empty">
              Memory Dream scans your open Memory tree to catch cross-page contradictions, stale tasks, duplicate drafts, bloated pages, and empty orphans — automatically every 24 hours or whenever you trigger it.
            </div>
          )}

          {activeDream?.report && (
            <>
              {activeDream.report.lead && (
                <p
                  className={cn(BRIEFING_LEAD_CLASS, "text-[14.5px]")}
                  data-testid="overview-dream-lead"
                >
                  {activeDream.report.lead}
                </p>
              )}

              {openProposals.length > 0 && (
                <div className="flex flex-col gap-2" data-testid="overview-dream-proposals">
                  <h3 className={cn("text-[12px] font-bold tracking-wide uppercase", statusInkClass("attention"))}>
                    Suggested cleanups
                  </h3>
                  <div className="app-paper-card app-ask-card flex flex-col divide-y divide-foreground/10 px-3.5 py-1.5" data-ask-card="open">
                    {openProposals.map((proposal) => {
                      const direct = isDirectDreamProposal(proposal);
                      const busy = busyProposalId === proposal.id;
                      const relatedIds = [proposal.targetPageId, ...proposal.sourcePageIds];
                      return (
                        <div key={proposal.id} className="flex flex-col gap-1.5 py-2.5" data-testid="overview-dream-proposal">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-[14px] font-bold [overflow-wrap:anywhere]">{proposal.title}</div>
                              <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                                {proposal.rationale}
                              </p>
                              <DreamPageChips
                                ids={relatedIds}
                                titleById={titleById}
                                onOpen={(pageId) => onOpenSection(pageId, null)}
                              />
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {direct ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleApply(activeDream.dreamId, proposal)}
                                  className={actionClass({ variant: "primary", size: "sm" })}
                                >
                                  {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
                                  <span>Apply</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDelegate(activeDream.dreamId, proposal)}
                                  className={actionClass({ variant: "secondary", size: "sm" })}
                                >
                                  {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="size-3.5" aria-hidden="true" />}
                                  <span>Consolidate</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                title="Dismiss"
                                aria-label="Dismiss"
                                onClick={() => void handleDismiss(activeDream.dreamId, proposal.id)}
                                className={actionClass({ variant: "quiet", size: "icon-sm" }, "rounded-full")}
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeDream.report.findings.length > 0 && (
                <div className="flex flex-col gap-2" data-testid="overview-dream-findings">
                  <h3 className="text-[12px] font-bold tracking-wide text-muted-foreground uppercase">Findings</h3>
                  <ul className="flex flex-col divide-y divide-foreground/10">
                    {activeDream.report.findings.map((finding) => {
                      const badge = FINDING_LABELS[finding.kind];
                      return (
                        <li key={finding.id} className="py-2.5 first:pt-1 last:pb-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={statusChipClass(badge.tone)}>{badge.label}</span>
                            <span className="text-[14px] font-bold [overflow-wrap:anywhere]">{finding.title}</span>
                          </div>
                          <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                            {finding.detail}
                          </p>
                          <DreamPageChips
                            ids={finding.pages}
                            titleById={titleById}
                            onOpen={(pageId) => onOpenSection(pageId, null)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {resolvedProposals.length > 0 && (
                <ul className="flex flex-col gap-1 text-[12.5px] text-muted-foreground" data-testid="overview-dream-resolved">
                  {resolvedProposals.map((proposal) => {
                    const res = activeDream.proposalStates[proposal.id]!;
                    return (
                      <li key={proposal.id} className="flex items-center gap-1.5">
                        <Check className="size-3.5 shrink-0 text-[oklch(0.5_0.12_155)]" aria-hidden="true" />
                        <span className="truncate">{proposal.title}</span>
                        <span className="shrink-0">· {res.status}</span>
                        {res.conversationId && (
                          <button
                            type="button"
                            onClick={() => onOpenConversation(res.conversationId!)}
                            className="shrink-0 font-medium text-foreground underline underline-offset-2"
                          >
                            Open Flow
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
