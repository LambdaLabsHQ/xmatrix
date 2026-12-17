import { appCommand, findAppConnection } from "./apps";
import {
  CHANNEL_ACTIVITY_PROVENANCE, ChannelActivityInvalid, GITHUB_PULL_REQUEST_FACT_METADATA_KEY, isDiagnosticId,
  normalizeChannelActivity, type GitHubPullRequestFact,
} from "@xmatrix/protocol";
import { databaseFailureEvidence, databaseFailureExtras } from "@xmatrix/db";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { upsertChannelGitHubFact } from "./channel-messages";
import { dispatchProductMessageAppend } from "./product-message-append";
import {
  githubConnectionInstallationFor, readGitHubPullRequestOpen, readGitHubPullRequestTitle, type GitHubCommitCheckVerdict,
} from "./app-connectors";
import {
  mergeGitHubPullRequestStatusFact,
  pullRequestStatusBlockKey,
  pullRequestStatusBlockMetadata,
  type PullRequestPendingReviewEvent,
} from "./github-fact-block-state";
import {
  githubSubscriptionPlacementFields, record, text, withGitHubSubscriptionAnchor, withGitHubSubscriptionSubscribers,
  type GitHubRepositoryFeature,
} from "./github-subscription-domain";
import type { Env } from "./types";

/*
 * A pull request a Run opens or explicitly subscribes to is tracked in one
 * in-place status block (`app:github:pr:<repo>#<n>:<channelId>`) per Channel
 * (docs/design/conversation-activity.md §3.6). CI running/passed/failed,
 * review states, and merge/close advance that single block via edit; human
 * reviews/comments keep their words in their own message, and CI failures also
 * append a short alert reply (deduped by commit SHA) to wake action.
 */

export const PULL_REQUEST_SUBSCRIPTION_FEATURES: GitHubRepositoryFeature[] = ["pulls", "comments", "reviews", "checks"];

/** At most this many pull requests one check suite reports are followed. */
const MAX_EVENT_ISSUES = 5;

export function githubIssueSourceRef(repository: string, number: number): string {
  return `github:issue:${repository}#${number}`.toLowerCase();
}

