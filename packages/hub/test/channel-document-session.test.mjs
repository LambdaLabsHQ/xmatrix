import test from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import {
  CHANNEL_DOC_YJS_FRAGMENT,
  CHANNEL_DOC_YJS_MSG_FLUSH,
  CHANNEL_DOC_YJS_MSG_NOTICE,
  CHANNEL_DOC_YJS_MSG_SYNC,
  CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR,
  CHANNEL_DOC_YJS_SECTION_DOC_NODE,
  CHANNEL_DOC_YJS_SECTION_NODE,
  CHANNEL_DOC_YJS_TAIL_BLOCK_ID,
} from "@xmatrix/protocol";
import {
  ChannelDocumentSession,
  computeChannelDocumentWindowScopeHash,
} from "../src/channel-document-session.ts";
import { readShardFragment, writeShardFragment } from "../src/page-block-shards.ts";

function decodeNotice(frame) {
  const dec = decoding.createDecoder(frame);
  const kind = decoding.readVarUint(dec);
  if (kind !== CHANNEL_DOC_YJS_MSG_NOTICE) return null;
  return JSON.parse(decoding.readVarString(dec));
}

function encodeFlush(payload) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_FLUSH);
  encoding.writeVarString(enc, JSON.stringify(payload));
  return encoding.toUint8Array(enc);
}

function encodeYjsUpdate(update) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, CHANNEL_DOC_YJS_MSG_SYNC);
  syncProtocol.writeUpdate(enc, update);
  return encoding.toUint8Array(enc);
}

function syncClientDocFromServer(session) {
  const clientDoc = new Y.Doc();
  Y.applyUpdate(clientDoc, Y.encodeStateAsUpdate(session.yDoc));
  return clientDoc;
}

function findClientSectionDoc(clientDoc, blockId) {
  const root = clientDoc.getXmlFragment(CHANNEL_DOC_YJS_FRAGMENT);
  for (let i = 0; i < root.length; i += 1) {
    const sec = root.get(i);
    if (
      sec instanceof Y.XmlElement
      && sec.nodeName === CHANNEL_DOC_YJS_SECTION_NODE
      && sec.getAttribute(CHANNEL_DOC_YJS_SECTION_BLOCK_ID_ATTR) === blockId
    ) {
      const inner = sec.get(0);
      assert.ok(inner instanceof Y.XmlElement && inner.nodeName === CHANNEL_DOC_YJS_SECTION_DOC_NODE);
      return inner;
    }
  }
  return null;
}

test("computeChannelDocumentWindowScopeHash isolates windows whenever ANY readable block or order differs", async () => {
  const hFull = await computeChannelDocumentWindowScopeHash(["b1", "ro-mid", "b2"]);
  const hMissingReadonlyMid = await computeChannelDocumentWindowScopeHash(["b1", "b2"]);
  const hReordered = await computeChannelDocumentWindowScopeHash(["b2", "ro-mid", "b1"]);
  const hEmpty = await computeChannelDocumentWindowScopeHash([]);
  assert.notEqual(hFull, hMissingReadonlyMid);
  assert.notEqual(hFull, hReordered);
  assert.equal(hEmpty, "empty");
});

