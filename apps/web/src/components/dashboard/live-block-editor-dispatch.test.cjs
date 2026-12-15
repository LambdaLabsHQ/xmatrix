const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { applyDocumentTransaction } = require("../document/document-transaction.ts");
const { EditorState, Plugin, Selection } = require("prosemirror-state");
const Y = require("yjs");
const { setMeta, yCursorPluginKey, ySyncPlugin, ySyncPluginKey } = require("y-prosemirror");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const {
  decideCrdtAttach,
  editableMarkdownOf,
  isDeferrableImeDecorationTransaction,
  isLiveBlockImeInputEvent,
  isLiveBlockImeKeyEvent,
  liveBlockPauseLanding,
  mapMarkdownOffsetToPlain,
  mapPlainOffsetToMarkdown,
  proseMirrorPosOfMarkdownOffset,
  reconcileCrdtAttachBody,
  shouldBufferLiveBlockAutoCommit,
  shouldDeferLiveBlockCommit,
} = require("./live-block-editor-helpers.ts");

function editor() {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment("prosemirror");
  const state = EditorState.create({
    schema: pageSchema,
    doc: markdownToPageDoc("hello"),
    plugins: [ySyncPlugin(fragment)],
  });
  const view = {
    isDestroyed: false,
    state,
    updates: 0,
    dispatches: 0,
    updateState(next) {
      // ProseMirror throws here once destroy() has cleared docView.
      if (this.isDestroyed) {
        throw new TypeError("Cannot read properties of null (reading 'matchesNode')");
      }
      this.updates += 1;
      this.state = next;
    },
    dispatch(transaction) {
      this.dispatches += 1;
      this.lastMeta = transaction.getMeta(yCursorPluginKey);
      applyDocumentTransaction(this, transaction);
    },
  };
  return { doc, view };
}

function flushTimers() {
  return new Promise((resolve) => {
    setTimeout(resolve, 20);
  });
}

test("a filtered edit produces no receipt, even though its proposed steps change the document", () => {
  const { view, doc } = editor();
  view.state = EditorState.create({
    doc: markdownToPageDoc("你好"),
    plugins: [new Plugin({ filterTransaction: () => false })],
  });
  const deletion = view.state.tr.delete(2, 3);
  assert.equal(deletion.docChanged, true);
  assert.equal(applyDocumentTransaction(view, deletion) === null, true);
  assert.equal(view.state.doc.textContent, "你好");
  doc.destroy();
});

test("the receipt includes plugin changes in order even when the requested transaction only moves the cursor", () => {
  const { view, doc } = editor();
  view.state = EditorState.create({
    doc: markdownToPageDoc("a"),
    plugins: [new Plugin({
      appendTransaction(transactions, _old, state) {
        if (transactions.some((tr) => tr.selectionSet)) return state.tr.insertText("b", 2);
        return null;
      },
    })],
  });
  const move = view.state.tr.setSelection(Selection.atEnd(view.state.doc));
  const receipt = applyDocumentTransaction(view, move);
  assert.equal(receipt.docChanged, true);
  assert.equal(receipt.selectionSet, true);
  assert.deepEqual(receipt.transactions.map((tr) => tr.doc.textContent), ["a", "ab"]);
  assert.equal(view.state.doc.textContent, "ab");
  doc.destroy();
});

test("a live editor still applies the cursor update y-prosemirror queues on a timer", async () => {
  const { doc, view } = editor();
  const binding = ySyncPluginKey.getState(view.state).binding;
  assert.notEqual(binding, null);
  assert.notEqual(binding.isDestroyed, true, "y-prosemirror's binding guard does not mean the view is gone");
  setMeta(view, yCursorPluginKey, { awarenessUpdated: true });
  await flushTimers();
  assert.equal(view.dispatches, 1);
  assert.deepEqual(view.lastMeta, { awarenessUpdated: true });
  assert.equal(view.updates, 1);
  doc.destroy();
});

test("a cursor update queued before unmount does not update a destroyed live block editor", async () => {
  const { doc, view } = editor();
  setMeta(view, yCursorPluginKey, { awarenessUpdated: true });
  view.isDestroyed = true;
  await flushTimers();
  assert.equal(view.dispatches, 1, "y-prosemirror still delivers the queued transaction");
  assert.equal(view.updates, 0);
  doc.destroy();
});

