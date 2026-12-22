import assert from "node:assert/strict";
import { test } from "node:test";
import * as db from "@xmatrix/db";

import { commitGroupShaForWorkflowRun } from "../src/github-fact-block-state.ts";
import { pageReferences, shortPageReferences } from "../src/github-pull-request-blocks.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { createGitHubWebhookHarness, makeGitHubRoute } from "./support/github-contract-harness.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

const XMATRIX_BASE = {
  installation: { id: 42 },
  repository: { name: "xmatrix", owner: { login: "LambdaLabsHQ" }, private: true, default_branch: "main" },
};
const PR_BLOCK_ID = "app:github:pr:lambdalabshq/xmatrix#7:channel-1";

function prRoute(subscribers = []) {
  return makeGitHubRoute({
    sourceRef: "github:issue:lambdalabshq/xmatrix#7",
    createdAt: "2026-12-02T07:00:00Z",
    connectionId: "conn-1",
    features: ["pulls", "comments", "reviews", "checks", ...subscribers.map((id) => `subscriber:${id}`)],
  });
}

function dispatchCheckSuite(h, delivery, action, headSha) {
  return dispatchProductGitHubWebhook({
    env: {},
    event: "check_suite",
    delivery,
    payload: { ...XMATRIX_BASE, action, check_suite: { head_sha: headSha, pull_requests: [{ number: 7 }] } },
  }, h.dependencies);
}

function setupTwoLiveAgents() {
  const port = new AgentInstanceRuntimeTransport({ authenticate: async () => assert.fail("unused") });
  const makeSocket = () => {
    const frames = [];
    return { frames, send(payload) { frames.push(JSON.parse(String(payload))); }, close() {} };
  };
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 60_000).toISOString();
  const add = (instanceId, ordinal) => {
    const socket = makeSocket();
    const ok = port.rehydrate(socket, {
      version: 1,
      domain: "agent_instance",
      expiresAt,
      session: {
        principal: {
          ownerUserId: "user-1", agentId: "agent:antigravity", agentName: "antigravity", spaceId: "space-1",
          runId: `${instanceId}#1`, executionKey: `exec-${instanceId}`, channelId: "channel-1",
          machineId: "machine-1", hostId: "host-1",
        },
        run: {
          runId: `${instanceId}#1`, agentId: "agent:antigravity", executionKey: `exec-${instanceId}`,
          channelId: "channel-1", machineId: "machine-1", hostId: "host-1", instanceId,
          channelInstanceId: ordinal, status: "running", instanceStatus: "idle",
        },
        connectedAt: now, lastSeenAt: now, clientVersion: "5.0.2", clientProtocolVersion: 2,
      },
    });
    assert.equal(ok, true);
    return socket;
  };
  return { port, subscriberSocket: add("channel-1:8", "8"), peerSocket: add("channel-1:6", "6") };
}

