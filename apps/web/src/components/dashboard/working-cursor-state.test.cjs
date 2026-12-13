const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  AUTO_FOLLOW_WORKING_CURSOR,
  activeWorkingCursorsByBlock,
  assignWorkingCursorColors,
  buildOffscreenActivityItems,
  collaborativeInkRange,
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
} = require("./working-cursor-state.ts");
const {
  CURSOR_GLIDE_CROSS_BLOCK_MS,
  CURSOR_GLIDE_FAR_CLAMP_PX,
  CURSOR_GLIDE_SAME_LINE_MS,
  computeCursorGlide,
  createCursorMotionTracker,
} = require("../pages/cursor-motion.ts");

test("AUTO_FOLLOW_WORKING_CURSOR defaults to false so viewport never jumps unrequested", () => {
  assert.equal(AUTO_FOLLOW_WORKING_CURSOR, false);
});

test("unknown future verbs are retained as active working and formatted gracefully", () => {
  const store = createWorkingCursorStore({ now: () => 1_000 });
  store.focus("ch-1");
  const futureRecord = {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "msg-1",
    verb: "speaking",
    object: "语音答复",
    since: 1_000,
  };
  store.receive({ type: "working_presence", channelId: "ch-1", record: futureRecord });
  assert.equal(store.records().length, 1);
  assert.equal(formatWorkingCursorAction(futureRecord), "在干活 · 语音答复");
});

test("waitingOn highlights only the specifically waited-on viewer", () => {
  const waitDaniel = {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "msg-2",
    verb: "waiting",
    object: "批准发布",
    waitingOn: { kind: "user", id: "user-daniel" },
    since: 2_000,
  };
  assert.equal(isWorkingCursorWaitingOnViewer(waitDaniel, "user-daniel"), true);
  assert.equal(isWorkingCursorWaitingOnViewer(waitDaniel, "user-alice"), false);
  assert.equal(formatWorkingCursorAction(waitDaniel, "user-daniel"), "在等你 · 批准发布");
  assert.equal(formatWorkingCursorAction(waitDaniel, "user-alice"), "在等他人 · 批准发布");

  const waitCi = {
    actor: { kind: "agent", id: "inst-2" },
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci" },
    since: 3_000,
  };
  assert.equal(isWorkingCursorWaitingOnViewer(waitCi, "user-daniel"), false);
  assert.equal(formatWorkingCursorAction(waitCi, "user-daniel"), "在等 CI");
});

function presenceFrame(channelId, record) {
  return { type: "working_presence", channelId, record };
}

test("TTL pruning expires stale human records but never expires agent records", () => {
  let clock = 2_000;
  const store = createWorkingCursorStore({ now: () => clock });
  store.focus("ch-1");
  const agentWaiting = {
    actor: { kind: "agent", id: "inst-1" },
    blockId: "msg-1",
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci" },
    since: 1_000,
  };
  store.receive(presenceFrame("ch-1", agentWaiting));
  store.receive(presenceFrame("ch-1", { actor: { kind: "user", id: "user-1" }, blockId: "msg-2", verb: "reading", since: 2_000 }));
  // 20 minutes later: next frame prunes stale user while agent stays intact.
  clock = 1_201_000;
  store.receive(presenceFrame("ch-1", agentWaiting));
  assert.equal(store.records().length, 1);
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.verb, "waiting");
});

test("partitionWorkingCursorsByViewport counts distinct off-viewport blocks above and below", () => {
  const records = [
    { actor: { kind: "agent", id: "a1" }, blockId: "b-top-1", verb: "editing", since: 1 },
    { actor: { kind: "agent", id: "a2" }, blockId: "b-top-1", verb: "tool", object: "Bash", since: 2 },
    { actor: { kind: "agent", id: "a3" }, blockId: "b-mid", verb: "writing", since: 3 },
    { actor: { kind: "agent", id: "a4" }, blockId: "b-bot", verb: "thinking", since: 4 },
    { actor: { kind: "agent", id: "a5" }, blockId: "b-tall", verb: "writing", since: 5 },
  ];
  const bounds = new Map([
    ["b-top-1", { top: 0, bottom: 80 }],
    ["b-mid", { top: 250, bottom: 350 }],
    ["b-bot", { top: 900, bottom: 960 }],
    ["b-tall", { top: 80, bottom: 480 }],
  ]);
  const part = partitionWorkingCursorsByViewport(records, bounds, 200, 600);
  assert.deepEqual(part.aboveBlockIds, ["b-top-1"]);
  assert.equal(part.above.length, 2);
  assert.equal(part.inView.length, 2);
  assert.deepEqual(part.belowBlockIds, ["b-bot"]);
  assert.deepEqual(part.topClippedBlockIds, ["b-tall"]);

  const byBlock = activeWorkingCursorsByBlock(records);
  assert.equal(byBlock.get("b-top-1")?.length, 2);
});

