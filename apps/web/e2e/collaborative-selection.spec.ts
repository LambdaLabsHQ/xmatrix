import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL } from "./workspace-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1360 } });

test("Channel highlights remote collaborator selectionStart < selectionEnd in ~22% cursor color and keeps normal typing 100% unhighlighted", async ({ page }) => {
  const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
  const i0 = space.agents[0]!.instances[0]!;
  const now = Date.now();
  const baseBody = "共同编辑架构对齐：点击任意段落立即落光标，选中已有文本时以协作者光标色柔和高亮，正常打字保持零底色。";
  const typingBody = "正常流式打字与追加输出必须保持百分之百零文字高亮，只显示纯实色同心头像光标。";

  const history = channelHistory(2, "sel", (row) => (row === 1 ? baseBody : typingBody));
  const targetBlockId = history[0]!.messageId;
  const typingBlockId = history[1]!.messageId;

  const send = await openWorkingAgentsSpace(page, space, history, "正常流式打字与追加输出");

  const highlightTarget = "选中已有文本时以协作者光标色柔和高亮";
  const selectionStart = baseBody.indexOf(highlightTarget);
  const selectionEnd = selectionStart + highlightTarget.length;
  expect(selectionStart).toBeGreaterThan(0);

  const sendBobPresence = (start: number, end: number) => send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      blockId: targetBlockId,
      verb: "editing",
      since: now - 4_000,
      selectionStart: start,
      selectionEnd: end,
    },
  });

  // 1. Remote collaborator Bob actively selects a span (`selectionStart < selectionEnd`) on `targetBlockId`.
  sendBobPresence(selectionStart, selectionEnd);

  // 2. Agent is actively typing on `typingBlockId` with collapsed caret (`selectionStart === selectionEnd`) — ZERO highlight!
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: i0.id, name: i0.label },
      blockId: typingBlockId,
      verb: "writing",
      since: now - 2_000,
      selectionStart: 10,
      selectionEnd: 10,
    },
  });

  const targetRow = page.locator(`[id="message:${targetBlockId}"]`);
  const selectionSpan = targetRow.locator('[data-collaborative-selection="true"]');
  await expect(selectionSpan).toHaveCount(1);
  await expect(selectionSpan).toHaveText(highlightTarget);

  // Verify ~22% translucent cursor-color wash with 100% crisp opaque text and caret placed right after selection.
  const metrics = await targetRow.evaluate((row) => {
    const sel = row.querySelector<HTMLElement>('[data-collaborative-selection="true"]')!;
    const caret = row.querySelector<HTMLElement>('[data-working-cursor-caret="true"]')!;
    const selStyle = getComputedStyle(sel);
    const selRects = sel.getClientRects();
    const selRect = selRects[selRects.length - 1] ?? sel.getBoundingClientRect();
    const caretRect = caret.getBoundingClientRect();
    return {
      bg: selStyle.backgroundColor,
      opacity: selStyle.opacity,
      caretInsideSelection: sel.contains(caret),
      caretLeft: caretRect.left,
      caretTop: caretRect.top,
      selRight: selRect.right,
      selBottom: selRect.bottom,
      clip: {
        x: Math.max(0, Math.floor(row.getBoundingClientRect().left - 16)),
        y: Math.max(0, Math.floor(row.getBoundingClientRect().top - 16)),
        width: Math.min(920, Math.ceil(row.getBoundingClientRect().width + 32)),
        height: Math.ceil(row.getBoundingClientRect().height + 32),
      },
    };
  });
  expect(metrics.bg).toMatch(/^rgba\(\d+, \d+, \d+, 0\.22\)$/);
  expect(metrics.opacity).toBe("1");
  expect(metrics.caretInsideSelection).toBe(false);
  // Caret follows immediately after selection (either right on the same line or wrapped cleanly onto the next line).
  expect(metrics.caretLeft >= metrics.selRight - 4 || metrics.caretTop >= metrics.selBottom - 6).toBe(true);

  // Normal typing / collapsed caret block must have ZERO selection highlight spans.
  const typingRow = page.locator(`[id="message:${typingBlockId}"]`);
  await expect(typingRow.locator('[data-working-cursor-flag="true"]', { hasText: i0.label })).toBeVisible();
  await expect(typingRow.locator('[data-collaborative-selection="true"]')).toHaveCount(0);

  if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
    await page.screenshot({
      path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/channel-remote-selection.png`,
      clip: metrics.clip,
    });
  }

  // 3. Clearing Bob's selection back to collapsed typing immediately removes the highlight while keeping his caret.
  sendBobPresence(selectionEnd, selectionEnd);
  await expect(targetRow.locator('[data-collaborative-selection="true"]')).toHaveCount(0);
  await expect(targetRow.locator('[data-working-cursor-flag="true"]')).toBeVisible();
});
