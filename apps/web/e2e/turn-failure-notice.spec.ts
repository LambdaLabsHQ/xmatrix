import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  FIXTURE_AGENT_REGISTRATION, expectBorderlessPaperButton, fixtureJson, openWorkspaceWithStubs,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);
const CHANNEL = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, updatedAt: E2E_NOW };
const ASK = { messageId: "ask", channelId: CHANNEL.id, sequence: 1, body: "@codex refactor the billing page", sentAt: E2E_NOW,
  from: { ...E2E_USER_SENDER, identityId: "user:e2e-user" } };
/* A Codex turn the provider rate limited, as the Hub wrote it in the last two weeks. */
const RATE_LIMIT_ERROR = "exceeded retry limit, last status: 429 Too Many Requests | " +
  "codexErrorInfo=responseTooManyFailedAttempts | httpStatusCode=429";
const RATE_LIMITED = `xMatrix could not complete this codex turn: ${RATE_LIMIT_ERROR}\nFailure category: http. HTTP status: 429.\n` +
  "Upstream code: responseTooManyFailedAttempts.\nFailure reference: turn-7f3a";
const evidence = { version: 1, category: "http", httpStatuses: [429], codes: ["responseTooManyFailedAttempts"], requestIds: [],
  websocketCloseCodes: [], exitCodes: [] };
const FAILURE = { messageId: "failure", channelId: CHANNEL.id, sequence: 2, sentAt: E2E_NOW, body: RATE_LIMITED,
  from: { kind: "agent", identityId: "agent:channel-general:1", agentId: "channel-general:1", userId: "e2e-user", email: "",
    label: "codex", agentName: "codex", instanceId: "channel-general:1", channelInstanceId: "1", instanceLabel: "codex" },
  metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, xmatrixTurnFailure: true, xmatrixFailureEvidence: evidence } };

const QUOTA_ERROR = "You've hit your session limit · resets 2:50am (UTC)";
const USAGE_LIMIT = {
  ...FAILURE,
  body: `xMatrix could not complete this claude turn: ${QUOTA_ERROR}\n` +
    "Failure category: provider. HTTP status: not reported by the harness.\nFailure reference: claude-limit",
  from: { ...FAILURE.from, label: "claude", agentName: "claude", instanceLabel: "claude" },
  metadata: { ...FAILURE.metadata, xmatrixFailureEvidence: { ...evidence, category: "provider", httpStatuses: [], codes: [], usageLimit: {} } },
};

async function openFailedTurn(page: Parameters<typeof openWorkspaceWithStubs>[0], failure: typeof FAILURE | typeof USAGE_LIMIT = FAILURE) {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, { messages: [ASK, failure], hasMore: false });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
}

const NO_STATUS_ERROR = "error_during_execution: [ede_diagnostic] result_type=user last_content_type=n/a stop_reason=tool_use";
const NO_STATUS = `xMatrix could not complete this claude turn: ${NO_STATUS_ERROR}\nFailure category: provider. HTTP status: not reported by the harness.\n` +
  "Failure reference: 3caa938aaca895a7fa3a91aeb98eb13fa3ab2db9bd868337dd7186877a52444c";
const noStatusEvidence = { version: 1, category: "provider", httpStatuses: [], codes: [], requestIds: [],
  websocketCloseCodes: [], exitCodes: [] };
const AGENT = { kind: "agent" as const, identityId: "agent:channel-general:1", agentId: "channel-general:1", userId: "e2e-user", email: "",
  label: "codex", agentName: "codex", instanceId: "channel-general:1", channelInstanceId: "1", instanceLabel: "codex" };

