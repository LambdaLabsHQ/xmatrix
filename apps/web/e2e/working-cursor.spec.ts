import { expect, test } from "./fixtures";
import type { Locator } from "@playwright/test";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import {
  closeChannelDetails,
  conversationOpened,
  E2E_CHANNEL,
  E2E_MOBILE_CONTEXT,
  E2E_USER_SENDER,
  openChannelDetails,
  routeHumanSocket,
  type HumanSocketFrame,
} from "./workspace-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1360 } });

type ClientFrame = HumanSocketFrame & {
  device?: { capabilities?: string[] };
  presence?: { blockId?: string; verb?: string };
};

async function expectInTimelineViewport(row: Locator) {
  await expect.poll(async () => row.evaluate((element) => {
    const root = element.closest(".app-message-timeline");
    if (!root) return false;
    const target = element.getBoundingClientRect();
    const viewport = root.getBoundingClientRect();
    return target.bottom > viewport.top && target.top < viewport.bottom;
  })).toBe(true);
}

test("an offscreen agent remains clickable when another starts writing during the press", async ({ page }) => {
  const space = workingAgentsSpace(3, "reorder", { focusedInstances: 3 });
  const history = channelHistory(40, "reorder-target", (row) => `Section ${row}: ${"Detailed status. ".repeat(20)}`);
  const send = await openWorkingAgentsSpace(page, space, history, "Section 40:");
  const now = Date.now();
  const update = (index: number, verb: string) => {
    const instance = space.agents[index]!.instances[0]!;
    send({ type: "working_presence", channelId: E2E_CHANNEL.id, record: {
      actor: { kind: "agent", id: instance.id, name: instance.label },
      blockId: history[2 + index * 4]!.messageId, verb, since: now - index * 1000,
    } });
  };
  update(0, "thinking"); update(1, "thinking"); update(2, "thinking");
  const rail = page.getByTestId("working-cursor-edge-above");
  const pill = rail.locator(`[data-offscreen-actor="agent:${space.agents[0]!.instances[0]!.id}"]`);
  await expect(rail).toHaveAttribute("data-offscreen-actors", "3");
  await expect(pill).toBeVisible();
  const targetId = history[2]!.messageId;
  const targetInView = () => page.evaluate((id) => {
    const element = document.getElementById(`message:${id}`);
    const root = element?.closest(".app-message-timeline");
    if (!element || !root) return false;
    const target = element.getBoundingClientRect();
    const viewport = root.getBoundingClientRect();
    return target.bottom > viewport.top && target.top < viewport.bottom;
  }, targetId);
  await expect.poll(targetInView).toBe(false);
  const rect = await pill.boundingBox();
  expect(rect).not.toBeNull();
  await page.mouse.move(rect!.x + rect!.width / 2, rect!.y + rect!.height / 2);
  await page.mouse.down();
  update(1, "writing");
  await expect.poll(async () => {
    if (await targetInView()) return true;
    const x = await page.evaluate((actorKey) => {
      const element = [...document.querySelectorAll<HTMLElement>("[data-offscreen-actor]")]
        .find((candidate) => candidate.dataset.offscreenActor === actorKey);
      return element?.getBoundingClientRect().x ?? null;
    }, `agent:${space.agents[0]!.instances[0]!.id}`);
    return x !== null && x !== rect!.x;
  }).toBe(true);
  await page.mouse.up();
  await expect.poll(targetInView).toBe(true);

  const scrollRoot = page.locator(".app-message-timeline");
  await scrollRoot.hover();
  for (let step = 0; step < 15; step += 1) await page.mouse.wheel(0, 2000);
  await expect(pill).toBeVisible();
  await pill.focus();
  await page.keyboard.press("Enter");
  await expect.poll(targetInView).toBe(true);
});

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
      onFrame?.(frame, reply, connection);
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

  // Desktop permanently docks the Channel details rail on xl+ with no header toggle icon.
  const rail = page.locator(".app-details");
  await expect(rail).toBeVisible();
  await expect(rail).toHaveAttribute("data-details-drawer", "docked");
  await expect(page.getByRole("button", { name: "Channel details" })).toHaveCount(0);
  const editorRow = rail.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${editorInstanceId}"]`);
  await expect(editorRow).toBeVisible();
  await expect(editorRow).toContainText("正在改 · Section 3");

  const waiterRow = rail.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${waiterInstanceId}"]`);
  await expect(waiterRow).toBeVisible();
  await expect(waiterRow).toHaveAttribute("data-waiting-on-viewer", "true");
  await expect(waiterRow).toContainText("在等你 · 批准发布");

  // Viewer stayed at the bottom (never auto-jumped!) and sees the off-viewport cursor showing who is doing what above.
  await expect(bottomRow).toBeVisible();
  const aboveCounter = page.getByTestId("working-cursor-edge-above");
  await expect(aboveCounter).toBeVisible();
  await expect(aboveCounter).toHaveAttribute("data-offscreen-count", "1");
  await expect(aboveCounter.locator(".identity-avatar-face")).toHaveCount(1);
  await expect(aboveCounter.locator(".app-offscreen-edge-pill")).toHaveCount(1);
  await expect(aboveCounter).toContainText(space.agents[0]!.instances[0]!.label);
  await expect(aboveCounter).toContainText("正在改 · Section 3");

  // Remote human editing another off-viewport block above also appears as a pure solid-color cursor flag with avatar.
  const remoteHumanAboveId = history[5]!.messageId;
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "user", id: "user-alice", name: "Alice" },
      blockId: remoteHumanAboveId,
      verb: "writing",
      since: Date.now() - 2_000,
    },
  });
  await expect(aboveCounter).toHaveAttribute("data-offscreen-actors", "2");
  await expect(aboveCounter.locator('[data-offscreen-actor="user:user-alice"] .identity-avatar-face')).toHaveCount(1);
  await expect(aboveCounter.locator('[data-offscreen-actor="user:user-alice"]')).toContainText("Alice");
  await expect(aboveCounter.locator('[data-offscreen-actor="user:user-alice"]')).toContainText("正在写");

  // The first scroll mounts more rows. Their throttled measurement can start
  // a transform transition well after the scroll itself. Compare resting Xs.
  const agentPill = aboveCounter.locator(`[data-offscreen-actor="agent:${editorInstanceId}"]`);
  const settledPillXAfterScroll = async (delta: number) => {
    await page.locator(".app-message-timeline").evaluate((el, dy) => { el.scrollTop += dy; }, delta);
    let lastX: number | null = null;
    await expect.poll(async () => {
      const x = await agentPill.evaluate((pill) => {
        const box = pill.getBoundingClientRect();
        const moving = pill.getAnimations().some((a) => a instanceof CSSTransition && a.transitionProperty === "transform");
        return moving || !box.width ? null : box.x;
      });
      const settled = x !== null && x === lastX;
      lastX = x;
      return settled;
    }, { intervals: [160] }).toBe(true);
    return lastX!;
  };
  const firstX = await settledPillXAfterScroll(-420);
  const secondX = await settledPillXAfterScroll(240);
  expect(Math.abs(secondX - firstX)).toBeLessThanOrEqual(1);

  await page.screenshot({ path: testInfo.outputPath("working-cursor-offscreen-counter.png") });

  // 3. One click on the Agent's sliding edge avatar jumps directly to the old block being edited!
  await agentPill.click();
  const targetRow = page.locator(`[id="message:${targetOldId}"]`);
  await expect(targetRow).toBeVisible();
  await expectInTimelineViewport(targetRow);
  await expect(targetRow).toHaveAttribute("data-working-cursor-active", "true");
  // Active block uses ONLY the inline Pages `.ProseMirror-yjs-cursor` square-flag caret (zero left vertical bar, zero block-top tag, zero avatars).
  await expect(targetRow.locator("[data-working-cursor-line]")).toHaveCount(0);
  await expect(targetRow.locator("[data-working-cursor-label]")).toHaveCount(0);
  await expect(targetRow.locator(".message-author-avatar")).toHaveCount(0);
  const inlineCaret = targetRow.locator('[data-working-cursor-caret="true"]');
  await expect(inlineCaret).toBeVisible();
  await expect(inlineCaret.locator(".ProseMirror-yjs-cursor")).toBeVisible();
  await expect(inlineCaret.locator(".ProseMirror-yjs-cursor-label")).toContainText(space.agents[0]!.instances[0]!.label);

  const cursorGeometry = await targetRow.evaluate((row) => {
    const caret = row.querySelector<HTMLElement>('[data-working-cursor-caret="true"] .ProseMirror-yjs-cursor')!;
    const cRect = caret.getBoundingClientRect();
    return {
      rowBoxShadow: getComputedStyle(row).boxShadow,
      caretBorderColor: getComputedStyle(caret).borderLeftColor,
      caretHeight: cRect.height,
    };
  });
  expect(cursorGeometry.rowBoxShadow).not.toContain("inset");
  expect(cursorGeometry.caretBorderColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(cursorGeometry.caretHeight).toBeGreaterThanOrEqual(10);

  // Two remote Human cursors alongside the Agent cursor: all three render inline carets with pairwise distinct colors.
  const humanTargetId = history[3]!.messageId;
  const thirdTargetId = history[4]!.messageId;
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      blockId: humanTargetId,
      verb: "editing",
      since: Date.now() - 3_000,
    },
  });
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "user", id: "user-cara", name: "Cara" },
      blockId: thirdTargetId,
      verb: "writing",
      since: Date.now() - 1_000,
    },
  });
  const humanRow = page.locator(`[id="message:${humanTargetId}"]`);
  const thirdRow = page.locator(`[id="message:${thirdTargetId}"]`);
  await expect(humanRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await expect(humanRow.locator(".ProseMirror-yjs-cursor-label")).toContainText("Bob");
  await expect(thirdRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await expect(thirdRow.locator(".ProseMirror-yjs-cursor-label")).toContainText("Cara");

  const distinctColors = await page.evaluate(([id1, id2, id3]) => {
    return [id1, id2, id3].map((id) => {
      const caret = document.querySelector<HTMLElement>(`[id="message:${id}"] .ProseMirror-yjs-cursor`)!;
      return getComputedStyle(caret).borderLeftColor;
    });
  }, [targetOldId, humanTargetId, thirdTargetId] as const);
  expect(new Set(distinctColors).size).toBe(3);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/cursor-old-block-1280.png` });
  }

  // Off-viewport sliding avatars live in dedicated edge slots outside the scrolling prose area (never covering message text).
  const belowCounter = page.getByTestId("working-cursor-edge-below");
  await expect(belowCounter).toBeVisible();
  await expect(belowCounter).toHaveAttribute("data-offscreen-count", "1");
  await expect(belowCounter.locator(".identity-avatar-face")).toHaveCount(1);
  await expect(belowCounter.locator(".app-offscreen-edge-pill")).toHaveCount(1);
  await expect(belowCounter).toContainText(space.agents[1]!.instances[0]!.label);
  await expect(belowCounter).toContainText("在等你 · 批准发布");
  const bottomSlotBox = await page.locator("[data-timeline-bottom-slot]").boundingBox();
  const scrollBox = await page.locator(".app-message-timeline").boundingBox();
  expect(bottomSlotBox).not.toBeNull();
  expect(scrollBox).not.toBeNull();
  // Bottom edge pill overlays the bottom edge of the timeline viewport so showing/hiding it never resizes Virtuoso.
  expect(bottomSlotBox!.y + bottomSlotBox!.height).toBeLessThanOrEqual(scrollBox!.y + scrollBox!.height + 1);
  expect(bottomSlotBox!.y).toBeGreaterThanOrEqual(scrollBox!.y + scrollBox!.height - 64);

  await page.screenshot({ path: testInfo.outputPath("working-cursor-jumped-thin-line.png") });

  // 4. Waiting on a different user does NOT highlight for this viewer.
  sendPresence(waiterInstanceId, space.agents[1]!.instances[0]!.label, {
    blockId: bottomId,
    verb: "waiting",
    object: "评审",
    waitingOn: { kind: "user", id: "someone-else" },
    since: Date.now() - 45_000,
  });
  const reopenedRail = await openChannelDetails(page);
  const reopenedWaiter = reopenedRail.locator(`[data-testid="working-cursor-row"][data-actor-key="agent:${waiterInstanceId}"]`);
  await expect(reopenedWaiter).not.toHaveAttribute("data-waiting-on-viewer", "true");
  await expect(reopenedWaiter).toContainText("在等他人 · 评审");
  await closeChannelDetails(page);

  // 5. Clicking a block's prose emits Human `user_working_presence` over the Human WebSocket.
  await targetRow.locator(".rich-message").click({ position: { x: 16, y: 12 } });
  await expect.poll(() => sent.some(
    (frame) => frame.type === "user_working_presence" && frame.channelId === E2E_CHANNEL.id && frame.presence?.blockId === targetOldId,
  )).toBe(true);
});

test("right rail fits 4 single-line <=56px Agents above the fold, opens popover with Square Stop icon, and shows non-overlapping continuation provenance", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const space = workingAgentsSpace(4, "compact", { focusedInstances: 4 });
  const history = channelHistory(16, "cont", (row) => (
    `Paragraph ${row}: consecutive full-width text filling the entire line across the document column so hovering any row verifies zero overlap with either the preceding block or the current block line.`
  )).map((msg) => ({
    ...msg,
    from: { ...(msg.from as Record<string, unknown>), identityId: "user:e2e-user" },
  }));

  const send = await openWorkingAgentsSpace(page, space, history, "Paragraph 16:");

  for (let i = 0; i < 4; i += 1) {
    const inst = space.agents[i]!.instances[0]!;
    const record: Record<string, unknown> = {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId: history[i * 3]!.messageId,
      verb: i === 0 ? "editing" : i === 1 ? "waiting" : "writing",
      object: i === 1 ? "批准发布" : `任务 ${i + 1}`,
      since: Date.now() - (i + 1) * 20_000,
    };
    if (i === 1) record.waitingOn = { kind: "user", id: "e2e-user" };
    send({ type: "working_presence", channelId: E2E_CHANNEL.id, record });
  }

  const rail = await openChannelDetails(page);
  const railRows = rail.locator("[data-rail-agent]");
  await expect(railRows).toHaveCount(4);

  // Every resting Agent row is strictly <= 56px and all 4 fit above the 900px fold.
  for (let i = 0; i < 4; i += 1) {
    const box = await railRows.nth(i).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeLessThanOrEqual(56);
    expect(box!.y + box!.height).toBeLessThanOrEqual(900);
  }

  // Opening the popover shows secondary metadata + Stop button using Square icon (no Trash2).
  const firstId = space.agents[0]!.instances[0]!.id;
  await rail.locator(`[data-rail-agent-details-trigger="${firstId}"]`).click();
  const popover = rail.locator(`[data-rail-agent-popover="${firstId}"]`);
  await expect(popover).toBeVisible();
  const stopBtn = popover.locator('button[data-action="stop"]');
  await expect(stopBtn).toBeVisible();
  await expect(stopBtn.locator("svg.lucide-square")).toHaveCount(1);
  await expect(stopBtn.locator("svg.lucide-trash-2")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await closeChannelDetails(page);

  // Hovering a block reveals nothing (no header strip, no toolbar, no rail); its author and time
  // open from a right-click, floating at the pointer without moving any text.
  const contRow = page.locator('.app-message-row[data-continuation="true"]').last();
  await expect(contRow).toBeVisible();
  const contBox = await contRow.boundingBox();
  await contRow.hover();
  await expect(page.locator(".app-message-timeline .app-message-head")).toHaveCount(0);
  await expect(page.locator(".app-message-hover-toolbar")).toHaveCount(0);
  await expect(contRow.locator(".app-message-continuation-time")).toHaveCount(0);
  expect(await contRow.boundingBox()).toEqual(contBox);
  await contRow.locator(".rich-message").click({ button: "right" });
  const contextMenu = page.getByTestId("block-context-menu");
  await expect(contextMenu.getByTestId("block-provenance")).toContainText("E2E Tester");
  expect(await contRow.boundingBox()).toEqual(contBox);
  await page.screenshot({ path: testInfo.outputPath("compact-rail-and-continuation-provenance.png") });
  await page.keyboard.press("Escape");
  await expect(contextMenu).toHaveCount(0);

  // On desktop tail-draft flow (no floating bottom composer, no active bottom dock),
  // `.app-message-timeline-frame` reserves 0px bottom padding so the tail draft sits cleanly in flow.
  const frameBottom = await page.evaluate(() => {
    const frame = document.querySelector<HTMLElement>("[data-timeline-frame]")!;
    return {
      desktopTailFlow: frame.getAttribute("data-desktop-tail-flow"),
      paddingBottom: parseFloat(getComputedStyle(frame).paddingBottom),
    };
  });
  expect(frameBottom).toEqual({ desktopTailFlow: "true", paddingBottom: 0 });
});

test.describe("mobile continuation provenance", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("mobile 390px tap on a continuation block reveals no provenance", async ({ page }, testInfo) => {
    const space = workingAgentsSpace(1, "mobcont", { focusedInstances: 1 });
    const history = channelHistory(6, "mcont", (row) => `Mobile block ${row}: a tap adds no author line on a continuation.`).map((msg) => ({
      ...msg,
      from: { ...(msg.from as Record<string, unknown>), identityId: "user:e2e-user" },
    }));
    await openWorkingAgentsSpace(page, space, history, "Mobile block 6:");

    const contRow = page.locator('.app-message-row[data-continuation="true"]').last();
    await expect(contRow).toBeVisible();
    await contRow.tap();
    await expect(contRow.locator(".app-message-head")).toHaveCount(0);
    await expect(contRow.getByTestId("mobile-block-provenance")).toHaveCount(0);
    await expect(contRow.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("mobile-continuation-provenance.png") });
  });
});

test("tall active block keeps cursor tag unclipped at scrollport top (P2-7) and long Norn code block scrolls horizontally without truncation (P2-8)", async ({ page }) => {
  const space = workingAgentsSpace(1, "p2check", { focusedInstances: 1 });
  const inst = space.agents[0]!.instances[0]!;
  const longNornLine = `run(@antigravity(~repo="LambdaLabsHQ/xmatrix", ~channel="d2efd7ec-f81b-21e8-0d96-169886005dad"), "Verify horizontal scrolling inside long single-line Norn code fences without clipping or page overflow — trailing token: END_OF_NORN_LINE_TOKEN")->wait`;
  const tallParagraphs = Array.from({ length: 28 }, (_, i) => (
    `Tall active block paragraph ${i + 1}: verifying that when an actively edited block exceeds the viewport height and its top edge scrolls above the scrollport, its working cursor status pill stays pinned inside the visible top edge instead of being sliced in half.`
  )).join("\n\n");

  const history = [
    ...channelHistory(3, "p2pre", (row) => `Intro block ${row}`),
    {
      ...channelHistory(1, "p2tall", () => tallParagraphs)[0]!,
      messageId: "p2-tall-block",
      sequence: 4,
    },
    {
      ...channelHistory(1, "p2norn", () => `\`\`\`norn\n${longNornLine}\n\`\`\``)[0]!,
      messageId: "p2-norn-block",
      sequence: 5,
    },
    {
      ...channelHistory(1, "p2tail", () => "Final trailing block below the tall active block.")[0]!,
      messageId: "p2-tail-block",
      sequence: 6,
    },
  ];

  const send = await openWorkingAgentsSpace(page, space, history, "Final trailing block below the tall active block.");

  const tallRow = page.locator('[id="message:p2-tall-block"]');
  // Expand if long-message folding collapsed the tall block so it genuinely exceeds the viewport height.
  const expandBtn = tallRow.getByRole("button", { name: /show more|expand/i });
  if (await expandBtn.count()) {
    await expandBtn.first().click();
  }

  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId: "p2-tall-block",
      verb: "writing",
      object: "长块标签",
      since: Date.now() - 5_000,
    },
  });

  // Tall active block renders its inline caret at the tail (no floating block-top label) and never clips.
  await expect(tallRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await expect(tallRow.locator("[data-working-cursor-label]")).toHaveCount(0);

  const nornCodeScroll = page.locator('[id="message:p2-norn-block"] .message-code-scroll');
  await expect(nornCodeScroll).toBeVisible();

  const geometry = await page.evaluate(() => {
    const codeScroll = document.querySelector<HTMLElement>('#message\\:p2-norn-block .message-code-scroll')!;
    const initialOverflow = codeScroll.scrollWidth > codeScroll.clientWidth;
    codeScroll.scrollLeft = codeScroll.scrollWidth;
    const scrolledLeft = codeScroll.scrollLeft;
    return {
      initialOverflow,
      scrolledLeft,
      pageHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      codeTextContainsEndToken: codeScroll.textContent?.includes("END_OF_NORN_LINE_TOKEN") ?? false,
    };
  });

  // P2-8: long single-line Norn code block scrolls horizontally with full text reachable and zero page overflow.
  expect(geometry.initialOverflow).toBe(true);
  expect(geometry.scrolledLeft).toBeGreaterThan(100);
  expect(geometry.pageHorizontalOverflow).toBe(false);
  expect(geometry.codeTextContainsEndToken).toBe(true);

  // Ctrl+K opens workspace search even while focus is inside the editable composer.
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  const composer = page.getByRole("textbox", { name: "Write in document" });
  await expect(composer).toBeVisible();
  await composer.click();
  await page.keyboard.press("Control+k");
  await expect(page.locator("[data-workspace-search-input]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-workspace-search-input]")).toHaveCount(0);
});

