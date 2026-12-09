import { expect, test } from "./fixtures";
import { videoFixture } from "./recorded-video";
import { E2E_CHANNEL, E2E_NOW, E2E_USER_SENDER, conversationOpened, openGeneralChannelWithHistory } from "./workspace-fixtures";

function silentWavFixture(seconds: number): Buffer {
  const sampleRate = 8000;
  const dataBytes = sampleRate * seconds;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write("data", 36); wav.writeUInt32LE(dataBytes, 40); wav.fill(128, 44);
  return wav;
}

test("generic MIME WebM plays inline and in the lightbox; audio files have native controls", async ({ page }) => {
  const video = videoFixture();
  const wav = silentWavFixture(1);
  await page.route("**/e2e-media/clip.webm", (route) => route.fulfill({ contentType: "application/octet-stream", body: video }));
  await page.route("**/e2e-media/voice.wav", (route) => route.fulfill({ contentType: "application/octet-stream", body: wav }));
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "multimedia-message", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "Media files", sentAt: E2E_NOW, from: E2E_USER_SENDER,
    attachments: [
      { id: "clip", kind: "file", name: "handoff-anim.webm", mimeType: "application/octet-stream", size: video.length, url: "/e2e-media/clip.webm" },
      { id: "voice", kind: "file", name: "voice.wav", mimeType: "application/octet-stream", size: wav.length, url: "/e2e-media/voice.wav" },
    ],
  }]);
  const inline = page.locator("video");
  await expect(inline).toBeVisible();
  await expect.poll(() => inline.evaluate((element: HTMLVideoElement) => element.videoWidth)).toBe(32);
  await inline.evaluate((element: HTMLVideoElement) => element.play());
  await expect.poll(() => inline.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
  const audio = page.locator("audio");
  await expect(audio).toBeVisible();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.readyState)).toBeGreaterThan(0);
  await expect(audio).toHaveAttribute("controls", "");
  await page.getByRole("button", { name: "Open handoff-anim.webm" }).click();
  await expect(page.getByRole("dialog").locator("video")).toBeVisible();
  await expect.poll(() => page.getByRole("dialog").locator("video").evaluate((element: HTMLVideoElement) => element.videoWidth)).toBe(32);
});

test("video attachments respect their original portrait and landscape aspect ratios", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const portrait = videoFixture({ width: 1080, height: 1920 });
  const landscape = videoFixture({ width: 1920, height: 1080 });
  await page.route("**/e2e-media/portrait-meta.webm", (route) => route.fulfill({ contentType: "video/webm", body: portrait }));
  await page.route("**/e2e-media/portrait-raw.webm", (route) => route.fulfill({ contentType: "video/webm", body: portrait }));
  await page.route("**/e2e-media/landscape.webm", (route) => route.fulfill({ contentType: "video/webm", body: landscape }));
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "video-aspect-message", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "Aspect ratio check", sentAt: E2E_NOW, from: E2E_USER_SENDER,
    attachments: [
      { id: "portrait-meta", kind: "video", name: "portrait-meta.webm", mimeType: "video/webm", size: portrait.length, url: "/e2e-media/portrait-meta.webm", width: 1080, height: 1920 },
      { id: "portrait-raw", kind: "video", name: "portrait-raw.webm", mimeType: "video/webm", size: portrait.length, url: "/e2e-media/portrait-raw.webm" },
      { id: "landscape", kind: "video", name: "landscape.webm", mimeType: "video/webm", size: landscape.length, url: "/e2e-media/landscape.webm" },
    ],
  }]);

  const containers = page.locator(".message-video-attachment");
  await expect(containers).toHaveCount(3);
  for (let index = 0; index < 3; index++) {
    await expect.poll(() => containers.nth(index).locator("video").evaluate((element: HTMLVideoElement) => element.videoWidth)).toBeGreaterThan(0);
  }

  const measureRatio = async (index: number) => {
    const box = await containers.nth(index).boundingBox();
    expect(box).not.toBeNull();
    return box!.width / box!.height;
  };

  await expect.poll(() => measureRatio(0)).toBeCloseTo(1080 / 1920, 1);
  await expect.poll(() => measureRatio(1)).toBeCloseTo(1080 / 1920, 1);
  await expect.poll(() => measureRatio(2)).toBeCloseTo(1920 / 1080, 1);

  const portraitBox = await containers.nth(0).boundingBox();
  const landscapeBox = await containers.nth(2).boundingBox();
  expect(portraitBox!.height).toBeGreaterThan(portraitBox!.width);
  expect(landscapeBox!.width).toBeGreaterThan(landscapeBox!.height);
  expect(portraitBox!.width).toBeLessThan(landscapeBox!.width);
});

