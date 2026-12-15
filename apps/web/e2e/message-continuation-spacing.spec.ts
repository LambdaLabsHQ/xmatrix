import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_USER_SENDER,
  conversationOpened,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

/* Short messages sent one after another read as lines of one block. The
   header-less rows kept their time in an avatar-wide gutter, hidden until
   hover but still laid out: "1:49 AM" wrapped to two lines there, and an older
   date to three, so every one-line message stood that tall and the block read
   as if it were full of blank lines (user 2026-10-06). */

test.use(E2E_DESKTOP_CONTEXT);

test("one-line messages from the same sender stay one line apart", async ({ page }) => {
  const sentAt = new Date(Date.parse(E2E_NOW) + 12 * 3_600_000).toISOString();
  const from = { ...E2E_USER_SENDER, identityId: "user:e2e-user" };
  const bodies = ["@grok:21:stop", "@grok:22:stop", "这个在我们 pages 里面提到就可以了。"];
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: bodies.length,
    lastMessageSequence: bodies.length,
    updatedAt: E2E_NOW,
  }, bodies.map((body, index) => ({
    messageId: `m-${index + 1}`, channelId: E2E_CHANNEL.id, sequence: index + 1, body, sentAt, from,
  })));

  const row = page.locator(".app-message-row").filter({ hasText: "pages 里面提到" });
  await expect(row).toHaveAttribute("data-continuation", "true");
  await conversationOpened(page);
  const body = row.locator(".rich-message");
  const [rowBox, bodyBox] = await Promise.all([row.boundingBox(), body.boundingBox()]);
  // A continuation is one line of the block: no rail for a hover header, no gutter time.
  expect(rowBox!.height).toBeLessThanOrEqual(bodyBox!.height + 8);
  await row.hover();
  await expect(row.locator(".app-message-continuation-time")).toHaveCount(0);
  await expect(row.locator(".app-message-head")).toHaveCount(0);
  expect(await row.boundingBox()).toEqual(rowBox);
});

/* Every block in a Channel document shares the exact same 8px paragraph pitch as
   `.page-document` across same-sender blocks, cross-sender turns, and the tail
   editor slot — no extra "you vs me" turn gap (user 2026-12-14). */
test("all blocks share one uniform 8px document pitch across senders and the tail editor", async ({ page }) => {
  const a = { ...E2E_USER_SENDER, identityId: "user:someone-else", userId: "someone-else" };
  const b = { ...E2E_USER_SENDER, identityId: "user:other", userId: "other", label: "Other Person" };
  const senders = [a, a, a, b, b];
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: senders.length,
    lastMessageSequence: senders.length,
    updatedAt: E2E_NOW,
  }, senders.map((from, index) => ({
    messageId: `m-${index + 1}`, channelId: E2E_CHANNEL.id, sequence: index + 1, body: `line ${index + 1}`, sentAt: E2E_NOW, from,
  })));
  await expect(page.locator(".app-message-row")).toHaveCount(senders.length);

  await conversationOpened(page);
  // Blank between one row's text and the next row's text stays at the uniform 8px document paragraph rhythm.
  const gaps = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>(".app-message-row"));
    const spans = rows.map((row) => {
      const box = row.querySelector<HTMLElement>(".rich-message")!.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    });
    return spans.slice(1).map((span, index) => Math.round(span.top - spans[index].bottom));
  });
  const [first, second, newSender, sameAgain] = gaps;
  expect(first).toBe(8);
  expect(second).toBe(first);
  expect(newSender).toBe(first);
  expect(sameAgain).toBe(first);

  // Opening the tail editor below the last block keeps the exact same 8px document rhythm.
  const tailTrigger = page.locator(".app-message-timeline [data-testid='document-tail-trigger']");
  if (await tailTrigger.isVisible()) {
    await tailTrigger.click();
  }
  const tailEditor = page.locator('[data-testid="document-tail-slot"] .rich-message');
  await expect(tailEditor).toBeVisible();
  const tailGap = await page.evaluate(() => {
    const messageBodies = Array.from(document.querySelectorAll<HTMLElement>(".app-message-row:not([data-testid='document-tail-slot']) .rich-message"));
    const lastBody = messageBodies[messageBodies.length - 1]!.getBoundingClientRect();
    const tailBody = document.querySelector<HTMLElement>("[data-testid='document-tail-slot'] .rich-message")!.getBoundingClientRect();
    return Math.round(tailBody.top - lastBody.bottom);
  });
  expect(tailGap).toBe(first);
});
