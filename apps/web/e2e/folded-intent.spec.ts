import { expect, test } from "./fixtures";
import { buildFoldedMailTailFixture } from "./folded-mail-fixture";
import { fixtureRequestBodies } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE,
  fixtureJson, fixtureRule, installWorkspaceStubs, releaseFixture, routeHumanSocket,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("a folded tail beyond the bundle queue adopts the in-flight opening on selection", async ({ page }) => {
  const head = 15_047;
  const contentAuthority = { protocolVersion: 1, contentRevision: 5 };
  const channels = Array.from({ length: 18 }, (_, i) => ({
    ...E2E_CHANNEL,
    id: i ? `channel-test-${i}` : E2E_CHANNEL.id,
    name: i ? `test-${i}` : E2E_CHANNEL.name,
    updatedAt: new Date(Date.parse(E2E_NOW) - i * 60_000).toISOString(),
    messageCount: head, lastMessageSequence: head, historyHeadSequence: head, contentAuthority,
  }));
  const channelId = channels.at(-1)!.id;
  const { tailMessages: messages, earlierMessages: old } = buildFoldedMailTailFixture(channelId, head);
  const history = { hasMore: true, historyHeadSequence: head, contentAuthority, messages };
  const openBundle = {
    channelId, spaceId: E2E_SPACE.id, linkedPages: [], memoryCursorTrail: [], evaluationTraces: [],
    pageSummaries: {}, pageDocuments: {}, pageRevisions: {},
    pageEdits: { spaceId: E2E_SPACE.id, edits: [], messageIds: [] },
  };

  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { channels, spaces: [E2E_SPACE] });
  await fixtureJson(page, "batch", "**/api/xmatrix/channels/tails", { tails: [{ ...history, channelId }] });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequestBodies(page, "batch")).flatMap(body => body.channelIds)).toContain(channelId);
  const row = page.locator(`[data-channel-row-id="${channelId}"]`);
  await row.scrollIntoViewIfNeeded();

  const pattern = "**/api/xmatrix/channels/open";
  await fixtureRule(page, { id: "intent", pattern, responder: {
    kind: "deferred", json: { history: { ...history, messages: [...old, ...messages] }, openBundle },
  } });
  await row.hover();
  await expect.poll(() => fixtureRequestBodies(page, "intent")).toEqual([
    expect.objectContaining({ channelId, includeOpenBundle: true, order: "position" }),
  ]);
  // Do not let a second tail, delta or older page rescue the first frame.
  await fixtureRule(page, { id: "hold-followups", pattern, responder: { kind: "deferred", json: {} } });
  await row.click();
  await releaseFixture(page, "intent");
  await expect(page.locator(`[id="message:${channelId}-${head}"]`)).toBeVisible();
  await expect(page.locator(`[id="message:${channelId}-${head}"]`)).toBeInViewport();
  await expect(page.locator(`[id="message:${channelId}-${head - 26}"]`)).toBeInViewport();
});
