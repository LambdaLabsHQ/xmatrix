"use strict";

const { installTypeScriptRequire } = require("../dashboard/typescript-require.cjs");
installTypeScriptRequire();

const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { EditorState } = require("prosemirror-state");
const { markdownToPageDoc, pageDocToMarkdown, pageSchema } = require("@xmatrix/protocol/page-document");
const { prosemirrorToYXmlFragment, undo, ySyncPlugin, ySyncPluginKey, yUndoPlugin } = require("y-prosemirror");
const Y = require("yjs");

const { createSharedYjsUndoManager } = require("../document/yjs-undo-manager");
const {
  applySelectionAiResult,
  buildPageSelectionAiTurnRequest,
  captureSelectionAiDraft,
  completionStateForDoneStopReason,
  computeSelectionAiPopoverPlacement,
  defaultTranslateTarget,
  isSelectionAiWritable,
  resolveSelectionAiTargetRange,
} = require("./page-selection-ai-model");
const { consumeDocAiTurnResponse, DocAiClientError, parseDocAiTurnSseChunk } = require("../../lib/doc-ai/doc-ai-sse");
const { SelectionToolbarPopover } = require("../ui/selection-toolbar-popover");

const ANCHOR = { left: 20, top: 40, bottom: 60, viewportTop: 120 };
const REPEATED_TEXT = "Repeated paragraph content.";

function findOccurrenceRange(doc, text, occurrenceIndex = 0) {
  let seen = 0;
  let found = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.isText && node.text) {
      let idx = node.text.indexOf(text);
      while (idx !== -1) {
        if (seen === occurrenceIndex) {
          found = { from: pos + idx, to: pos + idx + text.length };
          return false;
        }
        seen += 1;
        idx = node.text.indexOf(text, idx + 1);
      }
    }
    return true;
  });
  assert.ok(found, `expected occurrence #${occurrenceIndex} of ${JSON.stringify(text)}`);
  return found;
}

function withRepeatedYjsSelection(markdown, opts, fn) {
  const ydoc = new Y.Doc();
  const fragment = ydoc.getXmlFragment("page");
  prosemirrorToYXmlFragment(markdownToPageDoc(markdown), fragment);
  const syncPlugin = ySyncPlugin(fragment);
  const undoManager = opts.withUndo ? createSharedYjsUndoManager(fragment) : null;
  let state = EditorState.create({
    doc: markdownToPageDoc(markdown),
    schema: pageSchema,
    plugins: undoManager ? [syncPlugin, yUndoPlugin({ undoManager })] : [syncPlugin],
  });
  const fakeView = {
    get state() { return state; },
    hasFocus: () => false,
    dispatch(tr) { state = state.apply(tr); },
  };
  const pluginView = syncPlugin.spec.view(fakeView);
  ySyncPluginKey.getState(state).binding._forceRerender();
  if (undoManager) undoManager.clear();
  try {
    const second = findOccurrenceRange(state.doc, REPEATED_TEXT, 1);
    const draft = captureSelectionAiDraft(state, second.from, second.to, ANCHOR, fragment);
    assert.ok(draft && draft.crdtFrom && draft.crdtTo);
    const insertIdenticalBeforeFirst = () => {
      ydoc.transact(() => {
        const p = new Y.XmlElement("paragraph");
        p.insert(0, [new Y.XmlText(REPEATED_TEXT)]);
        fragment.insert(1, [p]);
      }, "remote-collaborator");
    };
    const dispatch = (tr) => {
      state = state.apply(tr);
      pluginView.update(fakeView, state);
      return state;
    };
    fn({ ydoc, fragment, draft, getState: () => state, dispatch, insertIdenticalBeforeFirst });
  } finally {
    pluginView.destroy();
    ydoc.destroy();
  }
}

