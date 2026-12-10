import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_SPACE, installWorkspaceStubs, openWorkspaceWithStubs, screenChangeLanded } from "./workspace-fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import { paintedMainTop } from "./painted-timeline-frames";

/* The mobile wood topbar is the workspace identity bar. On a dock tab's own
   screen (Pages, Channels, Status, More) it names only the Space, because the
   dock right below already says which tab this is; that tab's + sits just above the dock.
   A screen pushed from More still needs the bar as its title: the in-pane
   heading of a paper destination is display:none under md, so dropping the
   view label there would leave screens like Activity or Settings unlabelled. */

test.use({ viewport: { width: 390, height: 844 } });

const topbar = (page: import("@playwright/test").Page) => page.locator(".app-topbar");

test("a new conversation's content clears its pushed-screen title bar", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.getByRole("button", { name: "New flow" }).tap();
  await expect(topbar(page)).toContainText("New flow");
  const painted = await paintedMainTop(page);
  expect(painted.contentTop).toBeGreaterThanOrEqual(painted.titleBottom);
});

test("every dock tab's topbar names only the Space, and the tab's + sits just above the dock", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [{
    pageId: "p-home", parentPageId: null, title: "Home", position: "V", accessMode: "open", headRevision: 1,
    agentSuggestOnly: false, canEdit: true, updatedAt: "2026-09-27T12:00:00.000Z", publishedAt: null }] });
  await page.goto("/app", { waitUntil: "domcontentloaded" });

  const bar = topbar(page);
  const dock = page.getByRole("navigation", { name: "Primary" });
  for (const [tab, create] of [["Flow", "New flow"], ["Memory", "New memory"], ["Agents", null],
    ["More", null]] as const) {
    await dock.getByRole("button", { name: tab }).tap();
    await screenChangeLanded(page);
    await expect(bar).toContainText(E2E_SPACE.name);
    await expect(bar).not.toContainText(tab);
    await expect(bar.getByRole("button", { name: /^New / })).toHaveCount(0);
    const fab = page.locator(".app-mobile-create-fab");
    if (create) {
      await expect(fab).toHaveAccessibleName(create);
      const [fabBox, dockBox] = [await fab.boundingBox(), await dock.boundingBox()];
      expect(fabBox).not.toBeNull();
      expect(dockBox).not.toBeNull();
      expect(dockBox!.x + dockBox!.width / 2).toBeCloseTo(390 / 2, 0);
      // The dock and the + share a right edge, with 12px clearance. The bar is the
      // board itself, screen edge to screen edge; its glyphs end on the content line, 30px in.
      expect(dockBox!.y - (fabBox!.y + fabBox!.height)).toBeCloseTo(12, 0);
      expect(fabBox!.x + fabBox!.width).toBeCloseTo(dockBox!.x + dockBox!.width, 0);
      const barBox = (await page.locator(".app-topbar").boundingBox())!;
      expect(barBox.x).toBe(0);
      expect(barBox.width).toBe(390);
      const searchBox = (await page.locator(".app-topbar .app-mobile-search-icon svg").boundingBox())!;
      expect(390 - (searchBox.x + searchBox.width)).toBeCloseTo(30, 0);
      const paint = await fab.evaluate((button) => {
        const style = getComputedStyle(button);
        const dockStyle = getComputedStyle(document.querySelector(".app-mobile-tab-dock")!);
        const plankStyle = getComputedStyle(document.querySelector(".app-topbar .app-mobile-title")!);
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d")!;
        context.fillStyle = style.backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return {
          fill: Array.from(context.getImageData(0, 0, 1, 1).data),
          backgroundColor: style.backgroundColor,
          backgroundImage: style.backgroundImage,
          backdrop: style.backdropFilter,
          plankBackgroundColor: plankStyle.backgroundColor,
          plankBackgroundImage: plankStyle.backgroundImage,
          dockBackdrop: dockStyle.backdropFilter,
          dockBackgroundImage: dockStyle.backgroundImage,
        };
      });
      // The + is the same opaque plank as the top bar, not the dock's glass.
      expect(paint.backgroundColor).toBe(paint.plankBackgroundColor);
      expect(paint.backgroundImage).toBe(paint.plankBackgroundImage);
      expect(paint.backgroundImage).not.toBe(paint.dockBackgroundImage);
      expect(paint.backdrop).toBe("none");
      expect(paint.dockBackdrop).not.toBe("none");
      // Opaque warm wood, not a translucent white fill and not charcoal.
      expect(paint.fill[3]).toBe(255);
      expect(paint.fill[0]).toBeGreaterThan(paint.fill[2]);
      expect(paint.fill[0]).toBeGreaterThan(160);
    } else await expect(fab).toHaveCount(0);
  }
  /* No title plank between the bar and the list either. */
  await dock.getByRole("button", { name: "Flow" }).tap();
  await expect(page.locator(".app-mobile-channel-list-pane").getByText("Flow", { exact: true })).toHaveCount(0);
});