test("partitionWorkingCursorsByViewport prefers exact rendered cursor bounds so tall blocks stay offscreen until the cursor enters view", () => {
  const records = [
    { actor: { kind: "agent", id: "a-tail" }, blockId: "b-tall-bottom", verb: "thinking", since: 1 },
  ];
  // Block top is already inside viewport [0, 600], but the cursor at the bottom of the block is still below 600.
  const blockBounds = new Map([["b-tall-bottom", { top: 480, bottom: 760 }]]);
  const actorBoundsBelow = new Map([["agent:a-tail", { top: 720, bottom: 744 }]]);
  const whileCursorBelow = partitionWorkingCursorsByViewport(records, blockBounds, 0, 600, actorBoundsBelow);
  assert.deepEqual(whileCursorBelow.belowBlockIds, ["b-tall-bottom"]);
  assert.equal(whileCursorBelow.inView.length, 0);

  // Once scrolled further down so the cursor itself enters [0, 600], the offscreen pill hands off to the in-document cursor.
  const actorBoundsInView = new Map([["agent:a-tail", { top: 560, bottom: 584 }]]);
  const whenCursorVisible = partitionWorkingCursorsByViewport(records, blockBounds, 0, 600, actorBoundsInView);
  assert.deepEqual(whenCursorVisible.belowBlockIds, []);
  assert.equal(whenCursorVisible.inView.length, 1);
});

test("single-stream working cursor store applies authoritative working_presence deltas, enforces 1-per-actor, and clears on focus/idle/clear", () => {
  const store = createWorkingCursorStore({ now: () => 10_000 });
  store.focus("channel-1");
  const agent = { kind: "agent", id: "inst-1", name: "claude:7" };

  store.receive(presenceFrame("channel-1", { actor: agent, blockId: "old-msg-1", verb: "tool", object: "Read · foo.ts", since: 4_000 }));
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.since, 4_000);

  // Subsequent authoritative update replaces the actor's single record in place (never duplicates).
  store.receive(presenceFrame("channel-1", { actor: agent, blockId: "new-msg-2", verb: "tool", object: "Bash · pnpm test", since: 4_000 }));
  assert.equal(store.records().length, 1);
  const updated = store.recordFor({ kind: "agent", id: "inst-1" });
  assert.equal(updated?.blockId, "new-msg-2");
  assert.equal(updated?.object, "Bash · pnpm test");
  assert.equal(formatWorkingCursorElapsed(updated.since, 79_000), "1m 15s");

  // Another channel's frame is ignored.
  store.receive(presenceFrame("channel-other", { actor: { kind: "agent", id: "inst-2", name: "codex:1" }, blockId: "m-x", verb: "writing", since: 5_000 }));
  assert.equal(store.records().length, 1);

  // Unanchored idle clears immediately.
  store.receive(presenceFrame("channel-1", { actor: agent, verb: "idle", since: 15_000 }));
  assert.equal(store.records().length, 0);
});

test("activeWorkingCursorsByBlock includes Agent and remote Human cursors while excluding local viewer", () => {
  const agentRec = { actor: { kind: "agent", id: "inst-1", name: "antigravity:6" }, blockId: "b-1", verb: "editing", since: 1_000 };
  const remoteHuman = { actor: { kind: "user", id: "user-bob", name: "Bob" }, blockId: "b-2", verb: "editing", since: 2_000 };
  const selfHuman = { actor: { kind: "user", id: "user-me", name: "Me" }, blockId: "b-3", verb: "reading", since: 3_000 };

  const grouped = activeWorkingCursorsByBlock([agentRec, remoteHuman, selfHuman], { excludeUserId: "user-me" });
  assert.deepEqual(grouped.get("b-1"), [agentRec]);
  assert.deepEqual(grouped.get("b-2"), [remoteHuman]);
  assert.equal(grouped.has("b-3"), false);
});

