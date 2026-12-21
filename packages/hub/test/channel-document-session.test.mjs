import { DocumentFlushRejected } from "../src/document-flush-rejection.ts";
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

  // 1) A refused update closes only the diverged replica. Keep another reader
  // attached to verify the original document and the next append.
  await session.connect({ id: "other", principal: { kind: "user", id: "u2", label: "Bob" }, canEdit: true, canAppend: true });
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
  assert.deepEqual(decodeNotice(sent.at(-1).data), { type: "closed", reason: "forbidden" });
  assert.equal(session.hasClient("c1"), false);
  // The original Y.Doc never accepted the change.
  const serverRoDoc = findClientSectionDoc(session.yDoc, "ro-tail");
  assert.equal(readShardFragment(serverRoDoc).trim(), "**Other!**");

  // 2) Typing in the trailing blockId="" section appends a brand-new block without touching ro-tail!
  const clientDoc2 = syncClientDocFromServer(session);
  let tailUpdate = null;
  clientDoc2.on("update", (u) => {
    tailUpdate = u;
  });
  writeShardFragment(findClientSectionDoc(clientDoc2, CHANNEL_DOC_YJS_TAIL_BLOCK_ID), "New Tail!", "local");
  await session.receive("other", encodeYjsUpdate(tailUpdate));
  await session.receive("other", encodeFlush({ reason: "submit", opId: "op-tail" }));
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0].edits, []);
  assert.equal(commits[0].tailAppendText, "New Tail!");
  const commitNotice = broadcasts.map((m) => decodeNotice(m.data)).find((n) => n?.type === "committed");
  assert.equal(commitNotice?.contentRevision, 6);
  assert.equal(commitNotice.opId, undefined);
  assert.equal(decodeNotice(sent.at(-1).data).opId, "op-tail");
  // New block is now addressed as b-new, and a fresh empty blockId="" tail section exists.
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "b-new")).trim(), "New Tail!");
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, CHANNEL_DOC_YJS_TAIL_BLOCK_ID)).trim(), "");

  await session.receive("other", encodeFlush({ reason: "pause", opId: "after-append" }));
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
  assert.deepEqual(closed.map(item => item.code), [4003, 4009]);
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
  // An automatic save of the shared snapshot must include addressed prose
  // without executing a new launch still being composed by the other editor.
  await update("a", "A @antigravity:37");
  await update("b", "B @codex");
  const save = (id, opId, options = {}) => session.receive(id, encodeFlush({
    mode: "edit", reason: "pause", opId, expectedContentRevision: 4, ...options,
  }));
  await Promise.all([save("a", "first"), save("b", "second")]);
  assert.deepEqual(writes[0].edits.map(edit => edit.nextBody), ["A @antigravity:37", "B"]);
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "b")).trim(), "B @codex");
  const confirmation = replies.at(-1);
  assert.equal(confirmation.type, "committed");
  assert.equal(confirmation.id, "b");
  assert.equal(confirmation.opId, "second");
  assert.equal(confirmation.contentRevision, 5);
  assert.deepEqual(confirmation.updatedBlocks, []);
  await session.receive("observer", encodeFlush({ mode: "append", blockId: "a", opId: "bad" }));
  assert.equal(replies.at(-1).opId, "bad");
  assert.equal(replies.at(-1).outcome, "rejected");
  await save("observer", "unrelated");
  assert.equal(replies.at(-1).code, "revision_conflict");
  assert.equal(replies.at(-1).opId, "unrelated");
  await save("a", "append", { mode: "append", launch: true });
  assert.equal(replies.at(-1).code, "revision_conflict");
  await update("a", "C");
  await save("b", "stale");
  assert.equal(replies.at(-1).code, "revision_conflict");
  assert.equal(writes.length, 1);
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "a")).trim(), "C");
});

