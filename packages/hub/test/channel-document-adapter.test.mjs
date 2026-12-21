import assert from "node:assert/strict";
import test from "node:test";
import { CHANNEL_DOCUMENT_COMMENT_NAMESPACE, defaultMessagePosition } from "@xmatrix/protocol";
import {
  alignDocumentWindowToToken,
  buildDocumentCommentView,
  extractBlockTransclusions,
  findDocumentCommentById,
  locateDocumentAnchor,
  planChannelDocumentPatch,
  planChannelDocumentRangeEdits,
  planDocumentCommentMoves,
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

function simulateRangePlanOnRows(rows, plan) {
  const next = rows.map((r) => ({ ...r }));
  for (const op of plan.operations) {
    if (op.kind === "append") {
      next.push({ messageId: `appended-${next.length + 1}`, sequence: next.length + 1, body: op.body });
      continue;
    }
    const idx = next.findIndex((r) => r.messageId === op.chunkId);
    assert.notEqual(idx, -1, `missing chunk ${op.chunkId}`);
    if (op.kind === "edit") {
      next[idx] = { ...next[idx], body: op.nextBody, recalledAt: undefined };
    } else if (op.kind === "recall") {
      next[idx] = { ...next[idx], body: "", recalledAt: "2026-12-20T20:00:00.000Z" };
    } else if (op.kind === "restore") {
      next[idx] = { ...next[idx], body: op.nextBody, recalledAt: undefined };
    }
  }
  return next;
}

test("partition invariance: 32 physical partitions × 21 ranges × (delete + replace) + grouped undo all match canonical text", () => {
  // 5-bit cut mask over 6 logical items: ["甲", "乙", "丙", "丁", "戊", "己"]
  // Adjacent items without a cut share one chunk; a cut inserts the synthetic "\n\n" chunk boundary.
  const atoms = ["甲", "乙", "丙", "丁", "戊", "己"];
  let checkedCases = 0;

  for (let mask = 0; mask < 32; mask += 1) {
    const baseRows = [];
    let current = atoms[0];
    let seq = 1;
    for (let bit = 0; bit < 5; bit += 1) {
      if ((mask & (1 << bit)) !== 0) {
        baseRows.push({ messageId: `p${mask}-c${seq}`, sequence: seq, body: current });
        seq += 1;
        current = atoms[bit + 1];
      } else {
        current += atoms[bit + 1];
      }
    }
    baseRows.push({ messageId: `p${mask}-c${seq}`, sequence: seq, body: current });

    const initialWin = projectChannelDocumentWindow("ch-inv", baseRows, false, { contentRevision: 10 });
    const fullText = initialWin.view.text;

    // Generate 21 deterministic non-empty ranges spanning inside chunks, exact boundaries, pure "\n\n" separators, and full clear.
    const sampleBounds = [];
    const n = fullText.length;
    for (let from = 0; from < n; from += 1) {
      for (let to = from + 1; to <= n; to += 1) {
        sampleBounds.push([from, to]);
      }
    }
    // Deterministically pick 21 spans including [0, n] (full clear) and every pure-newline boundary span, plus evenly spaced spans.
    const picked = new Map();
    picked.set(`0:${n}`, [0, n]);
    for (const [f, t] of sampleBounds) {
      if (/^\n+$/u.test(fullText.slice(f, t)) && picked.size < 10) {
        picked.set(`${f}:${t}`, [f, t]);
      }
    }
    for (let i = 0; picked.size < 21 && i < sampleBounds.length; i += 1) {
      const idx = Math.floor((i * (sampleBounds.length - 1)) / 20);
      const pair = sampleBounds[idx];
      picked.set(`${pair[0]}:${pair[1]}`, pair);
    }
    // If n=6 (mask=0 has 21 total non-empty spans!), all 21 spans are included!
    assert.equal(picked.size, 21);

    for (const [from, to] of picked.values()) {
      for (const insertText of ["", "X"]) {
        const expectedEdited = fullText.slice(0, from) + insertText + fullText.slice(to);

        // Two-endpoint anchor must never truncate to the first chunk.
        const anchorCheck = locateDocumentAnchor(initialWin, {
          range: {
            anchor: { docOffset: to },
            focus: { docOffset: from },
            quote: fullText.slice(from, to),
            windowToken: initialWin.view.windowToken,
          },
        });
        assert.equal(anchorCheck.ok, true);
        assert.equal(anchorCheck.anchor.docStart, from);
        assert.equal(anchorCheck.anchor.docEnd, to);
        assert.equal(anchorCheck.anchor.text, fullText.slice(from, to));

        const plan = planChannelDocumentRangeEdits(initialWin, [{ from, to, insertText }]);
        assert.equal(plan.ok, true, `mask=${mask} [${from},${to}) insert="${insertText}" failed: ${plan.error}`);

        const afterEditRows = simulateRangePlanOnRows(baseRows, plan);
        const afterEditWin = projectChannelDocumentWindow("ch-inv", afterEditRows, false, { contentRevision: 11 });
        assert.equal(
          afterEditWin.view.text,
          expectedEdited,
          `partition mismatch on mask=${mask} [${from},${to}) insert="${insertText}"`,
        );

        // Grouped undo using planned inverseEdits (including restore when full window cleared to "")
        const inv = plan.inverseEdits[0];
        const undoPlan = planChannelDocumentRangeEdits(
          afterEditWin,
          [{ from: inv.from, to: inv.to, expectedText: inv.expectedText, insertText: inv.restoreText }],
          { transactionClearProofPrefix: "op-clear" },
        );
        assert.equal(undoPlan.ok, true, `undo failed on mask=${mask} [${from},${to}) insert="${insertText}"`);
        const restoredRows = simulateRangePlanOnRows(afterEditRows, undoPlan);
        const restoredWin = projectChannelDocumentWindow("ch-inv", restoredRows, false, { contentRevision: 12 });
        assert.equal(restoredWin.view.text, fullText, `undo mismatch on mask=${mask} [${from},${to})`);
        checkedCases += 1;
      }
    }
  }
  assert.equal(checkedCases, 32 * 21 * 2);
});

test("windowToken alignment shifts sub-window offsets across 80-vs-200 row reads and rejects raw partial-window offsets", () => {
  const allRows = Array.from({ length: 200 }, (_, i) => ({
    messageId: `m-${i + 1}`,
    sequence: i + 1,
    body: `Paragraph ${i + 1}`,
  }));
  const tail80Rows = allRows.slice(120); // m-121 .. m-200

  const win80 = projectChannelDocumentWindow("ch-win", tail80Rows, true, { contentRevision: 55 });
  const win200 = projectChannelDocumentWindow("ch-win", allRows, false, { contentRevision: 55 });

  // Without windowToken on a partial window (`hasOlder === true`), raw docOffset fails closed with window_mismatch.
  const unguarded = locateDocumentAnchor(win80, { docOffset: 0 });
  assert.equal(unguarded.ok, false);
  assert.equal(unguarded.code, "window_mismatch");

  // With win80's windowToken evaluated against the full 200-row window at the same revision,
  // docOffset 0 in win80 shifts cleanly to m-121 (NEVER m-1!).
  const aligned = alignDocumentWindowToToken(win200, win80.view.windowToken);
  assert.equal(aligned.ok, true);
  assert.equal(win200.chunks[aligned.firstChunkIndex]?.chunkId, "m-121");

  const anchored = locateDocumentAnchor(win200, {
    range: {
      anchor: { docOffset: 0 },
      focus: { docOffset: "Paragraph 121".length },
      quote: "Paragraph 121",
      windowToken: win80.view.windowToken,
    },
  });
  assert.equal(anchored.ok, true);
  assert.equal(anchored.anchor.chunkId, "m-121");
  assert.equal(anchored.anchor.text, "Paragraph 121");

  // Stale revision in windowToken fails closed with revision_conflict.
  const stale = alignDocumentWindowToToken(win200, { ...win80.view.windowToken, contentRevision: 54 });
  assert.equal(stale.ok, false);
  assert.equal(stale.code, "revision_conflict");
});

test("cross-chunk two-endpoint comments round-trip across chunks and refuse foreign-document endpoints", () => {
  const rows = [
    { messageId: "c1", sequence: 1, body: "Alpha start" },
    { messageId: "c2", sequence: 2, body: "Bravo middle" },
    { messageId: "c3", sequence: 3, body: "Charlie end" },
  ];
  const win = projectChannelDocumentWindow("ch-cmt", rows, false, { contentRevision: 3 });

  // Foreign block endpoint or foreign container windowToken on a Flow comment is rejected fail-closed.
  const foreign = locateDocumentAnchor(win, {
    range: {
      anchor: { blockId: "c1", charOffset: 6 },
      focus: { blockId: "foreign-page-block", charOffset: 4 },
    },
  });
  assert.equal(foreign.ok, false);
  assert.equal(foreign.code, "target_not_found");

  // Reverse selection from c3 ("Charlie") back to c1 ("start") resolves full cross-chunk quote (exact Web directedRange shape).
  const located = locateDocumentAnchor(win, {
    range: {
      anchor: { blockId: "c3", charOffset: 7 },
      focus: { blockId: "c1", charOffset: 6 },
    },
  });
  assert.equal(located.ok, true);
  assert.equal(located.anchor.chunkId, "c1");
  assert.equal(located.anchor.endChunkId, "c3");
  assert.equal(located.anchor.endCharOffset, 7);
  assert.equal(located.anchor.text, "start\n\nBravo middle\n\nCharlie");

  const payload = {
    charStart: located.anchor.charOffset,
    charEnd: located.anchor.charEnd,
    endChunkId: located.anchor.endChunkId,
    endCharOffset: located.anchor.endCharOffset,
    quote: located.anchor.text,
    body: "Cross-paragraph review note",
    status: "open",
    authorLabel: "Daniel",
    authorKind: "user",
    createdAt: "2026-12-20T20:00:00.000Z",
    replies: [],
  };
  const view = buildDocumentCommentView(
    "cmt-cross",
    win.chunks[0].start,
    win.chunks[0].body.length,
    payload,
    win,
    "c1",
  );
  assert.equal(view.startBlockId, "c1");
  assert.equal(view.endBlockId, "c3");
  assert.equal(view.docStart, 6);
  assert.equal(view.docEnd, win.chunks[2].start + 7);

  // Extracting page: transclusion tokens from Flow prose records exact token offsets outside code fences.
  const withEmbed = projectChannelDocumentWindow(
    "ch-embed",
    [
      {
        messageId: "b1",
        sequence: 1,
        body: "Alpha page:ccc024b2-9edf-406f-876c-602346b8f556#已复现的断点\n```\npage:11111111-1111-1111-1111-111111111111\n```",
      },
    ],
    false,
    { contentRevision: 1 },
  );
  const embeds = extractBlockTransclusions(withEmbed.chunks[0].body);
  assert.equal(embeds.length, 1);
  assert.equal(embeds[0]?.pageId, "ccc024b2-9edf-406f-876c-602346b8f556");
  assert.equal(embeds[0]?.sectionSlug, "已复现的断点");
  assert.equal(withEmbed.view.blocks?.[0]?.transclusions?.length, 1);
});

test("lone backtick Page chips and prose use the same source coordinates", () => {
  const ref = "page:44444444-4444-4444-4444-444444444444#notes";
  const body = "甲😀 `echo " + ref + "`\nReview `" + ref + "` and " + ref + ".";
  const refs = extractBlockTransclusions(body);
  assert.deepEqual(refs.map(r => r.tokenStart), [body.indexOf(ref, body.indexOf("Review")), body.lastIndexOf(ref)]);
  assert.ok(refs.every(r => body.slice(r.tokenStart, r.tokenEnd) === ref && r.sectionSlug === "notes"));
});

test("document comments follow revision-relative edits through repeated quotes and deletion", () => {
  const annotated = (body, start, end) => projectChannelDocumentWindow("c", [{
    messageId: "a", sequence: 1, body, annotations: [{
      id: "thread", version: 7, namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
      payload: {
        charStart: start, charEnd: end, quote: "cat", body: "Note", status: "open",
        authorKind: "user", authorLabel: "Writer", createdAt: "2026-12-05T22:10:00.000Z", replies: [],
      },
    }],
  }], false);
  const before = annotated("cat cat cat", 4, 7);
  const nextAnchor = (before, next, edits, undo = false) => {
    const plan = planChannelDocumentRangeEdits(before, edits);
    assert.equal(plan.ok, true);
    const [move] = planDocumentCommentMoves(before, next, plan.inverseEdits, undo);
    assert.equal(move.expectedVersion, 7);
    return move.anchor;
  };
  const after = annotated("🎵cat cAt cat", 6, 9);
  assert.deepEqual(nextAnchor(before, after, [
    { from: 0, to: 0, insertText: "🎵" }, { from: 5, to: 6, insertText: "A" },
  ]), { charStart: 6, charEnd: 9, quote: "cAt" });
  const deleted = annotated("cat  cat", 4, 4);
  assert.deepEqual(nextAnchor(before, deleted, [{ from: 4, to: 7, insertText: "" }]),
    { charStart: 4, charEnd: 4, quote: "cat" });
  assert.deepEqual(nextAnchor(deleted, before, [{ from: 4, to: 4, insertText: "cat" }], true),
    { charStart: 4, charEnd: 7, quote: "cat" });
  const unrelated = annotated("cat dog cat", 4, 4);
  assert.deepEqual(planDocumentCommentMoves(deleted, unrelated, [
    { from: 4, to: 7, expectedText: "dog", restoreText: "" },
  ], true), []);
});

test("both directed endpoints stay inside the exact read window even in a larger snapshot", () => {
  const rows = ["aa", "bb", "cc"].map((body, i) => ({ messageId: body, body, sequence: i + 1 }));
  const whole = projectChannelDocumentWindow("flow", rows, false);
  const { windowToken } = projectChannelDocumentWindow("flow", rows.slice(1, 2), true).view;
  const locate = (anchor, focus, quote) => locateDocumentAnchor(whole, { range: { anchor, focus, windowToken }, quote });
  const focus = { docOffset: 0 };
  const exact = locate({ docOffset: 2 }, focus, "bb");
  assert.equal(exact.anchor.text, "bb");
  assert.equal(exact.anchor.backwards, true);
  assert.equal(locate({ docOffset: 3 }, focus).code, "window_mismatch");
  assert.equal(locate(focus, { blockId: "aa", charOffset: 2 }).code, "window_mismatch");
  assert.equal(locate(focus, { blockId: "bb", charOffset: 3 }).code, "window_mismatch");
  assert.equal(locate(focus, { blockId: "bb", charOffset: 2, docOffset: 0 }).code, "window_mismatch");
  assert.equal(locate({ docOffset: 2 }, focus, "aa").code, "revision_conflict");
});

test("media-bearing cross-block merge preserves unselected attachments with slot remapping, deletes only removeAttachmentIds, and supports appendAtTail on readonly tail", () => {
  const hash1 = "1".repeat(64);
  const hash2 = "2".repeat(64);
  const hash3 = "3".repeat(64);
  const imgAtt = {
    id: "att-img",
    objectKey: `objects/${hash1}`,
    contentHash: hash1,
    size: 2048,
    mimeType: "image/png",
    name: "photo.png",
  };
  const vidAtt = {
    id: "att-vid",
    objectKey: `objects/${hash2}`,
    contentHash: hash2,
    size: 4096,
    mimeType: "video/mp4",
    name: "clip.mp4",
  };
  const keepAtt = {
    id: "att-keep",
    objectKey: `objects/${hash3}`,
    contentHash: hash3,
    size: 1024,
    mimeType: "image/jpeg",
    name: "keep.jpg",
  };

  const rows = [
    {
      messageId: "m1",
      sequence: 1,
      body: "Alpha ![photo](attachment:1) tail",
      attachments: [imgAtt],
    },
    {
      messageId: "m2",
      sequence: 2,
      body: "Bravo ![keep](attachment:2) end",
      attachments: [vidAtt, keepAtt],
    },
  ];
  const win = projectChannelDocumentWindow("ch-media", rows, false, { contentRevision: 8 });
  assert.equal(win.view.blocks?.[0]?.attachments?.[0]?.mediaRef, `xmatrix:channel-media/${hash1}.png`);
  assert.equal(win.view.blocks?.[1]?.attachments?.[0]?.id, "att-vid");

  // Delete from "tail" through "Bravo ", removing ONLY att-vid while preserving att-img and att-keep!
  const from = win.view.text.indexOf("tail");
  const to = win.view.text.indexOf("![keep]");
  const plan = planChannelDocumentRangeEdits(win, [
    { from, to, insertText: " ", removeAttachmentIds: ["att-vid"] },
  ]);
  assert.equal(plan.ok, true);
  assert.equal(plan.operations.length, 2);
  assert.equal(plan.operations[0]?.kind, "edit");
  assert.equal(plan.operations[0]?.chunkId, "m1");
  // att-img stays slot 1, att-keep migrates to slot 2 (was slot 2 on m2, stays slot 2 on m1!).
  assert.deepEqual(plan.operations[0]?.nextAttachments?.map((a) => a.id), ["att-img", "att-keep"]);
  assert.equal(plan.operations[0]?.nextBody, "Alpha ![photo](attachment:1)  ![keep](attachment:2) end");
  assert.equal(plan.operations[1]?.kind, "recall");
  assert.equal(plan.operations[1]?.chunkId, "m2");
  assert.equal(plan.operations[1]?.clearAttachments, true);
  // Inverse undo captures the removed video attachment for atomic restoration.
  assert.deepEqual(plan.inverseEdits?.[0]?.restoreAttachments?.map((a) => a.id), ["att-vid"]);

  // Pure tail append (`appendAtTail: true`) succeeds even when the last block is read-only (system card / foreign locked block).
  const readonlyTailWin = projectChannelDocumentWindow("ch-ro-tail", [
    { messageId: "m-card", sequence: 1, authorKind: "system", body: "System card" },
  ], false, { contentRevision: 3 });
  const tailPlan = planChannelDocumentRangeEdits(readonlyTailWin, [
    {
      from: readonlyTailWin.view.totalChars,
      to: readonlyTailWin.view.totalChars,
      expectedText: "",
      insertText: "\n\nNew user paragraph",
      appendAtTail: true,
    },
  ]);
  assert.equal(tailPlan.ok, true);
  assert.deepEqual(tailPlan.operations, [{ kind: "append", body: "New user paragraph" }]);
});

test("one editor save that reformats a table and edits the tail preserves the second marked occurrence", () => {
  const compact = "|a|b|\n|---|---|\n|1|2|\n\ncat **cat** after";
  const saved = "| a | b |\n| --- | --- |\n| 1 | 2 |\n\ncat **cat** later";
  const window = body => projectChannelDocumentWindow("c", [{ messageId: "b", sequence: 1, body }], false);
  const start = compact.lastIndexOf("cat");
  const [move] = planDocumentCommentMoves(window(compact), window(saved), [
    { from: 1, to: saved.length, restoreText: compact.slice(1), expectedText: saved.slice(1) },
  ], false, [{ id: "discussion", chunkId: "b", chunkStart: 0, chunkLength: compact.length,
    payload: { charStart: start, charEnd: start + 3, quote: "cat" } }]);
  assert.equal(move.anchor.charStart, saved.lastIndexOf("cat"));
  assert.equal(move.anchor.charEnd, saved.lastIndexOf("cat") + 3);
  assert.equal(move.anchor.quote, "cat");
});
