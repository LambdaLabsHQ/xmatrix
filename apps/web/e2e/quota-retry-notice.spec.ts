import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  fixtureJson, fixtureRule, fixtureRequestBodies, fixtureRequests, releaseFixture, openWorkspaceWithStubs } from "./workspace-fixtures";
import type { AgentQuotaRetry } from "@xmatrix/protocol";

test.use(E2E_DESKTOP_CONTEXT);
const id = "a".repeat(64);
const channel = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, updatedAt: E2E_NOW };
const originalError = "You've hit your session limit · resets 10:20am (UTC)";

async function openOffer(page: Parameters<typeof openWorkspaceWithStubs>[0], canChoose = true, providerError = true) {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${channel.id}/history**`, { messages: [
    { messageId: "ask", channelId: channel.id, sequence: 1, body: "@claude finish the task", sentAt: E2E_NOW, from: E2E_USER_SENDER },
    { messageId: "quota-offer", channelId: channel.id, sequence: 2, sentAt: E2E_NOW,
      body: (providerError ? `xMatrix could not complete this claude turn: ${originalError}\nFailure reference: quota-failure\n\n` : "") +
        "No Agent could take over this task.", from: { ...E2E_USER_SENDER, label: "xMatrix" },
      metadata: { kind: "xmatrix.quota-retry-offer", xmatrixQuotaRetryId: id, xmatrixProvenance: "system_fact", xmatrixSystemNotice: true } },
  ], hasMore: false });
  const value = (state: AgentQuotaRetry["state"]) => ({ id, state, canChoose, expiresAt: new Date(Date.now()+86_400_000).toISOString() });
  const pattern = `**/api/xmatrix/channels/${channel.id}/quota-retries/${id}`;
  await fixtureJson(page, "quota-read", pattern, value("offered"), { method: "GET" });
  await fixtureRule(page, { id: "quota-choice", pattern, method: "POST", responder: { kind: "sequence", responses: [
    { status: 202, json: value("waiting") }, { status: 202, json: value("cancelled") },
  ] } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  return { card: page.getByRole("group", { name: providerError ? originalError : "Provider account usage limit reached" }),
    pattern, value,
    actions: () => fixtureRequestBodies(page, "quota-choice"),
    showWaitingOnReload: async () => {
      await fixtureJson(page, "quota-read", pattern, value("waiting"), { method: "GET" });
      await fixtureJson(page, "quota-choice", pattern, value("cancelled"), { method: "POST", status: 202 });
    },
  };
}

test("waiting requires an explicit choice, survives reload and can be cancelled without another send", async ({ page }) => {
  const { card, actions, showWaitingOnReload, pattern, value } = await openOffer(page);
  await expect(card.getByRole("button", { name: "Retry when quota recovers" })).toBeVisible();
  expect(await actions()).toEqual([]);
  await fixtureJson(page, "quota-read", pattern, value("waiting"), { method: "GET" });
  await card.getByRole("button", { name: "Retry when quota recovers" }).click();
  await expect(card.getByRole("status")).toHaveText("Queued, waiting for provider quota");
  expect(await actions()).toEqual([{ action: "wait" }]);
  await page.screenshot({ path: test.info().outputPath("quota-waiting.png") });
  await showWaitingOnReload();
  await page.reload();
  await expect(card.getByRole("button", { name: "Cancel waiting" })).toBeVisible();
  expect(await actions()).toEqual([{ action: "wait" }]);
  await fixtureJson(page, "quota-read", pattern, value("cancelled"), { method: "GET" });
  await card.getByRole("button", { name: "Cancel waiting" }).click();
  await expect(card.getByRole("status")).toHaveText("Waiting cancelled");
  expect(await actions()).toEqual([{ action: "wait" }, { action: "cancel" }]);
  await expect(card.getByRole("button", { name: "Retry when quota recovers" })).toHaveCount(0);
});

test("check now requests a fresh retry from an offer or an existing wait", async ({ page }) => {
  const { card, actions, pattern, value } = await openOffer(page);
  const check = card.getByRole("button", { name: "Check quota & retry now" });
  await expect(check).toBeVisible();
  await fixtureJson(page, "quota-read", pattern, value("waiting"), { method: "GET" });
  await check.click();
  await expect(card.getByRole("button", { name: "Cancel waiting" })).toBeVisible();
  expect(await actions()).toEqual([{ action: "check" }]);
  await fixtureJson(page, "quota-read", pattern, value("dispatched"), { method: "GET" });
  await fixtureJson(page, "quota-resume", pattern, value("dispatched"), { method: "POST", status: 202 });
  await check.click();
  await expect(card.getByRole("status")).toHaveText("Retry submitted");
  await expect(check).toHaveCount(0);
  expect(await fixtureRequestBodies(page, "quota-resume")).toEqual([{ action: "check" }]);
});

test("other readers see the offer but cannot enroll its author's work", async ({ page }) => {
  const { card, actions } = await openOffer(page, false, false);
  await expect(card.getByRole("status")).toHaveText("Retry automatically when quota recovers?");
  await expect(card.getByRole("button", { name: "Check quota & retry now" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Retry when quota recovers" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Not now" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Dismiss" })).toBeVisible();
  expect(await actions()).toEqual([]);
});

test("a choice restarts polling and a crossed older read cannot restore its previous state", async ({ page }) => {
  await page.clock.install();
  const { card, pattern, value } = await openOffer(page);
  await expect(card.getByRole("button", { name: "Retry when quota recovers" })).toBeVisible();
  await fixtureRule(page, { id: "quota-choice", pattern, method: "POST",
    responder: { kind: "deferred", status: 202, json: value("waiting") } });
  await fixtureRule(page, { id: "quota-stale-read", pattern, method: "GET",
    responder: { kind: "deferred", json: value("offered") } });
  await card.getByRole("button", { name: "Retry when quota recovers" }).click();
  await page.clock.fastForward(30_001);
  await expect.poll(() => fixtureRequests(page, "quota-stale-read")).toHaveLength(1);
  await fixtureJson(page, "quota-current-read", pattern, value("dispatched"), { method: "GET" });
  await releaseFixture(page, "quota-choice");
  await expect(card.getByRole("status")).toHaveText("Retry submitted");
  await releaseFixture(page, "quota-stale-read");
  await page.clock.runFor(100);
  await expect(card.getByRole("status")).toHaveText("Retry submitted");
  expect(await fixtureRequestBodies(page, "quota-choice")).toEqual([{ action: "wait" }]);
});

async function stubDeleteMessage(
  page: Parameters<typeof openWorkspaceWithStubs>[0],
  ruleId: string,
  pattern: string,
  messageId: string,
) {
  await fixtureJson(
    page,
    ruleId,
    pattern,
    {
      message: {
        messageId,
        channelId: channel.id,
        body: "",
        sentAt: E2E_NOW,
        deletedAt: E2E_NOW,
        from: { ...E2E_USER_SENDER, label: "xMatrix" },
      },
    },
    { method: "DELETE" },
  );
}

test("problem card can be dismissed cleanly even when quota-retry state failed, and folded ×3 removes all underlying notices", async ({ page }) => {
  const retry1 = "1".repeat(64);
  const retry2 = "2".repeat(64);
  const retry3 = "3".repeat(64);
  const sys = { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true };
  const ask = { messageId: "ask", channelId: channel.id, sequence: 1, body: "Article paragraph", sentAt: E2E_NOW, from: E2E_USER_SENDER };
  const failure = (messageId: string, sequence: number) => ({
    messageId,
    channelId: channel.id,
    sequence,
    sentAt: E2E_NOW,
    body: "xMatrix could not complete this grok turn: Provider account usage limit reached",
    from: { ...E2E_USER_SENDER, kind: "agent", agentId: "agent:grok", agentName: "grok", label: "grok", instanceId: "inst-grok", modelId: "grok-4" },
    metadata: { ...sys, xmatrixTurnFailure: true, xmatrixFailureEvidence: { category: "provider", usageLimit: {} } },
  });
  const offer = (messageId: string, sequence: number, sourceMessageId: string, retryId: string) => ({
    messageId,
    channelId: channel.id,
    sequence,
    sentAt: E2E_NOW,
    body: "No Agent could take over this task.",
    from: { ...E2E_USER_SENDER, label: "xMatrix" },
    metadata: { ...sys, kind: "xmatrix.quota-retry-offer", xmatrixQuotaRetryId: retryId, sourceMessageId },
  });
  const messages = [
    ask,
    failure("fail-1", 2),
    offer("offer-1", 3, "fail-1", retry1),
    failure("fail-2", 4),
    offer("offer-2", 5, "fail-2", retry2),
    failure("fail-3", 6),
    offer("offer-3", 7, "fail-3", retry3),
  ];

  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [{ ...channel, messageCount: 7, lastMessageSequence: 7 }] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${channel.id}/history**`, { messages, hasMore: false });
  // Simulate "Couldn't confirm the current state" on quota-retry read/post.
  await fixtureJson(page, "quota-failed", `**/api/xmatrix/channels/${channel.id}/quota-retries/**`, { error: "unavailable" }, { status: 500 });
  await stubDeleteMessage(page, "delete-problem", `**/api/xmatrix/channels/${channel.id}/messages/**`, "deleted");

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const card = page.getByRole("group", { name: "Provider account usage limit reached" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("×3");
  await expect(card.getByRole("status")).toContainText("Couldn't confirm the current state");

  // Revalidation after permanent deletion returns only the remaining article prose.
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${channel.id}/history**`, { messages: [ask], hasMore: false });
  await card.getByTestId("problem-card-dismiss").click();
  await expect(card).toHaveCount(0);
  await expect(page.getByText("This message was recalled.")).toHaveCount(0);

  const requests = await fixtureRequests(page, "delete-problem");
  expect(requests).toHaveLength(6);
  const deletedIds = requests.map((reqUrl) => {
    const parsed = new URL(reqUrl, "http://localhost");
    expect(parsed.searchParams.get("permanent")).toBe("true");
    return parsed.pathname.split("/").pop()!;
  });
  expect(deletedIds.sort()).toEqual(["fail-1", "fail-2", "fail-3", "offer-1", "offer-2", "offer-3"]);
});

test("right-click context menu on a problem notice offers Dismiss and permanently removes it", async ({ page }) => {
  const { card } = await openOffer(page);
  await stubDeleteMessage(page, "delete-quota-offer", `**/api/xmatrix/channels/${channel.id}/messages/quota-offer**`, "quota-offer");
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    messages: [{ messageId: "ask", channelId: channel.id, sequence: 1, body: "@claude finish the task", sentAt: E2E_NOW, from: E2E_USER_SENDER }],
    hasMore: false,
  });

  await card.click({ button: "right" });
  const menu = page.getByTestId("block-context-menu");
  await expect(menu.getByRole("menuitem", { name: "Dismiss" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Dismiss" }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByText("This message was recalled.")).toHaveCount(0);

  const requests = await fixtureRequests(page, "delete-quota-offer");
  expect(requests).toHaveLength(1);
  expect(new URL(requests[0], "http://localhost").searchParams.get("permanent")).toBe("true");
});
