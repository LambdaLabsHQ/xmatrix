import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_SPACE,
  E2E_USER_SENDER,
  installWorkspaceStubs,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("unified desktop sidebar pins show a right-pointing left gutter tack, hover-only distinct right action, and a one-shot pin animation", async ({ page }, testInfo) => {
  const pinnedChannel = {
    ...E2E_CHANNEL,
    id: "channel-pinned",
    name: "X 帖子互动诊断与中英文定位",
    updatedAt: "2026-07-01T00:05:00.000Z",
    lastMessage: {
      messageId: "m-pinned-1",
      sequence: 1,
      from: E2E_USER_SENDER,
      bodyPreview: "刚去实测完侧边栏布局",
      sentAt: "2026-07-01T00:05:00.000Z",
    },
  };
  const unpinnedChannel = {
    ...E2E_CHANNEL,
    id: "channel-quiet",
    name: "Release polish",
    updatedAt: "2026-07-01T00:04:00.000Z",
    lastMessage: {
      messageId: "m-quiet-1",
      sequence: 1,
      from: E2E_USER_SENDER,
      bodyPreview: "Ready for sidebar pin verification",
      sentAt: "2026-07-01T00:04:00.000Z",
    },
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [pinnedChannel, unpinnedChannel],
    channelViewPreference: {
      version: 1,
      childViews: {},
      pinnedChannelIds: [pinnedChannel.id],
    },
  });
  await page.goto(`/app/${E2E_SPACE.id}/channels/${unpinnedChannel.id}`, {
    waitUntil: "domcontentloaded",
  });

  const pinnedRow = page.locator(`[data-channel-row-id="${pinnedChannel.id}"]`);
  const unpinnedRow = page.locator(`[data-channel-row-id="${unpinnedChannel.id}"]`);
  await expect(pinnedRow).toBeVisible();
  await expect(unpinnedRow).toBeVisible();

  // 1. At rest: pinned row has the 15px horizontal geometric tack in the left gutter,
  //    clean paper background (no tint block), no "Pinned" pill, no spurious initial animation,
  //    and trailing hover actions occupy 0px width so avatars align flush right.
  await expect(pinnedRow).toHaveAttribute("data-pinned", "true");
  await expect(pinnedRow).not.toHaveAttribute("data-just-pinned", "true");
  await expect(pinnedRow).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(pinnedRow.getByText("Pinned", { exact: true })).toHaveCount(0);

  const pinnedMark = pinnedRow.locator('[data-channel-pin-mark="true"]');
  await expect(pinnedMark).toBeVisible();
  const pinnedMarkGeometry = await pinnedMark.evaluate((mark) => {
    const svg = mark.querySelector("svg")!;
    const rowRect = mark.closest("[data-channel-row-id]")!.getBoundingClientRect();
    const titleRect = mark.closest(".app-channel-row-title-line")!.querySelector(".app-channel-row-title")!.getBoundingClientRect();
    const markRect = mark.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    return {
      leftOfTitle: markRect.right <= titleRect.left + 1,
      insideRowLeft: markRect.left >= rowRect.left,
      crispWidth: Math.round(svgRect.width),
    };
  });
  expect(pinnedMarkGeometry).toEqual({
    leftOfTitle: true,
    insideRowLeft: true,
    crispWidth: 15,
  });

  const pinnedTrailing = pinnedRow.locator('[data-channel-row-trailing-actions="true"]');
  const unpinnedTrailing = unpinnedRow.locator('[data-channel-row-trailing-actions="true"]');
  const pinnedRightAction = pinnedRow.locator('[data-channel-row-action="true"][data-pin-state="pinned"]');
  const unpinnedRightAction = unpinnedRow.locator('[data-channel-row-action="true"][data-pin-state="unpinned"]');
  await expect(pinnedTrailing).toHaveCSS("opacity", "0");
  await expect(unpinnedTrailing).toHaveCSS("opacity", "0");
  expect(await pinnedTrailing.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(0);
  expect(await unpinnedTrailing.evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(0);

  // Capture rest state of the sidebar for visual review.
  const sidebar = page.getByTestId("unified-flow-memory-sidebar");
  await sidebar.screenshot({ path: testInfo.outputPath("sidebar-pin-rest.png") });

  // 2. Hover state: both pinned and unpinned reveal their right-side button, with distinct styling.
  await pinnedRow.hover();
  await expect(pinnedTrailing).toHaveCSS("opacity", "1");
  const pinnedHoverBg = await pinnedRightAction.locator("span").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  await sidebar.screenshot({ path: testInfo.outputPath("sidebar-pin-hover-pinned.png") });

  await unpinnedRow.hover();
  await expect(unpinnedTrailing).toHaveCSS("opacity", "1");
  const unpinnedHoverBg = await unpinnedRightAction.locator("span").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(pinnedHoverBg).not.toBe(unpinnedHoverBg);
  expect(pinnedHoverBg).not.toBe("rgba(0, 0, 0, 0)");
  await sidebar.screenshot({ path: testInfo.outputPath("sidebar-pin-hover-unpinned.png") });

  // 3. Pinning an unpinned row triggers the one-shot pin-in animation on its left gutter tack.
  await unpinnedRightAction.click();
  await expect(unpinnedRow).toHaveAttribute("data-pinned", "true");
  const newMark = unpinnedRow.locator('[data-channel-pin-mark="true"]');
  await expect(newMark).toBeVisible();
  await expect(newMark).toHaveAttribute("data-just-pinned", "true");
  const animationName = await newMark.locator("svg").evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toContain("app-channel-pin-in");

  // 4. Unpinning clears the pinned state cleanly without replaying the pin-in animation.
  await unpinnedRow.hover();
  const newlyPinnedAction = unpinnedRow.locator('[data-channel-row-action="true"][data-pin-state="pinned"]');
  await expect(unpinnedRow.locator('[data-channel-row-trailing-actions="true"]')).toHaveCSS("opacity", "1");
  await newlyPinnedAction.click();
  await expect(unpinnedRow).not.toHaveAttribute("data-pinned", "true");
  await expect(unpinnedRow.locator('[data-channel-pin-mark="true"]')).toHaveCount(0);
});

test("an empty Flow keeps keyboard access to the sidebar pin action with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const target = { ...E2E_CHANNEL, id: "pin-target", name: "Keyboard target" };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("textbox", { name: "Write in document" })).toBeFocused();

  const row = page.locator(`[data-channel-row-id="${target.id}"]`);
  await row.getByRole("button", { name: target.name, exact: true }).focus();
  // The empty editor remounts after blur. It must not take focus back from the row.
  await expect(row.locator("[data-channel-row-trailing-actions]")).toHaveCSS("opacity", "1");
  await page.keyboard.press("Tab");
  await expect(row.getByRole("button", { name: `Pin #${target.name}` })).toBeFocused();
  await page.keyboard.press("Enter");
  const mark = row.locator("[data-channel-pin-mark] svg");
  await expect(mark).toBeVisible();
  await expect(mark).toHaveCSS("animation-name", "none");
  await expect(row).toHaveCSS("animation-name", "none");
});
