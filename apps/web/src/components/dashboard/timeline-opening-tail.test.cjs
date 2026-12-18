const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { installTypeScriptRequire, loadTypeScriptModule } = require("./typescript-require.cjs");
installTypeScriptRequire();

const {
  adoptTimelineRowHost,
  estimateOpeningTailRowCount,
  TIMELINE_HOST_REPARENTING_ATTR,
} = loadTypeScriptModule(
  path.join(__dirname, "timeline-opening-tail.tsx"),
  {
    mocks: {
      react: { memo: (fn) => fn, useCallback: (fn) => fn, useLayoutEffect: () => {}, useRef: () => ({ current: null }) },
      "react/jsx-runtime": { jsx: () => null, jsxs: () => null },
      "@/lib/utils": { cn: (...values) => values.filter(Boolean).join(" ") },
    },
    fallbackRequire: require,
  },
);

function mediaStub(initialControls) {
  let controls = initialControls;
  const transitions = [];
  return {
    get controls() {
      return controls;
    },
    set controls(next) {
      controls = Boolean(next);
      transitions.push(controls);
    },
    transitions,
  };
}

test("adoptTimelineRowHost toggles native media controls synchronously after moveBefore", () => {
  const events = [];
  const audio = mediaStub(true);
  const video = mediaStub(true);
  const mutedVideo = mediaStub(false);
  const host = {
    parentElement: null,
    isConnected: true,
    querySelectorAll(selector) {
      assert.equal(selector, "audio[controls], video[controls]");
      events.push("query");
      return [audio, video, mutedVideo];
    },
  };
  const virtuosoScroller = {};
  const slot = {
    isConnected: true,
    closest(selector) {
      return selector === "[data-virtuoso-scroller]" ? virtuosoScroller : null;
    },
    ownerDocument: {
      defaultView: {
        getComputedStyle(target) {
          assert.equal(target, slot);
          events.push("style");
          return { visibility: "visible" };
        },
      },
    },
    moveBefore(node, before) {
      assert.equal(node, host);
      assert.equal(before, null);
      events.push("moveBefore");
      host.parentElement = slot;
    },
    appendChild() {
      assert.fail("appendChild should not be called when moveBefore is available");
    },
  };

  adoptTimelineRowHost(slot, host);

  assert.deepEqual(events, ["style", "moveBefore", "query"]);
  assert.deepEqual(audio.transitions, [false, true]);
  assert.equal(audio.controls, true);
  assert.deepEqual(video.transitions, [false, true]);
  assert.equal(video.controls, true);
  assert.deepEqual(mutedVideo.transitions, []);
  assert.equal(mutedVideo.controls, false);
});

test("adoptTimelineRowHost skips controls refresh when falling back to appendChild", () => {
  let appended = false;
  let queried = false;
  const host = {
    parentElement: null,
    isConnected: false,
    querySelectorAll() {
      queried = true;
      return [];
    },
  };
  const slot = {
    isConnected: true,
    appendChild(node) {
      assert.equal(node, host);
      appended = true;
      host.parentElement = slot;
    },
  };

  adoptTimelineRowHost(slot, host);

  assert.equal(appended, true);
  assert.equal(queried, false);
});

function createFocusedHostStub(active, ownerDocument) {
  const attrs = new Map();
  const host = {
    parentElement: null,
    isConnected: true,
    ownerDocument,
    contains: (node) => node === active,
    querySelectorAll: () => [],
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
  };
  return { attrs, host };
}

test("adoptTimelineRowHost skips setSelectionRange when moveBefore preserves focus so IME/voice composition stays intact", () => {
  let focusCalls = 0;
  let selectionCalls = 0;
  const active = {
    composerField: {
      selectionStart: 4,
      selectionEnd: 4,
      focus() { focusCalls += 1; },
      setSelectionRange() { selectionCalls += 1; },
    },
  };
  const ownerDocument = {
    activeElement: active,
    defaultView: { getComputedStyle: () => ({ visibility: "visible" }) },
  };
  const { attrs, host } = createFocusedHostStub(active, ownerDocument);
  const slot = {
    isConnected: true,
    ownerDocument,
    moveBefore(node) {
      assert.equal(attrs.get(TIMELINE_HOST_REPARENTING_ATTR), "true");
      node.parentElement = slot;
    },
  };

  adoptTimelineRowHost(slot, host);

  assert.equal(focusCalls, 0);
  assert.equal(selectionCalls, 0);
  assert.equal(attrs.has(TIMELINE_HOST_REPARENTING_ATTR), false);
});

test("adoptTimelineRowHost marks reparenting attribute across appendChild blur and restores focus/selection when dropped", () => {
  const events = [];
  let currentActive = null;
  const active = {
    composerField: {
      selectionStart: 2,
      selectionEnd: 5,
      focus() {
        events.push(`focus:reparenting=${attrs.get(TIMELINE_HOST_REPARENTING_ATTR) ?? "none"}`);
        currentActive = active;
      },
      setSelectionRange(start, end) {
        events.push(`range:${start}-${end}`);
      },
    },
  };
  currentActive = active;
  const ownerDocument = {
    get activeElement() { return currentActive; },
  };
  const { attrs, host } = createFocusedHostStub(active, ownerDocument);
  const slot = {
    isConnected: true,
    appendChild(node) {
      events.push(`append:reparenting=${attrs.get(TIMELINE_HOST_REPARENTING_ATTR) ?? "none"}`);
      currentActive = null; // Simulate WebKit/Safari synchronous blur on appendChild
      node.parentElement = slot;
    },
  };

  adoptTimelineRowHost(slot, host);

  assert.deepEqual(events, ["append:reparenting=true", "focus:reparenting=true", "range:2-5"]);
  assert.equal(attrs.has(TIMELINE_HOST_REPARENTING_ATTR), false);
});