test.describe("mobile narrow live work row", () => {
  test.use({ ...E2E_MOBILE_CONTEXT, viewport: { width: 390, height: 844 } });

  test("narrow-width touch live work row keeps elapsed time intact without caret or hover toolbar, and shows caret only when expanded", async ({ page }) => {
    const space = workingAgentsSpace(1, "narrowwork", { focusedInstances: 1 });
    const inst = space.agents[0]!.instances[0]!;
    const agent = space.agents[0]!;
    const now = Date.now();
    await page.clock.setFixedTime(now);
    const startedAt = new Date(now - 62_000).toISOString();
    const editedAt = new Date(now - 5_000).toISOString();
    const steps = Array.from({ length: 10 }, (_, idx) => ({
      tool: idx === 9 ? "Edit" : "Read",
      detail: `apps/web/src/components/dashboard/file-${idx + 1}.tsx`,
      at: new Date(now - (60 - idx * 5) * 1000).toISOString(),
      ...(idx === 9 ? { diff: "@@ -1,2 +1,14 @@\n context\n+line 1\n+line 2\n+line 3\n+line 4\n+line 5\n+line 6\n+line 7\n+line 8\n+line 9\n+line 10\n+line 11\n+line 12" } : {}),
    }));

    const workMessageId = "work-live-narrow-1";
    const history = [
      ...channelHistory(2, "pre", (row) => `Context block ${row}`),
      {
        messageId: workMessageId,
        channelId: E2E_CHANNEL.id,
        sequence: 3,
        body: "Working for 1m 02s",
        sentAt: startedAt,
        editedAt,
        from: {
          kind: "agent" as const,
          identityId: agent.id,
          agentId: agent.id,
          agentName: agent.name,
          label: inst.label,
          instanceId: inst.id,
          channelInstanceId: "1",
          userId: "e2e-user",
          email: "",
        },
        metadata: {
          xmatrixProvenance: "activity",
          xmatrixActivity: {
            kind: "work",
            startedAt,
            endedAt: editedAt,
            inProgress: true,
            steps,
          },
        },
      },
    ];

    const send = await openWorkingAgentsSpace(page, space, history, "Context block 2");

    // Emit a working_presence targeting the Agent's own live work row: duplicate status tag MUST NOT appear above it.
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: inst.id, name: inst.label },
        blockId: workMessageId,
        verb: "thinking",
        since: now - 62_000,
      },
    });

    // On mobile 390px, live work renders ONLY the pure caret in prose (floating pill hidden)
    // and places the collaborator's flat avatar in the fixed-X right column aligned to the caret.
    await expect(page.locator(".app-work-fold")).toHaveCount(0);
    await expect(page.locator('button[data-action="trace"], button[data-action="stop"]')).toHaveCount(0);
    const hostRow = page.locator('[id="message:pre-2"]');
    const flag = hostRow.locator('[data-working-cursor-flag="true"]');
    await expect(hostRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
    await expect(flag).toBeHidden();
    await expect(hostRow).not.toContainText(/edited\s+\d/i);
    await expect(hostRow.locator(".app-message-hover-toolbar")).toHaveCount(0);

    const railAvatar = page.getByTestId("mobile-cursor-rail").locator(`[data-mobile-cursor-rail-actor="agent:${inst.id}"]`);
    await expect(railAvatar).toBeVisible();
    await expect(railAvatar.locator(".identity-avatar")).toHaveCount(1);
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflowX).toBe(false);

    // Tapping the right-rail avatar unfolds the existing warm-paper CursorInstancePopover with paper ear,
    // live steps, Trace, and Stop.
    send({
      type: "instance_live",
      instanceId: inst.id,
      channelId: E2E_CHANNEL.id,
      seq: 1,
      segmentId: "seg-narrow",
      state: "thinking",
      workMessageId,
    });
    await railAvatar.tap();
    const popover = page.getByTestId("cursor-instance-popover");
    await expect(popover).toBeVisible();
    await expect(page.getByTestId("cursor-popover-paper-ear")).toBeVisible();
    await expect(popover.getByTestId("cursor-popover-work-steps")).toBeVisible();
    await expect(popover.getByRole("button", { name: "Trace" })).toBeVisible();
    await expect(popover.getByRole("button", { name: "Stop" })).toBeVisible();
    await expect(popover.getByText("Thinking…")).toBeVisible();
  });
});

