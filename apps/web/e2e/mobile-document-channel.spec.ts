import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, E2E_MOBILE_CONTEXT, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";

test.use({ ...E2E_MOBILE_CONTEXT });

function emitMobileCursor(
  send: (frame: Record<string, unknown>) => void,
  inst: { id: string; label: string },
  blockId: string,
  verb: string,
  object: string,
  ageMs: number,
  waitingOnViewer = false,
) {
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
}

function expectNoShadow(boxShadow: string) {
  if (boxShadow === "none") return;
  const layers = boxShadow.split(/,(?![^(]*\))/).map((layer) => layer.trim());
  for (const layer of layers) {
    expect(layer).toMatch(/^rgba\(0,\s*0,\s*0,\s*0\)\s+0px\s+0px\s+0px\s+0px$/);
  }
}

test("mobile document channel: idle hides run bar, generous margins, working cursor bar/sheet, off-viewport counters, and a single tap edits without an action bar", async ({ page }, testInfo) => {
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

  const history = channelHistory(24, "block", (row) => row === 24
    ? "Section 24: Ready."
    : `Section ${row}: Warm-paper document block verifying generous mobile margins, working cursors, and block placement.`);
  const topOldId = history[2]!.messageId;
  const crowdedId = history[history.length - 2]!.messageId;
  const bottomId = history[history.length - 1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "Section 24:", {
    routeSocket: (target, onFrame) => routeHumanSocket(target, (frame: HumanSocketFrame, reply, connection) => {
      onFrame(frame, reply, connection);
    }),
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

  // 2. Active working agent off-viewport above + another agent waiting on viewer at bottom:
  //    duplicate MobileRunStatusBar stays absent (0px); off-viewport pure solid-color cursor flags surface the active agent cleanly.
  emitMobileCursor(send, space.agents[0]!.instances[0]!, topOldId, "editing", "工作光标", 18_000);
  // A crowded last line moves the waiting label to the rail instead of covering prose.
  const mobileRail = page.getByTestId("mobile-cursor-rail");
  const waitingAvatar = mobileRail.locator(`[data-mobile-cursor-rail-actor="agent:${waiterInstanceId}"]`);
  const crowdedFlag = page.locator(`[id="message:${crowdedId}"] [data-working-cursor-flag="true"]`);
  emitMobileCursor(send, space.agents[1]!.instances[0]!, crowdedId, "waiting", "批准发布", 45_000, true);
  await expect(crowdedFlag).toHaveAttribute("data-mobile-rail-fallback", "");
  await expect(crowdedFlag).toBeHidden();
  await expect(waitingAvatar).toBeVisible();
  await expect(waitingAvatar).toHaveAttribute("data-mobile-cursor-rail-direction", "in");
  await expect(waitingAvatar).toHaveAttribute("data-block-id", crowdedId);
  emitMobileCursor(send, space.agents[1]!.instances[0]!, bottomId, "waiting", "批准发布", 45_000, true);

  await expect(page.getByTestId("mobile-run-status-bar")).toHaveCount(0);

  // Waiting blocks never stack a left vertical bar or typing state; when trailing space on
  // the last line is clear, mobile shows the inline nameplate directly without duplicating
  // an in-view avatar in MobileCursorRail (which still anchors the off-viewport agent above).
  await expect(bottomRow.locator("[data-working-cursor-line]")).toHaveCount(0);
  await expect(bottomRow.locator('[data-working-cursor-typing="true"]')).toHaveCount(0);
  await expect(bottomRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await expect(bottomRow.locator('[data-working-cursor-flag="true"]')).toBeVisible();

  // Separate top/bottom edge pill rails are retired on mobile; off-viewport avatars pin in
  // the fixed-X right column with flat paper styling (zero shadow).
  await expect(page.getByTestId("working-cursor-edge-above")).toHaveCount(0);
  await expect(mobileRail).toBeVisible();
  const aboveAvatar = mobileRail.locator(`[data-mobile-cursor-rail-actor="agent:${editorInstanceId}"]`);
  await expect(aboveAvatar).toBeVisible();
  await expect(aboveAvatar).toHaveAttribute("data-mobile-cursor-rail-direction", "above");
  await expect(waitingAvatar).toHaveCount(0);
  expectNoShadow(await aboveAvatar.evaluate((el) => getComputedStyle(el).boxShadow));
  await page.screenshot({ path: testInfo.outputPath("mobile-02-active-waiting.png") });

  // 3. Tapping the off-viewport right-rail avatar jumps directly to the edited block;
  //    once the waiting agent scrolls off-screen below, it surfaces on MobileCursorRail.
  await aboveAvatar.tap();
  const topOldRow = page.locator(`[id="message:${topOldId}"]`);
  await expect(topOldRow).toBeVisible();
  await expect(topOldRow).toHaveAttribute("data-working-cursor-active", "true");
  await expect(topOldRow.locator('[data-working-cursor-caret="true"]')).toBeVisible();
  await expect(page.getByTestId("working-cursor-edge-below")).toHaveCount(0);
  await expect(waitingAvatar).toBeVisible();
  await expect(waitingAvatar).toHaveAttribute("data-mobile-cursor-rail-direction", "below");
  await expect(waitingAvatar).toHaveAttribute("data-waiting-on-viewer", "true");
  // Jumping onto a block that already has an active collaborative caret must not stack
  // an outer inset bar or legacy working-cursor side line.
  expectNoShadow(await topOldRow.evaluate((el) => getComputedStyle(el).boxShadow));
  await expect(topOldRow.locator("[data-working-cursor-line], [data-write-target-line]")).toHaveCount(0);

  // 4. A single tap enters borderless inline edit directly without an action bar, provenance, or insert slot.
  await expect(page.locator(".app-composer")).toHaveCount(0);
  await topOldRow.locator(".rich-message").tap();
  await expect(topOldRow.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
  await expect(topOldRow.getByTestId("mobile-block-provenance")).toHaveCount(0);
  await expect(topOldRow.locator(`[data-live-insert-slot="${topOldId}"]`)).toHaveCount(0);
  await expect(topOldRow.locator('[data-live-block-editor="edit"]')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("mobile-04-tap-edits-inline.png") });
});

test("mobile 390x844 with 1 pending approval card keeps >=60% readable prose, scrolls summary out of fixed chrome, opens approval sheet, and stays aligned at tail", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const space = workingAgentsSpace(2, "approval", { focusedInstances: 2 });
  space.channels[0]!.summary = "Architecture alignment, release verification, and mobile readability checklist for this channel.";
  const history = channelHistory(24, "apv", (row) => (
    `Section ${row}: Mobile document channel paragraph verifying readable viewport height, scrolling summary plaque, and collapsed pending approval bar.`
  ));
  const topOldId = history[2]!.messageId;
  const bottomId = history[history.length - 1]!.messageId;

  const emailRequest = {
    requestId: "mobile-email-req-1",
    channelId: E2E_CHANNEL.id,
    providerId: "gmail",
    actionId: "send",
    requestedBy: "e2e-user",
    expiresAt: "2026-12-31T00:00:00.000Z",
    preview: {
      from: "agent@example.test",
      to: "team@example.test",
      subject: "Beta 72 release notes",
      body: "Summary of mobile approvals and jump stability verification.",
    },
  };

  const send = await openWorkingAgentsSpace(page, space, history, "Section 24:", {
    fixtures: async () => {
      await fixtureJson(
        page,
        "mobile-connector-asks",
        `**/api/xmatrix/channels/${E2E_CHANNEL.id}/connector-action-requests`,
        { requests: [emailRequest] },
      );
      await fixtureJson(
        page,
        "mobile-connector-decision",
        `**/api/xmatrix/channels/${E2E_CHANNEL.id}/connector-action-requests/${emailRequest.requestId}`,
        { request: { ...emailRequest, status: "completed" } },
        { method: "POST" },
      );
    },
  });

  // Emit one off-viewport active cursor so Run bar + top slot are also active (worst-case top chrome).
  emitMobileCursor(send, space.agents[0]!.instances[0]!, topOldId, "editing", "移动审批", 12_000);

  const bar = page.getByTestId("mobile-approvals-bar");
  await expect(bar).toBeVisible();
  await expect(bar).toContainText("Pending approvals");
  await expect(bar).toContainText("1");
  await expect(bar).toContainText("gmail · send");
  // Full approval controls are NOT expanded inline on the channel.
  await expect(page.getByRole("button", { name: "Allow once", exact: true })).toHaveCount(0);

  // Measure 390x844 readable prose ratio, summary scroll-away, and tail visibility.
  const metrics = await page.evaluate((tailId) => {
    const timeline = document.querySelector<HTMLElement>(".app-message-timeline");
    const approvals = document.querySelector<HTMLElement>(".app-channel-approvals");
    const about = document.querySelector<HTMLElement>(".app-mobile-channel-about");
    const tail = document.getElementById(`message:${tailId}`);
    if (!timeline || !approvals || !tail) return null;
    const tRect = timeline.getBoundingClientRect();
    const aRect = approvals.getBoundingClientRect();
    const tailRect = tail.getBoundingClientRect();
    const aboutRect = about?.getBoundingClientRect() ?? null;
    return {
      viewportHeight: window.innerHeight,
      timelineHeight: tRect.height,
      readableRatio: tRect.height / window.innerHeight,
      approvalsHeight: aRect.height,
      summaryOutsideViewport: !aboutRect || aboutRect.bottom <= tRect.top + 1,
      tailVisibleInScrollport: tailRect.top < tRect.bottom && tailRect.bottom > tRect.top,
    };
  }, bottomId);

  expect(metrics).not.toBeNull();
  expect(metrics!.approvalsHeight).toBeLessThanOrEqual(64);
  expect(metrics!.readableRatio).toBeGreaterThanOrEqual(0.6);
  expect(metrics!.summaryOutsideViewport).toBe(true);
  expect(metrics!.tailVisibleInScrollport).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mobile-06-approval-collapsed-60pct.png") });

  // Tapping the single-line reminder opens the approval sheet; upper prose stays unblurred,
  // readable, and scrollable, and sheet stays <= 60% of viewport height.
  await bar.tap();
  const sheet = page.getByRole("dialog", { name: "Pending approvals" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Send this email?" })).toBeVisible();
  const sheetChrome = await page.evaluate(() => {
    const scrim = document.querySelector<HTMLElement>('[data-testid="mobile-approvals-scrim"]');
    const dialog = document.querySelector<HTMLElement>('[data-testid="mobile-approvals-sheet"]');
    const scroller = document.querySelector<HTMLElement>(".app-message-timeline");
    if (!scrim || !dialog || !scroller) return null;
    const scrimStyle = getComputedStyle(scrim);
    const beforeScroll = scroller.scrollTop;
    scroller.scrollTop = Math.max(0, beforeScroll - 180);
    const scrolled = scroller.scrollTop !== beforeScroll;
    scroller.scrollTop = beforeScroll;
    return {
      backdropFilter: scrimStyle.backdropFilter,
      pointerEvents: scrimStyle.pointerEvents,
      sheetHeight: dialog.getBoundingClientRect().height,
      maxAllowedHeight: window.innerHeight * 0.6 + 1,
      upperDocumentScrollable: scrolled,
    };
  });
  expect(sheetChrome).not.toBeNull();
  expect(sheetChrome!.backdropFilter).toBe("none");
  expect(sheetChrome!.pointerEvents).toBe("none");
  expect(sheetChrome!.sheetHeight).toBeLessThanOrEqual(sheetChrome!.maxAllowedHeight);
  expect(sheetChrome!.upperDocumentScrollable).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mobile-07-approval-sheet-open.png") });
  await sheet.getByRole("button", { name: "Close pending approvals" }).tap();
  await expect(sheet).toHaveCount(0);

  // Mobile search lives inside the More (…) sheet, with zero permanent search icon on the channel topbar.
  await expect(page.locator(".app-topbar [aria-label='Search workspace']")).toHaveCount(0);
  await page.getByRole("button", { name: "More" }).tap();
  const detailsDialog = page.getByRole("dialog", { name: "Channel details" });
  await expect(detailsDialog).toBeVisible();
  await detailsDialog.getByRole("button", { name: "Search workspace" }).tap();
  await expect(page.locator("[data-workspace-search-input]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-workspace-search-input]")).toHaveCount(0);

  // Reopen the sheet, approve the request, and verify the sheet + dock auto-dismiss with tail still aligned.
  await bar.tap();
  await expect(sheet).toBeVisible();
  await fixtureJson(
    page,
    "mobile-connector-asks-cleared",
    `**/api/xmatrix/channels/${E2E_CHANNEL.id}/connector-action-requests`,
    { requests: [] },
  );
  await sheet.getByRole("button", { name: "Allow once", exact: true }).tap();
  await expect.poll(async () => (await fixtureRequestBodies(page, "mobile-connector-decision")).length).toBe(1);
  expect(await fixtureRequestBodies(page, "mobile-connector-decision")).toEqual([{ decision: "allow" }]);

  // Once cleared, the sheet and approval bar auto-dismiss and the tail stays visibly aligned (no blank viewport).
  await expect(sheet).toHaveCount(0);
  await expect(bar).toHaveCount(0);
  await expect(page.locator(`[id="message:${bottomId}"]`)).toBeVisible();
  const tailStillVisible = await page.evaluate((tailId) => {
    const timeline = document.querySelector<HTMLElement>(".app-message-timeline");
    const tail = document.getElementById(`message:${tailId}`);
    if (!timeline || !tail) return false;
    const tRect = timeline.getBoundingClientRect();
    const tailRect = tail.getBoundingClientRect();
    return tailRect.top < tRect.bottom && tailRect.bottom > tRect.top;
  }, bottomId);
  expect(tailStillVisible).toBe(true);
});

test("mobile long jump keeps row height stable (0px shift) and an adjacent tap lands in <1s without an action bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const space = workingAgentsSpace(1, "jump", { focusedInstances: 1 });
  const history = channelHistory(48, "mjump", (row) => (
    `Long mobile block ${row}: First paragraph detailing the protocol timeline, virtualization behavior, and layout anchor measurements across tall mobile blocks.\n\n` +
    `Second paragraph for block ${row}: verifying that jumping thirty rows up lands cleanly without a 10px jump-highlight height shift or scroll-hold fight when tapping the neighboring block.`
  ));
  const jumpTargetId = history[11]!.messageId; // block 12 (far above bottom)
  const adjacentBlockId = history[12]!.messageId; // block 13 directly below it

  const send = await openWorkingAgentsSpace(page, space, history, "Long mobile block 48:");

  emitMobileCursor(send, space.agents[0]!.instances[0]!, jumpTargetId, "editing", "远跳稳定性", 8_000);

  const aboveRailAvatar = page.getByTestId("mobile-cursor-rail").locator('[data-mobile-cursor-rail-direction="above"]').first();
  await expect(aboveRailAvatar).toBeVisible();
  await aboveRailAvatar.tap();

  const targetRow = page.locator(`[id="message:${jumpTargetId}"]`);
  await expect(targetRow).toBeVisible();
  await expect(targetRow).toHaveClass(/message-jump-highlight/);

  // Virtuoso item wrapper height must not shift when message-jump-highlight toggles on/off.
  const heightDelta = await targetRow.evaluate((row) => {
    const item = row.closest<HTMLElement>("[data-index]") ?? row.parentElement!;
    const withHighlight = item.getBoundingClientRect().height;
    row.classList.remove("message-jump-highlight");
    const withoutHighlight = item.getBoundingClientRect().height;
    row.classList.add("message-jump-highlight");
    return Math.abs(withHighlight - withoutHighlight);
  });
  expect(heightDelta).toBeLessThan(1);

  // Immediately tapping the adjacent block right below must succeed within < 1000ms (no hold/scroll fight).
  const adjacentRow = page.locator(`[id="message:${adjacentBlockId}"]`);
  const tapStart = Date.now();
  await adjacentRow.locator(".rich-message").tap({ timeout: 2_000 });
  const tapElapsedMs = Date.now() - tapStart;
  expect(tapElapsedMs).toBeLessThan(1_000);
  await expect(adjacentRow.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
  await expect(adjacentRow.locator('[data-live-block-editor="edit"]')).toBeVisible();
});

test("mobile 390x844 keeps one edited badge, English away copy, and no tap action bar", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const space = workingAgentsSpace(1, "mobfix", { focusedInstances: 1 });
  const baseMs = Date.parse("2026-12-02T10:40:00.000Z");
  space.channels[0]!.readSequence = 2;
  space.channels[0]!.lastMessageSequence = 2;
  space.channels[0]!.messageCount = 2;
  space.channels[0]!.updatedAt = new Date(baseMs + 5 * 60_000).toISOString();

  const history = [
    {
      ...channelHistory(1, "mf", () => "Anchor block for 390 mobile verification.")[0]!,
      messageId: "mf-1",
      sequence: 1,
      sentAt: new Date(baseMs).toISOString(),
    },
    {
      ...channelHistory(1, "mf", () => "Editable own block (edited in place) verifying 6 actions fit 390px and single edited badge.")[0]!,
      messageId: "mf-2",
      sequence: 2,
      sentAt: new Date(baseMs + 60_000).toISOString(),
      editedAt: new Date(baseMs + 4 * 60_000).toISOString(),
    },
  ];

  await openWorkingAgentsSpace(page, space, history, "Editable own block (edited in place)", {
    fixtures: async () => {
      await fixtureJson(page, "mobile-390-diagnostics", "**/api/xmatrix/me/diagnostics**", {
        accountRegime: "default-ok",
        requestRegime: "default-ok",
        choice: "unset",
      });
    },
  });

  if (process.env.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL === "beta") {
    const notice = page.getByTestId("diagnostics-notice");
    await expect(notice).toBeVisible();
    const [noticeBox, composerBox] = await Promise.all([
      notice.boundingBox(),
      page.locator(".app-composer").first().boundingBox(),
    ]);
    expect(noticeBox).not.toBeNull();
    expect(composerBox).not.toBeNull();
    expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(composerBox!.y + 1);
    await page.screenshot({ path: testInfo.outputPath("mobile-390-after-diagnostics.png") });
    await notice.getByRole("button", { name: "Got it" }).tap();
    await expect(notice).toHaveCount(0);
  }

  // 1. Top "While you were away" banner is removed so the timeline stays clean.
  await expect(page.getByTestId("changes-since-banner")).toHaveCount(0);

  // 2. Edited block renders cleanly without an Edited/New badge or inline edited label.
  const editedRow = page.locator('[id="message:mf-2"]');
  await expect(editedRow.getByTestId("block-change-badge")).toHaveCount(0);
  await expect(editedRow.getByText(/^edited \d/iu)).toHaveCount(0);

  // 3. A single tap enters borderless inline edit without an action bar or provenance, staying inside the viewport.
  await editedRow.locator(".rich-message").tap();
  await expect(editedRow.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
  await expect(editedRow.getByTestId("mobile-block-provenance")).toHaveCount(0);
  await expect(editedRow.locator('[data-live-block-editor="edit"]')).toBeVisible();
  const rowBox = await editedRow.boundingBox();
  expect(rowBox).not.toBeNull();
  expect(rowBox!.x).toBeGreaterThanOrEqual(-1);
  expect(rowBox!.x + rowBox!.width).toBeLessThanOrEqual(390 + 1);
  await page.screenshot({ path: testInfo.outputPath("mobile-390-after-actions-and-single-edited.png") });
});

test("mobile live voice entry: visible in mobile channel and page top bar with viewport-clamped popover", async ({ page }) => {
  const space = workingAgentsSpace(1, "online", { focusedInstances: 1 });
  const history = channelHistory(4, "voice", (row) => `Voice test block ${row}`);
  const samplePage = {
    pageId: "p-voice-mobile",
    parentPageId: null,
    title: "Mobile Voice Spec",
    position: "a0",
    accessMode: "open",
    headRevision: 1,
    agentSuggestOnly: false,
    canEdit: true,
    updatedAt: "2026-12-03T00:00:00.000Z",
  };

  await openWorkingAgentsSpace(page, space, history, "Voice test block 4", {
    fixtures: async () => {
      await fixtureJson(
        page,
        "codex-voice-status-unavailable",
        /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/status$/u,
        {
          available: false,
          reason: "no_online_machine",
          message: "No online machine with Codex signed in.",
        },
      );
      await fixtureJson(page, "mobile-voice-page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, {
        pages: [samplePage],
      });
      await fixtureJson(page, "mobile-voice-page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-mobile\/live$/u, {
        protocol: "xmatrix-page-v2.ticket",
        socketPath: "/ws/pages/space-personal/p-voice-mobile",
        canEdit: true,
        headRevision: 1,
      });
      await fixtureJson(
        page,
        "mobile-voice-page-doc",
        /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-mobile$/u,
        {
          page: {
            ...samplePage,
            body: "# Mobile Voice Spec\n\nLive voice works from the mobile top bar.\n",
            revisionInfo: { revision: 1, kind: "edit", authors: [], conversationIds: [], createdAt: samplePage.updatedAt },
          },
        },
      );
      await fixtureJson(page, "mobile-voice-page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-mobile\/awareness(?:\?.*)?$/u, {
        pageId: samplePage.pageId,
        headRevision: 1,
        blocks: [],
      });
      await fixtureJson(page, "mobile-voice-page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-voice-mobile\/read$/u, {
        revision: 1,
      });
    },
  });

  // 1. Mobile channel top bar mounts exactly one Codex Voice button (no hidden duplicate in ChannelHeader).
  const channelVoiceButtons = page.getByTestId("codex-voice-button");
  await expect(channelVoiceButtons).toHaveCount(1);
  const channelVoiceButton = page.locator(".app-mobile-channel-detail-bar [data-testid='codex-voice-button']");
  await expect(channelVoiceButton).toBeVisible();

  // Tapping while unavailable opens a portaled dialog clamped inside the 390px viewport with normal button sizing.
  await channelVoiceButton.tap();
  const unavailableDialog = page.getByTestId("codex-voice-unavailable");
  await expect(unavailableDialog).toBeVisible();
  await expect(unavailableDialog).toContainText("No online machine with Codex signed in.");

  const dialogMetrics = await unavailableDialog.evaluate((dialog) => {
    const rect = dialog.getBoundingClientRect();
    const closeBtn = Array.from(dialog.querySelectorAll("button")).find((btn) => btn.textContent?.trim() === "Close");
    const closeRect = closeBtn?.getBoundingClientRect();
    return {
      inTopbar: Boolean(dialog.closest(".app-topbar")),
      left: rect.left,
      right: rect.right,
      viewportWidth: window.innerWidth,
      closeWidth: closeRect?.width ?? 0,
    };
  });
  expect(dialogMetrics.inTopbar).toBe(false);
  expect(dialogMetrics.left).toBeGreaterThanOrEqual(8);
  expect(dialogMetrics.right).toBeLessThanOrEqual(dialogMetrics.viewportWidth - 8);
  expect(dialogMetrics.closeWidth).toBeGreaterThan(40);

  await unavailableDialog.getByRole("button", { name: "Close" }).tap();
  await expect(unavailableDialog).toHaveCount(0);

  // 2. When a Codex machine is available, tapping mobile Pages shows a single voice button pinned in the top bar.
  await fixtureJson(
    page,
    "codex-voice-status-available",
    /\/api\/xmatrix\/spaces\/[^/]+\/voice\/codex\/status$/u,
    {
      available: true,
      machineId: "machine-studio",
      machineName: "Mac Studio",
    },
  );
  await page.goto(`/app/personal-sspaceperso/pages?page=${samplePage.pageId}`);
  await expect(page.getByTestId("pages-view")).toBeVisible();
  await expect(page.getByTestId("codex-voice-button")).toHaveCount(1);
  const pageVoiceButton = page.locator(".app-mobile-channel-detail-bar [data-testid='codex-voice-button']");
  await expect(pageVoiceButton).toBeVisible();
  await expect(pageVoiceButton).toHaveAttribute("aria-label", "Start live Codex Voice (Mac Studio)");
});
