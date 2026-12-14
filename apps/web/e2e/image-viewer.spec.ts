import { expect, test, type Page } from "./fixtures";
import type { Locator } from "@playwright/test";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_USER_SENDER, conversationOpened, openGeneralChannelWithHistory } from "./workspace-fixtures";

/* The image viewer is driven with real input: CDP touches become the same
   pointer events a phone sends, and Playwright's mouse sends real wheel and
   drag events, so these cases exercise the gesture code the way people do. */

/** A 600x400 picture, big enough that zoom and pan have somewhere to go. */
async function pictureDataUrl(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d canvas");
    const gradient = context.createLinearGradient(0, 0, 600, 400);
    gradient.addColorStop(0, "#1d4ed8");
    gradient.addColorStop(1, "#f59e0b");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 600, 400);
    return canvas.toDataURL("image/png");
  });
}

/** Serves the picture at /e2e-chart.png, for Markdown that refers to it (Markdown drops data: URLs). */
async function servePicture(page: Page) {
  const dataUrl = await pictureDataUrl(page);
  await page.route("**/e2e-chart.png", (route) => route.fulfill({
    status: 200, contentType: "image/png", body: Buffer.from(dataUrl.split(",")[1], "base64"),
  }));
}

async function openGallery(page: Page, names: string[]) {
  const dataUrl = await pictureDataUrl(page);
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "viewer-message", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "Pictures", sentAt: E2E_NOW, from: E2E_USER_SENDER,
    attachments: names.map((name) => ({ id: name, kind: "image", name, mimeType: "image/png", size: 4096, dataUrl })),
  }]);
}

/** The open image's transform as scale and translation. */
function viewOf(image: Locator) {
  return image.evaluate((element) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
    return { scale: Math.round(matrix.a * 100) / 100, x: Math.round(matrix.e), y: Math.round(matrix.f) };
  });
}

function trackOffset(page: Page) {
  return page.locator(".app-image-viewer-track").evaluate((element) => Math.round(new DOMMatrixReadOnly(getComputedStyle(element).transform).e));
}

/** Tap one picture open and wait until it has settled from its thumbnail into the fitted view. */
async function openFitted(page: Page, name: string) {
  await openGallery(page, [name]);
  await page.getByRole("button", { name: `Open ${name}` }).tap();
  const image = page.getByRole("dialog").getByRole("img", { name });
  await expect(image).toBeVisible();
  await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
  return image;
}

async function touchInput(page: Page) {
  const client = await page.context().newCDPSession(page);
  return (type: "touchStart" | "touchMove" | "touchEnd", points: Array<{ x: number; y: number }> = []) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((point, id) => ({ ...point, id })) });
}

