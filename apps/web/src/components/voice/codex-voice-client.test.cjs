const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { CodexVoiceSession, sendVoiceMessageToChannel } = require("./codex-voice-client.ts");

function installGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value,
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  });
}

async function startVoiceSession(t, { playTurns = false, mic = 0.1 } = {}) {
  const actions = [];
  const capturedConstraints = [];
  const audioElements = [];
  const sentDataChannelFrames = [];
  let createdDataChannel = null;
  let audioContextCreated = false;
  let pollCount = 0;

  const localTrack = {
    id: "mic-track-1",
    enabled: true,
    muted: false,
    readyState: "live",
    contentHint: "",
    stop() {
      this.readyState = "ended";
    },
  };
  const localStream = {
    getAudioTracks: () => [localTrack],
    getTracks: () => [localTrack],
  };

  installGlobal(t, "AudioContext", class ForbiddenAudioContext {
    constructor() {
      audioContextCreated = true;
      throw new Error("CodexVoiceSession must not create AudioContext on the capture stream");
    }
  });

  installGlobal(t, "document", {
    createElement(tag) {
      assert.equal(tag, "audio");
      const el = {
        tagName: "AUDIO",
        autoplay: false,
        muted: true,
        volume: 0,
        dataset: {},
        attributes: {},
        style: {},
        srcObject: null,
        setAttribute(k, v) {
          this.attributes[k] = v;
        },
        addEventListener() {},
        removeEventListener() {},
        play: async () => {},
        pause() {},
        remove() {},
      };
      audioElements.push(el);
      return el;
    },
    body: {
      appendChild() {},
    },
  });

  installGlobal(t, "navigator", {
    mediaDevices: {
      async getUserMedia(constraints) {
        capturedConstraints.push(constraints);
        return localStream;
      },
    },
  });

  installGlobal(t, "RTCPeerConnection", class FakePeerConnection {
    constructor() {
      this.iceGatheringState = "complete";
      this.connectionState = "connected";
      this.iceConnectionState = "connected";
      this.localDescription = null;
      this.remoteDescription = null;
      this.tracks = [];
      this.ondatachannel = null;
      this.ontrack = null;
    }
    addTrack(track, stream) {
      this.tracks.push({ track, stream });
    }
    createDataChannel(label) {
      createdDataChannel = {
        label,
        readyState: "open",
        onmessage: null,
        addEventListener() {},
        removeEventListener() {},
        send(payload) {
          sentDataChannelFrames.push(JSON.parse(payload));
        },
        close() {
          this.readyState = "closed";
        },
      };
      return createdDataChannel;
    }
    async createOffer() {
      return { type: "offer", sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" };
    }
    async setLocalDescription(desc) {
      this.localDescription = desc;
    }
    async setRemoteDescription(desc) {
      this.remoteDescription = desc;
    }
    addEventListener() {}
    removeEventListener() {}
    async getStats() {
      return new Map([
        [
          "src-1",
          {
            type: "media-source",
            kind: "audio",
            trackIdentifier: "mic-track-1",
            audioLevel: mic,
          },
        ],
      ]);
    }
    close() {
      this.connectionState = "closed";
    }
  });

  let resolveSecondPoll;
  const secondPollReady = new Promise((resolve) => {
    resolveSecondPoll = resolve;
  });

  const actionResults = new Map();
  let controlSeq = 0;

  installGlobal(t, "fetch", async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const urlStr = String(url);
    if (method === "POST" && urlStr.endsWith("/voice/codex/actions")) {
      const body = JSON.parse(init.body);
      actions.push(body);
      controlSeq += 1;
      const controlId = `ctrl-${controlSeq}`;
      if (body.action === "start") {
        actionResults.set(controlId, {
          status: "ready",
          sdpAnswer: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
        });
      } else if (body.action === "poll_events") {
        pollCount += 1;
        if (!playTurns) {
          actionResults.set(controlId, { status: "running" });
        } else if (pollCount === 1) {
          actionResults.set(controlId, {
            status: "events",
            nextSeq: 2,
            events: [
              { seq: 1, kind: "assistant_done", text: "好的，我来帮你看。" },
              { seq: 2, kind: "user_done", text: "帮我检查一下进度" },
            ],
          });
        } else {
          resolveSecondPoll();
          actionResults.set(controlId, {
            status: "events",
            nextSeq: 2,
            events: [{ seq: 3, kind: "closed", text: "done" }],
          });
        }
      } else {
        actionResults.set(controlId, { status: "ok" });
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        async json() {
          return { controlId };
        },
        async text() {
          return JSON.stringify({ controlId });
        },
      };
    }

    if (method === "GET" && urlStr.includes("/voice/codex/actions/")) {
      const controlId = urlStr.split("/").pop();
      const payload = actionResults.get(controlId) ?? { status: "ok" };
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        async json() {
          return payload;
        },
        async text() {
          return JSON.stringify(payload);
        },
      };
    }

    throw new Error(`Unexpected fetch: ${method} ${urlStr}`);
  });

  const transcripts = [];
  const assistantTexts = [];
  const states = [];
  const voiceActivities = [];

  const session = new CodexVoiceSession({
    spaceId: "space-1",
    machineId: "machine-1",
    machineName: "Mac",
    token: "tok-1",
    callbacks: {
      onStateChange(state, detail) {
        states.push({ state, detail });
      },
      onMicrophoneLevel() {},
      onVoiceActivity(kind) {
        voiceActivities.push(kind);
      },
      onTranscript(entry) {
        transcripts.push(entry);
      },
      onAssistantText(text) {
        assistantTexts.push(text);
      },
      onDelegation() {},
    },
  });

  await session.start({ voice: "cove" });

  t.after(() => session.stop({ notifyRemote: false }));
  return {
    session, actions, createdDataChannel, sentDataChannelFrames, capturedConstraints, audioElements,
    localTrack, audioContextCreated, secondPollReady, assistantTexts, transcripts, states, voiceActivities,
  };
}

