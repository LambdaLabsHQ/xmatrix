import { expect, test } from "./fixtures";
import { dragSelectSnippet } from "./drag-select-snippet";
import {
  conversationOpened,
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_USER_SENDER,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const rowSelector = '[id="message:simple-2"]';

test.beforeEach(async ({ page }) => {
  const rows = ["First paragraph", "Read the second paragraph", "Third paragraph"].map((body, i) => ({
    messageId: `simple-${i + 1}`,
    sequence: i + 1,
    channelId: E2E_CHANNEL.id,
    body,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }));
  await openGeneralChannelWithHistory(
    page,
    {
      ...E2E_CHANNEL,
      messageCount: rows.length,
      lastMessageSequence: rows.length,
      updatedAt: E2E_NOW,
    },
    rows,
  );
  await expect(page.locator(rowSelector)).toBeVisible();
  await conversationOpened(page);
  await expect(page.locator(rowSelector).locator('[data-live-block-resting="true"]')).toBeVisible();
});

test("Escape from the first context menu returns focus to the same resting prose", async ({ page }) => {
  const row = page.locator(rowSelector);
  const surface = row.locator('[data-live-block-resting="true"]');
  await surface.click({ button: "right", position: { x: 37, y: 10 } });
  const menu = page.getByTestId("block-context-menu");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(surface).toBeFocused({ timeout: 2000 });
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(row.locator('.ProseMirror[contenteditable="true"]')).toBeFocused({ timeout: 2000 });
});

test("Tab to a cold gutter keeps focus on that author and reveals provenance", async ({ page }) => {
  const row = page.locator(rowSelector);
  const gutter = row.getByTestId("block-author-gutter");
  await gutter.evaluate((el) => {
    const before = document.createElement("button");
    el.before(before);
    before.focus();
    before.addEventListener("blur", () => before.remove(), { once: true });
  });
  await page.keyboard.press("Tab");
  await expect(gutter).toBeFocused({ timeout: 2000 });
  await expect(page.getByTestId("block-author-popover")).toBeVisible({ timeout: 2000 });
});

test("a browser drag into plain prose keeps the selected text in the editor", async ({ page }) => {
  const row = page.locator(rowSelector);
  await dragSelectSnippet(row, "second");
  await expect(row.locator('.ProseMirror[contenteditable="true"]')).toBeVisible({ timeout: 2000 });
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString()), { timeout: 2000 }).toBe("second");
});
