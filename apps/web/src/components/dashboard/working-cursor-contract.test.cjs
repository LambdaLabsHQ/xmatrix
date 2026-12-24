"use strict";

const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { installTypeScriptRequire, loadTypeScriptModule } = require("./typescript-require.cjs");

installTypeScriptRequire();

const {
  assignWorkingCursorColors,
  buildOffscreenActivityItems,
  collaborativeInkRange,
  collaborativeSelectionsForBlock,
  createWorkingCursorStore,
  formatWorkingCursorAction,
  formatWorkingCursorElapsed,
  isOffscreenNotablePresence,
  isOpaqueWorkingActorId,
  isWorkingCursorWaitingOnViewer,
  layoutOffscreenCursorOffsets,
  mapRawRangeToRendered,
  partitionWorkingCursorsByViewport,
  resolveRecentOffscreenUpdateActor,
  resolveWorkingActorDisplayName,
  resolveWorkingCursorColor,
} = require("./working-cursor-state.ts");
const {
  CURSOR_GLIDE_CROSS_BLOCK_MS,
  CURSOR_GLIDE_SAME_LINE_MS,
  computeCursorGlide,
  createCursorMotionTracker,
} = require("../pages/cursor-motion.ts");
const { cursorElementLookup } = require("./working-cursor-elements.ts");
const {
  MOBILE_CURSOR_AVATAR_GAP_PX,
  MOBILE_CURSOR_AVATAR_SIZE_PX,
  computeMobilePaperAnchorLayout,
  layoutMobileCursorRail,
} = loadTypeScriptModule(path.join(__dirname, "mobile-cursor-rail-layout.ts"));
const {
  MAX_TRAIL_SLICES_PER_MESSAGE,
  projectMemoryCursorTrail,
} = require("./memory-cursor-trail-model.ts");

// ============================================================================
// 1. Working Cursor State, Formatting, Color Assignment & Viewport Layout
// ============================================================================

