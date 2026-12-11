const test = require("node:test");
const assert = require("node:assert/strict");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  assignFlowLinkedMemoryEntries,
  groupFlowMemoryTrailItems,
  parseFlowMemoryIsoMs,
  resolveFlowMemoryOwnerMessageId,
} = require("./flow-linked-memory-model.ts");

const P_SPEC = "267f5468-ba71-5e2d-8c62-cedf88ea7a42";
const P_FLOW = "bdc4bf6c-8e7d-47c2-aa2a-1ecaf2bcecea";
const P_EDITED = "33333333-3333-4333-8333-333333333333";

test("attaches Agent page reads to the Agent reply block that followed them", () => {
  const result = assignFlowLinkedMemoryEntries(
    [
      {
        pageId: P_SPEC,
        blockId: "",
        quote: null,
        createdAt: "2026-12-08T19:18:35.000Z",
        lastSeenAt: "2026-12-08T19:18:35.000Z",
      },
      {
        pageId: P_FLOW,
        blockId: "flow-memory",
        quote: null,
        createdAt: "2026-12-08T19:18:55.000Z",
        lastSeenAt: "2026-12-08T19:18:55.000Z",
      },
    ],
    [
      { id: "m1", sentAt: "2026-12-08T19:17:57.000Z", body: "Can we remove this bar?", isAgent: false },
      { id: "m2", sentAt: "2026-12-08T19:21:50.000Z", body: "Yes, removed it.", isAgent: true },
    ],
  );

  assert.equal(result.headerEntries.length, 0);
  assert.deepEqual(
    (result.byMessageId.get("m2") ?? []).map((entry) => entry.pageId),
    [P_SPEC, P_FLOW],
  );
  assert.equal(result.byMessageId.has("m1"), false);
});

test("deduplicates pages already shown via PageEditCard or inline prose reference", () => {
  const result = assignFlowLinkedMemoryEntries(
    [
      { pageId: P_EDITED, blockId: "status", quote: null, createdAt: "2026-12-08T19:18:00.000Z", lastSeenAt: "2026-12-08T19:18:00.000Z" },
      { pageId: P_SPEC, blockId: "", quote: null, createdAt: "2026-12-08T19:18:10.000Z", lastSeenAt: "2026-12-08T19:18:10.000Z" },
      { pageId: P_FLOW, blockId: "status", quote: null, createdAt: "2026-12-08T19:18:20.000Z", lastSeenAt: "2026-12-08T19:18:20.000Z" },
    ],
    [
      {
        id: "m1",
        sentAt: "2026-12-08T19:19:00.000Z",
        body: `Checked page:${P_SPEC} and page:${P_FLOW}#status`,
        isAgent: true,
        editedPageIds: [P_EDITED],
        embeddedKeys: [`${P_FLOW}#status`],
      },
    ],
  );

  assert.equal(result.headerEntries.length, 0);
  assert.equal(result.byMessageId.size, 0);
});

test("places linked Memory into headerEntries when the Flow has no messages yet or starts from a discussion quote", () => {
  const emptyResult = assignFlowLinkedMemoryEntries(
    [
      { pageId: P_FLOW, blockId: "status", quote: null, createdAt: "2026-12-08T19:18:00.000Z", lastSeenAt: "2026-12-08T19:18:00.000Z" },
    ],
    [],
  );
  assert.deepEqual(emptyResult.headerEntries.map((entry) => entry.pageId), [P_FLOW]);

  const discussionResult = assignFlowLinkedMemoryEntries(
    [
      {
        pageId: P_FLOW,
        blockId: "status",
        quote: "Flow and Memory are one object.",
        createdAt: "2026-12-08T19:17:50.000Z",
        lastSeenAt: "2026-12-08T19:17:50.000Z",
      },
    ],
    [
      { id: "m1", sentAt: "2026-12-08T19:18:00.000Z", body: "Let's refine this.", isAgent: false },
    ],
  );
  assert.deepEqual(discussionResult.headerEntries.map((entry) => entry.pageId), [P_FLOW]);
  assert.equal(discussionResult.byMessageId.size, 0);
});

test("keeps section-scoped link even when prose only cites bare page:<id>, and honors excludePageId", () => {
  const result = assignFlowLinkedMemoryEntries(
    [
      { pageId: P_FLOW, blockId: "status", quote: null, createdAt: "2026-12-08T19:18:00.000Z", lastSeenAt: "2026-12-08T19:18:00.000Z" },
      { pageId: P_SPEC, blockId: "", quote: null, createdAt: "2026-12-08T19:18:05.000Z", lastSeenAt: "2026-12-08T19:18:05.000Z" },
    ],
    [
      { id: "m1", sentAt: "2026-12-08T19:19:00.000Z", body: `See page:${P_FLOW}`, isAgent: true },
    ],
    { excludePageId: P_SPEC },
  );

  assert.deepEqual(
    (result.byMessageId.get("m1") ?? []).map((entry) => `${entry.pageId}#${entry.blockId}`),
    [`${P_FLOW}#status`],
  );
});

test("resolveFlowMemoryOwnerMessageId matches exact Agent instance even when another Agent replies first or the block was edited in place", () => {
  const timed = [
    {
      message: { id: "m-claude-1", sentAt: "2026-12-08T19:18:00.000Z", body: "Working", isAgent: true, senderInstanceId: "ch:1" },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-08T19:18:00.000Z"),
    },
    {
      message: { id: "m-codex-1", sentAt: "2026-12-08T19:18:10.000Z", body: "Peer reply", isAgent: true, senderInstanceId: "ch:2" },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-08T19:18:10.000Z"),
    },
  ];
  // Claude reads after posting its progress block (which it edits in place), after Codex posted a peer block.
  const ownerId = resolveFlowMemoryOwnerMessageId(
    parseFlowMemoryIsoMs("2026-12-08T19:18:20.000Z"),
    timed,
    "m-codex-1",
    { kind: "agent", id: "ch:1" },
  );
  assert.equal(ownerId, "m-claude-1");
});

