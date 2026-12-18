import assert from "node:assert/strict";
import test from "node:test";
import {
  isReplayedSpaceControlResult,
  markReplayedSpaceControlResult,
  PostgresSpaceControlRepository,
} from "@xmatrix/db";

import {
  SPACE_CONNECTOR,
  SPACE_FLOW_SOURCE,
  SPACE_PAGE_SOURCE,
  parseConnectorInvocation,
  blockFoldOf,
  isQuietMessage,
  mergeSpaceFlowFeedFact,
  spaceFlowFeedFactOf,
  spacePageFeedFactOf,
} from "@xmatrix/protocol";
import { connectorForCommand } from "../src/connectors/registry.ts";
import { parseConnectorSubscription, nextSubscriptionFeatures } from "../src/connectors/subscription-parse.ts";
import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { AgentInstanceRuntimeTransport } from "../src/runtime-transport/agent-instance-port.ts";
import { parseAgentChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { configureChannel, createChannel } from "../src/spaces.ts";
import {
  fanoutSpaceFlowCatalogEvent,
  fanoutSpacePageSummaryEvent,
  flushDueSpaceFeedWakes,
  notifySubscribedSpaceFlowSnapshot,
  notifySubscribedSpacePageSnapshot,
} from "../src/space-flow-subscription.ts";
import { createInMemoryGitHubFactStore } from "./support/github-fact-harness.mjs";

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
  const pageSub = parseConnectorSubscription(SPACE_CONNECTOR, "@space:subscribe:pages");
  assert.equal(pageSub.ok, true);
  assert.equal(pageSub.sourceRef, SPACE_PAGE_SOURCE);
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

  const append = await transport.deliverChannelMessage({
    ...parsed, deliveryKind: undefined, editedAt: undefined, entityVersion: 1, messageId: "new-source", sequence: 2,
  });
  assert.deepEqual(append.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(sent[2].type, "channel_message_received");
  assert.equal(sent[2].deliveryIntent, undefined);
  assert.equal(sent[2].interruptRequested, undefined);
});

test("committed quiet revisions coalesce inside cooldown and reach sleeping peers once cooled down", async () => {
  const store = createInMemoryGitHubFactStore({ wokenLiveInstanceIds: ["overview:1"] });
  const repository = { connectorEventRoutes: async () => [
    { spaceId: "sp", channelId: "overview", features: ["updates"], authorityRootUserId: "owner" },
  ] };
  const publish = (requestId, summary, at) => fanoutSpaceFlowCatalogEvent(postgresEnv, repository, {
    requestId,
    event: { spaceId: "sp", sourceChannelId: "flow", sourceChannelName: "Work", sourceChannelMode: "open",
      kind: "summary", summary, at },
  }, { upsertFact: store.upsertAppFact, cleanupLegacyBlock: async () => true });
  await publish("first", "Changed", "2026-12-16T08:00:00.000Z");
  await publish("burst", "Drafting", "2026-12-16T08:00:30.000Z");
  await publish("second", "Shipped", "2026-12-16T08:05:00.000Z");
  await publish("replayed", "Shipped", "2026-12-16T08:05:10.000Z");
  const id = "app:xmatrix:source:space-flows:overview";
  // Burst update updates live readers without waking Agents (wakeAllLiveAgents undefined/false)
  assert.deepEqual(
    store.published.map(frame => [frame.messageId, Boolean(frame.wakeAllLiveAgents)]),
    [[id, true], [id, false], [id, true]],
  );
  assert.deepEqual(store.woken.map(call => [call.sourceMessageId, call.sourceEntityVersion, call.targetInstanceId]),
    [[id, 1, undefined], [id, 3, undefined]]);
  assert.match(store.woken[1].prompt, /Shipped/u);
});

