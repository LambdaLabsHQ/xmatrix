import fs from "node:fs";
import path from "node:path";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  type ChannelBlockYjsFlushPayload,
  type ChannelBlockYjsNotice,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { prosemirrorToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { encodePageAwareness, encodePageSync } from "../src/lib/pages/page-sync-codec";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRequestRecords, fixtureRule } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL } from "./workspace-fixtures";

function encodeNotice(notice: ChannelBlockYjsNotice): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  encoding.writeVarString(enc, JSON.stringify(notice));
  return encoding.toUint8Array(enc);
}

function serverMarkdown(doc: Y.Doc): string {
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema)).replace(/\n+$/u, "");
}

function seedBlockDoc(markdown: string): Y.Doc {
  const doc = new Y.Doc();
  prosemirrorToYXmlFragment(markdownToPageDoc(markdown), doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));
  return doc;
}

async function serveChannelBlockYjs(
  page: Parameters<Parameters<typeof test>[1]>[0]["page"],
  blockId: string,
  serverDoc: Y.Doc,
  options: {
    readonly flushPayloads: ChannelBlockYjsFlushPayload[];
    readonly serverAwareness?: awarenessProtocol.Awareness;
    readonly onConnect?: (send: (bytes: Uint8Array) => void) => void;
    readonly onDisconnect?: () => void;
    readonly getVersion?: () => number;
    readonly bumpVersion?: () => number;
  },
) {
  const pattern = new RegExp(`/ws/channels/[^/]+/blocks/${blockId}/yjs`, "u");
  await page.routeWebSocket(pattern, (socket) => {
    const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
    options.onConnect?.(send);

    send(encodeNotice({
      type: "session",
      channelId: E2E_CHANNEL.id,
      blockId,
      canEdit: true,
      entityVersion: options.getVersion?.() ?? 1,
    }));
    send(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, serverDoc)));

    const onServerUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === "client-a") return;
      send(encodePageSync((encoder) => syncProtocol.writeUpdate(encoder, update)));
    };
    serverDoc.on("update", onServerUpdate);

    socket.onMessage((message) => {
      if (typeof message === "string") return;
      const decoder = decoding.createDecoder(new Uint8Array(message));
      const kind = decoding.readVarUint(decoder);

      if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(decoder, reply, serverDoc, "client-a");
        if (encoding.length(reply) > 1) send(encoding.toUint8Array(reply));
        return;
      }
      if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS && options.serverAwareness) {
        awarenessProtocol.applyAwarenessUpdate(options.serverAwareness, decoding.readVarUint8Array(decoder), "client-a");
        return;
      }
      if (kind === CHANNEL_BLOCK_YJS_MSG_FLUSH) {
        const parsed = JSON.parse(decoding.readVarString(decoder)) as ChannelBlockYjsFlushPayload;
        options.flushPayloads.push(parsed);
        const nextVersion = options.bumpVersion?.() ?? 2;
        send(encodeNotice({
          type: "committed",
          blockId,
          entityVersion: nextVersion,
          body: serverMarkdown(serverDoc),
          editedAt: new Date().toISOString(),
        }));
      }
    });

    socket.onClose(() => {
      serverDoc.off("update", onServerUpdate);
      options.onDisconnect?.();
    });
  });
}

