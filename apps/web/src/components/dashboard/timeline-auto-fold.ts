import {
  prIsTerminalStatus,
  prReviewBadgeKind,
  prReviewNextState,
  prStatusRank,
} from "@xmatrix/core-mbt";
import {
  encodeMbtSentinelJson,
  unshieldLoneSurrogatesInValue,
  type GitHubPullRequestPendingReview,
  type OnboardingLocale,
} from "@xmatrix/protocol";
import {
  timelineExtractCommitSha,
  timelineFoldPlanJson,
  timelineParsePrRefFromTextJson,
  timelineParseWorkflowPrEventJson,
  timelinePrFactKey,
  timelinePrReviewBadgeCopyJson,
} from "#mbt/ui_models";
import {
  rebuildGitHubSlipRow,
  timelineItemGitHubFact,
  timelineItemPullRequest,
  timelineItemWorkflowRun,
} from "./conversation-activity-rows";
import type { TimelineItem } from "./workspace-shell-message-model";

/**
 * Pure PR lifecycle auto-folding. Core grouping, ranking, SHA/ref extraction,
 * and fold-plan computation are implemented in `#mbt/ui_models`; Z3-verified
 * state transitions and ranks come from `@xmatrix/core-mbt`.
 */

export type PrLifecycleStatus =
  | "opened"
  | "ci_passed"
  | "ci_failed"
  | "merged"
  | "closed"
  | "released";

export type PrReviewState = "pending_review" | "changes_requested" | "approved" | "settled";

export type AutoFoldEntry =
  | {
      kind: "item";
      id: string;
      item: TimelineItem;
    }
  | {
      kind: "pr_lifecycle";
      id: string;
      collapsed: boolean;
      needsAttention: boolean;
      reviewState: PrReviewState;
      pendingReview: boolean;
      ref: { repository: string; number: number; url: string; title?: string };
      status: PrLifecycleStatus;
      statusLabel: string;
      latestItem: TimelineItem;
      items: TimelineItem[];
      releaseLabel?: string;
      pendingReviews?: readonly GitHubPullRequestPendingReview[];
      resolvedReviewCount?: number;
    };

export interface AutoFoldContext {
  lastReadSequence?: number;
  unreadMessageIds?: ReadonlySet<string>;
  expandedGroupIds?: ReadonlySet<string>;
  prCollapseMode?: "all" | "multi_event";
}

type PrRef = { repository: string; number: number; url: string };

interface ExtractedPrEvent {
  ref: PrRef;
  status: PrLifecycleStatus;
  title?: string;
  releaseLabel?: string;
  pendingReviews?: readonly GitHubPullRequestPendingReview[];
  resolvedReviewCount?: number;
}

function isUnreadItem(item: TimelineItem, context: AutoFoldContext): boolean {
  if (item.messageId && context.unreadMessageIds?.has(item.messageId)) return true;
  return (
    context.lastReadSequence !== undefined
    && typeof item.sequence === "number"
    && Number.isFinite(item.sequence)
    && item.sequence > context.lastReadSequence
  );
}

export function prFactKey(ref: Pick<PrRef, "repository" | "number">): string {
  return timelinePrFactKey(ref.repository, ref.number);
}

export function collectPrReviewStates(items: readonly TimelineItem[]): ReadonlyMap<string, PrReviewState> {
  const states = new Map<string, PrReviewState>();
  const visit = (item: TimelineItem) => {
    if (item.recalledAt || item.sendStatus || item.isEvent) return;
    const fact = timelineItemGitHubFact(item);
    if (fact?.event === "status") {
      const key = prFactKey(fact);
      if (fact.state === "merged" || fact.state === "closed" || fact.state === "released") {
        states.set(key, "settled");
      } else if (fact.pendingReviews && fact.pendingReviews.length > 0) {
        states.set(key, "changes_requested");
      } else if (fact.reviewState) {
        states.set(key, fact.reviewState);
      }
      return;
    }
    if (fact?.event === "reviewed") {
      const key = prFactKey(fact);
      const verdict = fact.verdict.trim().toLowerCase().replace(/[\s-]+/gu, "_");
      const next = prReviewNextState(states.get(key), verdict);
      if (next) states.set(key, next);
      return;
    }
    if (item.folded && item.folded.length > 0) {
      for (const child of item.folded) visit(child);
    }
  };
  for (const item of items) visit(item);
  return states;
}

