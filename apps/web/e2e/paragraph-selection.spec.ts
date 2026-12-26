import { expectDraft } from "./composer-draft";
import { documentWindow, transaction } from "./document-range-fixture";
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import { fixtureRequestBodies } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1280 } });

async function caretPoint(row: Locator, offset: number) {
  return row.evaluate((el, offset) => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
    const range = document.createRange();
    range.setStart(text, offset);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    return { x: rect.x, y: rect.y + rect.height / 2 };
  }, offset);
}

for (const reverse of [false, true]) {
  test(`Flow selects across authors ${reverse ? "backward" : "forward"} and deletes just the copied text`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const bodies = ["Alpha bravo", "Charlie delta", "Echo foxtrot"];
    const rows = channelHistory(3, "paragraph", n => bodies[n - 1]!).map((row, i) => ({
      ...row, entityVersion: 1, from: i === 1 ? { ...row.from, userId: "bob", identityId: "user:bob", label: "Bob" } : row.from,
    }));
    await openWorkingAgentsSpace(page, workingAgentsSpace(1, "range"), rows, bodies[2]!, {
      fixtures: () => documentWindow(page, rows),
    });
    const first = page.locator('[id="message:paragraph-1"] .rich-message');
    const last = page.locator('[id="message:paragraph-3"] .rich-message');
    const start = await caretPoint(first, 6);
    // End inside a word and immediately after a space beside a working cursor.
    const prefix = reverse ? "Echo " : "Ech";
    const end = await caretPoint(last, prefix.length);
    const [anchor, focus] = reverse ? [end, start] as const : [start, end] as const;
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.down();
    await page.mouse.move(focus.x, focus.y, { steps: 16 });
    await page.mouse.up();
    const selected = ["bravo", "Charlie delta", prefix].join("\n\n");
    const toolbar = page.locator("[data-document-range-toolbar]");
    await expect(toolbar).toBeVisible();
    const painted = await toolbar.evaluate(el => {
      const box = el.getBoundingClientRect();
      return Array.from(CSS.highlights.get("flow-cross-select") ?? [], range => {
        if (!(range instanceof Range)) throw new Error("Expected a live text range");
        const rect = range.getBoundingClientRect();
        return {
          text: range.toString(),
          covered: rect.left < box.right && rect.right > box.left && rect.top < box.bottom && rect.bottom > box.top,
        };
      });
    });
    expect(painted.map(part => part.text).join("")).toBe(selected.replaceAll("\n\n", ""));
    expect(painted.filter(part => part.covered)).toEqual([]);
    await page.keyboard.press("ControlOrMeta+c");
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(selected);
    const remaining = "Alpha " + bodies[2]!.slice(prefix.length);
    await transaction(page, { messages: [{ ...rows[0]!, body: remaining }], removed: ["paragraph-2", "paragraph-3"] });
    await page.keyboard.press("Backspace");
    await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
      insertText: "", spans: [expect.objectContaining({ expectedText: selected, startBlockId: "paragraph-1", endBlockId: "paragraph-3" })],
    })]);
    await expectDraft(page.locator('[id="message:paragraph-1"] [data-live-block-editor="edit"]'), remaining);
    await expect(page.locator('[id="message:paragraph-2"], [id="message:paragraph-3"]')).toHaveCount(0);
  });
}

test("Flow shows all paragraph authors after the creator edits again, without including the neighboring paragraph", async ({ page }) => {
  const rows = channelHistory(2, "authors", n => n === 1 ? "Collaborative paragraph" : "Separate paragraph");
  const first = {
    ...rows[0]!, entityVersion: 5, editedAt: rows[1]!.sentAt,
    paragraphCoauthors: [
      { kind: "user", userId: "bob", label: "Bob" },
      { kind: "agent", instanceId: "a1", label: "Analyst" },
      { kind: "user", userId: "carol", label: "Carol" },
    ],
  };
  const deliver = await openWorkingAgentsSpace(page, workingAgentsSpace(1, "authors"), [first, rows[1]!], "Separate paragraph");
  const paragraph = page.locator('[id="message:authors-1"]');
  const gutter = paragraph.getByTestId("block-author-gutter");
  await expect(gutter).toHaveAttribute("data-gutter-authors", "4");
  await paragraph.locator(".rich-message").hover();
  await expect(gutter.getByTestId("block-author-overflow")).toHaveText("+1");
  await gutter.focus();
  const card = page.getByTestId("block-author-popover");
  await expect(card).toContainText("Paragraph authors");
  await expect(card).toContainText("Bob · Analyst · Carol");
  const writer = { kind: "user", userId: "dana", label: "Dana" };
  deliver({
    type: "channel_message_updated", channelId: first.channelId,
    message: {
      ...first, body: "Collaborative paragraph revised", entityVersion: 6,
      editedBy: { ...writer, email: "" }, editedAt: new Date(Date.parse(first.editedAt) + 1000).toISOString(),
      paragraphCoauthors: [...first.paragraphCoauthors, writer],
    },
  });
  await expect(paragraph).toContainText("paragraph revised");
  await expect(gutter).toHaveAttribute("data-gutter-authors", "5");
  await expect(gutter).toHaveAccessibleName(/Bob · Analyst · Carol · Dana/);
  await expect(page.locator('[id="message:authors-2"]').getByTestId("block-author-gutter")).toHaveAttribute("data-gutter-authors", "1");
});
