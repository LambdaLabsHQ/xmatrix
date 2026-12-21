import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { commentClient } from "./support/document-comments-client.fixture.mjs";
import {
  appendOwnerBlock,
  openDocumentChannelFixture,
  readProjectedFlow,
} from "./support/document-transactions-postgres.fixture.mjs";
import { PostgresPageRepository } from "@xmatrix/db";
import { integration } from "../../db/test/postgres-database.fixture.mjs";
import { messageMutationActor } from "../src/agent-run-channel-delegation.ts";
import { channelMessageCommand } from "../src/channel-messages.ts";
import {
  executeDocumentSessionChanges,
  executeUnifiedDocumentPatch,
  executeUnifiedDocumentTransaction,
  undoUnifiedDocumentTransaction,
} from "../src/document-transactions.ts";
import { postgresMessageHistory } from "../src/postgres-message-authority.ts";

integration("Flow and Memory keep the selected Yjs item across cold loads with identical final Markdown", async () => {
  const spaceId = "durable-space";
  const channelId = "durable-channel";
  const ctx = await openDocumentChannelFixture("doc_identity", { spaceId, channelId });
  const { env, ownerAuth, ownerId, f } = ctx;
  const { openDocumentCrdt } = await import("@xmatrix/db");
  const { LiveDocumentEdits, liveIdentity } = await import("../src/document-live-edits.ts");
  const Y = await import("yjs");
  const { PAGE_DOCUMENT_FRAGMENT } = await import("@xmatrix/protocol");
  const principal = { kind: "user", id: ownerId, label: "Owner" };
  const raw = "cat cat";
  try {
    const pages = new PostgresPageRepository(f.session);
    const actor = await messageMutationActor(env, ownerAuth, channelId);
    const post = await commentClient(env, channelId, ownerAuth);
    for (const mode of ["socket", "window", "range", "patch"]) for (const start of [0, 3]) {
      const blockId = "item-" + mode + "-" + start;
      await appendOwnerBlock(ctx, channelId, blockId, raw);
      if (mode === "window") {
        // A pre-cutover block has no mirror until its first comment.
        await f.run("DELETE FROM data.channel_document_blocks WHERE space_id=$1 AND channel_id=$2 AND block_id=$3",
          [spaceId, channelId, blockId]);
      }
      const thread = await post("", { startBlockId: blockId, endBlockId: blockId, startCharOffset: 4,
        endCharOffset: 7, quote: "cat", body: "second occurrence" }, 201);
      const page = await pages.create({ requestId: randomUUID(), spaceId, principal, body: raw });
      const pageKey = { spaceId, principal, pageId: page.page.pageId };
      const { comment } = await pages.createComment({ ...pageKey, requestId: randomUUID(), body: "same",
        anchor: { from: {}, to: {}, range: { start: 4, end: 7 }, quote: "cat" } });
      const flowState = async () => (await f.run(
        "SELECT crdt_state FROM data.channel_document_blocks WHERE space_id=$1 AND channel_id=$2 AND block_id=$3",
        [spaceId, channelId, blockId]))[0].crdt_state;
      const before = new Y.Doc();
      Y.applyUpdate(before, await flowState());
      const fragment = before.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
      const identity = liveIdentity(fragment);
      fragment.get(0).get(0).delete(start, 4);
      const liveEdits = new LiveDocumentEdits(identity, liveIdentity(fragment));
      assert.equal(liveEdits.edits[0].from, start + 1);
      const credentials = { hostChannelId: channelId, authUser: ownerAuth, actor };
      let receipt;
      if (mode === "socket") {
        await channelMessageCommand(env, channelId, "edit-message", {
          commandId: randomUUID(), messageId: blockId, channelId, body: "cat", baseBody: raw,
          principal: actor.principal, liveEdits, skipYjsSync: true,
        });
      } else {
        const win = await readProjectedFlow(env, channelId, actor.principal);
        const base = win.chunks.find(chunk => chunk.chunkId === blockId).start;
        // Repeated text can make the transport diff choose the other deletion.
        const at = mode === "window" ? 3 - start : start;
        const span = { source: { kind: "flow", channelId }, expectedRevision: win.view.contentRevision,
          windowToken: win.view.windowToken, from: base + at, to: base + at + 4,
          startBlockId: blockId, startCharOffset: at, endBlockId: blockId, endCharOffset: at + 4,
          expectedText: raw.slice(at, at + 4) };
        if (mode === "window") {
          await executeDocumentSessionChanges(env, { ...credentials, opId: randomUUID(),
            changes: [{ span, insertText: "" }], treeEdits: new Map([[blockId, liveEdits.edits]]) });
        } else if (mode === "patch") {
          const history = await postgresMessageHistory(env, { channelId, principal: actor.principal,
            order: "position", limit: 200 });
          receipt = await executeUnifiedDocumentPatch(env, { ...credentials, opId: randomUUID(),
            patch: { snapshot: { rawMessages: history.messages, hasOlder: Boolean(history.hasMore), window: win },
              request: { mode: "replace_range", text: "", range: { windowToken: win.view.windowToken,
                anchor: { docOffset: span.from }, focus: { docOffset: span.to }, quote: span.expectedText } } } });
        } else {
          receipt = await executeUnifiedDocumentTransaction(env, { ...credentials,
            request: { opId: randomUUID(), insertText: "", spans: [span] } });
        }
      }
      await pages.edit({ ...pageKey, requestId: randomUUID(), baseRevision: page.page.headRevision,
        body: "cat", treeEdits: liveEdits.edits });
      const load = await pages.read({ ...pageKey, requestId: randomUUID(), loadDocument: true });
      const saved = (await post("")).find(item => item.id === thread.id);
      const [memory] = (await pages.listComments({ ...pageKey, requestId: randomUUID() })).comments;
      for (const [original, current, bytes] of [
        [thread.passage, saved.passage, await flowState()],
        [comment.anchor.passage, memory.anchor.passage, load.crdtState],
      ]) {
        const cold = openDocumentCrdt("cat", bytes);
        assert.equal(cold.epoch, original.relative.epoch);
        assert.deepEqual(cold.locate(original.relative)?.range, start === 0 ? { start: 0, end: 3 } : undefined);
        assert.equal(current.kind, start === 0 ? "tree" : "detached");
      }
      if (start === 0) assert.deepEqual([saved.startCharOffset, saved.endCharOffset], [0, 3]);
      else assert.equal(saved.startCharOffset, saved.endCharOffset);
      assert.equal(memory.anchor.range?.start, start === 0 ? 0 : undefined);
      if (receipt) {
        await undoUnifiedDocumentTransaction(env, { ...credentials, request: { opId: randomUUID(), undo: receipt.undo } });
        const recovered = (await post("")).find(item => item.id === thread.id);
        if (start === 0) assert.deepEqual([recovered.startCharOffset, recovered.endCharOffset], [4, 7]);
        else assert.equal(recovered.passage.kind, "detached");
      }
    }
  } finally {
    await f.close();
  }
});