test("streaming reply tokens keep blinking caret right after the last rendered character and remove it on finalize", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const space = workingAgentsSpace(1, "streamcaret", { focusedInstances: 1 });
  const inst = space.agents[0]!.instances[0]!;
  const agent = space.agents[0]!;
  const send = await openWorkingAgentsSpace(
    page,
    space,
    channelHistory(2, "seed", (row) => `Seed block ${row}`),
    "Seed block 2",
  );

  const live = createLiveEmitter(send, inst, "seg-caret", agent);

  // Helper verifies the caret is literally the last visible element in the message body and sits on the final line.
  const inspectCaretTail = async (rowLocator: ReturnType<typeof page.locator>) => rowLocator.evaluate((row) => {
    const body = row.querySelector<HTMLElement>("[data-message-body]");
    const caret = body?.querySelector<HTMLElement>('[data-working-cursor-caret="true"]');
    if (!body || !caret) return null;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let lastVisible: Node | null = null;
    let lastTextNode: Text | null = null;
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (node !== caret && caret.contains(node)) continue;
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent && node.textContent.trim().length > 0) {
          lastVisible = node;
          lastTextNode = node as Text;
        }
      } else if (node === caret) {
        lastVisible = node;
      }
    }
    const range = document.createRange();
    let textRect: DOMRect | null = null;
    if (lastTextNode) {
      const len = lastTextNode.textContent!.length;
      range.setStart(lastTextNode, Math.max(0, len - 1));
      range.setEnd(lastTextNode, len);
      textRect = range.getBoundingClientRect();
    }
    const caretRect = caret.getBoundingClientRect();
    return {
      isLastVisibleNode: lastVisible === caret,
      caretLeft: caretRect.left,
      caretTop: caretRect.top,
      caretBg: getComputedStyle(caret).backgroundColor,
      lastCharRight: textRect?.right ?? null,
      lastCharTop: textRect?.top ?? null,
      lastText: lastTextNode?.textContent ?? "",
    };
  });

  // Chunk 1
  live({ replyMessageId: "stream-caret-1", append: "第一段正在流出" });
  const row = page.locator('[data-timeline-row-id="message:stream-caret-1"]');
  await expect(row).toContainText("第一段正在流出");
  await expect(row.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  // No duplicate "Writing" LiveWorkMark line and no block-top cursor label — inline caret only.
  await expect(row.locator(".app-live-work-mark")).toHaveCount(0);
  await expect(row.locator("[data-working-cursor-label]")).toHaveCount(0);
  await expect(row.getByRole("status", { name: "Writing" })).toBeVisible();
  // Wait for the cross-block FLIP cursor glide (260ms) to settle on the streaming line before measuring.
  let tail1: Awaited<ReturnType<typeof inspectCaretTail>> = null;
  await expect.poll(async () => {
    tail1 = await inspectCaretTail(row);
    return Boolean(
      tail1?.isLastVisibleNode
      && tail1.lastCharRight !== null
      && tail1.lastCharTop !== null
      && tail1.caretLeft >= tail1.lastCharRight - 2
      && Math.abs(tail1.caretTop - tail1.lastCharTop) < 8,
    );
  }).toBe(true);
  expect(tail1!.isLastVisibleNode).toBe(true);
  expect(tail1!.caretLeft).toBeGreaterThanOrEqual(tail1!.lastCharRight! - 2);
  expect(Math.abs(tail1!.caretTop - tail1!.lastCharTop!)).toBeLessThan(8);

  // Chunk 2: moves into a second paragraph; caret follows to the end of paragraph 2!
  live({ replyMessageId: "stream-caret-1", append: "，继续补全。\n\n第二段换行后的末尾文字" });
  await expect(row).toContainText("第二段换行后的末尾文字");
  let tail2: Awaited<ReturnType<typeof inspectCaretTail>> = null;
  await expect.poll(async () => {
    tail2 = await inspectCaretTail(row);
    return Boolean(
      tail2?.isLastVisibleNode
      && tail2.lastCharRight !== null
      && tail2.lastCharTop !== null
      && tail2.caretTop > tail1!.caretTop + 12
      && tail2.caretLeft >= tail2.lastCharRight - 2
      && Math.abs(tail2.caretTop - tail2.lastCharTop) < 8,
    );
  }).toBe(true);
  expect(tail2!.isLastVisibleNode).toBe(true);
  expect(tail2!.caretTop).toBeGreaterThan(tail1!.caretTop + 12);
  expect(tail2!.caretLeft).toBeGreaterThanOrEqual(tail2!.lastCharRight! - 2);
  expect(Math.abs(tail2!.caretTop - tail2!.lastCharTop!)).toBeLessThan(8);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/streaming-caret-1280.png` });
  }

  // Finalize: committed message lands and instance idles -> caret disappears immediately.
  send({
    type: "channel_message_received",
    message: buildAgentSocketMessage(agent, inst, {
      messageId: "stream-caret-1",
      sequence: 10,
      body: "第一段正在流出，继续补全。\n\n第二段换行后的末尾文字。",
    }),
  });
  live({ state: "idle", anchorMessageId: "stream-caret-1" });
  await expect(row).toContainText("第二段换行后的末尾文字。");
  // Active blinking ends, zero text highlights exist, and the online Agent parks its pure solid-color idle cursor (white text, zero inline avatar).
  await expect(row.locator('[data-working-cursor-caret="true"][data-cursor-state="active"]')).toHaveCount(0);
  await expect(row.locator('[data-working-cursor-ink="true"]')).toHaveCount(0);
  const idleCursor = row.locator('[data-working-cursor-caret="true"][data-cursor-state="idle"]');
  await expect(idleCursor).toBeVisible();
  await expect(idleCursor.locator(".identity-avatar")).toHaveCount(1);
  const idleFlagStyle = await idleCursor.locator('[data-working-cursor-flag="true"]').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, color: cs.color };
  });
  expect(idleFlagStyle.bg).not.toBe("rgba(0, 0, 0, 0)");
  expect(idleFlagStyle.color).toBe("rgb(255, 255, 255)");

  // Clicking the parked cursor flag opens the Agent instance details popover with avatar + Trace / Mention / Handoff / Stop.
  await idleCursor.locator('[data-working-cursor-flag="true"]').click();
  const popover = page.getByTestId("cursor-instance-popover");
  await expect(popover).toBeVisible();
  await expect(popover.locator(".identity-avatar")).toHaveCount(1);
  await expect(popover).toContainText(agent.name);
  await expect(popover.getByRole("button", { name: "Trace" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
});

test("P0 cursor unification: pure solid-color flags (zero inline avatar), no UUID leak, inline-code trailing placement, and folded live work", async ({ page }) => {
  const uuidInstanceId = "d2efd7ec-f81b-21e8-0d96-169886005dad:8";
  const baseSpace = workingAgentsSpace(1, "p0cursor", { focusedInstances: 1 });
  const baseAgent = baseSpace.agents[0]!;
  const baseInst = baseAgent.instances[0]!;
  const updatedInstance = {
    ...baseInst,
    id: uuidInstanceId,
    label: "antigravity:8",
    channelInstanceId: "8",
    model: "gemini-3-pro",
    hostname: "devbox-1",
  };
  const baseChannel = baseSpace.channels[0]!;
  const basePresence = baseChannel.memberPresence[baseAgent.id]!;
  const space = {
    ...baseSpace,
    agents: [
      {
        ...baseAgent,
        name: "antigravity",
        instances: [updatedInstance],
      },
    ],
    channels: [
      {
        ...baseChannel,
        memberPresence: {
          [baseAgent.id]: {
            ...basePresence,
            label: "antigravity",
            instances: [updatedInstance],
          },
        },
      },
      ...baseSpace.channels.slice(1),
    ],
  };
  const history = [
    {
      messageId: "code-block-1",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: "为避免在 `workspace-message-timeline.tsx` 上与 P0 热修撞车，暂无需额外改动。",
      sentAt: new Date(Date.now() - 10_000).toISOString(),
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
  ];

  const send = await openWorkingAgentsSpace(page, space, history, "暂无需额外改动。");
  // Emit authoritative working_presence carrying ONLY the raw channel-UUID instanceId (no actor.name) anchored on the code block.
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: uuidInstanceId },
      blockId: "code-block-1",
      verb: "editing",
      since: Date.now(),
    },
  });
  send({
    type: "instance_live",
    instanceId: uuidInstanceId,
    channelId: E2E_CHANNEL.id,
    seq: 1,
    segmentId: "seg-p0-code-uuid",
    state: "writing",
    anchorMessageId: "code-block-1",
  });

  const row = page.locator('[id="message:code-block-1"]');
  const caret = row.locator('[data-working-cursor-caret="true"][data-cursor-state="active"]');
  const flag = caret.locator('[data-working-cursor-flag="true"]');
  await expect(flag).toBeVisible();
  await expect(flag).toContainText("antigravity:8");
  await expect(flag).toContainText("正在改");
  await expect(flag.locator(".identity-avatar")).toHaveCount(1);
  await expect(flag).toHaveCSS("color", "rgb(255, 255, 255)");
  const activeFlagBg = await flag.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(activeFlagBg).not.toBe("rgba(0, 0, 0, 0)");
  await expect(row).not.toContainText("d2efd7ec");

  // Wait > 1.8s: flag MUST stay visible (opacity 1) — never auto-hidden after 1.5s.
  await page.waitForTimeout(1_800);
  const flagOpacity = await flag.evaluate((el) => parseFloat(getComputedStyle(el).opacity));
  expect(flagOpacity).toBe(1);

  // Zero text/row highlighting anywhere, and caret sits immediately after the final `。` (NOT after `<code>`).
  const placement = await row.evaluate((node) => {
    const inkCount = node.querySelectorAll('[data-working-cursor-ink="true"]').length;
    const caretEl = node.querySelector<HTMLElement>('[data-working-cursor-caret="true"]')!;
    const codeEl = node.querySelector<HTMLElement>(".rich-message code")!;
    const caretRect = caretEl.getBoundingClientRect();
    const codeRect = codeEl.getBoundingClientRect();
    const prevText = caretEl.previousSibling?.textContent ?? "";
    const wrappedBelow = caretRect.top >= codeRect.bottom - 4;
    const sameLineRightOfCode = Math.abs(caretRect.bottom - codeRect.bottom) <= 10 && caretRect.left > codeRect.right + 10;
    return {
      inkCount,
      immediatelyAfterSentence: prevText.trimEnd().endsWith("暂无需额外改动。"),
      caretRightOfCodeOrBelow: wrappedBelow || sameLineRightOfCode,
    };
  });
  expect(placement.inkCount).toBe(0);
  expect(placement.immediatelyAfterSentence).toBe(true);
  expect(placement.caretRightOfCodeOrBelow).toBe(true);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/p0-cursor-flag-avatar-1280.png` });
  }

  // Clicking the active cursor flag opens the Agent details popover with model & hostname.
  await flag.click();
  const popover = page.getByTestId("cursor-instance-popover");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText("antigravity:8");
  await expect(popover).toContainText("gemini-3-pro");
  await expect(popover).toContainText("devbox-1");
  await page.keyboard.press("Escape");

  // Switching to thinking folds live status straight into the pure solid-color cursor (ZERO standalone LiveWorkFold).
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: uuidInstanceId },
      blockId: "code-block-1",
      verb: "thinking",
      since: Date.now(),
    },
  });
  send({
    type: "instance_live",
    instanceId: uuidInstanceId,
    channelId: E2E_CHANNEL.id,
    seq: 2,
    segmentId: "seg-p0-work",
    state: "thinking",
  });
  await expect(page.locator(".app-work-fold")).toHaveCount(0);
  const liveSolidFlag = page.locator('[data-working-cursor-flag="true"]').first();
  await expect(liveSolidFlag).toBeVisible();
  await expect(liveSolidFlag).toContainText("antigravity:8");
  await expect(liveSolidFlag).toContainText(/Thinking \d+s/);
  await expect(liveSolidFlag.locator(".identity-avatar")).toHaveCount(1);
});