test("moving a focused editor restores only a displaced native selection and keeps its direction", () => {
  const anchor = { id: "end" };
  const focus = { id: "start" };
  const active = {
    isContentEditable: true,
    contains(node) { return node === anchor || node === focus; },
    composerField: {
      selectionStart: 1,
      selectionEnd: 9,
      setSelectionRange() { assert.fail("must not dispatch a composer transaction"); },
    },
  };
  for (const displaced of [true, false]) {
    const calls = [];
    const selection = {
      anchorNode: anchor, anchorOffset: 5, focusNode: focus, focusOffset: 1,
      setBaseAndExtent(...args) { calls.push(args); },
    };
    const ownerDocument = { activeElement: active, getSelection: () => selection };
    const { host } = createFocusedHostStub(active, ownerDocument);
    const slot = {
      isConnected: true,
      ownerDocument,
      moveBefore(node) {
        node.parentElement = slot;
        if (displaced) Object.assign(selection, { anchorNode: slot, anchorOffset: 0, focusNode: slot, focusOffset: 0 });
      },
    };
    adoptTimelineRowHost(slot, host);
    assert.deepEqual(calls, displaced ? [[anchor, 5, focus, 1]] : []);
  }
});

test("read selection survives the row move without taking focus or restoring another row's selection", () => {
  const first = { id: "first" };
  const last = { id: "last" };
  const outside = { id: "outside" };
  const oldSlot = {};
  for (const [anchor, focus, restore] of [[last, first, true], [first, first, false], [outside, first, false]]) {
    const calls = [];
    const selection = {
      anchorNode: anchor, anchorOffset: 1, focusNode: focus, focusOffset: 1, isCollapsed: anchor === focus,
      setBaseAndExtent(...args) { calls.push(args); },
    };
    const ownerDocument = { activeElement: outside, getSelection: () => selection };
    const host = {
      ownerDocument, parentElement: oldSlot, isConnected: true,
      contains: (node) => node === first || node === last,
      querySelectorAll: () => [],
    };
    const slot = {
      isConnected: true, ownerDocument,
      moveBefore(node) {
        node.parentElement = slot;
        Object.assign(selection, { anchorNode: oldSlot, focusNode: oldSlot, isCollapsed: true });
      },
    };
    adoptTimelineRowHost(slot, host);
    assert.deepEqual(calls, restore ? [[last, 1, first, 1]] : []);
    assert.equal(ownerDocument.activeElement, outside);
  }
});

test("estimateOpeningTailRowCount shrinks initial mount for long prose while preserving fallbackCount for short one-liners", () => {
  const longProseRows = Array.from({ length: 24 }, (_, idx) => ({
    body: `${"A".repeat(480)}\n\n${"B".repeat(480)}\n- item ${idx}\n- item ${idx + 1}`,
    isCompactRow: false,
  }));
  const longCount = estimateOpeningTailRowCount(longProseRows, 900, 1280, 24, 52, 2);
  assert.ok(longCount >= 6 && longCount <= 12, `expected bounded mount for long prose, got ${longCount}`);

  const shortRows = Array.from({ length: 24 }, (_, idx) => ({
    body: `Short line ${idx}`,
    isCompactRow: false,
  }));
  // Short 1-liners should keep the full fallback window so no extra local-expansion pass is needed.
  const shortCount = estimateOpeningTailRowCount(shortRows, 900, 1280, 24, 52, 2);
  assert.equal(shortCount, 24);

  // Folded call clusters count conservatively as compact single pills.
  const foldedAndLong = [
    ...longProseRows.slice(0, 12),
    { body: "@cloudflare:query_database:a/b SELECT 1", isCompactRow: true },
  ];
  const mixedCount = estimateOpeningTailRowCount(foldedAndLong, 900, 1280, 24, 52, 2);
  assert.ok(mixedCount >= 5 && mixedCount <= 12, `expected bounded mount for mixed rows, got ${mixedCount}`);

  // Zero-height folded connector member rows must not consume the visible-row
  // cap or contribute height, so interleaved mail call/receipt stretches still
  // include enough visible prose rows on Pass 1 without local expansion loops.
  const interleavedMailRows = [];
  for (let idx = 0; idx < 30; idx += 1) {
    interleavedMailRows.push({ body: `Mail prose ${idx}\nSecond line`, isCompactRow: false, isZeroHeightRow: false });
    interleavedMailRows.push({ body: "@gmail:get_message", isCompactRow: false, isZeroHeightRow: true });
    interleavedMailRows.push({ body: "receipt", isCompactRow: false, isZeroHeightRow: true });
  }
  const mailSpan = estimateOpeningTailRowCount(interleavedMailRows, 840, 1280, 24, 36, 2);
  const visibleInSpan = interleavedMailRows
    .slice(interleavedMailRows.length - mailSpan)
    .filter((row) => !row.isZeroHeightRow).length;
  assert.ok(visibleInSpan >= 18, `expected >= 18 visible rows across folded stretch, got ${visibleInSpan} (span=${mailSpan})`);
});
