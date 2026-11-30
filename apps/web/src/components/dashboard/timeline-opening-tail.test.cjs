const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function loadAdoptTimelineRowHost() {
  const source = fs.readFileSync(path.join(__dirname, "timeline-opening-tail.tsx"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const loaded = { exports: {} };
  const stubRequire = (specifier) => {
    if (specifier === "react") {
      return { memo: (fn) => fn, useCallback: (fn) => fn, useLayoutEffect: () => {}, useRef: () => ({ current: null }) };
    }
    if (specifier === "react/jsx-runtime") return { jsx: () => null, jsxs: () => null };
    if (specifier === "@/lib/utils") return { cn: (...values) => values.filter(Boolean).join(" ") };
    return require(specifier);
  };
  new Function("module", "exports", "require", compiled)(loaded, loaded.exports, stubRequire);
  return loaded.exports.adoptTimelineRowHost;
}

const adoptTimelineRowHost = loadAdoptTimelineRowHost();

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
