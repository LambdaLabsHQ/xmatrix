const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  formatChannelContentForVoice,
  normalizeChannelMessagesForVoice,
  formatPageContentForVoice,
  formatSpaceDirectory,
  diffPageDocument,
  resolveVoiceChannelTarget,
  resolveVoicePageTarget,
} = require("./space-voice-context.ts");

test("formats on-demand directory and bounded Channel reads with recent messages intact", () => {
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

  const directory = formatSpaceDirectory({ spaceName: "Lambda Labs", pages, channels });
  assert.match(directory, /Voice Companion RFC \[page:p-voice\]/u);
  assert.match(directory, /#语音讨论 \[channel:ch-1\]/u);
  const combined = formatChannelContentForVoice({
    channelId: "ch-1", channelTitle: "语音讨论", messages, tokenBudget: 2400,
  }).join("\n");
  assert.match(combined, /第 40 条讨论/u, "most recent message must be preserved verbatim");
  assert.match(combined, /Earlier messages overview/u, "long channels should keep an outline of earlier messages");

});

test("an explicit Page read returns its markdown", () => {
  const blocks = formatPageContentForVoice({
    pageId: "p-voice", pageTitle: "Voice Companion RFC", tokenBudget: 2400,
    markdown: "# Goals\n- Stay connected across Pages and Channels.",
  });
  assert.match(blocks.join("\n"), /Stay connected across Pages and Channels/u);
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

test("voice history omits runtime handoffs while retaining the visible transcript and question cards", () => {
  const messages = [
    { messageId: "voice", body: "**Voice transcript**" },
    { messageId: "runtime", body: "@codex", metadata: { xmatrixVoiceHandoff: { callId: "call", voiceBlockId: "voice" } } },
    { messageId: "norn:question", body: "Which project?" },
  ];
  assert.deepEqual(normalizeChannelMessagesForVoice(messages).map(m => m.id), ["voice", "norn:question"]);
});
