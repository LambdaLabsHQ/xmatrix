const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { pageSchema } = require("@xmatrix/protocol/page-document");
const { EditorState, TextSelection } = require("prosemirror-state");
const {
  activeTextblockSnapshot,
  isTextblockSummonLanded,
  planTextblockCompletionEdit,
  resolveTextblockSelectionMarkdownSpan,
} = require("./document-textblock-completion.ts");
const { editableMarkdownOf } = require("../dashboard/live-block-editor-helpers.ts");
const { findActiveReference, completeReference } = require("../dashboard/reference-complete.ts");
const { referenceChips } = require("../pages/page-reference-chips.ts");

const p = (...nodes) => pageSchema.node("paragraph", null, nodes);

test("activeTextblockSnapshot provides exact 1:1 textblock offsets across hard_break, inline images, marks, and nested blocks", () => {
  const doc = pageSchema.node("doc", null, [
    p(pageSchema.text("first")),
    p(
      pageSchema.text("hello"),
      pageSchema.node("hard_break"),
      pageSchema.text("#", [pageSchema.marks.strong.create()]),
    ),
  ]);
  const endOfSecond = doc.content.size - 1;
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, endOfSecond) });
  const snap = activeTextblockSnapshot(state);
  assert.ok(snap);
  assert.equal(snap.text, "hello\n#");
  assert.equal(snap.start, 7);
  assert.equal(snap.end, 7);
  assert.equal(snap.isFirstTopLevelBlock, false);
  assert.equal(snap.blockStart + snap.start, endOfSecond);

  // First top-level block allows `/slash`; code blocks and inline code return null.
  const firstState = EditorState.create({ doc, selection: TextSelection.create(doc, 6) });
  assert.equal(activeTextblockSnapshot(firstState)?.isFirstTopLevelBlock, true);

  const codeDoc = pageSchema.node("doc", null, [
    p(pageSchema.text("#", [pageSchema.marks.code.create()])),
  ]);
  assert.equal(activeTextblockSnapshot(EditorState.create({ doc: codeDoc, selection: TextSelection.create(codeDoc, 2) })), null);
});

test("planTextblockCompletionEdit completes # channel references across all block contexts without Markdown backslash or emphasis leakage", () => {
  const CHANNEL_ID = "2493668a-86ef-5d07-6422-a5ecd9cbc2b3";
  const TOKEN = `channel:${CHANNEL_ID}`;
  const targets = {
    pageTitle: () => null,
    channelName: (id) => (id === CHANNEL_ID ? "真伪核实待补充材料" : null),
    openPage: () => {},
    openChannel: () => {},
  };

  const applyChannelPick = (doc, caretPos, staleBaseBlock) => {
    const plugin = referenceChips(() => targets);
    const pos = caretPos ?? (doc.content.size - 1);
    let state = EditorState.create({ doc, schema: pageSchema, selection: TextSelection.create(doc, pos), plugins: [plugin] });
    const snap = activeTextblockSnapshot(state);
    assert.ok(snap);
    const baseText = staleBaseBlock ?? snap.text;
    const active = findActiveReference(baseText, staleBaseBlock !== undefined ? baseText.length : snap.start);
    assert.ok(active, `expected active reference in ${JSON.stringify(baseText)}`);
    const next = completeReference(baseText, active, TOKEN);
    const nextCursor = next.cursor === next.end && /^[ \t]/u.test(next.value.slice(next.end))
      ? next.end + 1
      : next.cursor;
    const planned = planTextblockCompletionEdit({
      snap,
      nextBlockText: next.value,
      nextCursor,
      baseBlockText: baseText,
    });
    assert.equal(planned.kind, "apply");
    const tr = state.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo);
    if (planned.targetCaretPos !== null) {
      tr.setSelection(TextSelection.near(tr.doc.resolve(planned.targetCaretPos)));
    }
    state = state.apply(tr);
    const keys = plugin.props.decorations(state).find().map((deco) => deco.spec.key).filter(Boolean);
    return { text: state.doc.textContent, markdown: editableMarkdownOf(state.doc), keys };
  };

  // Bare `#` at start of paragraph (previously escaped to `\#` and leaked `\`).
  const bareStart = applyChannelPick(pageSchema.node("doc", null, [p(pageSchema.text("#"))]));
  assert.equal(bareStart.text, `${TOKEN} `);
  assert.equal(bareStart.markdown, `${TOKEN} `);
  assert.deepEqual(bareStart.keys, [`reference:${TOKEN}:真伪核实待补充材料`]);

  // `#` at start of paragraph directly before `" 这"` (exact user repro: `\# 真伪核实待补充材料 这`).
  const beforeExisting = applyChannelPick(pageSchema.node("doc", null, [p(pageSchema.text("# 这"))]), 2);
  assert.equal(beforeExisting.text, `${TOKEN} 这`);
  assert.equal(beforeExisting.markdown, `${TOKEN} 这`);
  assert.deepEqual(beforeExisting.keys, [`reference:${TOKEN}:真伪核实待补充材料`]);

  // Mid-sentence `#` directly before an existing space lands caret past space for immediate chip rendering.
  const midBeforeSpace = applyChannelPick(pageSchema.node("doc", null, [p(pageSchema.text("注意。# 后文"))]), 5);
  assert.equal(midBeforeSpace.markdown, `注意。${TOKEN} 后文`);
  assert.deepEqual(midBeforeSpace.keys, [`reference:${TOKEN}:真伪核实待补充材料`]);

  // Second paragraph, bullet list, ordered list, blockquote, heading, and hard break.
  const secondPara = applyChannelPick(pageSchema.node("doc", null, [p(pageSchema.text("先打一行")), p(pageSchema.text("#"))]));
  assert.equal(secondPara.markdown, `先打一行\n\n${TOKEN} `);
  const bullet = applyChannelPick(pageSchema.node("doc", null, [
    pageSchema.node("bullet_list", { tight: true }, [pageSchema.node("list_item", null, [p(pageSchema.text("#"))])]),
  ]), 4);
  assert.equal(bullet.markdown, `- ${TOKEN} `);
  const ordered = applyChannelPick(pageSchema.node("doc", null, [
    pageSchema.node("ordered_list", { tight: true, order: 1 }, [pageSchema.node("list_item", null, [p(pageSchema.text("#"))])]),
  ]), 4);
  assert.equal(ordered.markdown, `1. ${TOKEN} `);
  const quote = applyChannelPick(pageSchema.node("doc", null, [
    pageSchema.node("blockquote", null, [p(pageSchema.text("#"))]),
  ]), 3);
  assert.equal(quote.markdown, `> ${TOKEN} `);
  const heading = applyChannelPick(pageSchema.node("doc", null, [
    pageSchema.node("heading", { level: 2 }, [pageSchema.text("foo #")]),
  ]));
  assert.equal(heading.markdown, `## foo ${TOKEN} `);
  const hardBreak = applyChannelPick(pageSchema.node("doc", null, [
    p(pageSchema.text("hello"), pageSchema.node("hard_break"), pageSchema.text("#")),
  ]));
  assert.equal(hardBreak.markdown, `hello\\\n${TOKEN} `);

  // Bold `看#真伪`: query matches `"真伪"` (not `"真伪**"`) and preserves strong mark with zero `**` leakage.
  const bold = applyChannelPick(pageSchema.node("doc", null, [
    p(pageSchema.text("看#真伪", [pageSchema.marks.strong.create()])),
  ]));
  assert.equal(bold.text, `看${TOKEN} `);

  // Stale diverged completion inside the same textblock preserves newly typed prefix prose and omits `\`.
  const stale = applyChannelPick(
    pageSchema.node("doc", null, [p(pageSchema.text("新增前缀 #"))]),
    undefined,
    "#",
  );
  assert.equal(stale.markdown, `新增前缀 ${TOKEN} `);

  // Deleted trigger token fails closed.
  const deletedDoc = pageSchema.node("doc", null, [p(pageSchema.text("纯正文"))]);
  const deletedSnap = activeTextblockSnapshot(EditorState.create({ doc: deletedDoc, selection: TextSelection.create(deletedDoc, 4) }));
  assert.equal(
    planTextblockCompletionEdit({ snap: deletedSnap, nextBlockText: "@antigravity ", baseBlockText: "@antigrav" }).kind,
    "rejected",
  );
});

