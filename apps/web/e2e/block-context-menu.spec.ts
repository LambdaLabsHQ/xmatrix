import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_USER_SENDER,
  fixtureJson,
  fixtureRequestBodies,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

/* A channel reads as a document: nothing about a block appears on hover. The
   author/time strip and the action bar that used to ride each block's top edge
   reserved a 24px rail on every block and still covered words (user 2026-12-02:
   不要有这个 hover 的东西，因为它会非常影响排版). A block's provenance and actions
   open from a right-click, floating at the pointer, so no text moves. */

test.use(E2E_DESKTOP_CONTEXT);

const LONG_LINE =
  "Progress: the menu is gone, Share now carries the rules page toggle, and Attach can put a detached Automation back; next comes the repository docs entry on the tree row and open participation in Team.";
const OTHER = { kind: "user", label: "Daniel", userId: "u-daniel", email: "d@xmatrix.test", identityId: "user:u-daniel" };
const OWN = { ...E2E_USER_SENDER, identityId: "user:e2e-user" };
const REACTION_RULE = "hover-toolbar-reaction";

function history(from: unknown) {
  const sentAt = new Date(Date.parse(E2E_NOW) + 12 * 3_600_000).toISOString();
  return [
    { messageId: "m-1", channelId: E2E_CHANNEL.id, sequence: 1, body: "Starting on the page tree.", sentAt, from },
    { messageId: "m-2", channelId: E2E_CHANNEL.id, sequence: 2, body: LONG_LINE, sentAt, from },
  ];
}

async function open(page: Parameters<typeof openGeneralChannelWithHistory>[0], from: unknown) {
  const messages = history(from);
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: E2E_NOW,
  }, messages);
  return {
    first: page.locator(".app-message-timeline .app-message-row").filter({ hasText: "Starting on the page tree." }),
    continuation: page.locator(".app-message-timeline .app-message-row").filter({ hasText: "Progress: the menu is gone" }),
  };
}

test("hovering a block changes nothing: no strip, no bar, no tint, no rail", async ({ page }) => {
  const { first, continuation: row } = await open(page, OTHER);
  await expect(row).toHaveAttribute("data-continuation", "true");
  const text = row.getByText("Progress: the menu is gone");
  const before = await Promise.all([row.boundingBox(), text.boundingBox(), row.evaluate((el) => getComputedStyle(el).backgroundColor)]);
  await row.hover();
  const after = await Promise.all([row.boundingBox(), text.boundingBox(), row.evaluate((el) => getComputedStyle(el).backgroundColor)]);
  expect(after).toEqual(before);
  await expect(page.locator(".app-message-timeline .app-message-head")).toHaveCount(0);
  await expect(page.locator(".app-message-hover-toolbar")).toHaveCount(0);
  await expect(page.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);

  // No rail above the words: a continuation sits within a few pixels of its text.
  const [rowBox, textBox] = await Promise.all([row.boundingBox(), text.boundingBox()]);
  expect(textBox!.y - rowBox!.y).toBeLessThanOrEqual(8);
  const firstText = await first.getByText("Starting on the page tree.").boundingBox();
  expect(textBox!.y - (firstText!.y + firstText!.height)).toBeLessThanOrEqual(12);
});

test("right-click opens provenance and actions at the pointer without moving text", async ({ page }) => {
  const { continuation: row } = await open(page, OTHER);
  await fixtureJson(page, REACTION_RULE, "**/api/xmatrix/channels/*/messages/*/reactions",
    { message: history(OTHER)[1] }, { method: "POST" });
  const text = row.getByText("Progress: the menu is gone");
  const before = await text.boundingBox();
  await text.click({ button: "right", position: { x: 40, y: 8 } });
  const menu = page.getByTestId("block-context-menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menu", { name: "Block actions" })).toHaveAttribute("data-material", "paper-popover");
  await expect(menu.getByTestId("block-provenance")).toContainText("Daniel");
  await expect(menu.getByTestId("block-provenance").locator(".app-message-timestamp")).toBeVisible();
  expect(await text.boundingBox()).toEqual(before);
  const menuBox = await menu.boundingBox();
  expect(Math.abs(menuBox!.x - (before!.x + 40))).toBeLessThanOrEqual(2);
  // Co-editing offers Edit on someone else's block. Recall stays one's own.
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /Recall/ })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("block-context-menu.png") });

  await menu.getByRole("button", { name: "React ✅" }).click();
  await expect.poll(() => fixtureRequestBodies(page, REACTION_RULE)).toEqual([{ emoji: "✅" }]);
  await expect(menu).toHaveCount(0);

  await text.click({ button: "right" });
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await text.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Reply" }).click();
  await expect(page.getByText("Replying to Daniel")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Write under block" })).toBeVisible();
});

test("a selection keeps the browser's own menu", async ({ page }) => {
  const { continuation: row } = await open(page, OTHER);
  const text = row.getByText("Progress: the menu is gone");
  await text.selectText();
  await text.dispatchEvent("contextmenu", { button: 2, clientX: 40, clientY: 40 });
  await expect(page.getByTestId("block-context-menu")).toHaveCount(0);
});

