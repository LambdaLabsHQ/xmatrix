import { expect, test } from "@playwright/test";

test("public HTML declares its language and each shared URL before scripts run", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    for (const path of ["/zh", "/", "/download", "/support", "/terms", "/privacy", "/subprocessors", "/cookies", "/releases/3.0.0"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("lang", path === "/zh" ? "zh-CN" : "en");
      const canonical = (await page.locator('head link[rel="canonical"]').getAttribute("href"))!;
      expect(new URL(canonical).pathname).toBe(path);
      await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute("content", canonical);
      const image = (await page.locator('head meta[property="og:image"]').getAttribute("content"))!;
      expect(new URL(image).origin).toBe(new URL(canonical).origin);
      if (path === "/" || path === "/zh") {
        await expect(page.locator(`head link[hreflang="${path === "/zh" ? "zh-CN" : "en"}"]`))
          .toHaveAttribute("href", canonical);
      }
    }
  } finally {
    await context.close();
  }
});

test("support is reachable without an account and offers a direct way to ask for help", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto("/docs");
    await page.getByRole("contentinfo").getByRole("link", { name: "Support", exact: true }).click();
    await expect(page).toHaveURL(/\/support$/);
    const article = page.getByRole("article");
    await expect(article.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();
    await expect(article.getByRole("link", { name: "support@xmatrix.page" })).toHaveAttribute(
      "href", "mailto:support@xmatrix.page?subject=xMatrix%20support",
    );
    await expect(article.getByRole("link", { name: "user guide" })).toHaveAttribute("href", "/docs");
  } finally {
    await context.close();
  }
});

test("the home page shows connectors with loaded icons and no nested glass", async ({ page }) => {
  await page.goto("/");
  const list = page.getByRole("list", { name: "Connectors", exact: true });
  await list.scrollIntoViewIfNeeded();
  await expect(list).toBeVisible();
  expect(await list.getByRole("listitem").count()).toBeGreaterThan(0);
  for (const item of await list.getByRole("listitem").all()) {
    const icon = item.locator("img");
    await expect(icon).toBeVisible();
    await expect.poll(() => icon.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(await item.evaluate((element) =>
      element.parentElement?.closest(".app-liquid-glass-surface") !== null)).toBe(false);
  }
});

test("the guide serves every page, and every link inside it reaches a section that exists", async ({ page }) => {
  await page.goto("/docs");
  const guide = page.getByRole("navigation", { name: "Guide" });
  const pages = await guide.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  expect(pages.length).toBeGreaterThan(3);
  const targets = new Set<string>();
  const titles = new Set<string>();
  for (const href of pages) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // What a search result and a shared link show is this page's own, not the site's.
    // Inside <head>, where every crawler reads it.
    const head = (selector: string) => page.locator(`head ${selector}`).getAttribute(selector.startsWith("link") ? "href" : "content");
    const title = await page.title();
    const description = (await head('meta[name="description"]'))!;
    titles.add(title);
    expect(title.length, title).toBeLessThanOrEqual(62);
    expect(description.length, description).toBeGreaterThan(80);
    expect(description.length, description).toBeLessThanOrEqual(158);
    expect(new URL((await head('link[rel="canonical"]'))!).pathname).toBe(href);
    expect(new URL((await head('meta[property="og:url"]'))!).pathname).toBe(href);
    expect(await head('meta[property="og:title"]')).toBe(title);
    expect(await head('meta[property="og:description"]')).toBe(description);
    const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!)["@graph"];
    expect(new URL(graph[0].url).pathname).toBe(href);
    expect(new URL(graph[1].itemListElement.at(-1).item).pathname).toBe(href);
    await expect(guide.locator('[aria-current="page"]')).toHaveAttribute("href", href);
    for (const link of await page.locator(".docs-article a, .docs-toc a").evaluateAll((links) =>
      links.map((element) => new URL((element as HTMLAnchorElement).href)))) {
      if (link.origin === new URL(page.url()).origin && link.pathname.startsWith("/docs")) targets.add(link.pathname + link.hash);
    }
  }
  expect(titles.size).toBe(pages.length);
  for (const target of targets) {
    const [path, section] = target.split("#");
    expect(pages, target).toContain(path);
    if (!section) continue;
    await page.goto(target);
    await expect(page.locator(`[id="${decodeURIComponent(section)}"]`), target).toBeAttached();
  }
});

test("the guide is a paper document: no wood or glass around its text, and a phone does not scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/docs/syntax");
  const article = page.locator(".docs-article");
  await expect(article.getByRole("table").first()).toBeVisible();
  expect(await page.locator(".docs-shell").locator('[data-material], .app-liquid-glass-surface').count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // The same definition a page in the app is drawn with.
  await expect(article).toHaveClass(/page-document/);
  await page.goto("/docs/project-wiki");
  const examples = page.locator(".docs-article pre:has(code.language-text)");
  await expect(examples.first()).toBeVisible();
  for (const example of await examples.all()) {
    expect(await example.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  }
});