test("assignWorkingCursorColors gives every simultaneous active actor a distinct color and keeps earlier actors stable", () => {
  const records = Array.from({ length: 8 }, (_, idx) => ({
    actor: { kind: idx % 2 === 0 ? "agent" : "user", id: `actor-${idx}`, name: `Actor ${idx}` },
    blockId: `b-${idx}`,
    verb: "editing",
    since: 1_000 + idx * 1_000,
  }));
  const colors = assignWorkingCursorColors(records);
  assert.equal(colors.size, 8);
  assert.equal(new Set(colors.values()).size, 8);

  const firstTwo = assignWorkingCursorColors(records.slice(0, 2));
  assert.equal(colors.get("agent:actor-0"), firstTwo.get("agent:actor-0"));
  assert.equal(colors.get("user:actor-1"), firstTwo.get("user:actor-1"));
});

test("collaborativeInkRange isolates appended suffixes and mid-block edits while highlighting full rewrites", () => {
  const appended = collaborativeInkRange("Mobile · Codex — merged, TestFlight ", "Mobile · Codex — merged, TestFlight 2.4 ✓");
  assert.deepEqual(appended, {
    start: "Mobile · Codex — merged, TestFlight ".length,
    end: "Mobile · Codex — merged, TestFlight 2.4 ✓".length,
  });
  assert.deepEqual(collaborativeInkRange("None yet.", "iOS Safari drops the socket on resume."), {
    start: 0,
    end: "iOS Safari drops the socket on resume.".length,
  });
  assert.deepEqual(collaborativeInkRange(undefined, "Fresh line"), { start: 0, end: "Fresh line".length });

  const before = "Paragraph one stays put.\n\nStatus: pending review.\n\nParagraph three stays put.";
  const after = "Paragraph one stays put.\n\nStatus: shipped to beta.\n\nParagraph three stays put.";
  const range = collaborativeInkRange(before, after);
  assert.equal(after.slice(range.start, range.end), "shipped to beta");
});

test("mapRawRangeToRendered aligns raw Markdown edit offsets to rendered HAST text across formatting", () => {
  const before = "### **Summary**\n\nStatus: **pending review**.\n\nFooter [link](https://example.com).";
  const after = "### **Summary**\n\nStatus: **shipped to beta**.\n\nFooter [link](https://example.com).";
  const rawRange = collaborativeInkRange(before, after);
  const rendered = "Summary\nStatus: shipped to beta.\nFooter link.";
  const mapped = mapRawRangeToRendered(after, rendered, rawRange.start, rawRange.end);
  assert.equal(rendered.slice(mapped.start, mapped.end), "shipped to beta");

  // Ordered-list markers must not consume leading digits of item text, while
  // numbered headings and fenced code lines preserve their literal "1. ".
  const listRaw = "### 1. Heading\n\n```\n1. literal code\n```\n\n- outer\n  - inner\n    1. 100ms test";
  const listRendered = "1. Heading\n1. literal code\nouter\ninner\n100ms test";
  for (const needle of ["1. Heading", "1. literal code", "100ms"]) {
    const idx = listRaw.lastIndexOf(needle);
    const hit = mapRawRangeToRendered(listRaw, listRendered, idx, idx + needle.length);
    assert.equal(listRendered.slice(hit.start, hit.end), needle);
  }
});

test("isOffscreenNotablePresence treats Human and Agent reading/editing identically and excludes idle", () => {
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "reading", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "agent", id: "a1" }, blockId: "b1", verb: "reading", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "editing", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "writing", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "agent", id: "a1" }, blockId: "b1", verb: "tool", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "idle", since: 1 }), false);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "agent", id: "a1" }, blockId: "b1", verb: "idle", since: 1 }), false);
});

