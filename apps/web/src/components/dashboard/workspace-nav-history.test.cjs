const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  buildNavHistorySnapshot,
  createInitialNavHistory,
  inferNavEntryMeta,
  navShortcutDirection,
  pushNavHistory,
  readNavEntryIdFromState,
  replaceNavHistory,
  syncNavHistoryOnPopState,
  updateCurrentNavHistoryMeta,
  updateCurrentNavHistoryScrollTop,
  withNavEntryId,
} = require("./workspace-nav-history.ts");

test("push, back, forward, and forward-tail truncation follow viewing stack invariants", () => {
  let state = createInitialNavHistory("/app/lambda/channels/overview", {
    title: "Live Overview",
    kind: "flow",
  });
  let snap = buildNavHistorySnapshot(state);
  assert.equal(snap.canGoBack, false);
  assert.equal(snap.canGoForward, false);
  assert.equal(snap.previousEntry, null);
  assert.equal(snap.nextEntry, null);

  // Pushing the same path is a no-op.
  const dup = pushNavHistory(state, "/app/lambda/channels/overview");
  assert.equal(dup.pushed, false);
  assert.equal(dup.state, state);

  // Flow -> Memory Page A -> Memory Page B -> Settings.
  const pageA = pushNavHistory(state, "/app/lambda/pages?page=p-a", { title: "User Report", kind: "page" });
  assert.equal(pageA.pushed, true);
  state = pageA.state;

  const pageB = pushNavHistory(state, "/app/lambda/pages?page=p-b", { title: "Release Notes", kind: "page" });
  state = pageB.state;

  const settings = pushNavHistory(state, "/app/lambda/settings?section=billing", { title: "Settings", kind: "view" });
  state = settings.state;

  snap = buildNavHistorySnapshot(state);
  assert.equal(snap.canGoBack, true);
  assert.equal(snap.canGoForward, false);
  assert.equal(snap.previousEntry?.title, "Release Notes");
  assert.deepEqual(
    snap.backEntries.map((item) => [item.index, item.entry.title]),
    [[2, "Release Notes"], [1, "User Report"], [0, "Live Overview"]],
  );

  // Step back twice to Memory Page A.
  state = syncNavHistoryOnPopState(state, pageA.entry.id, pageA.entry.path);
  snap = buildNavHistorySnapshot(state);
  assert.equal(snap.index, 1);
  assert.equal(snap.canGoBack, true);
  assert.equal(snap.canGoForward, true);
  assert.equal(snap.previousEntry?.title, "Live Overview");
  assert.equal(snap.nextEntry?.title, "Release Notes");
  assert.deepEqual(
    snap.forwardEntries.map((item) => [item.index, item.entry.title]),
    [[2, "Release Notes"], [3, "Settings"]],
  );

  // Navigating to a new Flow from the middle truncates the forward tail.
  const flowC = pushNavHistory(state, "/app/lambda/channels/c-new", { title: "Bug Triage", kind: "flow" });
  state = flowC.state;
  snap = buildNavHistorySnapshot(state);
  assert.equal(snap.canGoBack, true);
  assert.equal(snap.canGoForward, false);
  assert.deepEqual(
    snap.entries.map((entry) => entry.title),
    ["Live Overview", "User Report", "Bug Triage"],
  );
});

test("pushNavHistory enforces maxEntries capacity without breaking index bounds", () => {
  let state = createInitialNavHistory("/app/s/channels/c-0", { title: "Flow 0", kind: "flow" });
  for (let i = 1; i <= 5; i += 1) {
    state = pushNavHistory(state, `/app/s/channels/c-${i}`, { title: `Flow ${i}`, kind: "flow" }, 3).state;
  }
  assert.equal(state.entries.length, 3);
  assert.equal(state.index, 2);
  assert.deepEqual(
    state.entries.map((entry) => entry.title),
    ["Flow 3", "Flow 4", "Flow 5"],
  );
});

test("replaceNavHistory updates current entry in place without adding a back step", () => {
  let state = createInitialNavHistory("/app");
  const initialId = state.entries[0].id;
  const replaced = replaceNavHistory(state, "/app/lambda/channels/live-overview");
  state = replaced.state;
  assert.equal(state.entries.length, 1);
  assert.equal(state.index, 0);
  assert.equal(state.entries[0].id, initialId);
  assert.equal(state.entries[0].path, "/app/lambda/channels/live-overview");
  assert.equal(state.entries[0].kind, "flow");

  // Live title sync updates the entry; subsequent hash-only or canonical slug replace preserves the title.
  state = updateCurrentNavHistoryMeta(state, { title: "Live Overview (实验)", kind: "flow" });
  const hashCleared = replaceNavHistory(state, "/app/lambda/channels/live-overview#doc:b1");
  assert.equal(hashCleared.state.entries[0].title, "Live Overview (实验)");
  assert.equal(hashCleared.state.entries[0].path, "/app/lambda/channels/live-overview#doc:b1");

  const slugCanonicalized = replaceNavHistory(
    hashCleared.state,
    "/app/lambda-slambda/channels/live-overview-cliveover",
    { preserveMeta: true },
  );
  assert.equal(slugCanonicalized.state.entries[0].title, "Live Overview (实验)");
  assert.equal(slugCanonicalized.state.entries[0].kind, "flow");
});

