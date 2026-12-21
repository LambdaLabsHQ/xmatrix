const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS,
  VOICE_HANGUP_MAX_WAIT_MS,
  VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS,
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

function assertHangsUpAfterSilenceTail(t, ctrl, state) {
  ctrl.recordRemoteAudioLevel(0.0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS - 150);
  assert.equal(state.hangupCount, 0);
  t.mock.timers.tick(200);
  assert.equal(state.hangupCount, 1);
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

test("auto-hangup controller survives mid-sentence pauses until assistant_done, then drains cleanly", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.arm({ expectSpeech: true });
  t.mock.timers.tick(600);
  assert.equal(state.hangupCount, 0);

  // First clause plays.
  for (let i = 0; i < 4; i += 1) {
    ctrl.recordRemoteAudioLevel(0.09);
    t.mock.timers.tick(200);
  }

  // Natural mid-sentence pause longer than silenceTailMs must NOT clip before assistant_done.
  ctrl.recordRemoteAudioLevel(0.0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS + 400);
  assert.equal(state.hangupCount, 0, "must not cut off speaker during a mid-sentence pause");

  // Second clause ("拜拜！") plays, then sideband reports assistant_done.
  ctrl.recordRemoteAudioLevel(0.08);
  t.mock.timers.tick(300);
  ctrl.recordRemoteAudioLevel(0.08);
  ctrl.recordAssistantDone();
  assertHangsUpAfterSilenceTail(t, ctrl, state);
});

test("auto-hangup controller falls back to midSpeechSilenceTailMs if assistant_done never arrives", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.arm({ expectSpeech: true });
  ctrl.recordRemoteAudioLevel(0.09);
  t.mock.timers.tick(VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS - 100);
  assert.equal(state.hangupCount, 0);
  t.mock.timers.tick(100);
  assert.equal(state.hangupCount, 1);
});

test("auto-hangup controller does not clip a short farewell when assistant_done arrives before WebRTC audio", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  ctrl.arm({ expectSpeech: true });
  t.mock.timers.tick(500);

  // Sideband assistant_done arrives first; audio begins 300ms later in the jitter buffer.
  ctrl.recordAssistantDone();
  t.mock.timers.tick(300);
  assert.equal(state.hangupCount, 0, "must anchor a full drain beat after early assistant_done");

  ctrl.recordRemoteAudioLevel(0.11);
  t.mock.timers.tick(400);
  ctrl.recordRemoteAudioLevel(0.11);
  assert.equal(state.hangupCount, 0);
  assertHangsUpAfterSilenceTail(t, ctrl, state);
});

test("auto-hangup controller skips arming if the user spoke while farewell speech was dispatching", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  const speechSentAt = Date.now();
  t.mock.timers.tick(150);
  ctrl.recordUserSpeechStarted();
  t.mock.timers.tick(100);

  assert.equal(ctrl.arm({ expectSpeech: true, speechSentAt }), false);
  t.mock.timers.tick(VOICE_HANGUP_MAX_WAIT_MS);
  assert.equal(state.hangupCount, 0);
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

test("auto-hangup controller cancels when reply signal aborts (new handoff) and respects replyReceivedAt barge-in before speechSentAt", (t) => {
  const { ctrl, state } = createMockHangupHarness(t);

  // 1. User barges in between receipt arrival (`replyReceivedAt`) and later `speechSentAt`.
  const replyReceivedAt = Date.now();
  t.mock.timers.tick(150);
  ctrl.recordUserSpeechStarted();
  t.mock.timers.tick(250);
  const speechSentAt = Date.now();
  assert.equal(
    ctrl.arm({ expectSpeech: true, replyReceivedAt, speechSentAt }),
    false,
    "barge-in between replyReceivedAt and speechSentAt must block arming",
  );
  t.mock.timers.tick(VOICE_HANGUP_MAX_WAIT_MS);
  assert.equal(state.hangupCount, 0);

  // 2. Already-aborted signal refuses arming; aborting signal after arming cancels hangup without speech_started.
  const aborted = new AbortController();
  aborted.abort();
  assert.equal(ctrl.arm({ expectSpeech: false, signal: aborted.signal }), false);

  const live = new AbortController();
  assert.equal(ctrl.arm({ expectSpeech: true, signal: live.signal }), true);
  assert.equal(ctrl.isArmed(), true);

  // Delayed user transcript within grace still does not self-cancel.
  t.mock.timers.tick(400);
  ctrl.recordUserTranscript();
  assert.equal(ctrl.isArmed(), true);

  // New handoff aborts the old reply's signal -> hangup cancels immediately.
  live.abort();
  assert.equal(ctrl.isArmed(), false);
  assert.deepEqual(state.cancelled, ["signal_aborted"]);
  t.mock.timers.tick(VOICE_HANGUP_MAX_WAIT_MS);
  assert.equal(state.hangupCount, 0, "aborted reply must never hang up after a new handoff");
});
