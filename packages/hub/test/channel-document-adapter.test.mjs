import assert from "node:assert/strict";
import test from "node:test";
import { CHANNEL_DOCUMENT_COMMENT_NAMESPACE, defaultMessagePosition } from "@xmatrix/protocol";
import {
  findDocumentCommentById,
  locateDocumentAnchor,
  planChannelDocumentPatch,
  projectChannelDocumentComments,
  projectChannelDocumentWindow,
} from "../src/channel-document-adapter.ts";

const SAMPLE_CHUNKS = [
  { messageId: "m1", sequence: 10, body: "Intro paragraph with alpha token." },
  {
    messageId: "work-1",
    sequence: 11,
    body: "internal trace",
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: {
        kind: "work",
        inProgress: true,
        startedAt: "2026-12-05T00:00:00.000Z",
        endedAt: "2026-12-05T00:00:05.000Z",
        steps: [],
      },
    },
  },
  { messageId: "m2", sequence: 12, body: "Middle section covering beta details." },
  { messageId: "m-recalled", sequence: 13, body: "should not appear", recalledAt: "2026-12-05T00:00:00Z" },
  { messageId: "m3", sequence: 14, body: "Closing section with gamma summary." },
];

test("projectChannelDocumentWindow hides internal chunk IDs, work traces, and recalled rows behind continuous text", () => {
  const win = projectChannelDocumentWindow("ch-1", SAMPLE_CHUNKS, true, {
    historyHeadSequence: 42,
    contentRevision: 7,
  });
  assert.equal(win.view.channelId, "ch-1");
  assert.equal(win.view.hasOlder, true);
  assert.equal(win.view.beforeCursor, 10);
  assert.equal(win.view.beforePosition, defaultMessagePosition(10));
  assert.equal(win.view.beforeMessageId, "m1");
  assert.equal(win.view.windowStartPosition, defaultMessagePosition(10));
  assert.equal(win.view.windowEndPosition, defaultMessagePosition(14));
  assert.equal(win.view.historyHeadSequence, 42);
  assert.equal(win.view.contentRevision, 7);
  assert.equal(
    win.view.text,
    "Intro paragraph with alpha token.\n\nMiddle section covering beta details.\n\nClosing section with gamma summary.",
  );
  assert.equal(win.chunks.length, 3);
  assert.equal(win.view.text.includes("m1"), false);
  assert.equal(win.view.text.includes("internal trace"), false);
});

test("projectChannelDocumentWindow computes position cursors across mid-document under: replies and hidden edge rows", () => {
  const insertedReplyPosition = `${defaultMessagePosition(10)}V`;
  const rows = [
    { messageId: "m-hidden-edge", sequence: 8, position: `${defaultMessagePosition(8)}`, body: "", recalledAt: "2026-12-06T00:00:00Z" },
    { messageId: "m-reply", sequence: 99, position: insertedReplyPosition, body: "Mid-document under: reply." },
    { messageId: "m-tail", sequence: 12, body: "Tail block." },
  ];
  const win = projectChannelDocumentWindow("ch-1", rows, true, {
    historyHeadSequence: 99,
    contentRevision: 15,
  });
  // Cursor anchors on the earliest raw position row (including hidden/recalled edge rows)
  // so paging strictly before it matches PostgreSQL `order=position` with zero gap.
  assert.equal(win.view.beforePosition, defaultMessagePosition(8));
  assert.equal(win.view.beforeMessageId, "m-hidden-edge");
  assert.equal(win.view.windowStartPosition, defaultMessagePosition(8));
  assert.equal(win.view.windowEndPosition, defaultMessagePosition(12));
  assert.equal(win.view.historyHeadSequence, 99);
  assert.equal(win.view.contentRevision, 15);
  assert.equal(win.view.text, "Mid-document under: reply.\n\nTail block.");

  const terminal = projectChannelDocumentWindow("ch-1", rows, false);
  assert.equal(terminal.view.beforePosition, undefined);
  assert.equal(terminal.view.beforeMessageId, undefined);
  assert.equal(terminal.view.beforeCursor, undefined);
  assert.equal(terminal.view.windowStartPosition, defaultMessagePosition(8));
  assert.equal(terminal.view.windowEndPosition, defaultMessagePosition(12));
});