test("working-cursor-state formats actions, guards UUID labels, assigns collision-free colors, and maps ink ranges", () => {
  const rec = (verb, extra = {}) => ({
    actor: { kind: "agent", id: "a1", name: "claude:1" },
    verb,
    since: 1_000,
    ...extra,
  });

  // Action copy across all known + forward-compatible unknown verbs.
  assert.equal(formatWorkingCursorAction(rec("editing", { object: "intro" })), "正在改 · intro");
  assert.equal(formatWorkingCursorAction(rec("writing")), "正在写");
  assert.equal(formatWorkingCursorAction(rec("tool", { object: "Bash" })), "Bash");
  assert.equal(formatWorkingCursorAction(rec("thinking")), "思考中");
  assert.equal(formatWorkingCursorAction(rec("reading", { object: "spec" })), "在看 · spec");
  assert.equal(formatWorkingCursorAction(rec("idle")), "空闲");
  assert.equal(formatWorkingCursorAction(rec("reviewing_future", { object: "PR" })), "在干活 · PR");

  // Waiting-on-viewer discrimination.
  const waitMe = rec("waiting", { waitingOn: { kind: "user", id: "u-me" }, object: "approval" });
  const waitOther = rec("waiting", { waitingOn: { kind: "user", id: "u-other" } });
  const waitCi = rec("waiting", { waitingOn: { kind: "ci" }, object: "build" });
  const waitAgent = rec("waiting", { waitingOn: { kind: "agent" } });
  assert.equal(isWorkingCursorWaitingOnViewer(waitMe, "u-me"), true);
  assert.equal(isWorkingCursorWaitingOnViewer(waitOther, "u-me"), false);
  assert.equal(formatWorkingCursorAction(waitMe, "u-me"), "在等你 · approval");
  assert.equal(formatWorkingCursorAction(waitOther, "u-me"), "在等他人");
  assert.equal(formatWorkingCursorAction(waitCi), "在等 build");
  assert.equal(formatWorkingCursorAction(waitAgent), "在等同伴");

  // English locale action copy for English readers and public previews.
  assert.equal(formatWorkingCursorAction(rec("editing", { object: "intro" }), null, "en"), "Editing · intro");
  assert.equal(formatWorkingCursorAction(rec("writing"), null, "en"), "Writing");
  assert.equal(formatWorkingCursorAction(rec("thinking"), null, "en"), "Thinking");
  assert.equal(formatWorkingCursorAction(rec("reading", { object: "spec" }), null, "en"), "Viewing · spec");
  assert.equal(formatWorkingCursorAction(waitMe, "u-me", "en"), "Waiting on you · approval");
  assert.equal(formatWorkingCursorAction(waitOther, "u-me", "en"), "Waiting on others");
  assert.equal(formatWorkingCursorAction(waitCi, null, "en"), "Waiting on build");
  assert.equal(formatWorkingCursorAction(waitAgent, null, "en"), "Waiting on peer");
  assert.equal(formatWorkingCursorAction(rec("idle"), null, "en"), "Idle");

  // Opaque UUID filtering prevents internal IDs from leaking to cursor flags.
  const uuid = "d2efd7ec-f81b-21e8-0d96-169886005dad:8";
  assert.equal(isOpaqueWorkingActorId(uuid), true);
  assert.equal(isOpaqueWorkingActorId("claude:1"), false);
  assert.equal(
    resolveWorkingActorDisplayName({ actor: { kind: "agent", id: uuid, name: uuid }, verb: "thinking", since: 1 }),
    "Agent",
  );
  assert.equal(
    resolveWorkingActorDisplayName(
      { actor: { kind: "user", id: uuid }, verb: "reading", since: 1 },
      () => "Daniel",
    ),
    "Daniel",
  );

  // Collision-free vendor colors stay stable across active/resting agents.
  const colors = assignWorkingCursorColors([
    { actor: { kind: "agent", id: "a1", name: "claude:1" }, verb: "writing", since: 10 },
    { actor: { kind: "agent", id: "a2", name: "claude:2" }, verb: "idle", since: 20 },
    { actor: { kind: "agent", id: "a3", name: "codex:1" }, verb: "thinking", since: 30 },
  ]);
  assert.notEqual(colors.get("agent:a1"), colors.get("agent:a2"));
  assert.equal(resolveWorkingCursorColor({ kind: "agent", id: "a3", name: "codex:1" }, colors), colors.get("agent:a3"));

  // Elapsed formatting, ink range diffing, and Markdown raw->rendered range mapping.
  assert.equal(formatWorkingCursorElapsed(1_000, 13_500), "12s");
  assert.equal(formatWorkingCursorElapsed(0, 195_000), "3m 15s");
  assert.equal(formatWorkingCursorElapsed(0, 3_900_000), "1h 5m");
  assert.deepEqual(collaborativeInkRange("Hello world", "Hello bold world"), { start: 6, end: 11 });
  const rawMd = "## Title\n\nSee [docs](https://example.com) and `code`.";
  const renderedMd = "Title\nSee docs and code.";
  const mapped = mapRawRangeToRendered(rawMd, renderedMd, rawMd.indexOf("docs"), rawMd.indexOf("and") + 3);
  assert.equal(renderedMd.slice(mapped.start, mapped.end), "docs and");

  // Remote text selections ignore empty ranges and inactive verbs.
  const selRanges = collaborativeSelectionsForBlock(
    [
      { actor: { kind: "user", id: "u2", name: "Alice" }, verb: "editing", since: 1, selectionStart: 2, selectionEnd: 6 },
      { actor: { kind: "user", id: "u3", name: "Bob" }, verb: "idle", since: 2, selectionStart: 0, selectionEnd: 4 },
    ],
    { actorColors: colors },
  );
  assert.equal(selRanges.length, 1);
  assert.equal(selRanges[0].start, 2);
  assert.equal(selRanges[0].end, 6);
});

