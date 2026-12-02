const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  AUTO_FOLLOW_WORKING_CURSOR,
  activeWorkingCursorsByBlock,
  applyWorkingPresenceRecord,
  assignWorkingCursorColors,
  buildOffscreenActivityItems,
  collaborativeInkRange,
  layoutOffscreenCursorOffsets,
  mapRawRangeToRendered,
  createWorkingCursorStore,
  formatWorkingCursorAction,
  formatWorkingCursorElapsed,
  isCursorOnOwnWorkRow,
  isOffscreenNotablePresence,
  isOpaqueWorkingActorId,
  isWorkingCursorWaitingOnViewer,
  latestPersistedWorkStepLabel,
  mergeFoldedWorkingCursors,
  NO_WORKING_CURSORS,
  partitionWorkingCursorsByViewport,
  pruneExpiredHumanWorkingPresence,
  resolveFoldedLiveWorkPresence,
  resolveWorkingActorDisplayName,
  WORKING_CURSOR_MOVE_DEBOUNCE_MS,
  workingCursorBlockPresentation,
} = require("./working-cursor-state.ts");
const {
  CURSOR_GLIDE_CROSS_BLOCK_MS,
  CURSOR_GLIDE_FAR_CLAMP_PX,
  CURSOR_GLIDE_SAME_LINE_MS,
  computeCursorGlide,
} = require("../pages/cursor-motion.ts");

test("AUTO_FOLLOW_WORKING_CURSOR defaults to false so viewport never jumps unrequested", () => {
  assert.equal(AUTO_FOLLOW_WORKING_CURSOR, false);
});

