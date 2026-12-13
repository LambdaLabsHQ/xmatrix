const assert = require("node:assert/strict");
const test = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("./typescript-require.cjs").installTypeScriptRequire();

const { channelPreviewModel, inlinePreviewSegments } = require("./inline-preview-markdown");
const { ChannelRowPreview, resolveChannelRowJumpTarget } = require("./channel-row-preview");
const { MessageReferenceCatalogProvider } = require("./message-reference-catalog");

function visible(source) {
  return inlinePreviewSegments(source).map((segment) => segment.text).join("");
}

test("a conversation preview renders inline marks and leaves the rest as text", () => {
  const source = "新进展： - **新发现 (A 线)**: 用...";
  assert.deepEqual(inlinePreviewSegments(source), [
    { mark: "text", text: "新进展： - " },
    { mark: "strong", text: "新发现 (A 线)" },
    { mark: "text", text: ": 用..." },
  ]);
  assert.equal(visible(source), "新进展： - 新发现 (A 线): 用...");

  assert.deepEqual(inlinePreviewSegments("say __this__ and *that* and _so_"), [
    { mark: "text", text: "say " },
    { mark: "strong", text: "this" },
    { mark: "text", text: " and " },
    { mark: "em", text: "that" },
    { mark: "text", text: " and " },
    { mark: "em", text: "so" },
  ]);
  assert.deepEqual(inlinePreviewSegments("keep `**stars**` and snake_case_name"), [
    { mark: "text", text: "keep " },
    { mark: "code", text: "**stars**" },
    { mark: "text", text: " and snake_case_name" },
  ]);
  assert.deepEqual(inlinePreviewSegments("~~old~~ [**notes**](https://example.test/secret) ![shot](https://cdn.test/a.png)"), [
    { mark: "strike", text: "old" },
    { mark: "text", text: " " },
    { mark: "strong", text: "notes" },
    { mark: "text", text: " shot" },
  ]);
  assert.deepEqual(inlinePreviewSegments("a \\* b"), [{ mark: "text", text: "a * b" }]);
  assert.deepEqual(inlinePreviewSegments("<b>no html</b>"), [{ mark: "text", text: "<b>no html</b>" }]);
  assert.deepEqual(inlinePreviewSegments("**unclosed"), [{ mark: "text", text: "**unclosed" }]);
  assert.deepEqual(inlinePreviewSegments("***both***"), [{ mark: "strong", text: "both" }]);
});

function renderPreview(channel, catalog = null) {
  return renderToStaticMarkup(
    createElement(MessageReferenceCatalogProvider, { catalog }, createElement(ChannelRowPreview, { channel })),
  );
}

test("the row renders the author's text plain and the body's inline marks", () => {
  const html = renderPreview({
    lastMessage: {
      from: { label: "**claude:3**" },
      bodyPreview: "新进展： - **新发现 (A 线)**: *notes* `code` ~~old~~",
    },
  });
  assert.equal(html, "**claude:3**: 新进展： - <strong>新发现 (A 线)</strong>: <em>notes</em> <code>code</code> <s>old</s>");
});

// The screenshot's system message went through this compact renderer, bypassing message chips.
// Test the actual rendered preview so raw IDs cannot leak via its Markdown marks or missing context.
test("previews show current reference titles and never fall back to Page locators", () => {
  const pageId = "01234567-89ab-4cde-8fab-0123456789ab";
  const channelId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const preview = (bodyPreview, catalog) => renderPreview({
    lastMessage: { from: { label: "xMatrix" }, bodyPreview },
  }, catalog);
  const catalog = { pages: [{ pageId, title: "发布计划" }], channels: [
    { id: channelId, name: "Planning" },
  ] };
  assert.equal(preview(`Co-writing page:${pageId} live.`, catalog), "xMatrix: Co-writing 发布计划 live.");
  assert.equal(preview(`Co-writing page:${pageId} ended.`), "xMatrix: Co-writing Page ended.");
  assert.equal(preview(`**page:${pageId}#plan (r4)** and \`channel:${channelId}\``, catalog),
    "xMatrix: <strong>发布计划 › Section (r4)</strong> and <code>Planning</code>");
  assert.equal(preview(`page:${pageId} and channel:${channelId}`, { pages: [], channels: [] }), "xMatrix: Page and Channel");
  assert.equal(preview(`channel:${channelId}`, { channels: [{ id: channelId, name: "" }] }), "xMatrix: Channel");
  assert.equal(preview(`\`page:${pageId.slice(0, 19)}...`), "xMatrix: `Page");
  assert.equal(preview(`page:${pageId}`, { ...catalog, pages: [{ pageId, title: "**Renamed** <script>" }] }),
    "xMatrix: **Renamed** &lt;script&gt;");
  assert.equal(preview(`[page:${pageId}](https://example.test)`), "xMatrix: Page");
});

