"use client";

import { Fragment, type ReactNode } from "react";
import { prSlipCollapsedPrefixCount } from "@xmatrix/core-mbt";
import {
  ChevronRight, CircleCheck, CircleDot, CircleX, Eye, GitMerge, GitPullRequest, GitPullRequestClosed,
  MessageSquare, Timer, type LucideIcon, type LucideProps,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass, statusInkClass, type StatusTone } from "@/components/ui/status-tone";
import { useNow } from "./agent-work-intent";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import {
  CONNECTOR_RECEIPT_CLASS,
  CONNECTOR_RECEIPT_DETAIL_CLASS,
  CONNECTOR_RECEIPT_HEAD_CLASS,
  CONNECTOR_RECEIPT_ICON_CLASS,
  CONNECTOR_RECEIPT_SUBJECT_CLASS,
} from "./connector-receipt-card";
import { RichMessageContent, WorkingCursorCaret } from "./workspace-shell-rich-message";
import { DiffStatSummary, sumStepDiffStats, WorkStepDiffRow } from "./unified-diff-view";
import {
  formatGitHubRunningElapsed,
  pullRequestRunningCiStartedAt,
  timelineItemActivity,
  timelineItemGitHubFact,
  timelineItemWorkflowRun,
  workflowRunEntryStartedAt,
} from "./conversation-activity-rows";
import {
  buildProofTermActorGroups,
  formatActorProofLine,
  formatProofDuration,
  type ProofTermActorGroup,
  type ProofTermSummary,
} from "./proof-term-model";
import { prFactKey, prReviewBadgeCopy, type PrReviewState } from "./timeline-auto-fold";
import { summarizeWorkSteps, WORK_FOLD_SUMMARY_CLASS } from "./work-activity-summary";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";
import {
  channelActivityLine,
  githubWorkflowRunEntryStatusLabel,
  githubWorkflowRunGroupStateLabel,
  type ChannelActivity,
  type GitHubPullRequestFact,
  type GitHubPullRequestPendingReview,
  type GitHubWorkflowRunFact,
  type GitHubWorkflowRunRef,
} from "@xmatrix/protocol";

/** Same spin as @-invocation chips: HTML container rotates; SVG stays static for paint cost. */
const CI_RUNNING_SPINNER_CLASS =
  "app-ci-spinner animate-[invocation-spin_1.2s_linear_infinite] motion-reduce:animate-none";

/** Warm luminous brass ink for live CI/workflow progress rings on warm paper. */
const CI_RUNNING_MARK_INK = "text-[oklch(0.64_0.15_72)]";

/** Precision dual-ring + core-dot mark inspired by GitHub's pending check indicator. */
const CiRunningRingIcon = (({ size = 15, className, ...props }: LucideProps) => (
  <svg
    viewBox="0 0 16 16"
    width={size}
    height={size}
    fill="none"
    className={className}
    {...props}
  >
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.6" />
    <path d="M 8 2 A 6 6 0 0 1 13.2 11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    <circle cx="8" cy="8" r="2.1" fill="currentColor" />
  </svg>
)) as unknown as LucideIcon;

function exhaustive(value: never): never {
  throw new Error(`Unhandled GitHub fact: ${JSON.stringify(value)}`);
}

/*
 * What is not talk (docs/design/conversation-activity.md §4.1): GitHub's pull
 * request facts and people's reviews are GitHub's messages whose bodies are
 * the same tinted slip as every other App's receipt (PullRequestSlip,
 * GitHubWordsSlip).
 */

function Time({ value, className }: { value: string; className?: string }) {
  return (
    <time dateTime={value} title={formatMessageDateTime(value)} className={cn("shrink-0 tabular-nums", className)}>
      {formatMessageTimestamp(value)}
    </time>
  );
}

function entryAnchorId(item: TimelineItem): string | undefined {
  return item.messageId ? `message:${item.messageId}` : undefined;
}

function ExternalLink({ url, label, className, children }: { url: string; label?: string; className?: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={label} title={label}
      className={cn("text-foreground underline-offset-2 hover:underline", className)}>
      {children}
    </a>
  );
}

/** A pull request as `#121`; its repository is in the link's name and tooltip, not on every line. */
function PullRef({ repository, number, url }: { repository: string; number: number; url: string }) {
  return <ExternalLink url={url} label={`${repository}#${number}`}>#{number}</ExternalLink>;
}

/**
 * Whether an entry is a step a person reads. The subscription is how the steps
 * after it get here, not a step of the pull request: it names the pull request
 * (its title) and is context for Agents, but says nothing on the line.
 */
function isPullRequestStep(item: TimelineItem): boolean {
  return timelineItemGitHubFact(item)?.event !== "subscribed";
}

function FailedChecksSummary({
  label,
  checks,
  more,
  superseded,
  zh,
}: {
  label: string;
  checks: ReadonlyArray<{ name: string; url?: string }>;
  more: number;
  superseded?: boolean;
  zh?: boolean;
}) {
  return (
    <span
      className={superseded ? "[&_a]:text-inherit" : statusInkClass("alert", "[&_a]:text-inherit")}
      {...(superseded ? { "data-ci": "superseded" } : {})}
    >
      {label}
      {checks.length > 0 && ": "}
      {checks.map((check, index) => (
        <Fragment key={`${index}:${check.name}`}>
          {index > 0 && ", "}
          {check.url ? <ExternalLink url={check.url}>{check.name}</ExternalLink> : check.name}
        </Fragment>
      ))}
      {more > 0 && (zh ? `，另有 ${more} 项` : `, and ${more} more`)}
    </span>
  );
}

