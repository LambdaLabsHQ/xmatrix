import assert from "node:assert/strict";
import test from "node:test";
import { parseUnifiedBlockDiffFrame } from "../dist/index.js";

test("parseUnifiedBlockDiffFrame decodes collapsed, placement-changed, and conflict frames", () => {
  const updatedAt = "2026-12-02T08:30:00.000Z";
  const validFrames = [
    {
      type: "block_collapsed",
      containerId: "ch-1",
      containerKind: "channel",
      blockId: "msg-1",
      collapsed: true,
      summary: "Request -> Done · 12s",
      entityVersion: 2,
      updatedAt,
    },
    {
      type: "block_placement_changed",
      containerId: "page-1",
      containerKind: "page",
      blockId: "msg-1",
      action: "moved",
      position: "0000000000000000002.8",
      parentBlockId: "heading-1",
      role: "body",
      localSequence: 7,
      movedChildren: [{ blockId: "msg-2", position: "0000000000000000002.8.1", entityVersion: 3 }],
      updatedAt,
    },
    {
      type: "block_conflict",
      containerId: "page-1",
      containerKind: "page",
      blockId: "blk-9",
      entityVersion: 5,
      baseRevision: 3,
      hasConflict: true,
      conflictCount: 1,
      updatedAt,
    },
  ];
  for (const frame of validFrames) {
    assert.deepEqual(parseUnifiedBlockDiffFrame({ ...frame }), frame);
  }
});

test("parseUnifiedBlockDiffFrame fails closed on unknown or malformed frames", () => {
  const updatedAt = "2026-12-02T08:30:00.000Z";
  for (const invalid of [
    null,
    "block_collapsed",
    { type: "unknown_frame", containerId: "ch-1", containerKind: "channel", blockId: "m1", updatedAt },
    { type: "block_collapsed", containerId: "ch-1", containerKind: "space", blockId: "m1", collapsed: true, updatedAt },
    { type: "block_collapsed", containerId: "ch-1", containerKind: "channel", blockId: "m1", collapsed: "yes", updatedAt },
    { type: "block_placement_changed", containerId: "ch-1", containerKind: "channel", blockId: "m1", action: "copied", updatedAt },
    { type: "block_placement_changed", containerId: "ch-1", containerKind: "channel", blockId: "m1", action: "moved", role: "other", updatedAt },
    { type: "block_placement_changed", containerId: "ch-1", containerKind: "channel", blockId: "m1", action: "moved", movedChildren: [{ blockId: "", position: "1" }], updatedAt },
    { type: "block_conflict", containerId: "p1", containerKind: "page", blockId: "b1", entityVersion: 2, baseRevision: 1, hasConflict: true, conflictCount: 0, updatedAt },
    { type: "block_conflict", containerId: "p1", containerKind: "page", blockId: "b1", entityVersion: 0, baseRevision: 1, hasConflict: false, conflictCount: 0, updatedAt },
    { type: "block_collapsed", containerId: "ch-1", containerKind: "channel", blockId: "m1", collapsed: false, updatedAt: "not-a-date" },
  ]) {
    assert.equal(parseUnifiedBlockDiffFrame(invalid), undefined);
  }
});