test("working-cursor-state partitions viewports, lays out offscreen pills, and manages working cursor store", () => {
  // Viewport partitioning & offscreen pill packing.
  const records = [
    { actor: { kind: "agent", id: "a1", name: "claude:1" }, verb: "writing", blockId: "b-top", since: 100 },
    { actor: { kind: "agent", id: "a2", name: "codex:1" }, verb: "waiting", waitingOn: { kind: "user", id: "u-me" }, blockId: "b-mid", since: 200 },
    { actor: { kind: "user", id: "u2", name: "Alice" }, verb: "editing", blockId: "b-bot", since: 300 },
  ];
  const bounds = new Map([
    ["b-top", { top: 0, bottom: 80 }],
    ["b-mid", { top: 90, bottom: 250 }],
    ["b-bot", { top: 650, bottom: 720 }],
  ]);
  const part = partitionWorkingCursorsByViewport(records, bounds, 100, 600);
  assert.deepEqual(part.aboveBlockIds, ["b-top"]);
  assert.deepEqual(part.belowBlockIds, ["b-bot"]);
  assert.deepEqual(part.topClippedBlockIds, ["b-mid"]);
  assert.equal(isOffscreenNotablePresence(records[0]), true);

  // Recent offscreen update actor prefers editedBy on edits and suppresses viewer self-edits.
  const editedByAgent = resolveRecentOffscreenUpdateActor(
    {
      own: true,
      senderKind: "user",
      senderId: "user:u-me",
      author: "Me",
      face: { kind: "user", id: "u-me", name: "Me" },
      editedBy: { kind: "agent", instanceId: "a1", label: "claude:1" },
    },
    "edited",
    "user:u-me",
  );
  assert.equal(editedByAgent?.actorKey, "agent:a1");
  assert.equal(
    resolveRecentOffscreenUpdateActor(
      { own: true, senderKind: "user", senderId: "user:u-me", author: "Me", face: { kind: "user", id: "u-me", name: "Me" } },
      "sent",
      "user:u-me",
    ),
    null,
  );

  const items = buildOffscreenActivityItems({
    records: [records[0]],
    recentUpdates: [{
      actorKey: "user:u2",
      actorKind: "user",
      actorId: "u2",
      name: "Alice",
      blockId: "b-top",
      direction: "above",
      kind: "edited",
      updatedAt: 500,
      anchorX: 120,
    }],
    direction: "above",
    viewerUserId: "u-me",
    resolveActor: (a) => ({ name: a.name ?? a.id, face: { kind: a.kind, id: a.id, name: a.name ?? a.id } }),
  });
  assert.equal(items.length, 2);

  const enItems = buildOffscreenActivityItems({
    records: [
      { actor: { kind: "agent", id: "a-en", name: "codex:1" }, verb: "thinking", blockId: "b-top", since: 100 },
    ],
    direction: "below",
    viewerUserId: "u-me",
    resolveActor: (a) => ({ name: a.name ?? a.id, face: { kind: a.kind, id: a.id, name: a.name ?? a.id } }),
    locale: "en",
  });
  assert.equal(enItems.length, 1);
  assert.equal(enItems[0].action, "Thinking");

  // Offscreen horizontal layout resolves overlaps inside trackWidth and falls back when overflowing.
  const packed = layoutOffscreenCursorOffsets(
    [{ key: "a", anchorX: 100, width: 80 }, { key: "b", anchorX: 110, width: 80 }],
    300,
    { gapPx: 8 },
  );
  assert.equal(packed.positioned, true);
  assert.ok(packed.offsets.get("b") >= packed.offsets.get("a") + 88);
  assert.equal(layoutOffscreenCursorOffsets([{ key: "a", anchorX: 0, width: 200 }], 100).positioned, false);

  // WorkingCursorStore enforces channel focus, roster filtering, eviction, and TTL.
  let now = 1_000;
  const store = createWorkingCursorStore({ now: () => now });
  let ticks = 0;
  const unsub = store.subscribe(() => { ticks += 1; });
  store.focus("ch-1");
  store.instances("ch-1", new Set(["a1"]), new Map([["a1", "claude:1"]]), true);
  store.receive({
    type: "working_presence",
    channelId: "ch-1",
    record: { actor: { kind: "agent", id: "a1" }, verb: "writing", blockId: "m1", since: 1_000 },
  });
  assert.equal(store.recordFor({ kind: "agent", id: "a1" })?.actor.name, "claude:1");
  assert.equal(store.liveIds().has("a1"), true);

  // Explicit unanchored idle evicts agent and notifies subscribers.
  const beforeTicks = ticks;
  store.receive({
    type: "working_presence",
    channelId: "ch-1",
    record: { actor: { kind: "agent", id: "a1" }, verb: "idle", since: 1_500 },
  });
  assert.equal(store.evictedAgentIds().has("a1"), true);
  assert.ok(ticks > beforeTicks);
  store.clear();
  assert.equal(store.records().length, 0);
  unsub();
});

