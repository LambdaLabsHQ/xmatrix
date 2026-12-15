import { expect, test } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, E2E_CHANNEL, E2E_SPACE, installWorkspaceStubs } from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, serviceWorkers: "allow" });

test("the first visit installs a complete opening graph for the next offline launch", async ({ page, context }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-sidebar .app-list-create")).toBeEnabled();
  const paths = await page.locator('meta[name="xmatrix-opening-files"]').getAttribute("content");
  expect(paths).toContain("/assets/");
  await expect.poll(() => page.evaluate(async () => {
    const cache = await caches.open("xmatrix-app-shell-v1");
    return !!await cache.match("/app");
  }), { timeout: 20_000 }).toBe(true);
  const installed = await page.evaluate(async () =>
    (await (await caches.open("xmatrix-app-shell-v1")).keys()).map(request => new URL(request.url).pathname));
  expect(installed).toEqual(expect.arrayContaining(paths!.split(" ")));
  await context.setOffline(true);
  const result = await page.goto("/app", { waitUntil: "domcontentloaded" });
  expect(result?.fromServiceWorker()).toBe(true);
  await expect(page.locator(".app-sidebar .app-list-create")).toBeEnabled();
});
