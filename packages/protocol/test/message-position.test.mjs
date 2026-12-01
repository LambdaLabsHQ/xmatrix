import assert from "node:assert/strict";
import test from "node:test";
import {
  compareMessagePosition,
  defaultMessagePosition,
  isValidMessagePosition,
  MAX_MESSAGE_POSITION_LENGTH,
  messagePositionBetween,
} from "../dist/index.js";

test("defaultMessagePosition matches 19-digit zero-padded sequence order", () => {
  const first = defaultMessagePosition(1);
  const ninth = defaultMessagePosition(9);
  const tenth = defaultMessagePosition(10);
  const large = defaultMessagePosition(9_007_199_254_740_991);
  assert.equal(first, "0000000000000000001");
  assert.equal(tenth, "0000000000000000010");
  assert.ok(first < ninth && ninth < tenth && tenth < large);
  assert.ok(isValidMessagePosition(first));
});

test("messagePositionBetween handles 5000 consecutive under:X appends in strict order with compact keys", () => {
  let lo = defaultMessagePosition(1);
  const hi = defaultMessagePosition(2);
  const keys = [];
  for (let i = 0; i < 5_000; i++) {
    const next = messagePositionBetween(lo, hi);
    assert.equal(next.saturated, false, `unexpected saturation at step ${i}`);
    assert.ok(lo < next.position, `step ${i}: expected ${lo} < ${next.position}`);
    assert.ok(next.position < hi, `step ${i}: expected ${next.position} < ${hi}`);
    assert.ok(isValidMessagePosition(next.position));
    keys.push(next.position);
    lo = next.position;
  }
  assert.equal(keys.length, 5_000);
  // Base-62 near-lo stepping extends ~1 char per 61 inserts: 19 + ~82 = ~101 chars.
  assert.ok(
    lo.length < 130,
    `expected compact key after 5000 sequential inserts, got length ${lo.length}`,
  );
  const sorted = [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepEqual(sorted, keys);
});

test("messagePositionBetween handles boundary across decimal carry (009..010) and repeated front inserts", () => {
  const carry = messagePositionBetween(defaultMessagePosition(9), defaultMessagePosition(10));
  assert.equal(carry.saturated, false);
  assert.ok(defaultMessagePosition(9) < carry.position);
  assert.ok(carry.position < defaultMessagePosition(10));

  const lo = defaultMessagePosition(5);
  let hi = defaultMessagePosition(6);
  for (let i = 0; i < 100; i++) {
    const next = messagePositionBetween(lo, hi);
    assert.equal(next.saturated, false);
    assert.ok(lo < next.position && next.position < hi);
    hi = next.position;
  }
});

test("messagePositionBetween saturates gracefully at the 512-byte ceiling without rejecting", () => {
  const saturatedLo = `${defaultMessagePosition(1)}${"z".repeat(MAX_MESSAGE_POSITION_LENGTH - 19)}`;
  const hi = defaultMessagePosition(2);
  assert.equal(saturatedLo.length, MAX_MESSAGE_POSITION_LENGTH);
  const result = messagePositionBetween(saturatedLo, hi);
  assert.equal(result.saturated, true);
  assert.equal(result.position, saturatedLo);

  // Even after saturation, total order remains deterministic via messageId tie-breaking.
  const first = { position: result.position, messageId: "00000000-0000-4000-8000-000000000001" };
  const second = { position: result.position, messageId: "00000000-0000-4000-8000-000000000002" };
  assert.ok(compareMessagePosition(first, second) < 0);
  assert.ok(compareMessagePosition(second, first) > 0);
});

test("messagePositionBetween handles impossible trailing-zero interval without exceeding hi", () => {
  const lo = defaultMessagePosition(1);
  const impossibleHi = `${lo}0`;
  const result = messagePositionBetween(lo, impossibleHi);
  assert.equal(result.saturated, true);
  assert.equal(result.position, lo);
});
