const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const {
  armJump,
  beginJumpSeek,
  findTimelineJumpRowIndex,
  finishJumpSeek,
  isTimelineJumpTargetLanded,
  promoteLocationHashJump,
  promoteLocationHashSectionJump,
  reconcileJumpForChannel,
  resolveTimelineJumpTarget,
  shouldAutoExpandFoldForJump,
  shouldHighlightMessageJump,
  stepJumpSettle,
} = require("./use-message-jump.ts");
const {
  scrollElementIntoContainerTop,
  TIMELINE_HEADING_TOP_OFFSET_PX,
} = require("./workspace-shell-helpers.tsx");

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

  // A live cold deep link promotes when not yet armed for the selected channel
  // across canonical `#doc:…`, `#doc:…:h<n>`, and legacy `#message:…` fragments.
  assert.deepEqual(promoteLocationHashJump("ch-a", "#doc:msg-1", null), {
    blockId: "msg-1",
    target: { kind: "message" },
  });
  assert.deepEqual(promoteLocationHashJump("ch-a", "#doc:msg-1:h2", null), {
    blockId: "msg-1",
    target: { kind: "heading", headingIndexInMessage: 2 },
  });
  assert.deepEqual(promoteLocationHashJump("ch-a", "#message:msg-1", null), {
    blockId: "msg-1",
    target: { kind: "message" },
  });
  const armed = armJump(0, "ch-a", "msg-1");
  assert.equal(promoteLocationHashJump("ch-a", "#doc:msg-1", armed), null);
  assert.deepEqual(promoteLocationHashJump("ch-b", "#doc:msg-1", armed), {
    blockId: "msg-1",
    target: { kind: "message" },
  });

  // `#section:<slug>` promotes through the dedicated section resolver (not block jump).
  assert.equal(promoteLocationHashJump("ch-a", "#section:2-rollout-plan", null), null);
  assert.deepEqual(promoteLocationHashSectionJump("ch-a", "#section:2-rollout-plan", null), {
    slug: "2-rollout-plan",
    occurrence: 0,
  });
  assert.equal(promoteLocationHashSectionJump("ch-a", "#section:2-rollout-plan", armed), null);
});

test("Law 6 (Cursor-Targeted Jump): armJump carries cursor target and trims empty values", () => {
  const withActor = armJump(0, "ch-a", "msg-1", undefined, "agent:inst-2");
  assert.deepEqual(withActor.target, { kind: "cursor", actorKey: "agent:inst-2" });
  assert.equal(shouldHighlightMessageJump(withActor), true);

  const withBlank = armJump(1, "ch-a", "msg-1", 10, "   ");
  assert.deepEqual(withBlank.target, { kind: "message" });
  assert.equal(withBlank.sequence, 10);
  assert.equal(shouldHighlightMessageJump(withBlank), true);
});

test("Law 8 (Document Heading Jump): heading targets never highlight the host message row and land at the viewport top", () => {
  const headingJump = armJump(0, "ch-a", "msg-1", 12, undefined, {
    kind: "heading",
    headingIndexInMessage: 2,
  });
  assert.deepEqual(headingJump.target, { kind: "heading", headingIndexInMessage: 2 });
  assert.equal(shouldHighlightMessageJump(headingJump), false);

  // Build minimal DOM geometry stubs to verify heading resolution + top-edge scroll & settle contract.
  let scrollTop = 200;
  const containerTop = 60;
  const headingY = [240, 620, 980];
  const makeHeading = (index) => ({
    getBoundingClientRect: () => ({ top: containerTop + headingY[index] - scrollTop, bottom: containerTop + headingY[index] - scrollTop + 28 }),
  });
  const headings = [makeHeading(0), makeHeading(1), makeHeading(2)];
  const rowEl = {
    id: "message:msg-1",
    querySelectorAll: () => headings,
    getBoundingClientRect: () => ({ top: containerTop + 200 - scrollTop, bottom: containerTop + 1200 - scrollTop }),
  };
  const container = {
    get scrollTop() { return scrollTop; },
    set scrollTop(v) { scrollTop = v; },
    scrollHeight: 2400,
    clientHeight: 600,
    contains: (el) => el === rowEl || headings.includes(el),
    querySelector: (sel) => (sel === "#message\\:msg-1" ? rowEl : null),
    getBoundingClientRect: () => ({ top: containerTop, bottom: containerTop + 600, height: 600 }),
  };

  const prevDocument = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === "message:msg-1" ? rowEl : null),
  };
  try {
    const resolved = resolveTimelineJumpTarget(container, { id: "message:msg-1", messageId: "msg-1" }, "msg-1", headingJump.target);
    assert.equal(resolved.rowEl, rowEl);
    assert.equal(resolved.focusEl, headings[2]);
    assert.equal(resolved.hasHeadingEl, true);
    assert.equal(isTimelineJumpTargetLanded(resolved, container, headingJump.target), false);

    scrollElementIntoContainerTop(resolved.focusEl, container);
    assert.equal(scrollTop, headingY[2] - TIMELINE_HEADING_TOP_OFFSET_PX);
    assert.equal(isTimelineJumpTargetLanded(resolved, container, headingJump.target), true);
  } finally {
    if (prevDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = prevDocument;
    }
  }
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

