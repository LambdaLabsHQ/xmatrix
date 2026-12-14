const assert = require("node:assert/strict");

const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { updateComposerInvocationDraft, composerSendDraft, selectComposerReference } = require("./composer-invocation-bindings.ts");
const { registrationMentionCandidates } = require("./registration-mention-candidates.ts");
const { completeLaunchFragment } = require("./auto-launch-completion.ts");
const { staticFace } = require("@xmatrix/protocol");

const {
  accountId,
  channelKey,
  clearPersistedDraftBook,
  createDraftBook,
  editText,
  emptyDraft,
  emptyDraftBook,
  hasAnyDraftAttachments,
  isDraftEmpty,
  mergeHydratedDraftBook,
  overChannel,
  patchDraft,
  persistDraftBook,
  readChannel,
} = require("./composer-draft-algebra.ts");

test("empty drafts report as empty and omit book entries", () => {
  assert.equal(isDraftEmpty(emptyDraft()), true);
  const book = overChannel(emptyDraftBook(accountId("user-a")), channelKey("channel-a"), () => emptyDraft());
  assert.equal(book.drafts.has(channelKey("channel-a")), false);
});

test("drafts are isolated per channel and restored independently", () => {
  let book = emptyDraftBook(accountId("user-a"));
  book = overChannel(book, channelKey("channel-a"), (d) =>
    patchDraft(editText(d, "hello a"), { workspaceTarget: "/work/project", attachments: [{ id: "att-a" }] }));
  book = overChannel(book, channelKey("channel-b"), (d) => editText(d, "hello b"));

  const draftA = readChannel(book, channelKey("channel-a"));
  assert.equal(draftA.text, "hello a");
  assert.equal(draftA.workspaceTarget, "/work/project");
  assert.deepEqual(draftA.attachments, [{ id: "att-a" }]);

  const draftB = readChannel(book, channelKey("channel-b"));
  assert.equal(draftB.text, "hello b");
  assert.equal(draftB.workspaceTarget, null);
  assert.deepEqual(draftB.attachments, []);

  assert.equal(readChannel(book, channelKey("channel-c")), emptyDraft());
  assert.equal(readChannel(book, null), emptyDraft());
});

test("drafts are frozen so callers cannot mutate stored state", () => {
  const book = overChannel(emptyDraftBook(accountId("user-a")), channelKey("channel-a"), (d) =>
    patchDraft(editText(d, "with attachment"), { attachments: [{ id: "att-1" }] }));

  const restored = readChannel(book, channelKey("channel-a"));
  assert.equal(Object.isFrozen(restored), true);
  assert.equal(Object.isFrozen(restored.attachments), true);
  assert.deepEqual(restored.attachments, [{ id: "att-1" }]);
});

test("clearing removes only the requested channel draft", () => {
  let book = emptyDraftBook(accountId("user-a"));
  book = overChannel(book, channelKey("channel-a"), (d) => editText(d, "a"));
  book = overChannel(book, channelKey("channel-b"), (d) => editText(d, "b"));

  const afterClear = overChannel(book, channelKey("channel-a"), () => emptyDraft());
  assert.equal(afterClear.drafts.has(channelKey("channel-a")), false);
  assert.equal(afterClear.drafts.has(channelKey("channel-b")), true);
});

test("overwriting a channel draft with empty content deletes the entry", () => {
  let book = overChannel(emptyDraftBook(accountId("user-a")), channelKey("channel-a"), (d) =>
    patchDraft(editText(d, "temporary"), { workspaceTarget: "/work/project", attachments: [{ id: "x" }] }));
  book = overChannel(book, channelKey("channel-a"), () => emptyDraft());
  assert.equal(book.drafts.has(channelKey("channel-a")), false);
});

const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine", harness: "codex" };

