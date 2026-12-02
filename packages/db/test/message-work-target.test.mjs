import assert from "node:assert/strict";
import test from "node:test";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";

function mockTx(handlers) {
  const queries = [];
  return {
    queries,
    async query(spec) {
      queries.push(spec.name);
      const fn = handlers[spec.name];
      if (!fn) throw new Error(`Unexpected query ${spec.name}`);
      return fn(spec.values ?? []);
    },
  };
}

test("bare Agent mention bypasses default target selection, while human-only @mention suppresses all Agents", async () => {
  const names = [
    { kind: "user", name: "Daniel", handle: "daniel" },
    { kind: "agent", name: "Reviewer", handle: "claude" },
  ];
  const txAgent = mockTx({ message_work_target_mention_names_v1: () => names });
  assert.deepEqual(
    await resolveMessageWorkTarget(txAgent, {
      spaceId: "s-1", channelId: "c-1", body: "@Reviewer check this", senderKind: "user",
    }),
    { mode: "bypass" },
  );

  const txHuman = mockTx({ message_work_target_mention_names_v1: () => names });
  assert.deepEqual(
    await resolveMessageWorkTarget(txHuman, {
      spaceId: "s-1", channelId: "c-1", body: "@daniel please take a look", senderKind: "user",
      replyToMessageId: "msg-agent-1",
    }),
    { mode: "none", targetInstanceId: null },
  );
  // Human-only mention short-circuits before querying reply/live/resting candidates.
  assert.deepEqual(txHuman.queries, ["message_work_target_mention_names_v1"]);
});

test("reply without @ targets the replied-to Agent when live or resting, and falls back only for Human senders when terminal", async () => {
  const replyRow = [{ author_kind: "agent", author_instance_id: "inst-a", origin_channel_id: null }];

  // 1. Replied Agent A is live (even if busy) -> live target A.
  const txLive = mockTx({
    message_work_target_reply_author_v1: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: true, is_resting_eligible: false }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txLive, {
      spaceId: "s-1", channelId: "c-1", body: "sounds good", senderKind: "user", replyToMessageId: "m-a",
    }),
    { mode: "live", targetInstanceId: "inst-a" },
  );

  // 2. Replied Agent A is resting -> targeted resting wake of A (never diverted to live peers).
  const txResting = mockTx({
    message_work_target_reply_author_v1: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: true }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txResting, {
      spaceId: "s-1", channelId: "c-1", body: "continue please", senderKind: "user", replyToMessageId: "m-a",
    }),
    { mode: "resting", targetInstanceId: "inst-a" },
  );

  // 3a. Replied Agent A is terminal, Human sender -> falls back to Priority 2-4.
  const txTerminalHuman = mockTx({
    message_work_target_reply_author_v1: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: false }],
    message_work_target_live_candidate_v1: () => [{ instance_id: "inst-b" }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txTerminalHuman, {
      spaceId: "s-1", channelId: "c-1", body: "follow up", senderKind: "user", replyToMessageId: "m-a",
    }),
    { mode: "live", targetInstanceId: "inst-b" },
  );

  // 3b. Replied Agent A is terminal, Agent sender -> zero wake (no fallback).
  const txTerminalAgent = mockTx({
    message_work_target_reply_author_v1: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: false }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txTerminalAgent, {
      spaceId: "s-1", channelId: "c-1", body: "follow up", senderKind: "agent",
      senderInstanceId: "inst-sender", replyToMessageId: "m-a",
    }),
    { mode: "none", targetInstanceId: null },
  );
});

test("unmentioned Agent messages wake zero peers unless replying to another live or resting Agent", async () => {
  const txPlain = mockTx({});
  assert.deepEqual(
    await resolveMessageWorkTarget(txPlain, {
      spaceId: "s-1", channelId: "c-1", body: "progress update", senderKind: "agent", senderInstanceId: "inst-self",
    }),
    { mode: "none", targetInstanceId: null },
  );
  assert.deepEqual(txPlain.queries, []);

  // Replying to own block wakes no one.
  const txSelfReply = mockTx({
    message_work_target_reply_author_v1: () => [{ author_kind: "agent", author_instance_id: "inst-self", origin_channel_id: null }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txSelfReply, {
      spaceId: "s-1", channelId: "c-1", body: "adding detail", senderKind: "agent",
      senderInstanceId: "inst-self", replyToMessageId: "m-self",
    }),
    { mode: "none", targetInstanceId: null },
  );

  // Replying to another Agent wakes only that Agent.
  const txPeerReply = mockTx({
    message_work_target_reply_author_v1: () => [{ author_kind: "agent", author_instance_id: "inst-peer", origin_channel_id: null }],
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-peer", is_live_eligible: true, is_resting_eligible: false }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txPeerReply, {
      spaceId: "s-1", channelId: "c-1", body: "checked your diff", senderKind: "agent",
      senderInstanceId: "inst-self", replyToMessageId: "m-peer",
    }),
    { mode: "live", targetInstanceId: "inst-peer" },
  );
});

test("Human unmentioned message falls back to one resting Instance when no live candidates exist, or none when empty", async () => {
  const txResting = mockTx({
    message_work_target_live_candidate_v1: () => [],
    message_work_target_resting_candidate_v1: () => [{ instance_id: "inst-sleep-newest" }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txResting, {
      spaceId: "s-1", channelId: "c-1", body: "wake one", senderKind: "user",
    }),
    { mode: "resting", targetInstanceId: "inst-sleep-newest" },
  );

  const txEmpty = mockTx({
    message_work_target_live_candidate_v1: () => [],
    message_work_target_resting_candidate_v1: () => [],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txEmpty, {
      spaceId: "s-1", channelId: "c-1", body: "anyone here", senderKind: "user",
    }),
    { mode: "none", targetInstanceId: null },
  );
});
