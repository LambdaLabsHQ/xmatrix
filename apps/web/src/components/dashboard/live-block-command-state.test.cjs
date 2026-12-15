const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const { editableMarkdownOf, proseMirrorPosOfMarkdownOffset } = require("./live-block-editor-helpers.ts");
const {
  caretLineHoldsEditingCommand,
  commandFenceDecorations,
  liveBlockCommandState,
  pendingCommandActionCopy,
  resolvePendingCommandAction,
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
  assert.deepEqual(
    resolvePendingCommandAction(liveBlockCommandState("intro prose", text)),
    { kind: "inline", shortcutGlyph: "↵" },
  );
  assert.equal(resolvePendingCommandAction(liveBlockCommandState(text, text)), null);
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

  // Pending norn/collaborators fence resolves to the modified Enter shortcut.
  const state = liveBlockCommandState(landed, text);
  assert.deepEqual(resolvePendingCommandAction(state), { kind: "fence", shortcutGlyph: "⌘↵" });
  assert.deepEqual(pendingCommandActionCopy({ kind: "fence", shortcutGlyph: "⌘↵" }, "zh"), {
    desktopHint: "按 Ctrl+Enter 应用",
    touchConfirmLabel: "应用更改",
    cancelLabel: "取消",
    tone: "primary",
  });
});

test("deleting a landed command enters draft deletion state with a destructive removal action", () => {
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
  const action = resolvePendingCommandAction(state);
  assert.deepEqual(action, { kind: "deleted", shortcutGlyph: "↵" });
  assert.deepEqual(pendingCommandActionCopy(action, "zh"), {
    desktopHint: "按 Enter 确认移除",
    touchConfirmLabel: "确认移除",
    cancelLabel: "取消",
    tone: "destructive",
  });
  assert.deepEqual(pendingCommandActionCopy({ kind: "inline", shortcutGlyph: "↵" }, "zh"), {
    desktopHint: "按 Enter 确认",
    touchConfirmLabel: "确认执行",
    cancelLabel: "取消",
    tone: "primary",
  });
  assert.deepEqual(pendingCommandActionCopy({ kind: "inline", shortcutGlyph: "↵" }, "en"), {
    desktopHint: "Press Enter to confirm",
    touchConfirmLabel: "Confirm",
    cancelLabel: "Cancel",
    tone: "primary",
  });
});
