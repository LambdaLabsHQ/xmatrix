import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_NOW, E2E_SPACE,
  installPageTreeStubs, openWorkspaceWithStubs,
} from "./workspace-fixtures";

// The catalog fits one response. Revealing previously offscreen rows must
// never change the scroll range or move the reader away from their gesture.
async function checkScrollRange(pane: Locator) {
  const result = await pane.evaluate(async (viewport) => {
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    viewport.scrollTop = 0;
    await frame();
    await frame();
    const range = () => viewport.scrollHeight - viewport.clientHeight;
    const start = range();
    const ranges = new Set([start]);
    let drift = 0;
    for (const fraction of [0.2, 0.5, 0.8, 1, 0.7, 0.3, 0]) {
      const target = Math.round(start * fraction);
      viewport.scrollTop = target;
      for (let i = 0; i < 3; i++) {
        await frame();
        ranges.add(range());
        drift = Math.max(drift, Math.abs(viewport.scrollTop - target));
      }
    }
    return { start, ranges: [...ranges], drift };
  });
  expect(result.start).toBeGreaterThan(0);
  expect(result.ranges).toEqual([result.start]);
  expect(result.drift).toBeLessThanOrEqual(1);
}

for (const phone of [false, true]) {
  test.describe(phone ? "phone" : "desktop", () => {
    test.use(phone ? { ...E2E_MOBILE_CONTEXT, viewport: { width: 375, height: 620 } } : E2E_DESKTOP_CONTEXT);

    test("Flow scroll range stays stable going down and back up", async ({ page }) => {
      const channels = Array.from({ length: 50 }, (_, index) => ({
        ...E2E_CHANNEL,
        id: index ? `flow-${index}` : E2E_CHANNEL.id,
        name: index ? `recent-${index}` : E2E_CHANNEL.name,
        updatedAt: new Date(Date.parse(E2E_NOW) - index * 60_000).toISOString(),
      }));
      await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels });
      const pane = page.locator(phone
        ? ".app-mobile-channel-list-pane .app-material-scroll-viewport"
        : ".app-sidebar .app-sidebar-pane-body");
      if (phone) {
        const earlier = page.getByTestId("mobile-flow-earlier-toggle");
        await expect(earlier).toBeAttached();
        await checkScrollRange(pane);
        await earlier.tap();
        await expect(page.getByTestId("mobile-flow-earlier-collapse")).toBeAttached();
      } else {
        await expect(page.getByTestId("flow-section-header")).toContainText("50");
      }
      await expect(pane.locator(".app-channel-chat-row").first()).toBeVisible();
      await checkScrollRange(pane);
    });
  });
}

test.describe("desktop Memory", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("Recent scroll range stays stable going down and back up", async ({ page }) => {
    await installPageTreeStubs(page, Array.from({ length: 50 }, (_, i) => `Note-${i}`));
    await page.goto("/app", { waitUntil: "domcontentloaded" });
    const pane = page.getByTestId("page-tree").locator(".app-material-scroll-viewport");
    await expect(pane.locator("[data-page-id]").first()).toBeVisible();
    await checkScrollRange(pane);
  });
});
