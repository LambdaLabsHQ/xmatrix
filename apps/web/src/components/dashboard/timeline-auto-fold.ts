import {
  stripMarkdownImages,
  stripMarkdownLinks,
  stripSummonMentions,
  type GitHubPullRequestPendingReview,
} from "@xmatrix/protocol";
import {
  timelineItemActivity,
  timelineItemGitHubFact,
  timelineItemPullRequest,
  timelineItemWorkflowRun,
} from "./conversation-activity-rows";
import { liveWorkOf } from "./live-reply-rows";
import type { TimelineItem } from "./workspace-shell-message-model";

/**
 * Pure PR lifecycle auto-folding and changes-since indexing.
 *
 * Prose messages (human prompts, Agent replies, discussions) are NEVER folded
 * away; only noisy non-contiguous GitHub PR lifecycle events (opened / follow /
 * CI / merged / closed / release) collapse into one current-status row per PR.
 * Human PR reviews and comments carry words and stay visible.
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
      /** Every lifecycle event collapsed into this PR line, oldest first. */
      items: TimelineItem[];
      releaseLabel?: string;
      /** Unresolved review requests & inline threads currently blocking this PR. */
      pendingReviews?: readonly GitHubPullRequestPendingReview[];
      /** Count of already-resolved review items on this PR fact block. */
      resolvedReviewCount?: number;
    };

export interface AutoFoldContext {
  /** Last-read sequence watermark: unread PR lifecycle rows stay expanded (`needsAttention`). */
  lastReadSequence?: number;
  /** Explicit unread message ids (complement to `lastReadSequence`). */
  unreadMessageIds?: ReadonlySet<string>;
  /** Group ids (`fold-pr:...`) manually expanded by the reader. */
  expandedGroupIds?: ReadonlySet<string>;
  /**
   * Controls when bare PR events emit a `pr_lifecycle` row:
   * - `"all"` (default): every bare PR event emits a `pr_lifecycle` row.
   * - `"multi_event"`: only PRs spanning 2+ separate rows collapse into `pr_lifecycle`,
   *   preserving single-row native `PullRequestSlip` rows untouched.
   */
  prCollapseMode?: "all" | "multi_event";
}

type PrRef = { repository: string; number: number; url: string };

const CONCLUSION_LEAD_MAX_CHARS = 72;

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
  /** Top banner line, or undefined when nothing changed. */
  summaryLine?: string;
}

function isWorkItem(item: TimelineItem): boolean {
  return (timelineItemActivity(item)?.kind === "work" && !item.recalledAt) || Boolean(liveWorkOf(item.metadata));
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

/** Whether a block is a bare runtime receipt (e.g. `[result] Interrupted @agent:1`). */
export function isBareReceiptItem(item: TimelineItem): boolean {
  if (item.recalledAt) return false;
  const lines = item.body
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return false;
  return lines.every((line) => BARE_RESULT_RECEIPT_LINE.test(line));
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

/**
 * Pure transformation from chronological/document-ordered timeline blocks to
 * entries where non-contiguous PR lifecycle events collapse into one row per PR,
 * while all human and Agent prose messages remain directly visible.
 */
export function foldCompletedTimeline(
  items: readonly TimelineItem[],
  context: AutoFoldContext = {},
): AutoFoldEntry[] {
  if (items.length === 0) return [];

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

  // --- Pass 2: Emit final entries preserving anchor positions ---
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
    return {
      ...entry.latestItem,
      id: entry.id,
      folded: entry.items,
      autoFold: entry,
    };
  });
}

/**
 * Pure "What changed while you were away" index:
 * separates newly added blocks (`sequence > lastReadSequence`) from older blocks
 * edited after `lastReadAt`, producing a jumpable list and per-block badges.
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