test("remote reading/cursor awareness transactions defer during active IME composition without blocking real edits", () => {
  const { doc, view } = editor();
  const awarenessTr = view.state.tr.setMeta(yCursorPluginKey, { awarenessUpdated: true });
  assert.equal(isDeferrableImeDecorationTransaction(awarenessTr, true), true);
  assert.equal(isDeferrableImeDecorationTransaction(awarenessTr, false), false);

  const editTr = view.state.tr.insertText("世界");
  assert.equal(isDeferrableImeDecorationTransaction(editTr, true), false);

  const selectionTr = view.state.tr.setSelection(Selection.atEnd(view.state.doc));
  assert.equal(isDeferrableImeDecorationTransaction(selectionTr, true), false);
  doc.destroy();
});

test("syntax-aware markdown/plain offset mapping stays accurate across links, images, code fences, tasks, and ordered lists", () => {
  const cases = [
    {
      md: "See [docs](https://example.com/hello) hello world",
      anchor: "hello world",
    },
    {
      md: "Before ![photo](attachment:1) after",
      anchor: "after",
    },
    {
      md: "```typescript\nconst type = 1;\n```\n\nnext line",
      anchor: "const type",
    },
    {
      md: "```typescript\nconst type = 1;\n```\n\nnext line",
      anchor: "next line",
    },
    {
      md: "- [x] fix x-ray\n- [ ] second",
      anchor: "x-ray",
    },
    {
      md: "1. 100 items\n2. 200 items",
      anchor: "100 items",
    },
    {
      md: "Use `[a](b)` here",
      anchor: "here",
    },
    {
      md: "### 1. Heading one\n\nBody text here",
      anchor: "Body text",
    },
    {
      md: "### 1. Heading one\n\nBody text here",
      anchor: "1. Heading one",
    },
    {
      md: "### - Dash heading\n\nBody text here",
      anchor: "Body text",
    },
    {
      md: "#### > Quote heading\n\nBody text here",
      anchor: "Body text",
    },
    {
      md: "- outer\n  - inner\n    - deep\n      1. 100ms test",
      anchor: "100ms",
    },
    {
      md: "- outer\n  - inner\n\n    ```ts\n    const x = 1;\n    ```\n\n  - after fence",
      anchor: "after fence",
    },
    {
      md: "> ```ts\n> const x = 1;\n> ```\n>\n> after quote fence",
      anchor: "after quote fence",
    },
    {
      md: "**bold** text and ~~strike~~ word and line1\\\nline2",
      anchor: "text",
    },
    {
      md: "**bold** text and ~~strike~~ word and line1\\\nline2",
      anchor: "word",
    },
    {
      md: "**bold** text and ~~strike~~ word and line1\\\nline2",
      anchor: "line2",
    },
  ];
  for (const { md, anchor } of cases) {
    const doc = markdownToPageDoc(md);
    const canonical = editableMarkdownOf(doc);
    const plain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
    const expectedMdIdx = canonical.lastIndexOf(anchor);
    const expectedPlainIdx = plain.lastIndexOf(anchor);
    assert.ok(expectedMdIdx >= 0, `anchor "${anchor}" missing from canonical markdown`);
    assert.ok(expectedPlainIdx >= 0, `anchor "${anchor}" missing from plain text`);
    assert.equal(
      mapPlainOffsetToMarkdown(canonical, plain, expectedPlainIdx),
      expectedMdIdx,
      `plain->md mismatch for "${anchor}" in ${JSON.stringify(canonical)}`,
    );
    assert.equal(
      mapMarkdownOffsetToPlain(canonical, plain, expectedMdIdx),
      expectedPlainIdx,
      `md->plain mismatch for "${anchor}" in ${JSON.stringify(canonical)}`,
    );
    const pmPos = proseMirrorPosOfMarkdownOffset(doc, expectedMdIdx, canonical);
    assert.equal(doc.textBetween(pmPos, doc.content.size, "\n\n", "\n").startsWith(anchor), true);
  }
});