test("captureSelectionAiDraft trims surrounding spaces and applies inline single-paragraph replace without smashing words", () => {
  const doc = markdownToPageDoc("# Title\n\nThis is a rough draft sentence for review.");
  const state = EditorState.create({ doc, schema: pageSchema });
  const rawRange = findOccurrenceRange(doc, " rough draft ");
  const draft = captureSelectionAiDraft(state, rawRange.from, rawRange.to, ANCHOR);
  assert.ok(draft);
  assert.equal(draft.selectedText, "rough draft");

  const applied = applySelectionAiResult(state, draft, "**polished**", "replace");
  assert.equal(applied.ok, true);
  assert.equal(
    pageDocToMarkdown(state.apply(applied.tr).doc).trim(),
    "# Title\n\nThis is a **polished** sentence for review.",
  );
});

test("applySelectionAiResult supports multi-block replace and insert_below", () => {
  const doc = markdownToPageDoc("# Plan\n\nFirst paragraph to expand.\n\nTail paragraph.");
  const state = EditorState.create({ doc, schema: pageSchema });
  const range = findOccurrenceRange(doc, "First paragraph to expand.");
  const draft = captureSelectionAiDraft(state, range.from, range.to, ANCHOR);
  assert.ok(draft);

  const inserted = applySelectionAiResult(state, draft, "- Point one\n- Point two", "insert_below");
  assert.equal(inserted.ok, true);
  assert.match(
    pageDocToMarkdown(state.apply(inserted.tr).doc).trim(),
    /First paragraph to expand\.\n\n- Point one\n- Point two\n\nTail paragraph\./u,
  );

  const replaced = applySelectionAiResult(state, draft, "Updated intro.\n\n- Detail A", "replace");
  assert.equal(replaced.ok, true);
  assert.match(
    pageDocToMarkdown(state.apply(replaced.tr).doc).trim(),
    /# Plan\n\nUpdated intro\.\n\n- Detail A\n\nTail paragraph\./u,
  );
});

test("Yjs CRDT anchors follow the 2nd of two identical paragraphs for BOTH replace and insert_below, and single undo preserves remote edits", () => {
  const docWithFooter = `# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\nFooter.`;

  withRepeatedYjsSelection(docWithFooter, { withUndo: true }, ({ fragment, draft, getState, dispatch, insertIdenticalBeforeFirst }) => {
    insertIdenticalBeforeFirst();
    const afterRemote = getState();
    assert.equal(afterRemote.doc.textBetween(draft.from, draft.to, "\n", "\n"), REPEATED_TEXT);

    const replaced = applySelectionAiResult(afterRemote, draft, "Rewritten second copy.", "replace", fragment);
    assert.equal(replaced.ok, true);
    assert.equal(
      pageDocToMarkdown(dispatch(replaced.tr).doc).trim(),
      `# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\nRewritten second copy.\n\nFooter.`,
    );

    assert.equal(undo(getState(), (tr) => { dispatch(tr); }), true);
    assert.equal(
      pageDocToMarkdown(getState().doc).trim(),
      `# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\nFooter.`,
    );
  });

  withRepeatedYjsSelection(docWithFooter, { withUndo: false }, ({ fragment, draft, getState, insertIdenticalBeforeFirst }) => {
    insertIdenticalBeforeFirst();
    const afterRemote = getState();
    const inserted = applySelectionAiResult(afterRemote, draft, "Inserted after original second.", "insert_below", fragment);
    assert.equal(inserted.ok, true);
    assert.equal(
      pageDocToMarkdown(afterRemote.apply(inserted.tr).doc).trim(),
      `# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\nInserted after original second.\n\nFooter.`,
    );
  });

  withRepeatedYjsSelection(`# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}`, { withUndo: false }, ({ ydoc, fragment, draft, getState }) => {
    ydoc.transact(() => {
      fragment.get(2).get(0).insert(8, " MODIFIED ");
    }, "remote-collaborator");

    const afterRemote = getState();
    for (const mode of ["replace", "insert_below"]) {
      const res = applySelectionAiResult(afterRemote, draft, "Must not clobber.", mode, fragment);
      assert.equal(res.ok, false);
      assert.equal(res.reason, "selection_changed");
    }
  });
});

