import { markdownToPageDoc } from "@xmatrix/protocol/page-document";
import { prosemirrorToYXmlFragment } from "y-prosemirror";
import { encodeNotice, stubChannelBlockYjs, sectionDoc, serverMarkdown } from "./channel-block-yjs-fixture";
import { sectionEdit, stubSectionEdit } from "./edited-memory-fixture";
import { dragSelectSnippet } from "./drag-select-snippet";
import { test, expect, type Page } from "./fixtures";
import { fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  fixtureJson,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

import { docUrl, documentWindow, flowSource, PAGE_ID, transaction } from "./document-range-fixture";

test.use({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });

async function openFlow(page: Page, messages: Record<string, unknown>[], options?: { session?: () => Promise<void>; pageBody?: string; patchBody?: string; openAtTail?: boolean; hasOlder?: boolean }) {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: messages.length + (options?.hasOlder ? 1 : 0),
    lastMessageSequence: messages.length,
    historyHeadSequence: messages.length,
    updatedAt: E2E_NOW,
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channel],
  });
  const socket = await routeHumanSocket(page);
  await documentWindow(page, messages);
  await options?.session?.();
  await fixtureJson(page, "flow-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore: options?.hasOlder ?? false,
  });

  if (options?.pageBody) {
    await stubSectionEdit(page, sectionEdit(PAGE_ID, "notes", "Live Note"));
    const pageRecord = {
      pageId: PAGE_ID,
      spaceId: E2E_SPACE.id,
      parentPageId: null,
      title: "Live Note",
      revision: 1,
      headRevision: 1,
      body: options.pageBody,
      canEdit: true,
      updatedAt: E2E_NOW,
      createdAt: E2E_NOW,
    };
    await fixtureJson(page, "memory-pages-list", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
      pages: [{
        pageId: PAGE_ID,
        parentPageId: null,
        title: "Live Note",
        position: "V",
        accessMode: "open",
        headRevision: 1,
        agentSuggestOnly: false,
        canEdit: true,
        updatedAt: E2E_NOW,
      }],
    });
    await fixtureJson(page, "memory-page-get", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${PAGE_ID}**`, {
      page: pageRecord,
    });
    await fixtureJson(
      page,
      "memory-page-edit",
      `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${PAGE_ID}**`,
      { page: { ...pageRecord, revision: 2, headRevision: 2 } },
      { method: "PATCH" },
    );
  }

  for (const msg of messages) {
    const id = String(msg.messageId);
    await fixtureJson(
      page,
      `patch-${id}`,
      `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/${id}**`,
      { message: { ...msg, body: options?.patchBody ?? msg.body, entityVersion: 2 } },
      { method: "PATCH" },
    );
    await fixtureJson(
      page,
      `delete-${id}`,
      `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/${id}**`,
      { message: { ...msg, recalledAt: E2E_NOW } },
      { method: "DELETE" },
    );
  }

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await conversationOpened(page);
  const opening = options?.openAtTail ? messages.at(-1)! : messages[0]!;
  await expect(page.locator(`[id="message:${String(opening.messageId)}"]`)).toBeVisible();
  if (!options?.pageBody) {
    await expect(page.locator(`[data-live-block-id="${String(opening.messageId)}"]`)).toBeVisible();
  }
  return socket;
}

async function textPoint(page: Page, rowId: string, needle: string, atEnd: boolean) {
  const block = page.locator(`[data-live-block-id="${rowId}"]`);
  return textPointIn(block, needle, atEnd);
}

async function textPointIn(block: ReturnType<Page["locator"]>, needle: string, atEnd: boolean) {
  await expect(block).toBeInViewport();
  return block.evaluate((root, { needle, atEnd }) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const idx = (node.textContent ?? "").indexOf(needle);
      if (idx < 0) continue;
      const r = document.createRange();
      const pos = atEnd ? idx + needle.length : idx;
      r.setStart(node, Math.max(0, pos - (atEnd ? 1 : 0)));
      r.setEnd(node, Math.min((node.textContent ?? "").length, pos + (atEnd ? 0 : 1)));
      const rect = r.getBoundingClientRect();
      return { x: atEnd ? rect.right : rect.left + 1, y: rect.top + rect.height / 2 };
    }
    throw new Error(`Missing text ${needle}`);
  }, { needle, atEnd });
}

async function openTwoSources(page: Page, embedded: boolean, operation: "edit" | "comment" = "edit") {
  const bodies = ["Keep Alpha", embedded ? `Review \`page:${PAGE_ID}#notes\`` : "Bravo end"];
  const rows = bodies.map((body, i) => ({
    channelId: E2E_CHANNEL.id, messageId: "range-" + i, sequence: i + 1, entityVersion: 1, body,
    sentAt: new Date(Date.parse(E2E_NOW) + i * 1000).toISOString(),
    from: i === 0 ? E2E_USER_SENDER : { kind: "user", userId: "other", label: "Other", email: "other@xmatrix.test" },
  }));
  await openFlow(page, rows, embedded ? { pageBody: "# Live Note\n\n## Notes\n\nBravo end" } : { patchBody: "Keep pasted end" });
  if (embedded || operation === "comment") await transaction(page, { status: 409, messages: rows });
  else await transaction(page, { messages: [{ ...rows[0], body: "Keep pasted end" }], removed: ["range-1"] });
  return rows;
}

async function dragAcross(page: Page, start: { x: number; y: number }, end: { x: number; y: number }, steps = 12) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps });
  await page.mouse.up();
}

for (const mode of ["compact", "expanded", "reverse", "direct"] as const) {
  test(`document range across an embedded Memory reads visible text and never splices the reference (${mode})`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openTwoSources(page, true);
    const embedded = page.getByTestId("memory-live-window-body");
    await expect(embedded).toContainText("Bravo end");
    if (mode !== "compact") {
      await embedded.click();
      await expect(embedded.locator('[contenteditable="true"]')).toBeFocused();
    }
    const outer = await textPoint(page, "range-0", "Alpha", false);
    const inner = await textPointIn(embedded, "Bravo", true);
    if (mode === "reverse") await dragAcross(page, inner, outer);
    else await dragAcross(page, outer, inner, mode === "direct" ? 1 : 24);
    await page.keyboard.press("ControlOrMeta+c");
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Alpha\n\nReview\n\nBravo");
    await page.keyboard.press("ControlOrMeta+x");
    await expect.poll(() => fixtureRequests(page, "apply")).toHaveLength(1);
    await expect(page.getByRole("alert").filter({ hasText: "The selection changed" })).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator('[data-live-block-id="range-0"]')).toHaveText("Keep Alpha");
    await expect(embedded).toContainText("Bravo end");
    for (const action of ["patch-range-0", "patch-range-1", "delete-range-1", "memory-page-edit"]) {
      expect(await fixtureRequests(page, action)).toEqual([]);
    }
  });
}

test("select all copies the same embedded prose as a drag", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openTwoSources(page, true);
  await expect(page.getByTestId("memory-live-window-body")).toContainText("Bravo end");
  await page.locator('[data-live-block-id="range-0"] p').click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator('[data-flow-all-selected="true"]')).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Keep Alpha\n\nReview\n\nBravo end");
});

test("whole Flow copy reads unloaded prose before the visible history window", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const messages = Array.from({ length: 32 }, (_, i) => ({
    channelId: E2E_CHANNEL.id, messageId: "visible-" + i, sequence: i + 2, entityVersion: 1,
    from: E2E_USER_SENDER, sentAt: new Date(Date.parse(E2E_NOW) + i * 1000).toISOString(),
    body: "Visible paragraph " + i,
  }));
  await openFlow(page, messages, { hasOlder: true, openAtTail: true });
  await documentWindow(page, messages, 7, true);
  const before = { ...messages[0]!, messageId: "first", sequence: 1, body: "Earlier paragraph" };
  await documentWindow(page, [before], 7, false, "visible-0");
  await page.locator('[data-live-block-id="visible-31"] p').click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator('[data-flow-all-selected="true"]').first()).toBeAttached();
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe([before, ...messages].map(row => row.body).join("\n\n"));
  expect(await fixtureRequests(page, "earlier-document")).toHaveLength(1);
  await expect(page.locator('[data-live-block-id="first"]')).toHaveCount(0);

  await documentWindow(page, [before], 8, false, "visible-0");
  await page.evaluate(() => navigator.clipboard.writeText("previous clipboard"));
  await page.keyboard.press("ControlOrMeta+c");
  await expect(page.getByRole("status").filter({ hasText: /copy the entire document|无法复制完整文档/u })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("previous clipboard");
});

