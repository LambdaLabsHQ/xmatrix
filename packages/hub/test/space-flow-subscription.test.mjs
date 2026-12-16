import assert from "node:assert/strict";
import test from "node:test";
import {
  isReplayedSpaceControlResult,
  markReplayedSpaceControlResult,
  PostgresSpaceControlRepository,
} from "@xmatrix/db";

import {
  SPACE_CONNECTOR,
  parseConnectorInvocation,
  blockFoldOf,
  isQuietMessage,
  mergeSpaceFlowFeedFact,
  spaceFlowFeedFactOf,
} from "@xmatrix/protocol";
import { connectorForCommand } from "../src/connectors/registry.ts";
import { parseConnectorSubscription, nextSubscriptionFeatures } from "../src/connectors/subscription-parse.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { configureChannel, createChannel } from "../src/spaces.ts";
import {
  fanoutSpaceFlowCatalogEvent,
  notifySubscribedSpaceFlowSnapshot,
} from "../src/space-flow-subscription.ts";
import { wakeRestingAgentsForBlockChange } from "../src/unified-block-wake.ts";

const postgresEnv = {
  RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
};

test("Space uses ordinary subscribe and unsubscribe commands with one canonical source", () => {
  const command = "@space:subscribe:flows";
  assert.equal(parseConnectorInvocation(command)?.provider, "space");
  assert.equal(connectorForCommand(command)?.id, "space");
  const statement = parseConnectorSubscription(SPACE_CONNECTOR, command);
  assert.equal(statement.sourceRef, "space:flows");
  assert.deepEqual(parseConnectorSubscription(SPACE_CONNECTOR, "@space:subscribe:*"), statement);
  const subscribed = nextSubscriptionFeatures(SPACE_CONNECTOR, [], statement);
  assert.deepEqual(subscribed, ["updates"]);
  const stop = "@space:unsubscribe:flows";
  assert.equal(connectorForCommand(stop)?.id, "space");
  assert.deepEqual(nextSubscriptionFeatures(SPACE_CONNECTOR, subscribed, parseConnectorSubscription(SPACE_CONNECTOR, stop)), []);
  assert.equal(parseConnectorSubscription(SPACE_CONNECTOR, "@space:subscribe:private").ok, false);
});