export function formatPrLifecycleStatusLabel(
  status: PrLifecycleStatus,
  releaseLabel?: string,
  locale: OnboardingLocale = "en",
): string {
  const rel = releaseLabel?.trim();
  if (locale === "zh") {
    switch (status) {
      case "opened": return "已打开";
      case "ci_passed": return "CI 通过";
      case "ci_failed": return "CI 失败";
      case "merged": return "已合并";
      case "closed": return "已关闭";
      case "released": return rel ? `已发布 ${rel}` : "已发布";
    }
  }
  switch (status) {
    case "opened": return "Opened";
    case "ci_passed": return "CI passed";
    case "ci_failed": return "CI failed";
    case "merged": return "Merged";
    case "closed": return "Closed";
    case "released": return rel ? `Released ${rel}` : "Released";
  }
}

export function prReviewBadgeCopy(
  reviewState: PrReviewState,
  pendingCount = 0,
  locale: OnboardingLocale = "en",
): { label: string; tone: "attention" | "settled" } | null {
  const kind = prReviewBadgeKind(reviewState, pendingCount);
  if (!kind) return null;
  const raw = timelinePrReviewBadgeCopyJson(kind, pendingCount);
  if (raw === undefined) return null;
  const parsed = JSON.parse(raw) as { label: string; tone: "attention" | "settled" };
  if (locale === "zh") return parsed;
  switch (kind) {
    case "changes_with_count":
      return { label: `Changes requested · ${pendingCount} pending`, tone: parsed.tone };
    case "changes_requested":
      return { label: "Changes requested", tone: parsed.tone };
    case "pending_review":
      return { label: "Pending review", tone: parsed.tone };
    case "approved":
      return { label: "Approved", tone: parsed.tone };
    default:
      return parsed;
  }
}

function extractCommitSha(item: TimelineItem): string | undefined {
  const fact = item.metadata?.xmatrixGitHubPullRequest as Record<string, unknown> | undefined;
  const run = item.metadata?.xmatrixGitHubWorkflowRun as Record<string, unknown> | undefined;
  const candidates: string[] = [];
  for (const raw of [fact?.mergeCommitSha, fact?.headSha, fact?.sha, run?.headSha, run?.sha, item.metadata?.commitSha]) {
    if (typeof raw === "string") candidates.push(raw);
  }
  return timelineExtractCommitSha(candidates, item.body);
}

function prLifecycleEventOf(
  item: TimelineItem,
  knownByNumJson: string,
  knownByShaJson: string,
): ExtractedPrEvent | undefined {
  if (item.recalledAt || item.sendStatus || item.isEvent) return undefined;

  const directRef = timelineItemPullRequest(item);
  if (directRef) {
    const fact = timelineItemGitHubFact(item);
    if (fact) {
      const title =
        "title" in fact && typeof fact.title === "string" && fact.title.trim()
          ? fact.title.trim()
          : undefined;
      switch (fact.event) {
        case "status": {
          const mapped: PrLifecycleStatus =
            fact.state === "ci_passed"
            || fact.state === "ci_failed"
            || fact.state === "merged"
            || fact.state === "closed"
            || fact.state === "released"
              ? fact.state
              : "opened";
          return {
            ref: directRef,
            status: mapped,
            ...(fact.title ? { title: fact.title } : {}),
            ...(fact.releaseLabel ? { releaseLabel: fact.releaseLabel } : {}),
            ...(fact.pendingReviews && fact.pendingReviews.length > 0
              ? { pendingReviews: fact.pendingReviews }
              : {}),
            ...(fact.resolvedReviewCount ? { resolvedReviewCount: fact.resolvedReviewCount } : {}),
          };
        }
        case "subscribed":
          return { ref: directRef, status: "opened", ...(title ? { title } : {}) };
        case "ci_passed":
        case "ci_failed":
        case "merged":
        case "closed":
          return { ref: directRef, status: fact.event, ...(title ? { title } : {}) };
        case "reviewed":
        case "commented":
          return undefined;
      }
    }
    return { ref: directRef, status: "opened" };
  }

  if (item.senderKind === "app" && item.messageId?.startsWith("app:github:follow:")) {
    const parsedRef = timelineParsePrRefFromTextJson(item.body);
    if (parsedRef !== undefined) {
      return { ref: JSON.parse(parsedRef) as PrRef, status: "opened" };
    }
  }

  const run = timelineItemWorkflowRun(item);
  if (run) {
    const runNames = run.kind === "group" ? run.runs.map((entry) => entry.name).join(" ") : run.run.name;
    const isRunningOrHandedOff = run.kind === "group" ? run.state === "running" : run.kind === "handed_off";
    const verdict =
      run.kind === "group"
        ? (run.state === "running" ? undefined : run.state)
        : run.kind === "handed_off"
          ? undefined
          : run.verdict;
    const raw = timelineParseWorkflowPrEventJson(
      runNames,
      item.body,
      run.kind === "group" ? run.commitSha : undefined,
      extractCommitSha(item),
      isRunningOrHandedOff,
      verdict,
      knownByNumJson,
      knownByShaJson,
    );
    if (raw !== undefined) {
      return unshieldLoneSurrogatesInValue(JSON.parse(raw) as ExtractedPrEvent);
    }
  }

  return undefined;
}

