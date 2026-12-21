import { channelMediaFixture } from "./channel-media-fixture";
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, fixtureConversationCreate, installWorkspaceStubs, startMobileNewConversation, startNewConversation } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { expectZeroFlickerImageProbe, startImageVisibilityProbe, stopImageVisibilityProbe } from "./image-visibility-probe";
import { CREATED_CHANNEL_ID, fixtureChannelCatalog, fixtureChannelCreate, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture } from "./in-page-api-fixtures";

const imageData = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const shot = channelMediaFixture("shot.png", Buffer.from(imageData, "base64"));

async function stubImageUpload(page: Page, held = false) {
  await fixtureRule(page, { id: "upload-intents", pattern: "**/relay-v2/private-r2/upload-intents", method: "POST", responder: { kind: "relayV2UploadIntent", held } });
  await fixtureJson(page, "blob-refs", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
  await fixtureJson(page, "upload-bytes", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
}

async function openNewConversation(page: Page, mode: "open" | "closed") {
  await page.clock.install();
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureConversationCreate(page, { ...E2E_CHANNEL, name: "look at this", mode });
  await stubImageUpload(page);
  const composer = await startNewConversation(page);
  if (mode === "closed") await composer.getByTitle("Open: everyone in the Space can see it").click();
  // Only select a picture. Keep time frozen through the first live save.
  const message = { messageId: "first-photo", channelId: "echoed", sequence: 1, entityVersion: 1,
    from: E2E_USER_SENDER, sentAt: E2E_NOW, body: shot.markdown, attachments: [
      { id: "photo", kind: "image", name: "shot.png", contentHash: shot.contentHash, mimeType: "image/png",
        size: 68, url: `data:image/png;base64,${imageData}` },
    ] };
  const path = new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u");
  await fixtureJson(page, "conversation-first-message", path, { message }, { method: "POST", echoChannelId: true });
  await fixtureJson(page, "photo-history", new RegExp(`/channels/${CREATED_CHANNEL_ID}/history`, "u"),
    { messages: [message], hasMore: false }, { echoChannelId: true });
  await fixtureJson(page, "photo-edit", "**/messages/first-photo", {
    message: { ...message, body: shot.markdown + "\n\n查", entityVersion: 2, editedAt: E2E_NOW },
  }, { method: "PATCH", echoChannelId: true });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  return composer;
}

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("reopening a new conversation shows the saved picture and caption once", async ({ page }) => {
    const caption = "Caption added to the saved picture";
    const picture = shot.markdown;
    const firstMessage = {
      messageId: "m-picture", channelId: "echoed", sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, body: picture, sentAt: E2E_NOW, reactions: [], annotations: [],
      attachments: [{ id: "attachment-picture", name: "shot.png", mimeType: "image/png", contentHash: shot.contentHash,
        url: `data:image/png;base64,${imageData}`, size: 68 }],
    };
    const editedMessage = { ...firstMessage, body: `${picture}\n\n${caption}`, entityVersion: 2, editedAt: E2E_NOW };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    const createdChannel = { ...E2E_CHANNEL, name: "Picture" };
    await fixtureConversationCreate(page, createdChannel);
    await stubImageUpload(page);
    const appendPath = new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u");
    await fixtureJson(page, "conversation-first-message", appendPath, { message: firstMessage }, { method: "POST", echoChannelId: true });
    await fixtureJson(page, "picture-edit", "**/messages/m-picture",
      { message: editedMessage }, { method: "PATCH", echoChannelId: true });
    const historyPath = new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/history`, "u");
    await fixtureJson(page, "picture-history", historyPath, { messages: [firstMessage], hasMore: false }, { echoChannelId: true });

    const composer = await startMobileNewConversation(page);
    await composer.locator('input[type="file"]').setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: Buffer.from(imageData, "base64") });
    const editor = page.locator('[data-live-block-id="m-picture"][data-live-block-editor="edit"]');
    await expect(editor).toBeVisible();
    await editor.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(caption);
    await expect.poll(() => fixtureRequestBodies(page, "picture-edit"))
      .toEqual([expect.objectContaining({ body: expect.stringContaining(caption) })]);

    const firstMessages = await fixtureRequests(page, "conversation-first-message");
    expect(firstMessages).toHaveLength(1);
    const createdId = new URL(firstMessages[0]!, page.url()).pathname.split("/").at(-2)!;
    await fixtureChannelCatalog(page, "created-picture-channel", [E2E_CHANNEL, {
      ...createdChannel, id: createdId, messageCount: 1, historyHeadSequence: 1,
    }]);
    await fixtureJson(page, "picture-history", historyPath, { messages: [editedMessage], hasMore: false }, { echoChannelId: true });
    await page.reload({ waitUntil: "domcontentloaded" });
    const timeline = page.locator(".app-message-timeline");
    await expect(timeline.locator('[id="message:m-picture"]').getByText(caption, { exact: true })).toBeVisible();
    await expect(timeline.getByText(caption, { exact: true })).toHaveCount(1);
    await expect(timeline.locator('[id="message:m-picture"] img[alt="shot.png"]')).toHaveCount(1);
    const tail = timeline.getByTestId("document-tail-slot");
    await expect(tail.locator('[data-live-block-editor="insert"]')).toHaveText("");
    await expect(tail.locator("img")).toHaveCount(0);
  });

  async function openIosNewConversation(
    page: Page,
    channelName: string,
    clipboardImages: ReadonlyArray<{ name: string; mimeType: string; size: number; dataUrl: string }> = [],
  ) {
    await page.addInitScript((images) => {
      const noop = () => undefined;
      const asyncNoop = async () => undefined;
      const updateStatus = () => ({ state: "disabled" as const, enabled: false, currentVersion: "5.0.4", updatedAt: new Date().toISOString() });
      (window as unknown as { xmatrixDesktop?: unknown }).xmatrixDesktop = {
        client: "ios", platform: "ios", version: "5.0.4",
        nativeAttachmentOpenPanel: true,
        getClipboardImages: async () => images,
        getContext: async () => ({ client: "ios", platform: "ios", version: "5.0.4", isPackaged: true, startUrl: "https://xmatrix.sh/app" }),
        setBadge: asyncNoop, setTitle: asyncNoop, notify: async () => true, openExternal: asyncNoop,
        checkCliInstalled: async () => ({ installed: false }), openCliInstall: asyncNoop,
        checkForUpdates: async () => updateStatus(), getUpdateStatus: async () => updateStatus(),
        onUpdateStatus: () => noop, setMobileTabState: asyncNoop, onMobileTabChange: () => noop, onOpenAppLink: () => noop,
      };
    }, clipboardImages);
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureConversationCreate(page, { ...E2E_CHANNEL, name: channelName });
    await stubImageUpload(page);
    await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/channels`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "New flow" }).tap();
    return page.getByTestId("new-conversation");
  }

  test("iOS native shell new conversation uses LiveBlockEditor attachment menu and uploads picked photo", async ({ page }) => {
    const composer = await openIosNewConversation(page, "iOS Upload");
    await expect(page.locator(".app-topbar:not([aria-hidden=true])").getByTestId("mobile-new-conversation-attach")).toHaveCount(0);
    const attachButton = composer.getByTestId("live-block-attach-button");
    await expect(attachButton).toBeVisible();
    await attachButton.tap();

    const photoOption = composer.getByRole("menuitem", { name: /Photo Library/u });
    await expect(photoOption).toBeVisible();
    const [fileChooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      photoOption.tap(),
    ]);

    const armedSource = await page.evaluate(() => (
      (window as unknown as { __xmatrixPendingAttachmentSource?: { source?: string } | null }).__xmatrixPendingAttachmentSource?.source ?? null
    ));
    expect(armedSource).toBe("photos");

    await fileChooser.setFiles({
      name: "ios-picked.png",
      mimeType: "image/png",
      buffer: Buffer.from(imageData, "base64"),
    });
    await expect.poll(() => fixtureRequests(page, "upload-bytes"))
      .toEqual([expect.stringMatching(/\/scope\/space%3Aspace-personal$/u)]);
    await expect(composer.locator('[data-testid="live-block-inline-image"] img[alt="ios-picked.png"]')).toBeVisible();
  });

  test("iOS native shell paste falls back to bridge.getClipboardImages in a brand-new conversation", async ({ page }) => {
    const composer = await openIosNewConversation(page, "iOS Paste", [
      {
        name: "ios-pasted.png",
        mimeType: "image/png",
        size: 68,
        dataUrl: `data:image/png;base64,${imageData}`,
      },
    ]);
    const editor = composer.getByLabel("What should happen");
    await editor.tap();
    await editor.evaluate((el) => {
      const data = new DataTransfer();
      const event = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
      el.dispatchEvent(event);
    });

    await expect.poll(() => fixtureRequests(page, "upload-bytes"))
      .toEqual([expect.stringMatching(/\/scope\/space%3Aspace-personal$/u)]);
    await expect(composer.locator('[data-testid="live-block-inline-image"] img[alt="ios-pasted.png"]')).toBeVisible();
  });
});

