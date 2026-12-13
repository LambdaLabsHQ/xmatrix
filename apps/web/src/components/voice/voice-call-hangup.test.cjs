const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS,
  VOICE_HANGUP_MAX_WAIT_MS,
  VOICE_HANGUP_MIN_SETTLE_MS,
  VOICE_HANGUP_SILENCE_TAIL_MS,
  createVoiceAutoHangupController,
} = require("./voice-call-hangup.ts");

function createMockHangupHarness(t, enableTimers = true) {
  if (enableTimers) {
    t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  }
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

  ctrl.recordOutputAudioStarted();
  assert.equal(ctrl.arm(), true);
  assert.equal(ctrl.arm(), false, "second arm while armed is ignored");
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
  assert.equal(ctrl.arm(), false);
});

test("auto-hangup controller waits for initial speech grace, then drains if farewell audio begins", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.arm({ expectSpeech: true });
  t.mock.timers.tick(600);
  assert.equal(state.hangupCount, 0);

  for (let i = 0; i < 4; i += 1) {
    ctrl.recordRemoteAudioLevel(0.09);
    t.mock.timers.tick(200);
  }
  ctrl.recordRemoteAudioLevel(0.07);
  t.mock.timers.tick(300);
  assert.equal(state.hangupCount, 0);

  ctrl.recordRemoteAudioLevel(0.0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller hangs up promptly when speech already played during dispatch or expectSpeech is false", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  // Farewell finished playing during append_speech roundtrip before arm() ran.
  const speechSentAt = Date.now();
  t.mock.timers.tick(200);
  ctrl.recordOutputAudioStarted();
  t.mock.timers.tick(300);
  ctrl.recordOutputAudioStopped();
  t.mock.timers.tick(100);

  ctrl.arm({ expectSpeech: true, speechSentAt });
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller skips speech grace when expectSpeech is false and respects initialSpeechGraceMs when silent", (t) => {
  const immediate = createMockHangupHarness(t);
  immediate.ctrl.arm({ expectSpeech: false });
  t.mock.timers.tick(VOICE_HANGUP_MIN_SETTLE_MS - 100);
  assert.equal(immediate.state.hangupCount, 0);
  t.mock.timers.tick(100);
  assert.equal(immediate.state.hangupCount, 1);

  const silent = createMockHangupHarness(t, false);
  silent.ctrl.arm({ expectSpeech: true });
  t.mock.timers.tick(VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS - 100);
  assert.equal(silent.state.hangupCount, 0);
  t.mock.timers.tick(100);
  assert.equal(silent.state.hangupCount, 1);
});

test("auto-hangup controller cancels on user barge-in and ignores delayed transcription within grace", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.recordOutputAudioStarted();
  ctrl.arm();

  // Delayed Whisper user_done within grace must not self-cancel.
  t.mock.timers.tick(500);
  ctrl.recordUserTranscript();
  assert.equal(ctrl.isArmed(), true);

  // User actively barges in ("Wait, one more thing!").
  ctrl.recordUserSpeechStarted();
  assert.equal(ctrl.isArmed(), false);
  assert.deepEqual(state.cancelled, ["user_speech_started"]);

  ctrl.recordOutputAudioStopped();
  t.mock.timers.tick(3_000);
  assert.equal(state.hangupCount, 0, "cancelled hangup must never fire");

  // Re-arming later works cleanly.
  assert.equal(ctrl.arm({ expectSpeech: false }), true);
  t.mock.timers.tick(VOICE_HANGUP_MIN_SETTLE_MS + VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller enforces maxWaitMs hard bound even if output audio never reports stopped", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.recordOutputAudioStarted();
  ctrl.arm();
  t.mock.timers.tick(VOICE_HANGUP_MAX_WAIT_MS - 100);
  assert.equal(state.hangupCount, 0);
  t.mock.timers.tick(100);
  assert.equal(state.hangupCount, 1);
});
