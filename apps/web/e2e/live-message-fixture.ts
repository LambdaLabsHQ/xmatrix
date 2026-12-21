import { type Page } from "@playwright/test";
import { fixtureRule } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_USER_SENDER } from "./workspace-fixtures";

// A first save binds the tail editor to its paragraph. Echo the actual text
// on both routes so a fast receipt cannot replace new typing with a fixture.
export async function stubLiveMessage(page: Page, id: string, sequence = 1) {
  const path = `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`;
  const message = { channelId: E2E_CHANNEL.id, messageId: id, sequence, entityVersion: 1,
    from: E2E_USER_SENDER, sentAt: E2E_NOW };
  await fixtureRule(page, { id, pattern: path, method: "POST", responder: { kind: "messageAppend", message } });
  await fixtureRule(page, { id: id + "-edit", pattern: path + "/" + id, method: "PATCH",
    responder: { kind: "messageEdit", message } });
  return page.getByTestId("document-tail-slot").locator("[data-live-block-editor]");
}