test("a pause waits on bare triggers and never lands a half-typed command as prose, including CJK fullwidth", () => {
  for (const trigger of ["@", "hello @", "＠", "[[", "see [[", "【【", "#", "看看＃", "/", "line 1\n/"]) {
    assert.equal(liveBlockPauseLanding("edit", "", trigger), null, `expected a wait for ${JSON.stringify(trigger)}`);
  }
  for (const typing of [
    "@antigravity machine:srv-demo model:",
    "@antigravity machine:srv-demo m",
    "@antigravity machine:",
  ]) {
    assert.equal(liveBlockPauseLanding("edit", "", typing), "", `expected the command held for ${JSON.stringify(typing)}`);
  }
  assert.equal(liveBlockPauseLanding("edit", "", "fix it @antigravity machine:srv-demo model:"), "fix it");
  for (const prose of ["hello", "# Heading", "word#fragment", "a/b", "hello world"]) {
    assert.equal(liveBlockPauseLanding("edit", "", prose), prose, `expected ${JSON.stringify(prose)} to land`);
  }

  // Edit mode buffers any in-place modification to an agent collaboration declaration,
  // while ordinary prose edits around an unchanged declaration remain live.
  assert.equal(
    shouldBufferLiveBlockAutoCommit(
      "edit",
      "@antigravity machine:srv-demo model:claude-opus-5-5",
      "@antigravity machine:srv-demo model:gemini-4-neon",
    ),
    true,
  );
  assert.equal(
    shouldBufferLiveBlockAutoCommit(
      "edit",
      "@antigravity machine:srv-demo model:claude-opus-5-5 帮我看 bug",
      "@antigravity machine:srv-demo model:claude-opus-5-5 帮我看紧急 bug",
    ),
    false,
  );
  // Both edit and insert modes buffer agent summons, collaborator blocks, and Norn blocks
  // inside the document body while ordinary prose stays live.
  assert.equal(
    shouldBufferLiveBlockAutoCommit(
      "insert",
      "",
      "@antigravity machine:srv-demo model:gemini-4-neon",
    ),
    true,
  );
  assert.equal(
    shouldBufferLiveBlockAutoCommit(
      "insert",
      "",
      "```norn run\nask(@claude model:opus, \"check\")->wait\n```",
    ),
    true,
  );
  assert.equal(
    shouldBufferLiveBlockAutoCommit(
      "insert",
      "",
      "Ordinary prose message stays live without buffering.",
    ),
    false,
  );
  // Only the command is held: prose written while a summon is edited in place still lands.
  assert.equal(
    shouldBufferLiveBlockAutoCommit(
      "edit",
      "@antigravity machine:srv-demo model:claude-opus-5-5 帮我看 bug",
      "@antigravity machine:srv-demo model:gemini-4-neon 帮我看紧急 bug",
    ),
    false,
  );
  assert.equal(
    liveBlockPauseLanding(
      "edit",
      "@antigravity machine:srv-demo model:claude-opus-5-5 帮我看 bug",
      "@antigravity machine:srv-demo model:gemini-4-neon 帮我看紧急 bug",
    ),
    "@antigravity machine:srv-demo model:claude-opus-5-5 帮我看紧急 bug",
  );
  assert.equal(liveBlockPauseLanding("edit", "说明", "说明\n\n@antigravity model:opus 修一下"), "说明\n\n修一下");
  assert.equal(liveBlockPauseLanding("edit", "", "hello @"), null);
});

test("decideCrdtAttach defers during in-flight HTTP commits and stale pre-PATCH Y.Doc snapshots", () => {
  const base = {
    composing: false,
    committing: false,
    lastUserInputAt: 0,
    now: 10_000,
    quietMs: 350,
    hasLocalHttpCommit: false,
    preHttpCommitServerBody: "当前",
    lastConfirmedServerBody: "当前",
    syncedMd: "当前",
    hasReceivedPostCommitSync: false,
  };
  assert.deepEqual(decideCrdtAttach(base), { action: "attach" });
  assert.deepEqual(
    decideCrdtAttach({ ...base, committing: true }),
    { action: "defer", reason: "committing" },
    "must not attach a pre-PATCH Y.Doc while HTTP PATCH is in flight",
  );
  assert.deepEqual(
    decideCrdtAttach({
      ...base,
      hasLocalHttpCommit: true,
      lastConfirmedServerBody: "当前 web/hub",
      syncedMd: "当前",
      hasReceivedPostCommitSync: false,
    }),
    { action: "defer", reason: "awaiting_http_sync" },
    "must wait for external_sync when Y.Doc still holds the stale pre-PATCH body",
  );
  assert.deepEqual(
    decideCrdtAttach({
      ...base,
      hasLocalHttpCommit: true,
      preHttpCommitServerBody: "当前 web",
      lastConfirmedServerBody: "当前 web/hub",
      syncedMd: "当前",
      hasReceivedPostCommitSync: false,
    }),
    { action: "defer", reason: "awaiting_http_sync" },
    "must keep waiting across multiple sequential HTTP commits while Y.Doc still holds an earlier snapshot",
  );
  assert.deepEqual(
    decideCrdtAttach({
      ...base,
      hasLocalHttpCommit: true,
      lastConfirmedServerBody: "当前 web/hub",
      syncedMd: "当前 web/hub",
      hasReceivedPostCommitSync: true,
    }),
    { action: "attach" },
    "attaches cleanly once the Y.Doc reflects the committed HTTP PATCH body",
  );
});