test("fanoutSpaceFlowCatalogEvent persists a folded quiet live source block and blocks cycles/closed Flows", async () => {
  const upserts = [];
  const cleanups = [];
  let subscriberQueries = 0;
  const repo = {
    async connectorEventRoutes({ originChannelId, sourceRef, connectionId }) {
      subscriberQueries += 1;
      assert.equal(connectionId, "sp-1:space");
      assert.equal(sourceRef, "space:flows");
      const route = { spaceId: "sp-1", channelId: "overview-1", features: ["updates"], authorityRootUserId: "user-1" };
      return originChannelId === "overview-2" ? [] : [route, { ...route, features: [] }, { ...route, spaceId: "elsewhere" }];
    },
  };
  const upsertFact = async (_env, input) => {
    const outcome = input.merge(undefined);
    upserts.push({ input, outcome });
    return {
      ok: true,
      mode: "edited",
      messageId: input.messageId,
      outcome,
      wokenLiveInstanceIds: ["overview-1:1"],
      wokenInstanceIds: ["overview-1:1"],
    };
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
      kind: "summary",
      summary: "Top secret",
      at: "2026-12-15T21:00:00.000Z",
    },
  }, { upsertFact });
  assert.deepEqual(closedResult, { notifiedChannelIds: [], wokenInstanceIds: [] });
  assert.equal(subscriberQueries, 0);

  // The route authority suppresses a source that is itself subscribed.
  const cyclicResult = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, {
    requestId: "req-cycle",
    event: {
      spaceId: "sp-1",
      sourceChannelId: "overview-2",
      sourceChannelName: "Overview 2",
      sourceChannelMode: "open",
      kind: "summary",
      summary: "Refreshed overview",
      at: "2026-12-15T21:01:00.000Z",
    },
  }, { upsertFact });
  assert.deepEqual(cyclicResult, { notifiedChannelIds: [], wokenInstanceIds: [] });
  assert.equal(subscriberQueries, 1);

  // Open non-subscriber Flow persists a folded quiet live source block and wakes via unified path
  const openResult = await fanoutSpaceFlowCatalogEvent(postgresEnv, repo, {
    requestId: "req-open",
    event: {
      spaceId: "sp-1",
      sourceChannelId: "work-1",
      sourceChannelName: "Release Train",
      sourceChannelMode: "open",
      kind: "summary",
      summary: "Merged PR #3504",
      at: "2026-12-15T21:02:00.000Z",
    },
  }, { upsertFact, cleanupLegacyBlock });
  assert.equal(subscriberQueries, 2);
  assert.deepEqual(openResult.notifiedChannelIds, ["overview-1"]);
  assert.deepEqual(openResult.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(cleanups.length, 1);
  assert.equal(cleanups[0].channelId, "overview-1");
  assert.equal(cleanups[0].actorUserId, "user-1");
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].input.channelId, "overview-1");
  assert.equal(upserts[0].input.messageId, "app:xmatrix:source:space-flows:overview-1");
  assert.equal(upserts[0].input.xmatrixAuthor, true);
  assert.equal(upserts[0].input.includeActivityProvenance, false);
  assert.equal(upserts[0].input.scheduleAbout, false);
  assert.equal(upserts[0].input.wakeResting, true);
  assert.match(upserts[0].outcome.body, /channel:work-1/u);
  assert.match(upserts[0].outcome.body, /Merged PR #3504/u);
  assert.ok(spaceFlowFeedFactOf(upserts[0].outcome.appMetadata));
  assert.equal(isQuietMessage(upserts[0].outcome.appMetadata), true);
  assert.equal(blockFoldOf(upserts[0].outcome.appMetadata)?.kind, "source");
  assert.equal(blockFoldOf(upserts[0].outcome.appMetadata)?.defaultCollapsed, true);
});

test("notifySubscribedSpaceFlowSnapshot seeds the folded quiet source block via unified upsert", async () => {
  const upserts = [];
  const res = await notifySubscribedSpaceFlowSnapshot(postgresEnv, {
    commandId: "cmd-seed",
    spaceId: "sp-1",
    channelId: "overview-1",
    actorUserId: "user-1",
    at: "2026-12-16T08:00:00.000Z",
  }, {
    listRecentFlows: async () => [
      { channelId: "work-1", name: "Work", summary: "Shipped", updatedAt: "2026-12-16T07:55:00.000Z" },
    ],
    upsertFact: async (_env, input) => {
      const outcome = input.merge(undefined);
      upserts.push({ input, outcome });
      return {
        ok: true,
        mode: "appended",
        messageId: input.messageId,
        outcome,
        wokenLiveInstanceIds: [],
        wokenInstanceIds: ["overview-1:1"],
      };
    },
  });
  assert.deepEqual(res.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].input.messageId, "app:xmatrix:source:space-flows:overview-1");
  assert.equal(upserts[0].outcome.terminal, true);
  assert.equal(isQuietMessage(upserts[0].outcome.appMetadata), true);
  assert.equal(blockFoldOf(upserts[0].outcome.appMetadata)?.defaultCollapsed, true);
});