test("fanoutSpacePageSummaryEvent, snapshot seed, and flushDueSpaceFeedWakes work end-to-end", async () => {
  const store = createInMemoryGitHubFactStore({ wokenLiveInstanceIds: [] });
  const repository = {
    async connectorEventRoutes({ sourceRef, connectionId }) {
      assert.equal(connectionId, "sp-1:space");
      assert.equal(sourceRef, SPACE_PAGE_SOURCE);
      return [{ spaceId: "sp-1", channelId: "overview-1", features: ["updates"], authorityRootUserId: "user-1" }];
    },
  };

  await notifySubscribedSpacePageSnapshot(postgresEnv, {
    commandId: "seed-pages",
    spaceId: "sp-1",
    channelId: "overview-1",
    actorUserId: "user-1",
    at: "2026-12-18T08:00:00.000Z",
  }, {
    listRecentPages: async () => [{
      spaceId: "sp-1",
      pageId: "pg-1",
      title: "Runbook",
      revision: 3,
      summary: "Healthy",
      at: "2026-12-18T07:50:00.000Z",
    }],
    upsertFact: store.upsertAppFact,
  });
  assert.equal(store.woken.length, 1);

  // Routine page update within 3m cooldown updates block quietly without waking
  const coalesced = await fanoutSpacePageSummaryEvent(postgresEnv, repository, {
    requestId: "req-routine",
    event: {
      spaceId: "sp-1",
      pageId: "pg-2",
      title: "Growth",
      revision: 5,
      summary: "Updated metrics",
      resultKind: "number",
      resultText: "WAU 12 -> 18",
      at: "2026-12-18T08:01:00.000Z",
    },
  }, { upsertFact: store.upsertAppFact });
  assert.deepEqual(coalesced.notifiedChannelIds, ["overview-1"]);
  assert.deepEqual(coalesced.wokenInstanceIds, []);
  assert.equal(store.woken.length, 1);

  // Minute flush before cooldown is a no-op; after cooldown wakes once
  const listRoutes = async () => [{
    spaceId: "sp-1",
    channelId: "overview-1",
    sourceRef: SPACE_PAGE_SOURCE,
    authorityRootUserId: "user-1",
    features: ["updates"],
  }];
  const early = await flushDueSpaceFeedWakes(postgresEnv, {
    nowIso: () => "2026-12-18T08:02:00.000Z",
    listRoutes,
    upsertFact: store.upsertAppFact,
  });
  assert.deepEqual(early.flushedChannelIds, []);

  const due = await flushDueSpaceFeedWakes(postgresEnv, {
    nowIso: () => "2026-12-18T08:03:30.000Z",
    listRoutes,
    upsertFact: store.upsertAppFact,
  });
  assert.deepEqual(due.flushedChannelIds, ["overview-1"]);
  assert.equal(store.woken.length, 2);

  // Urgent problem result inside cooldown wakes immediately
  const urgent = await fanoutSpacePageSummaryEvent(postgresEnv, repository, {
    requestId: "req-problem",
    event: {
      spaceId: "sp-1",
      pageId: "pg-3",
      title: "Stability",
      revision: 9,
      summary: "Pool exhausted",
      resultKind: "problem",
      resultText: "Shard-0 connections exhausted",
      at: "2026-12-18T08:04:00.000Z",
    },
  }, { upsertFact: store.upsertAppFact });
  assert.deepEqual(urgent.notifiedChannelIds, ["overview-1"]);
  assert.equal(store.woken.length, 3);
  assert.match(store.woken[2].prompt, /\[problem\] Shard-0 connections exhausted/u);
  const storedPageBlock = store.blocks.get("overview-1:app:xmatrix:source:space-pages:overview-1");
  assert.ok(spacePageFeedFactOf(storedPageBlock?.appMetadata));
});

