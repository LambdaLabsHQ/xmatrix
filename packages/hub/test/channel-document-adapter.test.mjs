import assert from "node:assert/strict";
import test from "node:test";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import {
  CHANNEL_DOC_YJS_FRAGMENT,
  CHANNEL_DOC_YJS_MSG_FLUSH,
  CHANNEL_DOC_YJS_MSG_NOTICE,
  CHANNEL_DOC_YJS_MSG_SYNC,
  CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR,
  CHANNEL_DOC_YJS_SECTION_DOC_NODE,
  CHANNEL_DOC_YJS_SECTION_NODE,
  CHANNEL_DOC_YJS_TAIL_BLOCK_ID,
  CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
  defaultMessagePosition,
} from "@xmatrix/protocol";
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
import {
  ChannelDocumentSession,
  computeChannelDocumentWindowScopeHash,
} from "../src/channel-document-session.ts";
import { buildChannelDocumentHistory } from "../src/channel-document-history.ts";
import { DocumentFlushRejected } from "../src/document-flush-rejection.ts";
import { readShardFragment, writeShardFragment } from "../src/page-block-shards.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { agentRunAllowed } from "./support/agent-run-routes.mjs";

const SAMPLE_CHUNKS = [
  { messageId: "m1", sequence: 10, body: "Intro paragraph with alpha token." },
  {
    messageId: "work-1", sequence: 11, body: "internal trace",
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", inProgress: true, startedAt: "2026-12-05T00:00:00.000Z", endedAt: "2026-12-05T00:00:05.000Z", steps: [] } },
  },
  { messageId: "m2", sequence: 12, body: "Middle section covering beta details." },
  { messageId: "m-recalled", sequence: 13, body: "should not appear", recalledAt: "2026-12-05T00:00:00Z" },
  { messageId: "m3", sequence: 14, body: "Closing section with gamma summary." },
];

function decodeNotice(frame) {
  const dec = decoding.createDecoder(frame);
  return decoding.readVarUint(dec) === CHANNEL_DOC_YJS_MSG_NOTICE ? JSON.parse(decoding.readVarString(dec)) : null;
}

function encodeFlush(payload) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_FLUSH);
  encoding.writeVarString(enc, JSON.stringify(payload));
  return encoding.toUint8Array(enc);
}

function encodeYjsUpdate(update) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_SYNC);
  syncProtocol.writeUpdate(enc, update);
  return encoding.toUint8Array(enc);
}

function syncClientDoc(session) {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(session.yDoc));
  return doc;
}

function findSectionDoc(doc, blockId) {
  const root = doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
  for (let i = 0; i < root.length; i += 1) {
    const sec = root.get(i);
    if (sec instanceof Y.XmlElement && sec.nodeName === CHANNEL_DOC_YJS_SECTION_NODE && sec.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) === blockId) {
      const inner = sec.get(0);
      assert.ok(inner instanceof Y.XmlElement && inner.nodeName === CHANNEL_DOC_YJS_SECTION_DOC_NODE);
      return inner;
    }
  }
  return null;
}

async function editSection(session, connId, edits) {
  const replica = syncClientDoc(session);
  const before = Y.encodeStateVector(replica);
  for (const [blockId, text] of edits) writeShardFragment(findSectionDoc(replica, blockId), text, "local");
  await session.receive(connId, encodeYjsUpdate(Y.encodeStateAsUpdate(replica, before)));
  replica.destroy();
}

function simulateRangePlanOnRows(rows, plan) {
  const next = rows.map((r) => ({ ...r }));
  for (const op of plan.operations) {
    if (op.kind === "append") {
      next.push({ messageId: `appended-${next.length + 1}`, sequence: next.length + 1, body: op.body });
      continue;
    }
    const idx = next.findIndex((r) => r.messageId === op.chunkId);
    assert.notEqual(idx, -1, `missing chunk ${op.chunkId}`);
    if (op.kind === "edit") next[idx] = { ...next[idx], body: op.nextBody, recalledAt: undefined };
    else if (op.kind === "recall") next[idx] = { ...next[idx], body: "", recalledAt: "2026-12-20T20:00:00.000Z" };
    else if (op.kind === "restore") next[idx] = { ...next[idx], body: op.nextBody, recalledAt: undefined };
  }
  return next;
}

test("projectChannelDocumentWindow hides internal rows, tracks position cursors, and plans patches/anchors/attachments", () => {
  const win = projectChannelDocumentWindow("ch-1", SAMPLE_CHUNKS, true, { historyHeadSequence: 42, contentRevision: 7 });
  assert.equal(win.view.channelId, "ch-1");
  assert.equal(win.view.hasOlder, true);
  assert.equal(win.view.beforeCursor, 10);
  assert.equal(win.view.beforePosition, defaultMessagePosition(10));
  assert.equal(win.view.beforeMessageId, "m1");
  assert.equal(win.view.windowStartPosition, defaultMessagePosition(10));
  assert.equal(win.view.windowEndPosition, defaultMessagePosition(14));
  assert.equal(win.view.historyHeadSequence, 42);
  assert.equal(win.view.contentRevision, 7);
  assert.equal(win.view.text, "Intro paragraph with alpha token.\n\nMiddle section covering beta details.\n\nClosing section with gamma summary.");
  assert.equal(win.chunks.length, 3);

  // Mid-document under: replies and hidden edge rows anchor cursors with zero gap.
  const rows = [
    { messageId: "m-hidden-edge", sequence: 8, position: `${defaultMessagePosition(8)}`, body: "", recalledAt: "2026-12-06T00:00:00Z" },
    { messageId: "m-reply", sequence: 99, position: `${defaultMessagePosition(10)}V`, body: "Mid-document under: reply." },
    { messageId: "m-tail", sequence: 12, body: "Tail block." },
  ];
  const posWin = projectChannelDocumentWindow("ch-1", rows, true, { historyHeadSequence: 99, contentRevision: 15 });
  assert.equal(posWin.view.beforePosition, defaultMessagePosition(8));
  assert.equal(posWin.view.beforeMessageId, "m-hidden-edge");
  assert.equal(posWin.view.windowEndPosition, defaultMessagePosition(12));
  assert.equal(posWin.view.text, "Mid-document under: reply.\n\nTail block.");
  const term = projectChannelDocumentWindow("ch-1", rows, false);
  assert.equal(term.view.beforePosition, undefined);
  assert.equal(term.view.beforeCursor, undefined);

  // Single-chunk patch, 3-chunk merge, insert_after, fail-closed missing/ambiguous + disambiguation.
  const wFull = projectChannelDocumentWindow("ch-1", SAMPLE_CHUNKS, false);
  const single = planChannelDocumentPatch(wFull, { mode: "patch", oldText: "beta details", newText: "updated beta specs" });
  assert.deepEqual(single.operations, [{ kind: "edit", chunkId: "m2", previousBody: "Middle section covering beta details.", nextBody: "Middle section covering updated beta specs." }]);
  assert.equal(single.cursorAnchor?.charOffset, "Middle section covering updated beta specs".length);

  const cross = planChannelDocumentPatch(wFull, { mode: "patch", oldText: "alpha token.\n\nMiddle section covering beta details.\n\nClosing section", newText: "unified prose" });
  assert.deepEqual(cross.operations, [
    { kind: "edit", chunkId: "m1", previousBody: "Intro paragraph with alpha token.", nextBody: "Intro paragraph with unified prose with gamma summary." },
    { kind: "recall", chunkId: "m2" },
    { kind: "recall", chunkId: "m3" },
  ]);
  assert.equal(planChannelDocumentPatch(wFull, { mode: "insert_after", anchorText: "alpha token.", text: " Added inline." }).operations[0]?.nextBody, "Intro paragraph with alpha token. Added inline.");
  assert.equal(planChannelDocumentPatch(wFull, { mode: "patch", oldText: "nonexistent", newText: "x" }).code, "target_not_found");
  assert.equal(planChannelDocumentPatch(wFull, { mode: "patch", oldText: "section", newText: "part" }).code, "ambiguous_match");
  assert.equal(planChannelDocumentPatch(wFull, { mode: "patch", oldText: "section", newText: "part", contextBefore: "Closing " }).operations[0]?.chunkId, "m3");

  // locateDocumentAnchor by quote and docOffset.
  const byQuote = locateDocumentAnchor(wFull, { quote: "beta details" });
  assert.equal(byQuote.anchor.chunkId, "m2");
  assert.equal(byQuote.anchor.charOffset, "Middle section covering ".length);
  const byOffset = locateDocumentAnchor(wFull, { docOffset: wFull.chunks[2].start + 8 });
  assert.equal(byOffset.anchor.chunkId, "m3");
  assert.equal(byOffset.anchor.charOffset, 8);

  // Attachment-bearing chunks are edited to empty, never recalled.
  const mediaWin = projectChannelDocumentWindow("ch-media", [
    { messageId: "m-videos", sequence: 1, body: "Please edit these two videos", attachments: [{ id: "vid-1" }, { id: "vid-2" }] },
    { messageId: "m-text", sequence: 2, body: "Make the intro punchier" },
    { messageId: "m-more-media", sequence: 3, body: "Extra clip instructions", hasAttachments: true },
  ], false);
  assert.deepEqual(planChannelDocumentPatch(mediaWin, { mode: "patch", oldText: "Please edit these two videos", newText: "" }).operations, [
    { kind: "edit", chunkId: "m-videos", previousBody: "Please edit these two videos", nextBody: "" },
  ]);
  assert.deepEqual(planChannelDocumentPatch(mediaWin, { mode: "patch", oldText: mediaWin.view.text, newText: "" }).operations.map((o) => [o.kind, o.chunkId]), [
    ["edit", "m-videos"], ["recall", "m-text"], ["edit", "m-more-media"],
  ]);
});

