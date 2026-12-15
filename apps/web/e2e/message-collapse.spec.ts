import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  conversationOpened,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

for (const [name, context] of [["desktop", E2E_DESKTOP_CONTEXT], ["mobile", E2E_MOBILE_CONTEXT]] as const) {
  test.describe(name, () => {
    test.use(context);

    test("a long message stays fully on the page", async ({ page }) => {
      await openGeneralChannelWithHistory(page, {
        ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1,
      }, [{
        messageId: "message-collapse", channelId: E2E_CHANNEL.id, sequence: 1,
        sentAt: E2E_NOW,
        from: {
          identityId: "agent:codex", kind: "agent", label: "Codex",
          userId: "agent-owner", email: "codex@xmatrix.test", agentName: "Codex",
          instanceId: "instance-codex-1", channelInstanceId: "1", instanceLabel: "Codex:1",
        },
        body: `${"A long message paragraph for expansion testing.\n\n".repeat(150)}END OF LONG MESSAGE`,
      }]);
      const row = page.locator(".app-message-row").filter({ hasText: "A long message paragraph" });
      await expect(row).toBeVisible();
      await conversationOpened(page);
      const content = row.locator(".rich-message");
      await expect(row.getByRole("button", { name: "Show more", exact: true })).toHaveCount(0);
      await expect(row.getByRole("button", { name: "Show less", exact: true })).toHaveCount(0);
      await expect(content).not.toHaveClass(/rich-message-collapsed/);
      await content.getByText("END OF LONG MESSAGE").scrollIntoViewIfNeeded();
      await expect(content).toContainText("END OF LONG MESSAGE");
    });
  });
}
