const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const {
  STREAM_DRAIN_MS,
  advanceStreamRevealWithVelocity,
  atSafeRevealBoundary,
  reconcileSmoothStreamTarget,
  retargetStreamReveal,
  useSmoothStreamState,
} = require("./smooth-stream-text.ts");

function runFor(reveal, ms, frameMs = 16, velocity) {
  let state = { reveal, carry: 0 };
  for (let t = 0; t < ms; t += frameMs) {
    state = advanceStreamRevealWithVelocity(state.reveal, frameMs, velocity, state.carry);
  }
  return state.reveal;
}

test("a burst comes out over frames instead of all at once", () => {
  const burst = "x".repeat(400);
  const start = retargetStreamReveal({ target: "", shown: 0 }, burst);
  assert.equal(start.shown, 0);
  const oneFrame = advanceStreamRevealWithVelocity(start, 16, undefined, 0).reveal;
  assert.ok(oneFrame.shown > 0 && oneFrame.shown < burst.length / 4, `shown ${oneFrame.shown}`);
  const drained = runFor(start, STREAM_DRAIN_MS * 5);
  assert.equal(drained.shown, burst.length);
});

test("words appended keep what was already shown", () => {
  const reveal = { target: "hello world", shown: 5 };
  const next = retargetStreamReveal(reveal, "hello world, again");
  assert.equal(next.shown, 5);
  assert.equal(next.target, "hello world, again");
});

test("a text that no longer continues what was shown keeps only how far behind it was", () => {
  const reveal = { target: "abcdefghij", shown: 8 };
  const next = retargetStreamReveal(reveal, "…defghijklmn");
  assert.equal(next.target.length - next.shown, 2);
});

test("a reveal never stops between the halves of a surrogate pair", () => {
  const text = "😀".repeat(50);
  let state = { reveal: { target: text, shown: 0 }, carry: 0 };
  for (let i = 0; i < 200 && state.reveal.shown < text.length; i += 1) {
    state = advanceStreamRevealWithVelocity(state.reveal, 3, 0.4, state.carry);
    assert.equal(state.reveal.shown % 2, 0);
  }
});

test("a long pause between frames does not make the words leap", () => {
  const reveal = { target: "y".repeat(10_000), shown: 0 };
  const afterHiddenTab = advanceStreamRevealWithVelocity(reveal, 5_000, undefined, 0).reveal;
  assert.ok(afterHiddenTab.shown < 3_000, `shown ${afterHiddenTab.shown}`);
});

test("atSafeRevealBoundary avoids pausing mid-delimiter or mid-link URL when buffered", () => {
  const bold = "See **bold** text";
  // Landing between the two '*' of '**' steps across the second '*'.
  assert.equal(atSafeRevealBoundary(bold, 5), 6);

  const linked = "Open [PR #2467](https://github.com/LambdaLabsHQ/xmatrix/pull/2467) now";
  const midUrl = linked.indexOf("github.com");
  const afterLink = linked.indexOf(") now") + 1;
  assert.equal(atSafeRevealBoundary(linked, midUrl), afterLink);
  // Stepping onto `]` right before `(` skips straight across the buffered link.
  assert.equal(atSafeRevealBoundary(linked, linked.indexOf("](") + 1), afterLink);

  // Balanced nested parentheses inside a buffered URL step to the outer closing `)`.
  const wiki = "See [Wiki](https://en.wikipedia.org/wiki/Foo_(bar)) next";
  assert.equal(
    atSafeRevealBoundary(wiki, wiki.indexOf("Foo_")),
    wiki.indexOf(")) next") + 2,
  );

  // Long buffered URLs (> 140 chars) also step past `)` without stalling mid-URL.
  const longUrl = `Read [Guide](https://example.org/${"segment/".repeat(25)}end) done`;
  assert.equal(
    atSafeRevealBoundary(longUrl, longUrl.indexOf("segment")),
    longUrl.indexOf(") done") + 1,
  );

  const taskLine = "- [x] Done step";
  assert.equal(atSafeRevealBoundary(taskLine, 3), 6);
});