test("partition invariance: 32 physical partitions x 21 ranges x (delete + replace) + grouped undo all match canonical text", () => {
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
    const sampleBounds = [];
    for (let from = 0; from < fullText.length; from += 1) {
      for (let to = from + 1; to <= fullText.length; to += 1) sampleBounds.push([from, to]);
    }
    const picked = new Map([[`0:${fullText.length}`, [0, fullText.length]]]);
    for (const [f, t] of sampleBounds) {
      if (/^\n+$/u.test(fullText.slice(f, t)) && picked.size < 10) picked.set(`${f}:${t}`, [f, t]);
    }
    for (let i = 0; picked.size < 21 && i < sampleBounds.length; i += 1) {
      const pair = sampleBounds[Math.floor((i * (sampleBounds.length - 1)) / 20)];
      picked.set(`${pair[0]}:${pair[1]}`, pair);
    }
    assert.equal(picked.size, 21);

    for (const [from, to] of picked.values()) {
      for (const insertText of ["", "X"]) {
        const expectedEdited = fullText.slice(0, from) + insertText + fullText.slice(to);
        const anchorCheck = locateDocumentAnchor(initialWin, {
          range: { anchor: { docOffset: to }, focus: { docOffset: from }, quote: fullText.slice(from, to), windowToken: initialWin.view.windowToken },
        });
        assert.equal(anchorCheck.ok, true);
        assert.equal(anchorCheck.anchor.text, fullText.slice(from, to));

        const plan = planChannelDocumentRangeEdits(initialWin, [{ from, to, insertText }]);
        assert.equal(plan.ok, true);
        const afterEditRows = simulateRangePlanOnRows(baseRows, plan);
        const afterEditWin = projectChannelDocumentWindow("ch-inv", afterEditRows, false, { contentRevision: 11 });
        assert.equal(afterEditWin.view.text, expectedEdited);

        const inv = plan.inverseEdits[0];
        const undoPlan = planChannelDocumentRangeEdits(
          afterEditWin, [{ from: inv.from, to: inv.to, expectedText: inv.expectedText, insertText: inv.restoreText }],
          { transactionClearProofPrefix: "op-clear" },
        );
        assert.equal(undoPlan.ok, true);
        assert.equal(projectChannelDocumentWindow("ch-inv", simulateRangePlanOnRows(afterEditRows, undoPlan), false, { contentRevision: 12 }).view.text, fullText);
        checkedCases += 1;
      }
    }
  }
  assert.equal(checkedCases, 32 * 21 * 2);
});

