import assert from "node:assert/strict";
import { test } from "node:test";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { PostgresAppRepository } from "@xmatrix/db";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

import {
  githubIssueSourceRef,
  githubPullRequestEventMessage,
  githubWebhookIssueNumbers,
  pullRequestSubscriptionFailure,
  reportPullRequestSubscriptionFailure,
  subscribeConversationToPullRequest,
  subscribeRunToPullRequest,
} from "../src/github-pull-request-subscription.ts";
import { ServiceUnavailable } from "../src/error-contract.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { githubCommitCheckVerdict } from "../src/app-connectors.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { githubAppEnv, jsonResponse, stubGitHubFetch } from "./support/github-app.mjs";

/**
 * A pull request a Run opens is subscribed to its conversation
 * (docs/design/conversation-activity.md §3.6): what its opener needs to hear
 * comes back there, and the subscription ends when the pull request closes.
 */

const repository = { owner: "acme", repo: "app", url: "https://github.com/acme/app" };
const pull = { number: 7, title: "Fix it", html_url: "https://github.com/acme/app/pull/7",
  user: { login: "Opener" } };

function said(event, payload, verdict) {
  return githubPullRequestEventMessage({ event, payload, repository, number: 7, ...(verdict ? { verdict } : {}) });
}

function message(event, payload, verdict) {
  return said(event, payload, verdict)?.body;
}

test("workflow cleanup reports both failed replay reads with bounded database evidence (HUB-HP)", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  let attempts = 0;
  const database = createDiagnosticDatabase({ connectionString: "postgres://fixture", shardId: "shard-0",
    clientFactory: () => ({ connect: async () => {}, end: async () => {}, async query(input) {
      if (typeof input === "object") {
        attempts++;
        throw Object.assign(new Error("private text"), { code: "08006" });
      }
      return { rows: [] };
    } }) });
  await new PostgresAppRepository(database).command({ commandId: "private-command", relationId: "private-id",
    principal: { kind: "user", id: "private-user" } }, "remove-relation")
    .catch(error => reportPullRequestSubscriptionFailure("workflow_end", error));
  assert.equal(attempts, 2);
  await sendErrorReports();
  const [event] = exceptionEvents(envelopes);
  assert.deepEqual(JSON.parse(event.extra.database_failure_attempts).map(a => [a.code, a.queryName]),
    [["08006", "app_replay_read_v1"], ["08006", "app_replay_read_v1"]]);
  assert.doesNotMatch(JSON.stringify(event.extra), /private|SELECT/u);
});

test("a subscription failure report keeps the class and code, not the prose", () => {
  const failure = Object.assign(new Error("Channel not found for the owner"), {
    name: "AppControlError", code: "channel_not_found", status: 404,
  });
  const reported = pullRequestSubscriptionFailure(failure, "pull_end");
  assert.equal(reported.name, "PullRequestSubscriptionFailure");
  assert.equal(reported.cause, failure);
  assert.equal(reported.message,
    "Pull request subscription failed event=pull_end errorClass=AppControlError code=channel_not_found status=404");
  const prose = Object.assign(new Error("the owner wrote this"), { code: "not a code", status: 12.5 });
  assert.equal(pullRequestSubscriptionFailure(prose, "workflow_end").message,
    "Pull request subscription failed event=workflow_end errorClass=Error");
  const slots = Object.assign(new Error("remaining connection slots"), { code: "53300" });
  assert.match(pullRequestSubscriptionFailure(slots, "subscribe").message, /code=53300/u);
});

test("an event names the pull requests it is about", () => {
  assert.deepEqual(githubWebhookIssueNumbers("pull_request", { pull_request: pull }), [7]);
  assert.deepEqual(githubWebhookIssueNumbers("pull_request_review", { pull_request: pull }), [7]);
  assert.deepEqual(githubWebhookIssueNumbers("issue_comment", { issue: { number: 9 } }), [9]);
  assert.deepEqual(githubWebhookIssueNumbers("check_suite", { check_suite: {
    pull_requests: [{ number: 7 }, { number: 8 }, { number: 7 }, { number: "x" }] } }), [7, 8]);
  assert.deepEqual(githubWebhookIssueNumbers("check_suite", { check_suite: {} }), []);
  assert.equal(githubIssueSourceRef("Acme/App", 7), "github:issue:acme/app#7");
});

