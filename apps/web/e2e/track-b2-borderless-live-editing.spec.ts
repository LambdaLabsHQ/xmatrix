import { expect, test } from "./fixtures";
import { fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import {
  E2E_CHANNEL,
  E2E_MOBILE_CONTEXT,
  FIXTURE_AGENT_REGISTRATION,
  routeHumanSocket,
  type HumanSocketFrame,
} from "./workspace-fixtures";

type TrackB2Frame = HumanSocketFrame & {
  device?: { capabilities?: string[] };
  draft?: {
    draftId?: string;
    mode?: "edit" | "insert";
    blockId?: string;
    afterBlockId?: string;
    body?: string;
    caretOffset?: number;
    selectionStart?: number;
    selectionEnd?: number;
    active?: boolean;
  };
};

test.describe("Track B2 desktop borderless live editing", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1280 } });

  test("clicks Agent block with 0px jump, streams live_block_draft_v1, auto-commits after 1.5s pause with notifyAgents, inserts via gap, and renders remote live drafts", async ({ page }) => {
    const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
    const agent = space.agents[0]!.instances[0]!;
    const sent: TrackB2Frame[] = [];
    const rawHistory = channelHistory(3, "b2", (row) => (
      row === 1
        ? "这是人类写的第一段背景说明，支持跨块上下移动和实时协同选区。"
        : row === 2
          ? "这是第二段远端协作者即将原地直编的正文段落，包含关键结论与方案对比。"
          : "Agent 撰写的第三段分析：点击这里可以直接原地编辑，零弹窗零保存键。"
    ));
    const history = [
      rawHistory[0]!,
      rawHistory[1]!,
      {
        ...rawHistory[2]!,
        messageId: "b2-agent-block",
        from: {
          kind: "agent" as const,
          label: space.agents[0]!.name,
          userId: "e2e-user",
          email: space.agents[0]!.email,
          identityId: space.agents[0]!.id,
          instanceId: agent.id,
          channelInstanceId: "1",
          instanceLabel: agent.label,
          registration: FIXTURE_AGENT_REGISTRATION,
        },
      },
    ];
    const secondBlockId = history[1]!.messageId;

    const send = await openWorkingAgentsSpace(page, space, history, "Agent 撰写的第三段分析", {
      routeSocket: (target, onFrame) => routeHumanSocket(target, (frame, reply, connection) => {
        sent.push(frame as TrackB2Frame);
        onFrame(frame, reply, connection);
      }),
      fixtures: async () => {
        await fixtureRule(page, {
          id: "track-b2-patch-agent-block",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/b2-agent-block`,
          method: "PATCH",
          responder: {
            kind: "json",
            json: {
              message: {
                ...history[2],
                body: "Agent 撰写的第三段分析：点击这里可以直接原地编辑（人已直接补充），零弹窗零保存键。",
                editedAt: new Date().toISOString(),
              },
            },
          },
        });
        await fixtureRule(page, {
          id: "track-b2-post-gap-insert",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`,
          method: "POST",
          responder: {
            kind: "json",
            status: 201,
            json: {
              message: {
                messageId: "b2-inserted-1",
                channelId: E2E_CHANNEL.id,
                sequence: 4,
                body: "在块间隙直插新段",
                afterMessageId: "b2-agent-block",
                from: history[0]!.from,
                sentAt: new Date().toISOString(),
                reactions: [],
                annotations: [],
                attachments: [],
              },
            },
          },
        });
      },
    });

    // 1. WS handshake advertises `live_block_draft_v1`.
    const connectCaps = sent.find((frame) => frame.type === "human_connect")?.device?.capabilities ?? [];
    expect(connectCaps).toContain("live_block_draft_v1");

    // 2. Click directly into the Agent-authored block — opens borderless ProseMirror editor with ~0px height jump.
    const agentRow = page.locator('[id="message:b2-agent-block"]');
    const proseBoxBefore = (await agentRow.locator(".rich-message").boundingBox())!;
    await agentRow.locator(".rich-message").click({ position: { x: 120, y: 12 } });

    const liveEditor = agentRow.locator('[data-live-block-editor="edit"]');
    await expect(liveEditor).toBeVisible();
    await expect(agentRow.locator("textarea")).toHaveCount(0);
    await expect(agentRow.getByRole("button", { name: "Save" })).toHaveCount(0);

    const editorBox = (await liveEditor.boundingBox())!;
    expect(Math.abs(editorBox.height - proseBoxBefore.height)).toBeLessThanOrEqual(4);

    // 3. Type into the Agent block -> streams `user_live_block_draft` with valid offsets, then auto-commits after 1.5s pause with `notifyAgents: true`.
    await page.keyboard.type("（人已直接补充）");
    await expect.poll(() => sent.some((frame) => (
      frame.type === "user_live_block_draft"
      && frame.draft?.mode === "edit"
      && frame.draft?.blockId === "b2-agent-block"
      && frame.draft?.active === true
      && frame.draft?.body?.includes("（人已直接补充）")
    ))).toBe(true);

    // Pause ~1.5s -> automatic PATCH with `notifyAgents: true` (no Save button clicked!).
    await expect.poll(async () => (await fixtureRequestBodies(page, "track-b2-patch-agent-block")).length, {
      timeout: 5_000,
    }).toBeGreaterThanOrEqual(1);
    const patchBody = (await fixtureRequestBodies(page, "track-b2-patch-agent-block"))[0] as Record<string, unknown>;
    expect(patchBody.notifyAgents).toBe(true);
    expect(String(patchBody.body)).toContain("（人已直接补充）");

    // 4. Remote collaborator Bob live-edits `secondBlockId` (with selection highlight) AND live-inserts a new block after `secondBlockId`.
    const remoteBody = "这是第二段远端协作者正在实时改写的正文段落，选中关键结论高亮中。";
    const selText = "选中关键结论高亮中";
    const selStart = remoteBody.indexOf(selText);
    const selEnd = selStart + selText.length;

    const sendBobDraft = (draft: Record<string, unknown>) => send({
      type: "channel_live_block_draft",
      channelId: E2E_CHANNEL.id,
      draft: {
        active: true,
        actor: { kind: "user", id: "user-bob", name: "Bob" },
        updatedAt: Date.now(),
        expiresAt: Date.now() + 15_000,
        ...draft,
      },
    });
    sendBobDraft({
      draftId: "bob-edit-1",
      mode: "edit",
      blockId: secondBlockId,
      body: remoteBody,
      caretOffset: selEnd,
      selectionStart: selStart,
      selectionEnd: selEnd,
    });
    const remoteInsertText = "Bob 正在块间隙实时插入的新段落…";
    sendBobDraft({
      draftId: "bob-insert-1",
      mode: "insert",
      afterBlockId: secondBlockId,
      body: remoteInsertText,
      caretOffset: remoteInsertText.length,
    });

    const secondRow = page.locator(`[id="message:${secondBlockId}"]`);
    await expect(secondRow).toContainText("正在实时改写的正文段落");
    await expect(secondRow.locator('[data-collaborative-selection="true"]')).toHaveText(selText);
    await expect(secondRow.locator('[data-working-cursor-flag="true"]').first()).toContainText("Bob");

    const remoteInsertBlock = page.locator('[data-remote-live-insert-draft="bob-insert-1"]');
    await expect(remoteInsertBlock).toBeVisible();
    await expect(remoteInsertBlock).toContainText("Bob 正在块间隙实时插入的新段落…");
    await expect(remoteInsertBlock.locator('[data-working-cursor-flag="true"]')).toContainText("Bob");

    if (process.env.TRACK_B2_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.TRACK_B2_SCREENSHOT_DIR}/track-b2-desktop-1280.png` });
    }

    // 5. Click gap after Agent block -> opens borderless insert editor, supports `@` mention menu, commits via `⌘/Ctrl+Enter` with `afterMessageId`.
    await page.locator('[data-block-gap-after="b2-agent-block"]').click();
    const insertEditor = page.locator('[data-live-block-editor="insert"]');
    await expect(insertEditor).toBeVisible();
    await page.keyboard.type("在块间隙直插新段 @");
    await expect(page.getByTestId("live-block-mention-menu")).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ControlOrMeta+Enter");

    await expect.poll(async () => (await fixtureRequestBodies(page, "track-b2-post-gap-insert")).length, {
      timeout: 5_000,
    }).toBeGreaterThanOrEqual(1);
    const postBody = (await fixtureRequestBodies(page, "track-b2-post-gap-insert"))[0] as Record<string, unknown>;
    expect(postBody.afterMessageId).toBe("b2-agent-block");
    expect(String(postBody.body)).toContain("在块间隙直插新段 @");
  });
});

test.describe("Track B2 mobile anti-accidental-keyboard guard", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("single tap opens mobile provenance/actions without keyboard; tapping Edit enters borderless inline editor cleanly at 390px", async ({ page }) => {
    const space = workingAgentsSpace(1, "live", { focusedInstances: 1 });
    const history = channelHistory(2, "mob", (row) => (
      row === 1
        ? "移动端第一段：单点绝不误弹键盘，仍弹出来历与操作条。"
        : "移动端第二段：点击操作条里的 Edit 或双击才进入无边框编辑。"
    ));
    const targetId = history[1]!.messageId;

    await openWorkingAgentsSpace(page, space, history, "移动端第二段");
    const row = page.locator(`[id="message:${targetId}"]`);

    // Single tap opens mobile actions/provenance, NEVER opens the inline ProseMirror editor.
    await row.locator(".rich-message").click();
    await expect(row.getByTestId("mobile-block-provenance")).toBeVisible();
    await expect(row.locator('[data-live-block-editor]')).toHaveCount(0);

    // Tapping Edit in the mobile action bar enters borderless inline editing with zero horizontal overflow.
    await row.getByRole("button", { name: "Edit" }).click();
    await expect(row.locator('[data-live-block-editor="edit"]')).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    if (process.env.TRACK_B2_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.TRACK_B2_SCREENSHOT_DIR}/track-b2-mobile-390.png` });
    }
  });
});