test("ChannelDocumentSession hydrates prosemirror->section[blockId]->doc, refuses readonly edits, and appends tail without touching readonly/foreign tail", async (t) => {
  // Old Markdown can round-trip differently even when no one touches it.
  const scopeHash = await computeChannelDocumentWindowScopeHash(["b1", "ro-tail"]);
  const sent = [];
  const broadcasts = [];
  const closed = [];
  const commits = [];

  const initialHead = {
    contentRevision: 5,
    hasOlder: false,
    windowToken: { contentRevision: 5, firstBlockId: "b1", lastBlockId: "ro-tail", totalChars: 17 },
    blocks: [
      { blockId: "b1", start: 0, end: 5, entityVersion: 1, editable: true, hasAttachments: false },
      { blockId: "ro-tail", start: 7, end: 17, entityVersion: 1, editable: false, hasAttachments: false },
    ],
    sections: [
      { blockId: "b1", body: "* Old", editable: true, entityVersion: 1 },
      { blockId: "ro-tail", body: "__Other!__", editable: false, entityVersion: 1 },
    ],
  };

  const session = new ChannelDocumentSession({
    channelId: "ch-1",
    windowScopeHash: scopeHash,
    loadHead: async () => ({
      ...initialHead, contentRevision: 4, windowToken: { ...initialHead.windowToken, contentRevision: 4 },
      sections: [initialHead.sections[0], { ...initialHead.sections[1], body: "__First!__" }],
    }),
    commitChanges: async (input) => {
      commits.push(input);
      if (input.tailAppendText) {
        return {
          contentRevision: 6,
          windowToken: { contentRevision: 6, firstBlockId: "b1", lastBlockId: "b-new", totalChars: 28 },
          blocks: [
            ...initialHead.blocks,
            { blockId: "b-new", start: 19, end: 28, entityVersion: 1, editable: true, hasAttachments: false },
          ],
          sections: [
            ...initialHead.sections,
            { blockId: "b-new", body: input.tailAppendText, editable: true, entityVersion: 1 },
          ],
          updatedBlocks: [
            { blockId: "b-new", entityVersion: 1, body: input.tailAppendText, editedAt: "2026-12-20T22:00:00Z" },
          ],
          removedBlockIds: [],
          evictBlockIds: ["b-new"],
          editedAt: "2026-12-20T22:00:00Z",
          appendedBlockId: "b-new",
        };
      }
      return {
        contentRevision: 7,
        windowToken: { contentRevision: 7, firstBlockId: "b1", lastBlockId: "b-new", totalChars: 31 },
        blocks: initialHead.blocks,
        sections: [
          { blockId: "b1", body: input.edits[0].nextBody, editable: true, entityVersion: 2 },
          initialHead.sections[1],
        ],
        updatedBlocks: [
          { blockId: "b1", entityVersion: 2, body: input.edits[0].nextBody, editedAt: "2026-12-20T22:01:00Z" },
        ],
        removedBlockIds: [],
        evictBlockIds: ["b1"],
        editedAt: "2026-12-20T22:01:00Z",
      };
    },
    send: (connId, data) => sent.push({ connId, data }),
    broadcast: (data, except) => broadcasts.push({ data, except }),
    close: (connId, code, reason) => closed.push({ connId, code, reason }),
  });

  t.after(() => session.destroy());
  await session.connect({
    id: "c1",
    principal: { kind: "user", id: "u1", label: "Alice" },
    canEdit: true,
    canAppend: true,
  });

  const sessionNotice = sent.map((m) => decodeNotice(m.data)).find((n) => n?.type === "session");
  assert.equal(sessionNotice?.windowScopeHash, scopeHash);
  assert.equal(sessionNotice?.canAppend, true);

  // A fresh external revision must use the same comparison as hydration.
  await session.receive("c1", encodeFlush({ reason: "pause", opId: "untouched" }));
  assert.equal(decodeNotice(sent.at(-1).data)?.type, "committed");
  assert.equal(commits.length, 0);
  const sync = await session.applyExternalSync({ head: initialHead, authorLabel: "Bob" });
  assert.equal(sync.hadConflict, false);

  // Verify exact prosemirror -> section[blockId] -> doc -> content hierarchy.
  const clientDoc = syncClientDocFromServer(session);
  const b1Doc = findClientSectionDoc(clientDoc, "b1");
  const roDoc = findClientSectionDoc(clientDoc, "ro-tail");
  const tailDoc = findClientSectionDoc(clientDoc, CHANNEL_DOC_YJS_TAIL_BLOCK_ID);
  assert.equal(readShardFragment(b1Doc).trim(), "- Old");
  assert.equal(readShardFragment(roDoc).trim(), "**Other!**");
  assert.equal(readShardFragment(tailDoc).trim(), "");
  // Inner doc element must have zero attributes (required by y-prosemirror).
  assert.deepEqual(b1Doc.getAttributes(), {});
  assert.deepEqual(tailDoc.getAttributes(), {});

  // 1) Mutating the read-only section must fail closed with document_readonly and revert.
  let capturedUpdate = null;
  clientDoc.on("update", (u) => {
    capturedUpdate = u;
  });
  writeShardFragment(roDoc, "HackedCard", "local");
  const beforeRejected = broadcasts.length;
  await session.receive("c1", encodeYjsUpdate(capturedUpdate));
  assert.equal(broadcasts.length, beforeRejected, "read-only updates never reach another client");
  await session.receive("c1", encodeFlush({ reason: "pause", opId: "op-ro" }));
  assert.equal(commits.length, 0);
  const roErr = sent.map((m) => decodeNotice(m.data)).filter((n) => n?.type === "error").at(-1);
  assert.equal(roErr?.code, "document_readonly");
  // Server Y.Doc reverted ro-tail back to original text.
  const serverRoDoc = findClientSectionDoc(session.yDoc, "ro-tail");
  assert.equal(readShardFragment(serverRoDoc).trim(), "**Other!**");

  // 2) Typing in the trailing blockId="" section appends a brand-new block without touching ro-tail!
  const clientDoc2 = syncClientDocFromServer(session);
  let tailUpdate = null;
  clientDoc2.on("update", (u) => {
    tailUpdate = u;
  });
  writeShardFragment(findClientSectionDoc(clientDoc2, CHANNEL_DOC_YJS_TAIL_BLOCK_ID), "New Tail!", "local");
  await session.receive("c1", encodeYjsUpdate(tailUpdate));
  await session.receive("c1", encodeFlush({ reason: "submit", opId: "op-tail" }));
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0].edits, []);
  assert.equal(commits[0].tailAppendText, "New Tail!");
  const commitNotice = broadcasts.map((m) => decodeNotice(m.data)).find((n) => n?.type === "committed");
  assert.equal(commitNotice?.contentRevision, 6);
  // New block is now addressed as b-new, and a fresh empty blockId="" tail section exists.
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "b-new")).trim(), "New Tail!");
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, CHANNEL_DOC_YJS_TAIL_BLOCK_ID)).trim(), "");

  await session.receive("c1", encodeFlush({ reason: "pause", opId: "after-append" }));
  assert.equal(decodeNotice(sent.at(-1).data)?.type, "committed");
  assert.equal(commits.length, 1, "a later save must still leave old Markdown untouched");

  // 3) External sync with a changed block set emits lineage_reset and closes sockets cleanly.
  const extOutcome = await session.applyExternalSync({
    authorLabel: "codex",
    head: {
      ...initialHead,
      contentRevision: 9,
      sections: [{ blockId: "b1", body: "* Old", editable: true }],
    },
  });
  assert.equal(extOutcome.reset, true);
  assert.equal(closed.length, 1);
  assert.equal(closed[0].code, 4009);
});

