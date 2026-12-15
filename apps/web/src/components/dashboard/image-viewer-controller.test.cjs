const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { ZOOM_STEP, createImageViewer } = require("./image-viewer-controller.ts");

function createTrackedStyle() {
  const values = { transform: "", opacity: "", willChange: "" };
  const writes = { transform: 0, opacity: 0, willChange: 0 };
  const style = {};
  for (const key of Object.keys(values)) {
    Object.defineProperty(style, key, {
      enumerable: true,
      get() {
        return values[key];
      },
      set(next) {
        values[key] = String(next ?? "");
        writes[key] += 1;
      },
    });
  }
  return { style, values, writes };
}

function createFakeElement({ width = 400, height = 800, naturalWidth = 1200, naturalHeight = 900 } = {}) {
  const tracked = createTrackedStyle();
  const attrs = new Map();
  const animations = [];
  return {
    style: tracked.style,
    writes: tracked.writes,
    dataset: {},
    disabled: false,
    title: "",
    textContent: "",
    offsetWidth: width,
    offsetHeight: height,
    naturalWidth,
    naturalHeight,
    complete: true,
    animations,
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, right: width, bottom: height, width, height };
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
    animate(frames, timing) {
      let resolveFinished;
      const finished = new Promise((resolve) => {
        resolveFinished = resolve;
      });
      const animation = {
        frames,
        timing,
        currentTime: 0,
        cancelled: false,
        finished,
        cancel() {
          this.cancelled = true;
          resolveFinished();
        },
        finishNow() {
          this.currentTime = timing.duration;
          resolveFinished();
        },
      };
      animations.push(animation);
      return animation;
    },
  };
}

function pointerEvent(pointerId, clientX, clientY, extra = {}) {
  let stopped = false;
  return {
    pointerId,
    clientX,
    clientY,
    pointerType: "touch",
    button: 0,
    timeStamp: extra.timeStamp ?? 100,
    target: extra.target ?? null,
    stopPropagation() {
      stopped = true;
    },
    get propagationStopped() {
      return stopped;
    },
  };
}

function withFakeBrowserEnv(fn) {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const prevWindow = globalThis.window;
  const prevElement = globalThis.Element;

  let nextId = 1;
  const rafQueue = new Map();
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    rafQueue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
  };
  globalThis.Element = class FakeElement {
    animate() {}
  };

  const flushRaf = (now = 16) => {
    const callbacks = Array.from(rafQueue.entries());
    rafQueue.clear();
    for (const [, cb] of callbacks) cb(now);
    return callbacks.length;
  };

  return Promise.resolve()
    .then(() => fn({ flushRaf, pendingRafCount: () => rafQueue.size }))
    .finally(() => {
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.cancelAnimationFrame = prevCaf;
      globalThis.window = prevWindow;
      globalThis.Element = prevElement;
    });
}

async function mountSettledViewer(flushRaf, imageDims) {
  const viewport = createFakeElement({ width: 400, height: 800 });
  const track = createFakeElement({ width: 400, height: 800 });
  const backdrop = createFakeElement({ width: 400, height: 800 });
  const chrome = createFakeElement({ width: 400, height: 800 });
  const zoomOut = createFakeElement({ width: 32, height: 32 });
  const zoomReadout = createFakeElement({ width: 56, height: 32 });
  const image = createFakeElement(imageDims);
  const state = {
    images: [{ id: "pic-1", name: "pic-1.png", src: "blob:pic-1" }],
    activeId: "pic-1",
    onActiveChange() {},
    onClose() {},
  };

  const viewer = createImageViewer({
    viewport: () => viewport,
    track: () => track,
    backdrop: () => backdrop,
    chrome: () => chrome,
    zoomOut: () => zoomOut,
    zoomReadout: () => zoomReadout,
    images: new Map([["pic-1", image]]),
    state: () => state,
  });

  viewer.mounted();
  viewer.imageReady("pic-1");
  // Open waits for quiet frame (2 rAFs) and then runs compositor animation.
  flushRaf(16);
  flushRaf(32);
  for (const el of [image, backdrop, chrome, track]) {
    for (const anim of el.animations) anim.finishNow();
  }
  await Promise.resolve();
  await Promise.resolve();
  return { viewer, viewport, track, backdrop, chrome, zoomOut, zoomReadout, image };
}

