import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { Hono } from "hono";
import {
  EVENT_CARD_METADATA_KEY,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY,
  plainRecord,
} from "@xmatrix/protocol";
const protocol = {
  EVENT_CARD_METADATA_KEY,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY,
  plainRecord,
};
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { PostgresAppRepository } from "@xmatrix/db";

import { getAppConnectorProvider, githubCommitCheckVerdict, githubRepositoryDelegated } from "../src/app-connectors.ts";
import { appCommand, upsertAppConnection } from "../src/apps.ts";
import { actionRefusal } from "../src/connectors/connector-commands.ts";
import * as deliveryProof from "../src/connectors/delivery-proof.ts";
import { ServiceUnavailable } from "../src/error-contract.ts";
import { channelMayCarryPrivateGitHubContent } from "../src/github-channel-exposure.ts";
import { preReviewConversationMode } from "../src/github-pre-review.ts";
import {
  githubIssueSourceRef,
  githubPullRequestEventMessage,
  githubWebhookIssueNumbers,
  pullRequestSubscriptionFailure,
  reportPullRequestSubscriptionFailure,
  subscribeConversationToPullRequest,
  subscribeRunToPullRequest,
} from "../src/github-pull-request-subscription.ts";
import { SubscribedSourcesIndex } from "../src/github-subscribed-sources.ts";
import {
  githubDeliveryExcepted,
  githubFeatureForWebhookEvent,
  githubRepositoryIsPublic,
  githubSubscriptionExceptions,
  githubSubscriptionSelectionFromCommand,
  githubWebhookMessageBody,
  githubWebhookRepositoryIdentity,
  nextGitHubRepositoryFeatures,
} from "../src/github-subscription-domain.ts";
import { resolveGitHubSubscriptionRoutes } from "../src/github-subscription-route-directory.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { capturingConsole } from "./support/capturing-console.mjs";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";
import { GITHUB_LINKER, githubAppEnv, githubConnection, jsonResponse, stubGitHubFetch, stubGitHubInstallation } from "./support/github-app.mjs";
import { createGitHubWebhookHarness, GITHUB_WEBHOOK_BASE, makeGitHubRoute } from "./support/github-contract-harness.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";
import { forAll } from "./support/property.mjs";

const APP_ENV = await githubAppEnv();
const repository = { owner: "acme", repo: "app", url: "https://github.com/acme/app" };
const pull = { number: 7, title: "Fix it", html_url: "https://github.com/acme/app/pull/7", user: { login: "Opener" } };
const issueRoute = makeGitHubRoute({ relationId: "imported-pull-request-relation" });
const said = (event, payload, verdict) =>
  githubPullRequestEventMessage({ event, payload, repository, number: 7, ...(verdict ? { verdict } : {}) });
const exposureReader = ({ mode = "open", spaceId = "space-1", openParticipation = true, channelError, spaceError } = {}) => ({
  channel: async () => {
    if (channelError) throw new Error("channel read failed");
    return { id: "channel-1", spaceId, mode };
  },
  openParticipation: async () => {
    if (spaceError) throw new Error("governance read failed");
    return openParticipation;
  },
});

test("subscription failure reports keep class/code without prose and workflow cleanup captures bounded DB evidence (HUB-HP)", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  let attempts = 0;
  const database = createDiagnosticDatabase({
    connectionString: "postgres://fixture", shardId: "shard-0",
    clientFactory: () => ({ connect: async () => {}, end: async () => {}, async query(input) {
      if (typeof input === "object") {
        attempts += 1;
        throw Object.assign(new Error("private text"), { code: "08006" });
      }
      return { rows: [] };
    } }),
  });
  await new PostgresAppRepository(database).command(
    { commandId: "private-command", relationId: "private-id", principal: { kind: "user", id: "private-user" } },
    "remove-relation",
  ).catch((error) => reportPullRequestSubscriptionFailure("workflow_end", error));
  assert.equal(attempts, 2);
  await sendErrorReports();
  const [event] = exceptionEvents(envelopes);
  assert.deepEqual(JSON.parse(event.extra.database_failure_attempts).map((a) => [a.code, a.queryName]),
    [["08006", "app_replay_read_v1"], ["08006", "app_replay_read_v1"]]);
  assert.doesNotMatch(JSON.stringify(event.extra), /private|SELECT/u);

  const structured = Object.assign(new Error("Channel not found"), { name: "AppControlError", code: "channel_not_found", status: 404 });
  const reported = pullRequestSubscriptionFailure(structured, "pull_end");
  assert.equal(reported.name, "PullRequestSubscriptionFailure");
  assert.equal(reported.cause, structured);
  assert.equal(reported.message, "Pull request subscription failed event=pull_end errorClass=AppControlError code=channel_not_found status=404");
  assert.equal(pullRequestSubscriptionFailure(Object.assign(new Error("prose"), { code: "not a code", status: 12.5 }), "workflow_end").message,
    "Pull request subscription failed event=workflow_end errorClass=Error");
  assert.match(pullRequestSubscriptionFailure(Object.assign(new Error("slots"), { code: "53300" }), "subscribe").message, /code=53300/u);
});