function createLiveEmitter(
  send: (frame: Record<string, unknown>) => void,
  inst: { id: string; label: string },
  segmentId: string,
  agent?: { id: string; name: string; email: string },
) {
  let seq = 0;
  const since = Date.now();
  const blockLiveRev = new Map<string, number>();
  return (fields: Record<string, unknown>) => {
    const state = (fields.state as string | undefined) ?? "writing";
    const replyBlockId = fields.replyMessageId as string | undefined;
    const blockId = replyBlockId ?? (fields.anchorMessageId as string | undefined);
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: inst.id, name: inst.label },
        ...(blockId ? { blockId } : {}),
        verb: state,
        since,
      },
    });
    if (replyBlockId && typeof fields.append === "string") {
      const prev = blockLiveRev.get(replyBlockId) ?? 0;
      const next = prev + 1;
      blockLiveRev.set(replyBlockId, next);
      send({
        type: "channel_block_state",
        channelId: E2E_CHANNEL.id,
        blockId: replyBlockId,
        entityVersion: 0,
        liveRev: next,
        status: "streaming",
        ...(prev === 0
          ? {
              body: fields.append,
              from: {
                kind: "agent",
                label: agent?.name ?? inst.label,
                userId: "e2e-user",
                email: agent?.email ?? "",
                identityId: agent?.id ?? inst.id,
                instanceId: inst.id,
                channelInstanceId: "1",
                instanceLabel: inst.label,
              },
            }
          : { baseLiveRev: prev, append: fields.append }),
      });
    }
    send({
      type: "instance_live",
      instanceId: inst.id,
      channelId: E2E_CHANNEL.id,
      seq: ++seq,
      segmentId,
      state: "writing",
      ...fields,
    });
  };
}

function buildAgentSocketMessage(
  agent: { id: string; name: string; email: string },
  inst: { id: string; label: string },
  fields: { messageId: string; sequence: number; body: string; sentAt?: string; editedAt?: string },
) {
  return {
    channelId: E2E_CHANNEL.id,
    sentAt: fields.sentAt ?? new Date().toISOString(),
    ...(fields.editedAt ? { editedAt: fields.editedAt } : {}),
    messageId: fields.messageId,
    sequence: fields.sequence,
    body: fields.body,
    reactions: [],
    annotations: [],
    attachments: [],
    from: {
      kind: "agent",
      label: agent.name,
      userId: "e2e-user",
      email: agent.email,
      identityId: agent.id,
      instanceId: inst.id,
      channelInstanceId: "1",
      instanceLabel: inst.label,
    },
  };
}

test("streaming reuses settled paragraph DOM nodes in O(1), and mid-block edits land the caret at the edited paragraph", async ({ page }) => {
  const space = workingAgentsSpace(1, "incstream", { focusedInstances: 1 });
  const agent = space.agents[0]!;
  const inst = agent.instances[0]!;
  const multiParagraphId = "mid-edit-block";
  const sentAt = new Date(Date.now() - 10_000).toISOString();
  const initialMultiBody = "Paragraph one stays completely untouched.\n\nStatus: waiting for review.\n\nParagraph three stays completely untouched.";
  const history = [
    ...channelHistory(3, "inc", (row) => `Intro block ${row}`),
    buildAgentSocketMessage(agent, inst, { messageId: multiParagraphId, sequence: 4, body: initialMultiBody, sentAt }),
  ];
  const send = await openWorkingAgentsSpace(page, space, history, "Paragraph three stays completely untouched.");

  // 1. Streaming multi-paragraph reply preserves settled paragraph 1 DOM node identity across tail updates.
  const live = createLiveEmitter(send, inst, "seg-inc", agent);

  live({ replyMessageId: "stream-inc-1", append: "Settled first paragraph.\n\nSecond paragraph starts" });
  const streamRow = page.locator('[data-timeline-row-id="message:stream-inc-1"]');
  await expect(streamRow).toContainText("Second paragraph starts");

  // Tag the settled first paragraph's DOM node reference before more text streams into paragraph 2.
  const tagged = await streamRow.evaluate((el) => {
    const firstP = el.querySelector(".rich-message > p");
    if (!firstP) return false;
    (window as unknown as { __settledParagraphRef?: Element }).__settledParagraphRef = firstP;
    return firstP.textContent?.includes("Settled first paragraph.") ?? false;
  });
  expect(tagged).toBe(true);

  live({ replyMessageId: "stream-inc-1", append: " and keeps streaming smoothly with more words." });
  await expect(streamRow).toContainText("streaming smoothly with more words.");

  const preservedIdentity = await streamRow.evaluate((el) => {
    const firstP = el.querySelector(".rich-message > p");
    return firstP !== null && firstP === (window as unknown as { __settledParagraphRef?: Element }).__settledParagraphRef;
  });
  expect(preservedIdentity).toBe(true);
  live({ state: "idle", anchorMessageId: "stream-caret-1" });

  // 2. Mid-block in-place edit places the caret inside paragraph 2 with zero text background highlighting.
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId: multiParagraphId,
      verb: "editing",
      object: "status",
      since: Date.now() - 1_000,
    },
  });
  const editRow = page.locator(`[data-timeline-row-id="message:${multiParagraphId}"]`);
  await expect(editRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();

  send({
    type: "channel_message_updated",
    channelId: E2E_CHANNEL.id,
    message: buildAgentSocketMessage(agent, inst, {
      messageId: multiParagraphId,
      sequence: 4,
      body: "Paragraph one stays completely untouched.\n\nStatus: shipped to beta.\n\nParagraph three stays completely untouched.",
      sentAt,
      editedAt: new Date().toISOString(),
    }),
  });
  await expect(editRow).toContainText("Status: shipped to beta");

  const diffCaretCheck = await editRow.evaluate((el) => {
    const paragraphs = Array.from(el.querySelectorAll(".rich-message > p"));
    return {
      count: paragraphs.length,
      inkCount: el.querySelectorAll('[data-working-cursor-ink="true"]').length,
      p0HasCaret: Boolean(paragraphs[0]?.querySelector('[data-working-cursor-caret="true"]')),
      p1HasCaret: Boolean(paragraphs[1]?.querySelector('[data-working-cursor-caret="true"]')),
      p2HasCaret: Boolean(paragraphs[2]?.querySelector('[data-working-cursor-caret="true"]')),
    };
  });
  expect(diffCaretCheck.count).toBe(3);
  expect(diffCaretCheck.inkCount).toBe(0);
  expect(diffCaretCheck.p0HasCaret).toBe(false);
  expect(diffCaretCheck.p1HasCaret).toBe(true);
  expect(diffCaretCheck.p2HasCaret).toBe(false);
});