test("AgentInstanceRuntimeTransport delivers quiet folded source updates with channel_message_updated and non-interrupting work", async () => {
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
      clientVersion: "5.1.19",
      clientProtocolVersion: 2,
    },
  });
  assert.equal(rehydrated, true);

  const fact = mergeSpaceFlowFeedFact(undefined, {
    spaceId: "sp-1",
    at: "2026-12-16T08:00:00.000Z",
    item: { channelId: "work-1", name: "Work", kind: "summary", summary: "Updated", at: "2026-12-16T08:00:00.000Z" },
  });
  const parsed = parseAgentChannelLiveDelivery({
    channelId: "overview-1",
    messageId: "app:xmatrix:source:space-flows:overview-1",
    sequence: 1,
    deliveryKind: "update",
    entityVersion: 2,
    sentAt: "2026-12-16T08:00:00.000Z",
    editedAt: "2026-12-16T08:00:00.000Z",
    body: fact.body,
    from: { kind: "system", id: "xmatrix-system", identityId: "xmatrix-system", label: "xMatrix", userId: "", email: "" },
    metadata: fact.appMetadata,
    wakeAllLiveAgents: true,
  });
  assert.ok(parsed, "parseAgentChannelLiveDelivery must accept persisted quiet live source update");

  const result = await transport.deliverChannelMessage(parsed);

  assert.equal(documentWindowReads, 0, "quiet live source update skips redundant DB document window reads");
  assert.deepEqual(result.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(sent.length, 2, "persisted live source update sends channel_message_updated plus non-interrupting work wake");
  assert.equal(sent[0].type, "channel_message_updated");
  assert.equal(sent[1].type, "channel_message_received");
  assert.equal(sent[1].interruptRequested, undefined, "live source update must never interrupt active turn");
  assert.equal(sent[1].ackRequired, true);
});

