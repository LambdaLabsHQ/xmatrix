import { channelMediaFixture } from "./channel-media-fixture";
import { expect, test } from "./fixtures";
import { type Page } from "@playwright/test";
import {
  fixtureChannelCatalog,
  fixtureJson,
  fixtureRequestBodies,
  fixtureRequests,
  fixtureRule,
  installApiFixtures,
  releaseFixture,
} from "./in-page-api-fixtures";
import { fixtureSpaceResources } from "./workspace-fixtures";

const LEGACY_BIND_RULE = "legacy-attachment-bind";
const SEND_MESSAGE_RULE = "channel-launch-send";
const MOCK_CHANNELS = [
  {
    id: "xmatrix",
    spaceId: "fixture-space",
    name: "x-matrix",
    mode: "open",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:02:00.000Z",
  },
  {
    id: "launch",
    spaceId: "fixture-space",
    name: "移动端的体验,设计,ux 需要彻底重构",
    mode: "open",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:02:00.000Z",
  },
];

async function fixtureMockChannelCatalog(page: Page) {
  await fixtureChannelCatalog(page, "channel-catalog", MOCK_CHANNELS);
}
test.beforeEach(async ({ page }) => {
  await page.route("**/api/relay-v2/**", (route) =>
    route.fulfill({ status: 503, json: { error: "mock realtime disabled" } })
  );
  await page.routeWebSocket("**/ws/humans*", (socket) => {
    // These fixture-driven visual tests do not exercise Hub realtime behavior.
    // Keep the mock-auth app isolated by rejecting runtime sessions locally and
    // accepting and discarding human-relay client frames.
    socket.onMessage(() => undefined);
  });
});

/** The mock-auth app's API: everything empty but its Space, Channels and pages reads. */
async function installMockAppFixtures(page: Page) {
  await installApiFixtures(page);
  await fixtureJson(page, "api-catch-all", "**/api/xmatrix/**", {});
  await fixtureSpaceResources(page);
  await fixtureMockChannelCatalog(page);
}

