import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { E2E_CHANNEL, E2E_SPACE, openWorkspaceWithStubs } from "./workspace-fixtures";
import { expectDraft } from "./composer-draft";

const E2E_RANDOM_CHANNEL = {
  ...E2E_CHANNEL,
  id: "channel-random",
  name: "random",
};

async function openTwoChannelWorkspace(page: Page) {
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [E2E_CHANNEL, E2E_RANDOM_CHANNEL],
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
}

test("selecting a channel on mobile keeps the borderless editor closed until tapped", async ({ page }) => {
  await openTwoChannelWorkspace(page);

  await page.getByRole("button", { name: "Back to channels" }).click();
  await page.getByRole("button", { name: /random/i }).first().click();

  await expect(page.locator(".app-composer")).toHaveCount(0);
  await expect(page.locator('[data-live-block-editor="insert"]')).toHaveCount(0);
  const trigger = page.getByTestId("document-tail-trigger");
  await expect(trigger).toBeVisible();
  await trigger.tap();
  const editor = page.locator('[data-live-block-editor="insert"]').first();
  await expect(editor).toBeVisible();
  await expectDraft(editor, "");
});

test.describe("desktop channel selection", () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  });

  test("selecting an empty channel opens and focuses the borderless tail editor cleanly", async ({ page }) => {
    await openTwoChannelWorkspace(page);

    await page.getByRole("button", { name: /random/i }).first().click();

    await expect(page.locator(".app-composer")).toHaveCount(0);
    const editor = page.locator('[data-live-block-editor="insert"]').first();
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();
    await expectDraft(editor, "");
  });
});
