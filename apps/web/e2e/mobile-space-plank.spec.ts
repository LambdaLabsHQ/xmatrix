import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_SPACE, openWorkspaceWithStubs, screenChangeLanded } from "./workspace-fixtures";

test.use({ viewport: { width: 390, height: 844 } });

const TEAM_SPACE = {
  ...E2E_SPACE,
  id: "space-team",
  name: "Lambda Labs",
  createdAt: E2E_NOW,
  updatedAt: E2E_NOW,
};

// Every dock root confines wood to the left Space name panel while leaving
// the status area and the search side on paper.
for (const tab of ["channels", "status", "pages"]) {
  test(`the ${tab} tab names the Space on a wood plank`, async ({ page }) => {
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE, TEAM_SPACE], channels: [E2E_CHANNEL] });
    await page.goto(`/app/${TEAM_SPACE.id}/${tab}`);
    const bar = page.locator(".app-topbar.app-mobile-tab-root-bar");
    await expect(bar.getByText("Lambda Labs")).toBeVisible();
    const panel = bar.locator(".app-mobile-space-trigger");
    await expect(bar).toHaveCSS("background-image", "none");
    await expect(bar).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(panel).toHaveText("Lambda Labs");
    await expect(panel.locator("svg.app-mobile-space-glyph")).toBeVisible();
    const material = await panel.evaluate((el) => {
      const style = getComputedStyle(el);
      return { image: style.backgroundImage, filter: style.backdropFilter };
    });
    expect(material.image).toContain("url(");
    expect(material.filter).toBe("none");
    const panelBox = (await panel.boundingBox())!;
    const searchBox = (await bar.locator(".app-mobile-search-icon svg").boundingBox())!;
    expect(panelBox.x).toBeGreaterThan(0);
    expect(panelBox.x + panelBox.width).toBeLessThan(searchBox.x);
    await expect(panel).toHaveCSS("border-radius", "14px");
    await page.locator(".xmatrix-app-shell:not([aria-busy])").evaluate((shell) => {
      (shell as HTMLElement).style.setProperty("--mobile-topbar-safe-top", "59px");
    });
    expect((await panel.boundingBox())!.y).toBeGreaterThanOrEqual(59);
    await page.screenshot({ path: `/tmp/space-plank-${tab}.png` });
    await panel.tap();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
}

test("scrolling a mobile tab root reveals a liquid-glass circle behind the search icon", async ({ page }) => {
  const channels = Array.from({ length: 24 }, (_, index) => ({
    ...E2E_CHANNEL,
    id: `ch-scroll-${index}`,
    spaceId: TEAM_SPACE.id,
    name: `flow-session:sh-${index + 1}`,
    summary: `Summary preview line ${index + 1} for scroll overlap verification`,
    updatedAt: new Date(Date.parse(E2E_NOW) - index * 60_000).toISOString(),
  }));
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE, TEAM_SPACE], channels });
  await page.goto(`/app/${TEAM_SPACE.id}/channels`);

  const bar = page.locator(".app-topbar.app-mobile-tab-root-bar");
  const searchButton = bar.locator(".app-mobile-search-icon");
  const glass = searchButton.locator(".app-mobile-search-glass > .app-liquid-glass-surface");
  const scroller = page.locator('[data-testid="mobile-flow-list"] .app-material-scroll-viewport');
  await expect(bar.getByText("Lambda Labs")).toBeVisible();
  await expect(glass).toBeAttached();

  // At rest (scrollTop === 0), the search icon sits bare on paper with zero blur cost.
  await expect(bar).toHaveAttribute("data-search-glass", "false");
  await expect(glass).toHaveCSS("opacity", "0");
  await expect(glass).toHaveCSS("backdrop-filter", "none");
  const glyphBox = (await searchButton.locator("svg").boundingBox())!;
  expect(390 - (glyphBox.x + glyphBox.width)).toBeCloseTo(30, 0);

  // Scrolling rows up underneath the transparent topbar reveals the circular liquid-glass backdrop.
  await scroller.evaluate((el) => {
    el.scrollTop = 120;
    el.dispatchEvent(new Event("scroll"));
  });
  await expect(bar).toHaveAttribute("data-search-glass", "true");
  await expect(glass).toHaveCSS("opacity", "1");
  const scrolledStyle = await glass.evaluate((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      rightInset: Math.round(window.innerWidth - rect.right),
      backdropFilter: style.backdropFilter,
      boxShadow: style.boxShadow,
      borderRadius: Number.parseFloat(style.borderTopLeftRadius),
    };
  });
  expect(scrolledStyle.width).toBe(52);
  expect(scrolledStyle.height).toBe(52);
  expect(scrolledStyle.rightInset).toBe(16);
  expect(scrolledStyle.borderRadius).toBeGreaterThanOrEqual(26);
  expect(scrolledStyle.backdropFilter).not.toBe("none");
  expect(scrolledStyle.boxShadow).not.toBe("none");

  // iOS WKWebView thermal guardrail keeps the circular glass crisp without CSS backdrop-filter.
  await page.evaluate(() => {
    document.documentElement.dataset.desktopPlatform = "ios";
  });
  await expect(glass).toHaveCSS("backdrop-filter", "none");
  await expect(glass).toHaveCSS("opacity", "1");
  const iosAlpha = await glass.evaluate((el) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = getComputedStyle(el).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    return ctx.getImageData(0, 0, 1, 1).data[3] / 255;
  });
  expect(iosAlpha).toBeGreaterThanOrEqual(0.9);
  await page.evaluate(() => {
    delete document.documentElement.dataset.desktopPlatform;
  });

  // Switching to an unscrolled tab clears the glass; returning to the scrolled Flow tab restores it.
  const dock = page.getByRole("navigation", { name: "Primary" });
  await dock.getByRole("button", { name: "Memory" }).tap();
  await screenChangeLanded(page);
  await expect(bar).toHaveAttribute("data-search-glass", "false");
  await expect(glass).toHaveCSS("opacity", "0");

  await dock.getByRole("button", { name: "Flow" }).tap();
  await screenChangeLanded(page);
  await expect(bar).toHaveAttribute("data-search-glass", "true");
  await expect(glass).toHaveCSS("opacity", "1");

  // Returning to the top hides the glass backdrop again.
  await scroller.evaluate((el) => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event("scroll"));
  });
  await expect(bar).toHaveAttribute("data-search-glass", "false");
  await expect(glass).toHaveCSS("opacity", "0");
  await expect(glass).toHaveCSS("backdrop-filter", "none");
});
