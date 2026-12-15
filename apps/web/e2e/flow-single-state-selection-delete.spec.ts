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

const PAGE_ID = "44444444-4444-4444-4444-444444444444";

test.use({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });

async function openFlow(page: Page, messages: Record<string, unknown>[], options?: { pageBody?: string; patchBody?: string }) {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    historyHeadSequence: messages.length,
    updatedAt: E2E_NOW,
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channel],
  });
  await routeHumanSocket(page);
  await fixtureJson(page, "flow-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore: false,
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
  await expect(page.locator(`[id="message:${String(messages[0]!.messageId)}"]`)).toBeVisible();
  if (!options?.pageBody) {
    await expect(page.locator(`[data-live-block-id="${String(messages[0]!.messageId)}"]`)).toBeVisible();
  }
}

test.describe("Single-state Flow & Memory live blocks — drag-select delete without mode switching", () => {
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

  test("cross-block drag-select + Backspace deletes across multiple Flow blocks and merges surviving ends", async ({ page }) => {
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
    await openFlow(page, messages);
    await expect(page.locator('[id="message:cross-3"] [data-live-block-editor="edit"]')).toBeVisible();

    // Real mouse drag from "drop-tail" in cross-1 across cross-2 to the end of "drop-head " in cross-3.
    const coords = await page.evaluate(() => {
      const locate = (rowId: string, needle: string, atEnd: boolean) => {
        const root = document.querySelector(`[data-live-block-id="${rowId}"]`)!;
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
        return null;
      };
      const start = locate("cross-1", "drop-tail", false);
      const end = locate("cross-3", "drop-head ", true);
      return start && end ? { start, end } : null;
    });
    expect(coords).not.toBeNull();

    await page.mouse.move(coords!.start.x, coords!.start.y);
    await page.mouse.down();
    await page.mouse.move(coords!.end.x, coords!.end.y, { steps: 10 });
    await page.mouse.up();

    await page.keyboard.press("Backspace");

    await expect(page.locator('[id="message:cross-1"] [data-live-block-editor="edit"]')).toHaveText("Start keep End keep");
    await expect.poll(async () => (await fixtureRequestBodies(page, "patch-cross-1")).length).toBeGreaterThan(0);
    await expect.poll(async () => (await fixtureRequests(page, "delete-cross-2")).length).toBeGreaterThan(0);
    await expect.poll(async () => (await fixtureRequests(page, "delete-cross-3")).length).toBeGreaterThan(0);
    const patchBody = (await fixtureRequestBodies(page, "patch-cross-1")).at(-1) as { body?: string };
    expect(patchBody.body).toBe("Start keep End keep");
  });

  test("embedded Memory window drag-select + Backspace deletes immediately in single-state live surface", async ({ page }) => {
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

    const memEditor = page.locator('[data-testid="memory-live-window-editor"] [data-live-block-editor="edit"]');
    await expect(memEditor).toBeVisible();
    await expect(memEditor).toContainText("Keep prefix delete-me keep suffix.");

    await dragSelectSnippet(page.locator('[data-testid="memory-live-window-editor"] [data-live-block-editor="edit"]'), "delete-me ");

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
});

for (const save of ["accepted", "refused"] as const) {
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
    await fixtureRule(page, {
      id: "merge", pattern: `${path}/existing**`, method: "PATCH",
      responder: {
        kind: "deferred", status: save === "accepted" ? 200 : 403,
        json: save === "accepted"
          ? { message: { ...previous, entityVersion: 2, body: merged } }
          : { error: "Edit refused" },
      },
    });
    await fixtureJson(page, "recall", `${path}/written**`, {
      message: { ...inserted, body: "", entityVersion: 2, recalledAt: E2E_NOW },
    }, { method: "DELETE" });

    await page.getByTestId("document-tail-trigger").click();
    const editor = page.getByTestId("document-tail-slot").locator('[contenteditable="true"]').first();
    await expect(editor).toBeFocused();
    await page.keyboard.insertText(inserted.body);
    await expect.poll(() => fixtureRequests(page, "autosave")).toHaveLength(1);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Backspace");
    await expect(editor).toHaveText(inserted.body);
    expect(await fixtureRequests(page, "merge")).toEqual([]);
    await releaseFixture(page, "autosave");
    await expect(editor).toHaveAttribute("data-live-block-id", inserted.messageId);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Backspace");
    await expect.poll(async () => (await fixtureRequestBodies(page, "merge"))[0]?.body).toBe(merged);
    expect(await fixtureRequests(page, "recall")).toEqual([]);
    await releaseFixture(page, "merge");
    if (save === "accepted") {
      await expect.poll(() => fixtureRequests(page, "recall")).toHaveLength(1);
      expect((await fixtureRequests(page, "recall"))[0]).toContain("expectedEntityVersion=1");
      await expect(page.locator(".app-message-timeline")).toContainText(previous.body);
      await expect.poll(async () => (await page.locator(".app-message-timeline").textContent())?.split(inserted.body)).toHaveLength(2);
    } else {
      await expect(page.locator('[id="message:written"]')).toContainText(inserted.body);
      expect(await fixtureRequests(page, "recall")).toEqual([]);
    }
  });
}
