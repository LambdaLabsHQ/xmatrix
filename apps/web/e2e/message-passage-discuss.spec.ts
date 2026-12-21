import { dragSelectSnippet } from "./drag-select-snippet";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, E2E_USER_SENDER, E2E_NOW, FIXTURE_AGENT_REGISTRATION, codexInstanceRecord, conversationOpened, installWorkspaceStubs, routeHumanSocket, openGeneralChannelWithHistory } from "./workspace-fixtures";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectPaperSendButton } from "./comment-actions";
import { CREATED_CHANNEL_ID, fixtureChannelCreate, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import { draftValue, expectDraft } from "./composer-draft";

test.use(E2E_DESKTOP_CONTEXT);

async function selectOnce(text: Locator, start: string) {
  await text.evaluate((body, start) => {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(start);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, node.textContent!.length);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
      return;
    }
  }, start);
}

// Live doc replaces quoting/citations everywhere in channel timelines:
// selecting text never opens a quote/discuss menu, historical citation markdown renders as plain Markdown,
// and messages carrying replyTo metadata (AI replies, connector receipts, human replies) never render yellow quote cards.
test("channel messages never show selection menus, citation slips, or reply quote cards", async ({ page }) => {
  const href = `https://xmatrix.sh/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.id}#message:m-orig`;
  const messages = [
    {
      messageId: "m-orig",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: "The relay stalls when the queue fills. Retries back off too slowly.",
    },
    {
      messageId: "m-reply-ai",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      sentAt: E2E_NOW,
      from: {
        kind: "agent",
        label: "codex:1",
        name: "codex:1",
        identityId: "agent:codex",
        agentId: "codex",
        userId: "e2e-user",
        email: "",
        instanceId: "inst-1",
      },
      body: "Fixed directly in place.",
      replyToMessageId: "m-orig",
      replyTo: {
        messageId: "m-orig",
        from: E2E_USER_SENDER,
        bodyPreview: "The relay stalls when the queue fills.",
        sentAt: E2E_NOW,
        sequence: 1,
      },
    },
    {
      messageId: "m-connector-receipt",
      channelId: E2E_CHANNEL.id,
      sequence: 3,
      sentAt: E2E_NOW,
      from: {
        kind: "app",
        label: "Gmail",
        name: "Gmail",
        identityId: "app:gmail",
        userId: "e2e-user",
        email: "",
        avatarUrl: "/app-connectors/gmail.svg",
      },
      body: "Gmail read: completed.",
      metadata: { xmatrixProvenance: "system_fact" },
      replyToMessageId: "m-orig",
      replyTo: {
        messageId: "m-orig",
        from: E2E_USER_SENDER,
        bodyPreview: "The relay stalls when the queue fills.",
        sentAt: E2E_NOW,
        sequence: 1,
      },
    },
    {
      messageId: "m-legacy-markdown-quote",
      channelId: E2E_CHANNEL.id,
      sequence: 4,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: `> 历史引文内容\n\n— [claude:1 in #general](${href})\n\n后续正文。`,
    },
  ];
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, messages);

  const origBody = page.locator("[data-message-body='m-orig']");
  await expect(origBody).toBeVisible();
  await selectOnce(origBody, "Retries");
  await page.waitForTimeout(200);
  await expect(page.getByTestId("message-selection-menu")).toHaveCount(0);

  // Neither AI replies, connector receipts, nor legacy quote-shaped Markdown render yellow citation cards.
  await expect(page.locator(".message-reply-citation")).toHaveCount(0);
  await expect(page.locator(".message-citation")).toHaveCount(0);
  await expect(page.locator("[data-message-body='m-reply-ai']")).toContainText("Fixed directly in place.");
  await expect(page.locator("#message\\:m-connector-receipt")).toContainText("Gmail");
  await expect(page.locator("[data-message-body='m-legacy-markdown-quote'] blockquote")).toContainText("历史引文内容");
  await expect(page.locator("[data-message-body='m-legacy-markdown-quote']")).toContainText("后续正文。");
});

