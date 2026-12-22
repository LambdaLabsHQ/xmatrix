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

  // 1. At rest: pinned row has left-gutter tack pointing horizontally right (-90deg), no "Pinned" pill,
  //    no spurious initial animation, and hover action hidden on the right.
  await expect(pinnedRow).toHaveAttribute("data-pinned", "true");
  await expect(pinnedRow).not.toHaveAttribute("data-just-pinned", "true");
  await expect(pinnedRow.getByText("Pinned", { exact: true })).toHaveCount(0);

  const pinnedMark = pinnedRow.locator('[data-channel-pin-mark="true"]');
  await expect(pinnedMark).toBeVisible();
  const pinnedMarkGeometry = await pinnedMark.evaluate((mark) => {
    const svg = mark.querySelector("svg")!;
    const rowRect = mark.closest("[data-channel-row-id]")!.getBoundingClientRect();
    const titleRect = mark.closest(".app-channel-row-title-line")!.querySelector(".app-channel-row-title")!.getBoundingClientRect();
    const markRect = mark.getBoundingClientRect();
    const transform = getComputedStyle(svg).transform;
    const match = transform.match(/matrix\(([^)]+)\)/);
    const values = match ? match[1]!.split(",").map((part) => Number(part.trim())) : [];
    const angleDeg = values.length >= 2 ? Math.round((Math.atan2(values[1]!, values[0]!) * 180) / Math.PI) : 0;
    return {
      leftOfTitle: markRect.right <= titleRect.left + 1,
      insideRowLeft: markRect.left >= rowRect.left,
      angleDeg,
    };
  });
  expect(pinnedMarkGeometry).toEqual({
    leftOfTitle: true,
    insideRowLeft: true,
    angleDeg: -90,
  });

  const pinnedRightAction = pinnedRow.locator('[data-channel-row-action="true"][data-pin-state="pinned"]');
  const unpinnedRightAction = unpinnedRow.locator('[data-channel-row-action="true"][data-pin-state="unpinned"]');
  await expect(pinnedRightAction).toHaveCSS("opacity", "0");
  await expect(unpinnedRightAction).toHaveCSS("opacity", "0");

  // Capture rest state of the sidebar for visual review.
  const sidebar = page.getByTestId("unified-flow-memory-sidebar");
  await sidebar.screenshot({ path: testInfo.outputPath("sidebar-pin-rest.png") });

  // 2. Hover state: both pinned and unpinned reveal their right-side button, with distinct styling.
  await pinnedRow.hover();
  await expect(pinnedRightAction).toHaveCSS("opacity", "1");
  const pinnedHoverBg = await pinnedRightAction.locator("span").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  await sidebar.screenshot({ path: testInfo.outputPath("sidebar-pin-hover-pinned.png") });

  await unpinnedRow.hover();
  await expect(unpinnedRightAction).toHaveCSS("opacity", "1");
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
  await expect(newlyPinnedAction).toHaveCSS("opacity", "1");
  await newlyPinnedAction.click();
  await expect(unpinnedRow).not.toHaveAttribute("data-pinned", "true");
  await expect(unpinnedRow.locator('[data-channel-pin-mark="true"]')).toHaveCount(0);
});
