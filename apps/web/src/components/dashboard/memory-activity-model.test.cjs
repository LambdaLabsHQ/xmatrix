"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  formatMemoryReaderSummary,
  memoryActivityFromLinkSource,
  memoryActivityPresentation,
  resolveMemoryWindowActivity,
  resolveMemoryWindowDefaultDiff,
  selectPreferredConversationPageLinks,
} = require("./memory-activity-model.ts");

test("memoryActivityFromLinkSource maps every PageLink source to reader-facing activity", () => {
  assert.equal(memoryActivityFromLinkSource("edit"), "updated");
  assert.equal(memoryActivityFromLinkSource("read"), "read");
  assert.equal(memoryActivityFromLinkSource("jev"), "auto_linked");
  assert.equal(memoryActivityFromLinkSource("reference"), "referenced");
  assert.equal(memoryActivityFromLinkSource("manual"), "linked");
  assert.equal(memoryActivityFromLinkSource("migration"), "linked");
  assert.equal(memoryActivityFromLinkSource(null), "linked");

  assert.equal(memoryActivityPresentation("updated").label, "Memory updated");
  assert.equal(memoryActivityPresentation("updated").tone, "attention");
  assert.equal(memoryActivityPresentation("read").label, "Memory read");
  assert.equal(memoryActivityPresentation("read").tone, "secondary");
  assert.equal(memoryActivityPresentation("auto_linked").label, "Auto-linked");
  assert.equal(memoryActivityPresentation("auto_linked").tone, "secondary");
  assert.equal(memoryActivityPresentation("referenced").label, "Memory referenced");
  assert.equal(memoryActivityPresentation("linked").label, "Memory linked");
  assert.equal(memoryActivityPresentation("live").label, "Live");
});

test("formatMemoryReaderSummary deduplicates and bounds Agent reader badges", () => {
  assert.equal(formatMemoryReaderSummary(undefined), null);
  assert.equal(formatMemoryReaderSummary([]), null);
  assert.equal(formatMemoryReaderSummary([{ id: "ch:1", label: "   " }]), null);

  assert.deepEqual(
    formatMemoryReaderSummary([
      { id: "ch:1", label: "claude:1" },
      { id: "ch:1", label: "claude:1" },
    ]),
    { text: "claude:1", title: "Read by claude:1", labels: ["claude:1"] },
  );

  assert.deepEqual(
    formatMemoryReaderSummary([
      { id: "ch:1", label: "claude:1" },
      { id: "ch:2", label: "codex:2" },
    ]),
    {
      text: "claude:1, codex:2",
      title: "Read by claude:1, codex:2",
      labels: ["claude:1", "codex:2"],
    },
  );

  assert.deepEqual(
    formatMemoryReaderSummary([
      { id: "ch:1", label: "claude:1" },
      { id: "ch:2", label: "codex:2" },
      { id: "ch:3", label: "antigravity:3" },
    ]),
    {
      text: "claude:1, codex:2 +1",
      title: "Read by claude:1, codex:2, antigravity:3",
      labels: ["claude:1", "codex:2", "antigravity:3"],
    },
  );
});

test("resolveMemoryWindowActivity upgrades Flow-authored latest revisions unless scoped diff is untouched", () => {
  const revisionInFlow = { kind: "edit", conversationIds: ["chan-1"] };
  const revisionElsewhere = { kind: "edit", conversationIds: ["chan-other"] };
  const suggestionInFlow = { kind: "suggestion", conversationIds: ["chan-1"] };

  assert.equal(
    resolveMemoryWindowActivity({
      embeddedInEditCard: true,
      explicitActivity: "updated",
      hostContainerId: "chan-1",
      revisionInfo: revisionInFlow,
    }),
    "live",
  );

  // Legacy DB row where link source stayed "read" after an edit in the same Flow.
  assert.equal(
    resolveMemoryWindowActivity({
      explicitActivity: "read",
      hostContainerId: "chan-1",
      revisionInfo: revisionInFlow,
      sectionDiffState: "unknown",
    }),
    "updated",
  );
  assert.equal(
    resolveMemoryWindowActivity({
      explicitActivity: "read",
      hostContainerId: "chan-1",
      revisionInfo: revisionInFlow,
      sectionDiffState: "scoped",
    }),
    "updated",
  );

  // If the same Flow edited a different section on this page, keep an untouched read/ref as read/referenced.
  assert.equal(
    resolveMemoryWindowActivity({
      explicitActivity: "referenced",
      hostContainerId: "chan-1",
      revisionInfo: revisionInFlow,
      sectionDiffState: "unscoped",
    }),
    "referenced",
  );

  // A page edited in another Flow stays "read".
  assert.equal(
    resolveMemoryWindowActivity({
      explicitActivity: "read",
      hostContainerId: "chan-1",
      revisionInfo: revisionElsewhere,
    }),
    "read",
  );

  // A pending suggestion does not mark Memory as updated yet.
  assert.equal(
    resolveMemoryWindowActivity({
      explicitActivity: "read",
      hostContainerId: "chan-1",
      revisionInfo: suggestionInFlow,
    }),
    "read",
  );

  // Saving an inline edit upgrades the card immediately to "updated".
  assert.equal(
    resolveMemoryWindowActivity({
      explicitActivity: "read",
      justSavedLocally: true,
      hostContainerId: "chan-1",
      revisionInfo: revisionElsewhere,
    }),
    "updated",
  );
});