test("planChannelDocumentPatch plans single-chunk edits, cross-chunk 3-chunk merges, insert_after, and fail-closed errors", () => {
  const win = projectChannelDocumentWindow("ch-1", SAMPLE_CHUNKS, false);

  // 1. Single-chunk patch: mutates only m2 and lands cursor at exact edited offset.
  const single = planChannelDocumentPatch(win, {
    mode: "patch",
    oldText: "beta details",
    newText: "updated beta specs",
  });
  assert.equal(single.ok, true);
  assert.equal(single.operations.length, 1);
  assert.deepEqual(single.operations[0], {
    kind: "edit",
    chunkId: "m2",
    previousBody: "Middle section covering beta details.",
    nextBody: "Middle section covering updated beta specs.",
  });
  assert.equal(single.cursorAnchor?.chunkId, "m2");
  assert.equal(single.cursorAnchor?.charOffset, "Middle section covering updated beta specs".length);

  // 2. Cross-chunk 3-chunk patch: merges m1 prefix + replacement + m3 suffix into m1, recalls m2 and m3.
  const cross = planChannelDocumentPatch(win, {
    mode: "patch",
    oldText: "alpha token.\n\nMiddle section covering beta details.\n\nClosing section",
    newText: "unified prose",
  });
  assert.equal(cross.ok, true);
  assert.deepEqual(cross.operations, [
    {
      kind: "edit",
      chunkId: "m1",
      previousBody: "Intro paragraph with alpha token.",
      nextBody: "Intro paragraph with unified prose with gamma summary.",
    },
    { kind: "recall", chunkId: "m2" },
    { kind: "recall", chunkId: "m3" },
  ]);
  assert.equal(cross.cursorAnchor?.chunkId, "m1");
  assert.equal(cross.cursorAnchor?.charOffset, "Intro paragraph with unified prose".length);

  // 3. insert_after splices directly after the unique anchor without any messageId.
  const inserted = planChannelDocumentPatch(win, {
    mode: "insert_after",
    anchorText: "alpha token.",
    text: " Added inline.",
  });
  assert.equal(inserted.ok, true);
  assert.equal(inserted.operations[0]?.kind, "edit");
  assert.equal(inserted.operations[0]?.nextBody, "Intro paragraph with alpha token. Added inline.");

  // 4. Fail-closed on missing or ambiguous targets; context disambiguates.
  const missing = planChannelDocumentPatch(win, { mode: "patch", oldText: "nonexistent", newText: "x" });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "target_not_found");

  const ambig = planChannelDocumentPatch(win, { mode: "patch", oldText: "section", newText: "part" });
  assert.equal(ambig.ok, false);
  assert.equal(ambig.code, "ambiguous_match");

  const disambig = planChannelDocumentPatch(win, {
    mode: "patch",
    oldText: "section",
    newText: "part",
    contextBefore: "Closing ",
  });
  assert.equal(disambig.ok, true);
  assert.equal(disambig.operations[0]?.chunkId, "m3");
});

test("locateDocumentAnchor resolves quote and docOffset to exact internal chunk charOffset", () => {
  const win = projectChannelDocumentWindow("ch-1", SAMPLE_CHUNKS, false);
  const byQuote = locateDocumentAnchor(win, { quote: "beta details" });
  assert.equal(byQuote.ok, true);
  assert.equal(byQuote.anchor.chunkId, "m2");
  assert.equal(byQuote.anchor.charOffset, "Middle section covering ".length);
  assert.equal(byQuote.anchor.charEnd, "Middle section covering beta details".length);

  const byOffset = locateDocumentAnchor(win, { docOffset: win.chunks[2].start + 8 });
  assert.equal(byOffset.ok, true);
  assert.equal(byOffset.anchor.chunkId, "m3");
  assert.equal(byOffset.anchor.charOffset, 8);
});

