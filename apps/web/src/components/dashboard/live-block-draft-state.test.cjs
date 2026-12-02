const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const {
  createLiveBlockDraftStore,
  remoteEditDraftForBlock,
  remoteInsertDraftsByAnchor,
  TAIL_INSERT_ANCHOR_KEY,
} = require("./live-block-draft-state.ts");
const {
  detectActiveMentionQuery,
  filterMentionCandidates,
  markdownCursorOffsetsOf,
} = require("./live-block-editor-helpers.ts");

test("createLiveBlockDraftStore ingests edit/insert drafts, removes inactive ones, and prunes expired TTLs", () => {
  let clock = 10_000;
  const store = createLiveBlockDraftStore({ now: () => clock });
  store.focus("chan-1");

  store.receive({
    type: "channel_live_block_draft",
    channelId: "chan-1",
    draft: {
      draftId: "d-edit",
      mode: "edit",
      blockId: "msg-1",
      body: "Updated prose",
      caretOffset: 7,
      selectionStart: 0,
      selectionEnd: 7,
      active: true,
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      updatedAt: 10_000,
      expiresAt: 25_000,
    },
  });
  store.receive({
    type: "channel_live_block_draft",
    channelId: "chan-1",
    draft: {
      draftId: "d-ins",
      mode: "insert",
      afterBlockId: "msg-1",
      body: "Inserted live line",
      caretOffset: 18,
      active: true,
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      updatedAt: 10_100,
      expiresAt: 25_100,
    },
  });
  store.receive({
    type: "channel_live_block_draft",
    channelId: "chan-1",
    draft: {
      draftId: "d-tail",
      mode: "insert",
      body: "Tail live draft",
      caretOffset: 15,
      active: true,
      actor: { kind: "user", id: "user-cara", name: "Cara" },
      updatedAt: 10_200,
      expiresAt: 25_200,
    },
  });

  assert.equal(store.records().length, 3);
  assert.equal(remoteEditDraftForBlock(store.records(), "msg-1", "user-me")?.body, "Updated prose");
  assert.equal(remoteEditDraftForBlock(store.records(), "msg-1", "user-bob"), undefined);

  const inserts = remoteInsertDraftsByAnchor(store.records(), "user-me");
  assert.equal(inserts.get("msg-1")?.length, 1);
  assert.equal(inserts.get(TAIL_INSERT_ANCHOR_KEY)?.length, 1);

  // Inactive frame clears immediately.
  store.receive({
    type: "channel_live_block_draft",
    channelId: "chan-1",
    draft: {
      draftId: "d-edit",
      mode: "edit",
      blockId: "msg-1",
      body: "",
      caretOffset: 0,
      active: false,
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      updatedAt: 11_000,
    },
  });
  assert.equal(remoteEditDraftForBlock(store.records(), "msg-1", "user-me"), undefined);
  assert.equal(store.records().length, 2);

  // Advancing past TTL prunes remaining drafts cleanly.
  clock = 30_000;
  store.prune();
  assert.equal(store.records().length, 0);
  store.clear();
});

test("markdownCursorOffsetsOf maps ProseMirror positions onto valid Markdown UTF-16 offsets", () => {
  const doc = markdownToPageDoc("Review **critical** rollout plan");
  // "Review " = 7 chars inside paragraph (pos 1..8), "critical" = pos 8..16.
  const selected = markdownCursorOffsetsOf(doc, 8, 16, 16);
  assert.equal(selected.markdown, "Review **critical** rollout plan");
  assert.ok(selected.selectionStart >= 0 && selected.selectionStart < selected.selectionEnd);
  assert.ok(selected.selectionEnd <= selected.markdown.length);
  assert.ok(selected.caretOffset >= 0 && selected.caretOffset <= selected.markdown.length);
  assert.match(selected.markdown.slice(selected.selectionStart, selected.selectionEnd), /critical/);

  // Collapsed caret obeys selectionStart === selectionEnd === caretOffset.
  const collapsed = markdownCursorOffsetsOf(doc, 8, 8, 8);
  assert.equal(collapsed.selectionStart, collapsed.selectionEnd);
  assert.equal(collapsed.caretOffset, collapsed.selectionStart);
});

test("detectActiveMentionQuery and filterMentionCandidates match @queries and skip emails or code blocks", () => {
  const doc = markdownToPageDoc("请帮我看看 @cl");
  const pos = doc.content.size - 1;
  const query = detectActiveMentionQuery(doc, pos);
  assert.deepEqual(query, { from: pos - 3, to: pos, query: "cl" });

  const emailDoc = markdownToPageDoc("Contact bob@example");
  assert.equal(detectActiveMentionQuery(emailDoc, emailDoc.content.size - 1), null);

  const codeDoc = markdownToPageDoc("```\n@claude\n```");
  assert.equal(detectActiveMentionQuery(codeDoc, codeDoc.content.size - 1), null);

  const ranked = filterMentionCandidates(
    [
      { kind: "agent", id: "i1", token: "antigravity:1", label: "antigravity:1", face: { kind: "agent", name: "antigravity:1" } },
      { kind: "agent", id: "i2", token: "claude:2", label: "claude:2", face: { kind: "agent", name: "claude:2" } },
      { kind: "user", id: "u1", token: "claire", label: "Claire", face: { kind: "user", id: "u1", name: "Claire" } },
    ],
    "cl",
  );
  assert.deepEqual(ranked.map((item) => item.token), ["claude:2", "claire"]);
});
