"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { patchGlobals } = require("../../lib/test-fixtures.cjs");
const { installTypeScriptRequire } = require("../dashboard/typescript-require.cjs");

installTypeScriptRequire();

const { createMicrophoneLevelStore, observePeerMicrophoneLevel } = require("./microphone-level.ts");
const { isOpenChannelIdForVoice, isOpenVoiceChannel, isOpenVoicePage } = require("./space-voice-context.ts");
const { createVoiceBackgroundSessionController, isVoiceSessionActiveState } = require("./voice-background-session.ts");
const {
  createVoiceCallAudioController,
  encodeMonoPcm16Wav,
  synthesizeCallConnectedWav,
  synthesizeCallEndedWav,
  synthesizeCallRingbackWav,
} = require("./voice-call-audio.ts");
const {
  classifyVoiceDataChannelEvent,
  classifyVoiceSidebandEvent,
  createVoiceCallDiagnostics,
  extractVoiceTrackSettings,
  formatVoiceDiagnosticsSummary,
  sampleVoicePeerStats,
} = require("./voice-call-diagnostics.ts");
const {
  buildVoiceOpeningGreetingPrompt,
  extractGreetingDisplayName,
  inferVoiceGreetingLanguage,
} = require("./voice-call-greeting.ts");
const {
  VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS,
  VOICE_HANGUP_MAX_WAIT_MS,
  VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS,
  VOICE_HANGUP_MIN_SETTLE_MS,
  VOICE_HANGUP_SILENCE_TAIL_MS,
  createVoiceAutoHangupController,
} = require("./voice-call-hangup.ts");
const {
  VoiceSessionChannelBridge,
  buildVoiceHandoffSurface,
  formatAgentReplyForSpeech,
  formatVoiceChannelTaskBody,
  formatVoiceTranscriptBlock,
  parseVoiceFinalReplyAction,
  selectChannelActiveAgentSummon,
  selectChannelVoiceAgentSummon,
  selectVoiceBackingAgentSummon,
} = require("./voice-session-channel.ts");

function makeReg(overrides = {}) {
  return {
    key: { spaceId: "sp-1", ownerUserId: "u-1", machineId: "machine:11111111-1111-1111-1111-111111111111", harness: "codex", ...overrides.key },
    displayName: "codex",
    ownerName: "Daniel",
    machineName: "Mac Studio",
    version: 1,
    state: "enabled",
    models: [],
    routingReady: true,
    canManageOwnerGrant: true,
    canConfigureSpace: true,
    canRemoveFromSpace: true,
    live: { machine: { online: true }, running: [] },
    ...overrides,
  };
}

function createBridge(overrides = {}, beforePost = () => {}) {
  const created = [];
  const posted = [];
  const patched = [];
  const replies = [];
  const questions = [];
  let seq = 1;
  const bridge = new VoiceSessionChannelBridge({
    spaceId: "sp-1",
    spaceName: "Lambda Labs",
    memberName: "Daniel",
    userId: "u-1",
    getActiveSurface: () => ({ kind: "page", id: "p-1", title: "Voice RFC" }),
    createChannel: async (input) => { created.push(input); return { id: "ch-voice-1", name: "voice-test" }; },
    postMessage: async (input) => {
      beforePost(input);
      const messageId = input.clientMessageId || `msg-${seq++}`;
      posted.push({ ...input, messageId });
      return { messageId, sequence: 10 + posted.length, entityVersion: 1 };
    },
    patchMessage: async (input) => { patched.push(input); return { entityVersion: (input.expectedEntityVersion ?? 1) + 1 }; },
    fetchHistory: async () => [],
    fetchFinalReplyMessageId: async () => null,
    onStatusLabel() {},
    onAgentReply: (p) => replies.push(p),
    onAgentQuestion: (p) => questions.push(p),
    pollIntervalMs: 5_000,
    ...overrides,
  });
  return { bridge, created, posted, patched, replies, questions };
}

const chEvent = (message, change = "created", channelId = "ch-voice-1") =>
  ({ kind: "channel_message", change, spaceId: "sp-1", channelId, channelName: "voice-test", isOwnMessage: false, at: Date.now(), message });
const invEvent = () => ({ kind: "channel_invocations_changed", spaceId: "sp-1", channelId: "ch-voice-1", at: Date.now() });
const instEvent = (status) => ({
  kind: "agent_instance_state",
  spaceId: "sp-1",
  channelId: "ch-voice-1",
  instanceId: "ch-voice-1:1",
  channelInstanceId: "codex:1",
  agentName: "codex",
  status,
  at: Date.now(),
});

