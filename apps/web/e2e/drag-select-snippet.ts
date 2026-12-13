import type { Locator } from "@playwright/test";
import { expect } from "./fixtures";

// Use the browser gesture so a resting block activates and transfers its selection.
export async function dragSelectSnippet(host: Locator, needle: string) {
  const page = host.page();
  const coords = await host.evaluate((root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = node.textContent ?? "";
      const idx = value.indexOf(text);
      if (idx < 0) continue;
      const startRange = document.createRange();
      startRange.setStart(node, idx);
      startRange.setEnd(node, idx + 1);
      const endRange = document.createRange();
      endRange.setStart(node, idx + text.length - 1);
      endRange.setEnd(node, idx + text.length);
      const s = startRange.getBoundingClientRect();
      const e = endRange.getBoundingClientRect();
      return {
        startX: s.left + 1,
        startY: s.top + s.height / 2,
        endX: e.right,
        endY: e.top + e.height / 2,
      };
    }
    return null;
  }, needle);
  expect(coords).not.toBeNull();
  await page.mouse.move(coords!.startX, coords!.startY);
  await page.mouse.down();
  await page.mouse.move(coords!.endX, coords!.endY, { steps: 6 });
  await page.mouse.up();
}
