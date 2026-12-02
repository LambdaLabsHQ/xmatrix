import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, E2E_MOBILE_CONTEXT, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";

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
  // Active block carries an actor-colored left vertical bar, a top-left flag flush with the bar's top,
  // and a blinking inline caret at the end of the text (zero avatars stamped on the block).
  const cursorLine = targetRow.locator("[data-working-cursor-line]");
  await expect(cursorLine).toBeVisible();
  const blockTag = targetRow.locator("[data-working-cursor-label]");
  await expect(blockTag).toBeVisible();
  await expect(blockTag).toContainText(`${space.agents[0]!.instances[0]!.label} 正在改`);
  await expect(blockTag.locator(".identity-avatar, img, svg")).toHaveCount(0);
  await expect(targetRow.locator(".message-author-avatar")).toHaveCount(0);
  const inlineCaret = targetRow.locator('[data-working-cursor-caret="true"]');
  await expect(inlineCaret).toBeVisible();

  const cursorGeometry = await targetRow.evaluate((row) => {
    const line = row.querySelector<HTMLElement>("[data-working-cursor-line]")!;
    const label = row.querySelector<HTMLElement>("[data-working-cursor-label]")!;
    const caret = row.querySelector<HTMLElement>('[data-working-cursor-caret="true"]')!;
    const body = row.querySelector<HTMLElement>(".rich-message")!;
    const rRect = row.getBoundingClientRect();
    const lRect = line.getBoundingClientRect();
    const tagRect = label.getBoundingClientRect();
    const cRect = caret.getBoundingClientRect();
    const bRect = body.getBoundingClientRect();
    return {
      rowBoxShadow: getComputedStyle(row).boxShadow,
      lineBg: getComputedStyle(line).backgroundColor,
      labelBg: getComputedStyle(label).backgroundColor,
      caretBg: getComputedStyle(caret).backgroundColor,
      tagAlignedToLineLeft: Math.abs(tagRect.left - lRect.left) <= 3,
      tagAttachedAboveLine: tagRect.top <= lRect.top && Math.abs(tagRect.bottom - lRect.top) <= 2.5,
      tagGapToFirstLine: bRect.top - tagRect.bottom,
      tagOnLeftHalf: tagRect.left < rRect.left + rRect.width / 3,
      caretWidth: cRect.width,
      caretHeight: cRect.height,
    };
  });
  // Jump-highlighted cursor block draws ONLY the single actor-colored vertical bar (no duplicate black inset shadow).
  expect(cursorGeometry.rowBoxShadow).toBe("none");
  expect(cursorGeometry.lineBg).toBe(cursorGeometry.labelBg);
  expect(cursorGeometry.caretBg).toBe(cursorGeometry.labelBg);
  expect(cursorGeometry.tagAlignedToLineLeft).toBe(true);
  expect(cursorGeometry.tagAttachedAboveLine).toBe(true);
  expect(cursorGeometry.tagGapToFirstLine).toBeGreaterThanOrEqual(-2);
  expect(cursorGeometry.tagGapToFirstLine).toBeLessThanOrEqual(8);
  expect(cursorGeometry.tagOnLeftHalf).toBe(true);
  expect(cursorGeometry.caretWidth).toBeGreaterThanOrEqual(1.5);
  expect(cursorGeometry.caretHeight).toBeGreaterThanOrEqual(10);

  // Two remote Human cursors alongside the Agent cursor: all three render with pairwise distinct colors.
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
  await expect(humanRow.locator("[data-working-cursor-line]")).toBeVisible();
  await expect(humanRow.locator('[data-working-cursor-label][data-working-cursor-actor-kind="user"]')).toContainText("Bob 正在改");
  await expect(humanRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await expect(thirdRow.locator("[data-working-cursor-line]")).toBeVisible();
  await expect(thirdRow.locator('[data-working-cursor-label][data-working-cursor-actor-kind="user"]')).toContainText("Cara 正在写");
  await expect(thirdRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();

  const distinctColors = await page.evaluate(([id1, id2, id3]) => {
    return [id1, id2, id3].map((id) => {
      const label = document.querySelector<HTMLElement>(`[id="message:${id}"] [data-working-cursor-label]`)!;
      return getComputedStyle(label).backgroundColor;
    });
  }, [targetOldId, humanTargetId, thirdTargetId] as const);
  expect(new Set(distinctColors).size).toBe(3);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/cursor-old-block-1280.png` });
  }

  // Off-viewport edge counters live in dedicated slots outside the scrolling prose area (never covering message text).
  const belowCounter = page.getByTestId("working-cursor-edge-below");
  await expect(belowCounter).toBeVisible();
  await expect(belowCounter).toContainText("下面 1 块在变");
  const bottomSlotBox = await page.locator("[data-timeline-bottom-slot]").boundingBox();
  const scrollBox = await page.locator(".app-message-timeline").boundingBox();
  expect(bottomSlotBox).not.toBeNull();
  expect(scrollBox).not.toBeNull();
  expect(bottomSlotBox!.y).toBeGreaterThanOrEqual(scrollBox!.y + scrollBox!.height - 1);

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

  const rail = page.locator(".app-details");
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

  // Hovering a continuation block reveals author + timestamp AND the compact hover toolbar
  // inside its own 24px top margin rail — strictly zero intersection with ANY text line rect
  // of ANY visible block (including full-width lines above and below).
  const contRow = page.locator('.app-message-row[data-continuation="true"]').last();
  await expect(contRow).toBeVisible();
  await contRow.hover();
  const contHead = contRow.locator(".app-message-head");
  const hoverToolbar = contRow.locator(".app-message-hover-toolbar");
  await expect(contHead).toHaveCSS("opacity", "1");
  await expect(hoverToolbar).toHaveCSS("opacity", "1");
  await expect(contHead).toContainText("E2E Tester");
  await expect(contRow.locator(".app-message-continuation-time")).toHaveCount(0);

  const assertZeroTextLineOverlap = async () => {
    const overlaps = await page.evaluate(() => {
      const toolbar = document.querySelector<HTMLElement>(".app-message-row:hover .app-message-hover-toolbar [role='toolbar']");
      const head = document.querySelector<HTMLElement>(".app-message-row:hover .app-message-head");
      const legacyTime = document.querySelector<HTMLElement>(".app-message-row:hover .app-message-continuation-time");
      const targets = [
        toolbar ? { name: "toolbar", rect: toolbar.getBoundingClientRect() } : null,
        head ? { name: "head", rect: head.getBoundingClientRect() } : null,
        legacyTime ? { name: "continuation-time", rect: legacyTime.getBoundingClientRect() } : null,
      ].filter((item): item is { name: string; rect: DOMRect } => Boolean(item && item.rect.width > 0 && item.rect.height > 0));
      const hits: Array<{ name: string; text: string; target: { top: number; bottom: number }; line: { top: number; bottom: number } }> = [];
      for (const body of document.querySelectorAll<HTMLElement>(".app-message-timeline .rich-message")) {
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          if (!node.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const line of Array.from(range.getClientRects())) {
            if (line.width === 0 || line.height === 0) continue;
            for (const target of targets) {
              const xOverlap = target.rect.left < line.right - 0.5 && target.rect.right > line.left + 0.5;
              const yOverlap = target.rect.top < line.bottom - 0.5 && target.rect.bottom > line.top + 0.5;
              if (xOverlap && yOverlap) {
                hits.push({
                  name: target.name,
                  text: node.textContent.slice(0, 40),
                  target: { top: Math.round(target.rect.top), bottom: Math.round(target.rect.bottom) },
                  line: { top: Math.round(line.top), bottom: Math.round(line.bottom) },
                });
              }
            }
          }
        }
      }
      return { targetCount: targets.length, hits };
    });
    expect(overlaps.targetCount).toBe(2);
    expect(overlaps.hits).toEqual([]);
  };

  await assertZeroTextLineOverlap();

  await page.screenshot({ path: testInfo.outputPath("compact-rail-and-continuation-provenance.png") });

  // Also verify hovering the topmost row at the top of the timeline never intersects its first line.
  const firstRow = page.locator('[id="message:cont-1"] .app-message-row');
  await page.locator('[data-rail-agent]').first().locator("button").nth(1).click();
  await expect(firstRow).toBeVisible();
  await firstRow.hover();
  await expect(firstRow.locator(".app-message-hover-toolbar")).toHaveCSS("opacity", "1");
  await assertZeroTextLineOverlap();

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

  test("mobile 390px tap on a continuation block reveals inline author and timestamp exactly once", async ({ page }, testInfo) => {
    const space = workingAgentsSpace(1, "mobcont", { focusedInstances: 1 });
    const history = channelHistory(6, "mcont", (row) => `Mobile block ${row}: tapping reveals author and timestamp even for continuations.`).map((msg) => ({
      ...msg,
      from: { ...(msg.from as Record<string, unknown>), identityId: "user:e2e-user" },
    }));
    await openWorkingAgentsSpace(page, space, history, "Mobile block 6:");

    const contRow = page.locator('.app-message-row[data-continuation="true"]').last();
    await expect(contRow).toBeVisible();
    await contRow.tap();
    // Desktop hover provenance head must stay invisible & non-interactive on touch screens so provenance appears only once.
    const desktopHead = contRow.locator(".app-message-head");
    await expect(desktopHead).toHaveCSS("opacity", "0");
    await expect(desktopHead).toHaveCSS("pointer-events", "none");
    const provenance = contRow.getByTestId("mobile-block-provenance");
    await expect(provenance).toBeVisible();
    await expect(provenance).toContainText("E2E Tester");
    await expect(provenance).toContainText("UTC");
    await expect(provenance.locator(".identity-avatar, img, svg")).toHaveCount(0);
    await expect(contRow.getByTestId("mobile-block-provenance")).toHaveCount(1);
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

  // When the tall active block's top edge scrolls above the scrollport, its tag moves out of
  // prose into [data-timeline-top-slot] (zero prose overlap, zero top-edge clipping).
  const topSlotTag = page.locator('[data-timeline-top-slot] [data-working-cursor-label][data-working-cursor-top-slot="true"]');
  await expect(topSlotTag).toBeVisible();
  await expect(tallRow.locator("[data-working-cursor-label]")).toHaveCount(0);

  const nornCodeScroll = page.locator('[id="message:p2-norn-block"] .message-code-scroll');
  await expect(nornCodeScroll).toBeVisible();

  const geometry = await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>(".app-message-timeline")!;
    const row = document.getElementById("message:p2-tall-block")!;
    const label = document.querySelector<HTMLElement>('[data-timeline-top-slot] [data-working-cursor-label][data-working-cursor-top-slot="true"]')!;
    const codeScroll = document.querySelector<HTMLElement>('#message\\:p2-norn-block .message-code-scroll')!;
    const sRect = scroller.getBoundingClientRect();
    const rRect = row.getBoundingClientRect();
    const lRect = label.getBoundingClientRect();
    const initialOverflow = codeScroll.scrollWidth > codeScroll.clientWidth;
    codeScroll.scrollLeft = codeScroll.scrollWidth;
    const scrolledLeft = codeScroll.scrollLeft;
    return {
      rowTopAboveScrollport: rRect.top < sRect.top - 100,
      labelBottomAtOrAboveScrollportTop: lRect.bottom <= sRect.top + 1,
      initialOverflow,
      scrolledLeft,
      pageHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      codeTextContainsEndToken: codeScroll.textContent?.includes("END_OF_NORN_LINE_TOKEN") ?? false,
    };
  });

  // P2-7: tall active block's top scrolled off-screen -> tag rides outside scrollport in top slot.
  expect(geometry.rowTopAboveScrollport).toBe(true);
  expect(geometry.labelBottomAtOrAboveScrollportTop).toBe(true);

  // Scrolling the tall block's top back into view returns the tag to the block's own top-right rail.
  await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>(".app-message-timeline")!;
    scroller.scrollTop = 0;
  });
  await expect(tallRow.locator("[data-working-cursor-label]")).toBeVisible();
  await expect(topSlotTag).toHaveCount(0);

  // P2-8: long single-line Norn code block scrolls horizontally with full text reachable and zero page overflow.
  expect(geometry.initialOverflow).toBe(true);
  expect(geometry.scrolledLeft).toBeGreaterThan(100);
  expect(geometry.pageHorizontalOverflow).toBe(false);
  expect(geometry.codeTextContainsEndToken).toBe(true);

  // Ctrl+K opens workspace search even while focus is inside the editable composer.
  const composer = page.getByRole("textbox", { name: "Message composer" });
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
    const startedAt = new Date(Date.now() - 62_000).toISOString();
    const editedAt = new Date(Date.now() - 5_000).toISOString();
    const steps = Array.from({ length: 10 }, (_, idx) => ({
      tool: idx === 9 ? "Edit" : "Read",
      detail: `apps/web/src/components/dashboard/file-${idx + 1}.tsx`,
      at: new Date(Date.now() - (60 - idx * 5) * 1000).toISOString(),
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
        since: Date.now() - 62_000,
      },
    });

    const workRow = page.locator(`[id="message:${workMessageId}"]`);
    const pill = workRow.locator(".app-work-fold-head");
    const elapsed = workRow.locator("[data-work-elapsed]");
    const traceBtn = workRow.locator('button[data-action="trace"]');
    const stopBtn = workRow.locator('button[data-action="stop"]');
    await expect(pill).toBeVisible();
    // On touch (`@media(hover:none)`), Trace & Stop are visible without hovering, and no hover toolbar exists.
    await expect(traceBtn).toBeVisible();
    await expect(stopBtn).toBeVisible();
    await expect(workRow.locator(".app-message-hover-toolbar")).toHaveCount(0);

    // 1. No duplicate working-cursor tag on the live work row itself.
    await expect(workRow.locator("[data-working-cursor-label]")).toHaveCount(0);
    // 2. Collapsed pill MUST NOT show a blinking caret (caret belongs only in expanded live prose/tail).
    await expect(workRow.locator('[data-working-cursor-caret="true"]')).toHaveCount(0);
    // 3. No `edited` timestamp shown on live work row even though `editedAt` is set on the message.
    await expect(workRow).not.toContainText(/edited\s+\d/i);
    // 4. Elapsed time (`working 1m 02s`) is preserved untruncated while `10 actions` is dropped at 390px.
    await expect(elapsed).toBeVisible();
    await expect(elapsed).toHaveText(/^working 1m 0\ds$/);

    // 5. Zero overlap between the pill and Trace/Stop, single line (no wrapping), elapsed time unclipped.
    const layout = await workRow.evaluate((row) => {
      const pEl = row.querySelector<HTMLElement>(".app-work-fold-head")!;
      const eEl = row.querySelector<HTMLElement>("[data-work-elapsed]")!;
      const p = pEl.getBoundingClientRect();
      const e = eEl.getBoundingClientRect();
      const t = row.querySelector<HTMLElement>('button[data-action="trace"]')!.getBoundingClientRect();
      const s = row.querySelector<HTMLElement>('button[data-action="stop"]')!.getBoundingClientRect();
      return {
        pillRight: p.right,
        traceLeft: t.left,
        traceRight: t.right,
        stopLeft: s.left,
        pillMidY: p.top + p.height / 2,
        traceMidY: t.top + t.height / 2,
        stopMidY: s.top + s.height / 2,
        pillOverflow: getComputedStyle(pEl).overflow,
        elapsedUntruncated: eEl.scrollWidth <= eEl.clientWidth + 1 && e.right <= p.right + 1,
        actionsVisible: Array.from(pEl.querySelectorAll("span")).some((el) => el.textContent?.includes("actions") && getComputedStyle(el).display !== "none"),
      };
    });
    expect(layout.pillOverflow).toBe("hidden");
    expect(layout.elapsedUntruncated).toBe(true);
    expect(layout.actionsVisible).toBe(false);
    expect(layout.pillRight).toBeLessThanOrEqual(layout.traceLeft + 1);
    expect(layout.traceRight).toBeLessThanOrEqual(layout.stopLeft + 1);
    expect(Math.abs(layout.traceMidY - layout.pillMidY)).toBeLessThan(8);
    expect(Math.abs(layout.stopMidY - layout.traceMidY)).toBeLessThan(4);

    if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/work-row-narrow-390.png` });
    }

    // 6. Expanding the work row while live thinking shows the blinking caret at the end of the expanded live tail.
    send({
      type: "instance_live",
      instanceId: inst.id,
      channelId: E2E_CHANNEL.id,
      seq: 1,
      segmentId: "seg-narrow",
      state: "thinking",
      workMessageId,
    });
    await pill.tap();
    await expect(workRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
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

  let seq = 0;
  const live = (fields: Record<string, unknown>) => send({
    type: "instance_live",
    instanceId: inst.id,
    channelId: E2E_CHANNEL.id,
    seq: ++seq,
    segmentId: "seg-caret",
    state: "writing",
    ...fields,
  });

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
  // No duplicate "Writing" LiveWorkMark line when the cursor flag already announces streaming.
  await expect(row.locator(".app-live-work-mark")).toHaveCount(0);
  await expect(row.getByRole("status", { name: "Writing" })).toBeVisible();
  const streamFlagGap = await row.evaluate((el) => {
    const label = el.querySelector<HTMLElement>("[data-working-cursor-label]")!;
    const body = el.querySelector<HTMLElement>(".rich-message")!;
    return body.getBoundingClientRect().top - label.getBoundingClientRect().bottom;
  });
  expect(streamFlagGap).toBeGreaterThanOrEqual(-2);
  expect(streamFlagGap).toBeLessThanOrEqual(8);
  const tail1 = await inspectCaretTail(row);
  expect(tail1?.isLastVisibleNode).toBe(true);
  expect(tail1?.lastCharRight).not.toBeNull();
  expect(tail1!.caretLeft).toBeGreaterThanOrEqual(tail1!.lastCharRight! - 2);
  expect(Math.abs(tail1!.caretTop - tail1!.lastCharTop!)).toBeLessThan(8);

  // Chunk 2: moves into a second paragraph; caret follows to the end of paragraph 2!
  live({ replyMessageId: "stream-caret-1", append: "，继续补全。\n\n第二段换行后的末尾文字" });
  await expect(row).toContainText("第二段换行后的末尾文字");
  const tail2 = await inspectCaretTail(row);
  expect(tail2?.isLastVisibleNode).toBe(true);
  expect(tail2!.caretTop).toBeGreaterThan(tail1!.caretTop + 12);
  expect(tail2!.caretLeft).toBeGreaterThanOrEqual(tail2!.lastCharRight! - 2);
  expect(Math.abs(tail2!.caretTop - tail2!.lastCharTop!)).toBeLessThan(8);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/streaming-caret-1280.png` });
  }

  // Finalize: committed message lands and instance idles -> caret disappears immediately.
  send({
    type: "channel_message_received",
    message: {
      messageId: "stream-caret-1",
      channelId: E2E_CHANNEL.id,
      sequence: 10,
      body: "第一段正在流出，继续补全。\n\n第二段换行后的末尾文字。",
      sentAt: new Date().toISOString(),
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
    },
  });
  live({ state: "idle" });
  await expect(row).toContainText("第二段换行后的末尾文字。");
  await expect(row.locator('[data-working-cursor-caret="true"]')).toHaveCount(0);
});