// A dismissed draft in one channel must never replay into another channel when the composer remounts
// (e.g. after visiting New conversation or another view), and undo history stays isolated per channel.
test("a dismissed draft never replays across channels after composer remount or undo", async ({ page }) => {
  const otherChannel = { ...E2E_CHANNEL, id: "channel-other", name: "other" };
  const message = {
    messageId: "m-draft-leak",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: "This line belongs only to general.",
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, otherChannel] });
  await fixtureJson(page, "general-history", new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/history`, "u"), {
    messages: [message],
    hasMore: false,
  });
  await fixtureJson(page, "other-history", new RegExp(`/api/xmatrix/channels/${otherChannel.id}/history`, "u"), {
    messages: [],
    hasMore: false,
  });
  await page.goto(`/app/${E2E_SPACE.id}/channels/general--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });

  const text = page.locator("[data-message-body='m-draft-leak']");
  await expect(text).toBeVisible();
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  const composer = page.locator('[data-live-block-editor="insert"]').first();
  await composer.click();
  // A pending launch stays in the draft. Plain prose would already belong
  // to a saved paragraph before we could dismiss it.
  const pending = "@codex This draft belongs only to general.";
  await page.keyboard.insertText(pending);
  await expectDraft(composer, pending);

  // Clear and dismiss the draft in #general, then visit New conversation and switch to #other.
  await composer.fill("");
  await page.keyboard.press("Escape");
  // Desktop histories return to click-to-write once the empty draft is dismissed.
  await expect(composer).toHaveCount(0);
  await expect(page.getByTestId("document-tail-trigger")).toBeVisible();

  await page.locator(".app-sidebar .app-list-create").click();
  await expect(page.getByTestId("new-conversation")).toBeVisible();
  await page.locator(`[data-channel-row-id="${otherChannel.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`--${otherChannel.id}$`, "u"));

  const otherComposer = page.locator('[data-live-block-editor="insert"]').first();
  await expect(otherComposer).toBeVisible();
  await expectDraft(otherComposer, /^\u200B?$/u);

  // Undo in #other must not resurrect the dismissed draft from #general.
  await otherComposer.click();
  await page.keyboard.press("ControlOrMeta+z");
  await expectDraft(otherComposer, /^\u200B?$/u);

  // Returning to #general after the remount must also stay clean.
  await page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`--${E2E_CHANNEL.id}$`, "u"));
  const returnTrigger = page.locator(".app-message-timeline [data-testid='document-tail-trigger']");
  await expect(returnTrigger).toBeVisible();
  await returnTrigger.click();
  await expectDraft(page.locator('[data-live-block-editor="insert"]').first(), /^\u200B?$/u);
});

test("Chinese IME composition commits cleanly in the live document editor", async ({ page }) => {
  const message = {
    messageId: "m-ime",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: "The relay stalls when the queue fills.",
  };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [message]);

  await fixtureJson(page, "ime-post", `**/channels/${E2E_CHANNEL.id}/messages`, {
    message: { ...message, messageId: "ime-text", sequence: 2, entityVersion: 1, body: "你好" },
  }, { method: "POST" });
  await expect(page.locator("[data-message-body='m-ime']")).toBeVisible();
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  const editor = page.getByTestId("document-tail-slot").locator("[data-live-block-editor]");
  await editor.click();
  await expect(editor).toBeFocused();

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "ni", selectionStart: 2, selectionEnd: 2 });
  await cdp.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "Backspace",
    code: "Backspace",
    windowsVirtualKeyCode: 229,
    nativeVirtualKeyCode: 229,
  });
  await cdp.send("Input.imeSetComposition", { text: "nihao", selectionStart: 5, selectionEnd: 5 });
  expect(await fixtureRequestBodies(page, "ime-post")).toEqual([]);
  await cdp.send("Input.insertText", { text: "你好" });

  await expect(editor).toHaveAttribute("data-live-block-id", "ime-text");
  expect(await fixtureRequestBodies(page, "ime-post")).toEqual([expect.objectContaining({ body: "你好" })]);
  await expect.poll(() => draftValue(editor)).toMatch(/你好$/u);
});

const commentsUrl = `**/api/xmatrix/channels/${E2E_CHANNEL.id}/document/comments`;
function discussion(id: string, blockId: string, start: number, quote: string, body: string) {
  return { id, startBlockId: blockId, startCharOffset: start, endBlockId: blockId, endCharOffset: start + quote.length,
    quote, body, status: "open", version: 1, authorKind: "user", authorLabel: E2E_USER_SENDER.label,
    createdAt: E2E_NOW, replies: [] };
}

async function commentsView(page: Page, ...comments: unknown[]) {
  await fixtureJson(page, "document-discussions", commentsUrl, { comments }, { method: "GET" });
}

async function openWithComments(page: Page, messages: unknown[], comments: unknown[], channels: unknown[] = [E2E_CHANNEL]) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels });
  await fixtureJson(page, "history", "**/api/xmatrix/channels/channel-general/history**", { messages, hasMore: false });
  await commentsView(page, ...comments);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
}

const channelWithAgent = {
  ...E2E_CHANNEL,
  memberPresence: {
    "inst-codex-1": {
      kind: "agent",
      status: "idle",
      label: "codex",
      registration: FIXTURE_AGENT_REGISTRATION,
      instances: [{
        id: "inst-codex-1",
        channelId: E2E_CHANNEL.id,
        channelInstanceId: "1",
        agentName: "codex",
        label: "codex:1",
        status: "idle",
        hostName: "srv",
        connectedAt: E2E_NOW,
        lastSeenAt: E2E_NOW,
      }],
    },
  },
};

test("a saved reply consisting of just an instance address keeps its mention highlight", async ({ page }) => {
  const target = { messageId: "m-anchor", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW,
    from: E2E_USER_SENDER, body: "First paragraph.\n\n1. Discuss this passage here." };
  const quote = "this passage";
  const comment = discussion("c-alone", target.messageId, target.body.indexOf(quote), quote, "Why?");
  const reply = { id: "r-alone", body: "@antigravity:3", authorLabel: E2E_USER_SENDER.label, authorKind: "user", createdAt: E2E_NOW };
  const instances = ["1", "3"].map(n => codexInstanceRecord(E2E_CHANNEL.id, {
    id: E2E_CHANNEL.id + ":" + n, agentName: "antigravity", channelInstanceId: n, label: "antigravity:" + n,
    registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "antigravity" },
  }));
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, instanceRecords: instances }] });
  const parents = instances.map((instance, i) => ({ ...target, messageId: "m-" + instance.id, sequence: i + 2, body: "@antigravity review" }));
  await fixtureJson(page, "history", "**/api/xmatrix/channels/channel-general/history**", { messages: [target, ...parents], hasMore: false });
  await fixtureJson(page, "launched", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: instances.map(instance => ({
      launchId: "launch-" + instance.id, channelId: E2E_CHANNEL.id, sourceMessageId: "m-" + instance.id,
      sourceMention: "@antigravity", targetName: "antigravity", runId: instance.id + "#1",
      instanceId: instance.id, launchKind: "registration", state: "connected",
      attempt: 0, retryable: false, createdAt: E2E_NOW, updatedAt: E2E_NOW, connectedAt: E2E_NOW,
    })),
  });
  await commentsView(page, { ...comment, version: 2, replies: [reply] });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  await expect(page.locator('[data-message-body^="m-channel-general:"] .app-mention-invocation[role="button"]')).toHaveCount(2);
  const entry = page.locator("[data-comment-entry-id='r-alone']");
  await expect(entry).toContainText(reply.body);
  await expect(entry.locator(".app-mention-chip")).toContainText(reply.body);
});

test("inline comments complete channel mentions without sending on pick or losing the draft on Escape", async ({ page }) => {
  const target = { messageId: "m-anchor", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW,
    from: E2E_USER_SENDER, body: "Discuss this passage here." };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE], channels: [channelWithAgent],
    launchTargets: { repos: [{ value: "owner/review" }] },
  });
  await fixtureJson(page, "mention-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [target], hasMore: false,
  });
  const comment = discussion("c-mention", "m-anchor", 8, "this passage", "@codex:1 看一下");
  await fixtureJson(page, "post-mention", commentsUrl, { comment }, { method: "POST" });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const host = page.locator("[data-message-body='m-anchor']");
  await expect(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']")).toBeVisible();
  await dragSelectSnippet(host.locator("p").first(), "this passage");
  await page.getByTestId("live-block-selection-menu").locator("[data-action='start-reduction-request']").click();
  const draft = host.getByTestId("reduction-request-composer").locator("textarea");
  const instance = page.getByRole("option", { name: /^codex:1\s/u });
  await draft.fill("＠");
  await expect(instance).toBeVisible();
  await draft.press("Escape");
  await expect(instance).toHaveCount(0);
  await expect(draft).toHaveValue("＠");
  await draft.fill("");
  await draft.fill("@");
  await instance.click();
  await expect(draft).toHaveValue("@codex:1 ");
  await draft.pressSequentially("看一下");
  await commentsView(page, comment);
  await draft.press("Enter");
  const reply = host.locator("[data-comment-card-id='c-mention'] textarea");
  await expect(reply).toBeVisible();
  await expect(host.locator("[data-comment-entry-id='c-mention'] .app-mention-chip")).toContainText("@codex:1");
  expect((await fixtureRequestBodies(page, "post-mention"))[0]?.body).toBe("@codex:1 看一下");

  const body = "请 @auto repo:owner/review 复核";
  await fixtureJson(page, "reply-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [{
      launchId: "launch-review", channelId: E2E_CHANNEL.id, sourceMessageId: "r-mention",
      sourceMention: "@auto repo:owner/review", targetName: "codex", runId: "run-review",
      instanceId: "inst-codex-1", launchKind: "registration", state: "connected",
      attempt: 0, retryable: false, createdAt: E2E_NOW, updatedAt: E2E_NOW, connectedAt: E2E_NOW,
    }],
  });
  const updated = { ...comment, version: 2, replies: [{ id: "r-mention", body,
    authorLabel: E2E_USER_SENDER.label, authorKind: "user", createdAt: E2E_NOW }] };
  await fixtureJson(page, "post-mention-reply", commentsUrl + "/c-mention", { comment: updated, deliveryFailed: true }, { method: "POST" });
  await commentsView(page, updated);
  await reply.fill("请 @auto repo:rev");
  await expect(page.getByRole("option").filter({ hasText: "repo:owner/review" })).toBeVisible();
  await reply.press("Enter");
  await expect(reply).toHaveValue("请 @auto repo:owner/review ");
  expect(await fixtureRequestBodies(page, "post-mention-reply")).toHaveLength(0);
  await reply.pressSequentially("复核");
  await reply.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "post-mention-reply"))
    .toEqual([{ body, action: "reply" }]);
  await expect(host.getByRole("alert")).toContainText("评论已保存，未能唤醒 Agent");
  await expect(reply).toHaveValue("");
  await expect(host.locator("[data-comment-entry-id='r-mention'] .app-mention-invocation"))
    .toHaveAttribute("role", "button");
  await expect(host.locator("[data-comment-entry-id='c-mention'] .app-mention-invocation")).toHaveCount(0);

  const delivered = { ...updated, version: 3, replies: [...updated.replies,
    { ...updated.replies[0], id: "r-delivered", body: "@codex:1 check" }] };
  await fixtureJson(page, "delivered", commentsUrl + "/c-mention", { comment: delivered }, { method: "POST" });
  await commentsView(page, delivered);
  await reply.fill("@codex:1 check");
  await reply.press("Enter");
  await expect(host.locator("[data-comment-entry-id='r-delivered']")).toContainText("check");
  await expect(host.getByRole("alert")).toHaveCount(0);
});

test.describe("touch comment completion", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("reply picks an instance at the caret and leaves IME and line breaks alone", async ({ page }) => {
    const source = { channelId: E2E_CHANNEL.id, from: E2E_USER_SENDER, sentAt: E2E_NOW };
    await openWithComments(page, [{ ...source, sequence: 1, messageId: "anchor", body: "Review this." }],
      [discussion("comment", "anchor", 0, "Review", "Who can help?")], [channelWithAgent]);
    const reply = page.getByTestId("inline-comment-thread").locator("textarea");
    await expect(reply).toBeVisible();
    await conversationOpened(page);
    await reply.tap();
    await reply.fill("请 @ 帮忙");
    await reply.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(3, 3));
    await expect(reply).toBeFocused();
    const instance = page.getByRole("option", { name: /^codex:1\s/u });
    await expect(instance).toBeVisible();
    await reply.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    await expect(reply).toHaveValue("请 @ 帮忙");
    await instance.tap();
    await expect(reply).toHaveValue("请 @codex:1 帮忙");
    await expect(reply).toBeFocused();
    await reply.press("End");
    await reply.press("Shift+Enter");
    await expect(reply).toHaveValue("请 @codex:1 帮忙\n");
  });
});

test("a document event refreshes only the affected channel and delete uses the returned version", async ({ page }) => {
  const socket = await routeHumanSocket(page);
  const host = { messageId: "p", channelId: E2E_CHANNEL.id, sequence: 1, from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "One block." };
  const root = discussion("thread", "p", 0, "One", "Review");
  await openWithComments(page, [host], [root]);
  const card = page.locator("[data-comment-card-id=thread]");
  await expect(card).toContainText("Review");
  await expect.poll(socket.connections).toBeGreaterThan(0);
  await fixtureJson(page, "changed", commentsUrl, { comments: [{ ...root, version: 7, replies: [
    { id: "r", body: "Updated", authorKind: "agent", authorLabel: "codex", createdAt: E2E_NOW },
  ] }] }, { method: "GET" });
  const invalidate = (channelId: string) => socket.send({ type: "observable_event", event: {
    type: "channel_document_comments_updated", channelId, id: "change-" + channelId, ts: E2E_NOW,
  } });
  invalidate("other");
  invalidate(E2E_CHANNEL.id);
  await expect(card).toContainText("Updated");
  await expect.poll(() => fixtureRequests(page, "changed")).toHaveLength(1);
  await fixtureJson(page, "delete", commentsUrl + "/thread", { ok: true }, { method: "POST" });
  await commentsView(page);
  page.once("dialog", dialog => dialog.accept());
  await card.getByRole("button", { name: "删除评论" }).click();
  await expect.poll(() => fixtureRequestBodies(page, "delete")).toEqual([{ action: "delete", source: "annotation", version: 7 }]);
  await expect(card).toHaveCount(0);
  await expect(page.locator("[data-message-body=p]")).toContainText(host.body);
});

test("an attachment-only reply keeps its upload on conflict and binds only to the discussion", async ({ page }) => {
  const host = { messageId: "host", channelId: E2E_CHANNEL.id, sequence: 1, from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Photo" };
  const root = discussion("photo-thread", "host", 0, "Photo", "Show me");
  await openWithComments(page, [host], [root]);
  const card = page.locator("[data-comment-card-id=photo-thread]");
  const reply = card.locator("textarea");
  await expect(reply).toBeVisible();
  await fixtureRule(page, { id: "intent", pattern: "**/relay-v2/private-r2/upload-intents", method: "POST",
    responder: { kind: "relayV2UploadIntent" } });
  await fixtureJson(page, "blob-ref", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
  await fixtureJson(page, "bytes", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
  const url = commentsUrl + "/photo-thread";
  await fixtureJson(page, "conflict", url, { error: "Version changed" }, { method: "POST", status: 409 });
  await reply.evaluate(el => {
    const transfer = new DataTransfer();
    const bytes = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));
    transfer.items.add(new File([bytes], "comment.png", { type: "image/png" }));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: transfer, bubbles: true, cancelable: true }));
  });
  const send = card.getByRole("button", { name: "发送回复" });
  await send.click();
  await expect(card.getByRole("alert")).toBeVisible();
  const [intent] = await fixtureRequestBodies(page, "intent");
  const [failed] = await fixtureRequestBodies(page, "conflict");
  expect(failed).toMatchObject({ action: "reply", body: "", attachments: [
    { intentId: intent.intentId, name: "comment.png", contentHash: intent.contentHash, encodedBytes: intent.encodedSize },
  ] });
  const updated = { ...root, version: 2, replies: [{ id: "r-photo", authorLabel: E2E_USER_SENDER.label,
    authorKind: "user", createdAt: E2E_NOW, body: "", attachments: [
      { id: "media", kind: "image", mimeType: "image/png", name: "comment.png", size: intent.encodedSize },
    ] }] };
  await commentsView(page, updated);
  await fixtureJson(page, "bound", url, { comment: updated }, { method: "POST" });
  await fixtureJson(page, "download", url + "/attachments/media", {}, { method: "GET" });
  await send.click();
  await expect.poll(() => fixtureRequestBodies(page, "bound")).toEqual([failed]);
  await expect.poll(() => fixtureRequests(page, "download")).toHaveLength(1);
  expect(await fixtureRequests(page, "intent")).toHaveLength(1);
  expect(await fixtureRequests(page, "blob-ref")).toHaveLength(0);
});

test("deleting an inline comment confirms the reply count and preserves the highlighted passage", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 810 });
  const host = { messageId: "passage", sequence: 1, sentAt: E2E_NOW, channelId: E2E_CHANNEL.id,
    from: E2E_USER_SENDER, body: "Keep this passage." };
  const root = { ...host, messageId: "thread", sequence: 2, entityVersion: 3, parentMessageId: host.messageId,
    body: ["```comment", "target: passage", "quote: passage", "```", "Review this"].join("\n") };
  const reply = { ...host, messageId: "follow-up", sequence: 3, entityVersion: 1,
    afterMessageId: root.messageId, body: "Reply to review", from: E2E_ANTIGRAVITY_SENDER };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [host, root, reply]);
  const card = page.locator("[data-comment-card-id='thread']");
  const remove = card.getByRole("button", { name: "删除评论" });
  await expect(remove).toBeEnabled();
  const author = card.locator("[data-comment-entry-id='thread']").getByText(E2E_USER_SENDER.label, { exact: true });
  await expect.poll(() => author.evaluate(el => el.clientWidth >= el.scrollWidth)).toBe(true);
  await fixtureJson(page, "remove-thread", "**/api/xmatrix/channels/channel-general/document/comments/thread",
    { ok: true, removed: true }, { method: "POST" });
  const prompts: string[] = [];
  page.on("dialog", async dialog => {
    prompts.push(dialog.message());
    if (prompts.length === 1) await dialog.dismiss();
    else await dialog.accept();
  });
  await remove.click();
  expect(prompts).toEqual(["删除这条评论和全部 1 条回复？"]);
  expect(await fixtureRequestBodies(page, "remove-thread")).toEqual([]);
  await expect(card).toContainText(reply.body);
  await fixtureJson(page, "removed-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: [host], hasMore: false });
  await remove.click();
  await expect.poll(() => fixtureRequestBodies(page, "remove-thread")).toEqual([{
    action: "delete", source: "message", entries: [{ id: "thread", version: 3 }, { id: "follow-up", version: 1 }],
  }]);
  await expect(card).toHaveCount(0);
  await expect(page.getByText(reply.body)).toHaveCount(0);
  await expect(page.locator("[data-message-body='passage']")).toContainText(host.body);
});

test("inline comment Resolve sends crystallization to the original channel after switching away", async ({ page }) => {
  const otherChannel = { ...E2E_CHANNEL, id: "channel-other", name: "other" };
  const commentRoot = discussion("c-open", "m-target", 4, "解决评论应该交由 AI 总结结晶", "这里需要确认要不要同时更新设计页。");
  const targetMessage = {
    messageId: "m-target",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: "新约定：解决评论应该交由 AI 总结结晶，而不是由人直接关闭。",
  };
  const resolvingRoot = { ...commentRoot, status: "resolving", version: 2 };
  await openWithComments(page, [targetMessage], [commentRoot], [channelWithAgent, otherChannel]);
  await fixtureJson(page, "other-history", `**/api/xmatrix/channels/${otherChannel.id}/history**`, {
    messages: [{
      messageId: "m-other",
      channelId: otherChannel.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: "A different channel",
    }],
    hasMore: false,
  });
  const commentEndpoint = commentsUrl + "/c-open";
  await fixtureRule(page, {
    id: "comment-patch", pattern: commentEndpoint, method: "POST",
    responder: { kind: "deferred", json: { comment: resolvingRoot } },
  });
  await fixtureJson(page, "other-post", `**/api/xmatrix/channels/${otherChannel.id}/document/comments/**`, {},
    { method: "POST" });
  await fixtureJson(page, "unexpected-post", "**/api/xmatrix/channels/*/messages", {}, { method: "POST" });

  // Comment thread is always embedded directly in the document body (no pin/hover popover needed).
  await expect(page.locator("[data-comment-pin-id]")).toHaveCount(0);
  await expect(page.locator("[data-anchored-comment-layer]")).toHaveCount(0);

  const card = page.locator("[data-message-body='m-target'] [data-comment-card-id='c-open']");
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-material", "paper-popover");
  await expect(card).toHaveAttribute("data-reduction-request-card", "open");

  await card.locator("[data-action='initiate-reduction-resolve']").click();

  await expect.poll(async () => (await fixtureRequestBodies(page, "comment-patch")).length).toBe(1);
  const [firstPatch] = await fixtureRequestBodies(page, "comment-patch");
  expect(firstPatch).toEqual({ action: "crystallize" });

  await page.locator(`[data-channel-row-id="${otherChannel.id}"]`).click();
  await expect(page.locator("[data-message-body='m-other']")).toContainText("A different channel");
  await releaseFixture(page, "comment-patch");

  await commentsView(page, resolvingRoot);
  await page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"]`).click();
  await expect(card).toHaveAttribute("data-reduction-request-card", "resolving");
  await expect(card.locator("[data-comment-resolve-state='resolving']")).toContainText("AI 结晶中…");

  await fixtureJson(page, "comment-dismiss", commentEndpoint, { ok: true }, { method: "POST" });
  await commentsView(page);
  await card.locator("[data-action='mark-reduction-resolved']").click();
  await expect.poll(() => fixtureRequestBodies(page, "comment-dismiss")).toEqual([{ action: "resolve" }]);
  expect(await fixtureRequestBodies(page, "other-post")).toHaveLength(0);
  expect(await fixtureRequestBodies(page, "unexpected-post")).toHaveLength(0);
  await expect(card).toHaveCount(0);
});

test("comments use the selected occurrence in the original Markdown after compact tables", async ({ page }) => {
  // Serializing these two tables adds 12 spaces. A shifted range would
  // silently pass even the Hub's exact quote check on the second occurrence.
  const table = "| A | B | C |\n|---|---|---|\n| 1 | 2 | 3 |";
  const quote = "Example 续费";
  const body = [table, table, `**建议 ${quote} 或${quote}。**`].join("\n\n");
  const message = { messageId: "m-compact", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [message]);
  const host = page.locator("[data-message-body='m-compact']");
  const start = body.indexOf(quote);
  const saved = discussion("c-compact", message.messageId, start, quote, "Which one?");
  await fixtureJson(page, "compact-comment", commentsUrl, { comment: saved }, { method: "POST" });
  await host.locator("strong").click();
  const editor = host.locator("[data-live-block-editor]");
  await expect(editor).toBeFocused();
  await dragSelectSnippet(editor.locator("strong"), quote);
  await page.getByTestId("live-block-selection-menu").getByRole("button", { name: "评论" }).click();
  const draft = host.getByTestId("reduction-request-composer").locator("textarea");
  await expect(draft).toBeFocused();
  const highlight = host.locator("strong [data-reduction-anchor], [data-reduction-anchor] strong");
  await expect(highlight).toHaveText(quote);
  await commentsView(page, saved);
  await draft.fill("Which one?");
  await draft.press("Enter");
  await expect(host.locator("[data-comment-card-id='c-compact']")).toBeVisible();
  expect(await fixtureRequestBodies(page, "compact-comment")).toEqual([{
    startBlockId: message.messageId, startCharOffset: start, endBlockId: message.messageId, endCharOffset: start + quote.length,
    quote, body: "Which one?",
  }]);
  await expect(highlight).toHaveText(quote);
  expect(await highlight.evaluate(el => el.previousSibling?.textContent)).toBe("建议 ");
});

test("the formatting toolbar comments on a single closing quote in a heading", async ({ page }) => {
  const body = "前文“引用”\n\n## “美学”";
  const message = { messageId: "m-heading", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [message]);
  const host = page.locator("[data-message-body='m-heading']");
  await dragSelectSnippet(host.locator("h2"), "”");
  const toolbar = page.getByTestId("live-block-selection-menu");
  await expect(toolbar.getByRole("button", { name: "Bold" })).toBeVisible();
  await toolbar.getByRole("button", { name: "评论" }).click();
  const draft = host.getByTestId("reduction-request-composer").locator("textarea");
  await expect(draft).toBeFocused();
  await expect(host.locator("h2 [data-reduction-anchor]")).toHaveText("”");
  const start = body.lastIndexOf("”");
  const saved = discussion("c-heading", message.messageId, start, "”", "Remove?");
  await fixtureJson(page, "heading-comment", commentsUrl, { comment: saved }, { method: "POST" });
  await commentsView(page, saved);
  await draft.fill("Remove?");
  await draft.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "heading-comment")).toEqual([{
    startBlockId: message.messageId, startCharOffset: start, endBlockId: message.messageId, endCharOffset: start + 1,
    quote: "”", body: "Remove?",
  }]);
  await expect(host.locator("[data-comment-card-id='c-heading']")).toBeVisible();
});

for (const placement of ["tail", "under"] as const) {
  test(`a newly saved ${placement} block can be commented on without reopening it`, async ({ page }) => {
    const first = { messageId: "m-before", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body: "Before" };
    await openGeneralChannelWithHistory(page, E2E_CHANNEL, [first]);
    const message = { ...first, messageId: "m-new", sequence: 2, body: "新段落",
      ...(placement === "under" ? { parentMessageId: first.messageId } : {}) };
    await fixtureRule(page, {
      id: "new-block", pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`, method: "POST",
      responder: { kind: "deferred", json: { message } },
    });
    if (placement === "tail") {
      await page.getByTestId("document-tail-trigger").click();
    } else {
      await page.locator("[data-message-body='m-before']").click({ button: "right" });
      await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Write here" }).click();
    }
    await expect(page.locator('[data-live-block-editor="insert"]')).toBeFocused();
    await page.keyboard.insertText(message.body);
    await expect.poll(() => fixtureRequestBodies(page, "new-block")).toHaveLength(1);
    // Keep the same selection through the tail's first save. For an inline
    // insert, select after the block already has its permanent identity.
    if (placement === "tail") await page.keyboard.press("Shift+ArrowLeft");
    await releaseFixture(page, "new-block");
    await expect(page.locator('[data-live-block-id="m-new"]')).toBeFocused();
    if (placement === "under") await page.keyboard.press("Shift+ArrowLeft");
    const toolbar = page.getByTestId("live-block-selection-menu");
    await toolbar.getByRole("button", { name: "评论" }).click();
    const row = page.locator("[data-message-body='m-new']");
    await expect(row.getByTestId("reduction-request-composer").locator("textarea")).toBeFocused();
    await expect(row.locator("[data-reduction-anchor]")).toHaveText("落");
    expect(await fixtureRequestBodies(page, "new-block")).toHaveLength(1);
  });
}

test("table toolbar comments on the active cell even when a one-character value repeats", async ({ page }) => {
  const body = "| Phase | State |\n| --- | --- |\n| A | 是 |\n| B | **是** |\n\nAfter the table.";
  const message = { messageId: "m-cells", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [message]);
  const start = body.lastIndexOf("是");
  const saved = discussion("c-cell", message.messageId, start, "是", "Confirmed?");
  await fixtureJson(page, "cell-comment", commentsUrl, { comment: saved }, { method: "POST" });

  const host = page.locator("[data-message-body='m-cells']");
  const cells = host.locator("td", { hasText: "是" });
  await cells.first().click();
  const comment = page.getByTestId("live-block-table-tools").getByRole("button", { name: "Comment on cell" });
  await expect(comment).toBeVisible();
  await cells.last().click();
  await comment.click();
  const composer = host.getByTestId("reduction-request-composer");
  await expect(composer.locator("textarea")).toBeFocused();
  await expect(cells.last().locator("[data-reduction-anchor]")).toHaveText("是");
  await expect(cells.first().locator("[data-reduction-anchor]")).toHaveCount(0);
  await composer.locator("textarea").fill("Confirmed?");
  await commentsView(page, saved);
  await composer.getByRole("button", { name: "发送", exact: true }).click();
  await expect.poll(() => fixtureRequestBodies(page, "cell-comment")).toEqual([{
    startBlockId: message.messageId, startCharOffset: start, endBlockId: message.messageId, endCharOffset: start + 1,
    quote: "是", body: "Confirmed?",
  }]);
  await expect(host.locator("tr:has(td:text-is('B')) + tr[data-table-comment-row='true'] [data-comment-card-id='c-cell']")).toBeVisible();
});

for (const format of ["document", "legacy"]) test(format + " table cell comments mount directly below the commented row across read and edit modes without clipping on horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 900 });
  const body = [
    "| 变现方式 | 开通门槛 | 收益参考 | 长期备注说明 |",
    "| --- | --- | --- | --- |",
    "| 流量主 | 500 粉 | 约 ¥0.02-0.10 / 阅读（随广告主竞价波动） | 早期即可打开的稳定基线收入 |",
    "| 商务合作 | 稳定均阅（通常头条 1,000+ 起有人问） | 科技/AI 垂类常见 ¥0.5-2.0 / 均阅 | 依赖垂直受众与长期内容质量 |",
    "| 赞赏 | 已开通 | 单篇几十到几百元（出圈深度文可达数千） | 读者自发打赏 |",
    "| 付费专栏 | 原创号 / 私域引流 | 单篇付费或知识星球/专栏（如 100-300/年） | 高粘性复购 |",
    "| 外部导流 | 无门槛 | 无固定上限 | 适合自有产品转化 |",
  ].join("\n");
  const start = body.indexOf("500 粉");
  const end = start + "500 粉".length;
  const hostMessage = {
    messageId: "m-table-rows",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body,
  };
  const commentMessage = {
    messageId: "c-row-500",
    channelId: E2E_CHANNEL.id,
    sequence: 2,
    parentMessageId: hostMessage.messageId,
    sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
    from: E2E_USER_SENDER,
    body: [
      "```comment",
      "target: m-table-rows",
      "quote: 500 粉",
      `range: ${start}:${end}`,
      "```",
      "好像现在只需要100粉了",
    ].join("\n"),
  };
  if (format === "legacy") await openGeneralChannelWithHistory(page, E2E_CHANNEL, [hostMessage, commentMessage]);
  else await openWithComments(page, [hostMessage], [
    discussion("c-row-500", hostMessage.messageId, start, "500 粉", "好像现在只需要100粉了"),
  ]);

  const host = page.locator("[data-message-body='m-table-rows']");
  const assertRowMounted = async () => {
    const commentRow = host.locator("tr[data-table-comment-row='true']");
    await expect(commentRow).toHaveCount(1);
    await expect(commentRow.locator("td[data-table-comment-cell='true']")).toHaveAttribute("colspan", "4");
    await expect(host.locator("tr").first().locator("th")).toHaveCount(4);
    const card = host.locator("[data-comment-card-id='c-row-500']");
    await expect(card).toBeVisible();

    const row1Box = (await host.locator("tr", { hasText: "500 粉" }).boundingBox())!;
    const row2Box = (await host.locator("tr", { hasText: "稳定均阅" }).boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.y).toBeGreaterThanOrEqual(row1Box.y + row1Box.height - 4);
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(row2Box.y + 4);

    // Horizontally scroll the wide table and confirm the card stays sticky inside the visible scrollport.
    const scroller = host.locator(".message-table-scroll").first();
    const offset = await scroller.evaluate((el) => {
      el.scrollLeft = 140;
      return el.scrollLeft;
    });
    expect(offset).toBeGreaterThan(0);
    await expect(async () => {
      const scrollerBox = (await scroller.boundingBox())!;
      const scrolledCardBox = (await card.boundingBox())!;
      expect(scrolledCardBox.x).toBeGreaterThanOrEqual(scrollerBox.x - 2);
      expect(scrolledCardBox.x + scrolledCardBox.width).toBeLessThanOrEqual(scrollerBox.x + scrollerBox.width + 2);
    }).toPass({ timeout: 5_000 });
  };

  // 1. Read mode: mounted directly beneath row 1, above row 2.
  await assertRowMounted();

  // 2. Enter edit mode (ProseMirror LiveBlockEditor): identical row-mounted placement.
  await host.locator("td", { hasText: "500 粉" }).click();
  await expect(host.locator(".ProseMirror")).toBeVisible();
  await assertRowMounted();
});

test("unified Comment toolbar anchors repeated passages with links across read and edit mode and supports Turn into Channel", async ({ page }) => {
  const otherChannel = { ...E2E_CHANNEL, id: "channel-other", name: "other" };
  const body = [
    "First [docs](https://example.com/same-line) has same line here.",
    "",
    "Second paragraph has same line and [more](https://example.com/end).",
    "",
    "Third trailing paragraph.",
  ].join("\n");
  const secondStart = body.lastIndexOf("same line");
  const secondEnd = secondStart + "same line".length;
  const savedComment = discussion("c-second", "m-dup", secondStart, "same line", "锚定第二段");
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-dup",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body,
    },
  ], [otherChannel]);
  await fixtureJson(page, "other-history", `**/api/xmatrix/channels/${otherChannel.id}/history**`, {
    messages: [],
    hasMore: false,
  });

  await fixtureJson(page, "comment-create", commentsUrl, { comment: savedComment }, { method: "POST" });
  await fixtureJson(page, "backlink", commentsUrl + "/c-second", { ok: true }, { method: "POST" });

  // Select "same line" inside the second paragraph (not the first).
  const targetBody = page.locator("[data-message-body='m-dup']");
  const secondPara = targetBody.locator("p").filter({ hasText: "Second paragraph" });
  const thirdPara = targetBody.getByText("Third trailing paragraph.", { exact: true });
  await expect(secondPara).toBeVisible();
  await expect(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']")).toBeVisible();
  await expect(page.locator(".app-message-timeline [data-testid='document-tail-trigger']")).toBeVisible();
  await dragSelectSnippet(secondPara, "same line");
  const popover = page.getByTestId("live-block-selection-menu");
  await expect(popover).toBeVisible();
  await expect(popover.locator("[data-action='start-reduction-request']")).toContainText("Comment");
  await popover.locator("[data-action='start-reduction-request']").click();

  const composer = targetBody.getByTestId("reduction-request-composer");
  await expect(composer).toBeVisible();
  await expect(composer).toHaveAttribute("data-material", "paper-popover");
  await expect(page.locator("[data-anchored-comment-layer]")).toHaveCount(0);
  await composer.locator("textarea").fill("锚定第二段");
  const send = composer.getByRole("button", { name: "发送", exact: true });
  await expectPaperSendButton(send);
  await commentsView(page, savedComment);
  await send.click();

  await expect.poll(async () => (await fixtureRequestBodies(page, "comment-create")).length).toBe(1);
  const [createdBody] = await fixtureRequestBodies(page, "comment-create");
  expect(createdBody).toEqual({ startBlockId: "m-dup", startCharOffset: secondStart, endBlockId: "m-dup",
    endCharOffset: secondEnd, quote: "same line", body: "锚定第二段" });

  // In read mode, the comment card stays permanently embedded directly under paragraph 2 (between paragraph 2 and 3).
  await expect(page.locator("[data-comment-pin-id]")).toHaveCount(0);
  await expect(page.locator("[data-anchored-comment-layer]")).toHaveCount(0);
  const card = targetBody.locator("[data-comment-card-id='c-second']");
  await expect(card).toBeVisible();
  const [p2Box, cardBox, p3Box] = await Promise.all([
    secondPara.boundingBox(),
    card.boundingBox(),
    thirdPara.boundingBox(),
  ]);
  expect(p2Box && cardBox && p3Box).toBeTruthy();
  expect(cardBox!.y).toBeGreaterThanOrEqual(p2Box!.y + p2Box!.height - 4);
  expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(p3Box!.y + 4);

  // Focusing the third paragraph keeps the card between paragraphs 2 and 3.
  await thirdPara.click();
  const editor = page.locator('[id="message:m-dup"] [data-live-block-editor="edit"][data-live-block-focused="true"]');
  await expect(editor).toBeVisible();
  const editCard = editor.locator("[data-comment-card-id='c-second']");
  await expect(editCard).toBeVisible();
  const [editP2Box, editCardBox, editP3Box] = await Promise.all([
    editor.locator("p").filter({ hasText: "Second paragraph" }).boundingBox(),
    editCard.boundingBox(),
    editor.getByText("Third trailing paragraph.", { exact: true }).boundingBox(),
  ]);
  expect(editP2Box && editCardBox && editP3Box).toBeTruthy();
  expect(editCardBox!.y).toBeGreaterThanOrEqual(editP2Box!.y + editP2Box!.height - 4);
  expect(editCardBox!.y + editCardBox!.height).toBeLessThanOrEqual(editP3Box!.y + 4);

  // The passage and discussion stay together when focus leaves the editor.
  await page.locator(".app-message-timeline").click({ position: { x: 8, y: 8 } });
  await expect(editor).toHaveCount(0);
  await expect(targetBody.locator("[data-comment-id=c-second]").first()).toBeVisible();
  await expect(card).toBeVisible();

  // Explicit "拆出频道" creates a new Channel with quoted passage + source back-link.
  const promoted = { ...E2E_CHANNEL, id: CREATED_CHANNEL_ID, name: "锚定第二段" };
  await fixtureChannelCreate(page, "promote-channel-create", promoted, { held: true });
  await fixtureJson(
    page,
    "promote-opening-message",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    {
      message: {
        messageId: "m-promoted-1",
        channelId: CREATED_CHANNEL_ID,
        sequence: 1,
        sentAt: new Date(Date.parse(E2E_NOW) + 2000).toISOString(),
        from: E2E_USER_SENDER,
        body: "> same line",
      },
    },
    { method: "POST" },
  );
  await card.locator("[data-action='promote-comment-to-channel']").click();
  await expect.poll(async () => (await fixtureRequestBodies(page, "promote-channel-create")).length).toBe(1);
  await page.locator(`[data-channel-row-id="${otherChannel.id}"]`).click();
  await expect(targetBody).toHaveCount(0);
  await releaseFixture(page, "promote-channel-create");
  await expect.poll(async () => (await fixtureRequestBodies(page, "promote-opening-message")).length).toBe(1);
  await expect.poll(() => fixtureRequestBodies(page, "backlink")).toHaveLength(1);
  const [backlinkReply] = await fixtureRequestBodies(page, "backlink");
  expect(backlinkReply?.action).toBe("reply");
  expect(String(backlinkReply?.body)).toMatch(new RegExp(`channel:${CREATED_CHANNEL_ID}`, "u"));
  const [opening] = await fixtureRequestBodies(page, "promote-opening-message");
  expect(String(opening?.body)).toContain("> same line");
  expect(String(opening?.body)).toContain(`channel:${E2E_CHANNEL.id}`);
  expect(String(opening?.body)).toContain("锚定第二段");
  expect(opening?.launch).toBe(false);
});

test("optimistic inline comment and reply stay in place through submission and a delayed list refresh", async ({ page }) => {
  // Keep the quoted list item wrapped so the card has to split a visual line.
  await page.setViewportSize({ width: 1150, height: 900 });
  const targetBody = [
    "1. 第一条背景说明，保证列表有足够高度。",
    "2. 这里的 `card.tsx` 单文件里塞了 4 套卡片变体（新旧两套 composer + thread + 兜底），可以合并成一套统一组件。",
    "3. 第三条后续条目，用来确认评论绝不会先插到整条消息下方。",
  ].join("\n");
  const trailingBody = "紧跟在后的下一条独立消息，绝不应被 pending 评论顶下去再弹回来。";
  const quote = "单文件里塞了 4 套卡片变体";
  const quoteStart = targetBody.indexOf(quote);


  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-target",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: targetBody,
    },
    {
      messageId: "m-next",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      sentAt: new Date(Date.parse(E2E_NOW) + 500).toISOString(),
      from: E2E_USER_SENDER,
      body: trailingBody,
    },
  ]);

  const confirmed = discussion("c-confirmed-1", "m-target", quoteStart, quote, "都是些什么变体？");
  await fixtureRule(page, {
    id: "held-comment-post", pattern: commentsUrl, method: "POST",
    responder: { kind: "deferred", json: { comment: confirmed } },
  });

  const targetMsg = page.locator("[data-message-body='m-target']");
  const nextMsg = page.locator("[data-message-body='m-next']");
  const item2 = targetMsg.locator("li").nth(1);
  const item3 = targetMsg.locator("li").nth(2);
  await expect(item2).toBeVisible();
  await expect(nextMsg).toBeVisible();
  await expect(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']")).toBeVisible();
  await expect(page.locator(".app-message-timeline [data-testid='document-tail-trigger']")).toBeVisible();

  const initialNextBox = await nextMsg.boundingBox();
  expect(initialNextBox).toBeTruthy();

  await dragSelectSnippet(item2, quote);
  const popover = page.getByTestId("live-block-selection-menu");
  await expect(popover).toBeVisible();
  await popover.locator("[data-action='start-reduction-request']").click();

  const composer = targetMsg.getByTestId("reduction-request-composer");
  await expect(composer).toBeVisible();
  await composer.locator("textarea").fill("都是些什么变体？");
  await composer.locator("textarea").press("Enter");

  // While POST #1 is STILL in flight:
  // 1) Composer hands off atomically (zero overlap).
  await expect(composer).toHaveCount(0);
  await expect(page.locator("[data-anchored-comment-layer]")).toHaveCount(0);
  await expect(page.locator("[data-comment-pin-id]")).toHaveCount(0);
  // 2) Optimistic thread card is embedded directly under item 2 (between item 2 and item 3, never at message bottom).
  const inlineCard = targetMsg.getByTestId("inline-comment-thread");
  await expect(inlineCard).toHaveCount(1);
  await expect(inlineCard).toContainText("都是些什么变体？");
  await expect(page.getByTestId("inline-comment-thread")).toHaveCount(1);
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(2);
  const [item2Box, pendingBox, item3Box, pendingNextBox] = await Promise.all([
    item2.boundingBox(),
    inlineCard.boundingBox(),
    item3.boundingBox(),
    nextMsg.boundingBox(),
  ]);
  expect(item2Box && pendingBox && item3Box && pendingNextBox).toBeTruthy();
  expect(pendingBox!.y).toBeGreaterThanOrEqual(item2Box!.y);
  expect(pendingBox!.y + pendingBox!.height).toBeLessThanOrEqual(item3Box!.y + 4);

  // The POST already carries the saved thread. Hold the next list read so
  // an empty slot between the two responses cannot pass unnoticed.
  await fixtureRule(page, {
    id: "held-comment-list", pattern: commentsUrl, method: "GET",
    responder: { kind: "deferred", json: { comments: [confirmed] } },
  });
  await releaseFixture(page, "held-comment-post");
  const confirmedCard = targetMsg.locator("[data-comment-card-id='c-confirmed-1']");
  await expect(confirmedCard).toBeVisible();
  await expect(inlineCard).toHaveCount(1);
  await expect.poll(() => fixtureRequests(page, "held-comment-list")).not.toHaveLength(0);
  await releaseFixture(page, "held-comment-list");
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(2);
  const [confirmedBox, confirmedNextBox] = await Promise.all([
    confirmedCard.boundingBox(),
    nextMsg.boundingBox(),
  ]);
  expect(confirmedBox && confirmedNextBox).toBeTruthy();
  expect(Math.abs(confirmedBox!.height - pendingBox!.height)).toBeLessThanOrEqual(4);
  expect(Math.abs(confirmedBox!.y - pendingBox!.y)).toBeLessThanOrEqual(4);
  expect(Math.abs(confirmedNextBox!.y - pendingNextBox!.y)).toBeLessThanOrEqual(2);

  // Now send a reply while POST #2 is held in flight: reply MUST appear inside the embedded card with zero extra rows or jump.
  const withReply = { ...confirmed, version: 2, replies: [{ id: "r-confirmed-1", body: "确认一下 pending 回复也不会跳",
    createdAt: E2E_NOW, authorLabel: E2E_USER_SENDER.label, authorKind: "user" }] };
  await fixtureRule(page, {
    id: "held-reply-post", pattern: commentsUrl + "/c-confirmed-1", method: "POST",
    responder: { kind: "deferred", json: { comment: withReply } },
  });
  const replyInput = confirmedCard.locator("textarea[placeholder='回复…']");
  await replyInput.fill("确认一下 pending 回复也不会跳");
  await expectPaperSendButton(confirmedCard.getByRole("button", { name: "发送回复" }));
  await replyInput.press("Enter");

  await expect(confirmedCard).toContainText("确认一下 pending 回复也不会跳");
  await expect(replyInput).toHaveValue("");
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(2);
  const pendingReplyNextBox = await nextMsg.boundingBox();
  expect(pendingReplyNextBox).toBeTruthy();

  await fixtureRule(page, {
    id: "held-reply-list", pattern: commentsUrl, method: "GET",
    responder: { kind: "deferred", json: { comments: [withReply] } },
  });
  await releaseFixture(page, "held-reply-post");
  await expect(confirmedCard.locator("[data-comment-entry-id=r-confirmed-1]")).toBeVisible();
  await expect(confirmedCard.locator("[data-comment-entry-id]")).toHaveCount(2);
  await expect.poll(() => fixtureRequests(page, "held-reply-list")).not.toHaveLength(0);
  await releaseFixture(page, "held-reply-list");
  await expect(confirmedCard).toContainText("确认一下 pending 回复也不会跳");
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(2);
  const confirmedReplyNextBox = await nextMsg.boundingBox();
  expect(confirmedReplyNextBox).toBeTruthy();
  expect(Math.abs(confirmedReplyNextBox!.y - pendingReplyNextBox!.y)).toBeLessThanOrEqual(2);
});

const E2E_ANTIGRAVITY_SENDER = {
  kind: "agent" as const,
  identityId: "agent:antigravity",
  instanceId: "inst-agy-1",
  label: "antigravity:1",
  agentName: "antigravity",
  userId: E2E_USER_SENDER.userId,
  email: "",
};

test("legacy child-block replies stay chronological and cannot create more message rows", async ({ page }) => {
  const quote = "触发了 ACP 1800s 单轮超时直接中断";
  const agentBody = `之前在准备推分支前${quote}，导致没开出 PR。`;
  const quoteStart = agentBody.indexOf(quote);
  const quoteEnd = quoteStart + quote.length;

  const t0 = Date.parse(E2E_NOW);
  const agentSender = E2E_ANTIGRAVITY_SENDER;

  // Reproduces channel f4fdacbb (#3/#4/#5/#6/#7): #7 arrived after #6 with shared afterMessageId=#5,
  // giving it an earlier fractional position key (`00000000000000000051` < `00000000000000000052`).
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m3",
      channelId: E2E_CHANNEL.id,
      sequence: 3,
      position: "0000000000000000003",
      sentAt: new Date(t0).toISOString(),
      from: E2E_USER_SENDER,
      body: "上次是怎么没执行好？",
    },
    {
      messageId: "m4",
      channelId: E2E_CHANNEL.id,
      sequence: 4,
      parentMessageId: "m3",
      position: "0000000000000000004",
      sentAt: new Date(t0 + 1000).toISOString(),
      from: agentSender,
      body: agentBody,
    },
    {
      messageId: "m5",
      channelId: E2E_CHANNEL.id,
      sequence: 5,
      parentMessageId: "m3",
      afterMessageId: "m4",
      position: "0000000000000000005",
      sentAt: new Date(t0 + 2000).toISOString(),
      from: E2E_USER_SENDER,
      body: `\`\`\`comment\ntarget: m4\nquote: ${quote}\nrange: ${quoteStart}:${quoteEnd}\n\`\`\`\n这个问题当初有修好吗`,
    },
    {
      messageId: "m7",
      channelId: E2E_CHANNEL.id,
      sequence: 7,
      parentMessageId: "m3",
      afterMessageId: "m5",
      position: "00000000000000000051",
      sentAt: new Date(t0 + 4000).toISOString(),
      from: E2E_USER_SENDER,
      body: "这个要深度排查，深度思考设计架构，全部修复",
    },
    {
      messageId: "m6",
      channelId: E2E_CHANNEL.id,
      sequence: 6,
      parentMessageId: "m3",
      afterMessageId: "m5",
      position: "00000000000000000052",
      sentAt: new Date(t0 + 3000).toISOString(),
      from: agentSender,
      body: "核心诱因已修，兜底行为保留。",
    },
  ]);

  // Comment thread is permanently embedded inside m4 (zero avatar pins or floating popovers).
  await expect(page.locator("[data-comment-pin-id]")).toHaveCount(0);
  await expect(page.locator("[data-anchored-comment-layer]")).toHaveCount(0);

  const card = page.locator("[data-message-body='m4'] [data-comment-card-id='m5']");
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-material", "paper-popover");

  // Existing entries must render in true chronological order: m5 -> m6 -> m7 (never inverted m5 -> m7 -> m6).
  const entryIds = async () =>
    card.locator("[data-comment-entry-id]").evaluateAll((els) => els.map((el) => el.getAttribute("data-comment-entry-id")));
  await expect.poll(entryIds).toEqual(["m6", "m7"]);
  await card.locator("[data-action='expand-comment-thread']").click();
  await expect.poll(entryIds).toEqual(["m5", "m6", "m7"]);

  await expect(card.locator("textarea")).toHaveCount(0);
  await expect(card.locator("[data-action=initiate-reduction-resolve]")).toHaveCount(0);
  await expect(page.locator("[data-timeline-row-id]")).toHaveCount(2);
});

