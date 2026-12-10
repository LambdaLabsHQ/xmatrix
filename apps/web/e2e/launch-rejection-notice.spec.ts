import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, fixtureJson,
  openWorkspaceWithStubs,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);
const CHANNEL = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, updatedAt: E2E_NOW };
const SUMMON = { messageId: "summon", channelId: CHANNEL.id, sequence: 1, body: "@antigravity finish the annual goals", sentAt: E2E_NOW,
  from: { ...E2E_USER_SENDER, identityId: "user:e2e-user" } };
const BODY = "Agent launch failed: This summon's setup changed while an earlier start for the same message was still preparing, so no new Agent was started. Send the message again with the setup you want. No launch was allocated. (registration_launch_changed)";
const NOTICE = { messageId: "notice", channelId: CHANNEL.id, sequence: 2, sentAt: E2E_NOW, body: BODY,
  from: { kind: "user", identityId: "user:e2e-user", userId: "e2e-user", email: "e2e@xmatrix.test", label: "xMatrix",
    name: "xMatrix", avatarUrl: "/brand/xmatrix-management-icon.png" },
  metadata: { kind: "xmatrix.launch-rejection.v1", code: "registration_launch_changed",
    sourceMention: "@antigravity", sourceMessageId: "summon",
    xmatrixSystemNotice: true, xmatrixProvenance: "system_fact" } };
const REJECTION = { invocationId: "routing-preflight:summon:0", channelId: CHANNEL.id, sourceMessageId: "summon",
  sourceMention: "@antigravity", targetRef: "antigravity", code: "registration_launch_changed",
  message: BODY.replace(/^Agent launch failed: /u, "").replace(/ \(registration_launch_changed\)$/u, ""),
  rejectedAt: E2E_NOW, evidenceExpiresAt: E2E_NOW };

async function openChangedSummon(page: Parameters<typeof openWorkspaceWithStubs>[0], notice = NOTICE) {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`,
    { messages: [SUMMON, notice], hasMore: false });
  await fixtureJson(page, "invocations", `**/api/xmatrix/channels/${CHANNEL.id}/agent-launches/query`,
    { launches: [], rejections: [REJECTION], continuations: [] });
  await fixtureJson(page, "launch-anyway", `**/api/xmatrix/channels/${CHANNEL.id}/messages/summon/launch-anyway`,
    { launchIds: ["launch-again"] }, { method: "POST" });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
}

test("a launch rejection whose setup changed mid-flight is a problem card, not the Hub English wall", async ({ page }) => {
  await openChangedSummon(page);
  const card = page.getByRole("group", { name: "This summon's setup changed while it was starting" });
  await expect(card).toContainText("no new Agent was started", { timeout: 20_000 });
  await expect(card).toContainText("Send the message again with the setup you want now.");
  await expect(card).toContainText("Error code: registration_launch_changed");
  await expect(page.locator('[id="message:notice"]')).not.toContainText("couldn't start");
  await expect(card).toHaveCSS("border-radius", "10px");
  await expect(card).toHaveCSS("box-shadow", "none");
  await page.screenshot({ path: test.info().outputPath("launch-rejection-changed.png") });
  await card.getByRole("button", { name: "Send again" }).click();
  await expect(card).toContainText("Your message went to it again.");
});

test("an older Hub notice without structured kind still becomes a problem card", async ({ page }) => {
  await openChangedSummon(page, {
    ...NOTICE,
    metadata: { xmatrixSystemNotice: true, xmatrixProvenance: "system_fact", sourceMessageId: "summon" },
  });
  await expect(page.getByRole("group", { name: "This summon's setup changed while it was starting" }))
    .toContainText("Send the message again", { timeout: 20_000 });
});

test("an edited block keeps its succeeded launch chip and binds a single rejection only to the failed summon", async ({ page }) => {
  const editedSummon = {
    ...SUMMON,
    body: "First paragraph @antigravity\n\nSecond paragraph @antigravity",
    editedAt: E2E_NOW,
    entityVersion: 2,
  };
  const succeededLaunch = {
    launchId: "launch:first",
    channelId: CHANNEL.id,
    sourceMessageId: "summon",
    targetName: "antigravity",
    targetHarness: "antigravity",
    launchKind: "message",
    sourceMention: "@antigravity",
    runId: `${CHANNEL.id}:1#1`,
    instanceId: `${CHANNEL.id}:1`,
    state: "connected",
    attempt: 0,
    retryable: false,
    createdAt: E2E_NOW,
    updatedAt: E2E_NOW,
    activity: {
      runStatus: "running",
      instanceStatus: "online",
      hostName: "workstation-1",
      phase: "turn_running",
      updatedAt: E2E_NOW,
      observedAt: E2E_NOW,
      evidenceStale: false,
    },
  };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [CHANNEL] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${CHANNEL.id}/history**`,
    { messages: [editedSummon, NOTICE], hasMore: false });
  await fixtureJson(page, "invocations", `**/api/xmatrix/channels/${CHANNEL.id}/agent-launches/query`,
    { launches: [succeededLaunch], rejections: [REJECTION], continuations: [] });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

  const block = page.locator('[id="message:summon"]');
  const chips = block.getByRole("button", { name: /@antigravity/u });
  await expect(chips).toHaveCount(2, { timeout: 20_000 });
  await expect(chips.nth(0)).toContainText("Started");
  await expect(chips.nth(0)).not.toContainText("Failed");
  await expect(chips.nth(1)).toContainText("Failed");
});

test.describe("Chinese launch rejection card", () => {
  test.use({ locale: "zh-CN" });
  test("translates title, steps, details, and resend button", async ({ page }) => {
    await openChangedSummon(page);
    const card = page.getByRole("group", { name: "这次召唤的配置和正在启动的那次不一致" });
    await expect(card).toContainText("错误码：registration_launch_changed", { timeout: 20_000 });
    await expect(card.getByRole("button", { name: "重新发送" })).toBeVisible();
    await expect(card).toContainText("没有再启动新的 Agent");
    await expect(card).toContainText("怎么修复");
    await page.screenshot({ path: test.info().outputPath("launch-rejection-changed-zh.png") });
  });
});