test("Law 9 (Hosted Inline Comment Subtarget): resolveTimelineJumpTarget focuses the exact inline comment card inside a tall host block", () => {
  const commentCardEl = {
    getBoundingClientRect: () => ({ top: 420, bottom: 500, width: 320, height: 80 }),
  };
  const commentSpanEl = {
    getBoundingClientRect: () => ({ top: 380, bottom: 400, width: 120, height: 20 }),
  };
  const rowEl = {
    id: "message:host-1",
    querySelector: (selector) => {
      if (selector === '[data-comment-card-id="comment-root-1"]') return commentCardEl;
      if (selector === '[data-comment-id="comment-span-only"]') return commentSpanEl;
      return null;
    },
    getBoundingClientRect: () => ({ top: 100, bottom: 1400, width: 600, height: 1300 }),
  };
  const container = {
    contains: (el) => el === rowEl || el === commentCardEl || el === commentSpanEl,
    querySelector: () => null,
    getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600 }),
  };

  const prevDocument = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === "message:host-1" ? rowEl : null),
  };
  try {
    const cardTarget = resolveTimelineJumpTarget(
      container,
      { id: "message:host-1", messageId: "host-1" },
      "comment-reply-9",
      { kind: "message" },
      "comment-root-1",
    );
    assert.equal(cardTarget.rowEl, rowEl);
    assert.equal(cardTarget.focusEl, commentCardEl);
    assert.equal(cardTarget.hasCommentEl, true);

    const spanTarget = resolveTimelineJumpTarget(
      container,
      { id: "message:host-1", messageId: "host-1" },
      "comment-span-only",
      { kind: "message" },
      "comment-span-only",
    );
    assert.equal(spanTarget.focusEl, commentSpanEl);
    assert.equal(spanTarget.hasCommentEl, true);

    const fallbackTarget = resolveTimelineJumpTarget(
      container,
      { id: "message:host-1", messageId: "host-1" },
      "comment-unmounted",
      { kind: "message" },
      "comment-unmounted",
    );
    assert.equal(fallbackTarget.focusEl, rowEl);
    assert.equal(fallbackTarget.hasCommentEl, undefined);
  } finally {
    if (prevDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = prevDocument;
    }
  }
});

test("Law 10 (Default-Collapsed Fold Preservation): preview, cursor, and heading jumps never auto-expand folded groups; only explicit message jumps do", () => {
  assert.equal(shouldAutoExpandFoldForJump({ source: "preview", target: { kind: "message" } }), false);
  assert.equal(shouldAutoExpandFoldForJump({ source: "preview" }), false);
  assert.equal(shouldAutoExpandFoldForJump({ source: "explicit", target: { kind: "cursor", actorKey: "agent:ag-9" } }), false);
  assert.equal(shouldAutoExpandFoldForJump({ target: { kind: "cursor", actorKey: "user:u-1" } }), false);
  assert.equal(shouldAutoExpandFoldForJump({ source: "explicit", target: { kind: "heading", headingIndexInMessage: 0 } }), false);
  assert.equal(shouldAutoExpandFoldForJump({ source: "explicit", target: { kind: "message" } }), true);
  assert.equal(shouldAutoExpandFoldForJump({ target: { kind: "message" } }), true);
  assert.equal(shouldAutoExpandFoldForJump(undefined), true);
});
