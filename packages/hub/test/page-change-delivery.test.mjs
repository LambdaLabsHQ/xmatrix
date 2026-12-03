import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzePageEditForDelivery, formatPageEditUpdateBody } from "../src/page-change-delivery.ts";

test("analyzePageEditForDelivery detects changed sections, added lines, exact mentions, and new-instance summons", () => {
  const previous = [
    "# Architecture",
    "",
    "## Summary",
    "Initial overview.",
    "",
    "## Tasks",
    "- Already asked @codex earlier",
  ].join("\n");

  const next = [
    "# Architecture",
    "",
    "## Summary",
    "Initial overview.",
    "",
    "## Tasks",
    "- Already asked @codex earlier",
    "- @antigravity:2 please check the diff",
    "- @claude machine:srv2006562 model:sonnet review security",
    "- Ignore `@gemini` in inline code",
  ].join("\n");

  const analysis = analyzePageEditForDelivery(previous, next);
  assert.deepEqual(analysis.changedBlockIds, ["tasks"]);
  assert.equal(analysis.addedBroadcastMention, false);
  assert.deepEqual(analysis.addedExactMentions, ["@antigravity:2"]);
  assert.deepEqual(analysis.addedSummons, ["@claude machine:srv2006562 model:sonnet"]);
  assert.ok(analysis.addedLines.some((line) => line.includes("@antigravity:2")));
  assert.ok(analysis.addedLines.some((line) => line.includes("@claude machine:srv2006562")));

  const formatted = formatPageEditUpdateBody({
    pageId: "page-arch",
    pageTitle: "Architecture",
    revision: 7,
    editorLabel: "Daniel",
    analysis,
  });
  assert.match(formatted, /Page "Architecture" \(page:page-arch#tasks\) updated to r7 by Daniel/u);
  assert.match(formatted, /> - @antigravity:2 please check the diff/u);
});

test("analyzePageEditForDelivery returns empty analysis on unchanged markdown and detects newly added @all", () => {
  const unchanged = analyzePageEditForDelivery("# Doc\n\nSame text", "# Doc\n\nSame text");
  assert.deepEqual(unchanged, {
    changedBlockIds: [],
    addedLines: [],
    addedExactMentions: [],
    addedBroadcastMention: false,
    addedSummons: [],
  });

  const broadcast = analyzePageEditForDelivery("# Doc\n\nDraft", "# Doc\n\nDraft\n\n@all please align");
  assert.equal(broadcast.addedBroadcastMention, true);
  assert.deepEqual(broadcast.addedExactMentions, []);
});
