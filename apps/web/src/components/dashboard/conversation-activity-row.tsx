"use client";

import { Fragment, type ReactNode } from "react";
import { prSlipCollapsedPrefixCount } from "@xmatrix/core-mbt";
import {
  ChevronRight, CircleCheck, CircleDot, CircleX, Eye, GitMerge, GitPullRequest, GitPullRequestClosed,
  MessageSquare, Timer, type LucideIcon, type LucideProps,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { statusChipClass, statusInkClass, type StatusTone } from "@/components/ui/status-tone";
import { useNow } from "./agent-work-intent";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import {
  CONNECTOR_RECEIPT_CLASS, CONNECTOR_RECEIPT_DETAIL_CLASS, CONNECTOR_RECEIPT_HEAD_CLASS,
  CONNECTOR_RECEIPT_ICON_CLASS, CONNECTOR_RECEIPT_SUBJECT_CLASS,
} from "./connector-receipt-card";
import { RichMessageContent, WorkingCursorCaret } from "./workspace-shell-rich-message";
import { DiffStatSummary, sumStepDiffStats, WorkStepDiffRow } from "./unified-diff-view";
import {
  formatGitHubRunningElapsed, pullRequestRunningCiStartedAt, timelineItemActivity,
  timelineItemGitHubFact, timelineItemWorkflowRun, workflowRunEntryStartedAt,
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
  channelActivityLine, githubWorkflowRunEntryStatusLabel, githubWorkflowRunGroupStateLabel,
  type ChannelActivity, type GitHubPullRequestFact, type GitHubPullRequestPendingReview,
  type GitHubWorkflowRunGroupEntry, type GitHubWorkflowRunGroupState, type GitHubWorkflowRunRef,
  type OnboardingLocale,
} from "@xmatrix/protocol";

const CI_RUNNING_SPINNER_CLASS = "app-ci-spinner animate-[invocation-spin_1.2s_linear_infinite] motion-reduce:animate-none";
const CI_RUNNING_MARK_INK = "text-[oklch(0.64_0.15_72)]";
export const WORK_FOLD = "app-work-fold mt-0 text-[12px] leading-tight text-muted-foreground";
export const WORK_FOLD_HEAD = "app-work-fold-head inline-flex max-w-full overflow-hidden select-none items-center gap-[5px] bg-transparent px-0 py-0 text-muted-foreground/85 hover:text-foreground";

export type WorkFoldStep = Readonly<{ tool: string; detail?: string; diff?: string; at: string }>;

const CiRunningRingIcon = (({ size = 15, className, ...props }: LucideProps) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="none" className={className} {...props}>
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.6" />
    <path d="M 8 2 A 6 6 0 0 1 13.2 11" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    <circle cx="8" cy="8" r="2.1" fill="currentColor" />
  </svg>
)) as unknown as LucideIcon;

function exhaustive(value: never): never { throw new Error(`Unhandled GitHub fact: ${JSON.stringify(value)}`); }

const entryAnchorId = (item: TimelineItem) => (item.messageId ? `message:${item.messageId}` : undefined);
const isPullRequestStep = (item: TimelineItem) => timelineItemGitHubFact(item)?.event !== "subscribed";

function Time({ value, className }: { value: string; className?: string }) {
  return <time
    dateTime={value}
    title={formatMessageDateTime(value)}
    className={cn("shrink-0 tabular-nums", className)}
  >{formatMessageTimestamp(value)}</time>;
}

function ExternalLink({ url, label, className, children }: { url: string; label?: string; className?: string; children: ReactNode }) {
  return <a
    href={url}
    target="_blank"
    rel="noreferrer"
    aria-label={label}
    title={label}
    className={cn("text-foreground underline-offset-2 hover:underline", className)}
  >{children}</a>;
}

function PullRef({ repository, number, url }: { repository: string; number: number; url: string }) {
  return <ExternalLink url={url} label={`${repository}#${number}`}>#{number}</ExternalLink>;
}