test("multi-line paragraph inline comment attaches directly below the highlighted visual line with horizontal anchor alignment and upward pointer", async ({ page }) => {
  // Keep room for a visibly indented comment even with classic scrollbars.
  await page.setViewportSize({ width: 1440, height: 900 });
  const quote = "前端状态机";
  const body = "已定位到 `apps/web/src/components/dashboard/workspace-message-timeline.tsx:1796` 的 `Loading` `earlier messages...` 渲染与加载逻辑。当前正在深入排查通道前端状态机、请求链路与 Hub 历史查询路径，确认卡死或超长阻塞的根因，并在验证修复方案后补充完整回归测试以确保不同桌面字体和视口宽度下都能稳定折行出后续行。";
  const quoteStart = body.indexOf(quote);
  const quoteEnd = quoteStart + quote.length;

  const t0 = Date.parse(E2E_NOW);

  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-multiline",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: new Date(t0).toISOString(),
      from: E2E_USER_SENDER,
      body,
    },
    {
      messageId: "c-multiline",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      parentMessageId: "m-multiline",
      sentAt: new Date(t0 + 1000).toISOString(),
      from: E2E_USER_SENDER,
      body: `\`\`\`comment\ntarget: m-multiline\nquote: ${quote}\nrange: ${quoteStart}:${quoteEnd}\n\`\`\`\nprefer 函数式 over 状态机!`,
    },
  ]);

  const msgBody = page.locator("[data-message-body='m-multiline']");
  const anchor = msgBody.locator("[data-comment-id='c-multiline']").last();
  const card = msgBody.locator("[data-comment-card-id='c-multiline']");
  const pointer = card.locator("[data-comment-anchor-pointer='true']");
  const firstPart = msgBody.locator("p[data-comment-split-part='first']");
  const contPart = msgBody.locator("p[data-comment-split-part='cont']");

  await expect(anchor).toBeVisible();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-comment-anchor-aligned", "true");
  await expect(pointer).toBeVisible();
  await expect(firstPart).toBeVisible();
  await expect(contPart).toBeVisible();

  const [anchorBox, cardBox, pointerBox, firstBox, contBox] = await Promise.all([
    anchor.boundingBox(),
    card.boundingBox(),
    pointer.boundingBox(),
    firstPart.boundingBox(),
    contPart.boundingBox(),
  ]);
  expect(anchorBox && cardBox && pointerBox && firstBox && contBox).toBeTruthy();

  // 1) Vertically: card sits directly beneath the highlighted visual line (<= 16px gap)
  //    and strictly ABOVE the continuation line ("阻塞的根因。").
  expect(cardBox!.y).toBeGreaterThanOrEqual(anchorBox!.y + anchorBox!.height - 1);
  expect(cardBox!.y - (anchorBox!.y + anchorBox!.height)).toBeLessThanOrEqual(16);
  expect(contBox!.y).toBeGreaterThanOrEqual(cardBox!.y + cardBox!.height - 2);

  // 2) Horizontally: card aligns directly to the highlight's left edge (clamped inside the paragraph width)
  //    and never overflows the paragraph's right edge.
  const expectedCardLeft = Math.min(
    Math.max(0, anchorBox!.x - firstBox!.x),
    Math.max(0, firstBox!.width - cardBox!.width),
  );
  expect(expectedCardLeft).toBeGreaterThanOrEqual(32);
  expect(cardBox!.x).toBeGreaterThanOrEqual(firstBox!.x + 32);
  expect(Math.abs((cardBox!.x - firstBox!.x) - expectedCardLeft)).toBeLessThanOrEqual(4);
  expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(firstBox!.x + firstBox!.width + 2);

  // 3) Upward pointer aligns directly with the horizontal center of the highlighted phrase.
  const anchorCenterX = anchorBox!.x + anchorBox!.width / 2;
  const pointerCenterX = pointerBox!.x + pointerBox!.width / 2;
  expect(Math.abs(pointerCenterX - anchorCenterX)).toBeLessThanOrEqual(4);

  // 4) Entering Edit mode keeps the embedded comment aligned to the exact highlight line & horizontal anchor.
  await firstPart.click();
  const editCard = page.locator("[data-live-block-editor='edit'] [data-comment-card-id='c-multiline']");
  const editAnchor = page.locator("[data-live-block-editor='edit'] [data-comment-id='c-multiline']").last();
  const editPointer = editCard.locator("[data-comment-anchor-pointer='true']");
  await expect(editCard).toBeVisible();
  await expect(editCard).toHaveAttribute("data-comment-anchor-aligned", "true");
  await expect(editPointer).toBeVisible();
  const [editAnchorBox, editCardBox, editPointerBox] = await Promise.all([
    editAnchor.boundingBox(),
    editCard.boundingBox(),
    editPointer.boundingBox(),
  ]);
  expect(editAnchorBox && editCardBox && editPointerBox).toBeTruthy();
  expect(editCardBox!.y).toBeGreaterThanOrEqual(editAnchorBox!.y + editAnchorBox!.height - 1);
  expect(editCardBox!.y - (editAnchorBox!.y + editAnchorBox!.height)).toBeLessThanOrEqual(16);
  const editAnchorCenterX = editAnchorBox!.x + editAnchorBox!.width / 2;
  const editPointerCenterX = editPointerBox!.x + editPointerBox!.width / 2;
  expect(Math.abs(editPointerCenterX - editAnchorCenterX)).toBeLessThanOrEqual(4);
});

