import assert from "node:assert/strict";
import test from "node:test";

import { MessageAuthorityError } from "@xmatrix/db";
import { appendNoticeWithReplyFallback, stalledTurnNotice } from "../src/runtime-transport/agent-stalled-turn-notice.ts";
import { messageCall } from "../src/runtime-transport/runtime-messages.ts";
import { RuntimeAuthorityOperationError } from "../src/runtime-transport/runtime-operation-failure.ts";
import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { capturingConsole } from "./support/capturing-console.mjs";

const base = { channelId: "ch-1", instanceId: "ch-1:3", address: "@deepseek:3", now: 1_000_000 + 6 * 60_000 };
const running = (issue) => ({ status: "running", activeChannelId: "ch-1", activeMessageId: "m-1", ...(issue ? { issue } : {}) });

test("a turn the host reports stalled is said once, under the message it answers", () => {
  // Production 11-06/11-10: DeepSeek accepted a message and then said nothing for hours.
  const stalled = { kind: "stalled", sinceMillis: 1_000_000 };
  const notice = stalledTurnNotice({ ...base, previous: running(), next: running(stalled) });
  assert.equal(notice.replyToMessageId, "m-1");
  assert.match(notice.body, /^@deepseek:3 has shown no progress on this for 6 minutes\. /u);
  assert.match(notice.body, /Collaborators panel/u);
  assert.doesNotMatch(notice.body, /:stop\b/u);
  // The same stall reported again (any later presence) is not said twice.
  assert.equal(stalledTurnNotice({ ...base, previous: running(stalled), next: running(stalled) }), undefined);
  // A later stall after progress is a new one.
  const later = { kind: "stalled", sinceMillis: 1_200_000 };
  assert.notEqual(stalledTurnNotice({ ...base, previous: running(stalled), next: running(later) })?.key, notice.key);
});

test("nothing is said without a stall, a running turn, or a message in this Channel", () => {
  assert.equal(stalledTurnNotice({ ...base, next: running() }), undefined);
  assert.equal(stalledTurnNotice({ ...base, next: running({ kind: "retrying", sinceMillis: 1 }) }), undefined);
  assert.equal(stalledTurnNotice({ ...base, next: { ...running({ kind: "stalled", sinceMillis: 1 }), status: "idle" } }), undefined);
  assert.equal(stalledTurnNotice({ ...base, next: { status: "running", issue: { kind: "stalled", sinceMillis: 1 } } }), undefined);
  assert.equal(stalledTurnNotice({ ...base,
    next: { ...running({ kind: "stalled", sinceMillis: 1 }), activeChannelId: "elsewhere" } }), undefined);
});

test("a refused reply target says the notice at the top level instead", async () => {
  // Production HUB-D3/D4: the turn's message was gone before the notice posted.
  const seen = [];
  await appendNoticeWithReplyFallback(async replyToMessageId => {
    seen.push(replyToMessageId);
    if (replyToMessageId) throw Object.assign(new Error("refused"), { code: "invalid_reply_target" });
  }, "m-1", error => error?.code === "invalid_reply_target");
  assert.deepEqual(seen, ["m-1", undefined]);
});

test("only a refused reply target falls back; another failure still fails the notice", async () => {
  const seen = [];
  const failure = Object.assign(new Error("append failed"), { code: "forbidden" });
  await assert.rejects(appendNoticeWithReplyFallback(async replyToMessageId => {
    seen.push(replyToMessageId);
    throw failure;
  }, "m-1", error => error?.code === "invalid_reply_target"), error => error === failure);
  assert.deepEqual(seen, ["m-1"]);
});

test("XMATRIX-HUB-D4: a refused reply target that falls back is not reported as a Hub error", async () => {
  const seen = [];
  const logged = await capturingConsole(() => appendNoticeWithReplyFallback(
    (replyToMessageId) => messageCall("append-message", async () => {
      seen.push(replyToMessageId);
      if (replyToMessageId) throw new MessageAuthorityError("invalid_reply_target", 400, "Reply target is not available");
      return { sequence: 1 };
    }),
    "m-1",
    // The predicate the Agent Instance port gives it.
    (error) => error instanceof RuntimeAuthorityOperationError && error.status === 400 &&
      error.authorityCode === "invalid_reply_target",
  ));
  assert.deepEqual(seen, ["m-1", undefined]);
  assert.equal(logged.error.length, 0, "the notice was said at the top level; nothing failed");
  assert.deepEqual(logged.warn.map(([message, detail]) => [message, detail.authorityCode, detail.status]),
    [["xMatrix runtime authority rejection", "invalid_reply_target", 400]]);
});