test("wakeRestingAgentsForBlockChange unifies online-first and resting fallback for unscoped and subscriber-scoped updates", async () => {
  const restingCalls = [];
  const fakeWake = async (_env, input) => {
    restingCalls.push(input);
    return {
      woken: [{ instanceId: input.targetInstanceId ?? "overview-1:1", intentId: "intent-1", state: "waiting" }],
      refused: [],
    };
  };

  // 1. Unscoped update when a live instance already woke -> skips resting wake.
  const skipped = await wakeRestingAgentsForBlockChange(postgresEnv, {
    channelId: "overview-1",
    messageId: "app:xmatrix:source:space-flows:overview-1",
    commandId: "cmd-1",
    wakeKey: "wk-1",
    prompt: "Updated",
    wokenLiveInstanceIds: ["overview-1:1"],
  }, fakeWake);
  assert.deepEqual(skipped, []);
  assert.equal(restingCalls.length, 0);

  // 2. Unscoped update when 0 live instances woke -> wakes resting resident Agents cleanly.
  const wokeAll = await wakeRestingAgentsForBlockChange(postgresEnv, {
    channelId: "overview-1",
    messageId: "app:xmatrix:source:space-flows:overview-1",
    commandId: "cmd-2",
    wakeKey: "wk-2",
    prompt: "Updated while resting",
    wokenLiveInstanceIds: [],
  }, fakeWake);
  assert.deepEqual(wokeAll, ["overview-1:1"]);
  assert.equal(restingCalls.length, 1);
  assert.equal(restingCalls[0].targetInstanceId, undefined);
  assert.equal(restingCalls[0].actorUserId, undefined);

  // 3. Subscriber-scoped update wakes ONLY subscribers not already woken live.
  const wokeMissing = await wakeRestingAgentsForBlockChange(postgresEnv, {
    channelId: "overview-1",
    messageId: "app:sentry:fact:issue:1",
    commandId: "cmd-3",
    wakeKey: "wk-3",
    prompt: "Sentry alert",
    subscriberInstanceIds: ["overview-1:1", "overview-1:2"],
    wokenLiveInstanceIds: ["overview-1:1"],
  }, fakeWake);
  assert.deepEqual(wokeMissing, ["overview-1:2"]);
  assert.equal(restingCalls.length, 2);
  assert.equal(restingCalls[1].targetInstanceId, "overview-1:2");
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

  returnedChannel = {
    id: "overview-1",
    spaceId: "space-1",
    name: "Live Overview",
    mode: "open",
    summary: "All systems green",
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
  assert.equal(spaceFlowEvents[1].sourceChannelId, "overview-1");
});

test("createChannel and configureChannel skip Space Flow fanout on idempotent replay and preserve createdAt", async (t) => {
  const catalogPublishes = [];
  const spaceFlowEvents = [];
  let createCalls = 0;
  let mutateCalls = 0;

  t.mock.method(PostgresSpaceControlRepository.prototype, "createChannel", async ({ channelId, spaceId, name, mode }) => {
    createCalls += 1;
    const result = {
      id: channelId,
      createdAt: "2026-12-16T09:19:44.000Z",
      channel: { id: channelId, spaceId, name, mode },
    };
    return createCalls > 1 ? markReplayedSpaceControlResult(result) : result;
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "channelCatalogChangeAudiences", async ({ spaceIds }) =>
    spaceIds.map((spaceId) => ({ spaceId, revision: 10, recipientUserIds: ["human-1"] })));
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space-1");
  t.mock.method(PostgresSpaceControlRepository.prototype, "mutateChannel", async ({ channelId }) => {
    mutateCalls += 1;
    const result = { entityId: channelId, entityVersion: 2 };
    return mutateCalls > 1 ? markReplayedSpaceControlResult(result) : result;
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "getChannel", async () => ({
    channel: {
      id: "work-1",
      spaceId: "space-1",
      name: "Work Flow",
      mode: "open",
      summary: "Updated summary",
    },
  }));

  const deps = {
    database: { cacheMode: "disabled" },
    publishCatalogChanges: async (changes) => { catalogPublishes.push(changes); },
    fanoutSpaceFlowEvent: async (event) => { spaceFlowEvents.push(event); },
  };

  // Fresh open Flow emits a created Space Flow event with the committed createdAt.
  const firstCreate = await createChannel(postgresEnv, {
    commandId: "conversation:work-1",
    channelId: "work-1",
    spaceId: "space-1",
    name: "Work Flow",
    mode: "open",
    principal: { kind: "user", id: "human-1" },
  }, deps);
  assert.equal(isReplayedSpaceControlResult(firstCreate), false);
  assert.equal(spaceFlowEvents.length, 1);
  assert.equal(spaceFlowEvents[0].kind, "created");
  assert.equal(spaceFlowEvents[0].at, "2026-12-16T09:19:44.000Z");

  // Idempotent replay (e.g. openConversation) must NOT re-emit Space Flow fanout
  // or reuse the commandId with a new timestamp (which causes 409 idempotency_conflict).
  const replayedCreate = await createChannel(postgresEnv, {
    commandId: "conversation:work-1",
    channelId: "work-1",
    spaceId: "space-1",
    name: "Work Flow",
    mode: "open",
    principal: { kind: "user", id: "human-1" },
  }, deps);
  assert.equal(isReplayedSpaceControlResult(replayedCreate), true);
  assert.deepEqual(Object.keys(replayedCreate).sort(), ["channel", "createdAt", "id"],
    "replay marker must stay non-enumerable so JSON serialization is unchanged");
  assert.equal(catalogPublishes.length, 2);
  assert.equal(spaceFlowEvents.length, 1);

  // Fresh configureChannel emits summary fanout; idempotent replay skips it.
  await configureChannel(postgresEnv, {
    commandId: "channel-about:work-1:1",
    actorUserId: "human-1",
    channelId: "work-1",
    summary: "Updated summary",
    at: "2026-12-16T09:20:00.000Z",
  }, deps);
  assert.equal(spaceFlowEvents.length, 2);

  await configureChannel(postgresEnv, {
    commandId: "channel-about:work-1:1",
    actorUserId: "human-1",
    channelId: "work-1",
    summary: "Updated summary",
    at: "2026-12-16T09:21:00.000Z",
  }, deps);
  assert.equal(spaceFlowEvents.length, 2);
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
