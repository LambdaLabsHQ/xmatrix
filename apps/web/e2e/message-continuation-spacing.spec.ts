import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_USER_SENDER,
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
  const body = row.locator(".rich-message");
  const [rowBox, bodyBox] = await Promise.all([row.boundingBox(), body.boundingBox()]);
  // Continuation rows reserve a single 24px top margin rail for hover provenance + toolbar
  // (plus 4px bottom breathing room), never inflating vertically for wrapped gutter timestamps.
  expect(rowBox!.height).toBeLessThanOrEqual(bodyBox!.height + 32);

  // Hover reveals author + single-line timestamp in the row's top rail; the old bottom-right
  // `.app-message-continuation-time` overlay (which could collide with the last line) is gone.
  await row.hover();
  await expect(row.locator(".app-message-continuation-time")).toHaveCount(0);
  const head = row.locator(".app-message-head");
  const time = head.locator(".app-message-timestamp");
  await expect(head).toHaveCSS("opacity", "1");
  await expect(time).toBeVisible();
  const [headBox, timeBox] = await Promise.all([head.boundingBox(), time.boundingBox()]);
  expect(headBox!.y + headBox!.height).toBeLessThanOrEqual(bodyBox!.y + 0.5);
  expect(timeBox!.height).toBeLessThanOrEqual(bodyBox!.height);
  expect(timeBox!.x).toBeGreaterThanOrEqual(rowBox!.x);
});

/* Every gap inside one sender's run is the same, and a new sender opens with a
   little more room (user 2026-10-06: the gap after the first message was wider
   than the rest, then "两个人之间的消息间距就稍微要拉大一点"). */
test("one sender's lines sit at one pitch and a new sender opens wider", async ({ page }) => {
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

  // Blank between one row's text and the next row's text (headers float on hover so rest is pure document prose).
  const gaps = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>(".app-message-row"));
    const spans = rows.map((row) => {
      const box = row.querySelector<HTMLElement>(".rich-message")!.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    });
    return spans.slice(1).map((span, index) => Math.round(span.top - spans[index].bottom));
  });
  const [first, second, newSender, sameAgain] = gaps;
  expect(first).toBe(second);
  expect(sameAgain).toBe(first);
  expect(newSender).toBeGreaterThan(first + 4);
});