test("voice-session-channel helpers and VoiceSessionChannelBridge global/channel lifecycles", async () => {
  const m1 = "machine:11111111-1111-1111-1111-111111111111";
  const m2 = "machine:22222222-2222-2222-2222-222222222222";
  assert.equal(
    selectVoiceBackingAgentSummon({
      userId: "u-1",
      voiceMachineId: m1,
      voiceMachineName: "Mac Studio",
      registrations: [
        makeReg({ key: { ownerUserId: "u-2", machineId: m2, harness: "codex" } }),
        makeReg({ key: { ownerUserId: "u-1", machineId: m1, harness: "claude" }, displayName: "claude" }),
        makeReg({ key: { ownerUserId: "u-1", machineId: m1, harness: "codex" }, displayName: "codex" }),
      ],
    }),
    '@codex machine:"Mac Studio"',
  );
  assert.equal(
    selectVoiceBackingAgentSummon({
      userId: "u-1",
      voiceMachineId: m1,
      registrations: [
        makeReg({ live: { machine: { online: false }, running: [] } }),
        makeReg({ key: { ownerUserId: "u-1", machineId: m2, harness: "claude" }, displayName: "claude", machineName: "devbox" }),
      ],
    }),
    "@claude machine:devbox",
  );
  assert.equal(selectVoiceBackingAgentSummon({ userId: "u-1", registrations: [] }), "@auto");
  assert.equal(selectChannelVoiceAgentSummon({ task: "让 @codex 写脚本", channelActiveAgentSummon: "@agy:1" }), null);
  assert.equal(
    selectChannelActiveAgentSummon([
      { id: "m2", author: "codex", agentName: "codex", instanceId: "ch:2", kind: "agent", body: "ok" },
    ]),
    "@codex:2",
  );

  assert.match(formatVoiceTranscriptBlock([{ role: "user", text: "新建频道" }, { role: "assistant", text: "好的" }]), /^\*\*Voice transcript\*\*/u);
  assert.equal(formatVoiceChannelTaskBody({ summon: "@codex", task: "补说明" }), "@codex\n\n补说明");
  assert.equal(formatVoiceChannelTaskBody({ summon: null, task: "只看今天" }), "只看今天");
  assert.equal(buildVoiceHandoffSurface({ mode: "global", activeSurface: { kind: "space", id: "sp-1", title: "L" } }), undefined);
  assert.deepEqual(buildVoiceHandoffSurface({ mode: "global", activeSurface: { kind: "page", id: "p-1", title: "RFC" } }), { kind: "page", id: "p-1" });
  assert.equal(buildVoiceHandoffSurface({ mode: "global", activeSurface: { kind: "page", id: "p-s", title: "Sec", isRestricted: true } }), undefined);
  assert.equal(formatAgentReplyForSpeech("### 完成\n已新建 [Spec](file:///x)\n```bash\nls\n```\n**好了**。[[end_call]]"), "完成 已新建 Spec [code omitted] 好了。");
  const hid = "12345678-0000-4000-8000-000000000001";
  assert.deepEqual(parseVoiceFinalReplyAction({ kind: "end_call", callId: "c1", handoffId: hid }), { kind: "end_call", callId: "c1", handoffId: hid });
  assert.equal(parseVoiceFinalReplyAction({ kind: "end_call", callId: "", handoffId: hid }), null);

  const channels = [{ id: "o", mode: "open" }, { id: "c", mode: "closed" }];
  assert.deepEqual(
    [isOpenVoiceChannel(channels[0]), isOpenVoiceChannel(channels[1]), isOpenChannelIdForVoice("o", channels), isOpenChannelIdForVoice("c", channels)],
    [true, false, true, false],
  );
  assert.deepEqual([isOpenVoicePage({ accessMode: "open" }), isOpenVoicePage({ accessMode: "restricted" })], [true, false]);

  // Global bridge: lazy channel, finalReply gate, steer, Norn card
  let finalReplyId = null;
  let firstHandoffId = null;
  const h1 = createBridge({
    callId: "call-g1",
    voiceMachineId: m1,
    voiceMachineName: "devbox-01",
    getRegistrations: () => [makeReg({ machineName: "devbox-01" })],
    fetchFinalReplyMessageId: async (_ch, src) => (src === firstHandoffId ? finalReplyId : null),
  });
  try {
    await h1.bridge.recordTranscript("assistant", "嗨 Daniel");
    assert.equal(h1.created.length, 0);
    await h1.bridge.recordTranscript("user", "你好");
    assert.equal(h1.created.length, 1);
    const d1 = await h1.bridge.delegateTask("新建语音测试频道", undefined, { itemId: "item-1" });
    firstHandoffId = d1.handoffId;
    assert.equal(h1.posted[1].body, "@codex machine:devbox-01\n\n新建语音测试频道");
    assert.equal((await h1.bridge.delegateTask("新建语音测试频道", undefined, { itemId: "item-1" })).dispatched, false);

    h1.bridge.handleLiveEvent(instEvent("busy"));
    h1.bridge.handleLiveEvent(chEvent({ id: "prog-1", author: "codex", kind: "agent", body: "检查中" }));
    h1.bridge.handleLiveEvent(instEvent("idle"));
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(h1.replies.length, 0);

    h1.bridge.handleLiveEvent(chEvent({ id: "final-1", author: "codex", kind: "agent", body: "已新建频道" }));
    finalReplyId = "final-1";
    h1.bridge.handleLiveEvent(invEvent());
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(h1.replies[0].messageId, "final-1");

    await h1.bridge.delegateTask("加验收标准", undefined, { itemId: "item-2" });
    assert.deepEqual([h1.posted[2].body, h1.posted[2].voiceHandoff.previousHandoffId], ["加验收标准", firstHandoffId]);
    h1.bridge.handleLiveEvent(chEvent({ id: "norn:1:0", author: "xMatrix", kind: "system", isNornCard: true, body: "确认吗？" }));
    assert.equal(h1.questions.length, 1);
  } finally {
    h1.bridge.dispose();
  }

  // Restricted fail-closed + 503/409 seal + superseding race
  const resH = createBridge({
    canWriteToOpenChannel: () => false,
    getActiveSurface: () => ({ kind: "page", id: "p-s", title: "Board", isRestricted: true }),
  });
  try {
    await resH.bridge.recordTranscript("user", "总结机密");
    assert.deepEqual([(await resH.bridge.delegateTask("泄露")).dispatched, resH.created.length], [false, 0]);
  } finally {
    resH.bridge.dispose();
  }

  let nextErr = null;
  const ver = createBridge({
    patchMessage: async (input) => {
      ver.patched.push(input);
      if (nextErr) { const e = nextErr; nextErr = null; throw e; }
      return { entityVersion: (input.expectedEntityVersion ?? 1) + 1 };
    },
  });
  try {
    await ver.bridge.recordTranscript("user", "Turn 1");
    nextErr = Object.assign(new Error("503"), { status: 503 });
    await ver.bridge.recordTranscript("assistant", "Turn 2 transient");
    nextErr = Object.assign(new Error("409"), { status: 409, code: "message_version_conflict" });
    await ver.bridge.recordTranscript("user", "Turn 3 seal");
    assert.equal(ver.posted.length, 2);
    assert.match(ver.posted[1].body, /Turn 2 transient[\s\S]*Turn 3 seal/u);
  } finally {
    ver.bridge.dispose();
  }

  const oldHist = Promise.withResolvers();
  const loading = Promise.withResolvers();
  let firstId = null;
  const sup = createBridge({
    fetchFinalReplyMessageId: async (_c, s) => (s === firstId ? "old" : "cur"),
    fetchHistory: () => { loading.resolve(); return oldHist.promise; },
  });
  try {
    firstId = (await sup.bridge.delegateTask("先查发布")).handoffId;
    sup.bridge.handleLiveEvent(instEvent("idle"));
    await loading.promise;
    await sup.bridge.delegateTask("改查语音");
    sup.bridge.handleLiveEvent(chEvent({ id: "cur", kind: "agent", body: "语音结论" }));
    oldHist.resolve([{ id: "old", kind: "agent", body: "旧结果" }]);
    await new Promise(setImmediate);
    assert.deepEqual(sup.replies.map((r) => r.messageId), ["cur"]);
    await sup.bridge.delegateTask("再查一项");
    assert.equal(sup.replies[0].signal.aborted, true);
  } finally {
    sup.bridge.dispose();
  }

  // Channel mode folding + retry preservation + structured voiceAction hangup
  let clock = 1_700_000_000_000;
  const docUpdates = [];
  const ch = createBridge({
    mode: "channel",
    callId: "call-ch",
    anchoredChannel: { id: "ch-priv", name: "login-refactor", isRestricted: true },
    canWriteToOpenChannel: () => false,
    now: () => clock,
    getActiveSurface: () => ({ kind: "channel", id: "ch-priv", title: "login-refactor", isRestricted: true }),
    getChannelActiveAgentSummon: () => "@agy:1",
    onChannelDocumentUpdate: (m) => docUpdates.push(m),
  });
  try {
    await ch.bridge.recordTranscript("user", "看登录方案");
    clock += 5_000;
    ch.bridge.handleLiveEvent(chEvent({ id: "ai-1", author: "agy", kind: "agent", body: "初版方案" }, "created", "ch-priv"));
    ch.bridge.setAnchorMessageId("doc-7");
    await ch.bridge.recordTranscript("user", "改静默续期");
    assert.deepEqual([docUpdates.length, ch.patched[0].fold.defaultCollapsed, ch.posted[1].underMessageId], [1, true, "doc-7"]);
    assert.equal((await ch.bridge.delegateTask("改刷新")).dispatched, true);
    assert.equal(ch.posted[2].body, "@agy:1\n\n改刷新");
    await ch.bridge.sealActiveTranscriptBlock();
    assert.match(ch.patched.at(-1).fold.summary, /^Part 2 · 改静默续期/u);
  } finally {
    ch.bridge.dispose();
  }

  const attempts = [];
  let surface = { kind: "space", id: "sp-1" };
  const ord = createBridge(
    { callId: "call-ord", getActiveSurface: () => surface, fetchHistory: async () => [{ id: "old", sequence: 8, kind: "agent", body: "Old" }] },
    (input) => { if (input.voiceHandoff) { attempts.push(input); if (attempts.length === 1) throw new Error("lost"); } },
  );
  try {
    await ord.bridge.recordTranscript("assistant", "Hi!");
    const failed = await ord.bridge.delegateTask("查变更", undefined, { itemId: "i-nav" });
    await ord.bridge.runSafetyPollTick();
    await ord.bridge.recordTranscript("user", "查今天的变更");
    surface = { kind: "page", id: "p-2" };
    ord.bridge.handleLiveEvent(chEvent({ id: "other", kind: "user", body: "Hello" }));
    await ord.bridge.recordTranscript("user", "稍等");
    assert.equal((await ord.bridge.retryHandoff(failed.handoffId)).dispatched, true);
    assert.deepEqual(attempts[1], attempts[0]);
  } finally {
    ord.bridge.dispose();
  }

  const receipts = new Map();
  const hang = createBridge({ callId: "call-h", fetchHandoffReceipt: async (_c, id) => receipts.get(id) ?? null });
  try {
    const hA = await hang.bridge.delegateTask("解释 end_call", undefined, { itemId: "a" });
    hang.bridge.handleLiveEvent(chEvent({ id: "rA", kind: "agent", body: "关于 [[end_call]] 的说明" }));
    receipts.set(hA.handoffId, { executionState: "completed", finalReplyMessageId: "rA" });
    hang.bridge.handleLiveEvent(invEvent());
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(hang.replies[0].shouldEndCall, false);

    const hB = await hang.bridge.delegateTask("拜拜", undefined, { itemId: "b" });
    const hC = await hang.bridge.delegateTask("挂了", undefined, { itemId: "c" });
    hang.bridge.handleLiveEvent(chEvent({ id: "rB", kind: "agent", body: "旧拜拜" }));
    receipts.set(hC.handoffId, {
      executionState: "running",
      finalReplyMessageId: "rB",
      voiceAction: { kind: "end_call", callId: "call-h", handoffId: hB.handoffId },
    });
    hang.bridge.handleLiveEvent(invEvent());
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(hang.replies.length, 1);

    hang.bridge.handleLiveEvent(chEvent({ id: "rC", kind: "agent", body: "好的，拜拜！" }));
    receipts.set(hC.handoffId, {
      executionState: "running",
      finalReplyMessageId: "rC",
      voiceAction: { kind: "end_call", callId: "call-h", handoffId: hC.handoffId },
    });
    hang.bridge.handleLiveEvent(invEvent());
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(hang.replies[1].shouldEndCall, true);
  } finally {
    hang.bridge.dispose();
  }
});

