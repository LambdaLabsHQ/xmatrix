import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  fixtureJson, openGeneralChannelWithHistory,
} from "./workspace-fixtures";

test("upgrading a Flow preserves local drafts without replaying them into the document", async ({ page }) => {
  const message = {
    messageId: "m-1", channelId: E2E_CHANNEL.id, sequence: 1,
    body: "Shared text", sentAt: E2E_NOW, from: E2E_USER_SENDER,
  };
  const key = (id: string, user = E2E_USER_SENDER.userId, space = E2E_SPACE.id, channel = E2E_CHANNEL.id) =>
    `xmatrix:user-space:${JSON.stringify(["tcb-orphaned-entry", user, space, channel + ":m-1"])}:${id}`;
  const draft = (entryId: string, text: string) => JSON.stringify({
    entryId, text, reason: "anchor_deleted", state: "pending", txToken: 1, createdAt: 2,
  });
  const full = "Original line\n<em>local edit</em> 的";
  const records = {
    [key("ime")]: draft("ime", "好"),
    [key("save")]: JSON.stringify({
      entryId: "save", reason: "save_conflict_rejected", state: "awaiting_server_verification",
      text: "的", rejectedFullBody: full, rejectedBaseBody: "old base", txToken: 0, createdAt: 1,
    }),
    [key("bad")]: "{",
    [key("ime", "other")]: draft("ime", "other reader"),
    [key("ime", undefined, "other")]: draft("ime", "other space"),
    [key("ime", undefined, undefined, E2E_CHANNEL.id + "-extra")]: draft("ime", "other flow"),
  };
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
  }, records);
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1 }, [message]);
  const editor = page.locator('[data-live-block-id="m-1"]');
  await expect(editor).toBeVisible();
  await expect(editor).toHaveText(message.body);
  const stored = () => page.evaluate(
    (keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])),
    Object.keys(records),
  );
  expect(await stored()).toEqual(records);

  await fixtureJson(page, "versions", "**/channels/*/document/history*", { revisions: [], headRevision: 0 });
  const openHistory = async () => {
    await page.getByRole("button", { name: "More", exact: true }).tap();
    await page.getByRole("dialog", { name: "Channel details" }).getByRole("button", { name: "Version history" }).tap();
  };
  await openHistory();
  const history = page.getByTestId("flow-history-view");
  const localDrafts = history.getByText("Local drafts on this device");
  await expect(localDrafts).toBeVisible();
  await expect(history.locator("pre")).toHaveCount(0);
  await localDrafts.click();
  await expect(history.locator("pre")).toHaveCount(2);
  expect(await history.locator("pre").allTextContents()).toEqual([full, "好"]);
  await history.getByRole("button", { name: "Back to the flow" }).click();
  await expect(editor).toHaveText(message.body);
  expect(await stored()).toEqual(records);

  // An older tab may have confirmed the two remaining local writes.
  await page.evaluate((keys) => keys.forEach((k) => localStorage.removeItem(k)), [key("ime"), key("save")]);
  await openHistory();
  await expect(history.getByText("No versions yet.")).toBeVisible();
  await expect(localDrafts).toHaveCount(0);
});