test("reconcileCrdtAttachBody never pops stale pre-edit or pre-PATCH text over newly typed or committed local content", () => {
  // User opened "旧消息", typed "新消息", committed via HTTP PATCH (hasUserDocChange=false),
  // and CRDT then attached a stale Y.Doc still holding "旧消息".
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "旧消息",
      preSyncBaseline: "新消息",
      preHttpCommitServerBody: "旧消息",
      preSyncMd: "新消息",
      syncedMd: "旧消息",
      hasUserDocChange: false,
      hasLocalHttpCommit: true,
    }),
    { action: "restore_local", body: "新消息" },
  );

  // User committed "新消息 1" via HTTP PATCH, kept typing "新消息 1 + 新消息 2",
  // and CRDT attached with stale "新消息 1" or "旧消息".
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "旧消息",
      preSyncBaseline: "新消息 1",
      preHttpCommitServerBody: "旧消息",
      preSyncMd: "新消息 1 + 新消息 2",
      syncedMd: "新消息 1",
      hasUserDocChange: true,
      hasLocalHttpCommit: true,
    }),
    { action: "restore_local", body: "新消息 1 + 新消息 2" },
  );

  // Genuine concurrent remote edit while user edited locally -> 3-way merge preserves both.
  const merged = reconcileCrdtAttachBody({
    initialOpenBody: "第一段\n\n第二段",
    preSyncBaseline: "第一段\n\n第二段",
    preHttpCommitServerBody: "第一段\n\n第二段",
    preSyncMd: "第一段\n\n第二段（本地新增）",
    syncedMd: "第一段（远端补充）\n\n第二段",
    hasUserDocChange: true,
    hasLocalHttpCommit: false,
  });
  assert.equal(merged.action, "merge");
  assert.ok(merged.body.includes("第一段（远端补充）"));
  assert.ok(merged.body.includes("第二段（本地新增）"));

  // No local edits -> keep synced remote document as-is.
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "旧消息",
      preSyncBaseline: "旧消息",
      preHttpCommitServerBody: "旧消息",
      preSyncMd: "旧消息",
      syncedMd: "远端更新后的消息",
      hasUserDocChange: false,
      hasLocalHttpCommit: false,
    }),
    { action: "keep_synced" },
  );

  // Overlapping local + remote rewrite converges cleanly (preferring live local typing) with zero conflict markers.
  const overlap = reconcileCrdtAttachBody({
    initialOpenBody: "状态：进行中",
    preSyncBaseline: "状态：进行中",
    preHttpCommitServerBody: "状态：进行中",
    preSyncMd: "状态：本地修改中",
    syncedMd: "状态：远端改写",
    hasUserDocChange: true,
    hasLocalHttpCommit: false,
  });
  assert.equal(overlap.action, "merge");
  assert.equal(overlap.body, "状态：本地修改中");
  assert.equal(overlap.body.includes("Concurrent edit"), false);
  assert.equal(overlap.body.includes("removed this block"), false);

  // Pressing Enter (trailing empty paragraph) and pausing before typing/dictating
  // must NOT be swallowed as keep_synced when CRDT attaches.
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "上一行内容",
      preSyncBaseline: "上一行内容",
      preHttpCommitServerBody: "上一行内容",
      preSyncMd: "上一行内容\n\n",
      syncedMd: "上一行内容",
      hasUserDocChange: true,
      hasLocalHttpCommit: false,
      hasStructuralLocalDiff: true,
    }),
    { action: "restore_local", body: "上一行内容\n\n" },
  );

  // Typing a trailing space before CRDT attaches must also stay intact.
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "hello",
      preSyncBaseline: "hello",
      preHttpCommitServerBody: "hello",
      preSyncMd: "hello ",
      syncedMd: "hello",
      hasUserDocChange: true,
      hasLocalHttpCommit: false,
      hasStructuralLocalDiff: true,
    }),
    { action: "restore_local", body: "hello " },
  );

  // Interior empty paragraph or Shift+Enter hard_break (invisible to CommonMark string diff)
  // is preserved via hasStructuralLocalDiff.
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "第一段\n\n第二段",
      preSyncBaseline: "第一段\n\n第二段",
      preHttpCommitServerBody: "第一段\n\n第二段",
      preSyncMd: "第一段\n\n第二段",
      syncedMd: "第一段\n\n第二段",
      hasUserDocChange: true,
      hasLocalHttpCommit: false,
      hasStructuralLocalDiff: true,
    }),
    { action: "restore_local", body: "第一段\n\n第二段" },
  );

  // Unchanged local doc after user typed and reverted -> still keep_synced.
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "原文",
      preSyncBaseline: "原文",
      preHttpCommitServerBody: "原文",
      preSyncMd: "原文",
      syncedMd: "原文",
      hasUserDocChange: true,
      hasLocalHttpCommit: false,
      hasStructuralLocalDiff: false,
    }),
    { action: "keep_synced" },
  );
});