test.use(E2E_DESKTOP_CONTEXT);

for (const mode of ["open", "closed"] as const) {
  test(`a ${mode} new conversation's image uploads as it is attached, and the message sets who sees it`, async ({ page }) => {
    const composer = await openNewConversation(page, mode);
    await expect(composer.locator('input[type="file"]')).toHaveCount(1);
    await composer.locator('input[type="file"]').setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: Buffer.from(imageData, "base64") });
    await expect.poll(() => fixtureRequests(page, "upload-bytes"))
      .toEqual([expect.stringMatching(/\/scope\/space%3Aspace-personal$/u)]);
    // Let the mock XHR finish. Uploading saves one paragraph but never
    // requests an implicit launch for an attachment without a caption.
    await page.clock.runFor(100);
    const editor = page.locator('[data-live-block-id="first-photo"][data-live-block-editor="edit"]');
    await expect(editor).toBeVisible();
    await expect(editor.locator('img[alt="shot.png"]')).toBeVisible();
    await expect(editor).not.toContainText("attachment:");
    const sent = () => fixtureRequestBodies(page, "conversation-first-message");
    await expect.poll(sent).toEqual([expect.objectContaining({
      body: shot.markdown, launch: false, attachments: [expect.objectContaining({ mimeType: "image/png" })],
    })]);
    await page.clock.runFor(3500);
    expect(await fixtureRequests(page, "conversation-create")).toHaveLength(1);
    expect(await sent()).toHaveLength(1);
    expect(await fixtureRequests(page, "photo-edit")).toEqual([]);
    await editor.press("ControlOrMeta+End");
    await page.keyboard.insertText("查");
    await expect.poll(() => fixtureRequestBodies(page, "photo-edit")).toEqual([
      expect.objectContaining({ baseBody: shot.markdown, body: shot.markdown + "\n\n查" }),
    ]);
    expect(await sent()).toHaveLength(1);
    await page.clock.resume();
    // Visibility is the reference's: the Channel's scope, open or closed.
    expect(await fixtureRequestBodies(page, "blob-refs")).toEqual([expect.objectContaining({
      ownerKind: "message_attachment",
      visibilityScopeId: mode === "closed" ? expect.stringMatching(new RegExp(`^channel:${CREATED_CHANNEL_ID}$`, "u"))
        : "space:space-personal",
    })]);
    expect(await fixtureRequests(page, "upload-bytes")).toHaveLength(1);
  });
}