test("the opener hears others' merge, reviews and comments, never its own", () => {
  assert.equal(message("pull_request", { action: "closed", pull_request: { ...pull, merged: true },
    sender: { login: "yiming" } }), "yiming merged pull request [acme/app#7](https://github.com/acme/app/pull/7): Fix it");
  assert.equal(message("pull_request", { action: "closed", pull_request: { ...pull, merged: true },
    sender: { login: "xmatrix-connector[bot]" } }),
    "Merged [acme/app#7](https://github.com/acme/app/pull/7): Fix it");
  assert.equal(message("pull_request", { action: "closed", pull_request: pull,
    sender: { login: "xmatrix-connector[bot]" } }),
    "Closed [acme/app#7](https://github.com/acme/app/pull/7): Fix it");
  assert.equal(message("pull_request", { action: "closed", pull_request: { ...pull, title: "", merged: true },
    sender: { login: "xmatrix-connector[bot]" } }),
    "Merged [acme/app#7](https://github.com/acme/app/pull/7)");
  assert.match(message("pull_request", { action: "closed", pull_request: pull, sender: { login: "yiming" } }),
    /^yiming closed pull request/u);
  assert.equal(message("pull_request", { action: "closed", pull_request: { ...pull, merged: true },
    sender: { login: "opener" } }), undefined, "its own merge");
  assert.equal(message("pull_request", { action: "synchronize", pull_request: pull, sender: { login: "x" } }),
    undefined);
  assert.equal(message("pull_request_review", { action: "submitted", pull_request: pull, sender: { login: "codex" },
    review: { state: "CHANGES_REQUESTED", body: "Handle the empty case.", user: { login: "codex" } } }),
  "codex changes requested [acme/app#7](https://github.com/acme/app/pull/7)\n\nHandle the empty case.");
  assert.equal(message("pull_request_review", { action: "submitted", pull_request: pull, sender: { login: "Opener" },
    review: { state: "COMMENTED", user: { login: "Opener" } } }), undefined);
  assert.match(message("issue_comment", { action: "created", issue: pull, sender: { login: "yiming" },
    comment: { body: "Why?", user: { login: "yiming" }, html_url: "https://github.com/acme/app/pull/7#c1" } }),
  /^yiming commented on \[acme\/app#7\].*\(\[comment\]\(https:\/\/github\.com\/acme\/app\/pull\/7#c1\)\)\n\nWhy\?$/u);
  assert.equal(message("issue_comment", { action: "created", issue: pull, comment: { body: "done",
    user: { login: "opener" } } }), undefined, "its own comment");
  assert.equal(message("issue_comment", { action: "edited", issue: pull, comment: { body: "x",
    user: { login: "yiming" } } }), undefined);
});

test("CI speaks once, when every check has settled", () => {
  const payload = { action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } };
  assert.equal(message("check_suite", payload), undefined);
  assert.equal(message("check_suite", payload, { state: "pending" }), undefined);
  assert.equal(message("check_suite", payload, { state: "passed", failed: [], settledAt: "t" }),
    "CI passed on [acme/app#7](https://github.com/acme/app/pull/7) at abcdef1.");
  assert.equal(message("check_suite", payload, { state: "failed", settledAt: "t",
    failed: [{ name: "hub", url: "https://github.com/acme/app/runs/1" }, { name: "web" }] }),
  "CI failed on [acme/app#7](https://github.com/acme/app/pull/7) at abcdef1: [hub](https://github.com/acme/app/runs/1), web.");
  assert.equal(message("check_run", { action: "completed" }, { state: "passed", failed: [], settledAt: "t" }),
    undefined, "single checks are not news");
});

test("every said event carries its fact; a review or comment keeps its words", () => {
  const ref = { repository: "acme/app", number: 7, url: "https://github.com/acme/app/pull/7" };
  const payload = { action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } };
  assert.deepEqual(said("check_suite", payload, { state: "passed", failed: [], settledAt: "t" }).fact,
    { ...ref, event: "ci_passed", sha: "abcdef1" });
  const failed = Array.from({ length: 12 }, (_, index) => ({ name: `check-${index}` }));
  assert.deepEqual(said("check_suite", payload, { state: "failed", settledAt: "t", failed }).fact,
    { ...ref, event: "ci_failed", sha: "abcdef1", failed: failed.slice(0, 10), more: 2 });
  assert.deepEqual(said("pull_request", { action: "closed", pull_request: { ...pull, merged: true },
    sender: { login: "xmatrix-connector[bot]" } }).fact, { ...ref, event: "merged", title: "Fix it" });
  assert.deepEqual(said("pull_request", { action: "closed", pull_request: pull, sender: { login: "yiming" } }).fact,
    { ...ref, event: "closed", title: "Fix it", actor: "yiming" });
  assert.deepEqual(said("issue_comment", { action: "created", issue: pull, sender: { login: "yiming" },
    comment: { body: "Why?", user: { login: "yiming" }, html_url: "https://github.com/acme/app/pull/7#c1" } }).fact,
  { ...ref, event: "commented", actor: "yiming", words: "Why?", commentUrl: "https://github.com/acme/app/pull/7#c1" });
  assert.deepEqual(said("pull_request_review", { action: "submitted", pull_request: pull, sender: { login: "codex" },
    review: { state: "CHANGES_REQUESTED", body: "Handle the empty case.", user: { login: "codex" } } }).fact,
  { ...ref, event: "reviewed", actor: "codex", verdict: "changes requested", words: "Handle the empty case." });
});

