import { expect, test, type Page } from "./fixtures";
import { fixtureJson, fixtureRequests } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  installPageTreeStubs,
  installWorkspaceStubs,
  openWorkspaceWithStubs,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const RELEASE = { ...E2E_CHANNEL, id: "channel-release", name: "release-train", updatedAt: "2026-06-30T00:00:00.000Z" };

test("recent searches ignore ownerless device history and keep the current reader's choices", async ({ page }) => {
  await page.addInitScript(({ spaceId }) => {
    localStorage.setItem(`xmatrix:recent-searches:${spaceId}`, JSON.stringify(["q=previous-account-private-search"]));
  }, { spaceId: E2E_SPACE.id });
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const open = () => page.locator(".app-sidebar [data-search-anchor]").filter({ visible: true }).first().click();
  await open();
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog.getByText(/previous-account-private-search/u)).toHaveCount(0);
  await expect(dialog.locator("[data-workspace-search-input]")).toBeFocused();
  await page.keyboard.type("Pages");
  await dialog.getByRole("button", { name: "Memory Open", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload({ waitUntil: "domcontentloaded" });
  await open();
  await expect(dialog.getByText("“Pages”", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/previous-account-private-search/u)).toHaveCount(0);
});

function hit(index: number, channelId: string) {
  return {
    kind: "message", entityId: `m-${index}`, entityVersion: 1, matchTier: "verified_substring", field: "body",
    fieldPriority: 0, searchRankSeq: `${100 - index}`, snippet: `deploy the hub (${index})`, channelId,
    messageId: `m-${index}`, timelineSequence: index, senderLabel: "Yiming Hu", sentAt: E2E_NOW,
  };
}

async function stubMessageSearch(page: Page) {
  await fixtureJson(page, "message-search", /\/api\/xmatrix\/messages\/search(?:\?.*)?$/u, {
    execution: "proven", results: [hit(1, E2E_CHANNEL.id), hit(2, RELEASE.id)],
  });
}

function searchParams(url: string) {
  return new URL(url, "http://localhost").searchParams;
}

test("desktop Ctrl+Shift+F opens centered warm-paper Spotlight with zero layout shift, inline chips, and scope filters", async ({ page }) => {
  const longChannel = {
    ...E2E_CHANNEL,
    name: "SEO 体检后续：robots、/support 跳转、IndexNow 与长标题测试验证",
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [longChannel, RELEASE] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${encodeURIComponent(longChannel.name)}--${longChannel.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator('[data-testid="document-tail-trigger"], [data-testid="document-tail-slot"]').first()).toBeVisible();

  await conversationOpened(page);
  const header = page.locator(".app-main .app-panel-header").first();
  const headerBefore = await initialBox(header);

  // Primary global search shortcut: Ctrl+Shift+F (aligned to editor conventions).
  await page.keyboard.press("Control+Shift+f");
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog).toBeVisible();

  // Spotlight sits centered, capped at 640px, uses warm paper without glass/border, and never moves the header.
  const [dialogBox, headerWhileOpen, style] = await Promise.all([
    dialog.boundingBox(),
    header.boundingBox(),
    dialog.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.backdropFilter, s.borderTopWidth, s.boxShadow, s.backgroundColor];
    }),
  ]);
  const viewport = page.viewportSize()!;
  expect(dialogBox!.width).toBeLessThanOrEqual(641);
  expect(dialogBox!.y).toBeGreaterThanOrEqual(64);
  expect(Math.abs((dialogBox!.x + dialogBox!.width / 2) - viewport.width / 2)).toBeLessThanOrEqual(4);
  expect(headerWhileOpen!.y).toBeCloseTo(headerBefore.y, 0);
  expect(style[0]).toBe("none");
  expect(style[1]).toBe("0px");
  expect(style[2]).toBe("none");
  expect(style[3]).not.toBe("rgba(0, 0, 0, 0)");

  const field = dialog.locator(".app-search-panel-field");
  const filterBar = dialog.locator("[data-search-filter-bar]");
  const input = dialog.locator("[data-workspace-search-input]");

  // Empty state shows recent Jump to + type scope pills + quick current-channel button + In/From.
  await expect(filterBar.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(filterBar.getByRole("button", { name: "Flow", exact: true })).toBeVisible();
  await expect(filterBar.getByRole("button", { name: "Memory", exact: true })).toBeVisible();
  await expect(filterBar.getByRole("button", { name: "Filter by channel" })).toBeVisible();
  await expect(filterBar.getByRole("button", { name: "Filter by sender" })).toBeVisible();

  // Click quick current-channel scope pill -> adds inline removable chip in the input row before caret.
  await filterBar.getByRole("button", { name: `Search in #${longChannel.name}` }).click();
  const channelChip = field.locator('.app-search-chip[data-search-filter-chip="in"]');
  await expect(channelChip).toBeVisible();
  await expect(channelChip.getByText(longChannel.name)).toBeVisible();

  const [panelBox, fieldBox, inputBox, chipBox] = await Promise.all([
    dialog.boundingBox(),
    field.boundingBox(),
    input.boundingBox(),
    channelChip.boundingBox(),
  ]);
  expect(inputBox!.width).toBeGreaterThanOrEqual(120);
  expect(chipBox!.y).toBeGreaterThanOrEqual(fieldBox!.y - 1);
  expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(fieldBox!.y + fieldBox!.height + 1);
  expect(chipBox!.x + chipBox!.width).toBeLessThanOrEqual(inputBox!.x + 1);
  expect(chipBox!.x + chipBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);

  await expect(input).toBeFocused();
  await page.keyboard.type("deploy");
  await expect(dialog.getByText("deploy the hub (1)")).toBeVisible();
  await expect.poll(async () => (await fixtureRequests(page, "message-search"))
    .some((url) => searchParams(url).get("channelId") === longChannel.id)).toBe(true);

  // Backspace at caret start removes active chip while preserving query.
  await page.keyboard.press("Home");
  await expect.poll(() => input.evaluate((node: HTMLInputElement) => [node.selectionStart, node.selectionEnd])).toEqual([0, 0]);
  await page.keyboard.press("Backspace");
  await expect(channelChip).toHaveCount(0);
  await expect(input).toHaveValue("deploy");
  await expect.poll(async () => (await fixtureRequests(page, "message-search"))
    .some((url) => searchParams(url).get("query") === "deploy" && !searchParams(url).has("channelId"))).toBe(true);

  // Clicking In opens inline channel picker; Escape closes only the picker.
  await filterBar.getByRole("button", { name: "Filter by channel" }).click();
  await expect(dialog.getByRole("button", { name: /#release-train/u })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(input).toHaveValue("deploy");

  // Re-open In picker, choose release-train, then test ArrowLeft + Delete removal.
  await filterBar.getByRole("button", { name: "Filter by channel" }).click();
  await dialog.getByRole("button", { name: /#release-train/u }).click();
  await expect(channelChip.getByText("release-train")).toBeVisible();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowLeft");
  await expect(field.locator('.app-search-chip[data-search-filter-chip="in"][data-selected="true"]')).toHaveCount(1);
  await page.keyboard.press("Delete");
  await expect(channelChip).toHaveCount(0);

  // Add both channel and sender chips and remove them with ×.
  const resultsList = dialog.locator(".app-search-panel-results");
  await filterBar.getByRole("button", { name: "Filter by channel" }).click();
  await resultsList.getByRole("button", { name: new RegExp(`#${longChannel.name}`, "u") }).click();
  await filterBar.getByRole("button", { name: "Filter by sender" }).click();
  await resultsList.getByRole("button", { name: /E2E Tester/u }).click();
  const fromChip = field.locator('.app-search-chip[data-search-filter-chip="from"]');
  await expect(fromChip.getByText("E2E Tester")).toBeVisible();
  await field.getByRole("button", { name: "Remove from E2E Tester" }).click();
  await expect(fromChip).toHaveCount(0);
  await field.getByRole("button", { name: `Remove in #${longChannel.name}` }).click();
  await expect(channelChip).toHaveCount(0);

  // Close Spotlight: header still untouched.
  await dialog.getByRole("button", { name: "Close search" }).click();
  await expect(dialog).toHaveCount(0);
  expect((await header.boundingBox())!.y).toBeCloseTo(headerBefore.y, 0);
});

test("desktop Ctrl+F inside a Flow opens in-document FlowFind and bridges to sidebar deep search", async ({ page }) => {
  const channelWithMessages = {
    ...E2E_CHANNEL,
    messageCount: 2,
    lastMessageSequence: 2,
    historyHeadSequence: 2,
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channelWithMessages, RELEASE],
  });
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: "m-local-1",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "First deploy check on alpha",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-local-2",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: "Second deploy check on beta",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("First deploy check on alpha")).toBeVisible();

  const header = page.locator(".app-main .app-panel-header").first();
  const headerBefore = await initialBox(header);

  // Ctrl+F inside a desktop Flow opens FlowFind (not the global Spotlight modal).
  await page.keyboard.press("Control+f");
  const findInput = page.getByTestId("flow-find-input");
  await expect(findInput).toBeVisible();
  await expect(findInput).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Search workspace" })).toHaveCount(0);
  expect((await header.boundingBox())!.y).toBeCloseTo(headerBefore.y, 0);

  await findInput.fill("deploy");
  const count = page.getByTestId("flow-find-count");
  await expect(count).toHaveText("1 of 2");
  const marked = () => page.evaluate(() => [
    CSS.highlights.get("page-find")?.size ?? 0,
    CSS.highlights.get("page-find-current")?.size ?? 0,
  ]);
  expect(await marked()).toEqual([1, 1]);
  await findInput.press("Enter");
  await expect(count).toHaveText("2 of 2");

  // Bridge to full channel history in left-sidebar deep search without losing the typed query.
  await page.getByTestId("flow-find-search-older").click();
  await expect(findInput).toHaveCount(0);
  const sidebarSearch = page.getByTestId("desktop-search-sidebar");
  await expect(sidebarSearch).toBeVisible();
  await expect(sidebarSearch.locator('.app-search-chip[data-search-filter-chip="in"]').getByText(E2E_CHANNEL.name)).toBeVisible();
  await expect(sidebarSearch.locator("[data-desktop-sidebar-search-input]")).toHaveValue("deploy");
  await expect(sidebarSearch.getByText("deploy the hub (1)")).toBeVisible();
});

test("desktop Stage 2 deep search keeps sidebar results open while inspecting hits side-by-side", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-sidebar [data-search-anchor]")).toBeVisible();

  // Open Spotlight, type query, then expand into left sidebar via button / Ctrl+Enter.
  await page.keyboard.press("Control+Shift+f");
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog).toBeVisible();
  await page.keyboard.type("deploy");
  await expect(dialog.getByText("deploy the hub (1)")).toBeVisible();
  await expect(dialog.getByText("deploy the hub (2)")).toBeVisible();
  await dialog.getByTestId("search-open-sidebar").click();

  await expect(dialog).toHaveCount(0);
  const sidebarSearch = page.getByTestId("desktop-search-sidebar");
  await expect(sidebarSearch).toBeVisible();
  await expect(sidebarSearch.getByText("deploy the hub (1)")).toBeVisible();
  await expect(sidebarSearch.getByText("deploy the hub (2)")).toBeVisible();

  // Click hit #2 -> right main column opens release-train while sidebar search stays open!
  await sidebarSearch.getByText("deploy the hub (2)").click();
  await expect(page).toHaveURL(new RegExp(`/channels/${RELEASE.name}--${RELEASE.id}#doc:m-2$`, "u"));
  await expect(sidebarSearch).toBeVisible();

  // Click hit #1 -> switches right column back to general while sidebar search still stays open!
  await sidebarSearch.getByText("deploy the hub (1)").click();
  await expect(page).toHaveURL(new RegExp(`/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}#doc:m-1$`, "u"));
  await expect(sidebarSearch).toBeVisible();

  // Exit deep search restores the normal unified sidebar.
  await sidebarSearch.getByTestId("desktop-search-sidebar-close").click();
  await expect(sidebarSearch).toHaveCount(0);
  await expect(page.locator(".app-sidebar [data-search-anchor]")).toBeVisible();
});

