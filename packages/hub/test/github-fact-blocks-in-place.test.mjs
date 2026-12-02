import assert from "node:assert/strict";
import { test } from "node:test";

import { commitGroupShaForWorkflowRun } from "../src/github-fact-block-state.ts";
import { dispatchProductGitHubWebhook } from "../src/product-github-webhook-authority-adapter.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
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
    clientVersion: "4.16.1",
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