function harness({ routes, verdict = { state: "passed", failed: [], settledAt: "2026-10-08T22:00:00Z" },
  features = ["pulls", "comments", "reviews", "checks"], repositoryFeatures = ["commits"],
  delegatedSpaces = ["space-1"] } = {}) {
  const { blocks, upserted, upsertFact, appended, woken, append } = createInMemoryGitHubFactStore();
  const commands = [];
  const verdicts = [];
  const delegations = [];
  return {
    appended, upserted, blocks, woken, commands, verdicts, delegations,
    dependencies: {
      /* Whether the Space's linking administrator administers the repository now. */
      delegated: async (_env, input) => { delegations.push(input); return delegatedSpaces.includes(input.spaceId); },
      exposure: { channel: async () => ({ id: "channel-1", spaceId: "space-1", mode: "closed" }),
        openParticipation: async () => false },
      /* The route read answers by source and feature (githubSubscriptionRoutes). */
      resolveRoutes: async (_env, installationId, sourceRefs, feature) => routes.filter((route) =>
        installationId === "42" && sourceRefs.includes(route.sourceRef) &&
        (route.sourceKind === "issue" ? features : repositoryFeatures).includes(feature)),
      append,
      upsertFact,
      checkVerdict: async (...args) => {
        verdicts.push(args.slice(1));
        return verdict;
      },
      command: async (_env, kind, input) => { commands.push({ kind, input }); },
    },
  };
}

const issueRoute = { relationId: "imported-pull-request-relation", installationId: "42", sourceRef: "github:issue:acme/app#7", sourceKind: "issue",
  createdAt: "2026-10-08T22:00:00.000Z",
  spaceId: "space-1", channelId: "channel-1", connectionId: "connection-1", authorityRootUserId: "user-1" };
const base = { installation: { id: 42 }, repository: { name: "app", owner: { login: "acme" }, private: true } };