test("comments, windowToken alignment, directed bounds, transclusions, revision-relative moves, and media range merges", () => {
  // Phase 2 comment projection + outline.
  const cmtWin = projectChannelDocumentWindow("ch-1", [
    { messageId: "m1", sequence: 10, body: "Intro paragraph." },
    {
      messageId: "m2", sequence: 11, body: "Second paragraph with target phrase here.",
      annotations: [
        { id: "cmt-open", namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, payload: { charStart: 22, charEnd: 35, quote: "target phrase", body: "Clarify this phrase", status: "open", authorLabel: "Daniel", authorKind: "user", createdAt: "2026-12-05T22:10:00.000Z", replies: [{ id: "rep-1", body: "Updated!", authorLabel: "antigravity:1", authorKind: "agent", createdAt: "2026-12-05T22:11:00.000Z" }] } },
        { id: "cmt-resolved", namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, payload: { charStart: 0, charEnd: 6, quote: "Second", body: "Old resolved note", status: "resolved", authorLabel: "Daniel", authorKind: "user", createdAt: "2026-12-05T22:00:00.000Z", resolvedAt: "2026-12-05T22:05:00.000Z", resolvedBy: "Daniel", replies: [] } },
      ],
    },
  ], false);
  const openOnly = projectChannelDocumentComments(cmtWin);
  assert.equal(openOnly.length, 1);
  assert.equal(openOnly[0]?.docStart, "Intro paragraph.\n\n".length + 22);
  assert.equal(projectChannelDocumentComments(cmtWin, { includeResolved: true }).length, 2);
  assert.equal(findDocumentCommentById(cmtWin, "cmt-open")?.chunkId, "m2");
  assert.deepEqual(projectChannelDocumentWindow("ch-1", [{ messageId: "h1", sequence: 1, body: "# Roadmap\nOverview." }, { messageId: "h2", sequence: 2, body: "## Phase 3\nSeamless editing." }], false).view.outline?.map((h) => [h.level, h.title, h.docOffset]), [[1, "Roadmap", 0], [2, "Phase 3", "# Roadmap\nOverview.\n\n".length]]);

  // windowToken alignment across 80-vs-200 rows + directed bounds.
  const allRows = Array.from({ length: 200 }, (_, i) => ({ messageId: `m-${i + 1}`, sequence: i + 1, body: `Paragraph ${i + 1}` }));
  const win80 = projectChannelDocumentWindow("ch-win", allRows.slice(120), true, { contentRevision: 55 });
  const win200 = projectChannelDocumentWindow("ch-win", allRows, false, { contentRevision: 55 });
  assert.equal(locateDocumentAnchor(win80, { docOffset: 0 }).code, "window_mismatch");
  assert.equal(win200.chunks[alignDocumentWindowToToken(win200, win80.view.windowToken).firstChunkIndex]?.chunkId, "m-121");
  assert.equal(locateDocumentAnchor(win200, { range: { anchor: { docOffset: 0 }, focus: { docOffset: "Paragraph 121".length }, quote: "Paragraph 121", windowToken: win80.view.windowToken } }).anchor.chunkId, "m-121");
  assert.equal(alignDocumentWindowToToken(win200, { ...win80.view.windowToken, contentRevision: 54 }).code, "revision_conflict");

  const tri = ["aa", "bb", "cc"].map((body, i) => ({ messageId: body, body, sequence: i + 1 }));
  const whole = projectChannelDocumentWindow("flow", tri, false);
  const { windowToken } = projectChannelDocumentWindow("flow", tri.slice(1, 2), true).view;
  const loc = (anchor, focus, quote) => locateDocumentAnchor(whole, { range: { anchor, focus, windowToken }, quote });
  const focus = { docOffset: 0 };
  assert.equal(loc({ docOffset: 2 }, focus, "bb").anchor.backwards, true);
  for (const bad of [loc({ docOffset: 3 }, focus), loc(focus, { blockId: "aa", charOffset: 2 }), loc(focus, { blockId: "bb", charOffset: 3 }), loc(focus, { blockId: "bb", charOffset: 2, docOffset: 0 })]) {
    assert.equal(bad.code, "window_mismatch");
  }
  assert.equal(loc({ docOffset: 2 }, focus, "aa").code, "revision_conflict");

  // Cross-chunk two-endpoint comment + foreign refusal + transclusions (code fence & lone backtick).
  const crossWin = projectChannelDocumentWindow("ch-cmt", [
    { messageId: "c1", sequence: 1, body: "Alpha start" },
    { messageId: "c2", sequence: 2, body: "Bravo middle" },
    { messageId: "c3", sequence: 3, body: "Charlie end" },
  ], false, { contentRevision: 3 });
  assert.equal(locateDocumentAnchor(crossWin, { range: { anchor: { blockId: "c1", charOffset: 6 }, focus: { blockId: "foreign", charOffset: 4 } } }).code, "target_not_found");
  const located = locateDocumentAnchor(crossWin, { range: { anchor: { blockId: "c3", charOffset: 7 }, focus: { blockId: "c1", charOffset: 6 } } });
  assert.equal(located.anchor.text, "start\n\nBravo middle\n\nCharlie");
  const view = buildDocumentCommentView("cmt-cross", crossWin.chunks[0].start, crossWin.chunks[0].body.length, {
    charStart: located.anchor.charOffset, charEnd: located.anchor.charEnd, endChunkId: located.anchor.endChunkId, endCharOffset: located.anchor.endCharOffset,
    quote: located.anchor.text, body: "Cross-paragraph review note", status: "open", authorLabel: "Daniel", authorKind: "user", createdAt: "2026-12-20T20:00:00.000Z", replies: [],
  }, crossWin, "c1");
  assert.deepEqual([view.startBlockId, view.endBlockId, view.docStart, view.docEnd], ["c1", "c3", 6, crossWin.chunks[2].start + 7]);

  const ref = "page:44444444-4444-4444-4444-444444444444#notes";
  const body = `甲😀 \`echo ${ref}\`\nReview \`${ref}\` and ${ref}.`;
  assert.deepEqual(extractBlockTransclusions(body).map((r) => r.tokenStart), [body.indexOf(ref, body.indexOf("Review")), body.lastIndexOf(ref)]);
  const fenced = projectChannelDocumentWindow("ch-embed", [{ messageId: "b1", sequence: 1, body: "Alpha page:ccc024b2-9edf-406f-876c-602346b8f556#已复现的断点\n```\npage:11111111-1111-1111-1111-111111111111\n```" }], false, { contentRevision: 1 });
  assert.equal(fenced.view.blocks?.[0]?.transclusions?.length, 1);

  // Revision-relative comment moves + table reformatting.
  const annotated = (text, start, end) => projectChannelDocumentWindow("c", [{
    messageId: "a", sequence: 1, body: text, annotations: [{
      id: "thread", version: 7, namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE,
      payload: { charStart: start, charEnd: end, quote: "cat", body: "Note", status: "open", authorKind: "user", authorLabel: "Writer", createdAt: "2026-12-05T22:10:00.000Z", replies: [] },
    }],
  }], false);
  const before = annotated("cat cat cat", 4, 7);
  const nextAnchor = (b, n, edits, undo = false) => planDocumentCommentMoves(b, n, planChannelDocumentRangeEdits(b, edits).inverseEdits, undo)[0].anchor;
  assert.deepEqual(nextAnchor(before, annotated("🎵cat cAt cat", 6, 9), [{ from: 0, to: 0, insertText: "🎵" }, { from: 5, to: 6, insertText: "A" }]), { charStart: 6, charEnd: 9, quote: "cAt" });
  const deleted = annotated("cat  cat", 4, 4);
  assert.deepEqual(nextAnchor(before, deleted, [{ from: 4, to: 7, insertText: "" }]), { charStart: 4, charEnd: 4, quote: "cat" });
  assert.deepEqual(nextAnchor(deleted, before, [{ from: 4, to: 4, insertText: "cat" }], true), { charStart: 4, charEnd: 7, quote: "cat" });
  assert.deepEqual(planDocumentCommentMoves(deleted, annotated("cat dog cat", 4, 4), [{ from: 4, to: 7, expectedText: "dog", restoreText: "" }], true), []);

  const compact = "|a|b|\n|---|---|\n|1|2|\n\ncat **cat** after";
  const saved = "| a | b |\n| --- | --- |\n| 1 | 2 |\n\ncat **cat** later";
  const singleWin = (text) => projectChannelDocumentWindow("c", [{ messageId: "b", sequence: 1, body: text }], false);
  const start = compact.lastIndexOf("cat");
  const [tableMove] = planDocumentCommentMoves(singleWin(compact), singleWin(saved), [{ from: 1, to: saved.length, restoreText: compact.slice(1), expectedText: saved.slice(1) }], false, [{ id: "discussion", chunkId: "b", chunkStart: 0, chunkLength: compact.length, payload: { charStart: start, charEnd: start + 3, quote: "cat" } }]);
  assert.equal(tableMove.anchor.charStart, saved.lastIndexOf("cat"));

  // Media-bearing cross-block merge with removeAttachmentIds + appendAtTail on readonly tail.
  const [h1, h2, h3] = ["1".repeat(64), "2".repeat(64), "3".repeat(64)];
  const att = (id, h, mimeType, name) => ({ id, objectKey: `objects/${h}`, contentHash: h, size: 1024, mimeType, name });
  const mWin = projectChannelDocumentWindow("ch-media", [
    { messageId: "m1", sequence: 1, body: "Alpha ![photo](attachment:1) tail", attachments: [att("att-img", h1, "image/png", "photo.png")] },
    { messageId: "m2", sequence: 2, body: "Bravo ![keep](attachment:2) end", attachments: [att("att-vid", h2, "video/mp4", "clip.mp4"), att("att-keep", h3, "image/jpeg", "keep.jpg")] },
  ], false, { contentRevision: 8 });
  assert.equal(mWin.view.blocks?.[0]?.attachments?.[0]?.mediaRef, `xmatrix:channel-media/${h1}.png`);
  const mPlan = planChannelDocumentRangeEdits(mWin, [{ from: mWin.view.text.indexOf("tail"), to: mWin.view.text.indexOf("![keep]"), insertText: " ", removeAttachmentIds: ["att-vid"] }]);
  assert.deepEqual(mPlan.operations[0]?.nextAttachments?.map((a) => a.id), ["att-img", "att-keep"]);
  assert.equal(mPlan.operations[0]?.nextBody, "Alpha ![photo](attachment:1)  ![keep](attachment:2) end");
  assert.equal(mPlan.operations[1]?.clearAttachments, true);
  assert.deepEqual(mPlan.inverseEdits?.[0]?.restoreAttachments?.map((a) => a.id), ["att-vid"]);

  const roTail = projectChannelDocumentWindow("ch-ro-tail", [{ messageId: "m-card", sequence: 1, authorKind: "system", body: "System card" }], false, { contentRevision: 3 });
  assert.deepEqual(planChannelDocumentRangeEdits(roTail, [{ from: roTail.view.totalChars, to: roTail.view.totalChars, expectedText: "", insertText: "\n\nNew user paragraph", appendAtTail: true }]).operations, [{ kind: "append", body: "New user paragraph" }]);
});

