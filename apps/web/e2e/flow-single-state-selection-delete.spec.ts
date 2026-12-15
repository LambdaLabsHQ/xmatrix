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

  for (const result of ["saved", "refused", "superseded"]) {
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
      await openFlow(page, messages);
      await expect(page.locator('[id="message:cross-3"] [data-live-block-editor="edit"]')).toBeVisible();

      await fixtureRule(page, {
        id: "save-surviving-ends", method: "PATCH",
        pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/cross-1**`,
        responder: {
          kind: "deferred", status: result === "refused" ? 403 : 200,
          json: result !== "refused"
            ? { message: { ...messages[0], body: "Start keep End keep", entityVersion: 2 } }
            : { error: "Edit refused" },
        },
      });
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
      await expect.poll(async () => (await fixtureRequestBodies(page, "save-surviving-ends"))[0]?.body).toBe("Start keep End keep");
      await expect.poll(async () => (await fixtureRequests(page, "delete-cross-2")).length).toBeGreaterThan(0);
      // Let the focused editor's autosave deadline pass while the command is still in flight.
      await page.clock.runFor(2_000);
      expect(await fixtureRequests(page, "save-surviving-ends")).toHaveLength(1);
      expect(await fixtureRequests(page, "delete-cross-3")).toEqual([]);
      const editor = page.locator('[id="message:cross-1"] [data-live-block-editor="edit"]');
      const continued = "Start keep End keep and more";
      if (result === "superseded") {
        await fixtureJson(page, "continued", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/cross-1**`,
          { message: { ...messages[0], body: continued, entityVersion: 3 } }, { method: "PATCH" });
        await page.keyboard.press("End");
        await page.keyboard.insertText(" and more");
        await expect(editor).toHaveText(continued);
        await page.clock.runFor(2_000);
        await expect.poll(async () => (await fixtureRequestBodies(page, "continued"))[0]?.body).toBe(continued);
      }
      await releaseFixture(page, "save-surviving-ends");
      if (result === "saved") {
        await expect.poll(() => fixtureRequests(page, "delete-cross-3")).toHaveLength(1);
        expect((await fixtureRequests(page, "delete-cross-3"))[0]).toContain("expectedEntityVersion=1");
      } else {
        const source = page.locator('[id="message:cross-3"]');
        await expect(source.getByText("Original kept. Merge not confirmed.")).toBeVisible();
        expect(await fixtureRequests(page, "delete-cross-3")).toEqual([]);
        await expect(source.getByRole("button", { name: "Retry" })).toHaveCount(0);
        await source.getByRole("button", { name: "Undo removal" }).click();
        await expect(source).toContainText("drop-head End keep");
        if (result === "superseded") await expect(editor).toHaveText(continued);
      }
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
    await fixtureRule(page, {
      id: "merge", pattern: `${path}/existing**`, method: "PATCH",
      responder: {
        kind: "deferred", status: save === "refused" ? 403 : 200,
        json: save === "refused"
          ? { error: "Edit refused" }
          : { message: save === "accepted" ? { ...previous, entityVersion: 2, body: merged } : previous },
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