test.describe("Track D2 Channel per-block Y.Doc CRDT client", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1280 } });

  test("co-edits same block over per-block Y.Doc CRDT with concentric cursor, per-user local undo, external_sync merge, and FLUSH handoff without duplicate PATCH", async ({ page }) => {
    const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
    const baseBody = "这是双人真 CRDT 同块共编正文：产品方案与架构评审结论。";
    const rawHistory = channelHistory(3, "d2", (row) => (
      row === 1
        ? "Track D2 联调文档：同一 Channel 块直连 per-block Y.Doc 真 CRDT 引擎。"
        : row === 2
          ? baseBody
          : "后续步骤：联调验证完成后推送 beta 并在实机巡检。"
    ));
    const history = [
      rawHistory[0]!,
      { ...rawHistory[1]!, messageId: "d2-block-1" },
      { ...rawHistory[2]!, messageId: "d2-block-2" },
    ];

    const serverDoc = seedBlockDoc(baseBody);
    const flushPayloads: ChannelBlockYjsFlushPayload[] = [];
    const serverAwareness = new awarenessProtocol.Awareness(serverDoc);
    serverAwareness.setLocalState(null);

    let sendToClient: ((bytes: Uint8Array) => void) | null = null;
    let entityVersion = 1;

    await serveChannelBlockYjs(page, "d2-block-1", serverDoc, {
      flushPayloads,
      serverAwareness,
      onConnect: (send) => { sendToClient = send; },
      onDisconnect: () => { sendToClient = null; },
      getVersion: () => entityVersion,
      bumpVersion: () => {
        entityVersion += 1;
        return entityVersion;
      },
    });

    await openWorkingAgentsSpace(page, space, history, "产品方案与架构评审结论", {
      fixtures: async () => {
        await fixtureJson(
          page,
          "d2-block-1-yjs-ticket",
          new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/d2-block-1/yjs$`, "u"),
          {
            protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}e2e-1`,
            socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/d2-block-1/yjs`,
            canEdit: true,
            entityVersion: 1,
            fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
            heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
          },
          { method: "POST" },
        );
        await fixtureRule(page, {
          id: "d2-block-1-patch-spy",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/d2-block-1`,
          method: "PATCH",
          responder: { kind: "json", json: { message: history[1] } },
        });
      },
    });

    const blockRow = page.locator('[id="message:d2-block-1"]');
    const proseBoxBefore = (await blockRow.locator(".rich-message").boundingBox())!;
    await blockRow.locator(".rich-message").click({ position: { x: 140, y: 12 } });

    const liveEditor = blockRow.locator('[data-live-block-editor="edit"]');
    await expect(liveEditor).toBeVisible();
    await expect(liveEditor).toHaveAttribute("data-live-block-crdt", "active");

    // 1. 1:1 view/edit parity (0px vertical jump & height parity).
    const editBoxAfter = (await liveEditor.boundingBox())!;
    expect(Math.abs(editBoxAfter.height - proseBoxBefore.height)).toBeLessThanOrEqual(3);
    expect(Math.abs(editBoxAfter.y - proseBoxBefore.y)).toBeLessThanOrEqual(3);

    // 2. Peer collaborator B ("Lin") joins with awareness cursor + collaborative selection.
    const peerDoc = new Y.Doc();
    Y.applyUpdate(peerDoc, Y.encodeStateAsUpdate(serverDoc), "sync");
    const peerAwareness = new awarenessProtocol.Awareness(peerDoc);
    const peerFrag = peerDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
    const peerPara = peerFrag.get(0) as Y.XmlElement;
    const peerText = peerPara.get(0) as Y.XmlText;
    const selStart = baseBody.indexOf("产品方案");
    const selEnd = selStart + "产品方案与架构评审".length;

    const broadcastPeerAwareness = (anchorOffset: number, headOffset: number) => {
      peerAwareness.setLocalState({
        user: { id: "user-lin", name: "Lin", color: "#2d6a4f", kind: "user" },
        cursor: {
          anchor: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(peerText, anchorOffset)),
          head: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(peerText, headOffset)),
        },
      });
      const update = awarenessProtocol.encodeAwarenessUpdate(peerAwareness, [peerDoc.clientID]);
      sendToClient?.(encodePageAwareness(update));
    };

    broadcastPeerAwareness(selStart, selEnd);

    await expect(liveEditor.locator(".ProseMirror-yjs-cursor")).toHaveCount(1);
    await expect(liveEditor.locator(".ProseMirror-yjs-cursor-label")).toContainText("Lin");
    await expect(liveEditor.locator(".ProseMirror-yjs-selection")).not.toHaveCount(0);

    // 3. Concurrent co-editing on the same block:
    //    - Collaborator A moves to end and types "（A 补充压测指标）"
    //    - Collaborator B concurrently inserts "【Lin 共编】" at the start of the same paragraph
    await page.keyboard.press("End");
    await page.keyboard.type("（A 补充压测指标）");
    await expect.poll(() => serverMarkdown(serverDoc)).toContain("（A 补充压测指标）");

    serverDoc.transact(() => {
      const serverFrag = serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      const serverPara = serverFrag.get(0) as Y.XmlElement;
      const serverText = serverPara.get(0) as Y.XmlText;
      serverText.insert(0, "【Lin 共编】");
    }, "peer-b");
    Y.applyUpdate(peerDoc, Y.encodeStateAsUpdate(serverDoc), "sync");
    broadcastPeerAwareness("【Lin 共编】".length, "【Lin 共编】".length + "这是双人真 CRDT".length);

    await expect(liveEditor).toContainText("【Lin 共编】");
    await expect(liveEditor).toContainText("（A 补充压测指标）");

    // Capture 1280px review screenshot showing 2 collaborators co-editing the same Channel block.
    const shotDir = "/tmp/track-d2-shots";
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, "track-d2-crdt-1280.png") });
    await page.screenshot({ path: test.info().outputPath("track-d2-crdt-1280.png") });

    // 4. Per-user local undo (ControlOrMeta+z): reverts ONLY A's edit, preserving B's "【Lin 共编】"!
    await page.keyboard.press("ControlOrMeta+z");
    await expect(liveEditor).not.toContainText("（A 补充压测指标）");
    await expect(liveEditor).toContainText("【Lin 共编】");
    await expect.poll(() => serverMarkdown(serverDoc)).toContain("【Lin 共编】");
    expect(serverMarkdown(serverDoc)).not.toContain("（A 补充压测指标）");

    // 5. External Agent PATCH 3-way merged on Hub -> pushed as Yjs update + `external_sync` notice:
    //    DOM updates live WITHOUT remounting or losing focus.
    const editorHandleBefore = await liveEditor.elementHandle();
    await page.keyboard.type("（A 定稿确认）");
    serverDoc.transact(() => {
      const serverFrag = serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
      const quote = new Y.XmlElement("blockquote");
      const para = new Y.XmlElement("paragraph");
      para.insert(0, [new Y.XmlText("Agent 已补充性能基线：P99 < 18ms。")]);
      quote.insert(0, [para]);
      serverFrag.insert(serverFrag.length, [quote]);
    }, "external-agent");
    entityVersion += 1;
    sendToClient?.(encodeNotice({
      type: "external_sync",
      blockId: "d2-block-1",
      entityVersion,
      authorLabel: "claude:1",
      hadConflict: false,
    }));

    await expect(liveEditor).toContainText("Agent 已补充性能基线：P99 < 18ms。");
    await expect(liveEditor).toBeFocused();
    const sameDomNode = await liveEditor.evaluate(
      (el, prev) => el === prev,
      editorHandleBefore,
    );
    expect(sameDomNode, "external_sync must update in-place without remounting EditorView").toBe(true);

    // 6. Pause flush in an active-agent Channel persists and notifies Agents (`notifyAgents: true`),
    //    with ZERO duplicate HTTP PATCH.
    await expect.poll(
      () => flushPayloads.some((p) => p.reason === "pause" && p.notifyAgents === true),
      { timeout: 8_000 },
    ).toBe(true);
    expect(flushPayloads.find((p) => p.reason === "pause" && p.notifyAgents === true))
      .toMatchObject({ notifyAgents: true, reason: "pause" });
    const patchRecords = await fixtureRequestRecords(page, "d2-block-1-patch-spy");
    expect(patchRecords.length, "active CRDT flush must never issue a duplicate HTTP PATCH").toBe(0);

    peerAwareness.destroy();
    peerDoc.destroy();
    serverAwareness.destroy();
    serverDoc.destroy();
  });

  test("never sends FLUSH on click-in/blur without edits, and falls back seamlessly to HTTP PATCH on ticket 503", async ({ page }) => {
    const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
    const rawHistory = channelHistory(2, "d2-fb", (row) => (
      row === 1 ? "只看不改的块：点进失焦不应触发 FLUSH。" : "降级回退验证块：服务返回 503 自动回退 PATCH。"
    ));
    const history = [
      { ...rawHistory[0]!, messageId: "d2-noop-block" },
      { ...rawHistory[1]!, messageId: "d2-fallback-block" },
    ];

    const serverDoc = seedBlockDoc(history[0]!.body);
    const flushPayloads: ChannelBlockYjsFlushPayload[] = [];

    await serveChannelBlockYjs(page, "d2-noop-block", serverDoc, { flushPayloads });

    await openWorkingAgentsSpace(page, space, history, "降级回退验证块", {
      fixtures: async () => {
        await fixtureJson(
          page,
          "d2-noop-ticket",
          new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/d2-noop-block/yjs$`, "u"),
          {
            protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}noop`,
            socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/d2-noop-block/yjs`,
            canEdit: true,
            entityVersion: 1,
            fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
            heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
          },
          { method: "POST" },
        );
        await fixtureRule(page, {
          id: "d2-fallback-ticket-503",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/d2-fallback-block/yjs`,
          method: "POST",
          responder: { kind: "json", status: 503, json: { error: "yjs_temporarily_unavailable" } },
        });
        await fixtureRule(page, {
          id: "d2-noop-patch-spy",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/d2-noop-block`,
          method: "PATCH",
          responder: { kind: "json", json: { message: history[0] } },
        });
        await fixtureRule(page, {
          id: "d2-fallback-patch",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/d2-fallback-block`,
          method: "PATCH",
          responder: {
            kind: "json",
            json: {
              message: {
                ...history[1],
                body: `${history[1]!.body}（已回退）`,
                editedAt: new Date().toISOString(),
              },
            },
          },
        });
      },
    });

    // 1. Click into noop block -> active CRDT -> blur immediately with zero keystrokes -> ZERO FLUSH, ZERO PATCH.
    const noopRow = page.locator('[id="message:d2-noop-block"]');
    await noopRow.locator(".rich-message").click({ position: { x: 80, y: 12 } });
    const noopEditor = noopRow.locator('[data-live-block-editor="edit"]');
    await expect(noopEditor).toHaveAttribute("data-live-block-crdt", "active");
    await page.locator('[id="message:d2-fallback-block"]').locator(".rich-message").click({ position: { x: 80, y: 12 } });
    await expect(noopEditor).not.toBeFocused();
    await expect(noopEditor).not.toHaveAttribute("data-live-block-focused", "true");
    expect(flushPayloads.length, "click-in/blur without edits must NEVER send FLUSH").toBe(0);
    expect((await fixtureRequestRecords(page, "d2-noop-patch-spy")).length).toBe(0);

    // 2. Fallback block receives 503 on ticket -> seamlessly switches to fallback and commits via HTTP PATCH.
    const fallbackRow = page.locator('[id="message:d2-fallback-block"]');
    const fallbackEditor = fallbackRow.locator('[data-live-block-editor="edit"]');
    await expect(fallbackEditor).toBeFocused();
    await expect(fallbackEditor).toHaveAttribute("data-live-block-crdt", "fallback");
    await page.keyboard.press("End");
    await page.keyboard.type("（已回退）");
    await page.keyboard.press("ControlOrMeta+Enter");

    await expect.poll(async () => (await fixtureRequestBodies(page, "d2-fallback-patch")).length).toBe(1);
    const patchBody = (await fixtureRequestBodies(page, "d2-fallback-patch"))[0] as {
      body?: string;
      notifyAgents?: boolean;
    };
    expect(patchBody.body).toContain("（已回退）");
    expect(patchBody.notifyAgents).toBe(true);

    serverDoc.destroy();
  });

  test("re-entering a block with a warm parked CRDT session mounts frame-zero without ReferenceError and continues live sync", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(`${error.name}: ${error.message}`);
    });

    const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
    const rawHistory = channelHistory(2, "d2-warm", (row) => (
      row === 1
        ? "温热重入验证块：首次打开建连并停泊，再次点击应零延迟复用。"
        : "相邻块：用于失焦停泊上一块的 CRDT 会话。"
    ));
    const history = [
      { ...rawHistory[0]!, messageId: "d2-warm-block" },
      { ...rawHistory[1]!, messageId: "d2-neighbor-block" },
    ];

    const serverDoc = seedBlockDoc(history[0]!.body);
    const flushPayloads: ChannelBlockYjsFlushPayload[] = [];
    let wsConnectCount = 0;

    await serveChannelBlockYjs(page, "d2-warm-block", serverDoc, {
      flushPayloads,
      onConnect: () => { wsConnectCount += 1; },
    });

    await openWorkingAgentsSpace(page, space, history, "温热重入验证块", {
      fixtures: async () => {
        await fixtureJson(
          page,
          "d2-warm-ticket",
          new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/d2-warm-block/yjs$`, "u"),
          {
            protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}warm`,
            socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/d2-warm-block/yjs`,
            canEdit: true,
            entityVersion: 1,
            fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
            heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
          },
          { method: "POST" },
        );
        await fixtureRule(page, {
          id: "d2-neighbor-ticket-503",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/d2-neighbor-block/yjs`,
          method: "POST",
          responder: { kind: "json", status: 503, json: { error: "yjs_temporarily_unavailable" } },
        });
      },
    });

    const warmRow = page.locator('[id="message:d2-warm-block"]');
    const neighborRow = page.locator('[id="message:d2-neighbor-block"]');

    // 1. First open: cold CRDT connect and sync.
    await warmRow.locator(".rich-message").click({ position: { x: 80, y: 12 } });
    const warmEditor = warmRow.locator('[data-live-block-editor="edit"]');
    await expect(warmEditor).toBeFocused();
    await expect(warmEditor).toHaveAttribute("data-live-block-crdt", "active");
    expect(wsConnectCount).toBe(1);

    // 2. Click neighbor block so the warm CRDT session parks in the pool.
    await neighborRow.locator(".rich-message").click({ position: { x: 80, y: 12 } });
    await expect(warmEditor).not.toBeFocused();
    await expect(warmEditor).not.toHaveAttribute("data-live-block-focused", "true");

    // 3. Re-enter the first block: warm parked session mounts frame-zero with ySyncPlugin active.
    await warmRow.locator(".rich-message").click({ position: { x: 80, y: 12 } });
    await expect(warmEditor).toBeFocused();
    await expect(warmEditor).toHaveAttribute("data-live-block-crdt", "active");
    expect(pageErrors, "warm frame-zero CRDT mount must not throw ReferenceError").toEqual([]);
    expect(wsConnectCount, "warm re-entry should reuse the parked WebSocket session").toBe(1);

    // 4. Typing on the frame-zero mounted editor syncs live to the Yjs server doc.
    await page.keyboard.press("End");
    await page.keyboard.type("（温重入续写成功）");
    await expect.poll(() => serverMarkdown(serverDoc)).toContain("（温重入续写成功）");
    expect(pageErrors).toEqual([]);

    serverDoc.destroy();
  });
});
