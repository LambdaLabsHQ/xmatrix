import {
  isActiveWorkingPresenceVerb,
  messageReferenceSpans,
  stripMarkdownImages,
  stripMarkdownLinks,
  stripSummonMentions,
  type GitHubPullRequestPendingReview,
  type PageMessageEdit,
  type SerializedAgentMessageExecution,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import {
  timelineItemActivity,
  timelineItemGitHubFact,
  timelineItemPullRequest,
  timelineItemWorkflowRun,
} from "./conversation-activity-rows";
import { liveWorkOf } from "./live-reply-rows";
import { formatWorkingCursorElapsed } from "./working-cursor-state";
import type { TimelineItem } from "./workspace-shell-message-model";

/**
 * Pure cross-event timeline auto-folding (design page §「做完自动折叠」).
 *
 * Three tiers:
 * 1. Completed task -> 1 summary line:
 *    human request + same-execution work blocks & replies fold once every Run
 *    sent a final reply and no approval, question, or CI check remains open.
 *    Process acknowledgments ("收到", work blocks, intermediate updates) stay
 *    hidden until expanded.
 * 2. Pull request lifecycle -> 1 current-status line:
 *    non-contiguous opened / follow / CI / merged / closed / release events for
 *    the same PR merge into one row showing only the latest status. Human PR
 *    reviews and comments carry words and are never folded away.
 * 3. Unfinished, waiting, or unread items stay expanded.
 */

export type PrLifecycleStatus =
  | "opened"
  | "ci_passed"
  | "ci_failed"
  | "merged"
  | "closed"
  | "released";

export type PrReviewState = "pending_review" | "changes_requested" | "approved" | "settled";

export interface CompletedTaskPageLink {
  pageId: string;
  title?: string;
  section?: string;
}

export interface CompletedTaskFoldSummary {
  /** First meaningful sentence of the human request. */
  requestLead: string;
  /** First meaningful sentence of the final conclusion. */
  conclusionLead: string;
  /** Distinct Agent labels that concluded the task. */
  actors: string[];
  /** Elapsed wall-clock time from request/start to final reply. */
  durationMs?: number;
  /** Compact duration label (`12s`, `4m`, `1h 5m`). */
  durationLabel?: string;
  /** Crystallized page/section pointer when the conclusion updated or cited a page. */
  pageLink?: CompletedTaskPageLink;
  /** Rendered one-line summary (`请求第一句 → 结论第一句 · 谁 · 用时`). */
  line: string;
}

export type AutoFoldEntry =
  | {
      kind: "item";
      id: string;
      item: TimelineItem;
    }
  | {
      kind: "completed_task";
      id: string;
      collapsed: boolean;
      request: TimelineItem;
      conclusion: TimelineItem;
      /** Every block belonging to this task in original timeline order. */
      items: TimelineItem[];
      /** Intermediate work blocks & process replies ("收到", progress updates) hidden while collapsed. */
      processItems: TimelineItem[];
      summary: CompletedTaskFoldSummary;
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
      /** Every lifecycle event collapsed into this PR line, oldest first. */
      items: TimelineItem[];
      releaseLabel?: string;
      /** Unresolved review requests & inline threads currently blocking this PR. */
      pendingReviews?: readonly GitHubPullRequestPendingReview[];
      /** Count of already-resolved review items on this PR fact block. */
      resolvedReviewCount?: number;
    };

export interface AutoFoldContext {
  /** Authoritative execution records (`AgentInvocationQueryPage.executions`). */
  executions?: readonly SerializedAgentMessageExecution[];
  /** Live working-presence records in this channel; active cursors keep their task expanded. */
  activeWorkingPresence?: readonly WorkingPresenceRecord[];
  /** Page edits authored by messages (`useMessagePageEdits`). */
  pageEditsByMessage?: ReadonlyMap<string, readonly PageMessageEdit[]>;
  /** Optional known page titles for inline `page:<id>` references. */
  pageTitlesById?: ReadonlyMap<string, string>;
  /** Last-read sequence watermark: blocks with `sequence > lastReadSequence` stay expanded. */
  lastReadSequence?: number;
  /** Explicit unread message ids (complement to `lastReadSequence`). */
  unreadMessageIds?: ReadonlySet<string>;
  /** Explicit message ids known to hold open approval/wait cards. */
  pendingApprovalMessageIds?: ReadonlySet<string>;
  /** Group ids (`fold-task:...` or `fold-pr:...`) manually expanded by the reader. */
  expandedGroupIds?: ReadonlySet<string>;
  /** Optional tail count of most recent timeline blocks kept expanded regardless of completion. */
  keepRecentTailCount?: number;
  /**
   * Controls when bare PR events emit a `pr_lifecycle` row:
   * - `"all"` (default): every bare PR event emits a `pr_lifecycle` row.
   * - `"multi_event"`: only PRs spanning 2+ separate rows collapse into `pr_lifecycle`,
   *   preserving single-row native `PullRequestSlip` rows untouched.
   */
  prCollapseMode?: "all" | "multi_event";
  /**
   * When true, a human request folds into `completed_task` only if authoritative
   * `executions` confirm completion with `finalReply`, OR if intermediate process
   * items (work blocks, "收到" acks, `[result]` receipts) sit between request and
   * conclusion — leaving simple 1-turn Q&A blocks untouched for `#2418` `↳` provenance.
   */
  requireExecutionOrProcess?: boolean;
}

type PrRef = { repository: string; number: number; url: string };

const REQUEST_LEAD_MAX_CHARS = 56;
const CONCLUSION_LEAD_MAX_CHARS = 72;

/** Short process-only acknowledgments that never stand as a final conclusion on their own. */
const PROCESS_ACK_PATTERN =
  /^(?:收到|好的|明白|了解|知道了|正在处理|处理中|开始做|马上处理|ok|okay|got it|on it|ack|acknowledged|working on it)[！!。.,，…\s]*$/iu;

/** Short standby receipts (e.g. `收到，工作区已同步到干净 origin/main（0f0291372）待命。`) that must not swallow a substantive Agent summary. */
const STANDBY_ACK_PREFIX_PATTERN =
  /^(?:收到|好的|明白|了解|知道了|ok|okay|got it|ack|acknowledged)(?:[！!。.,，、：\s]|$)/iu;
const STANDBY_ACK_HINT_PATTERN =
  /(?:待命|就位|已同步|保持待命|standby|standing by|ready|synced)/iu;

const PR_STATUS_LABELS: Record<PrLifecycleStatus, string> = {
  opened: "已开启",
  ci_passed: "CI 通过",
  ci_failed: "CI 失败",
  merged: "已合并",
  closed: "已关闭",
  released: "已发布",
};

const PR_STATUS_RANK: Record<PrLifecycleStatus, number> = {
  opened: 1,
  ci_failed: 2,
  ci_passed: 2,
  merged: 3,
  closed: 3,
  released: 4,
};

const PR_REF_IN_TEXT = /\b([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#([1-9]\d{0,7})\b/u;
const PR_URL_IN_TEXT = /https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/([1-9]\d{0,7})\b/u;
const RELEASE_TAG_IN_TEXT = /\b(v?\d+\.\d+\.\d+(?:-beta\.\d+)?|beta\.\d+)\b/iu;
const COMMIT_SHA_IN_RELEASE = /\b(?:from|at|commit)\s+([0-9a-f]{7,40})\b/iu;
const BARE_RESULT_RECEIPT_LINE = /^\[result\]\s+.+$/iu;
const SECTION_QUOTED = /「([^」]{1,40})」/u;

export interface ChangeSinceItem {
  kind: "added" | "edited";
  id: string;
  blockId: string;
  sequence?: number;
  author: string;
  lead: string;
  at: string;
}

export interface ChangesSinceSummary {
  /** New blocks committed after `lastReadSequence`. */
  added: ChangeSinceItem[];
  /** Older blocks (`sequence <= lastReadSequence`) edited after `lastReadAt`. */
  edited: ChangeSinceItem[];
  addedCount: number;
  editedCount: number;
  totalCount: number;
  /** Per-block badge lookup (`blockId -> "added" | "edited"`). */
  blockChangeKindById: ReadonlyMap<string, "added" | "edited">;
  /** Combined jump list (edited old blocks first, then newly added blocks). */
  jumpList: ChangeSinceItem[];
  /** Top banner line (`你离开后：新增 N 块，改动 M 块`), or undefined when nothing changed. */
  summaryLine?: string;
}

function itemKey(item: TimelineItem): string {
  return item.messageId ?? item.id;
}

function parentIdOf(item: TimelineItem): string | undefined {
  const metaParent = item.metadata?.parentMessageId;
  if (typeof metaParent === "string" && metaParent.trim()) return metaParent.trim();
  const explicit = (item as TimelineItem & { parentMessageId?: string }).parentMessageId;
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim();
  return item.replyToMessageId ?? item.replyTo?.messageId;
}

function isWorkItem(item: TimelineItem): boolean {
  return (timelineItemActivity(item)?.kind === "work" && !item.recalledAt) || Boolean(liveWorkOf(item.metadata));
}

function isInProgressWork(item: TimelineItem): boolean {
  if (liveWorkOf(item.metadata)) return true;
  const activity = timelineItemActivity(item);
  return activity?.kind === "work" && activity.inProgress === true;
}

function isUnreadItem(item: TimelineItem, context: AutoFoldContext): boolean {
  if (item.messageId && context.unreadMessageIds?.has(item.messageId)) return true;
  if (
    context.lastReadSequence !== undefined &&
    typeof item.sequence === "number" &&
    Number.isFinite(item.sequence) &&
    item.sequence > context.lastReadSequence
  ) {
    return true;
  }
  return false;
}

function hasOpenCardOrApproval(item: TimelineItem, context: AutoFoldContext): boolean {
  if (item.recalledAt) return false;
  if (item.messageId && context.pendingApprovalMessageIds?.has(item.messageId)) return true;
  const meta = item.metadata;
  if (!meta) return false;
  const hasNoticeOutcome = Boolean(item.commandNotices?.some((notice) => notice.body?.trim()));
  if (meta.nornRequest && typeof meta.nornRequest === "object" && !hasNoticeOutcome) return true;
  if (meta.kind === "xmatrix.questionnaire.v1" && !item.questionnaireState) return true;
  if ((meta.secretRequest || meta.secretAccessRequest || meta.crossSpaceRead) && !hasNoticeOutcome) return true;
  if (meta.awaitsResponse === true && !hasNoticeOutcome) return true;
  return false;
}

/** Whether a block is a bare runtime receipt (e.g. `[result] Interrupted @agent:1`) that should fold with its task. */
export function isBareReceiptItem(item: TimelineItem): boolean {
  if (item.recalledAt) return false;
  const lines = item.body
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return false;
  return lines.every((line) => BARE_RESULT_RECEIPT_LINE.test(line));
}

function isProcessAckBody(body: string): boolean {
  const cleaned = stripFormatting(body);
  if (!cleaned) return true;
  if (BARE_RESULT_RECEIPT_LINE.test(cleaned)) return true;
  return PROCESS_ACK_PATTERN.test(cleaned);
}

function isStandbyAckBody(body: string): boolean {
  if (isProcessAckBody(body)) return true;
  const cleaned = stripFormatting(body);
  if (!cleaned || [...cleaned].length > 80) return false;
  return STANDBY_ACK_PREFIX_PATTERN.test(cleaned) && STANDBY_ACK_HINT_PATTERN.test(cleaned);
}

function stripFormatting(raw: string): string {
  const withoutCode = raw
    .replace(/```[\s\S]*?```/gu, " ")
    .replace(/`([^`]+)`/gu, "$1");
  return stripMarkdownLinks(stripMarkdownImages(withoutCode))
    .replace(/^(?:#{1,6}\s+|>\s*)/gmu, "")
    .replace(/[*_~]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

/** Extracts the first meaningful sentence from a message body, bounded cleanly by characters. */
export function extractLeadSentence(body: string, maxChars: number): string {
  const withoutSummons = stripSummonMentions(body);
  const extractLines = (source: string) =>
    source
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !BARE_RESULT_RECEIPT_LINE.test(line))
      .map((line) => stripFormatting(line))
      .map((line) => line.replace(/^(?:[@＠][A-Za-z0-9_.:-]+(?:\s+|$))+/u, "").trim())
      .filter((line) => line.length > 0);
  const firstLine = extractLines(withoutSummons)[0]
    ?? body
      .split(/\r?\n/u)
      .map((line) => stripFormatting(line.trim()))
      .find((line) => line.length > 0 && !BARE_RESULT_RECEIPT_LINE.test(line))
    ?? "";
  if (!firstLine) return "";
  // CJK terminators (。！？) end a sentence immediately; ASCII terminators (!?.) require space or EOL so v4.16.1 stays intact.
  const sentenceMatch = /^(?:(.+?[。！？])|(.+?[!?.])(?:\s|$))/u.exec(firstLine);
  const sentence = (sentenceMatch?.[1] ?? sentenceMatch?.[2] ?? firstLine).trim();
  const chars = [...sentence];
  if (chars.length <= maxChars) return sentence;
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join("").trimEnd()}…`;
}

/** Formats an elapsed millisecond interval into compact `12s` / `4m` / `1h 5m` text. */
export function formatAutoFoldDuration(durationMs: number | undefined): string | undefined {
  if (durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 0) return undefined;
  const roundedSeconds = Math.max(1, Math.round(durationMs / 1_000));
  return formatWorkingCursorElapsed(0, roundedSeconds * 1_000);
}

export function prFactKey(ref: Pick<PrRef, "repository" | "number">): string {
  return `${ref.repository.toLowerCase()}#${ref.number}`;
}

/**
 * Collects the latest human review verdict per pull request from timeline items
 * (`event === "reviewed"`) without absorbing or hiding the review blocks themselves.
 * Matches GitHub's normalized review states (`approved`, `changes_requested`,
 * `dismissed`, `commented`/`reviewed`) strictly without regex substring guessing.
 */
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
      switch (verdict) {
        case "approved":
          states.set(key, "approved");
          break;
        case "changes_requested":
          states.set(key, "changes_requested");
          break;
        case "dismissed":
          states.set(key, "pending_review");
          break;
        case "commented":
        case "reviewed":
          // Comment-only reviews never overwrite an existing verdict.
          break;
        default:
          // Unrecognized verdicts (e.g. "not approved", "dismissed approval") never promote to approved.
          break;
      }
      return;
    }
    if (item.folded && item.folded.length > 0) {
      for (const child of item.folded) visit(child);
    }
  };
  for (const item of items) visit(item);
  return states;
}