test("nested list comment spanning inline code stays inside the nested list item directly beneath the full multi-span highlight", async ({ page }) => {
  const body = [
    "- 最顺的方案（两者结合）：",
    "  1. 每条简报（尤其是 `Your call` 和 `items`）支持直接「讨论 / 拍板」：点条目上的轻量入口（或像 Page 一样选中文字出 `Discuss`），直接在 Overview 右侧抽屉里拉出一条真实 Channel——自动带上这条涉及的 Page、把这条简报作为首条引用上下文、并召唤 Agent（如果对应页面刚有活跃的讨论），让整个决策闭环顺畅自然地沉淀下来。",
  ].join("\n");
  const rawHighlight = "Page 一样选中文字出 `Discuss`";
  const quote = "Page 一样选中文字出 Discuss";
  const quoteStart = body.indexOf(rawHighlight);
  const quoteEnd = quoteStart + rawHighlight.length;
  expect(quoteStart).toBeGreaterThan(0);
  const t0 = Date.parse(E2E_NOW);

  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-nested-list",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: new Date(t0).toISOString(),
      from: E2E_USER_SENDER,
      body,
    },
    {
      messageId: "c-nested-list",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      parentMessageId: "m-nested-list",
      sentAt: new Date(t0 + 1000).toISOString(),
      from: E2E_USER_SENDER,
      body: `\`\`\`comment\ntarget: m-nested-list\nquote: ${quote}\nrange: ${quoteStart}:${quoteEnd}\n\`\`\`\n这个比较好`,
    },
  ]);

  const msgBody = page.locator("[data-message-body='m-nested-list']");
  const outerLi = msgBody.locator("ul > li").first();
  const nestedLi = msgBody.locator("ol > li").first();
  const card = msgBody.locator("[data-comment-card-id='c-nested-list']");
  const pointer = card.locator("[data-comment-anchor-pointer='true']");

  await expect(outerLi).toBeVisible();
  await expect(nestedLi).toBeVisible();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-comment-anchor-aligned", "true");
  await expect(pointer).toBeVisible();

  // 1) Structural ownership: slot MUST live inside the nested <ol><li>, NEVER stolen by the outer <ul><li>.
  await expect(nestedLi.locator("[data-comment-card-id='c-nested-list']")).toHaveCount(1);
  const outerDirectSlotCount = await outerLi.evaluate((el) =>
    Array.from(el.children).filter((child) => child.getAttribute("data-inline-comment-slot") === "true").length,
  );
  expect(outerDirectSlotCount).toBe(0);

  // 2) Geometry: union across ALL highlight spans ("Page 一样选中文字出 " + "Discuss") on the highlighted visual line.
  const measureUnion = async (scope: typeof msgBody) =>
    scope.evaluate((root) => {
      const spans = Array.from(root.querySelectorAll("[data-comment-id='c-nested-list']"));
      const rects = spans.flatMap((span) =>
        Array.from(span.getClientRects()).filter((r) => r.width > 0 || r.height > 0),
      );
      if (rects.length === 0) return null;
      const maxBottom = Math.max(...rects.map((r) => r.bottom));
      const lastLine = rects.filter((r) => Math.abs(r.bottom - maxBottom) <= 6);
      const left = Math.min(...lastLine.map((r) => r.left));
      const right = Math.max(...lastLine.map((r) => r.right));
      const top = Math.min(...lastLine.map((r) => r.top));
      const bottom = Math.max(...lastLine.map((r) => r.bottom));
      return { spanCount: spans.length, left, right, top, bottom, width: right - left, height: bottom - top };
    });

  const [unionBox, cardBox, pointerBox, nestedLiBox] = await Promise.all([
    measureUnion(msgBody),
    card.boundingBox(),
    pointer.boundingBox(),
    nestedLi.boundingBox(),
  ]);
  expect(unionBox && cardBox && pointerBox && nestedLiBox).toBeTruthy();
  expect(unionBox!.spanCount).toBeGreaterThanOrEqual(2);

  // Vertically: card opens strictly BELOW the highlighted visual line inside `1.` (<= 16px gap)
  // and strictly ABOVE the bottom of `1.` (continuation lines follow below the card).
  expect(cardBox!.y).toBeGreaterThanOrEqual(unionBox!.bottom - 1);
  expect(cardBox!.y - unionBox!.bottom).toBeLessThanOrEqual(16);
  expect(nestedLiBox!.y + nestedLiBox!.height).toBeGreaterThan(cardBox!.y + cardBox!.height + 8);

  // Horizontally: card left aligns with the FULL highlight ("Page 一样选中文字出 Discuss"),
  // NOT shifted right to only the `Discuss` code span.
  const expectedCardLeft = Math.min(
    Math.max(0, unionBox!.left - nestedLiBox!.x),
    Math.max(0, nestedLiBox!.width - cardBox!.width),
  );
  expect(Math.abs((cardBox!.x - nestedLiBox!.x) - expectedCardLeft)).toBeLessThanOrEqual(4);
  const fullCenterX = (unionBox!.left + unionBox!.right) / 2;
  const pointerCenterX = pointerBox!.x + pointerBox!.width / 2;
  expect(Math.abs(pointerCenterX - fullCenterX)).toBeLessThanOrEqual(4);

  // 3) Entering Edit mode preserves nested-item ownership and full multi-span alignment.
  await nestedLi.locator("[data-comment-id='c-nested-list']").first().click();
  const editRoot = page.locator("[data-live-block-editor='edit']");
  const editCard = editRoot.locator("[data-comment-card-id='c-nested-list']");
  await expect(editCard).toHaveAttribute("data-comment-anchor-aligned", "true");
  const editPointer = editCard.locator("[data-comment-anchor-pointer='true']");
  await expect(editPointer).toBeVisible();

  const [editUnionBox, editCardBox, editPointerBox] = await Promise.all([
    measureUnion(editRoot),
    editCard.boundingBox(),
    editPointer.boundingBox(),
  ]);
  expect(editUnionBox && editCardBox && editPointerBox).toBeTruthy();
  expect(editCardBox!.y).toBeGreaterThanOrEqual(editUnionBox!.bottom - 1);
  expect(editCardBox!.y - editUnionBox!.bottom).toBeLessThanOrEqual(16);
  const editFullCenterX = (editUnionBox!.left + editUnionBox!.right) / 2;
  const editPointerCenterX = editPointerBox!.x + editPointerBox!.width / 2;
  expect(Math.abs(editPointerCenterX - editFullCenterX)).toBeLessThanOrEqual(4);
});

