"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const protocol = require("@xmatrix/protocol");

const { evalTypeScriptModule, installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const {
  evaluateExtractedSource,
  extractFunctionFromShellModules,
  loadWorkspaceShellModuleMap,
} = require("./workspace-shell-source-fixture.cjs");

const { directMediaLink } = require("./attachment-media-type.ts");
const {
  composerSendDraft,
  selectComposerReference,
  updateComposerInvocationDraft,
} = require("./composer-invocation-bindings.ts");
const { registrationMentionCandidates } = require("./registration-mention-candidates.ts");
const { completeLaunchFragment } = require("./auto-launch-completion.ts");
const {
  accountId,
  channelKey,
  clearPersistedDraftBook,
  commitSent,
  createDraftBook,
  decodeDraftBook,
  editText,
  emptyDraft,
  emptyDraftBook,
  encodeDraftBook,
  hasAnyDraftAttachments,
  isDraftEmpty,
  mergeHydratedDraftBook,
  normalizeDraft,
  overChannel,
  patchDraft,
  persistDraftBook,
  readChannel,
  reconcileRecalled,
  splitDraftForSend,
} = require("./composer-draft-algebra.ts");
const { createComposerDraftAtom } = require("./composer-draft-atom.ts");
const { createScope } = require("../../lib/lifecycle/scope.ts");
const {
  dragCarriesFiles,
  nextDropDepth,
  pickDropSink,
  transferAttachmentCandidates,
} = require("./composer-attachment-drop.ts");
const {
  clearPendingAttachmentSource,
  getActiveNativeAttachmentPanel,
  isAttachmentPickerActive,
  openBrowserFileInput,
  openNativeAttachmentPanel,
  subscribeNativeAttachmentPanel,
} = require("./composer-attachment-picker.ts");
const {
  captureDismissedCompletion,
  capturePassiveSummonDismissal,
  composerCompletionHandlesKeyDown,
  isCompletionDismissed,
  scheduleTextareaSelection,
} = require("./composer-caret.ts");
const { isEnterSubmitKeyDown, isImeKeyDown } = require("../../lib/ime-keydown.ts");
const {
  COMPOSER_HINTS,
  composerHintAt,
  composerHintParts,
  composerHints,
} = require("./composer-hints.ts");
const { findActiveReference } = require("./reference-complete.ts");
const { findActiveSlashCommand } = require("./slash-complete.ts");
const { composerInstance } = require("./realtime-channels.tsx");
const {
  fitImageDimensions,
  nextImageCompressionDimensions,
} = require("./image-attachment-compression.ts");
const { ZOOM_STEP, createImageViewer } = require("./image-viewer-controller.ts");
const {
  FIT_VIEW,
  advanceChannel,
  coastChannel,
  createChannel,
  doubleTapView,
  evaluateSpring,
  landingVelocity,
  releaseVelocity,
  resist,
  sampleImageKeyframes,
  sampleOpacityKeyframes,
  settleView,
  shouldDismiss,
  springChannel,
  springDurationMs,
  stepSpring,
  swipeDirection,
  thumbnailView,
  zoomAt,
} = require("./image-viewer-motion.ts");
const {
  activateMessageAttachmentMediaStore,
  clearMessageAttachmentMediaProgress,
  commitMessageAttachmentMedia,
  commitMessageAttachmentStreamUrl,
  createMessageAttachmentMediaStore,
  deactivateMessageAttachmentMediaStore,
  holdMessageAttachmentMediaStore,
  invalidateMessageAttachmentStreamUrl,
  letGoMessageAttachmentMediaStore,
  messageAttachmentMediaStoreFor,
  noteMessageAttachmentMediaProgress,
  releaseMessageAttachmentMediaStore,
  releaseMessageAttachmentMediaStores,
  resolvedMessageAttachmentMedia,
  seedChannelAttachmentMedia,
} = require("./message-attachment-media-store.ts");
const {
  recoverChannelAttachmentStreamMedia,
  resolveChannelAttachmentDownload,
  resolveChannelAttachmentMedia,
  shouldEagerlyResolveMessageAttachment,
} = require("./message-attachment-media-loader.ts");
const {
  decodeClipboardImageDataUrl,
  readNativeClipboardImageFiles,
  shouldQueryNativeClipboardImages,
} = require("./native-clipboard-images.ts");
const { SentUploadFailed, settleSentUploads } = require("./sent-upload.ts");
const {
  MAX_CLIENT_VIDEO_COMPRESSION_BYTES,
  MIN_CLIENT_VIDEO_COMPRESSION_BYTES,
  isMobileVideoCompressionClient,
  prepareVideoAttachmentFile,
  shouldCompressVideoAttachment,
} = require("./video-attachment-compression.ts");
const { buildProductTailCacheEntry } = require("../../lib/relay-v2/product-tail-cache.ts");

const shellModules = loadWorkspaceShellModuleMap(__dirname);
const shellFn = (name, bindings) => evalTypeScriptModule(extractFunctionFromShellModules(shellModules, name).source,
  { bindings })[name];

function memoryStorage() {
  const held = new Map();
  return {
    held,
    getItem: (k) => (held.has(k) ? held.get(k) : null),
    setItem: (k, v) => { held.set(k, String(v)); },
    removeItem: (k) => { held.delete(k); },
  };
}

test("composer drafts, algebra lens/codec/send/recall laws, atom lifecycle, mention candidates, and hints", () => {
  assert.equal(isDraftEmpty(emptyDraft()), true);
  const chA = channelKey("ch-a");
  const chB = channelKey("ch-b");
  let book = overChannel(emptyDraftBook(accountId("u-1")), chA, (d) =>
    patchDraft(editText(d, "alpha"), {
      workspaceTarget: "/work/project",
      pictureAliases: { p1: "att-1" },
      attachments: [{ id: "att-1", name: "orig.png" }],
      replyTarget: { messageId: "m-a", body: "reply" },
      writeTargetMode: "under",
    }),
  );
  book = overChannel(book, chB, (d) => editText(d, "beta"));
  assert.equal(hasAnyDraftAttachments(book), true);
  const beforeA = readChannel(book, chA);
  assert.equal(overChannel(book, chA, () => beforeA), book);
  assert.equal(Object.isFrozen(beforeA), true);
  assert.equal(Object.isFrozen(beforeA.attachments[0]), true);

  const tampered = overChannel(book, chA, (d) => { d.attachments[0].name = "bad"; return d; });
  assert.equal(readChannel(book, chA).attachments[0].name, "orig.png");
  assert.equal(readChannel(tampered, chB), readChannel(book, chB));
  assert.deepEqual(normalizeDraft(editText(emptyDraft(), "hello", 2)).cursor, 2);

  // Send conservation & recall clearing
  const { sent, remaining } = splitDraftForSend(beforeA, { text: "alp", attachmentIds: ["att-1"] });
  assert.equal(sent.text + remaining.text, beforeA.text);
  assert.equal(remaining.replyTarget, null);
  assert.equal(remaining.writeTargetMode, null);
  assert.deepEqual(commitSent(beforeA, { text: "alp", attachmentIds: ["att-1"] }), remaining);
  assert.equal(reconcileRecalled(beforeA, "m-other"), beforeA);
  assert.equal(reconcileRecalled(beforeA, "m-a").replyTarget, null);

  // Codec 20-draft retention, oversized skip, account isolation, corrupt recovery
  const storage = memoryStorage();
  let bigBook = emptyDraftBook(accountId("acct-a"));
  for (let i = 0; i < 25; i += 1) bigBook = overChannel(bigBook, channelKey(`c-${i}`), (d) => editText(d, `t${i}`));
  bigBook = overChannel(bigBook, channelKey("c-huge"), (d) => editText(d, "x".repeat(70_000)));
  const encoded = encodeDraftBook(bigBook);
  assert.ok(encoded.length <= 64 * 1024);
  const decoded = decodeDraftBook(accountId("acct-a"), encoded);
  assert.equal(decoded.drafts.size, 20);
  assert.equal(readChannel(decoded, channelKey("c-huge")).text, "");
  persistDraftBook(bigBook, storage);
  assert.equal(createDraftBook(accountId("acct-b"), storage).drafts.size, 0);
  const live = overChannel(emptyDraftBook(accountId("acct-a")), channelKey("c-24"), (d) => editText(d, "live"));
  assert.equal(readChannel(mergeHydratedDraftBook(live, createDraftBook(accountId("acct-a"), storage)),
    channelKey("c-24")).text,
    "live");
  clearPersistedDraftBook("acct-a", storage);
  assert.equal(storage.held.size, 0);
  storage.setItem("xmatrix:composer-drafts:v1:acct-a", "{bad");
  assert.equal(createDraftBook(accountId("acct-a"), storage).drafts.size, 0);

  // ComposerDraftAtom subscription isolation, account wipe, scope cleanup
  const baseScopes = createScope.activeScopeCount();
  const baseRes = createScope.activeResourceCount();
  const atomStorage = memoryStorage();
  const atom = createComposerDraftAtom({ accountId: accountId("acct-1"), storage: atomStorage, debounceMs: 50 });
  let cA = 0;
  let cB = 0;
  const uA = atom.subscribeChannel(chA, () => { cA += 1; });
  const uB = atom.subscribeChannel(chB, () => { cB += 1; });
  atom.updateChannel(chA, (d) => editText(d, "first message"), { persist: "immediate" });
  atom.updateChannel(chA, (d) => editText(d, "first message next"), { persist: "immediate" });
  atom.updateChannel(chA, (d) => commitSent(d, { text: "first message" }), { persist: "immediate" });
  assert.equal(atom.read(chA).text, " next");
  assert.deepEqual([cA, cB], [3, 0]);
  atom.setAccount(accountId("acct-2"));
  assert.equal(atom.read(chA).text, "");
  atom.setAccount(accountId("acct-1"));
  assert.equal(atom.read(chA).text, " next");
  uA();
  uB();
  atom.dispose();
  assert.equal(createScope.activeScopeCount(), baseScopes);
  assert.equal(createScope.activeResourceCount(), baseRes);

  // Reference bindings & registration mention candidates
  const chId = "da7dacaf-696f-477d-811e-a7cf8311a523";
  let inv = selectComposerReference(undefined, "see #发布 then @codex",
    { start: 4, end: 7, text: "#发布", reference: `channel:${chId}` });
  assert.equal(composerSendDraft(inv, inv.body).body, `see channel:${chId} then @codex`);
  inv = updateComposerInvocationDraft(inv, inv.body.replace("#发布", "#发"));
  assert.match(composerSendDraft(inv, inv.body).body, /^see #发/);

  const regKey = { spaceId: "space", ownerUserId: "owner", machineId: "m1", harness: "codex" };
  const locs = [
    { key: { ...regKey, ownerUserId: "o1", machineId: "m:a" }, machineName: "MacBook", ownerName: "Alice",
      displayName: "codex", state: "enabled", routingReady: true, live: { machine: { online: true }, running: [] } },
    { key: { ...regKey, ownerUserId: "o2", machineId: "m:b" }, machineName: "MacBook", ownerName: "Bob",
      displayName: "codex", state: "enabled", routingReady: true, live: { machine: { online: false }, running: [] } },
  ];
  const bobSel = registrationMentionCandidates([], [{ harness: "codex", locations: locs }], "codex/bob");
  assert.deepEqual(bobSel[0].launchTags, { harness: "codex", machine: "m:b" });
  assert.equal(bobSel[0].unavailable, "Offline");
  assert.equal(completeLaunchFragment("@codex/bob", { start: 0, end: 10, tokenEnd: 10, query: "codex/bob" },
    bobSel[0].launchTags).value,
    "@codex machine:m:b ");
  assert.equal(protocol.staticFace(bobSel[0].face).imageUrl, "/agent-vendors/openai.svg");

  // Hints & composerInstance projection
  assert.deepEqual(COMPOSER_HINTS.map((h) => h.split(" ")[0]), ["@", "/", "[[", "#"]);
  assert.equal(composerHintAt(COMPOSER_HINTS.length), COMPOSER_HINTS[0]);
  assert.deepEqual(composerHintParts("@ to summon an agent"), { trigger: "@", rest: " to summon an agent" });
  assert.equal(composerHintParts("Other"), null);
  assert.deepEqual(composerHints({ commands: false, channels: false }), ["@ to summon an agent", "[[ for pages"]);
  assert.equal(findActiveReference("[[", 2)?.kind, "page");
  assert.ok(findActiveSlashCommand("/", 1));

  const inst = { id: "i1", channelId: "c1", agentName: "claude", label: "claude", status: "busy",
    connectedAt: "2026-11-30T10:00:00Z", lastSeenAt: "2026-11-30T10:05:00Z", commands: [{ token: "/compact" }],
      activity: { kind: "tool" }, intent: "x", files: ["a.ts"] };
  const projected = composerInstance(inst);
  assert.equal(projected.activity, undefined);
  assert.deepEqual(composerInstance({ ...inst, lastSeenAt: "2026-11-30T10:06:00Z", activity: { kind: "text" } }),
    projected);
});

test("composer attachment drop, native/browser picker, caret selection, and IME/completion dismissal", async (t) => {
  // Drop helpers
  assert.equal(dragCarriesFiles(["Files"]), true);
  assert.equal(dragCarriesFiles(["text/plain"]), false);
  assert.equal(nextDropDepth(nextDropDepth(nextDropDepth(0, "enter"), "enter"), "leave"), 1);
  assert.equal(nextDropDepth(0, "leave"), 0);
  assert.equal(nextDropDepth(5, "reset"), 0);
  assert.equal(pickDropSink([{ id: "ch", priority: 0, seq: 1 }, { id: "th", priority: 1, seq: 2 }]).id, "th");
  assert.equal(pickDropSink([]), null);
  const dropped = transferAttachmentCandidates({
    items: [
      { kind: "file", getAsFile: () => ({ name: "a.pdf" }), webkitGetAsEntry: () => ({ isDirectory: false }) },
      { kind: "file", getAsFile: () => ({ name: "src" }), webkitGetAsEntry: () => ({ isDirectory: true }) },
    ],
    files: [{ name: "a.pdf" }],
  });
  assert.deepEqual(dropped.map((c) => [c.file.name, c.isDirectory]), [["a.pdf", false], ["src", true]]);
  assert.deepEqual(transferAttachmentCandidates({ items: [], files: [{ name: "b.png" }] }).map((c) => c.file.name),
    ["b.png"]);

  // Caret selection & IME / completion dismissal
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  t.after(() => {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  });

  let rafCb = null;
  globalThis.window = { requestAnimationFrame: (cb) => { rafCb = cb; return 1; } };
  let sel = null;
  const ta = { value: "@agent", focus: () => {}, setSelectionRange: (s, e) => { sel = [s, e]; } };
  scheduleTextareaSelection(() => ta, "@agent", { start: 6, end: 6 });
  ta.value = "@agent typed";
  rafCb();
  assert.equal(sel, null);
  ta.value = "@agent";
  scheduleTextareaSelection(() => ta, "@agent", { start: 6, end: 6 }, { preventScroll: true });
  rafCb();
  assert.deepEqual(sel, [6, 6]);

  assert.equal(isImeKeyDown({ isComposing: true }), true);
  assert.equal(isImeKeyDown({ keyCode: 229 }), true);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", shiftKey: false }), true);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", shiftKey: true }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", keyCode: 229 }), false);
  assert.equal(composerCompletionHandlesKeyDown({ open: true, optionCount: 3, isComposing: true }), false);
  assert.equal(composerCompletionHandlesKeyDown({ open: true, optionCount: 3, isComposing: false }), true);

  const summonCtx = { slashStart: null, referenceStart: null, mentionStart: 13,
    summonContinuation: { start: 0, text: "@ag" } };
  const dismissed = captureDismissedCompletion(summonCtx);
  assert.equal(isCompletionDismissed(dismissed, { ...summonCtx, mentionStart: 14 }), true);
  assert.equal(isCompletionDismissed(dismissed,
    { slashStart: null, referenceStart: null, mentionStart: 14, summonContinuation: null }),
    false);
  const passiveCtx = { slashStart: null, referenceStart: null, mentionStart: null,
    summonContinuation: { start: 0, text: "@ag repo:o/r" }, passiveSummonContinuation: true };
  const passive = capturePassiveSummonDismissal(passiveCtx);
  assert.equal(isCompletionDismissed(passive, passiveCtx), true);
  assert.equal(isCompletionDismissed(passive, { ...passiveCtx, mentionStart: 15, passiveSummonContinuation: false }),
    false);

  // Native & browser attachment picker serialization
  const listeners = new Map();
  const fakeInput = {
    type: "", multiple: false, tabIndex: 0, style: {}, isConnected: false, files: null, value: "",
    setAttribute() {},
    addEventListener: (n, fn) => listeners.set(n, fn),
    removeEventListener: (n, fn) => { if (listeners.get(n) === fn) listeners.delete(n); },
    click() {},
  };
  globalThis.window = {
    __xmatrixPendingAttachmentSource: { source: "photos", expiresAt: Date.now() + 5000 },
    addEventListener() {},
    removeEventListener() {},
  };
  clearPendingAttachmentSource();
  assert.equal(globalThis.window.__xmatrixPendingAttachmentSource, null);
  globalThis.document = {
    activeElement: { blur() { globalThis.document.activeElement = null; } },
    body: { appendChild(n) { n.isConnected = true; } },
    createElement: () => fakeInput,
  };
  let notifs = 0;
  const unsub = subscribeNativeAttachmentPanel(() => { notifs += 1; });
  const delivered = [];
  const origin1 = { ownerId: "o1", draftRevision: 0, scope: "s1" };
  assert.equal(openNativeAttachmentPanel({ source: "photos", origin: origin1,
    deliver: (f, o) => delivered.push({ f, o }) }),
    true);
  assert.deepEqual(getActiveNativeAttachmentPanel(), origin1);
  assert.equal(openNativeAttachmentPanel({ source: "files", origin: { ownerId: "o2", draftRevision: 0, scope: "s2" },
    deliver: () => {} }),
    false);
  fakeInput.files = [{ name: "a.mov" }];
  listeners.get("change")();
  assert.equal(getActiveNativeAttachmentPanel(), null);
  assert.equal(delivered.length, 1);
  unsub();
  assert.ok(notifs >= 2);

  assert.equal(openBrowserFileInput(fakeInput), true);
  assert.equal(isAttachmentPickerActive(), true);
  listeners.get("cancel")();
  assert.equal(isAttachmentPickerActive(), false);
});

test("image viewer motion physics and WAAPI controller gesture coalescing", async (t) => {
  const viewport = { width: 400, height: 800 };
  const img = { width: 400, height: 300 };
  const imgPt = (v, p) => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale });
  const zoomed = zoomAt({ scale: 2, x: 30, y: -40 }, 5, { x: 120, y: -75 });
  assert.deepEqual(imgPt(zoomed, { x: 120, y: -75 }), imgPt({ scale: 2, x: 30, y: -40 }, { x: 120, y: -75 }));
  assert.deepEqual(settleView({ scale: 2, x: 500, y: 90 }, img, viewport, 8), { scale: 2, x: 200, y: 0 });
  assert.deepEqual(settleView({ scale: 0.6, x: 40, y: 25 }, img, viewport, 8), FIT_VIEW);
  assert.equal(resist(-40, -100, 100, 400), -40);
  assert.ok(resist(200, -100, 100, 400) > 100 && resist(200, -100, 100, 400) < 200);
  assert.equal(swipeDirection(-250, 0, 424), 1);
  assert.equal(swipeDirection(-60, 0, 424), 0);
  assert.equal(shouldDismiss(220, 0, 800), true);
  assert.equal(shouldDismiss(220, -1.5, 800), false);
  assert.deepEqual(releaseVelocity([{ x: 0, y: 0, time: 0 }, { x: 100, y: 10, time: 100 }]), { x: 1, y: 0.1 });
  assert.deepEqual(releaseVelocity([{ x: 0, y: 0, time: 0 }, { x: 100, y: 0, time: 100 }, { x: 100, y: 0, time: 400 }]),
    { x: 0, y: 0 });

  const ch = createChannel(0, 0.5);
  springChannel(ch, 300, { response: 380, damping: 1 });
  while (advanceChannel(ch, 16)) { /* settle */ }
  assert.equal(ch.value, 300);
  const coast = createChannel(150, 0.5);
  coastChannel(coast, -200, 200, 3, { response: 420, damping: 1 });
  while (advanceChannel(coast, 16)) { /* settle */ }
  assert.equal(coast.value, 200);
  assert.ok(Math.abs(stepSpring({ value: 0, velocity: 2 }, -100, 0.001,
    { response: 380, damping: 1 }).velocity - 2) < 0.01);
  assert.equal(landingVelocity(400, 0, -2, { response: 380, damping: 1 }), -2);
  assert.equal(thumbnailView({ x: -100, y: 250, width: 120, height: 120 }, img).scale, 0.3);
  assert.equal(doubleTapView(FIT_VIEW, { x: 60, y: 10 }, img, viewport, 3).scale, 3);

  const spring = { response: 340, damping: 1 };
  const x = { from: { value: -100, velocity: 0 }, target: 0, spring, epsilon: 0.5 };
  const y = { from: { value: 250, velocity: 0 }, target: 0, spring, epsilon: 0.5 };
  const scale = { from: { value: 0.3, velocity: 0 }, target: 1, spring, epsilon: 0.001 };
  const opacity = { from: { value: 0.01, velocity: 0 }, target: 1, spring: { response: 120, damping: 1 },
    epsilon: 0.004 };
  const dur = springDurationMs([x, y, scale, opacity]);
  const frames = sampleImageKeyframes({ x, y, scale, opacity }, dur, 10);
  assert.equal(frames[10].opacity, 1);
  assert.ok(String(frames[5].transform).startsWith(
    `translate3d(${evaluateSpring(x.from, x.target, dur / 2, spring).value}px,`));
  assert.equal(sampleOpacityKeyframes(opacity, dur, 5).at(-1).opacity, 1);

  // Image viewer controller WAAPI & pinch rAF coalescing
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const prevWin = globalThis.window;
  const prevEl = globalThis.Element;
  t.after(() => {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
    globalThis.window = prevWin;
    globalThis.Element = prevEl;
  });
  let rafId = 1;
  const rafQ = new Map();
  globalThis.requestAnimationFrame = (cb) => { const id = rafId++; rafQ.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = (id) => { rafQ.delete(id); };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.Element = class { animate() {} };
  const flushRaf = (now = 16) => { const cbs = [...rafQ.values()]; rafQ.clear(); cbs.forEach((cb) => cb(now)); };

  const mkEl = (w = 400, h = 800, nw = 1200, nh = 900) => {
    const writes = { transform: 0 };
    let transform = "";
    const animations = [];
    const attrs = new Map();
    return {
      style: { get transform() { return transform;
        }, set transform(v) { transform = String(v);
        writes.transform += 1;
        }, opacity: "", willChange: "" },
      writes, dataset: {}, disabled: false, title: "", textContent: "",
      offsetWidth: w, offsetHeight: h, naturalWidth: nw, naturalHeight: nh, complete: true, animations,
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h }),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      animate(f, timing) {
        let done;
        const finished = new Promise((r) => { done = r; });
        const anim = { frames: f, timing, currentTime: 0, cancelled: false, finished, cancel() { this.cancelled = true;
          done();
          }, finishNow() { this.currentTime = timing.duration;
          done();
          } };
        animations.push(anim);
        return anim;
      },
    };
  };
  const vpEl = mkEl();
  const imgEl = mkEl(400, 300, 1200, 900);
  const trackEl = mkEl();
  const bgEl = mkEl();
  const chromeEl = mkEl();
  const zoomOutEl = mkEl(32, 32);
  const readoutEl = mkEl(56, 32);
  const viewer = createImageViewer({
    viewport: () => vpEl, track: () => trackEl, backdrop: () => bgEl, chrome: () => chromeEl,
    zoomOut: () => zoomOutEl, zoomReadout: () => readoutEl,
    images: new Map([["pic-1", imgEl]]),
    state: () => ({ images: [{ id: "pic-1", name: "p.png", src: "blob:p" }], activeId: "pic-1", onActiveChange() {},
      onClose() {} }),
  });
  viewer.mounted();
  viewer.imageReady("pic-1");
  flushRaf(16);
  flushRaf(32);
  for (const el of [imgEl, bgEl, chromeEl, trackEl]) el.animations.forEach((a) => a.finishNow());
  await Promise.resolve();
  await Promise.resolve();

  imgEl.writes.transform = 0;
  const pe = (id, x0, y0,
    ts) => ({ pointerId: id, clientX: x0, clientY: y0, pointerType: "touch", button: 0, timeStamp: ts, target: imgEl,
      stopPropagation() {} });
  viewer.pointerDown(pe(1, 150, 400, 100));
  viewer.pointerDown(pe(2, 250, 400, 101));
  viewer.pointerMove(pe(1, 100, 400, 108));
  viewer.pointerMove(pe(2, 300, 400, 108));
  assert.equal(imgEl.writes.transform, 0);
  flushRaf(116);
  assert.equal(imgEl.writes.transform, 1);
  assert.match(imgEl.style.transform, /scale\(2\)/u);
  viewer.pointerUp(pe(1, 100, 400, 120));
  viewer.pointerUp(pe(2, 300, 400, 122));
  viewer.zoomBy(ZOOM_STEP);
  assert.equal(imgEl.animations.length, 2);
  viewer.dispose();
});

