import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, E2E_MOBILE_CONTEXT, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";

test.use({ ...E2E_MOBILE_CONTEXT });

test("mobile document channel: idle hides run bar, generous margins, working cursor bar/sheet, off-viewport counters, inline provenance & Write Here", async ({ page }, testInfo) => {
  const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
  // Start both instances idle ("online") so Step 1 verifies the idle zero-pixel Run status bar rule.
  for (const agent of space.agents) {
    agent.status = "online";
    for (const inst of agent.instances) inst.status = "online";
  }
  for (const ch of space.channels) {
    for (const entry of Object.values(ch.memberPresence)) {
      entry.status = "online";
      for (const inst of entry.instances) inst.status = "online";
    }
  }
  const editorInstanceId = space.agents[0]!.instances[0]!.id;
  const waiterInstanceId = space.agents[1]!.instances[0]!.id;

  const history = channelHistory(24, "block", (row) => (
    `Section ${row}: Warm-paper document block verifying generous mobile margins, working cursors, and block placement.`
  ));
  const topOldId = history[2]!.messageId;
  const bottomId = history[history.length - 1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Section 24:", {
    routeSocket: (target, onFrame) => routeHumanSocket(target, (frame: HumanSocketFrame, reply, connection) => {
      onFrame(frame, reply, connection);
    }),
    fixtures: async () => {
      await fixtureJson(page, "send-under", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`, {
        message: {
          messageId: "sent-mobile-under-1",
          channelId: E2E_CHANNEL.id,
          sequence: history.length + 1,
          body: "Follow-up placed directly under section 3",
          parentMessageId: topOldId,
          sentAt: new Date().toISOString(),
          from: { kind: "user", identityId: "user:e2e-user", userId: "e2e-user", email: "e2e@example.test", label: "Daniel" },
        },
      }, { method: "POST" });
    },
  });

  // 1. Idle state: top Run status bar is completely hidden (0px) and message rows have generous ~30px side margins.
  await expect(page.getByTestId("mobile-run-status-bar")).toHaveCount(0);
  const bottomRow = page.locator(`[id="message:${bottomId}"]`);
  await expect(bottomRow).toBeVisible();
  const rowMetrics = await bottomRow.locator(".app-message-row").evaluate((el) => {
    const cs = getComputedStyle(el);
    return { pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight) };
  });
  expect(rowMetrics.pl).toBeGreaterThanOrEqual(26);
  expect(rowMetrics.pr).toBeGreaterThanOrEqual(26);
  await page.screenshot({ path: testInfo.outputPath("mobile-01-idle.png") });

  const emitCursor = (idx: number, blockId: string, verb: string, object: string, ageMs: number, waitingOnViewer = false) => {
    const inst = space.agents[idx]!.instances[0]!;
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: inst.id, name: inst.label },
        blockId,
        verb,
        object,
        ...(waitingOnViewer ? { waitingOn: { kind: "user", id: "e2e-user" } } : {}),
        since: Date.now() - ageMs,
      },
    });
  };

  // 2. Active working agent off-viewport above + another agent waiting on viewer at bottom:
  //    top Run bar appears in brass priority ("1 waiting · +1"), viewport does NOT auto-jump.
  emitCursor(0, topOldId, "editing", "工作光标", 18_000);
  emitCursor(1, bottomId, "waiting", "批准发布", 45_000, true);

  const runBar = page.getByTestId("mobile-run-status-bar");
  await expect(runBar).toBeVisible();
  await expect(runBar).toHaveAttribute("data-attention", "true");
  await expect(runBar).toContainText("1 waiting · +1");
  await expect(runBar).toContainText("在等你 · 批准发布");

  // Thin working cursor line on bottom block is inset from the left screen edge (never hugging x=0).
  const cursorLineBox = await bottomRow.locator("[data-working-cursor-line]").boundingBox();
  expect(cursorLineBox).not.toBeNull();
  expect(cursorLineBox!.x).toBeGreaterThanOrEqual(14);

  // Off-viewport counter appears above without auto-jumping the reader.
  const aboveCounter = page.getByTestId("working-cursor-edge-above");
  await expect(aboveCounter).toBeVisible();
  await expect(aboveCounter).toContainText("上面 1 块在变");
  await page.screenshot({ path: testInfo.outputPath("mobile-02-active-waiting.png") });

  // 3. Tapping the top Run status bar opens the full-screen Runs view with shared WorkingCursorRow + controls.
  await runBar.tap();
  const runsDialog = page.getByRole("dialog", { name: "Runs" });
  await expect(runsDialog).toBeVisible();
  await expect(runsDialog.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${editorInstanceId}"]`)).toBeVisible();
  await expect(runsDialog.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${waiterInstanceId}"]`)).toHaveAttribute("data-waiting-on-viewer", "true");
  await page.screenshot({ path: testInfo.outputPath("mobile-03-runs-fullscreen.png") });

  // Tapping an agent's WorkingCursorRow inside Runs jumps to that block and automatically dismisses the sheet.
  await runsDialog.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${editorInstanceId}"] [data-working-cursor-jump]`).tap();
  await expect(runsDialog).toHaveCount(0);
  const topOldRow = page.locator(`[id="message:${topOldId}"]`);
  await expect(topOldRow).toBeVisible();
  await expect(topOldRow).toHaveAttribute("data-working-cursor-active", "true");
  await expect(page.getByTestId("working-cursor-edge-below")).toContainText("下面 1 块在变");

  // 4. Tapping a block opens inline provenance (author + UTC offset timestamp) and primary "Write here" action.
  await topOldRow.locator(".rich-message").tap();
  const inlineToolbar = topOldRow.getByRole("toolbar", { name: "Message actions" });
  await expect(inlineToolbar).toBeVisible();
  const provenance = inlineToolbar.getByTestId("mobile-block-provenance");
  await expect(provenance).toBeVisible();
  await expect(provenance).toContainText("UTC");
  await expect(provenance.locator(".identity-avatar, img, svg")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("mobile-04-inline-provenance.png") });

  // 5. Tapping "Write here" anchors the bottom composer to that block with compact drop banner,
  //    sends `underMessageId`, and auto-resets back to tail draft after send.
  await inlineToolbar.getByRole("button", { name: "Write here" }).tap();
  const targetBanner = page.getByTestId("composer-write-under-banner");
  await expect(targetBanner).toBeVisible();
  await expect(targetBanner).toHaveAttribute("data-target-message-id", topOldId);
  await expect(topOldRow).toHaveAttribute("data-mobile-write-target", "true");
  await page.screenshot({ path: testInfo.outputPath("mobile-05-write-here-anchored.png") });

  const composer = page.getByRole("textbox", { name: "Message composer" });
  await composer.fill("Follow-up placed directly under section 3");
  await page.getByRole("button", { name: "Send" }).tap();

  await expect.poll(async () => (await fixtureRequestBodies(page, "send-under")).length).toBe(1);
  const [sentPayload] = await fixtureRequestBodies(page, "send-under") as Array<{
    body?: string;
    underMessageId?: string;
    replyToMessageId?: string;
  }>;
  expect(sentPayload).toMatchObject({
    body: "Follow-up placed directly under section 3",
    underMessageId: topOldId,
  });
  expect(sentPayload.replyToMessageId).toBeUndefined();
  // Decision #3: automatically returns to tail draft after sending.
  await expect(targetBanner).toHaveCount(0);
  await expect(page.locator("[data-mobile-write-target='true']")).toHaveCount(0);
});