function FailedChecksSummary({ label, checks, more, superseded, zh }: {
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
      {checks.map((c, i) => (
        <Fragment key={`${i}:${c.name}`}>
          {i > 0 && ", "}
          {c.url ? <ExternalLink url={c.url}>{c.name}</ExternalLink> : c.name}
        </Fragment>
      ))}
      {more > 0 && (zh ? `，另有 ${more} 项` : `, and ${more} more`)}
    </span>
  );
}

function PullRequestStep({ item, superseded }: { item: TimelineItem; superseded?: boolean }) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  const activity = timelineItemActivity(item);
  const fact = timelineItemGitHubFact(item);
  const runningCiStartedAt = activity?.kind !== "pull_request" && fact?.event === "status" && fact.latestCi?.state === "running"
    ? pullRequestRunningCiStartedAt(fact.latestCi, item) : undefined;
  const now = useNow(1_000, Boolean(runningCiStartedAt));
  if (activity?.kind === "pull_request") return <>{zh ? `${item.author} 发起` : `opened by ${item.author}`}</>;
  if (!fact) return null;
  switch (fact.event) {
    case "ci_passed": return <>{zh ? "CI 通过" : "CI passed"}</>;
    case "ci_failed": return <FailedChecksSummary
      label={zh ? "CI 失败" : "CI failed"}
      checks={fact.failed}
      more={fact.more}
      superseded={superseded}
      zh={zh}
    />;
    case "merged": case "closed": return <>{zh ? (fact.event === "merged" ? "已合并" : "已关闭") : fact.event}{fact.actor && (zh ? ` (${fact.actor})` : ` by ${fact.actor}`)}</>;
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
              {zh ? `CI (${sha}) 运行中` : `CI (${sha}) running`}{elapsed ? ` · ${elapsed}` : ""}
            </span>,
          );
        } else if (ci.state === "passed") parts.push(<span key="ci">{zh ? `CI (${sha}) 通过` : `CI (${sha}) passed`}</span>);
        else parts.push(<FailedChecksSummary
          key="ci"
          label={zh ? `CI (${sha}) 失败` : `CI (${sha}) failed`}
          checks={ci.failed ?? []}
          more={ci.more ?? 0}
          superseded={superseded}
          zh={zh}
        />);
      }
      if (fact.state === "merged") parts.push(<span key="end">{zh ? "已合并" : "Merged"}{fact.actor ? ` (${fact.actor})` : ""}</span>);
      else if (fact.state === "closed") parts.push(<span key="end">{zh ? "已关闭" : "Closed"}{fact.actor ? ` (${fact.actor})` : ""}</span>);
      else if (fact.state === "released") parts.push(<span key="end">{fact.releaseLabel ? (zh ? `已发布 ${fact.releaseLabel}` : `Released ${fact.releaseLabel}`) : (zh ? "已发布" : "Released")}</span>);
      if (parts.length === 0) return null;
      return <>{parts.map((part, idx) => <Fragment key={idx}>{idx > 0 && " · "}{part}</Fragment>)}</>;
    }
    case "subscribed": case "reviewed": case "commented": return null;
    default: return exhaustive(fact);
  }
}

type PullRequestState = {
  icon: LucideIcon;
  tone: StatusTone;
  title?: string;
  ended?: boolean;
  spinning?: boolean;
  reviewState?: PrReviewState;
  pendingReviews?: readonly GitHubPullRequestPendingReview[];
  resolvedReviewCount?: number;
};

const PR_STATUS_VISUAL: Record<string, Pick<PullRequestState, "icon" | "tone" | "ended" | "spinning">> = {
  merged: { icon: GitMerge, tone: "settled", ended: true },
  released: { icon: GitMerge, tone: "settled", ended: true },
  closed: { icon: GitPullRequestClosed, tone: "secondary", ended: true },
  ci_failed: { icon: CircleX, tone: "alert" },
  ci_passed: { icon: CircleCheck, tone: "settled" },
  ci_running: { icon: CiRunningRingIcon, tone: "attention", spinning: true },
};