test("sending a pasted image in a new conversation via Cmd+Enter keeps the image visible while channel creation is in flight", async ({ page }) => {
  const bytes = Buffer.from(imageData, "base64");
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureChannelCreate(page, "conversation-create", { ...E2E_CHANNEL, name: "Delayed create", mode: "open" }, { held: true });
  await fixtureJson(
    page,
    "conversation-first-message",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    {
      message: {
        messageId: "m-delayed-1",
        channelId: "echoed",
        sequence: 1,
        entityVersion: 1,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
        body: channelMediaFixture("new-flow-shot.png", bytes).markdown,
        reactions: [],
        annotations: [],
        attachments: [{
          id: "att-delayed-1",
          kind: "image",
          name: "new-flow-shot.png",
          mimeType: "image/png",
          size: bytes.length,
          version: 1,
          contentHash,
          objectKey: `objects/${contentHash}`,
        }],
      },
    },
    { method: "POST", echoChannelId: true },
  );
  await stubImageUpload(page);

  const composer = await startNewConversation(page);
  await composer.locator('input[type="file"]').setInputFiles({
    name: "new-flow-shot.png",
    mimeType: "image/png",
    buffer: bytes,
  });
  await expect.poll(() => fixtureRequests(page, "upload-bytes")).toHaveLength(1);
  await expect(composer.locator('img[alt="new-flow-shot.png"]')).toBeVisible();

  await startImageVisibilityProbe(page, { key: "new-flow-paste", alt: "new-flow-shot.png" });

  await composer.getByLabel("What should happen").press("ControlOrMeta+Enter");
  await expect.poll(() => fixtureRequests(page, "conversation-create")).toHaveLength(1);
  // While POST /api/channels is held, the pasted image must remain visible instead of wiping to an empty draft.
  await page.waitForTimeout(250);
  await expect(page.locator('img[alt="new-flow-shot.png"]')).toBeVisible();

  await releaseFixture(page, "conversation-create");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message")).toHaveLength(1);
  await expect(page.locator('[id="message:m-delayed-1"] img[alt="new-flow-shot.png"]')).toBeVisible();
  await page.waitForTimeout(200);

  const probe = await stopImageVisibilityProbe(page, "new-flow-paste");
  expectZeroFlickerImageProbe(probe);
});

