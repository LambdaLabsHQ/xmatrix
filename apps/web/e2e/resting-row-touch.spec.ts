import { expect, test, type Page } from "./fixtures";
import {
  conversationOpened,
  E2E_CHANNEL,
  E2E_NOW,
  E2E_USER_SENDER,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, trace: "off" });

async function openMobileTouchFixture(page: Page) {
  const texts = ["Alpha mobile line", "Read the second paragraph", "Omega mobile line"];
  const items = texts.map((body, idx) => ({
    messageId: `touch-row-${idx + 1}`,
    sequence: idx + 1,
    channelId: E2E_CHANNEL.id,
    body,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }));
  await openGeneralChannelWithHistory(
    page,
    { ...E2E_CHANNEL, messageCount: items.length, lastMessageSequence: items.length, updatedAt: E2E_NOW },
    items,
  );
  const targetRow = page.locator('[id="message:touch-row-2"]');
  await expect(targetRow).toBeVisible();
  await conversationOpened(page);
  return targetRow;
}

for (const action of ["swipe", "coldswipe", "tap", "coldtap"] as const) {
  test(`plain row on mobile ${action}`, async ({ page }) => {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    let heldCount = 0;
    if (action.startsWith("cold")) {
      await page.route(/\/live-block-editor-[\w-]+\.js(?:\?|$)/u, async (route) => {
        heldCount += 1;
        await promise;
        await route.continue();
      });
    }
    try {
      const row = await openMobileTouchFixture(page);
      if (!action.startsWith("cold")) {
        await expect(row.locator('[data-live-block-resting="true"]')).toBeVisible();
      }
      const text = row.getByText("Read the second paragraph", { exact: true }).first();
      await expect(text).toBeVisible();
      const box = (await text.boundingBox())!;
      const x = Math.floor(box.x + 15);
      const y = Math.floor(box.y + box.height / 2);
      const cdp = await page.context().newCDPSession(page);
      const touch = async (type: "touchStart" | "touchMove" | "touchEnd", dx = 0) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x: x + dx, y }],
        });
      await touch("touchStart");
      if (action.endsWith("swipe")) {
        for (let dx = 10; dx <= 100; dx += 10) {
          await touch("touchMove", dx);
        }
      }
      await touch("touchEnd");
      await cdp.detach();
      release();
      if (action.startsWith("cold")) expect(heldCount).toBeGreaterThan(0);
      if (action.endsWith("swipe")) {
        await expect(page.getByTestId("reduction-request-composer")).toBeVisible({ timeout: 2000 });
      } else {
        await expect(row.locator('.ProseMirror[contenteditable="true"]')).toBeFocused({ timeout: 2000 });
      }
    } finally {
      release();
    }
  });
}

test("vertical touch scroll on plain row neither promotes editor nor triggers comment composer", async ({ page }) => {
  const row = await openMobileTouchFixture(page);
  const text = row.getByText("Read the second paragraph", { exact: true }).first();
  const box = (await text.boundingBox())!;
  const x = Math.floor(box.x + 20);
  const y = Math.floor(box.y + box.height / 2);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let dy = 12; dy <= 96; dy += 12) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + 6, y: y - dy }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(150);
  await expect(page.getByTestId("reduction-request-composer")).toHaveCount(0);
  await expect(row.locator('.ProseMirror[contenteditable="true"]')).toHaveCount(0);
  await expect(row.locator('[data-live-block-resting="true"]')).toBeVisible();
});

test("cross-row pointer drag neither promotes a single row editor nor opens comment composer", async ({ page }) => {
  const row2 = await openMobileTouchFixture(page);
  const row1 = page.locator('[id="message:touch-row-1"]');
  await expect(row1).toBeVisible();
  const box1 = (await row1.getByText("Alpha mobile line", { exact: true }).boundingBox())!;
  const box2 = (await row2.getByText("Read the second paragraph", { exact: true }).boundingBox())!;
  await page.mouse.move(box1.x + 10, box1.y + box1.height / 2);
  await page.mouse.down();
  await page.mouse.move(box2.x + 80, box2.y + box2.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  await expect(page.getByTestId("reduction-request-composer")).toHaveCount(0);
  await expect(row1.locator('.ProseMirror[contenteditable="true"]')).toHaveCount(0);
  await expect(row2.locator('.ProseMirror[contenteditable="true"]')).toHaveCount(0);
});

test("the phone tail reserves its attachment controls while the editor loads", async ({ page }) => {
  let release!: () => void;
  const loading = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/live-block-editor-[\w-]+\.js(?:\?|$)/u, async (route) => {
    await loading;
    await route.continue();
  });
  const slot = page.getByTestId("document-tail-slot");
  const height = () => slot.evaluate(element => element.getBoundingClientRect().height);
  let before: number;
  try {
    await openMobileTouchFixture(page);
    await expect(slot.locator("[data-live-block-editor-loading]")).toBeVisible();
    before = await height();
  } finally {
    release();
  }
  await expect(slot.getByTestId("live-block-attach-button")).toBeVisible();
  expect(Math.abs(await height() - before)).toBeLessThanOrEqual(1);
  await expect(slot.getByRole("textbox")).not.toBeFocused();
});