for (const [width, mobile] of [[393, true], [820, false], [1440, false]] as const) {
  test.describe(`navigation glass at ${width}px`, () => {
    test.use(mobile
      ? { viewport: { width, height: 900 }, isMobile: true, hasTouch: true }
      : { viewport: { width, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

    test(`navigation glass follows scrolling at ${width}px`, async ({ page }) => {
      await page.goto("/");
      // Wait for fonts and initial dynamic landing sections to settle so scroll
      // anchoring cannot shift `window.scrollY` away from 1px/2px mid-assertion.
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(async () => {
        const before = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.waitForTimeout(80);
        const after = await page.evaluate(() => document.documentElement.scrollHeight);
        return before > 900 && before === after;
      }).toBe(true);
      const glass = page.locator(".site-navbar-glass");
      // The glass surface fades, never its wrapper: a translucent wrapper would
      // cut the glass off the page it blurs, so it would paint grey and then
      // flash white (themes/site.css).
      const surface = glass.locator('[data-material="liquid-glass-pill"]');
      await expect(surface).toHaveCSS("opacity", "0");
      await expect(glass).toHaveCSS("opacity", "1");

      // The final small scroll back to zero must not retain partial opacity.
      await page.evaluate(() => window.scrollTo({ top: 2, behavior: "instant" }));
      await expect.poll(() => surface.evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0);
      await expect(glass).toHaveCSS("opacity", "1");
      await page.evaluate(() => window.scrollTo({ top: 1, behavior: "instant" }));
      await expect.poll(async () => {
        const y = await page.evaluate(() => {
          if (Math.round(window.scrollY) !== 1) {
            window.scrollTo({ top: 1, behavior: "instant" });
            return -1;
          }
          return window.scrollY;
        });
        if (y < 0) return -1;
        return surface.evaluate((element) => Number(getComputedStyle(element).opacity));
      }).toBeCloseTo(1 / 120, 5);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await expect(surface).toHaveCSS("opacity", "0");

      await page.evaluate(() => window.scrollTo({ top: 600, behavior: "instant" }));
      await expect(surface).toHaveCSS("opacity", "1");
      // Finish any scroll-anchoring settlement before navigating home.
      await expect.poll(async () => {
        const first = await page.evaluate(() => window.scrollY);
        await page.waitForTimeout(50);
        const second = await page.evaluate(() => window.scrollY);
        return first >= 600 && first === second;
      }).toBe(true);
      await expect(surface).toBeVisible();
      // Desktop Chromium bends the backdrop through the SVG displacement lens;
      // touch/mobile keeps the lightweight CSS frost filter for GPU headroom.
      if (mobile) {
        await expect.poll(() => surface.evaluate((element) => getComputedStyle(element).backdropFilter)).toContain("blur(");
        expect(await surface.evaluate((element) => getComputedStyle(element).backdropFilter)).not.toContain("url(");
      } else {
        await expect.poll(() => surface.evaluate((element) => getComputedStyle(element).backdropFilter)).toContain("url(");
      }
      const logo = page.getByRole("link", { name: "xMatrix home", exact: true });
      const logoBounds = (await logo.boundingBox())!;
      const glassBounds = (await glass.boundingBox())!;
      expect(glassBounds.x).toBeLessThanOrEqual(logoBounds.x);
      expect(glassBounds.y).toBeLessThanOrEqual(logoBounds.y);
      expect(glassBounds.x + glassBounds.width).toBeGreaterThanOrEqual(logoBounds.x + logoBounds.width);
      expect(glassBounds.y + glassBounds.height).toBeGreaterThanOrEqual(logoBounds.y + logoBounds.height);
      await expect(logo).toBeVisible();
      await logo.click();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(surface).toHaveCSS("opacity", "0");

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => window.scrollTo({ top: 25, behavior: "instant" }));
      await expect(surface).toHaveCSS("opacity", "1");
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await expect(surface).toHaveCSS("opacity", "0");
    });
  });
}

for (const width of [393, 820, 1440]) {
  test(`public navigation does not obscure content at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    for (const route of ["/", "/docs", "/download"]) {
      await page.goto(route);
      const header = page.locator(".site-navbar");
      await expect(header).toBeVisible();
      // WoodPanel must keep its baked grain tile on every public page.
      for (const panel of await page.locator('[data-material="wood-panel"]').all()) {
        const background = await panel.evaluate((element) => getComputedStyle(element).backgroundImage);
        expect(background).toMatch(/\/textures\/wood\.[0-9a-f]{10}\.webp/);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

      if (width < 1024) {
        await header.getByRole("button", { name: "Open navigation menu" }).click();
        const sheet = page.locator(".site-nav-sheet");
        await expect(sheet).toBeVisible();
        await sheet.getByRole("link", { name: "Pricing", exact: true }).click();
        await expect(sheet).toBeHidden();
      } else {
        await header.getByRole("link", { name: "Pricing", exact: true }).click();
      }

      await expect(page).toHaveURL(/\/#pricing$/);
      const title = page.getByRole("heading", { name: "Start free. Pro is $10 per person.", exact: true });
      // Sticky header stays put; land the pricing heading just below it. The
      // sections above it can still settle, so realign before each check.
      await expect.poll(async () => title.evaluate((element) => {
        const nav = document.querySelector(".site-navbar")!;
        window.scrollTo(
          0,
          window.scrollY + element.getBoundingClientRect().top - nav.getBoundingClientRect().bottom - 8,
        );
        const rect = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(rect.left + 2, rect.top + rect.height / 2));
      })).toBe(true);
      await expect.poll(async () => header.evaluate((element) => element.getBoundingClientRect().top)).toBeLessThanOrEqual(1);
      await expect(title).toBeInViewport();
    }
  });
}

test("the glass lab is absent in production builds", async ({ request }) => {
  const response = await request.get("/dev/glass-lab");
  expect(response.status()).toBe(404);
});
