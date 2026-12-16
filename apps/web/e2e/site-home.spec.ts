import { expect, test } from "@playwright/test";

const appStore = "https://apps.apple.com/app/id6766625147";
const googlePlay = "https://play.google.com/store/apps/details?id=sh.xmatrix.app";
const platformHref: Record<string, string> = { macOS: "/download", Windows: "/download", iPhone: appStore, Android: googlePlay };

const devices = [
  { name: "macOS", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", action: "/api/desktop/releases/stable/latest-arm64.dmg", others: ["Windows", "iPhone", "Android"] },
  { name: "Windows", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", action: "/api/desktop/releases/stable/latest-x64.exe", others: ["macOS", "iPhone", "Android"] },
  { name: "iPhone", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", action: appStore, others: ["macOS", "Windows", "Android"] },
  { name: "Android", ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8)", action: googlePlay, others: ["macOS", "Windows", "iPhone"] },
  // No native App: the action starts in the browser, and the sentence names every App.
  { name: "Linux", ua: "Mozilla/5.0 (X11; Linux x86_64)", action: "/login", others: ["macOS", "Windows", "iPhone", "Android"] },
];

for (const device of devices) {
  test(`the homepage's action is the App for ${device.name}, at the top and at the foot`, async ({ browser }) => {
    const context = await browser.newContext({ userAgent: device.ua });
    // The test browser's own client hints describe the CI host, not a Mac.
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "userAgentData", { value: { getHighEntropyValues: async () => ({ architecture: "arm" }) } });
    });
    const page = await context.newPage();
    await page.goto("/");
    for (const place of ["hero-download", "closing-download"]) {
      const actions = page.getByTestId(place);
      await expect(actions.getByRole("link").first()).toHaveAttribute("href", device.action);
      // Every other platform is one link away, named in the sentence under the action.
      for (const other of device.others) {
        await expect(actions.getByRole("link", { name: other, exact: true })).toHaveAttribute("href", platformHref[other]!);
      }
      await expect(actions.getByRole("link", { name: device.name, exact: true })).toHaveCount(0);
      // The browser is the action itself where there is no App, and the sentence's last link otherwise.
      await expect(actions.getByRole("link", { name: "open in browser", exact: true }))
        .toHaveCount(device.name === "Linux" ? 0 : 1);
    }
    await context.close();
  });
}

for (const width of [393, 1440]) {
  test(`the homepage shows the product running at ${width}px`, async ({ page }) => {
    const pageErrors: string[] = [];
    const previewApiRequests: string[] = [];
    const failedResponses: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(String(error)));
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/xmatrix/")) {
        previewApiRequests.push(new URL(request.url()).pathname);
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400) {
        failedResponses.push(`${response.status()} ${new URL(response.url()).pathname}`);
      }
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("xMatrix");
    await expect(page.getByRole("heading", { level: 2, name: "One living workspace for Flow and Memory.", exact: true })).toBeVisible();
    // The phone app's two stores, as their own badges.
    await expect(page.getByRole("link", { name: "Download on the App Store", exact: true })).toHaveAttribute("href", appStore);
    await expect(page.getByRole("link", { name: "Get it on Google Play", exact: true })).toHaveAttribute("href", googlePlay);

    // A stage screens away is not run with the page: the matrix mounts on the way to it, further down.
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#agents .site-matrix")).toHaveCount(0);

    // The live Memory document is the app's own DocumentSurface + PageHeader + PageEditor (never legacy PagePens).
    const document = page.locator("#live-page .site-live-page");
    await document.scrollIntoViewIfNeeded();
    await expect(document.getByRole("heading", { name: "Launch: xMatrix 5.0" })).toBeVisible();
    await expect(document.getByTestId("page-controls")).toBeVisible();
    await expect(document.getByTestId("page-pens")).toHaveCount(0);
    await expect.poll(() =>
      document.locator(".ProseMirror-yjs-cursor-avatar img").evaluateAll((imgs) =>
        imgs.some((img) => (img as HTMLImageElement).naturalWidth > 0),
      ),
    ).toBe(true);
    if (width < 768) {
      // Mobile Memory shows overlap-free inline nameplates on clear line ends and
      // degrades only crowded/full lines to the opaque right-edge MobileCursorRail.
      await expect.poll(() =>
        document.locator("[data-working-cursor-flag]").evaluateAll((els) =>
          els.some((el) => getComputedStyle(el).display !== "none"),
        ),
      ).toBe(true);
      await expect(document.getByTestId("mobile-cursor-rail")).toBeVisible();
    }
    // A desktop has the iPhone beside the document, using the real mobile TopWorkspaceBar +
    // overlap-free inline nameplates (falling back to MobileCursorRail only when crowded).
    await expect(page.locator("#live-page .site-phone")).toHaveCount(width >= 1024 ? 1 : 0);
    if (width >= 1024) {
      const phone = page.locator("#live-page .site-phone");
      await expect(phone).toContainText("Space Dream");
      const backSign = phone.locator(".app-mobile-channel-detail-bar .app-mobile-back-sign");
      await expect(backSign).toBeVisible();
      await expect.poll(() =>
        backSign.evaluate((el) => getComputedStyle(el).backgroundImage),
      ).toContain("wood.");
      await expect.poll(() =>
        phone.locator("[data-working-cursor-flag]").evaluateAll((els) =>
          els.length >= 3 && els.every((el) => getComputedStyle(el).display !== "none"),
        ),
      ).toBe(true);
    }

    // The borderless 5.0 Flow workspace: a Mac window on a desktop, an iPhone on a phone (no bottom chat composer).
    const conversations = page.locator("#conversations");
    await conversations.scrollIntoViewIfNeeded();
    const flowFrame = conversations.locator(width >= 768 ? ".site-app-window" : ".site-phone");
    await expect(flowFrame).toContainText("Looks great. Ship it.");
    await expect(flowFrame).toContainText("xMatrix 5.0 rollout");
    const claudeCaret = flowFrame.locator('[data-cursor-actor-key="agent:preview-claude-1"]');
    await expect(claudeCaret).toBeVisible();
    await expect.poll(async () => claudeCaret.evaluate((caret) => {
      const p = caret.closest("p");
      const flag = caret.querySelector<HTMLElement>('[data-working-cursor-flag="true"]');
      const cr = caret.getBoundingClientRect();
      const pr = p?.getBoundingClientRect();
      const fr = flag?.getBoundingClientRect();
      return {
        textWrap: p ? getComputedStyle(p).textWrap : null,
        caretBelowParagraph: pr ? cr.top >= pr.bottom - 2 : true,
        flagVisible: flag ? getComputedStyle(flag).display !== "none" : false,
        flagFitsParagraph: Boolean(pr && fr && fr.bottom <= pr.bottom + 4),
      };
    })).toEqual({
      textWrap: "wrap",
      caretBelowParagraph: false,
      flagVisible: true,
      flagFitsParagraph: true,
    });
    if (width >= 768) {
      await expect(flowFrame.getByTestId("page-overview-entry")).toBeVisible();
      await expect(flowFrame.getByTestId("memory-section-header")).toBeVisible();
    }

    // The Agents matrix, and under it every agent the registry holds, each with its mark.
    const agents = page.locator("#agents");
    await agents.scrollIntoViewIfNeeded();
    await expect(agents.locator(".site-matrix")).toContainText("Mac Studio");
    const list = agents.getByRole("list", { name: "Any machine. Any agent. All managed in one place.", exact: true });
    const marks = list.getByRole("listitem");
    expect(await marks.count()).toBeGreaterThan(30);
    // The sentence over them counts the same registry.
    await expect(agents.getByText(`${await marks.count()} coding agents running on your own Mac, Linux, and Windows machines`)).toBeVisible();
    for (const mark of await marks.all()) {
      await expect.poll(() => mark.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }

    // Wait past PageTreePanel's desktop prefetch delay (500ms) so any unguarded
    // preview prefetch would surface here before the page finishes.
    await page.waitForTimeout(700);

    // The page never scrolls sideways and mounts with zero uncaught errors or preview API calls.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(pageErrors).toEqual([]);
    expect(previewApiRequests).toEqual([]);
    expect(failedResponses).toEqual([]);
  });
}

