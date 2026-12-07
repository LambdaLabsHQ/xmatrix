import { expectDraft } from "./composer-draft";
import { channelHistoryFixture, E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, E2E_USER_SENDER, fixtureConversationCreate, installWorkspaceStubs, startMobileNewConversation, startNewConversation } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { CREATED_CHANNEL_ID, fixtureChannelCreate, fixtureJson, fixtureRequestBodies, releaseFixture } from "./in-page-api-fixtures";

// A new conversation is an empty conversation with the usual composer: + or Ctrl+N, type, send.
test.describe("on a desktop", () => {
test.use(E2E_DESKTOP_CONTEXT);
test("a new conversation completes the Space's repos after a summon", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: [{ key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness: "codex" },
      displayName: "codex", machineName: "My Mac", models: [] }],
    launchTargets: { repos: [{ value: "owner/xmatrix" }], workspaces: [] } });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar .app-list-create").click();
  const input = page.getByTestId("new-conversation").getByLabel("What should happen");
  await input.pressSequentially("@codex rep");
  await expect(page.locator(".app-mention-suggestions").getByRole("option")
    .filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await input.press("Tab");
  await expectDraft(input, "@codex repo:owner/xmatrix ");
});

test("a new conversation opens as borderless WYSIWYG paper identical to the created document", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const created = { ...E2E_CHANNEL, name: "hello" };
  await fixtureConversationCreate(page, created);
  await fixtureJson(page, "conversation-first-message", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: { messageId: "m-hello" } }, { method: "POST", delayMs: 2_000 });
  const composer = await startNewConversation(page);
  await expect(composer.locator(".app-composer")).toHaveCount(0);
  await expect(composer.getByRole("button", { name: "Start conversation" })).toHaveCount(0);
  await expect(composer.getByTestId("new-conversation-starters")).toHaveCount(0);
  await expect(composer.getByTestId("live-block-attach-button")).toBeHidden();
  await expect(composer.locator(".app-panel-header")).toBeVisible();
  const editor = composer.getByLabel("What should happen");
  await expect(editor).toBeFocused();
  await expect(composer).toContainText("Write, or @agent…");
  const newEditorBox = (await editor.boundingBox())!;
  await page.keyboard.type("hello");
  await expect(composer).not.toContainText("Write, or @agent…");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(composer).toBeHidden();
  const createdProse = page.locator(".app-message-timeline .rich-message").filter({ hasText: "hello" }).first();
  await expect(createdProse).toBeVisible();
  const createdProseBox = (await createdProse.boundingBox())!;
  // New conversation aligns horizontally and vertically with the created channel column.
  expect(Math.abs(newEditorBox.x - createdProseBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(newEditorBox.width - createdProseBox.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(newEditorBox.y - createdProseBox.y)).toBeLessThanOrEqual(4);
});

test("pause auto-commit on a new conversation preserves focus, editing state, and keystrokes without re-clicking", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const created = { ...E2E_CHANNEL, name: "first part" };
  await fixtureConversationCreate(page, created);
  const firstMessage = {
    messageId: "m-seam",
    channelId: "echoed",
    sequence: 1,
    entityVersion: 1,
    from: E2E_USER_SENDER,
    body: "first part",
    sentAt: "2026-07-01T00:00:00.000Z",
  };
  await fixtureJson(
    page,
    "conversation-first-message",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: firstMessage },
    { method: "POST", delayMs: 400, echoChannelId: true },
  );
  await fixtureJson(
    page,
    "conversation-created-history",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/history`, "u"),
    { messages: [firstMessage], hasMore: false },
    { echoChannelId: true },
  );
  await fixtureJson(
    page,
    "conversation-first-message-edit",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages/m-seam$`, "u"),
    {
      message: {
        ...firstMessage,
        entityVersion: 2,
        body: "first part while saving and after",
        editedAt: "2026-07-01T00:00:05.000Z",
      },
    },
    { method: "PATCH", echoChannelId: true },
  );

  const composer = await startNewConversation(page);
  const draftEditor = composer.getByLabel("What should happen");
  await expect(draftEditor).toBeFocused();
  const originalEditor = await draftEditor.elementHandle();
  const draftBox = (await draftEditor.boundingBox())!;

  await page.keyboard.type("first part");
  // Wait for 1.5s pause auto-commit to fire POST /messages while keeping focus in the draft editor.
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "first part" })]);

  // Keep typing immediately while POST /messages is still in flight — never click.
  await page.keyboard.type(" while saving");

  // Once POST /messages settles, the conversation swaps seamlessly into live edit mode on m-seam with focus preserved.
  const liveEdit = page.locator('.app-message-timeline [data-live-block-editor="edit"][data-live-block-id="m-seam"]');
  await expect(liveEdit).toBeVisible({ timeout: 5_000 });
  await expect(liveEdit).toBeFocused();
  expect(await liveEdit.evaluate((node, original) => node === original, originalEditor)).toBe(true);
  const promotedBox = (await liveEdit.boundingBox())!;
  expect(Math.abs(draftBox.x - promotedBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(draftBox.width - promotedBox.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(draftBox.y - promotedBox.y)).toBeLessThanOrEqual(4);

  // Continue typing without clicking — focus and editing state must remain uninterrupted.
  await page.keyboard.type(" and after");
  await expect(liveEdit).toContainText("first part while saving and after");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message-edit"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "first part while saving and after" })]);
});