function pullRequestState(items: readonly TimelineItem[]): PullRequestState {
  let state: PullRequestState = { icon: GitPullRequest, tone: "settled" };
  for (const item of items) {
    const fact = timelineItemGitHubFact(item);
    if (!fact) continue;
    switch (fact.event) {
      case "status": {
        const title = fact.title ?? state.title;
        const visual = PR_STATUS_VISUAL[fact.state] ?? { icon: GitPullRequest, tone: "settled" as const };
        const pendingReviews = visual.ended ? undefined : fact.pendingReviews;
        const resolvedReviewCount = fact.resolvedReviewCount ?? state.resolvedReviewCount;
        const reviewState: PrReviewState | undefined = visual.ended
          ? "settled" : pendingReviews?.length ? "changes_requested" : fact.reviewState;
        state = {
          ...visual, title,
          ...(reviewState ? { reviewState } : {}),
          ...(pendingReviews?.length ? { pendingReviews } : {}),
          ...(resolvedReviewCount ? { resolvedReviewCount } : {}),
        };
        break;
      }
      case "merged": state = { icon: GitMerge, tone: "settled", title: fact.title, ended: true }; break;
      case "closed": state = {
        icon: GitPullRequestClosed,
        tone: "secondary",
        title: fact.title,
        ended: true,
      }; break;
      case "ci_failed": state = { ...state, icon: CircleX, tone: "alert" }; break;
      case "ci_passed": state = { ...state, icon: CircleCheck, tone: "settled" }; break;
      case "subscribed": case "reviewed": case "commented": break;
      default: exhaustive(fact);
    }
  }
  return state;
}

