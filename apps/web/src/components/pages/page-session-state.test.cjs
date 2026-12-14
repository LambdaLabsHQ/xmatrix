const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  commentAnchorKey,
  initialPageSession,
  isPageSessionDrawn,
  projectPageViewport,
  reconcileCommentDraftAfterSend,
  shouldRestoreCommentDraftAfterFailure,
  stashUnsentComment,
  stepPageSession,
} = require("./page-session-state.ts");

test("Law 1: offline holds iff disconnected after local edit (unless underway on local-edit)", () => {
  let state = initialPageSession(false);
  assert.equal(state.offline, false);

  const underwayEdit = stepPageSession(state, { type: "local-edit" }, true);
  assert.equal(underwayEdit.offline, false, "underway creation is not offline");
  assert.equal(underwayEdit.edited, true);

  state = stepPageSession(state, { type: "local-edit" }, false);
  assert.equal(state.offline, true);

  state = stepPageSession(state, { type: "status", connected: true });
  assert.equal(state.offline, false);

  state = stepPageSession(state, { type: "status", connected: false });
  assert.equal(state.offline, true);
});

test("Law 2: synced clears outdated-server notice and preserves unrelated notices", () => {
  const outdated = stepPageSession(initialPageSession(false), { type: "error", code: "page_server_outdated" });
  assert.match(outdated.notice, /Live editing is being updated/);
  const afterSync = stepPageSession(outdated, { type: "synced" });
  assert.equal(afterSync.synced, true);
  assert.equal(afterSync.notice, null);

  const tooLarge = stepPageSession(initialPageSession(false), { type: "error", code: "page_body_too_large" });
  const afterSync2 = stepPageSession(tooLarge, { type: "synced" });
  assert.equal(afterSync2.notice, "This page is over 16 MiB.");
});

test("Law 3: session, access, committed, and error events update only their owned fields", () => {
  let state = initialPageSession(false);
  assert.equal(isPageSessionDrawn(state), false);
  state = stepPageSession(state, { type: "session", canEdit: true, headRevision: 4 });
  assert.deepEqual([state.canEdit, state.headRevision], [true, 4]);

  state = stepPageSession(state, { type: "committed", revision: 5, headRevision: 5 });
  assert.deepEqual([state.canEdit, state.headRevision], [true, 5]);

  state = stepPageSession(state, { type: "access", canRead: false, canEdit: false });
  assert.equal(state.canEdit, false);
  assert.equal(state.notice, "You no longer have access to this page.");

  state = stepPageSession(state, { type: "made", pageId: "p-1", seeded: true });
  assert.equal(state.notice, null);
});

test("Law 4: initialPageSession starts isolated per page visit and hydrates warm pooled sessions on Frame 0", () => {
  const pending = initialPageSession(true);
  assert.equal(pending.synced, true);
  assert.equal(pending.canEdit, true);
  assert.equal(isPageSessionDrawn(pending), false);
  assert.equal(isPageSessionDrawn({ ...pending, editorReady: true }), true);

  const warm = initialPageSession(false, {
    synced: true,
    connected: true,
    canEdit: true,
    headRevision: 42,
  });
  assert.equal(warm.synced, true);
  assert.equal(warm.connected, true);
  assert.equal(warm.canEdit, true);
  assert.equal(warm.headRevision, 42);
  assert.equal(isPageSessionDrawn({ ...warm, editorReady: true }), true);
});

test("Law 5: projectPageViewport classifies active suggestion mark relative to viewport", () => {
  const base = {
    active: true,
    drawn: true,
    bottomRoom: 44,
    suggestedBy: "Claude",
    viewport: { top: 100, height: 400 },
    columnTop: 0,
  };

  const above = projectPageViewport({ ...base, anchorTops: new Map([["suggestion", 20]]) });
  assert.deepEqual(above.suggestionMark, { top: 16, away: "above" });

  const visible = projectPageViewport({ ...base, anchorTops: new Map([["suggestion", 240]]) });
  assert.deepEqual(visible.suggestionMark, { top: 236, away: null });

  const below = projectPageViewport({ ...base, anchorTops: new Map([["suggestion", 500]]) });
  assert.deepEqual(below.suggestionMark, { top: 496, away: "below" });

  const inactive = projectPageViewport({ ...base, active: false, anchorTops: new Map([["suggestion", 240]]) });
  assert.equal(inactive.suggestionMark, null);
});

test("Law 6: parked offline session with hasSyncedOnce stays in live editor mode, and session-reset surfaces an explicit notice", () => {
  const parkedOffline = initialPageSession(false, {
    synced: false,
    hasSyncedOnce: true,
    connected: false,
    canEdit: true,
    headRevision: 12,
  });
  assert.equal(parkedOffline.synced, true, "reopening a previously synced offline session must not hide the live editor behind stale static HTML");
  assert.equal(parkedOffline.connected, false);
  assert.equal(parkedOffline.headRevision, 12);

  // When server metadata proves a newer revision exists and the disconnected parked session has not re-synced yet,
  // hold the live editor behind the fresher static preview until SyncStep2 catches up.
  const staleBehindServer = initialPageSession(false, {
    synced: false,
    hasSyncedOnce: true,
    connected: false,
    canEdit: true,
    headRevision: 12,
  }, 15);
  assert.equal(staleBehindServer.synced, false);

  // Once the session is synced (or at/ahead of expectedHeadRevision), live mode stays immediate.
  const caughtUp = initialPageSession(false, {
    synced: false,
    hasSyncedOnce: true,
    connected: false,
    canEdit: true,
    headRevision: 15,
  }, 15);
  assert.equal(caughtUp.synced, true);

  const edited = stepPageSession(parkedOffline, { type: "local-edit" }, false);
  assert.equal(edited.offline, true);
  const reset = stepPageSession(edited, { type: "session-reset", reason: "crdt_lineage_mismatch" });
  assert.equal(reset.connected, false);
  assert.equal(reset.offline, true);
  assert.match(reset.notice, /Document sync reset/u);

  const recovered = stepPageSession(reset, { type: "synced" });
  assert.equal(recovered.synced, true);
  assert.equal(recovered.notice, null);
});