// ============================================================================
// 2. Cursor FLIP Motion Planner & Tracker (cursor-motion.ts)
// ============================================================================

test("cursor-motion computes same-line, cross-block, clamped far glides, and tracker read-write batching", async () => {
  assert.equal(computeCursorGlide({ dx: 20, dy: 0, ageMs: 50, reducedMotion: true }), null);
  assert.equal(computeCursorGlide({ dx: 1, dy: 0, ageMs: 50, reducedMotion: false }), null);
  assert.equal(computeCursorGlide({ dx: 20, dy: 0, ageMs: 3_000, reducedMotion: false }), null);
  assert.equal(computeCursorGlide({ dx: 40, dy: 2, ageMs: 50, reducedMotion: false })?.durationMs, CURSOR_GLIDE_SAME_LINE_MS);
  assert.equal(computeCursorGlide({ dx: 20, dy: 60, ageMs: 50, reducedMotion: false })?.durationMs, CURSOR_GLIDE_CROSS_BLOCK_MS);
  const far = computeCursorGlide({ dx: 0, dy: 1_000, ageMs: 50, reducedMotion: false });
  assert.equal(far?.fromOpacity, 0.35);
  assert.ok(far && Math.abs(far.dy) <= 141);

  // Tracker batches reads before WAAPI animate writes and supports cancellation.
  const tracker = createCursorMotionTracker();
  const animated = [];
  const el = {
    isConnected: true,
    getBoundingClientRect: () => ({ left: 200, top: 300, width: 2, height: 18 }),
    animate: (frames, opts) => {
      animated.push({ frames, opts });
      return { playState: "running", cancel() {}, addEventListener() {} };
    },
  };
  const scrollEl = {
    scrollLeft: 0,
    scrollTop: 50,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  };
  tracker.setScrollContainer(scrollEl);
  assert.equal(tracker.getScrollContainer(), scrollEl);
  const tok = tracker.nextToken();
  tracker.scheduleFlip({
    token: tok,
    actorKey: "agent:a1",
    el,
    scrollEl,
    origin: { docX: 100, docY: 100, scrollEl, at: 900 },
    now: 1_000,
    onMeasured: () => {},
    onStart: () => {},
  });
  await Promise.resolve();
  assert.equal(animated.length, 1);
  assert.equal(tracker.read("agent:a1")?.docX, 200);
  tracker.clear();
  assert.equal(tracker.read("agent:a1"), undefined);
});

// ============================================================================
// 3. Working Cursor Element Lookup & Mobile Cursor Rail Layout
// ============================================================================