test("PR event formatting, issue number extraction, and structured facts cover merges, reviews, comments, and CI verdicts", () => {
  assert.deepEqual(githubWebhookIssueNumbers("pull_request", { pull_request: pull }), [7]);
  assert.deepEqual(githubWebhookIssueNumbers("pull_request_review", { pull_request: pull }), [7]);
  assert.deepEqual(githubWebhookIssueNumbers("issue_comment", { issue: { number: 9 } }), [9]);
  assert.deepEqual(githubWebhookIssueNumbers("check_suite", { check_suite: { pull_requests: [{ number: 7 }, { number: 8 }, { number: 7 }, { number: "x" }] } }), [7, 8]);
  assert.deepEqual(githubWebhookIssueNumbers("check_suite", { check_suite: {} }), []);
  assert.equal(githubIssueSourceRef("Acme/App", 7), "github:issue:acme/app#7");

  const ref = { repository: "acme/app", number: 7, url: "https://github.com/acme/app/pull/7" };
  assert.equal(said("pull_request", { action: "closed", pull_request: { ...pull, merged: true }, sender: { login: "yiming" } }).body,
    "yiming merged pull request [acme/app#7](https://github.com/acme/app/pull/7): Fix it");
  assert.deepEqual(said("pull_request", { action: "closed", pull_request: { ...pull, merged: true }, sender: { login: "xmatrix-connector[bot]" } }),
    { body: "Merged [acme/app#7](https://github.com/acme/app/pull/7): Fix it", fact: { ...ref, event: "merged", title: "Fix it" } });
  assert.equal(said("pull_request", { action: "closed", pull_request: pull, sender: { login: "xmatrix-connector[bot]" } }).body,
    "Closed [acme/app#7](https://github.com/acme/app/pull/7): Fix it");
  assert.equal(said("pull_request", { action: "closed", pull_request: { ...pull, title: "", merged: true }, sender: { login: "xmatrix-connector[bot]" } }).body,
    "Merged [acme/app#7](https://github.com/acme/app/pull/7)");
  assert.deepEqual(said("pull_request", { action: "closed", pull_request: pull, sender: { login: "yiming" } }).fact,
    { ...ref, event: "closed", title: "Fix it", actor: "yiming" });
  assert.equal(said("pull_request", { action: "closed", pull_request: { ...pull, merged: true }, sender: { login: "opener" } }), undefined);
  assert.equal(said("pull_request", { action: "synchronize", pull_request: pull, sender: { login: "x" } }), undefined);

  const review = said("pull_request_review", {
    action: "submitted", pull_request: pull, sender: { login: "codex" },
    review: { state: "CHANGES_REQUESTED", body: "Handle empty.", user: { login: "codex" } },
  });
  assert.deepEqual(review, {
    body: "codex changes requested [acme/app#7](https://github.com/acme/app/pull/7)\n\nHandle empty.",
    fact: { ...ref, event: "reviewed", actor: "codex", verdict: "changes requested", words: "Handle empty." },
  });
  assert.equal(said("pull_request_review", { action: "submitted", pull_request: pull, sender: { login: "Opener" }, review: { state: "COMMENTED", user: { login: "Opener" } } }), undefined);

  const comment = said("issue_comment", {
    action: "created", issue: pull, sender: { login: "yiming" },
    comment: { body: "Why?", user: { login: "yiming" }, html_url: "https://github.com/acme/app/pull/7#c1" },
  });
  assert.deepEqual(comment.fact, { ...ref, event: "commented", actor: "yiming", words: "Why?", commentUrl: "https://github.com/acme/app/pull/7#c1" });
  assert.match(comment.body, /^yiming commented on \[acme\/app#7\].*\(\[comment\]\(https:\/\/github\.com\/acme\/app\/pull\/7#c1\)\)\n\nWhy\?$/u);
  assert.equal(said("issue_comment", { action: "created", issue: pull, comment: { body: "done", user: { login: "opener" } } }), undefined);
  assert.equal(said("issue_comment", { action: "edited", issue: pull, comment: { body: "x", user: { login: "yiming" } } }), undefined);

  const ciPayload = { action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } };
  assert.equal(said("check_suite", ciPayload), undefined);
  assert.equal(said("check_suite", ciPayload, { state: "pending" }), undefined);
  assert.equal(said("check_run", { action: "completed" }, { state: "passed", failed: [], settledAt: "t" }), undefined);
  assert.deepEqual(said("check_suite", ciPayload, { state: "passed", failed: [], settledAt: "t" }), {
    body: "CI passed on [acme/app#7](https://github.com/acme/app/pull/7) at abcdef1.",
    fact: { ...ref, event: "ci_passed", sha: "abcdef1" },
  });
  const failed12 = Array.from({ length: 12 }, (_, i) => ({ name: `check-${i}` }));
  assert.deepEqual(said("check_suite", ciPayload, { state: "failed", settledAt: "t", failed: failed12 }).fact,
    { ...ref, event: "ci_failed", sha: "abcdef1", failed: failed12.slice(0, 10), more: 2 });
  assert.equal(said("check_suite", ciPayload, { state: "failed", settledAt: "t",
    failed: [{ name: "hub", url: "https://github.com/acme/app/runs/1" }, { name: "web" }] }).body,
  "CI failed on [acme/app#7](https://github.com/acme/app/pull/7) at abcdef1: [hub](https://github.com/acme/app/runs/1), web.");
});

test("githubCommitCheckVerdict settles only on complete, non-empty, head-matching suites and ignores empty pull_request_target startup_failure", async () => {
  const sha = "abcdef1234567890";
  const completed = { status: "completed", latest_check_runs_count: 1, updated_at: "2026-10-10T04:28:48Z", app: { slug: "github-actions" } };
  const check = async ({ head = sha, suites = [completed], runs = [{ name: "scan", status: "completed", conclusion: "success" }], total = suites.length, runTotal = runs.length, workflowRuns } = {}) => {
    const github = stubGitHubInstallation({ checks: "read", pull_requests: "read", metadata: "read" }, (call) => {
      if (call.url.endsWith("/pulls/7")) return jsonResponse({ head: { sha: head } });
      if (call.url.includes("/check-suites?")) return jsonResponse({ total_count: total, check_suites: suites });
      if (call.url.includes("/actions/runs?check_suite_id=999") && workflowRuns) return jsonResponse({ workflow_runs: workflowRuns });
      if (call.url.includes("/check-runs?")) return jsonResponse({ total_count: runTotal, check_runs: runs });
      return jsonResponse({}, 404);
    });
    try { return await githubCommitCheckVerdict(APP_ENV, "777", "LambdaLabsHQ", "xmatrix", sha, 7); } finally { github.restore(); }
  };

  const cases = [
    [{ suites: [completed, { status: "queued", latest_check_runs_count: 0, app: { slug: "github-actions" } }] }, { state: "pending" }],
    [{ head: "new-head" }, { state: "pending" }],
    [{ total: 101 }, { state: "pending" }],
    [{ runTotal: 101 }, { state: "pending" }],
    [{ suites: [completed, { status: "queued", latest_check_runs_count: 0, app: { slug: "xmatrix-connector" } }] }, { state: "passed", failed: [], settledAt: completed.updated_at }],
    [{ runs: [{ name: "CI", status: "in_progress", conclusion: null }] }, { state: "pending" }],
    [{ runs: [{ name: "CI", status: "completed", conclusion: null }] }, { state: "pending" }],
    [{ runs: [{ name: "close", status: "completed", conclusion: "skipped" }] }, { state: "pending" }],
    [{ runs: [{ name: "close", status: "completed", conclusion: "neutral" }] }, { state: "pending" }],
    [{ runs: [{ name: "close", status: "completed", conclusion: "skipped" }, { name: "ci", status: "completed", conclusion: "success" }] }, { state: "passed", failed: [], settledAt: completed.updated_at }],
    [{ runs: [{ name: "CI", status: "completed", conclusion: "failure", html_url: "https://github.com/acme/app/actions/runs/1" }] },
      { state: "failed", failed: [{ name: "CI", url: "https://github.com/acme/app/actions/runs/1" }], settledAt: completed.updated_at }],
    [{ suites: [completed, { status: "completed", conclusion: "cancelled", latest_check_runs_count: 0, updated_at: completed.updated_at, app: { slug: "github-actions" } }] },
      { state: "failed", failed: [{ name: "GitHub Actions" }], settledAt: completed.updated_at }],
    [{ suites: [completed, { id: 999, status: "completed", conclusion: "startup_failure", latest_check_runs_count: 0, updated_at: completed.updated_at, app: { slug: "github-actions" } }],
      runs: [{ name: "CI", status: "completed", conclusion: "success" }],
      workflowRuns: [{ name: "Close external PRs", event: "pull_request_target", html_url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/999" }] },
    { state: "passed", failed: [], settledAt: completed.updated_at }],
  ];
  for (const [opts, expected] of cases) assert.deepEqual(await check(opts), expected);

  // Rate-limit 403 maps to github_api_429; plain 403 stays github_api_403.
  const rateEnv = { ...APP_ENV, GITHUB_API_BASE_URL: "https://api.github.test" };
  for (const [limited, headers, body] of [
    [true, { "x-ratelimit-remaining": "0" }, { message: "API rate limit exceeded for installation ID 777." }],
    [true, { "retry-after": "60" }, { message: "forbidden" }],
    [true, {}, { message: "You have exceeded a secondary rate limit. Please wait a few minutes before you try again." }],
    [false, { "x-ratelimit-remaining": "4999" }, { message: "Resource not accessible by integration" }],
  ]) {
    const github = stubGitHubFetch((call) => call.url.includes("/access_tokens")
      ? jsonResponse({ token: "ghs_scoped", permissions: { checks: "read", pull_requests: "read" } })
      : new Response(JSON.stringify(body), { status: 403, headers: { "content-type": "application/json", ...headers } }));
    try {
      await assert.rejects(githubCommitCheckVerdict(rateEnv, "777", "acme", "app", "abcdef1234567", 7),
        (err) => err.message === (limited ? "github_api_429" : "github_api_403"));
    } finally { github.restore(); }
  }
});

test("webhook delivery enforces code-scanning, per-Space delegation, verdict idempotency, outage retries, and stale-route filtering", async () => {
  // Code scanning delivery, redelivery idempotency, feature/delegation/installation gating.
  const repoRoute = makeGitHubRoute({ relationId: "r-repo", sourceRef: "github:repo:acme/app", sourceKind: "repository" });
  const secInput = { env: {}, event: "code_scanning_alert", delivery: "security-delivery", payload: { ...GITHUB_WEBHOOK_BASE, action: "created", alert: { number: 97 } } };
  const secH = createGitHubWebhookHarness({ routes: [repoRoute], repositoryFeatures: ["code-scanning"] });
  assert.equal((await dispatchProductGitHubWebhook(secInput, secH.dependencies)).delivered, 1);
  assert.equal(secH.appended[0].body, "GitHub code scanning alert [acme/app#97](https://github.com/acme/app/security/code-scanning/97): created.");
  assert.equal(secH.woken[0].sourceMessageId, secH.appended[0].messageId);
  await dispatchProductGitHubWebhook(secInput, secH.dependencies);
  assert.equal(secH.appended[0].messageId, secH.appended[1].messageId);
  for (const opts of [{ repositoryFeatures: ["commits"] }, { delegatedSpaces: [] }]) {
    const denied = createGitHubWebhookHarness({ routes: [repoRoute], repositoryFeatures: ["code-scanning"], ...opts });
    assert.equal((await dispatchProductGitHubWebhook(secInput, denied.dependencies)).delivered, 0);
    assert.equal(denied.woken.length, 0);
  }
  assert.equal((await dispatchProductGitHubWebhook({ ...secInput, payload: { ...secInput.payload, installation: { id: 43 } } }, secH.dependencies)).delivered, 0);

  // Per-Space delegation: checked once per Space; non-delegated Space dropped.
  const multiH = createGitHubWebhookHarness({
    routes: [
      repoRoute,
      { ...repoRoute, relationId: "other", spaceId: "space-2", channelId: "channel-2", authorityRootUserId: "user-2" },
      { ...repoRoute, relationId: "second", channelId: "channel-3" },
    ],
    repositoryFeatures: ["commits"],
    delegatedSpaces: ["space-1"],
  });
  await dispatchProductGitHubWebhook({
    env: {}, event: "push", delivery: "d-delegation",
    payload: { ...GITHUB_WEBHOOK_BASE, ref: "refs/heads/main", commits: [{ id: "abcdef1234567", message: "change" }] },
  }, multiH.dependencies);
  assert.deepEqual(multiH.appended.map((m) => m.channelId).sort(), ["channel-1", "channel-3"]);
  assert.deepEqual(multiH.delegations.find((d) => d.spaceId === "space-2"),
    { spaceId: "space-2", actorUserId: "user-2", installationId: "42", owner: "acme", repo: "app" });

  // Settled verdict idempotency, startedAt preservation, pending/unsubscribed silence, shared-commit multi-PR.
  const ciH = createGitHubWebhookHarness({ routes: [issueRoute] });
  const reqPayload = (createdAt) => ({ ...GITHUB_WEBHOOK_BASE, action: "requested", check_suite: { head_sha: "fbefdcd1234567", created_at: createdAt, pull_requests: [{ number: 7 }] } });
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-r1", payload: reqPayload("2026-12-12T20:58:00Z") }, ciH.dependencies);
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-r2", payload: reqPayload("2026-12-12T20:58:25Z") }, ciH.dependencies);
  assert.equal(ciH.upserted[1].mode, "unchanged");
  assert.equal(ciH.upserted[1].outcome.appMetadata.xmatrixGitHubPullRequest.latestCi.startedAt, "2026-12-12T20:58:00Z");
  const donePayload = { ...GITHUB_WEBHOOK_BASE, action: "completed", check_suite: { head_sha: "fbefdcd1234567", pull_requests: [{ number: 7 }] } };
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-1", payload: donePayload }, ciH.dependencies);
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-2", payload: donePayload }, ciH.dependencies);
  assert.equal(ciH.upserted[2].outcome.appMetadata.xmatrixGitHubPullRequest.latestCi.startedAt, "2026-12-12T20:58:00Z");
  assert.equal(ciH.upserted[3].mode, "unchanged");

  const pendingH = createGitHubWebhookHarness({ routes: [issueRoute], verdict: { state: "pending" } });
  assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-p", payload: donePayload }, pendingH.dependencies)).delivered, 0);
  const sharedH = createGitHubWebhookHarness({
    routes: [issueRoute, { ...issueRoute, channelId: "channel-2" }, { ...issueRoute, sourceRef: "github:issue:acme/app#8", channelId: "channel-3" }],
  });
  await dispatchProductGitHubWebhook({
    env: {}, event: "check_suite", delivery: "d-shared",
    payload: { ...GITHUB_WEBHOOK_BASE, action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }, { number: 8 }] } },
  }, sharedH.dependencies);
  assert.deepEqual(sharedH.verdicts.map((a) => a.at(-1)).sort(), [7, 8]);
  assert.deepEqual(sharedH.upserted.map((e) => e.channelId).sort(), ["channel-1", "channel-2", "channel-3"]);

  // PR close removes relation and wakes only on external actor; repo subscription still receives opened; missing feature skipped; stale route ignored.
  for (const [sender, wakes] of [["yiming", 1], ["opener", 0]]) {
    const closeH = createGitHubWebhookHarness({ routes: [issueRoute] });
    await dispatchProductGitHubWebhook({
      env: {}, event: "pull_request", delivery: "d-9",
      payload: { ...GITHUB_WEBHOOK_BASE, action: "closed", pull_request: { ...pull, merged: true }, sender: { login: sender } },
    }, closeH.dependencies);
    assert.equal(closeH.woken.length, wakes);
    assert.deepEqual(closeH.commands.map(({ kind, input }) => [kind, input.relationId]), [["remove-relation", "imported-pull-request-relation"]]);
  }
  const openH = createGitHubWebhookHarness({ routes: [issueRoute, { ...repoRoute, channelId: "channel-2" }], repositoryFeatures: ["pulls"] });
  await dispatchProductGitHubWebhook({ env: {}, event: "pull_request", delivery: "d-3", payload: { ...GITHUB_WEBHOOK_BASE, action: "opened", pull_request: pull, sender: { login: "opener" } } }, openH.dependencies);
  assert.deepEqual(openH.appended.map((e) => e.channelId), ["channel-2"]);

  const staleComment = { env: {}, event: "issue_comment", delivery: "d-5", payload: {
    ...GITHUB_WEBHOOK_BASE, action: "created", sender: { login: "yiming" },
    issue: { ...pull, created_at: "2026-10-08T21:00:00Z" }, comment: { body: "hi", user: { login: "yiming" } },
  } };
  const staleH = createGitHubWebhookHarness({ routes: [{ ...issueRoute, createdAt: "2026-06-19T08:36:35.989Z" }] });
  await dispatchProductGitHubWebhook(staleComment, staleH.dependencies);
  assert.equal(staleH.appended.length, 0);
  const noFeatureH = createGitHubWebhookHarness({ routes: [issueRoute], features: ["pulls"] });
  await dispatchProductGitHubWebhook(staleComment, noFeatureH.dependencies);
  assert.equal(noFeatureH.appended.length, 0);

  // Verdict outage retry (429 recovers, 502 throws ServiceUnavailable, 403/404 warns without retry, internal error logs error).
  const logged = await capturingConsole(async () => {
    let reads = 0;
    const rec = createGitHubWebhookHarness({
      routes: [issueRoute, { ...issueRoute, channelId: "channel-2" }],
      checkVerdict: async () => { reads += 1; if (reads === 1) throw new Error("github_api_429"); return { state: "passed", failed: [], settledAt: "2026-10-08T22:00:00Z" }; },
    });
    assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-o", payload: donePayload }, rec.dependencies)).delivered, 2);
    assert.equal(reads, 2);

    const refused = createGitHubWebhookHarness({ routes: [issueRoute], checkVerdict: async () => { throw new Error("github_api_502"); } });
    await assert.rejects(() => dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-502", payload: donePayload }, refused.dependencies),
      (err) => err instanceof ServiceUnavailable && err.code === "github_check_verdict_unavailable" && err.status === 503 && err.retryable);

    for (const status of [403, 404]) {
      let count = 0;
      const missing = createGitHubWebhookHarness({ routes: [issueRoute], checkVerdict: async () => { count += 1; throw new Error(`github_api_${status}`); } });
      assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: `d-${status}`, payload: donePayload }, missing.dependencies)).delivered, 0);
      assert.equal(count, 1);
    }

    const broken = createGitHubWebhookHarness({ routes: [issueRoute], checkVerdict: async () => { throw new Error("github_installation_token_missing"); } });
    assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-b", payload: donePayload }, broken.dependencies)).delivered, 0);
  });
  assert.deepEqual(logged.warn.map(([, d]) => d.error), ["github_api_403", "github_api_404"]);
  assert.deepEqual(logged.error.map(([, d]) => d.error), ["github_installation_token_missing"]);
});