test("unknown future verbs are retained as active working and formatted gracefully", () => {
  const futureRecord = {
    actor: { kind: "agent", id: "inst-1", name: "claude:7" },
    blockId: "msg-1",
    verb: "speaking",
    object: "语音答复",
    since: 1_000,
  };
  const next = applyWorkingPresenceRecord(NO_WORKING_CURSORS, futureRecord);
  assert.equal(next.records.size, 1);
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

test("TTL pruning expires stale human records but never expires agent records", () => {
  let state = applyWorkingPresenceRecord(NO_WORKING_CURSORS, {
    actor: { kind: "agent", id: "inst-1" },
    blockId: "msg-1",
    verb: "waiting",
    object: "CI",
    waitingOn: { kind: "ci" },
    since: 1_000,
  });
  state = applyWorkingPresenceRecord(state, {
    actor: { kind: "user", id: "user-1" },
    blockId: "msg-2",
    verb: "reading",
    since: 2_000,
  });
  // 20 minutes later: user expired, agent still present.
  const pruned = pruneExpiredHumanWorkingPresence(state, 1_201_000);
  assert.equal(pruned.records.size, 1);
  assert.equal(pruned.records.get("agent:inst-1")?.verb, "waiting");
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

test("working cursor store ingests working_presence snapshots and instance_live deltas without resetting stretch since", () => {
  let clock = 10_000;
  const store = createWorkingCursorStore({ now: () => clock });
  store.focus("channel-1");

  // Late-joiner snapshot arrives first.
  store.receive({
    type: "working_presence",
    channelId: "channel-1",
    record: {
      actor: { kind: "agent", id: "inst-1", name: "claude:7" },
      blockId: "old-msg-1",
      verb: "tool",
      object: "Read · foo.ts",
      since: 4_000,
    },
  });
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.since, 4_000);

  // Subsequent instance_live frame switches tool without explicit since: keeps stretch since 4_000.
  clock = 15_000;
  store.receiveLive({
    type: "instance_live",
    instanceId: "inst-1",
    channelId: "channel-1",
    seq: 2,
    segmentId: "seg-1",
    state: "tool",
    toolName: "Bash",
    toolDetail: "pnpm test",
    anchorMessageId: "old-msg-1",
  });
  const updated = store.recordFor({ kind: "agent", id: "inst-1" });
  assert.equal(updated?.since, 4_000);
  assert.equal(updated?.object, "Bash · pnpm test");
  assert.equal(formatWorkingCursorElapsed(updated.since, 79_000), "1m 15s");

  // Idle clears the record.
  store.receiveLive({
    type: "instance_live",
    instanceId: "inst-1",
    channelId: "channel-1",
    seq: 3,
    segmentId: "seg-1",
    state: "idle",
  });
  assert.equal(store.records().length, 0);
});

test("workingCursorBlockPresentation formats actor-colored top-left cursor flags with viewer-waiting priority", () => {
  assert.equal(workingCursorBlockPresentation([], "user-a"), null);

  const single = workingCursorBlockPresentation([
    {
      actor: { kind: "agent", id: "inst-1", name: "@claude:7" },
      blockId: "b-1",
      verb: "editing",
      object: "Section 3",
      since: 1_000,
    },
  ], "user-a");
  assert.equal(single?.text, "claude:7 正在改");
  assert.equal(single?.waitingOnViewer, false);
  assert.equal(single?.actorKind, "agent");
  assert.equal(single?.showCaret, true);
  assert.ok(single?.color && single.color.length > 0);

  // Waiting specifically on viewer takes priority over another agent editing the same block.
  const waiting = workingCursorBlockPresentation([
    {
      actor: { kind: "agent", id: "inst-1", name: "claude:7" },
      blockId: "b-1",
      verb: "editing",
      since: 2_000,
    },
    {
      actor: { kind: "agent", id: "inst-2", name: "antigravity:1" },
      blockId: "b-1",
      verb: "waiting",
      waitingOn: { kind: "user", id: "user-a" },
      since: 1_000,
    },
  ], "user-a");
  assert.equal(waiting?.text, "antigravity:1 在等你 +1");
  assert.equal(waiting?.waitingOnViewer, true);
  assert.equal(waiting?.showCaret, false);
});

test("activeWorkingCursorsByBlock includes Agent and remote Human cursors while excluding local viewer", () => {
  const agentRec = { actor: { kind: "agent", id: "inst-1", name: "antigravity:6" }, blockId: "b-1", verb: "editing", since: 1_000 };
  const remoteHuman = { actor: { kind: "user", id: "user-bob", name: "Bob" }, blockId: "b-2", verb: "editing", since: 2_000 };
  const selfHuman = { actor: { kind: "user", id: "user-me", name: "Me" }, blockId: "b-3", verb: "reading", since: 3_000 };

  const grouped = activeWorkingCursorsByBlock([agentRec, remoteHuman, selfHuman], { excludeUserId: "user-me" });
  assert.deepEqual(grouped.get("b-1"), [agentRec]);
  assert.deepEqual(grouped.get("b-2"), [remoteHuman]);
  assert.equal(grouped.has("b-3"), false);

  const agentPres = workingCursorBlockPresentation([agentRec], "user-me");
  assert.equal(agentPres?.text, "antigravity:6 正在改");
  assert.equal(agentPres?.showCaret, true);
  assert.ok(agentPres?.color);

  const humanPres = workingCursorBlockPresentation([remoteHuman], "user-me");
  assert.equal(humanPres?.text, "Bob 正在改");
  assert.equal(humanPres?.actorKind, "user");
  assert.equal(humanPres?.showCaret, true);
  assert.ok(humanPres?.color);

  // Fallback actor name resolver covers live frames arriving before a display name snapshot.
  const unnamed = workingCursorBlockPresentation(
    [{ actor: { kind: "agent", id: "inst-9" }, blockId: "b-9", verb: "writing", since: 4_000 }],
    "user-me",
    { resolveActorName: () => "agent0:1" },
  );
  assert.equal(unnamed?.text, "agent0:1 正在写");

  const readingPres = workingCursorBlockPresentation([{ ...remoteHuman, verb: "reading" }], "user-me");
  assert.equal(readingPres?.showCaret, false);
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

  // Earlier actors keep their exact color when a newer actor joins.
  const firstTwo = assignWorkingCursorColors(records.slice(0, 2));
  assert.equal(colors.get("agent:actor-0"), firstTwo.get("agent:actor-0"));
  assert.equal(colors.get("user:actor-1"), firstTwo.get("user:actor-1"));

  const p0 = workingCursorBlockPresentation([records[0]], "user-me", { actorColors: colors });
  const p1 = workingCursorBlockPresentation([records[1]], "user-me", { actorColors: colors });
  assert.notEqual(p0?.color, p1?.color);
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
});
test("isCursorOnOwnWorkRow suppresses duplicate tag only on the Agent's own live work row", () => {
  const rec = { actor: { kind: "agent", id: "inst-6", name: "antigravity:6" }, blockId: "work-1", verb: "thinking", since: 1_000 };
  assert.equal(isCursorOnOwnWorkRow({ isLiveWork: true, senderInstanceId: "inst-6", author: "antigravity:6" }, rec), true);
  assert.equal(isCursorOnOwnWorkRow({ isLiveWork: true, author: "antigravity:6" }, rec), true);
  // Different agent on the same live work row or non-work prose row keeps its cursor.
  assert.equal(isCursorOnOwnWorkRow({ isLiveWork: true, senderInstanceId: "inst-2", author: "claude:7" }, rec), false);
  assert.equal(isCursorOnOwnWorkRow({ isLiveWork: false, senderInstanceId: "inst-6", author: "antigravity:6" }, rec), false);
  assert.equal(isCursorOnOwnWorkRow({ isLiveWork: true, senderInstanceId: "inst-6", author: "antigravity:6" }, { ...rec, actor: { kind: "user", id: "user-bob", name: "Bob" } }), false);
});

test("isOffscreenNotablePresence ignores passive human reading and idle while keeping human edits and active AI work", () => {
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "reading", since: 1 }), false);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "editing", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "user", id: "u1" }, blockId: "b1", verb: "writing", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "agent", id: "a1" }, blockId: "b1", verb: "tool", since: 1 }), true);
  assert.equal(isOffscreenNotablePresence({ actor: { kind: "agent", id: "a1" }, blockId: "b1", verb: "idle", since: 1 }), false);
});