test("backtick page reference chip, underscore emphasis, and cross-bullet selections anchor inline instead of dropping to message bottom", async ({ page }) => {
  const refId = "page:ff60e734-c13d-5ce8-a559-8c4f8e4aefc4";
  const body = [
    `请先核对 \`${refId}\` 里的设计说明，并结合 _重点规则_ 逐条确认。`,
    "",
    "- 第一条需要联动的条目",
    "- 第二条紧跟在后的条目",
    "",
    "最后一段收尾说明，用来验证评论绝不会掉到整条消息下方。",
  ].join("\n");
  const refStart = body.indexOf(refId);
  const refEnd = refStart + refId.length;
  const t0 = Date.parse(E2E_NOW);

  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-rich-anchor",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: new Date(t0).toISOString(),
      from: E2E_USER_SENDER,
      body,
    },
    {
      messageId: "c-ref-chip",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      parentMessageId: "m-rich-anchor",
      sentAt: new Date(t0 + 1000).toISOString(),
      from: E2E_USER_SENDER,
      body: `\`\`\`comment\ntarget: m-rich-anchor\nquote: ${refId}\nrange: ${refStart}:${refEnd}\n\`\`\`\n引用 chip 评论应紧贴第一段下方`,
    },
  ]);

  const msgBody = page.locator("[data-message-body='m-rich-anchor']");
  const firstPara = msgBody.locator("p").first();
  const listEl = msgBody.locator("ul").first();
  const tailPara = msgBody.getByText("最后一段收尾说明，用来验证评论绝不会掉到整条消息下方。", { exact: true });
  const refAnchor = msgBody.locator("[data-comment-id='c-ref-chip']").first();
  const refCard = msgBody.locator("[data-comment-card-id='c-ref-chip']");
  const refPointer = refCard.locator("[data-comment-anchor-pointer='true']");

  await expect(refAnchor).toBeVisible();
  await expect(refAnchor.locator(`[data-hast-len='${refId.length}']`)).toHaveCount(1);
  await expect(refCard).toBeVisible();
  await expect(refCard).toHaveAttribute("data-comment-anchor-aligned", "true");
  await expect(refPointer).toBeVisible();

  const [p1Box, refCardBox, ulBox, tailBox] = await Promise.all([
    firstPara.boundingBox(),
    refCard.boundingBox(),
    listEl.boundingBox(),
    tailPara.boundingBox(),
  ]);
  expect(p1Box && refCardBox && ulBox && tailBox).toBeTruthy();
  expect(refCardBox!.y).toBeGreaterThanOrEqual(p1Box!.y + p1Box!.height - 4);
  expect(refCardBox!.y + refCardBox!.height).toBeLessThanOrEqual(ulBox!.y + 4);
  expect(refCardBox!.y + refCardBox!.height).toBeLessThan(tailBox!.y);

  // Drag-selecting across two bullet items opens the inline composer directly under the 2nd bullet (strictly above tailPara).
  await listEl.evaluate((ul) => {
    const items = ul.querySelectorAll("li");
    const firstWalker = document.createTreeWalker(items[0]!, NodeFilter.SHOW_TEXT);
    const secondWalker = document.createTreeWalker(items[1]!, NodeFilter.SHOW_TEXT);
    const firstText = firstWalker.nextNode();
    const secondText = secondWalker.nextNode();
    if (!firstText || !secondText) return;
    const range = document.createRange();
    range.setStart(firstText, 0);
    range.setEnd(secondText, secondText.textContent!.length);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
  });
  await listEl.dispatchEvent("mouseup");

  const popover = page.getByTestId("reduction-selection-popover");
  await expect(popover).toBeVisible();
  const selectionSurfaceStyle = await popover.evaluate((portal) => {
    const surface = portal.querySelector<HTMLElement>("[data-material='paper-popover']");
    const portalStyle = getComputedStyle(portal);
    const surfaceStyle = surface ? getComputedStyle(surface) : null;
    return {
      portalBg: portalStyle.backgroundColor,
      radius: surfaceStyle?.borderTopLeftRadius ?? "",
    };
  });
  expect(selectionSurfaceStyle.portalBg).toBe("rgba(0, 0, 0, 0)");
  await popover.locator("[data-action='start-reduction-request']").click();

  const composer = msgBody.getByTestId("reduction-request-composer");
  await expect(composer).toBeVisible();
  const composerRadius = await composer.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  expect(parseFloat(selectionSurfaceStyle.radius)).toBeGreaterThan(0);
  expect(selectionSurfaceStyle.radius).toBe(composerRadius);
  await expect(composer).toHaveAttribute("data-comment-anchor-aligned", "true");
  const [composerBox, updatedTailBox] = await Promise.all([
    composer.boundingBox(),
    tailPara.boundingBox(),
  ]);
  expect(composerBox && updatedTailBox).toBeTruthy();
  expect(composerBox!.y + composerBox!.height).toBeLessThanOrEqual(updatedTailBox!.y + 4);
});