test.describe("mock-auth app fixture", () => {
  test("replaces the mobile glass input box with borderless WYSIWYG editing inside the document", async ({ page }, testInfo) => {
    await installMockAppFixtures(page);

    await page.goto("/app/fixture-space/channels/launch");

    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.locator(".app-ambient")).toBeVisible();
    await expect(page.locator(".app-message-timeline").getByText("Mobile list pass is ready for screenshot review.")).toBeVisible();
    await expect(page.locator(".app-composer")).toHaveCount(0);
    await expect(page.locator(".app-composer-box")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);

    const tailTrigger = page.getByTestId("document-tail-trigger");
    await expect(tailTrigger).toBeVisible();
    await tailTrigger.tap();
    const editor = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]').first();
    await expect(editor).toBeVisible();
    const paperStyle = await editor.evaluate((element) => {
      const style = getComputedStyle(element);
      const noShadow =
        style.boxShadow === "none" ||
        style.boxShadow.split(/,(?![^(]*\))/u).every((part) => /0px 0px 0px 0px/u.test(part));
      return {
        noShadow,
        backdropFilter: style.backdropFilter || style.webkitBackdropFilter,
      };
    });
    expect(paperStyle).toEqual({ noShadow: true, backdropFilter: "none" });

    const screenshotPath = testInfo.outputPath("mobile-borderless-tail-editor.png");
    await page.screenshot({ path: screenshotPath, fullPage: false });
    testInfo.attachments.push({
      name: "mobile-borderless-tail-editor",
      path: screenshotPath,
      contentType: "image/png",
    });
  });

  test("submits verified attachment bindings with append before the first delivery", async ({ page }) => {
    await installMockAppFixtures(page);
    await fixtureRule(page, {
      id: "r2-upload-intents",
      pattern: "**/relay-v2/private-r2/upload-intents",
      method: "POST",
      responder: { kind: "relayV2UploadIntent", held: true },
    });
    await fixtureJson(page, "r2-blob-refs", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
    await fixtureJson(page, "r2-uploads", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
    /* The legacy per-message bind endpoint: a rule of its own so the absence of
       these calls is asserted from the request log rather than a Node counter. */
    await fixtureJson(page, LEGACY_BIND_RULE, "**/channels/launch/messages/*/attachments", {}, { method: "POST" });
    /* The send itself: a rule of its own so the composed payload is recorded
       and can be asserted after the commit shortcut. */
    await fixtureRule(page, { id: SEND_MESSAGE_RULE, pattern: "**/api/xmatrix/channels/launch/messages", method: "POST",
      responder: { kind: "deferred", json: { message: { messageId: "upload" } } } });

    await page.goto("/app/fixture-space/channels/launch");
    await expect(page.locator(".app-message-timeline").getByText("Mobile list pass is ready for screenshot review.")).toBeVisible();

    await page.getByTestId("document-tail-trigger").tap();
    const editor = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor]').first();
    const buffer = Buffer.from("mobile video fixture");
    const { markdown, contentHash } = channelMediaFixture("mobile-bug.mp4", buffer);
    await page.locator('[data-testid="document-tail-slot"] input[type="file"]').setInputFiles({
      name: "mobile-bug.mp4",
      mimeType: "video/mp4",
      buffer,
    });
    // Compose while the transfer is pending. The very first append must
    // contain the verified binding, even with immediate saves enabled.
    await expect(editor.getByTestId("live-block-upload-placeholder")).toBeVisible();
    await page.keyboard.insertText("iOS video bug");
    expect(await fixtureRequests(page, SEND_MESSAGE_RULE)).toEqual([]);
    await releaseFixture(page, "r2-upload-intents");
    await expect(editor.getByTestId("live-block-inline-video")).toBeVisible();
    await expect(editor.locator("video")).toHaveAttribute("src", /^blob:/u);
    await expect(page.getByTestId("live-block-attachments")).toHaveCount(0);
    await editor.press("ControlOrMeta+Enter");

    await expect
      .poll(async () => (await fixtureRequestBodies(page, SEND_MESSAGE_RULE)).length)
      .toBeGreaterThan(0);
    const [sentPayload] = (await fixtureRequestBodies(page, SEND_MESSAGE_RULE)) as Array<{
      body?: string;
      attachments?: Array<{
        attachmentId?: string;
        mimeType?: string;
        contentHash?: string;
        objectKey?: string;
      }>;
    }>;
    expect(sentPayload.body).toBe(`${markdown}\n\niOS video bug`);
    await releaseFixture(page, SEND_MESSAGE_RULE);
    expect(sentPayload.attachments).toEqual([
      expect.objectContaining({
        attachmentId: expect.any(String),
        mimeType: "video/mp4",
        contentHash,
        objectKey: `objects/${contentHash}`,
      }),
    ]);
    expect(await fixtureRequests(page, "r2-uploads")).toEqual([
      expect.stringMatching(
        /\/relay-v2\/private-r2\/uploads\/[^/]+\/scope\/space%3Afixture-space$/u,
      ),
    ]);
    expect(await fixtureRequests(page, LEGACY_BIND_RULE)).toEqual([]);
  });

  test.describe("wide viewport", () => {
    test.use({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    });

    test("replaces the bottom glass capsule on desktop with a borderless WYSIWYG tail block inside the document", async ({ page }, testInfo) => {
      await installMockAppFixtures(page);
      await page.goto("/app/fixture-space/channels/launch");

      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.locator(".app-message-timeline").getByText("Mobile list pass is ready for screenshot review.")).toBeVisible();
      await expect(page.locator(".app-composer")).toHaveCount(0);
      await expect(page.locator(".app-composer-box")).toHaveCount(0);

      const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");
      await expect(tailSlot).toHaveCount(0);
      await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
      const tailEditor = tailSlot.locator('[data-live-block-editor="insert"]').first();
      await expect(tailEditor).toBeVisible();
      await expect(tailSlot.locator(".app-composer-box")).toHaveCount(0);
      const paperStyle = await tailEditor.evaluate((element) => {
        const style = getComputedStyle(element);
        const noShadow =
          style.boxShadow === "none" ||
          style.boxShadow.split(/,(?![^(]*\))/u).every((part) => /0px 0px 0px 0px/u.test(part));
        return {
          noShadow,
          backdropFilter: style.backdropFilter || style.webkitBackdropFilter,
        };
      });
      expect(paperStyle).toEqual({ noShadow: true, backdropFilter: "none" });

      const screenshotPath = testInfo.outputPath("desktop-paper-tail-draft.png");
      await page.screenshot({ path: screenshotPath, fullPage: false });
      testInfo.attachments.push({ name: "desktop-paper-tail-draft", path: screenshotPath, contentType: "image/png" });
    });
  });
});