function issueNumber(value: unknown): number | undefined {
  const number = Number(record(value).number);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

/** The issues and pull requests a webhook event is about. */
export function githubWebhookIssueNumbers(event: string, payload: Record<string, unknown>): number[] {
  if (event === "check_suite") {
    const pulls = record(payload.check_suite).pull_requests;
    const numbers = (Array.isArray(pulls) ? pulls : []).map(issueNumber)
      .filter((number): number is number => number !== undefined);
    return [...new Set(numbers)].slice(0, MAX_EVENT_ISSUES);
  }
  const number = issueNumber(event.startsWith("pull_request") ? payload.pull_request : payload.issue);
  return number === undefined ? [] : [number];
}

/**
 * Whether an issue subscription can be about the issue this event names.
 * Numbers are only unique within one repository's history: a subscription
 * made before the issue existed named an earlier issue with that number (the
 * repository's history was replaced since), and must not hear this one.
 */
export function githubIssueSubscriptionCurrent(event: string, payload: Record<string, unknown>,
  subscribedAt: string): boolean {
  const subject = record(event.startsWith("pull_request") ? payload.pull_request : payload.issue);
  const opened = Date.parse(text(subject.created_at));
  const subscribed = Date.parse(subscribedAt);
  return !Number.isFinite(opened) || !Number.isFinite(subscribed) || subscribed >= opened;
}

/** Whether this event closed the pull request, which ends its subscription. */
export function githubPullRequestClosed(event: string, payload: Record<string, unknown>): boolean {
  return event === "pull_request" && payload.action === "closed";
}

/** The check suite's commit, when the event is a suite that just finished. */
export function githubSettledCheckSuiteSha(event: string, payload: Record<string, unknown>): string | undefined {
  if (event !== "check_suite" || payload.action !== "completed") return undefined;
  return text(record(payload.check_suite).head_sha) || undefined;
}

/** The head commit SHA when CI starts running on a pull request (check_suite requested/rerequested or PR synchronize). */
export function githubPullRequestRunningCiSha(event: string, payload: Record<string, unknown>): string | undefined {
  if (event === "check_suite" && (payload.action === "requested" || payload.action === "rerequested")) {
    return text(record(payload.check_suite).head_sha) || undefined;
  }
  if (event === "pull_request" && payload.action === "synchronize") {
    return text(record(record(payload.pull_request).head).sha) || undefined;
  }
  return undefined;
}

/** ISO-8601 UTC start time reported by GitHub when CI begins running on a pull request. */
export function githubPullRequestRunningCiStartedAt(
  event: string,
  payload: Record<string, unknown>,
): string | undefined {
  if (event === "check_suite" && (payload.action === "requested" || payload.action === "rerequested")) {
    return text(record(payload.check_suite).created_at) || text(record(payload.check_suite).updated_at) || undefined;
  }
  if (event === "pull_request" && payload.action === "synchronize") {
    return text(record(payload.pull_request).updated_at) || undefined;
  }
  return undefined;
}

function positiveSafeInt(value: unknown): number | undefined {
  const num = typeof value === "number" ? value : typeof value === "string" && /^\d+$/u.test(value.trim()) ? Number(value.trim()) : NaN;
  return Number.isSafeInteger(num) && num > 0 ? num : undefined;
}

function summarizeReviewText(raw: string, fallback: string): string {
  const firstLine = raw
    .split(/\r?\n/u)
    .map((line) => line.replace(/^(?:#{1,6}\s+|>\s*|[-*+]\s+)/u, "").replace(/[`*_~]+/gu, "").trim())
    .find((line) => line.length > 0);
  if (!firstLine) return fallback;
  const chars = [...firstLine];
  if (chars.length <= 120) return firstLine;
  return `${chars.slice(0, 119).join("").trimEnd()}…`;
}

function commentLineNumber(comment: Record<string, unknown>): number | undefined {
  return positiveSafeInt(comment.line) ?? positiveSafeInt(comment.original_line) ?? positiveSafeInt(comment.position);
}

function inlineCommentMetadata(comment: Record<string, unknown>, threadId?: string) {
  const reviewId = positiveSafeInt(comment.pull_request_review_id);
  const path = text(comment.path) || undefined;
  const line = commentLineNumber(comment);
  const commentUrl = text(comment.html_url) || undefined;
  const createdAt = text(comment.created_at) || undefined;
  return {
    summary: summarizeReviewText(text(comment.body), "行内审查意见"),
    ...(reviewId !== undefined ? { reviewId } : {}),
    ...(threadId ? { threadId } : {}),
    ...(path ? { path } : {}),
    ...(line !== undefined ? { line } : {}),
    ...(commentUrl ? { commentUrl } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
}

/**
 * Extracts structured review / inline-thread lifecycle updates for a PR fact block:
 * - `pull_request_review` (`submitted`: `changes_requested` / `approved`, and `dismissed`)
 * - `pull_request_review_comment` (`created` root inline comment by non-author, `edited`, `deleted`)
 * - `pull_request_review_thread` (`resolved` / `unresolved`)
 */
export function githubPullRequestPendingReviewUpdate(
  event: string,
  payload: Record<string, unknown>,
): PullRequestPendingReviewEvent | undefined {
  const subject = record(payload.pull_request);
  const author = login(subject.user);
  if (event === "pull_request_review") {
    const review = record(payload.review);
    const actor = text(record(review.user).login) || text(record(payload.sender).login);
    if (!actor) return undefined;
    const reviewId = positiveSafeInt(review.id);
    if (payload.action === "submitted") {
      const state = text(review.state).toLowerCase();
      if (state === "changes_requested") {
        const reviewUrl = text(review.html_url) || undefined;
        const createdAt = text(review.submitted_at) || undefined;
        return {
          kind: "review_changes_requested",
          actor,
          summary: summarizeReviewText(text(review.body), "请求修改"),
          ...(reviewId !== undefined ? { reviewId } : {}),
          ...(reviewUrl ? { reviewUrl } : {}),
          ...(createdAt ? { createdAt } : {}),
        };
      }
      if (state === "approved") {
        return { kind: "review_approved", actor, ...(reviewId !== undefined ? { reviewId } : {}) };
      }
      return undefined;
    }
    if (payload.action === "dismissed") {
      return { kind: "review_dismissed", actor, ...(reviewId !== undefined ? { reviewId } : {}) };
    }
    return undefined;
  }

  if (event === "pull_request_review_comment") {
    const comment = record(payload.comment);
    const commentId = positiveSafeInt(comment.id);
    if (commentId === undefined) return undefined;
    const isReply = positiveSafeInt(comment.in_reply_to_id) !== undefined;
    if (payload.action === "deleted") {
      return isReply ? undefined : { kind: "review_comment_deleted", commentId };
    }
    const actor = text(record(comment.user).login) || text(record(payload.sender).login);
    if (!actor || isReply || (author !== "" && actor.toLowerCase() === author)) return undefined;
    if (payload.action === "created") {
      const threadId = text(record(payload.thread).node_id) || undefined;
      return {
        kind: "review_comment_opened",
        actor,
        commentId,
        ...inlineCommentMetadata(comment, threadId),
      };
    }
    if (payload.action === "edited") {
      return {
        kind: "review_comment_edited",
        commentId,
        summary: summarizeReviewText(text(comment.body), "行内审查意见"),
      };
    }
    return undefined;
  }

  if (event === "pull_request_review_thread") {
    const thread = record(payload.thread);
    const threadId = text(thread.node_id) || undefined;
    const comments = Array.isArray(thread.comments) ? thread.comments : [];
    const rootComment = record(comments[0]);
    const rootCommentId = positiveSafeInt(rootComment.id);
    if (!threadId && rootCommentId === undefined) return undefined;
    if (payload.action === "resolved") {
      return {
        kind: "review_thread_resolved",
        ...(threadId ? { threadId } : {}),
        ...(rootCommentId !== undefined ? { rootCommentId } : {}),
      };
    }
    if (payload.action === "unresolved") {
      const actor = text(record(rootComment.user).login) || text(record(payload.sender).login) || "GitHub";
      return {
        kind: "review_thread_unresolved",
        actor,
        ...(rootCommentId !== undefined ? { rootCommentId } : {}),
        ...inlineCommentMetadata(rootComment, threadId),
      };
    }
  }
  return undefined;
}

function login(value: unknown): string {
  return text(record(value).login).toLowerCase();
}

/** Whether the webhook actor is the PR opener themselves. */
export function githubPullRequestEventByAuthor(event: string, payload: Record<string, unknown>): boolean {
  const subject = record(event.startsWith("pull_request") ? payload.pull_request : payload.issue);
  const author = login(subject.user);
  const sender = login(payload.sender);
  return author !== "" && sender === author;
}

/**
 * The message a subscribed pull request's event posts, or undefined for one
 * that says nothing new to its conversation: the author's own pushes, comments,
 * reviews and merge (the Agent that opened it did those itself), edits,
 * labels, and every check but the settled verdict. A CI verdict, merge or
 * close, review or comment also carries its fact, so the timeline draws it
 * as a compact line; a review's or comment's words stay whole beneath it.
 */
export function githubPullRequestEventMessage(input: {
  event: string;
  payload: Record<string, unknown>;
  repository: { owner: string; repo: string; url: string };
  number: number;
  verdict?: GitHubCommitCheckVerdict;
}): { body: string; fact: GitHubPullRequestFact } | undefined {
  const { event, payload, repository, number } = input;
  const subject = record(event.startsWith("pull_request") ? payload.pull_request : payload.issue);
  const author = login(subject.user);
  const sender = login(payload.sender);
  const title = text(subject.title);
  const ref = `${repository.owner}/${repository.repo}#${number}`;
  const url = text(subject.html_url) || `${repository.url}/pull/${number}`;
  const link = `[${ref}](${url})`;
  const actor = text(record(payload.sender).login) || "GitHub";
  const own = author !== "" && sender === author;
  const pullRequest = { repository: `${repository.owner}/${repository.repo}`, number, url };
  if (event === "pull_request") {
    if (payload.action !== "closed" || own) return undefined;
    const verb = subject.merged === true ? "merged" : "closed";
    const bot = actor.endsWith("[bot]");
    const headline = bot
      ? `${verb === "merged" ? "Merged" : "Closed"} ${link}`
      : `${actor} ${verb} pull request ${link}`;
    return { body: title ? `${headline}: ${title}` : headline,
      fact: { ...pullRequest, event: verb, title, ...(bot ? {} : { actor }) } };
  }
  if (event === "pull_request_review") {
    const review = record(payload.review);
    if (payload.action !== "submitted" || login(review.user) === author) return undefined;
    const state = text(review.state).toLowerCase().replace(/_/gu, " ") || "reviewed";
    const verdict = state === "commented" ? "reviewed" : state;
    const body = text(review.body);
    return { body: [`${actor} ${verdict} ${link}`, body || undefined].filter(Boolean).join("\n\n"),
      fact: { ...pullRequest, event: "reviewed", actor, verdict, words: body } };
  }
  if (event === "pull_request_review_comment" || event === "issue_comment") {
    const comment = record(payload.comment);
    if (payload.action !== "created" || login(comment.user) === author) return undefined;
    const path = text(comment.path);
    const at = text(comment.html_url);
    return { body: [`${actor} commented on ${link}${path ? ` (${path})` : ""}${at ? ` ([comment](${at}))` : ""}`,
      text(comment.body) || undefined].filter(Boolean).join("\n\n"),
    fact: { ...pullRequest, event: "commented", actor, words: text(comment.body),
      ...(path ? { path } : {}), ...(at ? { commentUrl: at } : {}) } };
  }
  if (event === "check_suite") {
    const verdict = input.verdict;
    if (!verdict || verdict.state === "pending") return undefined;
    const sha = text(record(payload.check_suite).head_sha).slice(0, 7);
    if (verdict.state === "passed") {
      return { body: `CI passed on ${link} at ${sha}.`, fact: { ...pullRequest, event: "ci_passed", sha } };
    }
    const shown = verdict.failed.slice(0, 10);
    const failed = shown.map((check) => check.url ? `[${check.name}](${check.url})` : check.name);
    const hidden = verdict.failed.length - shown.length;
    const more = hidden > 0 ? `, and ${hidden} more` : "";
    return { body: `CI failed on ${link} at ${sha}: ${failed.join(", ")}${more}.`,
      fact: { ...pullRequest, event: "ci_failed", sha, failed: shown, more: hidden } };
  }
  return undefined;
}

export interface PullRequestSubscriptionDependencies {
  findConnection: typeof findAppConnection;
  installationFor: typeof githubConnectionInstallationFor;
  pullRequestOpen: typeof readGitHubPullRequestOpen;
  pullRequestTitle: typeof readGitHubPullRequestTitle;
  command: typeof appCommand;
  announce: typeof dispatchProductMessageAppend;
  upsertFact: typeof upsertChannelGitHubFact;
}

interface PullRequestSubscriber {
  spaceId: string;
  channelId: string;
  ownerUserId: string;
  commandId: string;
  subscriberInstanceId?: string;
  underMessageId?: string;
  afterMessageId?: string;
}

type SubscriptionFailureEvent = "subscribe" | "pull_end" | "workflow_end";

/**
 * Facts a subscription failure may carry into Sentry. `console.error` keeps
 * only diagnostic ids (`consoleLine`), so a prose `error.message` disappears
 * and the report is just a scrubbed channel id. The class, stable code and
 * HTTP status are the ids; the message stays on the cause.
 */
function subscriptionFailureFacts(error: unknown, event: SubscriptionFailureEvent): {
  message: string; errorClass: string; code?: string;
} {
  const named = error instanceof Error ? error.name : typeof error;
  const errorClass = isDiagnosticId(named) ? named : "Error";
  const rawCode = error && typeof error === "object" && "code" in error
    ? (error as { code?: unknown }).code : undefined;
  const code = typeof rawCode === "string" && isDiagnosticId(rawCode) ? rawCode
    : typeof rawCode === "number" && Number.isSafeInteger(rawCode) && rawCode >= 0 && rawCode <= 999_999
      && isDiagnosticId(String(rawCode)) ? String(rawCode) : undefined;
  const rawStatus = error && typeof error === "object" && "status" in error
    ? (error as { status?: unknown }).status : undefined;
  const status = typeof rawStatus === "number" && Number.isSafeInteger(rawStatus) && rawStatus >= 0 && rawStatus <= 599
    ? rawStatus : undefined;
  const facts = [`event=${event}`, `errorClass=${errorClass}`,
    ...(code ? [`code=${code}`] : []), ...(status !== undefined ? [`status=${status}`] : [])];
  return { message: `Pull request subscription failed ${facts.join(" ")}`, errorClass, ...(code ? { code } : {}) };
}

export function pullRequestSubscriptionFailure(error: unknown, event: SubscriptionFailureEvent): Error {
  const reported = new Error(subscriptionFailureFacts(error, event).message,
    error instanceof Error ? { cause: error } : undefined);
  reported.name = "PullRequestSubscriptionFailure";
  return reported;
}

/** Report a subscription that could not be made. The activity or delivery still stands. */
export function reportPullRequestSubscriptionFailure(event: SubscriptionFailureEvent, error: unknown): void {
  const facts = subscriptionFailureFacts(error, event);
  const reported = pullRequestSubscriptionFailure(error, event);
  reportError(reported, {
    operation: "github.pull_request.subscription",
    fingerprint: ["github.pull_request.subscription", event, facts.code ?? facts.errorClass],
    ids: { event, errorClass: facts.errorClass, ...(facts.code ? { code: facts.code } : {}),
      ...databaseFailureExtras(databaseFailureEvidence(error)) },
  });
  console.warn(facts.message);
}

/** The Space's GitHub connection, when it reaches the repository. */
async function connectionReaching(env: Env, input: PullRequestSubscriber, owner: string, repo: string,
  dependencies: Partial<PullRequestSubscriptionDependencies>) {
  if (!owner || !repo) return undefined;
  const connection = await (dependencies.findConnection ?? findAppConnection)(env, { spaceId: input.spaceId,
    providerId: "github", actorUserId: input.ownerUserId });
  if (!connection || connection.status !== "configured") return undefined;
  try {
    await (dependencies.installationFor ?? githubConnectionInstallationFor)(env, connection, owner, repo);
  } catch {
    return undefined;
  }
  return connection;
}

async function subscribe(env: Env, input: PullRequestSubscriber, connectionId: string, repository: string,
  number: number, dependencies: Partial<PullRequestSubscriptionDependencies>): Promise<void> {
  const features = withGitHubSubscriptionAnchor(
    withGitHubSubscriptionSubscribers(PULL_REQUEST_SUBSCRIPTION_FEATURES, [input.subscriberInstanceId]),
    { underMessageId: input.underMessageId, afterMessageId: input.afterMessageId },
  );
  await (dependencies.command ?? appCommand)(env, "put-relation", {
    commandId: `product:github-pull-request:${input.commandId}`.slice(0, 200),
    connectionId, channelId: input.channelId, sourceKind: "issue",
    sourceRef: githubIssueSourceRef(repository, number),
    features,
    principal: { kind: "user", id: input.ownerUserId },
  });
}

/**
 * Subscribe the conversation a Run opened a pull request in to it, as the
 * Run's owner. Only a pull request the Space's GitHub connection reaches can
 * be subscribed; any other is left alone.
 */
export async function subscribeConversationToPullRequest(env: Env,
  input: PullRequestSubscriber & { repository: string; number: number },
  dependencies: Partial<PullRequestSubscriptionDependencies> = {}): Promise<boolean> {
  const [owner = "", repo = ""] = input.repository.split("/");
  const connection = await connectionReaching(env, input, owner, repo, dependencies);
  if (!connection) return false;
  await subscribe(env, input, connection.id, input.repository, input.number, dependencies);
  const title = await (dependencies.pullRequestTitle ?? readGitHubPullRequestTitle)(
    env, connection, { owner, repo }, input.number).catch(() => "");
  await ensurePullRequestBlock(env, { ...input, title }, dependencies);
  return true;
}

/**
 * Ensure the Channel's single in-place PR fact block exists (`app:github:pr:...`).
 * If the block already exists, updates its title in place without posting a new row.
 */
async function ensurePullRequestBlock(env: Env,
  input: PullRequestSubscriber & { repository: string; number: number; title: string },
  dependencies: Partial<PullRequestSubscriptionDependencies>): Promise<void> {
  const url = `https://github.com/${input.repository}/pull/${input.number}`;
  const messageId = pullRequestStatusBlockKey(input.repository, input.number, input.channelId);
  const commandId = `product:github-pull-request-follow:${input.commandId}:${input.channelId}`.slice(0, 200);
  if (dependencies.upsertFact || !dependencies.announce) {
    await (dependencies.upsertFact ?? upsertChannelGitHubFact)(env, {
      commandId,
      channelId: input.channelId,
      messageId,
      principal: { kind: "user", id: input.ownerUserId },
      ...githubSubscriptionPlacementFields(input),
      merge: (existing) => {
        const merged = mergeGitHubPullRequestStatusFact(existing, {
          kind: "subscribed",
          repository: input.repository,
          number: input.number,
          url,
          ...(input.title ? { title: input.title } : {}),
        });
        return {
          body: merged.body,
          appMetadata: pullRequestStatusBlockMetadata(merged.fact),
          unchanged: merged.unchanged,
          terminal: false,
        };
      },
    });
    return;
  }
  const merged = mergeGitHubPullRequestStatusFact(undefined, {
    kind: "subscribed",
    repository: input.repository,
    number: input.number,
    url,
    ...(input.title ? { title: input.title } : {}),
  });
  await dependencies.announce(env, input.channelId, {
    commandId,
    messageId,
    channelId: input.channelId,
    body: merged.body,
    principal: { kind: "user", id: input.ownerUserId },
    appAuthorId: "github",
    residual: {
      appMetadata: {
        xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE,
        [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: merged.fact,
      },
    },
  });
}

/**
 * `xmatrix channel subscribe`: an Agent subscribes a conversation to a pull
 * request itself, as its owner, and is told whether it is subscribed now.
 * Asking again subscribes again, which is how a pull request that was closed
 * and reopened gets its subscription back. A closed pull request reports
 * nothing more and would never be unsubscribed, so it is refused.
 */
export async function subscribeRunToPullRequest(env: Env, input: PullRequestSubscriber & { url: unknown },
  dependencies: Partial<PullRequestSubscriptionDependencies> = {}): Promise<{
    repository: string;
    number: number;
    subscription: "subscribed" | "closed" | "unreachable";
    blockMessageId?: string;
    underMessageId?: string;
    afterMessageId?: string;
  }> {
  const pull = normalizeChannelActivity({ kind: "pull_request", url: input.url });
  if (pull.kind !== "pull_request") throw new ChannelActivityInvalid("kind");
  const { repository, number } = pull;
  const [owner = "", repo = ""] = repository.split("/");
  const connection = await connectionReaching(env, input, owner, repo, dependencies);
  const open = connection && await (dependencies.pullRequestOpen ?? readGitHubPullRequestOpen)(
    env, connection, { owner, repo }, number).catch(() => undefined);
  if (!connection || open === undefined) return { repository, number, subscription: "unreachable" };
  if (!open) return { repository, number, subscription: "closed" };
  await subscribe(env, input, connection.id, repository, number, dependencies);
  const blockMessageId = pullRequestStatusBlockKey(repository, number, input.channelId);
  if (dependencies.upsertFact || (env as { RELAY_POSTGRES?: unknown }).RELAY_POSTGRES) {
    const title = await (dependencies.pullRequestTitle ?? readGitHubPullRequestTitle)(
      env, connection, { owner, repo }, number).catch(() => "");
    await ensurePullRequestBlock(env, { ...input, repository, number, title }, dependencies).catch((error: unknown) => {
      console.warn("Initial PR fact block creation failed", {
        channelId: input.channelId, repository, number,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
  return {
    repository,
    number,
    subscription: "subscribed",
    blockMessageId,
    ...githubSubscriptionPlacementFields(input),
  };
}