/** One step of a pull request, in words: "opened by claude:1", "CI passed", "merged". */
function PullRequestStep({ item, superseded }: {
  item: TimelineItem;
  /** A later CI verdict replaced this one: a failure that was fixed is history, not an alarm. */
  superseded?: boolean;
}) {
  const activity = timelineItemActivity(item);
  const fact = timelineItemGitHubFact(item);
  const runningCiStartedAt = activity?.kind !== "pull_request" && fact?.event === "status" && fact.latestCi?.state === "running"
    ? pullRequestRunningCiStartedAt(fact.latestCi, item)
    : undefined;
  const now = useNow(1_000, Boolean(runningCiStartedAt));
  if (activity?.kind === "pull_request") return <>opened by {item.author}</>;
  if (!fact) return null;
  switch (fact.event) {
    case "ci_passed":
      return <>CI passed</>;
    case "ci_failed":
      return <FailedChecksSummary label="CI failed" checks={fact.failed} more={fact.more} superseded={superseded} />;
    case "merged":
    case "closed":
      return <>{fact.event}{fact.actor && ` by ${fact.actor}`}</>;
    case "status": {
      const ci = fact.latestCi;
      const parts: ReactNode[] = [];
      if (ci) {
        const sha = ci.sha.slice(0, 7);
        if (ci.state === "running") {
          const elapsed = formatGitHubRunningElapsed(runningCiStartedAt, now);
          parts.push(
            <span
              key="ci"
              data-ci-elapsed={elapsed}
              title={runningCiStartedAt ? formatMessageDateTime(runningCiStartedAt) : undefined}
              className={statusInkClass("attention", "tabular-nums")}
            >
              CI ({sha}) 运行中{elapsed ? ` · ${elapsed}` : ""}
            </span>,
          );
        } else if (ci.state === "passed") {
          parts.push(<span key="ci">CI ({sha}) 通过</span>);
        } else {
          parts.push(
            <FailedChecksSummary
              key="ci"
              label={`CI (${sha}) 失败`}
              checks={ci.failed ?? []}
              more={ci.more ?? 0}
              superseded={superseded}
              zh
            />,
          );
        }
      }
      if (fact.state === "merged") parts.push(<span key="end">已合并{fact.actor ? ` (${fact.actor})` : ""}</span>);
      else if (fact.state === "closed") parts.push(<span key="end">已关闭{fact.actor ? ` (${fact.actor})` : ""}</span>);
      else if (fact.state === "released") {
        parts.push(<span key="end">{fact.releaseLabel ? `已发布 ${fact.releaseLabel}` : "已发布"}</span>);
      }
      if (parts.length === 0) return null;
      return (
        <>
          {parts.map((part, idx) => (
            <Fragment key={idx}>
              {idx > 0 && " · "}
              {part}
            </Fragment>
          ))}
        </>
      );
    }
    case "subscribed":
    case "reviewed":
    case "commented":
      return null;
    default:
      return exhaustive(fact);
  }
}

type PullRequestState = {
  icon: LucideIcon;
  tone: StatusTone;
  title?: string;
  ended?: boolean;
  /** CI still running: the head mark spins like GitHub's pending check. */
  spinning?: boolean;
  reviewState?: PrReviewState;
  pendingReviews?: readonly GitHubPullRequestPendingReview[];
  resolvedReviewCount?: number;
};

/**
 * Where the pull request stands after these steps, said once by its mark (the
 * steps beneath say how it got there), and its title once GitHub said it.
 */
function pullRequestState(items: readonly TimelineItem[]): PullRequestState {
  let state: PullRequestState = { icon: GitPullRequest, tone: "settled" };
  for (const item of items) {
    const fact = timelineItemGitHubFact(item);
    if (!fact) continue;
    switch (fact.event) {
      case "status": {
        const title = fact.title ?? state.title;
        const ended = fact.state === "merged" || fact.state === "closed" || fact.state === "released";
        const pendingReviews = ended ? undefined : fact.pendingReviews;
        const resolvedReviewCount = fact.resolvedReviewCount ?? state.resolvedReviewCount;
        const reviewState: PrReviewState | undefined = ended
          ? "settled"
          : pendingReviews && pendingReviews.length > 0
            ? "changes_requested"
            : fact.reviewState;
        const extra = {
          ...(reviewState ? { reviewState } : {}),
          ...(pendingReviews && pendingReviews.length > 0 ? { pendingReviews } : {}),
          ...(resolvedReviewCount ? { resolvedReviewCount } : {}),
        };
        if (fact.state === "merged" || fact.state === "released") {
          state = { icon: GitMerge, tone: "settled", title, ended: true, ...extra, reviewState: "settled" };
        } else if (fact.state === "closed") {
          state = { icon: GitPullRequestClosed, tone: "secondary", title, ended: true, ...extra, reviewState: "settled" };
        } else if (fact.state === "ci_failed") {
          state = { icon: CircleX, tone: "alert", title, ...extra };
        } else if (fact.state === "ci_passed") {
          state = { icon: CircleCheck, tone: "settled", title, ...extra };
        } else if (fact.state === "ci_running") {
          state = { icon: CiRunningRingIcon, tone: "attention", title, spinning: true, ...extra };
        } else {
          state = { icon: GitPullRequest, tone: "settled", title, ...extra };
        }
        break;
      }
      case "merged":
        state = { icon: GitMerge, tone: "settled", title: fact.title, ended: true };
        break;
      case "closed":
        state = { icon: GitPullRequestClosed, tone: "secondary", title: fact.title, ended: true };
        break;
      case "ci_failed":
        state = { ...state, icon: CircleX, tone: "alert" };
        break;
      case "ci_passed":
        state = { ...state, icon: CircleCheck, tone: "settled" };
        break;
      case "subscribed":
      case "reviewed":
      case "commented":
        break;
      default:
        exhaustive(fact);
    }
  }
  return state;
}

