import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  FIXTURE_AGENT_REGISTRATION,
  installWorkspaceStubs,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 });

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 21, minute)).toISOString();

const agentSender = {
  kind: "agent" as const,
  identityId: "agent:antigravity",
  agentId: "agent:antigravity",
  agentName: "antigravity",
  label: "antigravity:6",
  instanceId: "instance-agy-6",
  channelInstanceId: "6",
  instanceLabel: "antigravity:6",
  userId: "e2e-user",
  email: "",
};

test("unified live-document flow has no mode toggle, drops left avatars and desktop bottom capsules, folds prompt provenance in place, and supports inline block REPL", async ({ page }, testInfo) => {
  const waitingSince = Date.now() - 2 * 60_000 - 10_000;
  const channel = {
    ...E2E_CHANNEL,
    name: "from-flow-to-crystal",
    messageCount: 4,
    lastMessageSequence: 4,
    updatedAt: at(5),
    memberPresence: {
      "agent:antigravity": {
        registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "antigravity" },
        kind: "agent",
        status: "busy",
        label: "antigravity",
        instances: [
          {
            id: "instance-agy-6",
            channelInstanceId: "6",
            label: "antigravity:6",
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
            status: "busy",
            model: "gemini-4-carbon",
            effort: "high",
            gitBranch: "web-document-view-blocks",
            runtimeState: {
              status: "running",
              waiting: {
                kind: "background",
                label: "2 tasks",
                details: ["pnpm check:duplicates", "playwright test document-view.spec.ts"],
                sinceMillis: waitingSince,
              },
            },
          },
        ],
      },
    },
  };

  const history = [
    {
      messageId: "m-prompt-1",
      channelId: channel.id,
      sequence: 1,
      body: "把底部 Waiting 胶囊干掉，接手、reborn、stop 都移到右边面板，左侧大头像也全部干掉。",
      sentAt: at(1),
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-norn-2",
      channelId: channel.id,
      sequence: 2,
      body: "```norn\nafter(2026-12-01T22:31Z)->wait\nrun(@claude(~model=\"claude-fable-5-2\"), \"回到本频道一起协作并指导推进文档化改造\")->wait\n```",
      sentAt: at(2),
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-work-3",
      channelId: channel.id,
      sequence: 3,
      body: "Worked for 38s · 3 actions",
      sentAt: at(3),
      from: agentSender,
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt: at(2),
          endedAt: at(3),
          steps: [
            { tool: "Edit", detail: "channel-details-agents.tsx", at: at(2) },
            { tool: "Edit", detail: "document-view.ts", at: at(2) },
            { tool: "Bash", detail: "pnpm test", at: at(3) },
          ],
        },
      },
    },
    {
      messageId: "m-result-4",
      channelId: channel.id,
      sequence: 4,
      replyToMessageId: "m-prompt-1",
      body: "### 实时文档与右侧运行面板\n\n- **正文只留干净的块**：去掉左侧整列大头像、消息头和常驻底部聊天框，回答直接落回发起请求的位置。\n- **原请求退成来历**：点上方 `↳` 一行即可回看原始指令与工作步骤。\n- **右侧面板承载全部状态与控制**：Waiting 计时与详情、Locate、Handoff、Reborn、Stop 全部归入右栏。",
      sentAt: at(4),
      from: agentSender,
    },
  ];

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channel],
    registrations: [
      {
        key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "fixture-machine", harness: "claude" },
        machineName: "Fixture Machine",
        models: ["claude-fable-5-2"],
        modelCatalog: [{ model: "claude-fable-5-2", efforts: [{ value: "high" }] }],
      },
    ],
  });
  await fixtureJson(page, "doc-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages: history,
  });
  await fixtureJson(page, "doc-norn-program", "**/api/xmatrix/spaces/*/norn-programs/m-norn-2", { program: null });
  await fixtureJson(
    page,
    "doc-inline-send",
    new RegExp(`/api/xmatrix/channels/${channel.id}/messages$`, "u"),
    { message: { messageId: "m-sent-inline" } },
    { method: "POST" },
  );
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");

  // 1. Unified surface: NO document/conversation mode toggle button, no left-column message avatars, no desktop bottom capsules.
  await expect(page.locator('[data-action="document-view"]')).toHaveCount(0);
  await expect(page.locator(".app-message-timeline .message-author-avatar")).toHaveCount(0);
  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);

  // 2. Result m-result-4 moved above m-norn-2 (co-located at m-prompt-1), and m-prompt-1 retired into expandable provenance without author prefix.
  const resultRow = page.locator('[id="message:m-result-4"]');
  const nornRow = page.locator('[id="message:m-norn-2"]');
  await expect(resultRow).toBeVisible();
  await expect(nornRow).toBeVisible();
  const [resultBox, nornBox] = await Promise.all([resultRow.boundingBox(), nornRow.boundingBox()]);
  expect(resultBox!.y).toBeLessThan(nornBox!.y);

  const provenance = resultRow.locator('[data-document-provenance="m-prompt-1"]');
  await expect(provenance).toContainText("把底部 Waiting 胶囊干掉");
  await expect(provenance).not.toContainText(E2E_USER_SENDER.label);
  await expect(resultRow.getByRole("region", { name: "Original prompt" })).toHaveCount(0);

  // 3. Right rail hosts Waiting details + Locate / Handoff / Reborn / Stop controls.
  const rail = page.locator(".app-details");
  await expect(rail.locator('[data-waiting="background"]')).toContainText("2 tasks");
  await expect(rail.locator('[data-waiting="background"]')).toContainText("pnpm check:duplicates");
  const railToolbar = rail.getByRole("toolbar", { name: "Controls for antigravity:6" });
  await expect(railToolbar.getByRole("button", { name: "Locate antigravity:6" })).toBeVisible();
  await expect(railToolbar.getByRole("button", { name: "Hand off antigravity:6" })).toBeVisible();
  await expect(railToolbar.getByRole("button", { name: "Reborn antigravity:6" })).toBeVisible();
  await expect(railToolbar.getByRole("button", { name: "Stop antigravity:6" })).toBeVisible();

  // Capture clean resting unified document screenshot!
  await page.screenshot({ path: "/tmp/shot-unified-document-clean.png" });
  await page.screenshot({ path: testInfo.outputPath("unified-document-clean.png") });

  // Expand provenance and open an inline REPL buffer directly under the result block via Write at block (+).
  await provenance.getByRole("button").click();
  await expect(resultRow.getByRole("region", { name: "Original prompt" })).toBeVisible();

  await resultRow.hover();
  await resultRow.getByRole("button", { name: "Write at block" }).click();
  const inlineSlot = resultRow.locator('[data-document-inline-composer="m-result-4"]');
  await expect(inlineSlot).toBeVisible();
  const inlineEditor = inlineSlot.locator(".composer-textarea").first();
  await inlineEditor.fill("@claude 精简第二节措辞");

  // Capture expanded provenance + inline block REPL buffer screenshot!
  await page.screenshot({ path: "/tmp/shot-unified-document-inline-repl.png" });
  await page.screenshot({ path: testInfo.outputPath("unified-document-inline-repl.png") });

  await inlineEditor.press("Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "doc-inline-send")).map((b) => ({
    body: b.body,
    replyToMessageId: b.replyToMessageId,
  }))).toEqual([{
    body: "@claude 精简第二节措辞",
    replyToMessageId: "m-result-4",
  }]);
  await expect(inlineSlot).toHaveCount(0);

  // Clicking Handoff in the right rail populates the tail composer!
  await railToolbar.getByRole("button", { name: "Hand off antigravity:6" }).click();
  const tailComposer = page.locator(".app-composer .composer-textarea").first();
  await expect(tailComposer).toHaveText("@antigravity:6:handoff:@");
});
