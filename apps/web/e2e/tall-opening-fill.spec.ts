import { expect, test } from "./fixtures";
import { paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  fixtureJson, fixtureRequests, installWorkspaceStubs, routeHumanSocket,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { width: 1280, height: 2068 } });

test("a warm tall viewport paints its upper rows together with the last line", async ({ page }) => {
  const id = "channel-tall";
  const messages = Array.from({ length: 80 }, (_, i) => ({
    channelId: id, messageId: `line-${i}`, sequence: i + 1, from: E2E_USER_SENDER,
    sentAt: E2E_NOW, body: `Short line ${i}`,
  }));
  const contentAuthority = { protocolVersion: 1, contentRevision: 1 };
  const target = { ...E2E_CHANNEL, id, name: id, slug: id, messageCount: 80,
    historyHeadSequence: 80, lastMessageSequence: 80, contentAuthority };
  const history = { channelId: id, historyHeadSequence: 80, messages, contentAuthority,
    hasMore: false, emptyMemoryContext: true, pageEdits: { spaceId: E2E_SPACE.id, messageIds: [], edits: [] } };
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
  await fixtureJson(page, "warm-tail", "**/api/xmatrix/channels/tails", { tails: [history] });
  await fixtureJson(page, "on-open", "**/api/xmatrix/channels/open", { history });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect.poll(() => fixtureRequests(page, "warm-tail")).not.toHaveLength(0);
  const selector = `[data-channel-row-id="${id}"]`;
  await recordPaintedTimelineFrames(page, selector + ".app-channel-row-active");
  await page.locator(selector).click();
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("Short line 79", { exact: true }).first()).toBeInViewport();
  await expect(timeline.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
  await expect(timeline.getByTestId("virtuoso-item-list")).toBeVisible();
  const frames = await paintedTimelineFrames(page);
  const last = "message:line-79";
  const first = frames.findIndex(f => f.open && f.tops[last] !== undefined);
  expect(first).toBeGreaterThanOrEqual(0);
  const visible = frames.slice(first);
  const top = await timeline.evaluate(el => el.getBoundingClientRect().top);
  // A stable bottom row alone cannot detect a missing band above the first preview row.
  const gaps = visible.map(f => Math.min(...Object.values(f.tops)) - top);
  expect(Math.max(...gaps)).toBeLessThanOrEqual(1);
  expect(visible.every(f => Number.isFinite(f.tops[last]))).toBe(true);
  const positions = visible.map(f => f.tops[last]!);
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThanOrEqual(1);
});