test("text typed during first pause commit auto-commits and survives channel switch without reverting to first few chars", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const created = { ...E2E_CHANNEL, name: "明明已经" };
  await fixtureConversationCreate(page, created);
  const firstMessage = {
    messageId: "m-mid-commit",
    channelId: "echoed",
    sequence: 1,
    entityVersion: 1,
    from: E2E_USER_SENDER,
    body: "明明已经",
    sentAt: "2026-07-01T00:00:00.000Z",
  };
  await fixtureJson(
    page,
    "conversation-first-message",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: firstMessage },
    { method: "POST", delayMs: 500, echoChannelId: true },
  );
  await fixtureJson(
    page,
    "conversation-created-history",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/history`, "u"),
    { messages: [firstMessage], hasMore: false },
    { echoChannelId: true },
  );
  await fixtureJson(
    page,
    "conversation-first-message-edit",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages/m-mid-commit$`, "u"),
    {
      message: {
        ...firstMessage,
        entityVersion: 2,
        body: "明明已经打进去字了，不能只剩前面几个字",
        editedAt: "2026-07-01T00:00:05.000Z",
      },
    },
    { method: "PATCH", echoChannelId: true },
  );
  await fixtureJson(
    page,
    "channel-general-history",
    "**/api/xmatrix/channels/channel-general/history**",
    { messages: channelHistoryFixture(1, "general"), hasMore: false },
  );

  const composer = await startNewConversation(page);
  const draftEditor = composer.getByLabel("What should happen");
  await expect(draftEditor).toBeFocused();

  await page.keyboard.type("明明已经");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "明明已经" })]);

  // Type the rest while POST /messages is still in flight, then STOP typing completely (no post-bind keystrokes).
  await page.keyboard.type("打进去字了，不能只剩前面几个字");

  // Even with zero further keystrokes after bind_in_place, the follow-up PATCH must commit the full text.
  const liveEdit = page.locator('.app-message-timeline [data-live-block-editor="edit"][data-live-block-id="m-mid-commit"]');
  await expect(liveEdit).toBeVisible({ timeout: 5_000 });
  await expect(liveEdit).toContainText("明明已经打进去字了，不能只剩前面几个字");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message-edit"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "明明已经打进去字了，不能只剩前面几个字" })]);

  // Type a second edit and immediately switch to another channel without waiting for the 450ms pause timer:
  // unmount cleanup must flush the bound block to the created channel instead of discarding the new text.
  await page.keyboard.type("，切换频道也要保留");
  await page.locator(".app-sidebar").getByText("general", { exact: false }).first().click();
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message-edit"), { timeout: 5_000 })
    .toEqual(expect.arrayContaining([
      expect.objectContaining({ body: "明明已经打进去字了，不能只剩前面几个字，切换频道也要保留" }),
    ]));
});

test("+ and Ctrl+N open an empty conversation, and its first message creates it, named from what it asks", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const created = { ...E2E_CHANNEL, name: "fix the flaky login test" };
  await fixtureConversationCreate(page, created);
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: channelHistoryFixture(1, "general"), hasMore: false });

  const composer = await startNewConversation(page);
  await expect(composer).toBeVisible();
  await composer.getByLabel("What should happen").press("Escape");
  await expect(composer).toBeHidden();

  // With a conversation open, + and Ctrl+N still open a new one in its place; Escape brings it back.
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const open = page.getByText("Message 1.", { exact: false }).first();
  await expect(open).toBeVisible();
  await page.locator(".app-sidebar .app-list-create").click();
  await expect(composer).toBeVisible();
  await composer.getByLabel("What should happen").press("Escape");
  await expect(composer).toBeHidden();
  await expect(open).toBeVisible();

  await page.keyboard.press("Control+n");
  await expect(composer).toBeVisible();
  await composer.getByTitle("Open: everyone in the Space can see it").click();
  await expect(composer.getByTitle("Closed: only people you add can see it")).toBeVisible();
  await composer.getByLabel("What should happen").click();
  await page.keyboard.type("@auto fix the flaky login test");
  await page.keyboard.press("Enter");
  await page.keyboard.type("and open a PR");
  await page.screenshot({ path: test.info().outputPath("new-conversation.png") });
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect(composer).toBeHidden();
  await expect.poll(() => fixtureRequestBodies(page, "conversation-create")).toEqual([expect.objectContaining({
    spaceId: E2E_SPACE.id, name: "fix the flaky login test", mode: "closed",
    metadata: { createdBy: "web", autoName: true },
  })]);
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"))
    .toEqual([expect.objectContaining({ body: "@auto fix the flaky login test\n\nand open a PR" })]);
  await expect(page).toHaveURL(new RegExp(`fix-the-flaky-login-test--${CREATED_CHANNEL_ID}`, "u"));
});

