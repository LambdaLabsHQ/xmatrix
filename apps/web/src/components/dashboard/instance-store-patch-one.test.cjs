const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { createRealtimeChannels } = require("./instance-store.ts");
const { placeChannel } = require("./workspace-admin-views.tsx");

function makeChannels(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `ch-${i}`,
    spaceId: "space-1",
    name: `flow-${i}`,
    mode: "open",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: new Date(Date.UTC(2026, 11, 12, 0, 0, count - i)).toISOString(),
    messageCount: 40,
    historyHeadSequence: 40,
    lastMessageSequence: 40,
  }));
}

test("patchOne matches set(placeChannel) order, catalog promotion, and key notifications on 1,000 Flows", () => {
  const initial = makeChannels(1000);
  const legacyStore = createRealtimeChannels(initial);
  const fastStore = createRealtimeChannels(initial);

  const legacyNotified = [];
  const fastNotified = [];
  legacyStore.subscribeKey("ch-500", () => legacyNotified.push("ch-500"));
  fastStore.subscribeKey("ch-500", () => fastNotified.push("ch-500"));
  let fastCatalogFires = 0;
  fastStore.subscribeCatalog(() => { fastCatalogFires += 1; });

  for (let step = 0; step < 120; step += 1) {
    const isCatalog = step % 6 === 0;
    const id = isCatalog ? "ch-0" : `ch-${500 + (step % 100)}`;
    const updatedAt = new Date(Date.UTC(2026, 11, 12, 23, 0, step)).toISOString();
    const seq = 41 + step;

    legacyStore.set((current) => {
      const idx = current.findIndex((c) => c.id === id);
      if (idx < 0) return current;
      const next = { ...current[idx], updatedAt, messageCount: seq, historyHeadSequence: seq };
      return placeChannel(current, idx, next);
    }, isCatalog ? "catalog" : "live");

    fastStore.patchOne(
      id,
      (channel) => ({ ...channel, updatedAt, messageCount: seq, historyHeadSequence: seq }),
      placeChannel,
      isCatalog ? "catalog" : "live",
    );
  }

  assert.deepEqual(legacyNotified, fastNotified);
  assert.equal(fastCatalogFires, 20);
  assert.deepEqual(
    fastStore.getSnapshot().map((c) => [c.id, c.messageCount]),
    legacyStore.getSnapshot().map((c) => [c.id, c.messageCount]),
  );

  legacyStore.promote();
  fastStore.promote();
  assert.deepEqual(
    fastStore.getCatalogSnapshot().map((c) => [c.id, c.messageCount]),
    legacyStore.getCatalogSnapshot().map((c) => [c.id, c.messageCount]),
  );

  // Benchmark 120 message updates across 1,000 Flows (warmup + 5 timed rounds).
  const rounds = 5;
  const legacyTimes = [];
  const fastTimes = [];
  for (let r = -1; r < rounds; r += 1) {
    const s1 = createRealtimeChannels(initial);
    const t0 = performance.now();
    for (let step = 0; step < 120; step += 1) {
      const isCatalog = step % 6 === 0;
      const id = isCatalog ? "ch-0" : `ch-${100 + step}`;
      const updatedAt = new Date(Date.UTC(2026, 11, 12, 23, 10, step)).toISOString();
      s1.set((current) => {
        const idx = current.findIndex((c) => c.id === id);
        return placeChannel(current, idx, { ...current[idx], updatedAt, messageCount: 41 + step });
      }, isCatalog ? "catalog" : "live");
    }
    const dt1 = performance.now() - t0;

    const s2 = createRealtimeChannels(initial);
    const t2 = performance.now();
    for (let step = 0; step < 120; step += 1) {
      const isCatalog = step % 6 === 0;
      const id = isCatalog ? "ch-0" : `ch-${100 + step}`;
      const updatedAt = new Date(Date.UTC(2026, 11, 12, 23, 10, step)).toISOString();
      s2.patchOne(
        id,
        (c) => ({ ...c, updatedAt, messageCount: 41 + step }),
        placeChannel,
        isCatalog ? "catalog" : "live",
      );
    }
    const dt2 = performance.now() - t2;
    if (r >= 0) {
      legacyTimes.push(dt1);
      fastTimes.push(dt2);
    }
  }
  legacyTimes.sort((a, b) => a - b);
  fastTimes.sort((a, b) => a - b);
  const medLegacy = legacyTimes[2];
  const medFast = fastTimes[2];
  console.log(
    `[bench 1000-Flows x 120 msgs] set(): ${medLegacy.toFixed(2)} ms (${((medLegacy * 1000) / 120).toFixed(1)} us/msg) -> patchOne(): ${medFast.toFixed(2)} ms (${((medFast * 1000) / 120).toFixed(1)} us/msg) [${(medLegacy / medFast).toFixed(1)}x]`,
  );
  assert.ok(medFast < medLegacy, `expected patchOne (${medFast}ms) < set (${medLegacy}ms)`);
});
