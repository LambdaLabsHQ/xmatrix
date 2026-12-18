const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  markRecoverySlotFinished,
  markRecoverySlotStarted,
  openingRecoverySlot,
  resetRecoveryTrackerForVisit,
} = require("./use-opening-frame-recovery.ts");

test("opening recovery tracks history and edits in independent per-visit slots", () => {
  let tracker = resetRecoveryTrackerForVisit(
    { visit: "", attempted: new Set(), finished: new Set() },
    "ch-1:v1",
  );
  const historySlot = openingRecoverySlot("ch-1:v1", "history");
  const editsSlot = openingRecoverySlot("ch-1:v1", "edits");
  assert.equal(historySlot, "ch-1:v1:history");
  assert.equal(editsSlot, "ch-1:v1:edits");
  assert.equal(openingRecoverySlot("ch-1:v1", null), null);

  // Starting and finishing history recovery must not consume the edits auto-recovery slot.
  tracker = markRecoverySlotStarted(tracker, "ch-1:v1", historySlot);
  assert.equal(tracker.attempted.has(historySlot), true);
  assert.equal(tracker.attempted.has(editsSlot), false);
  assert.equal(tracker.finished.has(historySlot), false);

  tracker = markRecoverySlotFinished(tracker, "ch-1:v1", historySlot);
  assert.equal(tracker.finished.has(historySlot), true);
  assert.equal(tracker.attempted.has(editsSlot), false);

  // Edits still gets its own automatic recovery attempt in the same visit.
  tracker = markRecoverySlotStarted(tracker, "ch-1:v1", editsSlot);
  assert.equal(tracker.attempted.has(editsSlot), true);
  assert.equal(tracker.finished.has(editsSlot), false);
  assert.equal(tracker.finished.has(historySlot), true);

  tracker = markRecoverySlotFinished(tracker, "ch-1:v1", editsSlot);
  assert.equal(tracker.finished.has(editsSlot), true);

  // Moving to a new visit resets both slots and ignores stale completions from v1.
  const nextVisit = resetRecoveryTrackerForVisit(tracker, "ch-1:v2");
  assert.equal(nextVisit.attempted.size, 0);
  assert.equal(nextVisit.finished.size, 0);
  const afterLateV1 = markRecoverySlotFinished(nextVisit, "ch-1:v1", historySlot);
  assert.equal(afterLateV1, nextVisit);
  assert.equal(afterLateV1.finished.size, 0);
});
