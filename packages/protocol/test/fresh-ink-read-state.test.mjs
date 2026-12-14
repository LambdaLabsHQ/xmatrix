import assert from "node:assert/strict";
import test from "node:test";
import {
  FRESH_INK_MAX_SEEN_BLOCKS,
  mergeChannelFreshInkReadState,
  normalizeChannelFreshInkReadState,
  sameChannelFreshInkReadState,
} from "../dist/index.js";

test("mergeChannelFreshInkReadState is monotonic, commutative, and prunes seenBlocks at or below seenAt", () => {
  const deviceA = {
    seenAt: "2026-12-10T18:00:00.000Z",
    readAt: "2026-12-10T18:05:00.000Z",
    seenBlocks: {
      "m-3": "2026-12-10T18:02:00.000Z",
      "m-4": "2026-12-10T18:06:00.000Z",
    },
  };
  const deviceB = {
    seenAt: "2026-12-10T18:03:00.000Z",
    readAt: "2026-12-10T18:03:00.000Z",
    seenBlocks: {
      "m-4": "2026-12-10T18:04:00.000Z",
      "m-5": "2026-12-10T18:07:00.000Z",
    },
  };

  const ab = mergeChannelFreshInkReadState(deviceA, deviceB);
  const ba = mergeChannelFreshInkReadState(deviceB, deviceA);
  assert.deepEqual(ab, ba);
  assert.equal(sameChannelFreshInkReadState(ab, ba), true);
  assert.deepEqual(ab, {
    seenAt: "2026-12-10T18:03:00.000Z",
    readAt: "2026-12-10T18:05:00.000Z",
    seenBlocks: {
      // m-3 (18:02) pruned because <= merged seenAt (18:03)
      "m-5": "2026-12-10T18:07:00.000Z",
      "m-4": "2026-12-10T18:06:00.000Z",
    },
  });
});

test("normalizeChannelFreshInkReadState bounds seenBlocks to FRESH_INK_MAX_SEEN_BLOCKS newest entries", () => {
  const seenBlocks = {};
  for (let i = 0; i < FRESH_INK_MAX_SEEN_BLOCKS + 10; i += 1) {
    seenBlocks[`m-${i}`] = new Date(Date.parse("2026-12-10T18:00:00.000Z") + (i + 1) * 1000).toISOString();
  }
  const normalized = normalizeChannelFreshInkReadState({
    seenAt: "2026-12-10T18:00:00.000Z",
    seenBlocks,
  });
  assert.ok(normalized?.seenBlocks);
  assert.equal(Object.keys(normalized.seenBlocks).length, FRESH_INK_MAX_SEEN_BLOCKS);
  assert.equal(normalized.seenBlocks["m-0"], undefined);
  assert.ok(normalized.seenBlocks[`m-${FRESH_INK_MAX_SEEN_BLOCKS + 9}`]);
});