test("minimalDocDiffTransaction applies only the changed ProseMirror slice and returns null when docs match", () => {
  const { minimalDocDiffTransaction } = require("./live-block-editor-helpers.ts");
  const { markdownToPageDoc, pageDocToMarkdown, pageSchema } = require("@xmatrix/protocol/page-document");
  const { EditorState } = require("prosemirror-state");

  const docA = markdownToPageDoc("第一段不变\n\n第二段原文\n\n第三段不变");
  const docSame = markdownToPageDoc("第一段不变\n\n第二段原文\n\n第三段不变");
  const docB = markdownToPageDoc("第一段不变\n\n第二段已改写\n\n第三段不变");

  const state = EditorState.create({ schema: pageSchema, doc: docA });
  assert.equal(minimalDocDiffTransaction(state, docSame), null);

  const tr = minimalDocDiffTransaction(state, docB);
  assert.ok(tr);
  const next = state.apply(tr);
  assert.equal(pageDocToMarkdown(next.doc).trim(), "第一段不变\n\n第二段已改写\n\n第三段不变");
  // The first and third paragraphs must stay outside the replaced step range.
  assert.equal(tr.steps.length, 1);
  assert.ok(tr.steps[0].from > docA.child(0).nodeSize, "must not replace untouched leading paragraph");
  assert.ok(tr.steps[0].to < docA.content.size - docA.lastChild.nodeSize, "must not replace untouched trailing paragraph");
});

test("IME input/keydown/commit guards block uncommitted pinyin flushes across composing and post-compositionend settle", () => {
  // Composition input signals (including when compositionstart fired before editor mount).
  assert.equal(isLiveBlockImeInputEvent({ isComposing: true, inputType: "insertText" }), true);
  assert.equal(isLiveBlockImeInputEvent({ isComposing: false, inputType: "insertCompositionText" }), true);
  assert.equal(isLiveBlockImeInputEvent({ isComposing: false, inputType: "deleteCompositionText" }), true);
  assert.equal(isLiveBlockImeInputEvent({ isComposing: false, inputType: "insertText" }), false);

  // Keydown IME signals (isComposing, Process, and Safari/WebKit keyCode 229).
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: true, key: "Enter", keyCode: 13 }), true);
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: false, key: "Process", keyCode: 229 }), true);
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: false, key: "Process", keyCode: 0 }), true);
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: false, key: "Enter", keyCode: 229 }), true);
  assert.equal(isLiveBlockImeKeyEvent({ isComposing: false, key: "Enter", keyCode: 13 }), false);

  // Commit deferral stays active while composing, while ProseMirror reports view.composing,
  // or during the post-compositionend settle window.
  assert.equal(shouldDeferLiveBlockCommit({ composing: true, viewComposing: false, settling: false }), true);
  assert.equal(shouldDeferLiveBlockCommit({ composing: false, viewComposing: true, settling: false }), true);
  assert.equal(shouldDeferLiveBlockCommit({ composing: false, viewComposing: false, settling: true }), true);
  assert.equal(shouldDeferLiveBlockCommit({ composing: false, viewComposing: false, settling: false }), false);
});