test("opening on mobile skips full-screen backdrop blur and per-frame clip-path, runs on WAAPI, and survives mid-open touch", async ({ page }) => {
  await openGallery(page, ["smooth.png"]);
  await page.getByRole("button", { name: "Open smooth.png" }).tap();
  const dialog = page.getByRole("dialog");
  const image = dialog.getByRole("img", { name: "smooth.png" });
  const backdrop = page.locator(".app-attachment-lightbox-backdrop");
  await expect(image).toBeVisible();

  const styles = await page.evaluate(() => {
    const bd = document.querySelector(".app-attachment-lightbox-backdrop");
    const img = document.querySelector(".app-attachment-lightbox-image");
    const bdStyle = bd ? getComputedStyle(bd) : null;
    const imgStyle = img ? getComputedStyle(img) : null;
    return {
      backdropFilter: bdStyle?.backdropFilter ?? "",
      clipPath: imgStyle?.clipPath ?? "",
    };
  });
  expect(styles.backdropFilter).toBe("none");
  expect(styles.clipPath).toBe("none");

  await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
  await expect.poll(() => backdrop.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  await page.getByRole("button", { name: "Close attachment" }).tap();
  await expect(page.locator(".app-attachment-lightbox")).toHaveCount(0);

  // Re-open and immediately catch mid-open with a short drag: absorbing the compositor animation
  // leaves the picture opaque, the backdrop settled, and the viewer open.
  await page.getByRole("button", { name: "Open smooth.png" }).tap();
  await expect(image).toBeVisible();
  const touch = await touchInput(page);
  await touch("touchStart", [{ x: 220, y: 426 }]);
  await touch("touchMove", [{ x: 190, y: 426 }]);
  await touch("touchEnd");
  await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
  await expect.poll(() => image.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  await expect.poll(() => backdrop.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
});

test("a pinch zooms the open image, a drag then pans it, and a double tap fits it again", async ({ page }) => {
  const image = await openFitted(page, "wide.png");

  const touch = await touchInput(page);
  await touch("touchStart", [{ x: 166, y: 426 }, { x: 226, y: 426 }]);
  await touch("touchMove", [{ x: 126, y: 426 }, { x: 266, y: 426 }]);
  await touch("touchMove", [{ x: 76, y: 426 }, { x: 316, y: 426 }]);
  await touch("touchEnd");
  await expect.poll(async () => (await viewOf(image)).scale).toBeGreaterThan(3);

  const zoomed = await viewOf(image);
  await touch("touchStart", [{ x: 150, y: 426 }]);
  await touch("touchMove", [{ x: 200, y: 426 }]);
  await touch("touchMove", [{ x: 250, y: 426 }]);
  await touch("touchEnd");
  await expect.poll(async () => (await viewOf(image)).x).toBeGreaterThan(zoomed.x + 50);
  expect((await viewOf(image)).scale).toBe(zoomed.scale);

  await page.touchscreen.tap(196, 426);
  await page.touchscreen.tap(196, 426);
  await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a swipe carries the next image in under the finger and lands on it", async ({ page }) => {
  await openGallery(page, ["first.png", "second.png", "third.png"]);
  await page.getByRole("button", { name: "Open first.png" }).tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("img", { name: "first.png" })).toBeVisible();
  await expect(dialog.getByText("1 / 3")).toBeVisible();

  const touch = await touchInput(page);
  await touch("touchStart", [{ x: 300, y: 426 }]);
  await touch("touchMove", [{ x: 250, y: 428 }]);
  await touch("touchMove", [{ x: 200, y: 430 }]);
  // Mid-drag the gallery follows the finger 1:1, and the next picture is already in view beside it.
  await expect.poll(() => trackOffset(page)).toBe(-100);
  const next = await dialog.locator(".app-image-viewer-slide").last().boundingBox();
  expect(next?.x).toBeLessThan(393);

  await touch("touchMove", [{ x: 60, y: 430 }]);
  await touch("touchEnd");
  await expect(dialog.getByRole("img", { name: "second.png" })).toBeVisible();
  await expect(dialog.getByText("2 / 3")).toBeVisible();
  await expect.poll(() => trackOffset(page)).toBe(0);
});

test("dragging the picture down fades the viewer and puts it away", async ({ page }) => {
  const image = await openFitted(page, "drop.png");

  const touch = await touchInput(page);
  await touch("touchStart", [{ x: 196, y: 400 }]);
  await touch("touchMove", [{ x: 198, y: 460 }]);
  await touch("touchMove", [{ x: 200, y: 700 }]);
  await expect.poll(async () => (await viewOf(image)).y).toBe(300);
  const dim = await page.locator(".app-attachment-lightbox-backdrop").evaluate((element) => Number(getComputedStyle(element).opacity));
  expect(dim).toBeLessThan(0.5);
  await touch("touchEnd");
  await expect(page.locator(".app-attachment-lightbox")).toHaveCount(0);
});

test("a tap beside the picture closes the viewer and does not reach the page behind it", async ({ page }) => {
  await openGallery(page, ["beside.png"]);
  await expect(page.getByText("Pictures", { exact: true })).toBeVisible();
  await conversationOpened(page);
  // The message's text lies under the dim area around the picture: a tap on it would open the message's actions.
  const text = await page.getByText("Pictures", { exact: true }).boundingBox();
  if (!text) throw new Error("message text has no box");
  await page.getByRole("button", { name: "Open beside.png" }).tap();
  const image = page.getByRole("dialog").getByRole("img", { name: "beside.png" });
  await expect(image).toBeVisible();
  await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
  await page.touchscreen.tap(text.x + text.width / 2, text.y + text.height / 2);
  await expect(page.locator(".app-attachment-lightbox")).toHaveCount(0);
  await expect(page.locator("[data-actions-open]")).toHaveCount(0);
});

test("an image written into a message's text opens in the viewer and zooms", async ({ page }) => {
  await servePicture(page);
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "markdown-image", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "The chart:\n\n![chart](/e2e-chart.png)", sentAt: E2E_NOW, from: E2E_USER_SENDER,
  }]);
  await page.getByRole("button", { name: "Open chart" }).tap();
  const image = page.getByRole("dialog").getByRole("img", { name: "chart" });
  await expect(image).toBeVisible();
  await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
  await page.touchscreen.tap(196, 426);
  await page.touchscreen.tap(196, 426);
  await expect.poll(async () => (await viewOf(image)).scale).toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: "Close attachment" }).tap();
  await expect(page.locator(".app-attachment-lightbox")).toHaveCount(0);
});