test("subscribeConversationToPullRequest and subscribeRunToPullRequest handle connection checks, placement anchors, and closed/unreachable PRs", async () => {
  const commands = [], announced = [];
  const baseInput = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1", repository: "Acme/App", number: 7, commandId: "activity:r-1" };
  const convDeps = (over) => ({
    findConnection: async () => ({ id: "space-1:github", status: "configured" }),
    installationFor: async () => "42",
    command: async (_env, kind, value) => void commands.push({ kind, value }),
    pullRequestTitle: async () => "Reload on reconnect",
    announce: async (_env, channelId, value) => void announced.push({ channelId, ...value }),
    ...over,
  });
  assert.equal(await subscribeConversationToPullRequest({}, baseInput, convDeps()), true);
  assert.equal(announced[0].messageId, "app:github:pr:acme/app#7:channel-1");
  assert.equal(announced[0].residual.appMetadata.xmatrixGitHubPullRequest.title, "Reload on reconnect");
  assert.equal(await subscribeConversationToPullRequest({}, baseInput, convDeps({ findConnection: async () => null })), false);
  assert.equal(await subscribeConversationToPullRequest({}, baseInput, convDeps({ installationFor: async () => { throw new Error("github_installation_not_linked_to_space"); } })), false);
  assert.equal(await subscribeConversationToPullRequest({}, baseInput, convDeps({ pullRequestTitle: async () => { throw new Error("github_not_found"); } })), true);
  assert.equal(announced[1].residual.appMetadata.xmatrixGitHubPullRequest.title, undefined);

  const runCmds = [], upserts = [];
  const runInput = { spaceId: "space-1", channelId: "channel-1", ownerUserId: "user-1", url: "https://github.com/Acme/App/pull/7", commandId: "product:pull-request-subscribe:r-1", underMessageId: "block-work-1" };
  const runDeps = (over) => ({
    findConnection: async () => ({ id: "space-1:github", status: "configured" }),
    installationFor: async () => "42",
    pullRequestOpen: async () => true,
    pullRequestTitle: async () => "Anchor test",
    command: async (_env, kind, value) => void runCmds.push({ kind, value }),
    upsertFact: async (_env, input) => { upserts.push(input); return { ok: true, mode: "appended", messageId: input.messageId, outcome: input.merge(undefined), wokenLiveInstanceIds: [] }; },
    ...over,
  });
  const sub = await subscribeRunToPullRequest({}, runInput, runDeps());
  assert.deepEqual(sub, { repository: "Acme/App", number: 7, subscription: "subscribed", blockMessageId: "app:github:pr:acme/app#7:channel-1", underMessageId: "block-work-1" });
  assert.ok(runCmds[0].value.features.includes("anchor:under:block-work-1"));
  assert.equal(upserts[0].underMessageId, "block-work-1");
  const anchorH = createGitHubWebhookHarness({ routes: [{ ...issueRoute, features: runCmds[0].value.features }] });
  await dispatchProductGitHubWebhook({ env: {}, event: "check_suite", delivery: "d-a", payload: { ...GITHUB_WEBHOOK_BASE, action: "completed", check_suite: { head_sha: "abcdef1234567", pull_requests: [{ number: 7 }] } } }, anchorH.dependencies);
  assert.equal(anchorH.upserted[0].underMessageId, "block-work-1");

  assert.equal((await subscribeRunToPullRequest({}, runInput, runDeps({ pullRequestOpen: async () => false }))).subscription, "closed");
  assert.equal((await subscribeRunToPullRequest({}, runInput, runDeps({ pullRequestOpen: async () => { throw new Error("github_not_found"); } }))).subscription, "unreachable");
  assert.equal((await subscribeRunToPullRequest({}, runInput, runDeps({ findConnection: async () => null }))).subscription, "unreachable");
  await assert.rejects(subscribeRunToPullRequest({}, { ...runInput, url: "https://github.com/Acme/App/issues/7" }, runDeps()), /pull_request_url/u);
});