test("channel detail keeps the list bar's height, safe area and shadowless edge", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, summary: "Review the mobile layout." }] });

  await page.locator(".xmatrix-app-shell:not([aria-busy])").evaluate((shell) => {
    (shell as HTMLElement).style.setProperty("--mobile-topbar-safe-top", "59px");
  });
  const bar = topbar(page);
  const listBox = (await bar.boundingBox())!;
  expect(listBox).toMatchObject({ x: 0, y: 0, width: 390, height: 119 });
  await expect(bar).toHaveCSS("box-shadow", "none");

  await page.locator(".app-mobile-channel-list-pane").getByText("general", { exact: true }).first().tap();
  await screenChangeLanded(page);

  await expect(bar).toContainText("general");
  /* The title alone names the conversation: no Space or member count under it. */
  await expect(bar).not.toContainText(E2E_SPACE.name);
  await expect(bar).not.toContainText("online");
  /* Left-aligned right after the back chevron, in the list bar's title type. */
  const title = bar.locator(".app-mobile-bar-title");
  const [backBox, titleBox] = await Promise.all([bar.locator(".app-mobile-topbar-back").boundingBox(),
    title.boundingBox()]);
  expect(titleBox!.x - (backBox!.x + backBox!.width)).toBeLessThanOrEqual(8);
  await expect(title).toHaveCSS("font-size", "17px");
  /* One wood sign carries the chevron and the title; the bar itself is paper. */
  const sign = bar.locator(".app-mobile-back-sign");
  await expect(sign.locator(".app-mobile-topbar-back")).toBeVisible();
  await expect(sign.locator(".app-mobile-bar-title")).toBeVisible();
  expect(await sign.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain("/textures/wood.");
  expect(await bar.boundingBox()).toEqual(listBox);
  await expect(bar).toHaveCSS("box-shadow", "none");
  const summary = page.locator(".app-mobile-channel-about");
  await expect(summary).toHaveCSS("background-image", "none");
  await expect(summary).toHaveCSS("box-shadow", "none");
});

test("other views keep their label, since the topbar is their only title", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/activity");

  const bar = topbar(page);
  await expect(bar).toContainText("Activity");
  await expect(bar).toContainText(E2E_SPACE.name);
});


test("create button clears native dock height and safe area, including older shells", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  // Exercise the native layout against both its fallback and live height updates.
  // The startup frame shares the shell's root class; style the shell itself.
  await page.locator(".xmatrix-app-shell:not([aria-busy])").evaluate((shell) => {
    shell.classList.add("xmatrix-app-native-dock");
    (shell as HTMLElement).style.setProperty("--mobile-bottom-safe", "34px");
  });
  const fab = page.locator(".app-mobile-create-fab");
  for (const height of [null, 64, 83]) {
    await page.evaluate((height) => {
      if (height === null) document.documentElement.style.removeProperty("--app-native-tab-bar-height");
      else document.documentElement.style.setProperty("--app-native-tab-bar-height", `${height}px`);
    }, height);
    const box = await fab.boundingBox();
    expect(box).not.toBeNull();
    const dockTop = 844 - 34 - (height ?? 49);
    expect(dockTop - (box!.y + box!.height)).toBeCloseTo(12, 0);
  }
});