test("resolveTextblockSelectionMarkdownSpan maps @agent picks accurately across multi-paragraph blocks and stale prefix edits", () => {
  const doc = pageSchema.node("doc", null, [
    p(pageSchema.text("# 标题前的正文")),
    p(pageSchema.text("新增前导 @antigrav")),
  ]);
  const pos = doc.content.size - 1;
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
  const snap = activeTextblockSnapshot(state);
  const planned = planTextblockCompletionEdit({
    snap,
    nextBlockText: "@antigravity ",
    baseBlockText: "@antigrav",
    selectedSpan: { start: 0, end: 12, text: "@antigravity" },
  });
  assert.equal(planned.kind, "apply");
  assert.deepEqual(planned.selectedLocalSpan, { start: 5, end: 17 });
  state = state.apply(state.tr.insertText(planned.insert, planned.pmFrom, planned.pmTo));
  const fullMd = editableMarkdownOf(state.doc);
  const mdSpan = resolveTextblockSelectionMarkdownSpan(state.doc, fullMd, snap.blockStart, planned.selectedLocalSpan, "@antigravity");
  assert.ok(mdSpan);
  assert.equal(fullMd.slice(mdSpan.start, mdSpan.end), "@antigravity");
});

test("isTextblockSummonLanded suppresses landed summons in order while keeping newly typed duplicate summons pending", () => {
  const twoParaDoc = pageSchema.node("doc", null, [
    p(pageSchema.text("第一行 @codex ")),
    p(pageSchema.text("第二行 @codex ")),
  ]);
  const landed = "第一行 @codex";
  // First paragraph's @codex is already landed.
  const firstSnap = activeTextblockSnapshot(EditorState.create({ doc: twoParaDoc, selection: TextSelection.create(twoParaDoc, 12) }));
  assert.equal(isTextblockSummonLanded(twoParaDoc, landed, firstSnap.blockStart, firstSnap.text, { start: 4, end: 10 }), true);
  // Second paragraph's duplicate @codex is NOT landed yet.
  const secondSnap = activeTextblockSnapshot(EditorState.create({ doc: twoParaDoc, selection: TextSelection.create(twoParaDoc, twoParaDoc.content.size - 1) }));
  assert.equal(isTextblockSummonLanded(twoParaDoc, landed, secondSnap.blockStart, secondSnap.text, { start: 4, end: 10 }), false);
});
