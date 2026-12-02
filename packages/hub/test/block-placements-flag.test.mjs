import assert from "node:assert/strict";
import test from "node:test";
import {
  isBlockPlacementsEnabled,
  mayBlockPlacementsBeEnabled,
} from "../src/block-placements-flag.ts";

test("Phase 4 cross-container placements stay OFF by default and honor allowlist and kill-switch", () => {
  assert.equal(isBlockPlacementsEnabled({}, "space-a"), false);
  assert.equal(mayBlockPlacementsBeEnabled({}), false);

  assert.equal(
    isBlockPlacementsEnabled({ BLOCK_PLACEMENTS_SPACE_IDS: "space-a, space-b" }, "space-a"),
    true,
  );
  assert.equal(
    isBlockPlacementsEnabled({ BLOCK_PLACEMENTS_SPACE_IDS: "space-a, space-b" }, "space-c"),
    false,
  );
  assert.equal(
    mayBlockPlacementsBeEnabled({ BLOCK_PLACEMENTS_SPACE_IDS: "space-a" }),
    true,
  );

  assert.equal(
    isBlockPlacementsEnabled({ BLOCK_PLACEMENTS_ENABLED: "true" }, "any-space"),
    true,
  );
  assert.equal(
    isBlockPlacementsEnabled(
      { BLOCK_PLACEMENTS_ENABLED: "false", BLOCK_PLACEMENTS_SPACE_IDS: "space-a" },
      "space-a",
    ),
    false,
  );
  assert.equal(
    mayBlockPlacementsBeEnabled({
      BLOCK_PLACEMENTS_ENABLED: "false",
      BLOCK_PLACEMENTS_SPACE_IDS: "space-a",
    }),
    false,
  );
});
