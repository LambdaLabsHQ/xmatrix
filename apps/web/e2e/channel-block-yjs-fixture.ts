import type { Page } from "@playwright/test";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  type ChannelBlockYjsNotice,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { createDecoder, readVarUint } from "lib0/decoding";
import { createEncoder, length as encoderLength, toUint8Array, writeVarString, writeVarUint } from "lib0/encoding";
import { prosemirrorToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import { readSyncMessage, writeSyncStep1 } from "y-protocols/sync";
import { Doc as YDoc } from "yjs";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { fixtureRule } from "./in-page-api-fixtures";

function buildNoticeFrame(notice: ChannelBlockYjsNotice): Uint8Array {
  const encoder = createEncoder();
  writeVarUint(encoder, CHANNEL_BLOCK_YJS_MSG_NOTICE);
  writeVarString(encoder, JSON.stringify(notice));
  return toUint8Array(encoder);
}

function currentFragmentMarkdown(doc: YDoc): string {
  const pmDoc = yXmlFragmentToProseMirrorRootNode(doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), pageSchema);
  return pageDocToMarkdown(pmDoc).trim();
}

function handleSyncFrame(decoder: ReturnType<typeof createDecoder>, serverDoc: YDoc): Uint8Array | null {
  const reply = createEncoder();
  writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
  readSyncMessage(decoder, reply, serverDoc, "client");
  return encoderLength(reply) > 1 ? toUint8Array(reply) : null;
}

/**
 * Installs a mock ChannelBlock Yjs WebSocket and ticket fixture for E2E tests
 * exercising live CRDT block editing and flush commits.
 */
export async function stubChannelBlockYjs(
  page: Page,
  options: {
    readonly channelId: string;
    readonly blockId: string;
    readonly initialBody: string;
    readonly now: string;
  },
): Promise<{ readonly flushedBodies: string[] }> {
  const serverDoc = new YDoc();
  prosemirrorToYXmlFragment(
    markdownToPageDoc(options.initialBody),
    serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT),
  );
  const flushedBodies: string[] = [];
  let entityVersion = 1;

  await page.routeWebSocket(
    new RegExp(`/ws/channels/${options.channelId}/blocks/${options.blockId}/yjs`, "u"),
    (socket) => {
      const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
      send(buildNoticeFrame({
        type: "session",
        channelId: options.channelId,
        blockId: options.blockId,
        canEdit: true,
        entityVersion,
        crdtEpoch: `e2e-${options.blockId}`,
      }));
      send(encodePageSync((enc) => writeSyncStep1(enc, serverDoc)));

      socket.onMessage((raw) => {
        if (typeof raw === "string") return;
        const dec = createDecoder(new Uint8Array(raw));
        const kind = readVarUint(dec);
        if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
          const reply = handleSyncFrame(dec, serverDoc);
          if (reply) send(reply);
          return;
        }
        if (kind !== CHANNEL_BLOCK_YJS_MSG_FLUSH) return;
        const body = currentFragmentMarkdown(serverDoc);
        flushedBodies.push(body);
        entityVersion += 1;
        send(buildNoticeFrame({
          type: "committed",
          blockId: options.blockId,
          entityVersion,
          body,
          editedAt: options.now,
        }));
      });
    },
  );

  await fixtureRule(page, {
    id: `yjs-ticket-${options.blockId}`,
    pattern: new RegExp(`/api/xmatrix/channels/${options.channelId}/blocks/${options.blockId}/yjs$`, "u"),
    method: "POST",
    responder: {
      kind: "json",
      json: {
        protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}e2e-${options.blockId}`,
        socketPath: `/ws/channels/${options.channelId}/blocks/${options.blockId}/yjs`,
        canEdit: true,
        entityVersion: 1,
        fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
        heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
      },
    },
  });

  return { flushedBodies };
}