test("Law 7: delayed comment send receipt only closes the exact confirmed draftId and never confuses identical quotes or reopened drafts", () => {
  const anchorA = { quote: "Shared quote", from: { clock: 1 }, to: { clock: 13 } };
  const anchorB = { quote: "Shared quote", from: { clock: 40 }, to: { clock: 52 } };
  const keyA = commentAnchorKey("blk-a", anchorA);
  const keyB = commentAnchorKey("blk-b", anchorB);
  assert.notEqual(keyA, keyB, "identical quotes in different blocks/positions must have distinct anchor keys");

  const sentDraft = { draftId: 1, blockId: "blk-a", anchor: anchorA, text: "Same comment" };

  // 1. Unchanged confirmed draft still open -> closes cleanly.
  assert.deepEqual(
    reconcileCommentDraftAfterSend(sentDraft, sentDraft, null),
    { closeCurrentDraft: true, clearUnsent: false, sentAnchorKey: keyA },
  );

  // 2. User continued typing in the same comment box (allocated draftId 2) -> keep open!
  const editedDraft = { ...sentDraft, draftId: 2, text: "Same comment + extra follow-up" };
  assert.deepEqual(
    reconcileCommentDraftAfterSend(editedDraft, sentDraft, null),
    { closeCurrentDraft: false, clearUnsent: false, sentAnchorKey: keyA },
  );

  // 3. Multi-passage stash map: stashing Passage B NEVER overwrites Passage A; A's receipt ONLY clears A!
  const stashes = new Map();
  stashUnsentComment(stashes, { draftId: 1, anchorKey: keyA, quote: "Shared quote", text: "Same comment" });
  stashUnsentComment(stashes, { draftId: 3, anchorKey: keyB, quote: "Shared quote", text: "Same comment" });
  assert.equal(stashes.size, 2, "stashing Passage B must preserve Passage A's stash independently");
  assert.equal(stashes.get(keyA)?.draftId, 1);
  assert.equal(stashes.get(keyB)?.draftId, 3);

  const receiptA = reconcileCommentDraftAfterSend(null, sentDraft, stashes);
  assert.deepEqual(receiptA, { closeCurrentDraft: false, clearUnsent: true, sentAnchorKey: keyA });
  if (receiptA.clearUnsent) stashes.delete(receiptA.sentAnchorKey);
  assert.equal(stashes.has(keyA), false, "confirmed Passage A stash is cleared");
  assert.equal(stashes.get(keyB)?.draftId, 3, "Passage B's identical-quote stash remains untouched");

  // 4. Stashing B alone (without A in map): A's receipt MUST NOT clear B!
  assert.deepEqual(
    reconcileCommentDraftAfterSend(null, sentDraft, stashes),
    { closeCurrentDraft: false, clearUnsent: false, sentAnchorKey: keyA },
  );

  // 5. User closed & reopened Passage A without editing (new object instance, SAME restored draftId 1) ->
  // receipt still recognizes it as the confirmed draft and closes + clears stash cleanly.
  const stashA = { draftId: 1, anchorKey: keyA, quote: "Shared quote", text: "Same comment" };
  const reopenedSameDraft = { draftId: 1, blockId: "blk-a", anchor: anchorA, text: "Same comment" };
  assert.deepEqual(
    reconcileCommentDraftAfterSend(reopenedSameDraft, sentDraft, stashA),
    { closeCurrentDraft: true, clearUnsent: true, sentAnchorKey: keyA },
  );

  // 6. Failure of a superseded older request (newer version succeeded OR user cleared and closed)
  // MUST NOT resurrect the stale draft into `unsent`, while failure of the latest draft stays recoverable.
  const latestByAnchor = new Map([[keyA, 2]]);
  assert.deepEqual(
    shouldRestoreCommentDraftAfterFailure(null, sentDraft, new Map(), latestByAnchor),
    { restoreToUnsent: false, sentAnchorKey: keyA },
    "superseded failed request must not resurrect stale text",
  );
  latestByAnchor.set(keyA, 1);
  assert.deepEqual(
    shouldRestoreCommentDraftAfterFailure(null, sentDraft, new Map(), latestByAnchor),
    { restoreToUnsent: true, sentAnchorKey: keyA },
    "latest failed request that is no longer open remains recoverable",
  );

  // 7. Stashing 65+ distinct passages never evicts earlier unsent drafts.
  const manyStashes = new Map();
  for (let i = 1; i <= 70; i++) {
    const key = commentAnchorKey(`blk-${i}`, { quote: `Q-${i}`, from: { clock: i }, to: { clock: i + 1 } });
    stashUnsentComment(manyStashes, { draftId: i, anchorKey: key, quote: `Q-${i}`, text: `Draft ${i}` });
  }
  const firstKey = commentAnchorKey("blk-1", { quote: "Q-1", from: { clock: 1 }, to: { clock: 2 } });
  assert.equal(manyStashes.size, 70);
  assert.equal(manyStashes.get(firstKey)?.text, "Draft 1", "earlier unsent drafts must never be evicted");
});