test("normal completion has one capability per harness and explicit locations write canonical machine: tags", () => {
  const locations = ["Workstation", "MacBook"].map((machineName, index) => ({
    key: { ...key, machineId: `machine-${index}` }, machineName, ownerName: "Owner", displayName: "codex",
    state: "enabled", routingReady: true,
  }));
  const catalog = [{ harness: "codex", locations }];
  const existing = [{ id: "legacy-1", kind: "agent", completionSuffix: ":" },
    { id: "legacy-2", kind: "agent", completionSuffix: ":" }, { id: "human", kind: "user" },
    { id: "instance", kind: "agent", mention: "codex:1", status: "busy", completionSuffix: " " }];
  const candidates = registrationMentionCandidates(existing, catalog, "");
  assert.equal(candidates.filter(item => item.kind === "agent").length, 2);
  assert.equal(candidates.find(item => item.id === "instance").mention, "codex:1");
  assert.equal(candidates[0].summonHarness, "codex");
  assert.equal(candidates[0].launchTags, undefined);
  const selected = registrationMentionCandidates(existing, catalog, "codex/mac");
  assert.equal(selected.length, 1);
  assert.equal(selected[0].summonHarness, "codex");
  assert.deepEqual(selected[0].launchTags, { harness: "codex", machine: "MacBook" });
  const completed = completeLaunchFragment("@codex/mac", { start: 0, end: 10, tokenEnd: 10, query: "codex/mac" }, selected[0].launchTags);
  assert.equal(completed.value, "@codex machine:MacBook ");
  // A harness row and its locations show the harness's face, not initials.
  assert.equal(staticFace(candidates[0].face).imageUrl, "/agent-vendors/openai.svg");
  assert.equal(staticFace(selected[0].face).imageUrl, "/agent-vendors/openai.svg");
  // An Agent its owner disabled is not offered, as a location or through its harness.
  const disabled = locations.map(location => ({ ...location, routingReady: false, routingBlocker: "owner_environment_disabled" }));
  assert.deepEqual(registrationMentionCandidates(existing, [{ harness: "codex", locations: disabled }], "codex/mac"), []);
  assert.equal(registrationMentionCandidates(existing, [{ harness: "codex", locations: disabled }], "")
    .filter(item => item.summonHarness && !item.launchTags).length, 0);
  locations[1].state = "revoked";
  assert.deepEqual(registrationMentionCandidates(existing, catalog, "codex/mac"), []);
});

test("duplicate machine names in @harness/ location picker fall back to unambiguous machineId", () => {
  const locations = [
    { key: { ...key, ownerUserId: "owner-1", machineId: "machine:aaa" }, machineName: "MacBook", ownerName: "Alice", displayName: "codex", state: "enabled", routingReady: true },
    { key: { ...key, ownerUserId: "owner-2", machineId: "machine:bbb" }, machineName: "MacBook", ownerName: "Bob", displayName: "codex", state: "enabled", routingReady: true },
  ];
  const selected = registrationMentionCandidates([], [{ harness: "codex", locations }], "codex/bob");
  assert.equal(selected.length, 1);
  assert.deepEqual(selected[0].launchTags, { harness: "codex", machine: "machine:bbb" });
  const completed = completeLaunchFragment("@codex/bob", { start: 0, end: 10, tokenEnd: 10, query: "codex/bob" }, selected[0].launchTags);
  assert.equal(completed.value, "@codex machine:machine:bbb ");
});

test("a harness enabled here but not ready is listed, unselectable, with why", () => {
  // 2026-11-16: antigravity's default model was not in its catalog, and the
  // harness vanished from @ with no reason anyone could see.
  const location = { key: { ...key, harness: "antigravity" }, machineName: "srv", ownerName: "Owner", displayName: "antigravity",
    state: "enabled", routingReady: false, routingBlocker: "model_unavailable", canDescribe: true,
    profile: { description: "Gemini agent", revision: 1 } };
  const [row] = registrationMentionCandidates([], [{ harness: "antigravity", locations: [location] }], "anti");
  assert.equal(row.unavailable, "No model available");
  assert.equal(row.description, "No model available");
  assert.equal(row.profileInvite, false);
  const ready = registrationMentionCandidates([], [{ harness: "antigravity", locations: [location,
    { ...location, key: { ...location.key, machineId: "other" }, routingReady: true, routingBlocker: undefined }] }], "anti");
  assert.equal(ready[0].unavailable, undefined, "one ready location makes the harness selectable");
  assert.equal(ready[0].description, "Gemini agent");
});

test("an offline location stays in the list and is not selectable", () => {
  const locations = ["Workstation", "Laptop"].map((machineName, index) => ({
    key: { spaceId: "space", ownerUserId: "owner", machineId: `machine-${index}`, harness: "codex" },
    machineName, ownerName: "Owner", displayName: "codex", state: "enabled", routingReady: true,
    live: { machine: { online: index === 0 }, running: [] },
  }));
  const selected = registrationMentionCandidates([], [{ harness: "codex", locations }], "codex/lap");
  assert.equal(selected.length, 1);
  assert.equal(selected[0].unavailable, "Offline");
  assert.equal(selected[0].description, "Offline");
  assert.deepEqual(selected[0].launchTags, { harness: "codex", machine: "Laptop" });
});

