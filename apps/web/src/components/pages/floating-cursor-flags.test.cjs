const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  FLOATING_CURSOR_GAP_PX,
  computeFloatingFlagLimits,
  packFloatingFlagOffsets,
  resolveConstrainedRowSpan,
} = require("./floating-cursor-flags.ts");

test("resolveConstrainedRowSpan clamps comment cards inside prose and prose inside wide timelines", () => {
  // Comment card (448px wide at [296, 744]) inside desktop prose ([296, 1064]) inside 1360px timeline ([6, 1354]).
  const commentSpan = resolveConstrainedRowSpan(6, 1354, [
    { left: 296, right: 744, inset: FLOATING_CURSOR_GAP_PX },
    { left: 296, right: 1064, inset: 0 },
  ]);
  assert.deepEqual(commentSpan, { left: 302, right: 738, width: 436 });

  // Main prose column ([296, 1064]) inside 1360px timeline ([6, 1354]): never spills into side margins.
  const proseSpan = resolveConstrainedRowSpan(6, 1354, [
    { left: 296, right: 1064, inset: 0 },
  ]);
  assert.deepEqual(proseSpan, { left: 296, right: 1064, width: 768 });

  // Code block (<pre>) overflowing a comment card still intersects cleanly with the comment card.
  const nestedCodeSpan = resolveConstrainedRowSpan(6, 1354, [
    { left: 290, right: 780, inset: FLOATING_CURSOR_GAP_PX },
    { left: 296, right: 744, inset: FLOATING_CURSOR_GAP_PX },
  ]);
  assert.deepEqual(nestedCodeSpan, { left: 302, right: 738, width: 436 });

  // Offscreen / collapsed container never yields negative width.
  const collapsed = resolveConstrainedRowSpan(100, 200, [
    { left: 400, right: 600, inset: FLOATING_CURSOR_GAP_PX },
  ]);
  assert.equal(collapsed.width, 0);
});

test("computeFloatingFlagLimits packs crowded flags within container width and lends spare width from short peers", () => {
  // Two long flags in a 436px comment box split evenly: 215 + 6 + 215 = 436.
  const twoLong = computeFloatingFlagLimits([{ width: 380 }, { width: 340 }], 436);
  assert.deepEqual(twoLong, [215, 215]);
  assert.ok(twoLong[0] + twoLong[1] + FLOATING_CURSOR_GAP_PX <= 436);

  // One short flag (80px) + one long flag (380px): long flag receives the spare width (436 - 80 - 6 = 350).
  const shortAndLong = computeFloatingFlagLimits([{ width: 80 }, { width: 380 }], 436);
  assert.deepEqual(shortAndLong, [215, 350]);
  assert.ok(80 + shortAndLong[1] + FLOATING_CURSOR_GAP_PX <= 436);

  // Previously clamped flag (width 215 at prevLimit 215) expands to 290 when its peer shrinks to 140.
  const afterPeerShrink = computeFloatingFlagLimits(
    [
      { width: 140, prevLimit: 215 },
      { width: 215, prevLimit: 215 },
    ],
    436,
  );
  assert.deepEqual(afterPeerShrink, [215, 290]);

  // Three long flags in a narrow mobile comment box (322px) stay strictly within 322px.
  const threeMobile = computeFloatingFlagLimits(
    [{ width: 280 }, { width: 260 }, { width: 240 }],
    322,
  );
  const sumMobile = threeMobile.reduce((acc, value) => acc + value, 0) + FLOATING_CURSOR_GAP_PX * 2;
  assert.ok(sumMobile <= 322, `expected total ${sumMobile} <= 322`);
  assert.ok(threeMobile.every((value) => value >= 100));

  // Single long flag is bounded to the container width (e.g. 436px comment card < 32rem).
  assert.deepEqual(computeFloatingFlagLimits([{ width: 512 }], 436), [436]);
});

test("packFloatingFlagOffsets keeps crowded flags inside comment cards and prose columns with non-overlapping gaps", () => {
  // Two long cursors sitting at the same caret inside a comment card [302, 738] (width 436).
  const commentLeft = 302;
  const commentWidth = 436;
  const caretX = 350;
  const commentItems = [
    { x: caretX, width: 380.4 },
    { x: caretX, width: 340.7 },
  ];
  const commentLimits = computeFloatingFlagLimits(commentItems, commentWidth);
  const commentOffsets = packFloatingFlagOffsets(commentItems, commentLimits, commentLeft, commentWidth);
  const firstLeft = caretX + commentOffsets[0];
  const firstRight = firstLeft + Math.min(commentLimits[0], 381);
  const secondLeft = caretX + commentOffsets[1];
  const secondRight = secondLeft + Math.min(commentLimits[1], 341);

  assert.ok(firstLeft >= commentLeft, `firstLeft ${firstLeft} < ${commentLeft}`);
  assert.ok(secondRight <= commentLeft + commentWidth, `secondRight ${secondRight} > ${commentLeft + commentWidth}`);
  assert.ok(secondLeft - firstRight >= FLOATING_CURSOR_GAP_PX, `gap ${secondLeft - firstRight} < ${FLOATING_CURSOR_GAP_PX}`);

  // Two long cursors near the right end of desktop prose [296, 1064] (width 768) never spill into outer margins.
  const proseLeft = 296;
  const proseWidth = 768;
  const proseItems = [
    { x: 1020, width: 420 },
    { x: 1050, width: 410 },
  ];
  const proseLimits = computeFloatingFlagLimits(proseItems, proseWidth);
  const proseOffsets = packFloatingFlagOffsets(proseItems, proseLimits, proseLeft, proseWidth);
  const proseFirstLeft = 1020 + proseOffsets[0];
  const proseFirstRight = proseFirstLeft + Math.min(proseLimits[0], 420);
  const proseSecondLeft = 1050 + proseOffsets[1];
  const proseSecondRight = proseSecondLeft + Math.min(proseLimits[1], 410);

  assert.ok(proseFirstLeft >= proseLeft, `proseFirstLeft ${proseFirstLeft} < ${proseLeft}`);
  assert.ok(proseSecondRight <= proseLeft + proseWidth, `proseSecondRight ${proseSecondRight} > ${proseLeft + proseWidth}`);
  assert.ok(proseSecondLeft - proseFirstRight >= FLOATING_CURSOR_GAP_PX);
});