test("clicking image attachments and inline attachment:<n> pictures inside comments opens the gallery lightbox", async ({ page }) => {
  const sampleDataUrl = "data:image/svg+xml;base64," + Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#1d4ed8"/><text x="20" y="100" fill="#ffffff" font-size="24">Shot</text></svg>`,
  ).toString("base64");
  const targetBody = "这是打包插件在 Chromium 里的实拍，请核对候选频道列表和输入框对齐。";
  const quoteText = "候选频道列表";
  const rangeAttr = `${targetBody.indexOf(quoteText)}:${targetBody.indexOf(quoteText) + quoteText.length}`;
  const baseMs = Date.parse(E2E_NOW);

  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-comment-img-target",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: targetBody,
    },
    {
      messageId: "c-comment-img-root",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      parentMessageId: "m-comment-img-target",
      sentAt: new Date(baseMs + 1000).toISOString(),
      from: {
        kind: "agent",
        label: "codex:4",
        name: "codex:4",
        identityId: "agent:codex",
        agentId: "codex",
        userId: "e2e-user",
        email: "",
      },
      body: `\`\`\`comment\ntarget: m-comment-img-target\nquote: ${quoteText}\nrange: ${rangeAttr}\n\`\`\`\n这是打包插件在 Chromium 里的实拍。`,
      attachments: [
        {
          id: "att-root-1",
          kind: "image",
          name: "comment-shot-1.svg",
          mimeType: "image/svg+xml",
          size: 256,
          dataUrl: sampleDataUrl,
        },
      ],
    },
    {
      messageId: "r-comment-img-reply",
      channelId: E2E_CHANNEL.id,
      sequence: 3,
      parentMessageId: "c-comment-img-root",
      sentAt: new Date(baseMs + 2000).toISOString(),
      from: E2E_USER_SENDER,
      body: "内联图测试：\n\n![inline-shot.svg](attachment:1)",
      attachments: [
        {
          id: "att-inline-1",
          kind: "image",
          name: "inline-shot.svg",
          mimeType: "image/svg+xml",
          size: 256,
          dataUrl: sampleDataUrl,
        },
        {
          id: "att-footer-2",
          kind: "image",
          name: "comment-shot-2.svg",
          mimeType: "image/svg+xml",
          size: 256,
          dataUrl: sampleDataUrl,
        },
      ],
    },
  ]);

  const card = page.locator("[data-comment-card-id='c-comment-img-root']");
  await expect(card).toBeVisible();

  // Inline `attachment:1` renders once as a clickable image button (never missing alt text, never duplicated below).
  await expect(card.locator(".message-picture-missing")).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Open inline-shot.svg" })).toHaveCount(1);
  await expect(card.getByRole("button", { name: "Open comment-shot-1.svg" })).toHaveCount(1);
  await expect(card.getByRole("button", { name: "Open comment-shot-2.svg" })).toHaveCount(1);

  // Clicking the first comment image opens ImageGalleryLightbox with all 3 comment images, download/copy actions, and prev/next navigation.
  await card.getByRole("button", { name: "Open comment-shot-1.svg" }).click();
  const lightbox = page.locator(".app-attachment-lightbox");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.getByRole("dialog", { name: "comment-shot-1.svg" })).toBeVisible();
  await expect(lightbox.locator(".app-image-viewer-count")).toHaveText("1 / 3");
  await expect(lightbox.getByRole("link", { name: "Download comment-shot-1.svg" })).toBeVisible();
  await expect(lightbox.getByRole("button", { name: "Copy comment-shot-1.svg" })).toBeVisible();

  await lightbox.getByRole("button", { name: "Next image" }).click();
  await expect(lightbox.locator(".app-image-viewer-count")).toHaveText("2 / 3");
  await expect(lightbox.getByRole("dialog", { name: "inline-shot.svg" })).toBeVisible();

  await lightbox.getByRole("button", { name: "Next image" }).click();
  await expect(lightbox.locator(".app-image-viewer-count")).toHaveText("3 / 3");
  await expect(lightbox.getByRole("dialog", { name: "comment-shot-2.svg" })).toBeVisible();

  // Closing via Escape leaves the comment card intact and never steals focus into the parent editor.
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(page.locator(".ProseMirror:focus")).toHaveCount(0);

  // Clicking the inline attachment image directly opens the lightbox at slide 2 / 3 and closes via the close button.
  await card.getByRole("button", { name: "Open inline-shot.svg" }).click();
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator(".app-image-viewer-count")).toHaveText("2 / 3");
  await lightbox.getByRole("button", { name: "Close attachment" }).click();
  await expect(lightbox).toHaveCount(0);
});

