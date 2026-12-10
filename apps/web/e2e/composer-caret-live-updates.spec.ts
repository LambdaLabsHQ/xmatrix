import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectDraft } from "./composer-draft";
import { fixtureRule } from "./in-page-api-fixtures";
import { E2E_MOBILE_CONTEXT } from "./workspace-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

/* The composer is contenteditable, so its caret is part of the page's one selection. Code elsewhere that
   cleared the whole selection took the caret with it: the next key landed at the start of the draft, and
   on WebKit the field lost focus. */

function agentMessage(space: ReturnType<typeof workingAgentsSpace>, index: number, sequence: number, body: string) {
  const agent = space.agents[index]!;
  return { type: "channel_message_received", message: {
    messageId: `live-${index}-${sequence}`, channelId: space.channelId(index), sequence, body,
    sentAt: new Date().toISOString(), reactions: [], annotations: [], attachments: [],
    from: { kind: "agent", label: agent.name, userId: "e2e-user", email: agent.email, identityId: agent.id,
      instanceId: agent.instances[0]!.id, channelInstanceId: "1", instanceLabel: agent.instances[0]!.label },
  } };
}

const composerOf = (page: Page) => page.locator('[data-live-block-editor="insert"]').first();

async function caretInComposer(composer: Locator) {
  return composer.evaluate((node) => {
    const anchor = document.getSelection()?.anchorNode;
    return document.activeElement === node && Boolean(anchor && node.contains(anchor));
  });
}

test.describe("phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  // Opened from the list, a conversation is pushed over it and the list stays mounted underneath. Messages into
  // other conversations re-sort it, and each row that left the virtual window cleared the page's selection.
  test("messages re-sorting the list underneath leave the composer's caret where it was", async ({ page }) => {
    const space = workingAgentsSpace(80, "under");
    const send = await openWorkingAgentsSpace(page, space, channelHistory(3, "under-h", (row) => `history row ${row}`),
      "history row 3");
    await fixtureRule(page, {
      id: "caret-hold-send",
      pattern: "**/api/xmatrix/channels/*/messages",
      method: "POST",
      responder: { kind: "deferred", status: 200, body: {} },
    });
    await page.getByRole("button", { name: "Back to channels" }).tap();
    await page.locator(".app-mobile-chat-row").filter({ hasText: "general" }).first().tap();
    await expect(page.locator(".app-message-timeline").getByText("history row 3")).toBeVisible();
    await page.getByTestId("document-tail-trigger").tap();
    const composer = composerOf(page);
    await composer.tap();
    await page.keyboard.type("abc");

    for (let round = 1; round <= 3; round++) {
      for (let index = 79; index > 1; index -= 1) send(agentMessage(space, index, 100 * round + index, `elsewhere ${round}`));
      await page.waitForTimeout(500);
    }
    await expect(page.locator(".app-mobile-chat-row").first()).toBeAttached();
    expect(await caretInComposer(composer)).toBe(true);
    await page.keyboard.type("d");
    await expectDraft(composer, "abcd");
  });
});