for (const input of ["paste", "IME", "insertText", "typing"] as const) {
  test(`${input} replaces a document range across authors once`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openTwoSources(page, false);
    if (input === "paste") await page.evaluate(() => navigator.clipboard.writeText("pasted"));
    await dragAcross(page, await textPoint(page, "range-0", "Alpha", false), await textPoint(page, "range-1", "Bravo", true));
    await expect(page.getByLabel("Replace selected text")).toBeFocused();
    if (input === "paste") await page.keyboard.press("ControlOrMeta+v");
    else if (input === "typing") await page.keyboard.type("pasted");
    else {
      if (input === "IME") {
        const session = await context.newCDPSession(page);
        await session.send("Input.imeSetComposition", { text: "拼音", selectionStart: 2, selectionEnd: 2 });
        expect(await fixtureRequests(page, "patch-range-0")).toEqual([]);
      }
      await page.keyboard.insertText("pasted");
    }
    await expect(page.locator('[data-live-block-id="range-0"]')).toHaveText("Keep pasted end");
    const changes = await fixtureRequestBodies(page, "apply");
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ insertText: "pasted", spans: [{ expectedText: "Alpha\n\nBravo", from: 5, to: 17 }] });
    expect(await fixtureRequests(page, "patch-range-0")).toEqual([]);
  });
}

test("Shift and arrows extend an editor selection past the paragraph edge and back", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openTwoSources(page, false);
  await page.locator('[data-live-block-id="range-0"] p').click();
  await expect(page.locator('[id="message:range-0"] [data-live-block-editor="edit"]')).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByLabel("Replace selected text")).toBeFocused();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("\n\nB");
  expect(await fixtureRequests(page, "apply")).toEqual([]);
});

test("backward keyboard selection extends over an entire emoji in the previous paragraph", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openFlow(page, ["Keep 👩‍💻", "Bravo"].map((body, i) => ({
    channelId: E2E_CHANNEL.id, messageId: "key-" + i, sequence: i + 1, entityVersion: 1, body,
    sentAt: new Date(Date.parse(E2E_NOW) + i * 1000).toISOString(), from: E2E_USER_SENDER,
  })));
  const start = await textPoint(page, "key-1", "Bravo", false);
  await page.mouse.click(start.x, start.y);
  await expect(page.locator('[id="message:key-1"] [data-live-block-editor="edit"]')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.focusOffset)).toBe(0);
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(page.getByLabel("Replace selected text")).toBeFocused();
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("👩‍💻\n\n");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Replace selected text")).toHaveCount(0);
});

test("native selection handles copy only projected prose in DOM order", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openTwoSources(page, true);
  await expect(page.getByTestId("memory-live-window-body")).toContainText("Bravo");
  await conversationOpened(page);
  await page.evaluate(() => {
    const first = document.querySelector('[data-live-block-id="range-0"] p')!.firstChild!;
    const last = document.querySelector("[data-document-source] p")!.firstChild!;
    window.getSelection()!.setBaseAndExtent(last, 5, first, 5);
  });
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Alpha\n\nReview\n\nBravo");
  expect(await fixtureRequests(page, "apply")).toEqual([]);
});

for (const method of ["native", "pointer"]) test("a reverse " + method + " selection creates a single two-ended document comment", async ({ page }) => {
  await openTwoSources(page, false, "comment");
  await fixtureJson(page, "comment", docUrl + "/comments", { ok: true }, { method: "POST" });
  if (method === "pointer") {
    await dragAcross(page, await textPoint(page, "range-1", "Bravo", true), await textPoint(page, "range-0", "Alpha", false));
  } else {
    await conversationOpened(page);
    await page.evaluate(() => {
      const first = document.querySelector('[data-live-block-id="range-0"] p')!.firstChild!;
      const last = document.querySelector('[data-live-block-id="range-1"] p')!.firstChild!;
      window.getSelection()!.setBaseAndExtent(last, 5, first, 5);
    });
  }
  await page.locator("[data-document-range-toolbar] button").click();
  const draft = page.getByTestId("reduction-request-composer").locator("textarea");
  await draft.fill("Both paragraphs");
  await fixtureJson(page, "with-comment", docUrl + "/comments", { comments: [{
    id: "comment-range", version: 1, startBlockId: "range-0", startCharOffset: 5, endBlockId: "range-1", endCharOffset: 5,
    quote: "Alpha\n\nBravo", body: "Both paragraphs", authorKind: "user", authorLabel: "Reader",
    createdAt: E2E_NOW, status: "open", replies: [],
  }] }, { method: "GET" });
  await draft.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "comment")).toEqual([expect.objectContaining({
    body: "Both paragraphs", range: expect.objectContaining({
      windowToken: expect.objectContaining({ firstBlockId: "range-0", lastBlockId: "range-1" }),
      anchor: { blockId: "range-1", charOffset: 5 }, focus: { blockId: "range-0", charOffset: 5 }, quote: "Alpha\n\nBravo",
    }),
  })]);
  await expect.poll(() => fixtureRequests(page, "with-comment")).not.toHaveLength(0);
  await expect(page.getByText("Both paragraphs", { exact: true })).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("Both paragraphs", { exact: true })).toBeVisible();
  await expect(page.locator("[data-comment-card-id='comment-range']")).toHaveCount(1);
  expect(await fixtureRequests(page, "apply")).toEqual([]);
  await expect.poll(() => page.evaluate(() => Array.from(CSS.highlights.get("flow-discussion") ?? [], String))).toEqual(["Alpha", "Bravo"]);
  await fixtureJson(page, "thread-reply", docUrl + "/comments/comment-range", { ok: true }, { method: "POST" });
  const reply = page.getByTestId("inline-comment-thread").locator("textarea");
  await reply.fill("Follow the passage");
  await reply.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "thread-reply")).toEqual([
    { action: "reply", body: "Follow the passage" },
  ]);
});

test("a reverse Flow and Memory comment stays private, follows the exact placement and accepts replies", async ({ page }) => {
  const rows = await openTwoSources(page, true);
  const inner = page.getByTestId("memory-live-window-body");
  await expect(inner).toContainText("Bravo end");
  await fixtureJson(page, "comment", docUrl + "/comments", { ok: true }, { method: "POST" });
  const sourceSpans = [
    { source: flowSource, expectedRevision: 1, quote: "Alpha\n\nReview", startBlockId: "range-0", startCharOffset: 5,
      endBlockId: "range-1", endCharOffset: 6 },
    { source: { kind: "page", pageId: PAGE_ID, spaceId: E2E_SPACE.id }, expectedRevision: 1, quote: "Bravo",
      placement: { blockId: "range-1", tokenStart: String(rows[1].body).indexOf("page:") }, startCharOffset: 23, endCharOffset: 28 },
  ];
  await dragAcross(page, await textPointIn(inner, "Bravo", true), await textPoint(page, "range-0", "Alpha", false));
  await page.locator("[data-document-range-toolbar] button").click();
  const draft = page.getByTestId("reduction-request-composer").locator("textarea");
  await draft.fill("Check both sources");
  await fixtureJson(page, "permitted", docUrl + "/comments", { comments: [{
    sourceSpans, crossSource: true, body: "Check both sources", status: "open", id: "discussion", authorLabel: "Reader",
    createdAt: E2E_NOW, replies: [],
  }] }, { method: "GET" });
  await draft.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "comment")).toEqual([{
    sourceSpans, body: "Check both sources", windowToken: expect.objectContaining({ contentRevision: 1 }),
  }]);
  await expect(page.getByText("Check both sources", { exact: true })).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => page.evaluate(() => Array.from(CSS.highlights.get("flow-discussion") ?? [], String))).toEqual(expect.arrayContaining(["Alpha", "Review", "Bravo"]));
  await fixtureJson(page, "reply", docUrl + "/comments/discussion", { ok: true }, { method: "POST" });
  const reply = page.getByTestId("inline-comment-thread").locator("textarea");
  await reply.fill("Follow up");
  await fixtureJson(page, "denied", docUrl + "/comments", { comments: [] }, { method: "GET" });
  await reply.press("Enter");
  await expect.poll(() => fixtureRequestBodies(page, "reply")).toEqual([{ action: "reply", body: "Follow up" }]);
  await expect(page.getByText("Check both sources", { exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => CSS.highlights.has("flow-discussion"))).toBe(false);
});