test("the + keeps the 16px gutter and the content line its 30px, whatever side gap the native dock reports", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.locator(".xmatrix-app-shell:not([aria-busy])").evaluate((shell) => {
    shell.classList.add("xmatrix-app-native-dock");
  });
  const fab = page.locator(".app-mobile-create-fab");
  const search = page.locator(".app-topbar .app-mobile-search-icon svg");
  const time = page.locator(".app-mobile-chat-row .app-channel-row-time").first();
  // The native dock's side gap grows with the device corner; nothing on the paper follows it.
  for (const [width, inset] of [[390, null], [390, 28], [430, 21], [360, 12]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((inset) => {
      if (inset === null) document.documentElement.style.removeProperty("--app-native-dock-inset");
      else document.documentElement.style.setProperty("--app-native-dock-inset", `${inset}px`);
    }, inset);
    const gutter = width - 16;
    const contentEdge = width - 30;
    await expect.poll(async () => {
      const [fabBox, searchBox, timeRight] = await Promise.all([fab.boundingBox(), search.boundingBox(),
        time.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect().right;
        })]);
      if (!fabBox || !searchBox) return Infinity;
      return Math.max(Math.abs(fabBox.x + fabBox.width - gutter), Math.abs(searchBox.x + searchBox.width - contentEdge),
        Math.abs(timeRight - contentEdge));
    }).toBeLessThan(0.5);
  }
});