function SlipHead({ icon: Icon, tone, children, time, passed, spinning }: {
  icon: LucideIcon;
  tone: StatusTone;
  children: ReactNode;
  time?: string;
  passed?: boolean;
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

export function PendingReviewsList({ items, className }: {
  items: readonly GitHubPullRequestPendingReview[];
  className?: string
}) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  if (items.length === 0) return null;
  return (
    <ul
      data-testid="pr-pending-reviews"
      className={cn("mt-1.5 space-y-1 border-l-2 border-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_45%,transparent)] pl-2.5 text-[12.5px] leading-[1.45]", className)}
    >
      {items.map((item) => {
        const leaf = item.path ? (item.path.split("/").filter(Boolean).pop() ?? item.path) : undefined;
        const shortLoc = leaf ? (item.line ? `${leaf}:${item.line}` : leaf) : undefined;
        const fullLoc = item.path ? `${item.path}${item.line ? `:${item.line}` : ""}` : undefined;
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
              {item.kind === "changes_requested"
                ? (zh ? "请求修改" : "Changes requested")
                : (zh ? "审查意见" : "Review comment")}
            </span>
            <span className="shrink-0 font-medium text-foreground">{item.actor}</span>
            {shortLoc && <code
              title={fullLoc}
              className="max-w-full shrink-0 break-all font-mono text-[11.5px] text-muted-foreground"
            >{shortLoc}</code>}
            <span className="min-w-[10rem] max-w-full flex-1 truncate text-muted-foreground">
              {item.url ? <ExternalLink
                url={item.url}
                label={`${item.actor}: ${item.summary}`}
              >{item.summary}</ExternalLink> : item.summary}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function collapsedSlipSummaryLabel(entries: readonly GitHubSlipEntry[], locale: OnboardingLocale = "en"): string {
  const refs: string[] = [];
  let allMergedPrs = true;
  for (const entry of entries) {
    if (entry.kind === "pull_request") {
      refs.push(`#${entry.ref.number}`);
      const lastFact = [...entry.items].reverse().map(timelineItemGitHubFact).find(Boolean);
      const isMerged = lastFact?.event === "merged" || (lastFact?.event === "status" && (lastFact.state === "merged" || lastFact.state === "released"));
      if (!isMerged) allMergedPrs = false;
    } else {
      allMergedPrs = false;
      const fact = timelineItemWorkflowRun(entry.item);
      if (fact?.kind === "group" && fact.commitSha) refs.push(fact.commitSha);
    }
  }
  const preview = refs.slice(0, 5).join(", ") + (refs.length > 5 ? ` +${refs.length - 5}` : "");
  if (locale === "zh") {
    if (allMergedPrs && refs.length > 0) return `较早 ${entries.length} 个已合并 PR（${preview}）`;
    return refs.length > 0 ? `较早 ${entries.length} 项（${preview}）` : `较早 ${entries.length} 项`;
  }
  if (allMergedPrs && refs.length > 0) {
    return `${entries.length} earlier merged ${entries.length === 1 ? "PR" : "PRs"} (${preview})`;
  }
  const noun = entries.length === 1 ? "item" : "items";
  return refs.length > 0 ? `${entries.length} earlier ${noun} (${preview})` : `${entries.length} earlier ${noun}`;
}

export function PullRequestSlip({ entries, reviewStatesByPr }: {
  entries: readonly GitHubSlipEntry[];
  reviewStatesByPr?: ReadonlyMap<string, PrReviewState>
}) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  const pullRequests = entries
    .filter((e): e is Extract<GitHubSlipEntry, { kind: "pull_request" }> => e.kind === "pull_request")
    .map((e) => `#${e.ref.number}`).join(" ");
  const collapsedCount = prSlipCollapsedPrefixCount(entries.length);
  const collapsedEntries = collapsedCount > 0 ? entries.slice(0, collapsedCount) : [];
  const visibleEntries = collapsedCount > 0 ? entries.slice(collapsedCount) : entries;

  const renderEntry = (entry: GitHubSlipEntry, index: number) => {
    const sep = index > 0 ? "border-t border-foreground/[0.06] pt-2" : undefined;
    if (entry.kind === "workflow_run") return <WorkflowRunEntry
      key={entry.item.id}
      item={entry.item}
      timed={entries.length > 1}
      className={sep}
    />;
    const { ref, items, title } = entry;
    const state = pullRequestState(items);
    const pendingReviews = state.ended ? [] : (state.pendingReviews ?? []);
    const hasPending = pendingReviews.length > 0;
    const reviewState: PrReviewState = state.ended ? "settled" : hasPending ? "changes_requested" : (state.reviewState ?? reviewStatesByPr?.get(prFactKey(ref)) ?? "pending_review");
    const pendingReview = reviewState === "pending_review" || reviewState === "changes_requested" || hasPending;
    const reviewBadge = prReviewBadgeCopy(reviewState, pendingReviews.length, locale);
    const headTone: StatusTone = state.tone === "alert" ? "alert" : !state.ended && (hasPending || (pendingReview && state.icon === GitPullRequest)) ? "attention" : state.tone;
    const steps = items.filter(isPullRequestStep);
    const resolvedCount = !hasPending ? (state.resolvedReviewCount ?? 0) : 0;
    const lastVerdict = steps.reduce((found, item, idx) => {
      const ev = timelineItemGitHubFact(item)?.event;
      return ev === "ci_passed" || ev === "ci_failed" ? idx : found;
    }, -1);
    const last = items[items.length - 1]!;
    const time = entries.length > 1 || formatMessageTimestamp(last.sentAt) !== formatMessageTimestamp(items[0]!.sentAt) ? last.sentAt : undefined;
    return (
      <div
        key={`${ref.repository}#${ref.number}`} className={cn("app-connector-receipt-entry", sep)}
        data-pull-request={`#${ref.number}`} data-pr-review-state={reviewState}
        data-pr-pending-count={pendingReviews.length > 0 ? String(pendingReviews.length) : undefined}
        data-pr-unfinished={!state.ended && (pendingReview || state.tone === "alert") ? "true" : undefined}
      >
        <SlipHead
          icon={state.icon}
          tone={headTone}
          passed={state.icon === CircleCheck}
          spinning={state.spinning}
          {...(time ? { time } : {})}
        >
          <PullRef {...ref} />{(state.title || title) && <> {state.title || title}</>}
          {reviewBadge && <span
            data-testid="pr-pending-review-badge"
            className={statusChipClass(reviewBadge.tone, "ml-1.5 align-middle")}
          >{reviewBadge.label}</span>}
        </SlipHead>
        {items.filter((i) => !isPullRequestStep(i)).map((i) => <span
          key={i.id}
          id={entryAnchorId(i)}
          aria-hidden="true"
        />)}
        {(steps.length > 0 || resolvedCount > 0) && (
          <p className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "text-[13px] text-muted-foreground")}>
            {steps.map((i, idx) => (
              <span key={i.id} id={entryAnchorId(i)} title={formatMessageDateTime(i.sentAt)}>
                {idx > 0 && " · "}<PullRequestStep item={i} superseded={idx < lastVerdict} />
              </span>
            ))}
            {resolvedCount > 0 && (
              <span data-testid="pr-resolved-reviews-note">
                {steps.length > 0 && " · "}
                {zh ? `已解决 ${resolvedCount} 条审查` : `${resolvedCount} resolved ${resolvedCount === 1 ? "review" : "reviews"}`}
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
              <span className="min-w-0 truncate">{collapsedSlipSummaryLabel(collapsedEntries, locale)}</span>
            </summary>
            <div className="mt-2.5 flex flex-col gap-2.5 border-l border-border/50 pl-3">{collapsedEntries.map(renderEntry)}</div>
          </details>
          {visibleEntries.map(renderEntry)}
        </>
      ) : entries.map(renderEntry)}
    </div>
  );
}

function WorkflowRunLink({ repository, run }: { repository: string; run: GitHubWorkflowRunRef }) {
  return (
    <>
      <ExternalLink
        url={run.url}
        label={`${repository}: ${run.name}${run.number ? ` #${run.number}` : ""}`}
      >{run.name}</ExternalLink>
      {run.number && <> <span className="font-normal text-muted-foreground">#{run.number}</span></>}
    </>
  );
}

function workflowStatusVisual(status: string): {
  icon: LucideIcon;
  tone: StatusTone;
  passed: boolean;
  failed: boolean;
  running: boolean
} {
  const passed = status === "passed";
  const failed = status === "failed";
  const running = status === "running";
  return {
    icon: passed ? CircleCheck : failed ? CircleX : running ? CiRunningRingIcon : CircleDot,
    tone: failed ? "alert" : passed ? "settled" : running ? "attention" : "secondary",
    passed, failed, running,
  };
}

function localizeWorkflowGroupState(state: GitHubWorkflowRunGroupState, locale: OnboardingLocale): string {
  if (locale === "zh") return githubWorkflowRunGroupStateLabel(state);
  switch (state) {
    case "running": return "Running";
    case "passed": return "Passed";
    case "failed": return "Failed";
    case "cancelled": return "Cancelled";
  }
}

function localizeWorkflowEntryStatus(entry: GitHubWorkflowRunGroupEntry, locale: OnboardingLocale): string {
  if (locale === "zh") return githubWorkflowRunEntryStatusLabel(entry);
  if (entry.replacedByRunId) return "Superseded";
  switch (entry.status) {
    case "running": return "Running";
    case "passed": return "Passed";
    case "failed": return "Failed";
    case "cancelled": return "Cancelled";
    default: return githubWorkflowRunEntryStatusLabel(entry);
  }
}

function WorkflowRunEntry({ item, timed, className }: { item: TimelineItem; timed: boolean; className?: string }) {
  const locale = useReaderLocale();
  const zh = locale === "zh";
  const fact = timelineItemWorkflowRun(item);
  const now = useNow(1_000, fact?.kind === "group" && fact.state === "running");
  if (!fact) return null;
  if (fact.kind === "group") {
    const vis = workflowStatusVisual(fact.state);
    const stateText = localizeWorkflowGroupState(fact.state, locale);
    const primary = fact.runs[fact.runs.length - 1];
    const showRuns = (fact.commitSha || fact.runs.length > 1) && fact.runs.length > 0;
    const headStartedAt = vis.running && !showRuns && primary ? workflowRunEntryStartedAt(primary, item, fact.runs.length) : undefined;
    const headElapsed = headStartedAt ? formatGitHubRunningElapsed(headStartedAt, now) : undefined;
    return (
      <div id={entryAnchorId(item)} className={cn("app-connector-receipt-entry", className)} data-workflow-run={fact.state}>
        <SlipHead
          icon={vis.icon}
          tone={vis.tone}
          passed={vis.passed}
          spinning={vis.running}
          {...(timed ? { time: item.sentAt } : {})}
        >
          {fact.commitSha ? (
            <>Commit <code className="inline-flex items-center rounded-[5px]! bg-foreground/[0.06] px-1.5 py-[1px] font-mono text-[12px] font-medium leading-[1.35] text-foreground/85">{fact.commitSha}</code></>
          ) : primary ? <WorkflowRunLink repository={fact.repository} run={primary} /> : <span>{zh ? "工作流" : "Workflow"}</span>}
          {vis.running ? (
            <span
              data-workflow-elapsed={headElapsed}
              title={headStartedAt ? formatMessageDateTime(headStartedAt) : undefined}
              className="ml-1.5 inline-flex items-center rounded-[5px] bg-[color-mix(in_oklch,oklch(0.66_0.13_78)_14%,transparent)] px-1.5 py-[1px] align-baseline text-[11.5px] font-medium leading-[1.35] tabular-nums text-[var(--m-ink-attention,var(--accent))]"
            >
              {headElapsed ? `${stateText} · ${headElapsed}` : stateText}
            </span>
          ) : vis.failed ? (
            <span className="ml-1.5 inline-flex items-center rounded-[5px] bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_10%,transparent)] px-1.5 py-[1px] align-baseline text-[11.5px] font-medium leading-[1.35] text-[var(--m-ink-alert,var(--destructive))]">{stateText}</span>
          ) : <>{" · "}<span className="font-normal text-muted-foreground">{stateText}</span></>}
        </SlipHead>
        {showRuns && (
          <div className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "mt-1.5 flex flex-col gap-1")}>
            {fact.runs.map((entry) => {
              const ev = workflowStatusVisual(entry.status);
              const statusLabel = localizeWorkflowEntryStatus(entry, locale);
              const entryStartedAt = ev.running ? workflowRunEntryStartedAt(entry, item, fact.runs.length) : undefined;
              const entryElapsed = entryStartedAt ? formatGitHubRunningElapsed(entryStartedAt, now) : undefined;
              return (
                <div
                  key={entry.runId}
                  className="flex min-w-0 items-center gap-1.5 text-[12.5px] leading-[1.45]"
                >
                  {ev.running ? (
                    <AnimatedIcon
                      icon={CiRunningRingIcon}
                      aria-hidden="true"
                      size={13}
                      className={cn(CI_RUNNING_SPINNER_CLASS, CI_RUNNING_MARK_INK)}
                    />
                  ) : (
                    <ev.icon
                      aria-hidden="true"
                      className={cn("size-[13px] shrink-0", ev.passed ? "text-[oklch(0.64_0.15_162)]" : ev.failed ? statusInkClass("alert") : "text-muted-foreground/65")}
                    />
                  )}
                  <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                    <ExternalLink
                      url={entry.url}
                      label={`${fact.repository}: ${entry.name}${entry.number ? ` #${entry.number}` : ""}`}
                      className="min-w-0 truncate text-foreground/85 hover:text-foreground"
                    >
                      {entry.name}
                    </ExternalLink>
                    {entry.number && <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-muted-foreground/75">#{entry.number}</span>}
                  </div>
                  <span
                    data-workflow-elapsed={entryElapsed}
                    title={entryStartedAt ? formatMessageDateTime(entryStartedAt) : undefined}
                    className={cn("ml-2 shrink-0 text-[12px] tabular-nums", ev.running ? statusInkClass("attention", "font-medium") : ev.failed ? statusInkClass("alert", "font-medium") : "text-muted-foreground/80")}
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
  const { head, verdict, detail } = fact.kind === "completed"
    ? { head: fact.run, verdict: fact.verdict, detail: undefined }
    : fact.kind === "handed_off"
      ? {
        head: fact.run,
        verdict: "cancelled",
        detail: { label: "replaced by", run: fact.replacedBy, suffix: "following" },
      }
      : {
        head: fact.replacedBy,
        verdict: fact.verdict,
        detail: { label: "replaced", run: fact.run, suffix: "cancelled" },
      };
  const vis = workflowStatusVisual(verdict);
  return (
    <div id={entryAnchorId(item)} className={cn("app-connector-receipt-entry", className)} data-workflow-run={verdict}>
      <SlipHead
        icon={vis.icon}
        tone={vis.tone}
        passed={vis.passed}
        {...(timed ? { time: item.sentAt } : {})}
      >
        <WorkflowRunLink repository={fact.repository} run={head} />
        {!vis.passed && <> <span className={cn("font-normal", vis.failed ? statusInkClass("alert") : "text-muted-foreground")}>{verdict}</span></>}
      </SlipHead>
      {detail && (
        <p className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "text-[13px] text-muted-foreground")}>
          {detail.label} <WorkflowRunLink repository={fact.repository} run={detail.run} /> · {detail.suffix}
        </p>
      )}
    </div>
  );
}

export function GitHubWordsSlip({ fact }: { fact: GitHubPullRequestFact }) {
  if (fact.event !== "reviewed" && fact.event !== "commented") return null;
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

export function WorkFoldSteps({ steps, activeStepIndex = -1, liveTail, liveClassName, liveCaretColor }: {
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
        {steps.map((step, index) => (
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
                <span
                  className="min-w-0 truncate"
                  title={step.detail ? `${step.tool} · ${step.detail}` : step.tool}
                >
                  <span className={cn("app-work-fold-tool font-mono text-[11.5px]", index === activeStepIndex && liveClassName ? liveClassName : "text-foreground/80")}>{step.tool}</span>
                  {step.detail && <> {step.detail}</>}
                </span>
              </>
            )}
          </li>
        ))}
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

function WorkFoldDisclosure({ head, body, dataAttrs }: {
  head: ReactNode;
  body?: ReactNode;
  dataAttrs: Record<string, string | number>
}) {
  if (!body) return <p
    className={WORK_FOLD}
    {...dataAttrs}
  ><span className={WORK_FOLD_HEAD}>{head}</span></p>;
  return (
    <details className={cn(WORK_FOLD, "group")} {...dataAttrs}>
      <summary className={cn(WORK_FOLD_HEAD, "cursor-pointer list-none hover:text-foreground [&::-webkit-details-marker]:hidden")}>
        {head}
        <ChevronRight aria-hidden="true" className="size-3 shrink-0 opacity-75 transition-transform group-open:rotate-90" />
      </summary>
      {body}
    </details>
  );
}

export function WorkActivityFold({ activity, who }: {
  activity: Extract<ChannelActivity, { kind: "work" }>;
  who?: { name: string }
}) {
  const line = channelActivityLine(activity);
  const diffSummary = sumStepDiffStats(activity.steps);
  const head = (
    <>
      {who ? <span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/80">{who.name}</span> : <Timer
        aria-hidden="true"
        className="size-3 shrink-0 opacity-75"
      />}
      <span className="min-w-0 truncate tabular-nums">{who ? `${line.charAt(0).toLowerCase()}${line.slice(1)}` : line}</span>
      <DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} />
    </>
  );
  return <WorkFoldDisclosure
    head={head}
    body={activity.steps.length > 0 ? <WorkFoldSteps steps={activity.steps} /> : undefined}
    dataAttrs={{ "data-work-steps": activity.steps.length }}
  />;
}

function ProofTermActorBody({ group }: { group: ProofTermActorGroup }) {
  return (
    <div className="space-y-2" data-testid="block-proof-actor-group" data-actor={group.actorLabel}>
      {group.turns.map((turn, index) => (
        <div key={`${turn.turnId}:${index}`} className="space-y-1">
          {group.turns.length > 1 && (
            <div className="flex items-baseline gap-2 text-[11px] text-muted-foreground/80 tabular-nums">
              <span className="font-medium text-foreground/75">Turn {index + 1}</span>
              <span>{formatProofDuration(turn.durationMs)}</span>
              {turn.steps.length > 0 && <span>{turn.steps.length} {turn.steps.length === 1 ? "action" : "actions"}</span>}
              <Time value={turn.startedAt} className="ml-auto text-[10.5px]" />
            </div>
          )}
          {turn.steps.length > 0 && <WorkFoldSteps steps={turn.steps} />}
        </div>
      ))}
      {group.connectorReads.length > 0 && (
        <ul className="ml-[7px] mt-1.5 flex flex-col gap-1 border-l-2 border-foreground/10 pl-3 text-[11.5px] text-muted-foreground">
          {group.connectorReads.map((call) => {
            const receipts = call.connectorResults ?? [];
            if (receipts.length === 0) {
              return (
                <li key={call.id} className="flex min-w-0 items-baseline gap-2">
                  <Time value={call.sentAt} className="text-[11px]" />
                  <span className="min-w-0 truncate font-mono text-foreground/80" title={call.body}>{call.body}</span>
                </li>
              );
            }
            return (
              <li key={call.id} className="min-w-0">
                <details className="group/read min-w-0">
                  <summary className="flex cursor-pointer list-none items-baseline gap-1.5 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                    <ChevronRight
                      aria-hidden="true"
                      className="size-3 shrink-0 self-center opacity-70 transition-transform group-open/read:rotate-90"
                    />
                    <Time value={call.sentAt} className="text-[11px]" />
                    <span className="min-w-0 truncate font-mono text-foreground/80" title={call.body}>{call.body}</span>
                  </summary>
                  <div className="mt-1 ml-4 space-y-1.5">
                    {receipts.map((receipt) => (
                      <div
                        key={receipt.id}
                        className="max-h-60 overflow-auto rounded-[6px] bg-foreground/[0.03] px-2.5 py-1.5 text-[12px] leading-[1.5] text-foreground/90 [&>.rich-message]:mt-0 [&>.rich-message]:text-[inherit] [&>.rich-message]:leading-[inherit]"
                      >
                        <RichMessageContent body={receipt.body} />
                      </div>
                    ))}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function BlockProofTermInlineTrigger({ summary, open, onToggle }: {
  summary: ProofTermSummary;
  open: boolean;
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      data-testid="block-proof-term-inline-trigger"
      aria-expanded={open}
      title={summary.fullLabel}
      onClick={(e) => {
        e.stopPropagation();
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
  hideOnDesktop: boolean
}) {
  return (
    <button
      type="button"
      data-testid="block-proof-term-mobile-trigger"
      aria-expanded={open}
      title={summary.fullLabel}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn("mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] leading-tight tabular-nums text-muted-foreground/75 hover:text-foreground", hideOnDesktop && "@[540px]/doc-surface:hidden")}
    >
      <span>{summary.compactLabel}</span>
      <ChevronRight aria-hidden="true" className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")} />
    </button>
  );
}

export function BlockProofTermPanel({ groups }: { groups: readonly ProofTermActorGroup[] }) {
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
            <span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/80">{group.actorLabel}</span>
            <span className="min-w-0 truncate tabular-nums">{formatActorProofLine(group)}</span>
            <DiffStatSummary added={group.metrics.addedLines} removed={group.metrics.removedLines} />
          </div>
          <ProofTermActorBody group={group} />
        </div>
      ))}
    </div>
  );
}

export function FoldedWorkActivityRow({ traces }: { traces: readonly TimelineItem[] }) {
  const group = buildProofTermActorGroups(traces)[0];
  if (!group) return null;
  const head = (
    <>
      <span className="max-w-[45%] shrink-0 truncate font-semibold text-foreground/80">{group.actorLabel}</span>
      <span className="min-w-0 truncate tabular-nums">{formatActorProofLine(group)}</span>
      <DiffStatSummary added={group.metrics.addedLines} removed={group.metrics.removedLines} />
    </>
  );
  return (
    <WorkFoldDisclosure
      head={head}
      body={group.turns.some((t) => t.steps.length > 0) ? <div className="mt-1.5"><ProofTermActorBody group={group} /></div> : undefined}
      dataAttrs={{ "data-testid": "folded-work-activity", "data-work-turns": group.metrics.turnCount }}
    />
  );
}
