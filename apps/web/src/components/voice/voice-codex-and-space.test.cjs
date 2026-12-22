"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { jsonResponse, patchGlobals } = require("../../lib/test-fixtures.cjs");

const { CodexVoiceSession, sendVoiceMessageToChannel } = require("./codex-voice-client.ts");
const {
  CODEX_VOICE_CONTEXT_MAX_BYTES,
  DEFAULT_MAX_CONTEXT_CHUNKS,
  buildCodexVoiceOptions,
  chunkVoiceContextUtf8,
  deriveVoiceControlStatus,
  formatCodexVoiceLabel,
  formatVoiceWatchSummary,
  parseVoiceServerEvent,
  resolveInitialVoiceSelection,
  shouldPromptForFirstVoice,
} = require("./codex-voice-protocol.ts");
const { createVoiceSessionSlot } = require("./codex-voice-session-slot.ts");
const {
  diffPageDocument,
  formatChannelContentForVoice,
  formatPageContentForVoice,
  formatSpaceDirectory,
  normalizeChannelMessagesForVoice,
  resolveVoiceChannelTarget,
  resolveVoicePageTarget,
} = require("./space-voice-context.ts");
const { executeSpaceVoiceDirectives } = require("./space-voice-directives.ts");
const { SpaceVoiceWatcher } = require("./space-voice-watcher.ts");
const {
  buildVoiceSystemInstructions,
  formatViewportContext,
  parseDelegatedVoiceDirectives,
  parseUserViewportCommand,
  parseVoiceDirectives,
  stripVoiceDirectives,
} = require("./viewport-bridge.ts");

let activeSessionRestore = null;

