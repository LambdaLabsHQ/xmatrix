const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { buildDocumentRows, isFoldablePromptBlock } = require("./document-view.ts");

function userMsg(id, body, extra = {}) {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "Daniel",
    body,
    sentAt: "2026-12-01T21:00:00Z",
    senderKind: "user",
    senderId: "user:daniel",
    ...extra,
  };
}

function agentMsg(id, body, replyToMessageId, instanceId = "inst-1") {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "antigravity:6",
    body,
    sentAt: "2026-12-01T21:02:00Z",
    senderKind: "agent",
    senderId: "agent:antigravity",
    senderInstanceId: instanceId,
    ...(replyToMessageId ? { replyToMessageId, replyTo: { messageId: replyToMessageId, author: "Daniel", body: "prompt" } } : {}),
  };
}

function workRow(id, instanceId = "inst-1") {
  return {
    id,
    messageId: id,
    channelId: "ch-1",
    author: "antigravity:6",
    body: "",
    sentAt: "2026-12-01T21:01:30Z",
    senderKind: "agent",
    senderId: "agent:antigravity",
    senderInstanceId: instanceId,
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "work", startedAt: "2026-12-01T21:01:00Z", endedAt: "2026-12-01T21:01:30Z", steps: [] },
    },
  };
}

test("buildDocumentRows co-locates an Agent reply and its work pill at the prompt and retires the prompt into provenance", () => {
  const rows = [
    userMsg("m-prompt", "把底部那两颗 Waiting 胶囊移到右边面板"),
    userMsg("m-other", "```norn run wake\nafter(2026-12-01T22:31Z)->wait\n```"),
    workRow("m-work", "inst-1"),
    agentMsg("m-reply", "已把 Waiting 状态与控制迁入右侧 Agents 面板。", "m-prompt", "inst-1"),
  ];

  const doc = buildDocumentRows(rows);
  assert.deepEqual(doc.map((item) => item.messageId), ["m-work", "m-reply", "m-other"]);
  assert.equal(doc[0].continuation, true);
  assert.equal(doc[1].continuation, true);
  assert.equal(doc[1].documentProvenance?.messageId, "m-prompt");
  assert.equal(doc[1].documentColocated, true);
});

test("buildDocumentRows keeps Norn or multi-section prose blocks visible while placing replies directly underneath", () => {
  const nornBlock = userMsg("m-norn", "```norn run check\nafter(2026-12-01T22:31Z)->wait\n```");
  assert.equal(isFoldablePromptBlock(nornBlock), false);

  const doc = buildDocumentRows([
    nornBlock,
    userMsg("m-later", "Unanswered note at the tail"),
    agentMsg("m-norn-reply", "Program scheduled.", "m-norn"),
  ]);

  assert.deepEqual(doc.map((item) => item.messageId), ["m-norn", "m-norn-reply", "m-later"]);
  assert.equal(doc[1].documentProvenance, undefined);
  assert.equal(doc[1].documentColocated, true);
});