test("P0 five-in-one solid cursor unification: desktop 1280, mobile 390, pure offscreen cursor rail (no static human-above), folded live work, and CJK/Latin vertical alignment", async ({ page }) => {
  const space = workingAgentsSpace(3, "solidunify", { focusedInstances: 3 });
  const a0 = space.agents[0]!;
  const a1 = space.agents[1]!;
  const a2 = space.agents[2]!;
  const i0 = a0.instances[0]!;
  const i1 = a1.instances[0]!;
  const i2 = a2.instances[0]!;
  // Mark agent 2 as online (parked/idle) while agents 0 & 1 are busy.
  a2.status = "online";
  i2.status = "online";
  const chPresence = space.channels[0]!.memberPresence as Record<string, { status: string; instances: Array<{ status: string }> }>;
  if (chPresence[a2.id]) {
    chPresence[a2.id]!.status = "online";
    for (const inst of chPresence[a2.id]!.instances) inst.status = "online";
  }

  const now = Date.now();
  const filler = Array.from({ length: 14 }, (_, idx) => buildAgentSocketMessage(a1, i1, {
    messageId: `unify-fill-${idx + 1}`,
    sequence: idx + 2,
    body: `Progress checkpoint ${idx + 1}: verified unified solid-color cursor rendering across desktop and phone viewports without floating card clutter.`,
    sentAt: new Date(now - (20 - idx) * 60_000).toISOString(),
  }));
  const history = [
    {
      messageId: "unify-human-1",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: "光标是纯色的，状态都收进纯色光标栏里，不要米色胶囊遮正文。",
      sentAt: new Date(now - 25 * 60_000).toISOString(),
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
    ...filler,
    buildAgentSocketMessage(a0, i0, {
      messageId: "unify-active-block",
      sequence: 16,
      body: "正在收口五合一纯色光标，所有实时进度与步骤全部合入光标栏。",
      sentAt: new Date(now - 90_000).toISOString(),
    }),
    buildAgentSocketMessage(a2, i2, {
      messageId: "unify-cjk-block",
      sequence: 17,
      body: "五合一纯色光标对齐完成 Hello world。",
      sentAt: new Date(now - 30_000).toISOString(),
    }),
  ];

  await page.setViewportSize({ width: 1280, height: 800 });
  const send = await openWorkingAgentsSpace(page, space, history, "五合一纯色光标对齐完成");

  // Agent 1 working off-viewport above; Agent 0 actively thinking on `unify-active-block`; Agent 2 parked idle on `unify-cjk-block`.
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: i1.id, name: i1.label },
      blockId: "unify-fill-2",
      verb: "editing",
      object: "working-cursor-row.tsx",
      since: now - 35_000,
    },
  });
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: i0.id, name: i0.label },
      blockId: "unify-active-block",
      verb: "thinking",
      since: now - 65_000,
    },
  });
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: i2.id, name: i2.label },
      blockId: "unify-cjk-block",
      verb: "idle",
      since: now - 30_000,
    },
  });
  send({
    type: "instance_live",
    instanceId: i0.id,
    channelId: E2E_CHANNEL.id,
    seq: 1,
    segmentId: "seg-unify-0",
    state: "tool",
    toolName: "Read",
    toolDetail: "collaborative-cursor.tsx",
  });
  send({
    type: "instance_live",
    instanceId: i0.id,
    channelId: E2E_CHANNEL.id,
    seq: 2,
    segmentId: "seg-unify-0",
    state: "thinking",
  });

  // 1. Unified top off-viewport rail shows ONLY live off-viewport cursors (never static `timeline-human-above` history jumps).
  const aboveEdge = page.getByTestId("working-cursor-edge-above");
  await expect(aboveEdge).toBeVisible();
  await expect(page.getByTestId("timeline-human-above")).toHaveCount(0);
  await expect(aboveEdge.locator(".identity-avatar-face")).toHaveCount(1);
  await expect(aboveEdge).toContainText(i1.label);
  await expect(page.locator(".app-work-fold")).toHaveCount(0);
  await expect(page.getByTestId("mobile-run-status-bar")).toHaveCount(0);
  await expect(page.getByTestId("changes-since-banner")).toHaveCount(0);

  // 2. Active cursor shows avatar + live stage + elapsed directly inside pure solid-color pill; parked cursor shows avatar + name only.
  const activeRow = page.locator('[id="message:unify-active-block"]');
  const activeFlag = activeRow.locator('[data-working-cursor-flag="true"]');
  await expect(activeFlag).toBeVisible();
  await expect(activeFlag).toContainText(i0.label);
  // `working_presence` starts at `now - 65_000`, and the unified phase clock honors that authoritative origin.
  await expect(activeFlag).toContainText(/Thinking 1m \d{2}s/);
  await expect(activeFlag.locator(".identity-avatar")).toHaveCount(1);

  const cjkRow = page.locator('[id="message:unify-cjk-block"]');
  const cjkFlag = cjkRow.locator('[data-working-cursor-flag="true"]');
  await expect(cjkFlag).toBeVisible();
  await expect(cjkFlag).toContainText(i2.label);
  await expect(cjkFlag.locator(".identity-avatar")).toHaveCount(1);

  // 3. Sub-pixel vertical centerline & concentric left-arc avatar symmetry check on BOTH inline & off-viewport solid pills.
  const align = await cjkRow.evaluate((row) => {
    const p = row.querySelector<HTMLElement>(".rich-message p")!;
    const caretWrap = p.querySelector<HTMLElement>('[data-working-cursor-caret="true"]')!;
    const bar = caretWrap.querySelector<HTMLElement>(".ProseMirror-yjs-cursor")!;
    const flag = caretWrap.querySelector<HTMLElement>('[data-working-cursor-flag="true"]')!;
    const avatar = flag.querySelector<HTMLElement>(".identity-avatar")!;
    const textNode = caretWrap.previousSibling as Text;
    const range = document.createRange();
    range.setStart(textNode, Math.max(0, textNode.textContent!.length - 8));
    range.setEnd(textNode, textNode.textContent!.length);
    const textRect = range.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const flagRect = flag.getBoundingClientRect();
    const avatarRect = avatar.getBoundingClientRect();
    return {
      halfLine: parseFloat(getComputedStyle(p).lineHeight) / 2,
      textMidY: textRect.top + textRect.height / 2,
      barMidY: barRect.top + barRect.height / 2,
      flagMidY: flagRect.top + flagRect.height / 2,
      flagHeight: flagRect.height,
      avatarWidth: avatarRect.width,
      avatarHeight: avatarRect.height,
      avatarCenterDx: Math.abs((avatarRect.left + avatarRect.width / 2) - (flagRect.left + flagRect.height / 2)),
      avatarCenterDy: Math.abs((avatarRect.top + avatarRect.height / 2) - (flagRect.top + flagRect.height / 2)),
      clip: {
        x: Math.max(0, Math.floor(textRect.left - 180)),
        y: Math.max(0, Math.floor(Math.min(textRect.top, flagRect.top) - 24)),
        width: Math.ceil(flagRect.right - Math.max(0, textRect.left - 180) + 32),
        height: Math.ceil(Math.max(textRect.bottom, flagRect.bottom) - Math.min(textRect.top, flagRect.top) + 48),
      },
    };
  });
  expect(Math.abs(align.barMidY - align.textMidY)).toBeLessThanOrEqual(2.5);
  expect(Math.abs(align.barMidY - align.flagMidY - align.halfLine)).toBeLessThan(1);
  expect(align.flagHeight).toBeGreaterThanOrEqual(23.5);
  expect(align.avatarWidth).toBeCloseTo(20, 0);
  expect(align.avatarHeight).toBeCloseTo(20, 0);
  expect(align.avatarCenterDx).toBeLessThanOrEqual(0.75);
  expect(align.avatarCenterDy).toBeLessThanOrEqual(0.75);

  const edgeAlign = await aboveEdge.evaluate((edge) => {
    const pills = Array.from(edge.querySelectorAll<HTMLElement>(".app-offscreen-edge-pill"));
    const rects = pills.map((pill) => {
      const p = pill.getBoundingClientRect();
      const a = pill.querySelector<HTMLElement>(".identity-avatar")!.getBoundingClientRect();
      return {
        height: p.height,
        avatarWidth: a.width,
        dx: Math.abs((a.left + a.width / 2) - (p.left + p.height / 2)),
        dy: Math.abs((a.top + a.height / 2) - (p.top + p.height / 2)),
        left: p.left,
        top: p.top,
        right: p.right,
        bottom: p.bottom,
      };
    });
    const minLeft = Math.min(...rects.map((r) => r.left));
    const minTop = Math.min(...rects.map((r) => r.top));
    const maxRight = Math.max(...rects.map((r) => r.right));
    const maxBottom = Math.max(...rects.map((r) => r.bottom));
    return {
      rects,
      clip: {
        x: Math.max(0, Math.floor(minLeft - 24)),
        y: Math.max(0, Math.floor(minTop - 16)),
        width: Math.ceil(maxRight - Math.max(0, minLeft - 24) + 24),
        height: Math.ceil(maxBottom - Math.max(0, minTop - 16) + 16),
      },
    };
  });
  for (const r of edgeAlign.rects) {
    expect(r.height).toBeGreaterThanOrEqual(23.5);
    expect(r.avatarWidth).toBeCloseTo(20, 0);
    expect(r.dx).toBeLessThanOrEqual(0.75);
    expect(r.dy).toBeLessThanOrEqual(0.75);
  }

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/solid-cursor-desktop-1280.png` });
    await page.screenshot({
      path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/solid-cursor-closeup-cjk.png`,
      clip: align.clip,
    });
    await page.screenshot({
      path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/solid-cursor-closeup-edge.png`,
      clip: edgeAlign.clip,
    });
  }

  // 4. Switch to 390x844 mobile viewport: zero MobileRunStatusBar, fixed-X right-edge avatar rail
  //    (live cursors only, no top/bottom pill bars), zero horizontal overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("mobile-run-status-bar")).toHaveCount(0);
  await expect(aboveEdge).toHaveCount(0);
  const mobileRail = page.getByTestId("mobile-cursor-rail");
  await expect(mobileRail).toBeVisible();
  await expect(mobileRail.locator('[data-mobile-cursor-rail-direction="above"]')).toHaveCount(1);
  await expect(page.getByTestId("timeline-human-above")).toHaveCount(0);
  await expect(mobileRail.locator('[data-mobile-cursor-rail-direction="above"] .identity-avatar-face')).toHaveCount(1);
  await expect(page.locator(".app-work-fold")).toHaveCount(0);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(mobileOverflow).toBe(false);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/solid-cursor-mobile-390.png` });
  }
});

test("off-viewport folded live work pill reuses in-document LiveAgentCursorStatus (real tool/stage + elapsed, never '在干活')", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const space = workingAgentsSpace(1, "offscreenlive", { focusedInstances: 1 });
  const agent = space.agents[0]!;
  const inst = agent.instances[0]!;
  const now = Date.now();
  const startedAt = new Date(now - 24_000).toISOString();
  const editedAt = new Date(now - 3_000).toISOString();
  const hostMessageId = "offscreen-live-host-1";
  const workMessageId = "offscreen-live-work-1";

  // Host prose block + its folded live work row sit far above the viewport; filler rows push viewport to the bottom.
  const history = [
    buildAgentSocketMessage(agent, inst, {
      messageId: hostMessageId,
      sequence: 1,
      body: "这是上面被卷出视口的段落，Agent 正在这条块上继续跑工具。",
      sentAt: new Date(now - 120_000).toISOString(),
    }),
    {
      messageId: workMessageId,
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      body: "Working for 24s",
      sentAt: startedAt,
      editedAt,
      reactions: [],
      annotations: [],
      attachments: [],
      from: {
        kind: "agent" as const,
        identityId: agent.id,
        agentId: agent.id,
        agentName: agent.name,
        label: inst.label,
        instanceId: inst.id,
        channelInstanceId: "1",
        userId: "e2e-user",
        email: agent.email,
      },
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt,
          endedAt: editedAt,
          inProgress: true,
          steps: [
            { tool: "Read", detail: "working-cursor-row.tsx", at: new Date(now - 10_000).toISOString() },
          ],
        },
      },
    },
    ...channelHistory(24, "offscreen-fill", (row) => (
      `Filler paragraph ${row}: pushes the active agent's folded live work block well above the viewport.`
    )).map((msg, idx) => ({ ...msg, sequence: idx + 3 })),
  ];

  // Opening focuses the active work. Move it above the viewport just as a reader would.
  const send = await openWorkingAgentsSpace(page, space, history, history[0]!.body);
  await page.getByRole("button", { name: "Jump to end" }).click();
  await expectInTimelineViewport(page.locator('[id="message:offscreen-fill-24"]'));
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId: workMessageId,
      verb: "tool",
      object: "Read · working-cursor-row.tsx",
      since: now - 45_000,
    },
  });

  // 1. Before any live socket frame arrives, the off-viewport pill shows the concrete persisted step + elapsed, never "在干活".
  const aboveEdge = page.getByTestId("working-cursor-edge-above");
  const agentPill = aboveEdge.locator(`[data-offscreen-actor="agent:${inst.id}"]`);
  await expect(agentPill).toBeVisible();
  await expect(agentPill).toContainText(inst.label);
  await expect(agentPill).toContainText(/Read · working-cursor-row\.tsx \d+s/u);
  await expect(agentPill).not.toContainText("在干活");

  // 2. Live instance_live tool updates flow straight into the off-viewport pill via LiveAgentCursorStatus (same as in-document cursor).
  send({
    type: "instance_live",
    instanceId: inst.id,
    channelId: E2E_CHANNEL.id,
    seq: 1,
    segmentId: "seg-offscreen-live",
    state: "tool",
    toolName: "Bash",
    toolDetail: "pnpm test",
    workMessageId,
  });
  await expect(agentPill).toContainText(/Bash · pnpm test \d+s/u);
  await expect(agentPill).not.toContainText("在干活");

  // 3. Switching to thinking updates the off-viewport pill in real time too.
  send({
    type: "instance_live",
    instanceId: inst.id,
    channelId: E2E_CHANNEL.id,
    seq: 2,
    segmentId: "seg-offscreen-live",
    state: "thinking",
    workMessageId,
  });
  await expect(agentPill).toContainText(/Thinking \d+s/u);
  await expect(agentPill).not.toContainText("在干活");

  // 4. Clicking the off-viewport pill jumps to the host prose block, whose in-document cursor displays the exact same live status.
  await agentPill.click();
  const hostRow = page.locator(`[id="message:${hostMessageId}"]`);
  await expect(hostRow).toBeVisible();
  await expectInTimelineViewport(hostRow);
  const inlineFlag = hostRow.locator('[data-working-cursor-flag="true"]');
  await expect(inlineFlag).toBeVisible();
  await expect(inlineFlag).toContainText(inst.label);
  await expect(inlineFlag).toContainText(/Thinking \d+s/u);
});

