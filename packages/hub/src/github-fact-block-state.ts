import {
  commitGroupShaForWorkflowRun as mbtCommitGroupShaForWorkflowRun,
  finalizePrStatusTransition,
  finalizeWorkflowRunGroupTransition,
  githubSubscriptionBlockMessageId as mbtGithubSubscriptionBlockMessageId,
  githubSubscriptionBlockToken as mbtGithubSubscriptionBlockToken,
  preparePrStatusTransition,
  prepareWorkflowRunGroupTransition,
  workflowRunConclusionStatus as mbtWorkflowRunConclusionStatus,
} from "#mbt/domain_policies";
import {
  ghPrCiIsTerminal,
  ghPrCiShouldAlert,
  ghPrEffectivePendingCount,
  ghPrEffectiveReviewState,
  ghPrIsSettled,
  ghPrNextStateCiRunning,
  ghPrNextStateCiSettled,
  ghPrNextStateClosed,
  ghWorkflowGroupState,
  ghWorkflowIsTerminal,
  ghWorkflowShouldAlert,
} from "@xmatrix/core-mbt";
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
  type GitHubPullRequestReviewState,
  type GitHubPullRequestStatusFact,
  type GitHubWorkflowRunEntryStatus,
  type GitHubWorkflowRunGroupEntry,
  type GitHubWorkflowRunGroupFact,
} from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "./mbt-json";

