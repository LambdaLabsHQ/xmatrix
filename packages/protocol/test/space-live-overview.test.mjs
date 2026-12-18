import assert from "node:assert/strict";
import test from "node:test";

import {
  BLOCK_QUIET_METADATA_KEY,
  extractLiveOverviewDigest,
  LIVE_OVERVIEW_CHANNEL_CREATED_BY,
} from "../dist/index.js";

test("extractLiveOverviewDigest extracts decisions, weighted highlights, figures, and ignores quiet/comment/system blocks", () => {
  assert.equal(LIVE_OVERVIEW_CHANNEL_CREATED_BY, "xmatrix-live-overview");

  const digest = extractLiveOverviewDigest([
    {
      body: [
        "# 全局工作现状 · 待拍板",
        "- **X 金标续费（12-21 扣款）**：两条广告共耗 $46.73，赠金余 $153.18 待拍板（channel:5c0d90bc-a2bc-315b-f58c-e43540d56d49）",
        "- **跨洋加载 <100ms 架构选型**：待定本地先渲染还是多区读副本（channel:961d0afe-14f0-0e46-50b4-1ef5e547a342）",
      ].join("\n"),
      editedAt: "2026-12-18T07:41:59.000Z",
      senderKind: "agent",
    },
    {
      body: [
        "## 推进中 · xMatrix 核心",
        "- **5.1.27 正式版已上线**：双波验证 12/12 通过（page:418afb46-ddd7-4f12-ab96-16e92023f51f#发布）",
      ].join("\n"),
      editedAt: "2026-12-18T07:42:03.000Z",
      senderKind: "agent",
    },
    {
      body: "Space Flows 实时推送 · 最新：channel:abc — should be ignored",
      metadata: { [BLOCK_QUIET_METADATA_KEY]: true },
      editedAt: "2026-12-18T07:44:00.000Z",
      senderKind: "system",
    },
    {
      body: "```comment\ntarget: x\n```\nShould be ignored",
      parentMessageId: "parent-1",
      sentAt: "2026-12-18T07:45:00.000Z",
      senderKind: "user",
    },
  ]);

  assert.ok(digest);
  assert.equal(digest.updatedAt, "2026-12-18T07:42:03.000Z");
  assert.ok(digest.lead?.includes("X 金标续费"));
  assert.equal(digest.topCall?.title, "X 金标续费（12-21 扣款）");
  assert.equal(digest.topCall?.channelId, "5c0d90bc-a2bc-315b-f58c-e43540d56d49");
  assert.equal(digest.items.length, 3);
  assert.equal(digest.items[0].tone, "risk");
  assert.deepEqual(digest.items[0].figures, ["12-21", "$46.73"]);
  assert.equal(digest.items[2].tone, "win");
  assert.deepEqual(digest.items[2].figures, ["5.1.27", "12/12"]);
  assert.deepEqual(digest.items[2].pageIds, ["418afb46-ddd7-4f12-ab96-16e92023f51f"]);
});

test("extractLiveOverviewDigest returns null when only quiet or recalled blocks exist", () => {
  const empty = extractLiveOverviewDigest([
    { body: "recalled", recalledAt: "2026-12-18T07:00:00.000Z", senderKind: "agent" },
    { body: "quiet", metadata: { [BLOCK_QUIET_METADATA_KEY]: true }, senderKind: "system" },
  ]);
  assert.equal(empty, null);
});

test("extractLiveOverviewDigest parses markdown links, separators, and stays linear on 25k adversarial inputs", () => {
  const digest = extractLiveOverviewDigest([
    {
      body: [
        "#### Ignored H4",
        "### [Status](https://example.com/status) · Decisions",
        "* **Alpha** — shipped [PR #1](https://example.com/1)",
        "- **Beta**   follow up",
        "- Gamma: plain colon detail",
        "- **a*b**: ignored star-in-bold",
        "- **NoSep**attached",
      ].join("\n"),
      sentAt: "2026-12-18T08:00:00.000Z",
      senderKind: "agent",
    },
  ]);
  assert.ok(digest);
  assert.equal(digest.topCall?.title, "Alpha");
  assert.equal(digest.topCall?.text, "shipped PR #1");
  assert.equal(digest.items[1]?.topic, "Beta");
  assert.equal(digest.items[1]?.body, "follow up");
  assert.equal(digest.items[2]?.topic, "Gamma");
  assert.equal(digest.items[2]?.body, "plain colon detail");

  const tabs = "\t".repeat(25_000);
  const start = performance.now();
  const adversarial = extractLiveOverviewDigest([
    {
      body: [
        `#${tabs}`,
        `*${tabs}x`,
        `- **)**${tabs}x`,
        `- [${"[\\".repeat(5_000)} ${"[\\]("}${"[(](".repeat(5_000)}`,
      ].join("\n"),
      sentAt: "2026-12-18T08:01:00.000Z",
      senderKind: "agent",
    },
  ]);
  const elapsedMs = performance.now() - start;
  assert.ok(adversarial);
  assert.ok(elapsedMs < 300, `expected linear-time digest extraction, took ${elapsedMs.toFixed(1)}ms`);
});