test("Trace = Attention renders non-blinking reading cursor with 在看, keeps resting idle cursor without status text, and clears on unanchored idle", async ({ page }, testInfo) => {
  const space = workingAgentsSpace(1, "attention", { focusedInstances: 1 });
  const inst = space.agents[0]!.instances[0]!;
  const history = channelHistory(2, "attention", (row) => (
    row === 1
      ? "Document intro block authored by Daniel for Trace = Attention verification."
      : "Edited block mentioning @agent0:1 — the woken Agent should show a visible solid reading cursor, rest here on idle, and disappear on unanchored idle."
  ));
  const targetBlockId = history[1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Edited block mentioning @agent0:1");
  const row = page.locator(`[id="message:${targetBlockId}"]`);
  await expect(row).toBeVisible();

  const sendPresence = (fields: Record<string, unknown>) =>
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: inst.id, name: inst.label },
        since: Date.now(),
        ...fields,
      },
    });

  // 1. Authorized read / wake -> verb: "reading" renders solid non-blinking cursor with avatar + name + "在看".
  sendPresence({ blockId: targetBlockId, verb: "reading" });
  const caret = row.locator('[data-working-cursor-caret="true"]');
  const flag = caret.locator('[data-working-cursor-flag="true"]');
  await expect(caret).toBeVisible();
  await expect(caret).toHaveAttribute("data-cursor-state", "idle");
  await expect(flag).toBeVisible();
  await expect(flag.locator(".identity-avatar")).toHaveCount(1);
  await expect(flag).toContainText(inst.label);
  await expect(flag).toContainText("在看");
  const readingStyle = await flag.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, color: cs.color };
  });
  expect(readingStyle.bg).not.toBe("rgba(0, 0, 0, 0)");
  expect(readingStyle.color).toBe("rgb(255, 255, 255)");
  await page.screenshot({ path: testInfo.outputPath("trace-attention-reading.png") });
  if (process.env.TRACE_ATTENTION_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.TRACE_ATTENTION_SCREENSHOT_DIR}/trace-attention-reading-1280.png` });
  }

  // 2. Resting trace -> verb: "idle" with blockId keeps solid cursor with avatar + name only (no status text).
  sendPresence({ blockId: targetBlockId, verb: "idle" });
  await expect(caret).toBeVisible();
  await expect(caret).toHaveAttribute("data-cursor-state", "idle");
  await expect(flag).toContainText(inst.label);
  await expect(flag).not.toContainText("在看");
  await expect(flag).not.toContainText("空闲");
  await expect(flag.locator(".identity-avatar")).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath("trace-attention-resting.png") });
  if (process.env.TRACE_ATTENTION_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.TRACE_ATTENTION_SCREENSHOT_DIR}/trace-attention-resting-1280.png` });
  }

  // 3. Disconnect / cross-container eviction -> verb: "idle" without blockId removes cursor completely.
  sendPresence({ verb: "idle" });
  await expect(caret).toHaveCount(0);
});

test("adjacent Channel cursors stay in order as the leading cursor's status updates", async ({ page }) => {
  const space = workingAgentsSpace(2, "cursor-order", { focusedInstances: 2 });
  const writer = space.agents[0]!.instances[0]!;
  const author = space.agents[1]!;
  const reader = author.instances[0]!;
  const blockId = "cursor-order-block";
  const history = [buildAgentSocketMessage(author, reader, {
    messageId: blockId,
    sequence: 1,
    body: "Shared **cursor anchor**.",
    sentAt: new Date().toISOString(),
  })];
  const send = await openWorkingAgentsSpace(page, space, history, "Shared cursor anchor.");
  await closeChannelDetails(page);
  const row = page.locator(`[id="message:${blockId}"]`);
  const caret = (actorId: string) => row.locator(`[data-cursor-actor-key="agent:${actorId}"]`);
  const sendPresence = (verb: string, object?: string) => send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: writer.id, name: writer.label },
      blockId,
      verb,
      object,
      since: Date.now(),
    },
  });

  sendPresence("writing");
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: reader.id, name: reader.label },
      blockId,
      verb: "idle",
      since: Date.now() - 5_000,
    },
  });
  await expect(caret(writer.id)).toContainText("正在写");
  await expect(caret(reader.id)).toHaveAttribute("data-cursor-state", "idle");

  const nextStatus = "Reviewing adjacent cursors";
  // A whole animation can begin and finish between locator assertions. Sample
  // the actual on-screen order every frame while the status change goes through.
  const probe = await row.evaluateHandle((el, { writerKey, readerKey, nextStatus }) => {
    let minGap = Infinity;
    let maxLineDelta = 0;
    let samples = 0;
    let frame = 0;
    const sample = () => {
      const writer = el.querySelector(`[data-cursor-actor-key="${writerKey}"] > [data-working-cursor-flag]`);
      const reader = el.querySelector(`[data-cursor-actor-key="${readerKey}"] > [data-working-cursor-flag]`);
      if (writer?.textContent?.includes(nextStatus) && reader) {
        const leading = writer.getBoundingClientRect();
        const trailing = reader.getBoundingClientRect();
        minGap = Math.min(minGap, trailing.left - leading.right);
        maxLineDelta = Math.max(maxLineDelta, Math.abs(leading.top - trailing.top));
        samples++;
      }
      frame = requestAnimationFrame(sample);
    };
    sample();
    return () => {
      cancelAnimationFrame(frame);
      return { minGap, maxLineDelta, samples };
    };
  }, { writerKey: `agent:${writer.id}`, readerKey: `agent:${reader.id}`, nextStatus });

  sendPresence("tool", nextStatus);
  await expect(caret(writer.id)).toContainText(nextStatus);
  const { minGap, maxLineDelta, samples } = await probe.evaluate(async (finish) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return finish();
  });
  expect(samples).toBeGreaterThan(0);
  expect(maxLineDelta).toBeLessThan(4);
  expect(minGap).toBeGreaterThanOrEqual(-1);
});

function emitWorkingPresence(
  send: (frame: unknown) => void,
  inst: { id: string; label: string },
  blockId: string,
  verb: string,
): void {
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId,
      verb,
      since: Date.now(),
    },
  });
}

