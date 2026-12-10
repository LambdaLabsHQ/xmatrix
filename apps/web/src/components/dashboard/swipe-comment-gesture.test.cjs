const test = require("node:test");
const assert = require("node:assert/strict");

const {
  SWIPE_COMMENT_THRESHOLD_PX,
  evaluateSwipeCommentGesture,
} = require("./swipe-comment-gesture.ts");

test("evaluateSwipeCommentGesture ignores vertical scroll and triggers on deliberate right swipe", () => {
  assert.equal(evaluateSwipeCommentGesture(20, 40).active, false);
  assert.equal(evaluateSwipeCommentGesture(-60, 0).active, false);
  const partial = evaluateSwipeCommentGesture(30, 4);
  assert.equal(partial.active, true);
  assert.equal(partial.triggered, false);
  const full = evaluateSwipeCommentGesture(SWIPE_COMMENT_THRESHOLD_PX + 8, 6);
  assert.equal(full.active, true);
  assert.equal(full.triggered, true);
});