test("two editors saving one shared draft get confirmations without committing a stale change", async (t) => {
  const blocks = ["a", "b"].map((blockId, index) => ({
    blockId, start: index * 3, end: index * 3 + 1, entityVersion: 1, editable: true, hasAttachments: false,
  }));
  const head = {
    contentRevision: 4, hasOlder: false, blocks,
    windowToken: { contentRevision: 4, firstBlockId: "a", lastBlockId: "b", totalChars: 4 },
    sections: blocks.map(({ blockId }) => ({ blockId, body: blockId, editable: true, entityVersion: 1 })),
  };
  const replies = [];
  const writes = [];
  const session = new ChannelDocumentSession({
    channelId: "shared", windowScopeHash: await computeChannelDocumentWindowScopeHash(["a", "b"]),
    loadHead: async () => head,
    commitChanges: async input => {
      writes.push(input);
      return {
        ...head, contentRevision: 5, windowToken: { ...head.windowToken, contentRevision: 5 },
        sections: input.edits.map(edit => ({ blockId: edit.blockId, body: edit.nextBody, editable: true, entityVersion: 2 })),
        updatedBlocks: [], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString(),
      };
    },
    send: (id, data) => { const notice = decodeNotice(data); if (notice) replies.push({ id, ...notice }); },
    broadcast() {}, close() {},
  });
  t.after(() => session.destroy());
  const update = async (id, text) => {
    const replica = syncClientDocFromServer(session);
    const before = Y.encodeStateVector(replica);
    writeShardFragment(findClientSectionDoc(replica, id), text, "local");
    await session.receive(id, encodeYjsUpdate(Y.encodeStateAsUpdate(replica, before)));
    replica.destroy();
  };
  for (const id of ["a", "b", "observer"]) {
    await session.connect({ id, principal: { kind: "user", id, label: id }, canEdit: true, canAppend: true });
  }
  await update("a", "A");
  await update("b", "B");
  const save = (id, opId, options = {}) => session.receive(id, encodeFlush({
    mode: "edit", reason: "pause", opId, expectedContentRevision: 4, ...options,
  }));
  await Promise.all([save("a", "first"), save("b", "second")]);
  assert.deepEqual(writes[0].edits.map(edit => edit.nextBody), ["A", "B"]);
  const confirmation = replies.at(-1);
  assert.equal(confirmation.type, "committed");
  assert.equal(confirmation.id, "b");
  assert.equal(confirmation.opId, "second");
  assert.equal(confirmation.contentRevision, 5);
  assert.deepEqual(confirmation.updatedBlocks, []);
  await save("observer", "unrelated");
  assert.equal(replies.at(-1).code, "revision_conflict");
  await save("a", "append", { mode: "append", launch: true });
  assert.equal(replies.at(-1).code, "revision_conflict");
  await update("a", "C");
  await save("b", "stale");
  assert.equal(replies.at(-1).code, "revision_conflict");
  assert.equal(writes.length, 1);
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "a")).trim(), "C");
});
