const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  classifyVoiceDataChannelEvent,
  classifyVoiceSidebandEvent,
  createVoiceCallDiagnostics,
  extractVoiceTrackSettings,
  formatVoiceDiagnosticsSummary,
  sampleVoicePeerStats,
} = require("./voice-call-diagnostics.ts");

test("extractVoiceTrackSettings captures numeric/boolean audio flags and strips device identity", () => {
  const track = {
    id: "track-secret-id",
    label: "MacBook Pro Studio Microphone (Sensitive Device Name)",
    contentHint: "speech",
    getSettings() {
      return {
        deviceId: "device-uuid-should-never-appear",
        groupId: "group-uuid-should-never-appear",
        label: "USB Condenser Mic",
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        voiceIsolation: false,
        channelCount: 1,
        sampleRate: 48_000,
        sampleSize: 16,
        latency: 0.0125,
      };
    },
  };

  const settings = extractVoiceTrackSettings(track);
  assert.deepEqual(settings, {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    voiceIsolation: false,
    channelCount: 1,
    sampleRateHz: 48_000,
    sampleSizeBits: 16,
    latencyMs: 12.5,
    contentHint: "speech",
  });

  const serialized = JSON.stringify(settings);
  assert.equal(serialized.includes("device-uuid"), false);
  assert.equal(serialized.includes("group-uuid"), false);
  assert.equal(serialized.includes("MacBook"), false);
  assert.equal(serialized.includes("Condenser"), false);
});

test("extractVoiceTrackSettings preserves spec string echoCancellation modes without leaking arbitrary strings", () => {
  const allMode = extractVoiceTrackSettings({
    contentHint: "custom-hint",
    getSettings: () => ({ echoCancellation: "all", channelCount: 2 }),
  });
  assert.equal(allMode.echoCancellation, "all");
  assert.equal(allMode.contentHint, "other");

  const invalidMode = extractVoiceTrackSettings({
    contentHint: "",
    getSettings: () => ({ echoCancellation: "device-name-injection" }),
  });
  assert.equal(invalidMode.echoCancellation, null);
  assert.equal(invalidMode.contentHint, "none");
});

test("classifyVoiceDataChannelEvent extracts only closed-set event kinds and drops all text/payloads", () => {
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({
      type: "input_audio_buffer.speech_started",
      audio_start_ms: 4200,
      item_id: "item_secret_1",
    })),
    { kind: "dc_speech_started", tag: "datachannel" },
  );
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({
      type: "output_audio_buffer.cleared",
      response_id: "resp_1",
    })),
    { kind: "dc_output_audio_cleared", tag: "datachannel" },
  );
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({
      type: "response.cancelled",
      reason: "user barge-in transcript secret",
    })),
    { kind: "dc_response_cancelled", tag: "datachannel" },
  );
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({
      type: "turn.done",
      turn: { role: "user", transcript: "绝不能出现在诊断里的中文转写" },
    })),
    { kind: "dc_turn_done", tag: "user" },
  );
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({
      type: "error",
      error: { message: "sensitive error message" },
    })),
    { kind: "dc_error", tag: "datachannel" },
  );
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({
      type: "session.updated",
      session: { instructions: "secret system prompt" },
    })),
    { kind: "dc_other", tag: "datachannel" },
  );
  assert.equal(classifyVoiceDataChannelEvent("not-json"), null);
  assert.equal(classifyVoiceDataChannelEvent(new ArrayBuffer(8)), null);
});