function setupSpaceFlowCatalogMocks(t, options = {}) {
  const catalogPublishes = [];
  const spaceFlowEvents = [];
  let createCalls = 0;
  let mutateCalls = 0;
  let returnedChannel = options.initialChannel ?? {
    id: "work-1",
    spaceId: "space-1",
    name: "Work Flow",
    mode: "open",
    summary: "Implemented real-time push",
  };

  t.mock.method(PostgresSpaceControlRepository.prototype, "createChannel", async ({ channelId, spaceId, name, mode }) => {
    createCalls += 1;
    const result = {
      ...(options.createdAt ? { id: channelId, createdAt: options.createdAt } : {}),
      channel: { id: channelId, spaceId, name, mode },
    };
    return options.replayAfterFirst && createCalls > 1 ? markReplayedSpaceControlResult(result) : result;
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "channelCatalogChangeAudiences", async ({ spaceIds }) =>
    spaceIds.map((spaceId) => ({ spaceId, revision: 9, recipientUserIds: ["human-1"] })));
  t.mock.method(PostgresSpaceControlRepository.prototype, "resolveChannelSpaceId", async () => "space-1");
  t.mock.method(PostgresSpaceControlRepository.prototype, "mutateChannel", async ({ channelId }) => {
    mutateCalls += 1;
    const result = { entityId: channelId, entityVersion: 2 };
    return options.replayAfterFirst && mutateCalls > 1 ? markReplayedSpaceControlResult(result) : result;
  });
  t.mock.method(PostgresSpaceControlRepository.prototype, "getChannel", async () => ({
    channel: returnedChannel,
  }));

  const deps = {
    database: { cacheMode: "disabled" },
    publishCatalogChanges: async (changes) => { catalogPublishes.push(changes); },
    fanoutSpaceFlowEvent: async (event) => { spaceFlowEvents.push(event); },
  };
  return {
    catalogPublishes,
    spaceFlowEvents,
    deps,
    setReturnedChannel(next) { returnedChannel = next; },
  };
}

test("createChannel and configureChannel piggyback Space Flow fanout on publishCatalogChanges without starving human UI", async (t) => {
  const { catalogPublishes, spaceFlowEvents, deps, setReturnedChannel } = setupSpaceFlowCatalogMocks(t);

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

  setReturnedChannel({
    id: "overview-1",
    spaceId: "space-1",
    name: "Live Overview",
    mode: "open",
    summary: "All systems green",
  });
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
  const { catalogPublishes, spaceFlowEvents, deps } = setupSpaceFlowCatalogMocks(t, {
    createdAt: "2026-12-16T09:19:44.000Z",
    replayAfterFirst: true,
    initialChannel: {
      id: "work-1",
      spaceId: "space-1",
      name: "Work Flow",
      mode: "open",
      summary: "Updated summary",
    },
  });

  const createPayload = {
    commandId: "conversation:work-1",
    channelId: "work-1",
    spaceId: "space-1",
    name: "Work Flow",
    mode: "open",
    principal: { kind: "user", id: "human-1" },
  };
  const firstCreate = await createChannel(postgresEnv, createPayload, deps);
  assert.equal(isReplayedSpaceControlResult(firstCreate), false);
  assert.equal(spaceFlowEvents.length, 1);
  assert.equal(spaceFlowEvents[0].at, "2026-12-16T09:19:44.000Z");

  // Replayed createChannel (e.g. openConversation) skips Space Flow fanout so
  // space-flows:<subscriber>:<commandId> never collides with a new timestamp.
  const replayedCreate = await createChannel(postgresEnv, createPayload, deps);
  assert.equal(isReplayedSpaceControlResult(replayedCreate), true);
  assert.deepEqual(Object.keys(replayedCreate).sort(), ["channel", "createdAt", "id"]);
  assert.equal(catalogPublishes.length, 2);
  assert.equal(spaceFlowEvents.length, 1);

  const configurePayload = {
    commandId: "channel-about:work-1:1",
    actorUserId: "human-1",
    channelId: "work-1",
    summary: "Updated summary",
    at: "2026-12-16T09:20:00.000Z",
  };
  await configureChannel(postgresEnv, configurePayload, deps);
  await configureChannel(postgresEnv, { ...configurePayload, at: "2026-12-16T09:21:00.000Z" }, deps);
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
