import assert from "node:assert/strict";
import test from "node:test";
import { PostgresSpaceControlRepository } from "@xmatrix/db";

import { agentRunHttpRouteAllowed } from "../src/index-shared.ts";
import { configureChannel, createChannel } from "../src/spaces.ts";
import { fanoutSpaceFlowCatalogEvent } from "../src/space-flow-subscription.ts";

const postgresEnv = {
  RELAY_POSTGRES: { connectionString: "postgres://authority.invalid/xmatrix" },
  RELAY_POSTGRES_SHARD_ID: "shard-0",
};

test("fanoutSpaceFlowCatalogEvent pushes open Flow events with scheduleAbout=false and blocks cycles/closed Flows", async () => {
  const upserts = [];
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
  const upsertFact = async (_env, input) => {
    upserts.push(input);
    const outcome = input.merge(undefined);
    return {
      ok: true,
      mode: outcome.unchanged ? "unchanged" : "edited",
      messageId: input.messageId,
      outcome,
      wokenLiveInstanceIds: ["overview-1:1"],
    };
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
  }, { upsertFact });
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
  }, { upsertFact });
  assert.deepEqual(cyclicResult, { notifiedChannelIds: [], wokenInstanceIds: [] });
  assert.equal(subscriberQueries, 0);

  // Open non-subscriber Flow fans out to overview-1 without scheduling channel-about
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
  }, { upsertFact });
  assert.equal(subscriberQueries, 1);
  assert.deepEqual(openResult.notifiedChannelIds, ["overview-1"]);
  assert.deepEqual(openResult.wokenInstanceIds, ["overview-1:1"]);
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].channelId, "overview-1");
  assert.equal(upserts[0].messageId, "app:xmatrix:space-flows:overview-1");
  assert.equal(upserts[0].xmatrixAuthor, true);
  assert.equal(upserts[0].scheduleAbout, false);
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
