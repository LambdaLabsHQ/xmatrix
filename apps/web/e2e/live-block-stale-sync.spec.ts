import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  type ChannelBlockYjsNotice,
} from "@xmatrix/protocol";
import { markdownToPageDoc } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { prosemirrorToYXmlFragment } from "y-prosemirror";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { expect, test } from "./fixtures";
import { fixtureRequestBodies, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { conversationOpened, E2E_CHANNEL } from "./workspace-fixtures";

test.describe("LiveBlockEditor stale snapshot overwrite protection", () => {
  test("delayed stale CRDT Y.Doc snapshot never pops old text back over newly typed or HTTP-committed text", async ({ page }) => {
    const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
    const rawHistory = channelHistory(2, "stale-sync", (row) => (
      row === 1 ? "上方参考段落。" : "旧消息"
    ));
    const history = [
      { ...rawHistory[0]!, messageId: "stale-ref-block" },
      { ...rawHistory[1]!, messageId: "stale-target-block", entityVersion: 1 },
    ];

    const staleServerDoc = new Y.Doc();
    prosemirrorToYXmlFragment(markdownToPageDoc("旧消息"), staleServerDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));
    const wsPattern = new RegExp(`/ws/channels/${E2E_CHANNEL.id}/blocks/stale-target-block/yjs`, "u");
    await page.routeWebSocket(wsPattern, (socket) => {
      const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
      const noticeEncoder = encoding.createEncoder();
      encoding.writeVarUint(noticeEncoder, CHANNEL_BLOCK_YJS_MSG_NOTICE);
      const sessionNotice: ChannelBlockYjsNotice = {
        type: "session",
        channelId: E2E_CHANNEL.id,
        blockId: "stale-target-block",
        canEdit: true,
        entityVersion: 1,
        crdtEpoch: "e2e-stale-epoch",
      };
      encoding.writeVarString(noticeEncoder, JSON.stringify(sessionNotice));
      send(encoding.toUint8Array(noticeEncoder));
      send(encodePageSync((enc) => syncProtocol.writeSyncStep1(enc, staleServerDoc)));

      socket.onMessage((raw) => {
        if (typeof raw === "string") return;
        const bytes = new Uint8Array(raw);
        const dec = decoding.createDecoder(bytes);
        if (decoding.readVarUint(dec) !== CHANNEL_BLOCK_YJS_MSG_SYNC) return;
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(dec, reply, staleServerDoc, "client");
        if (encoding.length(reply) > 1) send(encoding.toUint8Array(reply));
      });
    });

    await openWorkingAgentsSpace(page, space, history, "旧消息", {
      fixtures: async () => {
        await fixtureRule(page, {
          id: "stale-target-yjs-ticket",
          pattern: new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/stale-target-block/yjs$`, "u"),
          method: "POST",
          responder: {
            kind: "deferred",
            json: {
              protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}e2e-stale`,
              socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/stale-target-block/yjs`,
              canEdit: true,
              entityVersion: 1,
              fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
              heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
            },
          },
        });
        await fixtureRule(page, {
          id: "stale-target-patch",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/stale-target-block`,
          method: "PATCH",
          responder: {
            kind: "json",
            json: {
              message: {
                ...history[1],
                body: "我已经打的新消息",
                entityVersion: 2,
                editedAt: new Date().toISOString(),
              },
            },
          },
        });
      },
    });

    const blockRow = page.locator('[id="message:stale-target-block"]');
    await expect(blockRow).toBeVisible();
    await conversationOpened(page);
    // The two working cursors follow the text. With narrow CJK glyphs,
    // x=40 can hit a cursor, which intentionally does not start editing.
    const firstGlyph = { position: { x: 4, y: 12 } };
    const liveEditor = blockRow.locator('[data-live-block-editor="edit"]');
    await liveEditor.click(firstGlyph);
    await expect(liveEditor).toBeFocused();

    // Replace "旧消息" with "我已经打的新消息" and pause so HTTP PATCH commits while CRDT is still connecting.
    await page.keyboard.press("ControlOrMeta+a");
    await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("旧消息");
    // Chromium delivers the committed Chinese IME phrase in one input event.
    await page.keyboard.insertText("我已经打的新消息");
    await expect(liveEditor).toContainText("我已经打的新消息");
    await expect.poll(async () => (await fixtureRequestBodies(page, "stale-target-patch")).length, {
      timeout: 5_000,
    }).toBeGreaterThanOrEqual(1);
    const firstPatch = (await fixtureRequestBodies(page, "stale-target-patch"))[0] as { body?: string };
    expect(firstPatch.body).toBe("我已经打的新消息");

    // Release delayed CRDT ticket so stale Y.Doc ("旧消息") connects and syncs.
    await releaseFixture(page, "stale-target-yjs-ticket");
    await page.waitForTimeout(2_600);

    // Editor must preserve "我已经打的新消息" and never pop "旧消息" back out.
    await expect(liveEditor).toContainText("我已经打的新消息");
    await expect(liveEditor).not.toContainText("旧消息");

    // Blur to close and verify timeline row keeps "我已经打的新消息".
    await page.locator('[id="message:stale-ref-block"] [data-live-block-editor="edit"]').click(firstGlyph);
    await expect(liveEditor).not.toBeFocused();
    await expect(blockRow.locator(".rich-message")).toContainText("我已经打的新消息");
    await expect(blockRow.locator(".rich-message")).not.toContainText("旧消息");

    // Reopen the saved Flow block and verify the persisted body remains "我已经打的新消息".
    await liveEditor.click(firstGlyph);
    await expect(liveEditor).toBeFocused();
    await expect(liveEditor).toContainText("我已经打的新消息");
    await expect(liveEditor).not.toContainText("旧消息");

    staleServerDoc.destroy();
  });
});