test("selecting prose across a mounted comment anchors only the host paragraphs", async ({ page }) => {
  const body = "First point.\n\nSecond point.";
  const base = { channelId: E2E_CHANNEL.id, from: E2E_USER_SENDER };
  // Select at the first mount. Short documents can go directly to the list,
  // while longer ones can still hand over from the opening row.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const el = document.querySelector<HTMLElement>("[data-message-body='m-prose']");
      if (!el?.querySelector("[data-comment-card-id='c-aside']")) return;
      observer.disconnect();
      const range = document.createRange();
      const lines = [...el.querySelectorAll("p")].filter((p) => !p.closest("[data-inline-comment-slot]"));
      range.setStart(lines[0]!, 0);
      range.setEnd(lines.at(-1)!, lines.at(-1)!.childNodes.length);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    { ...base, messageId: "m-prose", sequence: 1, sentAt: E2E_NOW, body },
    { ...base, messageId: "c-aside", sequence: 2, parentMessageId: "m-prose",
      sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
      body: "```comment\ntarget: m-prose\nquote: First\nrange: 0:5\n```\nOnly in the comment" },
  ]);
  const host = page.locator("[data-message-body='m-prose']");
  await expect(host.locator("[data-comment-card-id='c-aside']")).toBeVisible();
  await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
  await expect.poll(() => host.evaluate((el) => {
    const selection = document.getSelection();
    return selection && !selection.isCollapsed && el.contains(selection.anchorNode) && el.contains(selection.focusNode);
  })).toBe(true);
  await host.dispatchEvent("mouseup");
  await page.getByTestId("reduction-selection-popover").locator("[data-action='start-reduction-request']").click();
  const composer = host.getByTestId("reduction-request-composer");
  await expect(composer).toBeVisible();
  await fixtureRule(page, {
    id: "cross-card", pattern: commentsUrl, method: "POST",
    responder: { kind: "deferred", json: {} },
  });
  await composer.locator("textarea").fill("Both points");
  await composer.locator("[data-action='submit-reduction-request']").click();
  await expect.poll(() => fixtureRequestBodies(page, "cross-card")).toEqual([{
    startBlockId: "m-prose", startCharOffset: 0, endBlockId: "m-prose", endCharOffset: body.length,
    quote: body, body: "Both points",
  }]);
});