test.describe("with a mouse", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("the wheel zooms, a click zooms in and a drag pans, the readout and keys reset it", async ({ page }) => {
    await openGallery(page, ["desk.png"]);
    await page.getByRole("button", { name: "Open desk.png" }).click();
    const dialog = page.getByRole("dialog");
    const image = dialog.getByRole("img", { name: "desk.png" });
    await expect(image).toBeVisible();
    await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
    await expect(dialog.getByRole("button", { name: "Zoom out" })).toBeDisabled();

    const box = await image.boundingBox();
    if (!box) throw new Error("open image has no box");
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
    for (let notch = 0; notch < 5; notch += 1) await page.mouse.wheel(0, -100);
    await expect.poll(async () => (await viewOf(image)).scale).toBeGreaterThan(3);
    // Zoomed toward its right side, the picture has moved left once it is wider than the screen
    // (narrower than the screen it stays centred).
    await expect.poll(async () => (await viewOf(image)).x).toBeLessThan(-50);
    await expect(dialog.getByRole("button", { name: "Zoom out" })).toBeEnabled();

    await page.keyboard.press("0");
    await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });

    await image.click({ position: { x: box.width / 2, y: box.height / 2 } });
    await expect.poll(async () => (await viewOf(image)).scale).toBe(2);
    // At 2x the picture still fits across the screen; one more step makes it wide enough to pan.
    await page.keyboard.press("+");
    await expect.poll(async () => (await viewOf(image)).scale).toBe(3.2);
    const zoomed = await viewOf(image);
    await page.mouse.move(640, 450);
    await page.mouse.down();
    await page.mouse.move(560, 450, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await viewOf(image)).x).toBeLessThan(zoomed.x - 40);

    await dialog.getByRole("button", { name: /fit to screen/ }).click();
    await expect.poll(() => viewOf(image)).toEqual({ scale: 1, x: 0, y: 0 });
    await dialog.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(async () => (await viewOf(image)).scale).toBeGreaterThan(1.5);

    await page.keyboard.press("Escape");
    await expect(page.locator(".app-attachment-lightbox")).toHaveCount(0);
  });

  test("Escape closes a picture opened from a Markdown attachment and leaves the attachment open", async ({ page }) => {
    await servePicture(page);
    const markdown = Buffer.from("# Notes\n\n![chart](/e2e-chart.png)\n").toString("base64");
    await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
      messageId: "markdown-notes", channelId: E2E_CHANNEL.id, sequence: 1,
      body: "Notes attached", sentAt: E2E_NOW, from: E2E_USER_SENDER,
      attachments: [{ id: "notes.md", kind: "markdown", name: "notes.md", mimeType: "text/markdown", size: 40, dataUrl: `data:text/markdown;base64,${markdown}` }],
    }]);
    await page.getByRole("button", { name: "Open notes.md" }).click();
    await page.getByRole("dialog", { name: "notes.md" }).getByRole("button", { name: "Open chart" }).click();
    await expect(page.getByRole("dialog", { name: "chart" }).getByRole("img", { name: "chart" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "chart" })).toHaveCount(0);
    const attachment = page.getByRole("dialog", { name: "notes.md" });
    await expect(attachment).toBeVisible();
    await attachment.getByRole("button", { name: "Close attachment" }).focus();
    await page.keyboard.press("Escape");
    await expect(attachment).toHaveCount(0);
  });
});
