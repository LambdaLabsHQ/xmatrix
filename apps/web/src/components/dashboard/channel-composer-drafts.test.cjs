const assert = require("node:assert/strict");

const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { selectComposerInvocation, updateComposerInvocationDraft, composerSendDraft, selectComposerReference,
  invocationSelectionsEnvelope } = require("./composer-invocation-bindings.ts");
const { registrationMentionCandidates } = require("./registration-mention-candidates.ts");
const { parseAgentInvocationSelections, staticFace } = require("@xmatrix/protocol");
const { UserFacingProblem, describeError } = require("../../lib/user-facing-error.ts");
const { capturedDiagnosticPosts } = require("../../lib/diagnostic-posts-test-capture.cjs");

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
const selection = { start: 0, end: 6, text: "@codex", target: { kind: "registration", key } };

test("editing a picked Agent's context retires its target and the message still passes send validation", () => {
  const initial = selectComposerInvocation(undefined, "@codex task", selection);
  for (const body of ["x@codex task", "@codex:1 task", "> @codex task", "`@codex task`",
    "[@codex task](https://example.com)", "```\n@codex task\n```", "~~@codex task~~"]) {
    const edited = updateComposerInvocationDraft(initial, body);
    const sent = composerSendDraft(edited, body);
    assert.equal(sent.body, body);
    assert.deepEqual(sent.selections, [], body);
    const hash = "a".repeat(64);
    assert.doesNotThrow(() => parseAgentInvocationSelections({ schemaVersion: 1, sourceRevision: 1,
      sourceBodyHash: hash, selections: sent.selections }, {
      spaceId: "space", body: sent.body, bodyHash: hash, revision: 1,
    }));
    // Removing the surrounding syntax must not resurrect an old machine choice.
    assert.deepEqual(composerSendDraft(updateComposerInvocationDraft(edited, initial.body), initial.body).selections, []);
  }
  for (const body of ["(@codex task", "@codex! task", "😀 @codex task"]) {
    const edited = updateComposerInvocationDraft(initial, body);
    const sent = composerSendDraft(edited, body);
    assert.equal(sent.selections.length, 1, body);
    assert.deepEqual(sent.selections[0].target, selection.target);
  }
  // Drafts saved by an older client, and picks made within literal text, obey
  // the same rule without waiting for another keystroke.
  const body = "> @codex task";
  const quoted = { ...selection, start: 2, end: 8 };
  assert.deepEqual(composerSendDraft({ body, bindings: [quoted] }, body).selections, []);
  assert.deepEqual(selectComposerInvocation(undefined, body, quoted).bindings, []);
});

test("selected identities survive channel switching, attachment changes and immutable reads", () => {
  let book = emptyDraftBook(accountId("user-a"));
  const invocationDraft = selectComposerInvocation(undefined, "@codex task", selection);
  book = overChannel(book, channelKey("a"), (d) => ({ ...d, text: invocationDraft.body, invocationDraft }));
  book = overChannel(book, channelKey("b"), (d) => editText(d, "@codex"));
  book = overChannel(book, channelKey("a"), (d) => patchDraft(editText(d, "Please @codex task"), { attachments: [{ id: "file" }] }));
  const restored = readChannel(book, channelKey("a"));
  assert.deepEqual(composerSendDraft(restored.invocationDraft, restored.text).selections, [{ ...selection, start: 7, end: 13 }]);
  assert.equal(Object.isFrozen(restored.invocationDraft.bindings[0]), true);
  assert.equal(readChannel(book, channelKey("b")).invocationDraft, undefined);
});

test("editing selected text sends it as written, never bound to the old pick", () => {
  const initial = selectComposerInvocation(undefined, "@codex task", selection);
  const edited = updateComposerInvocationDraft(initial, "@claude task");
  assert.deepEqual(composerSendDraft(edited, edited.body).selections, []);
  const selected = selectComposerInvocation(edited, "@claude task", {
    start: 0, end: 7, text: "@claude", target: { kind: "capability", harness: "claude" },
  });
  assert.equal(composerSendDraft(selected, selected.body).selections[0].target.harness, "claude");
  const removed = updateComposerInvocationDraft(initial, " task");
  assert.deepEqual(composerSendDraft(removed, "task").selections, []);
});

test("UTF-16 spans survive send trimming and edits outside the selected token", () => {
  const body = "  😀 @codex task  ";
  const initial = selectComposerInvocation(undefined, body, { ...selection, start: 5, end: 11 });
  assert.deepEqual(composerSendDraft(initial, body.trim()).selections, [{ ...selection, start: 3, end: 9 }]);
  const appended = updateComposerInvocationDraft(initial, `${body}more`);
  assert.deepEqual(composerSendDraft(appended, appended.body).selections, [{ ...selection, start: 5, end: 11 }]);
  assert.deepEqual(updateComposerInvocationDraft(initial, "").bindings, []);
});

test("multiple selections preserve independent targets and an edited token loses only its own", () => {
  let draft = selectComposerInvocation(undefined, "@codex and @codex", selection);
  draft = selectComposerInvocation(draft, draft.body, { ...selection, start: 11, end: 17,
    target: { kind: "registration", key: { ...key, machineId: "second" } } });
  assert.equal(draft.bindings[1].target.key.machineId, "second");
  // A character typed against the second token may be inside it, so only that
  // pick is dropped; the text goes out as written, the first pick is kept.
  draft = updateComposerInvocationDraft(draft, "@codex and @codexx");
  assert.deepEqual(composerSendDraft(draft, draft.body).selections, [selection]);
  draft = updateComposerInvocationDraft(draft, "@codex and @other");
  assert.deepEqual(composerSendDraft(draft, draft.body).selections, [selection]);
});

