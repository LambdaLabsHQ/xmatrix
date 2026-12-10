import assert from "node:assert/strict";
import test from "node:test";

import { attachConversationToPage } from "../src/product-page-attachment.ts";

const summary = (pageId, parentPageId, title) => ({ pageId, parentPageId, title, position: "V", accessMode: "open",
  headRevision: 1, agentSuggestOnly: false, canEdit: true, updatedAt: "2026-09-26T00:00:00Z" });

function fakePages({ links = [], tree = [] } = {}) {
  const linked = [];
  return {
    linked,
    spaceOfConversation: async () => ({ spaceId: "space-1" }),
    links: async () => ({ links }),
    tree: async () => ({ pages: tree }),
    link: async (input) => { linked.push(input); return { link: {} }; },
  };
}

test("Jev chooses the page a new conversation is about, by its path, and it is linked as Jev's", async () => {
  const pages = fakePages({ tree: [summary("company", null, "Company"), summary("relay", "company", "Relay"),
    summary("billing", "company", "Billing")] });
  let asked;
  const result = await attachConversationToPage({ env: {}, conversationId: "conv-1", actorUserId: "u1",
    body: "The relay storage migration is stuck on the shard move", pages,
    evaluate: async (input) => { asked = input; return { answers: { page: { type: "choice", choice: "p1" } } }; } });
  assert.equal(result.attachedPageId, "relay");
  assert.equal(asked.questions.page.criteria.p1, "Company › Relay");
  assert.ok(asked.questions.page.criteria.none);
  assert.deepEqual(pages.linked.map((link) => [link.pageId, link.source, link.conversationId]), [["relay", "jev", "conv-1"]]);
});

test("nothing is asked when the conversation is already linked or there are no pages", async () => {
  const evaluate = async () => { throw new Error("must not be asked"); };
  assert.equal((await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "x",
    pages: fakePages({ links: [{ pageId: "p" }], tree: [summary("p", null, "P")] }), evaluate })).reason, "already_linked");
  assert.equal((await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "x",
    pages: fakePages(), evaluate })).reason, "no_pages");
});

test("'none' and unknown choices link nothing", async () => {
  for (const choice of ["none", "p9"]) {
    const pages = fakePages({ tree: [summary("p", null, "P")] });
    const result = await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "hi",
      pages, evaluate: async () => ({ answers: { page: { type: "choice", choice } } }) });
    assert.equal(result.attachedPageId, null);
    assert.equal(pages.linked.length, 0);
  }
});

test("a page past the sixtieth is still a candidate, put with the line that says how it stands", async () => {
  const tree = [summary("root", null, "Root"), ...Array.from({ length: 150 }, (_, index) => ({
    ...summary(`page-${index}`, "root", `Page ${index}`), updatedAt: `2026-09-26T00:00:${String(index % 60).padStart(2, "0")}Z` }))];
  tree[140].summary = { text: "Relay shard move\nis stuck", revision: 1, at: "2026-09-26T00:00:00Z" };
  const pages = fakePages({ tree });
  const asked = [];
  const result = await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "shard move", pages,
    evaluate: async (input) => {
      asked.push(input);
      const criteria = input.questions.page.criteria;
      const choice = Object.keys(criteria).find((key) => criteria[key].includes("Relay shard move is stuck"));
      return { answers: { page: { type: "choice", choice: choice ?? "none" } } };
    } });
  assert.equal(result.attachedPageId, "page-139");
  assert.equal(asked.length, 1);
  assert.equal(Object.keys(asked[0].questions.page.criteria).length, 152);
  assert.ok(Object.values(asked[0].questions.page.criteria).includes("Root › Page 139 — Relay shard move is stuck"));
});

test("a Space too large for one question is asked in batches, then among each batch's choice", async () => {
  const about = "状态".repeat(200);
  const tree = Array.from({ length: 300 }, (_, index) => ({ ...summary(`page-${index}`, null, `Page ${index}`),
    summary: { text: about, revision: 1, at: "2026-09-26T00:00:00Z" } }));
  const pages = fakePages({ tree });
  const asked = [];
  const result = await attachConversationToPage({ env: {}, conversationId: "c", actorUserId: "u", body: "hi", pages,
    evaluate: async (input) => {
      asked.push(input);
      assert.ok(new TextEncoder().encode(JSON.stringify(input)).byteLength < 65_536);
      const criteria = input.questions.page.criteria;
      // Every batch names its first page; the last question, asked among those, takes its second.
      const last = Object.keys(criteria).length - 1 < 10;
      return { answers: { page: { type: "choice", choice: last ? "p1" : "p0" } } };
    } });
  const batches = asked.length - 1;
  assert.ok(batches > 1 && batches <= 6);
  assert.equal(Object.keys(asked.at(-1).questions.page.criteria).length, batches + 1);
  assert.equal(result.reason, "attached");
  assert.equal(pages.linked.length, 1);
});

test("image-only and summon-only messages skip Jev auto-linking completely", async () => {
  const evaluate = async () => { throw new Error("must not be asked"); };
  const pages = fakePages({
    tree: [summary("p1", null, "![image.png](xmatrix:page-media/7e8316e9.png)"), summary("p2", null, "Design")],
  });
  for (const body of [
    "![image.png](attachment:1)\n\n@antigravity",
    "![image.png](attachment:1)\n\n@antigravity:1 machine:srv2018194 model:gemini-4-neon-high",
    "@auto machine:build01",
  ]) {
    const result = await attachConversationToPage({
      env: {}, conversationId: "c", actorUserId: "u", body, pages, evaluate,
    });
    assert.equal(result.attachedPageId, null);
    assert.equal(result.reason, "no_text");
  }
  assert.equal(pages.linked.length, 0);
});

test("auto-linking strips attachment images and summons from message and sanitizes/filters untitled candidate pages", async () => {
  const dirtyNoSummary = summary("dirty-empty", null, "![image.png](xmatrix:page-media/7e8316e9.png)");
  const dirtyWithSummary = {
    ...summary("dirty-summarized", null, "![image.png](xmatrix:page-media/7e8316e9.png)"),
    summary: { text: "Mobile header paper color", revision: 2, at: "2026-12-10T00:00:00Z" },
  };
  const realPage = summary("wake", null, "Agent 唤醒");
  const pages = fakePages({ tree: [dirtyNoSummary, dirtyWithSummary, realPage] });
  let asked;
  const result = await attachConversationToPage({
    env: {},
    conversationId: "conv-2",
    actorUserId: "u1",
    body: "![image.png](attachment:1)\n\n普通打字没有唤醒离线 agent @antigravity:1 machine:srv2018194 model:gemini-4-neon-high",
    pages,
    evaluate: async (input) => {
      asked = input;
      return { answers: { page: { type: "choice", choice: "p1" } } };
    },
  });
  assert.equal(asked.state.message, "普通打字没有唤醒离线 agent");
  const values = Object.values(asked.questions.page.criteria);
  assert.ok(values.every((value) => !value.includes("xmatrix:page-media")), values.join("\n"));
  assert.ok(values.includes("Untitled — Mobile header paper color"), values.join("\n"));
  assert.ok(values.includes("Agent 唤醒"), values.join("\n"));
  assert.equal(Object.keys(asked.questions.page.criteria).length, 3); // none + dirtyWithSummary + realPage
  assert.equal(result.attachedPageId, "wake");
});