test("resolveMemoryWindowDefaultDiff defaults to diff for updated windows and respects user overrides and fallbacks", () => {
  const base = {
    embeddedInEditCard: false,
    placedBlock: false,
    previousRevision: 29,
    editing: false,
    userOverride: null,
    activity: "updated",
    diffLoadFailed: false,
    diffLoadedEmpty: false,
  };

  assert.equal(resolveMemoryWindowDefaultDiff(base), true);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, activity: "read" }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, activity: "referenced" }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, activity: "linked" }), false);

  // Explicit user toggle always wins (both turning off on updated and turning on on read).
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, userOverride: false }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, activity: "read", userOverride: true }), true);

  // Automatic default falls back cleanly to live body on error, empty diff, or when the latest revision touched another section.
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, diffLoadFailed: true }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, diffLoadedEmpty: true }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, sectionDiffState: "unscoped" }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, sectionDiffState: "scoped" }), true);
  // Explicit user click still reveals error/empty/unscoped-page-diff feedback.
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, userOverride: true, diffLoadFailed: true }), true);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, userOverride: true, sectionDiffState: "unscoped" }), true);

  // Never active inside edit cards, placed blocks, r1 pages, or while editing.
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, embeddedInEditCard: true }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, placedBlock: true }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, previousRevision: null }), false);
  assert.equal(resolveMemoryWindowDefaultDiff({ ...base, editing: true }), false);
});

test("selectPreferredConversationPageLinks prefers edit links over reads and preserves open discussion quotes", () => {
  const links = [
    {
      linkId: "l1",
      conversationId: "c1",
      pageId: "p-edited",
      blockId: "status",
      source: "read",
      createdAt: "2026-12-08T10:00:00Z",
      lastSeenAt: "2026-12-08T10:00:00Z",
    },
    {
      linkId: "l2",
      conversationId: "c1",
      pageId: "p-edited",
      blockId: "rollout",
      source: "edit",
      createdAt: "2026-12-08T10:01:00Z",
      lastSeenAt: "2026-12-08T10:01:00Z",
    },
    {
      linkId: "l3",
      conversationId: "c1",
      pageId: "p-whole",
      blockId: "",
      source: "read",
      createdAt: "2026-12-08T10:00:00Z",
      lastSeenAt: "2026-12-08T10:00:00Z",
    },
    {
      linkId: "l4",
      conversationId: "c1",
      pageId: "p-whole",
      blockId: "",
      source: "edit",
      createdAt: "2026-12-08T10:02:00Z",
      lastSeenAt: "2026-12-08T10:02:00Z",
    },
    {
      linkId: "l5",
      conversationId: "c1",
      pageId: "p-quote",
      blockId: "intro",
      source: "edit",
      createdAt: "2026-12-08T10:00:00Z",
      lastSeenAt: "2026-12-08T10:00:00Z",
    },
    {
      linkId: "l6",
      conversationId: "c1",
      pageId: "p-quote",
      blockId: "intro",
      source: "manual",
      createdAt: "2026-12-08T10:03:00Z",
      lastSeenAt: "2026-12-08T10:03:00Z",
      anchor: { quote: "Keep this concise.", from: 0, to: 18 },
      resolvedAt: null,
    },
  ];

  const selected = new Map(selectPreferredConversationPageLinks(links, null, 12));
  assert.equal(selected.get("p-edited").blockId, "rollout");
  assert.equal(selected.get("p-edited").source, "edit");
  assert.equal(selected.get("p-whole").source, "edit");
  assert.equal(selected.get("p-quote").quote, "Keep this concise.");
  assert.equal(selected.get("p-quote").source, "edit");
});
