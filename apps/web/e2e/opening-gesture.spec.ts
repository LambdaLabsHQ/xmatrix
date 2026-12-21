import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  fixtureRequests,
  fixtureRule,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, trace: "off" });

type OpeningGestureWindow = Window & {
  observations: unknown[];
  first: number;
  coords: Promise<{ x: number; y: number; endX: number; nextY: number }>;
};

for (const action of ["select", "type", "cross-block copy"] as const) {
  test(`first frame ${action} on opening tail survives Virtuoso handoff`, async ({ page }) => {
    const id = "channel-first";
    const messages = Array.from({ length: 26 }, (_, i) => ({
      channelId: id,
      messageId: `row-${i}`,
      sequence: 1 + i,
      from: E2E_USER_SENDER,
      sentAt: E2E_NOW,
      body: `Some simple prose at line ${i}`,
    }));
    const history = {
      channelId: id,
      hasMore: false,
      historyHeadSequence: 26,
      emptyMemoryContext: true,
      contentAuthority: { protocolVersion: 1, contentRevision: 1 },
      messages,
    };
    const target = {
      ...E2E_CHANNEL,
      id,
      name: id,
      slug: id,
      messageCount: 26,
      lastMessageSequence: 26,
      historyHeadSequence: 26,
      contentAuthority: history.contentAuthority,
    };
    await routeHumanSocket(page);
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, target] });
    await fixtureJson(page, "batch", "**/api/xmatrix/channels/tails", { tails: [history] });
    await fixtureRule(page, {
      id: "demand",
      pattern: "**/api/xmatrix/channels/open",
      responder: {
        kind: "static",
        forChannelId: id,
        delayMs: 500,
        json: { history },
      },
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    await expect.poll(() => fixtureRequests(page, "batch")).not.toHaveLength(0);
    const row = page.locator('[data-channel-row-id="channel-first"]');
    const box = await row.boundingBox();
    if (!box) throw new Error("Missing sidebar row");
    const line = '[id="message:row-23"]';
    await page.evaluate((selector) => {
      const w = window as unknown as OpeningGestureWindow;
      w.observations = [];
      w.coords = new Promise((resolve) => {
        const post = new MessageChannel();
        post.port1.onmessage = () => {
          const text = document.querySelector(`${selector} p`)?.firstChild;
          const range = document.createRange();
          if (text?.nodeType === Node.TEXT_NODE && text.textContent?.includes("simple")) {
            range.setStart(text, 5);
            range.setEnd(text, 11);
            const rect = range.getBoundingClientRect();
            if (
              rect.height
              && rect.top > 100
              && rect.bottom < window.innerHeight
              && window.getComputedStyle(text.parentElement!).visibility === "visible"
            ) {
              w.first = performance.now();
              const next = document.querySelector('[id="message:row-24"] p')?.getBoundingClientRect() ?? rect;
              resolve({ x: rect.left + 0.5, y: rect.top + rect.height / 2, endX: rect.right - 0.5, nextY: next.top + next.height / 2 });
              post.port1.close();
              post.port2.close();
              return;
            }
          }
          requestAnimationFrame(() => post.port2.postMessage(0));
        };
        requestAnimationFrame(() => post.port2.postMessage(0));
      });
      document.addEventListener(
        "pointerdown",
        (event) => {
          if (w.first && event.target instanceof Element) {
            w.observations.push({
              elapsed: performance.now() - w.first,
              opening: Boolean(event.target.closest("[data-timeline-opening-row]")),
              row: event.target.closest('[id^="message:"]')?.id,
            });
          }
        },
        true,
      );
    }, line);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const { x, y, endX, nextY } = await page.evaluate(() => (window as unknown as OpeningGestureWindow).coords);
    await page.mouse.move(x, y);
    await page.mouse.down();
    if (action === "select") await page.mouse.move(endX, y, { steps: 6 });
    if (action === "cross-block copy") await page.mouse.move(endX, nextY);
    await page.mouse.up();
    if (action === "type") await page.keyboard.type("X");
    expect(await page.evaluate(() => (window as unknown as OpeningGestureWindow).observations))
      .toContainEqual(expect.objectContaining({ row: "message:row-23" }));
    await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
    if (action === "cross-block copy") {
      const selected = ["simple prose at line 23", "Some simple"];
      expect(await page.evaluate(() => Array.from(CSS.highlights.get("flow-cross-select") ?? [], String))).toEqual(selected);
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.keyboard.press("ControlOrMeta+c");
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(selected.join("\n\n"));
      return;
    }
    const editor = page.locator(`${line} .ProseMirror[contenteditable=true]`);
    await expect(editor).toBeFocused({ timeout: 3000 });
    if (action === "select") {
      await expect.poll(() => page.evaluate(() => window.getSelection()?.toString()), { timeout: 2000 }).toBe("simple");
    } else {
      await expect(editor).toHaveText("Some Xsimple prose at line 23", { timeout: 2000 });
    }
  });
}