test("normal completion has one capability per harness and explicit locations retain natural keys", () => {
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
  assert.deepEqual(candidates[0].invocationTarget, { kind: "capability", harness: "codex" });
  const selected = registrationMentionCandidates(existing, catalog, "codex/mac");
  assert.equal(selected.length, 1);
  assert.deepEqual(selected[0].invocationTarget, { kind: "registration", key: locations[1].key });
  // A harness row and its locations show the harness's face, not initials.
  assert.equal(staticFace(candidates[0].face).imageUrl, "/agent-vendors/openai.svg");
  assert.equal(staticFace(selected[0].face).imageUrl, "/agent-vendors/openai.svg");
  // An Agent its owner disabled is not offered, as a location or through its harness.
  const disabled = locations.map(location => ({ ...location, routingReady: false, routingBlocker: "owner_environment_disabled" }));
  assert.deepEqual(registrationMentionCandidates(existing, [{ harness: "codex", locations: disabled }], "codex/mac"), []);
  assert.equal(registrationMentionCandidates(existing, [{ harness: "codex", locations: disabled }], "")
    .filter(item => item.invocationTarget?.kind === "capability").length, 0);
  locations[1].state = "revoked";
  assert.deepEqual(registrationMentionCandidates(existing, catalog, "codex/mac"), []);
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
  assert.equal(selected[0].invocationTarget.key.machineId, "machine-1");
});

test("deleting one of two identical labels cannot silently retain the wrong machine", () => {
  let draft = selectComposerInvocation(undefined, "@codex @codex", selection);
  draft = selectComposerInvocation(draft, draft.body, { ...selection, start: 7, end: 13,
    target: { kind: "registration", key: { ...key, machineId: "other-machine" } } });
  draft = updateComposerInvocationDraft(draft, "@codex");
  assert.deepEqual(composerSendDraft(draft, draft.body).selections, []);
  const recovered = selectComposerInvocation(draft, draft.body, selection);
  assert.equal(composerSendDraft(recovered, recovered.body).selections[0].target.key.machineId, "machine");
});

test("picked references go out as id tokens and Agent spans are measured against the sent text", () => {
  const channelId = "da7dacaf-696f-477d-811e-a7cf8311a523";
  const pageId = "0b6c3f2e-1d1a-4c55-9a51-3e0f6d7c8b90";
  let draft = selectComposerReference(undefined, "see #发布 then @codex task", {
    start: 4, end: 7, text: "#发布", reference: `channel:${channelId}`,
  });
  draft = selectComposerInvocation(draft, draft.body, { ...selection, start: 13, end: 19 });
  draft = updateComposerInvocationDraft(draft, `${draft.body} [[Roadmap#Goals]]`);
  draft = selectComposerReference(draft, draft.body, {
    start: 25, end: 42, text: "[[Roadmap#Goals]]", reference: `page:${pageId}#goals`,
  });
  const sent = composerSendDraft(draft, draft.body);
  assert.equal(sent.body, `see channel:${channelId} then @codex task page:${pageId}#goals`);
  const at = sent.body.indexOf("@codex");
  assert.deepEqual(sent.selections, [{ ...selection, start: at, end: at + 6 }]);

  // Editing a picked name sends what was typed, with no id behind it.
  const edited = updateComposerInvocationDraft(draft, draft.body.replace("#发布", "#发"));
  assert.match(composerSendDraft(edited, edited.body).body, /^see #发 then/u);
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

test("session persistence restores unsent drafts and picks per user without leaking across accounts", () => {
  const storage = draftMemoryStorage();
  const invocationDraft = selectComposerInvocation(undefined, "@codex ship it", selection);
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

  // Reloading for user-a restores text, workspace target and picked Agent binding (never binary attachments).
  const reloaded = createDraftBook(accountId("user-a"), storage);
  assert.equal(reloaded.drafts.size, 1);
  const restored = readChannel(reloaded, channelKey("channel-1"));
  assert.equal(restored.text, "@codex ship it");
  assert.equal(restored.workspaceTarget, "/work/repo");
  assert.deepEqual(restored.attachments, []);
  assert.deepEqual(composerSendDraft(restored.invocationDraft, restored.text).selections, [selection]);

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

test("WEB-16: a stale @ pick on update is a user-facing refusal, not a browser defect", async (t) => {
  t.mock.method(console, "error", () => {});
  const sent = capturedDiagnosticPosts(t);
  const body = "@codex task";
  await assert.rejects(
    () => invocationSelectionsEnvelope(body, [{ ...selection, start: 1, end: 7 }], "space"),
    (error) => error instanceof UserFacingProblem && /no longer valid/u.test(error.message),
  );
  const shown = describeError(
    new UserFacingProblem("That @ mention pick is no longer valid. Clear it or pick the Agent again before sending.", true),
    "Couldn't update the message",
  );
  assert.match(shown.message, /no longer valid/);
  assert.equal(shown.retryable, true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 0);
});

test("WEB-16: draft labels are stripped so the envelope only carries wire fields", async () => {
  const body = "@codex task";
  const withLabel = { ...selection, label: "Codex on Workstation" };
  const envelope = await invocationSelectionsEnvelope(body, [withLabel], "space");
  assert.equal(envelope.selections.length, 1);
  assert.equal("label" in envelope.selections[0], false);
  assert.deepEqual(envelope.selections[0].target, selection.target);
});