test("CodexVoiceSession captures mono speech without AudioContext, keeps remote audio active for AEC, and emits transcripts strictly once from sideband", async (t) => {
  const {
    session, createdDataChannel, sentDataChannelFrames, capturedConstraints, audioElements,
    localTrack, audioContextCreated, secondPollReady, assistantTexts, transcripts, states, voiceActivities,
  } = await startVoiceSession(t, { playTurns: true });

  // Verify mono speech-optimized capture constraints and active hidden <audio> sink.
  assert.equal(audioContextCreated, false);
  assert.deepEqual(capturedConstraints, [
    {
      audio: {
        channelCount: { ideal: 1 },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    },
  ]);
  assert.equal(localTrack.contentHint, "speech");
  assert.equal(audioElements.length, 1);
  assert.notEqual(audioElements[0].style.display, "none");
  assert.equal(audioElements[0].muted, false);
  assert.equal(audioElements[0].volume, 1);

  // Deliver the exact same turns on the WebRTC oai-events DataChannel as well.
  createdDataChannel.onmessage({
    data: JSON.stringify({
      type: "turn.done",
      turn: { role: "assistant", transcript: "好的，我来帮你看。" },
    }),
  });
  createdDataChannel.onmessage({
    data: JSON.stringify({
      type: "turn.done",
      turn: { role: "user", transcript: "帮我检查一下进度" },
    }),
  });

  // Outbound commentary context still uses the low-latency DataChannel once server events are seen.
  await session.appendContext("developer", "viewport synced");
  assert.equal(sentDataChannelFrames.length, 1);
  assert.equal(sentDataChannelFrames[0].type, "session.context.append");
  assert.equal(sentDataChannelFrames[0].channel, "commentary");

  // DataChannel transport errors and audio activity signals are surfaced without duplicating turns.
  createdDataChannel.onmessage({
    data: JSON.stringify({ type: "output_audio_buffer.started" }),
  });
  createdDataChannel.onmessage({
    data: JSON.stringify({ type: "output_audio_buffer.stopped" }),
  });
  createdDataChannel.onmessage({
    data: JSON.stringify({ type: "input_audio_buffer.speech_started" }),
  });
  createdDataChannel.onmessage({
    data: JSON.stringify({ type: "error", error: { message: "transient dc warning" } }),
  });

  await secondPollReady;
  await new Promise((resolve) => setTimeout(resolve, 20));
  await session.stop({ notifyRemote: false });

  // Each spoken turn must be emitted strictly once (no DataChannel + sideband duplication).
  assert.deepEqual(assistantTexts, ["好的，我来帮你看。"]);
  assert.deepEqual(
    transcripts.filter((entry) => entry.role === "user").map((entry) => entry.text),
    ["帮我检查一下进度"],
  );
  assert.deepEqual(
    transcripts.filter((entry) => entry.role === "system").map((entry) => entry.text),
    ["transient dc warning"],
  );
  assert.deepEqual(voiceActivities, [
    "output_audio_started",
    "output_audio_stopped",
    "speech_started",
  ]);
  assert.ok(states.some((s) => s.state === "live"));
});

async function advanceCall(t, ms) {
  // Let the real microphone meter consume each getStats sample between clock ticks.
  for (let elapsed = 0; elapsed < ms; elapsed += 100) {
    t.mock.timers.tick(100);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test("steady mic energy cannot starve the greeting or fast-track an optional announcement", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });
  const { session, actions } = await startVoiceSession(t);
  await advanceCall(t, 300);
  const opening = session.speakProactively("Hello", undefined, "opening_greeting_sent");
  await advanceCall(t, 3_000);
  assert.deepEqual(actions.filter((a) => a.action === "append_speech").map((a) => a.text), ["Hello"]);
  assert.equal(typeof await opening, "number");

  const update = session.speakProactively("Optional update");
  await advanceCall(t, 16_000);
  assert.equal(await update, null);
  assert.equal(actions.filter((a) => a.action === "append_speech").length, 1);
});