test("private repository exposure, pre-review mode, subscribe policy, and live code-scanning revocation fail closed", async () => {
  for (const [repo, pub] of [
    [{ private: false, visibility: "public" }, true], [{ private: false }, true],
    [{ private: true }, false], [{ private: false, visibility: "internal" }, false],
    [{ private: false, visibility: "private" }, false], [{ name: "repo" }, false],
    [{ private: "false" }, false], [undefined, false],
  ]) assert.equal(githubRepositoryIsPublic(repo), pub);

  for (const [opts, allowed] of [
    [{ mode: "closed" }, true], [{ openParticipation: false }, true],
    [{ openParticipation: true }, false], [{ spaceError: true }, false],
    [{ channelError: true }, false], [{ mode: undefined }, false],
    [{ spaceId: "", openParticipation: false }, false],
  ]) assert.equal(await channelMayCarryPrivateGitHubContent(exposureReader(opts), { channelId: "channel-1", userId: "user-1" }), allowed);

  for (const [opts, input, expected] of [
    [{}, { repositoryPublic: false, restricted: false }, "closed"],
    [{ spaceError: true }, { repositoryPublic: false, restricted: false }, "closed"],
    [{ openParticipation: false }, { repositoryPublic: false, restricted: false }, "open"],
    [{}, { repositoryPublic: true, restricted: false }, "open"],
    [{ openParticipation: false }, { repositoryPublic: true, restricted: true }, "closed"],
  ]) assert.equal(await preReviewConversationMode(exposureReader(opts), { spaceId: "space-1", ...input }), expected);

  const subscribe = getAppConnectorProvider("github").actions.find((a) => a.id === "subscribe");
  assert.equal(subscribe.effect, "read");
  assert.match(actionRefusal({ providerId: "github", actionId: "subscribe", effect: subscribe.effect, mode: "deny", senderKind: "user" }) ?? "", /denied/u);
  assert.equal(actionRefusal({ providerId: "github", actionId: "subscribe", effect: subscribe.effect, mode: null, senderKind: "agent" }), undefined);

  const repoRoute = makeGitHubRoute({ sourceRef: "github:repo:acme/app", sourceKind: "repository", features: ["commits", "code-scanning"] });
  const pushPayload = (repo) => ({ installation: { id: 42 }, repository: { name: "app", owner: { login: "acme" }, ...repo }, ref: "refs/heads/main", commits: [{ id: "abcdef1234567", message: "secret" }] });
  for (const [repo, expOpts, expected] of [
    [{ private: true }, {}, 0], [{}, {}, 0], [{ private: true }, { spaceError: true }, 0], [{ private: true }, { channelError: true }, 0],
    [{ private: false, visibility: "public" }, {}, 1], [{ private: true }, { mode: "closed" }, 1], [{ private: true }, { openParticipation: false }, 1],
  ]) {
    const h = createGitHubWebhookHarness({ routes: [repoRoute], exposure: exposureReader(expOpts) });
    assert.equal((await dispatchProductGitHubWebhook({ env: {}, event: "push", delivery: "d-1", payload: pushPayload(repo) }, h.dependencies)).delivered, expected);
  }

  // Code scanning stays restricted even on public repos and checks per-installation security_events grant live.
  for (const [expOpts, expected] of [[{}, 0], [{ mode: "closed" }, 1]]) {
    const h = createGitHubWebhookHarness({ routes: [repoRoute], exposure: exposureReader(expOpts) });
    const res = await dispatchProductGitHubWebhook({ env: {}, event: "code_scanning_alert", delivery: "a-97", payload: { ...pushPayload({ private: false, visibility: "public" }), action: "created", alert: { number: 97 } } }, h.dependencies);
    assert.equal(res.delivered, expected);
  }

  const connection = githubConnection({
    capabilities: ["github.code_scanning.read"],
    metadata: { installationIds: ["42", "777"] },
    githubLinks: ["42", "777"].map((installationId) => ({ installationId, githubUserId: GITHUB_LINKER.githubUserId })),
  });
  const loadAdapter = await compileCommonJsSourceModule(new URL("../src/product-github-webhook-authority-adapter.ts", import.meta.url));
  const { githubSpaceRepositoryDelegated } = loadAdapter((name) =>
    name === "./apps" ? { findAppConnection: async () => connection } : name === "./app-connectors" ? { githubRepositoryDelegated } : {});
  for (const [i, [event, perm, expected]] of [["code_scanning_alert", "read", 1], ["code_scanning_alert", undefined, 0],
    ["code_scanning_alert", "write", 1], ["code_scanning_alert", "unknown", 0], ["push", undefined, 1]].entries()) {
    const github = stubGitHubFetch((call) => {
      const inst = call.url.match(/\/app\/installations\/(42|777)\/access_tokens$/u)?.[1];
      if (!inst) return jsonResponse({}, 404);
      const granted = inst === "777" ? "read" : perm;
      const requested = call.body?.permissions ?? {};
      if (requested.security_events && !["read", "write", "unknown"].includes(granted)) return jsonResponse({}, 422);
      return jsonResponse({ token: "ghs_event", ...(granted === "unknown" ? {} : { permissions: requested }) });
    });
    try {
      const store = createInMemoryGitHubFactStore();
      const h = createGitHubWebhookHarness({ routes: [repoRoute], exposure: exposureReader({ mode: "closed" }) });
      const res = await dispatchProductGitHubWebhook({
        env: APP_ENV, event, delivery: `grant-${i}`,
        payload: { ...pushPayload({ private: false, visibility: "public" }), action: "created", alert: { number: 97 } },
      }, { ...h.dependencies, delegated: githubSpaceRepositoryDelegated, append: store.append });
      assert.equal(res.delivered, expected);
      assert.equal(store.woken.length, expected);
    } finally { github.restore(); }
  }
});

