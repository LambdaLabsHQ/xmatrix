const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  armJump,
  beginJumpSeek,
  findTimelineJumpRowIndex,
  finishJumpSeek,
  promoteLocationHashJump,
  reconcileJumpForChannel,
  stepJumpSettle,
} = require("./use-message-jump.ts");

test("Law 1 (No Return-Visit Scroll Hijack): leaving channel A for B (or null) drops A's unlanded jump so returning to A never hijacks scroll", () => {
  const armed = armJump(0, "ch-a", "msg-1", 42);
  assert.equal(armed.requestId, 1);
  assert.equal(armed.seekState, "idle");
  assert.equal(armed.settleFrames, 0);
  assert.equal(armed.sequence, 42);

  // Staying in A preserves the armed jump.
  assert.equal(reconcileJumpForChannel(armed, "ch-a"), armed);

  // Switching directly A -> B on desktop (selectedChannelId never passes through null) drops A's jump.
  const inB = reconcileJumpForChannel(armed, "ch-b");
  assert.equal(inB, null);

  // Returning B -> A leaves nothing armed to hijack A's scroll.
  assert.equal(reconcileJumpForChannel(inB, "ch-a"), null);

  // Closing the conversation (null) also drops it.
  assert.equal(reconcileJumpForChannel(armed, null), null);
});

test("Law 2 (Cross-Channel Arrival): arming a jump for target channel B survives arriving at B, then drops if deflected to C", () => {
  const armed = armJump(3, "ch-b", "msg-9");
  assert.equal(armed.sequence, undefined);
  assert.equal(reconcileJumpForChannel(armed, "ch-b"), armed);
  assert.equal(reconcileJumpForChannel(armed, "ch-c"), null);
});

test("Law 3 (Single Seek Per Intent): seek runs at most once per requestId and ignores stale requestIds", () => {
  const armed = armJump(0, "ch-a", "msg-1", 10);
  assert.equal(beginJumpSeek(armed, 999), null);

  const inFlight = beginJumpSeek(armed, armed.requestId);
  assert.equal(inFlight?.seekState, "in_flight");
  // Cannot start a second seek while in flight.
  assert.equal(beginJumpSeek(inFlight, armed.requestId), null);

  // Stale finish does not disturb a newer intent.
  const newer = armJump(armed.requestId, "ch-a", "msg-2", 20);
  assert.equal(finishJumpSeek(newer, armed.requestId), newer);

  // Matching finish transitions to attempted; cannot re-enter idle or in_flight.
  const attempted = finishJumpSeek(inFlight, armed.requestId);
  assert.equal(attempted?.seekState, "attempted");
  assert.equal(beginJumpSeek(attempted, armed.requestId), null);
});

test("Law 4 (Bounded Settle): retries up to maxFrames then gives up, and ignores stale requestIds", () => {
  let intent = armJump(0, "ch-a", "msg-1");
  assert.deepEqual(stepJumpSettle(intent, 999, 2), { intent, action: "noop" });

  const s1 = stepJumpSettle(intent, intent.requestId, 2);
  assert.equal(s1.action, "retry");
  assert.equal(s1.intent?.settleFrames, 1);

  const s2 = stepJumpSettle(s1.intent, intent.requestId, 2);
  assert.equal(s2.action, "retry");
  assert.equal(s2.intent?.settleFrames, 2);

  const s3 = stepJumpSettle(s2.intent, intent.requestId, 2);
  assert.deepEqual(s3, { intent: null, action: "give_up" });
});

test("Law 5 (No Same-Commit Stale-Hash Re-Arm): cold hash promotes only when window.location.hash is still live and not already armed", () => {
  // After useLayoutEffect lands or leaves a channel, clearBrowserHash() sets
  // window.location.hash = "" synchronously. A same-commit useEffect must see
  // null even if React state still held the previous browserHash.
  assert.equal(promoteLocationHashJump("ch-a", "", null), null);
  assert.equal(promoteLocationHashJump(null, "#message:msg-1", null), null);
  assert.equal(promoteLocationHashJump("ch-a", "#channel-details", null), null);

  // A live cold deep link promotes when not yet armed for the selected channel.
  assert.equal(promoteLocationHashJump("ch-a", "#message:msg-1", null), "msg-1");
  const armed = armJump(0, "ch-a", "msg-1");
  assert.equal(promoteLocationHashJump("ch-a", "#message:msg-1", armed), null);
  assert.equal(promoteLocationHashJump("ch-b", "#message:msg-1", armed), "msg-1");
});

test("Law 6 (Cursor-Targeted Jump): armJump carries optional actorKey and trims empty values", () => {
  const withActor = armJump(0, "ch-a", "msg-1", undefined, "agent:inst-2");
  assert.equal(withActor.actorKey, "agent:inst-2");

  const withBlank = armJump(1, "ch-a", "msg-1", 10, "   ");
  assert.equal(withBlank.actorKey, undefined);
  assert.equal(withBlank.sequence, 10);
});

test("Law 7 (Complete Row Lookup): findTimelineJumpRowIndex matches direct id, attached traces, autoFold items, and filtered aliases", () => {
  const rows = [
    {
      id: "fold:pr-1",
      messageId: "pr-latest",
      autoFold: { items: [{ id: "message:pr-early", messageId: "pr-early" }] },
    },
    {
      id: "message:host-1",
      messageId: "host-1",
      attachedWorkTraces: [{ id: "message:work-1", messageId: "work-1" }],
      attachedConnectorTraces: [{ id: "message:conn-1", messageId: "conn-1" }],
    },
  ];
  const aliases = new Map([["comment-1", "host-1"]]);
  assert.equal(findTimelineJumpRowIndex(rows, "fold:pr-1", aliases), 0);
  assert.equal(findTimelineJumpRowIndex(rows, "pr-early", aliases), 0);
  assert.equal(findTimelineJumpRowIndex(rows, "work-1", aliases), 1);
  assert.equal(findTimelineJumpRowIndex(rows, "conn-1", aliases), 1);
  assert.equal(findTimelineJumpRowIndex(rows, "comment-1", aliases), 1);
  assert.equal(findTimelineJumpRowIndex(rows, "missing", aliases), -1);
});
