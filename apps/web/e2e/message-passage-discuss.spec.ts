import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_SPACE, E2E_USER_SENDER, E2E_NOW, FIXTURE_AGENT_REGISTRATION, installWorkspaceStubs, openGeneralChannelWithHistory } from "./workspace-fixtures";
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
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
  await page.keyboard.type("This draft belongs only to general.");
  await expectDraft(composer, "This draft belongs only to general.");

  // Clear and dismiss the draft in #general, then visit New conversation and switch to #other.
  await composer.fill("");
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-testid="document-tail-slot"]')).toHaveCount(0);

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

  await expect(page.locator("[data-message-body='m-ime']")).toBeVisible();
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  const editor = page.locator('[data-live-block-editor="insert"]').first();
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
  await cdp.send("Input.insertText", { text: "你好" });

  await expect.poll(() => draftValue(editor)).toMatch(/你好$/u);
});

test("inline comment Resolve initiates AI crystallization and keeps the thread visible until resolved", async ({ page }) => {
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
  const openCommentBody = [
    "```comment",
    "target: m-target",
    "quote: 解决评论应该交由 AI 总结结晶",
    "```",
    "这里需要确认要不要同时更新设计页。",
  ].join("\n");
  const resolvingCommentBody = [
    "```comment",
    "target: m-target",
    "quote: 解决评论应该交由 AI 总结结晶",
    "status: resolving",
    "```",
    "这里需要确认要不要同时更新设计页。",
  ].join("\n");
  const resolvedCommentBody = [
    "```comment",
    "target: m-target",
    "quote: 解决评论应该交由 AI 总结结晶",
    "status: resolved",
    "```",
    "这里需要确认要不要同时更新设计页。",
  ].join("\n");

  const commentRoot = {
    messageId: "c-open",
    channelId: E2E_CHANNEL.id,
    sequence: 2,
    parentMessageId: "m-target",
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: openCommentBody,
  };
  const messages = [
    {
      messageId: "m-target",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: "新约定：解决评论应该交由 AI 总结结晶，而不是由人直接关闭。",
    },
    commentRoot,
  ];

  await openGeneralChannelWithHistory(page, channelWithAgent, messages);
  await fixtureRule(page, {
    id: "comment-patch",
    pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/c-open`,
    method: "PATCH",
    responder: {
      kind: "sequence",
      responses: [
        { json: { message: { ...commentRoot, body: resolvingCommentBody, entityVersion: 2 } } },
        { json: { message: { ...commentRoot, body: resolvedCommentBody, entityVersion: 3 } } },
      ],
    },
  });
  await fixtureJson(
    page,
    "comment-resolve-reply",
    `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`,
    {
      message: {
        messageId: "c-resolve-reply",
        channelId: E2E_CHANNEL.id,
        sequence: 3,
        parentMessageId: "c-open",
        sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
        from: E2E_USER_SENDER,
        body: "@codex:1 发起解决：请总结这条评论讨论。",
      },
    },
    { method: "POST" },
  );

  const card = page.locator("[data-comment-card-id='c-open']");
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-reduction-request-card", "open");

  await card.locator("[data-action='initiate-reduction-resolve']").click();

  await expect.poll(async () => (await fixtureRequestBodies(page, "comment-patch")).length).toBe(1);
  const [firstPatch] = await fixtureRequestBodies(page, "comment-patch");
  expect(String(firstPatch?.body)).toContain("status: resolving");
  expect(firstPatch?.notifyAgents).not.toBe(true);

  await expect.poll(async () => (await fixtureRequestBodies(page, "comment-resolve-reply")).length).toBe(1);
  const [resolveReply] = await fixtureRequestBodies(page, "comment-resolve-reply");
  expect(String(resolveReply?.body)).toMatch(/^@codex:1 发起解决/u);
  expect(String(resolveReply?.body)).toContain("`c-open`");
  expect(String(resolveReply?.body)).toContain("status: resolved");

  // Card stays visible in resolving state showing AI crystallization progress.
  await expect(card).toHaveAttribute("data-reduction-request-card", "resolving");
  await expect(card.locator("[data-comment-resolve-state='resolving']")).toContainText("AI 结晶中…");

  // Direct dismiss fallback marks status: resolved and hides the card.
  await card.locator("[data-action='mark-reduction-resolved']").click();
  await expect.poll(async () => (await fixtureRequestBodies(page, "comment-patch")).length).toBe(2);
  const [, secondPatch] = await fixtureRequestBodies(page, "comment-patch");
  expect(String(secondPatch?.body)).toContain("status: resolved");
  await expect(card).toHaveCount(0);
});