function SlipHead({ icon: Icon, tone, children, time, passed, spinning }: {
  icon: LucideIcon; tone: StatusTone; children: ReactNode; time?: string;
  /** CI passed: the tick is green, like a connected App's tick, so a pass reads at a glance beside a red failure. */
  passed?: boolean;
  /** In-progress CI/workflow: spin like GitHub's pending mark (HTML wrapper, static SVG). */
  spinning?: boolean;
}) {
  const ink = passed ? "text-[oklch(0.696_0.17_162.48)]" : spinning ? CI_RUNNING_MARK_INK : statusInkClass(tone);
  return (
    <p className={cn(CONNECTOR_RECEIPT_HEAD_CLASS, "items-start")}>
      {spinning ? (
        <AnimatedIcon
          icon={Icon}
          aria-hidden="true"
          size={15}
          data-ci="running"
          className={cn(CONNECTOR_RECEIPT_ICON_CLASS, "mt-[2.5px]", CI_RUNNING_SPINNER_CLASS, ink)}
        />
      ) : (
        <Icon
          aria-hidden="true"
          className={cn(CONNECTOR_RECEIPT_ICON_CLASS, "mt-[2.5px]", ink)}
          {...(passed ? { "data-ci": "passed" } : {})}
        />
      )}
      <span className={cn(CONNECTOR_RECEIPT_SUBJECT_CLASS, "min-w-0")}>{children}</span>
      {time && <Time value={time} className="ml-auto pl-3 text-xs leading-[19.6px] text-muted-foreground" />}
    </p>
  );
}

function shortPendingLocation(path: string, line?: number): string {
  const leaf = path.split("/").filter(Boolean).pop() ?? path;
  return line ? `${leaf}:${line}` : leaf;
}

/**
 * Quiet paper-like pending review list attached beneath a PR fact block
 * ("Reviews are pending items"). Wraps cleanly on 390px without nested boxes.
 */
