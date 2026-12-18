import assert from "node:assert/strict";
import test from "node:test";

import {
  BLOCK_QUIET_METADATA_KEY,
  extractLiveOverviewDigest,
  isLiveOverviewChannel,
  isLiveOverviewTimeline,
  LIVE_OVERVIEW_CHANNEL_CREATED_BY,
  LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY,
  SPACE_FLOW_FEED_METADATA_KEY,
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

test("extractLiveOverviewDigest prefers an explicit opening lead and recognizes plain decision headings", () => {
  const digest = extractLiveOverviewDigest([
    {
      body: [
        "> xMatrix 5.1.29 已就绪，等 Chrome 商店审核通过并换新图后再推正式版。当前有 1 条安全告警需先确认。",
        "",
        "**需要你决定**",
        "- **安全核实（尽快）**：昨天 18:57 UTC 同一个美国 IP 触发了 DMIT 设密和 Grok 登录（channel:f3feeab5-b658-469f-9536-d8bdd025660b）",
        "",
        "**近期进展**",
        "- **发版**：5.1.29 Beta 已验过，等 Chrome 审结换图后转正（channel:5d5042b6-bc7e-7b93-cd76-7e2769e982c1）",
      ].join("\n"),
      editedAt: "2026-12-18T15:30:00.000Z",
      senderKind: "agent",
    },
  ]);

  assert.ok(digest);
  assert.equal(
    digest.lead,
    "xMatrix 5.1.29 已就绪，等 Chrome 商店审核通过并换新图后再推正式版。当前有 1 条安全告警需先确认。",
  );
  assert.equal(digest.topCall?.title, "安全核实（尽快）");
  assert.equal(digest.topCall?.channelId, "f3feeab5-b658-469f-9536-d8bdd025660b");
  assert.equal(digest.items[0]?.tone, "risk");
  assert.equal(digest.items[1]?.tone, "win");
});

test("isLiveOverviewChannel and isLiveOverviewTimeline identify managed, bound, and live-source overview flows", () => {
  assert.equal(
    isLiveOverviewChannel({ id: "ch-managed", metadata: { createdBy: LIVE_OVERVIEW_CHANNEL_CREATED_BY } }, undefined),
    true,
  );
  assert.equal(
    isLiveOverviewChannel({ id: "ch-bound", metadata: {} }, { [LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY]: "ch-bound" }),
    true,
  );
  assert.equal(
    isLiveOverviewChannel({ id: "ch-regular", metadata: {} }, { [LIVE_OVERVIEW_CHANNEL_ID_METADATA_KEY]: "ch-bound" }),
    false,
  );
  assert.equal(
    isLiveOverviewTimeline(
      { id: "ch-exp", metadata: {} },
      undefined,
      [{
        metadata: {
          [SPACE_FLOW_FEED_METADATA_KEY]: {
            version: 1,
            spaceId: "sp-1",
            scope: "open",
            updatedAt: "2026-12-18T15:00:00.000Z",
            items: [],
          },
        },
      }],
    ),
    true,
  );
  assert.equal(
    isLiveOverviewTimeline({ id: "ch-regular", metadata: {} }, undefined, [{ metadata: {} }]),
    false,
  );
});
