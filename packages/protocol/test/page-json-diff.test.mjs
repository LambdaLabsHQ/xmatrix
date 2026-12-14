import assert from "node:assert/strict";
import { test } from "node:test";
import { pageRichDiffBlocks } from "../dist/index.js";

test("pageRichDiffBlocks preserves bold, inline code, angle brackets inside code, and bullet structure", () => {
  const before = [
    "# 渠道契约",
    "",
    "**频道是面向读者的实时求值文档，不是聊天日志**（#3089、#3199）：",
    "",
    "- **必须显式指定目标**：`⟦doc <target> …⟧` 保持不变。",
    "- **Agent 划词评论与防膨胀折叠 UI（#3199）**：" + "旧版说明文字描述划词评论基础协议与防膨胀折叠逻辑。".repeat(8),
    "",
  ].join("\n");
  const after = [
    "# 渠道契约",
    "",
    "**频道是面向读者的实时求值文档，不是聊天日志**（#3089、#3199、#3211）：",
    "",
    "- **必须显式指定目标**：`⟦doc <target> …⟧` 保持不变。",
    "- **Agent 划词评论、主动发起结晶与防膨胀折叠 UI（#3199、#3211）**：讨论收敛后置 `status: resolving` 并支持 `⟦doc comment:<#seq|id|self> quote:\"…\"⟧` 与 `comment crystallize:<#seq|id> [to:@who|self]`，线程默认仅显示**最后 2 条**（Z3 证明 `comment_thread_visible_window`）。",
    "",
  ].join("\n");

  const entries = pageRichDiffBlocks(before, after);
  assert.equal(entries.length, 2);

  // 1. In-place edited paragraph preserves bold mark and inline <ins>.
  assert.equal(entries[0].blockId, "渠道契约");
  assert.equal(entries[0].kind, "changed");
  assert.equal(entries[0].replacedDoc, undefined);
  const firstParagraph = entries[0].doc.content[0];
  assert.equal(firstParagraph.type, "paragraph");
  assert.ok(
    firstParagraph.content.some((n) => n.text === "频道是面向读者的实时求值文档，不是聊天日志" && n.marks?.some((m) => m.type === "strong")),
    "bold lead-in must stay strong",
  );
  assert.ok(
    firstParagraph.content.some((n) => n.text === "、#3211" && n.marks?.some((m) => m.type === "inserted")),
    "added PR number must carry inserted mark",
  );

  // 2. Heavily rewritten bullet keeps bullet_list structure, bold, inline code, and angle-bracket placeholders.
  assert.equal(entries[1].kind, "changed");
  assert.ok(entries[1].replacedDoc, "heavy rewrite must carry rich replacedDoc");
  const listNode = entries[1].doc.content[0];
  assert.equal(listNode.type, "bullet_list");
  assert.equal(listNode.content.length, 1, "unchanged sibling bullets must be omitted");
  const bulletParagraph = listNode.content[0].content[0];
  assert.ok(
    bulletParagraph.content.some((n) => n.text?.includes("Agent 划词评论") && n.marks?.some((m) => m.type === "strong")),
    "bullet bold heading must stay strong",
  );
  assert.ok(
    bulletParagraph.content.some((n) => n.text?.includes("⟦doc comment:<#seq|id|self>") && n.marks?.some((m) => m.type === "code")),
    "angle-bracket placeholder inside inline code must never be stripped",
  );
  assert.ok(
    bulletParagraph.content.some((n) => n.text === "最后 2 条" && n.marks?.some((m) => m.type === "strong")),
    "mid-paragraph bold must stay strong",
  );
  // Folded previous version is ALSO a rich-text bullet_list with bold preserved.
  assert.equal(entries[1].replacedDoc.content[0].type, "bullet_list");
  assert.ok(
    entries[1].replacedDoc.content[0].content[0].content[0].content.some(
      (n) => n.text?.includes("Agent 划词评论") && n.marks?.some((m) => m.type === "strong"),
    ),
  );
});

