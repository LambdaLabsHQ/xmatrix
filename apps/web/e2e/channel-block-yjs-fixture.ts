import type { Page } from "@playwright/test";
import {
  CHANNEL_DOC_YJS_FRAGMENT, CHANNEL_DOC_YJS_MSG_FLUSH, CHANNEL_DOC_YJS_MSG_NOTICE,
  CHANNEL_DOC_YJS_MSG_SYNC, CHANNEL_DOC_YJS_MSG_AWARENESS, CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX,
  parseChannelDocumentYjsFlushPayload, type ChannelDocumentYjsFlushPayload,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { prosemirrorToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as awareness from "y-protocols/awareness";
import * as sync from "y-protocols/sync";
import * as Y from "yjs";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { fixtureRule } from "./in-page-api-fixtures";

export function encodeNotice(notice: object): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, CHANNEL_DOC_YJS_MSG_NOTICE);
  encoding.writeVarString(encoder, JSON.stringify(notice));
  return encoding.toUint8Array(encoder);
}

function addSection(doc: Y.Doc, blockId: string, body: string) {
  const section = new Y.XmlElement("section");
  section.setAttribute("blockId", blockId);
  doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT).push([section]);
  const content = new Y.XmlElement("doc");
  section.push([content]);
  prosemirrorToYXmlFragment(markdownToPageDoc(body), content);
}

export function sectionDoc(doc: Y.Doc, blockId: string) {
  const section = doc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT).toArray()
    .find(node => node instanceof Y.XmlElement && node.getAttribute("blockId") === blockId);
  if (!(section instanceof Y.XmlElement)) throw new Error("Missing document section " + blockId);
  return section.get(0) as Y.XmlElement;
}

export function serverMarkdown(doc: Y.Doc, blockId: string) {
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(sectionDoc(doc, blockId), pageSchema)).replace(/\n+$/u, "");
}

export async function stubChannelBlockYjs(page: Page, options: {
  channelId: string; blockId: string; initialBody: string; now?: string; crdtEpoch?: string;
  history?: readonly Record<string, unknown>[];
  deferred?: string;
  serverDoc?: Y.Doc;
  serverAwareness?: awareness.Awareness;
  onConnect?: (send: (bytes: Uint8Array) => void) => void;
  onDisconnect?: () => void;
  interceptFlush?: (payload: ChannelDocumentYjsFlushPayload, send: (bytes: Uint8Array) => void) => boolean;
  getVersion?: () => number;
  bumpVersion?: () => number;
  flushPayloads?: ChannelDocumentYjsFlushPayload[];
}) {
  const { channelId, blockId } = options;
  const doc = options.serverDoc ?? new Y.Doc();
  const flushedBodies: string[] = [];
  const flushPayloads = options.flushPayloads ?? [];
  const initial = options.history ?? [{ messageId: blockId, body: options.initialBody }];
  const blocks = initial.map(row => {
    const id = String(row.messageId);
    addSection(doc, id, id === blockId ? options.initialBody : String(row.body));
    return { blockId: id, editable: row.editable !== false, entityVersion: 1 };
  });
  addSection(doc, "", "");
  let revision = 1;
  let connections = 0;
  const base = () => ({ channelId, canEdit: true, canAppend: true, hasOlder: false, blocks,
    contentRevision: options.getVersion?.() ?? revision, windowToken: { contentRevision: revision,
      firstBlockId: blocks[0]?.blockId, lastBlockId: blocks.at(-1)?.blockId,
      totalChars: blocks.map(b => serverMarkdown(doc, b.blockId)).join("\n\n").length } });
  const path = `/ws/channels/${channelId}/document/session`;
  const socketPath = path + "?scope=e2e";
  await page.routeWebSocket("**" + path + "**", socket => {
    connections++;
    const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
    options.onConnect?.(send);
    send(encodeNotice({ ...base(), type: "session", crdtEpoch: options.crdtEpoch ?? "e2e" }));
    send(encodePageSync(enc => sync.writeSyncStep1(enc, doc)));
    const broadcast = (update: Uint8Array, origin: unknown) => {
      if (origin !== socket) send(encodePageSync(enc => sync.writeUpdate(enc, update)));
    };
    doc.on("update", broadcast);
    socket.onClose(() => { doc.off("update", broadcast); options.onDisconnect?.(); });
    socket.onMessage(raw => {
      if (typeof raw === "string") { if (raw === "ping") socket.send("pong"); return; }
      const dec = decoding.createDecoder(new Uint8Array(raw));
      const kind = decoding.readVarUint(dec);
      if (kind === CHANNEL_DOC_YJS_MSG_SYNC) {
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, kind);
        sync.readSyncMessage(dec, reply, doc, socket);
        if (encoding.length(reply) > 1) send(encoding.toUint8Array(reply));
      } else if (kind === CHANNEL_DOC_YJS_MSG_AWARENESS && options.serverAwareness) {
        awareness.applyAwarenessUpdate(options.serverAwareness, decoding.readVarUint8Array(dec), socket);
      } else if (kind === CHANNEL_DOC_YJS_MSG_FLUSH) {
        const payload = parseChannelDocumentYjsFlushPayload(JSON.parse(decoding.readVarString(dec)));
        if (!payload) throw new Error("Invalid FLUSH");
        flushPayloads.push(payload);
        if (options.interceptFlush?.(payload, send)) return;
        revision = options.bumpVersion?.() ?? revision + 1;
        const append = payload.mode === "append";
        const id = append ? "appended-" + revision : payload.blockId ?? blockId;
        if (append) {
          doc.transact(() => {
            (sectionDoc(doc, "").parent as Y.XmlElement).setAttribute("blockId", id);
            addSection(doc, "", "");
          });
          blocks.push({ blockId: id, editable: true, entityVersion: 1 });
        }
        const block = blocks.find(b => b.blockId === id)!;
        if (!append) block.entityVersion = revision;
        const body = serverMarkdown(doc, id);
        flushedBodies.push(body);
        send(encodeNotice({ ...base(), type: "committed", opId: payload.opId, removedBlockIds: [],
          updatedBlocks: [{ ...block, body }], editedAt: options.now ?? new Date().toISOString() }));
      }
    });
  });
  await fixtureRule(page, {
    id: options.deferred ?? `yjs-ticket-${blockId}`,
    pattern: `**/api/xmatrix/channels/${channelId}/document/session`, method: "POST",
    responder: { kind: options.deferred ? "deferred" : "json", json: {
      ...base(), protocol: CHANNEL_DOC_YJS_SUBPROTOCOL_PREFIX + "test", socketPath, fragment: CHANNEL_DOC_YJS_FRAGMENT, heartbeat: "ping",
    } },
  });
  return { doc, flushedBodies, flushPayloads, connections: () => connections };
}
