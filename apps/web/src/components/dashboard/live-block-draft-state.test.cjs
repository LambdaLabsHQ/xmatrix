const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const { EditorState, TextSelection } = require("prosemirror-state");
const {
  createLiveBlockDraftStore,
  remoteEditDraftForBlock,
  remoteInsertDraftsByAnchor,
  TAIL_INSERT_ANCHOR_KEY,
} = require("./live-block-draft-state.ts");
const {
  detectActiveMentionQuery,
  editableMarkdownOf,
  filterMentionCandidates,
  isLiveBlockCodeSelection,
  mapMarkdownOffsetToPlain,
  markdownCursorOffsetsOf,
  minimalTextPatch,
  proseMirrorPosOfMarkdownOffset,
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

test("editableMarkdownOf preserves trailing spaces and reverse offset mapping round-trips cleanly", () => {
  const docWithTrailingSpace = pageSchema.node("doc", null, [
    pageSchema.node("paragraph", null, [pageSchema.text("@codex ")]),
  ]);
  assert.equal(editableMarkdownOf(docWithTrailingSpace), "@codex ");
  const endPos = proseMirrorPosOfMarkdownOffset(docWithTrailingSpace, 7);
  assert.equal(endPos, 8);
  const offsets = markdownCursorOffsetsOf(docWithTrailingSpace, endPos, endPos, endPos);
  assert.equal(offsets.caretOffset, 7);
  assert.equal(offsets.markdown, "@codex ");

  const richDoc = markdownToPageDoc("Review **critical** rollout plan\n\nNext @auto repo:owner/xmatrix");
  const richMd = editableMarkdownOf(richDoc);
  const richPlain = richDoc.textBetween(0, richDoc.content.size, "\n\n", "\n");
  const repoIdx = richMd.indexOf("repo:owner/xmatrix");
  assert.equal(mapMarkdownOffsetToPlain(richMd, richPlain, repoIdx), richPlain.indexOf("repo:owner/xmatrix"));
  const pmPos = proseMirrorPosOfMarkdownOffset(richDoc, repoIdx);
  assert.equal(richDoc.textBetween(pmPos, pmPos + 4), "repo");

  assert.deepEqual(
    minimalTextPatch("@auto repo:xmat", "@auto repo:owner/xmatrix "),
    { start: 11, oldEnd: 15, insert: "owner/xmatrix " },
  );
  assert.deepEqual(
    minimalTextPatch("hello @cod world", "hello @codex world"),
    { start: 10, oldEnd: 10, insert: "ex" },
  );
});

test("editableMarkdownOf preserves trailing spaces on earlier paragraphs and isLiveBlockCodeSelection detects code contexts", () => {
  const multiParagraph = pageSchema.node("doc", null, [
    pageSchema.node("paragraph", null, [pageSchema.text("@antigravity ")]),
    pageSchema.node("paragraph", null, [pageSchema.text("world")]),
  ]);
  assert.equal(editableMarkdownOf(multiParagraph), "@antigravity \n\nworld");
  // Pos 14 sits immediately after the trailing space of paragraph 1.
  const offsets = markdownCursorOffsetsOf(multiParagraph, 14, 14, 14);
  assert.equal(offsets.caretOffset, 13);
  assert.equal(offsets.markdown.slice(0, offsets.caretOffset), "@antigravity ");

  const codeBlockDoc = markdownToPageDoc("```\n@antigravity\n```");
  const codeBlockState = EditorState.create({
    schema: pageSchema,
    doc: codeBlockDoc,
    selection: TextSelection.create(codeBlockDoc, codeBlockDoc.content.size - 1),
  });
  assert.equal(isLiveBlockCodeSelection(codeBlockState), true);

  const inlineCodeDoc = markdownToPageDoc("Use `@antigravity` here");
  let codePos = -1;
  inlineCodeDoc.descendants((node, pos) => {
    if (node.isText && node.marks.some((mark) => mark.type === pageSchema.marks.code)) {
      codePos = pos + 2;
    }
    return true;
  });
  assert.ok(codePos > 0);
  const inlineCodeState = EditorState.create({
    schema: pageSchema,
    doc: inlineCodeDoc,
    selection: TextSelection.create(inlineCodeDoc, codePos),
  });
  assert.equal(isLiveBlockCodeSelection(inlineCodeState), true);

  const plainState = EditorState.create({
    schema: pageSchema,
    doc: inlineCodeDoc,
    selection: TextSelection.create(inlineCodeDoc, 2),
  });
  assert.equal(isLiveBlockCodeSelection(plainState), false);
});