// Code scanning used to be dropped before route lookup, so a security-only
// subscription could never wake its Agent when a new alert appeared.
test("code scanning reaches its subscribed Channel and wakes its Agent through the existing event boundary", async () => {
  const route = { ...issueRoute, sourceRef: "github:repo:acme/app", sourceKind: "repository" };
  const input = { env: {}, event: "code_scanning_alert", delivery: "security-delivery", payload: {
    ...base, action: "created", alert: { number: 97 } } };
  const h = harness({ routes: [route], repositoryFeatures: ["code-scanning"] });
  assert.equal((await dispatchProductGitHubWebhook(input, h.dependencies)).delivered, 1);
  assert.equal(h.appended[0].appAuthorId, "github");
  assert.equal(h.appended[0].body,
    "GitHub code scanning alert [acme/app#97](https://github.com/acme/app/security/code-scanning/97): created.");
  assert.equal(h.woken[0].sourceMessageId, h.appended[0].messageId);
  await dispatchProductGitHubWebhook(input, h.dependencies);
  assert.equal(h.appended[0].messageId, h.appended[1].messageId, "redelivery retains the durable append's identity");
  for (const options of [{ repositoryFeatures: ["commits"] }, { delegatedSpaces: [] }]) {
    const denied = harness({ routes: [route], repositoryFeatures: ["code-scanning"], ...options });
    assert.equal((await dispatchProductGitHubWebhook(input, denied.dependencies)).delivered, 0);
    assert.equal(denied.woken.length, 0);
  }
  const foreign = harness({ routes: [route], repositoryFeatures: ["code-scanning"] });
  assert.equal((await dispatchProductGitHubWebhook({ ...input, payload: { ...input.payload, installation: { id: 43 } } },
    foreign.dependencies)).delivered, 0);
});

// A Space whose GitHub link no administrator of this repository stands behind
// now (a repository added to the installation later, or one its linker no
// longer administers) takes nothing from the delivery; another Space linking
// the same installation still does. Each Space is asked once per delivery.
test("a delivery reaches only the Spaces whose linking administrator administers the repository", async () => {
  const repositoryRoute = { ...issueRoute, relationId: "repository", sourceRef: "github:repo:acme/app",
    sourceKind: "repository" };
  const other = { ...repositoryRoute, relationId: "other", spaceId: "space-2", channelId: "channel-2",
    authorityRootUserId: "user-2" };
  const second = { ...repositoryRoute, relationId: "second", channelId: "channel-3" };
  const h = harness({ routes: [repositoryRoute, other, second], delegatedSpaces: ["space-1"] });
  const payload = { ...base, ref: "refs/heads/main", commits: [{ id: "abcdef1234567", message: "change" }] };
  await dispatchProductGitHubWebhook({ env: {}, event: "push", delivery: "d-delegation", payload }, h.dependencies);
  assert.deepEqual(h.appended.map((message) => message.channelId).sort(), ["channel-1", "channel-3"]);
  assert.deepEqual(h.delegations.map((input) => input.spaceId).sort(), ["space-1", "space-2"]);
  assert.deepEqual(h.delegations.find((input) => input.spaceId === "space-2"),
    { spaceId: "space-2", actorUserId: "user-2", installationId: "42", owner: "acme", repo: "app" });
});

test("a settled verdict updates the single PR block in place and wakes subscribers", async () => {
  const h = harness({ routes: [issueRoute] });
  const payload = { ...base, action: "completed",
    check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } };
  const first = await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-1", payload },
    h.dependencies);
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-2", payload }, h.dependencies);
  assert.equal(first.delivered, 1);
  assert.deepEqual(h.verdicts[0], ["42", "acme", "app", "abcdef1234567", 7]);
  assert.equal(h.appended.length, 0, "CI pass edits the single PR block in place without appending a new row");
  assert.equal(h.upserted[0].messageId, "app:github:pr:acme/app#7:channel-1");
  assert.equal(h.upserted[0].mode, "appended");
  assert.equal(h.upserted[1].mode, "unchanged", "two suites' deliveries of one settling are idempotent");
  assert.deepEqual(h.upserted[0].outcome.appMetadata.xmatrixGitHubPullRequest, {
    repository: "acme/app",
    number: 7,
    url: "https://github.com/acme/app/pull/7",
    event: "status",
    state: "ci_passed",
    latestCi: { sha: "abcdef1", state: "passed", settledAt: "2026-10-08T22:00:00Z" },
    lastCiState: "passed",
  });
  assert.equal(h.woken[0].channelId, "channel-1");
  assert.equal(h.woken[0].sourceMessageId, h.upserted[0].messageId);
  assert.equal(h.commands.length, 0);
});