test("single-owner live-insert MoonBit algebra prevents dual tail/timeline rendering and keydown hijack", () => {
  const {
    liveInsertAcceptsDraftChange,
    liveInsertCommitResolvedAction,
    liveInsertCommitStart,
    liveInsertWindowKeydownEligible,
  } = require("@xmatrix/core-mbt");
  const {
    splitLiveTailRows,
    isTimelineItemSuppressedByLiveInsert,
  } = require("./document-block-controls.tsx");

  // Explicit shortcut/blur commit dismisses the insert editor synchronously BEFORE await.
  assert.deepEqual(liveInsertCommitStart(false), {
    phase: 3,
    dismissEditorNow: true,
    suppressTimelineRow: false,
    silentPending: false,
  });

  // Seamless pause/keepup persist keeps editor mounted while suppressing the timeline row
  // so WS channel_message_received beating HTTP POST never draws the line twice.
  assert.deepEqual(liveInsertCommitStart(true), {
    phase: 1,
    dismissEditorNow: false,
    suppressTimelineRow: true,
    silentPending: true,
  });

  // Timeline row suppression matches both client:<id> keys and messageId === clientMessageId.
  const suppressed = new Set(["cid-1"]);
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "client:cid-1", messageId: "msg-1" }, suppressed), true);
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "message:cid-1", messageId: "cid-1" }, suppressed), true);
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "client:cid-2", messageId: "msg-2" }, suppressed), false);
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "client:cid-1", messageId: "msg-1" }, new Set()), false);

  // The editor replaces exactly its saved row, including before the HTTP id arrives.
  const prior = { id: "message:prior", messageId: "prior" };
  const question = { id: "client:cid-1", messageId: "m-first" };
  const summon = { id: "message:xmatrix-summon:m-first", messageId: "xmatrix-summon:m-first" };
  const answer = { id: "message:answer", messageId: "answer" };
  assert.deepEqual(splitLiveTailRows([question, summon, answer], suppressed), {
    items: [summon, answer], editorIndex: 0,
  });
  assert.deepEqual(splitLiveTailRows([prior, question], suppressed), { items: [prior], editorIndex: 1 });
  const saved = { id: "message:m-first", messageId: "m-first" };
  const timeline = [prior, saved, answer];
  assert.deepEqual(splitLiveTailRows(timeline, new Set(["cid-1", "m-first"])), {
    items: [prior, answer], editorIndex: 1,
  });
  assert.deepEqual(splitLiveTailRows([prior, question, saved, answer], new Set(["cid-1", "m-first"])), {
    items: [prior, answer], editorIndex: 1,
  });
  assert.deepEqual(splitLiveTailRows(timeline, new Set()), { items: [prior, saved, answer], editorIndex: -1 });

  // Commit resolution: binds server blockId IN PLACE with 0 editor remounts (IME-independent).
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: false, queuedCloseAfter: false,
    hasBlockId: true, hasBindHandler: true,
  }), "bind_in_place");
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: false, queuedCloseAfter: true,
    hasBlockId: true, hasBindHandler: true,
  }), "dismiss");
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: true, queuedCloseAfter: false,
    hasBlockId: true, hasBindHandler: true,
  }), "noop");

  // Dismissed editors reject trailing onBodyChange; window keydown capture is blocked during handoff.
  assert.equal(liveInsertAcceptsDraftChange(false, false), true);
  assert.equal(liveInsertAcceptsDraftChange(true, false), false);
  assert.equal(liveInsertAcceptsDraftChange(false, true), false);
  assert.equal(liveInsertWindowKeydownEligible(false, false, false, false), true);
  assert.equal(liveInsertWindowKeydownEligible(true, false, false, false), false);
  assert.equal(liveInsertWindowKeydownEligible(false, true, false, false), false);
  assert.equal(liveInsertWindowKeydownEligible(false, false, true, false), false);
  assert.equal(liveInsertWindowKeydownEligible(false, false, false, true), false);
});

test("live media buffer MoonBit algebra prevents premature clear or blob URL revocation", () => {
  const {
    liveMediaCanRevokeLocalUrl,
    liveMediaShouldClearEditorBuffer,
  } = require("@xmatrix/core-mbt");

  // Seamless new-channel / edit commit retains buffer until commit succeeds;
  // explicit dismissal hands off immediately to timeline/outgoing row.
  assert.equal(liveMediaShouldClearEditorBuffer(false, false), false);
  assert.equal(liveMediaShouldClearEditorBuffer(false, true), true);
  assert.equal(liveMediaShouldClearEditorBuffer(true, false), true);

  // Blob URL stays alive while held by editor buffer OR seeded into channel media store.
  assert.equal(liveMediaCanRevokeLocalUrl(true, false), false);
  assert.equal(liveMediaCanRevokeLocalUrl(false, true), false);
  assert.equal(liveMediaCanRevokeLocalUrl(false, false), true);
});