/** Badge copy and status tone for a pull request's pending/settled review state on a fact block. */
export function prReviewBadgeCopy(
  reviewState: PrReviewState,
  pendingCount = 0,
): { label: string; tone: "attention" | "settled" } | null {
  if (reviewState !== "settled" && pendingCount > 0) {
    return { label: `待修改 · ${pendingCount} 项待定`, tone: "attention" };
  }
  switch (reviewState) {
    case "pending_review":
      return { label: "待评审", tone: "attention" };
    case "changes_requested":
      return { label: "待修改", tone: "attention" };
    case "approved":
      return { label: "已批准", tone: "settled" };
    case "settled":
      return null;
  }
}

function isTerminalPrStatus(status: PrLifecycleStatus): boolean {
  return status === "merged" || status === "closed" || status === "released";
}

function extractCommitSha(item: TimelineItem): string | undefined {
  const fact = item.metadata?.xmatrixGitHubPullRequest as Record<string, unknown> | undefined;
  const run = item.metadata?.xmatrixGitHubWorkflowRun as Record<string, unknown> | undefined;
  for (const raw of [fact?.mergeCommitSha, fact?.headSha, fact?.sha, run?.headSha, run?.sha, item.metadata?.commitSha]) {
    if (typeof raw === "string" && /^[0-9a-f]{7,40}$/iu.test(raw.trim())) {
      return raw.trim().toLowerCase().slice(0, 7);
    }
  }
  const match = COMMIT_SHA_IN_RELEASE.exec(item.body);
  return match?.[1] ? match[1].toLowerCase().slice(0, 7) : undefined;
}