test("advanceStreamRevealWithVelocity locks to real model velocity via fractional carry without sprint-and-freeze", () => {
  // At 30 chars/sec (0.03 chars/ms) on a 120Hz display (8ms/frame), an intra-burst
  // 8-char buffer glides smoothly at ~3 chars per 96ms instead of sprinting 1 char/frame (125 c/s).
  let state = { reveal: { target: "a".repeat(8), shown: 0 }, carry: 0 };
  for (let i = 0; i < 12; i += 1) {
    state = advanceStreamRevealWithVelocity(state.reveal, 8, 0.03, state.carry);
  }
  assert.ok(state.reveal.shown >= 2 && state.reveal.shown <= 4, `expected ~3 chars in 96ms at 0.03 c/ms, got ${state.reveal.shown}`);

  // When a large backlog arrives, velocity pacing smoothly catches up without lagging far behind.
  let burst = { reveal: { target: "b".repeat(400), shown: 0 }, carry: 0 };
  for (let i = 0; i < 80; i += 1) {
    burst = advanceStreamRevealWithVelocity(burst.reveal, 16, 0.04, burst.carry);
  }
  assert.equal(burst.reveal.shown, 400);
});

test("the first visible stream text is fully shown and outside the opacity fade, even after an empty open", () => {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const text = "首字";
  for (const body of ["", " \n"]) {
    const empty = reconcileSmoothStreamTarget(null, body, true, false);
    const first = reconcileSmoothStreamTarget(empty, text, true, false);
    assert.equal(first.shown, text.length);
  }
  function FirstBurst() {
    const stream = useSmoothStreamState(text, true);
    return stream.text.slice(0, stream.fadeFloorOffset);
  }
  assert.equal(renderToStaticMarkup(createElement(FirstBurst)), text);
});

test("reconcileSmoothStreamTarget drains monotonically across streaming -> persisted handoff without jumping or replaying", () => {
  // Static non-streaming text never starts a reveal animation.
  assert.equal(reconcileSmoothStreamTarget(null, "Static message", false, false), null);

  // First streaming frame initializes at full shown length (no artificial initial replay from 0).
  const opened = reconcileSmoothStreamTarget(null, "Hello", true, false);
  assert.deepEqual(opened, { target: "Hello", shown: 5 });

  // Delta appends smoothly behind `shown`.
  const streaming = reconcileSmoothStreamTarget(opened, "Hello world, done.", true, false);
  assert.deepEqual(streaming, { target: "Hello world, done.", shown: 5 });

  // Stream commits (`active = false`) while still draining at char 11 -> keeps draining smoothly to 18.
  const midDrain = { target: "Hello world, done.", shown: 11 };
  const persisting = reconcileSmoothStreamTarget(midDrain, "Hello world, done.", false, false);
  assert.deepEqual(persisting, { target: "Hello world, done.", shown: 11 });

  // Once drained to the end while `!active`, cleanly returns null (zero jump, zero replay).
  const drained = { target: "Hello world, done.", shown: 18 };
  assert.equal(reconcileSmoothStreamTarget(drained, "Hello world, done.", false, false), null);

  // Reduced motion always yields immediately to authoritative text.
  assert.equal(reconcileSmoothStreamTarget(midDrain, "Hello world, done.", true, true), null);
});