test.describe("mobile channel list visual states", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("starts the list right under the workspace bar, with no title plaque", async ({ page }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    await installMockAppFixtures(page);
    await fixtureRule(page, {
      id: "channel-view-preference",
      pattern: "**/api/xmatrix/spaces/*/channel-view-preference**",
      responder: {
        kind: "channelViewPreference",
        // This spec patches without echoing a version back.
        enforceVersion: false,
        preference: {
          spaceId: "fixture-space",
          childViews: {},
          pinnedChannelIds: [],
          version: 1,
        },
      },
    });
    await page.goto("/app/fixture-space/channels");

    const list = page.locator(".app-mobile-channel-list-pane");
    await expect(list).toBeVisible();
    /* The dock names the tab, so the bar names the Space and the + sits
       beside the dock; no "Channels" plank sits between the bar and the rows. */
    await expect(list.getByText("Flow", { exact: true })).toHaveCount(0);
    const bar = page.locator(".app-topbar");
    await expect(page.locator(".app-mobile-create-fab")).toHaveAccessibleName("New flow");

    const material = list.locator(".app-material-scroll-content");
    const materialTexture = await material.evaluate((element) => ({
      beforeContent: getComputedStyle(element, "::before").content,
      beforeImage: getComputedStyle(element, "::before").backgroundImage,
      afterContent: getComputedStyle(element, "::after").content,
      afterImage: getComputedStyle(element, "::after").backgroundImage,
    }));
    expect(materialTexture).toEqual({
      beforeContent: "none",
      beforeImage: "none",
      afterContent: "none",
      afterImage: "none",
    });

    /* The fixed bar and rows span the screen. The list meets the bar with
       its first section's name, flush below it, never a bare row; the first
       row follows the name, and the rows scroll under the bar. */
    const heading = list.locator(".app-list-section-heading").first();
    const row = list.locator(".app-mobile-chat-row").first();
    const [barBox, headingBox, rowBox] = await Promise.all([bar.boundingBox(), heading.boundingBox(), row.boundingBox()]);
    expect(barBox && headingBox && rowBox).toBeTruthy();
    expect(headingBox!.y).toBeCloseTo(barBox!.y + barBox!.height, 0);
    expect(rowBox!.y).toBeCloseTo(headingBox!.y + headingBox!.height, 0);
    expect(rowBox!.x).toBe(0);
    expect(barBox!.x).toBe(0);
    expect(rowBox!.width).toBe(page.viewportSize()!.width);
    expect(barBox!.width).toBe(page.viewportSize()!.width);

    await expect(page.locator('[data-mobile-channel-row-id="launch"]')).toBeVisible();
    const listScreenshot = testInfo.outputPath("mobile-channels-list.png");
    await page.screenshot({ path: listScreenshot, fullPage: false });
    testInfo.attachments.push({ name: "mobile-channels-list", path: listScreenshot, contentType: "image/png" });
    expect(consoleErrors).toEqual([]);
  });
});
