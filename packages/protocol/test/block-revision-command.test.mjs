import assert from "node:assert/strict";
import test from "node:test";
import { parseBlockRevisionCommand, parseMessageInteraction } from "../dist/index.js";

test("parseBlockRevisionCommand parses @x, @xmatrix, and slash forms for history and undo", () => {
  assert.deepEqual(parseBlockRevisionCommand("@x:history msg-123"), {
    kind: "history",
    blockId: "msg-123",
  });
  assert.deepEqual(parseBlockRevisionCommand("  @xmatrix:history msg-123 limit:15  "), {
    kind: "history",
    blockId: "msg-123",
    limit: 15,
  });
  assert.deepEqual(parseBlockRevisionCommand("/history msg-123 999"), {
    kind: "history",
    blockId: "msg-123",
    limit: 50,
  });
  assert.deepEqual(parseBlockRevisionCommand("＠x:undo msg-123"), {
    kind: "undo",
    blockId: "msg-123",
  });
  assert.deepEqual(parseBlockRevisionCommand("@x:undo msg-123 v4"), {
    kind: "undo",
    blockId: "msg-123",
    expectedVersion: 4,
  });
  assert.deepEqual(parseBlockRevisionCommand("@xmatrix:undo msg-123 version:12"), {
    kind: "undo",
    blockId: "msg-123",
    expectedVersion: 12,
  });
  assert.deepEqual(parseBlockRevisionCommand("/undo msg-123 v2"), {
    kind: "undo",
    blockId: "msg-123",
    expectedVersion: 2,
  });
});

test("parseBlockRevisionCommand ignores prose, code blocks, quotes, and invalid bounds", () => {
  assert.equal(parseBlockRevisionCommand("please run @x:history msg-123"), undefined);
  assert.equal(parseBlockRevisionCommand("`@x:history msg-123`"), undefined);
  assert.equal(parseBlockRevisionCommand("```\n@x:undo msg-123\n```"), undefined);
  assert.equal(parseBlockRevisionCommand("> @x:undo msg-123"), undefined);
  assert.equal(parseBlockRevisionCommand("@x:history msg-123 limit:0"), undefined);
  assert.equal(parseBlockRevisionCommand("@x:undo msg-123 v0"), undefined);
  assert.equal(parseBlockRevisionCommand("@x:history"), undefined);
});

test("parseMessageInteraction surfaces blockRevision without waking launches or controls", () => {
  const plan = parseMessageInteraction("@x:undo block-9 v3");
  assert.deepEqual(plan.blockRevision, {
    kind: "undo",
    blockId: "block-9",
    expectedVersion: 3,
  });
  assert.equal(plan.launches.length, 0);
  assert.equal(plan.controls.length, 0);
});