for (const event of [
  { type: "input_transcript.added", item: { text: "What" } },
  { type: "turn.created", turn: { role: "user" } },
  { type: "input_audio_buffer.speech_started" },
]) {
  test(`${event.type} at pickup cancels the greeting before the first completed transcript`, async (t) => {
    t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });
    const { session, actions, createdDataChannel, sentDataChannelFrames } = await startVoiceSession(t);
    const opening = session.speakProactively("Hello", undefined, "opening_greeting_sent");
    await advanceCall(t, 100);
    createdDataChannel.onmessage({ data: JSON.stringify(event) });
    await advanceCall(t, 3_000);
    assert.equal(await opening, null);
    assert.deepEqual(sentDataChannelFrames, []);
    assert.equal(actions.some((a) => a.action === "append_speech"), false);
    assert.ok(session.getDiagnostics().events.some((e) => e.kind === "opening_greeting_skipped"));
  });
}

async function openQuietCall(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });
  const call = await startVoiceSession(t, { mic: 0 });
  const opening = call.session.speakProactively("Hello", undefined, "opening_greeting_sent");
  await advanceCall(t, 1_100);
  assert.equal(typeof await opening, "number");
  const emit = (data) => call.createdDataChannel.onmessage({ data: JSON.stringify(data) });
  return { ...call, emit };
}

test("an acknowledged but silent opening gets one bounded follow-up, never a retry loop", async (t) => {
  const { actions, emit, sentDataChannelFrames } = await openQuietCall(t);
  const acknowledge = () => emit({ type: "session.context.appended" });
  acknowledge();
  await advanceCall(t, 2_000);
  assert.deepEqual(sentDataChannelFrames, []);
  await advanceCall(t, 3_000);
  assert.deepEqual(sentDataChannelFrames.map((frame) => frame.channel), ["speakable"]);
  acknowledge();
  await advanceCall(t, 10_000);
  assert.equal(sentDataChannelFrames.length, 1);
  assert.equal(actions.filter((a) => a.action === "append_speech").length, 1);
});

