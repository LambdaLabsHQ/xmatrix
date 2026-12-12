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
  narrowMarkdownPatchForProseMirror,
  proseMirrorPosOfMarkdownOffset,
  remapMarkdownOffsetAcrossDiff,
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

test("editableMarkdownOf preserves trailing spaces in lists, headings, blockquotes, and table cells", () => {
  const orderedListDoc = pageSchema.node("doc", null, [
    pageSchema.node("ordered_list", null, [
      pageSchema.node("list_item", null, [
        pageSchema.node("paragraph", null, [pageSchema.text("第一项 @claude ")]),
      ]),
      pageSchema.node("list_item", null, [
        pageSchema.node("paragraph", null, [pageSchema.text("第二项 @antigravity model:opus ")]),
      ]),
    ]),
  ]);
  const orderedMd = editableMarkdownOf(orderedListDoc);
  assert.equal(orderedMd, "1. 第一项 @claude \n2. 第二项 @antigravity model:opus ");
  let lastEnd = 1;
  orderedListDoc.descendants((node, pos) => {
    if (node.isTextblock) lastEnd = pos + 1 + node.content.size;
  });
  const orderedOffsets = markdownCursorOffsetsOf(orderedListDoc, lastEnd, lastEnd, lastEnd);
  assert.equal(orderedOffsets.caretOffset, orderedMd.length);
  assert.equal(proseMirrorPosOfMarkdownOffset(orderedListDoc, orderedOffsets.caretOffset, orderedMd), lastEnd);

  const bulletAndTaskDoc = pageSchema.node("doc", null, [
    pageSchema.node("bullet_list", null, [
      pageSchema.node("list_item", null, [
        pageSchema.node("paragraph", null, [pageSchema.text("bullet @antigravity ")]),
      ]),
      pageSchema.node("list_item", { checked: false }, [
        pageSchema.node("paragraph", null, [pageSchema.text("task @antigravity ")]),
      ]),
    ]),
  ]);
  assert.equal(editableMarkdownOf(bulletAndTaskDoc), "- bullet @antigravity \n- [ ] task @antigravity ");

  const headingAndQuoteDoc = pageSchema.node("doc", null, [
    pageSchema.node("heading", { level: 2 }, [pageSchema.text("标题 @antigravity ")]),
    pageSchema.node("blockquote", null, [
      pageSchema.node("paragraph", null, [pageSchema.text("引用 @antigravity ")]),
    ]),
  ]);
  assert.equal(editableMarkdownOf(headingAndQuoteDoc), "## 标题 @antigravity \n\n> 引用 @antigravity ");

  const tableDoc = pageSchema.node("doc", null, [
    pageSchema.node("table", null, [
      pageSchema.node("table_row", null, [
        pageSchema.node("table_header", null, [pageSchema.text("Col")]),
      ]),
      pageSchema.node("table_row", null, [
        pageSchema.node("table_cell", null, [pageSchema.text("ask @antigravity ")]),
      ]),
    ]),
  ]);
  assert.equal(editableMarkdownOf(tableDoc), "| Col |\n| --- |\n| ask @antigravity  |");
});

test("markdownCursorOffsetsOf and proseMirrorPosOfMarkdownOffset round-trip every cell in Markdown tables including empty cells and dashes", () => {
  const samples = [
    "| Col A | Col B | Col C |\n| --- | --- | --- |\n| one | | three |\n| | two | |",
    "前言\n\n| 事项 | 负责人 | 备注 |\n| --- | --- | --- |\n| 任务1 | | |\n| 任务2 | Daniel | 待定 |\n\n结语",
    "| A | B |\n| :--- | ---: |\n| - | -- |\n| foo | bar |",
    "请确认下面表格：\n\n| 模块 | 负责人 | 结论 |\n| --- | --- | --- |\n| 表格编辑 | Daniel | |\n| 语音输入 | | 待定 |\n\n谢谢",
  ];

  for (const sample of samples) {
    const doc = markdownToPageDoc(sample);
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      for (let off = 0; off <= node.content.size; off += 1) {
        const pmPos = pos + 1 + off;
        const offsets = markdownCursorOffsetsOf(doc, pmPos, pmPos, pmPos);
        const restored = proseMirrorPosOfMarkdownOffset(doc, offsets.caretOffset, offsets.markdown);
        assert.equal(
          restored,
          pmPos,
          `table offset round-trip mismatch at pmPos=${pmPos} (${node.type.name} ${JSON.stringify(node.textContent)} off=${off}) -> mdOffset=${offsets.caretOffset}`,
        );
      }
      return false;
    });
  }
});