test("non-prefix rewrite to shorter text never blanks the first frame (both streaming and persisted)", () => {
  // Synthetic case: end_call JSON with 105 unrevealed chars replaced by a 3-char goodbye.
  const rawJson = JSON.stringify({
    voiceAction: {
      kind: "end_call",
      callId: "11111111-1111-4111-8111-111111111111",
      handoffId: "22222222-2222-4222-8222-222222222222",
    },
    goodbye: "拜拜！",
  });
  const reveal = { target: rawJson, shown: rawJson.length - 105 };
  assert.ok(reveal.shown > 0);

  // While still active, retargeting to shorter non-prefix text paints the full 3 chars instead of "".
  const activeRewrite = retargetStreamReveal(reveal, "拜拜！");
  assert.equal(activeRewrite.target.slice(0, activeRewrite.shown), "拜拜！");

  // On persist (`active = false`), a non-prefix rewrite returns null so authoritative text paints immediately.
  assert.equal(reconcileSmoothStreamTarget(reveal, "拜拜！", false, false), null);

  // Ordinary long Chinese draft rewritten shorter mid-stream also never collapses to "".
  const longChinese = "这是一段正在流式输出的长中文回复内容，包含很多尚未逐字展示完的后续说明文字。".repeat(4);
  const midChinese = { target: longChinese, shown: 18 };
  const shortChinese = "简短改写结果";
  const retargeted = retargetStreamReveal(midChinese, shortChinese);
  assert.equal(retargeted.target.slice(0, retargeted.shown), shortChinese);
  assert.equal(reconcileSmoothStreamTarget(midChinese, shortChinese, false, false), null);

  // Mid-stream rewrite that is still longer than `shown` keeps at least `shown` visible immediately.
  const mediumChinese = "改写后的中等长度中文回复正文，仍然比之前已展示的字数稍长一些。";
  const mediumRetargeted = retargetStreamReveal(midChinese, mediumChinese);
  assert.equal(mediumRetargeted.shown, 18);
  assert.equal(mediumRetargeted.target.slice(0, mediumRetargeted.shown), mediumChinese.slice(0, 18));
});

test("a phone streaming a reply advances the reveal at most 10 times a second", (t) => {
  const { scheduleRevealStep } = require("./smooth-stream-text.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let steps = 0;
  const step = () => {
    steps += 1;
    scheduleRevealStep(100, step);
  };
  const cancel = scheduleRevealStep(100, step);
  for (let ms = 0; ms < 1_000; ms += 100) t.mock.timers.tick(100);
  assert.equal(steps, 10, "one step per 100ms policy window instead of one per 120Hz frame");
  cancel();
});

test("a 100ms mobile step counts as 100ms, so the reveal keeps pace with the stream", () => {
  const target = "x".repeat(400);
  const reveal = { target, shown: 0 };
  const capped = advanceStreamRevealWithVelocity(reveal, 100, 0.5, 0);
  const counted = advanceStreamRevealWithVelocity(reveal, 100, 0.5, 0, 200);
  assert.ok(counted.reveal.shown > capped.reveal.shown, `${counted.reveal.shown} > ${capped.reveal.shown}`);
  assert.ok(counted.reveal.shown >= 50, "a 100ms step at 0.5 chars/ms reveals at least 50 chars");
});

test("mobile browsers use the native streaming and warmup budgets without claiming a native dock", (t) => {
  const { resolveStreamRevealIntervalMs, resolveChannelWarmupBudget, resolveMobileDockShellKind } = require("./mobile-dock-policy.ts");
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else delete globalThis.navigator;
  });
  const limits = { maxChannels: 64, batchSize: 32, limit: 40 };
  for (const device of [{ userAgent: "iPhone" }, { userAgent: "Linux; Android 15" },
    { userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 5 }]) {
    Object.defineProperty(globalThis, "navigator", { value: device, configurable: true });
    assert.equal(resolveStreamRevealIntervalMs(), 100);
    assert.deepEqual(resolveChannelWarmupBudget(limits), { maxChannels: 16, batchSize: 16, limit: 20 });
    assert.equal(resolveMobileDockShellKind(null), "browser");
  }
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Macintosh", platform: "MacIntel" }, configurable: true });
  assert.equal(resolveStreamRevealIntervalMs(), 0);
  assert.deepEqual(resolveChannelWarmupBudget(limits), { ...limits, batchSize: 8 });
});
