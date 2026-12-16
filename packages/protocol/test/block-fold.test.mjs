import assert from "node:assert/strict";
import test from "node:test";

import {
  activityMessageKind,
  BLOCK_FOLD_METADATA_KEY,
  BLOCK_QUIET_METADATA_KEY,
  blockFoldOf,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_ACTIVITY_PROVENANCE,
  CHANNEL_QUIET_MESSAGE_KIND,
  deriveDefaultBlockFoldSummary,
  hasValidAppMessagePresentation,
  isAgentContextMessage,
  isQuietMessage,
  normalizeBlockFold,
  resolveBlockFold,
} from "../dist/index.js";

test("normalizeBlockFold validates, bounds summary, and falls back to derived prose summary", () => {
  assert.equal(normalizeBlockFold(null), undefined);
  assert.equal(normalizeBlockFold({ defaultCollapsed: false, summary: "Hidden" }), undefined);
  assert.equal(normalizeBlockFold({ defaultCollapsed: true, summary: "   " }), undefined);

  const normalized = normalizeBlockFold({
    defaultCollapsed: true,
    summary: "  Live\n\tSpace Flows   source  ",
    kind: "source",
    by: "xMatrix",
    updatedAt: "2026-12-16T08:00:00.000Z",
  });
  assert.deepEqual(normalized, {
    defaultCollapsed: true,
    summary: "Live Space Flows source",
    kind: "source",
    by: "xMatrix",
    updatedAt: "2026-12-16T08:00:00.000Z",
  });

  const derived = normalizeBlockFold(
    { defaultCollapsed: true, kind: "appendix" },
    "## Appendix: API Contract\n\nDetails follow.",
  );
  assert.deepEqual(derived, {
    defaultCollapsed: true,
    summary: "Appendix: API Contract",
    kind: "appendix",
  });

  assert.equal(deriveDefaultBlockFoldSummary("- [x] Shipped [PR #1](https://example.com)"), "Shipped PR #1");
  assert.equal(deriveDefaultBlockFoldSummary("   \n\n  "), "Collapsed block");
});

test("resolveBlockFold unifies structured xmatrixFold metadata and legacy superseded fences", () => {
  const fromMeta = resolveBlockFold({
    body: "Detailed appendix content",
    metadata: {
      [BLOCK_FOLD_METADATA_KEY]: {
        defaultCollapsed: true,
        summary: "Reference appendix",
        kind: "appendix",
      },
    },
  });
  assert.deepEqual(fromMeta, {
    defaultCollapsed: true,
    summary: "Reference appendix",
    kind: "appendix",
    source: "metadata",
    displayBody: "Detailed appendix content",
  });

  const fromLegacy = resolveBlockFold({
    body: "```superseded\nby: #12\nreason: Replaced by unified wake\n```\nOld conclusion text",
  });
  assert.deepEqual(fromLegacy, {
    defaultCollapsed: true,
    summary: "已随 #12 变更过时：Replaced by unified wake",
    kind: "superseded",
    by: "#12",
    source: "legacy_superseded_fence",
    displayBody: "Old conclusion text",
  });

  assert.equal(resolveBlockFold({ body: "Regular prose block" }), null);
});

test("quiet message kind stays out of human unread/preview while remaining eligible for Agent evaluation", () => {
  const quietMeta = {
    [BLOCK_QUIET_METADATA_KEY]: true,
    [BLOCK_FOLD_METADATA_KEY]: {
      defaultCollapsed: true,
      summary: "Space Flows · 3 条动态",
      kind: "source",
    },
  };
  assert.equal(isQuietMessage(quietMeta), true);
  assert.equal(activityMessageKind("xmatrix.message.text", quietMeta), CHANNEL_QUIET_MESSAGE_KIND);
  assert.equal(isAgentContextMessage(quietMeta), false, "quiet live source blocks must NOT be suppressed as context-only for Agents");
  assert.equal(hasValidAppMessagePresentation(quietMeta), true);
  assert.deepEqual(blockFoldOf(quietMeta), quietMeta[BLOCK_FOLD_METADATA_KEY]);

  // Activity provenance still takes precedence when both appear.
  assert.equal(
    activityMessageKind("xmatrix.message.text", {
      xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE,
      [BLOCK_QUIET_METADATA_KEY]: true,
    }),
    CHANNEL_ACTIVITY_MESSAGE_KIND,
  );
});