test("cursor FLIP glide animates smoothly across blocks and settles with zero residual transform, while reduced-motion skips animation", async ({ page }) => {
  const space = workingAgentsSpace(1, "glide", { focusedInstances: 1 });
  const agent = space.agents[0]!;
  const inst = agent.instances[0]!;
  const history = channelHistory(2, "glide", (row) => (
    row === 1
      ? "请 @agent0:1 看一下这段光标防抖与丝滑滑移方案。第二句用于验证思考框选持续约 6 秒后自然淡出，且光标稳稳停在关注句句尾绝不跳变，同时保持后续正文完全不被框选。"
      : "第二段：切换到写入态时，光标立刻以 260ms 缓出曲线丝滑滑落至此，且正常写作严格保持零背景高亮。"
  ));
  const firstId = history[0]!.messageId;
  const secondId = history[1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "第二段：切换到写入态时");
  const row1 = page.locator(`[data-timeline-row-id="message:${firstId}"]`);
  const row2 = page.locator(`[data-timeline-row-id="message:${secondId}"]`);
  await expect(row1).toBeVisible();
  await expect(row2).toBeVisible();

  // Cursor widgets must arrive non-editable. Rewriting that boundary
  // when a flag mounts or changes state forces style work in the live editor.
  const boundary = await page.evaluateHandle(() => {
    const changes: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target;
        if (el instanceof HTMLElement && el.dataset.workingCursorCaret === "true") {
          changes.push(el.dataset.cursorActorKey ?? "unknown");
        }
      }
    });
    observer.observe(document.querySelector(".app-message-timeline")!, {
      subtree: true, attributes: true, attributeFilter: ["contenteditable"],
    });
    return { observer, changes };
  });

  // Spy on Element.prototype.animate for collaborative cursors so we assert exact Web Animations FLIP invocations.
  await page.evaluate(() => {
    const log: Array<{ actorKey: string | null; duration: number | null; keyframes: unknown }> = [];
    (window as unknown as { __cursorAnimLog?: typeof log }).__cursorAnimLog = log;
    const origAnimate = Element.prototype.animate;
    Element.prototype.animate = function patchedAnimate(keyframes, options) {
      if (this.getAttribute("data-working-cursor-caret") === "true") {
        const duration = typeof options === "number"
          ? options
          : typeof options === "object" && options && "duration" in options && typeof options.duration === "number"
            ? options.duration
            : null;
        log.push({ actorKey: this.getAttribute("data-cursor-actor-key"), duration, keyframes });
      }
      return origAnimate.call(this, keyframes, options);
    };
  });

  const sendPresence = (blockId: string, verb: string) => emitWorkingPresence(send, inst, blockId, verb);

  // The persistent cursor may already be on the second block when reading starts.
  sendPresence(firstId, "reading");
  const caret1 = row1.locator('[data-working-cursor-caret="true"]');
  const readingHighlight1 = row1.locator('[data-reading-selection="true"]');
  await expect(caret1).toBeVisible();
  await expect(caret1).toHaveAttribute("data-cursor-actor-key", `agent:${inst.id}`);
  await expect(readingHighlight1.first()).toBeVisible();
  if (process.env.READING_SELECTION_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.READING_SELECTION_SCREENSHOT_DIR}/reading-selection-1280.png` });
  }

  const readCaretGeometry = () => caret1.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const paragraph = el.closest("p, .rich-message");
    let textAfterCaret = el.nextSibling?.textContent ?? "";
    if (paragraph && paragraph.lastChild) {
      const range = document.createRange();
      range.setStartAfter(el);
      range.setEndAfter(paragraph.lastChild);
      textAfterCaret = range.toString();
    }
    return {
      left: rect.left,
      top: rect.top,
      beforeSecondSentence: textAfterCaret.includes("第二句"),
      animCount: ((window as unknown as { __cursorAnimLog?: unknown[] }).__cursorAnimLog ?? []).length,
    };
  });

  // Measure the settled caret, not a frame of the initial glide from the previous host.
  await expect.poll(() => caret1.evaluate(el => el.getAnimations().some(animation =>
    animation.effect?.getTiming().duration === 260 && animation.playState === "running",
  ))).toBe(false);
  await expect(readingHighlight1.first()).toBeVisible();
  const beforeExpiry = await readCaretGeometry();
  expect(beforeExpiry.beforeSecondSentence).toBe(true);

  // Confirm the 6s dwell holds well past the old 2.4s window before fading out cleanly.
  await page.waitForTimeout(3_000);
  await expect(readingHighlight1.first()).toBeVisible();

  // Wait for the ~6.0s dwell window to complete -> reading highlight clears while the mid-block caret stays rock-solid (<= 1px delta, 0 spurious FLIP).
  await expect(readingHighlight1).toHaveCount(0, { timeout: 6_000 });
  await expect(caret1).toBeVisible();
  const afterExpiry = await readCaretGeometry();
  expect(afterExpiry.beforeSecondSentence).toBe(true);
  expect(Math.abs(afterExpiry.left - beforeExpiry.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(afterExpiry.top - beforeExpiry.top)).toBeLessThanOrEqual(1);
  expect(afterExpiry.animCount).toBe(beforeExpiry.animCount);

  // Move to Block 2 (writing -> 0ms immediate cross-block move) -> must fire 260ms FLIP glide animation and emit ZERO reading highlight.
  sendPresence(secondId, "writing");
  const caret2 = row2.locator('[data-working-cursor-caret="true"]');
  await expect(caret2).toBeVisible();
  await expect(caret1).toHaveCount(0);
  await expect(row2.locator('[data-reading-selection="true"]')).toHaveCount(0);

  await expect(caret2).toHaveAttribute("contenteditable", "false");
  await expect(caret2).toHaveAttribute("data-inline-caret-flag", "true");
  expect(await boundary.evaluate(({ observer, changes }) => {
    observer.disconnect();
    return changes;
  })).toEqual([]);
  await boundary.dispose();

  const normalLog = await page.evaluate(() => (
    (window as unknown as { __cursorAnimLog?: Array<{ actorKey: string | null; duration: number | null; keyframes: Array<{ transform?: string }> }> }).__cursorAnimLog ?? []
  ));
  expect(normalLog.length).toBe(beforeExpiry.animCount + 1);
  const crossBlockAnim = normalLog[normalLog.length - 1]!;
  expect(crossBlockAnim.actorKey).toBe(`agent:${inst.id}`);
  expect(crossBlockAnim.duration).toBe(260);
  expect(String(crossBlockAnim.keyframes[0]?.transform ?? "")).toContain("translate3d(");
  expect(crossBlockAnim.keyframes[1]?.transform).toBe("translate3d(0, 0, 0)");

  // After the 260ms glide completes, the cursor settles cleanly with zero residual transform inside row 2.
  await page.waitForTimeout(350);
  const settled = await caret2.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const rowRect = el.closest('[data-timeline-row-id]')!.getBoundingClientRect();
    return {
      transform: getComputedStyle(el).transform,
      insideRow: rect.top >= rowRect.top - 4 && rect.bottom <= rowRect.bottom + 4,
    };
  });
  expect(settled.transform).toBe("none");
  expect(settled.insideRow).toBe(true);

  // Under prefers-reduced-motion: reduce, hopping back to Block 1 triggers zero FLIP animation and leaves transform = none.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const beforeReducedCount = normalLog.length;
  sendPresence(firstId, "editing");
  await expect(caret1).toBeVisible();
  await expect(caret2).toHaveCount(0);

  const reducedState = await caret1.evaluate((el) => ({
    logCount: ((window as unknown as { __cursorAnimLog?: unknown[] }).__cursorAnimLog ?? []).length,
    transform: getComputedStyle(el).transform,
  }));
  expect(reducedState.logCount).toBe(beforeReducedCount);
  expect(reducedState.transform).toBe("none");
});

test("consecutive cursor glides still cancel cleanly when the user scrolls", async ({ page }) => {
  const space = workingAgentsSpace(1, "glide-scroll", { focusedInstances: 1 });
  const agent = space.agents[0]!;
  const inst = agent.instances[0]!;
  const history = channelHistory(20, "glide-scroll", (row) => (
    `Paragraph ${row}: consecutive cursor glide scroll-cancellation verification copy for row ${row}.`
  ));
  const idA = history[17]!.messageId;
  const idB = history[18]!.messageId;
  const idC = history[19]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Paragraph 20:");
  const rowA = page.locator(`[data-timeline-row-id="message:${idA}"]`);
  const rowB = page.locator(`[data-timeline-row-id="message:${idB}"]`);
  const rowC = page.locator(`[data-timeline-row-id="message:${idC}"]`);
  await expect(rowA).toBeVisible();
  await expect(rowB).toBeVisible();
  await expect(rowC).toBeVisible();

  const sendPresence = (blockId: string, verb: string) => emitWorkingPresence(send, inst, blockId, verb);

  // Establish baseline anchor on row A.
  sendPresence(idA, "writing");
  await expect(rowA.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await page.waitForTimeout(350);

  // Move A -> B (starts glide #1), then immediately B -> C (cancels glide #1, starts glide #2).
  sendPresence(idB, "writing");
  await expect(rowB.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await page.waitForTimeout(20);
  sendPresence(idC, "writing");
  const caretC = rowC.locator('[data-working-cursor-caret="true"]');
  await expect(caretC).toBeVisible();

  // Wait one tick so glide #1's async cancel event has had a chance to fire, then scroll 28px.
  await page.waitForTimeout(30);
  await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>(".app-message-timeline");
    if (scroller) scroller.scrollTop = Math.max(0, scroller.scrollTop - 28);
  });

  // Glide #2's scroll listener must remain intact and cancel the glide immediately on scroll.
  await expect.poll(() => caretC.evaluate((el) =>
    el.getAnimations().some((anim) => anim.effect?.getTiming().duration === 260 && anim.playState === "running"),
  )).toBe(false);
});

// Scrolling cancels the cross-block glide. Compare the edge flag with its
// destination in the prose, not a transient x partway through that glide.
async function settledInlineFlagBox(flag: Locator) {
  await expect(flag).toBeVisible();
  await expect.poll(() => flag.evaluate((el) => {
    const caret = el.closest('[data-working-cursor-caret="true"]');
    return caret && getComputedStyle(caret).transform;
  })).toBe("none");
  return flag.boundingBox();
}

test("off-viewport cursors keep the exact horizontal X coordinate they have on screen and never drift on scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 860 });
  const space = workingAgentsSpace(2, "alignx", { focusedInstances: 2 });
  const inst1 = space.agents[0]!.instances[0]!;
  const inst2 = space.agents[1]!.instances[0]!;
  const history = channelHistory(28, "alignx", (row) => {
    if (row === 3) return "Short anchor";
    if (row === 26) return "Medium anchor line placing cursor right";
    return `Filler paragraph ${row}: keeps the channel tall enough to scroll anchored cursors both above and below the viewport.`;
  });
  const topTargetId = history[2]!.messageId;
  const bottomTargetId = history[25]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Filler paragraph 28:");
  await closeChannelDetails(page);

  const sendPresence = (inst: { id: string; label: string }, blockId: string, object: string) => send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId,
      verb: "editing",
      object,
      since: Date.now() - 10_000,
    },
  });

  // Measure and scroll the same list. A visible flag can still belong to
  // the opening preview while the virtual scroller is landing behind it.
  await conversationOpened(page);
  // 1. Place Agent 2 on a long line near the bottom (currently in-view) and record its exact on-screen pill X.
  sendPresence(inst2, bottomTargetId, "长行对齐");
  const bottomRow = page.locator(`[id="message:${bottomTargetId}"]`);
  const bottomInlineFlag = bottomRow.locator('[data-working-cursor-flag="true"]');
  const bottomOnscreenBox = await settledInlineFlagBox(bottomInlineFlag);
  expect(bottomOnscreenBox).not.toBeNull();
  const bottomRowContentLeft = await bottomRow.evaluate((el) => {
    const row = el.querySelector<HTMLElement>(".app-message-row") ?? el;
    return row.getBoundingClientRect().left + (Number.parseFloat(getComputedStyle(row).paddingLeft || "0") || 0);
  });
  expect(bottomOnscreenBox!.x - bottomRowContentLeft).toBeGreaterThan(180);

  // 2. Scroll to the top so Block 26 moves far below the viewport; its off-viewport pill must keep the same X.
  await page.locator(".app-message-timeline").evaluate((el) => { el.scrollTop = 0; });
  const belowEdge = page.getByTestId("working-cursor-edge-below");
  const agent2BelowPill = belowEdge.locator(`[data-offscreen-actor="agent:${inst2.id}"] .app-offscreen-edge-pill`);
  await expect(agent2BelowPill).toBeVisible();
  const agent2OffscreenTopScroll = await agent2BelowPill.boundingBox();
  expect(agent2OffscreenTopScroll).not.toBeNull();
  expect(Math.abs(agent2OffscreenTopScroll!.x - bottomOnscreenBox!.x)).toBeLessThanOrEqual(4);

  // 3. Place Agent 1 on Block 3 (now in-view near the top) and record its exact on-screen pill X.
  sendPresence(inst1, topTargetId, "短行对齐");
  const topRow = page.locator(`[id="message:${topTargetId}"]`);
  const topInlineFlag = topRow.locator('[data-working-cursor-flag="true"]');
  const topOnscreenBox = await settledInlineFlagBox(topInlineFlag);
  expect(topOnscreenBox).not.toBeNull();
  expect(topOnscreenBox!.x).toBeLessThan(bottomOnscreenBox!.x - 100);

  // 4. Scroll down in steps: Block 26 stays below (must NOT drift horizontally), then scroll to bottom so Block 3 goes above.
  await page.locator(".app-message-timeline").evaluate((el) => { el.scrollTop = 360; });
  await page.waitForTimeout(120);
  const agent2MidScroll = await agent2BelowPill.boundingBox();
  expect(agent2MidScroll).not.toBeNull();
  expect(Math.abs(agent2MidScroll!.x - agent2OffscreenTopScroll!.x)).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Jump to end" }).click();
  await expect(bottomRow).toBeVisible();
  const aboveEdge = page.getByTestId("working-cursor-edge-above");
  const agent1AbovePill = aboveEdge.locator(`[data-offscreen-actor="agent:${inst1.id}"] .app-offscreen-edge-pill`);
  await expect(agent1AbovePill).toBeVisible();
  const agent1OffscreenBottom = await agent1AbovePill.boundingBox();
  expect(agent1OffscreenBottom).not.toBeNull();
  expect(Math.abs(agent1OffscreenBottom!.x - topOnscreenBox!.x)).toBeLessThanOrEqual(4);

  // Scrolling partway back up must keep Agent 1's off-viewport pill rock-solid horizontally.
  await page.locator(".app-message-timeline").evaluate((el) => { el.scrollTop = Math.max(0, el.scrollTop - 320); });
  await page.waitForTimeout(160);
  const agent1MidScroll = await agent1AbovePill.boundingBox();
  expect(agent1MidScroll).not.toBeNull();
  expect(Math.abs(agent1MidScroll!.x - agent1OffscreenBottom!.x)).toBeLessThanOrEqual(1);
});

test("single-attention invariant: one Agent Instance never renders two cursors across streaming replies, settling transitions, and persisted work rows", async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 860 });
  const space = workingAgentsSpace(1, "single-attention", { focusedInstances: 1 });
  const inst = space.agents[0]!.instances[0]!;
  const agentSender = {
    kind: "agent" as const,
    identityId: inst.id,
    label: inst.label,
    agentName: space.agents[0]!.name,
    userId: E2E_USER_SENDER.userId,
    email: E2E_USER_SENDER.email,
    instanceId: inst.id,
    instanceLabel: "1",
    channelInstanceId: "1",
  };
  const nowIso = new Date().toISOString();
  const history = [
    ...channelHistory(3, "single-att", (row) => `Block ${row}: baseline prose content.`),
    {
      messageId: "persisted-work-live-1",
      channelId: E2E_CHANNEL.id,
      sequence: 4,
      body: "",
      sentAt: nowIso,
      from: agentSender,
      replyToMessageId: "single-att-1",
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          inProgress: true,
          startedAt: nowIso,
          endedAt: nowIso,
          steps: [{ tool: "Bash", detail: "pnpm test", at: nowIso }],
        },
      },
    },
  ];
  const block1Id = history[0]!.messageId;
  const block2Id = history[1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Block 3: baseline prose content.");
  await closeChannelDetails(page);

  const actorCarets = page.locator(`[data-working-cursor-caret="true"][data-cursor-actor-key="agent:${inst.id}"]`);

  // 1. Persisted inProgress work row + working_presence on Block 1: must show AT MOST 1 cursor.
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId: block1Id,
      verb: "reading",
      since: Date.now() - 2_000,
    },
  });
  await expect(actorCarets).toHaveCount(1);
  await expect(page.locator(`[id="message:${block1Id}"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(1);

  const emitStreamReply = (replyMessageId: string, _segmentId: string, _seq: number, body: string) => {
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: { actor: { kind: "agent", id: inst.id, name: inst.label }, blockId: replyMessageId, verb: "writing", since: Date.now() },
    });
    send({
      type: "channel_block_state",
      channelId: E2E_CHANNEL.id,
      blockId: replyMessageId,
      entityVersion: 0,
      liveRev: 1,
      status: "streaming",
      body,
      from: agentSender,
    });
  };

  // 2. Agent starts streaming reply-1 -> Hub moves authoritative working_presence to reply-1; single cursor moves to reply-1.
  emitStreamReply("reply-live-1", "seg-reply-1", 1, "First streaming progress update.");
  await expect(page.locator('[id="message:reply-live-1"]')).toBeVisible();
  await expect(actorCarets).toHaveCount(1);
  await expect(page.locator(`[id="message:reply-live-1"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(1);
  await expect(page.locator(`[id="message:${block1Id}"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(0);

  // 3. reply-1 finishes into 10s settling window while Agent moves on to tool work on Block 2 -> ZERO cursor on reply-1, 1 cursor on Block 2.
  send({
    type: "instance_live",
    channelId: E2E_CHANNEL.id,
    instanceId: inst.id,
    actorName: inst.label,
    seq: 2,
    segmentId: "seg-tool-2",
    state: "tool",
    toolName: "Bash",
    toolDetail: "pnpm check",
    anchorMessageId: block2Id,
    workingPresence: { blockId: block2Id, verb: "tool", object: "Bash · pnpm check" },
  });
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: inst.id, name: inst.label },
      blockId: block2Id,
      verb: "tool",
      object: "Bash · pnpm check",
      since: Date.now(),
    },
  });
  await expect(page.locator(`[id="message:${block2Id}"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(1);
  await expect(page.locator(`[id="message:reply-live-1"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(0);
  await expect(actorCarets).toHaveCount(1);

  // 4. Agent starts a second streaming reply-2 while reply-1 is STILL settling -> 1 cursor on reply-2, 0 on reply-1 and Block 2.
  emitStreamReply("reply-live-2", "seg-reply-2", 3, "Second streaming reply.");
  await expect(page.locator('[id="message:reply-live-2"]')).toBeVisible();
  await expect(page.locator(`[id="message:reply-live-2"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(1);
  await expect(page.locator(`[id="message:reply-live-1"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(0);
  await expect(page.locator(`[id="message:${block2Id}"] [data-cursor-actor-key="agent:${inst.id}"]`)).toHaveCount(0);
  await expect(actorCarets).toHaveCount(1);
});

test("a long comment reply keeps its cursor at the fold until expanded", async ({ page }) => {
  const space = workingAgentsSpace(1, "fold");
  const agent = space.agents[0]!.instances[0]!;
  const [host, thread, reply, last, more] = channelHistory(5, "fold", () => "");
  const send = await openWorkingAgentsSpace(page, space, [
    { ...host, body: "Review this paragraph." },
    { ...thread, body: ["```comment", `target: ${host!.messageId}`, "quote: paragraph", "```", "What changed?"].join("\n") },
    { ...reply, parentMessageId: thread!.messageId, body: "A long explanation. ".repeat(220) },
    { ...last, parentMessageId: thread!.messageId, body: "Thanks for the details." },
    // Give the reader enough content below the thread to scroll away from its end.
    { ...more, body: "After the discussion. ".repeat(310) },
  ], "After the discussion.");
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByTestId("virtuoso-item-list")).toBeVisible();
  const scrollToStart = async () => {
    await timeline.hover();
    await page.mouse.wheel(0, -await timeline.evaluate((root) => root.scrollHeight));
    await expect.poll(() => timeline.evaluate((root) => root.scrollTop)).toBe(0);
  };
  await scrollToStart();
  const card = page.getByTestId("inline-comment-thread");
  const expand = card.locator('[data-action="expand-comment-entry"]');
  await expect(expand).toBeInViewport();
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: agent.id, name: agent.label },
      blockId: reply!.messageId, verb: "thinking", since: Date.now(),
    },
  });

  const caret = card.locator(`[data-cursor-actor-key="agent:${agent.id}"]`);
  const below = page.getByTestId("working-cursor-edge-below");
  await expect(caret).toBeInViewport();
  await expect(below).toHaveCount(0);

  await expand.click();
  await expect(card.locator('[data-action="collapse-comment-entry"]')).toBeVisible();
  // Browser scroll anchoring can keep the reply end visible. Check the
  // caret at the new end, then move the viewport away before checking the rail.
  const expanded = card.locator('[data-comment-body-clamped="false"]').filter({ hasText: "A long explanation." });
  await expect.poll(async () => {
    const text = await expanded.boundingBox();
    const cursor = await caret.boundingBox();
    return !!text && !!cursor && Math.abs(text.y + text.height - cursor.y) <= cursor.height;
  }).toBe(true);
  await scrollToStart();
  await expect(caret).not.toBeInViewport();
  const jump = below.locator(`[data-offscreen-actor="agent:${agent.id}"]`);
  await expect(jump).toBeVisible();
  await jump.click();
  await expect(caret).toBeInViewport();
  await card.locator('[data-action="collapse-comment-entry"]').click();
  await expect(caret).toBeInViewport();
  await expect(below).toHaveCount(0);
});

