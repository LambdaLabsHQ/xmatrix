import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const scriptPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/selection.js");
const scriptSource = fs.readFileSync(scriptPath, "utf8");

/** Runs the real content script in a lightweight DOM harness to test its placement contract. */
function mountSelectionScript({ width = 1280, height = 800, href = "https://example.test/article", initialPageState = null, prepareState = null } = {}) {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const runtimeListeners = [];
  const postedToFrame = [];
  let createdFrame = null;
  let selection = { text: "", rect: null, isCollapsed: true };

  const runtimeSent = [];
  const addListener = (map) => (type, handler) => {
    const list = map.get(type) ?? [];
    list.push(handler);
    map.set(type, list);
  };
  const removeListener = (map) => (type, handler) => {
    const list = map.get(type);
    if (!list) return;
    const index = list.indexOf(handler);
    if (index >= 0) list.splice(index, 1);
  };
  const dispatch = (map, type, event = {}) => {
    for (const handler of map.get(type) ?? []) handler(event);
  };

  const sandbox = {
    innerWidth: width,
    innerHeight: height,
    scrollY: 0,
    location: { href },
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
    Date,
    URL,
    Number,
    Math,
    String,
    Boolean,
    Promise,
    chrome: {
      runtime: {
        getURL: (relative) => `https://ext-id.invalid/${relative}`,
        sendMessage: async (msg) => {
          runtimeSent.push(msg);
          if (msg?.type === "askPageState" && initialPageState) return { ok: true, value: initialPageState };
          if (msg?.type === "askPrepare" && prepareState) {
            const value = typeof prepareState === "function" ? prepareState(msg) : prepareState;
            return { ok: true, value };
          }
          return { ok: true };
        },
        onMessage: {
          addListener: (fn) => runtimeListeners.push(fn),
          removeListener: (fn) => {
            const index = runtimeListeners.indexOf(fn);
            if (index >= 0) runtimeListeners.splice(index, 1);
          },
        },
      },
    },
    getSelection: () => ({
      isCollapsed: selection.isCollapsed,
      rangeCount: selection.rect ? 1 : 0,
      toString: () => selection.text,
      getRangeAt: () => ({ getBoundingClientRect: () => selection.rect }),
    }),
    document: {
      title: "Example Article",
      activeElement: {},
      documentElement: {
        append(node) {
          createdFrame = node;
        },
      },
      querySelectorAll: () => [],
      createElement(tag) {
        if (tag === "div") {
          return {
            innerHTML: "",
            appendChild() {},
          };
        }
        assert.equal(tag, "iframe");
        const contentWindow = {
          postMessage(data, targetOrigin) {
            postedToFrame.push({ data, targetOrigin });
          },
        };
        return {
          src: "",
          title: "",
          allow: "",
          style: {},
          contentWindow,
          focus() {},
          blur() {},
          remove() { createdFrame = null; },
        };
      },
      addEventListener: addListener(documentListeners),
      removeEventListener: removeListener(documentListeners),
    },
    addEventListener: addListener(windowListeners),
    removeEventListener: removeListener(windowListeners),
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptSource, sandbox, { filename: scriptPath });

  const sendFromFrame = (data) => {
    dispatch(windowListeners, "message", {
      source: createdFrame.contentWindow,
      origin: "https://ext-id.invalid",
      data: { xmatrixAsk: true, ...data },
    });
  };

  const selectWith = async (text, rect, trigger) => {
    selection = { text, rect, isCollapsed: false };
    dispatch(documentListeners, "selectionchange", {});
    trigger();
    await Promise.resolve();
    await Promise.resolve();
  };

  return {
    select(text, rect) {
      return selectWith(text, rect, () => dispatch(windowListeners, "mouseup", { target: {} }));
    },
    dragSelect(text, rect) {
      dispatch(documentListeners, "mousedown", { target: {} });
      return selectWith(text, rect, () => dispatch(windowListeners, "mouseup", { target: {} }));
    },
    keyboardSelect(text, rect) {
      return selectWith(text, rect, () => dispatch(documentListeners, "keyup", { key: "ArrowRight", shiftKey: true }));
    },
    pressEscape() {
      dispatch(documentListeners, "keyup", { key: "Escape", shiftKey: false });
    },
    setVisibility(hidden) {
      sandbox.document.hidden = hidden;
      dispatch(documentListeners, "visibilitychange", {});
    },
    openFromContextMenu(message) {
      for (const listener of runtimeListeners) listener(message);
    },
    sendExtensionMessage(message) {
      for (const listener of runtimeListeners) listener(message);
    },
    ready() {
      sendFromFrame({ type: "ready" });
    },
    reportSize(size) {
      sendFromFrame({ type: "size", ...size });
    },
    sendFromFrame,
    scroll(deltaY = 40) {
      sandbox.scrollY += deltaY;
      dispatch(documentListeners, "scroll", { target: sandbox.document });
    },
    clickOutside({ keepSelection = false, interactive = false } = {}) {
      const target = interactive ? { closest: () => ({}) } : { closest: () => null };
      dispatch(documentListeners, "mousedown", { target });
      if (!keepSelection) {
        selection = { text: "", rect: null, isCollapsed: true };
        dispatch(documentListeners, "selectionchange", {});
      }
      dispatch(windowListeners, "mouseup", { target });
    },
    resizeViewport(nextWidth, nextHeight) {
      sandbox.innerWidth = nextWidth;
      sandbox.innerHeight = nextHeight;
      dispatch(windowListeners, "resize", {});
    },
    navigateSpa(nextHref) {
      sandbox.location.href = nextHref;
      dispatch(windowListeners, "popstate", {});
    },
    frame: () => createdFrame,
    lastPosted: () => postedToFrame.at(-1)?.data,
    posted: () => postedToFrame.map((entry) => entry.data),
    runtimeMessages: () => runtimeSent.slice(),
  };
}

