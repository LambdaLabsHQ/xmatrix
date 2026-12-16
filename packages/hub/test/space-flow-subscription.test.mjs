import assert from "node:assert/strict";
import test from "node:test";
import { PostgresSpaceControlRepository } from "@xmatrix/db";

import { mergeSpaceFlowFeedFact, spaceFlowFeedFactOf } from "@xmatrix/protocol";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { configureChannel, createChannel } from "../src/spaces.ts";
import {
  deliverInvisibleSpaceFlowSignal,
  fanoutSpaceFlowCatalogEvent,
} from "../src/space-flow-subscription.ts";

const postgresEnv = {
  RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
};

test("fanoutSpaceFlowCatalogEvent delivers invisible Agent-only signals and blocks cycles/closed Flows", async () => {
  const signals = [];
  const cleanups = [];
  let subscriberQueries = 0;
  const repo = {
    async listSpaceFlowSubscribers({ excludeChannelId }) {
      subscriberQueries += 1;
      return [
        { channelId: "overview-1", mode: "open", subscribedByUserId: "user-1" },
        // Even if a buggy query returned the source itself, edge check rejects it
        { channelId: excludeChannelId, mode: "open", subscribedByUserId: "user-1" },
      ];
    },
  };
  const deliverSignal = async (_env, signal) => {
    signals.push(signal);
    return { wokenInstanceIds: ["overview-1:1"] };
  };
  const cleanupLegacyBlock = async (_env, input) => {
    cleanups.push(input);
    return true;
  };

  // Closed source Flow is rejected before any DB query
  const closedResult = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, {
    requestId: "req-closed",
    event: {
      spaceId: "sp-1",
      sourceChannelId: "secret-flow",
      sourceChannelName: "Secret",
      sourceChannelMode: "closed",
      sourceIsSubscriber: false,
      kind: "summary",
      summary: "Top secret",
      at: "2026-12-15T21:00:00.000Z",
    },
  }, { deliverSignal });
  assert.deepEqual(closedResult, { notifiedChannelIds: [], wokenInstanceIds: [] });
  assert.equal(subscriberQueries, 0);

  // Subscribed source Flow is rejected by cycle guard before any DB query
  const cyclicResult = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, {
    requestId: "req-cycle",
    event: {
      spaceId: "sp-1",
      sourceChannelId: "overview-2",
      sourceChannelName: "Overview 2",
      sourceChannelMode: "open",
      sourceIsSubscriber: true,
      kind: "summary",
      summary: "Refreshed overview",
      at: "2026-12-15T21:01:00.000Z",
    },
  }, { deliverSignal });
  assert.deepEqual(cyclicResult, { notifiedChannelIds: [], wokenInstanceIds: [] });
  assert.equal(subscriberQueries, 0);

  // Open non-subscriber Flow delivers an invisible signal to overview-1 without persisting a Flow block
  const openResult = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, {
    requestId: "req-open",
    event: {
      spaceId: "sp-1",
      sourceChannelId: "work-1",
      sourceChannelName: "Release Train",
      sourceChannelMode: "open",
      sourceIsSubscriber: false,
      kind: "summary",
      summary: "Merged PR #3504",
      at: "2026-12-15T21:02:00.000Z",
    },
  }, { deliverSignal, cleanupLegacyBlock });
  assert.equal(subscriberQueries, 1);
  assert.deepEqual(openResult.notifiedChannelIds, ["overview-1"]);
  assert.deepEqual(openResult.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(cleanups.length, 1);
  assert.equal(cleanups[0].channelId, "overview-1");
  assert.equal(cleanups[0].actorUserId, "user-1");
  assert.equal(signals.length, 1);
  assert.equal(signals[0].channelId, "overview-1");
  assert.equal(signals[0].messageId, "app:xmatrix:space-flows:overview-1");
  assert.match(signals[0].body, /不会写入频道正文/u);
  assert.match(signals[0].body, /channel:work-1/u);
  assert.match(signals[0].body, /Merged PR #3504/u);
  assert.ok(spaceFlowFeedFactOf(signals[0].metadata), "signal carries spaceFlowFeed metadata for non-interrupting Agent delivery");
});

