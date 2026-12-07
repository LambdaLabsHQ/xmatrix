const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  MIN_OUTLINE_HEADINGS,
  mergeChannelOutlineEntries,
  OUTLINE_SCROLLSPY_ACTIVATION_OFFSET_PX,
  plainOutlineHeadingText,
  projectChannelOutlineEntries,
  projectPageOutlineEntries,
  resolveActiveOutlineEntryId,
} = require("./document-heading-outline-model.ts");

function channelRow(id, body, overrides = {}) {
  return {
    id: `message:${id}`,
    messageId: id,
    sequence: 1,
    body,
    senderKind: "agent",
    ...overrides,
  };
}

test("plainOutlineHeadingText unwraps inline Markdown while preserving snake_case identifiers", () => {
  assert.equal(plainOutlineHeadingText("**1. Release** `hub_deploy` [spec](https://example.com)"), "1. Release hub_deploy spec");
  assert.equal(plainOutlineHeadingText("Check *canary_v2* and ~~old~~"), "Check canary_v2 and old");
});

test("projectChannelOutlineEntries extracts h1–h3 headings across rows and ignores code fences, h4+, and non-prose rows", () => {
  const rows = [
    channelRow(
      "m-1",
      [
        "# Release Plan",
        "",
        "```bash",
        "# shell comment should not leak",
        "## also ignored inside fence",
        "```",
        "",
        "## 1. Rollout",
        "#### Deep h4 ignored",
      ].join("\n"),
      { sequence: 1 },
    ),
    channelRow("m-recalled", "## Recalled Heading", { sequence: 2, recalledAt: "2026-12-06T00:00:00Z" }),
    channelRow("m-event", "## Event Heading", { sequence: 3, isEvent: true }),
    channelRow("m-system", "## System Heading", { sequence: 4, senderKind: "system" }),
    channelRow("m-folded", "## Folded Heading", { sequence: 5, folded: [{ id: "sub" }] }),
    channelRow("m-comment", "```comment\ntarget: m-1\nquote: x\nstatus: open\n```\n## Inline Comment Heading", { sequence: 6 }),
    channelRow("m-2", "### 1.1 Rollback `auto_revert`\n\n## 2. Verification", { sequence: 7 }),
  ];

  const entries = projectChannelOutlineEntries(rows, (row) => `anchor-${row.messageId}`);
  assert.equal(entries.length, 4);
  assert.deepEqual(
    entries.map((entry) => ({
      level: entry.level,
      text: entry.text,
      messageId: entry.messageId,
      anchorId: entry.anchorId,
      sequence: entry.sequence,
      headingIndexInMessage: entry.headingIndexInMessage,
    })),
    [
      { level: 1, text: "Release Plan", messageId: "m-1", anchorId: "anchor-m-1", sequence: 1, headingIndexInMessage: 0 },
      { level: 2, text: "1. Rollout", messageId: "m-1", anchorId: "anchor-m-1", sequence: 1, headingIndexInMessage: 1 },
      { level: 3, text: "1.1 Rollback auto_revert", messageId: "m-2", anchorId: "anchor-m-2", sequence: 7, headingIndexInMessage: 0 },
      { level: 2, text: "2. Verification", messageId: "m-2", anchorId: "anchor-m-2", sequence: 7, headingIndexInMessage: 1 },
    ],
  );
  assert.ok(entries.length >= MIN_OUTLINE_HEADINGS);
});

test("projectPageOutlineEntries prefers live PageDocBlock headings and falls back to preview Markdown", () => {
  const liveBlocks = [
    { id: "release-guide", title: "Release Guide", depth: 1, pos: 0 },
    { id: "rollout", title: "1. Rollout", depth: 2, pos: 20 },
    { id: "deep-note", title: "Too Deep", depth: 4, pos: 40 },
    { id: "rollback", title: "2. Rollback", depth: 2, pos: 60 },
  ];
  const live = projectPageOutlineEntries(liveBlocks, "# Ignored Fallback\n\n## Also Ignored");
  assert.deepEqual(
    live.map((entry) => ({ level: entry.level, text: entry.text, blockId: entry.blockId })),
    [
      { level: 1, text: "Release Guide", blockId: "release-guide" },
      { level: 2, text: "1. Rollout", blockId: "rollout" },
      { level: 2, text: "2. Rollback", blockId: "rollback" },
    ],
  );

  const preview = projectPageOutlineEntries([], "# Preview Title\n\n## Section A\n\n### Detail B");
  assert.deepEqual(
    preview.map((entry) => ({ level: entry.level, text: entry.text, headingIndexInDocument: entry.headingIndexInDocument })),
    [
      { level: 1, text: "Preview Title", headingIndexInDocument: 0 },
      { level: 2, text: "Section A", headingIndexInDocument: 1 },
      { level: 3, text: "Detail B", headingIndexInDocument: 2 },
    ],
  );
});

