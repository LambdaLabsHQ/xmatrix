import { conversationOpened, E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, installWorkspaceStubs } from "./workspace-fixtures";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import { expectDraft } from "./composer-draft";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

/* What a draft is owed while it waits to be sent. Each case here was a way to lose or alter one without the
   person doing anything to it (composer-draft-invariants.test.cjs holds the rules checked case by case). */

const other = { ...E2E_CHANNEL, id: "channel-other", name: "other" };

async function openGeneral(page: Page) {
  const messages = [{ messageId: "m-passage", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW,
    from: E2E_USER_SENDER, body: "The relay stalls when the queue fills." }];
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, other] });
  await fixtureJson(page, "general-history", new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/history`, "u"),
    { messages, hasMore: false });
  await fixtureJson(page, "other-history", new RegExp(`/api/xmatrix/channels/${other.id}/history`, "u"),
    { messages: [], hasMore: false });
  await page.goto(`/app/${E2E_SPACE.id}/channels/general--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-message-body='m-passage']")).toBeVisible();
}

const composerOf = (page: Page) => page.locator('[data-live-block-editor="insert"]').first();

// The composer leaves the screen for New conversation and comes back in the same conversation. It opened on the
// text the conversation was entered with, hiding what was typed since; the next key then saved over it.
test("a draft is still in its composer after New conversation is opened and left", async ({ page }) => {
  await openGeneral(page);
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  await composerOf(page).click();
  // A pending launch stays in the draft until explicitly confirmed.
  await page.keyboard.insertText("@codex unsent words");
  await expectDraft(composerOf(page), "@codex unsent words");

  await page.locator(".app-sidebar .app-list-create").click();
  await expect(page.getByTestId("new-conversation")).toBeVisible();
  await page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"]`).click();
  await expect(page.locator("[data-message-body='m-passage']")).toBeVisible();
  await conversationOpened(page);
  await expectDraft(composerOf(page), "@codex unsent words");

  // Writing goes on at its end, and the other conversation's composer is still empty.
  await composerOf(page).click();
  await page.keyboard.type(" and more");
  await expectDraft(composerOf(page), "@codex unsent words and more");
  await page.locator(`[data-channel-row-id="${other.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`--${other.id}$`, "u"));
  await expectDraft(composerOf(page), /^​?$/u);
});

// Recalling a message moves the revision every conversation's history is read at, and an inline block being
// written under another message must survive recalls in another conversation.
test("an inline draft being written stays when a message is recalled in another conversation", async ({ page }) => {
  const messages = channelHistory(2, "reply-kept", (row) => `reply kept row ${row}`);
  const send = await openWorkingAgentsSpace(page, workingAgentsSpace(1, "reply-kept"), messages, "reply kept row 2");
  await page.locator("[data-message-body='reply-kept-1']").click({ button: "right" });
  await expect(page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Reply" })).toHaveCount(0);
  await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Write here" }).click();
  const inlineSlot = page.locator('[data-live-insert-slot="reply-kept-1"]');
  const inlineEditor = inlineSlot.getByRole("textbox", { name: "Write under block" });
  await expect(inlineEditor).toBeVisible();

  send({ type: "channel_message_updated", channelId: "channel-elsewhere", message: {
    messageId: "elsewhere-1", channelId: "channel-elsewhere", sequence: 1, body: "", sentAt: E2E_NOW,
    from: E2E_USER_SENDER, reactions: [], annotations: [], attachments: [], recalledAt: E2E_NOW } });
  await page.waitForTimeout(1500);
  await expect(inlineEditor).toBeVisible();
});
