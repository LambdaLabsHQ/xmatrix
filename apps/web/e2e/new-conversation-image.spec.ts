import type { Page } from "@playwright/test";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, fixtureConversationCreate, installWorkspaceStubs, startMobileNewConversation, startNewConversation } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { CREATED_CHANNEL_ID, fixtureChannelCatalog, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule } from "./in-page-api-fixtures";

const imageData = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

async function stubImageUpload(page: Page) {
  await fixtureRule(page, { id: "upload-intents", pattern: "**/relay-v2/private-r2/upload-intents", method: "POST", responder: { kind: "relayV2UploadIntent" } });
  await fixtureJson(page, "blob-refs", "**/relay-v2/private-r2/blob-refs", { ok: true }, { method: "POST" });
  await fixtureJson(page, "upload-bytes", "**/relay-v2/private-r2/uploads/**", { ok: true }, { method: "PUT" });
}

async function openNewConversation(page: Page, mode: "open" | "closed") {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureConversationCreate(page, { ...E2E_CHANNEL, name: "look at this", mode });
  await stubImageUpload(page);
  const composer = await startNewConversation(page);
  await composer.getByLabel("What should happen").fill("look at this");
  if (mode === "closed") await composer.getByTitle("Open: everyone in the Space can see it").click();
  return composer;
}

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("reopening a new conversation shows the saved picture and caption once", async ({ page }) => {
    const caption = "Caption added to the saved picture";
    const picture = "![shot.png](attachment:1)";
    const firstMessage = {
      messageId: "m-picture", channelId: "echoed", sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, body: picture, sentAt: E2E_NOW, reactions: [], annotations: [],
      attachments: [{ id: "attachment-picture", name: "shot.png", mimeType: "image/png",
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
    await expect(timeline.getByTestId("document-tail-slot")).toHaveCount(0);
  });
});

test.use(E2E_DESKTOP_CONTEXT);

for (const mode of ["open", "closed"] as const) {
  test(`a ${mode} new conversation's image uploads as it is attached, and the message sets who sees it`, async ({ page }) => {
    const composer = await openNewConversation(page, mode);
    await composer.locator('input[type="file"]').setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: Buffer.from(imageData, "base64") });
    // The upload only makes the file exist in the Space; no conversation is made for it.
    await expect.poll(() => fixtureRequests(page, "upload-bytes"))
      .toEqual([expect.stringMatching(/\/scope\/space%3Aspace-personal$/u)]);
    expect(await fixtureRequests(page, "conversation-create")).toEqual([]);

    await expect(composer.locator('[data-testid="live-block-inline-image"] img[alt="shot.png"]')).toBeVisible();
    await expect(composer.getByLabel("What should happen")).not.toContainText("attachment:");

    await composer.getByLabel("What should happen").press("ControlOrMeta+Enter");
    await expect(composer).toBeHidden();
    await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"))
      .toEqual([expect.objectContaining({
        body: expect.stringContaining("![shot.png](attachment:"),
        attachments: [expect.objectContaining({ mimeType: "image/png" })],
      })]);
    // Visibility is the reference's: the Channel's scope, open or closed.
    expect(await fixtureRequestBodies(page, "blob-refs")).toEqual([expect.objectContaining({
      ownerKind: "message_attachment",
      visibilityScopeId: mode === "closed" ? expect.stringMatching(new RegExp(`^channel:${CREATED_CHANNEL_ID}$`, "u"))
        : "space:space-personal",
    })]);
    expect(await fixtureRequests(page, "upload-bytes")).toHaveLength(1);
  });
}