test("layoutOffscreenCursorOffsets keeps each cursor at its in-document anchorX, clamps bounds, and resolves overlaps cleanly", () => {
  // Single cursor preserves exact anchorX inside track bounds and clamps near right edge.
  const single = layoutOffscreenCursorOffsets([{ key: "agent:a1", anchorX: 245, width: 160 }], 768);
  assert.equal(single.positioned, true);
  assert.equal(single.offsets.get("agent:a1"), 245);

  const clamped = layoutOffscreenCursorOffsets([{ key: "agent:a1", anchorX: 700, width: 160 }], 768);
  assert.equal(clamped.positioned, true);
  assert.equal(clamped.offsets.get("agent:a1"), 608);

  // Two non-overlapping cursors stay at their individual in-document horizontal positions.
  const separate = layoutOffscreenCursorOffsets([
    { key: "agent:a1", anchorX: 24, width: 150 },
    { key: "agent:a2", anchorX: 410, width: 170 },
  ], 768);
  assert.equal(separate.positioned, true);
  assert.equal(separate.offsets.get("agent:a1"), 24);
  assert.equal(separate.offsets.get("agent:a2"), 410);

  // Overlapping cursors near the right edge separate with minimal pull-left and zero overflow.
  const crowded = layoutOffscreenCursorOffsets([
    { key: "agent:a1", anchorX: 520, width: 160 },
    { key: "agent:a2", anchorX: 560, width: 150 },
  ], 700, { gapPx: 6 });
  assert.equal(crowded.positioned, true);
  const x1 = crowded.offsets.get("agent:a1");
  const x2 = crowded.offsets.get("agent:a2");
  assert.ok(x1 + 160 + 6 <= x2, "overlapping pills must not collide");
  assert.ok(x2 + 150 <= 700, "rightmost pill must stay inside track width");

  // Reserved right space (for +N overflow pill) keeps positioned pills clear of it.
  const withOverflow = layoutOffscreenCursorOffsets(
    [{ key: "agent:a1", anchorX: 600, width: 160 }],
    700,
    { gapPx: 6, reserveRightPx: 46 },
  );
  assert.equal(withOverflow.positioned, true);
  assert.equal(withOverflow.offsets.get("agent:a1"), 494);

  // Tight mobile width falls back to flex packing when combined pill widths exceed trackWidth.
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
    // Duplicate of a-edit: live working_presence must win over transient update.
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
  // Viewer self (`u-me`) and passive human reader (`u-bob`) are excluded; `a-edit` is not duplicated.
  assert.deepEqual(items.map((item) => item.actorKey), ["agent:a-wait", "agent:a-edit", "user:u-cara"]);
  assert.equal(items[0].waitingOnViewer, true);
  assert.equal(items[0].action, "在等你 · 批准发布");
  assert.equal(items[0].anchorX, 0);
  assert.equal(items[1].action, "正在改 · Section 3");
  assert.equal(items[1].anchorX, 214);
  assert.equal(items[2].action, "刚改了内容");
  assert.equal(items[2].anchorX, 188);
  assert.equal(items[2].face.kind, "user");
});