test("ChannelDocumentSession hydrates sections, refuses readonly edits, appends tail, handles shared drafts, stale conflicts, and recalled sections", async (t) => {
  // Scope hash isolates missing or reordered readable blocks.
  const hFull = await computeChannelDocumentWindowScopeHash(["b1", "ro-mid", "b2"]);
  assert.notEqual(hFull, await computeChannelDocumentWindowScopeHash(["b1", "b2"]));
  assert.notEqual(hFull, await computeChannelDocumentWindowScopeHash(["b2", "ro-mid", "b1"]));
  assert.equal(await computeChannelDocumentWindowScopeHash([]), "empty");

  // 1) Hydration, readonly rejection, tail append, external sync reset.
  const scopeHash = await computeChannelDocumentWindowScopeHash(["b1", "ro-tail"]);
  const sent = []; const broadcasts = []; const closed = []; const commits = [];
  const baseHead = {
    contentRevision: 5, hasOlder: false, windowToken: { contentRevision: 5, firstBlockId: "b1", lastBlockId: "ro-tail", totalChars: 17 },
    blocks: [{ blockId: "b1", start: 0, end: 5, entityVersion: 1, editable: true, hasAttachments: false }, { blockId: "ro-tail", start: 7, end: 17, entityVersion: 1, editable: false, hasAttachments: false }],
    sections: [{ blockId: "b1", body: "* Old", editable: true, entityVersion: 1 }, { blockId: "ro-tail", body: "__Other!__", editable: false, entityVersion: 1 }],
  };
  const s1 = new ChannelDocumentSession({
    channelId: "ch-1", windowScopeHash: scopeHash,
    loadHead: async () => ({ ...baseHead, contentRevision: 4, windowToken: { ...baseHead.windowToken, contentRevision: 4 }, sections: [baseHead.sections[0], { ...baseHead.sections[1], body: "__First!__" }] }),
    commitChanges: async (input) => {
      commits.push(input);
      return {
        contentRevision: 6, windowToken: { contentRevision: 6, firstBlockId: "b1", lastBlockId: "b-new", totalChars: 28 },
        blocks: [...baseHead.blocks, { blockId: "b-new", start: 19, end: 28, entityVersion: 1, editable: true, hasAttachments: false }],
        sections: [...baseHead.sections, { blockId: "b-new", body: input.tailAppendText, editable: true, entityVersion: 1 }],
        updatedBlocks: [{ blockId: "b-new", entityVersion: 1, body: input.tailAppendText, editedAt: "2026-12-20T22:00:00Z" }],
        removedBlockIds: [], evictBlockIds: ["b-new"], editedAt: "2026-12-20T22:00:00Z", appendedBlockId: "b-new",
      };
    },
    send: (connId, data) => sent.push({ connId, data }),
    broadcast: (data, except) => broadcasts.push({ data, except }),
    close: (connId, code, reason) => closed.push({ connId, code, reason }),
  });
  t.after(() => s1.destroy());
  await s1.connect({ id: "c1", principal: { kind: "user", id: "u1", label: "Alice" }, canEdit: true, canAppend: true });
  assert.equal(sent.map((m) => decodeNotice(m.data)).find((n) => n?.type === "session")?.windowScopeHash, scopeHash);
  await s1.receive("c1", encodeFlush({ reason: "pause", opId: "untouched" }));
  assert.equal(commits.length, 0);
  assert.equal((await s1.applyExternalSync({ head: baseHead, authorLabel: "Bob" })).hadConflict, false);

  const clientDoc = syncClientDoc(s1);
  assert.equal(readShardFragment(findSectionDoc(clientDoc, "b1")).trim(), "- Old");
  assert.deepEqual(findSectionDoc(clientDoc, "b1").getAttributes(), {});
  await s1.connect({ id: "other", principal: { kind: "user", id: "u2", label: "Bob" }, canEdit: true, canAppend: true });
  const beforeRej = broadcasts.length;
  await editSection(s1, "c1", [["ro-tail", "HackedCard"]]);
  assert.equal(broadcasts.length, beforeRej);
  await s1.receive("c1", encodeFlush({ reason: "pause", opId: "op-ro" }));
  assert.deepEqual(decodeNotice(sent.at(-1).data), { type: "closed", reason: "forbidden" });
  assert.equal(s1.hasClient("c1"), false);
  assert.equal(readShardFragment(findSectionDoc(s1.yDoc, "ro-tail")).trim(), "**Other!**");
  clientDoc.destroy();

  await editSection(s1, "other", [[CHANNEL_DOC_YJS_TAIL_BLOCK_ID, "New Tail!"]]);
  await s1.receive("other", encodeFlush({ reason: "submit", opId: "op-tail" }));
  assert.equal(commits.length, 1);
  assert.equal(commits[0].tailAppendText, "New Tail!");
  assert.equal(readShardFragment(findSectionDoc(s1.yDoc, "b-new")).trim(), "New Tail!");
  assert.equal(readShardFragment(findSectionDoc(s1.yDoc, CHANNEL_DOC_YJS_TAIL_BLOCK_ID)).trim(), "");
  await s1.receive("other", encodeFlush({ reason: "pause", opId: "after-append" }));
  assert.equal(commits.length, 1);
  // External removal of other sections reconciles in place without kicking surviving editors.
  const b1ElBefore = findSectionDoc(s1.yDoc, "b1");
  const shrinkOut = await s1.applyExternalSync({
    authorLabel: "codex",
    head: {
      ...baseHead,
      contentRevision: 9,
      blocks: [baseHead.blocks[0]],
      sections: [{ blockId: "b1", body: "* Old", editable: true }],
    },
  });
  assert.equal(shrinkOut.applied, true);
  assert.equal(shrinkOut.reset, undefined);
  assert.equal(findSectionDoc(s1.yDoc, "b1"), b1ElBefore);
  assert.equal(findSectionDoc(s1.yDoc, "ro-tail"), null);
  assert.equal(findSectionDoc(s1.yDoc, "b-new"), null);
  assert.deepEqual(closed.map((c) => c.code), [4003]);
  // Reordering surviving sections (e.g., move:) reconciles in-place without 4009 or replacing section identities.
  await s1.applyExternalSync({
    authorLabel: "codex",
    head: {
      ...baseHead,
      contentRevision: 10,
      blocks: [baseHead.blocks[0], { blockId: "b2", start: 7, end: 11, entityVersion: 1, editable: true, hasAttachments: false }],
      sections: [{ blockId: "b1", body: "* Old", editable: true }, { blockId: "b2", body: "Two", editable: true }],
    },
  });
  const b2ElBefore = findSectionDoc(s1.yDoc, "b2");
  const reorderOut = await s1.applyExternalSync({
    authorLabel: "codex",
    head: {
      ...baseHead,
      contentRevision: 11,
      blocks: [{ blockId: "b2", start: 0, end: 3, entityVersion: 1, editable: true, hasAttachments: false }, baseHead.blocks[0]],
      sections: [{ blockId: "b2", body: "Two", editable: true }, { blockId: "b1", body: "* Old updated", editable: true }],
    },
  });
  assert.equal(reorderOut.applied, true);
  assert.equal(findSectionDoc(s1.yDoc, "b1"), b1ElBefore);
  assert.equal(findSectionDoc(s1.yDoc, "b2"), b2ElBefore);
  assert.deepEqual(s1.currentHead.sections.map((sec) => sec.blockId), ["b2", "b1"]);
  assert.equal(readShardFragment(findSectionDoc(s1.yDoc, "b1")).trim(), "- Old updated");
  assert.deepEqual(closed.map((c) => c.code), [4003]);

  // 2) Two editors saving one shared draft without executing the peer's unfinished launch.
  const blocks2 = ["a", "b"].map((blockId, idx) => ({ blockId, start: idx * 3, end: idx * 3 + 1, entityVersion: 1, editable: true, hasAttachments: false }));
  const head2 = { contentRevision: 4, hasOlder: false, blocks: blocks2, windowToken: { contentRevision: 4, firstBlockId: "a", lastBlockId: "b", totalChars: 4 }, sections: blocks2.map(({ blockId }) => ({ blockId, body: blockId, editable: true, entityVersion: 1 })) };
  const replies2 = []; const writes2 = [];
  const s2 = new ChannelDocumentSession({
    channelId: "shared", windowScopeHash: await computeChannelDocumentWindowScopeHash(["a", "b"]),
    loadHead: async () => head2,
    commitChanges: async (input) => {
      writes2.push(input);
      return { ...head2, contentRevision: 5, windowToken: { ...head2.windowToken, contentRevision: 5 }, sections: input.edits.map((e) => ({ blockId: e.blockId, body: e.nextBody, editable: true, entityVersion: 2 })), updatedBlocks: [], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
    },
    send: (id, data) => { const n = decodeNotice(data); if (n) replies2.push({ id, ...n }); },
    broadcast() {}, close() {},
  });
  t.after(() => s2.destroy());
  for (const id of ["a", "b", "observer"]) await s2.connect({ id, principal: { kind: "user", id, label: id }, canEdit: true, canAppend: true });
  await editSection(s2, "a", [["a", "A @antigravity:37"]]);
  await editSection(s2, "b", [["b", "B @codex"]]);
  const save2 = (id, opId, opts = {}) => s2.receive(id, encodeFlush({ mode: "edit", reason: "pause", opId, expectedContentRevision: 4, ...opts }));
  await Promise.all([save2("a", "first"), save2("b", "second")]);
  assert.deepEqual(writes2[0].edits.map((e) => e.nextBody), ["A @antigravity:37", "B"]);
  assert.equal(replies2.at(-1).opId, "second");
  assert.equal(replies2.at(-1).type, "committed");
  await s2.receive("observer", encodeFlush({ mode: "append", blockId: "a", opId: "bad" }));
  assert.equal(replies2.at(-1).outcome, "rejected");
  await save2("observer", "unrelated");
  assert.equal(replies2.at(-1).code, "revision_conflict");
  await save2("a", "append", { mode: "append", launch: true });
  assert.equal(replies2.at(-1).code, "revision_conflict");
  await editSection(s2, "a", [["a", "C"]]);
  await save2("b", "stale");
  assert.equal(replies2.at(-1).code, "revision_conflict");
  assert.equal(writes2.length, 1);

  // 3) Stale commit reconciliation: lineage_reset on block change vs retry on same block set.
  const staleHead = { contentRevision: 10, hasOlder: false, windowToken: { contentRevision: 10, firstBlockId: "b1", lastBlockId: "b1", totalChars: 5 }, blocks: [{ blockId: "b1", start: 0, end: 5, entityVersion: 1, editable: true, hasAttachments: false }], sections: [{ blockId: "b1", body: "Hello", editable: true, entityVersion: 1 }] };
  const runStale = async ({ channelId, freshHead, tailText, flushPayload, acceptSecond }) => {
    const attempts = []; const s = []; const b = []; const cl = []; let loads = 0;
    const sess = new ChannelDocumentSession({
      channelId, windowScopeHash: await computeChannelDocumentWindowScopeHash(["b1"]),
      loadHead: async () => (++loads === 1 ? staleHead : freshHead),
      commitChanges: async (input) => {
        attempts.push(input);
        if (acceptSecond && attempts.length === 2) {
          const added = { blockId: "new", body: input.tailAppendText, editable: true, entityVersion: 1 };
          return { ...freshHead, contentRevision: 12, windowToken: { ...freshHead.windowToken, contentRevision: 12 }, appendedBlockId: "new", sections: [...freshHead.sections, added], blocks: [...freshHead.blocks, added], updatedBlocks: [added], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
        }
        throw new DocumentFlushRejected("revision_conflict", "Document revision changed");
      },
      send: (id, data) => { const n = decodeNotice(data); if (n) s.push({ id, ...n }); },
      broadcast: (data) => { const n = decodeNotice(data); if (n) b.push(n); },
      close: (id, code, reason) => cl.push({ id, code, reason }),
    });
    t.after(() => sess.destroy());
    await sess.connect({ id: "c", principal: { kind: "user", id: "u1", label: "Alice" }, canEdit: true, canAppend: true });
    await editSection(sess, "c", [[CHANNEL_DOC_YJS_TAIL_BLOCK_ID, tailText]]);
    await sess.receive("c", encodeFlush(flushPayload));
    return { sess, s, b, cl, attempts };
  };
  const c1 = await runStale({
    channelId: "ch-stale-1", tailText: "My follow-up", flushPayload: { mode: "append", reason: "shortcut", opId: "op-1", expectedContentRevision: 10, launch: true, wait: true },
    freshHead: { contentRevision: 11, hasOlder: false, windowToken: { contentRevision: 11, firstBlockId: "b1", lastBlockId: "b2", totalChars: 13 }, blocks: [...staleHead.blocks, { blockId: "b2", start: 7, end: 13, entityVersion: 1, editable: false, hasAttachments: false }], sections: [{ blockId: "b1", body: "Hello", editable: true, entityVersion: 1 }, { blockId: "b2", body: "Agent!", editable: false, entityVersion: 1 }] },
  });
  assert.equal(c1.cl.length, 0);
  assert.equal(c1.attempts.length, 1);
  assert.equal(c1.s.find((n) => n.opId === "op-1")?.code, "revision_conflict");
  assert.equal(readShardFragment(findSectionDoc(c1.sess.yDoc, "b2")).trim(), "Agent!");

  const sameSetHead = { contentRevision: 11, hasOlder: false, windowToken: { contentRevision: 11, firstBlockId: "b1", lastBlockId: "b1", totalChars: 11 }, blocks: [{ blockId: "b1", start: 0, end: 11, entityVersion: 2, editable: true, hasAttachments: false }], sections: [{ blockId: "b1", body: "Hello world", editable: true, entityVersion: 2 }] };
  const c2 = await runStale({ channelId: "ch-stale-2", tailText: "Tail text", flushPayload: { mode: "append", reason: "pause", opId: "op-2", expectedContentRevision: 10 }, freshHead: sameSetHead });
  assert.equal(c2.cl.length, 0);
  assert.equal(c2.b.find((n) => n.type === "external_sync")?.contentRevision, 11);
  assert.equal(c2.attempts.length, 2);

  const c3 = await runStale({ channelId: "ch-stale-3", tailText: "Frozen", flushPayload: { mode: "append", opId: "op-3", expectedContentRevision: 10, launch: true, wait: true }, freshHead: sameSetHead, acceptSecond: true });
  assert.deepEqual(c3.attempts.map((a) => [a.opId, a.expectedContentRevision, a.tailAppendText, a.launch, a.wait]), [["op-3", 10, "Frozen", true, true], ["op-3", 11, "Frozen", true, true]]);
  assert.deepEqual(c3.s.filter((n) => n.opId).map((n) => n.type), ["committed"]);

  // 4) Removing recalled section from Y.Doc keeps remaining sections editable.
  const sentDel = [];
  const delHead = { contentRevision: 3, hasOlder: false, windowToken: { contentRevision: 3, firstBlockId: "a", lastBlockId: "b", totalChars: 4 }, blocks: [{ blockId: "a", start: 0, end: 1, entityVersion: 1, editable: true, hasAttachments: false }, { blockId: "b", start: 3, end: 4, entityVersion: 1, editable: true, hasAttachments: false }], sections: [{ blockId: "a", body: "a", editable: true, entityVersion: 1 }, { blockId: "b", body: "b", editable: true, entityVersion: 1 }] };
  const sDel = new ChannelDocumentSession({
    channelId: "ch-delete", windowScopeHash: await computeChannelDocumentWindowScopeHash(["a", "b"]),
    loadHead: async () => delHead,
    commitChanges: async () => ({ contentRevision: 4, windowToken: { contentRevision: 4, firstBlockId: "b", lastBlockId: "b", totalChars: 1 }, blocks: [delHead.blocks[1]], sections: [delHead.sections[1]], updatedBlocks: [], removedBlockIds: ["a"], evictBlockIds: ["a"], editedAt: new Date().toISOString() }),
    send: (id, data) => { const n = decodeNotice(data); if (n) sentDel.push({ id, ...n }); },
    broadcast() {}, close() {},
  });
  t.after(() => sDel.destroy());
  await sDel.connect({ id: "c1", principal: { kind: "user", id: "u1", label: "Alice" }, canEdit: true, canAppend: true });
  await editSection(sDel, "c1", [["a", ""]]);
  await sDel.receive("c1", encodeFlush({ mode: "edit", reason: "blur", opId: "del-a", expectedContentRevision: 3 }));
  assert.equal(findSectionDoc(sDel.yDoc, "a"), null);
  await editSection(sDel, "c1", [["b", "b-updated"]]);
  assert.equal(sentDel.some((n) => n.type === "error"), false);
  assert.equal(readShardFragment(findSectionDoc(sDel.yDoc, "b")).trim(), "b-updated");

  // 5) Rejected or committed edit cannot consume a queued append or repeat it on disconnect.
  for (const result of ["rejected", "committed"]) {
    const sec = (blockId, body) => ({ blockId, editable: true, entityVersion: 1, body });
    const snap = (contentRevision, sections) => ({ contentRevision, hasOlder: false, sections, windowToken: { contentRevision }, blocks: sections.map(({ body: _b, ...blk }) => blk) });
    let stored = snap(1, [sec("a", "original")]);
    const replies = []; const writes = [];
    const sess = new ChannelDocumentSession({
      channelId: "flow", windowScopeHash: await computeChannelDocumentWindowScopeHash(["a"]),
      loadHead: async () => stored,
      commitChanges: async (input) => {
        if (input.opId === "uncertain") throw Object.assign(new Error("lost response"), { code: "revision_conflict" });
        writes.push(input);
        if (input.opId === "A") {
          if (result === "rejected") throw new DocumentFlushRejected("document_readonly", "Cannot edit");
          const saved = sec("a", input.edits[0].nextBody);
          stored = snap(2, [saved]);
          return { ...stored, updatedBlocks: [saved], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
        }
        assert.equal(input.expectedContentRevision, stored.contentRevision);
        const added = sec("b", input.tailAppendText);
        stored = snap(stored.contentRevision, [...stored.sections, added]);
        return { ...stored, appendedBlockId: "b", updatedBlocks: [added], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
      },
      send: (_, data) => { const n = decodeNotice(data); if (n) replies.push(n); },
      broadcast() {}, close() {},
    });
    t.after(() => sess.destroy());
    const user = { id: "socket", principal: { kind: "user", id: "alice", label: "A" }, canEdit: true, canAppend: true };
    await sess.connect(user);
    await editSection(sess, user.id, [["a", "unsaved"], ["", "append"]]);
    const submit = (mode, opId) => sess.receive(user.id, encodeFlush({ mode, opId, expectedContentRevision: 1 }));
    await Promise.all([submit("edit", "A"), submit("append", "B"), submit("append", "stale-tail")]);
    assert.deepEqual(writes.map((w) => [w.opId, w.edits.length, w.tailAppendText]), [["A", 1, undefined], ["B", 0, "append"]]);
    assert.deepEqual(replies.slice(1).map((n) => [n.opId, n.outcome ?? n.type]), [["A", result], ["B", "committed"], ["stale-tail", "rejected"]]);
    await editSection(sess, user.id, [["a", "later"]]);
    await sess.receive(user.id, encodeFlush({ mode: "edit", blockId: "a", expectedContentRevision: stored.contentRevision, opId: "uncertain" }));
    assert.equal(replies.at(-1).outcome, "unknown");
    await sess.disconnect(user.id);
    assert.equal(writes.length, 2);
    await sess.connect(user);
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "a")), result === "committed" ? "unsaved" : "original");
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b")), "append");
  }

  // 6 & 7) Scoped block edits auto-merge across stale revisions, pure same-revision Agent appends, and mid-doc inserts.
  const makeRetrySession = async ({ channelId, initial, onConflictHead, conflictCode, conflictMsg, makeCommittedSections }) => {
    let current = initial;
    const replies = []; const closedList = []; const writes = []; let loadCalls = 0;
    const sess = new ChannelDocumentSession({
      channelId,
      windowScopeHash: await computeChannelDocumentWindowScopeHash(initial.sections.map((s) => s.blockId)),
      loadHead: async () => (++loadCalls === 1 ? current : onConflictHead),
      commitChanges: async (input) => {
        writes.push(input);
        if (writes.length === 1) {
          current = onConflictHead;
          throw new DocumentFlushRejected(conflictCode, conflictMsg);
        }
        current = makeCommittedSections(current.contentRevision + 1, input.edits[0].nextBody);
        return { ...current, updatedBlocks: [current.sections[0]], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
      },
      send: (_, data) => { const n = decodeNotice(data); if (n) replies.push(n); },
      broadcast() {},
      close: (id, code, reason) => closedList.push({ id, code, reason }),
    });
    t.after(() => sess.destroy());
    return { sess, replies, closedList, writes };
  };
  const makeSec = (blockId, body, editable = true, entityVersion = 1) => ({ blockId, editable, entityVersion, body });
  const makeSnap = (contentRevision, sections) => ({
    contentRevision, hasOlder: false, sections,
    windowToken: { contentRevision, firstBlockId: sections[0].blockId, lastBlockId: sections.at(-1).blockId, totalChars: sections.map((s) => s.body).join("\n\n").length },
    blocks: sections.map(({ body: _b, ...blk }) => ({ ...blk, start: 0, end: 5, hasAttachments: false })),
  });

  {
    const { sess, replies, writes } = await makeRetrySession({
      channelId: "ch-automerge",
      initial: makeSnap(10, [makeSec("b1", "Alpha\n\nBeta", true, 1), makeSec("b2", "Peer", true, 1)]),
      onConflictHead: makeSnap(11, [makeSec("b1", "Alpha\n\nBeta peer", true, 2), makeSec("b2", "Peer", true, 1)]),
      conflictCode: "revision_conflict",
      conflictMsg: "stale revision",
      makeCommittedSections: (rev, body) => makeSnap(rev, [makeSec("b1", body, true, 3), makeSec("b2", "Peer", true, 1)]),
    });
    const user = { id: "u", principal: { kind: "user", id: "u1", label: "Alice" }, canEdit: true, canAppend: true };
    await sess.connect(user);
    await editSection(sess, user.id, [["b1", "Alpha local\n\nBeta"]]);
    // Stale expectedContentRevision (8 < 10) on scoped block edit + PG revision_conflict auto-merges with freshAfterPeer.
    await sess.receive(user.id, encodeFlush({ mode: "edit", blockId: "b1", reason: "pause", opId: "op-merge", expectedContentRevision: 8 }));
    assert.equal(writes.length, 2);
    assert.equal(writes[1].expectedContentRevision, 11);
    assert.equal(writes[1].edits[0].nextBody, "Alpha local\n\nBeta peer");
    assert.equal(replies.at(-1)?.type, "committed");
    assert.equal(replies.at(-1)?.opId, "op-merge");

    // Already-converged scoped block edit with stale expectedContentRevision resolves as committed (covered) without 409.
    await sess.receive(user.id, encodeFlush({ mode: "edit", blockId: "b1", reason: "pause", opId: "op-covered", expectedContentRevision: 8 }));
    assert.equal(writes.length, 2);
    assert.equal(replies.at(-1)?.type, "committed");
    assert.equal(replies.at(-1)?.opId, "op-covered");
  }

  {
    const { sess, replies, closedList: closed7, writes } = await makeRetrySession({
      channelId: "ch-agent-concurrent",
      initial: makeSnap(20, [makeSec("b1", "# How xMatrixcds", true, 1)]),
      onConflictHead: makeSnap(20, [makeSec("b1", "# How xMatrixcds", true, 1), makeSec("agent-1", "Agent working...", false, 1)]),
      conflictCode: "window_mismatch",
      conflictMsg: "Window changed by pure append",
      makeCommittedSections: (rev, body) => makeSnap(rev, [makeSec("b1", body, true, 2), makeSec("agent-1", "Agent working...", false, 1)]),
    });
    const user = { id: "human", principal: { kind: "user", id: "u1", label: "Daniel" }, canEdit: true, canAppend: true };
    await sess.connect(user);
    const titleDocEl = findSectionDoc(sess.yDoc, "b1");

    // Human deletes "cds" from title while Agent concurrently appends agent-1 at the same revision.
    await editSection(sess, user.id, [["b1", "# How xMatrix"]]);
    await sess.receive(user.id, encodeFlush({ mode: "edit", blockId: "b1", reason: "pause", opId: "op-title-del", expectedContentRevision: 20 }));
    assert.equal(closed7.length, 0);
    assert.equal(findSectionDoc(sess.yDoc, "b1"), titleDocEl);
    assert.equal(writes.length, 2);
    assert.equal(writes[1].edits[0].nextBody, "# How xMatrix");
    assert.equal(replies.at(-1)?.type, "committed");
    assert.equal(replies.at(-1)?.opId, "op-title-del");
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "agent-1")).trim(), "Agent working...");

    // Agent inserts a mid-doc block and edits agent-1; human continues editing title without disconnect.
    await editSection(sess, user.id, [["b1", "# How xMatrix Works"]]);
    const midSync = await sess.applyExternalSync({
      authorLabel: "antigravity:2",
      head: makeSnap(22, [
        makeSec("b1", "# How xMatrix", true, 2),
        makeSec("agent-mid", "Mid note", false, 1),
        makeSec("agent-1", "Agent finished.", false, 2),
      ]),
    });
    assert.equal(midSync.applied, true);
    assert.equal(midSync.reset, undefined);
    assert.equal(closed7.length, 0);
    assert.equal(findSectionDoc(sess.yDoc, "b1"), titleDocEl);
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b1")).trim(), "# How xMatrix Works");
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "agent-mid")).trim(), "Mid note");
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "agent-1")).trim(), "Agent finished.");

    // A second client connecting with an even newer prefetchedHead (reordered + appended block) reconciles in place without 4009.
    await sess.connect(
      { id: "peer", principal: { kind: "user", id: "u2", label: "Bob" }, canEdit: true, canAppend: true },
      makeSnap(23, [
        makeSec("agent-1", "Agent finished.", false, 2),
        makeSec("b1", "# How xMatrix", true, 2),
        makeSec("agent-mid", "Mid note", false, 1),
        makeSec("agent-2", "Follow-up", false, 1),
      ]),
    );
    assert.equal(closed7.length, 0);
    assert.equal(sess.hasClient("peer"), true);
    assert.equal(findSectionDoc(sess.yDoc, "b1"), titleDocEl);
    assert.deepEqual(sess.currentHead.sections.map((sec) => sec.blockId), ["agent-1", "b1", "agent-mid", "agent-2"]);
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "agent-2")).trim(), "Follow-up");
  }

  // 8) CRDT desync (pendingStructs, deleted/evicted section, sliding-window tail append)
  // never masquerades as 4003 forbidden; true readonly/viewer violations remain 4003 forbidden.
  {
    const mkSec = (blockId, body, editable = true, entityVersion = 1) => ({ blockId, editable, entityVersion, body });
    const mkSnap = (contentRevision, sections) => ({
      contentRevision, hasOlder: false, sections,
      windowToken: { contentRevision, firstBlockId: sections[0]?.blockId ?? null, lastBlockId: sections.at(-1)?.blockId ?? null, totalChars: sections.map((s) => s.body).join("\n\n").length },
      blocks: sections.map(({ body: _b, ...blk }) => ({ ...blk, start: 0, end: 5, hasAttachments: false })),
    });
    const sentFrames = [];
    const closedFrames = [];
    const initial = mkSnap(1, [mkSec("b1", "Alpha"), mkSec("b2", "Beta"), mkSec("ro", "Card", false)]);
    const sess = new ChannelDocumentSession({
      channelId: "ch-auth-sep",
      windowScopeHash: await computeChannelDocumentWindowScopeHash(["b1", "b2", "ro"]),
      loadHead: async () => initial,
      commitChanges: async (input) => {
        // Simulate a sliding window on tail append: b1 rolls off the front while b-new is appended.
        const next = mkSnap(2, [mkSec("b2", "Beta"), mkSec("ro", "Card", false), mkSec("b-new", input.tailAppendText)]);
        return { ...next, appendedBlockId: "b-new", updatedBlocks: [next.sections[2]], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
      },
      send: (id, data) => sentFrames.push({ id, data, notice: decodeNotice(data) }),
      broadcast() {},
      close: (id, code, reason) => closedFrames.push({ id, code, reason }),
    });
    t.after(() => sess.destroy());
    const writer = { id: "w1", principal: { kind: "user", id: "u1", label: "Daniel" }, canEdit: true, canAppend: true };
    const viewer = { id: "v1", principal: { kind: "user", id: "u2", label: "Viewer" }, canEdit: false, canAppend: false };
    await sess.connect(writer);
    await sess.connect(viewer);

    // Viewer empty SyncStep2 handshake is allowed; non-empty edit is 4003 forbidden.
    const viewerDoc = syncClientDoc(sess);
    t.after(() => viewerDoc.destroy());
    const emptyStep2 = encoding.createEncoder();
    encoding.writeVarUint(emptyStep2, CHANNEL_DOC_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep2(emptyStep2, viewerDoc, Y.encodeStateVector(sess.yDoc));
    await sess.receive("v1", encoding.toUint8Array(emptyStep2));
    assert.equal(sess.hasClient("v1"), true);
    await editSection(sess, "v1", [["b1", "Viewer tamper"]]);
    assert.equal(sess.hasClient("v1"), false);
    assert.equal(closedFrames.at(-1)?.code, 4003);

    // Out-of-order client update (pendingStructs) triggers SyncStep1 resync without closing or sending forbidden,
    // and heals cleanly once the client replies with SyncStep2.
    const clientDoc = syncClientDoc(sess);
    t.after(() => clientDoc.destroy());
    writeShardFragment(findSectionDoc(clientDoc, ""), "有病啊，从来都不需要");
    const sv1 = Y.encodeStateVector(clientDoc);
    const tailDoc = findSectionDoc(clientDoc, "");
    clientDoc.transact(() => {
      const p = tailDoc.get(0);
      const t = p.get(0);
      t.insert(t.length, "sho");
    });
    const gapUpdate = Y.encodeStateAsUpdate(clientDoc, sv1);
    const gapFrame = encoding.createEncoder();
    encoding.writeVarUint(gapFrame, CHANNEL_DOC_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(gapFrame, gapUpdate);
    const sentBeforeGap = sentFrames.length;
    const closedBeforeGap = closedFrames.length;
    await sess.receive("w1", encoding.toUint8Array(gapFrame));
    assert.equal(sess.hasClient("w1"), true);
    assert.equal(closedFrames.length, closedBeforeGap);
    const resyncFrame = sentFrames.slice(sentBeforeGap).find((f) => f.id === "w1" && !f.notice);
    assert.ok(resyncFrame, "server must send SyncStep1 to heal pendingStructs");
    const resyncDec = decoding.createDecoder(resyncFrame.data);
    assert.equal(decoding.readVarUint(resyncDec), CHANNEL_DOC_YJS_MSG_SYNC);
    const replyEnc = encoding.createEncoder();
    encoding.writeVarUint(replyEnc, CHANNEL_DOC_YJS_MSG_SYNC);
    syncProtocol.readSyncMessage(resyncDec, replyEnc, clientDoc, "server");
    await sess.receive("w1", encoding.toUint8Array(replyEnc));
    assert.equal(sess.hasClient("w1"), true);
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "")).trim(), "有病啊，从来都不需要sho");

    // Sliding-window tail append prunes rolled-off b1 atomically so root.length === sections.length + 1
    // and subsequent typing into the newly promoted block succeeds without 4003.
    await sess.receive("w1", encodeFlush({ mode: "append", reason: "pause", opId: "op-slide", expectedContentRevision: 1 }));
    assert.equal(findSectionDoc(sess.yDoc, "b1"), null);
    assert.equal(sess.yDoc.getXmlFragment("prosemirror").length, sess.currentHead.sections.length + 1);
    await editSection(sess, "w1", [["b-new", "有病啊，从来都不需要show"]]);
    assert.equal(sess.hasClient("w1"), true);
    assert.equal(closedFrames.length, closedBeforeGap);
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b-new")).trim(), "有病啊，从来都不需要show");

    // In-flight edit targeting a section concurrently deleted from the window merges harmlessly into
    // the Yjs tombstone without disconnecting the writer or emitting 4003 forbidden.
    const staleClient = syncClientDoc(sess);
    t.after(() => staleClient.destroy());
    await sess.applyExternalSync({
      authorLabel: "agent",
      head: mkSnap(3, [mkSec("ro", "Card", false), mkSec("b-new", "有病啊，从来都不需要show")]),
    });
    const staleSv = Y.encodeStateVector(staleClient);
    writeShardFragment(findSectionDoc(staleClient, "b2"), "Edited deleted section");
    const staleFrame = encoding.createEncoder();
    encoding.writeVarUint(staleFrame, CHANNEL_DOC_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(staleFrame, Y.encodeStateAsUpdate(staleClient, staleSv));
    await sess.receive("w1", encoding.toUint8Array(staleFrame));
    assert.equal(sess.hasClient("w1"), true);
    assert.equal(findSectionDoc(sess.yDoc, "b2"), null);
    assert.equal(closedFrames.length, closedBeforeGap);

    // Structural root mutation (non-permission CRDT divergence) closes with 4009 lineage_reset, NEVER 4003 forbidden.
    const strayClient = syncClientDoc(sess);
    t.after(() => strayClient.destroy());
    const straySv = Y.encodeStateVector(strayClient);
    strayClient.transact(() => {
      const stray = new Y.XmlElement("section");
      stray.setAttribute("blockId", "ghost");
      strayClient.getXmlFragment("prosemirror").insert(0, [stray]);
    });
    const strayFrame = encoding.createEncoder();
    encoding.writeVarUint(strayFrame, CHANNEL_DOC_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(strayFrame, Y.encodeStateAsUpdate(strayClient, straySv));
    await sess.receive("w1", encoding.toUint8Array(strayFrame));
    assert.equal(sess.hasClient("w1"), false);
    assert.equal(closedFrames.at(-1)?.code, 4009);
    assert.deepEqual(sentFrames.at(-1)?.notice, { type: "closed", reason: "lineage_reset" });

    // Bounded pendingStructs resync cap escalates to 4009 lineage_reset (never 4003 forbidden).
    const w2 = { id: "w2", principal: { kind: "user", id: "u1", label: "Daniel" }, canEdit: true, canAppend: true };
    await sess.connect(w2);
    const badGapDoc = syncClientDoc(sess);
    t.after(() => badGapDoc.destroy());
    writeShardFragment(findSectionDoc(badGapDoc, ""), "part1");
    const badSv = Y.encodeStateVector(badGapDoc);
    findSectionDoc(badGapDoc, "").get(0).get(0).insert(5, "part2");
    const badGapFrame = encoding.createEncoder();
    encoding.writeVarUint(badGapFrame, CHANNEL_DOC_YJS_MSG_SYNC);
    syncProtocol.writeUpdate(badGapFrame, Y.encodeStateAsUpdate(badGapDoc, badSv));
    const badBytes = encoding.toUint8Array(badGapFrame);
    for (let i = 0; i < 3; i += 1) {
      await sess.receive("w2", badBytes);
      assert.equal(sess.hasClient("w2"), true);
    }
    await sess.receive("w2", badBytes);
    assert.equal(sess.hasClient("w2"), false);
    assert.equal(closedFrames.at(-1)?.code, 4009);
    assert.deepEqual(sentFrames.at(-1)?.notice, { type: "closed", reason: "lineage_reset" });
  }

  // 9) CRDT always merges and never deletes live half-typed text across serialized external syncs,
  // same-revision stale snapshots, and multi-line concurrent edits.
  {
    const mkSec = (blockId, body, editable = true, entityVersion = 1) => ({ blockId, editable, entityVersion, body });
    const mkSnap = (contentRevision, sections) => ({
      contentRevision, hasOlder: false, sections,
      windowToken: { contentRevision, firstBlockId: sections[0]?.blockId ?? null, lastBlockId: sections.at(-1)?.blockId ?? null, totalChars: sections.map((s) => s.body).join("\n\n").length },
      blocks: sections.map(({ body: _b, ...blk }) => ({ ...blk, start: 0, end: 5, hasAttachments: false })),
    });
    let releaseCommit;
    const commitEntered = new Promise((resolve) => {
      releaseCommit = resolve;
    });
    let finishCommit;
    const commitGate = new Promise((resolve) => {
      finishCommit = resolve;
    });
    const initial = mkSnap(10, [mkSec("b1", "现在")]);
    const sess = new ChannelDocumentSession({
      channelId: "ch-crdt-merge",
      windowScopeHash: await computeChannelDocumentWindowScopeHash(["b1"]),
      loadHead: async () => initial,
      commitChanges: async (input) => {
        releaseCommit();
        await commitGate;
        if (input.tailAppendText) {
          const next = mkSnap(10, [mkSec("b1", "现在又出现"), mkSec("b-tail", input.tailAppendText)]);
          return { ...next, appendedBlockId: "b-tail", updatedBlocks: [next.sections[1]], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
        }
        const next = mkSnap(11, [mkSec("b1", input.edits[0].nextBody, true, 2)]);
        return { ...next, updatedBlocks: [next.sections[0]], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
      },
      send() {},
      broadcast() {},
      close() {},
    });
    t.after(() => sess.destroy());
    const writer = { id: "w1", principal: { kind: "user", id: "u1", label: "Daniel" }, canEdit: true, canAppend: true };
    await sess.connect(writer);

    // User types "现在有" -> auto-flush starts -> while commitChanges is in flight, user fixes typo to "现在又出现打字"
    // and an external_sync carrying the just-flushed snapshot arrives. Serialization ensures applyExternalSync waits
    // until runFlush finishes (so head is rev 11, not stale rev 10), keeping "现在又出现打字" intact without corruption.
    await editSection(sess, "w1", [["b1", "现在有"]]);
    const flushPromise = sess.receive("w1", encodeFlush({ mode: "edit", blockId: "b1", reason: "pause", opId: "op-typo", expectedContentRevision: 10 }));
    await commitEntered;
    await editSection(sess, "w1", [["b1", "现在又出现打字"]]);
    const concurrentSync = sess.applyExternalSync({
      authorLabel: "external",
      head: mkSnap(11, [mkSec("b1", "现在有", true, 2)]),
    });
    finishCommit();
    await flushPromise;
    await concurrentSync;
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b1")).trim(), "现在又出现打字");

    // Same-revision tail append followed by a stale same-revision external_sync or prefetchedHead connect
    // missing the newly appended block MUST be a no-op and never delete the live appended block.
    const sameRevHead = mkSnap(11, [mkSec("b1", "现在又出现打字", true, 2), mkSec("b-live", "正在打字到一半", true, 1)]);
    await sess.applyExternalSync({ authorLabel: "append", head: sameRevHead });
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b-live")).trim(), "正在打字到一半");
    const staleSync = await sess.applyExternalSync({
      authorLabel: "stale-reader",
      head: mkSnap(11, [mkSec("b1", "现在又出现打字", true, 2)]),
    });
    assert.equal(staleSync.applied, false);
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b-live")).trim(), "正在打字到一半");
    await sess.connect(
      { id: "w2", principal: { kind: "user", id: "u2", label: "Tab2" }, canEdit: true, canAppend: true },
      mkSnap(11, [mkSec("b1", "现在又出现打字", true, 2)]),
    );
    assert.equal(readShardFragment(findSectionDoc(sess.yDoc, "b-live")).trim(), "正在打字到一半");

    // Multi-line external sync merges incoming edit with concurrent local typing on another line cleanly.
    await sess.applyExternalSync({
      authorLabel: "base",
      head: mkSnap(12, [mkSec("b1", "第一行\n\n第二行", true, 3), mkSec("b-live", "正在打字到一半", true, 1)]),
    });
    await editSection(sess, "w1", [["b1", "第一行\n\n第二行本地继续打字"]]);
    const multiMerge = await sess.applyExternalSync({
      authorLabel: "peer",
      head: mkSnap(13, [mkSec("b1", "第一行远端改\n\n第二行", true, 4), mkSec("b-live", "正在打字到一半", true, 1)]),
    });
    assert.equal(multiMerge.applied, true);
    const mergedText = readShardFragment(findSectionDoc(sess.yDoc, "b1"));
    assert.equal(mergedText.includes("第一行远端改") && mergedText.includes("第二行本地继续打字"), true);
  }
});

test("ChannelDocumentDoHost access outages/revocation and buildChannelDocumentHistory + agentRun routes", async () => {
  const doChunkedStorage = await import("../src/do-chunked-storage.ts");
  const { ChannelDocumentDoHost } = await loadCommonJsSourceModule(
    new URL("../src/channel-document-do-host.ts", import.meta.url),
    (name) => {
      if (name === "./do-chunked-storage") return doChunkedStorage;
      if (name === "./channel-document-session") return { ChannelDocumentSession: class { hasClient() { return true; } } };
      if (name === "./postgres-message-authority") return { channelDocumentSessionAccess: async (env) => env.read(), postgresMessageFailure: (err) => ({ status: err.status ?? 500 }) };
      return {};
    },
  );
  const attachment = { kind: "channel-doc", connectionId: "one", principal: { id: "alice" }, channelId: "flow", windowScopeHash: "scope", canEdit: true, canAppend: true };
  for (const [read, expected, status] of [
    [() => { throw new Error("database unavailable"); }, 1013, 503],
    [() => { throw Object.assign(new Error("missing"), { status: 404 }); }, 4003, 403],
    [() => ({ canRead: false, canWrite: true }), 4003, 403],
    [() => ({ canRead: true, canWrite: false }), 4003, 403],
    [() => ({ canRead: true, canWrite: true }), "pong"],
  ]) {
    const events = [];
    const socket = { deserializeAttachment: () => attachment, send: (t) => events.push(t), close: (c) => events.push(c) };
    const host = new ChannelDocumentDoHost({ getWebSockets: () => [socket] }, { read });
    await host.onRequest(new Request("https://session/internal/channel-doc/ticket", { method: "POST", body: JSON.stringify({ ...attachment, ticket: "one" }) }));
    await host.onSocketMessage(socket, "ping");
    assert.deepEqual(events, [expected]);
    await host.revalidate();
    if (status) {
      assert.deepEqual(events, [expected, expected]);
      assert.equal((await host.onRequest(new Request("https://session/ws-channel-doc", { headers: { upgrade: "websocket", "x-xmatrix-channel-doc-ticket": "one" } }))).status, status);
    } else {
      assert.deepEqual(events, ["pong"]);
    }
  }

  const hist = buildChannelDocumentHistory([
    { messageId: "m1", sequence: 1, position: "a0", body: "# Architecture\n\nUpdated paragraph.", sentAt: "2026-12-09T08:00:00.000Z", editedAt: "2026-12-09T08:05:00.000Z", entityVersion: 2, from: { kind: "user", id: "u1", name: "Daniel" } },
    { messageId: "m2", sequence: 2, position: "a1", body: "Second block by Agent.", sentAt: "2026-12-09T08:02:00.000Z", from: { kind: "agent", id: "a1", name: "antigravity", instanceId: "ch:1" } },
    { messageId: "m-recalled", sequence: 3, position: "a2", body: "Removed block", recalledAt: "2026-12-09T08:03:00.000Z", sentAt: "2026-12-09T08:01:00.000Z", from: { kind: "user", id: "u1", name: "Daniel" } },
  ], new Map([["m1", [
    { revision: 1, kind: "create", body: "# Architecture\n\nInitial draft.", authors: [{ kind: "user", id: "u1", label: "Daniel" }], createdAt: "2026-12-09T08:00:00.000Z" },
    { revision: 2, kind: "edit", body: "# Architecture\n\nUpdated paragraph.", authors: [{ kind: "agent", id: "a1", label: "antigravity" }], createdAt: "2026-12-09T08:05:00.000Z" },
  ]]]));
  assert.equal(hist.headRevision, 3);
  assert.deepEqual(hist.revisions.map((r) => [r.revision, r.authors[0]?.label]), [[3, "antigravity"], [2, "antigravity"], [1, "Daniel"]]);
  assert.equal(hist.snapshotBody(1)?.body, "# Architecture\n\nInitial draft.");
  assert.equal(hist.snapshotBody(2)?.body, "# Architecture\n\nInitial draft.\n\nSecond block by Agent.");
  assert.equal(hist.snapshotBody(3)?.body, "# Architecture\n\nUpdated paragraph.\n\nSecond block by Agent.");
  assert.equal(hist.snapshotBody(4), null);
  assert.equal(agentRunAllowed("GET", "/api/channels/ch-1/document/history"), true);
  assert.equal(agentRunAllowed("GET", "/api/channels/ch-1/document/revisions/2"), true);
  assert.equal(agentRunAllowed("POST", "/api/channels/ch-1/document/history"), false);
});