test("a turn with no provider status says it stopped and how to continue", async ({ page }) => {
  const channel = { ...CHANNEL, messageCount: 2, lastMessageSequence: 2 };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
    messages: [ASK, { ...FAILURE, body: NO_STATUS, from: { ...AGENT, label: "claude", agentName: "claude", instanceLabel: "claude:1" },
      metadata: { ...FAILURE.metadata, xmatrixFailureEvidence: noStatusEvidence } }],
    hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const card = page.getByRole("group", { name: NO_STATUS_ERROR, exact: true });
  await expect(card.getByRole("heading", { name: NO_STATUS_ERROR, exact: true })).toBeVisible();
  await expect(card.getByText("To continue", { exact: true })).toBeVisible();
  await expect(card.getByText("Reply to it to continue.", { exact: true })).toBeVisible();
  await expect(card.getByText("Failure reference:", { exact: false })).toBeHidden();
  const report = card.getByRole("button", { name: "Report to xMatrix" });
  await expectBorderlessPaperButton(report);
  await expect(report.locator("svg")).toHaveCount(0);
});

test("a later message from the same agent filters the recovered turn-failure tombstone out of the document", async ({ page }) => {
  const channel = { ...CHANNEL, messageCount: 3, lastMessageSequence: 3 };
  const followed = { messageId: "followed", channelId: CHANNEL.id, sequence: 3, sentAt: "2026-07-01T00:01:00.000Z",
    body: "Picked the dry run up again.", from: AGENT };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
    messages: [ASK, FAILURE, followed], hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await expect(page.locator(".app-message-timeline").getByText("Picked the dry run up again.", { exact: true })).toBeVisible({ timeout: 20_000 });
  const card = page.getByRole("group", { name: RATE_LIMIT_ERROR, exact: true });
  await expect(card).toHaveCount(0);
  await expect(page.getByText("To fix it", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Wait a few minutes", { exact: false })).toHaveCount(0);
});

test("a rate-limited turn says so and what to do, with the diagnostics folded away", async ({ page }) => {
  await openFailedTurn(page);
  const card = page.getByRole("group", { name: RATE_LIMIT_ERROR, exact: true });
  await expect(card).toContainText("Wait a few minutes, then reply to it to continue.", { timeout: 20_000 });
  await expect(card.getByRole("heading", { name: RATE_LIMIT_ERROR, exact: true })).toBeVisible();
  await expect(card.getByText("Failure reference: turn-7f3a", { exact: false })).toBeHidden();
  // Upstream rate limits keep "Report to xMatrix" as a quiet footer link beside Details with no icon.
  const report = card.getByRole("button", { name: "Report to xMatrix" });
  await expect(report).toBeVisible();
  await expect(report.locator("svg")).toHaveCount(0);
  await expect(report).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.screenshot({ path: test.info().outputPath("turn-failure-after.png") });
  await card.getByText("Details", { exact: true }).click();
  await expect(card.getByText("Failure reference: turn-7f3a", { exact: false })).toBeVisible();
});

test("a used-up Claude quota shows the original reset hint with no immediate-retry advice", async ({ page }) => {
  await openFailedTurn(page, USAGE_LIMIT);
  const card = page.getByRole("group", { name: QUOTA_ERROR, exact: true });
  await expect(card).toContainText("Wait for the provider quota to reset");
  await expect(card.getByRole("heading", { name: QUOTA_ERROR, exact: true })).toBeVisible();
  await expect(card).not.toContainText("Reply to it to try again.");
  await expect(card.getByText("Failure reference: claude-limit", { exact: false })).toBeHidden();
  await page.screenshot({ path: test.info().outputPath("claude-usage-limit-en.png") });
});

test("an unclassified older notice still exposes its actual cause before opening Details", async ({ page }) => {
  const failure = { ...FAILURE, body: "xMatrix could not complete this claude turn: error_during_execution: upstream ended the response\n" +
    "Failure category: provider. HTTP status: not reported by the harness.\nFailure reference: unknown-error",
    metadata: { ...FAILURE.metadata, xmatrixFailureEvidence: { ...evidence, category: "provider", httpStatuses: [], codes: ["upstream_failure"] } } };
  await openFailedTurn(page, failure);
  const card = page.getByRole("group", { name: "error_during_execution: upstream ended the response", exact: true });
  await expect(card.getByRole("heading", { name: "error_during_execution: upstream ended the response", exact: true })).toBeVisible();
  await expect(card.getByText("Failure reference: unknown-error", { exact: false })).toBeHidden();
});

test.describe("for a Chinese reader", () => {
  test.use({ locale: "zh-CN" });
  test("a rate-limited turn is explained in Chinese", async ({ page }) => {
    await openFailedTurn(page);
    await expect(page.getByRole("group", { name: RATE_LIMIT_ERROR, exact: true })).toContainText("等几分钟", { timeout: 20_000 });
    await page.screenshot({ path: test.info().outputPath("turn-failure-after-zh.png") });
  });
  test("a used-up quota and a structured UTC reset are explained in Chinese", async ({ page }) => {
    await openFailedTurn(page, { ...USAGE_LIMIT, metadata: { ...USAGE_LIMIT.metadata,
      xmatrixFailureEvidence: { ...USAGE_LIMIT.metadata.xmatrixFailureEvidence, usageLimit: { resetsAt: "2026-10-27T02:50:00Z" } } } });
    const card = page.getByRole("group", { name: QUOTA_ERROR, exact: true });
    await expect(card).toContainText("等服务商额度重置后");
    await expect(card.getByRole("heading", { name: QUOTA_ERROR, exact: true })).toBeVisible();
    await expect(card.getByText("额度重置时间：", { exact: false })).toContainText("02:50 UTC");
    await page.screenshot({ path: test.info().outputPath("claude-usage-limit-zh.png") });
  });

  test("a turn with no provider status is explained in Chinese, and disappears after the agent continues", async ({ page }) => {
    const channel = { ...CHANNEL, messageCount: 2, lastMessageSequence: 2 };
    const agent = { ...AGENT, label: "claude", agentName: "claude", instanceLabel: "claude:1" };
    const noStatusFailure = {
      ...FAILURE,
      body: NO_STATUS,
      from: agent,
      metadata: { ...FAILURE.metadata, xmatrixFailureEvidence: noStatusEvidence },
    };
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
      messages: [ASK, noStatusFailure],
      hasMore: false,
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
    const card = page.getByRole("group", { name: NO_STATUS_ERROR, exact: true });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.getByText("接着做", { exact: true })).toBeVisible();

    // Once the same Agent posts a later message, the recovered transient tombstone is filtered out.
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
      messages: [ASK, noStatusFailure, {
        messageId: "followed", channelId: CHANNEL.id, sequence: 3, sentAt: "2026-07-01T00:01:00.000Z",
        body: "预检已经接上了。", from: agent,
      }],
      hasMore: false,
    });
    await page.reload();
    await expect(page.locator(".app-message-timeline").getByText("预检已经接上了。", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(card).toHaveCount(0);
    await expect(page.getByText("怎么修复", { exact: true })).toHaveCount(0);
    await expect(page.getByText("接着做", { exact: true })).toHaveCount(0);
  });
});

test.describe("stalled-turn live-document presentation", () => {
  const STALLED_FROM = {
    ...E2E_USER_SENDER,
    identityId: "user:e2e-user",
    label: "xMatrix",
    name: "xMatrix",
  };
  const makeStalledMsg = (seq: number, instanceId = "channel-general:3") => ({
    messageId: `stalled-${seq}`,
    channelId: CHANNEL.id,
    sequence: seq,
    sentAt: `2026-07-01T00:0${seq}:00.000Z`,
    body: `@antigravity:3 has shown no progress on this for ${seq * 5} minutes. It may be stuck: wait for it, stop it from the Collaborators panel or by removing its declaration, or ask another Agent.`,
    from: STALLED_FROM,
    metadata: {
      xmatrixProvenance: "system_fact",
      xmatrixSystemNotice: true,
      source: "turn_stalled",
      instanceId,
    },
  });

  async function openStalledConversation(
    page: Parameters<typeof openWorkspaceWithStubs>[0],
    instances: Record<string, unknown>[],
  ) {
    const memberPresence = instances.length > 0
      ? { "agent:antigravity": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent" as const, label: "antigravity", instances } }
      : {};
    const stalledChannel = { ...CHANNEL, messageCount: 4, lastMessageSequence: 4, memberPresence };
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [stalledChannel] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
      messages: [ASK, makeStalledMsg(2), makeStalledMsg(3), makeStalledMsg(4)],
      hasMore: false,
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  }

  test("three stacked active stalled notices fold into one compact rounded warm-paper slip with direct Stop and folded guidance", async ({ page }) => {
    await openStalledConversation(page, [
      {
        id: "channel-general:3",
        channelInstanceId: "3",
        label: "antigravity:3",
        connectedAt: E2E_NOW,
        lastSeenAt: E2E_NOW,
        status: "busy",
        runtimeState: { status: "running", issue: { kind: "stalled", sinceMillis: Date.now() - 10 * 60_000 } },
      },
    ]);

    const cards = page.locator(".app-problem-card");
    await expect(cards).toHaveCount(1, { timeout: 20_000 });
    const card = cards.first();
    await expect(card).toHaveAttribute("data-problem-tone", "attention");
    await expect(card).toHaveCSS("border-radius", "10px");
    await expect(card).toHaveCSS("box-shadow", "none");
    await expect(card.locator("[data-stalled-count='3']")).toHaveText("×3");
    await expect(card.getByRole("button", { name: "Stop" })).toBeVisible();
    // Boilerplate guidance steps are folded under Details, keeping the slip compact.
    await expect(card.getByText("Wait a little longer", { exact: false })).toBeHidden();
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeLessThan(150);
    await page.screenshot({ path: test.info().outputPath("stalled-turn-active-folded.png") });

    await card.getByText("Details", { exact: true }).click();
    await expect(card.getByText("Wait a little longer", { exact: false })).toBeVisible();
    await expect(card.getByText("3 recorded stall notices", { exact: true })).toBeVisible();
  });

  test("historical stalled notices whose instance is no longer stalled collapse into a single quiet trajectory line", async ({ page }) => {
    await openStalledConversation(page, []);

    const fold = page.locator("[data-stalled-fold='settled']");
    await expect(fold).toHaveCount(1, { timeout: 20_000 });
    await expect(fold).toContainText("×3");
    await expect(fold).toContainText("ended");
    await expect(fold.locator(".app-problem-card")).toBeHidden();
    const box = await fold.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeLessThan(48);
    await page.screenshot({ path: test.info().outputPath("stalled-turn-settled-fold.png") });

    await fold.locator("summary").first().click();
    await expect(fold.locator(".app-problem-card")).toBeVisible();
  });
});

test("a repeated failure keeps one visible slip, its original anchor and the diagnostics under Details", async ({ page }) => {
  const channel = { ...CHANNEL, messageCount: 4, lastMessageSequence: 4 };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`, {
    messages: [ASK, FAILURE, { ...ASK, messageId: "more", sequence: 3, body: "Keep this comment visible" },
      { ...FAILURE, messageId: "again", sequence: 4, body: RATE_LIMITED.replace("turn-7f3a", "turn-7f3b"),
        commandResult: { problem: { count: 3, references: ["turn-7f3c", "turn-7f3d"] } } }],
    hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const card = page.getByRole("group", { name: RATE_LIMIT_ERROR, exact: true });
  await expect(card).toHaveCount(1);
  await expect(card.getByText("×4", { exact: true })).toBeVisible();
  await expect(page.locator(".app-message-timeline").getByText("Keep this comment visible")).toBeVisible();
  await expect(card.getByText(/turn-7f3a/)).toBeHidden();
  await card.locator("summary").click();
  for (const ref of ["turn-7f3a", "turn-7f3b", "turn-7f3d"]) await expect(card.getByText(new RegExp(ref))).toBeVisible();
});
