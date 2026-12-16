import { expect, test } from "./fixtures";
import { conversationOpened, E2E_CHANNEL, E2E_NOW, E2E_USER_SENDER, openGeneralChannelWithHistory } from "./workspace-fixtures";

/* The mobile channel Summary sits on paper below the fixed-height wood bar:
   edge to edge, square, without a shadow. Its clamp
   once was dead (`block` beat line-clamp's -webkit-box), so a long summary
   was sliced mid-line at a fixed max-height instead of ellipsizing. Both are
   asserted here against the rendered box, because either one regresses
   invisibly in a class-name diff. */

const LONG_SUMMARY = [
  "The team is tracking the wood material rollout, the mirror layout seam, the storage",
  "unification contract, and the remaining follow-ups for read-state truncation, which",
  "together run well past the two lines this card is allowed to show on a phone.",
].join(" ");

test("mobile Summary stays on paper below the bar and ellipsizes at two lines", async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date("2026-08-15T12:00:00Z"));
  const channel = {
    ...E2E_CHANNEL,
    summary: LONG_SUMMARY,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
  };
  const history = [{
    messageId: "message-summary-card",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: "Pushed the branch, waiting on CI before I open the PR.",
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }];

  await openGeneralChannelWithHistory(page, channel, history);
  // The opening tail and the virtual list each mount the Summary. Measure
  // the settled header so the handover cannot detach it during a layout read.
  await expect(page.locator(".app-message-row").filter({ hasText: history[0]!.body }).first()).toBeVisible();
  await conversationOpened(page);

  const card = page.locator(".app-mobile-channel-about");
  await expect(card).toBeVisible();

  // Edge to edge, square, flush under the bar.
  const viewport = page.viewportSize();
  const box = await card.boundingBox();
  const barBox = await page.locator(".app-topbar").boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBe(0);
  expect(box!.width).toBe(viewport!.width);
  expect(box!.y).toBeCloseTo(barBox!.y + barBox!.height, 0);
  await expect(card).toHaveCSS("border-bottom-left-radius", "0px");
  await expect(card).toHaveCSS("background-image", "none");
  await expect(card).toHaveCSS("box-shadow", "none");
  await expect(page.locator(".app-topbar")).toHaveCSS("box-shadow", "none");
  // One solid paper — no deeper grey head band (Daniel 2026-12-10). Still no
  // rule under Summary. Compare to resolved --app-panel-paper: the message
  // surface can be transparent under wood and still show the same paper.
  await expect(card).toHaveCSS("border-bottom-width", "0px");
  const { bandFill, barFill, panelPaper } = await card.evaluate((element) => {
    const probe = document.createElement("div");
    probe.style.background = "var(--app-panel-paper)";
    // --app-panel-paper lives on .xmatrix-app, so resolve it in-tree.
    element.appendChild(probe);
    const panelPaper = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const bandFill = getComputedStyle(element).backgroundColor;
    const bar = document.querySelector(".app-topbar");
    const barFill = bar ? getComputedStyle(bar).backgroundColor : "";
    return { bandFill, barFill, panelPaper };
  });
  expect(bandFill).toBe(panelPaper);
  // The bar above is the same solid paper, so the sign's shadow falls on one
  // tone, and the Summary starts clear of that shadow.
  expect(barFill).toBe(bandFill);
  await expect(card.locator(".app-mobile-channel-about-summary")).toHaveCSS("padding-top", "24px");

  // Two clamped lines, and the card is tall enough to show both: the dead
  // clamp used to cut the next line in half at the card's bottom edge.
  const summaryText = card.locator("span", { hasText: LONG_SUMMARY.slice(0, 40) }).last();
  await expect(summaryText).toHaveCSS("-webkit-line-clamp", "2");
  // The declaration alone proves nothing: it stays "3" while a competing
  // `display` utility keeps the clamp from running. Measure instead. Two
  // clamped lines at leading-5 are 40px; the dead clamp laid out every line
  // and let the card's max-height slice the next one.
  const textBox = await summaryText.boundingBox();
  expect(textBox!.height).toBeLessThanOrEqual(42);
  expect(textBox!.y + textBox!.height).toBeLessThanOrEqual(box!.y + box!.height + 1);

  // The card's material is a design judgement no assertion captures, so leave
  // a rendered artifact behind the way the composer glass pass does. Wait for
  // the timeline first: the card is judged against the slab it sits on, and an
  // empty chat pane is not that.
  const message = page.locator(".app-message-timeline").getByText("Pushed the branch");
  await expect(message).toBeVisible();
  const shot = testInfo.outputPath("mobile-summary-card.png");
  await page.screenshot({ path: shot, fullPage: false });
  await testInfo.attach("mobile-summary-card", { path: shot, contentType: "image/png" });

  // No SUMMARY eyebrow: the plank is the label, and the text gets the width.
  await expect(card).not.toContainText(/^Summary/u);

  // Still the way into channel details.
  await card.getByRole("button", { name: "Open channel Summary" }).tap();
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();

  // Wait for the conversation to replace the loading shell before checking the empty Summary.
  await openGeneralChannelWithHistory(page, { ...channel, summary: "  " }, history);
  await expect(message).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(page.locator(".app-mobile-channel-detail-bar")).toHaveCSS("background-color", panelPaper);
});