test("voice-background-session and voice-call-audio: wake locks, PCM WAV cues, and audio controller", async (t) => {
  assert.deepEqual(["idle", "error", "connecting", "live", "muted"].map(isVoiceSessionActiveState), [false, false, true, true, true]);
  const makeDoc = () => {
    const ls = new Set();
    return {
      visibilityState: "visible",
      addEventListener: (_t, fn) => ls.add(fn),
      removeEventListener: (_t, fn) => ls.delete(fn),
      emit(v) { this.visibilityState = v; for (const fn of ls) fn(); },
      size: () => ls.size,
    };
  };
  const makeSentinel = () => {
    const ls = new Set();
    const s = {
      released: false,
      releaseCalls: 0,
      async release() { s.releaseCalls += 1; s.released = true; for (const fn of ls) fn(); },
      addEventListener: (_t, fn) => ls.add(fn),
      removeEventListener: (_t, fn) => ls.delete(fn),
      sysRelease() { s.released = true; for (const fn of ls) fn(); },
    };
    return s;
  };

  const nativeCalls = [];
  const audioSession = { type: "auto" };
  const nativeCtrl = createVoiceBackgroundSessionController({
    getBridge: () => ({ setVoiceSessionState: async (st) => nativeCalls.push(st) }),
    getNavigator: () => ({ audioSession }),
    getDocument: makeDoc,
  });
  nativeCtrl.sync({ active: true, muted: false });
  nativeCtrl.sync({ active: true, muted: false });
  nativeCtrl.sync({ active: true, muted: true });
  assert.equal(audioSession.type, "play-and-record");
  nativeCtrl.dispose();
  assert.deepEqual([audioSession.type, nativeCalls.at(-1)], ["auto", { active: false, muted: false }]);

  const doc = makeDoc();
  const sentinels = [];
  const browserCtrl = createVoiceBackgroundSessionController({
    getBridge: () => null,
    getNavigator: () => ({ wakeLock: { request: async () => { const s = makeSentinel(); sentinels.push(s); return s; } } }),
    getDocument: () => doc,
  });
  browserCtrl.sync({ active: true, muted: false });
  await Promise.resolve();
  sentinels[0].sysRelease();
  doc.emit("visible");
  await Promise.resolve();
  assert.equal(sentinels.length, 2);
  browserCtrl.sync({ active: false, muted: false });
  assert.deepEqual([sentinels[1].released, doc.size()], [true, 0]);
  browserCtrl.dispose();

  let resolveLock;
  const inflight = makeSentinel();
  const inflightCtrl = createVoiceBackgroundSessionController({
    getBridge: () => null,
    getNavigator: () => ({ wakeLock: { request: () => new Promise((r) => { resolveLock = r; }) } }),
    getDocument: makeDoc,
  });
  inflightCtrl.sync({ active: true, muted: false });
  inflightCtrl.sync({ active: false, muted: false });
  resolveLock(inflight);
  await Promise.resolve();
  assert.equal(inflight.releaseCalls, 1);

  const readPcm = (wav) => {
    const dv = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const out = new Int16Array(dv.getUint32(40, true) / 2);
    for (let i = 0; i < out.length; i += 1) out[i] = dv.getInt16(44 + i * 2, true);
    return out;
  };
  assert.equal(Buffer.from(encodeMonoPcm16Wav(new Float32Array([0, 0.5]), 16_000).slice(0, 4)).toString("ascii"), "RIFF");
  const ring = readPcm(synthesizeCallRingbackWav(16_000));
  assert.ok(Math.max(...ring.slice(0, 1_600).map(Math.abs)) === 0 && Math.max(...ring.slice(4_000, 16_000).map(Math.abs)) > 2_000);
  assert.ok(Math.max(...readPcm(synthesizeCallConnectedWav(16_000)).map(Math.abs)) > 1_500);
  const ended = readPcm(synthesizeCallEndedWav(16_000));
  assert.ok(Math.max(...ended.map(Math.abs)) > 4_000 && ended.at(-1) === 0);

  const els = [];
  const createdUrls = [];
  const revokedUrls = [];
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => { const u = `blob:cue-${createdUrls.length + 1}`; createdUrls.push(u); return u; };
  URL.revokeObjectURL = (u) => revokedUrls.push(u);
  const restoreAudio = patchGlobals({
    AudioContext: class { constructor() { throw new Error("forbidden"); } },
    document: {
      createElement: () => {
        const el = {
          paused: true,
          playCount: 0,
          removed: false,
          dataset: {},
          style: {},
          setAttribute() {},
          play() { this.paused = false; this.playCount += 1; return Promise.resolve(); },
          pause() { this.paused = true; },
          remove() { this.removed = true; },
        };
        els.push(el);
        return el;
      },
      body: { appendChild() {} },
    },
  });
  t.after(() => { restoreAudio(); URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke; });
  const audio = createVoiceCallAudioController();
  audio.startRinging();
  audio.startRinging();
  audio.playConnected();
  audio.playEnded();
  audio.stop();
  audio.dispose();
  assert.deepEqual([els[0].playCount, els[1].playCount, els[2].playCount, revokedUrls], [1, 1, 1, createdUrls]);

  const cues = [];
  const restoreWin = patchGlobals({ window: { xmatrixDesktop: { setVoiceCallCue: async (c) => cues.push(c) } } });
  try {
    const nat = createVoiceCallAudioController();
    nat.startRinging();
    nat.playConnected();
    nat.playEnded();
    nat.startRinging();
    nat.stop();
    nat.dispose();
    assert.deepEqual(cues, ["ringback", "connected", "ended", "ringback", "stop", "stop"]);
  } finally {
    restoreWin();
  }
});