test("remapMarkdownOffsetAcrossDiff keeps lower table-cell caret anchored when an upper cell grows during CRDT attach", () => {
  const beforeMd = "| 模块 | 状态 | 备注 |\n| --- | --- | --- |\n| 表格编辑 | 待填 | 已确认 |\n| 语音输入 | | 待定 |";
  const afterMd = "| 模块 | 状态 | 备注 |\n| --- | --- | --- |\n| 表格编辑 | 待填 | 已确认语音补充 |\n| 语音输入 | | 待定 |";
  const findFirstEmptyCellPos = (doc) => {
    let found = -1;
    doc.descendants((node, pos) => {
      if (node.type.name === "table_cell" && node.content.size === 0) {
        found = pos + 1;
        return false;
      }
      return true;
    });
    return found;
  };
  const beforeDoc = markdownToPageDoc(beforeMd);
  const afterDoc = markdownToPageDoc(afterMd);
  const emptyCellPosBefore = findFirstEmptyCellPos(beforeDoc);
  const emptyCellPosAfter = findFirstEmptyCellPos(afterDoc);
  const preOffsets = markdownCursorOffsetsOf(beforeDoc, emptyCellPosBefore, emptyCellPosBefore, emptyCellPosBefore);
  const mappedOffset = remapMarkdownOffsetAcrossDiff(beforeMd, afterMd, preOffsets.caretOffset);
  const restored = proseMirrorPosOfMarkdownOffset(afterDoc, mappedOffset, afterMd);
  assert.equal(restored, emptyCellPosAfter);
});

