import assert from "node:assert/strict";
import test from "node:test";

import {
  allowsSpaceFlowFanoutEdge,
  blockFoldOf,
  flushSpaceFlowFeedPendingWake,
  flushSpacePageFeedPendingWake,
  HUB_ROUTES,
  isQuietMessage,
  isSpaceLiveSourceMetadata,
  legacySpaceFlowFeedMessageId,
  mergeSpaceFlowFeedFact,
  mergeSpacePageFeedFact,
  SPACE_FEED_WAKE_COOLDOWN_MS,
  SPACE_FLOW_FEED_MAX_ITEMS,
  SPACE_FLOW_FEED_METADATA_KEY,
  SPACE_PAGE_FEED_MAX_ITEMS,
  SPACE_PAGE_FEED_METADATA_KEY,
  spaceFlowFeedFactOf,
  spaceFlowFeedMessageId,
  spacePageFeedFactOf,
  spacePageFeedMessageId,
  WEB_PROXY_ROUTES,
} from "../dist/index.js";

test("space:flows and space:pages message id and route helpers", () => {
  assert.equal(spaceFlowFeedMessageId("ch-1"), "app:xmatrix:source:space-flows:ch-1");
  assert.equal(spacePageFeedMessageId("ch-1"), "app:xmatrix:source:space-pages:ch-1");
  assert.equal(legacySpaceFlowFeedMessageId("ch-1"), "app:xmatrix:space-flows:ch-1");
  assert.equal(HUB_ROUTES.channel_space_flows("ch/1"), "/api/channels/ch%2F1/space-flows");
  assert.equal(WEB_PROXY_ROUTES.channel_space_flows("ch/1"), "/api/xmatrix/channels/ch%2F1/space-flows");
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

  // Pushing a new summary within cooldown updates the block quietly and defers wake
  const coalesced = mergeSpaceFlowFeedFact(seeded.appMetadata, {
    spaceId: "sp-1",
    at: "2026-12-15T21:01:30.000Z",
    item: { channelId: "ch-b", name: "Beta", summary: "Draft PR #1", kind: "summary", at: "2026-12-15T21:01:30.000Z" },
  });
  assert.equal(coalesced.unchanged, false);
  assert.equal(coalesced.terminal, false, "routine update within cooldown must defer Agent wake");
  assert.equal(coalesced.fact.pendingWakeSince, "2026-12-15T21:01:30.000Z");
  assert.equal(coalesced.fact.lastWokeAt, "2026-12-15T21:00:00.000Z");

  // Flushing before cooldown elapses is a no-op
  const earlyFlush = flushSpaceFlowFeedPendingWake(coalesced.appMetadata, {
    at: "2026-12-15T21:02:00.000Z",
    cooldownMs: SPACE_FEED_WAKE_COOLDOWN_MS,
  });
  assert.equal(earlyFlush.unchanged, true);
  assert.equal(earlyFlush.terminal, false);

  // Flushing once cooldown elapses wakes once and clears pendingWakeSince
  const flushed = flushSpaceFlowFeedPendingWake(coalesced.appMetadata, {
    at: "2026-12-15T21:03:05.000Z",
    cooldownMs: SPACE_FEED_WAKE_COOLDOWN_MS,
  });
  assert.equal(flushed.unchanged, false);
  assert.equal(flushed.terminal, true);
  assert.equal(flushed.fact?.pendingWakeSince, undefined);
  assert.equal(flushed.fact?.lastWokeAt, "2026-12-15T21:03:05.000Z");

  // Pushing a new summary after cooldown wakes live agents and moves item to front
  const updated = mergeSpaceFlowFeedFact(flushed.appMetadata, {
    spaceId: "sp-1",
    at: "2026-12-15T21:07:00.000Z",
    item: { channelId: "ch-b", name: "Beta", summary: "Shipped PR #1", kind: "summary", at: "2026-12-15T21:07:00.000Z" },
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
  assert.equal(isSpaceLiveSourceMetadata(updated.appMetadata), true);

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

test("mergeSpacePageFeedFact coalesces routine edits, wakes immediately on problems, and flushes after cooldown", () => {
  const seeded = mergeSpacePageFeedFact(undefined, {
    spaceId: "sp-1",
    at: "2026-12-18T08:00:00.000Z",
    initialItems: [
      {
        pageId: "pg-1",
        title: "Release Runbook",
        revision: 4,
        summary: "Beta 5.1.28 verified",
        resultKind: "shipped",
        resultText: "Hub 5.1.28-beta.3 deployed",
        blockId: "current",
        blockTitle: "Current",
        at: "2026-12-18T07:55:00.000Z",
      },
    ],
  });
  assert.equal(seeded.terminal, true);
  assert.equal(seeded.unchanged, false);
  assert.equal(isQuietMessage(seeded.appMetadata), true);
  assert.equal(isSpaceLiveSourceMetadata(seeded.appMetadata), true);
  assert.equal(blockFoldOf(seeded.appMetadata)?.kind, "source");
  assert.ok(seeded.appMetadata[SPACE_PAGE_FEED_METADATA_KEY]);
  assert.notEqual(seeded.fact.latest, seeded.fact.items[0]);

  // Routine update within cooldown updates block quietly without waking
  const routine = mergeSpacePageFeedFact(seeded.appMetadata, {
    spaceId: "sp-1",
    at: "2026-12-18T08:01:00.000Z",
    item: {
      pageId: "pg-2",
      title: "Architecture",
      revision: 12,
      summary: "Updated latency notes",
      resultKind: "decided",
      resultText: "Adopt read replicas",
      at: "2026-12-18T08:01:00.000Z",
    },
  });
  assert.equal(routine.unchanged, false);
  assert.equal(routine.terminal, false);
  assert.equal(routine.fact.pendingWakeSince, "2026-12-18T08:01:00.000Z");

  // Flush after cooldown elapses
  const flushed = flushSpacePageFeedPendingWake(routine.appMetadata, {
    at: "2026-12-18T08:04:00.000Z",
  });
  assert.equal(flushed.unchanged, false);
  assert.equal(flushed.terminal, true);
  assert.equal(flushed.fact?.pendingWakeSince, undefined);

  // Urgent `problem` result inside cooldown bypasses debounce and wakes immediately
  const problem = mergeSpacePageFeedFact(flushed.appMetadata, {
    spaceId: "sp-1",
    at: "2026-12-18T08:04:30.000Z",
    item: {
      pageId: "pg-3",
      title: "Production Health",
      revision: 9,
      summary: "Connection pool spike",
      resultKind: "problem",
      resultText: "PG pool saturated on shard-0",
      at: "2026-12-18T08:04:30.000Z",
    },
  });
  assert.equal(problem.unchanged, false);
  assert.equal(problem.terminal, true, "problem page results must bypass wake cooldown");
  assert.equal(problem.fact.pendingWakeSince, undefined);
  assert.match(problem.body, /page:pg-3（Production Health · r9） — \[problem\] PG pool saturated/u);
  assert.deepEqual(spacePageFeedFactOf(problem.appMetadata), problem.fact);
  assert.equal(problem.fact.items.length <= SPACE_PAGE_FEED_MAX_ITEMS, true);
});