test("a single transaction replaces host and page text and reverses both sources", async ({ page }) => {
  const rows = await openTwoSources(page, true);
  const pageBody = "# Live Note\n\n## Notes\n\n end";
  await transaction(page, { messages: [{ ...rows[0], body: "Keep X " + String(rows[1].body).slice(7) }], pageBody, removed: ["range-1"] });
  const inner = page.getByTestId("memory-live-window-body");
  await expect(inner).toContainText("Bravo end");
  await dragAcross(page, await textPoint(page, "range-0", "Alpha", false), await textPointIn(inner, "Bravo", true));
  await page.keyboard.press("X");
  await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
    insertText: "X", spans: [
      expect.objectContaining({ expectedText: "Alpha\n\nReview", from: 5, to: 18, source: flowSource }),
      expect.objectContaining({ expectedText: "Bravo", from: 23, to: 28, expectedRevision: 1,
        source: { kind: "page", pageId: PAGE_ID, spaceId: E2E_SPACE.id } }),
    ],
  })]);
  const region = page.getByRole("region", { name: /Memory window Live Note/ });
  await expect(region).toContainText("end");
  await expect(page.getByRole("button", { name: /Open page Live Note/ })).toContainText("r2");
  await expect(page.locator('[data-message-body="range-0"]')).toContainText("Keep X");
  await transaction(page, { undo: true, messages: rows, pageBody: "# Live Note\n\n## Notes\n\nBravo end" });
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => fixtureRequestBodies(page, "reverse")).toEqual([expect.objectContaining({
    undo: expect.objectContaining({ transactionGroupId: "doc-change-2" }),
  })]);
  await expect(page.getByRole("button", { name: /Open page Live Note/ })).toContainText("r3");
  await expect(page.locator('[data-message-body="range-0"]')).toContainText("Keep Alpha");
  const diff = region.locator('button[aria-pressed="true"]').filter({ hasText: "Diff" });
  if (await diff.isVisible()) await diff.click();
  await expect(inner).toContainText("Bravo end");
});

test("undo remains available during the first history refresh after a committed replacement", async ({ page }) => {
  const rows = await openTwoSources(page, false);
  const changed = [{ ...rows[0], body: "Keep pasted end", entityVersion: 2 }];
  await fixtureRule(page, {
    id: "pending-history", method: "GET", pattern: "**/api/xmatrix/channels/channel-general/history**",
    responder: { kind: "deferred", json: { messages: changed, hasMore: false, contentAuthority: { protocolVersion: 1, contentRevision: 2 } } },
  });
  await dragAcross(page, await textPoint(page, "range-0", "Alpha", false), await textPoint(page, "range-1", "Bravo", true));
  await page.keyboard.insertText("pasted");
  await expect.poll(() => fixtureRequests(page, "pending-history")).not.toHaveLength(0);
  await transaction(page, { undo: true, messages: rows });
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => fixtureRequests(page, "reverse")).toHaveLength(1);
  await releaseFixture(page, "pending-history");
  await expect(page.locator('[data-message-body="range-0"]')).toContainText("Keep Alpha");
  await expect(page.locator('[data-message-body="range-1"]')).toContainText("Bravo end");
});

async function expectMediaCutRefused(page: Page, id: string) {
  await page.keyboard.press("ControlOrMeta+x");
  await expect(page.getByRole("status").filter({ hasText: "Select text only" })).toBeVisible();
  expect(await fixtureRequests(page, "delete-" + id)).toEqual([]);
}