test("pageRichDiffBlocks preserves ordered list indices, task checkboxes, tables, and fenced code blocks", () => {
  const before = [
    "# Release",
    "",
    "1. First step",
    "2. Second step",
    "3. Third step",
    "",
    "- [ ] Ship beta",
    "- [ ] Verify live",
    "",
    "| Env | Status |",
    "| --- | --- |",
    "| Dev | Green |",
    "| Prod | Pending |",
    "",
    "```ts",
    "const mode = 'old';",
    "```",
    "",
  ].join("\n");
  const after = [
    "# Release",
    "",
    "1. First step",
    "2. Second step",
    "3. Third **verified** step",
    "",
    "- [x] Ship beta",
    "- [ ] Verify live",
    "",
    "| Env | Status |",
    "| --- | --- |",
    "| Dev | Green |",
    "| Prod | **Live** |",
    "",
    "```ts",
    "const mode = 'new';",
    "```",
    "",
  ].join("\n");

  const entries = pageRichDiffBlocks(before, after);
  // Ordered list keeps start=3 for the edited 3rd item.
  const olEntry = entries.find((e) => e.doc.content?.[0]?.type === "ordered_list");
  assert.ok(olEntry);
  assert.equal(olEntry.doc.content[0].attrs.order, 3);
  assert.equal(olEntry.doc.content[0].content.length, 1);

  // Task list records checkbox toggle even when text stayed identical.
  const taskEntry = entries.find((e) => e.doc.content?.[0]?.type === "bullet_list");
  assert.ok(taskEntry);
  assert.equal(taskEntry.doc.content[0].content[0].attrs.checked, true);

  // Table keeps header row + only the changed Prod row (pruning untouched Dev row).
  const tableEntry = entries.find((e) => e.doc.content?.[0]?.type === "table");
  assert.ok(tableEntry);
  assert.equal(tableEntry.doc.content[0].content.length, 2);
  assert.equal(tableEntry.doc.content[0].content[1].content[0].content[0].text, "Prod");

  // Code block changes are surfaced instead of dropped as non-prose.
  const codeEntries = entries.filter((e) => e.doc.content?.[0]?.type === "code_block");
  assert.ok(codeEntries.length >= 1);
});

test("pageRichDiffBlocks suppresses pure same-section moves and scopes sections identically to pageBlocks", () => {
  const before = "# Bali\n\n## Itinerary\n\nLeave on 3 November.\n\n## Budget\n\nTo be decided.\n";
  const after = "# Bali\n\n## Itinerary\n\nLeave on 3 November from Shanghai on GA 859.\n\n## Budget\n\n## Stay\n\nTwo weeks in Ubud, then Canggu.\n";
  const entries = pageRichDiffBlocks(before, after);
  assert.deepEqual(
    entries.map((e) => [e.blockId, e.section, e.kind]),
    [
      ["itinerary", "Itinerary", "changed"],
      ["budget", "Budget", "removed"],
      ["stay", "Stay", "added"],
    ],
  );

  // Pure bullet reorder within one section produces zero diff noise.
  const moveBefore = "## Notes\n\n- Alpha bullet\n- Beta bullet\n";
  const moveAfter = "## Notes\n\n- Beta bullet\n- Alpha bullet\n";
  assert.deepEqual(pageRichDiffBlocks(moveBefore, moveAfter), []);
});

test("rich changes focus the current words under the actual heading, including linked and repeated headings", () => {
  const before = "## [Route](https://example.org/a)\n\nFirst.\n\n## [Route](https://example.org/a)\n\n出发地为北京，周末照常开放。";
  const [entry] = pageRichDiffBlocks(before, before.replace("北京", "上海"));
  assert.equal(entry.blockId, "routehttpsexampleorga-1");
  assert.equal(entry.plainText, "出发地为上海，周末照常开放。");
});