test("desktop search entry consolidates to the unified sidebar on document views and global top bar on tool views", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await expect(page.locator(".app-rail")).toBeVisible();
  await expect(page.locator(".app-rail").getByRole("button", { name: /Search/u })).toHaveCount(0);

  // Flow view: exactly one global search icon, inside the unified left sidebar header (none in ChannelHeader).
  const sidebarSearchButton = page.locator(".app-sidebar").getByRole("button", { name: "Search", exact: true });
  await expect(sidebarSearchButton).toBeVisible();
  await expect(page.locator(".app-main .app-panel-header").getByRole("button", { name: "Search", exact: true })).toHaveCount(0);
  await expect(page.locator(".app-global-bar").getByRole("button", { name: "Search", exact: true })).toHaveCount(0);

  // Memory view (with unified sidebar): single global search icon stays in the left sidebar.
  await page.goto(`/app/${E2E_SPACE.id}/pages`, { waitUntil: "domcontentloaded" });
  await expect(sidebarSearchButton).toBeVisible();
  await expect(page.locator(".app-global-bar").getByRole("button", { name: "Search", exact: true })).toHaveCount(0);

  // Split tool views without unified sidebar: bare top-right search icon remains in .app-global-bar.
  for (const path of ["agents", "settings"]) {
    await page.goto(`/app/${E2E_SPACE.id}/${path}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".app-global-bar").getByRole("button", { name: "Search" })).toBeVisible();
  }
  const icon = page.locator(".app-global-bar").getByRole("button", { name: "Search" });
  await icon.hover();
  expect(await icon.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.backgroundColor, style.borderWidth, style.boxShadow, node.getBoundingClientRect().width];
  })).toEqual(["rgba(0, 0, 0, 0)", "0px", "none", 32]);
  await icon.click();
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog).toBeVisible();
  const filterBar = dialog.locator("[data-search-filter-bar]");
  await expect(filterBar.getByRole("button", { name: "Filter by channel" })).toBeVisible();
  await expect(filterBar.getByRole("button", { name: "Filter by sender" })).toBeVisible();
});

test("every result lists in the Spotlight sheet, IME Enter is ignored, and Enter opens the one chosen", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar [data-search-anchor]").filter({ visible: true }).first().click();
  await expect(page.locator("[data-workspace-search-input]")).toBeFocused();
  await page.keyboard.type("deploy");
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog.getByText("deploy the hub (1)")).toBeVisible();
  await expect(dialog.getByText("deploy the hub (2)")).toBeVisible();
  // The Enter that commits an input method's candidate is not the field's.
  const address = page.url();
  for (const ime of [{ isComposing: true, keyCode: 229 }, { isComposing: false, keyCode: 229 }]) {
    const claimed = await dialog.getByRole("textbox").evaluate((node, init) => !node.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter", ...init })), ime);
    expect(claimed).toBe(false);
  }
  await expect(dialog).toBeVisible();
  expect(page.url()).toBe(address);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/channels/${RELEASE.name}--${RELEASE.id}#doc:m-2$`, "u"));
});

