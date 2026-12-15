import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, installWorkspaceStubs } from "./workspace-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

/* A list resize whose item list is no longer inside [data-virtuoso-scroller]
   threw "Cannot read properties of null (reading 'dataset')" from the
   ResizeObserver (WEB-T). Exercise both variable-height lists with and
   without the marker. The unified desktop sidebar has fixed offsets. */
async function checkResize(list: Locator) {
  const item = list.locator("[data-index]").first();
  await expect(item).toBeVisible();
  const knownSize = async () => Number(await item.getAttribute("data-known-size"));
  await expect.poll(knownSize).toBeGreaterThan(0);
  const grow = async () => {
    const before = await knownSize();
    await item.evaluate((row, size) => {
      row.style.minHeight = `${Math.max(row.getBoundingClientRect().height, size) + 40}px`;
    }, before);
    await expect.poll(knownSize).toBeGreaterThan(before);
  };
  await grow();
  await list.evaluate((element) => {
    const scroller = element.closest<HTMLElement>("[data-virtuoso-scroller]");
    if (!scroller) throw new Error("scroller marker missing before the resize");
    delete scroller.dataset.virtuosoScroller;
  });
  await grow();
  expect(await list.evaluate((element) => element.closest("[data-virtuoso-scroller]") === null)).toBe(true);
}

test.describe("desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);
  test("a virtuoso list resize without its scroller marker still measures", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openWorkingAgentsSpace(
      page,
      workingAgentsSpace(42, "scroller"),
      channelHistory(8, "scroller-message", (row) => `Row ${row}.`),
      "Row 8.",
    );
    await checkResize(page.locator(".app-message-timeline [data-testid='virtuoso-item-list']"));
    const row = page.locator(".app-sidebar [data-testid='virtuoso-item-list'] [data-index]").first();
    await expect(row).toHaveAttribute("data-known-size", "54");
    expect(await row.evaluate((element) => element.getBoundingClientRect().height)).toBe(54);
    expect(errors, "list resize must not throw").toEqual([]);
  });
});

test.describe("mobile", () => {
  test.use(E2E_MOBILE_CONTEXT);
  test("the channel list still measures after its scroller marker is removed", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // More than 40 channels selects the variable-height virtual section.
    const { channels } = workingAgentsSpace(42, "scroller");
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels });
    await page.goto("/app/personal-sspaceperso/channels");
    await checkResize(page.locator(".app-mobile-chat-list [data-testid='virtuoso-item-list']").first());
    expect(errors, "list resize must not throw").toEqual([]);
  });
});
