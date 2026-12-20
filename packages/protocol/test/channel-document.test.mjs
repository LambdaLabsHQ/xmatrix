import assert from "node:assert/strict";
import test from "node:test";
import {
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  createAgentAttentionStream,
  extractChannelDocumentOutline,
  isOutlineEligibleChannelBody,
  parseChannelDocumentCommentCreateRequest,
  parseChannelDocumentCommentPayload,
  parseChannelDocumentCommentUpdateRequest,
  parseChannelDocumentCursorRequest,
  parseChannelDocumentPatchRequest,
  parseDirectedDocumentRange,
  parseDocumentTransactionRequest,
  parseDocumentTransactionUndoRequest,
  parseDocumentWindowToken,
  parseWorkingPresenceInput,
  parseWorkingPresenceRecord,
  scanMarkdownHeadingLine,
} from "../dist/index.js";

test("working_presence accepts bounded charOffset/charEnd and rejects negative or inverted spans", () => {
  const ok = parseWorkingPresenceInput({
    blockId: "chunk-1",
    charOffset: 12,
    charEnd: 24,
    verb: "editing",
  });
  assert.deepEqual(ok, { blockId: "chunk-1", charOffset: 12, charEnd: 24, verb: "editing" });

  assert.equal(parseWorkingPresenceInput({ blockId: "chunk-1", charOffset: -1, verb: "editing" }), undefined);
  assert.equal(parseWorkingPresenceInput({ blockId: "chunk-1", charOffset: 20, charEnd: 10, verb: "editing" }), undefined);
  assert.equal(parseWorkingPresenceInput({ blockId: "chunk-1", charOffset: 1.5, verb: "editing" }), undefined);

  const rec = parseWorkingPresenceRecord({
    actor: { kind: "agent", id: "inst-1", name: "antigravity:1" },
    blockId: "chunk-1",
    charOffset: 8,
    charEnd: 14,
    verb: "reading",
    since: 1_000,
  });
  assert.equal(rec?.charOffset, 8);
  assert.equal(rec?.charEnd, 14);
});

test("createAgentAttentionStream preserves charOffset on same chunk and clears it when moving chunks", () => {
  const emitted = [];
  const stream = createAgentAttentionStream((ev) => emitted.push(ev));
  const actor = { kind: "agent", id: "inst-1", name: "antigravity:1" };
  const container = { kind: "channel", id: "ch-1" };

  stream.push({ kind: "focus", actor, container, blockId: "c1", charOffset: 42, charEnd: 48, verb: "editing", at: 1_000 });
  assert.equal(emitted.at(-1)?.record.charOffset, 42);
  assert.equal(emitted.at(-1)?.record.charEnd, 48);

  // Moving within the same chunk emits a fresh record with updated charOffset.
  stream.push({ kind: "focus", actor, container, blockId: "c1", charOffset: 90, verb: "editing", at: 2_000 });
  assert.equal(emitted.at(-1)?.record.charOffset, 90);
  assert.equal(emitted.at(-1)?.record.charEnd, undefined);

  // Moving to another chunk without an explicit offset clears the stale offset from c1.
  stream.push({ kind: "focus", actor, container, blockId: "c2", verb: "thinking", at: 3_000 });
  assert.equal(emitted.at(-1)?.record.blockId, "c2");
  assert.equal(emitted.at(-1)?.record.charOffset, undefined);
});

test("blockless channel document patch and cursor parsers enforce fail-closed validation", () => {
  assert.deepEqual(
    parseChannelDocumentPatchRequest({ mode: "patch", oldText: "foo", newText: "bar", contextBefore: "x " }),
    { mode: "patch", oldText: "foo", newText: "bar", contextBefore: "x " },
  );
  assert.equal(parseChannelDocumentPatchRequest({ mode: "patch", oldText: "", newText: "bar" }), undefined);
  assert.equal(parseChannelDocumentPatchRequest({ mode: "append", text: "   " }), undefined);

  assert.deepEqual(
    parseChannelDocumentCursorRequest({ quote: "target phrase", verb: "editing" }),
    { quote: "target phrase", verb: "editing" },
  );
  assert.equal(parseChannelDocumentCursorRequest({ verb: "reading" }), undefined);
  assert.equal(parseChannelDocumentCursorRequest({ docOffset: -5 }), undefined);
});