test("working cursor never leaks raw channel:instance UUIDs and backfills names from live frames or instance directory", () => {
  const rawInstanceId = "d2efd7ec-f81b-21e8-0d96-169886005dad:8";
  const rawRecord = { actor: { kind: "agent", id: rawInstanceId }, blockId: "b-1", verb: "thinking", since: 1_000 };
  const unnamedPres = workingCursorBlockPresentation([rawRecord], "user-me");
  assert.equal(unnamedPres?.actorName, "Agent");
  assert.equal(unnamedPres?.actorName.includes("d2efd7ec"), false);

  const resolvedPres = workingCursorBlockPresentation([rawRecord], "user-me", {
    resolveActorName: () => "antigravity:8",
  });
  assert.equal(resolvedPres?.actorName, "antigravity:8");

  let clock = 10_000;
  const store = createWorkingCursorStore({ now: () => clock });
  store.focus("ch-1");
  store.instances("ch-1", new Set([rawInstanceId]));
  // Live frame arrives without actorName first, then instance directory supplies real display name.
  store.receiveLive({
    type: "instance_live",
    instanceId: rawInstanceId,
    channelId: "ch-1",
    seq: 1,
    segmentId: "seg-1",
    state: "thinking",
    anchorMessageId: "b-1",
  });
  assert.equal(store.records()[0]?.actor.name, undefined);
  store.instances("ch-1", new Set([rawInstanceId]), new Map([[rawInstanceId, "antigravity:8"]]));
  assert.equal(store.records()[0]?.actor.name, "antigravity:8");

  // Live frame carrying Hub-stamped actorName populates display name immediately.
  const rawId2 = "d2efd7ec-f81b-21e8-0d96-169886005dad:9";
  store.instances("ch-1", new Set([rawInstanceId, rawId2]));
  store.receiveLive({
    type: "instance_live",
    instanceId: rawId2,
    actorName: "antigravity:9",
    channelId: "ch-1",
    seq: 1,
    segmentId: "seg-2",
    state: "writing",
    replyMessageId: "r-2",
  });
  const rec2 = store.recordFor({ kind: "agent", id: rawId2 });
  assert.equal(rec2?.actor.name, "antigravity:9");
});