export function foldCompletedTimeline(
  items: readonly TimelineItem[],
  context: AutoFoldContext = {},
): AutoFoldEntry[] {
  if (items.length === 0) return [];

  let hasKnownByNum = false;
  let hasKnownBySha = false;
  const knownByNum: Record<string, PrRef> = {};
  const knownBySha: Record<string, PrRef> = {};
  const registerPrRefsFrom = (item: TimelineItem) => {
    const direct = timelineItemPullRequest(item);
    if (direct) {
      knownByNum[String(direct.number)] = direct;
      hasKnownByNum = true;
      const sha = extractCommitSha(item);
      if (sha) {
        knownBySha[sha] = direct;
        hasKnownBySha = true;
      }
    }
    if (item.githubSlip && item.folded) {
      for (const child of item.folded) registerPrRefsFrom(child);
    }
  };
  for (const item of items) registerPrRefsFrom(item);
  const knownByNumJson = hasKnownByNum ? encodeMbtSentinelJson(knownByNum) : "{}";
  const knownByShaJson = hasKnownBySha ? encodeMbtSentinelJson(knownBySha) : "{}";

  const eventSources: Array<{ item: TimelineItem; pendingReviews?: readonly GitHubPullRequestPendingReview[] }> = [];
  const planEvents: Array<Record<string, unknown>> = [];
  const multiSlipIndices: number[] = [];

  const pushEvent = (
    itemIndex: number,
    sourceItem: TimelineItem,
    event: ExtractedPrEvent,
    fromMultiSlip: boolean,
  ) => {
    const eventId = eventSources.length;
    eventSources.push({ item: sourceItem, pendingReviews: event.pendingReviews });
    planEvents.push({
      itemIndex,
      eventId,
      key: prFactKey(event.ref),
      fromMultiSlip,
      repository: event.ref.repository,
      number: event.ref.number,
      url: event.ref.url,
      status: event.status,
      statusRank: prStatusRank(event.status),
      isTerminal: prIsTerminalStatus(event.status),
      ...(event.title ? { title: event.title } : {}),
      ...(event.releaseLabel ? { releaseLabel: event.releaseLabel } : {}),
      hasPendingReviews: Boolean(event.pendingReviews && event.pendingReviews.length > 0),
      hasResolvedReviewCount: event.resolvedReviewCount !== undefined,
      resolvedReviewCount: event.resolvedReviewCount ?? 0,
      unread: isUnreadItem(sourceItem, context),
    });
  };

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]!;
    if (item.githubSlip && item.githubSlip.length > 0) {
      const multi = item.githubSlip.length > 1;
      let anyKey = false;
      for (const entry of item.githubSlip) {
        if (entry.kind === "pull_request") {
          anyKey = true;
          for (const child of entry.items) {
            const event = prLifecycleEventOf(child, knownByNumJson, knownByShaJson);
            if (event) pushEvent(index, child, event, multi);
          }
        } else {
          const event = prLifecycleEventOf(entry.item, knownByNumJson, knownByShaJson);
          if (event) {
            anyKey = true;
            pushEvent(index, entry.item, event, multi);
          }
        }
      }
      if (multi && anyKey) multiSlipIndices.push(index);
      continue;
    }
    const event = prLifecycleEventOf(item, knownByNumJson, knownByShaJson);
    if (event) pushEvent(index, item, event, false);
  }

  // Zero-JSON fast path: channels without PR lifecycle events or multi-slips
  // bypass MoonBit JSON serialization/deserialization completely on click Frame 0.
  if (planEvents.length === 0 && multiSlipIndices.length === 0) {
    return items.map((item) => ({ kind: "item", id: item.id, item }));
  }

  const reviewStatesObj: Record<string, PrReviewState> = {};
  for (const [key, state] of collectPrReviewStates(items)) reviewStatesObj[key] = state;

  type PlanEntry =
    | { kind: "item"; itemIndex: number }
    | { kind: "multi_slip"; itemIndex: number }
    | {
        kind: "pr_lifecycle";
        id: string;
        collapsed: boolean;
        needsAttention: boolean;
        reviewState: PrReviewState;
        pendingReview: boolean;
        ref: { repository: string; number: number; url: string; title?: string };
        status: PrLifecycleStatus;
        statusLabel: string;
        eventIds: number[];
        releaseLabel?: string;
        pendingReviewsEventId?: number;
        resolvedReviewCount?: number;
      };

  const plan = unshieldLoneSurrogatesInValue(
    JSON.parse(
      timelineFoldPlanJson(
        encodeMbtSentinelJson({
          itemCount: items.length,
          prCollapseMode: context.prCollapseMode ?? "all",
          expandedGroupIds: context.expandedGroupIds ? [...context.expandedGroupIds] : [],
          reviewStates: reviewStatesObj,
          multiSlipIndices,
          events: planEvents,
        }),
      ),
    ) as { activeKeys: string[]; entries: PlanEntry[] },
  );

  const activeKeySet = new Set(plan.activeKeys);
  const entries: AutoFoldEntry[] = [];
  for (const entry of plan.entries) {
    if (entry.kind === "item") {
      const item = items[entry.itemIndex]!;
      entries.push({ kind: "item", id: item.id, item });
      continue;
    }
    if (entry.kind === "multi_slip") {
      const item = items[entry.itemIndex]!;
      if (!item.githubSlip) continue;
      const remainingSlip = item.githubSlip.filter((slipEntry) => {
        if (slipEntry.kind === "pull_request") return !activeKeySet.has(prFactKey(slipEntry.ref));
        const ev = prLifecycleEventOf(slipEntry.item, knownByNumJson, knownByShaJson);
        return !ev || !activeKeySet.has(prFactKey(ev.ref));
      });
      if (remainingSlip.length > 0) {
        const retainedItem: TimelineItem =
          remainingSlip.length < item.githubSlip.length
            ? rebuildGitHubSlipRow(item, remainingSlip)
            : item;
        entries.push({ kind: "item", id: retainedItem.id, item: retainedItem });
      }
      continue;
    }
    const groupItems = entry.eventIds.map((eid) => eventSources[eid]!.item);
    const latestItem = groupItems[groupItems.length - 1]!;
    const pendingReviews =
      entry.pendingReviewsEventId !== undefined
        ? eventSources[entry.pendingReviewsEventId]?.pendingReviews
        : undefined;
    entries.push({
      kind: "pr_lifecycle",
      id: entry.id,
      collapsed: entry.collapsed,
      needsAttention: entry.needsAttention,
      reviewState: entry.reviewState,
      pendingReview: entry.pendingReview,
      ref: entry.ref,
      status: entry.status,
      statusLabel: entry.statusLabel,
      latestItem,
      items: groupItems,
      ...(entry.releaseLabel ? { releaseLabel: entry.releaseLabel } : {}),
      ...(pendingReviews && pendingReviews.length > 0 ? { pendingReviews } : {}),
      ...(entry.resolvedReviewCount ? { resolvedReviewCount: entry.resolvedReviewCount } : {}),
    });
  }

  return entries;
}

export function applyAutoFoldToTimelineRows(
  rows: readonly TimelineItem[],
  context: AutoFoldContext = {},
): TimelineItem[] {
  const entries = foldCompletedTimeline(rows, context);
  return entries.map((entry): TimelineItem => {
    if (entry.kind === "item") return entry.item;
    return {
      ...entry.latestItem,
      id: entry.id,
      folded: entry.items,
      autoFold: entry,
    };
  });
}