/**
 * Extracts a bare PR lifecycle event (opened, follow, CI, merged, closed, or
 * PR-scoped release run matched by PR number OR merge commit SHA). Human PR
 * reviews/comments return `undefined` so they are never hidden.
 */
function prLifecycleEventOf(
  item: TimelineItem,
  knownReposByPrNumber: ReadonlyMap<number, PrRef>,
  knownPrByShortSha: ReadonlyMap<string, PrRef>,
): {
  ref: PrRef;
  status: PrLifecycleStatus;
  title?: string;
  releaseLabel?: string;
  pendingReviews?: readonly GitHubPullRequestPendingReview[];
  resolvedReviewCount?: number;
} | undefined {
  if (item.recalledAt || item.sendStatus || item.isEvent) return undefined;

  const directRef = timelineItemPullRequest(item);
  if (directRef) {
    const fact = timelineItemGitHubFact(item);
    if (fact) {
      const title = "title" in fact && typeof fact.title === "string" && fact.title.trim()
        ? fact.title.trim()
        : undefined;
      switch (fact.event) {
        case "status": {
          const mapped: PrLifecycleStatus =
            fact.state === "ci_passed"
              ? "ci_passed"
              : fact.state === "ci_failed"
                ? "ci_failed"
                : fact.state === "merged"
                  ? "merged"
                  : fact.state === "closed"
                    ? "closed"
                    : fact.state === "released"
                      ? "released"
                      : "opened";
          return {
            ref: directRef,
            status: mapped,
            ...(fact.title ? { title: fact.title } : {}),
            ...(fact.releaseLabel ? { releaseLabel: fact.releaseLabel } : {}),
            ...(fact.pendingReviews && fact.pendingReviews.length > 0 ? { pendingReviews: fact.pendingReviews } : {}),
            ...(fact.resolvedReviewCount ? { resolvedReviewCount: fact.resolvedReviewCount } : {}),
          };
        }
        case "subscribed":
          return { ref: directRef, status: "opened", ...(title ? { title } : {}) };
        case "ci_passed":
          return { ref: directRef, status: "ci_passed", ...(title ? { title } : {}) };
        case "ci_failed":
          return { ref: directRef, status: "ci_failed", ...(title ? { title } : {}) };
        case "merged":
          return { ref: directRef, status: "merged", ...(title ? { title } : {}) };
        case "closed":
          return { ref: directRef, status: "closed", ...(title ? { title } : {}) };
        case "reviewed":
        case "commented":
          return undefined;
      }
    }
    return { ref: directRef, status: "opened" };
  }

  // GitHub follow-up notices (`app:github:follow:...`) carrying bare PR tracking.
  if (item.senderKind === "app" && item.messageId?.startsWith("app:github:follow:")) {
    const match = PR_REF_IN_TEXT.exec(item.body) ?? PR_URL_IN_TEXT.exec(item.body);
    if (match) {
      const repository = match[1]!;
      const number = Number(match[2]);
      return {
        ref: { repository, number, url: `https://github.com/${repository}/pull/${number}` },
        status: "opened",
      };
    }
  }

  // Bare workflow runs naming a PR number OR a PR's merge commit SHA (e.g. `Production Release train from a708f34`).
  const run = timelineItemWorkflowRun(item);
  if (run) {
    const runNames = run.kind === "group" ? run.runs.map((entry) => entry.name).join(" ") : run.run.name;
    const searchable = `${runNames} ${item.body}`;
    const fullMatch = PR_REF_IN_TEXT.exec(searchable) ?? PR_URL_IN_TEXT.exec(searchable);
    const shortPrMatch = !fullMatch ? /#([1-9]\d{0,7})\b/u.exec(searchable) : null;
    const commitSha = (run.kind === "group" ? run.commitSha : undefined)
      ?? extractCommitSha(item)
      ?? COMMIT_SHA_IN_RELEASE.exec(runNames)?.[1]?.toLowerCase().slice(0, 7);
    const ref: PrRef | undefined = fullMatch
      ? {
          repository: fullMatch[1]!,
          number: Number(fullMatch[2]),
          url: `https://github.com/${fullMatch[1]}/pull/${fullMatch[2]}`,
        }
      : shortPrMatch && knownReposByPrNumber.has(Number(shortPrMatch[1]))
        ? knownReposByPrNumber.get(Number(shortPrMatch[1]))
        : commitSha
          ? knownPrByShortSha.get(commitSha)
          : undefined;
    if (ref) {
      const isRelease = /release/iu.test(searchable);
      const tagMatch = isRelease ? RELEASE_TAG_IN_TEXT.exec(searchable) : null;
      const verdict = run.kind === "group"
        ? (run.state === "running" ? undefined : run.state)
        : run.kind === "handed_off"
          ? undefined
          : run.verdict;
      const failed = verdict !== undefined && /fail|error|timeout|timed_out|cancel/iu.test(verdict);
      const status: PrLifecycleStatus = (run.kind === "group" ? run.state === "running" : run.kind === "handed_off")
        ? "opened"
        : failed
          ? "ci_failed"
          : isRelease
            ? "released"
            : "ci_passed";
      return {
        ref,
        status,
        ...(isRelease && tagMatch ? { releaseLabel: tagMatch[1] } : {}),
      };
    }
  }

  return undefined;
}