test("a pending verdict and an unsubscribed pull request say nothing", async () => {
  const pending = harness({ routes: [issueRoute], verdict: { state: "pending" } });
  const payload = { ...base, action: "completed",
    check_suite: { head_sha: "abc", pull_requests: [{ number: 7 }] } };
  assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-1", payload },
    pending.dependencies)).delivered, 0);
  const other = harness({ routes: [issueRoute] });
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-1", payload: { ...payload,
    check_suite: { head_sha: "abc", pull_requests: [{ number: 8 }] } } }, other.dependencies);
  assert.equal(other.verdicts.length, 0, "no subscribed pull request, no GitHub read");
  assert.equal(other.appended.length + pending.appended.length + pending.woken.length, 0);
});

test("closing the pull request updates its block in place and ends its subscription, waking only when another actor closed it", async () => {
  for (const [sender, wakeCount] of [["yiming", 1], ["opener", 0]]) {
    const h = harness({ routes: [issueRoute] });
    await dispatchProductGitHubWebhook({ env: {}, event: "pull_request", delivery: "d-9", payload: { ...base,
      action: "closed", pull_request: { ...pull, merged: true }, sender: { login: sender } } }, h.dependencies);
    assert.equal(h.upserted.length, 1, sender);
    assert.equal(h.upserted[0].outcome.appMetadata.xmatrixGitHubPullRequest.state, "merged", sender);
    assert.equal(h.woken.length, wakeCount, sender);
    assert.deepEqual(h.commands.map(({ kind, input }) => [kind, input.relationId, input.principal.id]),
      [["remove-relation", "imported-pull-request-relation", "user-1"]], sender);
  }
});

test("a repository subscription in the same delivery keeps posting what it always did", async () => {
  const repositoryRoute = { ...issueRoute, sourceRef: "github:repo:acme/app", sourceKind: "repository",
    channelId: "channel-2" };
  const h = harness({ routes: [issueRoute, repositoryRoute], repositoryFeatures: ["pulls"] });
  await dispatchProductGitHubWebhook({ env: {}, event: "pull_request", delivery: "d-3", payload: { ...base,
    action: "opened", pull_request: pull, sender: { login: "opener" } } }, h.dependencies);
  assert.deepEqual(h.appended.map((entry) => entry.channelId), ["channel-2"],
    "the repository's Channel hears it opened; the pull request's own conversation already knows");
  assert.match(h.appended[0].body, /opener opened pull request/u);
});

test("a subscription without the event's feature is not delivered", async () => {
  const h = harness({ routes: [issueRoute], features: ["pulls"] });
  await dispatchProductGitHubWebhook({ env: {}, event: "issue_comment", delivery: "d-4", payload: { ...base,
    action: "created", issue: pull, comment: { body: "hi", user: { login: "yiming" } },
    sender: { login: "yiming" } } }, h.dependencies);
  assert.equal(h.appended.length, 0);
});

test("a pull request is subscribed only through the Space's connection that reaches it", async () => {
  const commands = [];
  const input = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1",
    repository: "Acme/App", number: 7, commandId: "activity:r-1" };
  const connection = { id: "space-1:github", status: "configured" };
  const announced = [];
  const deps = (overrides) => ({ findConnection: async () => connection, installationFor: async () => "42",
    command: async (_env, kind, value) => { commands.push({ kind, value }); },
    pullRequestTitle: async () => "Reload on reconnect",
    announce: async (_env, channelId, value) => { announced.push({ channelId, ...value }); }, ...overrides });
  assert.equal(await subscribeConversationToPullRequest({}, input, deps()), true);
  // GitHub says it follows the pull request here, as context: nobody is woken or left unread by it.
  assert.equal(announced.length, 1);
  assert.equal(announced[0].appAuthorId, "github");
  assert.equal(announced[0].messageId, "app:github:pr:acme/app#7:channel-1");
  assert.deepEqual(announced[0].residual, { appMetadata: { xmatrixProvenance: "activity", xmatrixGitHubPullRequest: {
    repository: "Acme/App", number: 7, url: "https://github.com/Acme/App/pull/7", event: "status", state: "open",
    title: "Reload on reconnect" } } });
  assert.deepEqual(commands[0], { kind: "put-relation", value: {
    commandId: "product:github-pull-request:activity:r-1", connectionId: "space-1:github",
    channelId: "channel-1", sourceKind: "issue", sourceRef: "github:issue:acme/app#7",
    features: ["pulls", "comments", "reviews", "checks"], principal: { kind: "user", id: "user-1" } } });
  assert.equal(await subscribeConversationToPullRequest({}, input, deps({ findConnection: async () => null })), false);
  assert.equal(await subscribeConversationToPullRequest({}, input, deps({
    installationFor: async () => { throw new Error("github_installation_not_linked_to_space"); } })), false);
  assert.equal(commands.length, 1);
  assert.equal(announced.length, 1, "nothing is announced for a pull request that is not followed");
  // A title GitHub cannot give now does not stop the subscription: the pull request is named by number.
  assert.equal(await subscribeConversationToPullRequest({}, input, deps({
    pullRequestTitle: async () => { throw new Error("github_not_found"); } })), true);
  assert.deepEqual(announced[1].residual.appMetadata.xmatrixGitHubPullRequest, {
    repository: "Acme/App", number: 7, url: "https://github.com/Acme/App/pull/7", event: "status", state: "open" });
});

