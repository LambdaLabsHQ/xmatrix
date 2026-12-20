const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

describe("unified collapsible block fold", () => {
  const loadSource = (file) => readFileSync(join(__dirname, file), "utf8");

  it("renders chromeless left-rule disclosure and keeps expanded body interactive", () => {
    const foldSrc = loadSource("./collapsible-block-fold.tsx");
    assert.match(foldSrc, /data-testid=\{testId\}/u);
    assert.match(foldSrc, /before:w-\[2px\]/u);
    assert.doesNotMatch(foldSrc, /\bbackdrop-blur\b|\bshadow-\b/u);
    assert.equal((foldSrc.match(/stopPropagation/gu) ?? []).length, 1);
  });

  it("delegates SupersededBlockFold to CollapsibleBlockFold with legacy test selectors", () => {
    const supersededSrc = loadSource("./superseded-block-fold.tsx");
    assert.match(supersededSrc, /CollapsibleBlockFold/u);
    assert.match(supersededSrc, /testId="superseded-block-fold"/u);
    assert.match(supersededSrc, /toggleTestId="superseded-block-toggle"/u);
    assert.match(supersededSrc, /bodyTestId="superseded-block-original"/u);
  });

  it("wires resolveBlockFold, jump expansion, and context menu fold toggle across row and timeline", () => {
    const rowSrc = loadSource("./workspace-message-row.tsx");
    const timelineSrc = loadSource("./use-document-viewport.tsx") + "\n" + loadSource("./use-document-rows.tsx");
    const menuSrc = loadSource("./block-context-menu.tsx");

    assert.match(rowSrc, /resolveBlockFold\(\{ body: displayBody, metadata: message\.metadata \}\)/u);
    assert.match(rowSrc, /<CollapsibleBlockFold/u);
    assert.match(rowSrc, /\(!resolvedBlockFold \|\| isBlockFoldOpen\)/u);
    assert.match(rowSrc, /onToggleFold=\{canToggleDefaultBlockFold \? handleToggleDefaultBlockFold : undefined\}/u);
    assert.match(menuSrc, /data-action="toggle-block-fold"/u);
    assert.match(timelineSrc, /blockFoldGroupId\(matchedRow\.messageId\)/u);
    assert.match(timelineSrc, /blockFoldExpanded=\{blockFoldExpanded\}/u);
  });
});