test("AgentInstanceRuntimeTransport delivers invisible spaceFlowFeed signal as non-interrupting wake without channel_message_updated or DB window reads", async () => {
  const sent = [];
  let documentWindowReads = 0;
  const socket = {
    readyState: 1,
    send(raw) { sent.push(JSON.parse(raw)); },
    close() {},
  };
  const transport = new AgentInstanceRuntimeTransport({
    authenticate: async () => null,
    readDocumentWindows: async () => {
      documentWindowReads += 1;
      return new Map();
    },
  });
  const now = new Date().toISOString();
  const rehydrated = transport.rehydrate(socket, {
    version: 1,
    domain: "agent_instance",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    session: {
      principal: {
        ownerUserId: "user-1",
        agentId: "agent-overview",
        agentName: "antigravity",
        spaceId: "sp-1",
        runId: "overview-1:1#1",
        executionKey: "overview-1:1",
        channelId: "overview-1",
        machineId: "machine-1",
        hostId: "host-1",
      },
      run: {
        runId: "overview-1:1#1",
        agentId: "agent-overview",
        instanceId: "overview-1:1",
        executionKey: "overview-1:1",
        channelId: "overview-1",
        channelInstanceId: "1",
        machineId: "machine-1",
        hostId: "host-1",
        status: "running",
        instanceStatus: "idle",
      },
      connectedAt: now,
      lastSeenAt: now,
      clientVersion: "5.1.17",
      clientProtocolVersion: 2,
    },
  });
  assert.equal(rehydrated, true);

  const fact = mergeSpaceFlowFeedFact(undefined, {
    spaceId: "sp-1",
    at: "2026-12-15T23:40:00.000Z",
    item: { channelId: "work-1", name: "Work", kind: "summary", summary: "Updated", at: "2026-12-15T23:40:00.000Z" },
  });
  const parsed = parseAgentChannelLiveDelivery({
    channelId: "overview-1",
    messageId: "app:xmatrix:space-flows:overview-1",
    sequence: 1,
    deliveryKind: "update",
    entityVersion: 1797378000001,
    sentAt: "2026-12-15T23:40:00.000Z",
    editedAt: "2026-12-15T23:40:00.000Z",
    body: "[Space Flow 后台实时推送] channel:work-1 更新",
    from: { kind: "system", id: "xmatrix-system", identityId: "xmatrix-system", label: "xMatrix", userId: "", email: "" },
    metadata: fact.appMetadata,
    wakeAllLiveAgents: true,
  });
  assert.ok(parsed, "parseAgentChannelLiveDelivery must accept invisible spaceFlowFeed update signal");

  const result = await transport.deliverChannelMessage(parsed);

  assert.equal(documentWindowReads, 0, "invisible signal must not trigger DB document window reads");
  assert.deepEqual(result.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(sent.length, 1, "only channel_message_received wake is sent, never channel_message_updated");
  assert.equal(sent[0].type, "channel_message_received");
  assert.equal(sent[0].interruptRequested, undefined, "background push must never interrupt active turn");
  assert.equal(sent[0].ackRequired, true);
});

test("deliverInvisibleSpaceFlowSignal wakes resting resident Agents when no live instance is awake", async () => {
  const restingCalls = [];
  const liveCalls = [];
  const baseSignal = {
    channelId: "overview-1",
    messageId: "app:xmatrix:space-flows:overview-1",
    spaceId: "sp-1",
    requestId: "req-sleep-1",
    at: "2026-12-16T06:55:00.000Z",
    body: "[Space Flow 后台实时推送] channel:work-1 更新",
    metadata: mergeSpaceFlowFeedFact(undefined, {
      spaceId: "sp-1",
      at: "2026-12-16T06:55:00.000Z",
      item: { channelId: "work-1", name: "Work", kind: "summary", summary: "Shipped", at: "2026-12-16T06:55:00.000Z" },
    }).appMetadata,
  };

  // 1. When a live instance wakes directly, resting-wake is skipped.
  const liveRes = await deliverInvisibleSpaceFlowSignal(postgresEnv, baseSignal, {
    readLiveAudience: async () => ({ instanceOwnerUserIds: ["user-1"] }),
    deliverLive: async (_env, payload, routing) => {
      liveCalls.push({ payload, routing });
      return { interruptedInstances: [], wokenInstanceIds: ["overview-1:1"] };
    },
    wakeResting: async (_env, input) => {
      restingCalls.push(input);
      return { woken: [], refused: [] };
    },
  });
  assert.deepEqual(liveRes.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(liveCalls.length, 1);
  assert.deepEqual(liveCalls[0].routing.recipientUserIds, []);
  assert.equal(restingCalls.length, 0);

  // 2. When 0 live instances exist (resident Agent went to sleep), wakeRestingInstances wakes it invisibly.
  const sleepRes = await deliverInvisibleSpaceFlowSignal(postgresEnv, baseSignal, {
    readLiveAudience: async () => ({ instanceOwnerUserIds: [] }),
    deliverLive: async () => {
      throw new Error("should not call deliverLive when no live owners exist");
    },
    wakeResting: async (_env, input) => {
      restingCalls.push(input);
      return { woken: [{ instanceId: "overview-1:1", intentId: "intent-1", state: "waiting" }], refused: [] };
    },
  });
  assert.deepEqual(sleepRes.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(restingCalls.length, 1);
  assert.equal(restingCalls[0].channelId, "overview-1");
  assert.equal(restingCalls[0].sourceMessageId, "app:xmatrix:space-flows:overview-1");
  assert.equal(restingCalls[0].actorUserId, undefined, "invisible wake must not post visible rejection cards");
  assert.match(restingCalls[0].prompt, /休眠中被后台实时推送唤醒/u);
  assert.match(restingCalls[0].wakeKey, /^space-flows:overview-1:req-sleep-1$/u);
});

test("createChannel and configureChannel piggyback Space Flow fanout on publishCatalogChanges without starving human UI", async (t) => {
  const catalogPublishes = [];
  const spaceFlowEvents = [];

  t.mock.method(PostgresSpaceControlRepository.prototype, "createChannel", async ({ channelId, spaceId, name, mode }) => ({
    channel: { id: channelId, spaceId, name, mode },
  }));
  t.mock.method(PostgresSpaceControlRepository.prototype, "channelCatalogChangeAudiences", async ({ spaceIds }) =>
    spaceIds.map((spaceId) => ({ spaceId, revision: 9, recipientUserIds: ["human-1"] })));
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space-1");
  t.mock.method(PostgresSpaceControlRepository.prototype, "mutateChannel", async ({ channelId }) => ({
    entityId: channelId,
    entityVersion: 2,
  }));

  let returnedChannel = {
    id: "work-1",
    spaceId: "space-1",
    name: "Work Flow",
    mode: "open",
    summary: "Implemented real-time push",
  };
  t.mock.method(PostgresSpaceControlRepository.prototype, "getChannel", async () => ({
    channel: returnedChannel,
  }));

  const deps = {
    database: { cacheMode: "disabled" },
    publishCatalogChanges: async (changes) => { catalogPublishes.push(changes); },
    fanoutSpaceFlowEvent: async (event) => { spaceFlowEvents.push(event); },
  };

  // 1. Open channel creation publishes to BOTH human WebSocket catalog and Space Flow subscribers
  await createChannel(postgresEnv, {
    commandId: "create-open",
    channelId: "work-1",
    spaceId: "space-1",
    name: "Work Flow",
    mode: "open",
    principal: { kind: "user", id: "human-1" },
  }, deps);
  assert.equal(catalogPublishes.length, 1);
  assert.equal(spaceFlowEvents.length, 1);
  assert.equal(spaceFlowEvents[0].kind, "created");
  assert.equal(spaceFlowEvents[0].sourceChannelId, "work-1");

  // 2. Closed channel creation STILL publishes to human WebSocket catalog, NEVER to Space Flow subscribers
  await createChannel(postgresEnv, {
    commandId: "create-closed",
    channelId: "private-1",
    spaceId: "space-1",
    name: "Private",
    mode: "closed",
    principal: { kind: "user", id: "human-1" },
  }, deps);
  assert.equal(catalogPublishes.length, 2);
  assert.equal(spaceFlowEvents.length, 1);

  // 3. Summary update on a subscribed Flow STILL publishes to human WebSocket catalog (UI stays live!)
  //    and carries sourceIsSubscriber=true so cycle guard cuts Flow-to-Flow propagation.
  returnedChannel = {
    id: "overview-1",
    spaceId: "space-1",
    name: "Live Overview",
    mode: "open",
    summary: "All systems green",
    spaceFlowSubscription: { enabled: true, scope: "open", subscribedAt: "2026-12-15T21:00:00.000Z" },
  };
  await configureChannel(postgresEnv, {
    commandId: "summary-overview",
    actorUserId: "human-1",
    channelId: "overview-1",
    summary: "All systems green",
    at: "2026-12-15T21:03:00.000Z",
  }, deps);
  assert.equal(catalogPublishes.length, 3, "human WebSocket UI must still receive catalog update");
  assert.equal(spaceFlowEvents.length, 2);
  assert.equal(spaceFlowEvents[1].sourceIsSubscriber, true);
});

test("Agent Run HTTP route allowlist admits POST and DELETE /api/channels/:channelId/space-flows", () => {
  const principal = { runId: "run-1", agentId: "agent-1", ownerUserId: "user-1", spaceId: "space-1", channelId: "ch-1" };
  assert.equal(
    agentRunHttpRouteAllowed(new Request("https://hub.invalid/api/channels/ch-1/space-flows", { method: "POST" }), principal),
    true,
  );
  assert.equal(
    agentRunHttpRouteAllowed(new Request("https://hub.invalid/api/channels/ch-1/space-flows", { method: "DELETE" }), principal),
    true,
  );
});