test("a new conversation opens at once, its first message pending while the Hub creates it and takes the message", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  // The create waits, and the first message's append is slow (an Agent launch answers only once it is handed over).
  await fixtureChannelCreate(page, "conversation-create", { ...E2E_CHANNEL, name: "check the deploy" }, { held: true });
  await fixtureJson(page, "conversation-first-message", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: { messageId: "m-1" } }, { method: "POST", delayMs: 5_000 });

  const composer = await startNewConversation(page);
  await composer.getByLabel("What should happen").click();
  await page.keyboard.type("@auto check the deploy");
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect(composer).toBeHidden({ timeout: 2_000 });
  await expect(page).toHaveURL(new RegExp(`check-the-deploy--${CREATED_CHANNEL_ID}`, "u"), { timeout: 2_000 });
  await expect(page.locator(".app-main").getByText("@auto check the deploy").first()).toBeVisible({ timeout: 2_000 });
  await expect(page.locator(".app-message-sending")).toHaveCount(0);
  // The message goes once the conversation exists, and not before.
  expect(await fixtureRequestBodies(page, "conversation-first-message")).toEqual([]);
  await releaseFixture(page, "conversation-create");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"))
    .toEqual([expect.objectContaining({ body: "@auto check the deploy" })]);
});

test("an open draft gives way to every other rail destination and does not come back", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const composer = page.getByTestId("new-conversation");
  const rail = page.locator(".app-rail");
  // The Agents destination's page is headed System Overview (#1841).
  for (const [label, heading] of [["Agents", "System Overview"], ["Settings", "Settings"]] as const) {
    // A destination with a list of its own shows it in the conversation list's place.
    await rail.getByRole("button", { name: "Channels", exact: true }).click();
    await page.locator(".app-sidebar .app-list-create").click();
    await expect(composer).toBeVisible();
    await rail.getByRole("button", { name: label, exact: true }).click();
    await expect(composer).toBeHidden();
    await expect(page.locator(".app-main").getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
  }
  await rail.getByRole("button", { name: "Channels", exact: true }).click();
  await expect(composer).toBeHidden();
});
});

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);
  test("the + on the Channels list pushes an empty conversation, and sending opens it", async ({ page }) => {
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureConversationCreate(page, { ...E2E_CHANNEL, name: "check the release" });

    const composer = await startMobileNewConversation(page);
    await expect(composer).toBeVisible();
    await expect(page.getByText("New conversation", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Back to channels" }).tap();
    await expect(composer).toBeHidden();
    await page.getByRole("button", { name: "New conversation" }).tap();
    const editor = composer.getByLabel("What should happen");
    await editor.tap();
    await page.keyboard.type("check the release");
    await page.screenshot({ path: test.info().outputPath("new-conversation-phone.png") });
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(composer).toBeHidden();
    await expect.poll(() => fixtureRequestBodies(page, "conversation-create")).toEqual([expect.objectContaining({
      name: "check the release", metadata: { createdBy: "web", autoName: true } })]);
    await expect(page).toHaveURL(new RegExp(`check-the-release--${CREATED_CHANNEL_ID}`, "u"));

    // Back from the conversation its first message made is its Space's list, not the conversation again.
    await page.goBack();
    await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels$/);
    await expect(page.locator(".app-mobile-channel-list-pane")).toBeVisible();
  });

  test("new conversation opens as a clean document surface on mobile with touch media attach and no starter pills", async ({ page }) => {
    const registrations = ["claude", "codex", "antigravity", "grok"].map((harness) => ({
      key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness },
      displayName: harness,
      machineName: "My Mac",
      models: [],
    }));
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL], registrations });
    const composer = await startMobileNewConversation(page);
    await expect(composer).toBeVisible();
    await expect(composer.getByTestId("new-conversation-starters")).toHaveCount(0);
    await expect(composer.getByText(/to paste images/u)).toHaveCount(0);
    await expect(composer.getByTestId("live-block-attach-button")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("new-conversation-clean-phone.png") });
  });
});
