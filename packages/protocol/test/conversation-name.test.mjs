import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import test from "node:test";

import {
  automaticConversationName,
  discussionHead,
  stripMarkdownImages,
  stripSummonMentions,
} from "../dist/index.js";

test("a new conversation is named from the first line of what should happen", () => {
  assert.equal(automaticConversationName("@auto fix the **flaky** login test\nand open a PR"), "fix the flaky login test");
  assert.equal(automaticConversationName("@auto fix the flaky login test\\\nand open a PR"), "fix the flaky login test");
  assert.equal(automaticConversationName("\n\n  # Release 0.16\n"), "Release 0.16");
  assert.equal(automaticConversationName("修复登录测试的偶发失败"), "修复登录测试的偶发失败");
  assert.equal(automaticConversationName("@codex"), "New conversation");
  const long = automaticConversationName(
    "Make the pages editor render tables and headings as a document while keeping markdown underneath");
  assert.ok(long.length <= 61 && long.endsWith("…"), long);
  assert.ok(!long.slice(0, -1).endsWith(" "));
});

test("a discussion is named by what was written, not by the passage it quotes", () => {
  const head = discussionHead("加上任何人提交的页面修订（编辑、建议、评论）", {
    label: "Pages › Revisions", href: "https://xmatrix.sh/app/s/pages?page=p#r" });
  assert.equal(automaticConversationName(`${head}@codex 这条还成立吗？\n细节`), "这条还成立吗？");
  // Nothing written yet: the passage is all there is.
  assert.equal(automaticConversationName(head.trimEnd()), "加上任何人提交的页面修订（编辑、建议、评论）");
});

test("automatic conversation names never split an emoji or keep PostgreSQL-rejected escapes", () => {
  const withBoundaryEmoji = automaticConversationName(`${"a".repeat(59)}🚀tail`);
  assert.equal(withBoundaryEmoji, `${"a".repeat(59)}…`);
  assert.doesNotMatch(JSON.stringify(withBoundaryEmoji), /\\u[dD][89a-fA-F][0-9a-fA-F]{2}|\\u0000/u);
  const cleaned = automaticConversationName("hello\u0000\ud83dworld 🚀");
  assert.equal(cleaned, "hello\uFFFDworld 🚀");
});

test("automatic conversation names strip summon launch conditions and markdown image embeds", () => {
  assert.equal(
    automaticConversationName(
      "@antigravity machine:build01 model:gemini-4-neon\n![image.png](attachment:1)\n\n这个草稿我还是觉得奇怪，还是在默认往下追加。",
    ),
    "这个草稿我还是觉得奇怪，还是在默认往下追加。",
  );
  assert.equal(
    automaticConversationName('@auto repo:LambdaLabsHQ/xmatrix machine:"My Mac"\nFix login'),
    "Fix login",
  );
  assert.equal(automaticConversationName("![image.png](attachment:1)"), "New conversation");
  assert.equal(
    stripSummonMentions("![image.png](attachment:1)\n\n@antigravity:1 machine:srv2018194 model:gemini-4-neon-high").trim(),
    "![image.png](attachment:1)",
  );
  assert.equal(
    stripSummonMentions("@Danniel_hu X 运营 @antigravity:1 machine:srv2018194").trim(),
    "@Danniel_hu X 运营",
  );
});

test("markdown image stripping stays linear-time on adversarial unclosed inputs", () => {
  assert.equal(stripMarkdownImages("before ![a](1) and ![](2) after"), "before   and   after");
  assert.equal(stripMarkdownImages("keep ![]() empty target"), "keep ![]() empty target");

  const adversarial = [
    "![".repeat(25_000),
    "![](".repeat(25_000),
    `${"![".repeat(25_000)}]`,
  ];
  const startedAt = performance.now();
  for (const input of adversarial) {
    assert.ok(automaticConversationName(input).length > 0);
    assert.equal(stripMarkdownImages(input), input);
  }
  const elapsedMs = performance.now() - startedAt;
  assert.ok(elapsedMs < 250, `expected linear-time stripping, took ${elapsedMs.toFixed(1)}ms`);
});