test("layoutOffscreenCursorOffsets keeps each cursor at its in-document anchorX, clamps bounds, and resolves overlaps cleanly", () => {
  const single = layoutOffscreenCursorOffsets([{ key: "agent:a1", anchorX: 245, width: 160 }], 768);
  assert.equal(single.positioned, true);
  assert.equal(single.offsets.get("agent:a1"), 245);

  const clamped = layoutOffscreenCursorOffsets([{ key: "agent:a1", anchorX: 700, width: 160 }], 768);
  assert.equal(clamped.positioned, true);
  assert.equal(clamped.offsets.get("agent:a1"), 608);

  const separate = layoutOffscreenCursorOffsets([
    { key: "agent:a1", anchorX: 24, width: 150 },
    { key: "agent:a2", anchorX: 410, width: 170 },
  ], 768);
  assert.equal(separate.positioned, true);
  assert.equal(separate.offsets.get("agent:a1"), 24);
  assert.equal(separate.offsets.get("agent:a2"), 410);

  const crowded = layoutOffscreenCursorOffsets([
    { key: "agent:a1", anchorX: 520, width: 160 },
    { key: "agent:a2", anchorX: 560, width: 150 },
  ], 700, { gapPx: 6 });
  assert.equal(crowded.positioned, true);
  const x1 = crowded.offsets.get("agent:a1");
  const x2 = crowded.offsets.get("agent:a2");
  assert.ok(x1 + 160 + 6 <= x2, "overlapping pills must not collide");
  assert.ok(x2 + 150 <= 700, "rightmost pill must stay inside track width");

  const withOverflow = layoutOffscreenCursorOffsets(
    [{ key: "agent:a1", anchorX: 600, width: 160 }],
    700,
    { gapPx: 6, reserveRightPx: 46 },
  );
  assert.equal(withOverflow.positioned, true);
  assert.equal(withOverflow.offsets.get("agent:a1"), 494);

  const narrow = layoutOffscreenCursorOffsets([
    { key: "agent:a1", anchorX: 10, width: 200 },
    { key: "agent:a2", anchorX: 120, width: 200 },
  ], 340, { gapPx: 6 });
  assert.equal(narrow.positioned, false);
});

test("buildOffscreenActivityItems merges live presence and recent updates for AI and humans with viewer exclusion and priority", () => {
  const records = [
    { actor: { kind: "agent", id: "a-edit", name: "claude:7" }, blockId: "b-1", verb: "editing", object: "Section 3", since: 2_000 },
    { actor: { kind: "agent", id: "a-wait", name: "codex:2" }, blockId: "b-2", verb: "waiting", object: "批准发布", waitingOn: { kind: "user", id: "u-me" }, since: 1_000 },
    { actor: { kind: "user", id: "u-me", name: "Me" }, blockId: "b-3", verb: "editing", since: 3_000 },
    { actor: { kind: "user", id: "u-bob", name: "Bob" }, blockId: "b-4", verb: "reading", since: 4_000 },
  ];
  const recentUpdates = [
    {
      actorKey: "user:u-cara",
      actorKind: "user",
      actorId: "u-cara",
      name: "Cara",
      face: { kind: "user", id: "u-cara", name: "Cara" },
      blockId: "b-5",
      direction: "above",
      kind: "edited",
      updatedAt: 5_000,
      anchorX: 188,
    },
    {
      actorKey: "agent:a-edit",
      actorKind: "agent",
      actorId: "a-edit",
      name: "claude:7",
      face: { kind: "agent", id: "a-edit", name: "claude:7" },
      blockId: "b-1",
      direction: "above",
      kind: "edited",
      updatedAt: 6_000,
      anchorX: 40,
    },
  ];
  const items = buildOffscreenActivityItems({
    records,
    recentUpdates,
    direction: "above",
    viewerUserId: "u-me",
    anchorXByActor: new Map([["agent:a-edit", 214], ["agent:a-wait", 0]]),
    resolveActor: (actor) => ({
      name: actor.name || actor.id,
      face: actor.kind === "agent"
        ? { kind: "agent", id: actor.id, name: actor.name || actor.id, harness: "claude" }
        : { kind: "user", id: actor.id, name: actor.name || actor.id },
    }),
  });
  assert.deepEqual(items.map((item) => item.actorKey), ["agent:a-wait", "agent:a-edit", "user:u-cara", "user:u-bob"]);
  assert.equal(items[0].waitingOnViewer, true);
  assert.equal(items[0].action, "在等你 · 批准发布");
  assert.equal(items[0].anchorX, 0);
  assert.equal(items[1].action, "正在改 · Section 3");
  assert.equal(items[1].anchorX, 214);
  assert.equal(items[2].action, "刚改了内容");
  assert.equal(items[2].anchorX, 188);
  assert.equal(items[2].face.kind, "user");
  assert.equal(items[3].action, "在看");
  assert.equal(items[3].face.kind, "user");
});

