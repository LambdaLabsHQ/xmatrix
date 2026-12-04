const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { Selection } = require("prosemirror-state");
const { EditorState } = require("prosemirror-state");
const Y = require("yjs");
const { setMeta, yCursorPluginKey, ySyncPlugin, ySyncPluginKey } = require("y-prosemirror");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const {
  applyLiveBlockTransaction,
  decideCrdtAttach,
  editableMarkdownOf,
  isDeferrableImeDecorationTransaction,
  isIncompleteLiveTrigger,
  isLiveBlockImeInputEvent,
  isLiveBlockImeKeyEvent,
  mapMarkdownOffsetToPlain,
  mapPlainOffsetToMarkdown,
  proseMirrorPosOfMarkdownOffset,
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
      applyLiveBlockTransaction(this, transaction);
    },
  };
  return { doc, view };
}

function flushTimers() {
  return new Promise((resolve) => {
    setTimeout(resolve, 20);
  });
}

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

test("isIncompleteLiveTrigger guards bare mention, page, channel, and slash triggers including CJK fullwidth", () => {
  for (const trigger of ["@", "hello @", "＠", "[[", "see [[", "【【", "#", "看看＃", "/", "line 1\n/"]) {
    assert.equal(isIncompleteLiveTrigger(trigger), true, `expected trigger for ${JSON.stringify(trigger)}`);
  }
  for (const ready of ["", "hello", "# Heading", "word#fragment", "a/b", "hello world"]) {
    assert.equal(isIncompleteLiveTrigger(ready), false, `expected ready for ${JSON.stringify(ready)}`);
  }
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
      lastConfirmedServerBody: "当前 web/hub",
      syncedMd: "当前 web/hub",
      hasReceivedPostCommitSync: true,
    }),
    { action: "attach" },
    "attaches cleanly once the Y.Doc reflects the committed HTTP PATCH body",
  );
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
    liveInsertAcceptsBodyChange,
    liveInsertCommitResolvedAction,
    liveInsertCommitStart,
    liveInsertWindowKeydownEligible,
  } = require("@xmatrix/core-mbt");
  const { isTimelineItemSuppressedByLiveInsert } = require("./document-block-controls.tsx");

  // Explicit shortcut/blur commit dismisses the insert editor synchronously BEFORE await.
  assert.deepEqual(liveInsertCommitStart(false), {
    phase: 2,
    dismissEditorNow: true,
    suppressTimelineRow: false,
    silentPending: false,
  });

  // Seamless pause/keepup promotion keeps editor mounted while suppressing the timeline row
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
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "client:cid-1", messageId: "msg-1" }, undefined, suppressed), true);
  assert.equal(isTimelineItemSuppressedByLiveInsert({ id: "client:cid-1", messageId: "msg-1" }, new Set()), false);

  // Commit resolution: IME defers promotion, queued closeAfter cleanly dismisses instead of reopening edit.
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: false, queuedCloseAfter: false,
    hasBlockId: true, hasPromoteHandler: true, imeBusy: true,
  }), "defer_ime");
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: false, queuedCloseAfter: false,
    hasBlockId: true, hasPromoteHandler: true, imeBusy: false,
  }), "promote");
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: false, queuedCloseAfter: true,
    hasBlockId: true, hasPromoteHandler: true, imeBusy: false,
  }), "dismiss");
  assert.equal(liveInsertCommitResolvedAction({
    isInsert: true, closeAfter: false, dismissed: true, queuedCloseAfter: false,
    hasBlockId: true, hasPromoteHandler: true, imeBusy: false,
  }), "noop");

  // Dismissed editors reject trailing onBodyChange; window keydown capture is blocked during handoff.
  assert.equal(liveInsertAcceptsBodyChange(false), true);
  assert.equal(liveInsertAcceptsBodyChange(true), false);
  assert.equal(liveInsertWindowKeydownEligible(false, false, false), true);
  assert.equal(liveInsertWindowKeydownEligible(true, false, false), false);
  assert.equal(liveInsertWindowKeydownEligible(false, true, false), false);
  assert.equal(liveInsertWindowKeydownEligible(false, false, true), false);
});

test("live media buffer & IME promotion quiet-window MoonBit algebras prevent media disappearance and CJK interruption", () => {
  const {
    liveInsertPromotionWaitMs,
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

  // IME promotion gate: -1 while IME/key-grace busy, remaining ms during active typing, 0 once quiet.
  assert.equal(liveInsertPromotionWaitMs(true, 500, 350), -1);
  assert.equal(liveInsertPromotionWaitMs(false, 120, 350), 230);
  assert.equal(liveInsertPromotionWaitMs(false, 350, 350), 0);
});
