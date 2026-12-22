import { expect, test, type Page } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_DESKTOP_CONTEXT } from "./workspace-fixtures";

const url = "https://example.test/guide";

async function openLinkedFlow(page: Page) {
  await page.context().route(url, (route) => route.fulfill({ body: "Guide" }));
  const history = channelHistory(3, "links", (row) => [
    `Read [the guide](${url}) here.`,
    `- [ ] See [the checklist](${url}) first.`,
    "End of notes",
  ][row - 1]!);
  await openWorkingAgentsSpace(page, workingAgentsSpace(1, "links"), history, "End of notes");
}

test.describe("editable Flow links", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("a click places the caret inside the label, and a modified click opens once before and after editing", async ({ page }) => {
    await openLinkedFlow(page);
    const row = page.locator('[id="message:links-1"]');
    const link = row.locator("a").filter({ hasText: "the guide" });
    const checklist = page.locator('[id="message:links-2"] a').filter({ hasText: "the checklist" });
    const editor = row.locator('[contenteditable="true"][data-live-block-editor]');
    const openGuide = async (target: typeof link, modifier: "Control" | "Meta") => {
      const popup = page.context().waitForEvent("page", { timeout: 10_000 });
      await target.click({ modifiers: [modifier] });
      const opened = await popup;
      await expect(opened).toHaveURL(url);
      await opened.close();
    };
    const box = (await link.boundingBox())!;
    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    expect(await page.evaluate(() => document.getSelection()?.toString())).toContain("guide");
    await page.evaluate(() => document.getSelection()?.removeAllRanges());
    await openGuide(link, "Meta");
    await expect(editor).toHaveCount(0);
    await link.click();
    await expect(editor).toBeFocused();
    expect(await link.evaluate((a) => a.contains(document.getSelection()?.anchorNode ?? null))).toBe(true);
    await link.click();
    await openGuide(link, "Control");
    await checklist.click();
    await expect(page.locator('[id="message:links-2"] [contenteditable="true"][data-live-block-editor]')).toBeFocused();
    expect(page.context().pages()).toHaveLength(1);
  });
});

test("a touch tap opens an editable Flow link without a keyboard", async ({ page }) => {
  await openLinkedFlow(page);
  const popup = page.context().waitForEvent("page", { timeout: 10_000 });
  await page.locator('[id="message:links-1"] a').filter({ hasText: "the guide" }).tap();
  await expect(await popup).toHaveURL(url);
});
