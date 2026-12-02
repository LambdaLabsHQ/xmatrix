import {
  formatGitHubPullRequestStatusBody,
  formatGitHubWorkflowRunFact,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY,
  GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY,
  githubCommitRunBlockMessageId,
  githubPullRequestBlockMessageId,
  githubPullRequestFactOf,
  githubStandaloneRunBlockMessageId,
  githubWorkflowRunFactOf,
  normalizeGitHubWorkflowRunName,
  type GitHubPullRequestFactCheck,
  type GitHubPullRequestPendingReview,
  type GitHubPullRequestReviewState,
  type GitHubPullRequestStatusFact,
  type GitHubWorkflowRunEntryStatus,
  type GitHubWorkflowRunGroupEntry,
  type GitHubWorkflowRunGroupFact,
  type GitHubWorkflowRunGroupState,
} from "@xmatrix/protocol";

const HEX_SHA = /\b([0-9a-f]{7,40})\b/iu;
const RELEASE_TAG_REF = /(?:^|[-/])v?\d+\.\d+\.\d+/iu;
const COMMIT_BOUND_EVENTS = new Set(["push", "release", "deployment", "merge_group"]);

export interface GitHubFactBlockMergeOutcome<TFact> {
  fact: TFact;
  body: string;
  unchanged: boolean;
  terminal: boolean;
  shouldAlertFailure: boolean;
  failureAlertBody?: string;
}

interface PullRequestRefBase {
  repository: string;
  number: number;
  url: string;
  title?: string;
}

export type PullRequestPendingReviewEvent =
  | {
      kind: "review_changes_requested";
      actor: string;
      summary: string;
      reviewId?: number;
      reviewUrl?: string;
      createdAt?: string;
    }
  | { kind: "review_approved"; actor: string; reviewId?: number }
  | { kind: "review_dismissed"; actor: string; reviewId?: number }
  | {
      kind: "review_comment_opened";
      actor: string;
      commentId: number;
      summary: string;
      reviewId?: number;
      threadId?: string;
      path?: string;
      line?: number;
      commentUrl?: string;
      createdAt?: string;
    }
  | { kind: "review_comment_edited"; commentId: number; summary: string }
  | { kind: "review_comment_deleted"; commentId: number }
  | { kind: "review_thread_resolved"; threadId?: string; rootCommentId?: number }
  | {
      kind: "review_thread_unresolved";
      actor: string;
      summary: string;
      threadId?: string;
      rootCommentId?: number;
      reviewId?: number;
      path?: string;
      line?: number;
      commentUrl?: string;
      createdAt?: string;
    };

export type PullRequestStatusUpdate =
  | (PullRequestRefBase & { kind: "subscribed" })
  | (PullRequestRefBase & { kind: "ci_running"; sha: string })
  | (PullRequestRefBase & {
      kind: "ci_settled";
      sha: string;
      verdict: "passed" | "failed";
      failed?: GitHubPullRequestFactCheck[];
      more?: number;
      settledAt?: string;
    })
  | (PullRequestRefBase & { kind: "review"; reviewState: GitHubPullRequestReviewState })
  | (PullRequestRefBase & PullRequestPendingReviewEvent)
  | (PullRequestRefBase & {
      kind: "closed";
      merged: boolean;
      actor?: string;
      mergeCommitSha?: string;
    })
  | (PullRequestRefBase & { kind: "released"; releaseLabel: string });

function isSettledPrState(state: GitHubPullRequestStatusFact["state"]): boolean {
  return state === "merged" || state === "closed" || state === "released";
}

function existingPullRequestStatus(metadata: Record<string, unknown> | undefined): GitHubPullRequestStatusFact | undefined {
  const fact = githubPullRequestFactOf(metadata);
  return fact?.event === "status" ? fact : undefined;
}

const MAX_PENDING_REVIEWS = 20;