test.describe("Single-state Flow & Memory live blocks — drag-select delete without mode switching", () => {
  test("a cut of selected Flow text writes both clipboard formats and removes exactly the copied range", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openFlow(page, [{
      channelId: E2E_CHANNEL.id, messageId: "clip", sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Alpha remove-this Omega",
    }], { patchBody: "Alpha Omega" });
    const editor = page.locator('[data-live-block-id="clip"]');
    await dragSelectSnippet(editor, "remove-this ");
    await page.keyboard.press("ControlOrMeta+c");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("remove-this ");
    expect(await page.evaluate(() => getSelection()?.toString())).toBe("remove-this ");
    const status = page.getByRole("status").filter({ hasText: /^(Copied|Cut)$/ });
    await expect(status).toHaveText("Copied");

    // A failed native clipboard write must leave the selection available for retry.
    await page.evaluate(() => {
      const write = DataTransfer.prototype.setData;
      DataTransfer.prototype.setData = () => {
        DataTransfer.prototype.setData = write;
        throw new DOMException("Clipboard denied", "NotAllowedError");
      };
    });
    await page.keyboard.press("ControlOrMeta+x");
    await expect(page.getByRole("status").filter({ hasText: "Clipboard unavailable" })).toBeVisible();
    await expect(editor).toHaveText("Alpha remove-this Omega");
    await page.evaluate(() => navigator.clipboard.writeText("before cut"));
    await page.keyboard.press("ControlOrMeta+x");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("remove-this ");
    expect(await page.evaluate(async () => (await navigator.clipboard.read())[0]?.types)).toContain("text/html");
    await expect(editor).toHaveText("Alpha Omega");
    await expect(status).toHaveText("Cut");
    await expect(editor).toBeFocused();
    await expect(status).toHaveCount(0);
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
    await expect.poll(async () => (await fixtureRequestBodies(page, "patch-clip")).at(-1)?.body).toBe("Alpha Omega");
  });

  test("a cross-block selection survives a failed cut, then copies and cuts the same Markdown", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const messages = ["Keep drop-tail", "drop-head this"].map((body, index) => ({
      channelId: E2E_CHANNEL.id, messageId: "clip-" + index, sequence: index + 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: new Date(Date.parse(E2E_NOW) + index * 1000).toISOString(), body,
    }));
    await openFlow(page, messages);
    await transaction(page, { messages: [{ ...messages[0], body: "Keep this" }], removed: ["clip-1"] });
    const start = await textPoint(page, "clip-0", "drop-tail", false);
    const end = await textPoint(page, "clip-1", "drop-head ", true);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();

    expect(await page.evaluate(() => Array.from(CSS.highlights.get("flow-cross-select") ?? [], String)))
      .toEqual(["drop-tail", "drop-head "]);
    await page.evaluate(() => {
      navigator.clipboard.writeText = async () => { throw new DOMException("Clipboard denied", "NotAllowedError"); };
    });
    await page.keyboard.press("Meta+x");
    await expect(page.getByRole("status").filter({ hasText: "Clipboard unavailable" })).toBeVisible();
    expect(await fixtureRequests(page, "apply")).toEqual([]);
    expect(await fixtureRequests(page, "patch-clip-0")).toEqual([]);
    expect(await fixtureRequests(page, "delete-clip-1")).toEqual([]);
    await page.evaluate(() => { Reflect.deleteProperty(navigator.clipboard, "writeText"); });
    await page.keyboard.press("Meta+c");
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("drop-tail\n\ndrop-head ");
    await page.evaluate(() => navigator.clipboard.writeText("before cut"));
    await page.keyboard.press("Meta+x");
    await expect(page.getByRole("status").filter({ hasText: "Cut" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("drop-tail\n\ndrop-head ");
    expect(await fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
      insertText: "", spans: [expect.objectContaining({ expectedText: "drop-tail\n\ndrop-head " })],
    })]);
    expect(await fixtureRequests(page, "delete-clip-1")).toHaveLength(0);
    await expect(page.locator('[data-live-block-id="clip-0"]')).toHaveText("Keep this");
  });

  test("single-block drag-select + Backspace deletes immediately without any prior click to enter edit mode", async ({ page }) => {
    const messages = [
      {
        channelId: E2E_CHANNEL.id,
        messageId: "single-1",
        sequence: 1,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        body: "Alpha remove-this Omega",
      },
    ];
    await openFlow(page, messages);

    const editor = page.locator('[id="message:single-1"] [data-live-block-editor="edit"]');
    await expect(editor).toBeVisible();
    await expect(editor).not.toBeFocused();

    // Drag-select "remove-this " directly on the freshly opened Flow (no prior click).
    await dragSelectSnippet(page.locator('[id="message:single-1"] [data-live-block-editor="edit"]'), "remove-this ");

    await page.keyboard.press("Backspace");
    await expect(editor).toHaveText("Alpha Omega");

    // Blur persists the deletion cleanly without unmounting the live editor.
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
    await expect.poll(async () => (await fixtureRequestBodies(page, "patch-single-1")).length).toBeGreaterThan(0);
    const patchBody = (await fixtureRequestBodies(page, "patch-single-1")).at(-1) as { body?: string };
    expect(patchBody.body).toBe("Alpha Omega");
    await expect(editor).toBeVisible();
  });

  test("a failed Flow edit stays visible across reload until the reader retries the same content", async ({ page }) => {
    const message = {
      channelId: E2E_CHANNEL.id, messageId: "retry-edit", sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Keep this text",
    };
    await openFlow(page, [message]);
    const endpoint = `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/retry-edit**`;
    await fixtureJson(page, "offline-edit", endpoint, { error: "unavailable" }, { method: "PATCH", status: 503 });
    await page.evaluate(() => {
      const send = window.fetch;
      const keys: string[] = [];
      window.fetch = (input, init) => {
        if (init?.method === "PATCH" && String(input).includes("/messages/retry-edit")) {
          keys.push(new Headers(init.headers).get("x-xmatrix-idempotency-key") ?? "");
          document.documentElement.dataset.sameCommand = String(keys[0] !== "" && new Set(keys).size === 1);
        }
        return send(input, init);
      };
    });
    const row = page.locator('[id="message:retry-edit"]');
    const editor = row.locator('[data-live-block-editor="edit"]');
    await dragSelectSnippet(editor, "this ");
    await page.keyboard.press("Backspace");
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
    const notice = row.locator('[data-flow-save="failed"]');
    await expect(notice).toBeVisible();
    await expect(editor).toHaveText("Keep text");
    expect(await fixtureRequests(page, "offline-edit")).toHaveLength(3);
    await expect(page.locator("html")).toHaveAttribute("data-same-command", "true");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(notice).toBeVisible();
    await expect(editor).toHaveText("Keep text");
    await fixtureJson(page, "retry-save", endpoint, {
      message: { ...message, entityVersion: 2, body: "Keep text" },
    }, { method: "PATCH" });
    await notice.getByRole("button", { name: "Retry" }).click();
    await expect(notice).toHaveCount(0);
    await expect.poll(() => fixtureRequestBodies(page, "retry-save")).toEqual([
      expect.objectContaining({ body: "Keep text", baseBody: message.body }),
    ]);
    await expect(editor).toHaveText("Keep text");
  });

  test("a permission rejection recovers in another tab without replaying the write", async ({ page }) => {
    const message = {
      channelId: E2E_CHANNEL.id, messageId: "denied-edit", sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Preserve my words",
    };
    await openFlow(page, [message]);
    const endpoint = `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/denied-edit**`;
    await fixtureJson(page, "denied", endpoint, { error: "forbidden" }, { method: "PATCH", status: 403 });
    const row = page.locator('[id="message:denied-edit"]');
    await dragSelectSnippet(row.locator('[data-live-block-editor="edit"]'), "my ");
    await page.keyboard.press("Backspace");
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
    await expect(row.getByText(/Check access/)).toBeVisible();
    await expect(row.locator('[data-flow-save="failed"]').getByRole("button", { name: "Retry" })).toHaveCount(0);
    expect(await fixtureRequests(page, "denied")).toHaveLength(1);
    await page.goto("about:blank");
    const reopened = await page.context().newPage();
    try {
      await openFlow(reopened, [message]);
      const recovered = reopened.locator('[id="message:denied-edit"]');
      await expect(recovered.getByText(/Check access/)).toBeVisible();
      await expect(recovered.locator('[data-live-block-editor="edit"]')).toHaveText("Preserve words");
      expect(await fixtureRequestBodies(reopened, "patch-denied-edit")).toHaveLength(0);
      await recovered.getByRole("button", { name: "Discard edit" }).click();
      await expect(recovered.locator('[data-live-block-editor="edit"]')).toHaveText(message.body);
    } finally {
      await reopened.close();
    }
  });

  test("a failed removal stays removed until the author explicitly undoes it", async ({ page }) => {
    const messages = ["Remove this block", "Keep other blocks"].map((body, index) => ({
      channelId: E2E_CHANNEL.id, messageId: "recall-" + index, sequence: index + 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: E2E_NOW, body,
    }));
    await openFlow(page, messages);
    await fixtureJson(page, "offline-delete", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/recall-0**`,
      { error: "unavailable" }, { method: "DELETE", status: 503 });
    const row = page.locator('[id="message:recall-0"]');
    await dragSelectSnippet(row.locator('[data-live-block-editor="edit"]'), "Remove this block");
    await page.keyboard.press("Backspace");
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
    await expect(row.getByText("Removal not confirmed")).toBeVisible();
    await expect(row.getByText("Remove this block")).toHaveCount(0);
    await row.getByRole("button", { name: "Undo removal" }).click();
    await expect(row.locator('[data-live-block-editor="edit"]')).toHaveText("Remove this block");
  });

  test("clearing only a video caption saves an empty edit and keeps both files", async ({ page }) => {
    const caption = "Two clips";
    await openFlow(page, [{
      channelId: E2E_CHANNEL.id,
      messageId: "video-caption",
      sequence: 1,
      entityVersion: 1,
      from: E2E_USER_SENDER,
      sentAt: E2E_NOW,
      body: caption,
      attachments: [
        { id: "v1", name: "clip1.mp4", mimeType: "video/mp4", kind: "video" },
        { id: "v2", name: "clip2.mp4", mimeType: "video/mp4", kind: "video" },
      ],
    }], { patchBody: "" });

    const row = page.locator('[id="message:video-caption"]');
    const editor = row.locator('[data-live-block-editor="edit"]');
    await dragSelectSnippet(editor, caption);
    await page.keyboard.press("Backspace");
    await expect(editor).toHaveText("");
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });

    await expect.poll(async () => (await fixtureRequestBodies(page, "patch-video-caption")).at(-1))
      .toMatchObject({ body: "", baseBody: caption });
    expect(await fixtureRequests(page, "delete-video-caption")).toEqual([]);
    await expect(row.getByRole("button", { name: "Open clip1.mp4" })).toBeVisible();
    await expect(row.getByRole("button", { name: "Open clip2.mp4" })).toBeVisible();
    await expect(row).not.toContainText(caption);
  });

  test("Delete after dragging up several screens keeps both ends and removes offscreen text", async ({ page }) => {
    const tall = Array.from({ length: 12 }, (_, i) => `Paragraph ${i} to remove.`).join("\n\n");
    const messages = ["Keep drop-tail", ...Array<string>(10).fill(tall), "drop-head this"].map((body, index) => ({
      channelId: E2E_CHANNEL.id, messageId: `long-${index}`, sequence: index + 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: new Date(Date.parse(E2E_NOW) + index * 1000).toISOString(), body,
    }));
    await openFlow(page, messages, { openAtTail: true });
    await transaction(page, { messages: [{ ...messages[0], body: "Keep this" }], removed: messages.slice(1).map(row => row.messageId) });
    await expect(page.locator(".app-message-timeline").getByTestId("virtuoso-item-list")).toBeVisible();
    const start = await textPoint(page, "long-11", "drop-head ", true);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, start.y - 100, { steps: 6 });
    await page.mouse.wheel(0, -12000);
    const end = await textPoint(page, "long-0", "drop-tail", false);
    await expect(page.locator('[data-live-block-id="long-11"]')).toHaveCount(0);
    await expect(page.locator('[data-live-block-id="long-8"]')).toHaveCount(0);
    await page.mouse.move(end.x, end.y, { steps: 10 });
    await page.mouse.up();
    await page.keyboard.press("Delete");
    await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
      insertText: "", spans: [expect.objectContaining({
        expectedText: messages.map(row => row.body).join("\n\n").slice(5, -4),
        startBlockId: "long-0", endBlockId: "long-11",
      })],
    })]);
    await expect(page.locator('[data-live-block-id="long-0"]')).toHaveText("Keep this");
    expect(await fixtureRequests(page, "delete-long-8")).toHaveLength(0);
    expect(await fixtureRequests(page, "delete-long-11")).toHaveLength(0);
  });

  for (const result of ["saved", "refused", "superseded", "invalidated by a remote edit"]) {
    test(`cross-block drag-select + Backspace protects the surviving end until the merge is ${result}`, async ({ page }) => {
      const messages = [
        {
          channelId: E2E_CHANNEL.id,
          messageId: "cross-1",
          sequence: 1,
          entityVersion: 1,
          from: E2E_USER_SENDER,
          sentAt: E2E_NOW,
          body: "Start keep drop-tail",
        },
        {
          channelId: E2E_CHANNEL.id,
          messageId: "cross-2",
          sequence: 2,
          entityVersion: 1,
          from: E2E_USER_SENDER,
          sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
          body: "Middle block deleted completely",
        },
        {
          channelId: E2E_CHANNEL.id,
          messageId: "cross-3",
          sequence: 3,
          entityVersion: 1,
          from: E2E_USER_SENDER,
          sentAt: new Date(Date.parse(E2E_NOW) + 2000).toISOString(),
          body: "drop-head End keep",
        },
      ];
      await page.clock.install({ time: new Date(E2E_NOW) });
      const socket = await openFlow(page, messages);
      await expect(page.locator('[id="message:cross-3"] [data-live-block-editor="edit"]')).toBeVisible();

      const merged = { ...messages[0], body: "Start keep End keep", entityVersion: 2 };
      await transaction(page, {
        held: true, status: result === "refused" ? 403 : result === "superseded" ? 409 : undefined,
        messages: [merged], removed: ["cross-2", "cross-3"],
      });
      // Real mouse drag from "drop-tail" in cross-1 across cross-2 to the end of "drop-head " in cross-3.
      const start = await textPoint(page, "cross-1", "drop-tail", false);
      const end = await textPoint(page, "cross-3", "drop-head ", true);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 10 });
      await page.mouse.up();

      if (result === "invalidated by a remote edit") {
        // Keep the clipboard promise pending across the edit. Its completion
        // may confirm the copy, but must never delete the new selection.
        await page.evaluate(() => {
          navigator.clipboard.writeText = () => new Promise<void>(resolve => {
            window.addEventListener("finish-write", () => resolve(), { once: true });
          });
        });
        await page.keyboard.press("ControlOrMeta+x");
        const body = "A collaborator rewrote the middle";
        socket.send({ type: "channel_message_updated", channelId: E2E_CHANNEL.id,
          contentAuthority: { protocolVersion: 1, contentRevision: 4 },
          message: { ...messages[1], editedAt: new Date(Date.parse(E2E_NOW) + 3000).toISOString(), entityVersion: 2, body } });
        await expect(page.locator('[id="message:cross-2"]')).toContainText(body);
        await page.evaluate(() => window.dispatchEvent(new Event("finish-write")));
        await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
        await page.keyboard.press("Backspace");
        await expect(page.locator('[id="message:cross-1"]')).toContainText("Start keep drop-tail");
        await expect(page.locator('[id="message:cross-2"]')).toContainText(body);
        expect(await fixtureRequests(page, "delete-cross-2")).toEqual([]);
        expect(await fixtureRequests(page, "apply")).toEqual([]);
        return;
      }
      if (result === "saved") {
        socket.send({ type: "channel_message_received", message: {
          ...messages[2], messageId: "outside", sequence: 4, body: "New message outside the selection",
          sentAt: new Date(Date.parse(E2E_NOW) + 3000).toISOString(),
        } });
        await expect(page.locator('[id="message:outside"]')).toContainText("New message outside the selection");
      }
      await page.keyboard.press("Backspace");

      await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
        insertText: "", spans: [expect.objectContaining({
          expectedText: "drop-tail\n\nMiddle block deleted completely\n\ndrop-head ",
          startBlockId: "cross-1", endBlockId: "cross-3",
        })],
      })]);
      await page.clock.runFor(2_000);
      expect(await fixtureRequests(page, "apply")).toHaveLength(1);
      for (const id of ["patch-cross-1", "delete-cross-2", "delete-cross-3"]) {
        expect(await fixtureRequests(page, id)).toEqual([]);
      }
      await expect(page.locator('[id="message:cross-2"]')).toContainText("Middle block deleted completely");
      await expect(page.locator('[id="message:cross-3"]')).toContainText("drop-head End keep");
      const continued = { ...messages[0], body: "A newer edit", entityVersion: 3 };
      if (result === "superseded") {
        socket.send({ type: "channel_message_updated", channelId: E2E_CHANNEL.id,
          contentAuthority: { protocolVersion: 1, contentRevision: 4 },
          message: { ...continued, editedAt: new Date(Date.parse(E2E_NOW) + 3000).toISOString() } });
        await expect(page.locator('[id="message:cross-1"]')).toContainText(continued.body);
      }
      await fixtureJson(page, "confirmed", "**/api/xmatrix/channels/channel-general/history**", {
        messages: result === "saved" ? [merged] : result === "superseded" ? [continued, ...messages.slice(1)] : messages,
        hasMore: false, contentAuthority: { protocolVersion: 1, contentRevision: 4 },
      });
      await releaseFixture(page, "apply");
      if (result === "saved") {
        await expect(page.locator('[id="message:cross-1"]')).toContainText("Start keep End keep");
        await expect(page.locator('[id="message:cross-3"]')).toHaveCount(0);
      } else {
        await expect(page.getByRole("alert").filter({ hasText: result === "refused" ? "read-only content" : "The selection changed" })).toBeVisible();
        await expect(page.locator('[id="message:cross-1"]')).toContainText(result === "superseded" ? continued.body : messages[0].body);
        await expect(page.locator('[id="message:cross-2"]')).toContainText(messages[1].body);
        await expect(page.locator('[id="message:cross-3"]')).toContainText(messages[2].body);
      }
      expect(await fixtureRequests(page, "delete-cross-3")).toEqual([]);
    });
  }

  test("opening a compact Memory preview lets drag-select + Backspace delete immediately", async ({ page }) => {
    const messages = [
      {
        channelId: E2E_CHANNEL.id,
        messageId: "mem-host-1",
        sequence: 1,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        body: `Review \`page:${PAGE_ID}#notes\``,
      },
    ];
    await openFlow(page, messages, {
      pageBody: "# Live Note\n\n## Notes\n\nKeep prefix delete-me keep suffix.",
    });

    const slice = page.getByTestId("memory-live-window");
    const preview = slice.getByTestId("memory-live-window-body");
    const memEditor = slice.getByTestId("memory-live-window-editor").locator('[data-live-block-editor="edit"]');
    await expect(preview).toHaveAttribute("data-memory-compact", "true");
    await expect(preview).toContainText("Keep prefix delete-me keep suffix.");
    await expect(memEditor).toHaveCount(0);
    await preview.click();
    await expect(memEditor).toBeFocused();
    await expect(memEditor).toContainText("Keep prefix delete-me keep suffix.");

    await dragSelectSnippet(memEditor, "delete-me ");
    await page.keyboard.press("ControlOrMeta+c");
    await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
    await expect(memEditor).toBeFocused();
    await page.keyboard.press("Backspace");
    await expect(memEditor).toContainText("Keep prefix keep suffix.");
  });

  test("unfocused browser-wide select-all + Backspace or Space never wipes Flow text blocks", async ({ page }) => {
    const messages = [
      {
        channelId: E2E_CHANNEL.id,
        messageId: "vid-1",
        sequence: 1,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        body: "Please edit these two uploaded videos carefully",
        attachments: [
          { id: "v1", name: "clip1.mp4", mimeType: "video/mp4", kind: "video" },
          { id: "v2", name: "clip2.mp4", mimeType: "video/mp4", kind: "video" },
        ],
      },
      {
        channelId: E2E_CHANNEL.id,
        messageId: "txt-2",
        sequence: 2,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
        body: "Cut the first 10 seconds and add Chinese subtitles",
      },
    ];
    await openFlow(page, messages);
    await expect(page.locator('[id="message:txt-2"] [data-live-block-editor="edit"]')).toBeVisible();

    // Simulate browser-wide Cmd/Ctrl+A when no editor is focused (range.commonAncestorContainer is document.body).
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      const range = document.createRange();
      range.selectNodeContents(document.body);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });

    await page.keyboard.press("Backspace");
    await page.keyboard.press("Space");

    await expect(page.locator('[id="message:vid-1"] [data-live-block-editor="edit"]')).toContainText(
      "Please edit these two uploaded videos carefully",
    );
    await expect(page.locator('[id="message:txt-2"] [data-live-block-editor="edit"]')).toContainText(
      "Cut the first 10 seconds and add Chinese subtitles",
    );
    expect(await fixtureRequestBodies(page, "patch-vid-1")).toEqual([]);
    expect(await fixtureRequests(page, "delete-txt-2")).toEqual([]);
  });

  test("marquee drag-select highlights inline images and videos without opening lightbox and Backspace deletes them", async ({ page }) => {
    const messages = [
      {
        channelId: E2E_CHANNEL.id,
        messageId: "media-single-1",
        sequence: 1,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        body: "![shot.png](attachment:1)![clip.mp4](attachment:2)",
        attachments: [
          { id: "img-1", name: "shot.png", mimeType: "image/png", kind: "image", url: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" },
          { id: "vid-1", name: "clip.mp4", mimeType: "video/mp4", kind: "video" },
        ],
      },
    ];
    await openFlow(page, messages);

    const row = page.locator('[id="message:media-single-1"]');
    const mediaNodes = row.locator("[data-attachment-src]");
    await expect(mediaNodes).toHaveCount(2);

    const firstBox = (await mediaNodes.nth(0).boundingBox())!;
    const secondBox = (await mediaNodes.nth(1).boundingBox())!;
    expect(firstBox).toBeTruthy();
    expect(secondBox).toBeTruthy();

    // Drag across both the image and the video (marquee selection).
    await page.mouse.move(firstBox.x + 12, firstBox.y + firstBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(secondBox.x + secondBox.width - 12, secondBox.y + secondBox.height / 2, { steps: 10 });
    await expect(row.locator('[data-media-selected="true"]')).toHaveCount(2);
    await page.mouse.up();

    // Releasing the drag on the image/video must NOT open the lightbox.
    await expect(page.locator(".app-attachment-lightbox")).toHaveCount(0);

    // Backspace deletes both selected media nodes immediately, and blur recalls the emptied inline-media block.
    await page.keyboard.press("Backspace");
    await expect(mediaNodes).toHaveCount(0);
    await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
    await expect.poll(() => fixtureRequests(page, "delete-media-single-1")).toHaveLength(1);
    expect(await fixtureRequestBodies(page, "patch-media-single-1")).toEqual([]);
  });

  for (const delayed of [false, true]) {
    test(delayed ? "Backspace after End uses the native caret even before selectionchange"
      : "hardware Backspace directly after an inline video/image deletes the media node instead of getting stuck", async ({ page }) => {
      const messages = [
        {
          channelId: E2E_CHANNEL.id,
          messageId: "media-bs-1",
          sequence: 1,
          entityVersion: 1,
          from: E2E_USER_SENDER,
          sentAt: E2E_NOW,
          body: "![clip.mp4](attachment:1)",
          attachments: [
            { id: "vid-bs-1", name: "clip.mp4", mimeType: "video/mp4", kind: "video" },
          ],
        },
      ];
      await openFlow(page, messages);

      const row = page.locator('[id="message:media-bs-1"]');
      const editor = row.locator('[data-live-block-editor="edit"]');
      const mediaNode = row.locator("[data-attachment-src]");
      await expect(mediaNode).toHaveCount(1);

      // Place caret at the end of the block (directly after the inline video node) and press Backspace.
      await editor.focus();
      if (delayed) {
        // Chromium may deliver selectionchange after the next hardware key.
        // Preserve its native selection and hold only the notification.
        await editor.evaluate(root => {
          const scope = new AbortController();
          root.ownerDocument.addEventListener("selectionchange", event => {
            if (root.ownerDocument.activeElement === root) event.stopImmediatePropagation();
          }, { capture: true, signal: scope.signal });
          root.addEventListener("keyup", event => {
            if (event instanceof KeyboardEvent && event.key === "Backspace") scope.abort();
          }, { signal: scope.signal });
        });
      }
      await page.keyboard.press("End");
      await page.keyboard.press("Backspace");
      await expect(mediaNode).toHaveCount(0);

      await page.locator("header, main").first().click({ position: { x: 8, y: 8 } });
      await expect.poll(() => fixtureRequests(page, "delete-media-bs-1")).toHaveLength(1);
      expect(await fixtureRequestBodies(page, "patch-media-bs-1")).toEqual([]);
    });
  }

  test("cross-block marquee selection across text, inline media, and under-words video highlights media and Backspace deletes them", async ({ page }) => {
    const messages = [
      {
        channelId: E2E_CHANNEL.id,
        messageId: "xm-1",
        sequence: 1,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        body: "Keep prefix drop-tail",
      },
      {
        channelId: E2E_CHANNEL.id,
        messageId: "xm-2",
        sequence: 2,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString(),
        body: "![shot.png](attachment:1)",
        attachments: [
          { id: "xm-img", name: "shot.png", mimeType: "image/png", kind: "image", url: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" },
        ],
      },
      {
        channelId: E2E_CHANNEL.id,
        messageId: "xm-3",
        sequence: 3,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: new Date(Date.parse(E2E_NOW) + 2000).toISOString(),
        body: "",
        attachments: [
          { id: "xm-vid", name: "clip.mp4", mimeType: "video/mp4", kind: "video" },
        ],
      },
    ];
    await openFlow(page, messages);
    await transaction(page, { messages: [{ ...messages[0], body: "Keep prefix " }], removed: ["xm-2", "xm-3"] });

    const start = await textPoint(page, "xm-1", "drop-tail", false);
    const underVideo = page.locator('[id="message:xm-3"] .message-video-attachment').first();
    await expect(underVideo).toBeVisible();
    const videoBox = (await underVideo.boundingBox())!;

    // Drag from "drop-tail" in xm-1 across xm-2 (inline image) into xm-3 (under-words video).
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(videoBox.x + 24, videoBox.y + 24, { steps: 10 });
    await expect(page.locator('[id="message:xm-2"] [data-flow-media-selected="true"]')).toHaveCount(1);
    await expect(page.locator('[id="message:xm-3"] [data-flow-media-selected="true"]')).toHaveCount(1);
    await page.mouse.up();

    await expectMediaCutRefused(page, "xm-3");
    await page.keyboard.press("Backspace");
    await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
      spans: [expect.objectContaining({
        startBlockId: "xm-1", endBlockId: "xm-3", removeAttachmentIds: ["xm-img", "xm-vid"], expectedText: "drop-tail\n\n![shot.png](attachment:1)\n\n",
      })], insertText: "",
    })]);
    for (const id of ["patch-xm-1", "delete-xm-2", "delete-xm-3"]) expect(await fixtureRequests(page, id)).toEqual([]);
  });

  test("single-row marquee drag over an under-words video highlights it and Backspace recalls the block", async ({ page }) => {
    const messages = [
      {
        channelId: E2E_CHANNEL.id,
        messageId: "uw-video-1",
        sequence: 1,
        entityVersion: 1,
        from: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        body: "",
        attachments: [
          { id: "uw-vid", name: "solo.mp4", mimeType: "video/mp4", kind: "video" },
        ],
      },
    ];
    await openFlow(page, messages);

    await transaction(page, { messages: [], removed: ["uw-video-1"] });
    const videoTile = page.locator('[id="message:uw-video-1"] .message-video-attachment').first();
    await expect(videoTile).toBeVisible();
    const box = (await videoTile.boundingBox())!;

    // Drag across the video surface (clear of the top-left fullscreen button and bottom transport bar).
    await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.45);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.45, { steps: 8 });
    await expect(page.locator('[id="message:uw-video-1"] [data-flow-media-selected="true"]')).toHaveCount(1);
    await page.mouse.up();

    await expectMediaCutRefused(page, "uw-video-1");
    await page.keyboard.press("Backspace");
    await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
      spans: [expect.objectContaining({ expectedText: "", removeAttachmentIds: ["uw-vid"] })],
    })]);
    expect(await fixtureRequests(page, "delete-uw-video-1")).toEqual([]);
    expect(await fixtureRequestBodies(page, "patch-uw-video-1")).toEqual([]);
  });
});