test("Phase 2 character-range document comment payloads and requests validate fail-closed", () => {
  assert.equal(CHANNEL_DOCUMENT_COMMENT_NAMESPACE, "xmatrix.doc_comment.v1");
  const payload = parseChannelDocumentCommentPayload({
    charStart: 5,
    charEnd: 15,
    quote: "hello world",
    body: "Please tighten this wording.",
    status: "open",
    authorLabel: "Daniel",
    authorKind: "user",
    createdAt: "2026-12-05T22:00:00.000Z",
    replies: [
      {
        id: "rep-1",
        body: "Done!",
        authorLabel: "antigravity:1",
        authorKind: "agent",
        createdAt: "2026-12-05T22:01:00.000Z",
      },
    ],
  });
  assert.equal(payload?.charStart, 5);
  assert.equal(payload?.charEnd, 15);
  assert.equal(payload?.replies.length, 1);
  assert.equal(parseChannelDocumentCommentPayload({ charStart: 10, charEnd: 5, quote: "x", body: "y", status: "open", authorLabel: "A", createdAt: "t" }), undefined);

  assert.deepEqual(
    parseChannelDocumentCommentCreateRequest({ quote: "hello", body: "  clarify  " }),
    { quote: "hello", body: "clarify" },
  );
  assert.equal(parseChannelDocumentCommentCreateRequest({ body: "missing anchor" }), undefined);
  assert.deepEqual(parseChannelDocumentCommentUpdateRequest({ action: "resolving" }), { action: "resolving" });
  assert.deepEqual(parseChannelDocumentCommentUpdateRequest({ action: "resolve" }), { action: "resolve" });
  assert.deepEqual(parseChannelDocumentCommentUpdateRequest({ action: "reply", body: " ok " }), { action: "reply", body: "ok" });
  assert.equal(parseChannelDocumentCommentUpdateRequest({ action: "reply", body: "   " }), undefined);
  for (const bad of [
    { action: "delete" }, { action: "delete", source: "annotation", version: 0 },
    { action: "delete", source: "message", entries: [] },
    { action: "delete", source: "message", entries: [{ id: "c" }] },
  ]) assert.equal(parseChannelDocumentCommentUpdateRequest(bad), undefined);
  const resolvingPayload = parseChannelDocumentCommentPayload({
    charStart: 0,
    charEnd: 4,
    quote: "word",
    body: "Clarify",
    status: "resolving",
    authorLabel: "Daniel",
    authorKind: "user",
    createdAt: "2026-12-06T21:00:00.000Z",
    replies: [],
  });
  assert.equal(resolvingPayload?.status, "resolving");
});

test("extractChannelDocumentOutline projects Markdown heading tree and skips fenced code blocks", () => {
  const sample = [
    "# Architecture",
    "Intro prose",
    "```bash",
    "# not a heading inside code",
    "```",
    "## Phase 1",
    "### Coordinate Core ###",
  ].join("\n");
  const outline = extractChannelDocumentOutline(sample);
  assert.equal(outline.length, 3);
  assert.deepEqual(outline.map((h) => [h.level, h.title]), [
    [1, "Architecture"],
    [2, "Phase 1"],
    [3, "Coordinate Core"],
  ]);
  assert.equal(sample.slice(outline[1].docOffset, outline[1].docEnd), "## Phase 1");

  const start = performance.now();
  const adversarial = [
    `#${"\t".repeat(25_000)}`,
    `# ${"##".repeat(12_500)}`,
    `   ## Indented Heading ##`,
    `    ## Too Indented`,
    `####### Seven Hashes`,
    `#NoSpace`,
  ].join("\n");
  const advOutline = extractChannelDocumentOutline(adversarial);
  const elapsedMs = performance.now() - start;
  assert.deepEqual(advOutline.map((h) => [h.level, h.title]), [[2, "Indented Heading"]]);
  assert.ok(elapsedMs < 200, `expected linear-time outline scan, took ${elapsedMs.toFixed(1)}ms`);
});