test("without Yjs anchors, mutated doc relocates unique match and refuses ambiguous duplicate shifts for BOTH replace and insert_below", () => {
  const originalDoc = markdownToPageDoc("# Doc\n\nIntro line.\n\nUnique target sentence.");
  const originalState = EditorState.create({ doc: originalDoc, schema: pageSchema });
  const range = findOccurrenceRange(originalDoc, "Unique target sentence.");
  const draft = captureSelectionAiDraft(originalState, range.from, range.to, ANCHOR);
  assert.ok(draft);

  const shiftedState = EditorState.create({
    doc: markdownToPageDoc("# Doc\n\nBrand new collaborator paragraph.\n\nIntro line.\n\nUnique target sentence."),
    schema: pageSchema,
  });
  const relocated = resolveSelectionAiTargetRange(shiftedState, draft);
  assert.ok(relocated && relocated.from !== draft.from);
  const applied = applySelectionAiResult(shiftedState, draft, "Improved target sentence.", "replace");
  assert.equal(applied.ok, true);
  assert.match(pageDocToMarkdown(shiftedState.apply(applied.tr).doc), /Improved target sentence\./u);

  const dupBeforeDoc = markdownToPageDoc(`# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}`);
  const dupBeforeState = EditorState.create({ doc: dupBeforeDoc, schema: pageSchema });
  const second = findOccurrenceRange(dupBeforeDoc, REPEATED_TEXT, 1);
  const dupDraft = captureSelectionAiDraft(dupBeforeState, second.from, second.to, ANCHOR);
  assert.ok(dupDraft);

  const dupAfterDoc = markdownToPageDoc(`# Doc\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}\n\n${REPEATED_TEXT}`);
  const dupAfterState = EditorState.create({ doc: dupAfterDoc, schema: pageSchema });
  assert.equal(dupAfterDoc.textBetween(dupDraft.from, dupDraft.to, "\n", "\n"), REPEATED_TEXT);
  for (const mode of ["replace", "insert_below"]) {
    const res = applySelectionAiResult(dupAfterState, dupDraft, "Nope", mode);
    assert.equal(res.ok, false);
    assert.equal(res.reason, "selection_changed");
  }
});

test("buildPageSelectionAiTurnRequest sets billed doc_edit contract and auto-selects translation target", () => {
  assert.equal(defaultTranslateTarget("这是一段中文"), "English");
  assert.equal(defaultTranslateTarget("This is English text"), "Simplified Chinese");

  const req = buildPageSelectionAiTurnRequest({
    pageId: "page-123",
    action: "translate",
    selectedText: "Hello world",
    locale: "zh",
  });
  assert.equal(req.taskKind, "doc_edit");
  assert.equal(req.tier, "auto");
  assert.equal(req.containerKind, "page");
  assert.equal(req.pageId, "page-123");
  assert.deepEqual(req.selectionEdit, {
    action: "translate",
    selectedText: "Hello world",
    targetLocale: "Simplified Chinese",
  });
});