test("consecutive stalled turns without recovery update one living notice in place and settle evaluation traces on idle/disconnect", async () => {
  const updatedNotices = [];
  const settledCalls = [];
  const { port, commands } = recordingAgentInstancePort({
    respond(family) {
      if (family === "append-message") return { sequence: 10 };
      return {};
    },
    async updateSystemNotice(input) {
      updatedNotices.push(input);
      return { sequence: 10, entityVersion: updatedNotices.length + 1 };
    },
    async upsertEvaluationTrace(input) {
      return { evaluationId: input.evaluationId, status: input.turn.inProgress ? "running" : "settled" };
    },
    async settleEvaluationTracesForInstance(input) {
      settledCalls.push(input);
      return [];
    },
  });
  const session = channelInstanceSession();
  const baseMs = Date.now() - 18 * 60_000;
  const openInProgressTrace = (requestId, messageId) => port.execute(session, {
    type: "channel_activity",
    requestId,
    channelId: "channel",
    messageId,
    activity: {
      kind: "work",
      startedAt: new Date(baseMs).toISOString(),
      endedAt: new Date(baseMs + 5_000).toISOString(),
      steps: [],
      inProgress: true,
    },
  });

  // Turn 1 stalls -> appends a single notice.
  await openInProgressTrace("req-eval-1", "eval-1");
  await port.execute(session, {
    type: "presence_update",
    status: "busy",
    runtimeState: {
      status: "running",
      activeChannelId: "channel",
      activeMessageId: "m-1",
      issue: { kind: "stalled", sinceMillis: baseMs },
    },
  });
  session.presentation = {
    runtimeState: {
      status: "running",
      activeChannelId: "channel",
      activeMessageId: "m-1",
      issue: { kind: "stalled", sinceMillis: baseMs },
    },
  };

  // Turn 2 stalls on the next queued message without recovering -> updates the first notice in place!
  await port.execute(session, {
    type: "presence_update",
    status: "busy",
    runtimeState: {
      status: "running",
      activeChannelId: "channel",
      activeMessageId: "m-2",
      issue: { kind: "stalled", sinceMillis: baseMs + 6 * 60_000 },
    },
  });

  const appends = commands.filter((c) => c.family === "append-message");
  assert.equal(appends.length, 1, "consecutive stalls never append duplicate notices");
  assert.equal(updatedNotices.length, 1, "second stall updates the existing notice in place");
  assert.equal(updatedNotices[0].messageId, appends[0].input.messageId);
  assert.equal(updatedNotices[0].appMetadata.stalledTurns, 2);
  assert.match(updatedNotices[0].body, /across 2 turns\./u);

  // Transitioning to idle settles running evaluation traces once (not on repeated idle heartbeats).
  const idleAt = Date.now();
  await port.execute(session, {
    type: "presence_update",
    status: "idle",
    runtimeState: { status: "idle", updatedAtMillis: idleAt },
  });
  // Mirror AgentInstanceRuntimeTransport.dispatch updating the hibernated session state after execute().
  session.run.instanceStatus = "idle";
  session.presentation = { runtimeState: { status: "idle", updatedAtMillis: idleAt } };
  await port.execute(session, {
    type: "presence_update",
    status: "idle",
    runtimeState: { status: "idle", updatedAtMillis: idleAt + 1000 },
  });
  assert.equal(settledCalls.length, 1, "idle transition settles running traces once per idle stretch");

  // Posting a real channel message settles the active stall notice in place (`xmatrixStallRecoveredAt`)
  // and clears the active stall episode so a later stall starts a fresh notice.
  await port.execute(session, {
    type: "channel_message",
    requestId: "req-msg-1",
    channelId: "channel",
    body: "Recovered!",
  });
  assert.equal(updatedNotices.length, 2, "recovery updates the stall notice in place with xmatrixStallRecoveredAt");
  assert.equal(updatedNotices[1].messageId, appends[0].input.messageId);
  assert.equal(typeof updatedNotices[1].appMetadata.xmatrixStallRecoveredAt, "string");
  session.presentation = { runtimeState: { status: "idle" } };
  await port.execute(session, {
    type: "presence_update",
    status: "busy",
    runtimeState: {
      status: "running",
      activeChannelId: "channel",
      activeMessageId: "m-3",
      issue: { kind: "stalled", sinceMillis: Date.now() - 6 * 60_000 },
    },
  });
  const totalAppends = commands.filter((c) => c.family === "append-message");
  assert.equal(totalAppends.length, 3, "m-reply-1 plus a fresh stall notice after recovery");

  // Disconnecting also settles any open in-progress evaluation trace owned by this session.
  await openInProgressTrace("req-eval-2", "eval-2");
  await port.disconnected(session);
  assert.equal(settledCalls.length, 2, "disconnect settles open evaluation traces");
});

test("rehydrated busy session settles running evaluation traces on idle even without in-memory trace history (post-DO-hibernation)", async () => {
  const settledCalls = [];
  const { port } = recordingAgentInstancePort({
    async settleEvaluationTracesForInstance(input) {
      settledCalls.push(input);
      return [];
    },
  });
  const session = channelInstanceSession();
  session.run.instanceStatus = "busy";
  session.presentation = { runtimeState: { status: "running", activeChannelId: "channel", activeMessageId: "m-1" } };

  await port.execute(session, {
    type: "presence_update",
    status: "idle",
    runtimeState: { status: "idle", updatedAtMillis: Date.now() },
  });
  assert.equal(settledCalls.length, 1, "busy -> idle settles DB running traces without relying on volatile in-memory state");
});
