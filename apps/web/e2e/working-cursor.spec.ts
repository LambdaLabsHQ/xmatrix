import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1360 } });

type ClientFrame = HumanSocketFrame & {
  device?: { capabilities?: string[] };
  presence?: { blockId?: string; verb?: string };
};

test("working cursor shows off-viewport edit counter, jumps to old block on click with thin side line, and highlights waitingOn viewer", async ({ page }, testInfo) => {
  const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
  const editorInstanceId = space.agents[0]!.instances[0]!.id;
  const waiterInstanceId = space.agents[1]!.instances[0]!.id;
  const sent: ClientFrame[] = [];
  const history = channelHistory(26, "block", (row) => (
    `Document section ${row}: detailed paragraph describing protocol invariants, block positioning, and live presence semantics across Channels and Pages.`
  ));
  const targetOldId = history[2]!.messageId; // 3rd block — scrolled far above bottom viewport
  const bottomId = history[history.length - 1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Document section 26:", {
    routeSocket: (target, onFrame) => routeHumanSocket(target, (frame, reply, connection) => {
      sent.push(frame as ClientFrame);
      onFrame(frame, reply, connection);
    }),
  });

  // 1. Handshake declares working_presence_v1 alongside instance_live_v1.
  const connectCaps = sent.find((frame) => frame.type === "human_connect")?.device?.capabilities ?? [];
  expect(connectCaps).toContain("working_presence_v1");
  expect(connectCaps).toContain("instance_live_v1");

  // Confirm we are sitting at the bottom of the long channel.
  const bottomRow = page.locator(`[id="message:${bottomId}"]`);
  await expect(bottomRow).toBeVisible();

  const sendPresence = (
    actorId: string,
    actorName: string,
    fields: Record<string, unknown>,
  ) => send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: { actor: { kind: "agent", id: actorId, name: actorName }, ...fields },
  });

  // 2. Agent 1 starts editing an old block via ⟦say edit:<targetOldId>⟧ (working_presence + instance_live).
  sendPresence(editorInstanceId, space.agents[0]!.instances[0]!.label, {
    blockId: targetOldId,
    verb: "editing",
    object: "Section 3",
    since: Date.now() - 18_000,
  });

  // Agent 2 waits specifically on this viewer (`e2e-user`), triggering the exclusive "在等你" highlight.
  sendPresence(waiterInstanceId, space.agents[1]!.instances[0]!.label, {
    blockId: bottomId,
    verb: "waiting",
    object: "批准发布",
    waitingOn: { kind: "user", id: "e2e-user" },
    since: Date.now() - 45_000,
  });

  // Right-margin Agents panel immediately shows both working cursors without auto-scrolling the viewer!
  const rail = page.locator(".app-details");
  const editorRow = rail.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${editorInstanceId}"]`);
  await expect(editorRow).toBeVisible();
  await expect(editorRow).toContainText("正在改 · Section 3");

  const waiterRow = rail.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${waiterInstanceId}"]`);
  await expect(waiterRow).toBeVisible();
  await expect(waiterRow).toHaveAttribute("data-waiting-on-viewer", "true");
  await expect(waiterRow).toContainText("在等你 · 批准发布");

  // Viewer stayed at the bottom (never auto-jumped!) and sees the off-viewport counter `上面 1 块在变`.
  await expect(bottomRow).toBeVisible();
  const aboveCounter = page.getByTestId("working-cursor-edge-above");
  await expect(aboveCounter).toBeVisible();
  await expect(aboveCounter).toContainText("上面 1 块在变");

  await page.screenshot({ path: testInfo.outputPath("working-cursor-offscreen-counter.png") });

  // 3. One click on `上面 1 块在变` jumps directly to the old block being edited!
  await aboveCounter.click();
  const targetRow = page.locator(`[id="message:${targetOldId}"]`);
  await expect(targetRow).toBeVisible();
  await expect(targetRow).toHaveAttribute("data-working-cursor-active", "true");
  // Active block carries ONLY a thin side accent line (no avatar stamped on the block).
  await expect(targetRow.locator("[data-working-cursor-line]")).toBeVisible();
  await expect(targetRow.locator(".message-author-avatar")).toHaveCount(0);

  // And now the bottom waiting block is off-viewport below (`下面 1 块在变`).
  const belowCounter = page.getByTestId("working-cursor-edge-below");
  await expect(belowCounter).toBeVisible();
  await expect(belowCounter).toContainText("下面 1 块在变");

  await page.screenshot({ path: testInfo.outputPath("working-cursor-jumped-thin-line.png") });

  // 4. Waiting on a different user does NOT highlight for this viewer.
  sendPresence(waiterInstanceId, space.agents[1]!.instances[0]!.label, {
    blockId: bottomId,
    verb: "waiting",
    object: "评审",
    waitingOn: { kind: "user", id: "someone-else" },
    since: Date.now() - 45_000,
  });
  await expect(waiterRow).not.toHaveAttribute("data-waiting-on-viewer", "true");
  await expect(waiterRow).toContainText("在等他人 · 评审");

  // 5. Clicking a block emits Human `user_working_presence` over the Human WebSocket.
  await targetRow.click();
  await expect.poll(() => sent.some(
    (frame) => frame.type === "user_working_presence" && frame.channelId === E2E_CHANNEL.id && frame.presence?.blockId === targetOldId,
  )).toBe(true);
});
