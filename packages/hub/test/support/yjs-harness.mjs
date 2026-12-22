// Shared Yjs CRDT peer, session, and recovery-op harnesses for ChannelBlockSession & BlockStream tests.
import assert from "node:assert/strict";
import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_MSG_AWARENESS,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { updateYFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { ChannelBlockSession } from "../../src/channel-block-session.ts";

export const DANIEL = { id: "u-daniel", label: "Daniel" };

export function encodeFlushFrame(payload) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_FLUSH);
  encoding.writeVarString(enc, JSON.stringify(payload));
  return encoding.toUint8Array(enc);
}

export function encodeSyncUpdateFrame(update) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_SYNC);
  syncProtocol.writeUpdate(enc, update);
  return encoding.toUint8Array(enc);
}

export function readClientMarkdown(doc) {
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  if (fragment.length === 0) return "";
  return pageDocToMarkdown(yXmlFragmentToProseMirrorRootNode(fragment, pageSchema)).trim();
}

export function makeYjsPeer(id, principal = DANIEL, { canEdit = true, clientID } = {}) {
  const doc = new Y.Doc();
  if (clientID !== undefined) doc.clientID = clientID;
  const fragment = doc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  const awareness = new awarenessProtocol.Awareness(doc);
  const notices = [];
  const outboundQueue = [];
  let closed = null;

  return {
    id,
    principal,
    canEdit,
    doc,
    fragment,
    awareness,
    notices,
    outboundQueue,
    get closed() {
      return closed;
    },
    markClosed(code, reason) {
      closed = { code, reason };
    },
    receiveFromServer(bytes) {
      const dec = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(dec);
      if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(dec, reply, doc, "server");
        if (encoding.length(reply) > 1) outboundQueue.push(encoding.toUint8Array(reply));
        return;
      }
      if (kind === CHANNEL_BLOCK_YJS_MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(awareness, decoding.readVarUint8Array(dec), "server");
        return;
      }
      if (kind === CHANNEL_BLOCK_YJS_MSG_NOTICE) {
        notices.push(JSON.parse(decoding.readVarString(dec)));
      }
    },
    mutate(fn) {
      let captured = null;
      const listener = (update, origin) => {
        if (origin === "local") captured = update;
      };
      doc.on("update", listener);
      try {
        doc.transact((tr) => fn(doc, fragment, tr), "local");
      } finally {
        doc.off("update", listener);
      }
      assert.ok(captured, "expected local Y.Doc update");
      return encodeSyncUpdateFrame(captured);
    },
    captureUpdates(fn) {
      const raw = [];
      const listener = (u, origin) => {
        if (origin === "local") raw.push(new Uint8Array(u));
      };
      doc.on("update", listener);
      try {
        fn(doc, fragment);
      } finally {
        doc.off("update", listener);
      }
      return raw;
    },
    mutateMulti(fn) {
      const raw = this.captureUpdates(fn);
      return encodeSyncUpdateFrame(raw.length === 1 ? raw[0] : Y.mergeUpdates(raw));
    },
    setAwareness(state) {
      awareness.setLocalState(state);
      const enc = encoding.createEncoder();
      encoding.writeVarUint(enc, CHANNEL_BLOCK_YJS_MSG_AWARENESS);
      encoding.writeVarUint8Array(
        enc,
        awarenessProtocol.encodeAwarenessUpdate(awareness, [doc.clientID]),
      );
      return encoding.toUint8Array(enc);
    },
    destroy() {
      awareness.destroy();
      doc.destroy();
    },
  };
}

export function replacePeerMarkdown(peer, markdown) {
  return peer.mutate((doc, frag) => {
    updateYFragment(doc, frag, markdownToPageDoc(markdown), { mapping: new Map(), isOMark: new Map() });
  });
}

export function observePeerSyncFrames(peer) {
  const frames = [];
  const orig = peer.receiveFromServer.bind(peer);
  peer.receiveFromServer = (bytes) => {
    orig(bytes);
    const dec = decoding.createDecoder(bytes);
    if (decoding.readVarUint(dec) === CHANNEL_BLOCK_YJS_MSG_SYNC) {
      frames.push(peer.fragment.get(0)?.get(0)?.toString() ?? "");
    }
  };
  return frames;
}

