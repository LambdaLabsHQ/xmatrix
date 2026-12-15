import assert from "node:assert/strict";
import { test } from "node:test";

import { renderAgentTurnMessage } from "../src/agent-turn-message.ts";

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

test("new follow-up messages instruct replying at the current frontier without back-patching older blocks", () => {
  const followUp = { ...base, messageId: "m4", sequence: 4, entityVersion: 1, body: "follow-up feedback" };
  const text = renderAgentTurnMessage(followUp, {}, AT);
  assert.match(text, /under:m4/u);
  assert.match(text, /do not back-patch new progress into an older block above newer turns/u);
});
