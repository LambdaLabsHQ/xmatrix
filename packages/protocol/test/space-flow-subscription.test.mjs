import assert from "node:assert/strict";
import test from "node:test";

import {
  allowsSpaceFlowFanoutEdge,
  blockFoldOf,
  channelSpaceFlowSubscription,
  HUB_ROUTES,
  isQuietMessage,
  legacySpaceFlowFeedMessageId,
  mergeSpaceFlowFeedFact,
  SPACE_FLOW_FEED_MAX_ITEMS,
  SPACE_FLOW_FEED_METADATA_KEY,
  spaceFlowFeedFactOf,
  spaceFlowFeedMessageId,
  WEB_PROXY_ROUTES,
} from "../dist/index.js";

test("space:flows message id and route helpers", () => {
  assert.equal(spaceFlowFeedMessageId("ch-1"), "app:xmatrix:source:space-flows:ch-1");
  assert.equal(legacySpaceFlowFeedMessageId("ch-1"), "app:xmatrix:space-flows:ch-1");
  assert.equal(HUB_ROUTES.channel_space_flows("ch/1"), "/api/channels/ch%2F1/space-flows");
  assert.equal(WEB_PROXY_ROUTES.channel_space_flows("ch/1"), "/api/xmatrix/channels/ch%2F1/space-flows");
});

test("channelSpaceFlowSubscription validates metadata strictly", () => {
  assert.equal(channelSpaceFlowSubscription(undefined), undefined);
  assert.equal(channelSpaceFlowSubscription({ spaceFlowSubscription: { enabled: false } }), undefined);
  assert.equal(
    channelSpaceFlowSubscription({
      spaceFlowSubscription: { enabled: true, scope: "closed", subscribedAt: "2026-12-15T21:00:00.000Z" },
    }),
    undefined,
  );
  assert.deepEqual(
    channelSpaceFlowSubscription({
      spaceFlowSubscription: {
        enabled: true,
        scope: "open",
        subscribedAt: "2026-12-15T21:00:00.000Z",
        subscribedByUserId: "u-1",
      },
    }),
    {
      enabled: true,
      scope: "open",
      subscribedAt: "2026-12-15T21:00:00.000Z",
      subscribedByUserId: "u-1",
    },
  );
});

test("allowsSpaceFlowFanoutEdge blocks closed Flows, self-loops, and mutual subscriber cycles", () => {
  assert.equal(
    allowsSpaceFlowFanoutEdge({
      sourceChannelId: "flow-work",
      sourceChannelMode: "open",
      sourceIsSubscriber: false,
      targetChannelId: "flow-overview",
    }),
    true,
  );
  assert.equal(
    allowsSpaceFlowFanoutEdge({
      sourceChannelId: "flow-secret",
      sourceChannelMode: "closed",
      sourceIsSubscriber: false,
      targetChannelId: "flow-overview",
    }),
    false,
    "closed Flows must never fan out",
  );
  assert.equal(
    allowsSpaceFlowFanoutEdge({
      sourceChannelId: "flow-overview",
      sourceChannelMode: "open",
      sourceIsSubscriber: false,
      targetChannelId: "flow-overview",
    }),
    false,
    "self-edges must be rejected",
  );
  assert.equal(
    allowsSpaceFlowFanoutEdge({
      sourceChannelId: "flow-overview-a",
      sourceChannelMode: "open",
      sourceIsSubscriber: true,
      targetChannelId: "flow-overview-b",
    }),
    false,
    "mutual space:flows subscriber edges form a 2-cycle and must be cut",
  );
});

test("mergeSpaceFlowFeedFact seeds quietly, wakes on real delta, deduplicates identical updates, and caps items", () => {
  const seeded = mergeSpaceFlowFeedFact(undefined, {
    spaceId: "sp-1",
    at: "2026-12-15T21:00:00.000Z",
    initialItems: [
      { channelId: "ch-a", name: "Alpha", summary: "Initial work", kind: "summary", at: "2026-12-15T20:55:00.000Z" },
    ],
  });
  assert.equal(seeded.terminal, true);
  assert.equal(seeded.unchanged, false);
  assert.equal(seeded.fact.items.length, 1);
  assert.equal(isQuietMessage(seeded.appMetadata), true);
  assert.equal(blockFoldOf(seeded.appMetadata)?.kind, "source");
  assert.equal(blockFoldOf(seeded.appMetadata)?.defaultCollapsed, true);
  assert.notEqual(seeded.fact.latest, seeded.fact.items[0], "latest and items[0] must not share object identity (CanonicalCloneCborV1)");

  // Pushing the exact same content is a no-op (no wake)
  const dup = mergeSpaceFlowFeedFact(seeded.appMetadata, {
    spaceId: "sp-1",
    at: "2026-12-15T21:01:00.000Z",
    item: { channelId: "ch-a", name: "Alpha", summary: "Initial work", kind: "summary", at: "2026-12-15T21:01:00.000Z" },
  });
  assert.equal(dup.unchanged, true);
  assert.equal(dup.terminal, false);

  // Pushing a new summary wakes live agents and moves item to front
  const updated = mergeSpaceFlowFeedFact(seeded.appMetadata, {
    spaceId: "sp-1",
    at: "2026-12-15T21:02:00.000Z",
    item: { channelId: "ch-b", name: "Beta", summary: "Shipped PR #1", kind: "summary", at: "2026-12-15T21:02:00.000Z" },
  });
  assert.equal(updated.unchanged, false);
  assert.equal(updated.terminal, true);
  assert.equal(updated.fact.latest?.channelId, "ch-b");
  assert.notEqual(updated.fact.latest, updated.fact.items[0], "merged latest and items[0] must be distinct objects");
  assert.deepEqual(updated.fact.items.map((item) => item.channelId), ["ch-b", "ch-a"]);
  assert.match(updated.body, /channel:ch-b（Beta） — Shipped PR #1/u);
  const parsed = spaceFlowFeedFactOf(updated.appMetadata);
  assert.deepEqual(parsed, updated.fact);
  assert.notEqual(parsed?.latest, parsed?.items[0], "parsed latest and items[0] must be distinct objects");
  assert.ok(updated.appMetadata[SPACE_FLOW_FEED_METADATA_KEY]);

  // Rolling cap stays bounded at SPACE_FLOW_FEED_MAX_ITEMS
  let meta = updated.appMetadata;
  for (let i = 0; i < SPACE_FLOW_FEED_MAX_ITEMS + 5; i += 1) {
    const step = mergeSpaceFlowFeedFact(meta, {
      spaceId: "sp-1",
      at: `2026-12-15T21:${String(10 + i).padStart(2, "0")}:00.000Z`,
      item: { channelId: `ch-${i}`, name: `Flow ${i}`, kind: "created", at: `2026-12-15T21:${String(10 + i).padStart(2, "0")}:00.000Z` },
    });
    meta = step.appMetadata;
  }
  const finalFact = spaceFlowFeedFactOf(meta);
  assert.equal(finalFact?.items.length, SPACE_FLOW_FEED_MAX_ITEMS);
  assert.equal(finalFact?.latest?.channelId, `ch-${SPACE_FLOW_FEED_MAX_ITEMS + 4}`);
});