test("subscription domain selection, exceptions, event mapping, message formatting, and seeded property invariants", async () => {
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@\u200Bgithub:subscribe:LambdaLabsHQ/xmatrix all").features,
    ["issues", "pulls", "comments", "reviews", "commits", "checks", "status", "releases", "code-scanning"]);
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:subscribe:LambdaLabsHQ/xmatrix commits,checks").features, ["commits", "checks"]);
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:subscribe:LambdaLabsHQ/xmatrix").features, ["issues", "comments"]);
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:subscribe:acme/app issues pulls except:Octocat"), { features: ["issues", "pulls"], exceptions: ["octocat"] });
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:subscribe:acme/app except:@octocat, issues"), { features: ["issues"], exceptions: ["octocat"] });
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:subscribe:acme/app pulls except:app-bot[bot]"), { features: ["pulls"], exceptions: ["app-bot[bot]"] });
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:unsubscribe:acme/app except:octocat").features, []);
  assert.deepEqual(githubSubscriptionSelectionFromCommand("@github:subscribe:acme/app pulls except:-bad please").exceptions, []);

  assert.deepEqual(githubWebhookRepositoryIdentity({
    repository: { name: "xMatrix", owner: { login: "LambdaLabsHQ" }, html_url: "https://github.com/LambdaLabsHQ/xmatrix" },
  }), { owner: "LambdaLabsHQ", repo: "xMatrix", sourceRef: "github:repo:lambdalabshq/xmatrix", url: "https://github.com/LambdaLabsHQ/xmatrix" });

  for (const [event, feature] of [
    ["push", "commits"], ["issues", "issues"], ["pull_request", "pulls"], ["issue_comment", "comments"],
    ["pull_request_review", "reviews"], ["check_run", "checks"], ["workflow_run", "status"],
    ["release", "releases"], ["code_scanning_alert", "code-scanning"], ["installation", undefined],
  ]) assert.equal(githubFeatureForWebhookEvent(event, {}), feature);

  // Code scanning + bounded push summaries.
  const alert = { number: 97, html_url: "https://attacker.invalid/", rule: { description: "private" }, most_recent_instance: { message: { text: "secret" } } };
  for (const action of ["created", "reopened", "reopened_by_user", "appeared_in_branch", "fixed", "closed_by_user"]) {
    assert.equal(githubWebhookMessageBody("code_scanning_alert", { action, alert }, repository),
      `GitHub code scanning alert [acme/app#97](https://github.com/acme/app/security/code-scanning/97): ${action}.`);
  }
  for (const number of [0, -1, "97", 1.5, undefined]) {
    assert.equal(githubWebhookMessageBody("code_scanning_alert", { action: "created", alert: { number } }, repository), "");
  }
  assert.equal(githubWebhookMessageBody("code_scanning_alert", { action: "unknown", alert }, repository), "");
  const pushBody = githubWebhookMessageBody("push", {
    ref: "refs/heads/main", distinct_size: 10, compare: "https://github.com/LambdaLabsHQ/xmatrix/compare/a...b",
    pusher: { name: "octocat" },
    commits: Array.from({ length: 12 }, (_, i) => ({ id: `${i}`.padEnd(40, "a"), message: `commit ${i}`, url: `https://github.com/LambdaLabsHQ/xmatrix/commit/${i}` })),
  }, { owner: "LambdaLabsHQ", repo: "xmatrix", url: "https://github.com/LambdaLabsHQ/xmatrix" });
  assert.match(pushBody, /octocat pushed 10 commits.*main.*2 more commits omitted/su);
  assert.equal(pushBody.split("\n").length, 10);

  // Exceptions filtering in unit & webhook dispatch.
  assert.equal(githubDeliveryExcepted({ pull_request: { user: { login: "Octocat" } }, sender: { login: "other" } }, ["octocat"]), true);
  assert.equal(githubDeliveryExcepted({ issue: { user: { login: "other" } }, sender: { login: "octocat" } }, ["octocat"]), false);
  assert.equal(githubDeliveryExcepted({ sender: { login: "octocat" } }, ["octocat"]), true);
  assert.equal(githubDeliveryExcepted({ pull_request: { user: { login: "octocat" } } }, []), false);
  for (const [author, expected] of [["octocat", 0], ["contributor", 1]]) {
    const h = createGitHubWebhookHarness({
      routes: [makeGitHubRoute({ sourceRef: "github:repo:acme/app", sourceKind: "repository", features: ["pulls", "except:octocat"] })],
      exposure: exposureReader(),
    });
    const res = await dispatchProductGitHubWebhook({
      env: {}, event: "pull_request", delivery: `d-${author}`,
      payload: { installation: { id: 42 }, action: "opened", sender: { login: author },
        repository: { name: "app", owner: { login: "acme" }, private: false, visibility: "public" },
        pull_request: { number: 7, title: "Change", html_url: "https://github.com/acme/app/pull/7", user: { login: author } } },
    }, h.dependencies);
    assert.equal(res.delivered, expected);
  }

  // Seeded property test: feature set algebra & exception persistence invariants.
  const allFeatures = ["issues", "pulls", "comments", "reviews", "commits", "checks", "status", "releases", "code-scanning"];
  await forAll(0x61740001, 40, (rng) => {
    const initial = rng.shuffle(allFeatures).slice(0, rng.int(1, 5));
    const added = rng.shuffle(allFeatures).slice(0, rng.int(0, 4));
    const ex = rng.bool() ? [`bot-${rng.text(4)}`] : [];
    const subscribed = nextGitHubRepositoryFeatures(initial, added, "subscribe", ex);
    const union = new Set([...initial, ...added]);
    assert.deepEqual(new Set(subscribed.filter((f) => !f.startsWith("except:"))), union);
    assert.deepEqual(githubSubscriptionExceptions(subscribed), ex);
    // Unsubscribing every feature empties the relation including exceptions.
    assert.deepEqual(nextGitHubRepositoryFeatures(subscribed, [...union], "unsubscribe"), []);
    // Subscribing with no features and only exceptions produces empty relation.
    assert.deepEqual(nextGitHubRepositoryFeatures(undefined, [], "subscribe", ex), []);
  });
});