test("PR block updates in place across running/failed/new-sha-failed/passed and dedupes failure wakes by SHA", async () => {
  const h = createGitHubWebhookHarness({ routes: [prRoute(["channel-1:8"])] });
  const prBlock = () => h.blocks.get(`channel-1:${PR_BLOCK_ID}`);
  const prCount = () => [...h.blocks.values()].filter((b) => b.appMetadata.xmatrixGitHubPullRequest).length;

  await dispatchCheckSuite(h, "d-run-1", "requested", "aaaa111000000000");
  assert.equal(prCount(), 1);
  assert.equal(prBlock().appMetadata.xmatrixGitHubPullRequest.state, "ci_running");
  assert.equal(h.woken.length + h.appended.length, 0);

  h.setVerdict({
    state: "failed",
    failed: [{ name: "hub (5/8)", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/2" }],
    settledAt: "2026-12-02T08:01:00Z",
  });
  await dispatchCheckSuite(h, "d-fail-1", "completed", "aaaa111000000000");
  assert.equal(prCount(), 1);
  assert.equal(prBlock().appMetadata.xmatrixGitHubPullRequest.state, "ci_failed");
  assert.equal(h.appended.length, 0);
  assert.deepEqual(h.published.at(-1).wakeSubscriberInstanceIds, ["channel-1:8"]);
  assert.deepEqual(h.woken.map((w) => [w.targetInstanceId, w.sourceMessageId]), [["channel-1:8", PR_BLOCK_ID]]);
  assert.match(prBlock().body, /aaaa111.*hub \(5\/8\)/su);

  // Second failing suite on SAME SHA updates body without duplicate wake.
  h.setVerdict({
    state: "failed",
    failed: [
      { name: "hub (5/8)", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/2" },
      { name: "node-tests", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/3" },
    ],
    settledAt: "2026-12-02T08:01:30Z",
  });
  await dispatchCheckSuite(h, "d-fail-1b", "completed", "aaaa111000000000");
  assert.equal(h.appended.length, 0);
  assert.equal(h.woken.length, 1);
  assert.deepEqual(h.published.at(-1).wakeSubscriberInstanceIds, []);

  // New SHA failing wakes subscriber again; fix SHA passing edits same block and wakes subscriber.
  h.setVerdict({
    state: "failed",
    failed: [{ name: "web-e2e", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/2/job/9" }],
    settledAt: "2026-12-02T08:05:00Z",
  });
  await dispatchCheckSuite(h, "d-fail-2", "completed", "bbbb222000000000");
  assert.equal(h.woken.length, 2);
  assert.match(prBlock().body, /bbbb222.*web-e2e/su);

  h.setVerdict({ state: "passed", failed: [], settledAt: "2026-12-02T08:10:00Z" });
  await dispatchCheckSuite(h, "d-pass-3", "completed", "cccc333000000000");
  assert.equal(prCount(), 1);
  assert.equal(h.appended.length, 0);
  assert.equal(prBlock().appMetadata.xmatrixGitHubPullRequest.state, "ci_passed");
  assert.equal(h.woken.length, 3);
  assert.equal(h.woken.at(-1).sourceEntityVersion, prBlock().entityVersion);
});

test("live delivery wakes only subscribing live Agents, delivers failure alerts as context to peers, and preserves legacy wake-all", async () => {
  const baseFrame = {
    channelId: "channel-1",
    messageId: PR_BLOCK_ID,
    sequence: 12,
    body: "[LambdaLabsHQ/xmatrix#7](https://github.com/LambdaLabsHQ/xmatrix/pull/7) Fix it · CI 通过 · 待评审\nCI (cccc333): 通过",
    from: { kind: "app", label: "GitHub", userId: "github" },
    sentAt: "2026-12-02T08:00:00.000Z",
  };

  // 1. Targeted subscriber update wakes subscriber and sends silent diff to peer.
  const targeted = setupTwoLiveAgents();
  const parsedUpdate = parseAgentChannelLiveDelivery({
    ...baseFrame,
    deliveryKind: "update",
    entityVersion: 2,
    editedAt: "2026-12-02T08:12:00.000Z",
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix", number: 7, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7",
        event: "status", state: "ci_passed",
        latestCi: { sha: "cccc333", state: "passed", settledAt: "2026-12-02T08:12:00.000Z" },
      },
    },
    wakeSubscriberInstanceIds: ["channel-1:8"],
  });
  assert.deepEqual(parsedUpdate?.wakeSubscriberInstanceIds, ["channel-1:8"]);
  assert.deepEqual(targeted.port.deliverChannelMessage(parsedUpdate).wokenInstanceIds, ["channel-1:8"]);
  assert.deepEqual(targeted.subscriberSocket.frames.map((f) => f.type), ["channel_message_updated", "channel_message_received"]);
  assert.equal(targeted.subscriberSocket.frames[1].deliveryIntent, undefined);
  assert.deepEqual(targeted.peerSocket.frames.map((f) => f.type), ["channel_message_updated"]);

  // Webhook skips resting-wake for already live-woken subscriber.
  const h = createGitHubWebhookHarness({
    routes: [prRoute(["channel-1:8", "channel-1:9"])],
    wokenLiveInstanceIds: ["channel-1:8"],
  });
  h.setVerdict({ state: "passed", failed: [], settledAt: "2026-12-02T08:12:00Z" });
  await dispatchCheckSuite(h, "d-pass-targeted", "completed", "cccc333000000000");
  assert.deepEqual(h.woken.map((e) => e.targetInstanceId), ["channel-1:9"]);

  // 2. Failure alert reply delivers as work to subscriber and context to peer.
  const alert = setupTwoLiveAgents();
  const parsedAlert = parseAgentChannelLiveDelivery({
    ...baseFrame,
    messageId: "app:github:alert:ci:aaaa111:7:channel-1",
    sequence: 15,
    replyToMessageId: PR_BLOCK_ID,
    wakeSubscriberInstanceIds: ["channel-1:8"],
  });
  assert.deepEqual(alert.port.deliverChannelMessage(parsedAlert).wokenInstanceIds, ["channel-1:8"]);
  assert.equal(alert.subscriberSocket.frames[0].deliveryIntent, undefined);
  assert.equal(alert.peerSocket.frames[0].deliveryIntent, "context");
  assert.equal(alert.peerSocket.frames[0].interruptRequested, undefined);

  // 3. Legacy pre-rollout relation keeps wake-all on terminal updates.
  const legacy = setupTwoLiveAgents();
  const parsedLegacy = parseAgentChannelLiveDelivery({
    ...baseFrame, deliveryKind: "update", entityVersion: 2, editedAt: "2026-12-02T08:16:00.000Z", wakeAllLiveAgents: true,
  });
  assert.deepEqual(new Set(legacy.port.deliverChannelMessage(parsedLegacy).wokenInstanceIds), new Set(["channel-1:8", "channel-1:6"]));
  const legacyHook = createGitHubWebhookHarness({ routes: [prRoute([])] });
  legacyHook.setVerdict({
    state: "failed",
    failed: [{ name: "ci", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/3/job/1" }],
    settledAt: "2026-12-02T08:17:00Z",
  });
  await dispatchCheckSuite(legacyHook, "d-legacy-fail", "completed", "eeee555000000000");
  assert.equal(legacyHook.published.at(-1).wakeAllLiveAgents, true);
  assert.equal(legacyHook.published.at(-1).wakeSubscriberInstanceIds, undefined);
  assert.equal(legacyHook.woken[0].targetInstanceId, undefined);
});

test("commitGroupShaForWorkflowRun groups commit/tag runs by SHA and keeps utility and PR runs standalone", () => {
  const sha = "628cb5335598d7104a0bb207729c893f1ee2f32c";
  const cases = [
    [{ event: "workflow_dispatch", headBranch: "main", headSha: sha, displayTitle: `Production Release Intent beta hub at ${sha}` }, "628cb53"],
    [{ event: "workflow_dispatch", headBranch: "main", headSha: sha, displayTitle: `Production Release train from ${sha}` }, "628cb53"],
    [{ event: "workflow_dispatch", headBranch: "xmatrix-v4.16.1-beta.86", headSha: "0b2db015704bb74278788e13e0136611499f5e20", displayTitle: "Production Release xmatrix-v4.16.1-beta.86 hub" }, "0b2db01"],
    [{ event: "push", headBranch: "main", headSha: sha, displayTitle: "feat: anything" }, "628cb53"],
    [{ event: "workflow_dispatch", headBranch: "main", headSha: sha, displayTitle: "New branch" }, undefined],
    [{ event: "pull_request", headBranch: "feat/foo", headSha: sha, displayTitle: "CI", pullRequestNumbers: [42] }, undefined],
  ];
  for (const [input, expected] of cases) {
    assert.equal(commitGroupShaForWorkflowRun(input), expected, input.displayTitle);
  }
});

test("upsertChannelGitHubFact recovers from create/version races, preserves :rN suffix at 200 chars, and surfaces non-retryable conflicts", async () => {
  const { MessageAuthorityError } = db;
  const maxCommandId = `product:github-pull-request-follow:${"a".repeat(165)}`;
  assert.equal(maxCommandId.length, 200);

  const raced = createInMemoryGitHubFactStore({
    onUpdate: async (input, index) => (index === 0 ? null : {
      outcome: input.merge({ xmatrixGitHubPullRequest: { event: "status", state: "ci_running" } }),
      unchanged: false,
      receipt: { sequence: 12, entityVersion: 2 },
    }),
    onAppend: async () => { throw new MessageAuthorityError("message_exists", 409, "Message already exists"); },
  });
  const res = await raced.upsertChannelGitHubFact({}, {
    commandId: maxCommandId, channelId: "channel-1", messageId: "app:github:pr:lambdalabshq/xmatrix#2496:channel-1",
    principal: { kind: "user", id: "user-1" },
    merge: (existing) => ({
      body: existing ? "updated" : "initial",
      appMetadata: { xmatrixGitHubPullRequest: { event: "status", state: existing ? "ci_running" : "open" } },
      unchanged: false, terminal: false,
    }),
  });
  assert.equal(res.mode, "edited");
  assert.equal(res.outcome.body, "updated");
  assert.equal(raced.appendCommandIds.length, 1);
  assert.equal(raced.updateCommandIds.length, 2);
  assert.ok(raced.updateCommandIds[1].length <= 200 && raced.updateCommandIds[1].endsWith(":r1"));
  assert.equal(raced.aboutSchedules.length, 0);

  const upsertInput = (commandId, merge = () => ({ body: "initial", appMetadata: {}, unchanged: false, terminal: false })) => ({
    commandId, channelId: "channel-1", messageId: "app:github:pr:lambdalabshq/xmatrix#99:channel-1",
    principal: { kind: "user", id: "user-1" }, merge,
  });

  const versionRace = createInMemoryGitHubFactStore({
    onUpdate: async (input, index) => {
      if (index === 0) return null;
      if (index === 1) throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
      return { outcome: input.merge({ xmatrixGitHubPullRequest: { event: "status", state: "open" } }), unchanged: true, receipt: { sequence: 12, entityVersion: 3 } };
    },
    onAppend: async () => { throw new MessageAuthorityError("message_exists", 409, "Message already exists"); },
  });
  const recovered = await versionRace.upsertChannelGitHubFact({}, upsertInput("product:github-pull-request-follow:cmd-1:channel-1",
    () => ({ body: "same", appMetadata: {}, unchanged: true, terminal: false })));
  assert.equal(recovered.mode, "unchanged");
  assert.ok(versionRace.updateCommandIds[2].endsWith(":r2"));

  const deleted = createInMemoryGitHubFactStore({
    onUpdate: async () => null,
    onAppend: async () => { throw new MessageAuthorityError("message_exists", 409, "Message already exists"); },
  });
  await assert.rejects(() => deleted.upsertChannelGitHubFact({}, upsertInput("product:github-pull-request-follow:deleted:channel-1")),
    (e) => e instanceof MessageAuthorityError && e.code === "message_exists" && e.status === 409);
  assert.equal(deleted.appendCommandIds.length, 2);

  // XMATRIX-HUB-FB: when placed append falls back to tail after invalid_position_target and a
  // concurrent webhook creates the fact block first, the tail fallback's message_exists must retry
  // once via the update path instead of escaping uncaught.
  const tailRace = createInMemoryGitHubFactStore({
    onUpdate: async (input, index) => (index === 0 ? null : {
      outcome: input.merge({ xmatrixGitHubPullRequest: { event: "status", state: "ci_running" } }),
      unchanged: false,
      receipt: { sequence: 13, entityVersion: 2 },
    }),
    onAppend: async (command) => {
      if (command.underMessageId) throw new MessageAuthorityError("invalid_position_target", 409, "Target missing");
      throw new MessageAuthorityError("message_exists", 409, "Message already exists");
    },
  });
  const tailRecovered = await tailRace.upsertChannelGitHubFact({}, {
    ...upsertInput("product:github-pull-request-follow:tail-race:channel-1", (existing) => ({
      body: existing ? "updated-after-tail-race" : "initial",
      appMetadata: { xmatrixGitHubPullRequest: { event: "status", state: existing ? "ci_running" : "open" } },
      unchanged: false, terminal: false,
    })),
    underMessageId: "stale-anchor",
  });
  assert.equal(tailRecovered.mode, "edited");
  assert.equal(tailRecovered.outcome.body, "updated-after-tail-race");
  assert.equal(tailRace.appendCommandIds.length, 2);
  assert.ok(tailRace.appendCommandIds[1].endsWith(":tail"));
  assert.equal(tailRace.updateCommandIds.length, 2);
  assert.ok(tailRace.updateCommandIds[1].endsWith(":r1"));

  const tailDeleted = createInMemoryGitHubFactStore({
    onUpdate: async () => null,
    onAppend: async (command) => {
      if (command.underMessageId) throw new MessageAuthorityError("invalid_position_target", 409, "Target missing");
      throw new MessageAuthorityError("message_exists", 409, "Message already exists");
    },
  });
  await assert.rejects(() => tailDeleted.upsertChannelGitHubFact({}, {
    ...upsertInput("product:github-pull-request-follow:tail-deleted:channel-1"),
    underMessageId: "stale-anchor",
  }), (e) => e instanceof MessageAuthorityError && e.code === "message_exists" && e.status === 409);
  assert.equal(tailDeleted.appendCommandIds.length, 4);

  const forbidden = createInMemoryGitHubFactStore({
    onUpdate: async () => { throw new MessageAuthorityError("forbidden", 403, "Forbidden"); },
    onAppend: async () => assert.fail("append must not run after forbidden"),
  });
  await assert.rejects(() => forbidden.upsertChannelGitHubFact({}, upsertInput("product:github-pull-request-follow:forbidden:channel-1")),
    (e) => e instanceof MessageAuthorityError && e.code === "forbidden" && e.status === 403);
  assert.equal(forbidden.updateCommandIds.length, 1);
});

test("PR reviews and inline comments settle across approve, dismiss, thread resolve, merge, and retry without reply target", async () => {
  const h = createGitHubWebhookHarness({ routes: [prRoute(["channel-1:8"])] });
  const prPayload = { number: 7, title: "feat: reviews", html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7", user: { login: "opener" } };
  const readFact = () => h.blocks.get(`channel-1:${PR_BLOCK_ID}`)?.appMetadata?.xmatrixGitHubPullRequest;
  const fire = (delivery, event, payload) =>
    dispatchProductGitHubWebhook({ env: {}, event, delivery, payload: { ...XMATRIX_BASE, pull_request: prPayload, ...payload } }, h.dependencies);

  await fire("d-rev-1", "pull_request_review", {
    action: "submitted", sender: { login: "alice" },
    review: { id: 501, state: "CHANGES_REQUESTED", body: "", user: { login: "alice" }, html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7#pullrequestreview-501" },
  });
  assert.equal(readFact().reviewState, "changes_requested");
  assert.equal(readFact().pendingReviews[0].summary, "请求修改");
  assert.equal(readFact().pendingReviews[0].reviewId, 501);
  assert.equal(h.appended.length, 0);
  assert.equal(h.woken[0].targetInstanceId, "channel-1:8");

  await fire("d-cmt-1", "pull_request_review_comment", {
    action: "created", sender: { login: "alice" }, thread: { node_id: "PRRT_A1" },
    comment: { id: 601, pull_request_review_id: 501, body: "Guard null.", path: "apps/web/src/timeline.tsx", line: 88, html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7#discussion_r601", user: { login: "alice" } },
  });
  await fire("d-cmt-reply", "pull_request_review_comment", {
    action: "created", sender: { login: "bob" },
    comment: { id: 602, in_reply_to_id: 601, body: "Agree.", path: "apps/web/src/timeline.tsx", user: { login: "bob" } },
  });
  assert.equal(readFact().pendingReviews.length, 2);

  await fire("d-cmt-bob", "pull_request_review_comment", {
    action: "created", sender: { login: "bob" }, thread: { node_id: "PRRT_B1" },
    comment: { id: 603, pull_request_review_id: 502, body: "Nit", path: "packages/hub/src/state.ts", line: 12, html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7#discussion_r603", user: { login: "bob" } },
  });
  const wakesBefore = h.woken.length;
  await fire("d-rev-bob-ok", "pull_request_review", {
    action: "submitted", sender: { login: "bob" }, review: { id: 503, state: "APPROVED", body: "", user: { login: "bob" } },
  });
  assert.equal(readFact().pendingReviews.length, 2);
  assert.equal(readFact().reviewState, "changes_requested");
  assert.equal(readFact().resolvedReviewCount, 1);
  assert.equal(h.woken.length, wakesBefore);

  await fire("d-thr-res", "pull_request_review_thread", { action: "resolved", sender: { login: "alice" }, thread: { node_id: "PRRT_A1", comments: [{ id: 601 }] } });
  assert.equal(readFact().pendingReviews.length, 1);
  await fire("d-thr-unres", "pull_request_review_thread", {
    action: "unresolved", sender: { login: "alice" },
    thread: { node_id: "PRRT_A1", comments: [{ id: 601, pull_request_review_id: 501, body: "Re-opened", path: "apps/web/src/timeline.tsx", line: 88, user: { login: "alice" } }] },
  });
  assert.equal(readFact().pendingReviews.length, 2);

  await fire("d-rev-alice-ok", "pull_request_review", {
    action: "submitted", sender: { login: "alice" }, review: { id: 504, state: "APPROVED", body: "", user: { login: "alice" } },
  });
  assert.equal(readFact().pendingReviews, undefined);
  assert.equal(readFact().reviewState, "approved");
  assert.equal(readFact().resolvedReviewCount, 4);

  await fire("d-rev-carol", "pull_request_review", { action: "submitted", sender: { login: "carol" }, review: { id: 505, state: "CHANGES_REQUESTED", body: "Fix race", user: { login: "carol" } } });
  await fire("d-cmt-carol", "pull_request_review_comment", { action: "created", sender: { login: "carol" }, comment: { id: 605, pull_request_review_id: 505, body: "Detail", path: "a.ts", line: 9, user: { login: "carol" } } });
  await fire("d-rev-carol-dismiss", "pull_request_review", { action: "dismissed", sender: { login: "admin" }, review: { id: 505, state: "DISMISSED", user: { login: "carol" } } });
  assert.equal(readFact().pendingReviews, undefined);
  assert.equal(readFact().reviewState, "pending_review");

  await fire("d-rev-dave", "pull_request_review", { action: "submitted", sender: { login: "dave" }, review: { id: 506, state: "CHANGES_REQUESTED", body: "Last check", user: { login: "dave" } } });
  await fire("d-merge", "pull_request", { action: "closed", sender: { login: "admin" }, pull_request: { ...prPayload, merged: true, merge_commit_sha: "abcdef1234567" } });
  assert.equal(readFact().state, "merged");
  assert.equal(readFact().pendingReviews, undefined);

  // Retry without replyToMessageId when reply target is unavailable.
  const retryH = createGitHubWebhookHarness({ routes: [prRoute(["channel-1:8"])] });
  const baseAppend = retryH.dependencies.append;
  let rejected = 0;
  retryH.dependencies.append = async (env, channelId, command) => {
    if (command.residual?.replyToMessageId) {
      rejected += 1;
      return Response.json({ error: "Reply target is unavailable", code: "invalid_reply_target" }, { status: 400 });
    }
    return baseAppend(env, channelId, command);
  };
  await dispatchProductGitHubWebhook({
    env: {}, event: "pull_request_review", delivery: "d-review-missing-parent",
    payload: { ...XMATRIX_BASE, action: "submitted", sender: { login: "reviewer" }, pull_request: prPayload,
      review: { id: 901, state: "COMMENTED", body: "Please double-check.", user: { login: "reviewer" } } },
  }, retryH.dependencies);
  assert.equal(rejected, 1);
  assert.equal(retryH.appended[0].residual?.replyToMessageId, undefined);
  assert.match(retryH.appended[0].commandId, /:no-reply$/u);
});

test("pageReferences and shortPageReferences extract bounded app, public, and Unicode/section links", () => {
  assert.deepEqual(pageReferences([
    "Implements https://xmatrix.sh/app/s-1/pages?page=p-1#search and",
    "(see https://xmatrix.sh/app/s-1/pages?view=pages&page=p-2) and https://xmatrix.sh/p/s-2/p-3#api-v2.",
    "Again https://xmatrix.sh/app/s-1/pages?page=p-1#search",
  ].join("\n")), [
    { spaceId: "s-1", pageId: "p-1", blockId: "search" },
    { spaceId: "s-1", pageId: "p-2", blockId: "" },
    { spaceId: "s-2", pageId: "p-3", blockId: "api-v2" },
  ]);
  assert.deepEqual(pageReferences("Fixes #12 in page:p-1"), []);
  assert.equal(pageReferences(Array.from({ length: 9 }, (_, i) => `https://xmatrix.sh/p/s/p-${i}`).join(" ")).length, 5);

  const [a, b, c, d, ext] = ["a1b2c3d4e5f6", "z9y8x7w6v5u4", "m3n4p5q6r7s8", "p9o8i7u6y5t4", "q1w2e3r4t5y6"];
  assert.deepEqual(shortPageReferences([
    `Implements https://xmatrix.page/p/${a}/?preview=1#%E5%8F%91%E5%B8%83！后续正文`,
    `and [Plan](https://xmatrix.page/p/roadmap-2026-${b}#section:overview~2)`,
    `and https://beta.xmatrix.page/p/${d}#section:%E8%A7%84%E8%8C%83~2`,
    `and https://xmatrix.sh/p/${c}#现状。`,
    `ignores https://example.org/p/${ext}#external and /p/${ext}/legacy-page#intro`,
    `ignores https://xmatrix.page/p/s-1/p-2#legacy and https://xmatrix.page/p/11111111-2222-3333-4444-555555555555#uuid`,
  ].join("\n")), [
    { publicId: a, blockId: "发布" },
    { publicId: b, blockId: "section:overview~2" },
    { publicId: d, blockId: "section:规范~2" },
    { publicId: c, blockId: "现状" },
  ]);
});
