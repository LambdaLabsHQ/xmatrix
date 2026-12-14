import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import { prosemirrorToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import { createDecoder, readVarUint } from "lib0/decoding";
import { createEncoder, length as encoderLength, toUint8Array, writeVarString, writeVarUint } from "lib0/encoding";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  type ChannelBlockYjsNotice,
} from "@xmatrix/protocol";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { expect, test } from "./fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

function buildBlockNoticeFrame(payload: ChannelBlockYjsNotice): Buffer {
  const writer = createEncoder();
  writeVarUint(writer, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  writeVarString(writer, JSON.stringify(payload));
  return Buffer.from(toUint8Array(writer));
}

async function mountBlockCrdtChannel(
  page: import("@playwright/test").Page,
  options: {
    readonly blockId: string;
    readonly initialBody: string;
    readonly history: ReadonlyArray<Record<string, unknown>>;
    readonly ticketSuffix: string;
    readonly crdtEpoch?: string;
  },
) {
  let committedVersion = 1;
  let lastFlushedBody = options.initialBody;
  let flushCount = 0;

  const channel = {
    ...E2E_CHANNEL,
    messageCount: options.history.length,
    lastMessageSequence: options.history.length,
    historyHeadSequence: options.history.length,
    updatedAt: E2E_NOW,
  };

  const serverDoc = new Y.Doc();
  prosemirrorToYXmlFragment(markdownToPageDoc(options.initialBody), serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));

  const escapedBlockId = options.blockId.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  await page.routeWebSocket(new RegExp(`/ws/channels/[^/]+/blocks/${escapedBlockId}/yjs`, "u"), (socket) => {
    const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
    socket.send(buildBlockNoticeFrame({
      type: "session",
      channelId: E2E_CHANNEL.id,
      blockId: options.blockId,
      canEdit: true,
      entityVersion: committedVersion,
      ...(options.crdtEpoch ? { crdtEpoch: options.crdtEpoch } : {}),
    }));
    send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, serverDoc)));
    socket.onMessage((message) => {
      if (typeof message === "string") return;
      const decoder = createDecoder(new Uint8Array(message));
      const kind = readVarUint(decoder);
      if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        const reply = createEncoder();
        writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(decoder, reply, serverDoc, "client");
        if (encoderLength(reply) > 1) send(toUint8Array(reply));
      } else if (kind === CHANNEL_BLOCK_YJS_MSG_FLUSH) {
        flushCount += 1;
        committedVersion += 1;
        lastFlushedBody = pageDocToMarkdown(
          yXmlFragmentToProseMirrorRootNode(serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), pageSchema),
        ).replace(/\n+$/u, "");
        socket.send(buildBlockNoticeFrame({
          type: "committed",
          blockId: options.blockId,
          entityVersion: committedVersion,
          body: lastFlushedBody,
          editedAt: new Date().toISOString(),
        }));
      }
    });
  });

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(
    page,
    `${options.blockId}-yjs-ticket`,
    new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/${escapedBlockId}/yjs$`, "u"),
    {
      protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}${options.ticketSuffix}`,
      socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/${options.blockId}/yjs`,
      canEdit: true,
      entityVersion: 1,
      fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
      heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
    },
    { method: "POST" },
  );
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: options.history,
    hasMore: false,
  });
  await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  return {
    getFlushCount: () => flushCount,
    getLastFlushedBody: () => lastFlushedBody,
  };
}

test.describe("Channel table typing and voice-dictation cursor stability", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { width: 1280, height: 920 } });

  for (const phase of ["opening", "rich read"] as const) {
    test(`first edit stays in the clicked empty cell from ${phase}`, async ({ page }) => {
      const intro = phase === "opening" ? "Report" : "See channel:0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e";
      const body = `${intro}\n\n| Item | State | Notes |\n| --- | --- | --- |\n| One | Ready | |\n| Two | | Later |`;
      const blockId = "open-table";
      if (phase === "opening") {
        // Hit the visible opening row before Playwright's actionability wait can
        // advance past the handover to the virtual list.
        await page.addInitScript(() => {
          const clickWhenPainted = () => {
            const cell = document.querySelector<HTMLElement>("[data-timeline-opening-row] [data-live-block-resting] tbody tr:has(td) td:nth-child(3)");
            if (!cell) return void requestAnimationFrame(clickWhenPainted);
            const rect = cell.getBoundingClientRect();
            const coords = { bubbles: true, clientX: rect.x + rect.width / 2, clientY: rect.y + rect.height / 2 };
            cell.dispatchEvent(new PointerEvent("pointerdown", coords));
            cell.dispatchEvent(new PointerEvent("pointerup", coords));
            cell.dispatchEvent(new MouseEvent("mouseup", coords));
          };
          requestAnimationFrame(clickWhenPainted);
        });
      }
      await mountBlockCrdtChannel(page, {
        blockId, ticketSuffix: "open-cell", initialBody: body,
        history: ["First", body, "After\n\n".repeat(12)].map((text, i) => ({
          messageId: i === 1 ? blockId : `sibling-${i}`, channelId: E2E_CHANNEL.id,
          sequence: i + 1, sentAt: E2E_NOW, from: E2E_USER_SENDER, body: text,
        })),
      });
      const row = page.locator('[id="message:open-table"]');
      const cell = row.locator("tbody tr:has(td)").first().locator("td").nth(2);
      await expect(cell).toBeVisible();
      await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);
      if (phase === "rich read") await cell.click();
      await expect(row.locator('[data-live-block-crdt="active"]')).toBeFocused();
      await page.keyboard.type("checked");
      await expect(cell).toHaveText("checked");
    });
  }

  test("keeps caret anchored in empty and filled table cells across CRDT attach, typing, flush, and OS voice-HUD window blur", async ({ page }) => {
    const tableBody = [
      "请补充下面的表格：",
      "",
      "| 模块 | 状态 | 备注 |",
      "| --- | --- | --- |",
      "| 表格编辑 | 待填 | |",
      "| 语音输入 | | 待定 |",
    ].join("\n");

    const history = [
      {
        messageId: "m-1",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "第一条消息",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-table",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: tableBody,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-3",
        channelId: E2E_CHANNEL.id,
        sequence: 3,
        body: "后续消息\n\n".repeat(12) + "频道末尾消息",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ];

    await mountBlockCrdtChannel(page, {
      blockId: "m-table",
      initialBody: tableBody,
      history,
      ticketSuffix: "e2e-1",
    });
    const scroller = page.locator(".app-message-timeline");
    await scroller.evaluate((el) => { el.scrollTop = 0; });
    const tableRow = page.locator("#message\\:m-table");
    await expect(tableRow).toBeVisible();

    const readCaret = () => page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      const sel = window.getSelection();
      const node = sel?.anchorNode;
      const td = (node?.nodeType === 1 ? (node as Element) : node?.parentElement)?.closest("td, th");
      const tr = td?.closest("tr");
      const table = td?.closest("table");
      return {
        activeEditor: active?.getAttribute("data-live-block-editor") ?? active?.tagName ?? null,
        anchorNode: node?.nodeType === 1 ? (node as Element).tagName : (node?.textContent ?? null),
        anchorOffset: sel?.anchorOffset ?? -1,
        rowIdx: tr && table ? Array.from(table.querySelectorAll("tr")).indexOf(tr) : -1,
        colIdx: td && tr ? Array.from(tr.children).indexOf(td) : -1,
        cellText: td?.textContent ?? null,
        hasTailSlot: Boolean(document.querySelector('[data-testid="document-tail-slot"]')),
      };
    });

    // 1. Click empty cell in row 1, col 2 (| 表格编辑 | 待填 | <empty> |).
    // Caret must land inside that exact empty cell and stay there after CRDT attaches.
    const emptyCellRow1 = tableRow.locator("tbody tr:has(td)").first().locator("td").nth(2);
    await emptyCellRow1.click();
    const editEditor = tableRow.locator('[data-live-block-editor="edit"]');
    await expect(editEditor).toBeVisible();
    await expect(editEditor).toHaveAttribute("data-live-block-crdt", "active");

    await expect.poll(readCaret).toMatchObject({ activeEditor: "edit", rowIdx: 1, colIdx: 2, hasTailSlot: false });

    // 2. Type into that cell and wait past pause auto-commit.
    await page.keyboard.type("已确认");
    await page.waitForTimeout(650);
    const afterType = await readCaret();
    expect(afterType.rowIdx).toBe(1);
    expect(afterType.colIdx).toBe(2);
    expect(afterType.cellText).toBe("已确认");
    expect(afterType.hasTailSlot).toBe(false);

    // 3. Simulate OS voice-dictation HUD stealing window focus briefly and returning.
    await page.evaluate(() => {
      const origHasFocus = document.hasFocus.bind(document);
      (document as Document & { __origHasFocus?: () => boolean }).__origHasFocus = origHasFocus;
      document.hasFocus = () => false;
      const active = document.activeElement as HTMLElement | null;
      active?.blur();
      window.dispatchEvent(new Event("blur"));
    });
    await page.waitForTimeout(50);

    // Editor must remain mounted in place (NOT dismissed to channel tail).
    await expect(editEditor).toBeVisible();
    await expect(page.locator('[data-testid="document-tail-slot"]')).toHaveCount(0);

    // Return OS window focus (voice finishes) and inject dictated text.
    await page.evaluate(() => {
      const orig = (document as Document & { __origHasFocus?: () => boolean }).__origHasFocus;
      if (orig) document.hasFocus = orig;
      window.dispatchEvent(new Event("focus"));
    });
    await page.keyboard.type("语音补充");

    const afterVoice = await readCaret();
    expect(afterVoice.activeEditor).toBe("edit");
    expect(afterVoice.rowIdx).toBe(1);
    expect(afterVoice.colIdx).toBe(2);
    expect(afterVoice.cellText).toBe("已确认语音补充");
    expect(afterVoice.hasTailSlot).toBe(false);

    // 4. Blur editor cleanly via Escape, then click into empty row 2 col 1 (| 语音输入 | <empty> | 待定 |).
    await page.keyboard.press("Escape");
    await expect(tableRow.locator('[data-live-block-focused="true"]')).toHaveCount(0);
    const emptyCellRow2 = tableRow.locator("tbody tr:has(td)").nth(1).locator("td").nth(1);
    await emptyCellRow2.click();
    await expect(editEditor).toBeVisible();
    await expect(editEditor).toHaveAttribute("data-live-block-crdt", "active");
    await expect(editEditor).toBeFocused();
    await expect.poll(readCaret).toMatchObject({ activeEditor: "edit", rowIdx: 2, colIdx: 1, hasTailSlot: false });

    // 5. Unified floating table toolbar (shared with Memory) appears and can add a row in place.
    const tableTools = tableRow.getByTestId("live-block-table-tools");
    await expect(tableTools).toBeVisible();
    const initialRowCount = await editEditor.locator("tr").count();
    await tableTools.getByRole("button", { name: "Add a row below" }).click();
    await expect(editEditor.locator("tr")).toHaveCount(initialRowCount + 1);
  });

  test("preserves voice-dictated text written between body prose and summon line when clicking away immediately and returning", async ({ page }) => {
    const initialBody = "记录一下我的一个新想法，就是做一个用户模拟。";
    const summonId = "xmatrix-summon:m-body";

    const crdt = await mountBlockCrdtChannel(page, {
      blockId: "m-body",
      initialBody,
      ticketSuffix: "e2e-voice",
      crdtEpoch: "epoch-voice-1",
      history: [
        {
          messageId: "m-body",
          channelId: E2E_CHANNEL.id,
          sequence: 1,
          entityVersion: 1,
          body: initialBody,
          sentAt: E2E_NOW,
          from: E2E_USER_SENDER,
        },
        {
          messageId: summonId,
          channelId: E2E_CHANNEL.id,
          sequence: 2,
          entityVersion: 1,
          body: "@claude:1",
          afterMessageId: "m-body",
          sentAt: E2E_NOW,
          from: E2E_USER_SENDER,
        },
      ],
    });
    const bodyRow = page.locator("#message\\:m-body");
    const summonRow = page.locator(`[id="message:${summonId}"]`);
    await expect(bodyRow).toBeVisible();
    await expect(summonRow).toBeVisible();

    // 1. Click prose block above summon line, wait for CRDT active, move caret to block end,
    //    and press Enter so the caret sits between the prose and the summon line below.
    await bodyRow.getByText(initialBody).click();
    const editEditor = bodyRow.locator('[data-live-block-editor="edit"]');
    await expect(editEditor).toBeVisible();
    await expect(editEditor).toHaveAttribute("data-live-block-crdt", "active");
    await editEditor.evaluate((el) => {
      const targetP = el.querySelector("p") ?? el;
      const textNode = targetP.firstChild;
      const sel = window.getSelection();
      if (sel && textNode) {
        const range = document.createRange();
        const len = textNode.textContent?.length ?? 0;
        range.setStart(textNode, len);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });
    await page.keyboard.press("Enter");

    // 2. Simulate macOS/iOS voice-to-text composition converting speech to Chinese text
    //    on the blank line between prose and summon line, omitting a separate compositionend.
    const dictatedText = "甚至后期可以引入真人用户";
    await editEditor.evaluate((el, text) => {
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
      const paragraphs = el.querySelectorAll("p");
      const targetP = paragraphs[paragraphs.length - 1] ?? el;
      targetP.textContent = text;
      const sel = window.getSelection();
      if (sel && targetP.firstChild) {
        const range = document.createRange();
        range.setStart(targetP.firstChild, text.length);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      el.dispatchEvent(new CompositionEvent("compositionupdate", { bubbles: true, data: text }));
      el.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertReplacementText",
        data: text,
        isComposing: false,
      }));
    }, dictatedText);

    // 3. Immediately click the summon line below (unmounting #1's editor synchronously
    //    before pause auto-commit or ProseMirror's 20ms compositionend timer).
    await summonRow.click();

    // 4. Body row must immediately retain the voice-dictated text in Read mode AND flush to server Y.Doc.
    await expect(bodyRow).toContainText(dictatedText);
    await expect.poll(() => crdt.getFlushCount()).toBeGreaterThanOrEqual(1);
    expect(crdt.getLastFlushedBody()).toContain(dictatedText);

    // 5. Click back onto #1 and confirm the dictated text is still present in Edit mode.
    await bodyRow.getByText(dictatedText).click();
    await expect(editEditor).toBeVisible();
    await expect(editEditor).toContainText(dictatedText);
  });
});