test("working cursor never leaks raw channel:instance UUIDs and backfills names from instance directory", () => {
  const rawInstanceId = "d2efd7ec-f81b-21e8-0d96-169886005dad:8";
  assert.equal(isOpaqueWorkingActorId(rawInstanceId), true);
  assert.equal(isOpaqueWorkingActorId("antigravity:8"), false);

  const poisonedNameRecord = {
    actor: { kind: "agent", id: rawInstanceId, name: rawInstanceId },
    blockId: "msg-other-author",
    verb: "writing",
    since: 1_000,
  };
  assert.equal(resolveWorkingActorDisplayName(poisonedNameRecord, () => "claude:7"), "claude:7");
  assert.equal(resolveWorkingActorDisplayName(poisonedNameRecord), "Agent");
  const colors = assignWorkingCursorColors([poisonedNameRecord], { resolveActorName: () => "claude:7" });
  assert.equal(colors.get(`agent:${rawInstanceId}`), "#d46a3c");

  const store = createWorkingCursorStore({ now: () => 10_000 });
  store.focus("ch-1");
  store.instances("ch-1", new Set([rawInstanceId]));
  store.receive({
    type: "working_presence",
    channelId: "ch-1",
    record: { actor: { kind: "agent", id: rawInstanceId }, blockId: "b-1", verb: "thinking", since: 10_000 },
  });
  assert.equal(store.records()[0]?.actor.name, undefined);
  store.instances("ch-1", new Set([rawInstanceId]), new Map([[rawInstanceId, "antigravity:8"]]));
  assert.equal(store.records()[0]?.actor.name, "antigravity:8");
});

test("Agent reading and resting idle trace cursors park quietly on lastAttendedBlockId and clear on unanchored idle", () => {
  const store = createWorkingCursorStore({ now: () => 50_000 });
  store.focus("channel-1");
  const emitAgent = (verb, since, blockId) => store.receive({
    type: "working_presence",
    channelId: "channel-1",
    record: {
      actor: { kind: "agent", id: "inst-1", name: "claude:1" },
      ...(blockId ? { blockId } : {}),
      verb,
      since,
    },
  });

  emitAgent("reading", 48_000, "msg-42");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.verb, "reading");

  // Transitioning to idle WITH blockId preserves the resting trace quietly.
  emitAgent("idle", 50_000, "msg-42");
  assert.equal(store.records().length, 1);
  assert.equal(activeWorkingCursorsByBlock(store.records()).get("msg-42")?.length, 1);
  assert.equal(isOffscreenNotablePresence(store.records()[0]), false, "resting idle trace stays off edge rails");

  // Unanchored idle (disconnect or atomic migration to another channel/page) removes the resting cursor.
  emitAgent("idle", 51_000, undefined);
  assert.equal(store.records().length, 0);
});

test("computeCursorGlide chooses 95ms same-line, 260ms cross-block, 140px clamped fade for far hops, and skips reduced motion / micro-deltas / stale anchors", () => {
  assert.equal(computeCursorGlide({ dx: 40, dy: 80, ageMs: 100, reducedMotion: true }), null);
  assert.equal(computeCursorGlide({ dx: 1, dy: 1, ageMs: 100, reducedMotion: false }), null);
  assert.equal(computeCursorGlide({ dx: 40, dy: 80, ageMs: 2_500, reducedMotion: false }), null);

  const sameLine = computeCursorGlide({ dx: -36, dy: 2, ageMs: 50, reducedMotion: false });
  assert.equal(sameLine?.durationMs, CURSOR_GLIDE_SAME_LINE_MS);
  assert.equal(sameLine?.dx, -36);
  assert.equal(sameLine?.dy, 2);
  assert.equal(sameLine?.fromOpacity, 1);

  const crossBlock = computeCursorGlide({ dx: 20, dy: -120, ageMs: 100, reducedMotion: false });
  assert.equal(crossBlock?.durationMs, CURSOR_GLIDE_CROSS_BLOCK_MS);
  assert.equal(crossBlock?.dx, 20);
  assert.equal(crossBlock?.dy, -120);
  assert.equal(crossBlock?.fromOpacity, 1);

  const farHop = computeCursorGlide({ dx: 300, dy: -400, ageMs: 100, reducedMotion: false });
  assert.equal(farHop?.durationMs, CURSOR_GLIDE_CROSS_BLOCK_MS);
  assert.equal(farHop?.fromOpacity, 0.35);
  assert.ok(Math.abs(Math.hypot(farHop.dx, farHop.dy) - CURSOR_GLIDE_FAR_CLAMP_PX) < 0.01);
  assert.ok(farHop.dx > 0 && farHop.dy < 0, "preserves entry direction vector");
});

