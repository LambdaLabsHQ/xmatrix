const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const {
  initialPageSession,
  isPageSessionDrawn,
  projectPageViewport,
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
  assert.equal(afterSync2.notice, "This page is over 256 KiB.");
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
