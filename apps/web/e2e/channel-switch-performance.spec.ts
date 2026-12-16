import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  fixtureRequests,
  fixtureRule,
  installWorkspaceStubs,
} from "./workspace-fixtures";

const PERFORMANCE_HISTORY_RULE = "channel-performance-history";

test.use({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
});

const baseChannel = {
  ...E2E_CHANNEL,
  messageCount: 1,
  historyHeadSequence: 1,
};
const targetChannel = {
  ...E2E_CHANNEL,
  id: "channel-performance",
  name: "performance",
  messageCount: 1,
  historyHeadSequence: 1,
};
const historyMessage = {
  messageId: "performance-message",
  channelId: targetChannel.id,
  sequence: 1,
  from: E2E_USER_SENDER,
  body: "history-painted-under-budget",
  sentAt: "2026-07-01T00:00:01.000Z",
  reactions: [],
  annotations: [],
  attachments: [],
};

async function openUncachedChannelWorkspace(page: Page): Promise<{
  targetSocketHistoryReads: { count: number };
}> {
  const targetSocketHistoryReads = { count: 0 };
  await page.routeWebSocket("**/ws/humans*", (socket) => {
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as {
        type?: string;
        requestId?: string;
        channelId?: string | null;
        historyLimit?: number;
      };
      if (message.type === "human_connect") {
        socket.send(JSON.stringify({
          type: "human_connected",
          requestId: message.requestId,
          user: {
            id: "e2e-user",
            email: "e2e@xmatrix.test",
            name: "E2E Tester",
          },
        }));
        return;
      }
      if (
        message.type !== "user_focus_channel" ||
        ![baseChannel.id, targetChannel.id].includes(message.channelId || "")
      ) return;
      if (message.channelId === targetChannel.id) targetSocketHistoryReads.count += 1;
      setTimeout(() => {
        socket.send(JSON.stringify({
          type: "channel_history",
          requestId: message.requestId,
          channelId: message.channelId,
          messages: message.channelId === targetChannel.id ? [historyMessage] : [],
          hasMore: false,
        }));
      }, 25);
    });
  });
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [baseChannel, targetChannel],
  });
  // Match the actual POST as well as the legacy path, after shared stubs.
  // Only the socket supplies the expected prose, even on a slow runner.
  await fixtureJson(page, "empty-tails", "**/api/xmatrix/channels/tails", { tails: [] });
  await fixtureRule(page, {
    id: "target-open", pattern: "**/api/xmatrix/channels/open",
    responder: { kind: "static", forChannelId: targetChannel.id, delayMs: 5_000,
      json: { history: { messages: [], hasMore: false } } },
  });
  await fixtureJson(page, PERFORMANCE_HISTORY_RULE, "**/api/xmatrix/channels/channel-performance/history**",
    { messages: [], hasMore: false });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect(
    page.locator(`[data-channel-row-id="${targetChannel.id}"]`),
  ).toBeVisible();
  return { targetSocketHistoryReads };
}

// The HTTP preload races socket focus. Pointer intent, route resolution
// and the history consumer should all share that single open.
async function expectSharedOpen(page: Page) {
  expect(await fixtureRequests(page, "target-open")).toHaveLength(1);
  expect(await fixtureRequests(page, PERFORMANCE_HISTORY_RULE)).toHaveLength(0);
}

test("an uncached channel paints its fetched history from the open socket", async ({ page }) => {
  const { targetSocketHistoryReads } = await openUncachedChannelWorkspace(page);

  // Exercise the same trusted pointer sequence as a Human. The old in-page
  // dispatchEvent sequence survived after the wall-clock budget was removed,
  // but synthetic untrusted events can be dropped while React is reconciling.
  // Playwright's actionability and visibility waits keep this a path contract,
  // not a private five-second benchmark hidden inside page.evaluate.
  const title = page.locator(`[data-channel-row-id="${targetChannel.id}"]`).getByRole("button", {
    name: "performance",
    exact: true,
  });
  const box = await title.boundingBox();
  if (!box) throw new Error("performance title button has no box");
  // Click through the mouse, not locator.click(). Selecting on pointerdown
  // remounts the row; locator actionability then retries a second press on the
  // new node, which is not a Human gesture.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".app-message-timeline").getByText(historyMessage.body)).toBeVisible();

  await expectSharedOpen(page);
  expect(targetSocketHistoryReads.count).toBe(1);

  await page.locator(`[data-channel-row-id="${baseChannel.id}"]`).click();
  await expect(page.getByRole("heading", { name: "#general" })).toBeVisible();
});

test("keyboard activation of an uncached channel keeps the socket history page", async ({ page }) => {
  const { targetSocketHistoryReads } = await openUncachedChannelWorkspace(page);
  const title = page.locator(`[data-channel-row-id="${targetChannel.id}"]`).getByRole("button", {
    name: "performance",
    exact: true,
  });
  await title.focus();
  await title.press("Enter");
  await expect(page.locator(".app-message-timeline").getByText(historyMessage.body)).toBeVisible();
  await expectSharedOpen(page);
  expect(targetSocketHistoryReads.count).toBe(1);
});

test.describe("touch channel switch", () => {
  test.use({ hasTouch: true });

  test("a touch tap on an uncached channel keeps the socket history page", async ({ page }) => {
    const { targetSocketHistoryReads } = await openUncachedChannelWorkspace(page);
    await page.locator(`[data-channel-row-id="${targetChannel.id}"]`).tap();
    await expect(page.locator(".app-message-timeline").getByText(historyMessage.body)).toBeVisible();
    await expectSharedOpen(page);
    expect(targetSocketHistoryReads.count).toBe(1);
  });
});
