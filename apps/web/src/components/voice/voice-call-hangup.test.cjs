const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS,
  VOICE_HANGUP_MAX_WAIT_MS,
  VOICE_HANGUP_MIN_SETTLE_MS,
  VOICE_HANGUP_SILENCE_TAIL_MS,
  createVoiceAutoHangupController,
  isDelegatedHangupText,
  shouldAutoHangupAfterFarewellExchange,
} = require("./voice-call-hangup.ts");

test("isDelegatedHangupText accepts short explicit hangup delegations and rejects feature tasks, questions, and negations", () => {
  for (const ok of [
    "挂电话",
    "挂断电话",
    "帮用户挂断通话",
    "结束通话吧",
    "把电话挂了",
    "hang up",
    "end the call",
    "Please disconnect this voice call now.",
    "電話を切る",
    "전화 끊기",
  ]) {
    assert.equal(isDelegatedHangupText(ok), true, `expected delegation hangup match for: ${ok}`);
  }

  for (const reject of [
    "帮我给语音助手加一个可以自己挂电话的功能",
    "add a hang up feature to our voice assistant",
    "能不能挂电话？",
    "先别挂电话",
    "don't hang up yet",
    "结束当前任务",
  ]) {
    assert.equal(isDelegatedHangupText(reject), false, `expected delegation rejection for: ${reject}`);
  }
});

test("shouldAutoHangupAfterFarewellExchange triggers on mutual farewells and explicit hangup requests without false positives", () => {
  const positives = [
    ["就到这里，拜拜", "好的，拜拜！"],
    ["行，先这样吧，拜拜！", "好嘞，下次见，拜拜。"],
    ["没事了，晚安", "晚安，早点休息！"],
    ["好的谢谢，挂电话吧", "好的"],
    ["可以挂电话了", "好嘞，挂啦！"],
    ["That's all for now, bye!", "Sounds good, talk later!"],
    ["OK, you can hang up now", "Sure, goodbye!"],
    ["じゃあね、バイバイ", "バイバイ、またね！"],
    ["이만 끊을게요", "네, 안녕히 계세요!"],
  ];
  for (const [userText, assistantText] of positives) {
    assert.equal(
      shouldAutoHangupAfterFarewellExchange(userText, assistantText),
      true,
      `expected auto-hangup for user="${userText}" assistant="${assistantText}"`,
    );
  }

  const negatives = [
    // Non-farewell discussion wrap-up where assistant does not say goodbye.
    ["那这个方案先这样吧", "好的，那就先按这个方案保留。"],
    // Reported speech mentioning goodbye.
    ["我刚才跟客户说拜拜了", "明白，那接下来聊什么？"],
    ["我刚才跟客户说拜拜了", "好的，拜拜。"],
    // User question or negation or continuation.
    ["你现在可以自己挂电话吗？", "可以的，拜拜。"],
    ["先别挂电话", "好的，我还在。"],
    ["拜拜，哦等等还有一件事", "好的，你说。"],
    ["Wait, don't hang up", "Sure, I'm here."],
    // Assistant asks a follow-up question or defers ending.
    ["就到这里，拜拜", "好的，不过还有一个待审批需要确认，要现在看吗？"],
    ["就到这里，拜拜", "等等，还有一件事没同步。"],
    ["That's all, bye", "Before you go, anything else I can help you with?"],
    // Feature request mentioning hangup.
    ["我想给语音助手加一个自己挂电话的功能", "好的，我来帮你实现。"],
  ];
  for (const [userText, assistantText] of negatives) {
    assert.equal(
      shouldAutoHangupAfterFarewellExchange(userText, assistantText),
      false,
      `expected NO auto-hangup for user="${userText}" assistant="${assistantText}"`,
    );
  }
});

function createMockHangupHarness(t) {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const state = { armedCount: 0, hangupCount: 0, cancelled: [] };
  const ctrl = createVoiceAutoHangupController({
    onArmed: () => { state.armedCount += 1; },
    onCancelled: (reason) => { state.cancelled.push(reason); },
    onHangup: () => { state.hangupCount += 1; },
  });
  t.after(() => ctrl.dispose());
  return { ctrl, state };
}

test("auto-hangup controller waits for assistant farewell audio to finish draining before hanging up", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  // Model emits [[end_call]] while speaking its goodbye.
  ctrl.recordOutputAudioStarted();
  assert.equal(ctrl.arm("directive"), true);
  assert.equal(ctrl.arm("farewell_fallback"), false, "second arm while armed is ignored");
  assert.equal(state.armedCount, 1);

  // While output audio buffer is active, never hang up.
  t.mock.timers.tick(2_000);
  assert.equal(state.hangupCount, 0);

  // Server finishes streaming audio, remote WebRTC audio continues briefly, then falls silent.
  ctrl.recordOutputAudioStopped();
  ctrl.recordRemoteAudioLevel(0.12);
  t.mock.timers.tick(300);
  assert.equal(state.hangupCount, 0, "must not clip farewell while silence tail is still draining");

  ctrl.recordRemoteAudioLevel(0.0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(state.hangupCount, 1);

  // Idempotent after hangup executed.
  t.mock.timers.tick(1_000);
  assert.equal(state.hangupCount, 1);
  assert.equal(ctrl.arm("directive"), false);
});

test("auto-hangup controller waits for initial speech grace on silent directive, then drains if farewell begins", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.arm("directive");
  t.mock.timers.tick(600);
  assert.equal(state.hangupCount, 0);

  // Assistant begins saying goodbye 600ms after issuing [[end_call]] with active 100ms remote audio ticks.
  for (let i = 0; i < 4; i += 1) {
    ctrl.recordRemoteAudioLevel(0.09);
    t.mock.timers.tick(200);
  }
  ctrl.recordRemoteAudioLevel(0.07);
  t.mock.timers.tick(300);
  assert.equal(state.hangupCount, 0);

  // Audio drops silent and drains completely.
  ctrl.recordRemoteAudioLevel(0.0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller hangs up cleanly after initialSpeechGraceMs when directive has no spoken audio", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.arm("directive");
  t.mock.timers.tick(VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS - 100);
  assert.equal(state.hangupCount, 0);
  t.mock.timers.tick(100);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller cancels on user barge-in and ignores delayed transcription of the farewell itself", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.recordOutputAudioStarted();
  ctrl.arm("directive");

  // Delayed Whisper user_done for the utterance that triggered hangup arrives 500ms later.
  t.mock.timers.tick(500);
  ctrl.recordUserTranscript("没别的事了，那就先这样");
  assert.equal(ctrl.isArmed(), true, "delayed user_done within grace must not self-cancel");

  // User actively barges in ("Wait, one more thing!").
  ctrl.recordUserSpeechStarted();
  assert.equal(ctrl.isArmed(), false);
  assert.deepEqual(state.cancelled, ["user_speech_started"]);

  ctrl.recordOutputAudioStopped();
  t.mock.timers.tick(2_000);
  assert.equal(state.hangupCount, 0, "cancelled hangup must never fire");

  // Later in the call, farewell fallback arms cleanly and executes after settle + silence.
  assert.equal(ctrl.arm("farewell_fallback"), true);
  t.mock.timers.tick(VOICE_HANGUP_MIN_SETTLE_MS + VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller enforces maxWaitMs hard bound even if output audio never reports stopped", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.recordOutputAudioStarted();
  ctrl.arm("directive");
  t.mock.timers.tick(VOICE_HANGUP_MAX_WAIT_MS - 100);
  assert.equal(state.hangupCount, 0);
  t.mock.timers.tick(100);
  assert.equal(state.hangupCount, 1);
});
