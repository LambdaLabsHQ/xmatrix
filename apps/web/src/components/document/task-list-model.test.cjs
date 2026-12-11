const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  formatTaskFraction,
  formatTaskHeaderLabel,
  resolveTaskHeaderTone,
  resolveTaskStepState,
  summarizeTaskItems,
} = require("./task-list-model.ts");

test("summarizeTaskItems distinguishes pure task plans from plain/mixed bullet lists", () => {
  assert.equal(summarizeTaskItems([]).isTaskList, false);
  assert.equal(summarizeTaskItems([null, null]).isTaskList, false);
  assert.equal(summarizeTaskItems([true, null]).isTaskList, false);

  const single = summarizeTaskItems([false]);
  assert.equal(single.isTaskList, true);
  assert.equal(single.total, 1);
  assert.equal(single.completed, 0);
  assert.equal(single.showHeader, false);
  assert.equal(single.activeIndex, null);

  const multi = summarizeTaskItems([true, false, false, false]);
  assert.equal(multi.isTaskList, true);
  assert.equal(multi.total, 4);
  assert.equal(multi.completed, 1);
  assert.equal(multi.progressPercent, 25);
  assert.equal(multi.showHeader, true);
  assert.equal(multi.activeIndex, null);
  assert.equal(resolveTaskHeaderTone(multi), "idle");
  assert.equal(formatTaskHeaderLabel(multi), "Tasks");
  assert.equal(formatTaskFraction(multi), "1/4");
});

test("summarizeTaskItems highlights active step only when liveWorking and respects preferredActiveIndex and nesting", () => {
  const working = summarizeTaskItems([true, false, false], { liveWorking: true });
  assert.equal(working.activeIndex, 1);
  assert.equal(resolveTaskHeaderTone(working), "active");
  assert.equal(formatTaskHeaderLabel(working), "In progress");
  assert.equal(resolveTaskStepState(true, 0, working.activeIndex), "done");
  assert.equal(resolveTaskStepState(false, 1, working.activeIndex), "active");
  assert.equal(resolveTaskStepState(false, 2, working.activeIndex), "pending");

  // Explicit cursor on step 2 (unchecked) focuses step 2; cursor on checked step 0 falls back to first unchecked step 1.
  const focused = summarizeTaskItems([true, false, false], { liveWorking: true, preferredActiveIndex: 2 });
  assert.equal(focused.activeIndex, 2);
  const checkedCursor = summarizeTaskItems([true, false, false], { liveWorking: true, preferredActiveIndex: 0 });
  assert.equal(checkedCursor.activeIndex, 1);

  // Completed plan clears active state even while Agent is still wrapping up the turn.
  const done = summarizeTaskItems([true, true, true], { liveWorking: true });
  assert.equal(done.allCompleted, true);
  assert.equal(done.activeIndex, null);
  assert.equal(done.progressPercent, 100);
  assert.equal(resolveTaskHeaderTone(done), "done");
  assert.equal(formatTaskHeaderLabel(done), "Completed");

  // Nested task lists never emit nested card headers.
  const nested = summarizeTaskItems([true, false], { liveWorking: true, nested: true });
  assert.equal(nested.isTaskList, true);
  assert.equal(nested.showHeader, false);
});