for (const save of ["accepted", "stale receipt", "refused"] as const) {
  test(`Backspace at an autosaved Flow insert waits for the previous block to be saved (${save})`, async ({ page }) => {
    const previous = {
      messageId: "existing", channelId: E2E_CHANNEL.id, sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: E2E_NOW, body: "Existing context",
    };
    const inserted = { ...previous, messageId: "written", sequence: 2, body: "保留正文" };
    const merged = `${previous.body}\n${inserted.body}`;
    const path = `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`;
    await openFlow(page, [previous]);
    await fixtureRule(page, {
      id: "autosave", pattern: path, method: "POST",
      responder: { kind: "deferred", status: 201, json: { message: inserted } },
    });
    await documentWindow(page, [previous, inserted]);
    await transaction(page, {
      held: true, status: save === "accepted" ? undefined : save === "stale receipt" ? 409 : 403,
      messages: [{ ...previous, body: merged }], removed: [inserted.messageId],
    });
    await fixtureJson(page, "recall", `${path}/written**`, {
      message: { ...inserted, body: "", entityVersion: 2, recalledAt: E2E_NOW },
    }, { method: "DELETE" });

    // Keep native Home inside ProseMirror's post-focus correction window
    // even on slow workers. Browser selection and event delivery stay real.
    if (save === "accepted") await page.clock.setFixedTime(new Date());
    await page.getByTestId("document-tail-trigger").click();
    const editor = page.getByTestId("document-tail-slot").locator('[contenteditable="true"]').first();
    await expect(editor).toBeFocused();
    await page.keyboard.insertText(inserted.body);
    await expect.poll(() => fixtureRequests(page, "autosave")).toHaveLength(1);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Backspace");
    await expect(editor).toHaveText(inserted.body);
    expect(await editor.evaluate(root => {
      const caret = root.ownerDocument.getSelection();
      if (!caret?.isCollapsed || !caret.focusNode || !root.contains(caret.focusNode)) return null;
      const prefix = root.ownerDocument.createRange();
      prefix.selectNodeContents(root);
      prefix.setEnd(caret.focusNode, caret.focusOffset);
      return prefix.toString();
    })).toBe("");
    expect(await fixtureRequests(page, "apply")).toEqual([]);
    await releaseFixture(page, "autosave");
    await expect(editor).toHaveAttribute("data-live-block-id", inserted.messageId);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Backspace");
    await expect.poll(() => fixtureRequestBodies(page, "apply")).toEqual([expect.objectContaining({
      insertText: "\n", spans: [expect.objectContaining({ expectedText: "\n\n", startBlockId: "existing", endBlockId: "written" })],
    })]);
    expect(await fixtureRequests(page, "recall")).toEqual([]);
    await fixtureJson(page, "confirmed", "**/api/xmatrix/channels/channel-general/history**", {
      messages: save === "accepted" ? [{ ...previous, entityVersion: 2, body: merged }] : [previous, inserted],
      hasMore: false, contentAuthority: { protocolVersion: 1, contentRevision: 2 },
    });
    await releaseFixture(page, "apply");
    if (save === "accepted") {
      await expect(page.locator('[data-message-body="existing"]')).toContainText(inserted.body);
      expect(await fixtureRequests(page, "recall")).toEqual([]);
      await expect(page.locator(".app-message-timeline")).toContainText(previous.body);
      await expect.poll(async () => (await page.locator(".app-message-timeline").textContent())?.split(inserted.body)).toHaveLength(2);
    } else {
      await expect(page.locator('[id="message:written"]')).toContainText(inserted.body);
      expect(await fixtureRequests(page, "recall")).toEqual([]);
    }
  });
}