test("sampleVoicePeerStats computes concealment deltas, jitter buffer delay, AEC metrics, and strips IPs", () => {
  const firstReport = new Map([
    ["in-1", {
      id: "in-1",
      type: "inbound-rtp",
      kind: "audio",
      packetsReceived: 100,
      packetsLost: 2,
      packetsDiscarded: 3,
      jitter: 0.015,
      audioLevel: 0.42,
      totalSamplesReceived: 48_000,
      concealedSamples: 960,
      silentConcealedSamples: 480,
      concealmentEvents: 1,
      insertedSamplesForDeceleration: 120,
      removedSamplesForAcceleration: 40,
      jitterBufferDelay: 1.8,
      jitterBufferEmittedCount: 60,
    }],
    ["out-1", {
      id: "out-1",
      type: "outbound-rtp",
      kind: "audio",
      packetsSent: 95,
      bytesSent: 14_200,
    }],
    ["rin-1", {
      id: "rin-1",
      type: "remote-inbound-rtp",
      kind: "audio",
      packetsLost: 1,
      jitter: 0.008,
      roundTripTime: 0.064,
    }],
    ["src-1", {
      id: "src-1",
      type: "media-source",
      kind: "audio",
      trackIdentifier: "mic-1",
      audioLevel: 0.05,
      totalAudioEnergy: 0.12345,
      echoReturnLoss: 14.56,
      echoReturnLossEnhancement: 18.25,
    }],
    ["transport-1", {
      id: "transport-1",
      type: "transport",
      selectedCandidatePairId: "pair-1",
    }],
    ["pair-1", {
      id: "pair-1",
      type: "candidate-pair",
      state: "succeeded",
      nominated: true,
      currentRoundTripTime: 0.058,
      localCandidateId: "cand-local",
      remoteCandidateId: "cand-remote",
    }],
    ["cand-local", {
      id: "cand-local",
      type: "local-candidate",
      candidateType: "srflx",
      address: "203.0.113.42",
      ip: "203.0.113.42",
      port: 54321,
    }],
    ["cand-remote", {
      id: "cand-remote",
      type: "remote-candidate",
      candidateType: "relay",
      address: "198.51.100.99",
      port: 3478,
    }],
  ]);

  const first = sampleVoicePeerStats({
    stats: firstReport,
    seq: 1,
    elapsedMs: 1_000,
    atMs: 10_000,
    localTrackId: "mic-1",
  });
  assert.equal(first.sample.inboundPacketsLost, 2);
  assert.equal(first.sample.inboundPacketsDiscarded, 3);
  assert.equal(first.sample.deltaInboundPacketsLost, null);
  assert.equal(first.sample.inboundJitterMs, 15);
  assert.equal(first.sample.jitterBufferDelayMs, 30);
  assert.equal(first.sample.concealmentRatio, 0.02);
  assert.equal(first.sample.echoReturnLossDb, 14.56);
  assert.equal(first.sample.echoReturnLossEnhancementDb, 18.25);
  assert.equal(first.sample.currentRttMs, 58);
  assert.equal(first.sample.localCandidateType, "srflx");
  assert.equal(first.sample.remoteCandidateType, "relay");

  const firstSerialized = JSON.stringify(first.sample);
  assert.equal(firstSerialized.includes("203.0.113.42"), false);
  assert.equal(firstSerialized.includes("198.51.100.99"), false);
  assert.equal(firstSerialized.includes("54321"), false);

  const secondReport = new Map([
    ...firstReport.entries(),
    ["in-1", {
      ...firstReport.get("in-1"),
      packetsReceived: 150,
      packetsLost: 5,
      jitter: 0.028,
      totalSamplesReceived: 96_000,
      concealedSamples: 5_760,
      silentConcealedSamples: 2_880,
      concealmentEvents: 3,
      jitterBufferDelay: 4.3,
      jitterBufferEmittedCount: 110,
    }],
  ]);

  const second = sampleVoicePeerStats({
    stats: secondReport,
    seq: 2,
    elapsedMs: 2_000,
    atMs: 11_000,
    localTrackId: "mic-1",
    previous: first.nextCounters,
  });
  assert.equal(second.sample.deltaInboundPacketsLost, 3);
  assert.equal(second.sample.deltaConcealedSamples, 4_800);
  assert.equal(second.sample.deltaSilentConcealedSamples, 2_400);
  assert.equal(second.sample.deltaConcealmentEvents, 2);
  assert.equal(second.sample.concealmentRatio, 0.1);
  assert.equal(second.sample.jitterBufferDelayMs, 50);
});

