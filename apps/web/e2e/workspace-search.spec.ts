import { expect, test, type Page } from "./fixtures";
import { fixtureJson, fixtureRequests } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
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
  const open = () => page.getByRole("button", { name: "Search", exact: true }).filter({ visible: true }).click();
  await open();
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog.getByText(/previous-account-private-search/u)).toHaveCount(0);
  await page.keyboard.type("Pages");
  await dialog.getByRole("button", { name: "Pages Open", exact: true }).click();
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

test("⌘F inside a conversation scopes to it via below-input tabs, truncates long names, and lets keyboard or tab clicks switch scope without losing the query", async ({ page }) => {
  const longChannel = {
    ...E2E_CHANNEL,
    name: "SEO 体检后续：robots、/support 跳转、IndexNow 与长标题测试验证",
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [longChannel, RELEASE] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${encodeURIComponent(longChannel.name)}--${longChannel.id}`, { waitUntil: "domcontentloaded" });
  // The startup frame draws the rail before the shell that answers ⌘F; the open conversation's composer is the shell's.
  await expect(page.locator(".app-composer").first()).toBeVisible();

  await page.keyboard.press("Control+f");
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await expect(dialog).toBeVisible();
  const field = page.locator(".app-search-panel-field");
  const input = dialog.locator("[data-workspace-search-input]");
  const tabs = dialog.getByRole("radiogroup", { name: "Search scope" });
  const channelTab = tabs.getByRole("radio", { name: `#${longChannel.name}` });
  const allTab = tabs.getByRole("radio", { name: "All", exact: true });

  // No chips embedded inside the input row; scope lives on the tab row below it.
  await expect(field.locator(".app-search-chip")).toHaveCount(0);
  await expect(channelTab).toHaveAttribute("aria-checked", "true");
  await expect(allTab).toHaveAttribute("aria-checked", "false");
  const [panelBox, fieldBox, inputBox, tabBox] = await Promise.all([
    dialog.boundingBox(),
    field.boundingBox(),
    input.boundingBox(),
    channelTab.boundingBox(),
  ]);
  expect(inputBox!.width).toBeGreaterThanOrEqual(200);
  expect(tabBox!.y).toBeGreaterThanOrEqual(fieldBox!.y + fieldBox!.height - 1);
  expect(tabBox!.x + tabBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);

  // Type a query, verify scoped search, then move caret to start and press Backspace: switches to All while keeping query.
  await page.keyboard.type("deploy");
  await expect(dialog.getByText("deploy the hub (1)")).toBeVisible();
  await expect.poll(async () => (await fixtureRequests(page, "message-search"))
    .some((url) => searchParams(url).get("channelId") === longChannel.id)).toBe(true);

  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(0, 0));
  await page.keyboard.press("Backspace");
  await expect(allTab).toHaveAttribute("aria-checked", "true");
  await expect(input).toHaveValue("deploy");
  await expect.poll(async () => (await fixtureRequests(page, "message-search"))
    .some((url) => searchParams(url).get("query") === "deploy" && !searchParams(url).has("channelId"))).toBe(true);

  // Typing `in:release` and picking a channel switches the scope tab without putting a chip in the input.
  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(node.value.length, node.value.length));
  await page.keyboard.type(" in:release");
  await dialog.getByRole("button", { name: /#release-train/u }).click();
  await expect(field.locator(".app-search-chip")).toHaveCount(0);
  await expect(tabs.getByRole("radio", { name: "#release-train" })).toHaveAttribute("aria-checked", "true");
  await expect(input).toHaveValue("deploy ");

  // Clicking All clears the channel scope and refocuses the input without losing the query.
  await allTab.click();
  await expect(allTab).toHaveAttribute("aria-checked", "true");
  await expect(input).toHaveValue("deploy ");
  await expect(input).toBeFocused();
});

test("search is the window's, not the rail's: the top bar opens it in every view", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await expect(page.locator(".app-rail")).toBeVisible();
  await expect(page.locator(".app-rail").getByRole("button", { name: /Search/u })).toHaveCount(0);
  for (const path of ["pages", "agents", "settings"]) {
    await page.goto(`/app/${E2E_SPACE.id}/${path}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".app-global-bar").getByRole("button", { name: "Search" })).toBeVisible();
  }
  // A bare magnifier like the conversation header's: no fill, border or shadow, even on hover.
  const icon = page.locator(".app-global-bar").getByRole("button", { name: "Search" });
  await icon.hover();
  expect(await icon.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.backgroundColor, style.borderWidth, style.boxShadow, node.getBoundingClientRect().width];
  })).toEqual(["rgba(0, 0, 0, 0)", "0px", "none", 32]);
  await page.getByRole("button", { name: "Search", exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog", { name: "Search workspace" })).toBeVisible();
});

test("every result lists in the panel, and Enter opens the one chosen", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Search", exact: true }).filter({ visible: true }).click();
  await page.keyboard.type("deploy");
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  // There is no search page: every result is a row of the panel.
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
  await expect(page).toHaveURL(new RegExp(`/channels/${RELEASE.name}--${RELEASE.id}#message:m-2$`, "u"));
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

  await page.getByRole("button", { name: "Search", exact: true }).filter({ visible: true }).click();
  await page.keyboard.type(target.name);
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await dialog.getByRole("button", { name: new RegExp(`#${target.name}`, "u") }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/channels/${target.name}--${target.id}$`, "u"));
  await expect(row).toHaveClass(/app-channel-row-active/u);
  await expect(row).toBeInViewport();
});

test("conversation actions sit beside its name and borderless search aligns right", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const header = page.locator(".app-main .app-panel-header").first();
  const name = header.getByText(E2E_CHANNEL.name, { exact: true });
  const actions = header.getByRole("button", { name: "Copy channel link" });
  const search = header.getByRole("button", { name: "Search", exact: true });
  await expect(search).toBeVisible();
  await expect(page.locator(".app-global-bar")).toHaveCount(0);
  const [nameBox, actionsBox, searchBox] = await Promise.all([name.boundingBox(), actions.boundingBox(), search.boundingBox()]);
  expect(actionsBox!.x - (nameBox!.x + nameBox!.width)).toBeLessThanOrEqual(16);
  expect(searchBox!.x - (actionsBox!.x + actionsBox!.width)).toBeGreaterThan(100);
  const headerBox = await header.boundingBox();
  const paddingRight = await header.evaluate((node) => parseFloat(getComputedStyle(node).paddingRight));
  expect(searchBox!.x + searchBox!.width).toBeCloseTo(headerBox!.x + headerBox!.width - paddingRight, 0);
  expect(searchBox!.y).toBeCloseTo(actionsBox!.y, 0);
  expect(await search.evaluate((node) => getComputedStyle(node).borderWidth)).toBe("0px");
  await search.hover();
  expect(await search.evaluate((node) => getComputedStyle(node).boxShadow)).toBe("none");
  await search.click();
  await expect(page.getByRole("dialog", { name: "Search workspace" })).toBeVisible();
  await expect(page.locator(".app-search-panel-field").getByText("in #general")).toHaveCount(0);
});

test("a page's controls end before the search icon", async ({ page }) => {
  await installPageTreeStubs(page, ["Home"]);
  await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/pages`, { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar").getByText("Home", { exact: true }).click();
  const controls = page.getByTestId("page-controls");
  await expect(controls.getByRole("button", { name: /Share/u })).toBeVisible();
  const icon = await page.locator(".app-global-bar").getByRole("button", { name: "Search" }).boundingBox();
  const share = await controls.getByRole("button", { name: /Share/u }).boundingBox();
  expect(share!.x + share!.width).toBeLessThanOrEqual(icon!.x);
});

test("nothing scrolls under the window's search: a page scrolls below its controls, a paper below the band", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 760 });
  await installPageTreeStubs(page, ["Home"]);
  await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/pages`, { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar").getByText("Home", { exact: true }).click();
  const icon = page.locator(".app-global-bar").getByRole("button", { name: "Search" });
  /** What scrolls in the window and reaches under its search icon. */
  const scrollingUnderIcon = () => icon.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return Array.from(document.querySelectorAll<HTMLElement>(".xmatrix-app *")).filter((element) => {
      if (!/auto|scroll/u.test(getComputedStyle(element).overflowY)) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.top < box.bottom && rect.bottom > box.top && rect.left < box.right && rect.right > box.left;
    }).map((element) => String(element.className).split(" ")[0]);
  });
  const controls = page.getByTestId("page-controls");
  await expect(controls.getByRole("button", { name: /Share/u })).toBeVisible();
  expect(await scrollingUnderIcon(), "pages").toEqual([]);
  // The page's controls hold the band; the page starts below them.
  const band = (await controls.boundingBox())!;
  const article = (await page.locator(".app-page-article").boundingBox())!;
  expect(article.y).toBeGreaterThanOrEqual(band.y + band.height);

  for (const path of ["status", "apps", "team", "settings", "profile"]) {
    await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/${path}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".app-tool-detail-scroll").first(), path).toBeVisible();
    await expect(icon).toBeVisible();
    expect(await scrollingUnderIcon(), path).toEqual([]);
  }
});

test("a long conversation name keeps its search and actions visible without a details column", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  const channel = { ...E2E_CHANNEL, name: "a-very-long-conversation-name-".repeat(3) + "end" };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  const header = page.locator(".app-main .app-panel-header").first();
  await expect(header).toBeVisible();
  const search = header.getByRole("button", { name: "Search", exact: true });
  await expect(search).toBeInViewport();
  await expect(header.getByRole("button", { name: "Copy channel link" })).toBeInViewport();
  await expect(header.getByRole("button", { name: "Channel details" })).toBeInViewport();
  await search.click();
  await expect(page.getByRole("dialog", { name: "Search workspace" })).toBeVisible();
});

/**
 * Opens search from the visible search control, types a query and waits for
 * the dedicated search space to settle; returns where the control was and the panel.
 */
async function openSearchFromControl(page: Page) {
  const anchor = page.locator("[data-search-anchor]").filter({ visible: true }).first();
  await expect.poll(() => anchor.boundingBox()).not.toBeNull();
  const control = (await anchor.boundingBox())!;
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

test("search opens an in-flow space matching the content background and pushes content down", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
  await stubMessageSearch(page);
  const centre = (b: { x: number; width: number }) => b.x + b.width / 2;

  for (const target of [
    { path: `channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, content: page.locator(".app-main .app-panel-header").first(), surface: page.locator(".app-message-surface").first() },
    { path: "pages", content: page.locator(".app-main h1").first(), surface: page.locator(".app-main").first() },
  ]) {
    await page.goto(`/app/${E2E_SPACE.id}/${target.path}`, { waitUntil: "domcontentloaded" });
    await expect(target.content).toBeVisible();
    const contentBefore = (await target.content.boundingBox())!;
    const reranks = (await fixtureRequests(page, "search-rerank")).length;
    const { control, panel } = await openSearchFromControl(page);
    // Closing after the delayed response must work too, rather than passing
    // only when the click beats the rerank request.
    await expect.poll(async () => (await fixtureRequests(page, "search-rerank")).length).toBeGreaterThan(reranks);
    const [panelBox, field, close, contentAfter, glyph, rowIcon, inputBox, rowText] = await Promise.all([
      panel.boundingBox(),
      page.locator(".app-search-panel-field").boundingBox(),
      panel.getByRole("button", { name: "Close search" }).boundingBox(),
      target.content.boundingBox(),
      page.locator(".app-search-panel-field > svg").boundingBox(),
      page.locator(".app-search-panel-row > svg").first().boundingBox(),
      page.locator("[data-workspace-search-input]").boundingBox(),
      page.locator(".app-search-panel-row > span").first().boundingBox(),
    ]);
    // Input stays in the top bar where the search button was.
    expect(field!.y + field!.height / 2).toBeCloseTo(control.y + control.height / 2, 0);
    expect(centre(close!)).toBeCloseTo(centre(control), 0);
    await expect(page.locator("[data-search-anchor]").filter({ visible: true })).toHaveCount(0);
    // Transparent in-flow surface matching the content background: zero glass, line, gradient, or shadow.
    await expectSeamlessSearchSurface(panel, page.locator(".app-search-panel-results"), target.surface);
    // Leading glyph and input text align with result icons and titles.
    expect(glyph!.x).toBeCloseTo(rowIcon!.x, 0);
    expect(inputBox!.x).toBeCloseTo(rowText!.x, 0);
    // Content below is pushed downward below the search space with whitespace separation.
    expect(contentAfter!.y).toBeGreaterThanOrEqual(panelBox!.y + panelBox!.height + 16);
    expect(contentAfter!.y).toBeGreaterThan(contentBefore.y + 80);

    await panel.getByRole("button", { name: "Close search" }).click();
    await expect(panel).toHaveCount(0);
    const contentRestored = (await target.content.boundingBox())!;
    expect(contentRestored.y).toBeCloseTo(contentBefore.y, 0);
  }
});