test("cursor presentation resolves agentName:instance, includes verbText, uses vivid colors, and never leaks raw channel UUID instanceIds", () => {
  const uuidInstance = "d2efd7ec-f81b-21e8-0d96-169886005dad:8";
  assert.equal(isOpaqueWorkingActorId(uuidInstance), true);
  assert.equal(isOpaqueWorkingActorId("antigravity:8"), false);

  const crossBlockRecord = {
    actor: { kind: "agent", id: uuidInstance },
    blockId: "msg-other-author",
    verb: "writing",
    since: 1_000,
  };
  const resolved = workingCursorBlockPresentation([crossBlockRecord], "user-me", {
    resolveActorName: (rec) => (rec.actor.id === uuidInstance ? "antigravity:8" : undefined),
  });
  assert.equal(resolved?.actorName, "antigravity:8");
  assert.equal(resolved?.verbText, "正在写");
  assert.equal(resolved?.text, "antigravity:8 正在写");

  // Even if wire actor.name itself carries a raw UUID, roster resolution wins and UUID never leaks.
  const poisonedNameRecord = {
    ...crossBlockRecord,
    actor: { kind: "agent", id: uuidInstance, name: uuidInstance },
  };
  assert.equal(resolveWorkingActorDisplayName(poisonedNameRecord, () => "claude:7"), "claude:7");
  const colors = assignWorkingCursorColors([poisonedNameRecord], {
    resolveActorName: () => "claude:7",
  });
  assert.equal(colors.get(`agent:${uuidInstance}`), "#d46a3c");

  // Even when roster has not hydrated yet, raw UUID must never leak to the flag.
  const unresolved = workingCursorBlockPresentation([poisonedNameRecord], "user-me");
  assert.equal(unresolved?.actorName, "Agent");
  assert.ok(!unresolved?.text.includes("d2efd7ec"));
});

