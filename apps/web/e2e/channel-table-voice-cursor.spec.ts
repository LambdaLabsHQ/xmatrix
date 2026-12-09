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

test.describe("Channel table typing and voice-dictation cursor stability", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { width: 1280, height: 920 } });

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

    const channel = {
      ...E2E_CHANNEL,
      messageCount: history.length,
      lastMessageSequence: history.length,
      historyHeadSequence: history.length,
      updatedAt: E2E_NOW,
    };

    const serverDoc = new Y.Doc();
    prosemirrorToYXmlFragment(markdownToPageDoc(tableBody), serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));

    await page.routeWebSocket(/\/ws\/channels\/[^/]+\/blocks\/m-table\/yjs/u, (socket) => {
      const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
      socket.send(buildBlockNoticeFrame({
        type: "session",
        channelId: E2E_CHANNEL.id,
        blockId: "m-table",
        canEdit: true,
        entityVersion: 1,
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
          const body = pageDocToMarkdown(
            yXmlFragmentToProseMirrorRootNode(serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), pageSchema),
          ).replace(/\n+$/u, "");
          socket.send(buildBlockNoticeFrame({
            type: "committed",
            blockId: "m-table",
            entityVersion: 2,
            body,
            editedAt: new Date().toISOString(),
          }));
        }
      });
    });

    await routeHumanSocket(page, (frame, reply) => {
      if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
    });
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
    await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**", {
      messages: history,
      hasMore: false,
    });
    await fixtureJson(
      page,
      "m-table-yjs-ticket",
      new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/m-table/yjs$`, "u"),
      {
        protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}e2e-1`,
        socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/m-table/yjs`,
        canEdit: true,
        entityVersion: 1,
        fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
        heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
      },
      { method: "POST" },
    );

    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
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

    const afterAttach = await readCaret();
    expect(afterAttach.activeEditor).toBe("edit");
    expect(afterAttach.rowIdx).toBe(1);
    expect(afterAttach.colIdx).toBe(2);
    expect(afterAttach.hasTailSlot).toBe(false);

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

    // 4. Close editor cleanly via Escape, then click into empty row 2 col 1 (| 语音输入 | <empty> | 待定 |).
    await page.keyboard.press("Escape");
    await expect(editEditor).toHaveCount(0);
    const emptyCellRow2 = tableRow.locator("tbody tr:has(td)").nth(1).locator("td").nth(1);
    await emptyCellRow2.click();
    await expect(editEditor).toBeVisible();
    await expect(editEditor).toHaveAttribute("data-live-block-crdt", "active");
    const row2Caret = await readCaret();
    expect(row2Caret.rowIdx).toBe(2);
    expect(row2Caret.colIdx).toBe(1);
    expect(row2Caret.hasTailSlot).toBe(false);

    // 5. Unified floating table toolbar (shared with Memory) appears and can add a row in place.
    const tableTools = tableRow.getByTestId("live-block-table-tools");
    await expect(tableTools).toBeVisible();
    const initialRowCount = await editEditor.locator("tr").count();
    await tableTools.getByRole("button", { name: "Add a row below" }).click();
    await expect(editEditor.locator("tr")).toHaveCount(initialRowCount + 1);
  });
});