test("desktop search folds the whole drawer, field row included, so the conversation never jumps when it mounts or leaves", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  const header = page.locator(".app-main .app-panel-header").first();
  await expect(header).toBeVisible();
  const headerBefore = (await header.boundingBox())!;

  type Sample = { y: number; drawer: boolean };
  const sampleFramesAfterClick = (target: import("@playwright/test").Locator, durationMs: number) =>
    target.evaluate((button, ms) => new Promise<Sample[]>((resolve) => {
      button.addEventListener("click", () => {
        const samples: Sample[] = [];
        const start = performance.now();
        const tick = () => {
          const head = document.querySelector<HTMLElement>(".app-main .app-panel-header");
          if (head) samples.push({ y: head.getBoundingClientRect().top, drawer: Boolean(document.querySelector("[data-workspace-search-drawer]")) });
          if (performance.now() - start < ms) requestAnimationFrame(tick);
          else resolve(samples);
        };
        tick();
      }, { capture: true, once: true });
    }), durationMs);
  // The frame the drawer mounts or unmounts must not move the header by itself: every pixel of
  // travel belongs to the fold, never to a field row appearing or vanishing at once.
  const edgeStep = (samples: Sample[]) => {
    const edge = samples.findIndex((sample, index) => index > 0 && sample.drawer !== samples[index - 1].drawer);
    expect(edge).toBeGreaterThan(0);
    return Math.abs(samples[edge].y - samples[edge - 1].y);
  };

  const control = page.locator("[data-search-anchor]").filter({ visible: true }).first();
  const openSampler = sampleFramesAfterClick(control, 700);
  await control.click();
  const openSamples = await openSampler;
  const panel = page.getByRole("dialog", { name: "Search workspace" });
  await expect(panel).toBeVisible();
  const headerOpen = (await header.boundingBox())!;
  expect(headerOpen.y).toBeGreaterThan(headerBefore.y + 80);
  expect(edgeStep(openSamples)).toBeLessThan(2);
  expect(openSamples.some((sample) => sample.y > headerBefore.y + 4 && sample.y < headerOpen.y - 4)).toBe(true);

  const close = panel.getByRole("button", { name: "Close search" });
  const closeSampler = sampleFramesAfterClick(close, 700);
  await close.click();
  const closeSamples = await closeSampler;
  await expect(panel).toHaveCount(0);
  expect(edgeStep(closeSamples)).toBeLessThan(2);
  expect(closeSamples.some((sample) => sample.y > headerBefore.y + 4 && sample.y < headerOpen.y - 4)).toBe(true);
  expect((await header.boundingBox())!.y).toBeCloseTo(headerBefore.y, 0);
});

