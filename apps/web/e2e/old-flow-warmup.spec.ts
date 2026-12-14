import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { fixtureRequestBodies } from "./in-page-api-fixtures";
import { paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  fixtureJson, fixtureRequests, fixtureRule, installWorkspaceStubs, releaseFixture } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

async function openPrewarmedFlow(page: Page, emptyMemoryContext?: true) {
  const channels = Array.from({ length: 100 }, (_, index) => ({
    ...E2E_CHANNEL, id: index ? `channel-old-${index}` : E2E_CHANNEL.id,
    name: index ? `old-${index}` : E2E_CHANNEL.name,
    updatedAt: new Date(Date.parse(E2E_NOW) - index * 60_000).toISOString(),
    messageCount: 1, historyHeadSequence: 1, lastMessageSequence: 1,
  }));
  const last = channels.at(-1)!;
  const target = `[data-channel-row-id="${last.id}"]`;
  const message = { channelId: last.id, messageId: "preloaded-old", sequence: 1,
    sentAt: last.updatedAt, body: "Already here", from: E2E_USER_SENDER };
  await installWorkspaceStubs(page, { channels, spaces: [E2E_SPACE] });
  await fixtureJson(page, "batch", "**/api/xmatrix/channels/tails", {
    tails: [{ channelId: last.id, messages: [message], hasMore: false, historyHeadSequence: 1, emptyMemoryContext }],
  });
  await fixtureRule(page, { id: "links", pattern: `**/page-links?conversationId=${last.id}**`,
    responder: { kind: "deferred", json: { links: [] } } });
  await fixtureRule(page, { id: "open-target", pattern: `**/api/xmatrix/channels/${last.id}/history**`,
    responder: { kind: "deferred", json: { messages: [], hasMore: false } } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const pane = page.locator(".app-sidebar .app-sidebar-pane-body");
  await expect.poll(async () => {
    await pane.evaluate(el => { el.scrollTop = el.scrollHeight; });
    return page.locator(target).count();
  }).toBe(1);
  const warmed = async () => (await fixtureRequestBodies(page, "batch")).flatMap(body => body.channelIds as string[]);
  await expect.poll(warmed).toContain(last.id);
  await recordPaintedTimelineFrames(page, target + ".app-channel-row-active");
  await page.locator(target).click();
  return { last, warmed, row: page.locator(".app-message-timeline").getByText(message.body) };
}

test("a Flow beyond the recent history budget paints immediately from the next catalog page", async ({ page }) => {
  const { last, warmed, row } = await openPrewarmedFlow(page, true);
  await expect(row).toBeVisible();
  await expect.poll(async () => (await paintedTimelineFrames(page)).find(frame => frame.open)?.tops["message:preloaded-old"]).toBeDefined();
  expect((await warmed()).filter(id => id === last.id)).toHaveLength(1);
  await releaseFixture(page, "open-target");
});

test("a prewarmed Flow without Memory coverage waits for links before showing the first row", async ({ page }) => {
  const { row } = await openPrewarmedFlow(page);
  await expect.poll(() => fixtureRequests(page, "links")).not.toHaveLength(0);
  const frames = (await paintedTimelineFrames(page)).filter(frame => frame.open);
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.every(frame => frame.tops["message:preloaded-old"] === undefined)).toBe(true);
  await releaseFixture(page, "links");
  await expect(row).toBeVisible();
  await releaseFixture(page, "open-target");
});