export function createChannelBlockHarness({
  channelId = "chan-crdt",
  blockId = "blk-1",
  initialBody = "Hello world",
  initialVersion = 1,
  onCommit,
  onTombstone,
} = {}) {
  const peers = new Map();
  let loadCount = 0;
  let clearCount = 0;
  let persisted = null;
  let version = initialVersion;
  const commits = [];
  const tombstones = [];

  const session = new ChannelBlockSession({
    channelId,
    blockId,
    loadBlock: async () => {
      loadCount += 1;
      return { body: initialBody, entityVersion: version };
    },
    commitBlock: async (input) => {
      if (onCommit) {
        const result = await onCommit(input);
        version = result.entityVersion;
        commits.push({ ...input, entityVersion: version });
        return result;
      }
      version += 1;
      commits.push({ ...input, entityVersion: version });
      return {
        entityVersion: version,
        editedAt: "2026-12-02T21:55:00.000Z",
        editedBy: { kind: "user", userId: input.principal.id, label: input.principal.label },
        wokenInstanceIds: [`${channelId}:1`],
      };
    },
    ...(onTombstone
      ? {
          tombstoneBlock: async (input) => {
            await onTombstone(input);
            tombstones.push(input);
          },
        }
      : {}),
    persist: async (state) => {
      persisted = state;
    },
    clearPersisted: async () => {
      clearCount += 1;
      persisted = null;
    },
    send: (connId, bytes) => {
      peers.get(connId)?.receiveFromServer(bytes);
    },
    broadcast: (bytes, except) => {
      for (const [connId, peer] of peers) {
        if (connId !== except) peer.receiveFromServer(bytes);
      }
    },
    close: (connId, code, reason) => {
      peers.get(connId)?.markClosed(code, reason);
    },
  });

  const drainPeer = async (peer) => {
    while (peer.outboundQueue.length > 0) {
      await session.receive(peer.id, peer.outboundQueue.shift());
    }
  };

  const join = async (peer) => {
    peers.set(peer.id, peer);
    await session.ensureLoaded(peer.principal);
    session.connect({ id: peer.id, principal: peer.principal, canEdit: peer.canEdit });
    await drainPeer(peer);
    const step1 = encoding.createEncoder();
    encoding.writeVarUint(step1, CHANNEL_BLOCK_YJS_MSG_SYNC);
    syncProtocol.writeSyncStep1(step1, peer.doc);
    await session.receive(peer.id, encoding.toUint8Array(step1));
    await drainPeer(peer);
  };

  return {
    session,
    peers,
    commits,
    tombstones,
    join,
    get loadCount() {
      return loadCount;
    },
    get clearCount() {
      return clearCount;
    },
    get persisted() {
      return persisted;
    },
  };
}

export function echoCommitReceipt(commits, baseVersion = 2, editedAt = "2026-12-11T05:06:00.000Z") {
  return async (input) => {
    commits.push(input);
    return {
      entityVersion: baseVersion + commits.length - 1,
      editedAt,
      body: input.body,
      ...(input.recoveryOpIds?.length ? { settledRecoveryOpIds: [...input.recoveryOpIds] } : {}),
    };
  };
}

export function setRecoveryAnchor(
  doc,
  textNode,
  opId,
  start,
  end,
  snippet,
  tr,
  formatChanges,
  attrChanges,
  deletedTextSlices,
  deletedChildren,
) {
  let deletedIds;
  let createdRange;
  if (tr) {
    deletedIds = [];
    tr.deleteSet.clients.forEach((items, client) => {
      for (const it of items) deletedIds.push([client, it.clock, it.len]);
    });
    const startClock = tr.beforeState?.get(doc.clientID) ?? 0;
    const endClock = Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? startClock;
    if (endClock > startClock) createdRange = [doc.clientID, startClock, endClock - startClock];
  }
  doc.getMap("xmatrix_recovery_ops").set(opId, {
    ...(snippet.length > 0
      ? {
          startRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(textNode, start, 0))),
          endRel: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(textNode, end, -1))),
        }
      : {}),
    text: snippet,
    ...(deletedIds !== undefined ? { deletedIds } : {}),
    ...(createdRange !== undefined ? { createdRange } : {}),
    ...(formatChanges !== undefined ? { formatChanges } : {}),
    ...(attrChanges !== undefined ? { attrChanges } : {}),
    ...(deletedTextSlices !== undefined ? { deletedTextSlices } : {}),
    ...(deletedChildren !== undefined ? { deletedChildren } : {}),
  });
}

export function revokeOpFrame(peer, opId) {
  return peer.mutate((doc) => {
    doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
  });
}

export function replaceLeadingParagraphWith(frag, deleteCount, text) {
  frag.delete(0, deleteCount);
  const nextP = new Y.XmlElement("paragraph");
  const nextText = new Y.XmlText();
  nextText.insert(0, text);
  nextP.insert(0, [nextText]);
  frag.insert(0, [nextP]);
  return nextText;
}
