import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  fixtureJson, fixtureRequests, fixtureRequestBodies, fixtureRule, installWorkspaceStubs, routeHumanSocket,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, hasTouch: true, trace: "off" });

for (const [action, source] of [
  ["click", "HTTP"], ["tap", "HTTP"], ["hover", "HTTP"], ["click", "socket"],
] as const) {
  test(`channel switch reports the source before ${action} and message timing from ${source}`, async ({ page }) => {
    const id = "channel-unique";
    const history = {
      channelId: id, hasMore: false, historyHeadSequence: 1, emptyMemoryContext: true,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      messages: [{ channelId: id, messageId: id, sequence: 1, from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Reading first" }],
    };
    const target = {
      ...E2E_CHANNEL, id, name: id, slug: id, messageCount: 1,
      lastMessageSequence: 1, historyHeadSequence: 1, contentAuthority: history.contentAuthority,
    };
    const socketFirst = source === "socket";
    await routeHumanSocket(page, socketFirst ? (frame, reply) => {
      if (frame.type !== "user_focus_channel" || frame.channelId !== id) return;
      setTimeout(() => reply({
        type: "channel_history", requestId: frame.requestId, ...history,
        messages: [{ ...history.messages[0], body: "Socket first" }],
      }), 250);
    } : undefined);
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
    await fixtureJson(page, "allow", /\/me\/diagnostics(?:\?|$)/u, {
      accountRegime: "consent-required", requestRegime: "consent-required", choice: "opted-in",
    }, { method: "GET" });
    await fixtureJson(page, "switch", "**/api/xmatrix/observable/channel-switch-timing", null, { method: "POST", status: 204 });
    await fixtureJson(page, "batch", "**/api/xmatrix/channels/tails", { tails: [] });
    await fixtureRule(page, { id: "demand", pattern: "**/api/xmatrix/channels/open", responder: {
      kind: "static", forChannelId: id, delayMs: socketFirst ? 8_000 : 500, json: { history },
    } });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    await expect.poll(() => fixtureRequests(page, "batch")).not.toHaveLength(0);
    const row = page.locator('[data-channel-row-id="channel-unique"]');
    const box = await row.boundingBox();
    if (!box) throw new Error("Missing sidebar row");
    if (action === "hover") {
      await row.hover();
      await expect.poll(() => fixtureRequests(page, "demand")).toHaveLength(1);
    }
    expect(await fixtureRequests(page, "demand")).toHaveLength(action === "hover" ? 1 : 0);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (action === "tap") await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page.getByText(socketFirst ? "Socket first" : "Reading first", { exact: true }).first()).toBeInViewport();
    await expect.poll(() => fixtureRequestBodies(page, "switch"), { timeout: 3000 }).toEqual([
      expect.objectContaining({
        cache: action === "hover" ? "preload" : "miss", messagesMs: expect.any(Number), visibleMs: expect.any(Number),
      }),
    ]);
    const [report] = await fixtureRequestBodies(page, "switch");
    expect(report!.messagesMs).toBeGreaterThanOrEqual(socketFirst ? 240 : 0);
    expect(report!.messagesMs).toBeLessThanOrEqual(Number(report!.visibleMs));
    expect(await fixtureRequests(page, "demand")).toHaveLength(1);
  });
}