test("createCursorMotionTracker batches concurrent FLIP reads before any animate writes and measures scrollEl once", async () => {
  const tracker = createCursorMotionTracker();
  const trace = [];
  let scrollRectReads = 0;
  const scrollEl = {
    scrollLeft: 0,
    scrollTop: 200,
    getBoundingClientRect() {
      scrollRectReads += 1;
      trace.push("read:scroll");
      return { left: 10, top: 20, width: 800, height: 600 };
    },
  };
  const makeCursorEl = (id, left, top) => ({
    isConnected: true,
    getBoundingClientRect() {
      trace.push(`read:${id}`);
      return { left, top, width: 3, height: 18 };
    },
    animate(keyframes) {
      trace.push(`write:${id}`);
      return { keyframes, cancel() {} };
    },
  });

  const started = [];
  for (let i = 0; i < 4; i += 1) {
    const token = tracker.nextToken();
    const el = makeCursorEl(`c${i}`, 120 + i * 10, 300 + i * 20);
    tracker.scheduleFlip({
      token,
      actorKey: `agent:${i}`,
      el,
      scrollEl,
      origin: { docX: 50, docY: 100, scrollEl, blockId: "b-prev", at: 1_000 },
      now: 1_100,
      blockId: "b-next",
      textOffset: 42,
      onMeasured: () => {},
      onStart: (anim) => started.push(anim),
    });
    if (i === 3) tracker.cancelPending(`agent:${i}`, token);
  }

  await new Promise((resolve) => queueMicrotask(resolve));
  assert.equal(scrollRectReads, 1, "shared scroll container is measured once across all queued cursors");
  assert.equal(started.length, 3, "cancelled cursor is skipped while active cursors glide");
  const firstWrite = trace.findIndex((entry) => entry.startsWith("write:"));
  const lastRead = trace.findLastIndex((entry) => entry.startsWith("read:"));
  assert.ok(firstWrite > 0 && lastRead < firstWrite, `all reads must precede all writes: ${trace.join(",")}`);
});

test("unhydrated channel roster (rosterKnown=false) never wipes early authoritative Hub working_presence records", () => {
  const store = createWorkingCursorStore({ now: () => 10_000 });
  store.focus("ch-1");
  store.receive(presenceFrame("ch-1", {
    actor: { kind: "agent", id: "inst-1", name: "antigravity:8" },
    blockId: "msg-350",
    verb: "tool",
    object: "status · Subscribed to PR #2670",
    since: 9_000,
  }));
  // Cold load before channel.presence arrives: empty set with rosterKnown=false must keep the cursor.
  store.instances("ch-1", new Set(), new Map(), false);
  assert.equal(store.records().length, 1);
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "msg-350");

  // Once authoritative roster arrives with rosterKnown=true and inst-1 absent, prune cleanly.
  store.instances("ch-1", new Set(), new Map(), true);
  assert.equal(store.records().length, 0);

  // Late/replayed working_presence for the stopped Agent after rosterKnown=true must NOT re-insert it,
  // while remote Human presence continues to be accepted normally.
  store.receive(presenceFrame("ch-1", {
    actor: { kind: "agent", id: "inst-1", name: "antigravity:8" },
    blockId: "msg-350",
    verb: "idle",
    since: 10_500,
  }));
  assert.equal(store.records().length, 0, "stale frame for stopped Agent must be ignored once roster is known");

  store.receive(presenceFrame("ch-1", {
    actor: { kind: "user", id: "user-2", name: "Alice" },
    blockId: "msg-350",
    verb: "reading",
    since: 10_600,
  }));
  assert.equal(store.records().length, 1);
  assert.equal(store.records()[0]?.actor.kind, "user");
});