test("one's own message offers Edit, and Recall asks once more in place", async ({ page }) => {
  const { continuation: row } = await open(page, OWN);
  await row.getByText("Progress: the menu is gone").click({ button: "right" });
  const menu = page.getByTestId("block-context-menu");
  const recall = menu.getByRole("menuitem", { name: "Recall" });
  await recall.click();
  await expect(menu.getByRole("menuitem", { name: "Confirm recall" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Edit" }).click();
  await expect(menu).toHaveCount(0);
  await expect(row.locator("[data-live-block-editor='edit']")).toBeVisible();
});

test.describe("wide touch tablet", () => {
  test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });

  test("tapping one's own message does not open an action bar; a double tap edits", async ({ page }) => {
    const { continuation: row } = await open(page, OWN);
    await row.locator(".rich-message").tap();
    await expect(row.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
    await expect(row.locator("textarea, [data-live-block-editor='edit']")).toHaveCount(0);
    await row.locator(".rich-message").dblclick();
    await expect(row.locator("textarea, [data-live-block-editor='edit']")).toBeVisible();
  });
});

/* The channel is a document: its blocks and tail draft slot keep a reading
   margin from the column's edges (user 2026-12-02: "左右的 padding 有点太小了"). */
test("blocks and the tail draft slot keep the desktop document reading margin", async ({ page }) => {
  const { continuation: row } = await open(page, OTHER);
  const inset = await row.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), vw: window.innerWidth };
  });
  const expected = Math.round(Math.min(40, Math.max(32, 32 + (inset.vw - 768) / 32)));
  expect(inset.pl).toBe(expected);
  expect(inset.pr).toBe(expected);

  const tailTrigger = page.getByTestId("document-tail-trigger");
  await expect(tailTrigger).toBeVisible();
  await tailTrigger.click();
  const tailSlot = page.getByTestId("document-tail-slot");
  await expect(tailSlot).toBeVisible();
  const tailInset = await tailSlot.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight) };
  });
  expect(tailInset.pl).toBe(expected);
  expect(tailInset.pr).toBe(expected);
});

test("desktop left-gutter author avatars and time stay pure paper at rest, reveal on hover right-aligned against prose at full opacity, and never overlap prose", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const sentAt = new Date(Date.parse(E2E_NOW) + 12 * 3_600_000).toISOString();
  const agentFrom = {
    kind: "agent" as const,
    identityId: "agent:claude",
    agentId: "agent:claude",
    agentName: "claude",
    label: "claude:7",
    instanceId: "inst-claude-7",
    channelInstanceId: "7",
    instanceLabel: "claude:7",
    userId: "e2e-user",
    email: "",
  };
  const messages = [
    { messageId: "g-1", channelId: E2E_CHANNEL.id, sequence: 1, body: "First paragraph from Daniel.", sentAt, from: OTHER },
    { messageId: "g-2", channelId: E2E_CHANNEL.id, sequence: 2, body: "Continuation paragraph from Daniel stays quiet.", sentAt, from: OTHER },
    { messageId: "g-3", channelId: E2E_CHANNEL.id, sequence: 3, body: "Response from claude surfaces a new avatar and time.", sentAt, from: agentFrom },
  ];
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: sentAt,
  }, messages);

  const firstRow = page.locator(".app-message-timeline .app-message-row").filter({ hasText: "First paragraph from Daniel." });
  const contRow = page.locator(".app-message-timeline .app-message-row").filter({ hasText: "Continuation paragraph from Daniel" });
  const agentRow = page.locator(".app-message-timeline .app-message-row").filter({ hasText: "Response from claude" });

  const firstGutter = firstRow.getByTestId("block-author-gutter");
  const contGutter = contRow.getByTestId("block-author-gutter");
  const agentGutter = agentRow.getByTestId("block-author-gutter");

  // Pure document at rest: every left-gutter avatar stays hidden (opacity 0) until hovered.
  await expect(firstGutter).toBeAttached();
  for (const gutter of [firstGutter, contGutter, agentGutter]) {
    expect(Number.parseFloat(await gutter.evaluate((el) => getComputedStyle(el).opacity))).toBe(0);
  }

  // Hovering a row smoothly reveals its full-opacity right-aligned avatar + time hugging the prose edge.
  await firstRow.hover();
  await expect.poll(async () => Number.parseFloat(await firstGutter.evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
  await expect(firstGutter.getByTestId("block-author-time")).toBeVisible();
  const firstAvatarBox = (await firstGutter.locator(".identity-avatar").first().boundingBox())!;

  await agentRow.hover();
  await expect.poll(async () => Number.parseFloat(await agentGutter.evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
  await expect.poll(async () => Number.parseFloat(await firstGutter.evaluate((el) => getComputedStyle(el).opacity))).toBe(0);

  const [agentAvatarBox, gutterBox, proseBox] = await Promise.all([
    agentGutter.locator(".identity-avatar").first().boundingBox(),
    agentGutter.boundingBox(),
    agentRow.locator(".rich-message").boundingBox(),
  ]);
  expect(Math.abs((firstAvatarBox.x + firstAvatarBox.width) - (agentAvatarBox!.x + agentAvatarBox!.width))).toBeLessThanOrEqual(1);
  expect(proseBox!.x - (agentAvatarBox!.x + agentAvatarBox!.width)).toBeLessThanOrEqual(20);
  expect(gutterBox!.x + gutterBox!.width).toBeLessThan(proseBox!.x);

  // Hovering the revealed gutter opens the provenance popover strictly left of prose.
  await agentGutter.hover();
  const popover = page.getByTestId("block-author-popover");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText("claude:7");
  const popoverBox = await popover.boundingBox();
  expect(popoverBox!.x + popoverBox!.width).toBeLessThanOrEqual(proseBox!.x);

  // Narrow mobile viewport hides the left gutter so prose keeps full width.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(firstGutter).not.toBeVisible();
});