test("projectChannelDocumentComments projects Phase 2 annotations outside channel_messages into continuous doc spans", () => {
  const chunks = [
    { messageId: "m1", sequence: 10, body: "Intro paragraph." },
    {
      messageId: "m2",
      sequence: 11,
      body: "Second paragraph with target phrase here.",
      annotations: [
        {
          id: "cmt-open",
          namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
          payload: {
            charStart: 22,
            charEnd: 35,
            quote: "target phrase",
            body: "Clarify this phrase",
            status: "open",
            authorLabel: "Daniel",
            authorKind: "user",
            createdAt: "2026-12-05T22:10:00.000Z",
            replies: [
              {
                id: "rep-1",
                body: "Updated!",
                authorLabel: "antigravity:1",
                authorKind: "agent",
                createdAt: "2026-12-05T22:11:00.000Z",
              },
            ],
          },
        },
        {
          id: "cmt-resolved",
          namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
          payload: {
            charStart: 0,
            charEnd: 6,
            quote: "Second",
            body: "Old resolved note",
            status: "resolved",
            authorLabel: "Daniel",
            authorKind: "user",
            createdAt: "2026-12-05T22:00:00.000Z",
            resolvedAt: "2026-12-05T22:05:00.000Z",
            resolvedBy: "Daniel",
            replies: [],
          },
        },
      ],
    },
  ];
  const win = projectChannelDocumentWindow("ch-1", chunks, false);
  const openOnly = projectChannelDocumentComments(win);
  assert.equal(openOnly.length, 1);
  assert.equal(openOnly[0]?.id, "cmt-open");
  assert.equal(openOnly[0]?.docStart, "Intro paragraph.\n\n".length + 22);
  assert.equal(openOnly[0]?.docEnd, "Intro paragraph.\n\n".length + 35);
  assert.equal(openOnly[0]?.replies.length, 1);

  const all = projectChannelDocumentComments(win, { includeResolved: true });
  assert.equal(all.length, 2);

  const found = findDocumentCommentById(win, "cmt-open");
  assert.equal(found?.chunkId, "m2");
  assert.equal(found?.payload.body, "Clarify this phrase");

  const headed = projectChannelDocumentWindow("ch-1", [
    { messageId: "h1", sequence: 1, body: "# Roadmap\nOverview." },
    { messageId: "h2", sequence: 2, body: "## Phase 3\nSeamless editing." },
  ], false);
  assert.deepEqual(headed.view.outline?.map((h) => [h.level, h.title, h.docOffset]), [
    [1, "Roadmap", 0],
    [2, "Phase 3", "# Roadmap\nOverview.\n\n".length],
  ]);
});

test("planChannelDocumentPatch preserves attachment-bearing chunks by editing to empty instead of recalling", () => {
  const chunks = [
    {
      messageId: "m-videos",
      sequence: 1,
      body: "Please edit these two videos",
      attachments: [{ id: "vid-1" }, { id: "vid-2" }],
    },
    { messageId: "m-text", sequence: 2, body: "Make the intro punchier" },
    {
      messageId: "m-more-media",
      sequence: 3,
      body: "Extra clip instructions",
      hasAttachments: true,
    },
  ];
  const win = projectChannelDocumentWindow("ch-media", chunks, false);

  // Emptying a single chunk that carries attachments must edit, never recall.
  const singleEmpty = planChannelDocumentPatch(win, {
    mode: "patch",
    oldText: "Please edit these two videos",
    newText: "",
  });
  assert.equal(singleEmpty.ok, true);
  assert.deepEqual(singleEmpty.operations, [
    { kind: "edit", chunkId: "m-videos", previousBody: "Please edit these two videos", nextBody: "" },
  ]);

  // Cross-chunk deletion across attachment-bearing and text-only chunks only recalls text-only chunks.
  const crossAll = planChannelDocumentPatch(win, {
    mode: "patch",
    oldText: win.view.text,
    newText: "",
  });
  assert.equal(crossAll.ok, true);
  assert.deepEqual(crossAll.operations, [
    { kind: "edit", chunkId: "m-videos", previousBody: "Please edit these two videos", nextBody: "" },
    { kind: "recall", chunkId: "m-text" },
    { kind: "edit", chunkId: "m-more-media", previousBody: "Extra clip instructions", nextBody: "" },
  ]);
});