for (const newer of ["queued", "sent", null]) {
  test(`a missing receipt ${newer === "sent" ? "cannot flag a newer save"
    : newer === "queued" ? "releases newer typing without replaying the old save" : "offers a read-only comparison"}`, async ({ page }) => {
    const history = [{ channelId: E2E_CHANNEL.id, messageId: "pending", sequence: 1, entityVersion: 1,
      body: "Known text", sentAt: E2E_NOW, from: E2E_USER_SENDER }];
    let wire!: Awaited<ReturnType<typeof stubChannelBlockYjs>>;
    let lose: (() => void) | undefined;
    await openFlow(page, history, {
      session: async () => {
        wire = await stubChannelBlockYjs(page, {
          history, channelId: E2E_CHANNEL.id, blockId: "pending", initialBody: "Known text",
          interceptFlush(payload, send) {
            if (lose) return false;
            lose = () => send(encodeNotice({ type: "flush_error", outcome: "unknown", opId: payload.opId,
              code: "document_unconfirmed", message: "No receipt" }));
            return true;
          },
        });
      },
    });
    const editor = page.locator('[data-live-block-id="pending"]');
    await editor.click();
    await expect(editor).toHaveAttribute("data-live-block-crdt", "active");
    await page.keyboard.press("End");
    await page.keyboard.insertText(" draft");
    await expect.poll(() => Boolean(lose)).toBe(true);
    if (newer) {
      await page.keyboard.insertText(" newer");
      if (newer === "sent") {
        // Explicit confirmation may overtake an older autosave.
        await page.keyboard.press("ControlOrMeta+Enter");
        await expect.poll(() => wire.flushedBodies).toEqual(["Known text draft newer"]);
      } else {
        expect(wire.flushedBodies).toEqual([]);
      }
    }
    lose?.();
    const row = page.locator('[id="message:pending"]');
    if (newer) {
      await expect.poll(() => wire.flushedBodies).toEqual(["Known text draft newer"]);
      expect(wire.flushPayloads[0]?.opId).not.toBe(wire.flushPayloads[1]?.opId);
      // This later socket update proves that the editor has received the old failure.
      prosemirrorToYXmlFragment(markdownToPageDoc("Known text draft newer."), sectionDoc(wire.doc, "pending"));
      await expect(editor).toContainText("Known text draft newer.");
      await expect(row.getByTestId("live-block-commit-error")).toHaveCount(0);
      await expect(row.locator('[data-flow-save="failed"]')).toHaveCount(0);
    } else {
      const failure = row.locator('[data-flow-save="failed"]');
      await expect(failure).toContainText("Save unconfirmed");
      await failure.locator("summary").click();
      await expect(failure.locator("details p")).toHaveText("Known text");
      await expect(editor).toContainText("Known text draft");
      expect(wire.flushPayloads).toHaveLength(1);
    }
  });
}