test("a conversation found by name opens and is revealed in the list", async ({ page }) => {
  const channels = Array.from({ length: 18 }, (_, index) => ({
    ...E2E_CHANNEL,
    id: `channel-${index.toString().padStart(2, "0")}`,
    name: `project-${index.toString().padStart(2, "0")}`,
    updatedAt: `2026-07-01T00:${(59 - index).toString().padStart(2, "0")}:00.000Z`,
  }));
  const target = channels[17];
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels });
  await stubMessageSearch(page);
  const row = page.locator(".app-sidebar-pane-body").locator(`[data-channel-row-id="${target.id}"]`);
  await expect(row).toBeAttached();
  await expect(row).not.toBeInViewport();

  await page.locator(".app-sidebar [data-search-anchor]").filter({ visible: true }).first().click();
  await expect(page.locator("[data-workspace-search-input]")).toBeFocused();
  await page.keyboard.type(target.name);
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await dialog.getByRole("button", { name: new RegExp(`#${target.name}`, "u") }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/channels/${target.name}--${target.id}$`, "u"));
  await expect(row).toHaveClass(/app-channel-row-active/u);
  await expect(row).toBeInViewport();
});

test("nothing scrolls under the window's top-right search on tool views", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 760 });
  await installPageTreeStubs(page, ["Home"]);
  const icon = page.locator(".app-global-bar").getByRole("button", { name: "Search" });
  const scrollingUnderIcon = () => icon.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return Array.from(document.querySelectorAll<HTMLElement>(".xmatrix-app *")).filter((element) => {
      if (!/auto|scroll/u.test(getComputedStyle(element).overflowY)) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.top < box.bottom && rect.bottom > box.top && rect.left < box.right && rect.right > box.left;
    }).map((element) => String(element.className).split(" ")[0]);
  });

  for (const path of ["status", "apps", "team", "settings"]) {
    await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/${path}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".app-tool-detail-scroll").first(), path).toBeVisible();
    await expect(icon).toBeVisible();
    expect(await scrollingUnderIcon(), path).toEqual([]);
  }
});

// Hydration can replace a visible startup element between a visibility check
// and a separate layout read. Keep the actual measurement that succeeded.
async function initialBox(locator: import("@playwright/test").Locator) {
  let box: Awaited<ReturnType<typeof locator.boundingBox>>;
  await expect.poll(async () => {
    box = await locator.boundingBox();
    return box;
  }).not.toBeNull();
  return box!;
}

/**
 * Opens search from the visible search control, types a query and waits for
 * the mobile search drawer to settle; returns where the control was and the panel.
 */
async function openSearchFromControl(page: Page) {
  const anchor = page.locator("[data-search-anchor]").filter({ visible: true }).first();
  const control = await initialBox(anchor);
  await anchor.click();
  const panel = page.getByRole("dialog", { name: "Search workspace" });
  await expect(page.locator("[data-workspace-search-input]")).toBeFocused();
  await page.keyboard.type("deploy");
  await expect(panel.getByText("deploy the hub (1)")).toBeVisible();
  // Wait for the grid-template-rows expand transition to settle.
  await expect.poll(async () => {
    const first = (await panel.boundingBox())?.height ?? 0;
    await page.waitForTimeout(60);
    const second = (await panel.boundingBox())?.height ?? 0;
    return first > 80 && Math.abs(first - second) < 0.5;
  }).toBe(true);
  return { control, panel };
}

async function effectiveBackground(locator: import("@playwright/test").Locator) {
  return locator.evaluate((node) => {
    let el: HTMLElement | null = node as HTMLElement;
    while (el) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
      el = el.parentElement;
    }
    return "rgba(0, 0, 0, 0)";
  });
}

async function expectSeamlessSearchSurface(
  panel: import("@playwright/test").Locator,
  results: import("@playwright/test").Locator,
  surface: import("@playwright/test").Locator,
) {
  const [panelStyle, resultsStyle, panelBg, surfaceBg] = await Promise.all([
    panel.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.position, s.backdropFilter, s.backgroundColor, s.backgroundImage, s.borderBottomWidth, s.boxShadow];
    }),
    results.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.borderTopWidth, s.borderBottomWidth, s.boxShadow];
    }),
    effectiveBackground(panel),
    effectiveBackground(surface),
  ]);
  expect(panelStyle).toEqual(["static", "none", "rgba(0, 0, 0, 0)", "none", "0px", "none"]);
  expect(panelBg).toBe(surfaceBg);
  expect(resultsStyle).toEqual(["0px", "0px", "none"]);
}

type Box = Awaited<ReturnType<typeof initialBox>>;

function expectFoldedSign(before: Box, after: Box, field: Box, input: Box) {
  const centreY = (box: Box) => box.y + box.height / 2;
  expect(after.x).toBeCloseTo(before.x, 0);
  expect(after.width).toBeCloseTo(after.height, 0);
  expect(after.width).toBeLessThan(before.width);
  expect(centreY(field)).toBeCloseTo(centreY(after), 0);
  expect(input.x).toBeGreaterThanOrEqual(after.x + after.width);
}

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("search folds the wood sign into a compact square, matches list background, and pushes the list down", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await stubMessageSearch(page);
    await page.goto(`/app/${E2E_SPACE.id}/channels`, { waitUntil: "domcontentloaded" });
    const listPane = page.getByTestId("mobile-flow-list");
    const firstRow = listPane.locator(".app-list-row").first();
    const woodSign = page.locator(".app-topbar :is(.app-mobile-space-trigger, .app-mobile-title)").first();
    await expect(firstRow).toBeVisible();
    await expect(woodSign).toBeVisible();
    const [rowBefore, signBefore] = await Promise.all([initialBox(firstRow), initialBox(woodSign)]);

    const { control, panel } = await openSearchFromControl(page);
    const input = page.locator("[data-workspace-search-input]");
    const field = page.locator(".app-search-panel-field");
    const results = page.locator(".app-search-panel-results");
    // Wait for the 200ms wood-sign collapse transition to settle.
    await expect.poll(async () => (await woodSign.boundingBox())!.width).toBeCloseTo(52, 0);
    const [box, fieldBox, close, inputBox, signAfter, rowAfter] = await Promise.all([
      panel.boundingBox(),
      field.boundingBox(),
      panel.getByRole("button", { name: "Close search" }).boundingBox(),
      input.boundingBox(),
      woodSign.boundingBox(),
      firstRow.boundingBox(),
    ]);
    const viewport = page.viewportSize()!;
    const centreX = (b: { x: number; width: number }) => b.x + b.width / 2;
    // The wood sign folds into a 52x52 square keeping its left edge and cast shadow; field sits beside it.
    expectFoldedSign(signBefore, signAfter!, fieldBox!, inputBox!);
    expect(inputBox!.width).toBeGreaterThanOrEqual(180);
    // Transparent surface inheriting the list's exact background, zero lines or shadows.
    expect(box!.x).toBeCloseTo(0, 0);
    expect(box!.width).toBeCloseTo(viewport.width, 0);
    await expectSeamlessSearchSurface(panel, results, listPane);
    // The close button lands where the top bar's search button was.
    expect(centreX(close!)).toBeCloseTo(centreX(control), 0);
    expect(await input.evaluate((node) => getComputedStyle(node).fontSize)).toBe("16px");
    // The channel list is pushed down below the search space and stays visible underneath.
    expect(rowAfter!.y).toBeGreaterThanOrEqual(box!.y + box!.height + 16);
    expect(rowAfter!.y).toBeGreaterThan(rowBefore.y + 60);
    expect(rowAfter!.y + rowAfter!.height).toBeLessThan(viewport.height);

    await panel.getByRole("button", { name: "Close search" }).click();
    await expect(panel).toHaveCount(0);
    await expect.poll(async () => (await woodSign.boundingBox())!.width).toBeCloseTo(signBefore.width, 0);
    const rowRestored = (await firstRow.boundingBox())!;
    expect(rowRestored.y).toBeCloseTo(rowBefore.y, 0);
  });

  test("long conversation scope truncates cleanly as an inline chip on a phone", async ({ page }) => {
    const longChannel = {
      ...E2E_CHANNEL,
      name: "SEO 体检后续：robots、/support 跳转、IndexNow 与长标题测试验证",
    };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [longChannel, RELEASE] });
    await stubMessageSearch(page);
    await page.goto(`/app/${E2E_SPACE.id}/channels`, { waitUntil: "domcontentloaded" });
    const { panel } = await openSearchFromControl(page);
    await page.keyboard.type(" in:SEO");
    await panel.getByRole("button", { name: new RegExp(`#${longChannel.name}`, "u") }).click();
    const field = page.locator(".app-search-panel-field");
    const channelChip = field.locator('.app-search-chip[data-search-filter-chip="in"]');
    await expect(channelChip.getByText(longChannel.name)).toBeVisible();
    const [panelBox, fieldBox, chipBox, inputBox] = await Promise.all([
      panel.boundingBox(),
      field.boundingBox(),
      channelChip.boundingBox(),
      panel.locator("[data-workspace-search-input]").boundingBox(),
    ]);
    expect(inputBox!.width).toBeGreaterThanOrEqual(70);
    expect(chipBox!.y).toBeGreaterThanOrEqual(fieldBox!.y - 1);
    expect(chipBox!.x + chipBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);
    await field.getByRole("button", { name: `Remove in #${longChannel.name}` }).click();
    await expect(channelChip).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Filter by channel" })).toBeVisible();
    await expect(panel.locator("[data-workspace-search-input]")).toHaveValue("deploy ");
  });

  test("in-channel search on a phone folds the back sign to a square, scopes to the channel, and matches message background", async ({ page }) => {
    const longRelease = { ...RELEASE, name: "SEO 体检后续：robots、/support 跳转、IndexNow 与长标题测试验证" };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, longRelease] });
    await stubMessageSearch(page);
    await fixtureJson(page, "message-search-release", new RegExp(`/api/xmatrix/messages/search\\?.*channelId=${longRelease.id}`, "u"), {
      execution: "proven",
      results: [hit(2, longRelease.id)],
    });
    await page.goto(`/app/${E2E_SPACE.id}/channels/${encodeURIComponent(longRelease.name)}--${longRelease.id}`, { waitUntil: "domcontentloaded" });
    const backSign = page.locator(".app-topbar .app-mobile-back-sign");
    const messageSurface = page.locator(".app-message-surface");
    await expect(backSign).toBeVisible();
    await expect(page.locator('[data-testid="document-tail-trigger"], [data-testid="document-tail-slot"]').first()).toBeVisible();
    const signBefore = await initialBox(backSign);

    await page.keyboard.press("Control+f");
    const panel = page.getByRole("dialog", { name: "Search workspace" });
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await backSign.boundingBox())!.width).toBeCloseTo(52, 0);
    await page.keyboard.type("deploy");
    await expect(panel.getByText("deploy the hub (2)")).toBeVisible();
    // Scoped to release-train: messages from other channels are excluded.
    await expect(panel.getByText("deploy the hub (1)")).toHaveCount(0);

    const field = page.locator(".app-search-panel-field");
    await expect(field.locator('.app-search-chip[data-search-filter-chip="in"]').getByText(longRelease.name)).toBeVisible();

    const [signAfter, fieldBox, inputBox, panelBg, messageBg] = await Promise.all([
      backSign.boundingBox(),
      page.locator(".app-search-panel-field").boundingBox(),
      page.locator("[data-workspace-search-input]").boundingBox(),
      effectiveBackground(panel),
      effectiveBackground(messageSurface),
    ]);
    expectFoldedSign(signBefore, signAfter!, fieldBox!, inputBox!);
    expect(panelBg).toBe(messageBg);
    // The square wood back sign paints above the search area.
    expect(await backSign.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return Boolean(top && node.contains(top));
    })).toBe(true);

    // Removing the inline channel chip must not be intercepted by hidden mobile topbar buttons.
    await field.getByRole("button", { name: `Remove in #${longRelease.name}` }).click();
    await expect(panel.getByText("deploy the hub (1)")).toBeVisible();
    await expect(panel.getByText("deploy the hub (2)")).toBeVisible();
  });

  test("phone search animates smoothly on open and close, handles rapid toggles, and respects reduced motion", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await stubMessageSearch(page);
    await page.goto(`/app/${E2E_SPACE.id}/channels`, { waitUntil: "domcontentloaded" });
    const woodSign = page.locator(".app-topbar :is(.app-mobile-space-trigger, .app-mobile-title)").first();
    const firstRow = page.locator(".app-mobile-channel-list-pane .app-list-row").first();
    await expect(firstRow).toBeVisible();
    await expect(woodSign).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".xmatrix-app-shell[aria-busy=true]")).toHaveCount(0);
    const signBefore = await initialBox(woodSign);
    const rowBefore = await initialBox(firstRow);

    const sampleFramesAfterClick = (target: import("@playwright/test").Locator, durationMs: number) =>
      target.evaluate((button, ms) => new Promise<Array<{ w: number; y: number }>>((resolve) => {
        button.addEventListener("click", () => {
          const sign = document.querySelector<HTMLElement>(".app-topbar :is(.app-mobile-space-trigger, .app-mobile-title)");
          const row = document.querySelector<HTMLElement>(".app-mobile-channel-list-pane .app-list-row");
          const samples: Array<{ w: number; y: number }> = [];
          const start = performance.now();
          const tick = () => {
            if (sign && row) samples.push({ w: sign.getBoundingClientRect().width, y: row.getBoundingClientRect().top });
            if (performance.now() - start < ms) requestAnimationFrame(tick);
            else resolve(samples);
          };
          requestAnimationFrame(tick);
        }, { capture: true, once: true });
      }), durationMs);

    // Open: sample frames across the 360ms glide and verify intermediate widths and positions (no 0ms snap).
    const searchButton = page.locator("[data-search-anchor]").filter({ visible: true }).first();
    const openSampler = sampleFramesAfterClick(searchButton, 600);
    await searchButton.click();
    const openSamples = await openSampler;
    const panel = page.getByRole("dialog", { name: "Search workspace" });
    await expect(panel).toBeVisible();
    const signOpen = (await woodSign.boundingBox())!;
    const rowOpen = (await firstRow.boundingBox())!;
    expect(signOpen.width).toBeCloseTo(52, 0);
    expect(rowOpen.y).toBeGreaterThan(rowBefore.y + 40);
    expect(openSamples.some((s) => s.w > 54 && s.w < signBefore.width - 2)).toBe(true);
    expect(openSamples.some((s) => s.y > rowBefore.y + 2 && s.y < rowOpen.y - 2)).toBe(true);

    // Close: sample frames across the 320ms return glide and verify smooth un-push + wood unfold.
    const closeButton = panel.getByRole("button", { name: "Close search" });
    const closeSampler = sampleFramesAfterClick(closeButton, 600);
    await closeButton.click();
    const closeSamples = await closeSampler;
    await expect(panel).toHaveCount(0);
    const signRestored = (await woodSign.boundingBox())!;
    const rowRestored = (await firstRow.boundingBox())!;
    expect(signRestored.width).toBeCloseTo(signBefore.width, 0);
    expect(rowRestored.y).toBeCloseTo(rowBefore.y, 0);
    expect(closeSamples.some((s) => s.w > 54 && s.w < signBefore.width - 2)).toBe(true);
    expect(closeSamples.some((s) => s.y > rowBefore.y + 2 && s.y < rowOpen.y - 2)).toBe(true);

    // Rapid open -> close -> open mid-transition never locks up and lands cleanly open.
    await page.locator("[data-search-anchor]").filter({ visible: true }).first().click();
    await page.waitForTimeout(90);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(90);
    await page.keyboard.press("Control+f");
    await expect(panel).toBeVisible();
    await expect(page.locator("[data-workspace-search-input]")).toBeFocused();
    await expect.poll(async () => (await woodSign.boundingBox())!.width).toBeCloseTo(52, 0);
    await panel.getByRole("button", { name: "Close search" }).click();
    await expect(panel).toHaveCount(0);

    // prefers-reduced-motion: reduce opens and closes immediately with zero transition.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("[data-search-anchor]").filter({ visible: true }).first().click();
    await expect(panel).toBeVisible();
    expect((await woodSign.boundingBox())!.width).toBeCloseTo(52, 0);
    await panel.getByRole("button", { name: "Close search" }).click();
    await expect(panel).toHaveCount(0);
    expect((await woodSign.boundingBox())!.width).toBeCloseTo(signBefore.width, 0);
  });
});