test("resolveFoldedLiveWorkPresence preserves live tool/waiting/step detail and never fabricates generic '在干活'", () => {
  // 1. Existing live working_presence on folded work row is remapped to the host prose block intact.
  const existingTool = {
    actor: { kind: "agent", id: "inst-1", name: "antigravity:1" },
    blockId: "work-row-1",
    verb: "tool",
    object: "Bash · pnpm test",
    since: 10_000,
  };
  const remapped = resolveFoldedLiveWorkPresence({
    instanceId: "inst-1",
    label: "antigravity:1",
    targetBlockId: "prose-1",
    since: 12_000,
    existing: existingTool,
  });
  assert.equal(remapped.hasConcreteAction, true);
  assert.equal(remapped.record.blockId, "prose-1");
  assert.equal(remapped.record.verb, "tool");
  assert.equal(remapped.record.object, "Bash · pnpm test");
  assert.equal(formatWorkingCursorAction(remapped.record), "Bash · pnpm test");

  // 2. Replacing dangling folded-work records avoids duplicate presence entries for the same actor.
  const otherAgent = {
    actor: { kind: "agent", id: "inst-2", name: "claude:2" },
    blockId: "prose-2",
    verb: "editing",
    since: 11_000,
  };
  const merged = mergeFoldedWorkingCursors([existingTool, otherAgent], new Map([["inst-1", remapped.record]]));
  assert.equal(merged.length, 2);
  assert.equal(merged[0].blockId, "prose-1");
  assert.equal(merged[1].blockId, "prose-2");

  // 3. Without live presence yet, persisted work steps populate a concrete tool action instead of "在干活".
  const fromPersistedStep = resolveFoldedLiveWorkPresence({
    instanceId: "inst-3",
    label: "antigravity:1",
    targetBlockId: "prose-3",
    since: 20_000,
    latestStep: { tool: "Edit", detail: "apps/web/src/components/dashboard/working-cursor-row.tsx" },
  });
  assert.equal(fromPersistedStep.hasConcreteAction, true);
  assert.equal(formatWorkingCursorAction(fromPersistedStep.record), "Edit · apps/web/src/components/dashboard/working-cursor-row.tsx");
  assert.equal(latestPersistedWorkStepLabel([{ tool: "Read" }, { tool: "Bash", detail: "git diff" }]), "Bash · git diff");

  // 4. Empty persisted work with no live frame suppresses static fallback action so LiveAgentCursorStatus owns display.
  const emptyWork = resolveFoldedLiveWorkPresence({
    instanceId: "inst-4",
    label: "antigravity:1",
    targetBlockId: "prose-4",
    since: 30_000,
  });
  assert.equal(emptyWork.hasConcreteAction, false);
  const items = buildOffscreenActivityItems({
    records: [remapped.record, emptyWork.record],
    direction: "above",
    persistedWorkStartedAtByInstance: new Map([["inst-4", "2026-12-02T17:50:00Z"]]),
    noStaticActionAgentIds: new Set(["inst-4"]),
    resolveActor: (actor) => ({
      name: actor.name || actor.id,
      face: { kind: "agent", id: actor.id, name: actor.name || actor.id },
    }),
  });
  const byId = new Map(items.map((item) => [item.actorId, item]));
  assert.equal(byId.get("inst-1")?.liveInstanceId, "inst-1");
  assert.equal(byId.get("inst-1")?.action, "Bash · pnpm test");
  assert.equal(byId.get("inst-4")?.liveInstanceId, "inst-4");
  assert.equal(byId.get("inst-4")?.action, "");
  assert.equal(byId.get("inst-4")?.persistedWorkStartedAt, "2026-12-02T17:50:00Z");
  assert.ok(!items.some((item) => item.action.includes("在干活")));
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

  // Reading cursor displays "在看" without a blinking caret.
  emitAgent("reading", 48_000, "msg-42");
  const readingPres = workingCursorBlockPresentation(store.records(), "user-1");
  assert.equal(readingPres?.text, "claude:1 在看");
  assert.equal(readingPres?.verbText, "在看");
  assert.equal(readingPres?.showCaret, false);

  // Transitioning to idle WITH blockId preserves the resting trace quietly (avatar + name only, no caret).
  emitAgent("idle", 50_000, "msg-42");
  assert.equal(store.records().length, 1);
  assert.equal(activeWorkingCursorsByBlock(store.records()).get("msg-42")?.length, 1);
  const restingPres = workingCursorBlockPresentation(store.records(), "user-1");
  assert.equal(restingPres?.text, "claude:1");
  assert.equal(restingPres?.verbText, "");
  assert.equal(restingPres?.showCaret, false);
  assert.equal(isOffscreenNotablePresence(store.records()[0]), false, "resting idle trace stays off edge rails");

  // Active cursor on the same block takes precedence over resting idle cursor.
  const mixedPres = workingCursorBlockPresentation([
    store.records()[0],
    { actor: { kind: "agent", id: "inst-2", name: "codex:2" }, blockId: "msg-42", verb: "editing", since: 49_000 },
  ], "user-1");
  assert.equal(mixedPres?.actorName, "codex:2");
  assert.equal(mixedPres?.showCaret, true);

  // Unanchored idle (disconnect or atomic migration to another channel/page) removes the resting cursor.
  emitAgent("idle", 51_000, undefined);
  assert.equal(store.records().length, 0);
});

function createVirtualScheduler() {
  let nowMs = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => nowMs,
    scheduler: {
      setTimeout: (fn, ms) => {
        const id = nextId++;
        timers.set(id, { runAt: nowMs + ms, fn });
        return id;
      },
      clearTimeout: (handle) => {
        timers.delete(handle);
      },
    },
    pendingCount: () => timers.size,
    advance(deltaMs) {
      nowMs += deltaMs;
      while (true) {
        let nextDue = null;
        for (const [id, entry] of timers) {
          if (entry.runAt <= nowMs && (!nextDue || entry.runAt < nextDue.runAt)) {
            nextDue = { id, ...entry };
          }
        }
        if (!nextDue) break;
        timers.delete(nextDue.id);
        nextDue.fn();
      }
    },
  };
}