test("inlined portrait and landscape videos inside message-picture-row keep full sizing without collapsing or overlapping controls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const portrait = videoFixture({ width: 1080, height: 1920 });
  const landscape = videoFixture({ width: 1920, height: 1080 });
  await page.route("**/e2e-media/inline-portrait.webm", (route) => route.fulfill({ contentType: "video/webm", body: portrait }));
  await page.route("**/e2e-media/inline-landscape.webm", (route) => route.fulfill({ contentType: "video/webm", body: landscape }));
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "inline-video-sizing", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "![inline-portrait.webm](attachment:1)\n\n![inline-landscape.webm](attachment:2)",
    sentAt: E2E_NOW, from: E2E_USER_SENDER,
    attachments: [
      { id: "inline-portrait", kind: "video", name: "inline-portrait.webm", mimeType: "video/webm", size: portrait.length, url: "/e2e-media/inline-portrait.webm", width: 1080, height: 1920 },
      { id: "inline-landscape", kind: "video", name: "inline-landscape.webm", mimeType: "video/webm", size: landscape.length, url: "/e2e-media/inline-landscape.webm", width: 1920, height: 1080 },
    ],
  }]);

  const rows = page.locator("[data-message-body='inline-video-sizing'] .message-picture-row");
  await expect(rows).toHaveCount(2);

  const portraitFrame = rows.nth(0).locator(".message-video-attachment");
  const landscapeFrame = rows.nth(1).locator(".message-video-attachment");
  await expect(portraitFrame).toBeVisible();
  await expect(landscapeFrame).toBeVisible();

  const portraitBox = await portraitFrame.boundingBox();
  const landscapeBox = await landscapeFrame.boundingBox();
  const landscapeRowBox = await rows.nth(1).boundingBox();
  expect(portraitBox).not.toBeNull();
  expect(landscapeBox).not.toBeNull();
  expect(landscapeRowBox).not.toBeNull();

  // 9:16 portrait inside a flex picture-row must size to ~252x448 (28rem max-height),
  // not collapse to min-h-24 (~54x96) where the top overlay buttons collide.
  expect(portraitBox!.height).toBeGreaterThanOrEqual(400);
  expect(portraitBox!.width).toBeGreaterThanOrEqual(220);
  expect(portraitBox!.width / portraitBox!.height).toBeCloseTo(1080 / 1920, 1);

  const openBtnBox = await portraitFrame.getByRole("button", { name: "Open inline-portrait.webm" }).boundingBox();
  const downloadBtnBox = await portraitFrame.getByRole("button", { name: "Download inline-portrait.webm" }).boundingBox();
  expect(openBtnBox).not.toBeNull();
  expect(downloadBtnBox).not.toBeNull();
  expect(openBtnBox!.x + openBtnBox!.width).toBeLessThan(downloadBtnBox!.x);

  // 16:9 landscape inside a flex picture-row must fill available width instead of collapsing to ~171x96.
  expect(landscapeBox!.width).toBeGreaterThanOrEqual(450);
  expect(landscapeBox!.width).toBeLessThanOrEqual(landscapeRowBox!.width + 1);
  expect(landscapeBox!.width / landscapeBox!.height).toBeCloseTo(1920 / 1080, 1);

  // Narrow mobile viewport: wide landscape video must clamp cleanly to the row width with no overflow.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(async () => {
    const box = await landscapeFrame.boundingBox();
    const rowBox = await rows.nth(1).boundingBox();
    return box && rowBox ? box.width <= rowBox.width + 1 && box.width >= 240 : false;
  }).toBe(true);
});

test("Internet media loads only after Preview and playback failures retain the original link", async ({ page }) => {
  let reads = 0;
  await page.route("https://media.example/clip.webm*", (route) => {
    reads++;
    return route.fulfill({ contentType: "video/webm", body: "invalid media" });
  });
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "media-link", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "https://media.example/clip.webm?download=1", sentAt: E2E_NOW, from: E2E_USER_SENDER,
  }]);
  const preview = page.getByRole("button", { name: "Preview media" });
  await expect(preview).toBeVisible();
  expect(reads).toBe(0);
  await preview.click();
  await expect.poll(() => reads).toBeGreaterThan(0);
  await expect(page.getByText("This media could not be played.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "https://media.example/clip.webm?download=1" })).toBeVisible();
  await page.getByRole("button", { name: "Close media" }).click();
  await expect(page.getByText("This media could not be played.", { exact: false })).toHaveCount(0);
});

test("a file attachment is a slip of tinted paper, not a glass card", async ({ page }) => {
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "file-message", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "Repro files", sentAt: E2E_NOW, from: E2E_USER_SENDER,
    attachments: [
      { id: "repro", kind: "file", name: "review817-repro.mjs", mimeType: "application/octet-stream", size: 5530, url: "/e2e-media/repro.mjs" },
    ],
  }]);
  const card = page.getByRole("button", { name: "Download review817-repro.mjs" });
  await expect(card).toBeVisible();
  const material = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    const icon = getComputedStyle(element.firstElementChild!);
    return {
      boxShadow: style.boxShadow,
      backdropFilter: style.backdropFilter,
      borderWidth: style.borderTopWidth,
      background: style.backgroundColor,
      before: getComputedStyle(element, "::before").content,
      iconBackground: icon.backgroundColor,
      iconShadow: icon.boxShadow,
    };
  });
  expect(material).toMatchObject({ boxShadow: "none", backdropFilter: "none", borderWidth: "0px", before: "none", iconBackground: "rgba(0, 0, 0, 0)", iconShadow: "none" });
  expect(material.background).not.toBe("rgba(0, 0, 0, 0)");
});

test("audio attachment controls stay painted and clickable after opening-tail handover", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const wav = silentWavFixture(3);
  await page.route("**/e2e-media/handover-voice.wav", (route) =>
    route.fulfill({ contentType: "audio/wav", body: wav }));
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [{
    messageId: "audio-handover-message", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "Handover audio check", sentAt: E2E_NOW, from: E2E_USER_SENDER,
    attachments: [
      { id: "handover-voice", kind: "file", name: "handover-voice.wav", mimeType: "audio/wav", size: wav.length, url: "/e2e-media/handover-voice.wav" },
    ],
  }]);

  const audio = page.locator('[data-testid="virtuoso-item-list"] audio');
  await conversationOpened(page);
  await expect(audio).toBeVisible();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.readyState)).toBeGreaterThan(0);

  // Clicking the native play button verifies Chromium's UA shadow controls
  // survived `moveBefore` handover instead of rendering an empty pill.
  const box = await audio.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + 28, box!.y + box!.height / 2);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);
});