test("clicking an offscreen cursor pill scrolls directly to the cursor inside a tall block and resolves hosted-comment/filtered targets when hasMore is true", async ({ page }) => {
  const space = workingAgentsSpace(2, "tall-jump", { focusedInstances: 2 });
  const tallAgent = space.agents[0]!.instances[0]!;
  const commentAgent = space.agents[1]!.instances[0]!;
  const longDiffLines = Array.from({ length: 70 }, (_, idx) => (
    idx % 2 === 0
      ? `-test("case ${idx}: old cargo fetch timeout retries downloaded crates")`
      : `+test("case ${idx}: cargo dependency fetch hitting process timeout retries")`
  )).join("\n");
  const tallBody = `Tall diff summary paragraph with enough context to exceed the viewport height.\n\n\`\`\`diff\n${longDiffLines}\n\`\`\`\n\nTail marker line at the bottom of the tall diff block.`;
  const baseHistory = channelHistory(16, "tall-jump", (row) => {
    if (row === 3) return "Anchored target paragraph containing the exact quoted phrase for inline comment review.";
    if (row === 6) return tallBody;
    return `Section ${row}: ${"Follow-up context paragraph. ".repeat(14)}`;
  });
  const targetForComment = baseHistory[2]!;
  const tallRow = baseHistory[5]!;
  const hostedCommentId = "tall-jump-hosted-comment";
  const hostedComment = {
    messageId: hostedCommentId,
    channelId: E2E_CHANNEL.id,
    sequence: 17,
    body: [
      "```comment",
      `target: ${targetForComment.messageId}`,
      "quote: exact quoted phrase",
      "status: open",
      "```",
      "Please inspect this quoted phrase.",
    ].join("\n"),
    sentAt: new Date(Date.parse(baseHistory[baseHistory.length - 1]!.sentAt) + 1_000).toISOString(),
    from: E2E_USER_SENDER,
    reactions: [],
    annotations: [],
    attachments: [],
  };
  const history = [...baseHistory, hostedComment];

  const send = await openWorkingAgentsSpace(page, space, history, "Section 16:", { hasMore: true });

  // 1. Place tallAgent on the tall diff block (whose rendered cursor sits at the bottom of the ~1600px block)
  // and commentAgent on the hosted inline comment (filtered out of standalone rows while hasMore=true).
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: tallAgent.id, name: tallAgent.label },
      blockId: tallRow.messageId,
      verb: "thinking",
      since: Date.now() - 29_000,
    },
  });
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: commentAgent.id, name: commentAgent.label },
      blockId: hostedCommentId,
      verb: "thinking",
      since: Date.now() - 15_000,
    },
  });

  const aboveRail = page.getByTestId("working-cursor-edge-above");
  const commentPill = aboveRail.locator(`[data-offscreen-actor="agent:${commentAgent.id}"]`);
  await expect(commentPill).toBeVisible();

  // Clicking the hosted-comment agent pill must jump cleanly to the target host block instead of no-oping.
  await commentPill.click();
  const commentTargetCaret = page.locator(`[id="message:${targetForComment.messageId}"] [data-cursor-actor-key="agent:${commentAgent.id}"]`);
  await expect(commentTargetCaret).toBeVisible();
  await expectInTimelineViewport(commentTargetCaret);

  // 2. Scroll to the TOP of the tall diff block (expanding its long-code fold if collapsed by default)
  // so the tall block itself is partially on screen while tallAgent's cursor at the bottom sits offscreen below.
  const scrollRoot = page.locator(".app-message-timeline");
  const tallRowLocator = page.locator(`[id="message:${tallRow.messageId}"]`);
  await tallRowLocator.scrollIntoViewIfNeeded();
  const expandCodeBtn = tallRowLocator.getByRole("button", { name: /Show all \d+ lines/i });
  if (await expandCodeBtn.isVisible().catch(() => false)) {
    await expandCodeBtn.click();
  }
  await scrollRoot.evaluate((root, id) => {
    const row = document.getElementById(`message:${id}`);
    if (!row) return;
    const rowRect = row.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    root.scrollTop += rowRect.top - rootRect.top;
  }, tallRow.messageId);

  const belowRail = page.getByTestId("working-cursor-edge-below");
  const tallBelowPill = belowRail.locator(`[data-offscreen-actor="agent:${tallAgent.id}"]`);
  await expect(tallBelowPill).toBeVisible();

  // Clicking the offscreen pill must scroll directly to tallAgent's cursor at the bottom of the tall block
  // rather than stopping at the tall block's center or returning early.
  await tallBelowPill.click();
  const tallCaret = page.locator(`[id="message:${tallRow.messageId}"] [data-cursor-actor-key="agent:${tallAgent.id}"]`);
  await expect(tallCaret).toBeVisible();
  await expectInTimelineViewport(tallCaret);
  await expect(tallBelowPill).toHaveCount(0);

  // 3. Character-exact working_presence (`charOffset`): moving tallAgent's cursor to the FIRST paragraph
  // of the same tall block places the caret at that character (near the top, offscreen above while we sit at the bottom),
  // and clicking the top offscreen pill scrolls directly back up to that exact character position.
  const introAnchorText = "Tall diff summary paragraph";
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: tallAgent.id, name: tallAgent.label },
      blockId: tallRow.messageId,
      charOffset: introAnchorText.length,
      charEnd: introAnchorText.length,
      verb: "editing",
      since: Date.now() - 5_000,
    },
  });
  const tallAbovePill = aboveRail.locator(`[data-offscreen-actor="agent:${tallAgent.id}"]`);
  await expect(tallAbovePill).toBeVisible();
  await tallAbovePill.click();
  await expectInTimelineViewport(tallCaret);
  await expect(tallAbovePill).toHaveCount(0);
});

test("a single presence frame with the opening history shows the offscreen agent without scrolling", async ({ page }) => {
  const space = workingAgentsSpace(1, "opening", { focusedInstances: 1 });
  const instance = space.agents[0]!.instances[0]!;
  const history = channelHistory(40, "opening-target", (row) => `Section ${row}: ${"Detailed status. ".repeat(20)}`);
  let sent = false;
  await openWorkingAgentsSpace(page, space, history, "Section 40:", {
    routeSocket: (target, onFrame) => routeHumanSocket(target, (frame, reply, connection) => {
      onFrame?.(frame, reply, connection);
      if (sent || frame.type !== "user_focus_channel" || frame.channelId !== E2E_CHANNEL.id) return;
      sent = true;
      reply({ type: "working_presence", channelId: E2E_CHANNEL.id, record: {
        actor: { kind: "agent", id: instance.id, name: instance.label },
        blockId: history[2]!.messageId, verb: "thinking", since: Date.now(),
      } });
    }),
  });

  const rail = page.getByTestId("working-cursor-edge-above");
  await expect(rail.locator(`[data-offscreen-actor="agent:${instance.id}"]`)).toBeVisible();
});
