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

test("Law 4: initialPageSession starts isolated per page visit", () => {
  const pending = initialPageSession(true);
  assert.equal(pending.synced, true);
  assert.equal(pending.canEdit, true);
  assert.equal(isPageSessionDrawn(pending), false);
  assert.equal(isPageSessionDrawn({ ...pending, editorReady: true }), true);
});

test("Law 5: projectPageViewport partitions pens between margin and edge and classifies offscreen marks", () => {
  const agent = {
    key: "a1", name: "Claude", color: "#000", agent: true, blockId: "b1",
    face: { kind: "agent", name: "Claude" }, idle: false, anchor: "a1",
    editing: true, conversationId: "c1", detail: "writing", undoable: false,
  };
  const human = {
    key: "h1", name: "Ada", color: "#111", agent: false, blockId: "b2",
    face: { kind: "user", id: "u1", name: "Ada" }, idle: false, anchor: "h1",
    editing: true, conversationId: null, detail: "editing", undoable: false,
  };
  const base = {
    active: true, drawn: true, openInMargin: false, bottomRoom: 44, suggestedBy: "Claude",
    people: [agent, human], marginCards: [],
    anchorTops: new Map([["suggestion", 20], ["a1", 200], ["h1", 600], ["end", 700]]),
    previewTops: new Map(), viewport: { top: 100, height: 400 }, columnTop: 0, paddingTop: 16,
    scrollHeight: 1000, conversationName: () => "Design",
  };

  const narrow = projectPageViewport({ ...base, marginOn: false });
  assert.deepEqual(narrow.suggestionMark, { top: 16, away: "above" });
  assert.equal(narrow.edgePens.length, 1);
  assert.equal(narrow.edgePens[0].away, null);
  assert.equal(narrow.marginWriters.length, 0);
  assert.equal(narrow.edgeOffscreen.below.length, 1);
  assert.equal(narrow.scrollMarks.length, 2);

  const wide = projectPageViewport({ ...base, marginOn: true });
  assert.equal(wide.edgePens.length, 0);
  assert.equal(wide.marginWriters.length, 1);
  assert.equal(wide.marginWriters[0].channel, "Design");
  assert.equal(wide.edgeOffscreen.below.length, 0);
});
