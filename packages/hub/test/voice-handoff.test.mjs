import assert from "node:assert/strict";
import { test } from "node:test";
import { callerMessageMetadata, isDocumentBlockRecord, voiceHandoffOf, activityMessageKind } from "@xmatrix/protocol";
import { resolveVoiceFinalWithSource, voiceFinal, voiceRequest, voiceHandoffMetadata } from "../src/voice-handoff.ts";
import { renderAgentTurnMessage } from "../src/agent-turn-message.ts";
import { renderLaunchContext } from "../src/agent-launch-context.ts";
import { agentChannelMessageDeliveryIntent, agentChannelMessageMaySteer, shouldResolveDefaultWorkTarget }
  from "../src/runtime-transport/channel-message-frame.ts";
import { isVisibleDocumentChunk } from "../src/channel-document-adapter.ts";

const handoffId = "12345678-0000-4000-8000-000000000001";
const previous = "12345678-0000-4000-8000-000000000002";
const sentAt = "2026-01-01T12:00:00Z";
const callId = "call-1";
const input = { callId, voiceBlockId: "transcript" };
const post = { body: "@codex\nCheck launch", launch: true, clientMessageId: handoffId, voiceHandoff: input };
const transcript = {
  spaceId: "space", mode: "open", authorId: "u", body: "**Voice transcript**\n\n- **You**: Check launch",
  metadata: { xmatrixProvenance: "system_fact", voiceBlock: { callId, segmentIndex: 1, startedAt: sentAt, mode: "global" } },
};
const message = { from: { kind: "user", label: "Ann", userId: "u" }, channelId: "c", sentAt, sequence: 1,
  messageId: "transcript", body: transcript.body, metadata: transcript.metadata };
const read = async () => transcript;
const open = async () => true;
const recipient = { agentName: "codex", instanceId: "c:1" };

test("handoff is a runtime task at cold start and steer, never a second document block or a prompt in history", async () => {
  const metadata = await voiceHandoffMetadata(voiceRequest(post), "u", read, open);
  // The realtime handoff can arrive before the first transcript line.
  const empty = async () => ({ ...transcript, body: "**Voice transcript**" });
  assert.deepEqual(await voiceHandoffMetadata(input, "u", empty, open), metadata);
  const task = { ...message, messageId: handoffId, sequence: 2, entityVersion: 1, body: post.body, metadata };
  assert.equal(isDocumentBlockRecord(message), true);
  assert.equal(isVisibleDocumentChunk(task), false);
  assert.equal(isDocumentBlockRecord(task), false);
  assert.equal(voiceHandoffOf(callerMessageMetadata(metadata)), undefined);
  assert.equal(agentChannelMessageDeliveryIntent(message, recipient), "context");
  const cold = renderLaunchContext({ channelId: "c", complete: true, messages: [message, task],
    startedForId: handoffId, readAt: sentAt });
  assert.equal(cold.text, undefined);
  assert.equal(cold.throughSequence, 2);
  assert.equal(cold.startedFor.body, post.body);
  assert.equal(cold.startedForPrompt, renderAgentTurnMessage(task, recipient, sentAt));
  assert.match(cold.startedForPrompt, /under:transcript final/);
  assert.ok(!cold.startedForPrompt.includes("under:" + handoffId));
  assert.match(cold.startedForPrompt, /"kind":"end_call"/);
  const steer = { ...task, body: "only today" };
  assert.equal(agentChannelMessageMaySteer(steer, recipient), true);
  assert.equal(shouldResolveDefaultWorkTarget({ ...steer, senderKind: "user", messageKind: activityMessageKind(undefined, metadata) }), true);
  const ordinary = { ...task, metadata: {}, messageId: "later", sequence: 3, body: "continue by text" };
  const later = renderLaunchContext({ channelId: "c", complete: true, messages: [message, task, ordinary],
    startedForId: "later", readAt: sentAt });
  assert.match(later.text, /Voice transcript/);
  assert.doesNotMatch(later.text + later.startedForPrompt, /@codex|end_call|voice handoff/);
});

test("handoff input cannot confer authority, hide an edit, or include arbitrary view data", async () => {
  for (const changes of [{ clientMessageId: "unknown" }, { launch: false }, { metadata: {} }, { attachments: [] },
    { senderAgentId: "agent" }, { body: "/stop @codex:1" }, { voiceHandoff: { ...input, previousHandoffId: handoffId } },
    { voiceHandoff: { ...input, surface: { kind: "page", id: "p", title: "private" } } }]) {
    assert.equal(voiceRequest({ ...post, ...changes }), undefined, JSON.stringify(changes));
  }
  for (const changes of [{ mode: "closed" }, { authorId: "someone" }, { body: "unrelated" }, { metadata: {} }]) {
    assert.equal(await voiceHandoffMetadata(input, "u", async () => ({ ...transcript, ...changes }), open), undefined);
  }
  assert.equal(await voiceHandoffMetadata({ ...input, callId: "other" }, "u", read, open), undefined);
  const task = { ...input, previousHandoffId: previous, surface: { kind: "page", id: "p" } };
  const lookup = async id => id === previous ? { ...transcript, metadata: { xmatrixVoiceHandoff: input } } : transcript;
  assert.equal(await voiceHandoffMetadata(task, "u", read, open), undefined);
  assert.equal(await voiceHandoffMetadata(task, "u", lookup, async () => false), undefined);
  assert.deepEqual(voiceHandoffOf(await voiceHandoffMetadata(task, "u", lookup,
    async (space, s) => space === "space" && s.id === "p")), task);
  const anchored = async () => ({ ...transcript, mode: "closed", metadata: {
    voiceBlock: { ...transcript.metadata.voiceBlock, mode: "channel" } } });
  assert.deepEqual(voiceHandoffOf(await voiceHandoffMetadata(input, "u", anchored, open)), input);
  const crossView = { ...input, surface: task.surface };
  assert.deepEqual(voiceHandoffOf(await voiceHandoffMetadata(crossView, "u", anchored, open)), crossView);
  assert.equal(await voiceHandoffMetadata(crossView, "u", anchored, async () => false), undefined);
});

