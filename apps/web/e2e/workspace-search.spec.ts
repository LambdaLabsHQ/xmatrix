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

test("⌘F inside a conversation scopes to it, truncates long chips cleanly, and lets keyboard or click delete filters without losing the query", async ({ page }) => {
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
  const chip = field.locator(".app-search-chip").first();
  const removeChannel = field.getByRole("button", { name: `Remove in #${longChannel.name}` });

  // Original single-row inline chip layout, bounded so the input and close button stay usable.
  await expect(chip).toBeVisible();
  const [panelBox, inputBox, chipBox, removeBox] = await Promise.all([
    dialog.boundingBox(),
    input.boundingBox(),
    chip.boundingBox(),
    removeChannel.boundingBox(),
  ]);
  expect(inputBox!.width).toBeGreaterThanOrEqual(75);
  expect(chipBox!.x + chipBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);
  expect(removeBox!.x + removeBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);

  // Type a query, verify scoped search, then move caret to start and press Backspace: removes chip while keeping query.
  await page.keyboard.type("deploy");
  await expect(dialog.getByText("deploy the hub (1)")).toBeVisible();
  await expect.poll(async () => (await fixtureRequests(page, "message-search"))
    .some((url) => searchParams(url).get("channelId") === longChannel.id)).toBe(true);

  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(0, 0));
  await page.keyboard.press("Backspace");
  await expect(field.locator(".app-search-chip")).toHaveCount(0);
  await expect(input).toHaveValue("deploy");
  await expect.poll(async () => (await fixtureRequests(page, "message-search"))
    .some((url) => searchParams(url).get("query") === "deploy" && !searchParams(url).has("channelId"))).toBe(true);

  // Add an in: filter via typing, select the chip with ArrowLeft at start of input, and delete it with Delete.
  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(node.value.length, node.value.length));
  await page.keyboard.type(" in:release");
  await dialog.getByRole("button", { name: /#release-train/u }).click();
  await expect(field.getByText("in #release-train")).toBeVisible();
  await expect(input).toHaveValue("deploy ");

  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(0, 0));
  await page.keyboard.press("ArrowLeft");
  await expect(field.locator('.app-search-chip[data-selected="true"]')).toHaveCount(1);
  await page.keyboard.press("Delete");
  await expect(field.getByText("in #release-train")).toHaveCount(0);
  await expect(input).toHaveValue("deploy ");

  // Clicking × on a chip also removes it and refocuses the input without losing the query.
  await input.evaluate((node: HTMLInputElement) => node.setSelectionRange(node.value.length, node.value.length));
  await page.keyboard.type("in:release");
  await dialog.getByRole("button", { name: /#release-train/u }).click();
  await field.getByRole("button", { name: "Remove in #release-train" }).click();
  await expect(field.getByText("in #release-train")).toHaveCount(0);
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

test("search opens an in-flow space at the top and pushes the content below it down", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
  await stubMessageSearch(page);
  const centre = (b: { x: number; width: number }) => b.x + b.width / 2;

  for (const target of [
    { path: `channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, content: page.locator(".app-main .app-panel-header").first() },
    { path: "pages", content: page.locator(".app-main h1").first() },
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
    // In-flow pure-white space: no floating fixed overlay, glass, divider line, or shadow.
    const results = page.locator(".app-search-panel-results");
    expect(await panel.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.position, s.backdropFilter, s.backgroundColor, s.borderBottomWidth, s.boxShadow];
    })).toEqual(["static", "none", "rgb(255, 255, 255)", "0px", "none"]);
    expect(await results.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.borderTopWidth, s.borderBottomWidth, s.boxShadow];
    })).toEqual(["0px", "0px", "none"]);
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

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("search opens inline to the right of the wood sign on pure white and pushes the list down", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await stubMessageSearch(page);
    await page.goto(`/app/${E2E_SPACE.id}/channels`, { waitUntil: "domcontentloaded" });
    const firstRow = page.locator(".app-mobile-channel-list-pane .app-list-row").first();
    const woodSign = page.locator(".app-topbar :is(.app-mobile-space-trigger, .app-mobile-title)").first();
    await expect(firstRow).toBeVisible();
    await expect(woodSign).toBeVisible();
    const [rowBefore, signBefore] = await Promise.all([firstRow.boundingBox(), woodSign.boundingBox()]);

    const { control, panel } = await openSearchFromControl(page);
    const input = page.locator("[data-workspace-search-input]");
    const field = page.locator(".app-search-panel-field");
    const results = page.locator(".app-search-panel-results");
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
    // The wood sign stays untouched in place; the field sits on the same row to its right.
    expect(signAfter!.x).toBeCloseTo(signBefore!.x, 0);
    expect(signAfter!.y).toBeCloseTo(signBefore!.y, 0);
    expect(signAfter!.width).toBeCloseTo(signBefore!.width, 0);
    expect(signAfter!.height).toBeCloseTo(signBefore!.height, 0);
    expect(centreY(fieldBox!)).toBeCloseTo(centreY(signAfter!), 0);
    expect(inputBox!.x).toBeGreaterThanOrEqual(signAfter!.x + signAfter!.width);
    // Pure white continuous surface with zero divider lines or shadows.
    expect(box!.x).toBeCloseTo(0, 0);
    expect(box!.width).toBeCloseTo(viewport.width, 0);
    expect(await panel.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.position, s.backdropFilter, s.backgroundColor, s.borderBottomWidth, s.boxShadow];
    })).toEqual(["static", "none", "rgb(255, 255, 255)", "0px", "none"]);
    expect(await results.evaluate((node) => {
      const s = getComputedStyle(node);
      return [s.borderTopWidth, s.borderBottomWidth, s.boxShadow];
    })).toEqual(["0px", "0px", "none"]);
    // The close button lands where the top bar's search button was.
    expect(centreX(close!)).toBeCloseTo(centreX(control), 0);
    expect(await input.evaluate((node) => getComputedStyle(node).fontSize)).toBe("16px");
    // The channel list is pushed down below the search space and stays visible underneath.
    expect(rowAfter!.y).toBeGreaterThanOrEqual(box!.y + box!.height + 16);
    expect(rowAfter!.y).toBeGreaterThan(rowBefore!.y + 60);
    expect(rowAfter!.y + rowAfter!.height).toBeLessThan(viewport.height);

    await panel.getByRole("button", { name: "Close search" }).click();
    await expect(panel).toHaveCount(0);
    const rowRestored = (await firstRow.boundingBox())!;
    expect(rowRestored.y).toBeCloseTo(rowBefore!.y, 0);
  });

  test("long conversation filter chip stays bounded and removable on a phone", async ({ page }) => {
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
    const remove = field.getByRole("button", { name: `Remove in #${longChannel.name}` });
    await expect(remove).toBeVisible();
    const [panelBox, removeBox, inputBox] = await Promise.all([
      panel.boundingBox(),
      remove.boundingBox(),
      panel.locator("[data-workspace-search-input]").boundingBox(),
    ]);
    expect(inputBox!.width).toBeGreaterThanOrEqual(75);
    expect(removeBox!.x + removeBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width + 0.5);
    await remove.click();
    await expect(remove).toHaveCount(0);
    await expect(panel.locator("[data-workspace-search-input]")).toHaveValue("deploy ");
  });

  test("in-channel search on a phone keeps the wood back sign untouched and places input to its right", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE] });
    await stubMessageSearch(page);
    await page.goto(`/app/${E2E_SPACE.id}/channels/${RELEASE.name}--${RELEASE.id}`, { waitUntil: "domcontentloaded" });
    const backSign = page.locator(".app-topbar .app-mobile-back-sign");
    await expect(backSign).toBeVisible();
    await expect(page.locator(".app-composer").first()).toBeVisible();
    const signBefore = (await backSign.boundingBox())!;

    await page.keyboard.press("Control+f");
    const panel = page.getByRole("dialog", { name: "Search workspace" });
    await expect(panel).toBeVisible();
    await page.keyboard.type("deploy");
    await expect(panel.getByText("deploy the hub (1)")).toBeVisible();

    const [signAfter, fieldBox, inputBox] = await Promise.all([
      backSign.boundingBox(),
      page.locator(".app-search-panel-field").boundingBox(),
      page.locator("[data-workspace-search-input]").boundingBox(),
    ]);
    const centreY = (b: { y: number; height: number }) => b.y + b.height / 2;
    expect(signAfter!.x).toBeCloseTo(signBefore.x, 0);
    expect(signAfter!.y).toBeCloseTo(signBefore.y, 0);
    expect(signAfter!.width).toBeCloseTo(signBefore.width, 0);
    expect(signAfter!.height).toBeCloseTo(signBefore.height, 0);
    expect(centreY(fieldBox!)).toBeCloseTo(centreY(signAfter!), 0);
    expect(inputBox!.x).toBeGreaterThanOrEqual(signAfter!.x + signAfter!.width);
    // The wood back sign paints above the pure-white search shelf (not covered by it).
    expect(await backSign.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return Boolean(top && node.contains(top));
    })).toBe(true);
  });
});