async function openTailWithHistory(page: Page, holdFirst = false) {
  const bytes = Buffer.from(imageData, "base64");
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  const caption = "点完变成这样";
  const priorMessage = {
    messageId: "m-prior-1",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    entityVersion: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: "Prior block",
    reactions: [],
    annotations: [],
    attachments: [],
  };
  const sentMessage = {
    messageId: "m-tail-image-1",
    channelId: E2E_CHANNEL.id,
    sequence: 2,
    entityVersion: 1,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
    body: `${shot.markdown}\n\n${caption}`,
    reactions: [],
    annotations: [],
    attachments: [{
      id: "att-tail-1",
      kind: "image",
      name: "shot.png",
      mimeType: "image/png",
      url: `data:image/png;base64,${imageData}`,
      size: bytes.length,
      version: 1,
      contentHash,
      objectKey: `objects/${contentHash}`,
    }],
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }],
  });
  await stubImageUpload(page, holdFirst);
  await fixtureJson(
    page,
    "existing-history",
    `**/api/xmatrix/channels/${E2E_CHANNEL.id}/history*`,
    { messages: [priorMessage], hasMore: false },
  );
  await fixtureRule(page, {
    id: "tail-image-send",
    pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`,
    method: "POST",
    responder: { kind: "deferred", json: { message: sentMessage } },
  });

  await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/channels/${encodeURIComponent(E2E_CHANNEL.id)}`, {
    waitUntil: "domcontentloaded",
  });
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("Prior block", { exact: true })).toBeVisible();

  await timeline.getByTestId("document-tail-trigger").click();
  const tailSlot = timeline.getByTestId("document-tail-slot");
  await expect(tailSlot).toBeVisible();
  return { timeline, tailSlot, bytes, caption };
}

test("pause-saving a tail image+caption in an existing Flow clears the persisted draft and never remounts a duplicate gray skeleton block", async ({ page }) => {
  const { timeline, tailSlot, bytes, caption } = await openTailWithHistory(page, true);
  await tailSlot.locator('input[type="file"]').setInputFiles({
    name: "shot.png",
    mimeType: "image/png",
    buffer: bytes,
  });
  await expect(tailSlot.locator('[data-testid="live-block-inline-image"] img[alt="shot.png"]')).toBeVisible();

  const tailEditor = tailSlot.locator('[data-live-block-editor="insert"]');
  await tailEditor.locator("p").last().click();
  await page.keyboard.insertText(caption);

  expect(await fixtureRequests(page, "tail-image-send")).toEqual([]);
  await releaseFixture(page, "upload-intents");
  // The caption and picture now land together on the first append.
  await expect.poll(() => fixtureRequestBodies(page, "tail-image-send")).toEqual([
    expect.objectContaining({
      body: `${shot.markdown}\n\n${caption}`,
      attachments: [expect.objectContaining({ mimeType: "image/png" })],
    }),
  ]);
  // Phase 1 (persisting, editor mounted): exactly 1 rendered copy (editor owns it, timeline suppresses pending row).
  await expect(timeline.getByText(caption, { exact: true })).toHaveCount(1);

  // Clicking the prior block transfers focus while the first POST is still in flight.
  await timeline.locator('[id="message:m-prior-1"]').getByText("Prior block", { exact: true }).click();
  await expect(timeline.locator('[data-live-block-id="m-prior-1"]')).toBeVisible();

  // The append keeps ownership until its receipt. A pending timeline row must not duplicate it.
  await expect(timeline.locator('[data-live-block-id="m-prior-1"]')).toBeFocused();
  await expect(tailEditor).not.toBeFocused();
  await expect(tailSlot.getByText(caption, { exact: true })).toBeVisible();
  expect(await fixtureRequests(page, "tail-image-send")).toHaveLength(1);
  await expect(timeline.getByText(caption, { exact: true })).toHaveCount(1);
  await expect(timeline.locator('img[alt="shot.png"]')).toHaveCount(1);
  await expect(timeline.locator(".app-media-skeleton-image")).toHaveCount(0);

  // Release the held POST and exit the prior block edit.
  await releaseFixture(page, "tail-image-send");
  await page.keyboard.press("Escape");

  // Phase 3 settled: confirmed message renders once with its image, and NO duplicate tail block or gray skeleton appears below it.
  await expect(timeline.locator('[id="message:m-tail-image-1"]').getByText(caption, { exact: true })).toBeVisible();
  await expect(timeline.locator('[id="message:m-tail-image-1"] img[alt="shot.png"]')).toBeVisible();
  await expect(timeline.getByText(caption, { exact: true })).toHaveCount(1);
  await expect(timeline.getByTestId("document-tail-slot")).toHaveCount(0);
  await expect(timeline.locator(".app-media-skeleton-image")).toHaveCount(0);
});