function nextPrStatus(current: PrLifecycleStatus, incoming: PrLifecycleStatus): PrLifecycleStatus {
  // Never regress a merged/released PR back to an earlier opened/follow event.
  if (PR_STATUS_RANK[incoming] < PR_STATUS_RANK[current]) return current;
  return incoming;
}

function formatPrStatusLabel(status: PrLifecycleStatus, releaseLabel?: string): string {
  if (status === "released" && releaseLabel) return `已发布 ${releaseLabel}`;
  return PR_STATUS_LABELS[status];
}

function extractTaskPageLink(
  items: readonly TimelineItem[],
  conclusion: TimelineItem,
  context: AutoFoldContext,
): CompletedTaskPageLink | undefined {
  // 1. Authoritative page edits recorded against conclusion or task items.
  if (context.pageEditsByMessage) {
    const ordered = [conclusion, ...[...items].reverse().filter((item) => item !== conclusion)];
    for (const item of ordered) {
      const edits = item.messageId ? context.pageEditsByMessage.get(item.messageId) : undefined;
      const first = edits?.[0];
      if (first) {
        const section = SECTION_QUOTED.exec(conclusion.body)?.[1];
        return {
          pageId: first.pageId,
          title: first.title,
          ...(section ? { section } : {}),
        };
      }
    }
  }

  // 2. Inline `page:<id>` reference cited in the final conclusion.
  for (const span of messageReferenceSpans(conclusion.body)) {
    if (span.kind !== "page") continue;
    const title = context.pageTitlesById?.get(span.pageId);
    const section = SECTION_QUOTED.exec(conclusion.body)?.[1];
    return {
      pageId: span.pageId,
      ...(title ? { title } : {}),
      ...(section ? { section } : {}),
    };
  }
  return undefined;
}

function collectPrRefsTouchedByItems(items: readonly TimelineItem[]): string[] {
  const keys = new Set<string>();
  for (const item of items) {
    const direct = timelineItemPullRequest(item);
    if (direct) {
      keys.add(prFactKey(direct));
      continue;
    }
    const refMatch = PR_REF_IN_TEXT.exec(item.body) ?? PR_URL_IN_TEXT.exec(item.body);
    if (refMatch) {
      keys.add(`${refMatch[1]!.toLowerCase()}#${refMatch[2]}`);
    }
  }
  return [...keys];
}

/** Any committed human or Agent message that can anchor an execution-backed task. */
function isExecutionRootCandidate(item: TimelineItem): boolean {
  return (
    (item.senderKind === "user" || item.senderKind === "agent") &&
    !item.recalledAt &&
    !item.isEvent &&
    item.sendStatus !== "pending" &&
    item.sendStatus !== "unconfirmed" &&
    item.sendStatus !== "failed" &&
    Boolean(item.messageId)
  );
}

function isHumanRequestCandidate(item: TimelineItem): boolean {
  return item.senderKind === "user" && isExecutionRootCandidate(item);
}

function isAgentBlock(item: TimelineItem): boolean {
  return item.senderKind === "agent" && !item.recalledAt && !item.isEvent;
}

function buildTaskSummary(
  request: TimelineItem,
  conclusion: TimelineItem,
  items: readonly TimelineItem[],
  executions: readonly SerializedAgentMessageExecution[],
  context: AutoFoldContext,
): CompletedTaskFoldSummary {
  const hasEmbeddedImage = request.body.includes("![") && stripMarkdownImages(request.body) !== request.body;
  const hasImageAttachment = Boolean(request.attachments?.some((att) => att.kind === "image"));
  const fallbackRequestLead = hasImageAttachment || hasEmbeddedImage
    ? "图片"
    : request.attachments && request.attachments.length > 0
      ? "附件"
      : "请求";
  const rawRequestLead = extractLeadSentence(request.body, REQUEST_LEAD_MAX_CHARS) || fallbackRequestLead;
  const requesterPrefix = request.senderKind === "agent" && request.author.trim()
    ? `${request.author.trim()}: `
    : "";
  const requestLead = `${requesterPrefix}${rawRequestLead}`;
  const conclusionLead = extractLeadSentence(conclusion.body, CONCLUSION_LEAD_MAX_CHARS) || "已完成";

  const actors: string[] = [];
  const seenActors = new Set<string>();
  const addActor = (name: string | undefined) => {
    const trimmed = name?.trim();
    if (!trimmed || seenActors.has(trimmed)) return;
    seenActors.add(trimmed);
    actors.push(trimmed);
  };
  for (const exec of executions) {
    const label = exec.agentName
      ? exec.channelInstanceId
        ? `${exec.agentName}:${exec.channelInstanceId}`
        : exec.agentName
      : undefined;
    addActor(label);
  }
  if (actors.length === 0) addActor(conclusion.author);

  const startMsCandidates = [
    Date.parse(request.sentAt),
    ...executions.map((exec) => Date.parse(exec.startedAt)),
  ].filter(Number.isFinite);
  const endMsCandidates = [
    Date.parse(conclusion.sentAt),
    ...executions.map((exec) => Date.parse(exec.finalReply?.committedAt ?? exec.finishedAt ?? "")),
  ].filter(Number.isFinite);
  const durationMs = startMsCandidates.length > 0 && endMsCandidates.length > 0
    ? Math.max(0, Math.max(...endMsCandidates) - Math.min(...startMsCandidates))
    : undefined;
  const durationLabel = formatAutoFoldDuration(durationMs);
  const pageLink = extractTaskPageLink(items, conclusion, context);

  const pointer = pageLink
    ? pageLink.section
      ? `（见「${pageLink.section}」）`
      : pageLink.title
        ? `（见 ${pageLink.title}）`
        : "（已写入页面）"
    : "";
  const metaParts = [actors.join(", "), durationLabel].filter((part): part is string => Boolean(part));
  const line = `${requestLead} → ${conclusionLead}${pointer}${metaParts.length > 0 ? ` · ${metaParts.join(" · ")}` : ""}`;

  return {
    requestLead,
    conclusionLead,
    actors,
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(durationLabel ? { durationLabel } : {}),
    ...(pageLink ? { pageLink } : {}),
    line,
  };
}

/**
 * Pure transformation from chronological/document-ordered timeline blocks to
 * auto-folded entries (completed tasks + collapsed PR lifecycles + active items).
 */
