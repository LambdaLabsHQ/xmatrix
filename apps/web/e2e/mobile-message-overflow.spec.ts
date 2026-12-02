import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_USER_SENDER, openGeneralChannelWithHistory } from "./workspace-fixtures";

const LONG_TOKEN = `mobile-${"horizontal-overflow-".repeat(16)}`;
const MESSAGE_BODY = [
  "Long message content stays inside the mobile timeline.",
  "",
  // A fence without a language: its code once fell through to the inline chip, a rim on every line.
  "```",
  LONG_TOKEN,
  "```",
  "",
  "| First column | Second column |",
  "| --- | --- |",
  `| ${LONG_TOKEN} | ${LONG_TOKEN} |`,
].join("\n");

test("mobile chat timeline stays fixed while wide content scrolls independently", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-07-01T12:00:00Z"));
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
  };
  const history = [{
    messageId: "message-mobile-overflow",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: MESSAGE_BODY,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }];

  await openGeneralChannelWithHistory(page, channel, history);
  await expect(page.locator(".app-message-timeline").getByText("Long message content stays inside the mobile timeline.")).toBeVisible();
  const messageRow = page.locator(".app-message-row", {
    hasText: "Long message content stays inside the mobile timeline.",
  });
  // Document-style timeline stays header-free and avatar-free at rest; tapping reveals provenance without year.
  await expect(messageRow.locator(".app-message-timestamp")).toHaveCount(0);
  await expect(messageRow.locator(".identity-avatar")).toBeHidden();
  await messageRow.locator(".rich-message").tap();
  const provenance = messageRow.getByTestId("mobile-block-provenance");
  await expect(provenance).toBeVisible();
  await expect(provenance).toContainText("UTC");
  await expect(provenance).not.toContainText("2026");
  await messageRow.locator(".rich-message").tap();
  await expect(provenance).toHaveCount(0);
  // No day divider: provenance carries the date when inspected.
  await expect(page.getByRole("separator", { name: /2026/ })).toHaveCount(0);

  const timeline = page.locator(".app-message-timeline");
  const code = timeline.locator(".message-code-scroll");
  const tableScroller = timeline.locator(".message-table-scroll");
  await expect(code).toBeVisible();
  await expect.poll(() => code.locator("code").evaluate((element) => {
    const style = getComputedStyle(element);
    return { display: style.display, borderWidth: style.borderTopWidth, background: style.backgroundColor };
  })).toEqual({ display: "block", borderWidth: "0px", background: "rgba(0, 0, 0, 0)" });
  await expect(tableScroller).toBeVisible();

  await expect.poll(() => timeline.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      overflowX: style.overflowX,
      overscrollBehaviorX: style.overscrollBehaviorX,
    };
  })).toEqual({
    overflowX: "hidden",
    overscrollBehaviorX: "none",
  });

  for (const contentScroller of [code, tableScroller]) {
    await expect.poll(() => contentScroller.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        hasHorizontalOverflow: element.scrollWidth > element.clientWidth,
        overflowX: style.overflowX,
        overscrollBehaviorX: style.overscrollBehaviorX,
        touchAction: style.touchAction,
      };
    })).toEqual({
      hasHorizontalOverflow: true,
      overflowX: "auto",
      overscrollBehaviorX: "contain",
      touchAction: "pan-x pan-y",
    });

    const horizontalScrollLeft = await contentScroller.evaluate((element) => {
      element.scrollLeft = 100;
      return element.scrollLeft;
    });
    expect(horizontalScrollLeft).toBeGreaterThan(0);
  }
});

test("mobile messages can scroll completely above the floating instance control", async ({ page }) => {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 8,
    lastMessageSequence: 8,
    updatedAt: E2E_NOW,
    memberPresence: {
      "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "busy",
        label: "Codex",
        instances: [{
          id: "instance-codex-mobile-clearance",
          channelInstanceId: "1",
          label: "codex:1",
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
          status: "busy",
        }],
      },
    },
  };
  const history = Array.from({ length: 8 }, (_, index) => ({
    messageId: `message-mobile-clearance-${index + 1}`,
    channelId: E2E_CHANNEL.id,
    sequence: index + 1,
    body: `Scrollable message ${index + 1}. ${"Enough content to fill the mobile timeline. ".repeat(3)}`,
    sentAt: new Date(Date.parse(E2E_NOW) + index * 1_000).toISOString(),
    from: E2E_USER_SENDER,
  }));

  await openGeneralChannelWithHistory(page, channel, history);
  const timeline = page.locator(".app-message-timeline");
  const tailTrigger = page.getByTestId("document-tail-trigger");
  const lastMessage = page.locator(".app-message-row").last();
  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  await expect(page.locator(".app-channel-bottom-dock")).toHaveCount(0);
  await expect(page.locator(".app-composer")).toHaveCount(0);
  await expect(lastMessage).toBeVisible();

  await timeline.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });

  await expect(tailTrigger).toBeVisible();
  await expect.poll(async () => {
    const [lastMessageBox, triggerBox] = await Promise.all([
      lastMessage.boundingBox(),
      tailTrigger.boundingBox(),
    ]);
    if (!lastMessageBox || !triggerBox) return Number.NEGATIVE_INFINITY;
    return triggerBox.y - (lastMessageBox.y + lastMessageBox.height);
  }).toBeGreaterThanOrEqual(-1);

  await page.locator(".app-mobile-channel-more-button").tap();
  await expect(page.locator(".app-details").getByRole("button", { name: "Open @Codex:1 instance details" })).toBeVisible();
});