for (const [device, context] of [["desktop", E2E_DESKTOP_CONTEXT], ["phone", E2E_MOBILE_CONTEXT]] as const) {
  test.describe(`mixed uploads on ${device}`, () => {
    test.use(context);

    async function reopenMixedDraft(page: Page) {
      const { timeline, tailSlot, bytes, caption } = await openTailWithHistory(page, true);
      const picker = tailSlot.locator('input[type="file"]');
      const editor = tailSlot.locator('[data-live-block-editor="insert"]');
      await picker.setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: bytes });
      await expect.poll(() => fixtureRequests(page, "upload-intents")).toHaveLength(1);
      // Hold both requests first so pause-saving cannot race the second selection.
      await fixtureRule(page, {
        id: "interrupted",
        pattern: "**/relay-v2/private-r2/upload-intents",
        method: "POST",
        responder: { kind: "relayV2UploadIntent", held: true },
      });
      await picker.setInputFiles({
        name: "shot[1].png", mimeType: "image/png", buffer: Buffer.concat([bytes, Buffer.from([0])]),
      });
      await expect.poll(() => fixtureRequests(page, "interrupted")).toHaveLength(1);
      await editor.locator("p").last().click();
      await page.keyboard.insertText(caption);
      await releaseFixture(page, "upload-intents");
      await expect.poll(() => fixtureRequests(page, "upload-bytes")).toHaveLength(1);
      await expect(editor.getByRole("progressbar")).toHaveCount(1);
      const before = page.url();
      const navigate = (path: string) => page.evaluate((to) => {
        window.history.pushState(null, "", to);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, path);
      await navigate(new URL(before).pathname.split("/channels/")[0] + "/more");
      await expect(tailSlot).toHaveCount(0);
      await expect(timeline.getByText("Prior block", { exact: true })).toHaveCount(0);
      await releaseFixture(page, "interrupted");
      const prior = timeline.getByText("Prior block", { exact: true });
      if (device === "phone") {
        await page.getByRole("button", { name: "Flow", exact: true }).tap();
        const open = page.getByRole("button", { name: "Open #general" });
        await expect(open.or(prior).first()).toBeVisible();
        if (await open.isVisible()) await open.tap();
      } else {
        await navigate(before);
      }
      await expect(prior).toBeVisible();
      const trigger = timeline.getByTestId("document-tail-trigger");
      if (await trigger.isVisible()) await trigger.click();
      await expect(editor).toContainText(caption);
      await expect(editor.locator('img[alt="shot.png"]')).toHaveJSProperty("naturalWidth", 1);
      await expect(editor.locator('img[alt="shot[1].png"], .app-media-skeleton')).toHaveCount(0);
      expect(await fixtureRequestBodies(page, "tail-image-send")).toEqual([]);
      return { editor, caption };
    }

    test("removing a restored picture sends just the caption", async ({ page }) => {
      const { editor, caption } = await reopenMixedDraft(page);
      await editor.getByRole("button", { name: "Remove shot.png" }).click();
      await expect(editor.getByTestId("live-block-inline-image")).toHaveCount(0);
      await expect.poll(() => fixtureRequestBodies(page, "tail-image-send")).toHaveLength(1);
      const [message] = await fixtureRequestBodies(page, "tail-image-send") as { body: string; attachments?: unknown[] }[];
      expect(message.body).toBe(caption);
      expect(message.attachments ?? []).toEqual([]);
    });

    test("returning to a Flow restores and sends only the completed image", async ({ page }) => {
      const { editor, caption } = await reopenMixedDraft(page);
      await editor.locator("p").last().click();
      await page.keyboard.press("End");
      await page.keyboard.insertText("!");
      await expect.poll(() => fixtureRequestBodies(page, "tail-image-send")).toEqual([
        expect.objectContaining({
          body: `${shot.markdown}\n\n${caption}!`,
          attachments: [expect.objectContaining({ name: "shot.png", mimeType: "image/png" })],
        }),
      ]);
      expect(await fixtureRequests(page, "upload-bytes")).toHaveLength(1);
    });
  });
}