function mountOpenPanelSelection() {
  return mountSelectionScript({
    width: 1280,
    height: 800,
    prepareState: { panelOpen: true, hasThread: false },
  });
}

test("opens below the selection with downward completion and keeps the input top pinned as the list expands", async () => {
  const harness = mountOpenPanelSelection();
  await harness.select("selected sentence", { top: 120, bottom: 144, left: 200, width: 180, height: 24 });
  harness.ready();

  const prepared = harness.lastPosted();
  assert.equal(prepared.xmatrixAsk, "prepared");
  assert.equal(prepared.placement, "below");
  assert.ok(prepared.maxPanelHeight >= 400, "below has plenty of viewport room");

  // Collapsed composer: 52px tall capsule inside 24px top inset + 44px bottom inset.
  harness.reportSize({ width: 520, height: 120, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  const collapsedTop = parseFloat(harness.frame().style.top);
  const collapsedHeight = parseFloat(harness.frame().style.height);
  assert.equal(collapsedTop + 24, 152, "visible capsule top sits 8px below anchor.bottom (144)");
  assert.equal(parseFloat(harness.frame().style.left) + 32, 200, "visible capsule left aligns with selection left");
  assert.equal(harness.frame().style.clipPath, `inset(0px 0px ${collapsedHeight - 120}px 0px)`);

  // Completion opens downward: two-tier clip-path opens ONCE to collapsedHeight + maxPanelHeight
  // and stays invariant while candidates grow/shrink/filter, then snaps back to hugging the capsule on close.
  harness.sendFromFrame({ type: "panel", open: true });
  const openClipPath = harness.frame().style.clipPath;
  assert.notEqual(openClipPath, `inset(0px 0px ${collapsedHeight - 120}px 0px)`, "panel open expands clip-path immediately");
  harness.reportSize({ width: 520, height: 360, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  assert.equal(parseFloat(harness.frame().style.top), collapsedTop, "input row does not jump when dropdown opens");
  assert.equal(parseFloat(harness.frame().style.height), collapsedHeight, "iframe height stays constant while typing");
  assert.equal(harness.frame().style.clipPath, openClipPath, "clip-path stays fixed while filtering/growing candidates");
  harness.reportSize({ width: 520, height: 220, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  assert.equal(harness.frame().style.clipPath, openClipPath, "clip-path stays fixed while backspacing/shrinking candidates");

  // Closing completion snaps clip-path tightly back to the resting capsule so webpage below is interactive.
  harness.sendFromFrame({ type: "panel", open: false });
  harness.reportSize({ width: 520, height: 120, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  assert.equal(parseFloat(harness.frame().style.top), collapsedTop, "top stays constant while typing");
  assert.equal(parseFloat(harness.frame().style.height), collapsedHeight, "height stays constant while typing");
  assert.equal(harness.frame().style.clipPath, `inset(0px 0px ${collapsedHeight - 120}px 0px)`, "unused runway stays clipped so page below is click/scroll-through");
});

test("flips above the selection near the viewport bottom and keeps the input bottom pinned as the list grows upward", async () => {
  const harness = mountSelectionScript({ width: 1280, height: 800 });
  // Only 76px below the selection, plenty of room above.
  await harness.select("bottom passage", { top: 680, bottom: 708, left: 240, width: 160, height: 28 });
  harness.ready();

  const prepared = harness.lastPosted();
  assert.equal(prepared.xmatrixAsk, "prepared");
  assert.equal(prepared.placement, "above");
  assert.ok(prepared.maxPanelHeight >= 500, "above gets the room above the selection");

  // Collapsed composer above the selection: visible capsule bottom sits 8px above anchor.top (680 -> 672).
  harness.reportSize({ width: 520, height: 120, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  const collapsedTop = parseFloat(harness.frame().style.top);
  const collapsedHeight = parseFloat(harness.frame().style.height);
  assert.equal(collapsedTop + collapsedHeight - 44, 672, "visible capsule bottom sits 8px above anchor.top");
  assert.equal(harness.frame().style.clipPath, `inset(${collapsedHeight - 120}px 0px 0px 0px)`);

  // Completion opens upward: capsule grows by 240px; iframe top & height stay pixel-locked while clip-path opens upward.
  harness.reportSize({ width: 520, height: 360, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  assert.equal(parseFloat(harness.frame().style.top), collapsedTop, "iframe top stays constant (no cross-origin frame jump)");
  assert.equal(parseFloat(harness.frame().style.height), collapsedHeight, "iframe height stays constant (no resize flash)");
  assert.equal(parseFloat(harness.frame().style.top) + parseFloat(harness.frame().style.height) - 44, 672, "input row stays anchored above selection without covering it");
  assert.equal(harness.frame().style.clipPath, `inset(${collapsedHeight - 360}px 0px 0px 0px)`);
});

test("re-adapts placement when the window resizes while the ask box is open", async () => {
  const harness = mountSelectionScript({ width: 1280, height: 900 });
  await harness.select("mid page text", { top: 460, bottom: 484, left: 100, width: 140, height: 24 });
  harness.ready();
  assert.equal(harness.lastPosted().placement, "below");
  harness.reportSize({ width: 520, height: 120, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });

  // Shrinking the window leaves little room below (140px) vs plenty above (444px): flips to above.
  harness.resizeViewport(1280, 640);
  const updated = harness.lastPosted();
  assert.equal(updated.xmatrixAsk, "layout");
  assert.equal(updated.placement, "above");
  assert.equal(
    parseFloat(harness.frame().style.top) + parseFloat(harness.frame().style.height) - 44,
    452,
    "repositions 8px above anchor.top",
  );
});

test("context-menu Ask about this page opens below near the top-right corner", () => {
  const harness = mountSelectionScript({ width: 1280, height: 800 });
  harness.openFromContextMenu({ type: "open-ask", page: true, text: "Example Article" });
  harness.ready();

  assert.equal(harness.lastPosted().placement, "below");
  harness.reportSize({ width: 520, height: 120, topInset: 24, bottomInset: 44, leftInset: 32, rightInset: 32 });
  assert.equal(parseFloat(harness.frame().style.top) + 24, 24);
  assert.equal(parseFloat(harness.frame().style.left) + 520 - 32, 1272, "visible capsule hugs right edge with 8px margin");
});

test("inline thread rides with document scroll, soft-docks off-screen or on settled blank click, and stays open on interactive controls or active editing", async () => {
  const harness = mountSelectionScript({ width: 1280, height: 800 });
  await harness.select("selected sentence", { top: 200, bottom: 224, left: 200, width: 180, height: 24 });
  harness.ready();
  harness.reportSize({ width: 528, height: 100, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });

  // Engaged thread with active editing rides 1:1 with document scroll and stays open on interactive controls / editing clicks.
  harness.sendFromFrame({ type: "mode", mode: "thread" });
  harness.reportSize({ width: 528, height: 360, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });
  assert.equal(harness.frame().style.visibility, "visible");
  const topBeforeScroll = parseFloat(harness.frame().style.top);

  // Scrolling 60px moves the card upward 1:1 with its paragraph while staying open inside the viewport.
  harness.scroll(60);
  assert.equal(parseFloat(harness.frame().style.top), topBeforeScroll - 60, "card follows document scroll 1:1");
  assert.equal(harness.frame().style.visibility, "visible");
  assert.notEqual(harness.lastPosted().xmatrixAsk, "dock");

  // Clicking an interactive control (button/tab/summary) on the webpage keeps the engaged card open.
  harness.clickOutside({ interactive: true });
  assert.equal(harness.frame().style.visibility, "visible");
  assert.notEqual(harness.lastPosted().xmatrixAsk, "dock");

  // Clicking blank space while actively editing keeps the engaged card open.
  harness.sendFromFrame({ type: "activity", active: true });
  harness.clickOutside();
  assert.equal(harness.frame().style.visibility, "visible");
  assert.notEqual(harness.lastPosted().xmatrixAsk, "dock");

  // Once settled (activity: false), clicking blank webpage space soft-docks cleanly to the right edge.
  harness.sendFromFrame({ type: "activity", active: false });
  harness.clickOutside();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
  assert.equal(harness.lastPosted().soft, true);
  harness.reportSize({ width: 72, height: 80, topInset: 16, bottomInset: 20, leftInset: 24, rightInset: 0 });
  assert.equal(harness.frame().style.right, "0px");
  assert.equal(harness.frame().style.left, "auto");
  assert.equal(harness.frame().style.visibility, "visible");

  // Re-open and verify scrolling the card completely out of the viewport soft-docks to the right edge.
  await harness.select("second paragraph", { top: 180, bottom: 204, left: 200, width: 180, height: 24 });
  harness.sendFromFrame({ type: "mode", mode: "thread" });
  harness.reportSize({ width: 528, height: 240, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });
  harness.scroll(500);
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
  assert.equal(harness.lastPosted().soft, true);

  // Re-open and verify explicit Escape hard-docks (soft is NOT set).
  await harness.select("third paragraph", { top: 180, bottom: 204, left: 200, width: 180, height: 24 });
  harness.sendFromFrame({ type: "mode", mode: "thread" });
  harness.reportSize({ width: 528, height: 240, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });
  harness.pressEscape();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
  assert.equal("soft" in harness.lastPosted(), false);

  // Clicking outside or scrolling never dismisses the right-edge dock tab.
  harness.clickOutside();
  harness.scroll();
  assert.equal(harness.frame().style.visibility, "visible");

  // B5: Moving tab to background notifies the frame to release any warm off-screen App.
  harness.setVisibility(true);
  assert.equal(harness.lastPosted().xmatrixAsk, "visibility");
  assert.equal(harness.lastPosted().hidden, true);
});

test("shows the right-edge dock tab when the side panel closes on a page with an active thread, and hides it when open", async () => {
  const harness = mountSelectionScript({ width: 1280, height: 800 });
  // Side panel closes on a page that has a thread -> dock tab appears.
  harness.sendExtensionMessage({ type: "panel-state", open: false, hasThread: true });
  harness.ready();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
  harness.reportSize({ width: 72, height: 80, topInset: 16, bottomInset: 20, leftInset: 24, rightInset: 0 });
  assert.equal(harness.frame().style.right, "0px");
  assert.equal(harness.frame().style.visibility, "visible");

  // Side panel opens -> hides dock visually, waits for panel-release before releasing warm App.
  harness.sendExtensionMessage({ type: "panel-state", open: true, hasThread: true });
  assert.equal(harness.frame().style.visibility, "hidden");
  harness.sendExtensionMessage({ type: "panel-release" });
  assert.equal(harness.lastPosted().xmatrixAsk, "release");

  // While side panel is open, selecting text opens the minimal 1-line floating ask bar with `panelOpen: true`,
  // and dismissing it hides cleanly without flashing the right-edge dock tab.
  await harness.select("quoted passage", { top: 200, bottom: 224, left: 160, width: 180, height: 24 });
  const panelPrepared = harness.lastPosted();
  assert.equal(panelPrepared.xmatrixAsk, "prepared");
  assert.equal(panelPrepared.mode, "ask");
  assert.equal(panelPrepared.panelOpen, true);
  harness.reportSize({ width: 520, height: 100, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });
  assert.equal(harness.frame().style.visibility, "visible");

  harness.pressEscape();
  assert.equal(harness.frame().style.visibility, "hidden");
  assert.notEqual(harness.lastPosted().xmatrixAsk, "dock");
});

test("mounts directly into right-edge dock when page already has a thread and panel is closed", async () => {
  const harness = mountSelectionScript({
    width: 1280,
    height: 800,
    initialPageState: { panelOpen: false, hasThread: true },
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(harness.frame(), "iframe is mounted automatically for right-edge dock");
  harness.ready();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
});

test("selecting text on a page that already has a conversation opens the live thread card directly without leaking quote text in postMessage", async () => {
  let pageHasThread = true;
  const harness = mountSelectionScript({
    width: 1280,
    height: 800,
    initialPageState: { panelOpen: false, hasThread: true },
    prepareState: () => ({ panelOpen: false, hasThread: pageHasThread }),
  });
  await Promise.resolve();
  await Promise.resolve();
  harness.ready();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");

  // Highlighting a passage on a bound-Flow page opens `thread` directly in Peek state,
  // sending only `seq` over postMessage (passage text/HTML stay strictly on trusted chrome.runtime IPC).
  await harness.select("another passage on same page", { top: 220, bottom: 244, left: 160, width: 220, height: 24 });
  const preparedThread = harness.lastPosted();
  assert.equal(preparedThread.xmatrixAsk, "prepared");
  assert.equal(preparedThread.mode, "thread");
  assert.equal(preparedThread.hasThread, true);
  assert.equal(preparedThread.panelOpen, false);
  assert.equal(preparedThread.placement, "below");
  assert.equal(typeof preparedThread.seq, "number");
  assert.equal("text" in preparedThread, false);
  assert.equal("stageQuote" in preparedThread, false);

  // Escape in Peek returns to right-edge dock and clears stored passage via seq-checked askClearPassage.
  harness.pressEscape();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
  assert.ok(harness.runtimeMessages().some((m) => m.type === "askClearPassage" && m.seq === preparedThread.seq));

  // Highlighting near the bottom of the viewport flips the card cleanly above the selection.
  await harness.select("bottom sentence on same page", { top: 620, bottom: 644, left: 160, width: 200, height: 24 });
  const preparedAbove = harness.lastPosted();
  assert.equal(preparedAbove.xmatrixAsk, "prepared");
  assert.equal(preparedAbove.mode, "thread");
  assert.equal(preparedAbove.hasThread, true);
  assert.equal(preparedAbove.placement, "above");
  harness.reportSize({ width: 528, height: 320, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });
  assert.equal(
    parseFloat(harness.frame().style.top) + parseFloat(harness.frame().style.height) - 36,
    612,
    "inline card bottom stays 8px above the bottom selection without covering it",
  );
  // Plain click outside in unengaged Peek state dismisses back to dock.
  harness.clickOutside();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");

  // On an SPA route change to a page without a thread while the side panel is closed,
  // selection still opens straight into the live document (`thread`) with hasThread: false.
  pageHasThread = false;
  await harness.select("brand new page passage", { top: 180, bottom: 204, left: 160, width: 200, height: 24 });
  const preparedNewThread = harness.lastPosted();
  assert.equal(preparedNewThread.xmatrixAsk, "prepared");
  assert.equal(preparedNewThread.mode, "thread");
  assert.equal(preparedNewThread.hasThread, false);
});

async function mountThreadedSelection({ ready = true } = {}) {
  const harness = mountSelectionScript({
    width: 1280,
    height: 800,
    initialPageState: { panelOpen: false, hasThread: true },
    prepareState: { panelOpen: false, hasThread: true },
  });
  await Promise.resolve();
  await Promise.resolve();
  if (ready) harness.ready();
  return harness;
}

test("re-selecting while an inline thread is open stages the new quote in place without jumping or flashing dock, and engaged pins against outside clicks", async () => {
  const harness = await mountThreadedSelection();

  await harness.select("first highlighted sentence", { top: 180, bottom: 204, left: 160, width: 200, height: 24 });
  assert.equal(harness.lastPosted().mode, "thread");
  harness.reportSize({ width: 528, height: 320, topInset: 12, bottomInset: 36, leftInset: 24, rightInset: 24 });
  const initialTop = harness.frame().style.top;
  const initialLeft = harness.frame().style.left;
  const beforeCount = harness.posted().length;

  // Dragging a new selection while the thread card is open (even unengaged Peek!) sends stage-quote
  // in place without docking or moving the card anchor.
  await harness.dragSelect("second highlighted sentence", { top: 360, bottom: 384, left: 320, width: 220, height: 24 });
  const postedDuringDrag = harness.posted().slice(beforeCount);
  assert.ok(!postedDuringDrag.some((msg) => msg.xmatrixAsk === "dock"), "dock tab never flashes during re-selection");
  assert.equal(postedDuringDrag.at(-1)?.xmatrixAsk, "stage-quote");
  assert.equal("text" in postedDuringDrag.at(-1), false, "stage-quote carries only seq, never raw text");
  assert.equal(harness.frame().style.top, initialTop, "card anchor top stays pinned on re-selection");
  assert.equal(harness.frame().style.left, initialLeft, "card anchor left stays pinned on re-selection");

  // Keyboard Shift+Arrow selection while the thread card is open also stages in place.
  const beforeKeyCount = harness.posted().length;
  await harness.keyboardSelect("keyboard expanded sentence", { top: 360, bottom: 384, left: 320, width: 280, height: 24 });
  const postedDuringKey = harness.posted().slice(beforeKeyCount);
  assert.ok(!postedDuringKey.some((msg) => msg.xmatrixAsk === "dock"));
  assert.equal(postedDuringKey.at(-1)?.xmatrixAsk, "stage-quote");

  // While actively editing or clicking interactive controls, outside clicks and in-viewport scroll keep it open.
  harness.sendFromFrame({ type: "activity", active: true });
  const beforeOutside = harness.posted().length;
  harness.clickOutside();
  harness.scroll(80);
  const postedAfterOutside = harness.posted().slice(beforeOutside);
  assert.ok(!postedAfterOutside.some((msg) => msg.xmatrixAsk === "dock"), "actively editing thread stays open on outside click and in-viewport scroll");
  assert.ok(postedAfterOutside.some((msg) => msg.xmatrixAsk === "host-selection-cleared"), "clearing host selection notifies the card");

  // Once settled, clicking blank space soft-docks; explicit × (`mode: "dock"`) hard-docks.
  harness.sendFromFrame({ type: "activity", active: false });
  harness.clickOutside({ interactive: true });
  assert.notEqual(harness.lastPosted().xmatrixAsk, "dock", "clicking interactive control keeps engaged card open");
  harness.sendFromFrame({ type: "mode", mode: "dock" });
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");
  assert.equal("soft" in harness.lastPosted(), false);
});

test("drag-start prewarms a docked thread and SPA page-updated forwards new URL/title to the open card", async () => {
  const harness = await mountThreadedSelection();
  assert.equal(harness.lastPosted().xmatrixAsk, "dock");

  // Starting a selection drag while docked prewarms the real App before mouseup (Item 4).
  await harness.select("prewarm trigger", { top: 160, bottom: 184, left: 120, width: 140, height: 24 });
  assert.ok(harness.posted().some((msg) => msg.xmatrixAsk === "prewarm"), "prewarm sent during selection drag");

  // SPA navigation while thread card is open forwards page-updated immediately (Item 2).
  harness.sendFromFrame({ type: "mode", mode: "thread" });
  harness.sendExtensionMessage({ type: "page-updated", title: "Next Tweet", href: "https://x.com/daniel/status/2" });
  assert.equal(harness.lastPosted().xmatrixAsk, "page-updated");
  assert.equal(harness.lastPosted().title, "Next Tweet");
  assert.equal(harness.lastPosted().href, "https://x.com/daniel/status/2");
});

test("re-selecting text while ask capsule is open preserves draft, while clicking away or Esc resets it", async () => {
  const harness = mountOpenPanelSelection();
  await harness.select("first selection", { top: 140, bottom: 164, left: 160, width: 160, height: 24 });
  harness.ready();
  assert.equal(harness.lastPosted().mode, "ask");

  // Dragging a new selection while ask is open must NOT send reset-draft between mousedown and mouseup (Item 6).
  const beforeDrag = harness.posted().length;
  await harness.dragSelect("second selection", { top: 240, bottom: 264, left: 160, width: 160, height: 24 });
  const postedDuringDrag = harness.posted().slice(beforeDrag);
  assert.ok(!postedDuringDrag.some((msg) => msg.xmatrixAsk === "reset-draft"), "draft preserved across re-selection");
  assert.equal(postedDuringDrag.at(-1)?.xmatrixAsk, "prepared");
  assert.equal(postedDuringDrag.at(-1)?.mode, "ask");

  // Plain click away (no new selection) DOES send reset-draft on mouseup.
  const beforeClick = harness.posted().length;
  harness.clickOutside();
  assert.ok(harness.posted().slice(beforeClick).some((msg) => msg.xmatrixAsk === "reset-draft"), "draft cleared on click-away");

  // Pressing Escape also clears draft immediately.
  await harness.select("third selection", { top: 140, bottom: 164, left: 160, width: 160, height: 24 });
  const beforeEsc = harness.posted().length;
  harness.pressEscape();
  assert.ok(harness.posted().slice(beforeEsc).some((msg) => msg.xmatrixAsk === "reset-draft"), "draft cleared on Escape");
});

test("panel-state hides inline card visually without premature release, and panel-release unmounts it", async () => {
  const harness = await mountThreadedSelection({ ready: false });
  await harness.select("open card", { top: 160, bottom: 184, left: 120, width: 140, height: 24 });
  harness.ready();

  // Opening the side panel hides the inline frame visually, without prematurely sending release.
  const beforePanelOpen = harness.posted().length;
  harness.sendExtensionMessage({ type: "panel-state", open: true, hasThread: true });
  assert.equal(harness.frame().style.visibility, "hidden");
  assert.ok(!harness.posted().slice(beforePanelOpen).some((msg) => msg.xmatrixAsk === "release"));

  // Once the side panel confirms it has displayed the conversation, panel-release unmounts the inline App.
  harness.sendExtensionMessage({ type: "panel-release" });
  assert.equal(harness.lastPosted().xmatrixAsk, "release");
});

test("selection script stays completely inactive on xMatrix Web App URLs and hides on SPA navigation into /app", async () => {
  const onApp = mountSelectionScript({ href: "https://xmatrix.page/app/space-1/channels/ch-1" });
  assert.deepEqual(onApp.runtimeMessages(), [], "no askPageState sent on own Web App");
  await onApp.select("highlighted message inside xMatrix", { top: 120, bottom: 144, left: 200, width: 180, height: 24 });
  onApp.openFromContextMenu({ type: "open-ask", page: false, text: "highlighted message", hasThread: false });
  assert.equal(onApp.frame(), null, "no iframe created on own Web App");
  assert.deepEqual(onApp.runtimeMessages(), [], "no askWarm or askPrepare sent on own Web App");

  // Public xmatrix.page docs still work, then SPA navigation into /app hides and suppresses further selections.
  const onDocs = mountSelectionScript({
    href: "https://xmatrix.page/docs/getting-started",
    prepareState: { panelOpen: false, hasThread: false },
  });
  await onDocs.select("docs sentence", { top: 120, bottom: 144, left: 200, width: 180, height: 24 });
  onDocs.ready();
  assert.ok(onDocs.frame(), "docs page mounts selection frame");

  const sentBeforeNav = onDocs.runtimeMessages().length;
  onDocs.navigateSpa("https://xmatrix.page/app/space-1/channels/ch-1");
  assert.equal(onDocs.frame().style.visibility, "hidden", "frame hidden on SPA entry into /app");

  await onDocs.select("text inside app after SPA", { top: 160, bottom: 184, left: 200, width: 180, height: 24 });
  assert.equal(onDocs.frame().style.visibility, "hidden", "selection inside /app does not re-show frame");
  assert.equal(
    onDocs.runtimeMessages().slice(sentBeforeNav).some((m) => m.type === "askPrepare" || m.type === "askWarm"),
    false,
    "no askPrepare/askWarm sent after SPA navigation into /app",
  );
});