function sameActor(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function upsertPendingReview(
  existing: readonly GitHubPullRequestPendingReview[],
  entry: GitHubPullRequestPendingReview,
): GitHubPullRequestPendingReview[] {
  const idx = existing.findIndex(
    (item) =>
      item.id === entry.id ||
      (entry.commentId !== undefined && item.commentId === entry.commentId) ||
      (entry.threadId !== undefined && item.threadId === entry.threadId) ||
      (entry.kind === "changes_requested" && item.kind === "changes_requested" && sameActor(item.actor, entry.actor)),
  );
  if (idx >= 0) {
    return existing.map((item, i) => (i === idx ? { ...item, ...entry } : item));
  }
  const combined = [...existing, entry];
  return combined.length > MAX_PENDING_REVIEWS ? combined.slice(combined.length - MAX_PENDING_REVIEWS) : combined;
}

function buildReviewCommentPendingEntry(
  id: string,
  input: {
    actor: string;
    summary: string;
    commentId?: number;
    reviewId?: number;
    threadId?: string;
    path?: string;
    line?: number;
    commentUrl?: string;
    createdAt?: string;
  },
): GitHubPullRequestPendingReview {
  return {
    id,
    kind: "review_comment",
    actor: input.actor.trim(),
    summary: input.summary.trim() || "行内审查意见",
    ...(input.commentId !== undefined ? { commentId: input.commentId } : {}),
    ...(input.reviewId !== undefined ? { reviewId: input.reviewId } : {}),
    ...(input.threadId ? { threadId: input.threadId } : {}),
    ...(input.path ? { path: input.path } : {}),
    ...(input.line !== undefined ? { line: input.line } : {}),
    ...(input.commentUrl ? { url: input.commentUrl } : {}),
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  };
}

function applyPendingReviewsState(
  base: GitHubPullRequestStatusFact,
  pendingReviews: GitHubPullRequestPendingReview[],
  resolvedReviewCount: number,
  explicitReviewState?: GitHubPullRequestReviewState,
): GitHubPullRequestStatusFact {
  const settled = isSettledPrState(base.state);
  const effectivePending = settled ? [] : pendingReviews;
  const nextReviewState: GitHubPullRequestReviewState | undefined = settled
    ? base.reviewState
    : effectivePending.length > 0
      ? "changes_requested"
      : explicitReviewState !== undefined
        ? explicitReviewState
        : base.reviewState === "changes_requested"
          ? "pending_review"
          : base.reviewState;
  const { pendingReviews: _dropPending, resolvedReviewCount: _dropResolved, reviewState: _dropReview, ...rest } = base;
  return {
    ...rest,
    ...(nextReviewState ? { reviewState: nextReviewState } : {}),
    ...(effectivePending.length > 0 ? { pendingReviews: effectivePending } : {}),
    ...(resolvedReviewCount > 0 ? { resolvedReviewCount } : {}),
  };
}

function formatCiFailureAlert(repository: string, number: number, url: string, sha: string,
  failed: readonly GitHubPullRequestFactCheck[], more: number): string {
  const link = `[${repository}#${number}](${url})`;
  const shown = failed.slice(0, 10).map((check) => check.url ? `[${check.name}](${check.url})` : check.name);
  const extra = more > 0 ? `, and ${more} more` : "";
  const detail = shown.length > 0 ? `: ${shown.join(", ")}${extra}` : "";
  return `CI failed on ${link} at ${sha.slice(0, 7)}${detail}.`;
}

/**
 * Pure state-machine transition for a Channel's single in-place PR fact block.
 * - Non-terminal events (`subscribed`, `ci_running`, `review`) update in place without waking.
 * - Terminal events (`ci_settled`, `closed`, `released`) mark `terminal: true` so explicit subscribers wake.
 * - CI failure alerts deduplicate by commit SHA: same SHA alerts once; pushing a new commit that fails alerts again.
 */
export function mergeGitHubPullRequestStatusFact(
  existingMetadata: Record<string, unknown> | undefined,
  update: PullRequestStatusUpdate,
): GitHubFactBlockMergeOutcome<GitHubPullRequestStatusFact> {
  const prior = existingPullRequestStatus(existingMetadata);
  const title = update.title?.trim() || prior?.title;
  const base: GitHubPullRequestStatusFact = {
    repository: update.repository,
    number: update.number,
    url: update.url,
    event: "status",
    state: prior?.state ?? "open",
    ...(title ? { title } : {}),
    ...(prior?.reviewState ? { reviewState: prior.reviewState } : {}),
    ...(prior?.latestCi ? { latestCi: prior.latestCi } : {}),
    ...(prior?.mergeCommitSha ? { mergeCommitSha: prior.mergeCommitSha } : {}),
    ...(prior?.releaseLabel ? { releaseLabel: prior.releaseLabel } : {}),
    ...(prior?.lastAlertedCiSha ? { lastAlertedCiSha: prior.lastAlertedCiSha } : {}),
    ...(prior?.lastCiState ? { lastCiState: prior.lastCiState } : {}),
    ...(prior?.actor ? { actor: prior.actor } : {}),
    ...(prior?.pendingReviews && prior.pendingReviews.length > 0 ? { pendingReviews: prior.pendingReviews } : {}),
    ...(prior?.resolvedReviewCount ? { resolvedReviewCount: prior.resolvedReviewCount } : {}),
  };
  const priorPending = base.pendingReviews ?? [];
  const priorResolved = base.resolvedReviewCount ?? 0;

  let next: GitHubPullRequestStatusFact = base;
  let terminal = false;
  let shouldAlertFailure = false;
  let failureAlertBody: string | undefined;

  switch (update.kind) {
    case "subscribed":
      break;
    case "ci_running": {
      const sha = update.sha.trim().slice(0, 7);
      next = {
        ...base,
        ...(isSettledPrState(base.state) ? {} : { state: "ci_running" }),
        latestCi: { sha, state: "running" },
      };
      break;
    }
    case "ci_settled": {
      const sha = update.sha.trim().slice(0, 7);
      const failed = (update.failed ?? []).slice(0, 10);
      const more = update.more && update.more > 0 ? update.more : 0;
      const isFailure = update.verdict === "failed";
      shouldAlertFailure = isFailure && base.lastAlertedCiSha !== sha;
      if (shouldAlertFailure) {
        failureAlertBody = formatCiFailureAlert(update.repository, update.number, update.url, sha, failed, more);
      }
      terminal = !isFailure || shouldAlertFailure;
      next = {
        ...base,
        ...(isSettledPrState(base.state) ? {} : { state: isFailure ? "ci_failed" : "ci_passed" }),
        latestCi: {
          sha,
          state: update.verdict,
          ...(failed.length > 0 ? { failed } : {}),
          ...(more > 0 ? { more } : {}),
          ...(update.settledAt ? { settledAt: update.settledAt } : {}),
        },
        lastCiState: update.verdict,
        ...(shouldAlertFailure ? { lastAlertedCiSha: sha } : {}),
      };
      break;
    }
    case "review":
      next = applyPendingReviewsState(base, priorPending, priorResolved, update.reviewState);
      break;
    case "review_changes_requested": {
      const entry: GitHubPullRequestPendingReview = {
        id: `review:${update.actor.trim().toLowerCase()}`,
        kind: "changes_requested",
        actor: update.actor.trim(),
        summary: update.summary.trim() || "请求修改",
        ...(update.reviewId !== undefined ? { reviewId: update.reviewId } : {}),
        ...(update.reviewUrl ? { url: update.reviewUrl } : {}),
        ...(update.createdAt ? { createdAt: update.createdAt } : {}),
      };
      const updated = upsertPendingReview(priorPending, entry);
      next = applyPendingReviewsState(base, updated, priorResolved, "changes_requested");
      terminal = !isSettledPrState(base.state);
      break;
    }
    case "review_approved": {
      // Approving settles both this reviewer's own changes_requested item AND any
      // inline review_comments they opened, preventing deadlock when GitHub App
      // `pull_request_review_thread` webhooks are not yet enabled.
      const remaining = priorPending.filter((item) => !sameActor(item.actor, update.actor));
      const cleared = priorPending.length - remaining.length;
      next = applyPendingReviewsState(base, remaining, priorResolved + cleared, "approved");
      terminal = !isSettledPrState(base.state) && remaining.length === 0;
      break;
    }
    case "review_dismissed": {
      const remaining = priorPending.filter((item) => {
        if (update.reviewId !== undefined && item.reviewId === update.reviewId) return false;
        if (item.kind === "changes_requested" && sameActor(item.actor, update.actor)) return false;
        return true;
      });
      const cleared = priorPending.length - remaining.length;
      next = applyPendingReviewsState(base, remaining, priorResolved + cleared);
      break;
    }
    case "review_comment_opened": {
      const id = update.threadId ? `thread:${update.threadId}` : `comment:${update.commentId}`;
      const entry = buildReviewCommentPendingEntry(id, update);
      const updated = upsertPendingReview(priorPending, entry);
      next = applyPendingReviewsState(base, updated, priorResolved);
      terminal = !isSettledPrState(base.state);
      break;
    }
    case "review_comment_edited": {
      const updated = priorPending.map((item) =>
        item.commentId === update.commentId
          ? { ...item, summary: update.summary.trim() || item.summary }
          : item,
      );
      next = applyPendingReviewsState(base, updated, priorResolved);
      break;
    }
    case "review_comment_deleted": {
      const remaining = priorPending.filter((item) => item.commentId !== update.commentId);
      const cleared = priorPending.length - remaining.length;
      next = applyPendingReviewsState(base, remaining, priorResolved + cleared);
      break;
    }
    case "review_thread_resolved": {
      const remaining = priorPending.filter((item) => {
        if (update.threadId && item.threadId === update.threadId) return false;
        if (update.rootCommentId !== undefined && item.commentId === update.rootCommentId) return false;
        if (update.threadId && item.id === `thread:${update.threadId}`) return false;
        if (update.rootCommentId !== undefined && item.id === `comment:${update.rootCommentId}`) return false;
        return true;
      });
      const cleared = priorPending.length - remaining.length;
      next = applyPendingReviewsState(base, remaining, priorResolved + cleared);
      break;
    }
    case "review_thread_unresolved": {
      const id = update.threadId
        ? `thread:${update.threadId}`
        : update.rootCommentId !== undefined
          ? `comment:${update.rootCommentId}`
          : `review:${update.actor.trim().toLowerCase()}`;
      const entry = buildReviewCommentPendingEntry(id, {
        ...update,
        ...(update.rootCommentId !== undefined ? { commentId: update.rootCommentId } : {}),
      });
      const updated = upsertPendingReview(priorPending, entry);
      next = applyPendingReviewsState(base, updated, priorResolved);
      terminal = !isSettledPrState(base.state);
      break;
    }
    case "closed": {
      terminal = true;
      const { pendingReviews: _clearedPending, ...baseWithoutPending } = base;
      next = {
        ...baseWithoutPending,
        state: base.state === "released" ? "released" : (update.merged ? "merged" : "closed"),
        ...(update.actor ? { actor: update.actor } : {}),
        ...(update.mergeCommitSha ? { mergeCommitSha: update.mergeCommitSha.trim().toLowerCase() } : {}),
      };
      break;
    }
    case "released": {
      const combined = base.releaseLabel && !base.releaseLabel.includes(update.releaseLabel)
        ? `${base.releaseLabel}, ${update.releaseLabel}`
        : update.releaseLabel;
      terminal = true;
      const { pendingReviews: _clearedPending, ...baseWithoutPending } = base;
      next = {
        ...baseWithoutPending,
        state: "released",
        releaseLabel: combined,
      };
      break;
    }
  }

  const unchanged = prior !== undefined && JSON.stringify(prior) === JSON.stringify(next);
  return {
    fact: next,
    body: formatGitHubPullRequestStatusBody(next),
    unchanged,
    terminal,
    shouldAlertFailure,
    ...(failureAlertBody ? { failureAlertBody } : {}),
  };
}

export function pullRequestStatusBlockMetadata(fact: GitHubPullRequestStatusFact): Record<string, unknown> {
  return { [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: fact };
}

export function pullRequestStatusBlockKey(repository: string, number: number, channelId: string): string {
  return githubPullRequestBlockMessageId(repository, number, channelId);
}

/**
 * Determine whether a workflow run belongs to a commit's shared block (by commit
 * SHA, with zero workflow-name allowlist) or is a standalone commit-independent
 * run (such as `New branch`, scheduled chores, or PR-scoped CI).
 */
export function commitGroupShaForWorkflowRun(input: {
  headSha?: string;
  headBranch?: string;
  defaultBranch?: string;
  displayTitle?: string;
  event?: string;
  pullRequestNumbers?: readonly number[];
}): string | undefined {
  if (input.pullRequestNumbers && input.pullRequestNumbers.length > 0) return undefined;
  const rawHeadSha = (input.headSha ?? "").trim().toLowerCase();
  const validHeadSha = /^[0-9a-f]{7,40}$/u.test(rawHeadSha) ? rawHeadSha.slice(0, 7) : undefined;
  if (!validHeadSha) return undefined;
  const event = (input.event ?? "").trim().toLowerCase();
  if (COMMIT_BOUND_EVENTS.has(event)) return validHeadSha;
  if (event === "workflow_dispatch") {
    const title = (input.displayTitle ?? "").trim();
    const titleSha = HEX_SHA.exec(title)?.[1]?.toLowerCase().slice(0, 7);
    if (titleSha) return titleSha;
    const branch = (input.headBranch ?? "").trim();
    const defaultBranch = (input.defaultBranch ?? "main").trim();
    if (branch && branch !== defaultBranch && RELEASE_TAG_REF.test(branch)) {
      return validHeadSha;
    }
  }
  return undefined;
}

const GITHUB_BLOCK_FEATURE_PREFIX = "block:";

export function githubSubscriptionBlockToken(messageId: string | undefined): string | undefined {
  const trimmed = typeof messageId === "string" ? messageId.trim() : "";
  if (!trimmed || trimmed.length > 200) return undefined;
  return `${GITHUB_BLOCK_FEATURE_PREFIX}${trimmed}`;
}

export function githubSubscriptionBlockMessageId(stored: unknown): string | undefined {
  if (!Array.isArray(stored)) return undefined;
  for (const value of stored) {
    if (typeof value === "string" && value.startsWith(GITHUB_BLOCK_FEATURE_PREFIX)) {
      const id = value.slice(GITHUB_BLOCK_FEATURE_PREFIX.length).trim();
      if (id && id.length <= 200) return id;
    }
  }
  return undefined;
}

export function workflowRunBlockMessageId(input: {
  repository: string;
  runId: number;
  channelId: string;
  commitSha?: string;
  overrideBlockMessageId?: string;
}): string {
  if (input.overrideBlockMessageId) return input.overrideBlockMessageId;
  return input.commitSha
    ? githubCommitRunBlockMessageId(input.repository, input.commitSha, input.channelId)
    : githubStandaloneRunBlockMessageId(input.runId, input.channelId);
}

export function workflowRunConclusionStatus(conclusion: string): "passed" | "failed" | "cancelled" {
  const normalized = conclusion.trim().toLowerCase();
  if (normalized === "success" || normalized === "skipped" || normalized === "neutral") return "passed";
  if (normalized === "cancelled") return "cancelled";
  return "failed";
}

function existingWorkflowRunGroup(metadata: Record<string, unknown> | undefined): GitHubWorkflowRunGroupFact | undefined {
  const fact = githubWorkflowRunFactOf(metadata);
  return fact?.kind === "group" ? fact : undefined;
}

function upsertRunEntry(
  runs: readonly GitHubWorkflowRunGroupEntry[],
  entry: GitHubWorkflowRunGroupEntry,
): GitHubWorkflowRunGroupEntry[] {
  const index = runs.findIndex((candidate) => candidate.runId === entry.runId);
  if (index < 0) return [...runs, entry];
  return runs.map((candidate, idx) => (idx === index ? { ...candidate, ...entry } : candidate));
}

function computeGroupState(runs: readonly GitHubWorkflowRunGroupEntry[]): GitHubWorkflowRunGroupState {
  const active = runs.filter((entry) => entry.status !== "handed_off");
  if (active.length === 0) return "cancelled";
  if (active.some((entry) => entry.status === "running")) return "running";
  const latest = active[active.length - 1]!;
  if (latest.status === "failed") return "failed";
  if (active.some((entry) => entry.status === "failed")) return "failed";
  if (active.some((entry) => entry.status === "passed")) return "passed";
  return "cancelled";
}

export interface WorkflowRunGroupUpdate {
  repository: string;
  commitSha?: string;
  run: {
    runId: number;
    attempt?: number;
    name: string;
    number?: number;
    url: string;
    status: GitHubWorkflowRunEntryStatus;
    verdict?: string;
  };
  successor?: {
    runId: number;
    name: string;
    number?: number;
    url: string;
    status: GitHubWorkflowRunEntryStatus;
    verdict?: string;
  };
}

/**
 * Pure state-machine transition for a Channel's single in-place commit/workflow
 * run block. Cancelled runs and their replacements fold into the same block;
 * failed runs emit one deduped failure alert reply block per `(runId, attempt)`.
 */
export function mergeGitHubWorkflowRunGroupFact(
  existingMetadata: Record<string, unknown> | undefined,
  update: WorkflowRunGroupUpdate,
): GitHubFactBlockMergeOutcome<GitHubWorkflowRunGroupFact> {
  const prior = existingWorkflowRunGroup(existingMetadata);
  const commitSha = update.commitSha ?? prior?.commitSha;
  let runs = prior?.runs ? [...prior.runs] : [];
  const mainEntry: GitHubWorkflowRunGroupEntry = {
    runId: update.run.runId,
    ...(update.run.attempt && update.run.attempt > 1 ? { attempt: update.run.attempt } : {}),
    name: normalizeGitHubWorkflowRunName(update.run.name),
    ...(update.run.number && update.run.number > 0 ? { number: update.run.number } : {}),
    url: update.run.url,
    status: update.successor ? "handed_off" : update.run.status,
    ...(update.run.verdict && !update.successor ? { verdict: update.run.verdict } : {}),
    ...(update.successor ? { replacedByRunId: update.successor.runId } : {}),
  };
  runs = upsertRunEntry(runs, mainEntry);

  let effectiveEntry = mainEntry;
  if (update.successor) {
    const successorEntry: GitHubWorkflowRunGroupEntry = {
      runId: update.successor.runId,
      name: normalizeGitHubWorkflowRunName(update.successor.name),
      ...(update.successor.number && update.successor.number > 0 ? { number: update.successor.number } : {}),
      url: update.successor.url,
      status: update.successor.status,
      ...(update.successor.verdict ? { verdict: update.successor.verdict } : {}),
    };
    runs = upsertRunEntry(runs, successorEntry);
    effectiveEntry = successorEntry;
  }

  const state = computeGroupState(runs);
  const failureKey = `${effectiveEntry.runId}:${effectiveEntry.attempt ?? 1}`;
  const shouldAlertFailure = effectiveEntry.status === "failed" && prior?.lastAlertedFailureKey !== failureKey;
  const terminal = effectiveEntry.status === "passed" || effectiveEntry.status === "cancelled" || shouldAlertFailure;
  const label = `[${effectiveEntry.name}${effectiveEntry.number ? ` #${effectiveEntry.number}` : ""}](${effectiveEntry.url})`;
  const failureAlertBody = shouldAlertFailure
    ? `Workflow run ${label} in ${update.repository} ${effectiveEntry.verdict || "failed"}.`
    : undefined;

  const next: GitHubWorkflowRunGroupFact = {
    kind: "group",
    repository: update.repository,
    ...(commitSha ? { commitSha: commitSha.toLowerCase().slice(0, 7) } : {}),
    state,
    runs,
    ...(shouldAlertFailure
      ? { lastAlertedFailureKey: failureKey }
      : prior?.lastAlertedFailureKey
        ? { lastAlertedFailureKey: prior.lastAlertedFailureKey }
        : {}),
  };
  const unchanged = prior !== undefined && JSON.stringify(prior) === JSON.stringify(next);
  return {
    fact: next,
    body: formatGitHubWorkflowRunFact(next),
    unchanged,
    terminal,
    shouldAlertFailure,
    ...(failureAlertBody ? { failureAlertBody } : {}),
  };
}

export function workflowRunGroupBlockMetadata(fact: GitHubWorkflowRunGroupFact): Record<string, unknown> {
  return { [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: fact };
}