test("a subscription made before its issue existed named an earlier issue and hears nothing", async () => {
  const stale = { ...issueRoute, createdAt: "2026-06-19T08:36:35.989Z" };
  const h = harness({ routes: [stale] });
  const payload = { ...base, action: "created", sender: { login: "yiming" },
    issue: { ...pull, created_at: "2026-10-08T21:00:00Z" }, comment: { body: "hi", user: { login: "yiming" } } };
  await dispatchProductGitHubWebhook({ env: {}, event: "issue_comment", delivery: "d-5", payload }, h.dependencies);
  assert.equal(h.appended.length, 0);
  const current = harness({ routes: [issueRoute] });
  await dispatchProductGitHubWebhook({ env: {}, event: "issue_comment", delivery: "d-5", payload },
    current.dependencies);
  assert.equal(current.appended.length, 1);
});

test("a GitHub outage while reading a settled verdict is replayed once, then the delivery is refused", async () => {
  const logged = [];
  const original = console.error;
  console.error = (...args) => { logged.push(args); };
  const payload = { ...base, action: "completed",
    check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } };
  try {
    const recovered = harness({ routes: [issueRoute, { ...issueRoute, channelId: "channel-2" }] });
    let reads = 0;
    recovered.dependencies.checkVerdict = async (...args) => {
      recovered.verdicts.push(args.slice(1));
      reads += 1;
      if (reads === 1) throw new Error("github_api_429");
      return { state: "passed", failed: [], settledAt: "2026-10-08T22:00:00Z" };
    };
    const result = await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-outage", payload },
      recovered.dependencies);
    assert.equal(result.delivered, 2);
    assert.equal(reads, 2, "the shared read is replayed once, not once per Channel");
    assert.match(recovered.upserted[0].outcome.body, /CI \(abcdef1\): 通过/u);
    assert.equal(logged.length, 0);

    const refused = harness({ routes: [issueRoute] });
    let refusedReads = 0;
    refused.dependencies.checkVerdict = async () => {
      refusedReads += 1;
      throw new Error("github_api_502");
    };
    await assert.rejects(() => dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-down", payload },
      refused.dependencies), (error) => error instanceof ServiceUnavailable
        && error.code === "github_check_verdict_unavailable" && error.status === 503 && error.retryable === true);
    assert.equal(refusedReads, 2);
    assert.equal(refused.appended.length, 0, "a refused delivery has not posted the verdict");
    assert.equal(logged.length, 0);

    const broken = harness({ routes: [issueRoute] });
    broken.dependencies.checkVerdict = async () => { throw new Error("github_installation_token_missing"); };
    assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-broken", payload },
      broken.dependencies)).delivered, 0);
    assert.equal(logged.length, 1, "a failure that is not GitHub's answer stays a Hub error");
    assert.equal(logged[0][1].error, "github_installation_token_missing");
  } finally {
    console.error = original;
  }
});