test("canonical channel:<id> insertion past bare # at line start or existing space lands caret past reference.to for immediate chip rendering", () => {
  const { EditorState, TextSelection } = require("prosemirror-state");
  const { findActiveReference, completeReference } = require("./reference-complete.ts");
  const { planStaleSafeCompletionPatch } = require("./tcb-editor-pure-reducers.ts");
  const { referenceChips } = require("../pages/page-reference-chips.ts");
  const CHANNEL_ID = "2493668a-86ef-5d07-6422-a5ecd9cbc2b3";
  const TOKEN = `channel:${CHANNEL_ID}`;
  const targets = {
    pageTitle: () => null,
    channelName: (id) => (id === CHANNEL_ID ? "xmatrix 频道输入文字丢失排查" : null),
    openPage: () => {},
    openChannel: () => {},
  };

  const applyCanonicalPickOnDoc = (doc, caretOffset, staleBaseDraft) => {
    const plugin = referenceChips(() => targets);
    let state = EditorState.create({ doc, schema: pageSchema, plugins: [plugin] });
    const cur = editableMarkdownOf(state.doc);
    const baseDraft = staleBaseDraft ?? cur;
    const active = findActiveReference(baseDraft, caretOffset ?? baseDraft.length);
    assert.ok(active, `expected active reference in ${JSON.stringify(baseDraft)}`);
    const next = completeReference(baseDraft, active, TOKEN);
    const nextCursor = next.cursor === next.end && /^[ \t]/u.test(next.value.slice(next.end))
      ? next.end + 1
      : next.cursor;
    const planned = planStaleSafeCompletionPatch(cur, baseDraft, next.value);
    assert.equal(planned.allowed, true, `expected stale-safe completion patch to allow ${JSON.stringify(cur)}`);
    const patch = narrowMarkdownPatchForProseMirror(cur, planned);
    const pmFrom = proseMirrorPosOfMarkdownOffset(state.doc, patch.start, cur);
    const pmTo = proseMirrorPosOfMarkdownOffset(state.doc, patch.oldEnd, cur);
    const tr = state.tr.insertText(patch.insert, pmFrom, pmTo);
    if (cur === baseDraft) {
      const cursorDelta = nextCursor - (patch.start + patch.insert.length);
      const targetPos = Math.max(0, Math.min(pmFrom + patch.insert.length + cursorDelta, tr.doc.content.size));
      tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos)));
    }
    state = state.apply(tr);
    const keys = plugin.props.decorations(state).find().map((deco) => deco.spec.key).filter(Boolean);
    return {
      markdown: editableMarkdownOf(state.doc),
      text: state.doc.textContent,
      selection: state.selection.from,
      keys,
    };
  };

  const p = (...nodes) => pageSchema.node("paragraph", null, nodes);
  const applyCanonicalPick = (initialText, caretOffset) =>
    applyCanonicalPickOnDoc(pageSchema.node("doc", null, [p(pageSchema.text(initialText))]), caretOffset);

  // Bare `#` at start of paragraph (`editableMarkdownOf` escapes it as `\#`).
  const atStart = applyCanonicalPick("#");
  assert.equal(atStart.text, `${TOKEN} `);
  assert.equal(atStart.markdown, `${TOKEN} `);
  assert.deepEqual(atStart.keys, [`reference:${TOKEN}:xmatrix 频道输入文字丢失排查`]);

  // `#` at start of paragraph directly before existing `" 这"` (`\# 这`).
  const startBeforeExisting = applyCanonicalPick("# 这", 2);
  assert.equal(startBeforeExisting.text, `${TOKEN} 这`);
  assert.equal(startBeforeExisting.markdown, `${TOKEN} 这`);
  assert.deepEqual(startBeforeExisting.keys, [`reference:${TOKEN}:xmatrix 频道输入文字丢失排查`]);

  // Mid-sentence `#` directly before an existing space.
  const beforeSpace = applyCanonicalPick("注意。# 后文", 4);
  assert.equal(beforeSpace.markdown, `注意。${TOKEN} 后文`);
  assert.deepEqual(beforeSpace.keys, [`reference:${TOKEN}:xmatrix 频道输入文字丢失排查`]);

  // Second paragraph, bullet item, blockquote, heading, and hard-break line starting with `#`.
  const secondPara = applyCanonicalPickOnDoc(pageSchema.node("doc", null, [p(pageSchema.text("先打一行")), p(pageSchema.text("#"))]));
  assert.equal(secondPara.markdown, `先打一行\n\n${TOKEN} `);
  const bulletItem = applyCanonicalPickOnDoc(pageSchema.node("doc", null, [
    pageSchema.node("bullet_list", { tight: true }, [pageSchema.node("list_item", null, [p(pageSchema.text("#"))])]),
  ]));
  assert.equal(bulletItem.markdown, `- ${TOKEN} `);
  const blockquoteItem = applyCanonicalPickOnDoc(pageSchema.node("doc", null, [
    pageSchema.node("blockquote", null, [p(pageSchema.text("#"))]),
  ]));
  assert.equal(blockquoteItem.markdown, `> ${TOKEN} `);
  const headingItem = applyCanonicalPickOnDoc(pageSchema.node("doc", null, [
    pageSchema.node("heading", { level: 2 }, [pageSchema.text("foo #")]),
  ]));
  assert.equal(headingItem.markdown, `## foo ${TOKEN} `);
  const hardBreakItem = applyCanonicalPickOnDoc(pageSchema.node("doc", null, [
    p(pageSchema.text("hello"), pageSchema.node("hard_break"), pageSchema.text("#")),
  ]));
  assert.equal(hardBreakItem.markdown, `hello\\\n${TOKEN} `);

  // Bold `#` must not leak literal `**` delimiters into ProseMirror text.
  const boldItem = applyCanonicalPickOnDoc(pageSchema.node("doc", null, [
    p(pageSchema.text("#", [pageSchema.marks.strong.create()])),
  ]));
  assert.equal(boldItem.text, `${TOKEN} `);

  // Stale diverged completion anchored on escaped `\#` after newly typed prose still omits `\`.
  const staleDiverged = applyCanonicalPickOnDoc(
    pageSchema.node("doc", null, [p(pageSchema.text("新增前导段落")), p(pageSchema.text("#"))]),
    undefined,
    "\\#",
  );
  assert.equal(staleDiverged.markdown, `新增前导段落\n\n${TOKEN} `);

  // Surrogate-pair boundary safety in narrowMarkdownPatchForProseMirror.
  const emojiPatch = narrowMarkdownPatchForProseMirror("A😀", { start: 0, oldEnd: 3, insert: "A😁" });
  assert.deepEqual(emojiPatch, { start: 1, oldEnd: 3, insert: "😁" });
});

test("bare @ and ＠ after CJK text or punctuation trigger fallback detection and defer pause auto-commit", () => {
  const { liveBlockPauseLanding } = require("./live-block-editor-helpers.ts");
  for (const sample of ["帮我看下@", "帮我看下＠", "有时候打完艾特他不出，@", "（@"]) {
    assert.equal(liveBlockPauseLanding("insert", "", sample), null, `pause must wait for bare trigger: ${sample}`);
    const doc = markdownToPageDoc(sample);
    const endPos = doc.content.size - 1;
    const found = detectActiveMentionQuery(doc, endPos);
    assert.ok(found, `expected detectActiveMentionQuery match for ${sample}`);
    assert.equal(found.query, "");
  }
  const emailDoc = markdownToPageDoc("contact user@example");
  assert.equal(detectActiveMentionQuery(emailDoc, emailDoc.content.size - 1), null);
});
