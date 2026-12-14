const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  EMPTY_COMPOSER_PASTE_SENTINEL,
  captureDismissedCompletion,
  capturePassiveSummonDismissal,
  composerCompletionHandlesKeyDown,
  isCompletionDismissed,
  scheduleTextareaSelection,
  stripEmptyPasteSentinel,
} = require("./composer-caret.ts");
const { isEnterSubmitKeyDown, isImeKeyDown } = require("../../lib/ime-keydown.ts");

test("composer paste handling strips sentinel characters before inserting text", () => {
  assert.equal(stripEmptyPasteSentinel(`${EMPTY_COMPOSER_PASTE_SENTINEL}hello`), "hello");
});

/** Run `check` with a window whose next animation frame runs only when `runFrame` is called. */
function withDeferredFrame(check) {
  const originalWindow = global.window;
  let callback = null;
  global.window = {
    requestAnimationFrame: (next) => { callback = next; return 1; },
  };
  try {
    check(() => callback());
  } finally {
    global.window = originalWindow;
  }
}

test("a delayed selection cannot overwrite input entered during the intervening frame", () => {
  let focused = false;
  let selection = null;
  const textarea = {
    value: "@agent",
    focus: () => { focused = true; },
    setSelectionRange: (start, end) => { selection = { start, end }; },
  };
  withDeferredFrame((runFrame) => {
    scheduleTextareaSelection(() => textarea, "@agent", { start: 6, end: 6 });
    textarea.value = "@agent typed";
    runFrame();
    assert.equal(focused, false);
    assert.equal(selection, null);
  });
});

test("a delayed selection only applies to the textarea that scheduled it", () => {
  let currentTextarea;
  let replacementFocused = false;
  const textarea = {
    value: "@agent",
    focus: () => {},
    setSelectionRange: () => {},
  };
  const replacement = {
    value: "@agent",
    focus: () => { replacementFocused = true; },
    setSelectionRange: () => {},
  };
  currentTextarea = textarea;
  withDeferredFrame((runFrame) => {
    scheduleTextareaSelection(() => currentTextarea, "@agent", { start: 6, end: 6 });
    currentTextarea = replacement;
    runFrame();
    assert.equal(replacementFocused, false);
  });
});

test("a delayed selection applies while its textarea and value are still current", () => {
  let selection = null;
  let focusOptions = null;
  const textarea = {
    value: "@agent",
    focus: (options) => { focusOptions = options; },
    setSelectionRange: (start, end) => { selection = { start, end }; },
  };
  withDeferredFrame((runFrame) => {
    scheduleTextareaSelection(
      () => textarea,
      "@agent",
      { start: 6, end: 6 },
      { preventScroll: true }
    );
    runFrame();
    assert.deepEqual(focusOptions, { preventScroll: true });
    assert.deepEqual(selection, { start: 6, end: 6 });
  });
});

test("IME keydown detection covers browsers that only report the IME key code", () => {
  assert.equal(isImeKeyDown({ isComposing: true }), true);
  assert.equal(isImeKeyDown({ keyCode: 229 }), true);
  assert.equal(isImeKeyDown({ isComposing: false, keyCode: 13 }), false);
  assert.equal(isImeKeyDown({}), false);
});

test("card answer Enter submission triggers on plain or modifier Enter, preserves Shift+Enter newlines, and ignores IME Enter", () => {
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", shiftKey: false, altKey: false }), true);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", nativeEvent: { isComposing: false, keyCode: 13 } }), true);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", shiftKey: true }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", altKey: true }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", isComposing: true }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", keyCode: 229 }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", nativeEvent: { isComposing: true } }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Enter", nativeEvent: { keyCode: 229 } }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Process", keyCode: 229 }), false);
  assert.equal(isEnterSubmitKeyDown({ key: "Escape" }), false);
});