test("an installation that lost the repository is GitHub's answer, not a Hub error (XMATRIX-HUB-AJ)", async () => {
  const payload = { ...base, action: "completed",
    check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } };
  for (const status of [403, 404]) {
    const missing = harness({ routes: [issueRoute] });
    let reads = 0;
    missing.dependencies.checkVerdict = async () => { reads += 1; throw new Error(`github_api_${status}`); };
    const logged = await capturingConsole(async () => {
      assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-missing", payload },
        missing.dependencies)).delivered, 0);
    });
    assert.equal(reads, 1, "an access answer is not replayed");
    assert.equal(missing.appended.length, 0);
    assert.equal(logged.error.length, 0);
    assert.deepEqual(logged.warn.map(([message, detail]) => [message, detail.error]),
      [["GitHub check verdict failed", `github_api_${status}`]]);
  }
});

test("a 403 carrying GitHub's rate-limit evidence is read as the 429 outage it is (XMATRIX-HUB-AJ)", async () => {
  const env = { ...await githubAppEnv(), GITHUB_API_BASE_URL: "https://api.github.test" };
  for (const [limited, headers, body] of [
    [true, { "x-ratelimit-remaining": "0" }, { message: "API rate limit exceeded for installation ID 777." }],
    [true, { "retry-after": "60" }, { message: "forbidden" }],
    [true, {}, { message: "You have exceeded a secondary rate limit. Please wait a few minutes before you try again." }],
    [false, { "x-ratelimit-remaining": "4999" }, { message: "Resource not accessible by integration" }],
  ]) {
    const github = stubGitHubFetch(call => call.url.includes("/access_tokens")
      ? jsonResponse({ token: "ghs_scoped", permissions: { checks: "read", pull_requests: "read" } })
      : new Response(JSON.stringify(body), { status: 403, headers: { "content-type": "application/json", ...headers } }));
    try {
      await assert.rejects(githubCommitCheckVerdict(env, "777", "acme", "app", "abcdef1234567", 7),
        error => error.message === (limited ? "github_api_429" : "github_api_403"));
    } finally {
      github.restore();
    }
  }
});

test("two pull requests sharing a commit retain separate head checks and share each read across Channels", async () => {
  const h = harness({ routes: [issueRoute, { ...issueRoute, channelId: "channel-2" },
    { ...issueRoute, sourceRef: "github:issue:acme/app#8", channelId: "channel-3" }] });
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-shared", payload: {
    ...base, action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{number:7},{number:8}] },
  } }, h.dependencies);
  assert.deepEqual(h.verdicts.map(args=>args.at(-1)).sort(), [7, 8]);
  assert.deepEqual(h.upserted.map(entry=>entry.channelId).sort(), ["channel-1", "channel-2", "channel-3"]);
});

test("an Agent asking for a pull request's subscription is told whether it is subscribed now", async () => {
  const commands = [];
  const input = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1",
    url: "https://github.com/Acme/App/pull/7", commandId: "product:pull-request-subscribe:r-1" };
  const connection = { id: "space-1:github", status: "configured" };
  const deps = (overrides) => ({ findConnection: async () => connection, installationFor: async () => "42",
    pullRequestOpen: async () => true,
    command: async (_env, kind, value) => { commands.push({ kind, value }); }, ...overrides });
  const subscription = async (overrides, url = input.url) =>
    (await subscribeRunToPullRequest({}, { ...input, url }, deps(overrides))).subscription;
  assert.deepEqual(await subscribeRunToPullRequest({}, input, deps()),
    { repository: "Acme/App", number: 7, subscription: "subscribed", blockMessageId: "app:github:pr:acme/app#7:channel-1" });
  assert.equal(commands[0].value.sourceRef, "github:issue:acme/app#7");
  assert.deepEqual(commands[0].value.principal, { kind: "user", id: "user-1" });
  // A closed pull request would never be unsubscribed, and one that cannot be read is not reached.
  assert.equal(await subscription({ pullRequestOpen: async () => false }), "closed");
  assert.equal(await subscription({ pullRequestOpen: async () => { throw new Error("github_not_found"); } }),
    "unreachable");
  assert.equal(await subscription({ findConnection: async () => null }), "unreachable");
  assert.equal(commands.length, 1);
  await assert.rejects(subscription({}, "https://github.com/Acme/App/issues/7"), /pull_request_url/u);
});