test("working cursor store debounces rapid cross-block hops (A -> B -> C), passes writing/editing/same-block at 0ms, prevents live fallback snap-back, and cancels timers on clear/focus/disconnect", () => {
  const clock = createVirtualScheduler();
  const store = createWorkingCursorStore({
    now: clock.now,
    moveDebounceMs: WORKING_CURSOR_MOVE_DEBOUNCE_MS,
    scheduler: clock.scheduler,
  });
  store.focus("ch-1");
  const emit = (blockId, verb, extra = {}) => store.receive({
    type: "working_presence",
    channelId: "ch-1",
    record: {
      actor: { kind: "agent", id: "inst-1", name: "claude:1" },
      ...(blockId ? { blockId } : {}),
      verb,
      since: clock.now(),
      ...extra,
    },
  });

  // First appearance lands at 0ms immediately.
  emit("block-A", "reading");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-A");
  assert.equal(clock.pendingCount(), 0);

  // Same-block verb transition lands at 0ms immediately.
  clock.advance(40);
  emit("block-A", "thinking");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.verb, "thinking");
  assert.equal(clock.pendingCount(), 0);

  // Rapid cross-block hops A -> B -> C within 260ms absorb transient B and settle on C.
  clock.advance(40);
  emit("block-B", "reading");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-A", "B stays pending during debounce");
  assert.equal(clock.pendingCount(), 1);

  clock.advance(100);
  emit("block-C", "reading");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-A", "B replaced by C");
  assert.equal(clock.pendingCount(), 1);

  clock.advance(259);
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-A");
  clock.advance(1);
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-C");
  assert.equal(clock.pendingCount(), 0);

  // Fallback-only instance_live frame (carrying only stale replyToMessageId) must NOT drag cursor back from block-C.
  clock.advance(20);
  store.receiveLive({
    type: "instance_live",
    instanceId: "inst-1",
    channelId: "ch-1",
    seq: 2,
    segmentId: "seg-1",
    state: "thinking",
    replyToMessageId: "block-OLD",
  });
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-C");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.verb, "thinking");

  // Active writing/editing lands at 0ms immediately and cancels any pending cross-block hop.
  emit("block-D", "reading");
  assert.equal(clock.pendingCount(), 1);
  emit("block-E", "writing");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-E");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.verb, "writing");
  assert.equal(clock.pendingCount(), 0);

  emit("block-F", "editing");
  assert.equal(store.recordFor({ kind: "agent", id: "inst-1" })?.blockId, "block-F");
  assert.equal(clock.pendingCount(), 0);

  // Offline removal (no blockId) clears immediately and cancels pending move timer.
  emit("block-G", "reading");
  assert.equal(clock.pendingCount(), 1);
  emit(undefined, "idle");
  assert.equal(store.records().length, 0);
  assert.equal(clock.pendingCount(), 0);
  clock.advance(500);
  assert.equal(store.records().length, 0, "canceled timer must never fire ghost bounce");

  // focus() and clear() cancel pending timers cleanly.
  emit("block-H", "reading");
  emit("block-I", "reading");
  assert.equal(clock.pendingCount(), 1);
  store.focus("ch-2");
  assert.equal(clock.pendingCount(), 0);
  clock.advance(500);
  assert.equal(store.records().length, 0);

  store.receive({
    type: "working_presence",
    channelId: "ch-2",
    record: { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "block-1", verb: "reading", since: clock.now() },
  });
  store.receive({
    type: "working_presence",
    channelId: "ch-2",
    record: { actor: { kind: "agent", id: "inst-1", name: "claude:1" }, blockId: "block-2", verb: "reading", since: clock.now() },
  });
  assert.equal(clock.pendingCount(), 1);
  store.clear();
  assert.equal(clock.pendingCount(), 0);
  clock.advance(500);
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