test("the completion list never takes a keystroke away from an input method", () => {
  /* Pinyin for an agent name puts the mention list on screen while the IME is
     still composing. Taking that Enter accepted the mention AND let the IME
     commit, so the typed text landed after the inserted mention — the reported
     `@claude-…-pro:claude`. Every navigation key is the candidate window's too. */
  const open = { open: true, optionCount: 3 };

  assert.equal(composerCompletionHandlesKeyDown({ ...open, isComposing: true }), false);
  assert.equal(composerCompletionHandlesKeyDown({ ...open, keyCode: 229 }), false);

  // Composition over: the list owns the same keys again.
  assert.equal(composerCompletionHandlesKeyDown({ ...open, isComposing: false }), true);
  assert.equal(composerCompletionHandlesKeyDown({ ...open }), true);
});

test("the completion list only takes keystrokes while it has something to offer", () => {
  assert.equal(composerCompletionHandlesKeyDown({ open: false, optionCount: 3 }), false);
  assert.equal(composerCompletionHandlesKeyDown({ open: true, optionCount: 0 }), false);
});

test("scoped completion dismissal stays closed while typing prose after a summon and clears on a fresh trigger or changed summon", () => {
  const summonCtx = {
    slashStart: null,
    referenceStart: null,
    mentionStart: 13,
    summonContinuation: { start: 0, text: "@antigravity" },
  };
  const dismissed = captureDismissedCompletion(summonCtx);
  assert.deepEqual(dismissed, { kind: "summon", start: 0, text: "@antigravity" });

  // Typing prose words (`m`, `model`, `Washington`) right after `@antigravity ` stays dismissed.
  assert.equal(isCompletionDismissed(dismissed, { ...summonCtx, mentionStart: 14 }), true);

  // Starting a fresh `@` mention on the same line clears dismissal so the new `@` opens.
  assert.equal(
    isCompletionDismissed(dismissed, { slashStart: null, referenceStart: null, mentionStart: 14, summonContinuation: null }),
    false,
  );

  // Replacing the summon at the same start offset (different text) opens again.
  assert.equal(
    isCompletionDismissed(dismissed, {
      slashStart: null,
      referenceStart: null,
      mentionStart: 6,
      summonContinuation: { start: 0, text: "@auto" },
    }),
    false,
  );

  // Dismissing a bare `@query` stays dismissed while continuing that token, and opens on a later `@`.
  const mentionDismissed = captureDismissedCompletion({
    slashStart: null,
    referenceStart: null,
    mentionStart: 0,
    summonContinuation: null,
  });
  assert.equal(
    isCompletionDismissed(mentionDismissed, { slashStart: null, referenceStart: null, mentionStart: 0, summonContinuation: null }),
    true,
  );
  assert.equal(
    isCompletionDismissed(mentionDismissed, { slashStart: null, referenceStart: null, mentionStart: 8, summonContinuation: null }),
    false,
  );
});

test("passive IME summon dismissal hides only the trailing-space list and never blocks subsequent value completion", () => {
  const trailingSpaceCtx = {
    slashStart: null,
    referenceStart: null,
    mentionStart: null,
    summonContinuation: { start: 0, text: "@antigravity repo:owner/xmatrix" },
    passiveSummonContinuation: true,
  };
  const passiveDismissed = capturePassiveSummonDismissal(trailingSpaceCtx);
  assert.deepEqual(passiveDismissed, {
    kind: "summon-passive",
    start: 0,
    text: "@antigravity repo:owner/xmatrix",
  });

  // Still hidden while on the trailing space with no value typed.
  assert.equal(isCompletionDismissed(passiveDismissed, trailingSpaceCtx), true);

  // Once IME commits a value word (e.g. `Lap`, `high`, `高`), `passiveSummonContinuation` is false so value completion opens.
  assert.equal(
    isCompletionDismissed(passiveDismissed, {
      ...trailingSpaceCtx,
      mentionStart: 32,
      passiveSummonContinuation: false,
    }),
    false,
  );

  // Explicit Escape/Space dismissal still suppresses value/prose words on that same summon.
  const explicitDismissed = captureDismissedCompletion(trailingSpaceCtx);
  assert.equal(
    isCompletionDismissed(explicitDismissed, {
      ...trailingSpaceCtx,
      mentionStart: 32,
      passiveSummonContinuation: false,
    }),
    true,
  );
});