test("pull request subscriptions store upfront placement anchors and forward them to initial & webhook fact blocks", async () => {
  const commands = [];
  const upserts = [];
  const connection = { id: "space-1:github", status: "configured" };
  const result = await subscribeRunToPullRequest({}, {
    spaceId: "space-1",
    channelId: "channel-1",
    ownerUserId: "user-1",
    url: "https://github.com/Acme/App/pull/7",
    commandId: "product:pull-request-subscribe:r-anchor",
    underMessageId: "block-work-1",
  }, {
    findConnection: async () => connection,
    installationFor: async () => "42",
    pullRequestOpen: async () => true,
    pullRequestTitle: async () => "Anchor test",
    command: async (_env, kind, value) => { commands.push({ kind, value }); },
    upsertFact: async (_env, input) => {
      upserts.push(input);
      return { ok: true, mode: "appended", messageId: input.messageId, outcome: input.merge(undefined), wokenLiveInstanceIds: [] };
    },
  });
  assert.deepEqual(result, {
    repository: "Acme/App",
    number: 7,
    subscription: "subscribed",
    blockMessageId: "app:github:pr:acme/app#7:channel-1",
    underMessageId: "block-work-1",
  });
  assert.ok(commands[0].value.features.includes("anchor:under:block-work-1"));
  assert.equal(upserts[0].underMessageId, "block-work-1");

  // Webhook delivery carrying the stored anchor token passes it to upsertFact too.
  const h = harness({ routes: [{ ...issueRoute, features: commands[0].value.features }] });
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-anchor", payload: {
    ...base, action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] },
  } }, h.dependencies);
  assert.equal(h.upserted[0].underMessageId, "block-work-1");
});

test("PR ci_running records earliest startedAt per SHA and preserves it when CI settles", async () => {
  const h = harness({ routes: [issueRoute] });
  await dispatchProductGitHubWebhook({
    env: {},
    event: "check_suite",
    delivery: "d-run-1",
    payload: {
      ...base,
      action: "requested",
      check_suite: {
        head_sha: "fbefdcd1234567",
        created_at: "2026-12-12T20:58:00Z",
        pull_requests: [{ number: 7 }],
      },
    },
  }, h.dependencies);
  assert.deepEqual(h.upserted[0].outcome.appMetadata.xmatrixGitHubPullRequest.latestCi, {
    sha: "fbefdcd",
    state: "running",
    startedAt: "2026-12-12T20:58:00Z",
  });

  // A later check_suite.requested for the same SHA keeps the earliest startedAt (unchanged).
  await dispatchProductGitHubWebhook({
    env: {},
    event: "check_suite",
    delivery: "d-run-2",
    payload: {
      ...base,
      action: "requested",
      check_suite: {
        head_sha: "fbefdcd1234567",
        created_at: "2026-12-12T20:58:25Z",
        pull_requests: [{ number: 7 }],
      },
    },
  }, h.dependencies);
  assert.equal(h.upserted[1].mode, "unchanged");
  assert.equal(
    h.upserted[1].outcome.appMetadata.xmatrixGitHubPullRequest.latestCi.startedAt,
    "2026-12-12T20:58:00Z",
  );

  // Settling on the same SHA preserves startedAt alongside settledAt.
  await dispatchProductGitHubWebhook({
    env: {},
    event: "check_suite",
    delivery: "d-done",
    payload: {
      ...base,
      action: "completed",
      check_suite: {
        head_sha: "fbefdcd1234567",
        pull_requests: [{ number: 7 }],
      },
    },
  }, h.dependencies);
  assert.deepEqual(h.upserted[2].outcome.appMetadata.xmatrixGitHubPullRequest.latestCi, {
    sha: "fbefdcd",
    state: "passed",
    startedAt: "2026-12-12T20:58:00Z",
    settledAt: "2026-10-08T22:00:00Z",
  });
});