for (const first of ["rejection", "commit"]) {
  test(`one socket isolates a rejected edit from a successful append (${first} first)`, async ({ page }) => {
    const history = [{ channelId: E2E_CHANNEL.id, messageId: "original", sequence: 1, entityVersion: 1,
      body: "Original", sentAt: E2E_NOW, from: E2E_USER_SENDER }];
    let wire!: Awaited<ReturnType<typeof stubChannelBlockYjs>>;
    let rejectEdit: (() => void) | undefined;
    await openFlow(page, history, {
      session: async () => {
        wire = await stubChannelBlockYjs(page, {
          history, channelId: E2E_CHANNEL.id, blockId: "original", initialBody: "Original",
          interceptFlush(payload, send) {
            if (payload.mode === "edit") {
              rejectEdit = () => send(encodeNotice({ type: "flush_error", outcome: "rejected", opId: payload.opId,
                code: "document_readonly", message: "Refused edit" }));
              return true;
            }
            if (first === "rejection") rejectEdit?.();
            return false;
          },
        });
      },
    });
    const edit = page.locator('[data-live-block-id="original"]');
    await edit.click();
    await expect(edit).toHaveAttribute("data-live-block-crdt", "active");
    await page.keyboard.press("End");
    await page.keyboard.insertText(" draft");
    await expect.poll(() => Boolean(rejectEdit)).toBe(true);
    await page.getByTestId("document-tail-trigger").click();
    const tail = page.getByTestId("document-tail-slot").locator('[contenteditable="true"]').first();
    await tail.click();
    await expect(tail).toHaveAttribute("data-live-block-crdt", "active");
    await page.keyboard.insertText("New paragraph");
    await expect(tail).toHaveAttribute("data-live-block-id", /^appended-/u);
    rejectEdit?.();
    await expect(page.locator('[id="message:original"] [data-flow-save="failed"]')).toContainText("Check access");
    await expect(edit).toContainText("Original draft");
    await expect(tail).toContainText("New paragraph");
    expect(wire.connections()).toBe(1);
    expect(wire.flushPayloads.map(p => p.mode)).toEqual(["edit", "append"]);
    expect(new Set(wire.flushPayloads.map(p => p.opId)).size).toBe(2);
    expect(wire.flushedBodies).toEqual(["New paragraph"]);
    expect(await fixtureRequests(page, "patch-original")).toEqual([]);
  });
}

