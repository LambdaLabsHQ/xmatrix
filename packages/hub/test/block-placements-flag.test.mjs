import assert from "node:assert/strict";
import test from "node:test";
import {
  isBlockPlacementsEnabled,
  mayBlockPlacementsBeEnabled,
} from "../src/block-placements-flag.ts";
import { agentRunAllowed } from "./support/agent-run-routes.mjs";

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

test("Agent Run HTTP route gate admits Phase 4 block placement routes and keeps human-only reader route closed", () => {
  const allowedCases = [
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks"],
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks/search"],
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["GET", "/api/spaces/sp-1/containers/c-1/block-events"],
    ["POST", "/api/spaces/sp-1/containers/c-1/blocks/place"],
    ["POST", "/api/spaces/sp-1/containers/c-1/blocks/blk-1/move"],
    ["PATCH", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["DELETE", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["POST", "/api/spaces/sp-1/blocks/blk-1/transfer-home"],
  ];
  for (const [method, path] of allowedCases) {
    assert.equal(agentRunAllowed(method, path), true, `expected ${method} ${path} allowed`);
  }

  const deniedCases = [
    ["GET", "/api/spaces/sp-1/pages/p-1/reader/blocks"],
    ["POST", "/api/spaces/sp-1/containers/c-1/blocks"],
    ["DELETE", "/api/spaces/sp-1/containers/c-1/blocks"],
    ["PUT", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["GET", "/api/spaces/sp-1/blocks/blk-1/transfer-home"],
    ["DELETE", "/api/spaces/sp-1/blocks/blk-1/transfer-home"],
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks/blk-1/extra"],
    ["POST", "/api/spaces/sp-1/containers/c-1/block-events"],
  ];
  for (const [method, path] of deniedCases) {
    assert.equal(agentRunAllowed(method, path), false, `expected ${method} ${path} denied`);
  }
});