test("cursorElementLookup uses direct selectors for small groups and single-scan index for large groups", () => {
  let selectorCalls = 0;
  let scanCalls = 0;
  const caretEl = { dataset: { cursorActorKey: "agent:a1" } };
  const rowEl = {
    dataset: { timelineRowId: "b1" },
    contains: (node) => node === caretEl,
    querySelector: () => caretEl,
    querySelectorAll: () => [caretEl],
  };
  const root = {
    ownerDocument: { getElementById: (id) => (id === "message:direct-1" ? rowEl : null) },
    contains: () => true,
    querySelector: () => {
      selectorCalls += 1;
      return rowEl;
    },
    querySelectorAll: () => {
      scanCalls += 1;
      return [rowEl, caretEl];
    },
  };

  const directLookup = cursorElementLookup(root, 4);
  assert.equal(directLookup.block("direct-1"), rowEl);
  assert.equal(directLookup.caret(rowEl, "agent:a1"), caretEl);

  const indexedLookup = cursorElementLookup(root, 64);
  assert.equal(indexedLookup.block("b1"), rowEl);
  assert.equal(indexedLookup.block("missing"), null);
  assert.equal(indexedLookup.caret(rowEl, "agent:a1"), caretEl);
  assert.equal(scanCalls, 1, "large target set indexes DOM once");
  assert.equal(selectorCalls, 0);
});

test("mobile-cursor-rail-layout resolves collisions, pins offscreen edges, and anchors popover seamlessly", () => {
  const step = MOBILE_CURSOR_AVATAR_SIZE_PX + MOBILE_CURSOR_AVATAR_GAP_PX;
  const placed = layoutMobileCursorRail(
    [
      { actorKey: "agent:top-1", direction: "above", targetY: -200, priority: 5 },
      { actorKey: "agent:in-1", direction: "in", targetY: 120, priority: 4 },
      { actorKey: "agent:in-2", direction: "in", targetY: 120, priority: 3 },
      { actorKey: "agent:bot-1", direction: "below", targetY: 900, priority: 5 },
    ],
    700,
  );
  const byKey = new Map(placed.map((p) => [p.actorKey, p]));
  assert.ok(byKey.get("agent:in-2").y - byKey.get("agent:in-1").y >= step);
  assert.ok(byKey.get("agent:top-1").y < byKey.get("agent:in-1").y);
  assert.ok(byKey.get("agent:bot-1").y > byKey.get("agent:in-2").y);

  const below = computeMobilePaperAnchorLayout({
    anchorCenterX: 370,
    anchorCenterY: 140,
    viewportWidth: 390,
    viewportHeight: 844,
    popoverHeight: 220,
  });
  assert.equal(below.placement, "below");
  assert.equal(below.earLeft + below.earWidth, below.left + below.width);

  const above = computeMobilePaperAnchorLayout({
    anchorCenterX: 370,
    anchorCenterY: 740,
    viewportWidth: 390,
    viewportHeight: 844,
    popoverHeight: 220,
  });
  assert.equal(above.placement, "above");
  assert.ok(above.top >= 12);
});

// ============================================================================
// 4. Memory Cursor Trail Model (memory-cursor-trail-model.ts)
// ============================================================================

