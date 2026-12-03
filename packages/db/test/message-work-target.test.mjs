import assert from "node:assert/strict";
import test from "node:test";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";

function mockTx(handlers) {
  const queries = [];
  const calls = [];
  return {
    queries,
    calls,
    async query(spec) {
      queries.push(spec.name);
      calls.push({ name: spec.name, values: spec.values ?? [] });
      const fn = handlers[spec.name];
      if (!fn) throw new Error(`Unexpected query ${spec.name}`);
      return fn(spec.values ?? []);
    },
  };
}

test("bare Agent mention bypasses via dedicated ANY query without querying Humans; human-only @mention suppresses all Agents", async () => {
  const txAgent = mockTx({
    message_work_target_agent_mentions_v2: (values) => {
      assert.deepEqual(values[1], ["reviewer", "reviewer check"]);
      return [{ name: "Reviewer", handle: "claude" }];
    },
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txAgent, {
      spaceId: "s-1", channelId: "c-1", body: "@Reviewer check this", senderKind: "user",
    }),
    { mode: "bypass" },
  );
  // Agent match short-circuits before querying space_members at all.
  assert.deepEqual(txAgent.queries, ["message_work_target_agent_mentions_v2"]);

  const txHuman = mockTx({
    message_work_target_agent_mentions_v2: () => [],
    message_work_target_human_mentions_v2: (values) => {
      assert.ok(values[2].includes("daniel"));
      return [{ name: "Daniel", handle: "daniel" }];
    },
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txHuman, {
      spaceId: "s-1", channelId: "c-1", body: "@daniel please take a look", senderKind: "user",
      replyToMessageId: "msg-agent-1",
    }),
    { mode: "none", targetInstanceId: null },
  );
  assert.deepEqual(txHuman.queries, [
    "message_work_target_agent_mentions_v2",
    "message_work_target_human_mentions_v2",
  ]);

  // Quoted/code mentions do not trigger any mention query; candidate tokens cap at 16; CJK suffix extracts ASCII prefix.
  const txQuoted = mockTx({
    message_work_target_live_candidate_v3: (values) => {
      assert.deepEqual(values, ["c-1", null]);
      return [{ instance_id: "inst-a" }];
    },
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txQuoted, {
      spaceId: "s-1", channelId: "c-1", body: "check `@claude` and `foo@bar.com`", senderKind: "user",
    }),
    { mode: "all_live", targetInstanceId: null },
  );
  assert.deepEqual(txQuoted.queries, ["message_work_target_live_candidate_v3"]);

  const txCjk = mockTx({
    message_work_target_agent_mentions_v2: (values) => {
      assert.ok(values[1].includes("codex"));
      return [{ name: "codex", handle: "codex" }];
    },
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txCjk, {
      spaceId: "s-1", channelId: "c-1", body: "@codex的输出请核对", senderKind: "user",
    }),
    { mode: "bypass" },
  );

  const manyMentions = Array.from({ length: 30 }, (_, i) => `@u${i}`).join(" ");
  const txCap = mockTx({
    message_work_target_agent_mentions_v2: (values) => {
      assert.equal(values[1].length, 16, "candidate tokens must be capped at 16");
      return [];
    },
    message_work_target_human_mentions_v2: () => [],
    message_work_target_live_candidate_v3: () => [],
    message_work_target_resting_candidate_v1: () => [],
  });
  await resolveMessageWorkTarget(txCap, {
    spaceId: "s-1", channelId: "c-1", body: manyMentions, senderKind: "user",
  });
});