test("voice-call-diagnostics, greeting, hangup, and microphone-level", async (t) => {
  const settings = extractVoiceTrackSettings({
    id: "secret",
    label: "MacBook Mic",
    contentHint: "speech",
    getSettings: () => ({
      deviceId: "dev-secret",
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
      sampleRate: 48_000,
      latency: 0.0125,
    }),
  });
  assert.deepEqual([settings.latencyMs, JSON.stringify(settings).includes("dev-secret")], [12.5, false]);
  assert.equal(extractVoiceTrackSettings({ contentHint: "x", getSettings: () => ({ echoCancellation: "all" }) }).echoCancellation, "all");
  assert.equal(extractVoiceTrackSettings({ contentHint: "", getSettings: () => ({ echoCancellation: "bad" }) }).echoCancellation, null);
  assert.deepEqual(
    classifyVoiceDataChannelEvent(JSON.stringify({ type: "turn.done", turn: { role: "user", transcript: "secret" } })),
    { kind: "dc_turn_done", tag: "user" },
  );
  for (const [ev, kind] of [
    [{ type: "output_audio_buffer.cleared" }, "dc_output_audio_cleared"],
    [{ type: "response.cancelled", reason: "barge" }, "dc_response_cancelled"],
    [{ type: "error", error: { message: "err" } }, "dc_error"],
    [{ type: "session.updated", session: {} }, "dc_other"],
  ]) {
    assert.equal(classifyVoiceDataChannelEvent(JSON.stringify(ev))?.kind, kind);
  }
  assert.deepEqual(
    [
      classifyVoiceDataChannelEvent("bad"),
      classifyVoiceDataChannelEvent(new ArrayBuffer(8)),
      classifyVoiceSidebandEvent("assistant_done"),
      classifyVoiceSidebandEvent("delegation"),
      classifyVoiceSidebandEvent("closed"),
      classifyVoiceSidebandEvent("x"),
    ],
    [null, null, "sideband_assistant_done", "sideband_delegation", "sideband_closed", null],
  );

  const inbound = {
    type: "inbound-rtp",
    kind: "audio",
    packetsReceived: 100,
    packetsLost: 2,
    packetsDiscarded: 3,
    jitter: 0.015,
    totalSamplesReceived: 48_000,
    concealedSamples: 960,
    silentConcealedSamples: 480,
    concealmentEvents: 1,
    jitterBufferDelay: 1.8,
    jitterBufferEmittedCount: 60,
  };
  const report1 = new Map([
    ["in-1", inbound],
    ["out-1", { type: "outbound-rtp", kind: "audio", packetsSent: 95, bytesSent: 14_200 }],
    ["rin-1", { type: "remote-inbound-rtp", kind: "audio", packetsLost: 1, jitter: 0.008, roundTripTime: 0.064 }],
    ["src-1", { type: "media-source", kind: "audio", trackIdentifier: "mic-1", audioLevel: 0.05, echoReturnLoss: 14.5, echoReturnLossEnhancement: 18.2 }],
    ["t-1", { type: "transport", selectedCandidatePairId: "p-1" }],
    ["p-1", { type: "candidate-pair", state: "succeeded", currentRoundTripTime: 0.058, localCandidateId: "cl", remoteCandidateId: "cr" }],
    ["cl", { type: "local-candidate", candidateType: "srflx", ip: "203.0.113.42", port: 54321 }],
    ["cr", { type: "remote-candidate", candidateType: "relay", address: "198.51.100.99", port: 3478 }],
  ]);
  const s1 = sampleVoicePeerStats({ stats: report1, seq: 1, elapsedMs: 1_000, atMs: 10_000, localTrackId: "mic-1" });
  assert.deepEqual([s1.sample.concealmentRatio, JSON.stringify(s1.sample).includes("203.0.113.42")], [0.02, false]);
  const report2 = new Map([...report1, ["in-1", { ...inbound, packetsLost: 5, totalSamplesReceived: 96_000, concealedSamples: 5_760 }]]);
  const s2 = sampleVoicePeerStats({ stats: report2, seq: 2, elapsedMs: 2_000, atMs: 11_000, localTrackId: "mic-1", previous: s1.nextCounters });
  assert.deepEqual([s2.sample.deltaInboundPacketsLost, s2.sample.concealmentRatio], [3, 0.1]);

  assert.deepEqual(["Daniel", "Human", "a@b.com"].map(extractGreetingDisplayName), ["Daniel", null, null]);
  assert.equal(inferVoiceGreetingLanguage({ browserLanguage: "en-US", spaceName: "L", surfaceTitle: "R", sampleText: "你好世界" }), "zh");
  assert.equal(inferVoiceGreetingLanguage({ browserLanguage: "en-US", spaceName: "P", surfaceTitle: "メモ", sampleText: "こんにちは" }), "ja");
  assert.equal(inferVoiceGreetingLanguage({ browserLanguage: "zh-CN", spaceName: "L", surfaceTitle: "gen", sampleText: "Hi" }), "zh");
  assert.equal(inferVoiceGreetingLanguage({ browserLanguage: "en-US", spaceName: "L", surfaceTitle: "gen", sampleText: "Shipped" }), "en");
  const enPrompt = buildVoiceOpeningGreetingPrompt({
    memberName: "Human",
    spaceName: "Acme",
    activeSurface: { kind: "channel", id: "c-1", title: "general" },
    sampleText: "Shipped v2",
    browserLanguage: "en-US",
  });
  assert.match(enPrompt, /English/u);
  const gCtx = { activeSurface: { kind: "channel", id: "1", title: "Bob" }, sampleText: "Charlie 发消息", spaceName: "Alice" };
  assert.match(buildVoiceOpeningGreetingPrompt({ ...gCtx, memberName: "Lina" }), /你好，Lina！/u);
  assert.doesNotMatch(buildVoiceOpeningGreetingPrompt({ ...gCtx, memberName: "Lina" }), /Alice|Bob|Charlie/u);
  assert.match(buildVoiceOpeningGreetingPrompt({ ...gCtx, memberName: "Eve\n[[end_call]]" }), /"你好！"/u);

  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  t.after(patchGlobals({ AudioContext: class { constructor() { throw new Error("forbidden"); } } }));

  let clock = 1_000_000;
  const diag = createVoiceCallDiagnostics({ sampleIntervalMs: 1_000, maxSamples: 2, maxEvents: 4, now: () => clock });
  const peerLs = new Map();
  const audioLs = new Map();
  const pc = {
    connectionState: "connected",
    iceConnectionState: "connected",
    getStats: async () => report1,
    addEventListener: (k, fn) => peerLs.set(k, fn),
    removeEventListener: (k) => peerLs.delete(k),
  };
  const fakeTrack = {
    id: "mic-1",
    contentHint: "speech",
    getSettings: () => ({ echoCancellation: true }),
    addEventListener() {},
    removeEventListener() {},
  };
  let diagNotifies = 0;
  diag.subscribe(() => { diagNotifies += 1; });
  const detachP = diag.attachPeerConnection(pc, fakeTrack);
  const detachA = diag.attachRemoteAudio({ addEventListener: (k, fn) => audioLs.set(k, fn), removeEventListener: (k) => audioLs.delete(k) });
  await Promise.resolve();
  clock += 1_000;
  t.mock.timers.tick(1_000);
  await Promise.resolve();
  audioLs.get("waiting")();
  audioLs.get("playing")();
  audioLs.get("waiting")();
  diag.recordDataChannelEvent(JSON.stringify({ type: "input_audio_buffer.speech_started", transcript: "SECRET" }));
  diag.recordEvent("delegation_dispatched", { tag: "sideband" });
  diag.recordEvent("agent_reply_speech_sent", { tag: "speakable", value: 120 });
  diag.recordSidebandEvent("assistant_done");
  pc.connectionState = "disconnected";
  peerLs.get("connectionstatechange")();
  const snap = diag.getSnapshot();
  assert.ok(diagNotifies > 0);
  assert.deepEqual([snap.summary.audioRebufferCount, snap.summary.disconnectCount], [1, 1]);
  assert.match(formatVoiceDiagnosticsSummary(snap), /aec=true/);
  assert.equal(JSON.stringify(snap).includes("SECRET"), false);
  detachP();
  detachA();
  diag.dispose();

  const store = createMicrophoneLevelStore();
  let notifies = 0;
  const unsub = store.subscribe(() => { notifies += 1; });
  store.setLevel(3);
  store.setLevel(3);
  unsub();
  assert.equal(notifies, 1);

  const micTrack = { id: "mic-1", enabled: true, muted: false, readyState: "live" };
  const levels = [];
  const remoteLevels = [];
  let activity = 0;
  const statsMap = new Map([
    ["m", { type: "media-source", kind: "audio", trackIdentifier: "mic-1", audioLevel: 0.2 }],
    ["o", { type: "inbound-rtp", kind: "audio", audioLevel: 0.15 }],
  ]);
  const stopMic = observePeerMicrophoneLevel(
    { getStats: async () => statsMap },
    micTrack,
    (l) => levels.push(l),
    () => { activity += 1; },
    (l) => remoteLevels.push(l),
  );
  for (const step of ["live", "mute", "ended"]) {
    if (step === "mute") micTrack.enabled = false;
    if (step === "ended") micTrack.readyState = "ended";
    t.mock.timers.tick(100);
    await Promise.resolve();
    await Promise.resolve();
  }
  stopMic();
  assert.deepEqual([levels, activity >= 1, remoteLevels[0]], [[5, 0, null], true, 0.15]);

  const mkH = () => {
    const st = { hangups: 0, cancelled: [] };
    const ctrl = createVoiceAutoHangupController({ onCancelled: (r) => st.cancelled.push(r), onHangup: () => { st.hangups += 1; } });
    t.after(() => ctrl.dispose());
    return { ctrl, st };
  };
  const hDrain = mkH();
  hDrain.ctrl.recordOutputAudioStarted();
  assert.deepEqual([hDrain.ctrl.arm(), hDrain.ctrl.arm()], [true, false]);
  hDrain.ctrl.recordOutputAudioStopped();
  hDrain.ctrl.recordRemoteAudioLevel(0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(hDrain.st.hangups, 1);

  const hPause = mkH();
  hPause.ctrl.arm({ expectSpeech: true });
  hPause.ctrl.recordRemoteAudioLevel(0.1);
  t.mock.timers.tick(200);
  hPause.ctrl.recordRemoteAudioLevel(0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS + 300);
  assert.equal(hPause.st.hangups, 0);
  hPause.ctrl.recordAssistantDone();
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(hPause.st.hangups, 1);

  const hMid = mkH();
  hMid.ctrl.arm({ expectSpeech: true });
  hMid.ctrl.recordRemoteAudioLevel(0.1);
  t.mock.timers.tick(VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS);
  assert.equal(hMid.st.hangups, 1);

  const hImm = mkH();
  hImm.ctrl.arm({ expectSpeech: false });
  t.mock.timers.tick(VOICE_HANGUP_MIN_SETTLE_MS);
  assert.equal(hImm.st.hangups, 1);

  const hSil = mkH();
  hSil.ctrl.arm({ expectSpeech: true });
  t.mock.timers.tick(VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS);
  assert.equal(hSil.st.hangups, 1);

  // Early assistant_done before audio + barge-in cancel & re-arm
  const hEarly = mkH();
  hEarly.ctrl.arm({ expectSpeech: true });
  t.mock.timers.tick(300);
  hEarly.ctrl.recordAssistantDone();
  t.mock.timers.tick(200);
  hEarly.ctrl.recordRemoteAudioLevel(0.1);
  t.mock.timers.tick(300);
  assert.equal(hEarly.st.hangups, 0);
  hEarly.ctrl.recordRemoteAudioLevel(0);
  t.mock.timers.tick(VOICE_HANGUP_SILENCE_TAIL_MS);
  assert.equal(hEarly.st.hangups, 1);

  const hBarge = mkH();
  const recvAt = Date.now();
  t.mock.timers.tick(100);
  hBarge.ctrl.recordUserSpeechStarted();
  assert.equal(hBarge.ctrl.arm({ expectSpeech: true, replyReceivedAt: recvAt, speechSentAt: Date.now() + 50 }), false);
  const ac = new AbortController();
  assert.equal(hBarge.ctrl.arm({ expectSpeech: true, signal: ac.signal }), true);
  hBarge.ctrl.recordUserTranscript();
  ac.abort();
  assert.deepEqual(hBarge.st.cancelled, ["signal_aborted"]);
  assert.equal(hBarge.ctrl.arm({ expectSpeech: true }), true);
  hBarge.ctrl.recordUserSpeechStarted();
  assert.equal(hBarge.ctrl.isArmed(), false);

  const hMax = mkH();
  hMax.ctrl.recordOutputAudioStarted();
  hMax.ctrl.arm();
  t.mock.timers.tick(VOICE_HANGUP_MAX_WAIT_MS);
  assert.equal(hMax.st.hangups, 1);
});