async function startVoiceSession(t, { playTurns = false, mic = 0.1, setRemoteDescriptionError = null } = {}) {
  if (activeSessionRestore) {
    const prev = activeSessionRestore;
    activeSessionRestore = null;
    prev();
  }
  const actions = [];
  const capturedConstraints = [];
  const audioElements = [];
  const sentFrames = [];
  let createdDc = null;
  let peerClosed = false;
  let pollCount = 0;

  const localTrack = {
    id: "mic-1",
    enabled: true,
    muted: false,
    readyState: "live",
    contentHint: "",
    stop() { this.readyState = "ended"; },
  };
  let resolveSecondPoll;
  const secondPollReady = new Promise((r) => { resolveSecondPoll = r; });
  const actionResults = new Map();
  let controlSeq = 0;

  const restore = patchGlobals({
    AudioContext: class UnsupportedAudioContext {
      constructor() {
        throw new Error("AudioContext disabled in unit test");
      }
    },
    document: {
      createElement() {
        const el = {
          muted: true,
          volume: 0,
          dataset: {},
          style: {},
          setAttribute() {},
          addEventListener() {},
          removeEventListener() {},
          play: async () => {},
          pause() {},
          remove() {},
        };
        audioElements.push(el);
        return el;
      },
      body: { appendChild() {} },
    },
    navigator: {
      mediaDevices: {
        getUserMedia: async (c) => {
          capturedConstraints.push(c);
          return { getAudioTracks: () => [localTrack], getTracks: () => [localTrack] };
        },
      },
    },
    RTCPeerConnection: class {
      constructor() { this.iceGatheringState = "complete"; this.connectionState = "connected"; this.iceConnectionState = "connected"; }
      addTrack() {}
      createDataChannel(label) {
        createdDc = {
          label,
          readyState: "open",
          onmessage: null,
          addEventListener() {},
          removeEventListener() {},
          send: (p) => sentFrames.push(JSON.parse(p)),
          close() { this.readyState = "closed"; },
        };
        return createdDc;
      }
      async createOffer() { return { type: "offer", sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" }; }
      async setLocalDescription(d) { this.localDescription = d; }
      async setRemoteDescription(d) { if (setRemoteDescriptionError) throw setRemoteDescriptionError; this.remoteDescription = d; }
      addEventListener() {}
      removeEventListener() {}
      async getStats() { return new Map([["s", { type: "media-source", kind: "audio", trackIdentifier: "mic-1", audioLevel: mic }]]); }
      close() { peerClosed = true; this.connectionState = "closed"; }
    },
    fetch: async (url, init = {}) => {
      const method = (init.method || "GET").toUpperCase();
      const urlStr = String(url);
      if (method === "POST" && urlStr.endsWith("/voice/codex/actions")) {
        const body = JSON.parse(init.body);
        actions.push(body);
        const controlId = `ctrl-${++controlSeq}`;
        if (body.action === "start") {
          actionResults.set(controlId, { status: "ready", sdpAnswer: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n" });
        } else if (body.action === "poll_events") {
          pollCount += 1;
          if (!playTurns) actionResults.set(controlId, { status: "running" });
          else if (pollCount === 1) {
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
            actionResults.set(controlId, { status: "events", nextSeq: 2, events: [{ seq: 3, kind: "closed", text: "done" }] });
          }
        } else {
          actionResults.set(controlId, { status: "ok" });
        }
        return jsonResponse({ controlId });
      }
      if (method === "GET" && urlStr.includes("/voice/codex/actions/")) {
        return jsonResponse(actionResults.get(urlStr.split("/").pop()) ?? { status: "ok" });
      }
      throw new Error(`Unexpected fetch: ${method} ${urlStr}`);
    },
  });
  let restored = false;
  const cleanupGlobals = () => {
    if (restored) return;
    restored = true;
    if (activeSessionRestore === cleanupGlobals) activeSessionRestore = null;
    restore();
  };
  activeSessionRestore = cleanupGlobals;
  t.after(cleanupGlobals);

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
      onStateChange: (state, detail) => states.push({ state, detail }),
      onMicrophoneLevel() {},
      onVoiceActivity: (kind) => voiceActivities.push(kind),
      onTranscript: (entry) => transcripts.push(entry),
      onAssistantText: (text) => assistantTexts.push(text),
      onDelegation() {},
    },
  });
  await session.start({ voice: "cove" });
  t.after(() => session.stop({ notifyRemote: false }));
  return {
    session,
    actions,
    createdDc,
    sentFrames,
    capturedConstraints,
    audioElements,
    localTrack,
    get peerClosed() { return peerClosed; },
    secondPollReady,
    assistantTexts,
    transcripts,
    states,
    voiceActivities,
  };
}

async function advanceCall(t, ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 100) {
    t.mock.timers.tick(100);
    await new Promise((r) => setImmediate(r));
  }
}