test("desktop search opens its space first and fades the options in after, then fades them out before folding away", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await stubMessageSearch(page);
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  const header = page.locator(".app-main .app-panel-header").first();
  await expect(header).toBeVisible();
  const headerBefore = (await header.boundingBox())!;

  type Sample = { y: number; options: number | null };
  const sampleFramesAfterClick = (target: import("@playwright/test").Locator, durationMs: number) =>
    target.evaluate((button, ms) => new Promise<Sample[]>((resolve) => {
      button.addEventListener("click", () => {
        const samples: Sample[] = [];
        const start = performance.now();
        const tick = () => {
          const head = document.querySelector<HTMLElement>(".app-main .app-panel-header");
          const options = document.querySelector<HTMLElement>("[data-workspace-search-drawer] .app-search-panel-results")?.parentElement;
          if (head) samples.push({ y: head.getBoundingClientRect().top, options: options ? Number(getComputedStyle(options).opacity) : null });
          if (performance.now() - start < ms) requestAnimationFrame(tick);
          else resolve(samples);
        };
        tick();
      }, { capture: true, once: true });
    }), durationMs);

  const control = page.locator("[data-search-anchor]").filter({ visible: true }).first();
  const openSampler = sampleFramesAfterClick(control, 900);
  await control.click();
  const openSamples = await openSampler;
  const panel = page.getByRole("dialog", { name: "Search workspace" });
  await expect(panel).toBeVisible();
  const headerOpen = (await header.boundingBox())!;
  const travel = headerOpen.y - headerBefore.y;
  expect(travel).toBeGreaterThan(80);
  // The space is mostly open while the options are still invisible…
  expect(openSamples.some((s) => s.y > headerBefore.y + travel * 0.6 && s.options !== null && s.options < 0.05)).toBe(true);
  // …and no option shows before the space has nearly finished opening.
  const firstVisible = openSamples.find((s) => (s.options ?? 0) > 0.05);
  expect(firstVisible).toBeDefined();
  expect(firstVisible!.y).toBeGreaterThan(headerBefore.y + travel * 0.85);
  await expect.poll(() => panel.locator(".app-search-panel-results").evaluate((el) => Number(getComputedStyle(el.parentElement!).opacity))).toBe(1);

  const close = panel.getByRole("button", { name: "Close search" });
  const closeSampler = sampleFramesAfterClick(close, 900);
  await close.click();
  const closeSamples = await closeSampler;
  await expect(panel).toHaveCount(0);
  // The options are gone while the space still stands open, then the empty space folds.
  expect(closeSamples.some((s) => s.y > headerOpen.y - 2 && s.options !== null && s.options < 0.05)).toBe(true);
  expect(closeSamples.some((s) => s.y > headerBefore.y + 4 && s.y < headerOpen.y - 4)).toBe(true);
  expect((await header.boundingBox())!.y).toBeCloseTo(headerBefore.y, 0);
});

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("search folds the wood sign into a compact square, matches list background, and pushes the list down", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await stubMessageSearch(page);
    await page.goto(`/app/${E2E_SPACE.id}/channels`, { waitUntil: "domcontentloaded" });
    const listPane = page.locator(".app-mobile-channel-list-pane");
    const firstRow = listPane.locator(".app-list-row").first();
    const woodSign = page.locator(".app-topbar :is(.app-mobile-space-trigger, .app-mobile-title)").first();
    await expect(firstRow).toBeVisible();
    await expect(woodSign).toBeVisible();
    const [rowBefore, signBefore] = await Promise.all([firstRow.boundingBox(), woodSign.boundingBox()]);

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
    const centreY = (b: { y: number; height: number }) => b.y + b.height / 2;
    // The wood sign folds into a 52x52 square keeping its left edge and cast shadow; field sits beside it.
    expect(signAfter!.x).toBeCloseTo(signBefore!.x, 0);
    expect(signAfter!.width).toBeCloseTo(signAfter!.height, 0);
    expect(signAfter!.width).toBeLessThan(signBefore!.width);
    expect(centreY(fieldBox!)).toBeCloseTo(centreY(signAfter!), 0);
    expect(inputBox!.x).toBeGreaterThanOrEqual(signAfter!.x + signAfter!.width);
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
    expect(rowAfter!.y).toBeGreaterThan(rowBefore!.y + 60);
    expect(rowAfter!.y + rowAfter!.height).toBeLessThan(viewport.height);

    await panel.getByRole("button", { name: "Close search" }).click();
    await expect(panel).toHaveCount(0);
    await expect.poll(async () => (await woodSign.boundingBox())!.width).toBeCloseTo(signBefore!.width, 0);
    const rowRestored = (await firstRow.boundingBox())!;
    expect(rowRestored.y).toBeCloseTo(rowBefore!.y, 0);
  });

  test("long conversation scope switches to the below-input tab bar cleanly on a phone", async ({ page }) => {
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
    const tabs = panel.getByRole("radiogroup", { name: "Search scope" });
    const channelTab = tabs.getByRole("radio", { name: `#${longChannel.name}` });
    const allTab = tabs.getByRole("radio", { name: "All", exact: true });
    await expect(field.locator(".app-search-chip")).toHaveCount(0);
    await expect(channelTab).toHaveAttribute("aria-checked", "true");
    const [panelBox, tabBox, inputBox] = await Promise.all([
      panel.boundingBox(),
      channelTab.boundingBox(),
      panel.locator("[data-workspace-search-input]").boundingBox(),
    ]);
    expect(inputBox!.width).toBeGreaterThanOrEqual(180);
    expect(tabBox!.x + tabBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);
    await allTab.click();
    await expect(allTab).toHaveAttribute("aria-checked", "true");
    await expect(panel.locator("[data-workspace-search-input]")).toHaveValue("deploy ");
  });

  test("in-channel search on a phone folds the back sign to a square, scopes to the channel, and matches message background", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
    await stubMessageSearch(page);
    await fixtureJson(page, "message-search-release", new RegExp(`/api/xmatrix/messages/search\\?.*channelId=${RELEASE.id}`, "u"), {
      execution: "proven",
      results: [hit(2, RELEASE.id)],
    });
    await page.goto(`/app/${E2E_SPACE.id}/channels/${RELEASE.name}--${RELEASE.id}`, { waitUntil: "domcontentloaded" });
    const backSign = page.locator(".app-topbar .app-mobile-back-sign");
    const messageSurface = page.locator(".app-message-surface");
    await expect(backSign).toBeVisible();
    await expect(page.locator(".app-composer").first()).toBeVisible();
    const signBefore = (await backSign.boundingBox())!;

    await page.keyboard.press("Control+f");
    const panel = page.getByRole("dialog", { name: "Search workspace" });
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await backSign.boundingBox())!.width).toBeCloseTo(52, 0);
    await page.keyboard.type("deploy");
    await expect(panel.getByText("deploy the hub (2)")).toBeVisible();
    // Scoped to release-train: messages from other channels are excluded.
    await expect(panel.getByText("deploy the hub (1)")).toHaveCount(0);

    const tabs = panel.getByRole("radiogroup", { name: "Search scope" });
    await expect(tabs.getByRole("radio", { name: "#release-train" })).toHaveAttribute("aria-checked", "true");
    await expect(page.locator(".app-search-panel-field .app-search-chip")).toHaveCount(0);

    const [signAfter, fieldBox, inputBox, panelBg, messageBg] = await Promise.all([
      backSign.boundingBox(),
      page.locator(".app-search-panel-field").boundingBox(),
      page.locator("[data-workspace-search-input]").boundingBox(),
      effectiveBackground(panel),
      effectiveBackground(messageSurface),
    ]);
    const centreY = (b: { y: number; height: number }) => b.y + b.height / 2;
    expect(signAfter!.x).toBeCloseTo(signBefore.x, 0);
    expect(signAfter!.width).toBeCloseTo(signAfter!.height, 0);
    expect(signAfter!.width).toBeLessThan(signBefore.width);
    expect(centreY(fieldBox!)).toBeCloseTo(centreY(signAfter!), 0);
    expect(inputBox!.x).toBeGreaterThanOrEqual(signAfter!.x + signAfter!.width);
    expect(panelBg).toBe(messageBg);
    // The square wood back sign paints above the search area.
    expect(await backSign.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return Boolean(top && node.contains(top));
    })).toBe(true);

    // Switching to All includes messages from other channels.
    await tabs.getByRole("radio", { name: "All", exact: true }).click();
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
    const signBefore = (await woodSign.boundingBox())!;
    const rowBefore = (await firstRow.boundingBox())!;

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