test("resolveRecentOffscreenUpdateActor attributes offscreen edits via editedBy and ignores self-edits", () => {
  const viewerFace = { kind: "user", id: "user-1", name: "Daniel" };
  const agentEditOnViewerBlock = resolveRecentOffscreenUpdateActor(
    {
      own: true,
      senderKind: "user",
      senderId: "user-1",
      author: "Daniel",
      face: viewerFace,
      editedBy: {
        kind: "agent",
        instanceId: "ch-1:2",
        label: "antigravity:2",
      },
    },
    "edited",
    "user:user-1",
  );
  assert.deepEqual(agentEditOnViewerBlock, {
    actorKey: "agent:ch-1:2",
    actorKind: "agent",
    actorId: "ch-1:2",
    name: "antigravity:2",
  });

  const selfEdit = resolveRecentOffscreenUpdateActor(
    {
      own: true,
      senderKind: "user",
      senderId: "user-1",
      author: "Daniel",
      face: viewerFace,
      editedBy: {
        kind: "user",
        userId: "user-1",
        label: "Daniel",
      },
    },
    "edited",
    "user:user-1",
  );
  assert.equal(selfEdit, null);

  const items = buildOffscreenActivityItems({
    records: [],
    recentUpdates: [
      {
        ...agentEditOnViewerBlock,
        blockId: "msg-9",
        direction: "above",
        kind: "edited",
        updatedAt: 9_000,
        anchorX: 48,
      },
    ],
    direction: "above",
    viewerUserId: "user-1",
    resolveActor: (actor) => ({
      name: actor.name || actor.id,
      face: { kind: "agent", id: actor.id, name: actor.name || actor.id, harness: "antigravity" },
    }),
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].actorKind, "agent");
  assert.equal(items[0].face.kind, "agent");
  assert.equal(items[0].action, "刚改了内容");
});

test("assignWorkingCursorColors preserves resting Agent colors so active <-> idle transitions never shift or collide", () => {
  const activeBoth = [
    { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "b-1", verb: "writing", since: 1_000 },
    { actor: { kind: "agent", id: "inst-2", name: "claude:2" }, blockId: "b-2", verb: "writing", since: 2_000 },
  ];
  const colorsActive = assignWorkingCursorColors(activeBoth);
  assert.notEqual(colorsActive.get("agent:inst-1"), colorsActive.get("agent:inst-2"));

  // inst-1 finishes and rests (`verb: "idle"`): both colors must remain identical & distinct.
  const firstResting = [
    { ...activeBoth[0], verb: "idle" },
    activeBoth[1],
  ];
  const colorsResting = assignWorkingCursorColors(firstResting);
  assert.equal(colorsResting.get("agent:inst-1"), colorsActive.get("agent:inst-1"));
  assert.equal(colorsResting.get("agent:inst-2"), colorsActive.get("agent:inst-2"));
});

test("mapRawRangeToRendered skips inline Markdown links, images, escapes, and code spans without URL characters stealing alignment", () => {
  const rawLink = "See [docs](https://example.com/hello-world) hello there";
  const renderedLink = "See docs hello there";
  const helloRawStart = rawLink.indexOf("hello there");
  const helloRawEnd = helloRawStart + "hello".length;
  const mappedLink = mapRawRangeToRendered(rawLink, renderedLink, helloRawStart, helloRawEnd);
  assert.equal(renderedLink.slice(mappedLink.start, mappedLink.end), "hello");

  // Mid-link label offset must not be drifted backwards by the URL's characters.
  const docsRawStart = rawLink.indexOf("docs");
  const docsRawEnd = docsRawStart + "docs".length;
  const mappedLabel = mapRawRangeToRendered(rawLink, renderedLink, docsRawStart, docsRawEnd);
  assert.equal(renderedLink.slice(mappedLabel.start, mappedLabel.end), "docs");

  // Escaped punctuation and inline code containing `](` stay accurately aligned.
  const rawEsc = "Check \\*star\\* and `a](b)` tail";
  const renderedEsc = "Check *star* and a](b) tail";
  const tailRawStart = rawEsc.indexOf("tail");
  const mappedEsc = mapRawRangeToRendered(rawEsc, renderedEsc, tailRawStart, tailRawStart + 4);
  assert.equal(renderedEsc.slice(mappedEsc.start, mappedEsc.end), "tail");
});