for (const interruption of ["user", "assistant", "hangup", "no receipt", "other context"]) {
  test(`opening recovery stays silent after ${interruption}`, async (t) => {
    const { session, emit, sentDataChannelFrames } = await openQuietCall(t);
    emit({ type: interruption === "no receipt" ? "response.done" : "session.context.appended" });
    if (interruption === "other context") {
      await session.appendContext("developer", "New context");
      assert.equal(sentDataChannelFrames.shift()?.channel, "commentary");
      emit({ type: "session.context.appended" });
    }
    if (interruption === "hangup") await session.stop({ notifyRemote: false });
    if (interruption === "user" || interruption === "assistant") {
      emit({ type: "turn.created", turn: { role: interruption } });
    }
    await advanceCall(t, 6_000);
    assert.deepEqual(sentDataChannelFrames, []);
  });
}

test("handoffs stay silent and a long Chinese result triggers one spoken turn, even over the context byte limit", async () => {
  const session = new CodexVoiceSession({
    spaceId: "space", machineId: "machine", token: "test", callbacks: { onMicrophoneLevel() {}, onStateChange() {} },
  });
  const frames = [];
  session.dc = { readyState: "open", send(raw) { frames.push(JSON.parse(raw)); }, close() {} };
  session.handleServerEvent(JSON.stringify({ type: "response.done" }));
  try {
    for (const id of ["a", "b", "c"]) session.sendDelegationResult(id, "正在处理");
    assert.deepEqual(frames.map((f) => f.channel), Array(3).fill("commentary"));
    frames.length = 0;
    const text = "我来检查一下语音连读，测试时请保持自然语速。".repeat(14);
    const dispatchedAt = await session.speakProactively(text);
    assert.equal(typeof dispatchedAt, "number");
    assert.equal(frames.filter((f) => f.channel === "speakable").length, 1);
    assert.equal(frames.at(-1).channel, "speakable");
    assert.equal(frames.slice(0, -1).map((f) => f.content[0].text).join(""), text);
    assert.ok(frames.every((f) => Buffer.byteLength(f.content[0].text) <= 480));
    frames.length = 0;
    const task = new AbortController();
    const pending = session.speakProactively("旧结果", task.signal);
    task.abort();
    assert.equal(await pending, null);
    assert.deepEqual(frames, []);
  } finally {
    await session.stop({ notifyRemote: false });
  }
});

test("a live ICE connection waits briefly for session.started, then greets on the direct channel once", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });
  const { session, actions, createdDataChannel, sentDataChannelFrames } = await startVoiceSession(t, { mic: 0 });
  const opening = session.speakProactively("Hi Lina", undefined, "opening_greeting_sent");
  await advanceCall(t, 500);
  createdDataChannel.onmessage({ data: JSON.stringify({ type: "session.started" }) });
  await advanceCall(t, 100);
  assert.deepEqual(sentDataChannelFrames.map(f => [f.channel, f.content[0].text]), [["speakable", "Hi Lina"]]);
  assert.equal(typeof await opening, "number");
  assert.equal(actions.some(a => a.action === "append_speech"), false);
  assert.equal(session.appendSilentContext("Bob wrote a new block"), true);
  createdDataChannel.onmessage({ data: JSON.stringify({ type: "session.context.appended" }) });
  await advanceCall(t, 7_000);
  assert.deepEqual(sentDataChannelFrames.map(f => f.channel), ["speakable", "commentary"]);
});

test("a late opening receipt still leaves three quiet seconds within the recovery window", async (t) => {
  const { emit, sentDataChannelFrames } = await openQuietCall(t);
  await advanceCall(t, 2_000);
  emit({ type: "session.context.appended" });
  await advanceCall(t, 2_900);
  assert.deepEqual(sentDataChannelFrames, []);
  await advanceCall(t, 500);
  assert.deepEqual(sentDataChannelFrames.map(f => f.channel), ["speakable"]);
});


