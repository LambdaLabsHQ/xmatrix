import { boundedGitHubFactMessageId, nonEmptyFactString } from "./github-fact-common.js";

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

export interface GitHubPullRequestLatestCi {
  sha: string;
  state: "running" | "passed" | "failed";
  failed?: GitHubPullRequestFactCheck[];
  more?: number;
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

const GITHUB_URL = /^https:\/\/github\.com\//u;
/** A check may link to another CI service's page. */
const HTTPS_URL = /^https:\/\//u;
const HEX_SHA = /^[0-9a-f]{7,40}$/iu;

const VALID_BLOCK_STATES = new Set<GitHubPullRequestBlockState>([
  "open", "ci_running", "ci_failed", "ci_passed", "merged", "closed", "released",
]);
const VALID_REVIEW_STATES = new Set<GitHubPullRequestReviewState>([
  "pending_review", "approved", "changes_requested",
]);

function string(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function parseChecks(raw: unknown): GitHubPullRequestFactCheck[] {
  return (Array.isArray(raw) ? raw : []).flatMap((entry): GitHubPullRequestFactCheck[] => {
    const check = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    const name = nonEmptyFactString(check.name);
    const checkUrl = nonEmptyFactString(check.url);
    if (!name) return [];
    return [{ name, ...(checkUrl && HTTPS_URL.test(checkUrl) ? { url: checkUrl } : {}) }];
  });
}

function parseLatestCi(raw: unknown): GitHubPullRequestLatestCi | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const entry = raw as Record<string, unknown>;
  const sha = nonEmptyFactString(entry.sha);
  const state = entry.state;
  if (!sha || (state !== "running" && state !== "passed" && state !== "failed")) return undefined;
  const failed = parseChecks(entry.failed);
  const more = typeof entry.more === "number" && Number.isSafeInteger(entry.more) && entry.more > 0
    ? entry.more : 0;
  const settledAt = nonEmptyFactString(entry.settledAt);
  return {
    sha,
    state,
    ...(failed.length > 0 ? { failed } : {}),
    ...(more > 0 ? { more } : {}),
    ...(settledAt ? { settledAt } : {}),
  };
}

/** Deterministic messageId for a Channel's single in-place PR status block (no DB migration required). */
export function githubPullRequestBlockMessageId(repository: string, number: number, channelId: string): string {
  return boundedGitHubFactMessageId("app:github:pr:", repository, `#${number}:${channelId.trim()}`);
}

/** Human-readable status label for an in-place PR block. */
export function githubPullRequestStatusLabel(fact: Pick<GitHubPullRequestStatusFact, "state" | "reviewState" | "releaseLabel">): string {
  switch (fact.state) {
    case "open":
      return "已开启";
    case "ci_running":
      return "CI 运行中";
    case "ci_failed":
      return "CI 失败";
    case "ci_passed":
      if (fact.reviewState === "approved") return "CI 通过 · 已批准";
      if (fact.reviewState === "changes_requested") return "CI 通过 · 待修改";
      return "CI 通过 · 待评审";
    case "merged":
      return "已合并";
    case "closed":
      return "已关闭";
    case "released":
      return fact.releaseLabel ? `已发布 ${fact.releaseLabel}` : "已发布";
  }
}

/**
 * Two-line plain/markdown body for an in-place PR status block:
 * - Line 1: PR ref, title, and current state
 * - Line 2: latest CI result and failing job links (when CI has reported)
 */
export function formatGitHubPullRequestStatusBody(fact: GitHubPullRequestStatusFact): string {
  const ref = `${fact.repository}#${fact.number}`;
  const link = `[${ref}](${fact.url})`;
  const titlePart = fact.title?.trim() ? ` ${fact.title.trim()}` : "";
  const stateLabel = githubPullRequestStatusLabel(fact);
  const actorNote = (fact.state === "merged" || fact.state === "closed") && fact.actor
    ? ` (${fact.actor})` : "";
  const line1 = `${link}${titlePart} · ${stateLabel}${actorNote}`;
  const ci = fact.latestCi;
  if (!ci) return line1;
  const sha = ci.sha.slice(0, 7);
  if (ci.state === "running") return `${line1}\nCI (${sha}): 运行中`;
  if (ci.state === "passed") return `${line1}\nCI (${sha}): 通过`;
  const shown = (ci.failed ?? []).slice(0, 10);
  const failedText = shown.map((check) => check.url ? `[${check.name}](${check.url})` : check.name).join(", ");
  const more = ci.more && ci.more > 0 ? `，另有 ${ci.more} 项` : "";
  const detail = failedText ? `: ${failedText}${more}` : "";
  return `${line1}\nCI (${sha}): 失败${detail}`;
}

/** The fact a message's metadata carries, or undefined when it carries none or a malformed one. */
export function githubPullRequestFactOf(metadata: unknown): GitHubPullRequestFact | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const value = (metadata as Record<string, unknown>)[GITHUB_PULL_REQUEST_FACT_METADATA_KEY];
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const fact = value as Record<string, unknown>;
  const repository = string(fact.repository);
  const url = string(fact.url);
  const number = fact.number;
  if (!repository || !url || !GITHUB_URL.test(url) || typeof number !== "number" || !Number.isSafeInteger(number)) {
    return undefined;
  }
  const ref = { repository, number, url };
  if (fact.event === "status") {
    const state = fact.state;
    if (typeof state !== "string" || !VALID_BLOCK_STATES.has(state as GitHubPullRequestBlockState)) {
      return undefined;
    }
    const title = nonEmptyFactString(fact.title);
    const reviewState = typeof fact.reviewState === "string" &&
      VALID_REVIEW_STATES.has(fact.reviewState as GitHubPullRequestReviewState)
      ? fact.reviewState as GitHubPullRequestReviewState : undefined;
    const latestCi = parseLatestCi(fact.latestCi);
    const mergeCommitSha = nonEmptyFactString(fact.mergeCommitSha);
    const releaseLabel = nonEmptyFactString(fact.releaseLabel);
    const lastAlertedCiSha = nonEmptyFactString(fact.lastAlertedCiSha);
    const lastCiState = fact.lastCiState === "passed" || fact.lastCiState === "failed"
      ? fact.lastCiState : undefined;
    const actor = nonEmptyFactString(fact.actor);
    return {
      ...ref,
      event: "status",
      state: state as GitHubPullRequestBlockState,
      ...(title ? { title } : {}),
      ...(reviewState ? { reviewState } : {}),
      ...(latestCi ? { latestCi } : {}),
      ...(mergeCommitSha && HEX_SHA.test(mergeCommitSha) ? { mergeCommitSha } : {}),
      ...(releaseLabel ? { releaseLabel } : {}),
      ...(lastAlertedCiSha && HEX_SHA.test(lastAlertedCiSha) ? { lastAlertedCiSha } : {}),
      ...(lastCiState ? { lastCiState } : {}),
      ...(actor ? { actor } : {}),
    };
  }
  const sha = string(fact.sha) ?? "";
  if (fact.event === "subscribed") {
    const title = string(fact.title);
    return { ...ref, event: "subscribed", ...(title ? { title } : {}) };
  }
  if (fact.event === "ci_passed") return { ...ref, event: "ci_passed", sha };
  if (fact.event === "ci_failed") {
    const failed = parseChecks(fact.failed);
    const more = typeof fact.more === "number" && Number.isSafeInteger(fact.more) && fact.more > 0 ? fact.more : 0;
    return { ...ref, event: "ci_failed", sha, failed, more };
  }
  const actor = string(fact.actor);
  if (fact.event === "merged" || fact.event === "closed") {
    return { ...ref, event: fact.event, title: string(fact.title) ?? "", ...(actor ? { actor } : {}) };
  }
  const words = string(fact.words) ?? "";
  if (fact.event === "reviewed" && actor) {
    return { ...ref, event: "reviewed", actor, verdict: string(fact.verdict) || "reviewed", words };
  }
  if (fact.event === "commented" && actor) {
    const path = string(fact.path);
    const commentUrl = string(fact.commentUrl);
    return { ...ref, event: "commented", actor, words, ...(path ? { path } : {}),
      ...(commentUrl && GITHUB_URL.test(commentUrl) ? { commentUrl } : {}) };
  }
  return undefined;
}
