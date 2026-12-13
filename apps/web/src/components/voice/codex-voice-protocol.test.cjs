const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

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

const encoder = new TextEncoder();

test("chunks multi-byte CJK and emoji viewport context strictly under 500 UTF-8 bytes", () => {
  const cjk = "当前页面讨论全双工实时语音连接、共享视口高亮与代理协作。😀".repeat(80);
  const chunks = chunkVoiceContextUtf8(cjk);
  assert.ok(chunks.length >= 2 && chunks.length <= DEFAULT_MAX_CONTEXT_CHUNKS);
  for (const chunk of chunks) {
    assert.ok(
      encoder.encode(chunk).length <= CODEX_VOICE_CONTEXT_MAX_BYTES,
      `chunk exceeded ${CODEX_VOICE_CONTEXT_MAX_BYTES} bytes: ${encoder.encode(chunk).length}`,
    );
    assert.ok(chunk.length > 0);
  }
  assert.equal(chunkVoiceContextUtf8(cjk, CODEX_VOICE_CONTEXT_MAX_BYTES, 4).length, 4);
});

test("returns empty array for blank context", () => {
  assert.deepEqual(chunkVoiceContextUtf8("   \n\t  "), []);
});

test("parses Frameless Bidi v3 and Realtime transcript, delegation, and error events", () => {
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "input_transcript.added", item: { text: "你好" } })),
    { kind: "user_delta", text: "你好" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "output_transcript.added", item: { text: "收到" } })),
    { kind: "assistant_delta", text: "收到" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "turn.done", turn: { role: "user", transcript: "往下滚一点" } })),
    { kind: "user_done", text: "往下滚一点" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "turn.done", turn: { role: "assistant", transcript: "好的 [[scroll:down]]" } })),
    { kind: "assistant_done", text: "好的 [[scroll:down]]" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "conversation.item.input_audio_transcription.completed", transcript: "hello" })),
    { kind: "user_done", text: "hello" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "response.output_audio_transcript.done", transcript: "hi there" })),
    { kind: "assistant_done", text: "hi there" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({
      type: "delegation.created",
      item: {
        id: "del-1",
        type: "delegation",
        target: "client",
        content: [{ type: "input_text", text: "scroll down" }],
      },
    })),
    { kind: "delegation", itemId: "del-1", text: "scroll down" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "input_audio_buffer.speech_started" })),
    { kind: "speech_started" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "output_audio_buffer.started" })),
    { kind: "output_audio_started" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "output_audio_buffer.stopped" })),
    { kind: "output_audio_stopped" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "output_audio_buffer.cleared" })),
    { kind: "output_audio_stopped" },
  );
  assert.deepEqual(
    parseVoiceServerEvent(JSON.stringify({ type: "error", error: { message: "Context append text must not exceed 500 bytes" } })),
    { kind: "error", message: "Context append text must not exceed 500 bytes" },
  );
});

test("formats voice labels and builds Settings options without inventing unavailable voices", () => {
  assert.equal(formatCodexVoiceLabel("cove"), "Cove");
  assert.equal(formatCodexVoiceLabel("soft_warm"), "Soft warm");

  assert.deepEqual(
    buildCodexVoiceOptions({
      voices: ["juniper", "cove"],
      defaultVoice: "cove",
      preferredVoice: null,
    }),
    [
      { value: "", label: "Default (Cove)" },
      { value: "juniper", label: "Juniper" },
      { value: "cove", label: "Cove", hint: "Default" },
    ],
  );

  // When the daemon catalog is unavailable, keep only Default and the saved choice so it can be cleared.
  assert.deepEqual(
    buildCodexVoiceOptions({
      voices: null,
      preferredVoice: "ember",
    }),
    [
      { value: "", label: "Default" },
      { value: "ember", label: "Ember", hint: "Saved" },
    ],
  );

  assert.deepEqual(
    buildCodexVoiceOptions({
      voices: [],
      preferredVoice: null,
    }),
    [{ value: "", label: "Default" }],
  );
});

test("resolves first-run voice preselection and prompts only when preference is loaded and unset", () => {
  assert.equal(resolveInitialVoiceSelection({ voices: ["juniper", "cove"], defaultVoice: "cove" }), "cove");
  assert.equal(resolveInitialVoiceSelection({ voices: ["juniper", "maple"], defaultVoice: "cove" }), "juniper");
  assert.equal(resolveInitialVoiceSelection({ voices: [], defaultVoice: "cove" }), "cove");
  assert.equal(resolveInitialVoiceSelection({ voices: null }), null);

  assert.equal(shouldPromptForFirstVoice({ preferenceLoaded: true, preferredVoice: null }), true);
  assert.equal(shouldPromptForFirstVoice({ preferenceLoaded: true, preferredVoice: "cove" }), false);
  assert.equal(shouldPromptForFirstVoice({ preferenceLoaded: false, preferredVoice: null }), false);
});

test("derives concise in-place voice status labels and semantic tones", () => {
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "idle", lastAction: null, activeWatchCount: 0, hasPendingSend: false }),
    { label: "Voice", tone: "secondary" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "connecting", lastAction: null, activeWatchCount: 0, hasPendingSend: false }),
    { label: "Connecting…", tone: "attention" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({
      uiState: "connecting",
      detail: "Retrying via Studio Server…",
      lastAction: null,
      activeWatchCount: 0,
      hasPendingSend: false,
    }),
    { label: "Retrying…", tone: "attention" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "live", lastAction: null, activeWatchCount: 0, hasPendingSend: false }),
    { label: "Live", tone: "settled" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "live", lastAction: "Thinking across Space…", activeWatchCount: 2, hasPendingSend: false }),
    { label: "Thinking…", tone: "attention" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "live", lastAction: "Ending call…", activeWatchCount: 1, hasPendingSend: false }),
    { label: "Ending call…", tone: "secondary" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "live", lastAction: null, activeWatchCount: 1, hasPendingSend: false }),
    { label: "Watching", tone: "attention" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "live", lastAction: null, activeWatchCount: 3, hasPendingSend: false }),
    { label: "Watching · 3", tone: "attention" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "live", lastAction: "Thinking across Space…", activeWatchCount: 1, hasPendingSend: true }),
    { label: "Confirm send", tone: "attention" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "muted", lastAction: null, activeWatchCount: 1, hasPendingSend: false }),
    { label: "Muted", tone: "secondary" },
  );
  assert.deepEqual(
    deriveVoiceControlStatus({ uiState: "error", lastAction: null, activeWatchCount: 0, hasPendingSend: false }),
    { label: "Voice failed", tone: "alert" },
  );
});

test("formats active watch summaries cleanly for the anchored status popover", () => {
  assert.equal(formatVoiceWatchSummary([]), "");
  assert.equal(
    formatVoiceWatchSummary([{ label: "#general", mode: "hybrid", intervalSeconds: 60 }]),
    "#general · live",
  );
  assert.equal(
    formatVoiceWatchSummary([{ label: "All Space", mode: "event", intervalSeconds: 0 }]),
    "All Space · event",
  );
  assert.equal(
    formatVoiceWatchSummary([{ label: "#ops", mode: "poll", intervalSeconds: 30 }]),
    "#ops · poll 30s",
  );
  assert.equal(
    formatVoiceWatchSummary([
      { label: "#general", mode: "hybrid", intervalSeconds: 60 },
      { label: "#ops", mode: "poll", intervalSeconds: 30 },
    ]),
    "2 targets (#general, #ops)",
  );
});