test("resolveFlowMemoryOwnerMessageId keeps an in-place edited Agent block as owner even after later turns arrive", () => {
  const timedBefore = [
    {
      message: {
        id: "m-codex-1",
        sentAt: "2026-12-09T21:14:37.000Z",
        editedAt: "2026-12-09T21:16:55.000Z",
        body: "Updated page",
        isAgent: true,
        senderInstanceId: "ch:4",
      },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-09T21:14:37.000Z"),
    },
  ];
  const timedAfter = [
    ...timedBefore,
    {
      message: {
        id: "m-human-2",
        sentAt: "2026-12-09T21:28:55.000Z",
        body: "Mem card jumped!",
        isAgent: false,
      },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-09T21:28:55.000Z"),
    },
    {
      message: {
        id: "m-codex-2",
        sentAt: "2026-12-09T21:29:14.000Z",
        body: "Investigating",
        isAgent: true,
        senderInstanceId: "ch:4",
      },
      sentAtMs: parseFlowMemoryIsoMs("2026-12-09T21:29:14.000Z"),
    },
  ];
  const editAtMs = parseFlowMemoryIsoMs("2026-12-09T21:16:34.000Z");

  assert.equal(
    resolveFlowMemoryOwnerMessageId(editAtMs, timedBefore, "m-codex-1", { kind: "agent", id: "ch:4" }),
    "m-codex-1",
  );
  // Once Daniel posts a new turn and codex:4 replies below it, the 21:16 Memory card MUST stay on m-codex-1.
  assert.equal(
    resolveFlowMemoryOwnerMessageId(editAtMs, timedAfter, "m-codex-2", { kind: "agent", id: "ch:4" }),
    "m-codex-1",
  );
  // Same stability even without editedAt when a human turn intervened between the touch and the later Agent reply.
  const withoutEditedAt = timedAfter.map((item) => ({
    ...item,
    message: { ...item.message, editedAt: undefined },
  }));
  assert.equal(
    resolveFlowMemoryOwnerMessageId(editAtMs, withoutEditedAt, "m-codex-2", { kind: "agent", id: "ch:4" }),
    "m-codex-1",
  );
  // And for a brand-new touch AFTER the human turn, it still attaches to m-codex-2.
  const newTurnTouchMs = parseFlowMemoryIsoMs("2026-12-09T21:29:05.000Z");
  assert.equal(
    resolveFlowMemoryOwnerMessageId(newTurnTouchMs, withoutEditedAt, "m-codex-2", { kind: "agent", id: "ch:4" }),
    "m-codex-2",
  );
  // Non-actor fallback (legacy page_links) also stays on m-codex-1 across later human/agent turns.
  assert.equal(
    resolveFlowMemoryOwnerMessageId(editAtMs, timedAfter.slice(0, 2), "m-human-2"),
    "m-codex-1",
  );
  assert.equal(
    resolveFlowMemoryOwnerMessageId(editAtMs, withoutEditedAt.slice(0, 2), "m-human-2"),
    "m-codex-1",
  );
  assert.equal(
    resolveFlowMemoryOwnerMessageId(editAtMs, withoutEditedAt, "m-codex-2"),
    "m-codex-1",
  );
});

test("groupFlowMemoryTrailItems collapses consecutive whole-page Memory reads while preserving updates, sections, and live cursors", () => {
  const readerA = { id: "antigravity:1", label: "antigravity:1" };
  const readerB = { id: "claude:2", label: "claude:2" };
  const items = [
    { key: "p1", pageId: "p1", blockId: "", activity: "read", activeCursors: [], readers: [readerA] },
    { key: "p2", pageId: "p2", blockId: "", activity: "read", activeCursors: [], readers: [readerA, readerB] },
    { key: "p3", pageId: "p3", blockId: "", activity: "read", activeCursors: [], readers: [readerA] },
    { key: "p4#sec", pageId: "p4", blockId: "sec", activity: "read", activeCursors: [], readers: [readerA] },
    { key: "p5", pageId: "p5", blockId: "", activity: "updated", activeCursors: [], readers: [] },
    { key: "p6", pageId: "p6", blockId: "", activity: "read", activeCursors: [{ actorId: "a1" }], readers: [readerA] },
    { key: "p7", pageId: "p7", blockId: "", activity: "read", activeCursors: [], readers: [readerA] },
  ];

  const grouped = groupFlowMemoryTrailItems(items);
  assert.equal(grouped.length, 5);
  assert.equal(grouped[0].kind, "read-group");
  assert.deepEqual(grouped[0].items.map((x) => x.pageId), ["p1", "p2", "p3"]);
  assert.deepEqual(grouped[0].readers.map((r) => r.id), ["antigravity:1", "claude:2"]);
  assert.equal(grouped[1].kind, "item");
  assert.equal(grouped[1].item.key, "p4#sec");
  assert.equal(grouped[2].kind, "item");
  assert.equal(grouped[2].item.key, "p5");
  assert.equal(grouped[3].kind, "item");
  assert.equal(grouped[3].item.key, "p6");
  // Trailing lone read stays a single item (not wrapped into a 1-item group).
  assert.equal(grouped[4].kind, "item");
  assert.equal(grouped[4].item.key, "p7");
});