test("inline comment stays anchored on newly edited text instead of falling to the bottom of the block", async ({ page }) => {
  const originalBody = [
    "- **模型网关头部用户**（`demo@example.com`）：昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前",
    "",
    "## 推进中",
    "",
    "底部说明段落：这条文字必须在评论下面。",
  ].join("\n");
  const patchedBody = originalBody.replace("（Key `deepseek-v4.1-flash`）", "");
  const start = originalBody.indexOf("夜调 1 次");
  const end = originalBody.indexOf("，3h 前");
  const base = { channelId: E2E_CHANNEL.id, from: E2E_USER_SENDER };

  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      ...base,
      messageId: "m-reanchor",
      sequence: 1,
      sentAt: E2E_NOW,
      body: patchedBody,
      previousBody: originalBody,
    },
    {
      ...base,
      messageId: "c-reanchor",
      sequence: 2,
      parentMessageId: "m-reanchor",
      sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
      body: `\`\`\`comment\ntarget: m-reanchor\nquote: 夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）\nrange: ${start}:${end}\n\`\`\`\n到底是哪个模型？`,
    },
  ]);

  const row = page.locator("#message\\:m-reanchor");
  const card = row.locator("[data-comment-card-id='c-reanchor']");
  const highlight = row.locator("[data-comment-id='c-reanchor']");
  const bottomParagraph = row.getByText("底部说明段落：这条文字必须在评论下面。");

  await expect(card).toBeVisible();
  await expect(highlight.first()).toBeVisible();
  await expect(bottomParagraph).toBeVisible();

  // In Read mode, the comment must remain highlighted on the surviving text and positioned strictly ABOVE the bottom paragraph.
  const highlightText = (await highlight.allInnerTexts()).join("");
  expect(highlightText).toContain("claude-fable-5-2");
  const [cardBox, bottomBox] = await Promise.all([card.boundingBox(), bottomParagraph.boundingBox()]);
  expect(cardBox && bottomBox && cardBox.y < bottomBox.y).toBe(true);

  // Entering live edit mode by clicking prose (outside the comment card) keeps the comment inline above the bottom paragraph.
  await bottomParagraph.click();
  const editor = row.locator(".ProseMirror");
  await expect(editor).toBeVisible();
  await expect(editor.locator("[data-comment-card-id='c-reanchor']")).toBeVisible();
  await expect(editor.locator("[data-comment-id='c-reanchor']").first()).toBeVisible();
  const [editCardBox, editBottomBox] = await Promise.all([
    editor.locator("[data-comment-card-id='c-reanchor']").boundingBox(),
    editor.getByText("底部说明段落：这条文字必须在评论下面。").boundingBox(),
  ]);
  expect(editCardBox && editBottomBox && editCardBox.y < editBottomBox.y).toBe(true);

  // Editing text directly inside the highlighted phrase in LiveBlockEditor keeps the comment pinned on the edited text.
  await editor.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const idx = node.textContent?.indexOf("claude-fable-5-2") ?? -1;
      if (idx < 0) continue;
      const range = document.createRange();
      range.setStart(node, idx);
      range.setEnd(node, idx + "claude-fable-5-2".length);
      document.getSelection()?.removeAllRanges();
      document.getSelection()?.addRange(range);
      return;
    }
  });
  await page.keyboard.type("gemini-4-neon");
  await expect(editor).toContainText("gemini-4-neon");
  await expect(editor.locator("[data-comment-id='c-reanchor']").first()).toBeVisible();
  const updatedHighlight = (await editor.locator("[data-comment-id='c-reanchor']").allInnerTexts()).join("");
  expect(updatedHighlight).toContain("gemini-4-neon");
  const [afterEditCardBox, afterEditBottomBox] = await Promise.all([
    editor.locator("[data-comment-card-id='c-reanchor']").boundingBox(),
    editor.getByText("底部说明段落：这条文字必须在评论下面。").boundingBox(),
  ]);
  expect(afterEditCardBox && afterEditBottomBox && afterEditCardBox.y < afterEditBottomBox.y).toBe(true);
});

test("inline comment bodies span full card width without right-column action squeeze or avatar hanging indent on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const t0 = Date.parse(E2E_NOW);
  const hostBody = "编辑封面图/插图和嵌入帧，暂不支持正文内嵌 MP4。另一段需要单条评论验证的正文内容。";
  const quoteFolded = "暂不支持正文内嵌 MP4";
  const startFolded = hostBody.indexOf(quoteFolded);
  const quoteSingle = "单条评论验证";
  const startSingle = hostBody.indexOf(quoteSingle);
  await openWithComments(page, [{
    messageId: "m-layout-host", channelId: E2E_CHANNEL.id, sequence: 1,
    sentAt: new Date(t0).toISOString(), from: E2E_USER_SENDER, body: hostBody,
  }], [{
    ...discussion("c-folded-root", "m-layout-host", startFolded, quoteFolded, "最早的一条被折叠评论。"),
    replies: [
      { id: "c-folded-r1", authorLabel: E2E_USER_SENDER.label, authorKind: "user", createdAt: E2E_NOW,
        body: "现在的功能支持了吗？可以通过这个 Connector 把完整正文还有嵌入的各种媒体资源全部发出去吗？" },
      { id: "c-folded-r2", authorLabel: E2E_ANTIGRAVITY_SENDER.label, authorKind: "agent", createdAt: E2E_NOW,
        body: "分两点直接答复：\n\n1. **现在线上 Hub 生效了吗？** 还没部署到生产 Hub。\n2. **正文和多图能否一次发出去？** 可以。" },
    ],
  }, discussion("c-single-root", "m-layout-host", startSingle, quoteSingle, "单条评论正文也应该横向占满卡片全部内容宽度，不被右上角操作按钮挤窄。")]);

  // 1) Folded multi-entry thread: top header bar holds fold toggle + actions, entries sit below at full inner width.
  const foldedCard = page.locator("[data-comment-card-id='c-folded-root']");
  await expect(foldedCard).toBeVisible();
  const headerBar = foldedCard.locator("[data-comment-header-bar='true']");
  await expect(headerBar).toBeVisible();
  await expect(headerBar.locator("[data-action='expand-comment-thread']")).toBeVisible();
  await expect(headerBar.locator("[data-action='initiate-reduction-resolve']")).toBeVisible();

  await expect(headerBar.getByRole("button", { name: "删除评论" })).toBeVisible();
  const firstVisibleEntry = foldedCard.locator("[data-comment-entry-id='c-folded-r1']");
  const firstEntryBody = firstVisibleEntry.locator("[data-comment-body-clamped]");
  const [foldedCardBox, headerBarBox, firstEntryBox, firstBodyBox] = await Promise.all([
    foldedCard.boundingBox(),
    headerBar.boundingBox(),
    firstVisibleEntry.boundingBox(),
    firstEntryBody.boundingBox(),
  ]);
  expect(foldedCardBox && headerBarBox && firstEntryBox && firstBodyBox).toBeTruthy();
  expect(firstEntryBox!.y).toBeGreaterThanOrEqual(headerBarBox!.y + headerBarBox!.height - 1);
  // Card horizontal padding is px-3.5 (28px total); body must span full inner width with zero right-column or avatar-gutter loss.
  expect(firstBodyBox!.width).toBeGreaterThanOrEqual(foldedCardBox!.width - 34);
  expect(Math.abs(firstBodyBox!.x - firstEntryBox!.x)).toBeLessThanOrEqual(2);

  // 2) Single-entry thread (no fold bar): actions share entry 0 header row, and entry body spans full width beneath them.
  const singleCard = page.locator("[data-comment-card-id='c-single-root']");
  await expect(singleCard).toBeVisible();
  await expect(singleCard.locator("[data-comment-header-bar='true']")).toHaveCount(0);
  const singleResolve = singleCard.locator("[data-action='initiate-reduction-resolve']");
  const singleEntry = singleCard.locator("[data-comment-entry-id='c-single-root']");
  const singleBody = singleEntry.locator("[data-comment-body-clamped]");
  const [singleCardBox, singleResolveBox, singleEntryBox, singleBodyBox] = await Promise.all([
    singleCard.boundingBox(),
    singleResolve.boundingBox(),
    singleEntry.boundingBox(),
    singleBody.boundingBox(),
  ]);
  expect(singleCardBox && singleResolveBox && singleEntryBox && singleBodyBox).toBeTruthy();
  expect(singleBodyBox!.y).toBeGreaterThanOrEqual(singleResolveBox!.y + singleResolveBox!.height - 2);
  expect(singleBodyBox!.width).toBeGreaterThanOrEqual(singleCardBox!.width - 34);
  expect(Math.abs(singleBodyBox!.x - singleEntryBox!.x)).toBeLessThanOrEqual(2);
});

test.describe("touch quote copy", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("tapping copy copies only the quote with its line and paragraph breaks", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openGeneralChannelWithHistory(page, E2E_CHANNEL, [{
      channelId: E2E_CHANNEL.id, from: E2E_USER_SENDER, sentAt: E2E_NOW, sequence: 1, messageId: "quoted",
      body: "Before\n\n> First **line**  \n> Second line\n>\n> 下一段。\n\nAfter",
    }]);
    const quote = page.locator("[data-message-body='quoted'] blockquote");
    await expect(quote).toBeVisible();
    await conversationOpened(page);
    await quote.getByRole("button", { name: "Copy quote" }).tap();
    await expect(quote.getByRole("button", { name: "Copied quote" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("First line\nSecond line\n\n下一段。");
    await expect(page.locator("[contenteditable=true]:focus")).toHaveCount(0);
  });
});
