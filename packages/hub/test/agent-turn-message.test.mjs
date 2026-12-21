import assert from "node:assert/strict";
import { test } from "node:test";

import { loadDocumentWindows, needsDocumentWindow, renderAgentTurnMessage } from "../src/agent-turn-message.ts";

const AT = "2026-10-25T22:00:00.000Z";
const base = { messageId: "m1", channelId: "c1", sentAt: AT, body: "  hello  ", from: { kind: "user", label: "Ann" } };

test("a message reads as the runtime has always written it", () => {
  assert.equal(renderAgentTurnMessage(base, {}, AT),
    "xMatrix channel c1 messageId=m1 deliveredAt=2026-10-25T22:00:00.000Z from Ann [user]:hello");
});

test("replyToMessageId stays in the routing header without injecting a quoted Reply context", () => {
  const reply = { ...base, replyToMessageId: "p1", replyTo: { messageId: "p1", sentAt: AT,
    bodyPreview: " see data:image/png;base64,AAAA ", from: { kind: "agent", label: "claude:2", identityId: "agent-1" } } };
  assert.equal(renderAgentTurnMessage(reply, { agentId: "agent-1" }, AT),
    "xMatrix channel c1 messageId=m1 replyToMessageId=p1 deliveredAt=2026-10-25T22:00:00.000Z from Ann [user]:hello");
  assert.ok(!renderAgentTurnMessage(reply, { agentId: "someone-else" }, AT).includes("Reply context:"));
});

test("attachments, a linked sender and a relayed cross-Channel reply keep their header", () => {
  const files = { ...base, body: "", attachments: [
    { id: "a", kind: "image", name: "shot.png", mimeType: "image/png", size: 9, url: "https://x/a" },
    { id: "b", kind: "", name: "notes.md", mimeType: "text/markdown", size: 3 }] };
  assert.match(renderAgentTurnMessage(files, {}, AT),
    /:Attachments:\n- image shot\.png at https:\/\/x\/a \(9 bytes, image\/png\)\n- file notes\.md \(3 bytes, text\/markdown\)$/);
  const linked = { ...base, from: { kind: "agent", label: "codex:1", originChannelId: "c9" } };
  assert.match(renderAgentTurnMessage(linked, {}, AT), / from codex:1 \[agent\] via Channel c9:hello$/);
  const relayed = { ...base, metadata: { xmatrixProvenance: "cross_channel_reply",
    crossChannelReply: { sourceChannelId: "c7", sourceMessageId: "q1", replierKind: "agent" } } };
  assert.match(renderAgentTurnMessage(relayed, {}, AT), / from Ann \[agent\] replying in Channel c7 to a cross-Channel request from this Channel \(answer there in Channel c7, replying to messageId=q1\):hello$/);
});

test("a message written in the Chrome side panel names the page and how to read it", () => {
  const sidePanel = {
    ...base,
    body: "what does this say?",
    metadata: { browserPage: { title: "Pool\n  sizing", href: "https://docs.example.test/pool" } },
  };
  assert.equal(
    renderAgentTurnMessage(sidePanel, {}, AT),
    "xMatrix channel c1 messageId=m1 deliveredAt=2026-10-25T22:00:00.000Z from Ann [user]:what does this say?\n\n" +
      "Viewing in Chrome: Pool sizing <https://docs.example.test/pool> (`xmatrix browse` reads this page from their browser)",
  );
  const unsafe = { ...base, metadata: { browserPage: { title: "x", href: "file:///etc/passwd" } } };
  assert.ok(!renderAgentTurnMessage(unsafe, {}, AT).includes("Viewing in Chrome"));
});

test("a mid-channel block names its write-time anchor and structural parent in the turn header", () => {
  const inserted = { ...base, afterMessageId: "m0", parentMessageId: "p0" };
  const text = renderAgentTurnMessage(inserted, {}, AT);
  assert.equal(text.split("\n")[0],
    "xMatrix channel c1 messageId=m1 afterMessageId=m0 parentMessageId=p0 deliveredAt=2026-10-25T22:00:00.000Z from Ann [user]:hello");
  assert.match(text, /after:m1/);
  assert.doesNotMatch(text, /under:m1/);
});