test("OS window blur keeps inline editor open for voice dictation while in-page blur closes normally, and global tail keydown respects mounted inline editors", () => {
  const {
    shouldIgnoreChannelTailKeydown,
    shouldKeepLiveBlockOpenOnBlur,
  } = require("./live-block-editor-helpers.ts");

  // Voice HUD / macOS Dictation / app switch: document lost OS focus without an in-app pointer click or relatedTarget.
  assert.equal(
    shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: false, hasRelatedTarget: false, pointerDownOutside: false }),
    true,
  );
  // In-app click or Tab move still closes the inline editor as expected.
  assert.equal(
    shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: true, hasRelatedTarget: false, pointerDownOutside: false }),
    false,
  );
  assert.equal(
    shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: false, hasRelatedTarget: true, pointerDownOutside: false }),
    false,
  );
  assert.equal(
    shouldKeepLiveBlockOpenOnBlur({ hasDocumentFocus: false, hasRelatedTarget: false, pointerDownOutside: true }),
    false,
  );
  // Active native or browser attachment picker always keeps the live editor mounted
  // even while document focus is still true or the trigger lives outside the editor wrap.
  assert.equal(
    shouldKeepLiveBlockOpenOnBlur({
      hasDocumentFocus: true,
      hasRelatedTarget: false,
      pointerDownOutside: false,
      attachmentPickerOpen: true,
    }),
    true,
  );
  assert.equal(
    shouldKeepLiveBlockOpenOnBlur({
      hasDocumentFocus: true,
      hasRelatedTarget: false,
      pointerDownOutside: true,
      attachmentPickerOpen: true,
    }),
    true,
  );

  // Global tail keydown guard blocks hijack whenever an inline editor is mounted, even if event.target is body.
  const prevElement = globalThis.Element;
  class FakeElement {
    constructor(selectorMatch) {
      this._match = selectorMatch;
    }
    closest(sel) {
      return this._match && sel.includes(this._match) ? this : null;
    }
  }
  globalThis.Element = FakeElement;
  try {
    const bodyEl = new FakeElement(null);
    const editorEl = new FakeElement("[data-live-block-editor]");
    const docWithInlineEditor = {
      activeElement: bodyEl,
      querySelector: (sel) => (sel.includes("[data-live-block-editor='edit']") ? {} : null),
    };
    const docWithActiveEditor = {
      activeElement: editorEl,
      querySelector: () => null,
    };
    const idleDoc = {
      activeElement: bodyEl,
      querySelector: () => null,
    };
    assert.equal(shouldIgnoreChannelTailKeydown(bodyEl, docWithInlineEditor), true);
    assert.equal(shouldIgnoreChannelTailKeydown(bodyEl, docWithActiveEditor), true);
    assert.equal(shouldIgnoreChannelTailKeydown(editorEl, idleDoc), true);
    assert.equal(shouldIgnoreChannelTailKeydown(bodyEl, idleDoc), false);
  } finally {
    globalThis.Element = prevElement;
  }
});

test("planReferenceBindingRewrites produces descending in-doc rewrites and clears consumed reference bindings", () => {
  const { planReferenceBindingRewrites } = require("./live-block-editor-helpers.ts");
  const { selectComposerReference } = require("./composer-invocation-bindings.ts");

  const body = "注意。#xmatrix 频道输入丢失排查 和 [[实时文档哲学]] 请 @claude 一起看";
  const chanToken = "#xmatrix 频道输入丢失排查";
  const pageToken = "[[实时文档哲学]]";
  let draft = selectComposerReference(undefined, body, {
    start: body.indexOf(chanToken),
    end: body.indexOf(chanToken) + chanToken.length,
    text: chanToken,
    reference: "channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3",
  });
  draft = selectComposerReference(draft, body, {
    start: body.indexOf(pageToken),
    end: body.indexOf(pageToken) + pageToken.length,
    text: pageToken,
    reference: "page:b9323189-d819-444b-ba62-626d01a1a74d",
  });

  const planned = planReferenceBindingRewrites(body, draft);
  assert.equal(planned.rewritesDescending.length, 2);
  assert.ok(planned.rewritesDescending[0].start > planned.rewritesDescending[1].start);
  assert.equal(
    planned.canonicalMarkdown,
    "注意。channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3 和 page:b9323189-d819-444b-ba62-626d01a1a74d 请 @claude 一起看",
  );
  assert.equal(planned.nextDraft, undefined);
});

