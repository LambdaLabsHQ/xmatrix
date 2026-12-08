const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } = require("./live-block-editor-helpers.ts");
const {
  caretLineHoldsEditingCommand,
  commandFenceDecorations,
  landHintDecoration,
  liveBlockCommandState,
} = require("./live-block-command-state.ts");

function caretAtEndOfLine(doc, lineIndex) {
  let index = 0;
  let found = null;
  doc.forEach((node, offset) => {
    if (index++ !== lineIndex) return;
    found = { lineStart: offset + 1, lineEnd: offset + 1 + node.content.size, inCode: node.type.spec.code === true };
  });
  return found;
}

test("only commands that have not landed take the editing look; prose never does", () => {
  assert.deepEqual(liveBlockCommandState("", "just prose"), { inline: [], fences: [], hasDeletedCommand: false });
  const landed = "@antigravity model:opus fix the bug";
  assert.equal(liveBlockCommandState(landed, landed).inline.length, 0);
  assert.equal(liveBlockCommandState(landed, `${landed} today`).inline.length, 0);
  const edited = liveBlockCommandState(landed, "@antigravity model:sonnet fix the bug");
  assert.deepEqual(edited.inline.map((command) => command.kind), ["summon"]);
  const connector = liveBlockCommandState("", "@github:create_issue Fix login");
  assert.deepEqual(connector.inline.map((command) => command.kind), ["connector"]);
});

test("\u21b5 lands only from the line holding an editing command, never from prose or a code block", () => {
  const markdown = "intro prose\n\n@antigravity model:sonnet fix it";
  const doc = markdownToPageDoc(markdown);
  const text = editableMarkdownOf(doc);
  const posOf = (offset) => proseMirrorPosOfMarkdownOffset(doc, offset, text);
  const { inline } = liveBlockCommandState("intro prose", text);
  assert.equal(inline.length, 1);
  assert.equal(caretLineHoldsEditingCommand(caretAtEndOfLine(doc, 0), inline, posOf), false);
  assert.equal(caretLineHoldsEditingCommand(caretAtEndOfLine(doc, 1), inline, posOf), true);
  assert.equal(caretLineHoldsEditingCommand({ ...caretAtEndOfLine(doc, 1), inCode: true }, inline, posOf), false);
  assert.equal(landHintDecoration(caretAtEndOfLine(doc, 0), inline, posOf), null);
  const hint = landHintDecoration(caretAtEndOfLine(doc, 1), inline, posOf);
  assert.ok(hint);
  assert.equal(hint.from, caretAtEndOfLine(doc, 1).lineEnd);
});

test("a norn block that has not landed is drawn editing; a landed one is not", () => {
  const landed = "```norn run\nask(@claude, \"a\")->wait\n```";
  const edited = "```norn run\nask(@claude, \"b\")->wait\n```";
  const doc = markdownToPageDoc(edited);
  const text = editableMarkdownOf(doc);
  const { fences } = liveBlockCommandState(landed, text);
  assert.equal(fences.length, 1);
  const decorations = commandFenceDecorations(doc, text, fences);
  assert.equal(decorations.length, 1);
  const landedDoc = markdownToPageDoc(landed);
  const landedText = editableMarkdownOf(landedDoc);
  assert.equal(commandFenceDecorations(landedDoc, landedText, liveBlockCommandState(landed, landedText).fences).length, 0);

  // Caret inside a pending norn/collaborators fence shows the ⌘↵ land hint.
  const state = liveBlockCommandState(landed, text);
  const codeNode = doc.firstChild;
  const fenceHint = landHintDecoration(
    {
      lineStart: 1,
      lineEnd: 1 + codeNode.content.size,
      inCode: true,
      codeLanguage: codeNode.attrs.language,
      codeText: codeNode.textContent,
    },
    state,
    (offset) => proseMirrorPosOfMarkdownOffset(doc, offset, text),
    text,
  );
  assert.ok(fenceHint);
});

test("deleting a landed command enters draft deletion state with ↵ hint and Enter confirmation", () => {
  const landed = "修一下 bug @antigravity";
  const deleted = "修一下 bug";
  const doc = markdownToPageDoc(deleted);
  const text = editableMarkdownOf(doc);
  const posOf = (offset) => proseMirrorPosOfMarkdownOffset(doc, offset, text);
  const state = liveBlockCommandState(landed, text);
  assert.equal(state.inline.length, 0);
  assert.equal(state.hasDeletedCommand, true);
  const line = caretAtEndOfLine(doc, 0);
  assert.equal(caretLineHoldsEditingCommand(line, state.inline, posOf, state.hasDeletedCommand), true);
  const hint = landHintDecoration(line, state, posOf, text);
  assert.ok(hint);
  assert.equal(hint.from, line.lineEnd);
});