test("a sequenced block or async wake carries its #seq handle alongside messageId and replyToMessageId", () => {
  const wake = { ...base, sequence: 19, messageId: "norn-end:norn-ask:1", replyToMessageId: "norn-ask:1",
    from: { kind: "system", label: "xMatrix" }, body: "Answered: Yes" };
  assert.equal(
    renderAgentTurnMessage(wake, {}, AT),
    "xMatrix channel c1 #19 messageId=norn-end:norn-ask:1 replyToMessageId=norn-ask:1 deliveredAt=2026-10-25T22:00:00.000Z from xMatrix [system]:Answered: Yes",
  );
});

test("document excerpts omit absent sequence numbers", () => {
  const text = renderAgentTurnMessage({ ...base, entityVersion: 2 }, { document: [base] }, AT);
  assert.match(text, /- \[id=m1\]/u);
  assert.doesNotMatch(text, /#undefined/u);
});

test("edited blocks include full downstream passage text for structural review while keeping upstream excerpts short", () => {
  const upstreamLong = "U".repeat(260) + " UPSTREAM_TAIL";
  const downstreamLong = "D".repeat(320) + " DOWNSTREAM_END_MARKER";
  const edited = { ...base, messageId: "m2", sequence: 2, position: "0002", entityVersion: 2, body: "revised premise" };
  const upstream = { ...base, messageId: "m1", sequence: 1, position: "0001", body: upstreamLong };
  const downstream = { ...base, messageId: "m3", sequence: 3, position: "0003", body: downstreamLong };
  const text = renderAgentTurnMessage(edited, { document: [upstream, edited, downstream] }, AT);
  assert.match(text, /full downstream text/u);
  assert.match(text, /Review the downstream passages below this edit for structural, causal, and factual consistency/u);
  assert.match(text, /Rewrite outdated passages in place to reflect current facts, or delete blocks that are completely obsolete/u);
  assert.doesNotMatch(text, /superseded/iu);
  assert.ok(!text.includes("UPSTREAM_TAIL"), "upstream context stays excerpted");
  assert.ok(text.includes("DOWNSTREAM_END_MARKER"), "downstream passage keeps full text beyond 200 chars");
});

test("editing a root block that has a live xmatrix-summon sibling anchors new replies under the summon block", () => {
  const root = { ...base, messageId: "m1", sequence: 1, position: "0001", entityVersion: 2, body: "edited prompt" };
  const summon = { ...base, messageId: "xmatrix-summon:m1", sequence: 2, position: "0002", afterMessageId: "m1", body: "@codex" };
  const text = renderAgentTurnMessage(root, { document: [root, summon] }, AT);
  assert.match(text, /under:xmatrix-summon:m1/u);
  assert.doesNotMatch(text, /under:m1`/u);
  assert.doesNotMatch(text, /- #2 \[id=xmatrix-summon:m1\]/u);
});

test("new follow-up messages instruct replying at the current frontier while allowing in-place cleanup of invalidated own blocks", () => {
  const followUp = { ...base, messageId: "m4", sequence: 4, entityVersion: 1, body: "follow-up feedback" };
  const text = renderAgentTurnMessage(followUp, {}, AT);
  assert.match(text, /under:m4/u);
  assert.match(text, /do not back-patch new progress into an older block above newer turns/u);
  assert.match(text, /invalidates or supersedes your own earlier conclusion block/u);
});

test("inline comment roots and comment replies require an in-thread reply and optional link to anchored body edits", () => {
  const target = {
    ...base,
    messageId: "b10",
    sequence: 10,
    position: "0010",
    body: "3. 借金标放大评论区与热点分发\n- 金标 + 矩阵号在目标行业大 V 下给高信息量回复。",
  };
  const commentRoot = {
    ...base,
    messageId: "c11",
    sequence: 11,
    position: "0011",
    parentMessageId: "b10",
    entityVersion: 1,
    body: "```comment\ntarget: b10\nquote: 金标 + 矩阵号在目标行业大 V 下给高信息量回复。\n```\n这个方向值得细化",
  };
  const firstReply = {
    ...base,
    messageId: "r12",
    sequence: 12,
    position: "0012",
    parentMessageId: "b10",
    afterMessageId: "c11",
    entityVersion: 1,
    body: "好，我先记一下要点",
  };
  const secondReply = {
    ...base,
    messageId: "r13",
    sequence: 13,
    position: "0013",
    parentMessageId: "b10",
    afterMessageId: "r12",
    entityVersion: 1,
    body: "给我找几个例子？",
  };

  // Comment root (even without a document window)
  const rootPrompt = renderAgentTurnMessage(commentRoot, {}, AT);
  assert.match(rootPrompt, /inline comment #11 \(c11\) on block b10/u);
  assert.match(rootPrompt, /ALWAYS reply inside the original comment thread using `⟦doc comment reply:c11⟧`/u);
  assert.match(rootPrompt, /\[label\]\(#doc:b10\)/u);
  assert.match(rootPrompt, /⟦doc patch:b10⟧/u);
  assert.match(rootPrompt, /⟦doc under:b10⟧/u);
  assert.match(rootPrompt, /⟦doc comment reply:c11⟧/u);
  assert.match(rootPrompt, /⟦doc comment resolve:c11⟧/u);
  assert.match(rootPrompt, /use your own judgment on whether to resolve this comment/u);
  assert.match(rootPrompt, /resolved comments and all their replies disappear from the document flow/u);
  assert.doesNotMatch(rootPrompt, /Do NOT blindly reply/u);
  assert.doesNotMatch(rootPrompt, /For new material here use `⟦doc after:c11⟧`/u);

  // Chained reply inside the inline comment thread (with document window)
  const replyPrompt = renderAgentTurnMessage(secondReply, { document: [target, commentRoot, firstReply, secondReply] }, AT);
  assert.match(replyPrompt, /a reply in inline comment #11 \(c11\) on block #10 \(b10\)/u);
  assert.match(replyPrompt, /金标 \+ 矩阵号在目标行业大 V 下给高信息量回复。/u);
  assert.match(replyPrompt, /ALWAYS reply inside the original comment thread using `⟦doc comment reply:c11⟧`/u);
  assert.match(replyPrompt, /\[label\]\(#doc:b10\)/u);
  assert.match(replyPrompt, /⟦doc patch:b10⟧/u);
  assert.match(replyPrompt, /⟦doc under:b10⟧/u);
  assert.match(replyPrompt, /⟦doc comment reply:c11⟧/u);
  assert.match(replyPrompt, /⟦doc comment resolve:c11⟧/u);
  assert.match(replyPrompt, /use your own judgment on whether to resolve this comment/u);
  assert.match(replyPrompt, /resolved comments and all their replies disappear from the document flow/u);
  assert.doesNotMatch(replyPrompt, /Do NOT blindly reply/u);
  assert.doesNotMatch(replyPrompt, /For new material here use `⟦doc after:r13⟧`/u);
});

test("inline comment on a child target block suggests after:<target> for main-body insertion and preserves edited context", () => {
  const parent = { ...base, messageId: "p1", sequence: 1, position: "0001", body: "Parent section" };
  const childTarget = { ...base, messageId: "b2", sequence: 2, position: "0002", parentMessageId: "p1", body: "Child bullet" };
  const commentRoot = {
    ...base,
    messageId: "c3",
    sequence: 3,
    position: "0003",
    parentMessageId: "p1",
    afterMessageId: "b2",
    entityVersion: 2,
    body: "```comment\ntarget: b2\nquote: Child bullet\n```\n请补 3 个案例",
  };
  const prompt = renderAgentTurnMessage(commentRoot, { document: [parent, childTarget, commentRoot] }, AT);
  assert.match(prompt, /\[xMatrix document excerpts in position order/u);
  assert.match(prompt, /\(edited v2\)/u);
  assert.match(prompt, /⟦doc after:b2⟧/u);
  assert.doesNotMatch(prompt, /⟦doc under:b2⟧/u);
});

test("needsDocumentWindow and loadDocumentWindows cover new inline comments and preserve afterMessageId chains", async () => {
  assert.equal(needsDocumentWindow({ body: "plain tail message", entityVersion: 1 }), false);
  assert.equal(needsDocumentWindow({ body: "edited tail", entityVersion: 2 }), true);
  assert.equal(needsDocumentWindow({ body: "reply in comment", parentMessageId: "b10", afterMessageId: "c11", entityVersion: 1 }), true);
  assert.equal(needsDocumentWindow({ body: "```comment\ntarget: b10\nquote: hi\n```\nquestion" }), true);
  assert.equal(needsDocumentWindow({ body: "deleted", parentMessageId: "b10", deletedAt: AT }), false);

  const windows = await loadDocumentWindows(
    async () => new Map([["r13", [
      { ...base, messageId: "c11", parentMessageId: "b10", body: "```comment\ntarget: b10\nquote: hi\n```\nq" },
      { ...base, messageId: "r13", parentMessageId: "b10", afterMessageId: "c11", body: "给我找几个例子？" },
    ]]]),
    "c1",
    "agent-1",
    ["r13"],
  );
  assert.equal(windows.get("r13")?.[1]?.afterMessageId, "c11");
});