test("post-commit and unmount flush MoonBit algebra preserves mid-commit and bound-block edits", () => {
  const {
    liveInsertPostCommitAction,
    liveInsertUnmountFlushAction,
  } = require("@xmatrix/core-mbt");
  const { reconcileCrdtAttachBody } = require("./live-block-editor-helpers.ts");

  // Typing during an in-flight POST/PATCH schedules follow-up auto-commit once settled.
  assert.equal(
    liveInsertPostCommitAction({
      dismissed: false,
      hasQueuedCommit: false,
      hasUnmountSnapshot: false,
      docDiverged: true,
      hasUnsentAttachments: false,
      hasBoundOrEditTarget: true,
    }),
    "schedule_auto_commit",
  );

  // Unmounting while a commit is in flight captures a snapshot and flushes it once the server returns a blockId.
  assert.equal(
    liveInsertUnmountFlushAction({
      dismissed: false,
      activeImeComposing: false,
      uploading: false,
      hasDirtyContent: true,
      isBoundOrEdit: false,
      committing: true,
      shouldCommitOnUnmount: false,
    }),
    "capture_for_inflight",
  );
  assert.equal(
    liveInsertPostCommitAction({
      dismissed: true,
      hasQueuedCommit: false,
      hasUnmountSnapshot: true,
      docDiverged: true,
      hasUnsentAttachments: false,
      hasBoundOrEditTarget: true,
    }),
    "flush_unmount_snapshot",
  );

  // Already-bound/edit blocks always flush on unmount even when shouldCommitOnUnmount is false.
  assert.equal(
    liveInsertUnmountFlushAction({
      dismissed: false,
      activeImeComposing: false,
      uploading: false,
      hasDirtyContent: true,
      isBoundOrEdit: true,
      committing: false,
      shouldCommitOnUnmount: false,
    }),
    "commit_now",
  );

  // Channel-bound unbound inserts flush on unmount on channel switch (even without a prior blur event).
  assert.equal(
    liveInsertUnmountFlushAction({
      dismissed: false,
      activeImeComposing: false,
      uploading: false,
      hasDirtyContent: true,
      isBoundOrEdit: false,
      committing: false,
      shouldCommitOnUnmount: true,
    }),
    "commit_now",
  );

  // New-conversation drafts (no server channel yet: shouldCommitOnUnmount=false) skip network commit on unmount.
  assert.equal(
    liveInsertUnmountFlushAction({
      dismissed: false,
      activeImeComposing: false,
      uploading: false,
      hasDirtyContent: true,
      isBoundOrEdit: false,
      committing: false,
      shouldCommitOnUnmount: false,
    }),
    "skip",
  );

  // Active IME composition preedit never flushes prematurely on unmount.
  assert.equal(
    liveInsertUnmountFlushAction({
      dismissed: false,
      activeImeComposing: true,
      uploading: false,
      hasDirtyContent: true,
      isBoundOrEdit: true,
      committing: false,
      shouldCommitOnUnmount: true,
    }),
    "skip",
  );

  // Empty synced Y.Doc fragment never wipes a non-empty local document during CRDT attach.
  assert.deepEqual(
    reconcileCrdtAttachBody({
      initialOpenBody: "明明已经打进去字了",
      preSyncBaseline: "明明已经打进去字了",
      preHttpCommitServerBody: "明明已经打进去字了",
      preSyncMd: "明明已经打进去字了",
      syncedMd: "",
      hasUserDocChange: false,
      hasLocalHttpCommit: false,
    }),
    { action: "restore_local", body: "明明已经打进去字了" },
  );
});

test("buildNewConversationSendSnapshotSync preserves pre-normalization rawText so commitSent clears attachment drafts", () => {
  const {
    buildInlineBlockCommitInput,
    buildNewConversationSendSnapshotSync,
  } = require("./document-block-controls.tsx");
  const {
    commitSent,
    editText,
    emptyDraft,
  } = require("./composer-draft-algebra.ts");

  const attachmentId = "19e59124-9663-4819-80c0-5de47d65ddaa";
  const attachment = {
    id: attachmentId,
    kind: "image",
    name: "image.png",
    mimeType: "image/png",
    size: 79815,
  };
  const editorRaw = `![image.png](attachment:${attachmentId})\n\n点完变成这样`;
  const commitInput = buildInlineBlockCommitInput(
    editorRaw.trim(),
    { attachments: [attachment], rawText: editorRaw },
    { channelId: "ch-1" },
  );
  const { snapshot } = buildNewConversationSendSnapshotSync({
    channelId: "ch-1",
    body: commitInput.body,
    rawText: commitInput.rawText,
    attachments: commitInput.attachments ?? [],
  });

  // Wire body uses 1-based attachment:<n>, while rawText retains attachment:<uuid> matching composerDraftAtom.
  assert.equal(snapshot.body, "![image.png](attachment:1)\n\n点完变成这样");
  assert.equal(snapshot.rawText, editorRaw);

  const storedDraft = editText(emptyDraft(), editorRaw);
  const afterSend = commitSent(storedDraft, {
    text: snapshot.rawText,
    attachmentIds: [attachmentId],
  });
  assert.equal(afterSend.text, "");

  // Preserves mid-send suffix if the user kept typing beyond the sent snapshot.
  const typedMoreDraft = editText(emptyDraft(), `${editorRaw}补充`);
  const afterSendWithSuffix = commitSent(typedMoreDraft, {
    text: snapshot.rawText,
    attachmentIds: [attachmentId],
  });
  assert.equal(afterSendWithSuffix.text, "补充");

  // Also works when body was trimmed relative to rawText (e.g. leading/trailing whitespace).
  const paddedRaw = `\n${editorRaw}\n`;
  const { snapshot: paddedSnapshot } = buildNewConversationSendSnapshotSync({
    channelId: "ch-1",
    body: editorRaw,
    rawText: paddedRaw,
    attachments: [attachment],
  });
  assert.equal(
    commitSent(editText(emptyDraft(), paddedRaw), {
      text: paddedSnapshot.rawText,
      attachmentIds: [attachmentId],
    }).text,
    "",
  );
});