test("attachment media types, media store/loader, tail cache identity, compression, clipboard images, and sent uploads",
  async (t) => {
  // Media types & direct links
  const { attachmentKind, extensionForMediaType, mediaTypeForName, mediaTypeOf } = protocol;
  const isMd = shellFn("isMarkdownAttachmentFile", { attachmentKind, mediaTypeForName });
  const mimeOf = shellFn("attachmentMimeTypeForFile", { isMarkdownAttachmentFile: isMd, mediaTypeOf });
  const kindOf = shellFn("channelAttachmentKindForFile", { isMarkdownAttachmentFile: isMd, attachmentKind });
  const presOf = shellFn("presentationAttachmentKind", { attachmentKind });
  const fnameOf = shellFn("attachmentFilenameForMimeType", { extensionForMediaType, mediaTypeForName });
  assert.equal(mimeOf({ type: "", name: "clip.webm" }), "video/webm");
  assert.equal(kindOf({ type: "", name: "notes.md" }), "markdown");
  assert.equal(presOf({ kind: "file", mimeType: "application/octet-stream", name: "a.webm" }), "video");
  assert.equal(fnameOf("IMG_1.jpeg", "image/jpeg"), "IMG_1.jpg");
  assert.equal(directMediaLink("https://media.example/clip.webm?token=1"), "video");
  assert.equal(directMediaLink("javascript:alert(1)"), null);

  // Media store lifecycle, LRU, progress, seeding, stream URL & loader
  const revoked = [];
  const origRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = (v) => revoked.push(v);
  t.after(() => { URL.revokeObjectURL = origRevoke; releaseMessageAttachmentMediaStores(); });
  const SCOPE = { channelId: "ch-1", viewerId: "u-1", authenticated: true };
  const s = createMessageAttachmentMediaStore(SCOPE);
  s.objectUrls.add("blob:1");
  deactivateMessageAttachmentMediaStore(s);
  assert.equal(commitMessageAttachmentMedia(s, "k", { id: "a" }, "blob:late"), false);
  activateMessageAttachmentMediaStore(s);
  noteMessageAttachmentMediaProgress(s, "a", 10, 100);
  clearMessageAttachmentMediaProgress(s, "a");
  releaseMessageAttachmentMediaStore(s);
  assert.ok(revoked.includes("blob:1") && revoked.includes("blob:late"));

  const hash = "a".repeat(64);
  seedChannelAttachmentMedia(SCOPE,
    [{ id: "att-1", kind: "video", name: "c.mp4", mimeType: "video/mp4", size: 2048, url: "blob:local",
      objectKey: `objects/${hash}`, contentHash: hash, width: 1080, height: 1920 }],
      [{ id: "att-1", kind: "video", name: "c.mp4", mimeType: "video/mp4", size: 2048, version: 1,
        objectKey: `objects/${hash}`, contentHash: hash }]);
  const pooled = messageAttachmentMediaStoreFor(SCOPE);
  holdMessageAttachmentMediaStore(pooled);
  assert.equal(pooled.resolved.get(JSON.stringify(["att-1", 1, hash, 2048])).url, "blob:local");
  letGoMessageAttachmentMediaStore(pooled);

  const sStream = createMessageAttachmentMediaStore(SCOPE);
  const now = 1_700_000_000_000;
  commitMessageAttachmentStreamUrl(sStream, "v1", { id: "v1", url: "https://x/s?t=1" }, now + 120_000);
  assert.equal(resolvedMessageAttachmentMedia(sStream, "v1", now)?.url, "https://x/s?t=1");
  assert.equal(resolvedMessageAttachmentMedia(sStream, "v1", now + 70_000), undefined);
  invalidateMessageAttachmentStreamUrl(sStream, "v1");
  assert.equal(resolvedMessageAttachmentMedia(sStream, "v1", now), undefined);

  const video = { id: "vid-1", kind: "video", name: "d.mp4", mimeType: "video/mp4", size: 40_000_000, version: 1,
    contentHash: hash, objectKey: `objects/${hash}` };
  const archive = { id: "zip-1", kind: "file", name: "b.zip", mimeType: "application/zip", size: 80_000_000, version: 1,
    contentHash: hash, objectKey: `objects/${hash}` };
  assert.equal(shouldEagerlyResolveMessageAttachment(video), true);
  assert.equal(shouldEagerlyResolveMessageAttachment(archive), false);
  let calls = 0;
  const ctx = {
    client: {
      async requestMediaStreamUrl(_tok, ref) {
        calls += 1;
        return { kind: "message_attachment_stream",
          attachment: { id: ref.attachmentId, name: "d.mp4", mimeType: "video/mp4", size: 100, version: 1 },
            url: `https://x/stream?ticket=t-${calls}`, expiresAt: Date.now() + 900_000 };
      },
      async loadMessageAttachment() { throw new Error("unexpected blob load"); },
    },
    mediaStore: sStream, token: "t", channelId: "ch-1", messageId: "m-1", onUpdate: () => {},
  };
  assert.match((await resolveChannelAttachmentMedia(ctx, video)).url, /ticket=t-1$/);
  assert.match((await recoverChannelAttachmentStreamMedia(ctx, video)).url, /ticket=t-2$/);
  assert.match((await resolveChannelAttachmentDownload(ctx, archive)).href, /ticket=t-3&download=1$/);

  // Tail cache attachment identity & local upload blob read
  const mediaId = shellFn("relayV2AttachmentMediaIdentity", {});
  const [restoredAtt] = buildProductTailCacheEntry({
    userId: "u1", channelId: "c1", hasOlderMessages: false, cachedAt: 1000, contentRevision: 1,
    messages: [{ messageId: "m1", sequence: 1, body: "x", attachments: [video] }],
  }).messages[0].attachments;
  assert.equal(mediaId(restoredAtt), mediaId(video));

  const uploadSrc = extractFunctionFromShellModules(shellModules, "uploadChannelAttachment").source;
  const loadBlobSrc = extractFunctionFromShellModules(shellModules, "loadAttachmentBlob").source;
  const { uploadChannelAttachment, loadAttachmentBlob } = evaluateExtractedSource(
    `${uploadSrc}\n${loadBlobSrc}`,
    {
      attachmentMimeTypeForFile: (f) => f.type,
      channelAttachmentKindForFile: () => "markdown",
      prepareMessageAttachmentUpload: async () => ({ attachmentId: "qa", name: "qa.md" }),
      attachmentFetchHref: (a) => a.url,
      xmatrixRawResponse: async () => { throw new TypeError("CSP"); },
    },
  );
  const mdFile = new File(["# QA"], "qa.md", { type: "text/markdown" });
  const up = await uploadChannelAttachment("s", "t", mdFile);
  assert.equal(await (await loadAttachmentBlob(up)).text(), "# QA");

  // Image & video compression, clipboard images, sent uploads
  assert.deepEqual(fitImageDimensions({ width: 4000, height: 3000 }, 1600), { width: 1600, height: 1200 });
  assert.ok(nextImageCompressionDimensions({ dimensions: { width: 1600, height: 1200 }, encodedBytes: 2_000_000,
    targetBytes: 1_000_000 }).width <= 1_087);
  assert.equal(shouldCompressVideoAttachment({ fileSize: 8 * 1024 * 1024, hasVideoEncoder: true, aborted: false,
    isMobileClient: false, deviceMemoryGb: 8 }),
    true);
  assert.equal(shouldCompressVideoAttachment({ fileSize: MIN_CLIENT_VIDEO_COMPRESSION_BYTES, hasVideoEncoder: true,
    aborted: false, isMobileClient: false, deviceMemoryGb: 8 }),
    false);
  assert.equal(shouldCompressVideoAttachment({ fileSize: MAX_CLIENT_VIDEO_COMPRESSION_BYTES + 1, hasVideoEncoder: true,
    aborted: false, isMobileClient: false, deviceMemoryGb: 8 }),
    false);

  const prevNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => { if (prevNav) Object.defineProperty(globalThis, "navigator", prevNav);
    else delete globalThis.navigator;
    });
  Object.defineProperty(globalThis, "navigator",
    { configurable: true, value: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X)" } });
  assert.equal(isMobileVideoCompressionClient(), true);
  const vidFile = new File([new Uint8Array(1024)], "clip.mov", { type: "video/quicktime" });
  assert.equal(await prepareVideoAttachmentFile(vidFile, {}), vidFile);

  const ONE_PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const dec = decodeClipboardImageDataUrl({ name: "p.png", mimeType: "image/png", size: 68,
    dataUrl: `data:image/png;base64,${ONE_PX}` });
  assert.ok(dec.file instanceof File);
  assert.equal(decodeClipboardImageDataUrl({ name: "v.svg", mimeType: "image/svg+xml", size: 12,
    dataUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }).file,
    null);
  assert.equal(shouldQueryNativeClipboardImages({ types: ["text/plain"], getData: () => "Hello" }), false);
  assert.equal(shouldQueryNativeClipboardImages(null), true);
  assert.equal((await readNativeClipboardImageFiles({ getClipboardImages: async () => [{ name: "p.png",
    mimeType: "image/png", size: 68, dataUrl: `data:image/png;base64,${ONE_PX}` }] })).files.length,
    1);

  const mkPrev = (id) => ({ id, kind: "image", name: `${id}.png`, mimeType: "image/png", size: 10 });
  const mkUp = (id, { replacesId, outcome }) => {
    const res = outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
    res.catch(() => {});
    return { id, preview: mkPrev(id), replacesId, state: () => ({ status: "uploaded", progress: 100 }),
      subscribe: () => () => {}, result: () => res, retry() {}, cancel() {}, release() {},
        handover: { update() {}, resolve() {}, reject() {} } };
  };
  const settled = await settleSentUploads([mkPrev("x"), mkPrev("y")],
    [mkUp("a", { outcome: mkPrev("u-a") }), mkUp("b", { replacesId: "x", outcome: mkPrev("o-x") })]);
  assert.deepEqual(settled.map((a) => a.id), ["o-x", "y", "u-a"]);
  assert.deepEqual((await settleSentUploads([mkPrev("x")],
    [mkUp("b", { replacesId: "x", outcome: new Error("net") })])).map((a) => a.id),
    ["x"]);
  await assert.rejects(settleSentUploads([], [mkUp("a", { outcome: new Error("net") })]),
    (e) => e instanceof SentUploadFailed && e.fileName === "a.png");
});