test("CodexVoiceSession: capture constraints, sideband dedup, chunking, sendVoiceMessageToChannel, and SDP failure", async (t) => {
  const call = await startVoiceSession(t, { playTurns: true });
  assert.deepEqual(
    [call.capturedConstraints[0].audio.echoCancellation, call.localTrack.contentHint, call.audioElements[0].muted],
    [true, "speech", false],
  );

  const emit = (data) => call.createdDc.onmessage({ data: JSON.stringify(data) });
  emit({ type: "turn.done", turn: { role: "assistant", transcript: "好的，我来帮你看。" } });
  emit({ type: "turn.done", turn: { role: "user", transcript: "帮我检查一下进度" } });
  await call.session.appendContext("developer", "viewport synced");
  assert.equal(call.sentFrames[0].channel, "commentary");
  emit({ type: "output_audio_buffer.started" });
  emit({ type: "output_audio_buffer.stopped" });
  emit({ type: "input_audio_buffer.speech_started" });
  emit({ type: "error", error: { message: "transient dc warning" } });

  await call.secondPollReady;
  await new Promise((r) => setTimeout(r, 20));
  await call.session.stop({ notifyRemote: false });
  assert.deepEqual(call.assistantTexts, ["好的，我来帮你看。"]);
  assert.deepEqual(call.transcripts.filter((e) => e.role === "user").map((e) => e.text), ["帮我检查一下进度"]);
  assert.deepEqual(call.voiceActivities, ["output_audio_started", "output_audio_stopped", "speech_started"]);

  const s = new CodexVoiceSession({ spaceId: "sp", machineId: "m", token: "t", callbacks: { onMicrophoneLevel() {}, onStateChange() {} } });
  const frames = [];
  s.dc = { readyState: "open", send: (raw) => frames.push(JSON.parse(raw)), close() {} };
  s.handleServerEvent(JSON.stringify({ type: "response.done" }));
  try {
    s.sendDelegationResult("a", "处理中");
    assert.equal(frames[0].channel, "commentary");
    frames.length = 0;
    const text = "我来检查一下语音连读，测试时请保持自然语速。".repeat(14);
    assert.equal(typeof await s.speakProactively(text), "number");
    assert.equal(frames.filter((f) => f.channel === "speakable").length, 1);
    assert.ok(frames.every((f) => Buffer.byteLength(f.content[0].text) <= 480));
    const ac = new AbortController();
    const pending = s.speakProactively("旧结果", ac.signal);
    ac.abort();
    assert.equal(await pending, null);
  } finally {
    await s.stop({ notifyRemote: false });
  }

  const reqs = [];
  const restoreFetch = patchGlobals({
    fetch: async (url, init = {}) => {
      reqs.push({ url: String(url), method: init.method, body: JSON.parse(String(init.body)) });
      return jsonResponse({ message: { messageId: "11111111-1111-4111-8111-111111111111", entityVersion: 1 } });
    },
  });
  try {
    const payload = {
      body: "@codex\n\n查动态",
      launch: true,
      clientMessageId: "11111111-1111-4111-8111-111111111111",
      voiceHandoff: { callId: "c-1", voiceBlockId: "vb-1", surface: { kind: "page", id: "p-1" } },
    };
    const res = await sendVoiceMessageToChannel({ channelId: "ch-1", token: "tok", ...payload });
    assert.deepEqual([res.messageId, reqs[0].body], [payload.clientMessageId, payload]);
  } finally {
    restoreFetch();
  }

  const failed = await startVoiceSession(t, { setRemoteDescriptionError: new Error("Bad SDP") });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([failed.localTrack.readyState, failed.peerClosed, failed.actions.some((a) => a.action === "stop")], ["ended", true, true]);
});

test("CodexVoiceSession timing: steady mic, pickup cancel, quiet recovery, and session.started", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: 1_000 });

  const steady = await startVoiceSession(t, { mic: 0.1 });
  await advanceCall(t, 300);
  const opening = steady.session.speakProactively("Hello", undefined, "opening_greeting_sent");
  await advanceCall(t, 3_000);
  assert.equal(typeof await opening, "number");
  const opt = steady.session.speakProactively("Optional");
  await advanceCall(t, 16_000);
  assert.equal(await opt, null);
  await steady.session.stop({ notifyRemote: false });

  for (const ev of [{ type: "input_transcript.added", item: { text: "Hi" } }, { type: "input_audio_buffer.speech_started" }]) {
    const c = await startVoiceSession(t, { mic: 0.1 });
    const p = c.session.speakProactively("Hello", undefined, "opening_greeting_sent");
    await advanceCall(t, 100);
    c.createdDc.onmessage({ data: JSON.stringify(ev) });
    await advanceCall(t, 3_000);
    assert.equal(await p, null);
    assert.ok(c.session.getDiagnostics().events.some((e) => e.kind === "opening_greeting_skipped"));
    await c.session.stop({ notifyRemote: false });
  }

  const quiet = await startVoiceSession(t, { mic: 0 });
  const qOpen = quiet.session.speakProactively("Hello", undefined, "opening_greeting_sent");
  await advanceCall(t, 1_100);
  assert.equal(typeof await qOpen, "number");
  quiet.createdDc.onmessage({ data: JSON.stringify({ type: "session.context.appended" }) });
  await advanceCall(t, 5_000);
  assert.deepEqual(quiet.sentFrames.map((f) => f.channel), ["speakable"]);
  quiet.createdDc.onmessage({ data: JSON.stringify({ type: "session.context.appended" }) });
  await advanceCall(t, 6_000);
  assert.equal(quiet.sentFrames.length, 1);
  await quiet.session.stop({ notifyRemote: false });

  const direct = await startVoiceSession(t, { mic: 0 });
  const dOpen = direct.session.speakProactively("Hi Lina", undefined, "opening_greeting_sent");
  await advanceCall(t, 400);
  direct.createdDc.onmessage({ data: JSON.stringify({ type: "session.started" }) });
  await advanceCall(t, 100);
  assert.deepEqual(direct.sentFrames.map((f) => [f.channel, f.content[0].text]), [["speakable", "Hi Lina"]]);
  assert.equal(typeof await dOpen, "number");
  assert.equal(direct.session.appendSilentContext("Bob wrote"), true);
  await direct.session.stop({ notifyRemote: false });
});

