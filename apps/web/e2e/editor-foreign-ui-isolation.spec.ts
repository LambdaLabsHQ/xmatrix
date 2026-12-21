import { dragSelectSnippet } from "./drag-select-snippet";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_USER_SENDER,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("Flow inline comment CJK IME, reply box, resize layout measurement, and window refocus never leak into or lock the outer block", async ({ page }) => {
  await page.setViewportSize({ width: 1150, height: 900 });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));

  const targetBody = [
    "- **把 `worker-node-b` 和 `workstation` WSL 也接入 Fleet Agent**：目前只有 `worker-node-a` 在上报，其余两机接入后全局优选就会完全生效（workstation 闲着时自动接管通用槽，`worker-node-b` 保底 `deploy-slot` + 顶位）。",
    "- 需要的话我可以顺手召唤 `worker-node-b` 和 `workstation` 方便以后新机全自动接入。",
  ].join("\n");
  const quote = "Fleet Agent";
  const quoteStart = targetBody.indexOf(quote);
  const quoteEnd = quoteStart + quote.length;

  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [
    {
      messageId: "m-fleet",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
      body: targetBody,
    },
  ]);

  const url = `**/api/xmatrix/channels/${E2E_CHANNEL.id}/document/comments`;
  const endpoints = {
    startBlockId: "m-fleet", startCharOffset: quoteStart, endBlockId: "m-fleet", endCharOffset: quoteEnd,
    quote, body: "这是什么",
  };
  const comment = {
    ...endpoints, id: "c-fleet-1", version: 1, createdAt: E2E_NOW,
    authorKind: "user", authorLabel: E2E_USER_SENDER.label, status: "open", replies: [],
  };
  await fixtureJson(page, "comment-post", url, { comment }, { method: "POST" });

  const targetMsg = page.locator("[data-message-body='m-fleet']");
  const firstItem = targetMsg.locator("li").first();
  await expect(firstItem).toBeVisible();

  // The drag uses text range coordinates. Let the mixed CJK/Latin line
  // finish reflowing before measuring either end of the quote.
  await page.evaluate(() => document.fonts.ready);
  await firstItem.hover({ trial: true });
  await dragSelectSnippet(firstItem, quote);
  const selectionMenu = page.getByTestId("live-block-selection-menu");
  await expect(selectionMenu).toBeVisible();
  await selectionMenu.locator("[data-action='start-reduction-request']").click();

  const composer = targetMsg.getByTestId("reduction-request-composer");
  await expect(composer).toBeVisible();
  const textarea = composer.locator("textarea");
  await expect(textarea).toBeFocused();

  // Moving focus into the comment composer must dismiss the outer block's selection menu
  // and release outer focused state rather than swallowing blur.
  await expect(selectionMenu).toHaveCount(0);

  // Track blur events on the focused comment textarea while resizing the viewport
  // (triggers `measureProseMirrorInlineCommentLayout`). Must fire 0 blur events!
  await textarea.evaluate((el) => {
    (window as unknown as { __commentBlurCount: number }).__commentBlurCount = 0;
    el.addEventListener("blur", () => {
      (window as unknown as { __commentBlurCount: number }).__commentBlurCount += 1;
    });
  });

  // Type Chinese IME "这是什么" via real Chromium CDP inside the comment textarea.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "zheshishenme", selectionStart: 12, selectionEnd: 12 });
  await page.waitForTimeout(30);
  await cdp.send("Input.insertText", { text: "这是什么" });
  await page.waitForTimeout(60);

  // Trigger a viewport width resize while the comment textarea is focused to force layout re-measurement.
  await page.setViewportSize({ width: 1080, height: 900 });
  await page.waitForTimeout(120);

  const midState = await page.evaluate(() => {
    const body = document.querySelector("[data-message-body='m-fleet']");
    const items = body ? Array.from(body.querySelectorAll("li")) : [];
    const lastItemText = items[items.length - 1]?.textContent ?? "";
    const active = document.activeElement;
    return {
      blurCount: (window as unknown as { __commentBlurCount: number }).__commentBlurCount,
      lastItemText,
      activeTag: active?.tagName ?? "",
    };
  });
  expect(midState.blurCount).toBe(0);
  expect(midState.activeTag).toBe("TEXTAREA");
  expect(midState.lastItemText).not.toContain("这是什么");
  await expect(textarea).toHaveValue("这是什么");

  // Dispatching a window focus event while the comment textarea is focused must NOT steal focus to outer ProseMirror.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(40);
  await expect(textarea).toBeFocused();

  // Submit the comment and verify the thread renders while the outer block text remains 100% clean.
  await fixtureJson(page, "comment-view", url, { comments: [comment] }, { method: "GET" });
  await textarea.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "comment-post")).toEqual([endpoints]);
  const thread = targetMsg.locator("[data-comment-card-id='c-fleet-1']");
  await expect(thread).toBeVisible();
  await expect(thread).toContainText("这是什么");

  const outerLastLineAfterSubmit = await targetMsg.locator("li").last().textContent();
  expect(outerLastLineAfterSubmit ?? "").not.toContain("这是什么");
  expect((outerLastLineAfterSubmit ?? "").trim().endsWith("全自动接入。")).toBe(true);

  // Now type CJK IME in the reply textarea inside the posted thread card and press Mod+Z:
  // must neither leak text into the outer block nor lock outer DocumentImeGuard.
  const replyTextarea = thread.locator("textarea");
  await replyTextarea.click();
  await expect(replyTextarea).toBeFocused();
  await cdp.send("Input.imeSetComposition", { text: "zhuiwen", selectionStart: 7, selectionEnd: 7 });
  await page.waitForTimeout(30);
  await cdp.send("Input.insertText", { text: "追问一句" });
  await page.waitForTimeout(60);
  await expect(replyTextarea).toHaveValue("追问一句");

  const outerLastLineAfterReplyIme = await targetMsg.locator("li").last().textContent();
  expect(outerLastLineAfterReplyIme ?? "").not.toContain("追问一句");

  // Click back into the outer block's last list item and type to confirm outer DocumentImeGuard is NOT stuck.
  const lastLi = targetMsg.locator("li").last();
  await lastLi.click();
  // The last item can wrap at this width. End alone stops at a visual line.
  await page.keyboard.press("Control+End");
  await page.keyboard.type("OK");
  await page.waitForTimeout(80);
  await expect(lastLi).toContainText("全自动接入。OK");

  expect(pageErrors).toEqual([]);
});