test("updateCurrentNavHistoryMeta preserves identity when unchanged and rejects stale paths", () => {
  let state = createInitialNavHistory("/app/lambda/pages?page=p1", { title: "Page 1", kind: "page" });
  const unchanged = updateCurrentNavHistoryMeta(state, { title: "Page 1", kind: "page" });
  assert.equal(unchanged, state);

  const stale = updateCurrentNavHistoryMeta(state, {
    title: "Old Flow",
    kind: "flow",
    path: "/app/lambda/channels/old-flow",
  });
  assert.equal(stale, state);
});

test("syncNavHistoryOnPopState handles adjacent path fallback and foreign history state", () => {
  let state = createInitialNavHistory("/app/s/channels/a", { title: "A", kind: "flow" });
  state = pushNavHistory(state, "/app/s/pages?page=b", { title: "B", kind: "page" }).state;

  // Missing entryId still matches adjacent previous entry by path.
  const backed = syncNavHistoryOnPopState(state, null, "/app/s/channels/a");
  assert.equal(backed.index, 0);

  // Missing entryId matches adjacent next entry by path.
  const forwarded = syncNavHistoryOnPopState(backed, null, "/app/s/pages?page=b");
  assert.equal(forwarded.index, 1);

  // Unknown external location resets cleanly to a single valid entry.
  const foreign = syncNavHistoryOnPopState(forwarded, 999, "/app/s/team");
  assert.equal(foreign.entries.length, 1);
  assert.equal(foreign.index, 0);
  assert.equal(foreign.entries[0].title, "Team");
});

test("inferNavEntryMeta and history state entry-id helpers classify routes accurately", () => {
  assert.deepEqual(inferNavEntryMeta("/app/lambda/channels/c1"), { title: "Flow", kind: "flow" });
  assert.deepEqual(inferNavEntryMeta("/app/lambda/pages?page=overview"), { title: "Overview", kind: "overview" });
  assert.deepEqual(inferNavEntryMeta("/app/lambda/pages?page=p-123"), { title: "Memory", kind: "page" });
  assert.deepEqual(inferNavEntryMeta("/app/lambda/settings?section=account"), { title: "Settings", kind: "view" });
  assert.deepEqual(inferNavEntryMeta("/app/lambda/agents?agent=codex"), { title: "Agents", kind: "view" });

  const stamped = withNavEntryId({ custom: true }, 7);
  assert.equal(readNavEntryIdFromState(stamped), 7);
  assert.equal(stamped?.custom, true);
  assert.equal(readNavEntryIdFromState(null), null);
  assert.equal(readNavEntryIdFromState({}), null);
});

test("updateCurrentNavHistoryScrollTop clamps, rounds, and preserves identity when unchanged", () => {
  let state = createInitialNavHistory("/app/lambda/pages?page=p1", { title: "Long Doc", kind: "page" });
  state = updateCurrentNavHistoryScrollTop(state, 412.6);
  assert.equal(state.entries[0].scrollTop, 413);
  assert.equal(updateCurrentNavHistoryScrollTop(state, 413), state);
  const reset = updateCurrentNavHistoryScrollTop(state, -50);
  assert.equal(reset.entries[0].scrollTop, 0);
});

test("navShortcutDirection matches VS Code and platform shortcuts and ignores IME/prevented events", () => {
  const base = { key: "", code: "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };
  // macOS: VS Code Ctrl+- / Ctrl+Shift+- AND Cmd+[ / Cmd+]
  assert.equal(navShortcutDirection({ ...base, ctrlKey: true, code: "Minus", key: "-" }, true), "back");
  assert.equal(navShortcutDirection({ ...base, ctrlKey: true, shiftKey: true, code: "Minus", key: "_" }, true), "forward");
  assert.equal(navShortcutDirection({ ...base, metaKey: true, code: "BracketLeft", key: "[" }, true), "back");
  assert.equal(navShortcutDirection({ ...base, metaKey: true, code: "BracketRight", key: "]" }, true), "forward");
  assert.equal(navShortcutDirection({ ...base, altKey: true, key: "ArrowLeft" }, true), null);

  // Windows / Linux: VS Code Alt+Left / Alt+Right
  assert.equal(navShortcutDirection({ ...base, altKey: true, key: "ArrowLeft" }, false), "back");
  assert.equal(navShortcutDirection({ ...base, altKey: true, key: "ArrowRight" }, false), "forward");
  assert.equal(navShortcutDirection({ ...base, ctrlKey: true, key: "-" }, false), null);

  // Guards
  assert.equal(navShortcutDirection({ ...base, altKey: true, key: "ArrowLeft", defaultPrevented: true }, false), null);
  assert.equal(navShortcutDirection({ ...base, altKey: true, key: "ArrowLeft", isComposing: true }, false), null);
});