test("opening a Flow or Memory page and swiping back keeps the top wood plaque cast shadow continuous", async ({ page }) => {
  const now = "2026-12-10T22:00:00.000Z";
  const mobilePage = {
    pageId: "p-shadow",
    parentPageId: null,
    title: "Mobile Design Notes",
    position: "V",
    accessMode: "open",
    headRevision: 3,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: now,
    publishedAt: null,
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, summary: "Keep wood cast shadow continuous." }],
  });
  await fixtureJson(page, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [mobilePage] });
  await fixtureJson(page, "page-document", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-shadow$/u, {
    page: {
      ...mobilePage,
      body: "# Mobile Design Notes\n\nBody text.\n",
      revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: now },
    },
  });
  await fixtureJson(page, "page-live", /\/pages\/[^/]+\/live$/u, {
    protocol: "xmatrix-page-v2.ticket",
    socketPath: "/ws/pages/space-personal/p-shadow",
    canEdit: true,
    headRevision: 3,
  });
  await fixtureJson(page, "page-links", /\/page-links\?.*$/u, { links: [] });

  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("mobile-flow-list").getByText("general", { exact: true }).first()).toBeVisible();

  const observeTransitionShadow = () => page.evaluate(() => {
    const capture = { sawTransition: false, shadowOk: false, bandBg: "" };
    (window as typeof window & { __woodShadowCapture?: typeof capture }).__woodShadowCapture = capture;
    const inspect = () => {
      const shell = document.querySelector<HTMLElement>(".xmatrix-app-shell");
      if (!shell?.hasAttribute("data-list-transition")) return;
      capture.sawTransition = true;
      const liveBar = document.querySelector<HTMLElement>(".app-topbar:not(.app-list-transition-target)");
      const shadow = liveBar?.querySelector<HTMLElement>(":scope > .app-wood-sign-morph-shadow");
      const board = liveBar?.querySelector<HTMLElement>(".app-mobile-back-sign, .app-mobile-space-trigger, .app-mobile-title");
      const band = document.querySelector<HTMLElement>(".app-list-transition-band");
      if (band) capture.bandBg = band.style.background;
      if (!shadow || !board) return;
      const shadowStyle = getComputedStyle(shadow);
      const boardStyle = getComputedStyle(board);
      const shadowRect = shadow.getBoundingClientRect();
      const boardRect = board.getBoundingClientRect();
      if (
        shadowStyle.clipPath === "none"
        && shadowStyle.boxShadow.includes("12px 22px -12px")
        && shadowStyle.visibility === "visible"
        && Number(boardStyle.zIndex) > Number(shadowStyle.zIndex)
        && Math.abs(shadowRect.left - boardRect.left) <= 1.5
        && Math.abs(shadowRect.top - boardRect.top) <= 1.5
        && Math.abs(shadowRect.height - boardRect.height) <= 1.5
        && shadow.getAnimations().length > 0
      ) {
        capture.shadowOk = true;
      }
    };
    const observer = new MutationObserver(() => {
      inspect();
      requestAnimationFrame(inspect);
    });
    observer.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-list-transition"] });
    (window as typeof window & { __woodShadowDisconnect?: () => void }).__woodShadowDisconnect = () => observer.disconnect();
  });

  const readTransitionCapture = () => page.evaluate(() => {
    const win = window as typeof window & {
      __woodShadowCapture?: { sawTransition: boolean; shadowOk: boolean; bandBg: string };
      __woodShadowDisconnect?: () => void;
    };
    win.__woodShadowDisconnect?.();
    return win.__woodShadowCapture;
  });

  // 1. Open Flow from Flow list
  await observeTransitionShadow();
  await page.getByTestId("mobile-flow-list").getByText("general", { exact: true }).first().tap();
  await screenChangeLanded(page);
  const flowCapture = await readTransitionCapture();
  expect(flowCapture).toMatchObject({ sawTransition: true, shadowOk: true, bandBg: "var(--app-mobile-head-paper)" });
  await expect(page.locator(".app-wood-sign-morph-shadow")).toHaveCount(0);
  await expect(topbar(page).locator(".app-mobile-back-sign")).toHaveCSS("clip-path", "none");
  expect(await topbar(page).locator(".app-mobile-back-sign").evaluate((el) => getComputedStyle(el).boxShadow)).toContain("12px 22px -12px");

  // 2. Interactive edge-swipe back holds the unclipped shadow plate while dragging
  const swipeShadow = await page.evaluate(() => {
    const gesture = (window as typeof window & {
      __xmatrixBackGesture?: { begin: () => boolean; move: (dx: number) => void; end: (back: boolean, speed: number) => void };
    }).__xmatrixBackGesture;
    if (!gesture?.begin()) return null;
    gesture.move(140);
    const liveBar = document.querySelector<HTMLElement>(".app-topbar:not(.app-list-transition-target)");
    const shadow = liveBar?.querySelector<HTMLElement>(":scope > .app-wood-sign-morph-shadow");
    const result = shadow ? {
      clipPath: getComputedStyle(shadow).clipPath,
      boxShadow: getComputedStyle(shadow).boxShadow,
      width: Math.round(shadow.getBoundingClientRect().width),
      anims: shadow.getAnimations().length,
    } : null;
    gesture.end(true, 900);
    return result;
  });
  expect(swipeShadow).not.toBeNull();
  expect(swipeShadow!.clipPath).toBe("none");
  expect(swipeShadow!.boxShadow).toContain("12px 22px -12px");
  expect(swipeShadow!.width).toBeGreaterThan(80);
  expect(swipeShadow!.anims).toBeGreaterThan(0);
  await screenChangeLanded(page);
  await expect(page.locator(".app-wood-sign-morph-shadow")).toHaveCount(0);

  // 3. Switch to Memory tab and open a Memory page
  await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Memory" }).tap();
  await screenChangeLanded(page);
  await expect(page.getByRole("button", { name: "Mobile Design Notes" })).toBeVisible();

  await observeTransitionShadow();
  await page.getByRole("button", { name: "Mobile Design Notes" }).tap();
  await screenChangeLanded(page);
  const memoryCapture = await readTransitionCapture();
  expect(memoryCapture).toMatchObject({ sawTransition: true, shadowOk: true });
  await expect(page.locator(".app-wood-sign-morph-shadow")).toHaveCount(0);
  await expect(topbar(page).locator(".app-mobile-back-sign")).toHaveCSS("clip-path", "none");
  expect(await topbar(page).locator(".app-mobile-back-sign").evaluate((el) => getComputedStyle(el).boxShadow)).toContain("12px 22px -12px");
});