test("mergeChannelOutlineEntries preserves off-window server headings and lets live rows override edited or recalled blocks", () => {
  const serverEntries = [
    { level: 2, title: "频道与页面的交互讨论", messageId: "m-100", sequence: 100, headingIndexInMessage: 0 },
    { level: 3, title: "文档目录", messageId: "m-100", sequence: 100, headingIndexInMessage: 1 },
    { level: 2, title: "Stale Server Heading", messageId: "m-350", sequence: 350, headingIndexInMessage: 0 },
    { level: 2, title: "Recalled In Live Window", messageId: "m-360", sequence: 360, headingIndexInMessage: 0 },
  ];
  const liveRows = [
    channelRow("m-350", "## Updated Live Heading", { sequence: 350 }),
    channelRow("m-360", "", { sequence: 360, recalledAt: "2026-12-06T11:00:00Z" }),
    channelRow("m-398", "Just a short follow-up with no headings.", { sequence: 398 }),
    channelRow("m-399", "### Brand New Heading", { sequence: 399 }),
  ];

  const merged = mergeChannelOutlineEntries(serverEntries, liveRows, (row) => `anchor-${row.messageId}`);
  assert.deepEqual(
    merged.map((entry) => ({
      level: entry.level,
      text: entry.text,
      messageId: entry.messageId,
      anchorId: entry.anchorId,
      sequence: entry.sequence,
    })),
    [
      { level: 2, text: "频道与页面的交互讨论", messageId: "m-100", anchorId: "m-100", sequence: 100 },
      { level: 3, text: "文档目录", messageId: "m-100", anchorId: "m-100", sequence: 100 },
      { level: 2, text: "Updated Live Heading", messageId: "m-350", anchorId: "anchor-m-350", sequence: 350 },
      { level: 3, text: "Brand New Heading", messageId: "m-399", anchorId: "anchor-m-399", sequence: 399 },
    ],
  );
});

test("resolveActiveOutlineEntryId stays in lockstep with top reading line and virtualized/paginated windows", () => {
  const entries = [
    { id: "h0", level: 2, text: "Intro", sequence: 10 },
    { id: "h1", level: 2, text: "Plan", sequence: 20 },
    { id: "h2", level: 3, text: "Rollback", sequence: 20 },
    { id: "h3", level: 2, text: "Verify", sequence: 50 },
  ];

  // Heading placed at viewport top (16px <= activation line 48px) is active.
  assert.equal(
    resolveActiveOutlineEntryId({
      entries,
      mountedHeadings: [
        { id: "h0", topOffsetPx: -420 },
        { id: "h1", topOffsetPx: 16 },
        { id: "h2", topOffsetPx: 380 },
      ],
    }),
    "h1",
  );

  // Scrolling further down shifts highlight to the last heading at or above activation line.
  assert.equal(
    resolveActiveOutlineEntryId({
      entries,
      mountedHeadings: [
        { id: "h1", topOffsetPx: -340 },
        { id: "h2", topOffsetPx: OUTLINE_SCROLLSPY_ACTIVATION_OFFSET_PX },
        { id: "h3", topOffsetPx: 520 },
      ],
    }),
    "h2",
  );

  // When earlier headings unmounted above a virtualized window, fall back to the last unmounted
  // heading preceding the top visible row without jumping past mounted headings below the line.
  assert.equal(
    resolveActiveOutlineEntryId({
      entries,
      mountedHeadings: [{ id: "h1", topOffsetPx: 220 }, { id: "h2", topOffsetPx: 600 }],
      topVisibleRowOrder: { sequence: 20 },
    }),
    "h0",
  );

  // Long paginated Channel viewing recent messages (seq 385) with all headings in seq 10..50:
  // highlights the last preceding section (h3), never jumping back to entries[0].
  assert.equal(
    resolveActiveOutlineEntryId({
      entries,
      mountedHeadings: [],
      topVisibleRowOrder: { sequence: 385 },
    }),
    "h3",
  );

  // Above the very first heading in the document, highlights entries[0].
  assert.equal(
    resolveActiveOutlineEntryId({
      entries,
      mountedHeadings: [{ id: "h0", topOffsetPx: 140 }],
      topVisibleRowOrder: { sequence: 10 },
    }),
    "h0",
  );
});