test("projectMemoryCursorTrail projects only editing trails and live edits, deduplicating embeds and edit cards", () => {
  const messages = [
    { id: "m1", sentAt: "2026-12-05T10:00:00.000Z", senderKind: "agent", senderInstanceId: "a1" },
    { id: "m2", sentAt: "2026-12-05T10:05:00.000Z", senderKind: "agent", senderInstanceId: "a1" },
  ];
  const makeTrail = (pageId, blockId, verb, createdAt, extra = {}) => ({
    pageId,
    pageTitle: `Page ${pageId}`,
    blockId,
    verb,
    scope: blockId ? "section" : "full",
    actorKind: "agent",
    actorId: "a1",
    createdAt,
    ...extra,
  });
  const liveDesc = { actorKind: "agent", actorId: "a1", color: "#d46a3c", label: "claude:1", verbText: "正在改", showCaret: true };

  const makeLive = (instanceId, pageId, blockId, verb, object) => ({
    instanceId,
    pageId,
    blockId,
    descriptor: liveDesc,
    record: {
      actor: { kind: "agent", id: instanceId },
      verb,
      since: 1_700_000_000_000,
      ...(object ? { object } : {}),
    },
  });

  const proj = projectMemoryCursorTrail({
    messages,
    trailEntries: [
      makeTrail("p1", "sec-1", "reading", "2026-12-05T10:01:00.000Z"),
      makeTrail("p1", "sec-1", "editing", "2026-12-05T10:02:00.000Z", { focusText: "Line A" }),
      makeTrail("p1", "sec-2", "editing", "2026-12-05T10:03:00.000Z", { focusText: "Line B" }),
      makeTrail("p-emb", "sec-e", "editing", "2026-12-05T10:03:30.000Z", { focusText: "Embedded" }),
      makeTrail("p-card", "sec-c", "editing", "2026-12-05T10:04:00.000Z"),
    ],
    liveMemoryCursors: [
      makeLive("a1", "p1", "sec-1", "editing"),
      makeLive("a2", "p-live", "sec-new", "writing", "Summary"),
      makeLive("a3", "p-emb", "sec-e", "editing"),
      makeLive("a4", "p-read", "sec-r", "reading"),
    ],
    embeddedSectionKeys: new Set(["p-emb#sec-e"]),
    editedSectionKeys: new Set(["p-card#sec-c"]),
    pageTitleLookup: new Map([["p-live", "Live Plan"]]),
  });

  // Only editing entries become settled slices (attached to the agent's next message m2; reading/embedded/edit-card deduped).
  const m2Slices = proj.slicesByMessageId.get("m2") ?? [];
  assert.equal(m2Slices.length, 2);
  assert.equal(m2Slices[0].activeCursors.length, 1, "live cursor attaches onto placed edited slice");
  assert.equal(proj.updatedTargetKeys.has("p-emb#sec-e"), true);
  assert.equal(proj.focusTextsByTargetKey.get("p-emb#sec-e")?.[0], "Embedded");
  assert.equal(proj.activeCursorsByTargetKey.get("p-emb#sec-e")?.length, 1);
  // Only active writing/editing cursor without existing slice opens an activeLiveItem (reading never opens one).
  assert.equal(proj.activeLiveItems.length, 1);
  assert.equal(proj.activeLiveItems[0].pageTitle, "Live Plan");
  assert.equal(MAX_TRAIL_SLICES_PER_MESSAGE, 6);
});

test("buildOffscreenActivityItems localizes recent-update fallback action for en and zh", () => {
  const recentUpdates = [
    { actorKey: "agent:a1", actorKind: "agent", actorId: "a1", name: "claude:1", kind: "edited", direction: "above", blockId: "m1", anchorX: 120, updatedAt: 1000 },
    { actorKey: "agent:a2", actorKind: "agent", actorId: "a2", name: "codex:1", kind: "posted", direction: "above", blockId: "m2", anchorX: 140, updatedAt: 900 },
  ];
  const enItems = buildOffscreenActivityItems({
    records: [],
    direction: "above",
    resolveActor: (a) => ({ name: a.id, face: { kind: "agent", id: a.id, name: a.id } }),
    actorColors: new Map(),
    recentUpdates,
    locale: "en",
  });
  assert.deepEqual(enItems.map((i) => i.action), ["Just edited", "Just posted"]);
  assert.ok(enItems.every((i) => !/[\u4e00-\u9fff]/u.test(i.action)));

  const zhItems = buildOffscreenActivityItems({
    records: [],
    direction: "above",
    resolveActor: (a) => ({ name: a.id, face: { kind: "agent", id: a.id, name: a.id } }),
    actorColors: new Map(),
    recentUpdates,
    locale: "zh",
  });
  assert.deepEqual(zhItems.map((i) => i.action), ["刚改了内容", "刚发了消息"]);
});