test("ChannelDocumentSession reconciles stale commits on revision_conflict and resets lineage when blocks changed (XMATRIX-WEB-1T)", async (t) => {
  const baseBlocks = [
    { blockId: "b1", start: 0, end: 5, entityVersion: 1, editable: true, hasAttachments: false },
  ];
  const baseHead = {
    contentRevision: 10,
    hasOlder: false,
    windowToken: { contentRevision: 10, firstBlockId: "b1", lastBlockId: "b1", totalChars: 5 },
    blocks: baseBlocks,
    sections: [{ blockId: "b1", body: "Hello", editable: true, entityVersion: 1 }],
  };

  const runStaleCase = async ({ channelId, connId, freshHead, tailText, flushPayload, acceptSecond }) => {
    const attempts = [];
    const sent = [];
    const broadcasts = [];
    const closed = [];
    let loadCalls = 0;
    const session = new ChannelDocumentSession({
      channelId,
      windowScopeHash: await computeChannelDocumentWindowScopeHash(["b1"]),
      loadHead: async () => (++loadCalls === 1 ? baseHead : freshHead),
      commitChanges: async input => {
        attempts.push(input);
        if (acceptSecond && attempts.length === 2) {
          const added = { blockId: "new", body: input.tailAppendText, editable: true, entityVersion: 1 };
          return { ...freshHead, contentRevision: 12, windowToken: { ...freshHead.windowToken, contentRevision: 12 },
            appendedBlockId: added.blockId, sections: [...freshHead.sections, added], blocks: [...freshHead.blocks, added],
            updatedBlocks: [added], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
        }
        throw new DocumentFlushRejected("revision_conflict", "Document revision changed since window was read.");
      },
      send: (id, data) => { const n = decodeNotice(data); if (n) sent.push({ id, ...n }); },
      broadcast: (data) => { const n = decodeNotice(data); if (n) broadcasts.push(n); },
      close: (id, code, reason) => closed.push({ id, code, reason }),
    });
    t.after(() => session.destroy());

    await session.connect({ id: connId, principal: { kind: "user", id: "u1", label: "Alice" }, canEdit: true, canAppend: true });
    const replica = syncClientDocFromServer(session);
    const sv = Y.encodeStateVector(replica);
    writeShardFragment(findClientSectionDoc(replica, CHANNEL_DOC_YJS_TAIL_BLOCK_ID), tailText, "local");
    await session.receive(connId, encodeYjsUpdate(Y.encodeStateAsUpdate(replica, sv)));
    replica.destroy();

    await session.receive(connId, encodeFlush(flushPayload));
    return { session, sent, broadcasts, closed, attempts };
  };

  // Case 1: external agent appended a new block -> lineage_reset + socket close 4009
  const case1 = await runStaleCase({
    channelId: "ch-stale-1",
    connId: "c1",
    tailText: "My follow-up",
    flushPayload: { mode: "append", reason: "shortcut", opId: "op-1", expectedContentRevision: 10, launch: true, wait: true },
    freshHead: {
      contentRevision: 11,
      hasOlder: false,
      windowToken: { contentRevision: 11, firstBlockId: "b1", lastBlockId: "b2", totalChars: 13 },
      blocks: [
        ...baseBlocks,
        { blockId: "b2", start: 7, end: 13, entityVersion: 1, editable: false, hasAttachments: false },
      ],
      sections: [
        { blockId: "b1", body: "Hello", editable: true, entityVersion: 1 },
        { blockId: "b2", body: "Agent!", editable: false, entityVersion: 1 },
      ],
    },
  });
  assert.equal(case1.sent.find((n) => n.type === "flush_error")?.code, "revision_conflict");
  assert.equal(case1.sent.find((n) => n.type === "closed")?.reason, "lineage_reset");
  assert.equal(case1.attempts.length, 1);
  assert.equal(case1.closed.length, 1);
  assert.equal(case1.closed[0].code, 4009);
  assert.equal(case1.session.clientCount, 0);

  // A second conflict ends the attempt. The already reconciled socket stays usable.
  const case2 = await runStaleCase({
    channelId: "ch-stale-2",
    connId: "c2",
    tailText: "Tail text",
    flushPayload: { mode: "append", reason: "pause", opId: "op-2", expectedContentRevision: 10 },
    freshHead: {
      contentRevision: 11,
      hasOlder: false,
      windowToken: { contentRevision: 11, firstBlockId: "b1", lastBlockId: "b1", totalChars: 11 },
      blocks: [{ blockId: "b1", start: 0, end: 11, entityVersion: 2, editable: true, hasAttachments: false }],
      sections: [{ blockId: "b1", body: "Hello world", editable: true, entityVersion: 2 }],
    },
  });
  assert.equal(case2.sent.find((n) => n.type === "flush_error")?.code, "revision_conflict");
  assert.equal(case2.closed.length, 0);
  assert.equal(case2.broadcasts.find((n) => n.type === "external_sync")?.contentRevision, 11);
  assert.equal(case2.session.currentHead?.contentRevision, 11);
  assert.equal(case2.attempts.length, 2);
  const confirmed = await runStaleCase({
    channelId: "ch-stale-3", connId: "c3", freshHead: case2.session.currentHead, tailText: "Frozen",
    flushPayload: { mode: "append", opId: "op-3", expectedContentRevision: 10, launch: true, wait: true },
    acceptSecond: true,
  });
  assert.deepEqual(confirmed.attempts.map(a => [a.opId, a.expectedContentRevision, a.tailAppendText, a.launch, a.wait]),
    [["op-3", 10, "Frozen", true, true], ["op-3", 11, "Frozen", true, true]]);
  assert.deepEqual(confirmed.sent.filter(n => n.opId).map(n => n.type), ["committed"]);
});

test("ChannelDocumentSession removes recalled sections from Y.Doc so allowsUpdate accepts subsequent edits", async (t) => {
  const blocks = [
    { blockId: "a", start: 0, end: 1, entityVersion: 1, editable: true, hasAttachments: false },
    { blockId: "b", start: 3, end: 4, entityVersion: 1, editable: true, hasAttachments: false },
  ];
  const head = {
    contentRevision: 3,
    hasOlder: false,
    windowToken: { contentRevision: 3, firstBlockId: "a", lastBlockId: "b", totalChars: 4 },
    blocks,
    sections: [
      { blockId: "a", body: "a", editable: true, entityVersion: 1 },
      { blockId: "b", body: "b", editable: true, entityVersion: 1 },
    ],
  };
  const sent = [];
  const session = new ChannelDocumentSession({
    channelId: "ch-delete",
    windowScopeHash: await computeChannelDocumentWindowScopeHash(["a", "b"]),
    loadHead: async () => head,
    commitChanges: async () => ({
      contentRevision: 4,
      windowToken: { contentRevision: 4, firstBlockId: "b", lastBlockId: "b", totalChars: 1 },
      blocks: [{ blockId: "b", start: 0, end: 1, entityVersion: 1, editable: true, hasAttachments: false }],
      sections: [{ blockId: "b", body: "b", editable: true, entityVersion: 1 }],
      updatedBlocks: [],
      removedBlockIds: ["a"],
      evictBlockIds: ["a"],
      editedAt: new Date().toISOString(),
    }),
    send: (id, data) => { const n = decodeNotice(data); if (n) sent.push({ id, ...n }); },
    broadcast() {},
    close() {},
  });
  t.after(() => session.destroy());

  await session.connect({ id: "c1", principal: { kind: "user", id: "u1", label: "Alice" }, canEdit: true, canAppend: true });
  const r1 = syncClientDocFromServer(session);
  const v1 = Y.encodeStateVector(r1);
  writeShardFragment(findClientSectionDoc(r1, "a"), "", "local");
  await session.receive("c1", encodeYjsUpdate(Y.encodeStateAsUpdate(r1, v1)));
  r1.destroy();

  await session.receive("c1", encodeFlush({ mode: "edit", reason: "blur", opId: "del-a", expectedContentRevision: 3 }));
  assert.equal(findClientSectionDoc(session.yDoc, "a"), null);

  // Subsequent edit on remaining section "b" must still pass allowsUpdate without document_readonly.
  const r2 = syncClientDocFromServer(session);
  const v2 = Y.encodeStateVector(r2);
  writeShardFragment(findClientSectionDoc(r2, "b"), "b-updated", "local");
  await session.receive("c1", encodeYjsUpdate(Y.encodeStateAsUpdate(r2, v2)));
  r2.destroy();

  assert.equal(sent.some((n) => n.type === "error"), false);
  assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "b")).trim(), "b-updated");
});

