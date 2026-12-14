import assert from "node:assert/strict";
import { test } from "node:test";
import * as db from "@xmatrix/db";
import * as protocol from "@xmatrix/protocol";

import { commitGroupShaForWorkflowRun } from "../src/github-fact-block-state.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

const base = {
  installation: { id: 42 },
  repository: { name: "xmatrix", owner: { login: "LambdaLabsHQ" }, private: true, default_branch: "main" },
};

function makePrRoute(subscribers) {
  return {
    relationId: "rel-pr-7",
    installationId: "42",
    sourceRef: "github:issue:lambdalabshq/xmatrix#7",
    sourceKind: "issue",
    createdAt: "2026-12-02T07:00:00Z",
    spaceId: "space-1",
    channelId: "channel-1",
    connectionId: "conn-1",
    authorityRootUserId: "user-1",
    features: ["pulls", "comments", "reviews", "checks", ...subscribers.map((id) => `subscriber:${id}`)],
  };
}

function createWebhookHarness(routes, { wokenLiveInstanceIds = [] } = {}) {
  const store = createInMemoryGitHubFactStore({ wokenLiveInstanceIds });
  const state = { appended: [], woken: [], commands: [], verdict: { state: "passed", failed: [], settledAt: "2026-12-02T08:00:00Z" } };
  return {
    ...store,
    appended: state.appended,
    woken: state.woken,
    commands: state.commands,
    setVerdict(next) {
      state.verdict = next;
    },
    dependencies: {
      delegated: async () => true,
      exposure: {
        channel: async () => ({ id: "channel-1", spaceId: "space-1", mode: "closed" }),
        openParticipation: async () => false,
      },
      resolveRoutes: async (_env, installationId, sourceRefs, feature) =>
        routes.filter(
          (route) =>
            installationId === "42" &&
            sourceRefs.includes(route.sourceRef) &&
            route.features.includes(feature),
        ),
      append: async (_env, channelId, input) => {
        state.appended.push({ channelId, ...input });
        return { ok: true };
      },
      upsertFact: store.upsertFact,
      checkVerdict: async () => state.verdict,
      wake: async (_env, input) => void state.woken.push(input),
      command: async (_env, kind, input) => void state.commands.push({ kind, input }),
      successor: async () => undefined,
    },
  };
}

function dispatchCheckSuite(h, delivery, action, headSha) {
  return dispatchProductGitHubWebhook({
    env: {},
    event: "check_suite",
    delivery,
    payload: {
      ...base,
      action,
      check_suite: { head_sha: headSha, pull_requests: [{ number: 7 }] },
    },
  }, h.dependencies);
}

function makeFakeSocket() {
  const frames = [];
  return {
    frames,
    send(payload) {
      frames.push(JSON.parse(String(payload)));
    },
    close() {},
  };
}

