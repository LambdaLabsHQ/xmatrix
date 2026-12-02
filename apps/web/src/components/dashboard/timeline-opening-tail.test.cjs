const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { loadTypeScriptModule } = require("./typescript-require.cjs");

const { adoptTimelineRowHost } = loadTypeScriptModule(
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
  const slot = {
    isConnected: true,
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
