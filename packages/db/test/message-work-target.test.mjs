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
    message_work_target_peer_v1: (values) => {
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
  assert.deepEqual(txQuoted.queries, ["message_work_target_peer_v1"]);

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
    message_work_target_peer_v1: () => [],
  });
  await resolveMessageWorkTarget(txCap, {
    spaceId: "s-1", channelId: "c-1", body: manyMentions, senderKind: "user",
  });
});

test("an unaddressed post or reply reaches every peer regardless of process state and excludes the author", async () => {
  for (const senderKind of ["user", "agent"]) {
    const input = { spaceId: "s-1", channelId: "c-1", body: "next step", senderKind, senderInstanceId: "inst-a" };
    const tx = mockTx({ message_work_target_peer_v1: ([channel, excluded]) => {
      assert.equal(channel, "c-1");
      assert.equal(excluded, senderKind === "agent" ? "inst-a" : null);
      return [{ instance_id: "inst-b" }];
    } });
    for (const replyToMessageId of [undefined, "peer-block"]) {
      assert.deepEqual(await resolveMessageWorkTarget(tx, { ...input, replyToMessageId }),
        { mode: "all_live", targetInstanceId: null });
    }
    assert.deepEqual(await resolveMessageWorkTarget(mockTx({ message_work_target_peer_v1: () => [] }), input),
      { mode: "none", targetInstanceId: null });
  }
});