export function foldCompletedTimeline(
  items: readonly TimelineItem[],
  context: AutoFoldContext = {},
): AutoFoldEntry[] {
  if (items.length === 0) return [];

  let tailCutoffIndex = items.length;
  if (context.keepRecentTailCount && context.keepRecentTailCount > 0) {
    let remaining = context.keepRecentTailCount;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i]!;
      if (
        item.isEvent ||
        item.recalledAt ||
        isWorkItem(item) ||
        isBareReceiptItem(item) ||
        item.senderKind === "app" ||
        isProcessAckBody(item.body)
      ) {
        continue;
      }
      tailCutoffIndex = i;
      remaining -= 1;
      if (remaining === 0) break;
    }
  }

  // --- Pass 1: Group all non-contiguous bare PR lifecycle events by repo#number ---
  const knownReposByPrNumber = new Map<number, PrRef>();
  const knownPrByShortSha = new Map<string, PrRef>();
  const registerPrRefsFrom = (item: TimelineItem) => {
    const direct = timelineItemPullRequest(item);
    if (direct) {
      knownReposByPrNumber.set(direct.number, direct);
      const sha = extractCommitSha(item);
      if (sha) knownPrByShortSha.set(sha, direct);
    }
    if (item.githubSlip && item.folded) {
      for (const child of item.folded) registerPrRefsFrom(child);
    }
  };
  for (const item of items) registerPrRefsFrom(item);

  interface PrAccumulator {
    key: string;
    ref: PrRef;
    title?: string;
    status: PrLifecycleStatus;
    releaseLabel?: string;
    pendingReviews?: readonly GitHubPullRequestPendingReview[];
    resolvedReviewCount?: number;
    indices: number[];
    items: TimelineItem[];
    unread: boolean;
  }

  const prByKey = new Map<string, PrAccumulator>();
  const prIndexOwner = new Map<number, string>();
  const slipEntriesByIndex = new Map<number, { keys: Set<string>; item: TimelineItem }>();

  const recordPrEvent = (
    index: number,
    sourceItem: TimelineItem,
    event: {
      ref: PrRef;
      status: PrLifecycleStatus;
      title?: string;
      releaseLabel?: string;
      pendingReviews?: readonly GitHubPullRequestPendingReview[];
      resolvedReviewCount?: number;
    },
    fromMultiSlip: boolean,
  ) => {
    const key = prFactKey(event.ref);
    if (!fromMultiSlip) prIndexOwner.set(index, key);
    const existing = prByKey.get(key);
    const unread = isUnreadItem(sourceItem, context);
    if (existing) {
      if (!existing.indices.includes(index)) existing.indices.push(index);
      existing.items.push(sourceItem);
      existing.status = nextPrStatus(existing.status, event.status);
      if (event.title) existing.title = event.title;
      if (event.releaseLabel) existing.releaseLabel = event.releaseLabel;
      if (isTerminalPrStatus(existing.status)) {
        existing.pendingReviews = undefined;
      } else if (event.pendingReviews !== undefined) {
        existing.pendingReviews = event.pendingReviews;
      }
      if (event.resolvedReviewCount !== undefined) {
        existing.resolvedReviewCount = event.resolvedReviewCount;
      }
      if (unread) existing.unread = true;
    } else {
      prByKey.set(key, {
        key,
        ref: event.ref,
        ...(event.title ? { title: event.title } : {}),
        status: event.status,
        ...(event.releaseLabel ? { releaseLabel: event.releaseLabel } : {}),
        ...(!isTerminalPrStatus(event.status) && event.pendingReviews && event.pendingReviews.length > 0
          ? { pendingReviews: event.pendingReviews }
          : {}),
        ...(event.resolvedReviewCount ? { resolvedReviewCount: event.resolvedReviewCount } : {}),
        indices: [index],
        items: [sourceItem],
        unread,
      });
    }
  };

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]!;
    if (item.githubSlip && item.githubSlip.length > 0) {
      const multi = item.githubSlip.length > 1;
      const keys = new Set<string>();
      for (const entry of item.githubSlip) {
        if (entry.kind === "pull_request") {
          const key = prFactKey(entry.ref);
          keys.add(key);
          for (const child of entry.items) {
            const event = prLifecycleEventOf(child, knownReposByPrNumber, knownPrByShortSha);
            if (event) recordPrEvent(index, child, event, multi);
          }
        } else {
          const event = prLifecycleEventOf(entry.item, knownReposByPrNumber, knownPrByShortSha);
          if (event) {
            keys.add(prFactKey(event.ref));
            recordPrEvent(index, entry.item, event, multi);
          }
        }
      }
      if (multi && keys.size > 0) {
        slipEntriesByIndex.set(index, { keys, item });
      }
      continue;
    }
    const event = prLifecycleEventOf(item, knownReposByPrNumber, knownPrByShortSha);
    if (!event) continue;
    recordPrEvent(index, item, event, false);
  }

  // Snapshot every PR's latest lifecycle status (including single-row PRs retained as native slips)
  // so Tier 3 keeps tasks unfolded while any referenced PR still awaits CI or review.
  const allPrStatusByKey = new Map<string, PrLifecycleStatus>();
  for (const [key, acc] of prByKey.entries()) {
    allPrStatusByKey.set(key, acc.status);
  }
  const reviewStateByPrKey = collectPrReviewStates(items);
  const resolvePrReviewState = (key: string, status: PrLifecycleStatus): PrReviewState =>
    isTerminalPrStatus(status) ? "settled" : (reviewStateByPrKey.get(key) ?? "pending_review");

  // In `"multi_event"` mode, only PRs spanning 2+ separate rows collapse into `pr_lifecycle`;
  // a PR that already lives in a single row stays untouched as its native slip.
  if (context.prCollapseMode === "multi_event") {
    for (const [key, acc] of prByKey.entries()) {
      if (acc.indices.length < 2) {
        for (const idx of acc.indices) {
          if (prIndexOwner.get(idx) === key) prIndexOwner.delete(idx);
        }
        prByKey.delete(key);
      }
    }
  }

  // Anchor each PR lifecycle group in place at its first-seen index (document model:
  // updates refresh a fact block in place rather than dragging it to the document tail).
  const prAnchorsAtIndex = new Map<number, PrAccumulator[]>();
  for (const acc of prByKey.values()) {
    const firstIndex = acc.indices[0]!;
    const list = prAnchorsAtIndex.get(firstIndex);
    if (list) list.push(acc);
    else prAnchorsAtIndex.set(firstIndex, [acc]);
  }

  // --- Pass 2: Index executions & active working cursors ---
  const executionsBySource = new Map<string, SerializedAgentMessageExecution[]>();
  for (const exec of context.executions ?? []) {
    const list = executionsBySource.get(exec.sourceMessageId);
    if (list) list.push(exec);
    else executionsBySource.set(exec.sourceMessageId, [exec]);
  }

  const activeCursorBlockIds = new Set<string>();
  const activeCursorAgentIds = new Set<string>();
  for (const record of context.activeWorkingPresence ?? []) {
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
    if (record.blockId) activeCursorBlockIds.add(record.blockId);
    if (record.actor.kind === "agent") activeCursorAgentIds.add(record.actor.id);
  }

  const indexByMessageId = new Map<string, number>();
  for (let i = 0; i < items.length; i += 1) {
    const msgId = items[i]!.messageId;
    if (msgId) indexByMessageId.set(msgId, i);
  }

  // Messages that start a subsequent execution (human OR Agent) own their own task:
  // an earlier task must never swallow a dual-role message that delegates the next task.
  const executionRootIds = new Set<string>();
  for (const [sourceId, execs] of executionsBySource.entries()) {
    if (execs.length === 0) continue;
    const idx = indexByMessageId.get(sourceId);
    if (idx !== undefined && isExecutionRootCandidate(items[idx]!)) {
      executionRootIds.add(sourceId);
    } else {
      // Also allow a prompt retired into `#2418` `documentProvenance`.
      for (const item of items) {
        const prov = (item as TimelineItem & { documentProvenance?: TimelineItem }).documentProvenance;
        if (prov?.messageId === sourceId && isExecutionRootCandidate(prov)) {
          executionRootIds.add(sourceId);
          break;
        }
      }
    }
  }

  // --- Pass 3: Assemble completed tasks anchored at human requests or execution-backed Agent requests ---
  interface TaskFoldGroup {
    id: string;
    anchorIndex: number;
    request: TimelineItem;
    conclusion: TimelineItem;
    items: TimelineItem[];
    processItems: TimelineItem[];
    summary: CompletedTaskFoldSummary;
  }

  const isUnfinishedPrKey = (key: string): boolean => {
    const status = allPrStatusByKey.get(key);
    if (!status) return false;
    if (status === "opened" || status === "ci_failed") return true;
    if (status === "ci_passed") {
      const reviewState = resolvePrReviewState(key, status);
      return reviewState === "pending_review" || reviewState === "changes_requested";
    }
    return false;
  };

  const claimedIndices = new Set<number>();
  const tentativelyClaimed = new Set<number>();
  const taskAnchorAtIndex = new Map<number, TaskFoldGroup>();
  const latestRootIndexByUnfinishedPr = new Map<string, number>();
  const taskCandidates: Array<{
    rootIndex: number;
    sortedIndices: number[];
    touchedUnfinishedPrKeys: string[];
    group: TaskFoldGroup;
  }> = [];

  for (let rootIndex = 0; rootIndex < items.length; rootIndex += 1) {
    if (tentativelyClaimed.has(rootIndex) || prIndexOwner.has(rootIndex)) continue;
    const itemAtRoot = items[rootIndex]!;
    const provenancePrompt = (itemAtRoot as TimelineItem & { documentProvenance?: TimelineItem }).documentProvenance;
    const isProvenanceWrapped = Boolean(
      provenancePrompt &&
      isHumanRequestCandidate(provenancePrompt) &&
      isAgentBlock(itemAtRoot),
    );
    const request = isProvenanceWrapped ? provenancePrompt! : itemAtRoot;
    const rootMsgId = request.messageId;
    if (!rootMsgId) continue;
    const rootExecutions = executionsBySource.get(rootMsgId) ?? [];

    // Execution-backed path accepts human OR Agent roots; fallback path accepts human requests ONLY.
    if (rootExecutions.length > 0) {
      if (!isProvenanceWrapped && !isExecutionRootCandidate(request)) continue;
    } else {
      if (!isProvenanceWrapped && !isHumanRequestCandidate(request)) continue;
    }

    // Collect indices belonging to this request's execution(s).
    const memberIndices = new Set<number>([rootIndex]);
    let conclusionIndex: number | undefined;

    if (rootExecutions.length > 0) {
      // Every execution spawned for this request must be cleanly completed with a final reply.
      const allCompleted = rootExecutions.every((exec) => exec.state === "completed");
      if (!allCompleted) {
        for (const key of collectPrRefsTouchedByItems([request]).filter(isUnfinishedPrKey)) {
          latestRootIndexByUnfinishedPr.set(key, rootIndex);
        }
        continue;
      }

      const finalIndices: number[] = [];
      let dualRoleUpperIdx: number | undefined;
      for (const exec of rootExecutions) {
        const finalId = exec.finalReply?.messageId;
        if (!finalId) continue;
        const idx = indexByMessageId.get(finalId);
        const validPosition = isProvenanceWrapped ? idx !== undefined && idx >= rootIndex : idx !== undefined && idx > rootIndex;
        if (!validPosition || tentativelyClaimed.has(idx!) || prIndexOwner.has(idx!)) continue;
        // Dual-role message (conclusion of this task AND root of the next execution): reserve it for the next task!
        if (finalId !== rootMsgId && executionRootIds.has(finalId)) {
          dualRoleUpperIdx = dualRoleUpperIdx === undefined ? idx! : Math.max(dualRoleUpperIdx, idx!);
          continue;
        }
        memberIndices.add(idx!);
        finalIndices.push(idx!);
      }

      const scanCeiling = finalIndices.length > 0
        ? Math.max(...finalIndices)
        : dualRoleUpperIdx !== undefined
          ? dualRoleUpperIdx - 1
          : undefined;
      if (scanCeiling === undefined || scanCeiling < rootIndex) continue;

      // Absorb intermediate process replies & work blocks from the same execution instances within window.
      for (const exec of rootExecutions) {
        const execStartMs = Math.min(Date.parse(request.sentAt), Date.parse(exec.startedAt));
        const execEndMs = Date.parse(exec.finalReply?.committedAt ?? exec.finishedAt ?? exec.updatedAt);
        const execFinalIdx = exec.finalReply?.messageId ? indexByMessageId.get(exec.finalReply.messageId) : undefined;
        const execIsDualRole = Boolean(
          exec.finalReply?.messageId &&
          exec.finalReply.messageId !== rootMsgId &&
          executionRootIds.has(exec.finalReply.messageId),
        );
        const upperIdx = execFinalIdx !== undefined
          ? (execIsDualRole ? execFinalIdx - 1 : execFinalIdx)
          : scanCeiling;
        for (let idx = rootIndex + 1; idx <= upperIdx; idx += 1) {
          if (tentativelyClaimed.has(idx) || prIndexOwner.has(idx) || memberIndices.has(idx)) continue;
          const candidate = items[idx]!;
          // Never absorb a message that anchors another execution.
          if (candidate.messageId && executionRootIds.has(candidate.messageId)) continue;
          const sameParent = parentIdOf(candidate) === rootMsgId;
          // Fold bare runtime receipts (`[result] Interrupted ...`) addressed to this request alongside Agent blocks.
          if (sameParent && isBareReceiptItem(candidate)) {
            memberIndices.add(idx);
            continue;
          }
          if (!isAgentBlock(candidate)) continue;
          const sameInstance = Boolean(candidate.senderInstanceId && candidate.senderInstanceId === exec.instanceId);
          const candidateMs = Date.parse(candidate.sentAt);
          const inWindow =
            Number.isFinite(candidateMs) &&
            Number.isFinite(execStartMs) &&
            Number.isFinite(execEndMs) &&
            candidateMs >= execStartMs - 1_000 &&
            candidateMs <= execEndMs + 1_000;
          if (sameParent || (sameInstance && inWindow)) {
            memberIndices.add(idx);
          }
        }
      }

      const substantiveFinals = finalIndices.filter((idx) => {
        const item = items[idx]!;
        return !isWorkItem(item) && !isProcessAckBody(item.body);
      });
      if (substantiveFinals.length > 0) {
        conclusionIndex = Math.max(...substantiveFinals);
      } else {
        // Every finalReply was reserved as a subsequent task's root or was only a bare ack:
        // fall back to the last substantive reply before it.
        const priorSubstantive = [...memberIndices]
          .filter((idx) => isProvenanceWrapped || idx !== rootIndex)
          .filter((idx) => {
            const item = items[idx]!;
            return isAgentBlock(item) && !isWorkItem(item) && !isProcessAckBody(item.body);
          })
          .sort((a, b) => a - b);
        if (priorSubstantive.length === 0) continue;
        conclusionIndex = priorSubstantive[priorSubstantive.length - 1]!;
      }
    } else {
      // Fallback when execution records are unavailable: group direct Agent replies and bare receipts under this request.
      const directReplyIndices: number[] = isProvenanceWrapped ? [rootIndex] : [];
      for (let idx = rootIndex + 1; idx < items.length; idx += 1) {
        if (tentativelyClaimed.has(idx) || prIndexOwner.has(idx)) continue;
        const candidate = items[idx]!;
        if (candidate.messageId && executionRootIds.has(candidate.messageId)) continue;
        if (parentIdOf(candidate) !== rootMsgId) continue;
        if (isBareReceiptItem(candidate)) {
          memberIndices.add(idx);
          continue;
        }
        if (!isAgentBlock(candidate)) continue;
        memberIndices.add(idx);
        directReplyIndices.push(idx);
      }
      if (directReplyIndices.length === 0) continue;

      // Also absorb work blocks immediately preceding a direct reply by the same Agent instance.
      for (const replyIdx of directReplyIndices) {
        const reply = items[replyIdx]!;
        for (let back = replyIdx - 1; back > rootIndex; back -= 1) {
          if (tentativelyClaimed.has(back) || prIndexOwner.has(back)) break;
          const prev = items[back]!;
          if (!isWorkItem(prev)) break;
          if (reply.senderInstanceId && prev.senderInstanceId && prev.senderInstanceId !== reply.senderInstanceId) break;
          memberIndices.add(back);
        }
      }

      // Pick the latest substantive (non-ack, non-work) reply as conclusion.
      const substantive = [...memberIndices]
        .filter((idx) => isProvenanceWrapped || idx !== rootIndex)
        .filter((idx) => {
          const item = items[idx]!;
          return !isWorkItem(item) && !isProcessAckBody(item.body);
        })
        .sort((a, b) => a - b);
      if (substantive.length === 0) continue;
      conclusionIndex = substantive[substantive.length - 1]!;
      // When `requireExecutionOrProcess` is set, only fold without execution records if intermediate process items exist.
      const minCountForProcess = isProvenanceWrapped ? 2 : 3;
      if (context.requireExecutionOrProcess && memberIndices.size < minCountForProcess) continue;
    }

    const sortedIndices = [...memberIndices].sort((a, b) => a - b);
    const taskItems = isProvenanceWrapped
      ? [request, ...sortedIndices.map((idx) => items[idx]!)]
      : sortedIndices.map((idx) => items[idx]!);
    const conclusion = items[conclusionIndex]!;

    // Never hide a substantive Agent summary behind a standby receipt (e.g. `AgentA: 漂亮，全线收官！ → 收到，…待命。`).
    if (request.senderKind === "agent" && isStandbyAckBody(conclusion.body)) continue;

    // Track the latest task referencing each unfinished PR so only that latest task is held expanded.
    const touchedUnfinishedPrKeys = collectPrRefsTouchedByItems(taskItems).filter(isUnfinishedPrKey);
    for (const key of touchedUnfinishedPrKeys) {
      latestRootIndexByUnfinishedPr.set(key, rootIndex);
    }

    // Tier 3 safety invariants: any unfinished, pending, active, unread, or tail-window task stays expanded!
    if (sortedIndices.some((idx) => idx >= tailCutoffIndex)) continue;
    if (taskItems.some((item) => isInProgressWork(item))) continue;
    if (taskItems.some((item) => hasOpenCardOrApproval(item, context))) continue;
    if (taskItems.some((item) => isUnreadItem(item, context))) continue;
    if (taskItems.some((item) => {
      const id = itemKey(item);
      return activeCursorBlockIds.has(id) || (item.messageId ? activeCursorBlockIds.has(item.messageId) : false);
    })) continue;
    // If an execution's instance still holds an active working cursor targeting no other block, stay expanded.
    if (rootExecutions.some((exec) => activeCursorAgentIds.has(exec.instanceId) &&
      (context.activeWorkingPresence ?? []).some((record) =>
        record.actor.kind === "agent" &&
        record.actor.id === exec.instanceId &&
        isActiveWorkingPresenceVerb(record.verb) &&
        (!record.blockId || taskItems.some((item) => item.messageId === record.blockId || item.id === record.blockId)),
      ))) {
      continue;
    }

    const processItems = taskItems.filter((item) => item !== request && item !== conclusion);
    const groupId = `fold-task:${rootMsgId}`;
    for (const idx of sortedIndices) tentativelyClaimed.add(idx);
    taskCandidates.push({
      rootIndex,
      sortedIndices,
      touchedUnfinishedPrKeys,
      group: {
        id: groupId,
        anchorIndex: rootIndex,
        request,
        conclusion,
        items: taskItems,
        processItems,
        summary: buildTaskSummary(request, conclusion, taskItems, rootExecutions, context),
      },
    });
  }

  // Only the latest task referencing an unfinished PR stays unfolded; earlier completed tasks fold normally
  // while the PR fact row itself carries the pending-review badge.
  for (const candidate of taskCandidates) {
    const heldOpenByLatestPr = candidate.touchedUnfinishedPrKeys.some(
      (key) => latestRootIndexByUnfinishedPr.get(key) === candidate.rootIndex,
    );
    if (heldOpenByLatestPr) continue;
    for (const idx of candidate.sortedIndices) claimedIndices.add(idx);
    taskAnchorAtIndex.set(candidate.rootIndex, candidate.group);
  }

  // --- Pass 4: Emit final entries preserving anchor positions ---
  const entries: AutoFoldEntry[] = [];
  for (let index = 0; index < items.length; index += 1) {
    // Preserve any non-collapsed entries inside a multi-PR `githubSlip` (e.g. a 1-event PR alongside a collapsed PR).
    const multiSlip = slipEntriesByIndex.get(index);
    if (multiSlip && multiSlip.item.githubSlip) {
      const remainingSlip = multiSlip.item.githubSlip.filter((entry) => {
        if (entry.kind === "pull_request") return !prByKey.has(prFactKey(entry.ref));
        const ev = prLifecycleEventOf(entry.item, knownReposByPrNumber, knownPrByShortSha);
        return !ev || !prByKey.has(prFactKey(ev.ref));
      });
      if (remainingSlip.length > 0) {
        const remainingFolded = remainingSlip.flatMap((entry) =>
          entry.kind === "pull_request" ? entry.items : [entry.item],
        );
        const retainedItem: TimelineItem = {
          ...multiSlip.item,
          githubSlip: remainingSlip,
          folded: remainingFolded,
        };
        entries.push({ kind: "item", id: retainedItem.id, item: retainedItem });
      }
    }

    const prAnchors = prAnchorsAtIndex.get(index);
    if (prAnchors) {
      for (const prAnchor of prAnchors) {
        const id = `fold-pr:${prAnchor.key}`;
        const latestItem = prAnchor.items[prAnchor.items.length - 1]!;
        const pendingReviews = isTerminalPrStatus(prAnchor.status) ? undefined : prAnchor.pendingReviews;
        const hasPendingReviews = Boolean(pendingReviews && pendingReviews.length > 0);
        const reviewState: PrReviewState = hasPendingReviews
          ? "changes_requested"
          : resolvePrReviewState(prAnchor.key, prAnchor.status);
        const pendingReview = reviewState === "pending_review" || reviewState === "changes_requested" || hasPendingReviews;
        const needsAttention = prAnchor.status === "ci_failed" || prAnchor.unread || hasPendingReviews;
        const expanded = Boolean(context.expandedGroupIds?.has(id));
        entries.push({
          kind: "pr_lifecycle",
          id,
          collapsed: !expanded && !needsAttention,
          needsAttention,
          reviewState,
          pendingReview,
          ref: {
            ...prAnchor.ref,
            ...(prAnchor.title ? { title: prAnchor.title } : {}),
          },
          status: prAnchor.status,
          statusLabel: formatPrStatusLabel(prAnchor.status, prAnchor.releaseLabel),
          latestItem,
          items: prAnchor.items,
          ...(prAnchor.releaseLabel ? { releaseLabel: prAnchor.releaseLabel } : {}),
          ...(hasPendingReviews ? { pendingReviews } : {}),
          ...(prAnchor.resolvedReviewCount ? { resolvedReviewCount: prAnchor.resolvedReviewCount } : {}),
        });
      }
      continue;
    }
    if (prIndexOwner.has(index) || multiSlip) {
      // Earlier event for a PR whose single current-status row emits at its latest event.
      continue;
    }

    const taskAnchor = taskAnchorAtIndex.get(index);
    if (taskAnchor) {
      const expanded = Boolean(context.expandedGroupIds?.has(taskAnchor.id));
      entries.push({
        kind: "completed_task",
        id: taskAnchor.id,
        collapsed: !expanded,
        request: taskAnchor.request,
        conclusion: taskAnchor.conclusion,
        items: taskAnchor.items,
        processItems: taskAnchor.processItems,
        summary: taskAnchor.summary,
      });
      continue;
    }
    if (claimedIndices.has(index)) {
      // Work block, process ack, or conclusion already absorbed into its completed task row.
      continue;
    }

    const item = items[index]!;
    entries.push({
      kind: "item",
      id: item.id,
      item,
    });
  }

  return entries;
}

