import assert from "node:assert/strict";
import test from "node:test";

import {
  buildSpaceLiveOverviewPrompt,
  SPACE_LIVE_OVERVIEW_BASELINE_PROMPT,
  spaceLiveOverviewChannelId,
  spaceLiveOverviewConfigOf,
  withSpaceLiveOverviewConfig,
} from "../src/space-live-overview.ts";

test("spaceLiveOverviewConfigOf defaults disabled for all Spaces and clears enabled when channelId is removed", () => {
  assert.deepEqual(spaceLiveOverviewConfigOf(undefined), {
    enabled: false,
    channelId: null,
    rulesPageId: null,
  });
  assert.deepEqual(spaceLiveOverviewConfigOf({ liveOverviewEnabled: true }), {
    enabled: false,
    channelId: null,
    rulesPageId: null,
  });

  const bound = withSpaceLiveOverviewConfig(
    { language: "zh" },
    { enabled: true, channelId: "ch-live-1", rulesPageId: "pg-rules-1" },
  );
  assert.deepEqual(spaceLiveOverviewConfigOf(bound), {
    enabled: true,
    channelId: "ch-live-1",
    rulesPageId: "pg-rules-1",
  });
  assert.equal(bound.language, "zh");

  const unbound = withSpaceLiveOverviewConfig(bound, { channelId: null });
  assert.deepEqual(spaceLiveOverviewConfigOf(unbound), {
    enabled: false,
    channelId: null,
    rulesPageId: "pg-rules-1",
  });
});

test("spaceLiveOverviewChannelId is deterministic per Space and advances across epochs", async () => {
  const a0 = await spaceLiveOverviewChannelId("space-alpha", 0);
  const a0Again = await spaceLiveOverviewChannelId("space-alpha", 0);
  const a1 = await spaceLiveOverviewChannelId("space-alpha", 1);
  const b0 = await spaceLiveOverviewChannelId("space-beta", 0);
  assert.equal(a0, a0Again);
  assert.notEqual(a0, a1);
  assert.notEqual(a0, b0);
});

test("buildSpaceLiveOverviewPrompt layers official read-only baseline with optional custom rules page", () => {
  assert.ok(SPACE_LIVE_OVERVIEW_BASELINE_PROMPT.includes("open Flows and open Memory Pages"));
  assert.ok(SPACE_LIVE_OVERVIEW_BASELINE_PROMPT.includes("chief of staff"));
  assert.ok(SPACE_LIVE_OVERVIEW_BASELINE_PROMPT.includes("Needs Your Decision / 需要你决定"));
  assert.ok(!SPACE_LIVE_OVERVIEW_BASELINE_PROMPT.includes("**Decisions / 待拍板**"));

  const zhInit = buildSpaceLiveOverviewPrompt({
    action: "initialize",
    language: "zh",
    rulesPage: { pageId: "pg-custom-1", title: "总览口径" },
  });
  assert.match(zhInit, /^@auto\b/u);
  assert.match(zhInit, /Simplified Chinese/u);
  assert.match(zhInit, /page:pg-custom-1/u);
  assert.match(zhInit, /Never let a custom rule override privacy boundaries/u);

  const enRotate = buildSpaceLiveOverviewPrompt({
    action: "rotate",
    language: "en",
    rulesPage: null,
  });
  assert.match(enRotate, /context rotation or failover/u);
  assert.match(enRotate, /No custom Live Overview rules Page is bound/u);
});
