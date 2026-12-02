import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LIVE_BLOCK_DRAFT_MAX_BODY_BYTES,
  LIVE_BLOCK_DRAFT_TTL_MS,
  liveBlockDraftKey,
  parseLiveBlockDraftInput,
  parseLiveBlockDraftRecord,
} from "../dist/index.js";
import { HUMAN_CLIENT_LIVE_BLOCK_DRAFT } from "../dist/connections/human.js";

test("parseLiveBlockDraftInput validates edit and insert modes, caret bounds, and optional selection ranges", () => {
  assert.equal(HUMAN_CLIENT_LIVE_BLOCK_DRAFT, "live_block_draft_v1");
  assert.equal(LIVE_BLOCK_DRAFT_TTL_MS, 15_000);
  assert.equal(LIVE_BLOCK_DRAFT_MAX_BODY_BYTES, 64 * 1024);

  const editDraft = {
    draftId: "draft-1",
    mode: "edit",
    blockId: "msg-42",
    body: "Hello collaborative world",
    caretOffset: 5,
    selectionStart: 6,
    selectionEnd: 19,
    active: true,
  };
  assert.deepEqual(parseLiveBlockDraftInput(editDraft), editDraft);

  const insertAfter = {
    draftId: "draft-2",
    mode: "insert",
    afterBlockId: "msg-42",
    body: "New inline paragraph",
    caretOffset: 20,
    active: true,
  };
  assert.deepEqual(parseLiveBlockDraftInput(insertAfter), insertAfter);

  const insertUnderCleared = {
    draftId: "draft-3",
    mode: "insert",
    underBlockId: "msg-42",
    body: "",
    caretOffset: 0,
    active: false,
  };
  assert.deepEqual(parseLiveBlockDraftInput(insertUnderCleared), insertUnderCleared);

  // Reject missing/invalid anchors, mixed anchors, out-of-bounds caret/selection, half selection, oversize body.
  const invalidCases = [
    { draftId: "d", mode: "edit", body: "hi", caretOffset: 0, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", afterBlockId: "m0", body: "hi", caretOffset: 0, active: true },
    { draftId: "d", mode: "insert", blockId: "m1", body: "hi", caretOffset: 0, active: true },
    { draftId: "d", mode: "insert", afterBlockId: "m1", underBlockId: "m2", body: "hi", caretOffset: 0, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", body: "hi", caretOffset: 3, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", body: "hi", caretOffset: -1, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", body: "hello", caretOffset: 0, selectionStart: 2, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", body: "hello", caretOffset: 0, selectionStart: 4, selectionEnd: 2, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", body: "hello", caretOffset: 0, selectionStart: 0, selectionEnd: 6, active: true },
    { draftId: "d\n1", mode: "edit", blockId: "m1", body: "hi", caretOffset: 0, active: true },
    { draftId: "d", mode: "edit", blockId: "m1", body: "a".repeat(LIVE_BLOCK_DRAFT_MAX_BODY_BYTES + 1), caretOffset: 0, active: true },
  ];
  for (const invalid of invalidCases) {
    assert.equal(parseLiveBlockDraftInput(invalid), undefined);
  }
});

test("parseLiveBlockDraftRecord validates Hub-stamped actor, timestamps, and expiry invariants", () => {
  const validRecord = {
    draftId: "draft-1",
    mode: "edit",
    blockId: "msg-7",
    body: "Live prose",
    caretOffset: 10,
    selectionStart: 0,
    selectionEnd: 4,
    active: true,
    actor: { kind: "user", id: "user-daniel", name: "Daniel" },
    updatedAt: 1_700_000_000_000,
    expiresAt: 1_700_000_015_000,
  };
  assert.deepEqual(parseLiveBlockDraftRecord(validRecord), validRecord);
  assert.equal(liveBlockDraftKey("user-daniel", "draft-1"), "user:user-daniel:draft-1");

  // Inactive draft must omit expiresAt; non-user actors and reversed timestamps are rejected.
  const invalidRecords = [
    { ...validRecord, active: false, body: "", caretOffset: 0, selectionStart: undefined, selectionEnd: undefined },
    { ...validRecord, actor: { kind: "agent", id: "inst-1" } },
    { ...validRecord, updatedAt: 2_000, expiresAt: 1_000 },
  ];
  for (const bad of invalidRecords) {
    assert.equal(parseLiveBlockDraftRecord(bad), undefined);
  }
});