/**
 * Adapts `foldCompletedTimeline` directly onto `TimelineItem[]` so Virtuoso,
 * `scrollToMessage`, and working-cursor viewport partitioning keep operating on
 * one unified `TimelineItem` array.
 */
export function applyAutoFoldToTimelineRows(
  rows: readonly TimelineItem[],
  context: AutoFoldContext = {},
): TimelineItem[] {
  const entries = foldCompletedTimeline(rows, context);
  return entries.map((entry): TimelineItem => {
    if (entry.kind === "item") return entry.item;
    if (entry.kind === "completed_task") {
      return {
        ...entry.request,
        id: entry.id,
        folded: entry.items,
        autoFold: entry,
      };
    }
    return {
      ...entry.latestItem,
      id: entry.id,
      folded: entry.items,
      autoFold: entry,
    };
  });
}

/**
 * Pure "What changed while you were away" index (P0-3, replacing plain unread):
 * separates newly added blocks (`sequence > lastReadSequence`) from older blocks
 * edited after `lastReadAt`, producing a jumpable list and top summary line
 * (`你离开后：新增 N 块，改动 M 块`).
 */
export function summarizeChangesSince(
  items: readonly TimelineItem[],
  options: {
    lastReadSequence?: number;
    lastReadAt?: string | number;
  },
): ChangesSinceSummary {
  const added: ChangeSinceItem[] = [];
  const edited: ChangeSinceItem[] = [];
  const blockChangeKindById = new Map<string, "added" | "edited">();
  const lastReadAtMs = typeof options.lastReadAt === "number"
    ? options.lastReadAt
    : typeof options.lastReadAt === "string"
      ? Date.parse(options.lastReadAt)
      : Number.NaN;

  for (const item of items) {
    if (item.recalledAt || item.isEvent || isWorkItem(item) || isBareReceiptItem(item)) continue;
    const blockId = item.messageId ?? item.id;
    const seq = typeof item.sequence === "number" && Number.isFinite(item.sequence) ? item.sequence : undefined;
    const isAdded = options.lastReadSequence !== undefined && seq !== undefined && seq > options.lastReadSequence;
    if (isAdded) {
      const lead = extractLeadSentence(item.body, CONCLUSION_LEAD_MAX_CHARS) || item.author;
      added.push({ kind: "added", id: item.id, blockId, sequence: seq, author: item.author, lead, at: item.sentAt });
      blockChangeKindById.set(blockId, "added");
      continue;
    }

    if (item.editedAt && Number.isFinite(lastReadAtMs)) {
      const editedMs = Date.parse(item.editedAt);
      if (Number.isFinite(editedMs) && editedMs > lastReadAtMs) {
        const lead = extractLeadSentence(item.body, CONCLUSION_LEAD_MAX_CHARS) || item.author;
        edited.push({
          kind: "edited",
          id: item.id,
          blockId,
          ...(seq !== undefined ? { sequence: seq } : {}),
          author: item.author,
          lead,
          at: item.editedAt,
        });
        blockChangeKindById.set(blockId, "edited");
      }
    }
  }

  const parts: string[] = [];
  if (added.length > 0) parts.push(added.length === 1 ? "1 new block" : `${added.length} new blocks`);
  if (edited.length > 0) parts.push(edited.length === 1 ? "1 edited block" : `${edited.length} edited blocks`);
  const summaryLine = parts.length > 0 ? `While you were away: ${parts.join(", ")}` : undefined;

  return {
    added,
    edited,
    addedCount: added.length,
    editedCount: edited.length,
    totalCount: added.length + edited.length,
    blockChangeKindById,
    jumpList: [...edited, ...added],
    ...(summaryLine ? { summaryLine } : {}),
  };
}