test("one shared document edits body and appends after a protected section with no second insert", async ({ page }) => {
  const history = ["First", "Second", "Protected"].map((body, i) => ({
    channelId: E2E_CHANNEL.id, messageId: "shared-" + i, sequence: i + 1, entityVersion: 1, body,
    sentAt: new Date(Date.parse(E2E_NOW) + i * 1000).toISOString(), editable: i !== 2, from: E2E_USER_SENDER,
  }));
  let wire!: Awaited<ReturnType<typeof stubChannelBlockYjs>>;
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await openFlow(page, history, {
    session: async () => {
      wire = await stubChannelBlockYjs(page, { history, channelId: E2E_CHANNEL.id, blockId: "shared-0", initialBody: "First" });
      await fixtureJson(page, "no-double-insert", "**/api/xmatrix/channels/channel-general/messages", {}, { method: "POST" });
    },
  });
  for (const id of ["shared-0", "shared-1"]) {
    const editor = page.locator(`[data-live-block-id="${id}"]`);
    await editor.click();
    await expect(editor).toHaveAttribute("data-live-block-crdt", "active");
    await page.keyboard.press("End");
    await page.keyboard.type(" extended");
    await expect.poll(() => serverMarkdown(wire.doc, id)).toContain(" extended");
  }
  await page.getByTestId("document-tail-trigger").click();
  const tail = page.locator('[data-document-section="end"] [contenteditable="true"]').first();
  await tail.click();
  await expect(tail).toHaveAttribute("data-live-block-crdt", "active");
  await page.keyboard.insertText("New paragraph");
  await expect.poll(() => wire.flushedBodies).toContain("New paragraph");
  await expect(tail).toHaveAttribute("data-live-block-id", /^appended-/u);
  const added = await tail.getAttribute("data-live-block-id");
  await page.keyboard.insertText(" continued");
  await expect.poll(() => serverMarkdown(wire.doc, added!)).toBe("New paragraph continued");
  expect(wire.connections()).toBe(1);
  expect(serverMarkdown(wire.doc, "shared-2")).toBe("Protected");
  expect(wire.flushPayloads.filter(p => p.mode === "append")).toHaveLength(1);
  for (const id of ["no-double-insert", "patch-shared-0", "patch-shared-1"]) expect(await fixtureRequestBodies(page, id)).toHaveLength(0);
  expect(errors).toEqual([]);
});

for (const scenario of ["after Chinese composition", "while connecting", "with subsequent edits"]) {
  test("desktop Enter confirms only the intended Flow command " + scenario, async ({ page }) => {
    const composing = scenario === "after Chinese composition";
    const history = [{ channelId: E2E_CHANNEL.id, messageId: "seed", sequence: 1, entityVersion: 1,
      body: "Previous paragraph", sentAt: E2E_NOW, from: E2E_USER_SENDER }];
    let wire!: Awaited<ReturnType<typeof stubChannelBlockYjs>>;
    await openFlow(page, history, {
      session: async () => {
        wire = await stubChannelBlockYjs(page, {
          history, channelId: E2E_CHANNEL.id, blockId: "seed", initialBody: history[0].body,
          deferred: composing ? undefined : "delayed-session",
        });
      },
    });
    await page.getByTestId("document-tail-trigger").click();
    const tail = page.getByTestId("document-tail-slot").locator('[contenteditable="true"]').first();
    await tail.click();
    const hint = page.getByTestId("live-block-command-land-hint");
    if (composing) {
      await expect(tail).toHaveAttribute("data-live-block-crdt", "active");
      await page.clock.install({ time: new Date() });
      await page.clock.pauseAt(new Date(Date.now() + 1200));
      await page.keyboard.insertText("@antigravity ");
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Input.imeSetComposition", { text: "shencha", selectionStart: 7, selectionEnd: 7 });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 229,
      });
      await cdp.send("Input.insertText", { text: "审查" });
    } else {
      await page.keyboard.insertText("@antigravity 审查");
    }
    await expect(hint).toBeVisible();
    expect(wire.flushPayloads).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(tail.locator("p")).toHaveCount(1);
    const changed = scenario === "with subsequent edits";
    if (changed) await page.keyboard.insertText("修改");
    if (composing) await page.clock.resume();
    else await releaseFixture(page, "delayed-session");
    await expect(tail).toHaveAttribute("data-live-block-crdt", "active");
    if (changed) {
      await expect(tail).toContainText("审查修改");
      await expect(hint).toBeVisible();
      // Ordinary autosave can promote the paragraph, but cannot launch the edited command.
      expect(wire.flushPayloads.every(p => p.reason === "pause" && p.launch === false)).toBe(true);
      await page.keyboard.press("Enter");
    }
    const shortcuts = () => wire.flushPayloads.filter(p => p.reason === "shortcut");
    await expect.poll(shortcuts).toHaveLength(1);
    if (shortcuts()[0].mode === "append") expect(shortcuts()[0].launch).toBe(true);
    await expect(hint).toHaveCount(0);
    expect(wire.flushedBodies.at(-1)).toBe(changed ? "@antigravity 审查修改" : "@antigravity 审查");
    await page.keyboard.press("Enter");
    await expect(tail.locator("p")).toHaveCount(2);
  });
}
