const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { foldPositionedPromptProvenance } = require("./repl-provenance-rows.ts");

function userBlock(id, body, extra = {}) {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "Daniel",
    body,
    sentAt: "2026-12-01T23:00:00Z",
    senderKind: "user",
    senderId: "user:daniel",
    ...extra,
  };
}

function agentBlock(id, body, parentMessageId, instanceId = "inst-1") {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "antigravity:6",
    body,
    sentAt: "2026-12-01T23:01:00Z",
    senderKind: "agent",
    senderId: "agent:antigravity",
    senderInstanceId: instanceId,
    ...(parentMessageId ? { parentMessageId, replyToMessageId: parentMessageId } : {}),
  };
}

function workBlock(id, instanceId = "inst-1") {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "antigravity:6",
    body: "",
    sentAt: "2026-12-01T23:00:30Z",
    senderKind: "agent",
    senderId: "agent:antigravity",
    senderInstanceId: instanceId,
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "work", startedAt: "2026-12-01T23:00:10Z", endedAt: "2026-12-01T23:00:30Z", steps: [] },
    },
  };
}

test("foldPositionedPromptProvenance retires a concise prompt into ↳ provenance when its child result already sits under it in document order", () => {
  const rows = [
    userBlock("m-prompt", "精简第二节并加上表格"),
    workBlock("m-work"),
    agentBlock("m-answer", "### 第二节（已精简）", "m-prompt"),
    userBlock("m-tail", "后面独立的一段笔记"),
  ];

  const folded = foldPositionedPromptProvenance(rows);
  assert.deepEqual(folded.map((r) => r.messageId), ["m-work", "m-answer", "m-tail"]);
  assert.equal(folded[1].documentProvenance?.messageId, "m-prompt");
  assert.equal(folded[1].omitReplyQuote, true);
  assert.equal(folded[1].continuation, true);
});

test("foldPositionedPromptProvenance never reorders non-adjacent replies and keeps Norn blocks visible", () => {
  const norn = userBlock("m-norn", "```norn\nafter(2026-12-02T00:00Z)->wait\n```");
  const middle = userBlock("m-middle", "中间另一块内容");
  const nonAdjacent = agentBlock("m-late-reply", "晚到的时间序回复（未按 position 排到下面）", "m-middle");

  const folded = foldPositionedPromptProvenance([
    norn,
    agentBlock("m-norn-out", "已注册定时任务", "m-norn"),
    userBlock("m-early", "早先的提问"),
    middle,
    nonAdjacent,
  ]);

  // Norn block stays visible above its child output; m-early stays untouched because no child sits under it in document order.
  assert.deepEqual(folded.map((r) => r.messageId), ["m-norn", "m-norn-out", "m-early", "m-late-reply"]);
  assert.equal(folded[3].documentProvenance?.messageId, "m-middle");
});