test("two-finger pinch coalesces pointermove to one rAF, skips unchanged DOM writes, stops bubbling, and manages will-change lifecycle", async () => {
  await withFakeBrowserEnv(async ({ flushRaf, pendingRafCount }) => {
    const { viewer, viewport, track, backdrop, chrome, zoomOut, zoomReadout, image } =
      await mountSettledViewer(flushRaf, { width: 400, height: 300, naturalWidth: 1200, naturalHeight: 900 });

    assert.equal(image.animations.length, 1);
    assert.equal(image.style.willChange, "");
    assert.equal(viewport.dataset.zoomed, undefined);
    assert.equal(zoomOut.disabled, true);
    assert.equal(zoomReadout.textContent, "33%");

    for (const el of [image, track, backdrop, chrome]) {
      el.writes.transform = 0;
      el.writes.opacity = 0;
      el.writes.willChange = 0;
    }

    const down1 = pointerEvent(1, 150, 400, { timeStamp: 100, target: image });
    const down2 = pointerEvent(2, 250, 400, { timeStamp: 101, target: image });
    viewer.pointerDown(down1);
    viewer.pointerDown(down2);
    assert.equal(down1.propagationStopped, true);
    assert.equal(down2.propagationStopped, true);
    assert.equal(image.style.willChange, "transform", "pinch promotes image to GPU compositor layer");

    // Four raw pointermove events (two 2-finger samples) before the next vsync frame.
    const moves = [
      pointerEvent(1, 125, 400, { timeStamp: 104 }),
      pointerEvent(2, 275, 400, { timeStamp: 104 }),
      pointerEvent(1, 100, 400, { timeStamp: 108 }),
      pointerEvent(2, 300, 400, { timeStamp: 108 }),
    ];
    for (const move of moves) {
      viewer.pointerMove(move);
      assert.equal(move.propagationStopped, true, "pointermove must not bubble to document-level layout listeners");
    }

    assert.equal(image.writes.transform, 0, "pinch pointermoves coalesce into rAF instead of writing synchronously");
    assert.equal(pendingRafCount(), 1);

    flushRaf(116);
    assert.equal(image.writes.transform, 1, "all 4 pointermoves flush in a single DOM transform write");
    assert.match(image.style.transform, /scale\(2\)/u);
    assert.equal(image.writes.opacity, 0, "unchanged image opacity is not rewritten");
    assert.equal(track.writes.transform, 0, "unchanged track transform is not rewritten");
    assert.equal(track.writes.opacity, 0, "unchanged track opacity is not rewritten");
    assert.equal(backdrop.writes.opacity, 0, "unchanged backdrop opacity is not rewritten");
    assert.equal(chrome.writes.opacity, 0, "unchanged chrome opacity is not rewritten");

    assert.equal(viewport.dataset.zoomed, "true");
    assert.equal(zoomOut.disabled, false);
    assert.equal(zoomReadout.textContent, "67%");
    assert.equal(zoomReadout.getAttribute("aria-label"), "Zoom 67%, fit to screen");

    viewer.pointerUp(pointerEvent(1, 100, 400, { timeStamp: 120 }));
    assert.equal(image.style.willChange, "transform", "remaining finger keeps panning layer promoted");
    viewer.pointerUp(pointerEvent(2, 300, 400, { timeStamp: 122 }));
    assert.equal(image.animations.length, 1, "in-bounds pinch release settles immediately without redundant spring");
    assert.equal(image.style.willChange, "", "idle image clears will-change after pinch settles");

    viewer.dispose();
  });
});

test("zoom animations offload to WAAPI compositor, accumulate rapid steps on heading target, and clear will-change on rest", async () => {
  await withFakeBrowserEnv(async ({ flushRaf }) => {
    const { viewer, zoomOut, zoomReadout, image } =
      await mountSettledViewer(flushRaf, { width: 400, height: 300, naturalWidth: 400, naturalHeight: 300 });

    viewer.zoomBy(ZOOM_STEP);
    assert.equal(image.animations.length, 2, "zoomBy runs on WAAPI compositor");
    assert.equal(image.style.willChange, "transform");
    assert.equal(zoomOut.disabled, false);
    assert.equal(zoomReadout.textContent, `${Math.round(ZOOM_STEP * 100)}%`);

    image.animations[1].currentTime = 40;
    viewer.zoomBy(ZOOM_STEP);
    assert.equal(image.animations.length, 3, "second zoomBy replaces compositor animation from mid-flight state");
    assert.equal(image.animations[1].cancelled, true);
    const expectedScale = ZOOM_STEP * ZOOM_STEP;
    assert.equal(zoomReadout.textContent, `${Math.round(expectedScale * 100)}%`);

    image.animations[2].finishNow();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(image.style.willChange, "", "will-change clears once zoom animation finishes");
    assert.equal(image.style.transform, `translate3d(0px, 0px, 0) scale(${expectedScale})`);

    viewer.dispose();
  });
});
