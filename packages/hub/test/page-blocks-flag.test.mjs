import assert from "node:assert/strict";
import test from "node:test";
import { isPageBlocksEnabled, shouldMirrorPageRevisions } from "../src/page-blocks-flag.ts";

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