test("the preview line keeps the author in front of the body", () => {
  assert.deepEqual(channelPreviewModel({
    lastMessage: { from: { label: "claude:3" }, bodyPreview: "新进展： - **新发现 (A 线)**: 用..." },
  }), { kind: "rich", label: "claude:3", body: "新进展： - **新发现 (A 线)**: 用..." });
  assert.deepEqual(channelPreviewModel({
    lastMessage: { from: { label: "Yiming" }, bodyPreview: "" },
    topic: "ignored when someone spoke",
  }), { kind: "plain", text: "Yiming" });
  assert.deepEqual(channelPreviewModel({ topic: "Where trains ship" }), { kind: "plain", text: "Where trains ship" });
  assert.deepEqual(channelPreviewModel({}), { kind: "plain", text: "No messages yet" });
  assert.deepEqual(channelPreviewModel({
    lastMessage: {
      from: { label: "Daniel" },
      bodyPreview: "```comment\ntarget: m-1\nquote: 原文\nrange: 0:2\n```\n批注正文",
    },
  }), { kind: "rich", label: "Daniel", body: "批注正文" });
});

test("flow list previews render headings, nested inline marks, code fences, and lists as rich text", () => {
  assert.equal(
    renderPreview({
      lastMessage: {
        from: { label: "antigravity:1" },
        bodyPreview: "### 问题定位：为什么...",
      },
    }),
    "antigravity:1: <strong>问题定位：为什么...</strong>",
  );
  assert.equal(
    renderPreview({
      lastMessage: {
        from: { label: "antigravity:1" },
        bodyPreview: "### 修复 `edit:self` 更新丢失",
      },
    }),
    "antigravity:1: <strong>修复 </strong><code>edit:self</code><strong> 更新丢失</strong>",
  );
  assert.equal(
    renderPreview({
      lastMessage: {
        from: { label: "antigravity:1" },
        bodyPreview: "```ts const ok = true; ```",
      },
    }),
    "antigravity:1: <code>const ok = true;</code>",
  );
  assert.equal(
    renderPreview({
      lastMessage: {
        from: { label: "antigravity:1" },
        bodyPreview: "- [x] **已修复** `preview`",
      },
    }),
    "antigravity:1: ☑ <strong>已修复</strong> <code>preview</code>",
  );
});

test("resolveChannelRowJumpTarget matches the exact message shown in the Flow row's second line", () => {
  // 1. Unread @mention keeps #doc:<id> hash contract and uses attention.lastMessageId.
  assert.deepEqual(
    resolveChannelRowJumpTarget({
      channel: {
        id: "ch-1",
        attention: {
          channelId: "ch-1",
          unreadAttentionCount: 1,
          lastMessageId: "m-mention",
          lastMessageSequence: 4,
          primaryTriggerKind: "mention",
          updatedAt: "2026-12-12T22:00:00Z",
        },
        lastMessage: {
          messageId: "m-tail",
          sequence: 9,
          from: { kind: "agent", label: "codex:1" },
          bodyPreview: "later tail",
          sentAt: "2026-12-12T22:05:00Z",
        },
      },
      hasUnreadMention: true,
    }),
    { messageId: "m-mention", sequence: 4, includeUrlHash: true },
  );

  // 2. Non-mention waiting attention targets attention.lastMessageId without polluting URL hash.
  assert.deepEqual(
    resolveChannelRowJumpTarget({
      channel: {
        id: "ch-2",
        attention: {
          channelId: "ch-2",
          unreadAttentionCount: 1,
          lastMessageId: "m-reply",
          lastMessageSequence: 3,
          primaryTriggerKind: "reply",
          updatedAt: "2026-12-12T22:00:00Z",
        },
        lastMessage: {
          messageId: "m-tail",
          sequence: 7,
          from: { kind: "user", label: "Daniel" },
          bodyPreview: "tail",
          sentAt: "2026-12-12T22:05:00Z",
        },
      },
      hasUnreadMention: false,
    }),
    { messageId: "m-reply", sequence: 3, includeUrlHash: false },
  );

  // 3. Regular line-2 preview (including under:/after: blocks, GitHub cards, comments) jumps to lastMessage.
  assert.deepEqual(
    resolveChannelRowJumpTarget({
      channel: {
        id: "ch-3",
        lastMessage: {
          messageId: "m-gh-commit",
          sequence: 12,
          from: { kind: "app", label: "GitHub" },
          bodyPreview: "Commit 6175d4c",
          sentAt: "2026-12-12T22:25:00Z",
        },
      },
      hasUnreadMention: false,
    }),
    { messageId: "m-gh-commit", sequence: 12, includeUrlHash: false },
  );

  // 4. Live working-agent summary line yields to the document's active working cursor anchor.
  assert.equal(
    resolveChannelRowJumpTarget({
      channel: {
        id: "ch-4",
        presence: {
          instances: new Map([
            ["inst-1", { id: "inst-1", agentName: "codex", channelInstanceId: "2", status: "writing" }],
          ]),
        },
        lastMessage: {
          messageId: "m-old",
          sequence: 2,
          from: { kind: "user", label: "Daniel" },
          bodyPreview: "older",
          sentAt: "2026-12-12T22:00:00Z",
        },
      },
      hasUnreadMention: false,
    }),
    undefined,
  );

  // 5. Empty Flow with no lastMessage returns undefined.
  assert.equal(
    resolveChannelRowJumpTarget({
      channel: { id: "ch-5", topic: "Brand new flow" },
      hasUnreadMention: false,
    }),
    undefined,
  );
});