test("the comparison stage advances on vertical scroll and switches tabs without overflowing a phone", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 844 });
  await page.goto("/");
  const why = page.locator("#why");
  await page.locator("#why-title").scrollIntoViewIfNeeded();
  const tabs = why.getByRole("tab");
  await expect(tabs).toHaveCount(6);
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");

  // Task checkboxes in the live document comparison stay vertically centered with their text.
  await expect(why.locator("li.page-task").first()).toBeVisible();
  const taskDeltas = await why.evaluate((section) =>
    [...section.querySelectorAll<HTMLElement>("li.page-task")].map((li) => {
      const input = li.querySelector<HTMLElement>("input")!.getBoundingClientRect();
      const label = (li.querySelector<HTMLElement>("strong") ?? li.querySelector<HTMLElement>("p")!).getBoundingClientRect();
      return Math.abs((label.top + label.bottom) / 2 - (input.top + input.bottom) / 2);
    }),
  );
  expect(taskDeltas.length).toBeGreaterThanOrEqual(3);
  for (const delta of taskDeltas) expect(delta).toBeLessThanOrEqual(1.5);

  // Scrolling vertically through the comparison runway keeps the stage sticky, advances the topic, and slides the wood bar.
  const bounds = await why.evaluate((section) => {
    const track = section.querySelector<HTMLElement>(".relative")!;
    const sticky = track.querySelector<HTMLElement>(".sticky")!;
    const stickyTop = Number.parseFloat(window.getComputedStyle(sticky).top) || 0;
    const trackDocTop = window.scrollY + track.getBoundingClientRect().top;
    const maxTravel = Math.max(1, track.offsetHeight - sticky.offsetHeight);
    return { trackDocTop, stickyTop, maxTravel };
  });
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(bounds.trackDocTop - bounds.stickyTop + 0.6 * bounds.maxTravel));
  await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
  await expect(why.getByRole("tabpanel")).toBeVisible();
  const stickyState = await why.evaluate((section) => {
    const sticky = section.querySelector<HTMLElement>(".sticky")!;
    const title = section.querySelector<HTMLElement>("#why-title")!;
    const tablist = section.querySelector<HTMLElement>('[role="tablist"]')!;
    return {
      top: Math.round(sticky.getBoundingClientRect().top),
      titleTop: Math.round(title.getBoundingClientRect().top),
      stageBottom: Math.round(sticky.getBoundingClientRect().bottom),
      tabScrollLeft: Math.round(tablist.scrollLeft),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  expect(stickyState.top).toBeGreaterThanOrEqual(48);
  expect(stickyState.top).toBeLessThanOrEqual(120);
  expect(stickyState.titleTop).toBeGreaterThanOrEqual(48);
  expect(stickyState.titleTop).toBeLessThanOrEqual(120);
  expect(stickyState.stageBottom).toBeLessThanOrEqual(844);
  expect(stickyState.tabScrollLeft).toBeGreaterThan(0);
  expect(stickyState.overflow).toBe(false);

  // Clicking a tab directly jumps to that topic cleanly.
  await tabs.nth(5).click();
  await expect(tabs.nth(5)).toHaveAttribute("aria-selected", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
