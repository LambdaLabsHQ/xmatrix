import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureConversationCreate,
  fixtureJson,
  fixtureRequestBodies,
  installWorkspaceStubs,
  startNewConversation,
} from "./workspace-fixtures";
import { CREATED_CHANNEL_ID } from "./in-page-api-fixtures";

const userBlockId = "message-first";
const summonBlockId = `xmatrix-summon:${userBlockId}`;
const userBody = "我想重构启动器，让它和声明式召唤语法完全统一";
const declarationBody = "@claude machine:Workstation model:claude-opus-4-6 effort:high repo:LambdaLabsHQ/xmatrix";
const deadlineAt = new Date(Date.parse(E2E_NOW) + 3_000).toISOString();

for (const { name, context } of [
  { name: "desktop", context: E2E_DESKTOP_CONTEXT },
  { name: "mobile", context: E2E_MOBILE_CONTEXT },
]) {
  test.describe(`unified declarative auto-summon (${name})`, () => {
    test.use(context);

    test("never renders legacy inline launcher chrome and renders auto-summon as an editable declaration block below user input", async ({
      page,
    }, testInfo) => {
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [
          {
            ...E2E_CHANNEL,
            metadata: { autoName: true },
            messageCount: 2,
            historyHeadSequence: 2,
          },
        ],
      });
      await fixtureJson(page, "first-history", "**/api/xmatrix/channels/channel-general/history**", {
        messages: [
          {
            messageId: userBlockId,
            channelId: E2E_CHANNEL.id,
            sequence: 1,
            entityVersion: 1,
            body: userBody,
            sentAt: E2E_NOW,
            from: E2E_USER_SENDER,
          },
          {
            messageId: summonBlockId,
            channelId: E2E_CHANNEL.id,
            sequence: 2,
            entityVersion: 1,
            afterMessageId: userBlockId,
            body: declarationBody,
            sentAt: E2E_NOW,
            from: E2E_USER_SENDER,
          },
        ],
        hasMore: false,
      });
      // Even when legacy launchChoices/asks records exist on the wire, no legacy chrome may appear on paper.
      await fixtureJson(page, "first-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
        launches: [],
        rejections: [],
        continuations: [],
        launchChoices: [
          {
            channelId: E2E_CHANNEL.id,
            messageId: userBlockId,
            deadlineAt,
            open: false,
            recommendation: { start: false },
            choice: { start: false, by: "jev", at: E2E_NOW },
          },
        ],
        asks: [{ channelId: E2E_CHANNEL.id, messageId: userBlockId, canAsk: true }],
      });

      await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });

      const userRow = page.locator(".app-message-row").filter({ hasText: userBody }).first();
      const summonRow = page.locator(".app-message-row").filter({ hasText: "@claude" }).first();
      await expect(userRow).toBeVisible();
      await expect(summonRow).toBeVisible();

      // Legacy launcher chrome is completely gone from paper.
      await expect(page.locator("[data-launch-line]")).toHaveCount(0);
      await expect(page.getByTestId("composer-launch-bar")).toHaveCount(0);
      await expect(page.getByTestId("pending-launch-decision")).toHaveCount(0);
      await expect(page.getByText("No Agent started")).toHaveCount(0);
      await expect(page.getByText("Read as conversation")).toHaveCount(0);
      await expect(page.getByText("Ask an Agent")).toHaveCount(0);
      await expect(page.getByText("Nobody was asked")).toHaveCount(0);

      // The declarative summon block sits directly below the user's input block.
      const userBox = (await userRow.boundingBox())!;
      const summonBox = (await summonRow.boundingBox())!;
      expect(summonBox.y).toBeGreaterThan(userBox.y);

      await page.screenshot({ path: testInfo.outputPath(`unified-auto-summon-${name}.png`) });

      // Clicking the auto-summoned declaration block opens live in-place editing (authored as user, not read-only system).
      await summonRow.locator(".rich-message").click();
      const editor = page.locator(`[data-live-block-editor="edit"][data-live-block-id="${summonBlockId}"]`);
      await expect(editor).toBeVisible();
      await expect(editor).toContainText("machine:Workstation");
      await expect(editor).toContainText("model:claude-opus-4-6");
      await expect(page.getByTestId("composer-launch-bar")).toHaveCount(0);
    });
  });
}

test.describe("first-message auto-summon (desktop)", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("a quiet pause sends the original prose once with launch enabled, even without a question mark", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date(E2E_NOW) });
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    const created = { ...E2E_CHANNEL, metadata: { autoName: true }, name: "auto settle" };
    await fixtureConversationCreate(page, created);
    const firstMessage = {
      messageId: "m-settle",
      channelId: "echoed",
      sequence: 1,
      entityVersion: 1,
      from: E2E_USER_SENDER,
      body: "帮我排查登录测试偶发失败的原因",
      sentAt: E2E_NOW,
    };
    await fixtureJson(
      page,
      "settle-post",
      new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
      { message: firstMessage },
      { method: "POST", echoChannelId: true },
    );
    await fixtureJson(
      page,
      "settle-history",
      new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/history`, "u"),
      { messages: [firstMessage], hasMore: false },
      { echoChannelId: true },
    );
    await fixtureJson(
      page,
      "settle-patch",
      new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages/m-settle$`, "u"),
      {
        message: {
          ...firstMessage,
          entityVersion: 2,
          editedAt: E2E_NOW,
        },
      },
      { method: "PATCH", echoChannelId: true },
    );

    const composer = await startNewConversation(page);
    await expect(composer.getByTestId("composer-launch-bar")).toHaveCount(0);
    await expect(composer.getByLabel("What should happen")).toBeFocused();
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 5_000));
    await page.keyboard.insertText(firstMessage.body);

    // Straddle the 450 ms quiet pause without depending on renderer speed.
    await page.clock.runFor(400);
    expect(await fixtureRequestBodies(page, "settle-post")).toHaveLength(0);
    await page.clock.runFor(400);
    const firstPost = [expect.objectContaining({ body: firstMessage.body, launch: true })];
    await expect.poll(() => fixtureRequestBodies(page, "settle-post")).toEqual(firstPost);

    // Crossing the former settle window must not send a second notification.
    await page.clock.runFor(3_000);
    expect(await fixtureRequestBodies(page, "settle-post")).toEqual(firstPost);
    expect(await fixtureRequestBodies(page, "settle-patch")).toHaveLength(0);
  });
});