test("SubscribedSourcesIndex, route directory, subscription forget, and signed catalog webhook invalidation", async (t) => {
  const objectStorage = () => {
    const values = new Map();
    return {
      get: async (k) => structuredClone(values.get(k)),
      put: async (k, v) => { values.set(k, structuredClone(v)); },
      delete: async (k) => values.delete(k),
    };
  };
  const rows = [
    { sourceKind: "repository", sourceRef: "acme/app", feature: "commits" },
    { sourceKind: "issue", sourceRef: "github:issue:acme/app#7", feature: "checks" },
  ];
  const storage = objectStorage();
  const clock = { now: 0 };
  const reads = [];
  const makeIdx = (r = rows) => new SubscribedSourcesIndex(storage, async (id, limit) => { reads.push([id, limit]); return r; }, () => clock.now);
  const idx = makeIdx();
  assert.equal(await idx.mayRoute("42", ["acme/other"], "checks"), false);
  assert.equal(await idx.mayRoute("42", ["acme/app"], "checks"), false);
  assert.equal(await idx.mayRoute("42", ["ACME/App"], "commits"), true);
  assert.equal(await idx.mayRoute("42", ["acme/app", "github:issue:acme/app#7"], "checks"), true);
  assert.equal(reads.length, 1);

  const woken = makeIdx();
  assert.equal(await woken.mayRoute("42", ["acme/app"], "commits"), true);
  assert.equal(reads.length, 1);
  await woken.forget();
  await woken.mayRoute("42", ["acme/app"], "commits");
  assert.equal(reads.length, 2);
  clock.now += 10 * 60_000;
  await woken.mayRoute("42", ["acme/app"], "commits");
  assert.equal(reads.length, 3);

  // Forget overtaking an in-flight read prevents stale caching.
  let release;
  const raceReads = [];
  const racing = new SubscribedSourcesIndex(objectStorage(), async () => {
    raceReads.push(1);
    if (raceReads.length === 1) await new Promise((resolve) => { release = resolve; });
    return raceReads.length === 1 ? [] : rows;
  }, () => 0);
  const stale = racing.mayRoute("42", ["acme/app"], "commits");
  await new Promise((resolve) => setImmediate(resolve));
  await racing.forget();
  release();
  assert.equal(await stale, false);
  assert.equal(await racing.mayRoute("42", ["acme/app"], "commits"), true);

  // Overflow (>2000 sources) bypasses index.
  const many = Array.from({ length: 2_001 }, (_, n) => ({ sourceKind: "issue", sourceRef: `github:issue:acme/app#${n}`, feature: "checks" }));
  assert.equal(await new SubscribedSourcesIndex(objectStorage(), async () => many, () => 0).mayRoute("42", ["acme/unrelated"], "pulls"), true);

  // Route directory queries only the directory shard and honors index shortcut / fallback.
  const shards = {
    RELAY_POSTGRES: { connectionString: "postgres://directory.invalid/xmatrix" }, RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://shard-1.invalid/xmatrix" }, RELAY_POSTGRES_SHARD_1_ID: "shard-1",
  };
  const routeReads = [];
  t.mock.method(PostgresAppRepository.prototype, "githubSubscriptionRoutes", async (input) => { routeReads.push(input); return []; });
  const stubIndex = (answer) => ({ idFromName: (n) => n, get: (id) => ({ mayRoute: async (...a) => answer(id, ...a) }) });
  assert.deepEqual(await resolveGitHubSubscriptionRoutes(shards, "installation-1", ["owner/repo"], "checks"), []);
  assert.equal(routeReads.length, 1);
  assert.deepEqual(await resolveGitHubSubscriptionRoutes({ ...shards, GITHUB_SUBSCRIPTION_INDEX: stubIndex(() => false) }, "installation-1", ["owner/repo"], "checks"), []);
  assert.equal(routeReads.length, 1);
  await resolveGitHubSubscriptionRoutes({ ...shards, GITHUB_SUBSCRIPTION_INDEX: stubIndex(() => { throw new Error("reset"); }) }, "installation-1", ["owner/repo"], "checks");
  assert.equal(routeReads.length, 2);

  // Subscription & connection writes forget installation indexes and fail retryably if forget fails.
  const forgotten = [];
  const indexEnv = (reset = false) => ({
    RELAY_POSTGRES: { connectionString: "postgres://directory.invalid/xmatrix" }, RELAY_POSTGRES_SHARD_ID: "shard-0",
    GITHUB_SUBSCRIPTION_INDEX: { idFromName: (n) => n, get: (id) => ({ forget: async () => { if (reset) throw new Error("reset"); forgotten.push(id); } }) },
  });
  t.mock.method(PostgresAppRepository.prototype, "command", async () => ({ relation: { id: "relation-1" }, reused: false, githubInstallations: ["42", "43"] }));
  assert.deepEqual(await appCommand(indexEnv(), "put-relation", { commandId: "subscribe-1" }), { relation: { id: "relation-1" }, reused: false });
  assert.deepEqual(forgotten.sort(), ["42", "43"]);
  await assert.rejects(appCommand(indexEnv(true), "put-relation", { commandId: "subscribe-1" }),
    (err) => err.code === "github_subscription_index_unavailable" && err.status === 503 && err.retryable);
  t.mock.method(PostgresAppRepository.prototype, "upsert", async () => ({ connection: { id: "space:github" }, reused: false, githubInstallations: ["41", "42"] }));
  forgotten.length = 0;
  assert.deepEqual(await upsertAppConnection(indexEnv(), { commandId: "c-1", spaceId: "space", actorUserId: "owner", providerId: "github", body: {} }),
    { connection: { id: "space:github" }, reused: false });
  assert.deepEqual(forgotten.sort(), ["41", "42"]);

  // Signed catalog-changing GitHub events invalidate linked Spaces and publish content-free refreshes.
  const catalogMod = await compileCommonJsSourceModule(new URL("../src/github-catalog-events.ts", import.meta.url));
  const routesMod = await compileCommonJsSourceModule(new URL("../src/index-routes-auth-space-management.ts", import.meta.url));
  const invalidations = [], notices = [];
  const changed = catalogMod((name) => ({
    "@xmatrix/protocol": protocol,
    "./apps": { appRepository: () => ({ invalidateGitHubRepositoryCatalog: async (input) => { invalidations.push(input); return ["space-a", "space-b"]; } }) },
    "./workspace-resource-notification": { notifyWorkspaceResource: async (_env, input) => void notices.push(input) },
  })[name] ?? {});
  const app = new Hono();
  routesMod((name) => ({
    "./connectors/delivery-proof": deliveryProof,
    "./github-catalog-events": changed,
    "./outside-events": { githubEventArrived: async () => {} },
    "./product-github-webhook-authority-adapter": { dispatchProductGitHubWebhook: async () => ({ ok: true }) },
  })[name] ?? {}).registerIndexRoutesAuthSpaceManagement(app);
  const webhookReq = (event, payload, signed = true) => {
    const body = JSON.stringify(payload);
    return app.request("/api/apps/github/webhook", {
      method: "POST", body, headers: {
        "x-github-event": event,
        "x-hub-signature-256": `sha256=${signed ? createHmac("sha256", "test-secret").update(body).digest("hex") : "invalid"}`,
      },
    }, { GITHUB_WEBHOOK_SECRET: "test-secret" });
  };
  assert.equal((await webhookReq("installation_repositories", { installation: { id: 777 } }, false)).status, 401);
  assert.equal(invalidations.length, 0);
  for (const event of ["installation", "installation_repositories", "repository", "push", "member", "membership", "organization"]) {
    assert.equal((await webhookReq(event, { installation: { id: 777 }, repository: { name: "private-name" } })).status, 200);
    assert.deepEqual([invalidations.at(-1).installationId, invalidations.at(-1).limit], ["777", 1000]);
    assert.deepEqual(notices.at(-1), { spaceIds: ["space-a", "space-b"], resource: "launch_targets" });
  }
  const beforeIgnored = invalidations.length;
  for (const [event, payload] of [["issues", { installation: { id: 777 } }], ["repository", {}], ["repository", { installation: { id: "../../other-space" } }]]) {
    assert.equal((await webhookReq(event, payload)).status, 200);
  }
  assert.equal(invalidations.length, beforeIgnored);
  assert.equal(notices.length, beforeIgnored);
});
