const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  SPACE_VOICE_INITIAL_TOKEN_BUDGET,
  buildSpaceVoiceInitialItems,
  createChannelSnapshotState,
  diffChannelMessages,
  diffPageDocument,
  estimateRealtimeTokens,
  resolveVoiceChannelTarget,
  resolveVoicePageTarget,
} = require("./space-voice-context.ts");

test("packs Space directory and full channel content within Codex v3 startup token budget", () => {
  const pages = [
    { pageId: "p-root", parentPageId: null, title: "xMatrix", position: "a" },
    { pageId: "p-voice", parentPageId: "p-root", title: "Voice Companion RFC", position: "b" },
  ];
  const channels = [
    { id: "ch-1", name: "语音讨论", topic: "实时语音和全局大脑" },
    { id: "ch-2", name: "release", summary: "Beta train status" },
  ];
  const messages = Array.from({ length: 40 }, (_, i) => ({
    id: `m-${i + 1}`,
    sequence: i + 1,
    author: i % 2 === 0 ? "Daniel" : "antigravity",
    body: `第 ${i + 1} 条讨论：我们需要全空间页面上下文和实时文档增量同步。`.repeat(4),
  }));

  const items = buildSpaceVoiceInitialItems({
    spaceName: "Lambda Labs",
    activeSurface: { kind: "channel", id: "ch-1", title: "语音讨论" },
    pages,
    channels,
    channelMessages: messages,
  });

  assert.ok(items.length >= 2);
  assert.match(items[0].text, /\[xMatrix Space Directory\]/u);
  assert.match(items[0].text, /Voice Companion RFC \[page:p-voice\]/u);
  assert.match(items[0].text, /#语音讨论 \[channel:ch-1\]/u);

  const combined = items.map((i) => i.text).join("\n");
  assert.match(combined, /第 40 条讨论/u, "most recent message must be preserved verbatim");
  assert.match(combined, /Earlier messages overview/u, "long channels should keep an outline of earlier messages");

  const totalTokens = items.reduce((sum, item) => sum + estimateRealtimeTokens(item.text), 0);
  assert.ok(
    totalTokens <= SPACE_VOICE_INITIAL_TOKEN_BUDGET + 200,
    `expected startup items within token budget, got ${totalTokens}`,
  );
  for (const item of items) {
    assert.equal(item.role, "developer");
    assert.ok(item.text.length <= 4_096);
  }
});

test("packs full active Page markdown at startup", () => {
  const items = buildSpaceVoiceInitialItems({
    spaceName: "Lambda Labs",
    activeSurface: { kind: "page", id: "p-voice", title: "Voice Companion RFC" },
    pages: [{ pageId: "p-voice", parentPageId: null, title: "Voice Companion RFC" }],
    channels: [],
    pageMarkdown: "# Voice Companion RFC\n\n## Goals\n- Stay connected across Pages and Channels.\n",
  });
  assert.equal(items.length, 2);
  assert.match(items[1].text, /Stay connected across Pages and Channels/u);
});

test("computes incremental diffs for new channel messages and in-place block edits", () => {
  const initial = [
    { id: "m-1", sequence: 1, author: "Daniel", body: "先查一下上下文上限" },
    { id: "m-2", sequence: 2, author: "antigravity", body: "正在核对协议…" },
  ];
  const baseline = createChannelSnapshotState("ch-1", initial);

  const unchanged = diffChannelMessages(baseline, "ch-1", "语音", initial);
  assert.equal(unchanged.diffText, null);

  const updated = [
    initial[0],
    { id: "m-2", sequence: 2, author: "antigravity", body: "已核对：v3 initialItems 支持 8,192 tokens", editedAt: "2026-12-04T10:00:00Z" },
    { id: "m-3", sequence: 3, author: "Daniel", body: "好，按全局大脑做" },
  ];
  const result = diffChannelMessages(baseline, "ch-1", "语音", updated);
  assert.ok(result.diffText);
  assert.match(result.diffText, /~ Edited block #2 \[antigravity\]:/u);
  assert.match(result.diffText, /\+ New message #3 \[Daniel\]:/u);

  // Switching to a different channel resets baseline without emitting a bogus diff.
  const switched = diffChannelMessages(result.nextState, "ch-2", "发布", [
    { id: "m-9", sequence: 1, author: "codex", body: "Release ready" },
  ]);
  assert.equal(switched.diffText, null);
});

test("computes concise line diffs for live Page updates", () => {
  assert.equal(diffPageDocument("Line A\nLine B", "Line A\nLine B", "RFC"), null);
  const diff = diffPageDocument("Line A\nLine B", "Line A\nLine B\nLine C added", "RFC");
  assert.ok(diff);
  assert.match(diff, /\[Live Page Update\] "RFC"/u);
  assert.match(diff, /Line C added/u);
});

test("resolves Page and Channel targets by id, exact title, or fuzzy substring", () => {
  const pages = [
    { pageId: "p-1", title: "Voice Companion RFC" },
    { pageId: "p-2", title: "xMatrix 不是 ADE" },
  ];
  const channels = [
    { id: "ch-1", name: "语音讨论" },
    { id: "ch-2", name: "product-release" },
  ];

  assert.equal(resolveVoicePageTarget("p-2", pages)?.pageId, "p-2");
  assert.equal(resolveVoicePageTarget("《Voice Companion RFC》", pages)?.pageId, "p-1");
  assert.equal(resolveVoicePageTarget("voice companion", pages)?.pageId, "p-1");
  assert.equal(resolveVoicePageTarget("nonexistent", pages), null);

  assert.equal(resolveVoiceChannelTarget("ch-2", channels)?.id, "ch-2");
  assert.equal(resolveVoiceChannelTarget("#语音讨论", channels)?.id, "ch-1");
  assert.equal(resolveVoiceChannelTarget("release", channels)?.id, "ch-2");
  assert.equal(resolveVoiceChannelTarget("missing", channels), null);
});