export function PendingReviewsList({
  items,
  className,
}: {
  items: readonly GitHubPullRequestPendingReview[];
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <ul
      data-testid="pr-pending-reviews"
      className={cn(
        "mt-1.5 space-y-1 border-l-2 border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_45%,transparent)] pl-2.5 text-[12.5px] leading-[1.45]",
        className,
      )}
    >
      {items.map((item) => {
        const fullLocation = item.path ? `${item.path}${item.line ? `:${item.line}` : ""}` : undefined;
        const shortLocation = item.path ? shortPendingLocation(item.path, item.line) : undefined;
        const kindLabel = item.kind === "changes_requested" ? "请求修改" : "审查意见";
        return (
          <li
            key={item.id}
            data-testid="pr-pending-review-item"
            data-pending-kind={item.kind}
            className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-foreground/90"
          >
            <span
              aria-hidden="true"
              className="mt-[6px] size-1.5 shrink-0 self-start rounded-full bg-[var(--m-ink-attention,var(--accent))]"
            />
            <span className={statusInkClass("attention", "shrink-0 text-[11.5px] font-medium")}>
              {kindLabel}
            </span>
            <span className="shrink-0 font-medium text-foreground">{item.actor}</span>
            {shortLocation ? (
              <code
                title={fullLocation}
                className="max-w-full shrink-0 break-all font-mono text-[11.5px] text-muted-foreground"
              >
                {shortLocation}
              </code>
            ) : null}
            <span className="min-w-[10rem] max-w-full flex-1 truncate text-muted-foreground">
              {item.url ? (
                <ExternalLink url={item.url} label={`${item.actor}: ${item.summary}`}>
                  {item.summary}
                </ExternalLink>
              ) : (
                item.summary
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The body of GitHub's message for a stretch of pull request facts, on the
 * tinted slip every App's receipt is drawn on (connector-receipt-card.tsx):
 * one entry per pull request, its mark and `#121 Reload on reconnect`, over
 * its steps `opened by claude:1 · CI passed · merged`. A stretch of several
 * messages puts its latest time on its entry when that is not the header's.
 */
function collapsedSlipSummaryLabel(entries: readonly GitHubSlipEntry[]): string {
  const refs: string[] = [];
  let allMergedPrs = true;
  for (const entry of entries) {
    if (entry.kind === "pull_request") {
      refs.push(`#${entry.ref.number}`);
      const lastFact = [...entry.items].reverse().map(timelineItemGitHubFact).find(Boolean);
      const isMerged = lastFact?.event === "merged"
        || (lastFact?.event === "status" && (lastFact.state === "merged" || lastFact.state === "released"));
      if (!isMerged) allMergedPrs = false;
    } else {
      allMergedPrs = false;
      const fact = timelineItemWorkflowRun(entry.item);
      if (fact?.kind === "group" && fact.commitSha) {
        refs.push(fact.commitSha);
      }
    }
  }
  const preview = refs.slice(0, 5).join(", ");
  const overflow = refs.length > 5 ? ` +${refs.length - 5}` : "";
  if (allMergedPrs && refs.length > 0) {
    return `较早 ${entries.length} 个已合并 PR（${preview}${overflow}）`;
  }
  return refs.length > 0
    ? `较早 ${entries.length} 项（${preview}${overflow}）`
    : `较早 ${entries.length} 项`;
}

export function PullRequestSlip({
  entries,
  reviewStatesByPr,
}: {
  entries: readonly GitHubSlipEntry[];
  reviewStatesByPr?: ReadonlyMap<string, PrReviewState>;
}) {
  const pullRequests = entries
    .filter((entry): entry is Extract<GitHubSlipEntry, { kind: "pull_request" }> => entry.kind === "pull_request")
    .map((entry) => `#${entry.ref.number}`)
    .join(" ");

  const collapsedCount = prSlipCollapsedPrefixCount(entries.length);
  const collapsedEntries = collapsedCount > 0 ? entries.slice(0, collapsedCount) : [];
  const visibleEntries = collapsedCount > 0 ? entries.slice(collapsedCount) : entries;

  const renderEntry = (entry: GitHubSlipEntry, index: number) => {
    const separatorClass = index > 0 ? "border-t border-foreground/[0.06] pt-2" : undefined;
    if (entry.kind === "workflow_run") {
      return <WorkflowRunEntry key={entry.item.id} item={entry.item} timed={entries.length > 1} className={separatorClass} />;
    }
    const { ref, items, title } = entry;
    const state = pullRequestState(items);
    const pendingReviews = state.ended ? [] : (state.pendingReviews ?? []);
    const hasPendingReviews = pendingReviews.length > 0;
    const reviewState: PrReviewState = state.ended
      ? "settled"
      : hasPendingReviews
        ? "changes_requested"
        : (state.reviewState ?? reviewStatesByPr?.get(prFactKey(ref)) ?? "pending_review");
    const pendingReview = reviewState === "pending_review" || reviewState === "changes_requested" || hasPendingReviews;
    const unfinished = !state.ended && (pendingReview || state.tone === "alert");
    const reviewBadge = prReviewBadgeCopy(reviewState, pendingReviews.length);
    const headTone: StatusTone =
      state.tone === "alert"
        ? "alert"
        : !state.ended && (hasPendingReviews || (pendingReview && state.icon === GitPullRequest))
          ? "attention"
          : state.tone;
    const steps = items.filter(isPullRequestStep);
    const resolvedCount = !hasPendingReviews ? (state.resolvedReviewCount ?? 0) : 0;
    const lastVerdict = steps.reduce((found, item, index) => {
      const event = timelineItemGitHubFact(item)?.event;
      return event === "ci_passed" || event === "ci_failed" ? index : found;
    }, -1);
    const last = items[items.length - 1]!;
    const time = entries.length > 1
      || formatMessageTimestamp(last.sentAt) !== formatMessageTimestamp(items[0]!.sentAt) ? last.sentAt : undefined;
    return (
      <div
        key={`${ref.repository}#${ref.number}`}
        className={cn("app-connector-receipt-entry", separatorClass)}
        data-pull-request={`#${ref.number}`}
        data-pr-review-state={reviewState}
        data-pr-pending-count={pendingReviews.length > 0 ? String(pendingReviews.length) : undefined}
        data-pr-unfinished={unfinished ? "true" : undefined}
      >
        <SlipHead
          icon={state.icon}
          tone={headTone}
          passed={state.icon === CircleCheck}
          spinning={state.spinning}
          {...(time ? { time } : {})}
        >
          <PullRef {...ref} />{(state.title || title) && <> {state.title || title}</>}
          {reviewBadge && (
            <span
              data-testid="pr-pending-review-badge"
              className={statusChipClass(reviewBadge.tone, "ml-1.5 align-middle")}
            >
              {reviewBadge.label}
            </span>
          )}
        </SlipHead>
        {items.filter((item) => !isPullRequestStep(item)).map((item) => (
          <span key={item.id} id={entryAnchorId(item)} aria-hidden="true" />
        ))}
        {(steps.length > 0 || resolvedCount > 0) && (
          <p className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "text-[13px] text-muted-foreground")}>
            {steps.map((item, index) => (
              <span key={item.id} id={entryAnchorId(item)} title={formatMessageDateTime(item.sentAt)}>
                {index > 0 && " · "}<PullRequestStep item={item} superseded={index < lastVerdict} />
              </span>
            ))}
            {resolvedCount > 0 && (
              <span data-testid="pr-resolved-reviews-note">
                {steps.length > 0 && " · "}已解决 {resolvedCount} 条审查
              </span>
            )}
          </p>
        )}
        <PendingReviewsList items={pendingReviews} className={CONNECTOR_RECEIPT_DETAIL_CLASS} />
      </div>
    );
  };

  return (
    <div className={CONNECTOR_RECEIPT_CLASS} data-pull-requests={pullRequests}>
      {collapsedEntries.length > 0 ? (
        <>
          <details
            className="group/collapsed"
            data-testid="pr-slip-collapsed-group"
            data-collapsed-count={collapsedEntries.length}
          >
            <summary className="flex cursor-pointer list-none items-center gap-[7px] py-0.5 text-[12.5px] text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden="true" className="size-[15px] shrink-0 opacity-75 transition-transform group-open/collapsed:rotate-90" />
              <span className="min-w-0 truncate">{collapsedSlipSummaryLabel(collapsedEntries)}</span>
            </summary>
            <div className="mt-2.5 flex flex-col gap-2.5 border-l border-border/50 pl-3">
              {collapsedEntries.map(renderEntry)}
            </div>
          </details>
          {visibleEntries.map(renderEntry)}
        </>
      ) : (
        entries.map(renderEntry)
      )}
    </div>
  );
}

function WorkflowRunLink({ repository, run }: { repository: string; run: GitHubWorkflowRunRef }) {
  return (
    <>
      <ExternalLink url={run.url} label={`${repository}: ${run.name}${run.number ? ` #${run.number}` : ""}`}>
        {run.name}
      </ExternalLink>
      {run.number && <> <span className="font-normal text-muted-foreground">#{run.number}</span></>}
    </>
  );
}

function workflowRunPresentation(fact: Exclude<GitHubWorkflowRunFact, { kind: "group" }>): {
  head: GitHubWorkflowRunRef;
  verdict: string;
  detail?: { label: "replaced by" | "replaced"; run: GitHubWorkflowRunRef; suffix: "following" | "cancelled" };
} {
  switch (fact.kind) {
    case "completed":
      return { head: fact.run, verdict: fact.verdict };
    case "handed_off":
      return {
        head: fact.run,
        verdict: "cancelled",
        detail: { label: "replaced by", run: fact.replacedBy, suffix: "following" },
      };
    case "replaced_and_completed":
      return {
        head: fact.replacedBy,
        verdict: fact.verdict,
        detail: { label: "replaced", run: fact.run, suffix: "cancelled" },
      };
    default:
      return exhaustive(fact);
  }
}

/**
 * A followed workflow run's verdict as one entry of GitHub's slip: its mark,
 * then its name linked to the run. The repository is in the link's tooltip.
 * A cancelled run handed off to a replacement notes the other run beneath it;
 * when that replacement already finished, its own verdict heads the entry.
 */
function WorkflowRunEntry({ item, timed, className }: { item: TimelineItem; timed: boolean; className?: string }) {
  const fact = timelineItemWorkflowRun(item);
  const isGroupRunning = fact?.kind === "group" && fact.state === "running";
  const now = useNow(1_000, isGroupRunning);
  if (!fact) return null;
  if (fact.kind === "group") {
    const passed = fact.state === "passed";
    const failed = fact.state === "failed";
    const running = fact.state === "running";
    const icon = passed ? CircleCheck : failed ? CircleX : running ? CiRunningRingIcon : CircleDot;
    const tone: StatusTone = failed ? "alert" : passed ? "settled" : running ? "attention" : "secondary";
    const stateText = githubWorkflowRunGroupStateLabel(fact.state);
    const primary = fact.runs[fact.runs.length - 1];
    const showRuns = (fact.commitSha || fact.runs.length > 1) && fact.runs.length > 0;
    const headStartedAt = running && !showRuns && primary
      ? workflowRunEntryStartedAt(primary, item, fact.runs.length)
      : undefined;
    const headElapsed = headStartedAt ? formatGitHubRunningElapsed(headStartedAt, now) : undefined;
    return (
      <div id={entryAnchorId(item)} className={cn("app-connector-receipt-entry", className)} data-workflow-run={fact.state}>
        <SlipHead icon={icon} tone={tone} passed={passed} spinning={running} {...(timed ? { time: item.sentAt } : {})}>
          {fact.commitSha ? (
            <>
              Commit{" "}
              <code className="inline-flex items-center rounded-[5px]! bg-foreground/[0.06] px-1.5 py-[1px] font-mono text-[12px] font-medium leading-[1.35] text-foreground/85">
                {fact.commitSha}
              </code>
            </>
          ) : primary ? (
            <WorkflowRunLink repository={fact.repository} run={primary} />
          ) : (
            <span>工作流</span>
          )}
          {running ? (
            <span
              data-workflow-elapsed={headElapsed}
              title={headStartedAt ? formatMessageDateTime(headStartedAt) : undefined}
              className="ml-1.5 inline-flex items-center rounded-[5px] bg-[color-mix(in_oklch,oklch(0.66_0.13_78)_14%,transparent)] px-1.5 py-[1px] align-baseline text-[11.5px] font-medium leading-[1.35] tabular-nums text-[var(--m-ink-attention,var(--accent))]"
            >
              {headElapsed ? `${stateText} · ${headElapsed}` : stateText}
            </span>
          ) : failed ? (
            <span className="ml-1.5 inline-flex items-center rounded-[5px] bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_10%,transparent)] px-1.5 py-[1px] align-baseline text-[11.5px] font-medium leading-[1.35] text-[var(--m-ink-alert,var(--destructive))]">
              {stateText}
            </span>
          ) : (
            <>
              {" · "}
              <span className="font-normal text-muted-foreground">{stateText}</span>
            </>
          )}
        </SlipHead>
        {showRuns && (
          <div className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "mt-1.5 flex flex-col gap-1")}>
            {fact.runs.map((entry) => {
              const isRunning = entry.status === "running";
              const isPassed = entry.status === "passed";
              const isFailed = entry.status === "failed";
              const statusLabel = githubWorkflowRunEntryStatusLabel(entry);
              const entryStartedAt = isRunning
                ? workflowRunEntryStartedAt(entry, item, fact.runs.length)
                : undefined;
              const entryElapsed = entryStartedAt ? formatGitHubRunningElapsed(entryStartedAt, now) : undefined;
              const fullTitle = `${fact.repository}: ${entry.name}${entry.number ? ` #${entry.number}` : ""}`;
              return (
                <div
                  key={entry.runId}
                  className="flex min-w-0 items-center gap-1.5 text-[12.5px] leading-[1.45]"
                >
                  {isRunning ? (
                    <AnimatedIcon
                      icon={CiRunningRingIcon}
                      aria-hidden="true"
                      size={13}
                      className={cn(CI_RUNNING_SPINNER_CLASS, CI_RUNNING_MARK_INK)}
                    />
                  ) : isPassed ? (
                    <CircleCheck aria-hidden="true" className="size-[13px] shrink-0 text-[oklch(0.64_0.15_162)]" />
                  ) : isFailed ? (
                    <CircleX aria-hidden="true" className={statusInkClass("alert", "size-[13px] shrink-0")} />
                  ) : (
                    <CircleDot aria-hidden="true" className="size-[13px] shrink-0 text-muted-foreground/65" />
                  )}
                  <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                    <ExternalLink
                      url={entry.url}
                      label={fullTitle}
                      className="min-w-0 truncate text-foreground/85 hover:text-foreground"
                    >
                      {entry.name}
                    </ExternalLink>
                    {entry.number && (
                      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-muted-foreground/75">
                        #{entry.number}
                      </span>
                    )}
                  </div>
                  <span
                    data-workflow-elapsed={entryElapsed}
                    title={entryStartedAt ? formatMessageDateTime(entryStartedAt) : undefined}
                    className={cn(
                      "ml-2 shrink-0 text-[12px] tabular-nums",
                      isRunning
                        ? statusInkClass("attention", "font-medium")
                        : isFailed
                          ? statusInkClass("alert", "font-medium")
                          : "text-muted-foreground/80",
                    )}
                  >
                    {entryElapsed ? `${statusLabel} · ${entryElapsed}` : statusLabel}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
  const { head, verdict, detail } = workflowRunPresentation(fact);
  const passed = verdict === "passed";
  const failed = verdict === "failed";
  return (
    <div id={entryAnchorId(item)} className={cn("app-connector-receipt-entry", className)} data-workflow-run={verdict}>
      <SlipHead icon={passed ? CircleCheck : failed ? CircleX : CircleDot} tone={failed ? "alert" : passed ? "settled" : "secondary"}
        passed={passed} {...(timed ? { time: item.sentAt } : {})}>
        <WorkflowRunLink repository={fact.repository} run={head} />
        {!passed && <> <span className={cn("font-normal", failed ? statusInkClass("alert") : "text-muted-foreground")}>{verdict}</span></>}
      </SlipHead>
      {detail && (
        <p className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "text-[13px] text-muted-foreground")}>
          {detail.label} <WorkflowRunLink repository={fact.repository} run={detail.run} /> · {detail.suffix}
        </p>
      )}
    </div>
  );
}

/**
 * The body of GitHub's message for a person's review or comment: a slip
 * headed `yiming requested changes on #121`, their words whole beneath it.
 */
export function GitHubWordsSlip({ fact }: { fact: GitHubPullRequestFact }) {
  switch (fact.event) {
    case "status":
    case "subscribed":
    case "ci_passed":
    case "ci_failed":
    case "merged":
    case "closed":
      return null;
    case "reviewed":
    case "commented":
      break;
    default:
      return exhaustive(fact);
  }
  const pull = <PullRef repository={fact.repository} number={fact.number} url={fact.url} />;
  const changes = fact.event === "reviewed" && fact.verdict === "changes requested";
  return (
    <div className={CONNECTOR_RECEIPT_CLASS} data-github-fact={fact.event}>
      <div className="app-connector-receipt-entry">
        <SlipHead icon={fact.event === "reviewed" ? Eye : MessageSquare} tone={changes ? "attention" : "settled"}>
          {fact.event === "reviewed" ? (
            <>{fact.actor} {changes ? "requested changes on" : fact.verdict} {pull}</>
          ) : (
            <>
              {fact.actor} {fact.commentUrl ? <ExternalLink url={fact.commentUrl}>commented</ExternalLink> : "commented"} on {pull}
              {fact.path && <span className="ml-1.5 font-mono text-[11px] font-normal text-muted-foreground">{fact.path}</span>}
            </>
          )}
        </SlipHead>
        {fact.words && <div className={CONNECTOR_RECEIPT_DETAIL_CLASS}><RichMessageContent body={fact.words} /></div>}
      </div>
    </div>
  );
}

/**
 * A finished stretch of an Agent's work, folded to one line: how long it ran,
 * how many tools it used, and any file-edit diff summary. Opened, it lists
 * each step as the runtime recorded it, with collapsible unified diffs on file
 * modification steps.
 */
/* Quiet footnote line for an Agent's work record — document marginalia rather than a chat pill/button. */
export const WORK_FOLD = "app-work-fold mt-0 text-[12px] leading-tight text-muted-foreground";
export const WORK_FOLD_HEAD = "app-work-fold-head inline-flex max-w-full overflow-hidden select-none items-center gap-[5px] bg-transparent px-0 py-0 text-muted-foreground/85 hover:text-foreground";

export type WorkFoldStep = Readonly<{ tool: string; detail?: string; diff?: string; at: string }>;

/**
 * The steps of a stretch of work, hanging from a rule beneath its pill:
 * grouped summary when multiple tools ran, time, monospace tool, detail, and
 * collapsible unified diffs on file-edit steps.
 */
export function WorkFoldSteps({
  steps,
  activeStepIndex = -1,
  liveTail,
  liveClassName,
  liveCaretColor,
}: {
  steps: readonly WorkFoldStep[];
  activeStepIndex?: number;
  liveTail?: string;
  liveClassName?: string;
  liveCaretColor?: string;
}) {
  const openDiffsByDefault = sumStepDiffStats(steps).diffCount <= 3;
  const summary = steps.length >= 2 ? summarizeWorkSteps(steps) : "";
  return (
    <>
      {summary && <p className={WORK_FOLD_SUMMARY_CLASS} data-work-summary={summary}>{summary}</p>}
      <ol className="ml-[7px] mt-1.5 flex flex-col gap-1 border-l-2 border-foreground/10 pl-3">
        {steps.map((step, index) => {
          const active = index === activeStepIndex;
          return (
            <li key={`${index}:${step.at}`} className="flex min-w-0 items-baseline gap-2">
              {step.diff ? (
                <WorkStepDiffRow
                  tool={step.tool}
                  detail={step.detail}
                  diff={step.diff}
                  defaultOpen={openDiffsByDefault}
                  time={<Time value={step.at} className="text-[11px]" />}
                />
              ) : (
                <>
                  <Time value={step.at} className="text-[11px]" />
                  <span className="min-w-0 truncate" title={step.detail ? `${step.tool} · ${step.detail}` : step.tool}>
                    <span className={cn("app-work-fold-tool font-mono text-[11.5px]", active && liveClassName ? liveClassName : "text-foreground/80")}>
                      {step.tool}
                    </span>
                    {step.detail && <> {step.detail}</>}
                  </span>
                </>
              )}
            </li>
          );
        })}
        {liveTail && (
          <li className="flex min-w-0 items-baseline gap-2">
            <span className={cn("text-[11.5px]", liveClassName)}>
              {liveTail}…
              {liveCaretColor && <WorkingCursorCaret color={liveCaretColor} className="ml-[2px]" />}
            </span>
          </li>
        )}
      </ol>
    </>
  );
}

export function WorkActivityFold({ activity, who }: {
  activity: Extract<ChannelActivity, { kind: "work" }>;
  /** Whose work it was, drawn on the line itself: the row carries no message header. */
  who?: { name: string };
}) {
  const line = channelActivityLine(activity);
  const diffSummary = sumStepDiffStats(activity.steps);
  // A pill in small muted type: it is about the reply, not part of it, so it must not read as one more line
  // of the reply. It names its Agent itself (`claude:1 worked for 11s · 3 actions`); a block needs no header.
  const head = who
    ? <><span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/80">{who.name}</span><span className="min-w-0 truncate tabular-nums">{line.charAt(0).toLowerCase()}{line.slice(1)}</span><DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} /></>
    : <><Timer aria-hidden="true" className="size-3 shrink-0 opacity-75" /><span className="min-w-0 truncate tabular-nums">{line}</span><DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} /></>;
  if (activity.steps.length === 0) {
    return <p className={WORK_FOLD} data-work-steps="0"><span className={WORK_FOLD_HEAD}>{head}</span></p>;
  }
  return (
    <details className={cn(WORK_FOLD, "group")} data-work-steps={activity.steps.length}>
      <summary className={cn(WORK_FOLD_HEAD, "cursor-pointer list-none hover:text-foreground [&::-webkit-details-marker]:hidden")}>
        {head}
        <ChevronRight aria-hidden="true" className="size-3 shrink-0 opacity-75 transition-transform group-open:rotate-90" />
      </summary>
      <WorkFoldSteps steps={activity.steps} />
    </details>
  );
}

function ProofTermActorBody({ group }: { group: ProofTermActorGroup }) {
  const showTurnHeaders = group.turns.length > 1;
  return (
    <div className="space-y-2" data-testid="block-proof-actor-group" data-actor={group.actorLabel}>
      {group.turns.map((turn, index) => (
        <div key={`${turn.turnId}:${index}`} className="space-y-1">
          {showTurnHeaders && (
            <div className="flex items-baseline gap-2 text-[11px] text-muted-foreground/80 tabular-nums">
              <span className="font-medium text-foreground/75">Turn {index + 1}</span>
              <span>{formatProofDuration(turn.durationMs)}</span>
              {turn.steps.length > 0 && (
                <span>{turn.steps.length} {turn.steps.length === 1 ? "action" : "actions"}</span>
              )}
              <Time value={turn.startedAt} className="ml-auto text-[10.5px]" />
            </div>
          )}
          {turn.steps.length > 0 && <WorkFoldSteps steps={turn.steps} />}
        </div>
      ))}
      {group.connectorReads.length > 0 && (
        <ul className="ml-[7px] mt-1.5 flex flex-col gap-1 border-l-2 border-foreground/10 pl-3 text-[11.5px] text-muted-foreground">
          {group.connectorReads.map((call) => (
            <li key={call.id} className="flex min-w-0 items-baseline gap-2">
              <Time value={call.sentAt} className="text-[11px]" />
              <span className="min-w-0 truncate font-mono text-foreground/80" title={call.body}>{call.body}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BlockProofTermInlineTrigger({
  summary,
  open,
  onToggle,
}: {
  summary: ProofTermSummary;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-testid="block-proof-term-inline-trigger"
      aria-expanded={open}
      title={summary.fullLabel}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 text-[11px] tabular-nums text-muted-foreground/80 hover:bg-foreground/[0.06] hover:text-foreground"
    >
      <span>· {summary.compactLabel}</span>
    </button>
  );
}

export function BlockProofTermMobileTrigger({
  summary,
  open,
  onToggle,
  hideOnDesktop,
}: {
  summary: ProofTermSummary;
  open: boolean;
  onToggle: () => void;
  hideOnDesktop: boolean;
}) {
  return (
    <button
      type="button"
      data-testid="block-proof-term-mobile-trigger"
      aria-expanded={open}
      title={summary.fullLabel}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        "mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] leading-tight tabular-nums text-muted-foreground/75 hover:text-foreground",
        hideOnDesktop && "@[540px]/doc-surface:hidden",
      )}
    >
      <span>{summary.compactLabel}</span>
      <ChevronRight aria-hidden="true" className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")} />
    </button>
  );
}

/**
 * Expandable per-actor, turn-grouped Proof Term drawer revealed on demand from
 * the block's left-margin provenance gutter or context menu (zero height at rest).
 */
export function BlockProofTermPanel({
  groups,
}: {
  groups: readonly ProofTermActorGroup[];
}) {
  if (groups.length === 0) return null;
  return (
    <div
      data-testid="block-proof-term-panel"
      data-proof-actors={groups.length}
      className="mt-2 space-y-2.5 border-l-2 border-foreground/12 pl-3 text-[12px] leading-tight text-muted-foreground"
    >
      {groups.map((group) => (
        <div key={group.actorKey} className="space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/80">
              {group.actorLabel}
            </span>
            <span className="min-w-0 truncate tabular-nums">{formatActorProofLine(group)}</span>
            <DiffStatSummary added={group.metrics.addedLines} removed={group.metrics.removedLines} />
          </div>
          <ProofTermActorBody group={group} />
        </div>
      ))}
    </div>
  );
}

/**
 * Single folded disclosure row for consecutive unanchored legacy work traces
 * by one actor (host-less pagination windows or no-op checks) — prevents
 * multi-row `worked for` vertical stacks.
 */
export function FoldedWorkActivityRow({
  traces,
}: {
  traces: readonly TimelineItem[];
}) {
  const groups = buildProofTermActorGroups(traces);
  const group = groups[0];
  if (!group) return null;
  const line = formatActorProofLine(group);
  const hasDetail = group.turns.some((turn) => turn.steps.length > 0);
  const head = (
    <>
      <span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/80">{group.actorLabel}</span>
      <span className="min-w-0 truncate tabular-nums">{line}</span>
      <DiffStatSummary added={group.metrics.addedLines} removed={group.metrics.removedLines} />
    </>
  );
  if (!hasDetail) {
    return (
      <p className={WORK_FOLD} data-testid="folded-work-activity" data-work-turns={group.metrics.turnCount}>
        <span className={WORK_FOLD_HEAD}>{head}</span>
      </p>
    );
  }
  return (
    <details
      className={cn(WORK_FOLD, "group")}
      data-testid="folded-work-activity"
      data-work-turns={group.metrics.turnCount}
    >
      <summary className={cn(WORK_FOLD_HEAD, "cursor-pointer list-none hover:text-foreground [&::-webkit-details-marker]:hidden")}>
        {head}
        <ChevronRight aria-hidden="true" className="size-3 shrink-0 opacity-75 transition-transform group-open:rotate-90" />
      </summary>
      <div className="mt-1.5">
        <ProofTermActorBody group={group} />
      </div>
    </details>
  );
}