test("PR block updates in place across running/failed/new-sha-failed/passed/merged and dedupes failure alerts by SHA", async () => {
  const h = createWebhookHarness([makePrRoute(["channel-1:8"])]);
  const prBlockId = "app:github:pr:lambdalabshq/xmatrix#7:channel-1";

  // 1. CI starts running -> single block created in place, non-terminal, wakes nobody, no alert.
  await dispatchCheckSuite(h, "d-run-1", "requested", "aaaa111000000000");
  assert.equal(h.blocks.size, 1);
  assert.equal(h.blocks.get(`channel-1:${prBlockId}`).appMetadata.xmatrixGitHubPullRequest.state, "ci_running");
  assert.equal(h.woken.length, 0, "non-terminal ci_running wakes nobody");
  assert.equal(h.appended.length, 0);

  // 2. CI fails on SHA aaaa111 -> block edited to ci_failed + 1 alert reply under PR block.
  h.setVerdict({
    state: "failed",
    failed: [{ name: "hub (5/8)", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/2" }],
    settledAt: "2026-12-02T08:01:00Z",
  });
  await dispatchCheckSuite(h, "d-fail-1", "completed", "aaaa111000000000");
  assert.equal(h.blocks.size, 1);
  assert.equal(h.blocks.get(`channel-1:${prBlockId}`).appMetadata.xmatrixGitHubPullRequest.state, "ci_failed");
  assert.equal(h.appended.length, 1, "first failure on aaaa111 posts one short alert reply");
  assert.equal(h.appended[0].residual.replyToMessageId, prBlockId);
  assert.deepEqual(
    h.appended[0].wakeSubscriberInstanceIds,
    ["channel-1:8"],
    "failure alert targets only subscribing live instances instead of waking the whole channel",
  );
  assert.equal(h.woken.length, 1);
  assert.equal(h.woken[0].targetInstanceId, "channel-1:8");

  // 3. Second failing suite on SAME SHA aaaa111 -> deduped, NO second alert reply.
  h.setVerdict({
    state: "failed",
    failed: [
      { name: "hub (5/8)", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/2" },
      { name: "node-tests", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/3" },
    ],
    settledAt: "2026-12-02T08:01:30Z",
  });
  await dispatchCheckSuite(h, "d-fail-1b", "completed", "aaaa111000000000");
  assert.equal(h.appended.length, 1, "same commit SHA never posts a second failure alert");

  // 4. Push NEW commit bbbb222 that ALSO fails -> alerts again (Ruling 1)!
  h.setVerdict({
    state: "failed",
    failed: [{ name: "web-e2e", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/2/job/9" }],
    settledAt: "2026-12-02T08:05:00Z",
  });
  await dispatchCheckSuite(h, "d-fail-2", "completed", "bbbb222000000000");
  assert.equal(h.appended.length, 2, "new commit SHA bbbb222 failing posts a fresh alert reply");
  assert.equal(h.appended[1].residual.replyToMessageId, prBlockId);
  assert.match(h.appended[1].body, /bbbb222/u);

  // 5. Push fix cccc333 -> CI passes -> edits same PR block in place, NO new block, wakes ONLY subscriber.
  h.setVerdict({ state: "passed", failed: [], settledAt: "2026-12-02T08:10:00Z" });
  await dispatchCheckSuite(h, "d-pass-3", "completed", "cccc333000000000");
  assert.equal(h.blocks.size, 1);
  assert.equal(h.appended.length, 2, "passing CI appends zero new blocks");
  assert.equal(h.blocks.get(`channel-1:${prBlockId}`).appMetadata.xmatrixGitHubPullRequest.state, "ci_passed");
  assert.equal(h.woken.at(-1).targetInstanceId, "channel-1:8");
});

function setupTwoLiveAgents() {
  const port = new AgentInstanceRuntimeTransport({
    authenticate: async () => assert.fail("unused"),
  });
  const subscriberSocket = makeFakeSocket();
  const peerSocket = makeFakeSocket();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 60_000).toISOString();
  const makeSession = (instanceId, agentName, ordinal) => ({
    principal: {
      ownerUserId: "user-1",
      agentId: `agent:${agentName}`,
      agentName,
      spaceId: "space-1",
      runId: `${instanceId}#1`,
      executionKey: `exec-${instanceId}`,
      channelId: "channel-1",
      machineId: "machine-1",
      hostId: "host-1",
    },
    run: {
      runId: `${instanceId}#1`,
      agentId: `agent:${agentName}`,
      executionKey: `exec-${instanceId}`,
      channelId: "channel-1",
      machineId: "machine-1",
      hostId: "host-1",
      instanceId,
      channelInstanceId: ordinal,
      status: "running",
      instanceStatus: "idle",
    },
    connectedAt: now,
    lastSeenAt: now,
    clientVersion: "5.0.2",
    clientProtocolVersion: 2,
  });
  assert.equal(
    port.rehydrate(subscriberSocket, {
      version: 1,
      domain: "agent_instance",
      expiresAt,
      session: makeSession("channel-1:8", "antigravity", "8"),
    }),
    true,
  );
  assert.equal(
    port.rehydrate(peerSocket, {
      version: 1,
      domain: "agent_instance",
      expiresAt,
      session: makeSession("channel-1:6", "antigravity", "6"),
    }),
    true,
  );
  return { port, subscriberSocket, peerSocket };
}

test("Acceptance 1: yielded subscribing live Agent wakes when CI turns green while peer Agent in same Channel is NOT woken", async () => {
  // Verify the real production wire boundary (`parseAgentChannelLiveDelivery` -> `AgentInstanceRuntimeTransport.deliverChannelMessage`).
  const { port, subscriberSocket, peerSocket } = setupTwoLiveAgents();

  const rawWireDelivery = {
    deliveryKind: "update",
    entityVersion: 2,
    editedAt: "2026-12-02T08:12:00.000Z",
    channelId: "channel-1",
    messageId: "app:github:pr:lambdalabshq/xmatrix#7:channel-1",
    sequence: 12,
    body: "[LambdaLabsHQ/xmatrix#7](https://github.com/LambdaLabsHQ/xmatrix/pull/7) Fix it · CI 通过 · 待评审\nCI (cccc333): 通过",
    from: { kind: "app", label: "GitHub", userId: "github" },
    sentAt: "2026-12-02T08:00:00.000Z",
    metadata: {
      xmatrixGitHubPullRequest: {
        repository: "LambdaLabsHQ/xmatrix",
        number: 7,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7",
        event: "status",
        state: "ci_passed",
        latestCi: { sha: "cccc333", state: "passed", settledAt: "2026-12-02T08:12:00.000Z" },
      },
    },
    wakeSubscriberInstanceIds: ["channel-1:8"],
  };

  const parsed = parseAgentChannelLiveDelivery(rawWireDelivery);
  assert.ok(parsed, "parseAgentChannelLiveDelivery must accept wakeSubscriberInstanceIds on update frames");
  assert.deepEqual(parsed.wakeSubscriberInstanceIds, ["channel-1:8"]);

  const deliveryResult = port.deliverChannelMessage(parsed);
  assert.deepEqual(deliveryResult.wokenInstanceIds, ["channel-1:8"]);

  // Yielded subscriber receives the block update AND a `channel_message_received` work wake (no `deliveryIntent: "context"`).
  assert.deepEqual(
    subscriberSocket.frames.map((frame) => frame.type),
    ["channel_message_updated", "channel_message_received"],
  );
  assert.equal(subscriberSocket.frames[1].deliveryIntent, undefined, "subscriber wake is delivered as work, not context");

  // Peer Agent in the same Channel receives ONLY the silent block diff and is NOT woken!
  assert.deepEqual(
    peerSocket.frames.map((frame) => frame.type),
    ["channel_message_updated"],
  );

  // Also verify webhook skips resting-wake for the live-woken subscriber and only wakes resting subscribers.
  const h = createWebhookHarness([makePrRoute(["channel-1:8", "channel-1:9"])], {
    wokenLiveInstanceIds: ["channel-1:8"],
  });
  h.setVerdict({ state: "passed", failed: [], settledAt: "2026-12-02T08:12:00Z" });
  await dispatchCheckSuite(h, "d-pass-targeted", "completed", "cccc333000000000");
  assert.deepEqual(
    h.woken.map((entry) => entry.targetInstanceId),
    ["channel-1:9"],
    "already-woken live subscriber is not double-woken; resting subscriber wakes via targetInstanceId; peers are untouched",
  );
});

test("failure alert reply delivers as work ONLY to subscribers and as context to peers (no channel-wide wake)", () => {
  const { port, subscriberSocket, peerSocket } = setupTwoLiveAgents();
  const parsed = parseAgentChannelLiveDelivery({
    channelId: "channel-1",
    messageId: "app:github:alert:ci:aaaa111:7:channel-1",
    sequence: 15,
    body: "CI failed on [LambdaLabsHQ/xmatrix#7](https://github.com/LambdaLabsHQ/xmatrix/pull/7) at aaaa111: hub (4/8)",
    from: { kind: "app", label: "GitHub", userId: "github" },
    sentAt: "2026-12-02T08:15:00.000Z",
    replyToMessageId: "app:github:pr:lambdalabshq/xmatrix#7:channel-1",
    wakeSubscriberInstanceIds: ["channel-1:8"],
  });
  assert.ok(parsed);
  const result = port.deliverChannelMessage(parsed);
  assert.deepEqual(result.wokenInstanceIds, ["channel-1:8"]);
  assert.equal(subscriberSocket.frames.length, 1);
  assert.equal(subscriberSocket.frames[0].type, "channel_message_received");
  assert.equal(subscriberSocket.frames[0].deliveryIntent, undefined, "subscriber gets work");
  assert.equal(peerSocket.frames.length, 1);
  assert.equal(peerSocket.frames[0].type, "channel_message_received");
  assert.equal(peerSocket.frames[0].deliveryIntent, "context", "peer gets context only and is not woken");
  assert.equal(peerSocket.frames[0].interruptRequested, undefined, "context alert never interrupts peer");
});

test("legacy pre-rollout relations (no recorded subscriber) keep wake-all live delivery on terminal in-place updates", async () => {
  const { port, subscriberSocket, peerSocket } = setupTwoLiveAgents();
  const parsed = parseAgentChannelLiveDelivery({
    deliveryKind: "update",
    entityVersion: 2,
    editedAt: "2026-12-02T08:16:00.000Z",
    channelId: "channel-1",
    messageId: "app:github:pr:lambdalabshq/xmatrix#7:channel-1",
    sequence: 12,
    body: "[LambdaLabsHQ/xmatrix#7](https://github.com/LambdaLabsHQ/xmatrix/pull/7) Legacy PR · CI 通过 · 待评审\nCI (dddd444): 通过",
    from: { kind: "app", label: "GitHub", userId: "github" },
    sentAt: "2026-12-02T08:00:00.000Z",
    wakeAllLiveAgents: true,
  });
  assert.ok(parsed);
  assert.equal(parsed.wakeAllLiveAgents, true);
  const result = port.deliverChannelMessage(parsed);
  assert.deepEqual(new Set(result.wokenInstanceIds), new Set(["channel-1:8", "channel-1:6"]));
  assert.deepEqual(
    subscriberSocket.frames.map((frame) => frame.type),
    ["channel_message_updated", "channel_message_received"],
  );
  assert.deepEqual(
    peerSocket.frames.map((frame) => frame.type),
    ["channel_message_updated", "channel_message_received"],
  );

  // Webhook with legacy route (no subscriber:* token) omits wakeSubscriberInstanceIds on failure alert so legacy wake-all holds.
  const h = createWebhookHarness([makePrRoute([])]);
  h.setVerdict({
    state: "failed",
    failed: [{ name: "ci", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/3/job/1" }],
    settledAt: "2026-12-02T08:17:00Z",
  });
  await dispatchCheckSuite(h, "d-legacy-fail", "completed", "eeee555000000000");
  assert.equal(h.appended.length, 1);
  assert.equal(h.appended[0].wakeSubscriberInstanceIds, undefined);
  assert.equal(h.woken.length, 1);
  assert.equal(h.woken[0].targetInstanceId, undefined, "legacy relation falls back to channel-level resting wake");
});

test("commitGroupShaForWorkflowRun groups commit/tag runs by SHA without workflow-name allowlists and keeps New branch standalone", () => {
  const sha = "628cb5335598d7104a0bb207729c893f1ee2f32c";
  assert.equal(
    commitGroupShaForWorkflowRun({
      event: "workflow_dispatch",
      headBranch: "main",
      headSha: sha,
      displayTitle: `Production Release Intent beta hub at ${sha}`,
    }),
    "628cb53",
  );
  assert.equal(
    commitGroupShaForWorkflowRun({
      event: "workflow_dispatch",
      headBranch: "main",
      headSha: sha,
      displayTitle: `Production Release train from ${sha}`,
    }),
    "628cb53",
  );
  assert.equal(
    commitGroupShaForWorkflowRun({
      event: "workflow_dispatch",
      headBranch: "xmatrix-v4.16.1-beta.86",
      headSha: "0b2db015704bb74278788e13e0136611499f5e20",
      displayTitle: "Production Release xmatrix-v4.16.1-beta.86 hub",
    }),
    "0b2db01",
  );
  assert.equal(
    commitGroupShaForWorkflowRun({
      event: "push",
      headBranch: "main",
      headSha: sha,
      displayTitle: "feat: anything",
    }),
    "628cb53",
  );
  assert.equal(
    commitGroupShaForWorkflowRun({
      event: "workflow_dispatch",
      headBranch: "main",
      headSha: sha,
      displayTitle: "New branch",
    }),
    undefined,
    "commit-independent utility dispatch gets its own standalone block",
  );
  assert.equal(
    commitGroupShaForWorkflowRun({
      event: "pull_request",
      headBranch: "feat/foo",
      headSha: sha,
      displayTitle: "CI",
      pullRequestNumbers: [42],
    }),
    undefined,
    "PR-scoped workflow run does not collide with main commit block",
  );
});

async function loadChannelMessagesForGitHubFactUpsert({ onUpdate, onAppend }) {
  const updateCommandIds = [];
  const appendCommandIds = [];
  const aboutSchedules = [];
  const channelMessages = await loadCommonJsSourceModule(new URL("../src/channel-messages.ts", import.meta.url), (name) => {
    if (name === "@xmatrix/db") return db;
    if (name === "@xmatrix/protocol") return protocol;
    if (name === "./channel-about-schedule") {
      return { scheduleChannelAbout: async (_env, input) => { aboutSchedules.push(input); } };
    }
    if (name === "./postgres-message-authority") {
      return {
        withPostgresMessageRequestScope: async (_env, run) => run({}),
        postgresMessageRoute: async () => ({ spaceId: "space-1" }),
        postgresMessageUpdateAppFact: async (_env, input) => {
          updateCommandIds.push(input.commandId);
          return onUpdate(input, updateCommandIds.length - 1);
        },
        postgresMessageAppend: async (_env, _channelId, command) => {
          appendCommandIds.push(command.commandId);
          return onAppend(command, appendCommandIds.length - 1);
        },
        postgresMessageLiveAudience: async () => ({ recipientUserIds: [], instanceOwnerUserIds: [] }),
      };
    }
    if (name === "./billing-notice") return { postBillingNotice: async () => {} };
    if (name === "./connectors/result-retention") return { armAppResultRetention: async () => {} };
    if (name === "./runtime-transport/runtime-principal-delivery") {
      return {
        deliverToAudience: async () => ({ wokenInstanceIds: [] }),
        RUNTIME_CHANNEL_MESSAGE_URL: "https://runtime.invalid/message",
        RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL: "https://runtime.invalid/event",
        runtimeJsonRequest: () => new Request("https://runtime.invalid"),
      };
    }
    return {};
  });
  return { upsertChannelGitHubFact: channelMessages.upsertChannelGitHubFact, updateCommandIds, appendCommandIds, aboutSchedules };
}

test("upsertChannelGitHubFact recovers from concurrent message_exists and preserves retry commandId suffix at 200 chars", async () => {
  const { MessageAuthorityError } = db;
  const maxCommandId = `product:github-pull-request-follow:${"a".repeat(165)}`;
  assert.equal(maxCommandId.length, 200);

  const harness = await loadChannelMessagesForGitHubFactUpsert({
    onUpdate: async (input, index) => {
      if (index === 0) return null;
      return {
        outcome: input.merge({ xmatrixGitHubPullRequest: { event: "status", state: "ci_running" } }),
        unchanged: false,
        receipt: { sequence: 12, entityVersion: 2 },
      };
    },
    onAppend: async () => {
      throw new MessageAuthorityError("message_exists", 409, "Message already exists");
    },
  });

  const result = await harness.upsertChannelGitHubFact({}, {
    commandId: maxCommandId,
    channelId: "channel-1",
    messageId: "app:github:pr:lambdalabshq/xmatrix#2496:channel-1",
    principal: { kind: "user", id: "user-1" },
    merge: (existing) => ({
      body: existing ? "updated" : "initial",
      appMetadata: { xmatrixGitHubPullRequest: { event: "status", state: existing ? "ci_running" : "open" } },
      unchanged: false,
      terminal: false,
    }),
  });

  assert.equal(result.mode, "edited");
  assert.equal(result.outcome.body, "updated");
  assert.equal(harness.appendCommandIds.length, 1);
  assert.equal(harness.updateCommandIds.length, 2);
  assert.equal(harness.updateCommandIds[0], maxCommandId);
  assert.ok(harness.updateCommandIds[1].length <= 200);
  assert.ok(harness.updateCommandIds[1].endsWith(":r1"), "retry suffix must not be truncated off 200-char commandIds");
  assert.notEqual(harness.updateCommandIds[1], harness.updateCommandIds[0]);
  assert.equal(harness.aboutSchedules.length, 0, "non-terminal GitHub activity fact edit does not schedule About");
});

test("upsertChannelGitHubFact retries message_version_conflict after create race and surfaces non-retryable conflicts", async () => {
  const { MessageAuthorityError } = db;

  const createThenEditRace = await loadChannelMessagesForGitHubFactUpsert({
    onUpdate: async (input, index) => {
      if (index === 0) return null;
      if (index === 1) throw new MessageAuthorityError("message_version_conflict", 409, "Message version changed");
      return {
        outcome: input.merge({ xmatrixGitHubPullRequest: { event: "status", state: "open" } }),
        unchanged: true,
        receipt: { sequence: 12, entityVersion: 3 },
      };
    },
    onAppend: async () => {
      throw new MessageAuthorityError("message_exists", 409, "Message already exists");
    },
  });

  const upsertInput = (commandId, merge = () => ({ body: "initial", appMetadata: {}, unchanged: false, terminal: false })) => ({
    commandId,
    channelId: "channel-1",
    messageId: "app:github:pr:lambdalabshq/xmatrix#99:channel-1",
    principal: { kind: "user", id: "user-1" },
    merge,
  });

  const recovered = await createThenEditRace.upsertChannelGitHubFact(
    {},
    upsertInput("product:github-pull-request-follow:cmd-1:channel-1", () => ({
      body: "same",
      appMetadata: {},
      unchanged: true,
      terminal: false,
    })),
  );
  assert.equal(recovered.mode, "unchanged");
  assert.equal(createThenEditRace.updateCommandIds.length, 3);
  assert.ok(createThenEditRace.updateCommandIds[2].endsWith(":r2"));

  // A persistently missing mutable candidate with message_exists (e.g. deleted row) must surface message_exists cleanly.
  const deletedRow = await loadChannelMessagesForGitHubFactUpsert({
    onUpdate: async () => null,
    onAppend: async () => {
      throw new MessageAuthorityError("message_exists", 409, "Message already exists");
    },
  });
  await assert.rejects(
    () => deletedRow.upsertChannelGitHubFact({}, upsertInput("product:github-pull-request-follow:deleted:channel-1")),
    (error) => error instanceof MessageAuthorityError && error.code === "message_exists" && error.status === 409,
  );
  assert.equal(deletedRow.appendCommandIds.length, 2);

  // Non-retryable authority errors fail immediately on the first attempt.
  const forbidden = await loadChannelMessagesForGitHubFactUpsert({
    onUpdate: async () => {
      throw new MessageAuthorityError("forbidden", 403, "Forbidden");
    },
    onAppend: async () => assert.fail("append must not run after forbidden"),
  });
  await assert.rejects(
    () => forbidden.upsertChannelGitHubFact({}, upsertInput("product:github-pull-request-follow:forbidden:channel-1")),
    (error) => error instanceof MessageAuthorityError && error.code === "forbidden" && error.status === 403,
  );
  assert.equal(forbidden.updateCommandIds.length, 1);
});

test("PR reviews and inline review comments attach as structured pending items and settle across approve, dismiss, thread resolve, and merge", async () => {
  const h = createWebhookHarness([makePrRoute(["channel-1:8"])]);
  const prBlockId = "app:github:pr:lambdalabshq/xmatrix#7:channel-1";
  const prPayload = {
    number: 7,
    title: "feat: reviews as pending items",
    html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7",
    user: { login: "opener" },
  };
  const readFact = () => h.blocks.get(`channel-1:${prBlockId}`)?.appMetadata?.xmatrixGitHubPullRequest;
  const fire = (delivery, event, payload) =>
    dispatchProductGitHubWebhook({ env: {}, event, delivery, payload: { ...base, pull_request: prPayload, ...payload } }, h.dependencies);

  // 1. Bare CHANGES_REQUESTED by alice (empty body) -> clean fallback summary, wakes subscriber, no noisy empty standalone reply.
  await fire("d-rev-1", "pull_request_review", {
    action: "submitted",
    sender: { login: "alice" },
    review: { id: 501, state: "CHANGES_REQUESTED", body: "", user: { login: "alice" }, html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7#pullrequestreview-501" },
  });
  assert.equal(readFact().reviewState, "changes_requested");
  assert.equal(readFact().pendingReviews.length, 1);
  assert.equal(readFact().pendingReviews[0].summary, "请求修改");
  assert.equal(readFact().pendingReviews[0].reviewId, 501);
  assert.equal(h.appended.length, 0, "empty-body review updates PR fact block in place without appending empty chat noise");
  assert.equal(h.woken.length, 1);
  assert.equal(h.woken[0].targetInstanceId, "channel-1:8");

  // 2. Root inline review comment by alice + reply in same thread (reply must NOT duplicate pending item).
  await fire("d-cmt-1", "pull_request_review_comment", {
    action: "created",
    sender: { login: "alice" },
    thread: { node_id: "PRRT_A1" },
    comment: {
      id: 601,
      pull_request_review_id: 501,
      body: "Guard null header before indexing.",
      path: "apps/web/src/timeline.tsx",
      line: 88,
      html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7#discussion_r601",
      user: { login: "alice" },
    },
  });
  await fire("d-cmt-reply", "pull_request_review_comment", {
    action: "created",
    sender: { login: "bob" },
    comment: { id: 602, in_reply_to_id: 601, body: "Agree with alice.", path: "apps/web/src/timeline.tsx", user: { login: "bob" } },
  });
  assert.equal(readFact().pendingReviews.length, 2, "only root inline review comment creates a pending item");

  // 3. Another reviewer (bob) opens a second review comment, then approves his own -> bob's item clears,
  //    but PR MUST stay changes_requested because alice's pending items are still open!
  await fire("d-cmt-bob", "pull_request_review_comment", {
    action: "created",
    sender: { login: "bob" },
    thread: { node_id: "PRRT_B1" },
    comment: {
      id: 603,
      pull_request_review_id: 502,
      body: "Nit: rename helper",
      path: "packages/hub/src/state.ts",
      line: 12,
      html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/7#discussion_r603",
      user: { login: "bob" },
    },
  });
  assert.equal(readFact().pendingReviews.length, 3);
  const wakesBeforeBobApprove = h.woken.length;
  await fire("d-rev-bob-ok", "pull_request_review", {
    action: "submitted",
    sender: { login: "bob" },
    review: { id: 503, state: "APPROVED", body: "", user: { login: "bob" } },
  });
  assert.equal(readFact().pendingReviews.length, 2, "bob approving settles bob's own review_comment without clearing alice's");
  assert.equal(readFact().reviewState, "changes_requested", "PR stays changes_requested while alice's items remain open");
  assert.equal(readFact().resolvedReviewCount, 1);
  assert.equal(h.woken.length, wakesBeforeBobApprove, "partial approval with remaining blockers does not falsely wake as merge-ready");

  // 4. Thread resolved & unresolved via pull_request_review_thread.
  await fire("d-thr-res", "pull_request_review_thread", {
    action: "resolved",
    sender: { login: "alice" },
    thread: { node_id: "PRRT_A1", comments: [{ id: 601 }] },
  });
  assert.equal(readFact().pendingReviews.length, 1);
  assert.equal(readFact().resolvedReviewCount, 2);
  await fire("d-thr-unres", "pull_request_review_thread", {
    action: "unresolved",
    sender: { login: "alice" },
    thread: {
      node_id: "PRRT_A1",
      comments: [{ id: 601, pull_request_review_id: 501, body: "Re-opened guard check", path: "apps/web/src/timeline.tsx", line: 88, user: { login: "alice" } }],
    },
  });
  assert.equal(readFact().pendingReviews.length, 2);

  // 5. Alice approves -> clears BOTH review:alice AND alice's unresolved review_comment (preventing thread-webhook deadlock),
  //    flips PR to approved, and wakes subscriber.
  await fire("d-rev-alice-ok", "pull_request_review", {
    action: "submitted",
    sender: { login: "alice" },
    review: { id: 504, state: "APPROVED", body: "", user: { login: "alice" } },
  });
  assert.equal(readFact().pendingReviews, undefined);
  assert.equal(readFact().reviewState, "approved");
  assert.equal(readFact().resolvedReviewCount, 4);
  assert.equal(h.woken.at(-1).targetInstanceId, "channel-1:8");

  // 6. Dismissed review clears both changes_requested and same-reviewId inline comment.
  await fire("d-rev-carol", "pull_request_review", {
    action: "submitted",
    sender: { login: "carol" },
    review: { id: 505, state: "CHANGES_REQUESTED", body: "Fix race", user: { login: "carol" } },
  });
  await fire("d-cmt-carol", "pull_request_review_comment", {
    action: "created",
    sender: { login: "carol" },
    comment: { id: 605, pull_request_review_id: 505, body: "Line detail", path: "a.ts", line: 9, user: { login: "carol" } },
  });
  assert.equal(readFact().pendingReviews.length, 2);
  await fire("d-rev-carol-dismiss", "pull_request_review", {
    action: "dismissed",
    sender: { login: "admin" },
    review: { id: 505, state: "DISMISSED", user: { login: "carol" } },
  });
  assert.equal(readFact().pendingReviews, undefined);
  assert.equal(readFact().reviewState, "pending_review");

  // 7. Open pending item auto-clears when PR merges.
  await fire("d-rev-dave", "pull_request_review", {
    action: "submitted",
    sender: { login: "dave" },
    review: { id: 506, state: "CHANGES_REQUESTED", body: "Last check", user: { login: "dave" } },
  });
  assert.equal(readFact().pendingReviews.length, 1);
  await fire("d-merge", "pull_request", {
    action: "closed",
    sender: { login: "admin" },
    pull_request: { ...prPayload, merged: true, merge_commit_sha: "abcdef1234567" },
  });
  assert.equal(readFact().state, "merged");
  assert.equal(readFact().pendingReviews, undefined);
});

test("GitHub failure alerts and PR event messages retry without replyToMessageId on invalid_reply_target", async () => {
  const h = createWebhookHarness([makePrRoute(["channel-1:8"])]);
  h.setVerdict({ state: "failed", failed: ["hub"], settledAt: "2026-12-02T08:15:00Z" });
  const baseAppend = h.dependencies.append;
  let rejected = 0;
  h.dependencies.append = async (env, channelId, command) => {
    if (command.residual?.replyToMessageId) {
      rejected += 1;
      return Response.json({ error: "Reply target is unavailable", code: "invalid_reply_target" }, { status: 400 });
    }
    return baseAppend(env, channelId, command);
  };
  await dispatchCheckSuite(h, "d-fail-missing-parent", "completed", "eeee555000000000");
  assert.equal(rejected, 1);
  assert.equal(h.appended.length, 1);
  assert.equal(h.appended[0].residual?.replyToMessageId, undefined);
  assert.match(h.appended[0].commandId, /:no-reply$/u);
});