test("collector attaches to peer/audio without AudioContext, tracks lifecycle/barge-in/playback/disconnects, and enforces ring caps", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });

  const originalAudioContext = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    value: class ForbiddenAudioContext {
      constructor() {
        throw new Error("AudioContext must never be created by voice diagnostics");
      }
    },
  });
  t.after(() => {
    if (originalAudioContext) Object.defineProperty(globalThis, "AudioContext", originalAudioContext);
    else delete globalThis.AudioContext;
  });

  let clock = 1_000_000;
  const diag = createVoiceCallDiagnostics({
    sampleIntervalMs: 1_000,
    maxSamples: 2,
    maxEvents: 4,
    now: () => clock,
  });

  const peerListeners = new Map();
  const trackListeners = new Map();
  const audioListeners = new Map();
  let lost = 0;
  let concealed = 0;

  const pc = {
    connectionState: "connected",
    iceConnectionState: "connected",
    async getStats() {
      return new Map([
        ["in-1", {
          type: "inbound-rtp",
          kind: "audio",
          packetsReceived: 100,
          packetsLost: lost,
          jitter: 0.012,
          totalSamplesReceived: 48_000,
          concealedSamples: concealed,
          silentConcealedSamples: concealed,
          concealmentEvents: concealed > 0 ? 1 : 0,
        }],
        ["src-1", {
          type: "media-source",
          kind: "audio",
          trackIdentifier: "mic-1",
          audioLevel: 0.1,
          echoReturnLoss: 12.0,
          echoReturnLossEnhancement: 15.0,
        }],
      ]);
    },
    addEventListener(type, fn) { peerListeners.set(type, fn); },
    removeEventListener(type) { peerListeners.delete(type); },
  };

  const track = {
    id: "mic-1",
    label: "Private Mic Hardware Name",
    contentHint: "speech",
    getSettings: () => ({
      deviceId: "secret-device",
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
      sampleRate: 48_000,
    }),
    addEventListener(type, fn) { trackListeners.set(type, fn); },
    removeEventListener(type) { trackListeners.delete(type); },
  };

  const audioEl = {
    addEventListener(type, fn) { audioListeners.set(type, fn); },
    removeEventListener(type) { audioListeners.delete(type); },
  };

  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  let notifications = 0;
  diag.subscribe(() => { notifications += 1; });

  const detachPeer = diag.attachPeerConnection(pc, track);
  const detachAudio = diag.attachRemoteAudio(audioEl);
  await flush();

  clock += 1_000;
  lost = 4;
  concealed = 1_920;
  t.mock.timers.tick(1_000);
  await flush();

  clock += 1_000;
  t.mock.timers.tick(1_000);
  await flush();

  clock += 500;
  // Initial pre-playback waiting does not count as mid-call rebuffer.
  audioListeners.get("waiting")();
  audioListeners.get("playing")();
  // Mid-playback waiting counts as rebuffer.
  audioListeners.get("waiting")();
  diag.recordDataChannelEvent(JSON.stringify({
    type: "input_audio_buffer.speech_started",
    transcript: "SECRET_TRANSCRIPT_TEXT",
  }));
  diag.recordEvent("delegation_dispatched", { tag: "sideband" });
  diag.recordEvent("agent_reply_speech_sent", { tag: "speakable", value: 120 });
  diag.recordSidebandEvent("assistant_done");
  pc.connectionState = "disconnected";
  peerListeners.get("connectionstatechange")();

  const snapshot = diag.getSnapshot();
  assert.equal(snapshot.samples.length, 2);
  assert.equal(snapshot.summary.sampleCount, 3);
  assert.equal(snapshot.summary.droppedSamples, 1);
  assert.equal(snapshot.events.length, 4);
  assert.equal(snapshot.summary.droppedEvents, 5);
  assert.equal(snapshot.summary.totalInboundPacketsLost, 4);
  assert.equal(snapshot.summary.totalConcealedSamples, 1_920);
  assert.equal(snapshot.summary.audioWaitingCount, 2);
  assert.equal(snapshot.summary.audioRebufferCount, 1);
  assert.equal(snapshot.summary.speechStartedCount, 1);
  assert.equal(snapshot.summary.delegationCount, 1);
  assert.equal(snapshot.summary.proactiveSpeechCount, 1);
  assert.equal(snapshot.summary.disconnectCount, 1);
  assert.equal(snapshot.summary.firstDisconnectElapsedMs, 2_500);
  assert.ok(notifications > 0);

  const summaryText = formatVoiceDiagnosticsSummary(snapshot);
  assert.match(summaryText, /aec=true/);
  assert.match(summaryText, /lost=4/);
  assert.match(summaryText, /rebuffer=1/);
  assert.match(summaryText, /waiting=2/);
  assert.match(summaryText, /disconnects=1/);

  const fullSerialized = JSON.stringify(snapshot) + "\n" + summaryText;
  assert.equal(fullSerialized.includes("SECRET_TRANSCRIPT_TEXT"), false);
  assert.equal(fullSerialized.includes("Private Mic"), false);
  assert.equal(fullSerialized.includes("secret-device"), false);

  detachPeer();
  detachAudio();
  diag.dispose();
  assert.equal(peerListeners.size, 0);
  assert.equal(trackListeners.size, 0);
  assert.equal(audioListeners.size, 0);
});

test("classifyVoiceSidebandEvent maps known sideband kinds and ignores unknown ones", () => {
  assert.equal(classifyVoiceSidebandEvent("user_done"), "sideband_user_done");
  assert.equal(classifyVoiceSidebandEvent("assistant_done"), "sideband_assistant_done");
  assert.equal(classifyVoiceSidebandEvent("delegation"), "sideband_delegation");
  assert.equal(classifyVoiceSidebandEvent("closed"), "sideband_closed");
  assert.equal(classifyVoiceSidebandEvent("unknown_kind"), null);
});
