import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANNEL_CONTROL_CONTRACT,
  WORKSPACE_RESOURCE_KINDS,
  formatInlineCommentBlock,
  parseChannelInlineCommentCreateRequest,
  parseChannelInlineCommentReplyRequest,
  parseChannelInlineCommentUpdateRequest,
  parseInlineCommentBlock,
  withInlineCommentStatus,
} from "../dist/index.js";

test("parseInlineCommentBlock / formatInlineCommentBlock / withInlineCommentStatus round-trip cleanly", () => {
  const formatted = formatInlineCommentBlock({
    targetMessageId: "msg-1",
    quote: "live document\nwith   spaces",
    range: { start: 12, end: 36 },
    content: "Tighten this wording.",
  });
  const parsed = parseInlineCommentBlock(formatted);
  assert.deepEqual(parsed, {
    targetMessageId: "msg-1",
    quote: "live document with spaces",
    range: { start: 12, end: 36 },
    status: "open",
    content: "Tighten this wording.",
  });

  const resolved = withInlineCommentStatus(formatted, "resolved");
  const parsedResolved = parseInlineCommentBlock(resolved);
  assert.equal(parsedResolved?.status, "resolved");
  assert.equal(parsedResolved?.targetMessageId, "msg-1");
  assert.equal(parsedResolved?.quote, "live document with spaces");
  assert.deepEqual(parsedResolved?.range, { start: 12, end: 36 });
  assert.equal(parsedResolved?.content, "Tighten this wording.");

  const reopened = withInlineCommentStatus(resolved, "open");
  assert.equal(parseInlineCommentBlock(reopened)?.status, "open");
  assert.ok(!reopened.includes("status: open"));
});

test("inline comment request parsers accept valid payloads and fail closed on invalid inputs", () => {
  const validCreate = {
    targetMessageId: "m-1",
    quote: "exact text",
    contextBefore: "pre ",
    contextAfter: " post",
    body: "Review note",
    launch: true,
    wait: false,
    finalForExecutionId: "exec-1",
  };
  assert.deepEqual(parseChannelInlineCommentCreateRequest(validCreate), validCreate);
  assert.equal(parseChannelInlineCommentCreateRequest({ quote: "   ", body: "x" }), undefined);
  assert.equal(parseChannelInlineCommentCreateRequest({ quote: "x", body: "  " }), undefined);

  assert.deepEqual(
    parseChannelInlineCommentReplyRequest({ body: "Fixed", finalForExecutionId: "exec-2" }),
    { body: "Fixed", finalForExecutionId: "exec-2" },
  );
  assert.equal(parseChannelInlineCommentReplyRequest({ body: "" }), undefined);

  assert.deepEqual(
    parseChannelInlineCommentUpdateRequest({ status: "resolved", note: "Crystallized" }),
    { status: "resolved", note: "Crystallized" },
  );
  assert.equal(parseChannelInlineCommentUpdateRequest({ status: "invalid" }), undefined);
});

test("SSOT contract and workspace resource kinds include comment and page_comments", () => {
  assert.ok(CHANNEL_CONTROL_CONTRACT.markedDocControlVerbs.allowed.includes("comment"));
  assert.ok(WORKSPACE_RESOURCE_KINDS.includes("page_comments"));
});
