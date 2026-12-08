import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isCodexVoiceName,
  isCodexVoiceRequestId,
  isCodexVoiceSessionId,
  parseCodexVoicePreference,
  parseCodexVoiceRequest,
  parseCodexVoiceResult,
} from "../dist/index.js";

const requestId = "voice:00000000-0000-4000-8000-000000000001";
const sessionId = "00000000-0000-4000-8000-000000000002";

test("codex voice request parser validates start, append_context, and stop payloads", () => {
  assert.equal(isCodexVoiceRequestId(requestId), true);
  assert.equal(isCodexVoiceRequestId("logs:00000000-0000-4000-8000-000000000001"), false);
  assert.equal(isCodexVoiceSessionId(sessionId), true);

  const start = parseCodexVoiceRequest({
    type: "machine_codex_voice",
    requestId,
    sessionId,
    action: "start",
    sdpOffer: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n",
    voice: "marin",
    instructions: "Help navigate the document.",
    brainInstructions: "Think autonomously across the Space using dynamic tools.",
    initialItems: [
      { role: "developer", text: "Outline" },
      { role: "developer", text: "a".repeat(3_500) },
    ],
    dynamicTools: [
      {
        name: "space_overview",
        description: "Inspect Space overview.",
        inputSchema: { type: "object", properties: {} },
      },
    ],
  });
  assert.equal(start.action, "start");
  assert.equal(start.voice, "marin");
  assert.equal(start.initialItems?.length, 2);
  assert.equal(start.dynamicTools?.length, 1);

  const append = parseCodexVoiceRequest({
    requestId,
    sessionId,
    action: "append_context",
    role: "developer",
    text: "User scrolled to section 2. " + "x".repeat(6_000),
  });
  assert.equal(append.action, "append_context");

  const appendSpeech = parseCodexVoiceRequest({
    requestId,
    sessionId,
    action: "append_speech",
    text: "Update in #release: beta.510 is now live.",
  });
  assert.deepEqual(appendSpeech, {
    requestId,
    sessionId,
    action: "append_speech",
    text: "Update in #release: beta.510 is now live.",
  });

  const toolResult = parseCodexVoiceRequest({
    requestId,
    sessionId,
    action: "tool_result",
    callId: "call-1",
    success: true,
    text: "Space overview payload",
  });
  assert.deepEqual(toolResult, {
    requestId,
    sessionId,
    action: "tool_result",
    callId: "call-1",
    success: true,
    text: "Space overview payload",
  });

  const poll = parseCodexVoiceRequest({
    requestId,
    sessionId,
    action: "poll_events",
    afterSeq: 3,
    waitMs: 8_000,
  });
  assert.deepEqual(poll, {
    requestId,
    sessionId,
    action: "poll_events",
    afterSeq: 3,
    waitMs: 8_000,
  });

  const listVoices = parseCodexVoiceRequest({ requestId, sessionId, action: "list_voices" });
  assert.deepEqual(listVoices, { requestId, sessionId, action: "list_voices" });

  const stop = parseCodexVoiceRequest({ requestId, sessionId, action: "stop" });
  assert.deepEqual(stop, { requestId, sessionId, action: "stop" });

  assert.equal(isCodexVoiceName("cove"), true);
  assert.equal(isCodexVoiceName("BadVoice"), false);
  assert.deepEqual(parseCodexVoicePreference({ voice: "juniper" }), { voice: "juniper" });
  assert.deepEqual(parseCodexVoicePreference({ voice: null }), { voice: null });
  for (const invalidPref of [{}, { voice: "" }, { voice: "Cove" }, { voice: 123 }]) {
    assert.throws(() => parseCodexVoicePreference(invalidPref));
  }

  for (const invalid of [
    { requestId: "bad", sessionId, action: "stop" },
    { requestId, sessionId: "bad", action: "stop" },
    { requestId, sessionId, action: "start", sdpOffer: "   " },
    { requestId, sessionId, action: "start", sdpOffer: "x".repeat(70_000) },
    { requestId, sessionId, action: "append_context", role: "system", text: "hi" },
    { requestId, sessionId, action: "append_speech", text: "   " },
    { requestId, sessionId, action: "tool_result", callId: "", success: true, text: "ok" },
    { requestId, sessionId, action: "tool_result", callId: "c1", success: "yes", text: "ok" },
    {
      requestId,
      sessionId,
      action: "start",
      sdpOffer: "v=0",
      dynamicTools: [{ name: "BadTool", description: "x", inputSchema: {} }],
    },
    { requestId, sessionId, action: "poll_events", afterSeq: -1 },
    { requestId, sessionId, action: "poll_events", afterSeq: 0, waitMs: 30_000 },
    { requestId, sessionId, action: "unknown" },
  ]) {
    assert.throws(() => parseCodexVoiceRequest(invalid));
  }
});

test("codex voice result parser enforces action, status, and session binding", () => {
  const ready = parseCodexVoiceResult(
    {
      sessionId,
      action: "start",
      status: "ready",
      sdpAnswer: "v=0\r\n",
      threadId: "thread-1",
    },
    { sessionId, action: "start" },
  );
  assert.equal(ready.status, "ready");
  assert.equal(ready.sdpAnswer, "v=0\r\n");

  const polled = parseCodexVoiceResult(
    {
      sessionId,
      action: "poll_events",
      status: "events",
      nextSeq: 3,
      events: [
        { seq: 1, kind: "user_done", text: "往下滑" },
        { seq: 2, kind: "delegation", text: "[[scroll:down]]", itemId: "del-1" },
        { seq: 3, kind: "tool_call", text: "{\"query\":\"RFC\"}", itemId: "call-7", tool: "space_page_search" },
      ],
    },
    { sessionId, action: "poll_events" },
  );
  assert.equal(polled.status, "events");
  assert.equal(polled.nextSeq, 3);
  assert.equal(polled.events?.length, 3);
  assert.equal(polled.events?.[2]?.tool, "space_page_search");

  assert.equal(
    parseCodexVoiceResult(
      { sessionId, action: "append_speech", status: "sent" },
      { sessionId, action: "append_speech" },
    ).status,
    "sent",
  );

  assert.equal(
    parseCodexVoiceResult(
      { sessionId, action: "tool_result", status: "sent" },
      { sessionId, action: "tool_result" },
    ).status,
    "sent",
  );

  const catalog = parseCodexVoiceResult(
    {
      sessionId,
      action: "list_voices",
      status: "voices",
      voices: ["juniper", "cove", "cove"],
      defaultVoice: "cove",
    },
    { sessionId, action: "list_voices" },
  );
  assert.deepEqual(catalog, {
    sessionId,
    action: "list_voices",
    status: "voices",
    voices: ["juniper", "cove"],
    defaultVoice: "cove",
  });

  assert.equal(
    parseCodexVoiceResult(
      { sessionId, action: "stop", status: "stopped" },
      { sessionId, action: "stop" },
    ).status,
    "stopped",
  );

  for (const invalid of [
    { sessionId, action: "start", status: "ready" },
    { sessionId, action: "stop", status: "ready", sdpAnswer: "v=0" },
    { sessionId, action: "poll_events", status: "events" },
    { sessionId, action: "list_voices", status: "voices" },
    { sessionId, action: "list_voices", status: "voices", voices: ["BadVoice"] },
    { sessionId, action: "start", status: "failed" },
    { sessionId: "00000000-0000-4000-8000-000000000099", action: "start", status: "ready", sdpAnswer: "v=0" },
  ]) {
    assert.throws(() => parseCodexVoiceResult(invalid, { sessionId, action: "start" }));
  }
});
