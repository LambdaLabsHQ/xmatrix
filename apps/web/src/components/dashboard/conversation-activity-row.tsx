"use client";

import { Fragment, type ReactNode } from "react";
import {
  ChevronRight, CircleCheck, CircleDot, CircleX, Eye, GitMerge, GitPullRequest, GitPullRequestClosed, MessageSquare,
  Timer, type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { statusChipClass, statusInkClass, type StatusTone } from "@/components/ui/status-tone";
import { formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import {
  CONNECTOR_RECEIPT_CLASS,
  CONNECTOR_RECEIPT_DETAIL_CLASS,
  CONNECTOR_RECEIPT_HEAD_CLASS,
  CONNECTOR_RECEIPT_ICON_CLASS,
  CONNECTOR_RECEIPT_SUBJECT_CLASS,
} from "./connector-receipt-card";
import { RichMessageContent } from "./workspace-shell-rich-message";
import { DiffStatSummary, sumStepDiffStats, WorkStepDiffRow } from "./unified-diff-view";
import { timelineItemActivity, timelineItemGitHubFact, timelineItemWorkflowRun } from "./conversation-activity-rows";
import { prFactKey, prReviewBadgeCopy, type PrReviewState } from "./timeline-auto-fold";
import { summarizeWorkSteps, WORK_FOLD_SUMMARY_CLASS } from "./work-activity-summary";
import type { GitHubSlipEntry, TimelineItem } from "./workspace-shell-message-model";
import {
  channelActivityLine,
  type ChannelActivity, type GitHubPullRequestFact, type GitHubWorkflowRunFact, type GitHubWorkflowRunRef,
} from "@xmatrix/protocol";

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

function ExternalLink({ url, label, children }: { url: string; label?: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={label} title={label}
      className="text-foreground underline-offset-2 hover:underline">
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
}: {
  label: string;
  checks: ReadonlyArray<{ name: string; url?: string }>;
  more: number;
  superseded?: boolean;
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
      {more > 0 && `, and ${more} more`}
    </span>
  );
}

/** One step of a pull request, in words: "opened by claude:1", "CI passed", "merged". */
function PullRequestStep({ item, superseded }: {
  item: TimelineItem;
  /** A later CI verdict replaced this one: a failure that was fixed is history, not an alarm. */
  superseded?: boolean;
}) {
  if (timelineItemActivity(item)?.kind === "pull_request") return <>opened by {item.author}</>;
  const fact = timelineItemGitHubFact(item);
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
          parts.push(<span key="ci">CI ({sha}) 跑着</span>);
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
            />,
          );
        }
      }
      if (fact.state === "merged") parts.push(<span key="end">已合并{fact.actor ? ` (${fact.actor})` : ""}</span>);
      else if (fact.state === "closed") parts.push(<span key="end">已关闭{fact.actor ? ` (${fact.actor})` : ""}</span>);
      else if (fact.state === "released") {
        parts.push(<span key="end">{fact.releaseLabel ? `已发布到 ${fact.releaseLabel}` : "已发布"}</span>);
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
  reviewState?: PrReviewState;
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
        const reviewState: PrReviewState | undefined =
          fact.state === "merged" || fact.state === "closed" || fact.state === "released"
            ? "settled"
            : fact.reviewState;
        if (fact.state === "merged" || fact.state === "released") {
          state = { icon: GitMerge, tone: "settled", title, ended: true, reviewState: "settled" };
        } else if (fact.state === "closed") {
          state = { icon: GitPullRequestClosed, tone: "secondary", title, ended: true, reviewState: "settled" };
        } else if (fact.state === "ci_failed") {
          state = { icon: CircleX, tone: "alert", title, ...(reviewState ? { reviewState } : {}) };
        } else if (fact.state === "ci_passed") {
          state = { icon: CircleCheck, tone: "settled", title, ...(reviewState ? { reviewState } : {}) };
        } else if (fact.state === "ci_running") {
          state = { icon: CircleDot, tone: "attention", title, ...(reviewState ? { reviewState } : {}) };
        } else {
          state = { icon: GitPullRequest, tone: "settled", title, ...(reviewState ? { reviewState } : {}) };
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

function SlipHead({ icon: Icon, tone, children, time, passed }: {
  icon: LucideIcon; tone: StatusTone; children: ReactNode; time?: string;
  /** CI passed: the tick is green, like a connected App's tick, so a pass reads at a glance beside a red failure. */
  passed?: boolean;
}) {
  return (
    <p className={cn(CONNECTOR_RECEIPT_HEAD_CLASS, "items-start")}>
      <Icon
        aria-hidden="true"
        className={cn(
          CONNECTOR_RECEIPT_ICON_CLASS,
          "mt-[2.5px]",
          passed ? "text-[oklch(0.696_0.17_162.48)]" : statusInkClass(tone),
        )}
        {...(passed ? { "data-ci": "passed" } : {})}
      />
      <span className={cn(CONNECTOR_RECEIPT_SUBJECT_CLASS, "min-w-0")}>{children}</span>
      {time && <Time value={time} className="ml-auto pl-3 text-xs leading-[19.6px] text-muted-foreground" />}
    </p>
  );
}

/**
 * The body of GitHub's message for a stretch of pull request facts, on the
 * tinted slip every App's receipt is drawn on (connector-receipt-card.tsx):
 * one entry per pull request, its mark and `#121 Reload on reconnect`, over
 * its steps `opened by claude:1 · CI passed · merged`. A stretch of several
 * messages puts its latest time on its entry when that is not the header's.
 */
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
  return (
    <div className={CONNECTOR_RECEIPT_CLASS} data-pull-requests={pullRequests}>
      {entries.map((entry) => {
        if (entry.kind === "workflow_run") {
          return <WorkflowRunEntry key={entry.item.id} item={entry.item} timed={entries.length > 1} />;
        }
        const { ref, items, title } = entry;
        const state = pullRequestState(items);
        const reviewState: PrReviewState = state.ended
          ? "settled"
          : (state.reviewState ?? reviewStatesByPr?.get(prFactKey(ref)) ?? "pending_review");
        const pendingReview = reviewState === "pending_review" || reviewState === "changes_requested";
        const unfinished = !state.ended && (pendingReview || state.tone === "alert");
        const reviewBadge = prReviewBadgeCopy(reviewState);
        const headTone: StatusTone =
          state.tone === "alert"
            ? "alert"
            : !state.ended && pendingReview && state.icon === GitPullRequest
              ? "attention"
              : state.tone;
        const steps = items.filter(isPullRequestStep);
        const lastVerdict = steps.reduce((found, item, index) => {
          const event = timelineItemGitHubFact(item)?.event;
          return event === "ci_passed" || event === "ci_failed" ? index : found;
        }, -1);
        const last = items[items.length - 1]!;
        // The message's header already says when the stretch began; an entry says its time only
        // when the slip holds several entries, or when it moved on to a later minute.
        const time = entries.length > 1
          || formatMessageTimestamp(last.sentAt) !== formatMessageTimestamp(items[0]!.sentAt) ? last.sentAt : undefined;
        return (
          <div
            key={`${ref.repository}#${ref.number}`}
            className="app-connector-receipt-entry"
            data-pull-request={`#${ref.number}`}
            data-pr-review-state={reviewState}
            data-pr-unfinished={unfinished ? "true" : undefined}
          >
            <SlipHead icon={state.icon} tone={headTone} passed={state.icon === CircleCheck} {...(time ? { time } : {})}>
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
            {/* The subscription keeps its anchor, so a link to its message still lands on this entry. */}
            {items.filter((item) => !isPullRequestStep(item)).map((item) => (
              <span key={item.id} id={entryAnchorId(item)} aria-hidden="true" />
            ))}
            {steps.length > 0 && (
              <p className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "text-[13px] text-muted-foreground")}>
                {steps.map((item, index) => (
                  <span key={item.id} id={entryAnchorId(item)} title={formatMessageDateTime(item.sentAt)}>
                    {index > 0 && " · "}<PullRequestStep item={item} superseded={index < lastVerdict} />
                  </span>
                ))}
              </p>
            )}
          </div>
        );
      })}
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
function WorkflowRunEntry({ item, timed }: { item: TimelineItem; timed: boolean }) {
  const fact = timelineItemWorkflowRun(item);
  if (!fact) return null;
  if (fact.kind === "group") {
    const passed = fact.state === "passed";
    const failed = fact.state === "failed";
    const running = fact.state === "running";
    const icon = passed ? CircleCheck : failed ? CircleX : CircleDot;
    const tone: StatusTone = failed ? "alert" : passed ? "settled" : running ? "attention" : "secondary";
    const stateText = passed ? "已通过" : failed ? "失败" : running ? "跑着" : "已取消";
    const primary = fact.runs[fact.runs.length - 1];
    return (
      <div id={entryAnchorId(item)} className="app-connector-receipt-entry" data-workflow-run={fact.state}>
        <SlipHead icon={icon} tone={tone} passed={passed} {...(timed ? { time: item.sentAt } : {})}>
          {fact.commitSha ? (
            <>提交 <code className="font-mono text-[12px]">{fact.commitSha}</code></>
          ) : primary ? (
            <WorkflowRunLink repository={fact.repository} run={primary} />
          ) : (
            <span>Workflow run</span>
          )}
          {" "}
          <span className={cn("font-normal", failed ? statusInkClass("alert") : "text-muted-foreground")}>
            {stateText}
          </span>
        </SlipHead>
        {(fact.commitSha || fact.runs.length > 1) && fact.runs.length > 0 && (
          <div className={cn(CONNECTOR_RECEIPT_DETAIL_CLASS, "space-y-0.5 text-[13px] text-muted-foreground")}>
            {fact.runs.map((entry) => (
              <p key={entry.runId}>
                <WorkflowRunLink repository={fact.repository} run={entry} />
                {" · "}
                <span className={entry.status === "failed" ? statusInkClass("alert") : undefined}>
                  {entry.status === "passed"
                    ? "通过"
                    : entry.status === "failed"
                      ? (entry.verdict && entry.verdict !== "failed" ? `失败 (${entry.verdict})` : "失败")
                      : entry.status === "running"
                        ? "跑着"
                        : entry.status === "handed_off"
                          ? (entry.replacedByRunId ? `已取消（由 #${entry.replacedByRunId} 接替）` : "已取消（已接替）")
                          : "已取消"}
                </span>
              </p>
            ))}
          </div>
        )}
      </div>
    );
  }
  const { head, verdict, detail } = workflowRunPresentation(fact);
  const passed = verdict === "passed";
  const failed = verdict === "failed";
  return (
    <div id={entryAnchorId(item)} className="app-connector-receipt-entry" data-workflow-run={verdict}>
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
/* A pill in small muted type: about the reply, not part of it. Shared by live and finished work blocks. */
export const WORK_FOLD = "app-work-fold mt-0.5 text-[12px] leading-snug text-muted-foreground";
export const WORK_FOLD_HEAD = "app-work-fold-head inline-flex max-w-full select-none items-center gap-[5px] rounded-2xl bg-foreground/[0.05] px-[9px] py-0.5";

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
}: {
  steps: readonly WorkFoldStep[];
  activeStepIndex?: number;
  liveTail?: string;
  liveClassName?: string;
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
            <span className={cn("text-[11.5px]", liveClassName)}>{liveTail}…</span>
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
    ? <><span className="shrink-0 font-semibold text-foreground/80">{who.name}</span><span className="tabular-nums">{line.charAt(0).toLowerCase()}{line.slice(1)}</span><DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} /></>
    : <><Timer aria-hidden="true" className="size-3 shrink-0 opacity-75" /><span className="tabular-nums">{line}</span><DiffStatSummary added={diffSummary.added} removed={diffSummary.removed} /></>;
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