test("only an exact structured goodbye with unique keys can carry a call action", () => {
  const voiceAction = { kind: "end_call", callId, handoffId };
  const farewell = { goodbye: "拜拜！", voiceAction };
  const raw = JSON.stringify(farewell);
  assert.deepEqual(voiceFinal(raw, "execution"), farewell);
  assert.equal(voiceFinal(raw, undefined), undefined);
  const dupGoodbye = `{"voiceAction":${JSON.stringify(voiceAction)},"goodbye":"第一句","goodbye":"第二句"}`;
  const dupAction = `{"voiceAction":${JSON.stringify(voiceAction)},"voiceAction":${JSON.stringify(voiceAction)},"goodbye":"拜拜！"}`;
  for (const value of ["拜拜！[[end_call]]", "Example: " + raw, "```json\n" + raw + "\n```",
    JSON.stringify({ ...farewell, goodbye: "" }), JSON.stringify({ ...farewell, extra: "x" }),
    dupGoodbye, dupAction]) {
    assert.equal(voiceFinal(value, "execution"), undefined);
  }
});

test("resolveVoiceFinalWithSource separates ordinary prose from rejected or unavailable voice actions", async () => {
  const voiceAction = { kind: "end_call", callId, handoffId };
  const raw = JSON.stringify({ goodbye: "拜拜！", voiceAction });

  // Ordinary prose bypasses voice source verification and returns undefined.
  let proseCalls = 0;
  assert.equal(await resolveVoiceFinalWithSource("普通中文回复", "execution", "agent", async () => {
    proseCalls += 1;
    return { metadata: {} };
  }), undefined);
  assert.equal(proseCalls, 0);

  const matched = await resolveVoiceFinalWithSource(raw, "execution", "agent", async () => ({
    metadata: { xmatrixVoiceHandoff: { callId, voiceBlockId: "transcript" } },
  }));
  assert.deepEqual(matched, { goodbye: "拜拜！", voiceAction });

  // Wrong callId rejects control JSON with 403 instead of committing raw JSON as ordinary prose.
  await assert.rejects(
    resolveVoiceFinalWithSource(raw, "execution", "agent", async () => ({
      metadata: { xmatrixVoiceHandoff: { callId: "other-call", voiceBlockId: "transcript" } },
    })),
    (err) => err?.status === 403 && err?.code === "voice_action_source_mismatch" && err?.retryable === false,
  );

  // Definitive 404/403/409 source rejections fail immediately with 403 (no retry, no raw JSON commit).
  for (const status of [403, 404, 409]) {
    let calls = 0;
    await assert.rejects(
      resolveVoiceFinalWithSource(raw, "execution", "agent", async () => {
        calls += 1;
        throw Object.assign(new Error("missing"), { status });
      }, async () => {}),
      (err) => err?.status === 403 && err?.code === "voice_action_source_mismatch" && err?.retryable === false,
    );
    assert.equal(calls, 1, `status ${status} must not retry`);
  }

  // Single transient timeout recovers via bounded retry and resolves cleanly once.
  let flakyCalls = 0;
  const delays = [];
  const recovered = await resolveVoiceFinalWithSource(raw, "execution", "agent", async () => {
    flakyCalls += 1;
    if (flakyCalls === 1) throw new Error("statement timeout");
    return { metadata: { xmatrixVoiceHandoff: { callId, voiceBlockId: "transcript" } } };
  }, async (ms) => { delays.push(ms); });
  assert.deepEqual(recovered, { goodbye: "拜拜！", voiceAction });
  assert.equal(flakyCalls, 2);
  assert.deepEqual(delays, [50]);

  // Persistent transient DB timeout / 408 exhausts retries and fails closed with retryable 503.
  let persistentCalls = 0;
  await assert.rejects(
    resolveVoiceFinalWithSource(raw, "execution", "agent", async () => {
      persistentCalls += 1;
      throw new Error("statement timeout");
    }, async () => {}),
    (err) => err?.status === 503 && err?.code === "voice_source_unavailable" && err?.retryable === true,
  );
  assert.equal(persistentCalls, 3);
  await assert.rejects(
    resolveVoiceFinalWithSource(raw, "execution", "agent", async () => {
      throw Object.assign(new Error("timeout"), { status: 408 });
    }, async () => {}),
    (err) => err?.status === 503 && err?.code === "voice_source_unavailable" && err?.retryable === true,
  );
});
