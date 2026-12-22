import {
  formatGitHubPullRequestStatusBody as mbtFormatGitHubPullRequestStatusBody,
  githubPullRequestBlockMessageId as mbtGitHubPullRequestBlockMessageId,
  githubPullRequestFactOfJson as mbtGitHubPullRequestFactOfJson,
  githubPullRequestStatusLabel as mbtGitHubPullRequestStatusLabel,
} from "#mbt/connector_manifests";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "./plain-record.js";

/**
 * A fact GitHub reported about a subscribed pull request: its live status
 * block (edited in place as CI, reviews, merges and releases advance), or a
 * legacy per-event fact stored before in-place PR blocks existed
 * (docs/design/conversation-activity.md §3.6, §4.1). A person's review or
 * comment keeps its words whole in its own message. Only the Hub writes
 * `xmatrix*` metadata.
 */

export const GITHUB_PULL_REQUEST_FACT_METADATA_KEY = "xmatrixGitHubPullRequest";

export interface GitHubPullRequestFactCheck {
  name: string;
  url?: string;
}

export type GitHubPullRequestBlockState =
  | "open"
  | "ci_running"
  | "ci_failed"
  | "ci_passed"
  | "merged"
  | "closed"
  | "released";

export type GitHubPullRequestReviewState = "pending_review" | "approved" | "changes_requested";

export type GitHubPullRequestPendingReviewKind = "changes_requested" | "review_comment";

export interface GitHubPullRequestPendingReview {
  /** Stable key for deduplication & settlement (`review:<actor>`, `thread:<id>`, or `comment:<id>`). */
  id: string;
  kind: GitHubPullRequestPendingReviewKind;
  /** GitHub login of the reviewer who opened this pending item. */
  actor: string;
  /** Concise single-line summary (falls back cleanly when a review has no body). */
  summary: string;
  path?: string;
  line?: number;
  url?: string;
  reviewId?: number;
  commentId?: number;
  threadId?: string;
  createdAt?: string;
}

export interface GitHubPullRequestLatestCi {
  sha: string;
  state: "running" | "passed" | "failed";
  failed?: GitHubPullRequestFactCheck[];
  more?: number;
  /** ISO-8601 UTC timestamp when this CI run started on `sha`. */
  startedAt?: string;
  settledAt?: string;
}

export type GitHubPullRequestStatusFact = {
  /** `owner/name`. */
  repository: string;
  number: number;
  url: string;
  event: "status";
  state: GitHubPullRequestBlockState;
  title?: string;
  reviewState?: GitHubPullRequestReviewState;
  latestCi?: GitHubPullRequestLatestCi;
  /** Merged commit SHA (7–40 hex) so subsequent release runs can advance the PR block. */
  mergeCommitSha?: string;
  /** Release tag/components summary once released, e.g. `beta.86 (hub)`. */
  releaseLabel?: string;
  /** Last CI commit SHA that already posted a failure alert reply block (dedupes per SHA). */
  lastAlertedCiSha?: string;
  /** Last settled CI verdict, used to track transitions. */
  lastCiState?: "passed" | "failed";
  /** Human who merged or closed the PR (bot logins omitted). */
  actor?: string;
  /** Open blocking review items (`CHANGES_REQUESTED` or unresolved inline review threads) attached to this PR. */
  pendingReviews?: GitHubPullRequestPendingReview[];
  /** Number of review items already resolved/settled on this PR fact block. */
  resolvedReviewCount?: number;
};

export type GitHubPullRequestFact =
  | GitHubPullRequestStatusFact
  | ({
      /** `owner/name`. */
      repository: string;
      number: number;
      url: string;
    } & (
      /**
       * Legacy per-event facts stored before in-place PR status blocks.
       */
      | { event: "subscribed"; title?: string }
      | { event: "ci_passed"; sha: string }
      | { event: "ci_failed"; sha: string; failed: GitHubPullRequestFactCheck[]; more: number }
      /** `actor` is the person who merged or closed it; a GitHub App's bot is not named. */
      | { event: "merged" | "closed"; title: string; actor?: string }
      /** A person's review: `verdict` is GitHub's state in words ("approved", "changes requested", "reviewed"). */
      | { event: "reviewed"; actor: string; verdict: string; words: string }
      | { event: "commented"; actor: string; words: string; path?: string; commentUrl?: string }
    ));

/** Deterministic messageId for a Channel's single in-place PR status block (no DB migration required). */
export function githubPullRequestBlockMessageId(repository: string, number: number, channelId: string): string {
  return mbtGitHubPullRequestBlockMessageId(repository, number, channelId);
}

/** Human-readable status label for an in-place PR block. */
/** @testonly */
export function githubPullRequestStatusLabel(
  fact: Pick<GitHubPullRequestStatusFact, "state" | "reviewState" | "releaseLabel" | "pendingReviews">,
): string {
  return mbtGitHubPullRequestStatusLabel(
    fact.state,
    fact.reviewState,
    fact.releaseLabel,
    fact.pendingReviews?.length ?? 0,
  );
}

/**
 * Plain/markdown body for an in-place PR status block:
 * - Line 1: PR ref, title, and current state
 * - Line 2: latest CI result and failing job links (when CI has reported)
 * - Lines 3+: open pending review items (when unresolved and PR is still open)
 */
export function formatGitHubPullRequestStatusBody(fact: GitHubPullRequestStatusFact): string {
  return mbtFormatGitHubPullRequestStatusBody({
    repository: fact.repository,
    number: fact.number,
    url: fact.url,
    state: fact.state,
    title: fact.title,
    reviewState: fact.reviewState,
    latestCi: fact.latestCi
      ? {
          sha: fact.latestCi.sha,
          state: fact.latestCi.state,
          failed: fact.latestCi.failed,
          more: fact.latestCi.more ?? 0,
        }
      : undefined,
    releaseLabel: fact.releaseLabel,
    actor: fact.actor,
    pendingReviews: fact.pendingReviews?.map((item) => ({
      actor: item.actor,
      summary: item.summary,
      path: item.path,
      line: item.line ?? 0,
      url: item.url,
    })),
  });
}

/** The fact a message's metadata carries, or undefined when it carries none or a malformed one. */
export function githubPullRequestFactOf(metadata: unknown): GitHubPullRequestFact | undefined {
  const raw = mbtGitHubPullRequestFactOfJson(encodeMbtSentinelJson(metadata));
  return raw !== undefined ? unshieldLoneSurrogatesInValue(JSON.parse(raw) as GitHubPullRequestFact) : undefined;
}