test("DocAiClientError, SSE completeness gate, and writable predicate block partial/stopped/truncated writes", async () => {
  const err = new DocAiClientError("ai_credits_exhausted", 402, "No credits", false);
  assert.equal(err.requiresBusinessUpgrade, true);
  assert.equal(new DocAiClientError("rate_limited", 429, "Slow down", true).requiresBusinessUpgrade, false);

  const events = [];
  let buf = 'event: delta\ndata: {"type":"delta","text":"Hel';
  buf = parseDocAiTurnSseChunk(buf, (e) => events.push(e));
  assert.equal(events.length, 0);
  buf = parseDocAiTurnSseChunk(`${buf}lo"}\n\nevent: done\ndata: {"type":"done","requestId":"r1"}\n\n`, (e) => events.push(e));
  assert.equal(buf, "");
  assert.deepEqual(events, [
    { type: "delta", text: "Hello" },
    { type: "done", requestId: "r1" },
  ]);

  // Premature EOF after start + delta with NO done event must throw stream_incomplete.
  const truncatedStream = new Response(
    new ReadableStream({
      start(controller) {
        const enc = new TextEncoder();
        controller.enqueue(enc.encode('event: start\ndata: {"type":"start","requestId":"r1"}\n\n'));
        controller.enqueue(enc.encode('event: delta\ndata: {"type":"delta","text":"Half sentence"}\n\n'));
        controller.close();
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
  await assert.rejects(
    () => consumeDocAiTurnResponse(truncatedStream, () => {}),
    (caught) => caught instanceof DocAiClientError && caught.code === "stream_incomplete",
  );

  // Only done + stopReason === "end_turn" with intact anchor allows writing to the Page.
  assert.equal(completionStateForDoneStopReason("end_turn"), "completed");
  assert.equal(completionStateForDoneStopReason("max_tokens"), "truncated_max_tokens");
  assert.equal(completionStateForDoneStopReason("budget_cap"), "truncated_budget_cap");
  assert.equal(isSelectionAiWritable({ completion: "completed", output: "Full rewrite.", selectionChanged: false }), true);
  for (const blocked of ["idle", "streaming", "stopped", "truncated_max_tokens", "truncated_budget_cap", "incomplete_stream", "error"]) {
    assert.equal(isSelectionAiWritable({ completion: blocked, output: "Partial text", selectionChanged: false }), false);
  }
  assert.equal(isSelectionAiWritable({ completion: "completed", output: "Full rewrite.", selectionChanged: true }), false);
});

test("SelectionToolbarPopover renders secondary AI action alongside Comment on desktop and mobile", () => {
  for (const mobileQuote of [undefined, "hello"]) {
    const html = renderToStaticMarkup(
      React.createElement(SelectionToolbarPopover, {
        testId: "page-selection-menu",
        ...(mobileQuote !== undefined ? { mobileQuote } : {}),
        secondaryAction: { label: "AI", dataAction: "page-selection-ai", onClick: () => {} },
        primaryAction: { label: "Comment", onClick: () => {} },
      }),
    );
    assert.match(html, /data-action="page-selection-ai"/u);
    assert.match(html, />AI</u);
    assert.match(html, />Comment</u);
  }
});

test("computeSelectionAiPopoverPlacement keeps Close and action buttons inside visible viewport for short/long results on desktop and mobile", () => {
  // Desktop: 2nd paragraph near top of page (selection at y=150..174), short AND long results place BELOW top header (never negative).
  for (const height of [240, 440, 900]) {
    const pos = computeSelectionAiPopoverPlacement({
      selection: { left: 180, top: 150, bottom: 174 },
      popoverWidth: 448,
      popoverHeight: height,
      viewportWidth: 1280,
      viewportHeight: 800,
      safeTop: 72,
      safeBottom: 788,
    });
    assert.ok(pos.top >= 72, `expected desktop top >= 72 for height=${height}, got ${pos.top}`);
    assert.ok(pos.top + Math.min(height, pos.maxHeight) <= 788);
    assert.ok(pos.left >= 8 && pos.left + 448 <= 1272);
  }

  // Mobile (390x667): top-of-doc selection, long preview, AND scrolled selection off top -> strictly inside [safeTop, safeBottom].
  for (const selection of [
    { left: 260, top: 120, bottom: 144 },
    { left: 20, top: -120, bottom: -96 },
    { left: 20, top: 580, bottom: 604 },
  ]) {
    const pos = computeSelectionAiPopoverPlacement({
      selection,
      popoverWidth: 374,
      popoverHeight: 520,
      viewportWidth: 390,
      viewportHeight: 667,
      safeTop: 72,
      safeBottom: 655,
    });
    assert.ok(pos.top >= 72, `expected mobile top >= 72, got ${pos.top}`);
    assert.ok(pos.top + Math.min(520, pos.maxHeight) <= 655);
    assert.ok(pos.left >= 8 && pos.left + 374 <= 382);
  }
});