integration("Flow and Memory snapshots retain a split suffix and never revive a deleted duplicate", async () => {
  const spaceId = "reparent-space";
  const channelId = "reparent-flow";
  const ctx = await openDocumentChannelFixture("doc_reparent", { spaceId, channelId });
  const { env, ownerAuth, ownerId, f } = ctx;
  const { openDocumentCrdt } = await import("@xmatrix/db");
  const principal = { kind: "user", id: ownerId, label: "Owner" };
  const retained = "选中句子保留。";
  async function verify(blockId, initial, quote, bodies, detached) {
    const start = initial.lastIndexOf(quote);
    const pages = new PostgresPageRepository(f.session);
    await appendOwnerBlock(ctx, channelId, blockId, initial);
    const actor = await messageMutationActor(env, ownerAuth, channelId);
    const post = await commentClient(env, channelId, ownerAuth);
    const thread = await post("", {
      startBlockId: blockId, endBlockId: blockId,
      startCharOffset: start, endCharOffset: initial.length, quote, body: "on the suffix" }, 201);
    const { page } = await pages.create({ requestId: randomUUID(), spaceId, principal, body: initial });
    const key = { spaceId, principal, pageId: page.pageId };
    await pages.createComment({ ...key, requestId: randomUUID(), body: "same",
      anchor: { from: {}, to: {}, range: { start, end: initial.length }, quote } });
    let baseBody = initial;
    let revision = page.headRevision;
    for (const body of bodies) {
      await channelMessageCommand(env, channelId, "edit-message", {
        commandId: randomUUID(), messageId: blockId, channelId, body, baseBody,
        principal: actor.principal, skipYjsSync: true,
      });
      await pages.edit({ ...key, requestId: randomUUID(), baseRevision: revision, body });
      const load = await pages.read({ ...key, requestId: randomUUID(), loadDocument: true });
      revision = load.page.headRevision;
      const saved = (await post("")).find(item => item.id === thread.id);
      const [memory] = (await pages.listComments({ ...key, requestId: randomUUID() })).comments;
      if (detached) {
        assert.equal(saved.passage.kind, "detached", body);
        assert.equal(saved.startCharOffset, saved.endCharOffset);
        assert.equal(memory.anchor.passage.kind, "detached", body);
        assert.equal(memory.anchor.range, undefined);
        baseBody = body;
        continue;
      }
      const [flow] = await f.run(
        "SELECT crdt_state FROM data.channel_document_blocks WHERE space_id=$1 AND channel_id=$2 AND block_id=$3",
        [spaceId, channelId, blockId]);
      for (const [passage, bytes] of [[saved.passage, flow.crdt_state], [memory.anchor.passage, load.crdtState]]) {
        assert.equal(passage.kind, "tree", body);
        const position = openDocumentCrdt(body, bytes).locate(passage.relative);
        assert.deepEqual(position?.range, { start: body.lastIndexOf(quote), end: body.length }, body);
      }
      baseBody = body;
    }
  }
  try {
    await verify("passage", "前文。" + retained, retained,
      ["改写前文。\n\n", "改写前文。", "改写前文。\n\n> ", "改写前文。\n\n- ", "改写前文。\n\n## "]
        .map(prefix => prefix + retained), false);
    await verify("duplicates", "alpha cat\n\nbeta cat", "cat",
      ["alpha\n\ncat\n\nbeta", "alpha\n\ncat\n\nbeta cat"], true);
  } finally {
    await f.close();
  }
});