test("reply without @ wakes all live peers when replied Agent is live, targets resting Agent, and falls back equally for live peers when terminal", async () => {
  const replyRow = [{ author_kind: "agent", author_instance_id: "inst-a", origin_channel_id: null }];

  // 1. Replied Agent A is live (even if busy) -> Human and Agent senders equally wake all_live.
  const txLive = mockTx({
    message_work_target_reply_author_v2: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: true, is_resting_eligible: false }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txLive, {
      spaceId: "s-1", channelId: "c-1", body: "sounds good", senderKind: "user", replyToMessageId: "m-a",
    }),
    { mode: "all_live", targetInstanceId: null },
  );

  // 2. Replied Agent A is resting -> targeted resting wake of A (never diverted to live peers).
  const txResting = mockTx({
    message_work_target_reply_author_v2: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: true }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txResting, {
      spaceId: "s-1", channelId: "c-1", body: "continue please", senderKind: "user", replyToMessageId: "m-a",
    }),
    { mode: "resting", targetInstanceId: "inst-a" },
  );

  // 3a. Replied Agent A is terminal, Human sender -> falls back to waking all live Instances.
  const txTerminalHuman = mockTx({
    message_work_target_reply_author_v2: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: false }],
    message_work_target_live_candidate_v3: () => [{ instance_id: "inst-b" }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txTerminalHuman, {
      spaceId: "s-1", channelId: "c-1", body: "follow up", senderKind: "user", replyToMessageId: "m-a",
    }),
    { mode: "all_live", targetInstanceId: null },
  );

  // 3b. Replied Agent A is terminal, Agent sender -> falls back to waking live peers excluding self (or none when solo).
  const txTerminalAgentLivePeer = mockTx({
    message_work_target_reply_author_v2: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: false }],
    message_work_target_live_candidate_v3: (values) => {
      assert.deepEqual(values, ["c-1", "inst-sender"]);
      return [{ instance_id: "inst-b" }];
    },
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txTerminalAgentLivePeer, {
      spaceId: "s-1", channelId: "c-1", body: "follow up", senderKind: "agent",
      senderInstanceId: "inst-sender", replyToMessageId: "m-a",
    }),
    { mode: "all_live", targetInstanceId: null },
  );

  const txTerminalAgentSolo = mockTx({
    message_work_target_reply_author_v2: () => replyRow,
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-a", is_live_eligible: false, is_resting_eligible: false }],
    message_work_target_live_candidate_v3: () => [],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txTerminalAgentSolo, {
      spaceId: "s-1", channelId: "c-1", body: "follow up", senderKind: "agent",
      senderInstanceId: "inst-sender", replyToMessageId: "m-a",
    }),
    { mode: "none", targetInstanceId: null },
  );
});

test("unmentioned Agent messages wake all live peers excluding self, and return none when solo", async () => {
  const txPeerPresent = mockTx({
    message_work_target_live_candidate_v3: (values) => {
      assert.deepEqual(values, ["c-1", "inst-self"]);
      return [{ instance_id: "inst-peer" }];
    },
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txPeerPresent, {
      spaceId: "s-1", channelId: "c-1", body: "progress update", senderKind: "agent", senderInstanceId: "inst-self",
    }),
    { mode: "all_live", targetInstanceId: null },
  );
  assert.deepEqual(txPeerPresent.queries, ["message_work_target_live_candidate_v3"]);

  // Solo Agent with no live peer does not wake sleeping/resting peers.
  const txSolo = mockTx({
    message_work_target_live_candidate_v3: () => [],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txSolo, {
      spaceId: "s-1", channelId: "c-1", body: "progress update", senderKind: "agent", senderInstanceId: "inst-self",
    }),
    { mode: "none", targetInstanceId: null },
  );
  assert.deepEqual(txSolo.queries, ["message_work_target_live_candidate_v3"]);

  // Replying to own block when solo wakes no one; when a live peer exists it wakes peers.
  const txSelfReply = mockTx({
    message_work_target_reply_author_v2: () => [{ author_kind: "agent", author_instance_id: "inst-self", origin_channel_id: null }],
    message_work_target_live_candidate_v3: () => [],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txSelfReply, {
      spaceId: "s-1", channelId: "c-1", body: "adding detail", senderKind: "agent",
      senderInstanceId: "inst-self", replyToMessageId: "m-self",
    }),
    { mode: "none", targetInstanceId: null },
  );

  // Replying to another live Agent wakes all live peers equally.
  const txPeerReply = mockTx({
    message_work_target_reply_author_v2: () => [{ author_kind: "agent", author_instance_id: "inst-peer", origin_channel_id: null }],
    message_work_target_reply_eligibility_v1: () => [{ instance_id: "inst-peer", is_live_eligible: true, is_resting_eligible: false }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txPeerReply, {
      spaceId: "s-1", channelId: "c-1", body: "checked your diff", senderKind: "agent",
      senderInstanceId: "inst-self", replyToMessageId: "m-peer",
    }),
    { mode: "all_live", targetInstanceId: null },
  );
});

test("Human unmentioned message falls back to one resting Instance when no live candidates exist, or none when empty", async () => {
  const txResting = mockTx({
    message_work_target_live_candidate_v3: () => [],
    message_work_target_resting_candidate_v1: () => [{ instance_id: "inst-sleep-newest" }],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txResting, {
      spaceId: "s-1", channelId: "c-1", body: "wake one", senderKind: "user",
    }),
    { mode: "resting", targetInstanceId: "inst-sleep-newest" },
  );

  const txEmpty = mockTx({
    message_work_target_live_candidate_v3: () => [],
    message_work_target_resting_candidate_v1: () => [],
  });
  assert.deepEqual(
    await resolveMessageWorkTarget(txEmpty, {
      spaceId: "s-1", channelId: "c-1", body: "anyone here", senderKind: "user",
    }),
    { mode: "none", targetInstanceId: null },
  );
});