test("sendVoiceMessageToChannel sends top-level clientMessageId and voiceHandoff payload to POST /messages", async (t) => {
  const requests = [];
  installGlobal(t, "fetch", async (url, init = {}) => {
    requests.push({
      url: String(url),
      method: init.method,
      body: JSON.parse(String(init.body)),
    });
    return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      async json() {
        return { message: { messageId: "11111111-1111-4111-8111-111111111111", entityVersion: 1 } };
      },
      async text() {
        return JSON.stringify({ message: { messageId: "11111111-1111-4111-8111-111111111111", entityVersion: 1 } });
      },
    };
  });

  const payload = {
    body: "@codex\n\n查一下空间动态",
    launch: true,
    clientMessageId: "11111111-1111-4111-8111-111111111111",
    voiceHandoff: {
      callId: "call-1",
      voiceBlockId: "vb-1",
      previousHandoffId: "00000000-0000-4000-8000-000000000000",
      surface: { kind: "page", id: "p-1" },
    },
  };
  const result = await sendVoiceMessageToChannel({ channelId: "ch-1", token: "tok-1", ...payload });
  assert.equal(result.messageId, payload.clientMessageId);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "/api/xmatrix/channels/ch-1/messages");
  assert.equal(requests[0].method, "POST");
  assert.deepEqual(requests[0].body, payload);
});

test("notifies remote stop and closes local media if setRemoteDescription fails after ready", async (t) => {
  const actions = [];
  const states = [];
  let trackStopped = false;
  let pcClosed = false;

  installGlobal(t, "document", {
    createElement() {
      return {
        autoplay: false,
        muted: true,
        volume: 0,
        dataset: {},
        style: {},
        srcObject: null,
        setAttribute() {},
        addEventListener() {},
        removeEventListener() {},
        play: async () => {},
        pause() {},
        remove() {},
      };
    },
    body: { appendChild() {} },
  });
  installGlobal(t, "navigator", {
    mediaDevices: {
      async getUserMedia() {
        const track = {
          id: "mic-1",
          enabled: true,
          readyState: "live",
          stop() {
            trackStopped = true;
            this.readyState = "ended";
          },
        };
        return { getAudioTracks: () => [track], getTracks: () => [track] };
      },
    },
  });
  installGlobal(t, "RTCPeerConnection", class FailingAnswerPeerConnection {
    constructor() {
      this.iceGatheringState = "complete";
      this.connectionState = "new";
      this.iceConnectionState = "new";
      this.localDescription = null;
    }
    addTrack() {}
    createDataChannel() {
      return { readyState: "connecting", addEventListener() {}, removeEventListener() {}, close() {} };
    }
    async createOffer() {
      return { type: "offer", sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" };
    }
    async setLocalDescription(desc) {
      this.localDescription = desc;
    }
    async setRemoteDescription() {
      throw new Error("Invalid SDP answer");
    }
    addEventListener() {}
    removeEventListener() {}
    async getStats() {
      return new Map();
    }
    close() {
      pcClosed = true;
    }
  });
  const actionResults = new Map();
  let seq = 0;
  installGlobal(t, "fetch", async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const urlStr = String(url);
    if (method === "POST" && urlStr.endsWith("/voice/codex/actions")) {
      const body = JSON.parse(init.body);
      actions.push(body);
      seq += 1;
      const controlId = `ctrl-${seq}`;
      actionResults.set(
        controlId,
        body.action === "start"
          ? { status: "ready", sdpAnswer: "v=0\r\n" }
          : { status: "ok" },
      );
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        async json() { return { controlId }; },
        async text() { return JSON.stringify({ controlId }); },
      };
    }
    const controlId = urlStr.split("/").pop();
    const result = actionResults.get(controlId) ?? { status: "ok" };
    return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      async json() { return result; },
      async text() { return JSON.stringify(result); },
    };
  });

  const session = new CodexVoiceSession({
    spaceId: "space-1",
    machineId: "machine-1",
    token: "tok-1",
    callbacks: {
      onStateChange(state, detail) {
        states.push({ state, detail });
      },
      onMicrophoneLevel() {},
      onTranscript() {},
      onAssistantText() {},
      onDelegation() {},
    },
  });

  await session.start({});
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(trackStopped, true);
  assert.equal(pcClosed, true);
  assert.equal(states.some((entry) => entry.state === "error" && Boolean(entry.detail)), true);
  assert.equal(actions.some((entry) => entry.action === "stop"), true);
});