for (const result of ["rejected", "committed"]) {
  test(`a ${result} edit cannot consume a queued append or repeat it on disconnect`, async (t) => {
    const section = (blockId, body) => ({ blockId, editable: true, entityVersion: 1, body });
    const snapshot = (contentRevision, sections) => ({
      contentRevision, hasOlder: false, sections, windowToken: { contentRevision },
      blocks: sections.map(({ body: _body, ...block }) => block),
    });
    let stored = snapshot(1, [section("a", "original")]);
    const replies = [];
    const writes = [];
    const ports = {
      channelId: "flow", windowScopeHash: await computeChannelDocumentWindowScopeHash(["a"]),
      loadHead: async () => stored,
      commitChanges: async input => {
        if (input.opId === "uncertain") throw Object.assign(new Error("lost response"), { code: "revision_conflict" });
        writes.push(input);
        if (input.opId === "A") {
          if (result === "rejected") throw new DocumentFlushRejected("document_readonly", "Cannot edit");
          const saved = section("a", input.edits[0].nextBody);
          stored = snapshot(2, [saved]);
          return { ...stored, updatedBlocks: [saved], removedBlockIds: [], evictBlockIds: [], editedAt: new Date().toISOString() };
        }
        assert.equal(input.expectedContentRevision, stored.contentRevision);
        assert.equal(input.windowToken.contentRevision, stored.contentRevision);
        const added = section("b", input.tailAppendText);
        // PostgreSQL can advance only the sequence on an append.
        stored = snapshot(stored.contentRevision, [...stored.sections, added]);
        return { ...stored, appendedBlockId: "b", updatedBlocks: [added], removedBlockIds: [],
          evictBlockIds: [], editedAt: new Date().toISOString() };
      },
      send: (_, data) => { const notice = decodeNotice(data); if (notice) replies.push(notice); },
      broadcast() {}, close() {},
    };
    const session = new ChannelDocumentSession(ports);
    t.after(() => session.destroy());
    const user = { id: "socket", principal: { kind: "user", id: "alice", label: "A" }, canEdit: true, canAppend: true };
    await session.connect(user);
    const doc = syncClientDocFromServer(session);
    const before = Y.encodeStateVector(doc);
    writeShardFragment(findClientSectionDoc(doc, "a"), "unsaved", "local");
    writeShardFragment(findClientSectionDoc(doc, ""), "append", "local");
    await session.receive(user.id, encodeYjsUpdate(Y.encodeStateAsUpdate(doc, before)));
    doc.destroy();
    const submit = (mode, opId) => session.receive(user.id, encodeFlush({ mode, opId, expectedContentRevision: 1 }));
    await Promise.all([submit("edit", "A"), submit("append", "B"), submit("append", "stale-tail")]);
    assert.deepEqual(writes.map(w => [w.opId, w.edits.length, w.tailAppendText]), [["A", 1, undefined], ["B", 0, "append"]]);
    assert.deepEqual(replies.slice(1).map(n => [n.opId, n.outcome ?? n.type]), [["A", result], ["B", "committed"], ["stale-tail", "rejected"]]);
    assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "a")), "unsaved");
    const later = syncClientDocFromServer(session);
    const start = Y.encodeStateVector(later);
    writeShardFragment(findClientSectionDoc(later, "a"), "later", "local");
    await session.receive(user.id, encodeYjsUpdate(Y.encodeStateAsUpdate(later, start)));
    later.destroy();
    await session.receive(user.id, encodeFlush({ mode: "edit", blockId: "a", expectedContentRevision: stored.contentRevision, opId: "uncertain" }));
    assert.equal(replies.at(-1).opId, "uncertain");
    assert.equal(replies.at(-1).outcome, "unknown");
    await session.disconnect(user.id);
    assert.equal(writes.length, 2);
    await session.connect(user);
    assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "a")), result === "committed" ? "unsaved" : "original");
    assert.equal(readShardFragment(findClientSectionDoc(session.yDoc, "b")), "append");
  });
}