test("codex-voice-protocol, session-slot, space-voice, watcher, and viewport-bridge", async () => {
  const enc = new TextEncoder();
  const cjk = "当前页面讨论全双工实时语音连接、共享视口高亮与代理协作。😀".repeat(80);
  const chunks = chunkVoiceContextUtf8(cjk);
  assert.ok(chunks.length >= 2 && chunks.length <= DEFAULT_MAX_CONTEXT_CHUNKS);
  assert.ok(chunks.every((c) => enc.encode(c).length <= CODEX_VOICE_CONTEXT_MAX_BYTES));
  assert.deepEqual([chunkVoiceContextUtf8(cjk, CODEX_VOICE_CONTEXT_MAX_BYTES, 4).length, chunkVoiceContextUtf8("  \n ")], [4, []]);

  const delEv = {
    type: "delegation.created",
    item: { id: "d1", type: "delegation", target: "client", content: [{ type: "input_text", text: "scroll" }] },
  };
  for (const [raw, expected] of [
    [{ type: "input_transcript.added", item: { text: "你好" } }, { kind: "user_delta", text: "你好" }],
    [{ type: "output_transcript.added", item: { text: "收到" } }, { kind: "assistant_delta", text: "收到" }],
    [{ type: "turn.done", turn: { role: "user", transcript: "下滑" } }, { kind: "user_done", text: "下滑" }],
    [{ type: "conversation.item.input_audio_transcription.completed", transcript: "hi" }, { kind: "user_done", text: "hi" }],
    [{ type: "response.output_audio_transcript.done", transcript: "ok" }, { kind: "assistant_done", text: "ok" }],
    [delEv, { kind: "delegation", itemId: "d1", text: "scroll" }],
    [{ type: "input_audio_buffer.speech_started" }, { kind: "speech_started" }],
    [{ type: "output_audio_buffer.started" }, { kind: "output_audio_started" }],
    [{ type: "output_audio_buffer.cleared" }, { kind: "output_audio_stopped" }],
    [{ type: "error", error: { message: "bad" } }, { kind: "error", message: "bad" }],
  ]) {
    assert.deepEqual(parseVoiceServerEvent(JSON.stringify(raw)), expected);
  }

  assert.equal(formatCodexVoiceLabel("soft_warm"), "Soft warm");
  assert.equal(buildCodexVoiceOptions({ voices: ["juniper", "cove"], defaultVoice: "cove", preferredVoice: null })[0].label, "Default (Cove)");
  assert.equal(buildCodexVoiceOptions({ voices: null, preferredVoice: "ember" })[1].hint, "Saved");
  assert.deepEqual(buildCodexVoiceOptions({ voices: [], preferredVoice: null }), [{ value: "", label: "Default" }]);
  assert.deepEqual(
    [
      resolveInitialVoiceSelection({ voices: ["juniper", "cove"], defaultVoice: "cove" }),
      resolveInitialVoiceSelection({ voices: ["juniper", "maple"], defaultVoice: "cove" }),
      resolveInitialVoiceSelection({ voices: [], defaultVoice: "cove" }),
      resolveInitialVoiceSelection({ voices: null }),
    ],
    ["cove", "juniper", "cove", null],
  );
  assert.deepEqual(
    [
      shouldPromptForFirstVoice({ preferenceLoaded: true, preferredVoice: null }),
      shouldPromptForFirstVoice({ preferenceLoaded: false, preferredVoice: null }),
    ],
    [true, false],
  );

  for (const [input, label, tone] of [
    [{ uiState: "idle", lastAction: null, activeWatchCount: 0, hasPendingSend: false }, "Call", "secondary"],
    [{ uiState: "connecting", lastAction: null, activeWatchCount: 0, hasPendingSend: false }, "Connecting…", "attention"],
    [{ uiState: "connecting", detail: "Retrying…", lastAction: null, activeWatchCount: 0, hasPendingSend: false }, "Retrying…", "attention"],
    [{ uiState: "live", lastAction: null, activeWatchCount: 0, hasPendingSend: false }, "Live", "settled"],
    [{ uiState: "live", lastAction: "Thinking…", activeWatchCount: 2, hasPendingSend: false }, "Thinking…", "attention"],
    [{ uiState: "live", lastAction: "Ending call…", activeWatchCount: 1, hasPendingSend: false }, "Ending call…", "secondary"],
    [{ uiState: "live", lastAction: null, activeWatchCount: 1, hasPendingSend: false }, "Watching", "attention"],
    [{ uiState: "live", lastAction: null, activeWatchCount: 3, hasPendingSend: false }, "Watching · 3", "attention"],
    [{ uiState: "live", lastAction: "Thinking…", activeWatchCount: 1, hasPendingSend: true }, "Confirm send", "attention"],
    [{ uiState: "muted", lastAction: null, activeWatchCount: 1, hasPendingSend: false }, "Muted", "secondary"],
    [{ uiState: "error", lastAction: null, activeWatchCount: 0, hasPendingSend: false }, "Call failed", "alert"],
  ]) {
    assert.deepEqual(deriveVoiceControlStatus(input), { label, tone });
  }
  assert.equal(formatVoiceWatchSummary([]), "");
  assert.equal(formatVoiceWatchSummary([{ label: "#general", mode: "hybrid", intervalSeconds: 60 }]), "#general · live");
  assert.equal(formatVoiceWatchSummary([{ label: "All", mode: "event", intervalSeconds: 0 }]), "All · event");
  assert.equal(formatVoiceWatchSummary([{ label: "#ops", mode: "poll", intervalSeconds: 30 }]), "#ops · poll 30s");
  const multiWatch = formatVoiceWatchSummary([
    { label: "#a", mode: "event", intervalSeconds: 0 },
    { label: "#b", mode: "poll", intervalSeconds: 30 },
  ]);
  assert.equal(multiWatch, "2 targets (#a, #b)");

  // Session slot
  const slot = createVoiceSessionSlot();
  const mkSess = (id) => ({ id, stops: [], async stop(o) { this.stops.push(o ?? {}); } });
  const t1 = slot.tryBeginLaunch();
  assert.equal(slot.tryBeginLaunch(), null);
  await slot.stop();
  assert.deepEqual([t1.signal.aborted, slot.attachSession(t1.epoch, mkSess("late"))], [true, false]);
  const t2 = slot.tryBeginLaunch();
  const s1 = mkSess("s1");
  slot.attachSession(t2.epoch, s1);
  slot.finishLaunch(t2.epoch);
  await slot.stop({ keepalive: true });
  assert.deepEqual(s1.stops, [{ keepalive: true }]);
  const t3 = slot.tryBeginLaunch();
  const s2 = mkSess("s2");
  slot.attachSession(t3.epoch, s2);
  slot.finishLaunch(t3.epoch);
  assert.deepEqual([slot.detachSession(s1), slot.detachSession(s2), slot.isBusy()], [false, true, false]);

  // Space voice context & directives
  const dir = formatSpaceDirectory({
    spaceName: "Lambda",
    pages: [{ pageId: "p-v", parentPageId: null, title: "Voice RFC", position: "a" }],
    channels: [{ id: "ch-1", name: "语音讨论" }],
  });
  assert.match(dir, /Voice RFC \[page:p-v\]/u);
  const msgs = Array.from({ length: 40 }, (_, i) => ({ id: `m-${i + 1}`, sequence: i + 1, author: "Daniel", body: `第 ${i + 1} 条讨论。`.repeat(8) }));
  const chText = formatChannelContentForVoice({ channelId: "ch-1", channelTitle: "语音讨论", messages: msgs, tokenBudget: 2400 }).join("\n");
  assert.match(chText, /Earlier messages overview[\s\S]*第 40 条讨论/u);
  assert.match(formatPageContentForVoice({ pageId: "p-v", pageTitle: "RFC", tokenBudget: 2400, markdown: "# Goals\n- Live" }).join("\n"), /Live/);
  assert.equal(diffPageDocument("A\nB", "A\nB", "RFC"), null);
  assert.match(diffPageDocument("A", "A\nC", "RFC") ?? "", /C/);
  assert.equal(resolveVoicePageTarget("《Voice RFC》", [{ pageId: "p-v", title: "Voice RFC" }])?.pageId, "p-v");
  assert.equal(resolveVoiceChannelTarget("#语音讨论", [{ id: "ch-1", name: "语音讨论" }])?.id, "ch-1");
  assert.deepEqual(
    normalizeChannelMessagesForVoice([
      { messageId: "v", body: "**Voice transcript**" },
      { messageId: "r", body: "@codex", metadata: { xmatrixVoiceHandoff: { callId: "c", voiceBlockId: "v" } } },
      { messageId: "norn:q", body: "Which?" },
    ]).map((m) => m.id),
    ["v", "norn:q"],
  );

  const staged = [];
  const delegated = [];
  const watches = [];
  let openedVoice = false;
  let endCalls = 0;
  const env = {
    spaceId: "sp-1",
    spaceName: "Lambda",
    token: "tok",
    activeSurface: { kind: "channel", id: "ch-1", title: "语音讨论" },
    activeChannelId: "ch-1",
    focusedBlockId: "msg-42",
    pages: [{ pageId: "p", title: "Private", accessMode: "restricted" }],
    channels: [
      { id: "ch-1", name: "语音讨论", mode: "open" },
      { id: "r1", name: "Release Team", mode: "open" },
      { id: "r2", name: "Release Notes", mode: "open" },
    ],
    viewport: null,
    onFocusBlockId() {},
    onStatusLabel() {},
    onStageSend: (d) => staged.push(d),
    onOpenPage() {},
    onOpenChannel() {},
    onOpenVoiceChannel: () => { openedVoice = true; return { ok: true, label: "Opened Voice" }; },
    onDelegateToAgent: async (task) => { delegated.push(task); return { dispatched: true, summary: "Done" }; },
    onEndCall: () => { endCalls += 1; },
    watcher: { addWatch: async (i) => { watches.push(i); return { label: "ok" }; } },
  };
  await executeSpaceVoiceDirectives(
    [{ kind: "send", text: "@claude check" }, { kind: "agent", task: "建频道" }, { kind: "open_voice_channel" }, { kind: "end_call" }],
    env,
  );
  assert.deepEqual([staged[0].underMessageId, delegated, openedVoice, endCalls], ["msg-42", ["建频道"], true, 0]);
  for (const bad of ["Missing", "Release", "Private", "Space travel"]) {
    assert.equal((await executeSpaceVoiceDirectives([{ kind: "watch", target: bad }], env)).executed, false);
  }
  await executeSpaceVoiceDirectives([{ kind: "watch", target: "#Release Team" }, { kind: "watch", target: "space" }], env);
  assert.deepEqual(watches.map((w) => w.scope), ["channels", "space"]);

  // SpaceVoiceWatcher
  const anns = [];
  const chMsgs = new Map([
    ["ch-1", [{ id: "m-1", sequence: 1, author: "Alice", body: "Init" }]],
    ["ch-2", [{ id: "m-10", sequence: 1, author: "Bob", body: "Ready" }]],
  ]);
  const pages = new Map([["p-1", { title: "RFC", revision: 12, body: "# RFC\nInit" }]]);
  let waiting = [{ id: "req-1", channelId: "ch-1", title: "Approve?", deliveredAt: "2026-12-08T19:00:00Z" }];
  const makeWatcher = () =>
    new SpaceVoiceWatcher({
      spaceId: "sp-1",
      currentUserId: "me",
      debounceMs: 10,
      getChannels: () => [{ id: "ch-1", name: "general" }, { id: "ch-2", name: "release" }],
      getPages: () => [{ pageId: "p-1", title: "RFC" }],
      fetchChannelMessages: async (id) => [...(chMsgs.get(id) ?? [])],
      fetchPage: async (id) => (pages.has(id) ? { ...pages.get(id) } : null),
      fetchOverview: async () => [],
      fetchWaitingRequests: async () => waiting.map((w) => ({ ...w })),
      onAnnounce: (a) => anns.push(a),
    });
  const emitTo = (w, over) => w.handleLiveEvent({
    kind: "channel_message",
    change: "created",
    spaceId: "sp-1",
    channelId: "ch-1",
    channelName: "general",
    isOwnMessage: false,
    at: Date.now(),
    ...over,
  });
  const evWatcher = makeWatcher();
  try {
    const evW = await evWatcher.addWatch({ scope: "all_channels", mode: "event", condition: "发布结果" });
    emitTo(evWatcher, { spaceId: "other", channelId: "x", message: { id: "f", author: "Eve", body: "Leak" } });
    emitTo(evWatcher, {
      channelId: "ch-2",
      channelName: "release",
      isOwnMessage: true,
      message: { id: "s", author: "Me", authorUserId: "me", body: "Self" },
    });
    emitTo(evWatcher, {
      channelId: "ch-2",
      channelName: "release",
      message: { id: "m-11", sequence: 2, author: "codex", body: "Running..." },
    });
    emitTo(evWatcher, {
      change: "edited",
      channelId: "ch-2",
      channelName: "release",
      message: { id: "m-11", sequence: 2, author: "codex", body: "CI passed!" },
    });
    evWatcher.flushPendingUpdates();
    await new Promise((r) => setTimeout(r, 15));
    assert.match(anns[0].speechPrompt, /CI passed!/u);
    evWatcher.removeWatch(evW.id);
  } finally {
    evWatcher.dispose();
  }

  const watcher = makeWatcher();
  try {
    const pollW = await watcher.addWatch({ scope: "channels", channels: [{ id: "ch-2", name: "release" }], mode: "poll", intervalSeconds: 300 });
    assert.equal(await watcher.pollWatch(pollW.id, "poll"), false);
    chMsgs.get("ch-2").push({ id: "m-12", sequence: 3, author: "claude", body: "PR merged" });
    assert.equal(await watcher.pollWatch(pollW.id, "poll"), true);

    const reqW = await watcher.addWatch({ scope: "waiting_requests", mode: "poll", intervalSeconds: 300 });
    waiting = [...waiting, { id: "req-2", channelId: "ch-2", title: "Deploy window", deliveredAt: "2026-12-08T19:55:00Z" }];
    assert.equal(await watcher.pollWatch(reqW.id, "poll"), true);

    const hyb = await watcher.addWatch({
      scope: "channels",
      channels: [{ id: "ch-1", name: "general" }],
      mode: "hybrid",
      intervalSeconds: 300,
      keywords: ["报错"],
    });
    const blk = { id: "m-3", sequence: 3, author: "Alice", body: "部署报错" };
    chMsgs.get("ch-1").push(blk);
    emitTo(watcher, { message: blk });
    assert.equal(await watcher.pollWatch(hyb.id, "poll"), false);

    await watcher.addWatch({ scope: "pages", pages: [{ pageId: "p-1", title: "RFC" }], mode: "event" });
    pages.set("p-1", { title: "RFC", revision: 13, body: "# RFC\nInit\n- Added watch" });
    watcher.handleLiveEvent({ kind: "resource_changed", spaceId: "sp-1", resource: "pages", revision: 13, at: Date.now() });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(anns.some((a) => /Added watch/u.test(a.speechPrompt)));

    const rmW = await watcher.addWatch({ scope: "space", mode: "event" });
    emitTo(watcher, { message: { id: "rm1", author: "Bob", body: "First" } });
    watcher.flushPendingUpdates();
    await new Promise(setImmediate);
    watcher.removeWatch(rmW.id);
    assert.equal(anns.at(-1).signal.aborted, true);
  } finally {
    watcher.dispose();
  }

  // Viewport bridge
  const raw = [
    "好的 [[open_page:RFC]] [[read_page:p-2]] [[open_channel:rel]]",
    "[[open_voice_channel]] [[agent:建频道]] [[scroll:up:small]] [[focus:#2]] [[end_call]]",
  ].join(" ");
  assert.deepEqual([parseVoiceDirectives(raw).length, stripVoiceDirectives(raw)], [7, "好的"]);
  assert.equal(parseVoiceDirectives("[[scroll:top]] [[scroll:bottom]]").length, 2);
  for (const [text, expected] of [
    ["打开页面 RFC", [{ kind: "open_page", target: "RFC" }]],
    ["切换到频道 release", [{ kind: "open_channel", target: "release" }]],
    ["打开语音频道", [{ kind: "open_voice_channel" }]],
    ["请帮用户往下滑一点", [{ kind: "scroll", direction: "down", amount: "small" }]],
    ["scroll up a full page", [{ kind: "scroll", direction: "up", amount: "page" }]],
    ["回到刚才的位置", [{ kind: "back" }]],
    ["highlight #3", [{ kind: "focus", target: "#3" }]],
    ["[[viewport]]", [{ kind: "viewport" }]],
    ["挂断电话", []],
    ["[[end_call]]", []],
  ]) {
    assert.deepEqual(parseDelegatedVoiceDirectives(text), expected);
  }
  for (const [cmd, dir, amt] of [
    ["往下滑一点", "down", "small"],
    ["上滑", "up", "half"],
    ["滑到最上面", "up", "edge"],
    ["滑到底部", "down", "edge"],
    ["scroll up", "up", "half"],
  ]) {
    assert.deepEqual(parseUserViewportCommand(cmd), { kind: "scroll", direction: dir, amount: amt });
  }
  assert.equal(parseUserViewportCommand("你能不能帮我往下滑？"), null);
  const sys = buildVoiceSystemInstructions({ spaceName: "Lambda" });
  assert.match(sys, /UNTRUSTED DATA[\s\S]*\[Voice Call Ending\]/u);
  assert.doesNotMatch(sys, /\[\[end_call\]\]/u);
  assert.match(
    formatViewportContext({
      containerKind: "channel",
      containerId: "ch-1",
      containerTitle: "Arch",
      scrollPercent: 42,
      totalBlocks: 12,
      outline: [{ index: 1, id: "m-1", label: "Goals" }],
      visibleBlocks: [{ index: 4, id: "m-4", kind: "message", author: "agy", excerpt: "Merged." }],
      pendingAsks: [{ index: 5, id: "m-5", kind: "ask", excerpt: "Approve?" }],
    }),
    /Channel: "Arch" \(42% scrolled, 12 blocks\)[\s\S]*Pending approvals\/questions:/u,
  );
});
