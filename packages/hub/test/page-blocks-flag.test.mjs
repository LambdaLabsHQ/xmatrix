import assert from "node:assert/strict";
import test from "node:test";
import {
  isPageBlocksEnabled,
  isPageSessionBlockShardsEnabled,
  shouldMirrorPageRevisions,
} from "../src/page-blocks-flag.ts";

test("isPageBlocksEnabled defaults OFF everywhere unless Space is allowlisted or globally enabled", () => {
  assert.equal(isPageBlocksEnabled({}, "space-1"), false);
  assert.equal(
    isPageBlocksEnabled({ PAGE_BLOCKS_SPACE_IDS: "space-a, space-b" }, "space-a"),
    true,
  );
  assert.equal(
    isPageBlocksEnabled({ PAGE_BLOCKS_SPACE_IDS: "space-a, space-b" }, "space-c"),
    false,
  );
  assert.equal(
    isPageBlocksEnabled({ PAGE_BLOCKS_ENABLED: "true" }, "any-space"),
    true,
  );
  // Explicit kill-switch "false" overrides allowlist.
  assert.equal(
    isPageBlocksEnabled({ PAGE_BLOCKS_ENABLED: "false", PAGE_BLOCKS_SPACE_IDS: "space-a" }, "space-a"),
    false,
  );
});

test("shouldMirrorPageRevisions defaults ON and turns OFF only on explicit false", () => {
  assert.equal(shouldMirrorPageRevisions({}), true);
  assert.equal(shouldMirrorPageRevisions({ PAGE_BLOCKS_MIRROR_REVISIONS: "true" }), true);
  assert.equal(shouldMirrorPageRevisions({ PAGE_BLOCKS_MIRROR_REVISIONS: "false" }), false);
  assert.equal(shouldMirrorPageRevisions({ PAGE_BLOCKS_MIRROR_REVISIONS: " FALSE " }), false);
});

test("isPageSessionBlockShardsEnabled stays OFF by default, requires PAGE_BLOCKS, and honors allowlist and kill-switches", () => {
  assert.equal(isPageSessionBlockShardsEnabled({}, "space-a"), false);
  // Shards alone without PAGE_BLOCKS active for the Space stays OFF.
  assert.equal(
    isPageSessionBlockShardsEnabled(
      { PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a" },
      "space-a",
    ),
    false,
  );
  // Both allowlisted -> ON for space-a only.
  assert.equal(
    isPageSessionBlockShardsEnabled(
      {
        PAGE_BLOCKS_SPACE_IDS: "space-a, space-b",
        PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a",
      },
      "space-a",
    ),
    true,
  );
  assert.equal(
    isPageSessionBlockShardsEnabled(
      {
        PAGE_BLOCKS_SPACE_IDS: "space-a, space-b",
        PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a",
      },
      "space-b",
    ),
    false,
  );
  // Either kill-switch forces OFF.
  assert.equal(
    isPageSessionBlockShardsEnabled(
      {
        PAGE_BLOCKS_ENABLED: "false",
        PAGE_BLOCKS_SPACE_IDS: "space-a",
        PAGE_SESSION_BLOCK_SHARDS_ENABLED: "true",
      },
      "space-a",
    ),
    false,
  );
  assert.equal(
    isPageSessionBlockShardsEnabled(
      {
        PAGE_BLOCKS_ENABLED: "true",
        PAGE_SESSION_BLOCK_SHARDS_ENABLED: "false",
        PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: "space-a",
      },
      "space-a",
    ),
    false,
  );
});
