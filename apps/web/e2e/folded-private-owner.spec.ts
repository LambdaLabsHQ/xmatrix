import { expect, test } from "./fixtures";
import {
  conversationOpened,
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  fixtureJson,
  fixtureRequestBodies,
  fixtureRequests,
  installWorkspaceStubs,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("only visible owned results are prefetched and a folded owner can open a receipt on demand", async ({ page }) => {
  const shared = { channelId: E2E_CHANNEL.id, sentAt: E2E_NOW };
  const agent = {
    identityId: "agent:test",
    kind: "agent",
    agentId: "test",
    instanceId: "instance-1",
    userId: "e2e-user",
    label: "Test agent",
    name: "Test agent",
    email: "",
  };
  const app = {
    identityId: "app:gmail",
    kind: "app",
    userId: "",
    email: "",
    label: "Gmail",
    name: "Gmail",
    avatarUrl: "/app-connectors/gmail.svg",
  };
  const receipt = (i: number) => ({
    ...shared,
    messageId: `receipt-${i}`,
    sequence: 2 * i + 2,
    from: app,
    replyToMessageId: `call-${i}`,
    body: "App connector command status:\n- Read mail: completed; Result: [hidden — private call].",
    metadata: {
      xmatrixProvenance: "system_fact",
      xmatrixPrivateConnectorResultOwner: i === 3 ? "other-user" : "e2e-user",
    },
  });
  // Both earlier commands are outside the window, so their receipts have visible rows.
  const messages = [
    { ...receipt(0), sequence: 1, messageId: "earlier", replyToMessageId: "outside" },
    receipt(0),
    ...[1, 2, 3].flatMap((i) => [
      {
        ...shared,
        messageId: `call-${i}`,
        sequence: 2 * i + 1,
        from: agent,
        body: `@gmail:read:1a22e067b22ece5${i}`,
        metadata: { xmatrixConnectorResultVisibility: "private" },
      },
      receipt(i),
    ]),
  ];
  const channel = {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    historyHeadSequence: messages.length,
    updatedAt: E2E_NOW,
  };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  const api = "**/api/xmatrix/channels/channel-general";
  await fixtureJson(page, "history", `${api}/history**`, { messages, hasMore: false });
  await fixtureJson(
    page,
    "batch",
    `${api}/connector-results/query`,
    {
      results: {
        earlier: "Earlier owner detail",
        "receipt-0": "Visible owner detail",
        "receipt-1": "Folded detail 1",
        "receipt-2": "Folded detail 2",
      },
    },
    { method: "POST" },
  );
  for (const i of [1, 2, 3]) {
    await fixtureJson(page, `single-${i}`, `${api}/messages/receipt-${i}/connector-result`, {
      detail: `Folded detail ${i}`,
    });
  }

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  const fold = page.getByTestId("connector-calls-fold");
  await expect(fold).toHaveAttribute("data-connector-calls-expanded", "false");
  await expect(page.getByText("Visible owner detail")).toBeVisible();
  await expect(page.getByText("Earlier owner detail")).toBeVisible();
  expect(await fixtureRequestBodies(page, "batch")).toEqual([{ messageIds: ["earlier", "receipt-0"] }]);
  for (const i of [1, 2, 3]) expect(await fixtureRequests(page, `single-${i}`)).toEqual([]);

  await fold.getByTestId("connector-calls-fold-toggle").click();
  const previews = fold.getByRole("button", { name: /^Result: private/u });
  await expect(previews).toHaveCount(3);
  await previews.first().hover();
  await expect(page.getByText("Folded detail 1")).toBeVisible();
  expect(await fixtureRequests(page, "single-1")).toHaveLength(1);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Folded detail 1")).toBeHidden();
  await previews.last().hover();
  await expect(page.getByText(/Private result · visible to its owner/u)).toBeVisible();
  expect(await fixtureRequests(page, "single-2")).toEqual([]);
  expect(await fixtureRequests(page, "single-3")).toEqual([]);
  expect(await fixtureRequestBodies(page, "batch")).toHaveLength(1);
});