export interface GitHubFactBlockMergeOutcome<TFact> {
  fact: TFact;
  body: string;
  unchanged: boolean;
  terminal: boolean;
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
  | (PullRequestRefBase & { kind: "ci_running"; sha: string; startedAt?: string })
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

function existingPullRequestStatus(metadata: Record<string, unknown> | undefined): GitHubPullRequestStatusFact | undefined {
  const fact = githubPullRequestFactOf(metadata);
  return fact?.event === "status" ? fact : undefined;
}

/**
 * Pure state-machine transition for a Channel's single in-place PR fact block.
 * - Non-terminal events (`subscribed`, `ci_running`, `review`) update in place without waking.
 * - Terminal events (`ci_settled`, `closed`, `released`) mark `terminal: true` so explicit subscribers wake in place.
 * - CI failure wakes deduplicate by commit SHA: same SHA wakes once; pushing a new commit that fails wakes again.
 */
export function mergeGitHubPullRequestStatusFact(
  existingMetadata: Record<string, unknown> | undefined,
  update: PullRequestStatusUpdate,
): GitHubFactBlockMergeOutcome<GitHubPullRequestStatusFact> {
  const prior = existingPullRequestStatus(existingMetadata);
  const priorEncoded = prior !== undefined ? shieldJson(prior) : undefined;
  const updateEncoded = shieldJson(update);
  const shielded = Boolean(priorEncoded?.shielded || updateEncoded.shielded);
  const prep = preparePrStatusTransition(priorEncoded?.json, updateEncoded.json);

  const priorState = prep.priorState as GitHubPullRequestStatusFact["state"];
  let nextState = "";
  let shouldAlertFailure = false;
  let terminal = false;
  let effectivePendingCount = prep.pendingCount;
  let nextReviewState: GitHubPullRequestReviewState | undefined;

  switch (prep.kind) {
    case "ci_running":
      nextState = ghPrNextStateCiRunning(priorState);
      break;
    case "ci_settled":
      shouldAlertFailure = ghPrCiShouldAlert(prep.isFailure, prep.sameSha);
      terminal = ghPrCiIsTerminal(prep.isFailure, prep.sameSha);
      nextState = ghPrNextStateCiSettled(priorState, prep.isFailure);
      break;
    case "review_changes_requested":
    case "review_comment_opened":
    case "review_thread_unresolved":
      terminal = !ghPrIsSettled(priorState);
      break;
    case "review_approved":
      terminal = !ghPrIsSettled(priorState) && prep.pendingCount === 0;
      break;
    case "closed":
      terminal = true;
      nextState = ghPrNextStateClosed(priorState, prep.merged);
      break;
    case "released":
      terminal = true;
      break;
  }

  if (prep.hasPendingReviewsUpdate) {
    effectivePendingCount = ghPrEffectivePendingCount(priorState, prep.pendingCount);
    nextReviewState = ghPrEffectiveReviewState(
      priorState,
      prep.priorReviewState as GitHubPullRequestReviewState | undefined,
      effectivePendingCount,
      prep.explicitReviewState as GitHubPullRequestReviewState | undefined,
    );
  }

  const finalJson = finalizePrStatusTransition(
    prep.draftFactJson,
    nextState,
    prep.hasPendingReviewsUpdate,
    effectivePendingCount,
    nextReviewState,
    shouldAlertFailure,
    prep.sha,
  );
  const next = unshieldValue(JSON.parse(finalJson) as GitHubPullRequestStatusFact, shielded);
  const unchanged = prior !== undefined && JSON.stringify(prior) === JSON.stringify(next);
  return {
    fact: next,
    body: formatGitHubPullRequestStatusBody(next),
    unchanged,
    terminal,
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
  return mbtCommitGroupShaForWorkflowRun(
    input.headSha,
    input.headBranch,
    input.defaultBranch,
    input.displayTitle,
    input.event,
    Boolean(input.pullRequestNumbers && input.pullRequestNumbers.length > 0),
  );
}

export function githubSubscriptionBlockToken(messageId: string | undefined): string | undefined {
  return mbtGithubSubscriptionBlockToken(typeof messageId === "string" ? messageId : undefined);
}

export function githubSubscriptionBlockMessageId(stored: unknown): string | undefined {
  if (!Array.isArray(stored)) return undefined;
  const strings: string[] = [];
  for (const v of stored) {
    if (typeof v === "string") strings.push(v);
  }
  return mbtGithubSubscriptionBlockMessageId(strings);
}

export function workflowRunBlockMessageId(input: {
  repository: string;
  runId: number;
  channelId: string;
  commitSha?: string;
  overrideBlockMessageId?: string;
}): string {
  if (!input.commitSha && input.overrideBlockMessageId) return input.overrideBlockMessageId;
  return input.commitSha
    ? githubCommitRunBlockMessageId(input.repository, input.commitSha, input.channelId)
    : githubStandaloneRunBlockMessageId(input.runId, input.channelId);
}

export function workflowRunConclusionStatus(conclusion: string): "passed" | "failed" | "cancelled" {
  return mbtWorkflowRunConclusionStatus(conclusion) as "passed" | "failed" | "cancelled";
}

function existingWorkflowRunGroup(metadata: Record<string, unknown> | undefined): GitHubWorkflowRunGroupFact | undefined {
  const fact = githubWorkflowRunFactOf(metadata);
  return fact?.kind === "group" ? fact : undefined;
}

export interface WorkflowRunGroupUpdate {
  repository: string;
  commitSha?: string;
  run: GitHubWorkflowRunGroupEntry;
  /** Only a replacement owned by this same block is included inline. */
  successor?: GitHubWorkflowRunGroupEntry;
}

/** A handoff link alone is nonterminal. Only the successor's owner reports its verdict. */
export function mergeGitHubWorkflowRunGroupFact(
  existingMetadata: Record<string, unknown> | undefined,
  update: WorkflowRunGroupUpdate,
): GitHubFactBlockMergeOutcome<GitHubWorkflowRunGroupFact> {
  const prior = existingWorkflowRunGroup(existingMetadata);
  const normalizedUpdate: WorkflowRunGroupUpdate = {
    ...update,
    run: { ...update.run, name: normalizeGitHubWorkflowRunName(update.run.name) },
    ...(update.successor
      ? { successor: { ...update.successor, name: normalizeGitHubWorkflowRunName(update.successor.name) } }
      : {}),
  };
  const priorEncoded = prior !== undefined ? shieldJson(prior) : undefined;
  const updateEncoded = shieldJson(normalizedUpdate);
  const shielded = Boolean(priorEncoded?.shielded || updateEncoded.shielded);
  const prep = prepareWorkflowRunGroupTransition(priorEncoded?.json, updateEncoded.json);

  const state = ghWorkflowGroupState(
    prep.activeCount,
    prep.runningCount,
    prep.failedCount,
    prep.passedCount,
  );
  const shouldAlertFailure = prep.accepted
    && ghWorkflowShouldAlert(prep.effectiveStatus === "failed", prep.sameKey);
  const terminal = prep.accepted
    && ghWorkflowIsTerminal(prep.effectiveStatus as GitHubWorkflowRunEntryStatus, prep.sameKey);

  const finalJson = finalizeWorkflowRunGroupTransition(
    prep.draftFactJson,
    state,
    shouldAlertFailure,
    prep.failureKey,
  );
  const next = unshieldValue(JSON.parse(finalJson) as GitHubWorkflowRunGroupFact, shielded);
  const unchanged = prior !== undefined && JSON.stringify(prior) === JSON.stringify(next);
  return {
    fact: next,
    body: formatGitHubWorkflowRunFact(next),
    unchanged,
    terminal,
  };
}

export function workflowRunGroupBlockMetadata(fact: GitHubWorkflowRunGroupFact): Record<string, unknown> {
  return { [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: fact };
}
