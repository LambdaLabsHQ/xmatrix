import assert from "node:assert/strict";
import test from "node:test";
import {
  baseRevisionForChange,
  buildPageRecentChangeEntries,
  clampRecentChangesLimit,
} from "../dist/page-recent-changes.js";

test("clampRecentChangesLimit bounds invalid, small, and large inputs", () => {
  assert.equal(clampRecentChangesLimit(undefined), 12);
  assert.equal(clampRecentChangesLimit(Number.NaN), 12);
  assert.equal(clampRecentChangesLimit(0), 1);
  assert.equal(clampRecentChangesLimit(-5), 1);
  assert.equal(clampRecentChangesLimit(7.8), 7);
  assert.equal(clampRecentChangesLimit(200), 25);
});

test("baseRevisionForChange prefers explicit basedOnRevision and falls back to revision - 1", () => {
  assert.equal(baseRevisionForChange({ revision: 1, basedOnRevision: null }), null);
  assert.equal(baseRevisionForChange({ revision: 4, basedOnRevision: null }), 3);
  assert.equal(baseRevisionForChange({ revision: 5, basedOnRevision: 2 }), 2);
});

test("buildPageRecentChangeEntries computes per-revision glimpses, counts, and truncation", () => {
  const bodies = new Map([
    [1, "# Design\n\n## Lists\n\nOld bullet.\n\n## Mobile\n\nKeep steady.\n"],
    [2, "# Design\n\n## Lists\n\nNew bullet with Recent view.\n\n## Mobile\n\nKeep steady.\n"],
    [3, "# Design\n\n## Lists\n\nNew bullet with Recent view.\n\n## Mobile\n\nKeep steady.\nExtra mobile rule.\n"],
  ]);
  const revisions = [
    {
      revision: 3,
      kind: "edit",
      authors: [{ kind: "agent", id: "antigravity:1", label: "antigravity" }],
      conversationIds: ["ch-1"],
      basedOnRevision: 2,
      createdAt: "2026-12-11T00:30:00.000Z",
      result: { kind: "shipped", text: "Added mobile rule" },
    },
    {
      revision: 2,
      kind: "edit",
      authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
      conversationIds: [],
      basedOnRevision: 1,
      createdAt: "2026-12-11T00:20:00.000Z",
    },
  ];

  const entries = buildPageRecentChangeEntries(revisions, bodies);
  assert.equal(entries.length, 2);

  assert.equal(entries[0].revision, 3);
  assert.equal(entries[0].basedOnRevision, 2);
  assert.deepEqual(entries[0].result, { kind: "shipped", text: "Added mobile rule" });
  assert.equal(entries[0].addedLines, 1);
  assert.equal(entries[0].removedLines, 0);
  assert.equal(entries[0].glimpses[0].blockId, "mobile");
  assert.equal(entries[0].glimpses[0].section, "Mobile");
  assert.equal(entries[0].glimpses[0].kind, "added");

  assert.equal(entries[1].revision, 2);
  assert.equal(entries[1].addedLines, 1);
  assert.equal(entries[1].removedLines, 1);
  assert.equal(entries[1].glimpses[0].blockId, "lists");
  assert.equal(entries[1].glimpses[0].kind, "changed");

  const capped = buildPageRecentChangeEntries(revisions, bodies, 0);
  assert.equal(capped[0].glimpses.length, 0);
  assert.equal(capped[0].truncatedGlimpses, 1);
  assert.equal(capped[0].addedLines, 1);
});