test("picked references go out as id tokens while @ mentions stay canonical body text", () => {
  const channelId = "da7dacaf-696f-477d-811e-a7cf8311a523";
  const pageId = "0b6c3f2e-1d1a-4c55-9a51-3e0f6d7c8b90";
  let draft = selectComposerReference(undefined, "see #发布 then @codex task", {
    start: 4, end: 7, text: "#发布", reference: `channel:${channelId}`,
  });
  draft = updateComposerInvocationDraft(draft, `${draft.body} [[Roadmap#Goals]]`);
  draft = selectComposerReference(draft, draft.body, {
    start: 25, end: 42, text: "[[Roadmap#Goals]]", reference: `page:${pageId}#goals`,
  });
  const sent = composerSendDraft(draft, draft.body);
  assert.equal(sent.body, `see channel:${channelId} then @codex task page:${pageId}#goals`);

  // Editing a picked name sends what was typed, with no id behind it.
  const edited = updateComposerInvocationDraft(draft, draft.body.replace("#发布", "#发"));
  assert.match(composerSendDraft(edited, edited.body).body, /^see #发 then/u);
});

test("reference bindings survive channel switching, trimming, and immutable reads", () => {
  let book = emptyDraftBook(accountId("user-a"));
  const channelId = "da7dacaf-696f-477d-811e-a7cf8311a523";
  const invocationDraft = selectComposerReference(undefined, "#发布 task", {
    start: 0, end: 3, text: "#发布", reference: `channel:${channelId}`,
  });
  book = overChannel(book, channelKey("a"), (d) => ({ ...d, text: invocationDraft.body, invocationDraft }));
  book = overChannel(book, channelKey("b"), (d) => editText(d, "@codex"));
  book = overChannel(book, channelKey("a"), (d) => patchDraft(editText(d, "  Please #发布 task"), { attachments: [{ id: "file" }] }));
  book = overChannel(book, channelKey("a"), (d) => editText(d, `${d.text}  `));
  const restored = readChannel(book, channelKey("a"));
  assert.equal(composerSendDraft(restored.invocationDraft, restored.text.trim()).body, `Please channel:${channelId} task`);
  assert.equal(Object.isFrozen(restored.invocationDraft.bindings[0]), true);
  assert.equal(readChannel(book, channelKey("b")).invocationDraft, undefined);
});

function draftMemoryStorage() {
  const entries = new Map();
  return {
    entries,
    getItem: (key) => (entries.has(key) ? entries.get(key) : null),
    setItem: (key, value) => { entries.set(key, String(value)); },
    removeItem: (key) => { entries.delete(key); },
  };
}

test("session persistence restores unsent drafts and reference picks per user without leaking across accounts", () => {
  const storage = draftMemoryStorage();
  const channelId = "da7dacaf-696f-477d-811e-a7cf8311a523";
  const invocationDraft = selectComposerReference(undefined, "#发布 @codex ship it", {
    start: 0, end: 3, text: "#发布", reference: `channel:${channelId}`,
  });
  const first = overChannel(emptyDraftBook(accountId("user-a")), channelKey("channel-1"), (d) =>
    patchDraft(
      { ...d, text: invocationDraft.body, invocationDraft },
      { workspaceTarget: "/work/repo", attachments: [{ id: "att-1" }] },
    ));
  assert.equal(hasAnyDraftAttachments(first), true);
  persistDraftBook(first, storage);

  // Another account cannot read user-a's saved drafts.
  const otherUser = createDraftBook(accountId("user-b"), storage);
  assert.equal(otherUser.drafts.size, 0);

  // Reloading for user-a restores text, workspace target and reference binding (never binary attachments).
  const reloaded = createDraftBook(accountId("user-a"), storage);
  assert.equal(reloaded.drafts.size, 1);
  const restored = readChannel(reloaded, channelKey("channel-1"));
  assert.equal(restored.text, "#发布 @codex ship it");
  assert.equal(restored.workspaceTarget, "/work/repo");
  assert.deepEqual(restored.attachments, []);
  assert.equal(composerSendDraft(restored.invocationDraft, restored.text).body, `channel:${channelId} @codex ship it`);

  // Existing in-memory edits win over stored copies on hydration.
  const edited = overChannel(emptyDraftBook(accountId("user-a")), channelKey("channel-1"), (d) => editText(d, "newer draft"));
  const merged = mergeHydratedDraftBook(edited, createDraftBook(accountId("user-a"), storage));
  assert.equal(readChannel(merged, channelKey("channel-1")).text, "newer draft");

  // Clearing drafts on logout removes persisted storage.
  clearPersistedDraftBook("user-a", storage);
  assert.equal(storage.entries.size, 0);
});

test("session persistence bounds stored channels and survives corrupted storage", () => {
  const storage = draftMemoryStorage();
  let book = emptyDraftBook(accountId("user-a"));
  for (let index = 0; index < 25; index += 1) {
    book = overChannel(book, channelKey(`channel-${index}`), (d) => editText(d, `draft ${index}`));
  }
  persistDraftBook(book, storage);
  const restored = createDraftBook(accountId("user-a"), storage);
  assert.equal(restored.drafts.size, 20);
  assert.equal(restored.drafts.has(channelKey("channel-0")), false);
  assert.equal(restored.drafts.has(channelKey("channel-24")), true);

  storage.setItem("xmatrix:composer-drafts:v1:user-a", "{corrupt");
  const fromCorrupt = createDraftBook(accountId("user-a"), storage);
  assert.equal(fromCorrupt.drafts.size, 0);
});