test("unified document routes, window tokens, directed ranges, cross-chunk comments, and transactions validate fail-closed", () => {
  assert.equal(HUB_ROUTES.channel_document("ch/1"), "/api/channels/ch%2F1/document");
  assert.equal(WEB_PROXY_ROUTES.channel_document("ch/1"), "/api/xmatrix/channels/ch%2F1/document");
  assert.equal(HUB_ROUTES.channel_document_comments("ch/1"), "/api/channels/ch%2F1/document/comments");
  assert.equal(WEB_PROXY_ROUTES.channel_document_comments("ch/1"), "/api/xmatrix/channels/ch%2F1/document/comments");
  assert.equal(HUB_ROUTES.channel_document_transactions("ch/1"), "/api/channels/ch%2F1/document/transactions");
  assert.equal(WEB_PROXY_ROUTES.channel_document_transactions("ch/1"), "/api/xmatrix/channels/ch%2F1/document/transactions");
  assert.equal(HUB_ROUTES.channel_document_transactions_undo("ch/1"), "/api/channels/ch%2F1/document/transactions/undo");
  assert.equal(WEB_PROXY_ROUTES.channel_document_transactions_undo("ch/1"), "/api/xmatrix/channels/ch%2F1/document/transactions/undo");

  const token = parseDocumentWindowToken({
    contentRevision: 12,
    firstBlockId: "m1",
    lastBlockId: "m9",
    totalChars: 240,
  });
  assert.deepEqual(token, {
    contentRevision: 12,
    firstBlockId: "m1",
    lastBlockId: "m9",
    totalChars: 240,
  });
  assert.equal(parseDocumentWindowToken({ contentRevision: 1, firstBlockId: "m1", lastBlockId: null, totalChars: 5 }), undefined);

  const range = parseDirectedDocumentRange({
    anchor: { blockId: "m2", charOffset: 4 },
    focus: { blockId: "m1", charOffset: 1 },
    windowToken: token,
  });
  assert.equal(range?.anchor.blockId, "m2");
  assert.equal(range?.focus.blockId, "m1");
  assert.equal(parseDirectedDocumentRange({ anchor: { blockId: "m1" }, focus: { docOffset: 0 } }), undefined);

  const crossComment = parseChannelDocumentCommentPayload({
    charStart: 1,
    charEnd: 2,
    endChunkId: "m2",
    endCharOffset: 1,
    quote: "乙\n\n丙",
    body: "跨段批注",
    status: "open",
    authorLabel: "Daniel",
    authorKind: "user",
    createdAt: "2026-12-20T19:00:00.000Z",
    replies: [],
  });
  assert.equal(crossComment?.endChunkId, "m2");
  assert.equal(crossComment?.endCharOffset, 1);

  const txReq = parseDocumentTransactionRequest({
    opId: "op-1",
    insertText: "X",
    spans: [
      {
        source: { kind: "flow", channelId: "ch-1" },
        expectedRevision: 12,
        from: 5,
        to: 10,
        windowToken: token,
        startBlockId: "m1",
        startCharOffset: 5,
        endBlockId: "m1",
        endCharOffset: 10,
        expectedText: "Alpha",
      },
      {
        source: { kind: "page", spaceId: "sp-1", pageId: "pg-1", sectionSlug: "intro" },
        expectedRevision: 3,
        from: 0,
        to: 5,
        expectedText: "Bravo",
      },
    ],
  });
  assert.equal(txReq?.spans.length, 2);
  assert.equal(parseDocumentTransactionRequest({ opId: "op-1", insertText: "X", spans: [] }), undefined);

  const undoReq = parseDocumentTransactionUndoRequest({
    opId: "undo-1",
    undo: {
      transactionGroupId: "txg-1",
      inverseSpans: [
        {
          source: { kind: "flow", channelId: "ch-1" },
          expectedRevision: 13,
          from: 5,
          to: 6,
          expectedText: "X",
          restoreText: "Alpha",
        },
        {
          source: { kind: "page", spaceId: "sp-1", pageId: "pg-1" },
          expectedRevision: 4,
          from: 0,
          to: 0,
          expectedText: "",
          restoreText: "Bravo",
        },
      ],
    },
  });
  assert.equal(undoReq?.undo.inverseSpans.length, 2);

  // Fence opened in row 0 ("~~~js") suppresses "# inside" in row 1 until row 2 ("~~~").
  const rows = ["~~~js", "# inside", "~~~", "# outside"];
  const fence = { activeFenceChar: null, activeFenceLen: 0 };
  const rowHeadings = [];
  for (const row of rows) {
    assert.equal(isOutlineEligibleChannelBody(row), true);
    for (const line of row.split("\n")) {
      const h = scanMarkdownHeadingLine(line, fence);
      if (h) rowHeadings.push(h.title);
    }
  }
  assert.deepEqual(rowHeadings, ["outside"]);
});
