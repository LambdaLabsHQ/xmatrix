import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";
import { updateYFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import { MessageAuthorityError, SpaceControlError } from "@xmatrix/db";
import { markdownToPageDoc, pageSchema } from "@xmatrix/protocol/page-document";
import { CHANNEL_BLOCK_YJS_FRAGMENT, CHANNEL_BLOCK_YJS_MSG_SYNC } from "@xmatrix/protocol";
import {
  CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS,
  CHANNEL_BLOCK_IDLE_COMMIT_MS,
  CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS,
  channelBlockAlarmRetryDelayMs,
  ChannelBlockDoHost,
} from "../src/channel-block-do-host.ts";
import { ChannelBlockSession } from "../src/channel-block-session.ts";
import { channelBlockSessionId, pageSessionId } from "../src/page-session-id.ts";
import { postgresReadCollaborativeChannelBlock } from "../src/postgres-message-authority.ts";
import {
  prepareRelayV2MessageRecord,
  RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
} from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import { activePlacementRow, sessionAuthorityDatabase } from "./support/postgres-database.mjs";
import { forAll } from "./support/property.mjs";
import {
  createChannelBlockHarness as createHarness,
  DANIEL,
  echoCommitReceipt,
  encodeFlushFrame,
  encodeSyncUpdateFrame,
  makeYjsPeer,
  observePeerSyncFrames,
  readClientMarkdown,
  replaceLeadingParagraphWith,
  replacePeerMarkdown,
  revokeOpFrame,
  setRecoveryAnchor,
} from "./support/yjs-harness.mjs";

test("channelBlockSessionId stays strictly disjoint from pageSessionId", () => {
  assert.notEqual(channelBlockSessionId("sp-1", "p-1"), pageSessionId("sp-1", "p-1"));
  assert.ok(channelBlockSessionId("ch-1", "blk-1").startsWith("channel-block\u0000"));
});

test("two humans concurrently edit the same block via Yjs CRDT with zero character loss, zero DB writes while typing, and 1.5s pause flush", async () => {
  const h = createHarness({ initialBody: "Hello world", initialVersion: 2 });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  const bob = makeYjsPeer("c-bob", { id: "u-bob", label: "Bob" });

  await h.join(alice);
  await h.join(bob);
  assert.equal(h.loadCount, 1, "hydrates strictly once on demand");
  assert.equal(readClientMarkdown(alice.doc), "Hello world");
  assert.equal(readClientMarkdown(bob.doc), "Hello world");
  assert.equal(alice.notices[0]?.type, "session");
  assert.equal(alice.notices[0]?.entityVersion, 2);

  // Awareness cursor/selection broadcasts from Alice to Bob.
  const awarenessFrame = alice.setAwareness({ user: { name: "Alice" }, cursor: { anchor: 1, head: 5 } });
  await h.session.receive(alice.id, awarenessFrame);
  assert.equal(bob.awareness.getStates().get(alice.doc.clientID)?.user?.name, "Alice");

  // True concurrent character-level edits before either peer sees the other's update:
  // Alice prepends "[A] " at start of paragraph; Bob appends " [B] @antigravity:1" at end.
  const aliceUpdate = alice.mutate((_doc, frag) => {
    const p = frag.get(0);
    const text = p.get(0);
    text.insert(0, "[A] ");
  });
  const bobUpdate = bob.mutate((_doc, frag) => {
    const p = frag.get(0);
    const text = p.get(0);
    text.insert(text.length, " [B] @antigravity:1");
  });

  await h.session.receive(alice.id, aliceUpdate);
  await h.session.receive(bob.id, bobUpdate);

  // Zero PostgreSQL writes during typing!
  assert.equal(h.commits.length, 0);
  assert.equal(h.session.hasPendingEdits, true);

  // Both peers and the Hub converge to the exact combined text with zero dropped characters.
  const expected = "[A] Hello world [B] @antigravity:1";
  assert.equal(h.session.currentMarkdown(), expected);
  assert.equal(readClientMarkdown(alice.doc), expected);
  assert.equal(readClientMarkdown(bob.doc), expected);

  // Pause flush commits once and broadcasts committed notice.
  await h.session.receive(bob.id, encodeFlushFrame({ reason: "pause" }));
  assert.equal(h.commits.length, 1);
  assert.equal(h.commits[0].body, expected);
  assert.deepEqual(h.commits[0].liveAuthors, [
    { kind: "user", userId: "u-alice", label: "Alice" },
    { kind: "user", userId: "u-bob", label: "Bob" },
  ]);
  assert.equal(h.commits[0].reason, "pause");
  assert.equal(h.session.hasPendingEdits, false);
  assert.equal(h.session.currentEntityVersion, 3);
  const committedNotice = alice.notices.find((n) => n.type === "committed");
  assert.equal(committedNotice?.entityVersion, 3);
  assert.deepEqual(committedNotice?.wokenInstanceIds, ["chan-crdt:1"]);

  // Redundant flush with no new changes is a zero-DB-write no-op.
  await h.session.receive(alice.id, encodeFlushFrame({ reason: "pause" }));
  assert.equal(h.commits.length, 1);

  // Alice disconnects -> Bob's awareness drops Alice immediately, session remains alive for Bob.
  await h.session.disconnect(alice.id);
  h.peers.delete(alice.id);
  assert.equal(bob.awareness.getStates().has(alice.doc.clientID), false);
  assert.equal(h.session.loaded, true);

  // Bob disconnects clean -> in-memory Y.Doc hibernates while persisted CRDT snapshot stays intact for future reconnects.
  await h.session.disconnect(bob.id);
  h.peers.delete(bob.id);
  alice.destroy();
  bob.destroy();
  assert.equal(h.session.loaded, false);
  assert.equal(h.clearCount, 0, "ordinary disconnect hibernates CRDT snapshot instead of clearing ancestry");
  assert.ok(h.persisted, "persisted CRDT snapshot stays available for reconnects");
  assert.equal(h.persisted.committedBody, expected);
  assert.equal(h.persisted.entityVersion, 3);
  assert.equal(h.persisted.dirty, false);
});

test("external Agent PATCH merges live into active Y.Doc without overwriting uncommitted human edits", async () => {
  const h = createHarness({
    initialBody: "Paragraph one.\n\nParagraph two.",
    initialVersion: 4,
  });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  await h.join(alice);

  // Stale external version is ignored.
  const stale = await h.session.applyExternalEdit({
    entityVersion: 4,
    body: "Stale body",
    authorLabel: "claude:1",
  });
  assert.deepEqual(stale, { applied: false, reason: "stale_version" });

  // Case A: clean open session receives Agent edit incrementally.
  const cleanSync = await h.session.applyExternalEdit({
    entityVersion: 5,
    body: "Paragraph one.\n\nParagraph two updated by Agent.",
    authorLabel: "claude:1",
  });
  assert.equal(cleanSync.applied, true);
  assert.equal(cleanSync.hadConflict, false);
  assert.equal(readClientMarkdown(alice.doc), "Paragraph one.\n\nParagraph two updated by Agent.");
  assert.equal(alice.notices.at(-1)?.type, "external_sync");

  // Case B: Alice starts typing in Paragraph one (uncommitted) while Agent edits Paragraph two!
  const aliceEdit = alice.mutate((doc, frag) => {
    const target = markdownToPageDoc("Paragraph one edited by Alice.\n\nParagraph two updated by Agent.");
    updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
  });
  await h.session.receive(alice.id, aliceEdit);
  assert.equal(h.session.hasPendingEdits, true);

  const mergedSync = await h.session.applyExternalEdit({
    entityVersion: 6,
    body: "Paragraph one.\n\nParagraph two finalized by Agent.",
    authorLabel: "claude:1",
  });
  assert.equal(mergedSync.applied, true);
  assert.equal(mergedSync.hadConflict, false);
  // BOTH Alice's uncommitted edit AND Agent's edit survive cleanly in the live Y.Doc!
  assert.equal(
    readClientMarkdown(alice.doc),
    "Paragraph one edited by Alice.\n\nParagraph two finalized by Agent.",
  );
  assert.equal(h.session.hasPendingEdits, true);

  // When Alice disconnects as the last editor, the merged dirty state auto-flushes to DB, persists CRDT snapshot, and hibernates!
  await h.session.disconnect(alice.id);
  h.peers.delete(alice.id);
  assert.equal(h.commits.length, 1);
  assert.equal(
    h.commits[0].body,
    "Paragraph one edited by Alice.\n\nParagraph two finalized by Agent.",
  );
  assert.equal(h.session.loaded, false);
  assert.equal(h.clearCount, 0, "ordinary disconnect preserves persisted CRDT ancestry across hibernation");
  assert.equal(h.persisted?.committedBody, "Paragraph one edited by Alice.\n\nParagraph two finalized by Agent.");
  assert.equal(h.persisted?.dirty, false);

  // Subsequent external edit short-circuits with session_inactive and zero DB load.
  const inactive = await h.session.applyExternalEdit({
    entityVersion: 8,
    body: "After close",
    authorLabel: "claude:1",
  });
  alice.destroy();
  assert.deepEqual(inactive, { applied: false, reason: "session_inactive" });
  assert.equal(h.loadCount, 1);
});

test("read-only sockets cannot mutate Y.Doc or flush, and external recall closes active editors", async () => {
  const h = createHarness({ initialBody: "Protected paragraph", initialVersion: 1 });
  const viewer = makeYjsPeer("c-viewer", { id: "u-viewer", label: "Viewer" }, { canEdit: false });
  await h.join(viewer);
  assert.equal(readClientMarkdown(viewer.doc), "Protected paragraph");

  const forbiddenUpdate = viewer.mutate((_doc, frag) => {
    const p = frag.get(0);
    p.get(0).insert(0, "HACK ");
  });
  await h.session.receive(viewer.id, forbiddenUpdate);
  assert.equal(h.session.currentMarkdown(), "Protected paragraph");
  assert.equal(h.session.hasPendingEdits, false);
  assert.equal(viewer.notices.at(-1)?.type, "error");
  assert.equal(viewer.notices.at(-1)?.code, "channel_write_forbidden");

  await h.session.receive(viewer.id, encodeFlushFrame({}));
  assert.equal(h.commits.length, 0);
  assert.equal(viewer.notices.at(-1)?.code, "channel_write_forbidden");

  // External recall broadcasts closed notice, closes socket, and reclaims memory.
  await h.session.applyExternalTombstone("recalled");
  viewer.destroy();
  assert.equal(viewer.notices.at(-1)?.type, "closed");
  assert.equal(viewer.notices.at(-1)?.reason, "recalled");
  assert.equal(viewer.closed?.code, 1000);
  assert.equal(h.session.loaded, false);
  assert.equal(h.clearCount, 1);
});

test("postgresReadCollaborativeChannelBlock enforces channel_get_v5 canWrite and rejects non-editable/streaming/recalled blocks", async () => {
  const buildDb = async ({
    canWrite = true,
    channelVisible = true,
    authorKind = "agent",
    messageKind = "xmatrix.message.text",
    appMetadata = undefined,
    recalledAt = null,
    messageId = "blk-agent-1",
  } = {}) => {
    const prepared = await prepareRelayV2MessageRecord({
      messageId,
      channelId: "ch-1",
      timelineSequence: 7,
      senderKind: authorKind,
      senderId: authorKind === "agent" ? "agent:owner:claude" : "u-author",
      messageKind,
      payloadSchemaVersion: RELAY_V2_MESSAGE_PAYLOAD_SCHEMA_VERSION,
      entityVersion: 3,
      sentAt: "2026-12-02T21:00:00.000Z",
      body: "Editable prose block",
      senderSnapshot: { kind: authorKind, label: authorKind === "agent" ? "claude:1" : "Author" },
      ...(appMetadata ? { residual: { appMetadata } } : {}),
    });
    const row = {
      message_id: messageId,
      channel_id: "ch-1",
      timeline_sequence: 7,
      entity_version: 3,
      author_kind: authorKind,
      author_id: authorKind === "agent" ? "agent:owner:claude" : "u-author",
      message_kind: messageKind,
      sent_at: "2026-12-02T21:00:00.000Z",
      created_at: "2026-12-02T21:00:00.000Z",
      updated_at: "2026-12-02T21:00:00.000Z",
      edited_at: null,
      recalled_at: recalledAt,
      deleted_at: null,
      codec_id: prepared.codecId,
      payload_schema_version: prepared.payloadSchemaVersion,
      payload_kind: "hot-inline",
      field_presence_base64: base64UrlEncodeBytes(prepared.fieldPresenceBytes),
      record_encoded_bytes: prepared.recordEncodedBytes,
      content_hash: prepared.bodyHash,
      payload_bundle_base64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
      body_hash: prepared.bodyHash,
      sender_snapshot_digest: prepared.senderSnapshotDigest,
      record_digest: prepared.recordDigest,
      reactions_json: [],
      annotations_json: [],
      attachments_json: [],
    };
    const placement = activePlacementRow("shard-0", "sp-1");
    return sessionAuthorityDatabase((spec) => {
      if (spec.name === "space_placement_resolve_v1") return [placement];
      if (spec.name?.startsWith("channel_space_directory_resolve_")) {
        return [{
          channel_id: "ch-1",
          space_id: "sp-1",
          shard_id: "shard-0",
          placement_epoch: 1,
          entity_version: 1,
          placement_space_id: placement.space_id,
          placement_shard_id: placement.shard_id,
          placement_placement_epoch: placement.placement_epoch,
          placement_state: placement.state,
          placement_target_shard_id: placement.target_shard_id,
          placement_plan_class: placement.plan_class,
        }];
      }
      if (spec.name === "channel_get_v8") {
        return channelVisible
          ? [{
              channel_id: "ch-1",
              space_id: "sp-1",
              name: "general",
              mode: "open",
              metadata_json: {},
              version: 1,
              created_at: "2026-12-02T00:00:00.000Z",
              updated_at: "2026-12-02T00:00:00.000Z",
              created_by_fallback: "u-owner",
              content_revision: 1,
              can_write: canWrite,
            }]
          : [];
      }
      if (spec.name?.includes("channel_instances") || spec.name?.includes("space_members")) return [];
      if (spec.name === "message_active_command_preflight" || spec.text?.includes("FROM data.channels")) {
        return channelVisible ? [{ channel_id: "ch-1", space_id: "sp-1", mode: "open", metadata_json: {}, authorized: true }] : [];
      }
      if (spec.name === "message_mutation_document_read_v1") return [row];
      return [];
    });
  };

  const env = { RELAY_POSTGRES_SHARD_ID: "shard-0" };

  // 1. Human with canWrite=true can open Y.Doc session on an Agent prose block.
  const ok = await postgresReadCollaborativeChannelBlock(
    env,
    { channelId: "ch-1", blockId: "blk-agent-1", principal: { kind: "user", id: "u-editor" } },
    { database: await buildDb({ canWrite: true, authorKind: "agent" }) },
  );
  assert.equal(ok.canEdit, true);
  assert.equal(ok.body, "Editable prose block");
  assert.equal(ok.entityVersion, 3);

  const expectDenied = async (dbOpts, userId, check) => {
    const db = await buildDb(dbOpts);
    await assert.rejects(
      () => postgresReadCollaborativeChannelBlock(
        env,
        { channelId: "ch-1", blockId: "blk-agent-1", principal: { kind: "user", id: userId } },
        { database: db },
      ),
      check,
    );
  };

  // 2. Read-only viewer (channel_get_v5 can_write=false) is refused 403.
  await expectDenied(
    { canWrite: false },
    "u-readonly",
    (err) => err instanceof MessageAuthorityError && err.status === 403 && err.code === "channel_write_forbidden",
  );

  // 3. Non-member / hidden channel is refused 404 (fail-closed).
  await expectDenied(
    { channelVisible: false },
    "u-outsider",
    (err) => err instanceof SpaceControlError && err.status === 404,
  );

  // 4. Streaming live work block is refused 409 block_streaming.
  await expectDenied(
    { appMetadata: { xmatrixLiveWork: { instanceId: "ch-1:1" } } },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "block_streaming",
  );

  // 5. Recalled block is refused 409 message_recalled.
  await expectDenied(
    { recalledAt: "2026-12-02T21:10:00.000Z" },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "message_recalled",
  );

  // 6. System / app / card blocks are refused 409 message_not_editable.
  await expectDenied(
    { authorKind: "system" },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "message_not_editable",
  );
  await expectDenied(
    { appMetadata: { questionnaire: { id: "q-1" } } },
    "u-editor",
    (err) => err instanceof MessageAuthorityError && err.status === 409 && err.code === "message_not_editable",
  );
});

test("a real edit wakes on its first flush and repeated blur commits nothing", async () => {
  const h = createHarness({ initialBody: "测试", initialVersion: 1 });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  await h.join(alice);

  // 1) Freshly opened/promoted unchanged block flushed -> ZERO commits / ZERO double-wake.
  await h.session.receive(alice.id, encodeFlushFrame({ reason: "blur" }));
  assert.equal(h.commits.length, 0, "unchanged block must not emit a spurious edit or double-wake");

  // 2) Typing then reverting back to committedBody before flush -> still ZERO commits.
  const typed = alice.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(text.length, "!");
  });
  const reverted = alice.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.delete(text.length - 1, 1);
  });
  await h.session.receive(alice.id, typed);
  await h.session.receive(alice.id, reverted);
  await h.session.receive(alice.id, encodeFlushFrame({ reason: "pause" }));
  assert.equal(h.commits.length, 0, "reverted block identical to committedBody must not commit or wake");
  assert.equal(h.session.hasPendingEdits, false);

  // One commit even if an older client follows the pause with a second flush.
  const edited = alice.mutate((_doc, frag) => {
    const text = frag.get(0).get(0);
    text.insert(text.length, " 新内容");
  });
  await h.session.receive(alice.id, edited);
  await h.session.receive(alice.id, encodeFlushFrame({ reason: "pause" }));
  assert.equal(h.commits.length, 1);
  assert.equal(Object.hasOwn(h.commits[0], "notifyAgents"), false);
  assert.equal(h.session.hasUnnotifiedCommit, false);
  await h.session.receive(alice.id, encodeFlushFrame({ reason: "blur" }));
  assert.equal(h.commits.length, 1, "blur after a pause must not double-wake");
  await h.session.disconnect(alice.id);
  alice.destroy();
});

test("flush forwards baseBody and invocationSelections and reconciles server-merged body into live Y.Doc", async () => {
  const baseBody = "Line 1\n\nLine 2";
  const h = createHarness({
    initialBody: baseBody,
    initialVersion: 2,
    onCommit: async (input) => ({
      entityVersion: 4,
      editedAt: "2026-12-03T12:00:00.000Z",
      body: `${input.body}\n\nLine 3 added by Agent`,
      wokenInstanceIds: ["chan-crdt:1"],
    }),
  });
  const alice = makeYjsPeer("c-alice", { id: "u-alice", label: "Alice" });
  await h.join(alice);
  try {
    const editUpdate = alice.mutate((_doc, frag) => {
      const first = frag.get(0).get(0);
      first.insert(first.length, " edited");
    });
    await h.session.receive(alice.id, editUpdate);

    const selections = { version: 1, spaceId: "sp-1", selections: [] };
    await h.session.receive(
      alice.id,
      encodeFlushFrame({ reason: "blur", invocationSelections: selections }),
    );

    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].baseBody, baseBody);
    assert.deepEqual(h.commits[0].invocationSelections, selections);
    assert.equal(h.session.currentMarkdown(), "Line 1 edited\n\nLine 2\n\nLine 3 added by Agent");
    assert.equal(readClientMarkdown(alice.doc), "Line 1 edited\n\nLine 2\n\nLine 3 added by Agent");
    const committed = alice.notices.find((n) => n.type === "committed");
    assert.equal(committed?.entityVersion, 4);
    assert.equal(committed?.body, "Line 1 edited\n\nLine 2\n\nLine 3 added by Agent");
  } finally {
    await h.session.disconnect(alice.id);
    h.peers.delete(alice.id);
    alice.destroy();
  }
});

test("applyExternalEdit serializes behind in-flight flush and cleanly merges monotonic prefix sync", async () => {
  let resolveCommit;
  const commitStarted = new Promise((resolve) => {
    resolveCommit = resolve;
  });
  let finishCommit;
  const commitGate = new Promise((resolve) => {
    finishCommit = resolve;
  });

  const h = createHarness({
    initialBody: "当前",
    initialVersion: 1,
    onCommit: async (input) => {
      resolveCommit();
      await commitGate;
      return {
        entityVersion: 3,
        editedAt: "2026-12-03T16:23:19.000Z",
        body: input.body,
      };
    },
  });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    const full = "当前 web/hub 加载异常慢 @antigravity machine:dev-box";
    const typed = daniel.mutate((doc, frag) => {
      const target = markdownToPageDoc(full);
      updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(daniel.id, typed);

    // 1) An earlier HTTP PATCH external sync (v2) arriving while flush (v3) is in flight waits and is dropped as stale.
    const flushPromise = h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    await commitStarted;
    const staleSyncPromise = h.session.applyExternalEdit({
      entityVersion: 2,
      body: "当前 web/hub",
      authorLabel: "Daniel",
    });
    finishCommit();
    await flushPromise;
    const staleOutcome = await staleSyncPromise;
    assert.deepEqual(staleOutcome, { applied: false, reason: "stale_version" });
    assert.equal(h.session.currentMarkdown(), full);
    assert.equal(readClientMarkdown(daniel.doc), full);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }

  // 2) An earlier HTTP PATCH prefix arriving before flush converges cleanly without conflict markers.
  const h2 = createHarness({ initialBody: "当前", initialVersion: 1 });
  const daniel2 = makeYjsPeer("c-daniel-2", { id: "u-daniel", label: "Daniel" });
  await h2.join(daniel2);
  try {
    const full = "当前 web/hub 加载异常慢 @antigravity machine:dev-box";
    const typed = daniel2.mutate((doc, frag) => {
      const target = markdownToPageDoc(full);
      updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
    });
    await h2.session.receive(daniel2.id, typed);

    const outcome = await h2.session.applyExternalEdit({
      entityVersion: 2,
      body: "当前 web/hub",
      authorLabel: "Daniel",
    });
    assert.deepEqual(outcome, { applied: true, hadConflict: false, body: full });
    assert.equal(h2.session.currentMarkdown(), full);
    assert.equal(readClientMarkdown(daniel2.doc), full);

    await h2.session.receive(daniel2.id, encodeFlushFrame({ reason: "pause" }));
    assert.equal(h2.commits.length, 1);
    assert.equal(h2.commits[0].baseBody, "当前 web/hub");
    // A pause lands the prose; the new summon stays held in place in the live document until it lands.
    assert.equal(h2.commits[0].body, "当前 web/hub 加载异常慢");
    assert.equal(h2.session.currentMarkdown(), full);

    // 3) Same sole editor correcting words locally while an earlier HTTP PATCH with different wording syncs
    //    keeps the live editor's text cleanly with zero `[Concurrent edit by Daniel]` injection.
    const corrected = "当前 api 加载异常慢 @antigravity machine:dev-box";
    const rewrite = daniel2.mutate((doc, frag) => {
      const target = markdownToPageDoc(corrected);
      updateYFragment(doc, frag, target, { mapping: new Map(), isOMark: new Map() });
    });
    await h2.session.receive(daniel2.id, rewrite);
    const sameEditorSync = await h2.session.applyExternalEdit({
      entityVersion: 4,
      body: "当前 hub 加载异常慢",
      authorLabel: "Daniel",
      authorId: "u-daniel",
    });
    assert.deepEqual(sameEditorSync, { applied: true, hadConflict: false, body: corrected });
    assert.equal(h2.session.currentMarkdown(), corrected);
    assert.equal(readClientMarkdown(daniel2.doc), corrected);
  } finally {
    await h2.session.disconnect(daniel2.id);
    h2.peers.delete(daniel2.id);
    daniel2.destroy();
  }
});

function createDoHostFixture({ channelId, blockId, connectionId = "conn-1", persistedState = null, connected = true }) {
  const storageMap = new Map([["channelBlockIdentity", { channelId, blockId }]]);
  if (persistedState) storageMap.set("channelBlockState", persistedState);
  let scheduledAlarm = null;
  let deleteAlarmCalls = 0;
  let closedCode = null;
  const attachment = {
    kind: "channel-block",
    connectionId,
    channelId,
    blockId,
    principal: { id: "u-daniel", label: "Daniel" },
    canEdit: true,
  };
  const fakeSocket = {
    deserializeAttachment: () => attachment,
    send: () => {},
    close: (code) => { closedCode = code; },
  };
  let isConnected = connected;
  const fakeCtx = {
    storage: {
      get: async (key) => storageMap.get(key),
      put: async (key, value) => { storageMap.set(key, value); },
      delete: async (key) => { storageMap.delete(key); },
      getAlarm: async () => scheduledAlarm,
      setAlarm: async (at) => { scheduledAlarm = at; },
      deleteAlarm: async () => {
        deleteAlarmCalls += 1;
        scheduledAlarm = null;
      },
      deleteAll: async () => { storageMap.clear(); },
    },
    getWebSockets: () => (isConnected ? [fakeSocket] : []),
  };
  return {
    host: new ChannelBlockDoHost(fakeCtx, {}),
    attachment,
    fakeSocket,
    storageMap,
    setConnected(next) { isConnected = next; },
    get scheduledAlarm() { return scheduledAlarm; },
    get deleteAlarmCalls() { return deleteAlarmCalls; },
    get closedCode() { return closedCode; },
  };
}

function createSeededDoHostPeer({ channelId, blockId, initialBody, lastNotifiedBody }) {
  const seedDoc = new Y.Doc();
  const seedFrag = seedDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT);
  updateYFragment(seedDoc, seedFrag, markdownToPageDoc(initialBody), { mapping: new Map(), isOMark: new Map() });
  const initialUpdate = Y.encodeStateAsUpdate(seedDoc);
  seedDoc.destroy();
  const fixture = createDoHostFixture({
    channelId,
    blockId,
    persistedState: {
      update: initialUpdate,
      committedBody: initialBody,
      ...(lastNotifiedBody !== undefined ? { lastNotifiedBody, lastEditor: { id: "u-daniel", label: "Daniel" } } : {}),
      entityVersion: 1,
      dirty: false,
    },
  });
  const peer = makeYjsPeer("conn-1", fixture.attachment.principal);
  Y.applyUpdate(peer.doc, initialUpdate, "server");
  return { fixture, peer };
}

test("ChannelBlockDoHost debounces idle commit alarm forward on real edits, ignores awareness-only frames, and clears alarm when clean", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-debounce",
    blockId: "blk-debounce",
    initialBody: "不是命令",
  });
  const { host, fakeSocket } = fixture;

  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    // First edit arms the idle commit alarm at T0 + CHANNEL_BLOCK_IDLE_COMMIT_MS.
    const edit1 = peer.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "式");
    });
    await host.onSocketMessage(fakeSocket, edit1.buffer.slice(edit1.byteOffset, edit1.byteOffset + edit1.byteLength));
    const alarmAfterEdit1 = fixture.scheduledAlarm;
    assert.equal(alarmAfterEdit1, fakeNow + CHANNEL_BLOCK_IDLE_COMMIT_MS);

    // Awareness-only cursor update 3s later does NOT reset the edit idle deadline.
    fakeNow += 3_000;
    const awareness = peer.setAwareness({ user: { name: "Daniel" }, cursor: { anchor: 1, head: 1 } });
    await host.onSocketMessage(
      fakeSocket,
      awareness.buffer.slice(awareness.byteOffset, awareness.byteOffset + awareness.byteLength),
    );
    assert.equal(fixture.scheduledAlarm, alarmAfterEdit1, "awareness frames must not starve idle commit");

    // Second real edit 4s later DOES push the alarm forward (true debounce, no 5s guillotine).
    fakeNow += 4_000;
    const edit2 = peer.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "吗");
    });
    await host.onSocketMessage(fakeSocket, edit2.buffer.slice(edit2.byteOffset, edit2.byteOffset + edit2.byteLength));
    assert.equal(fixture.scheduledAlarm, fakeNow + CHANNEL_BLOCK_IDLE_COMMIT_MS);
    assert.ok(fixture.scheduledAlarm > alarmAfterEdit1, "subsequent edit must push idle alarm forward");

    // External sync matching live content clears pending edits and cancels the armed alarm.
    const syncRes = await host.onRequest(new Request("https://hub.internal/internal/channel-block/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        channelId: "chan-debounce",
        blockId: "blk-debounce",
        entityVersion: 2,
        body: "不是命令式吗",
        authorLabel: "Daniel",
        authorId: "u-daniel",
      }),
    }));
    assert.equal(syncRes.status, 200);
    assert.equal(fixture.scheduledAlarm, null, "clean session must cancel stale idle commit alarm");
    assert.ok(fixture.deleteAlarmCalls >= 1);
  } finally {
    await host.onSocketClose(fakeSocket);
    peer.destroy();
  }
});

test("ChannelBlockSession persists initial hydrated crdtEpoch immediately so DO hibernation keeps one CRDT ancestry", async () => {
  const h = createHarness({ initialBody: "全部执行\n\nxmatrix 不是 ade", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);

  // Even before any dirty keystroke, initial hydration persisted the Y.Doc and minted a crdtEpoch.
  assert.ok(h.persisted, "initial hydration must persist CRDT snapshot immediately");
  const initialEpoch = h.persisted.crdtEpoch;
  assert.equal(typeof initialEpoch, "string");
  assert.ok(initialEpoch.length > 0);
  assert.equal(daniel.notices[0]?.type, "session");
  assert.equal(daniel.notices[0]?.crdtEpoch, initialEpoch);

  // Simulate DO hibernation + wake using the persisted snapshot: same crdtEpoch, zero text duplication.
  const resumedSession = new ChannelBlockSession({
    channelId: "chan-crdt",
    blockId: "blk-1",
    loadBlock: async () => {
      throw new Error("must not cold-rehydrate from PG when persisted snapshot exists");
    },
    commitBlock: async () => {
      throw new Error("unexpected commit");
    },
    persist: async () => {},
    clearPersisted: async () => {},
    send: () => {},
    broadcast: () => {},
    close: () => {},
  });
  await resumedSession.ensureLoaded(daniel.principal, h.persisted);
  resumedSession.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });

  const editFrame = daniel.mutate((_doc, frag) => {
    const secondPara = frag.get(1);
    const text = secondPara.get(0);
    text.insert(text.length, " 这个可以作为文章标题");
  });
  await resumedSession.receive(daniel.id, editFrame);
  assert.equal(
    resumedSession.currentMarkdown(),
    "全部执行\n\nxmatrix 不是 ade 这个可以作为文章标题",
    "hibernation resume must merge cleanly without duplicating block paragraphs",
  );
  await resumedSession.destroy();
  await h.session.disconnect(daniel.id);
  daniel.destroy();
});

test("ChannelBlockDoHost closes stale pre-upgrade hibernated sockets if persisted Y.Doc state is missing", async () => {
  const fixture = createDoHostFixture({
    channelId: "chan-legacy",
    blockId: "blk-legacy",
    connectionId: "conn-legacy",
  });
  await fixture.host.onSocketMessage(
    fixture.fakeSocket,
    new Uint8Array([CHANNEL_BLOCK_YJS_MSG_SYNC, 0, 1, 0]).buffer,
  );
  assert.equal(
    fixture.closedCode,
    4010,
    "stale hibernated socket without persisted Y.Doc must be closed for clean epoch reset",
  );
});

test("ChannelBlockSession broadcasts committed before persist settles", async () => {
  const order = [];
  let releasePersist;
  const h = createHarness({ initialBody: "Initial spec", initialVersion: 1 });
  const origPersist = h.session["ports"].persist;
  h.session["ports"].persist = async (state) => {
    order.push("persist_start");
    if (releasePersist) await releasePersist;
    await origPersist(state);
    order.push("persist_end");
  };
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    const editFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, " + fast diff");
    });
    await h.session.receive(daniel.id, editFrame);

    order.length = 0;
    let resolvePersist;
    releasePersist = new Promise((resolve) => { resolvePersist = resolve; });
    const noticesBefore = daniel.notices.length;
    const flushPromise = h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(
      daniel.notices.length,
      noticesBefore + 1,
      "committed notice must reach clients before DO persistSnapshot completes",
    );
    assert.equal(daniel.notices.at(-1)?.type, "committed");
    resolvePersist();
    await flushPromise;
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body, "Initial spec + fast diff");
    assert.equal(h.commits[0].baseBody, "Initial spec");
    assert.equal(h.session.hasUnnotifiedCommit, false);
  } finally {
    await h.session.disconnect(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession pause flush lands prose live and holds the summon being edited in place", async () => {
  const h = createHarness({ initialBody: "@antigravity machine:srv-demo model:opus fix", initialVersion: 2 });
  const editor = makeYjsPeer("c-editor", { id: "u-editor", label: "Editor" });
  await h.join(editor);
  const daniel = editor;
  try {
    const frame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      const at = text.toString().indexOf("opus");
      text.delete(at, "opus".length);
      text.insert(at, "sonnet");
      text.insert(text.length, " the login bug");
    });
    await h.session.receive(daniel.id, frame);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:sonnet fix the login bug");
    // The prose changed, so an idle flush has something to land.
    assert.equal(h.session.shouldDeferIdleFlush(), false);

    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    assert.equal(h.commits.at(-1).body, "@antigravity machine:srv-demo model:opus fix the login bug");
    // The edited summon is still held in the live document, waiting to land.
    assert.equal(h.session.hasPendingEdits, true);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:sonnet fix the login bug");
    assert.equal(h.session.shouldDeferIdleFlush(), true);

    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "shortcut" }));
    assert.equal(h.commits.at(-1).body, "@antigravity machine:srv-demo model:sonnet fix the login bug");
    assert.equal(h.session.hasPendingEdits, false);
  } finally {
    await h.session.disconnect(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession defers idle auto-flush while editing an agent collaboration declaration and suppresses notify on incomplete disconnect", async () => {
  const h = createHarness({
    initialBody: "@antigravity machine:srv-demo model:claude-opus-5-5",
    initialVersion: 1,
  });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // User backspaces model value leaving incomplete `model:`
    const incompleteFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      const cur = text.toString();
      text.delete(cur.indexOf("claude-opus-5-5"), "claude-opus-5-5".length);
    });
    await h.session.receive(daniel.id, incompleteFrame);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:");
    assert.equal(h.session.shouldDeferIdleFlush(), true);
    assert.equal(h.session.hasIncompleteDeclaration(), true);

    // User finishes typing complete new model -> the summon is still held in place for the idle alarm until it lands
    const completeFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "gemini-4-neon");
    });
    await h.session.receive(daniel.id, completeFrame);
    assert.equal(h.session.currentMarkdown(), "@antigravity machine:srv-demo model:gemini-4-neon");
    assert.equal(h.session.shouldDeferIdleFlush(), true);
    assert.equal(h.session.hasIncompleteDeclaration(), false);

    // Non-explicit blur flush holds unlanded declarative commands in draft (only explicit `shortcut` lands them).
    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "blur" }));
    assert.equal(h.commits.length, 0);
    assert.equal(h.session.shouldDeferIdleFlush(), true);

    // Explicit shortcut flush (`Enter` / `⌘↵`) commits atomically.
    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "shortcut" }));
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body, "@antigravity machine:srv-demo model:gemini-4-neon");
    assert.equal(h.session.shouldDeferIdleFlush(), false);

    // Editing into an incomplete declaration alongside prose and disconnecting persists ONLY the prose while holding the unlanded command.
    const abandonedFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      const cur = text.toString();
      text.delete(cur.indexOf("gemini-4-neon"), "gemini-4-neon".length);
      text.insert(text.length, " 补充说明");
    });
    await h.session.receive(daniel.id, abandonedFrame);
    assert.equal(h.session.hasIncompleteDeclaration(), true);
  } finally {
    await h.session.disconnect(daniel.id);
    daniel.destroy();
  }
  assert.equal(h.commits.length, 2);
  assert.equal(h.commits[1].body, "@antigravity machine:srv-demo model:gemini-4-neon 补充说明");
});

test("ChannelBlockSession non-shortcut flush preserves unlanded live edits even when commitBlock returns a normalized persistedBody", async () => {
  const h = createHarness({
    initialBody: "@antigravity machine:srv-demo model:opus old text",
    initialVersion: 2,
    onCommit: async (input) => ({
      entityVersion: 3,
      editedAt: "2026-12-06T12:00:00.000Z",
      body: `${input.body} (server note)`,
    }),
  });
  const peer = makeYjsPeer("c-hold", { id: "u-hold", label: "Daniel" });
  await h.join(peer);
  try {
    const update = peer.mutate((_doc, frag) => {
      const node = frag.get(0).get(0);
      const next = node.toString().replace("model:opus", "model:sonnet") + " + new prose";
      node.delete(0, node.length);
      node.insert(0, next);
    });
    await h.session.receive(peer.id, update);
    await h.session.flush({ reason: "pause" });
    assert.match(h.session.currentMarkdown(), /model:sonnet/);
    assert.match(h.session.currentMarkdown(), /\+ new prose/);
    assert.match(h.session.currentMarkdown(), /\(server note\)/);
  } finally {
    await h.session.disconnect(peer.id);
    peer.destroy();
  }
});

test("ChannelBlockDoHost sync updates or clears dormant persisted snapshot with zero sockets so stale text cannot revive", async () => {
  const seedDoc = new Y.Doc();
  updateYFragment(seedDoc, seedDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), markdownToPageDoc("旧消息"), {
    mapping: new Map(),
    isOMark: new Map(),
  });
  const fixture = createDoHostFixture({
    channelId: "chan-dormant",
    blockId: "blk-dormant",
    connected: false,
    persistedState: {
      update: Y.encodeStateAsUpdate(seedDoc),
      committedBody: "旧消息",
      entityVersion: 1,
      dirty: false,
    },
  });
  const response = await fixture.host.onRequest(new Request("https://do.internal/internal/channel-block/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      channelId: "chan-dormant",
      blockId: "blk-dormant",
      entityVersion: 2,
      body: "新消息",
      authorLabel: "Daniel",
      authorId: "u-daniel",
    }),
  }));
  assert.equal(response.status, 200);
  const json = await response.json();
  assert.equal(json.applied, true);
  assert.equal(json.body, "新消息");
  const persisted = fixture.storageMap.get("channelBlockState");
  assert.ok(persisted, "dormant DO preserves compacted CRDT snapshot across hibernation");
  assert.equal(persisted.committedBody, "新消息", "dormant CRDT snapshot advances to latest external body so stale text cannot revive");
  assert.equal(persisted.entityVersion, 2);
  assert.equal(persisted.dirty, false);
  seedDoc.destroy();
});

test("ChannelBlockSession never flushes unresolved client attachment UUIDs and reconciles them cleanly on external HTTP commit", async () => {
  const initialBody = "本频道此前规划的所有整改项至此已全部闭环。";
  const uploadUuid = "869b08e2-87b2-408e-a70b-5396cfe21b0e";
  const h = createHarness({ initialBody, initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-img", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // 1) User pastes an image into an Agent's block -> Y.Doc receives temporary/uploaded UUID.
    const withUuid = `${initialBody}\n\n![image.png](attachment:${uploadUuid})`;
    const pasteUpdate = daniel.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withUuid), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(daniel.id, pasteUpdate);
    assert.equal(h.session.hasPendingEdits, true);
    assert.equal(
      h.session.shouldDeferIdleFlush(),
      true,
      "idle alarm must defer flushing while an unresolved client attachment UUID is in the Y.Doc",
    );

    // Explicit flush while unresolved UUID is present must also skip instead of writing raw UUID to Postgres.
    const skippedFlush = await h.session.flush({ reason: "pause" });
    assert.equal(skippedFlush, null);
    assert.equal(h.commits.length, 0);

    // 2) User keeps typing while HTTP PATCH is in flight; HTTP PATCH lands canonical `attachment:1`.
    const withTyping = `${withUuid}\n\n这个一直在文档末尾，其实还是违背了设计`;
    const typeUpdate = daniel.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withTyping), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(daniel.id, typeUpdate);

    const synced = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: `${initialBody}\n\n![image.png](attachment:1)`,
      authorLabel: "Daniel",
      authorId: "u-daniel",
    });
    assert.equal(synced.applied, true);
    assert.equal(synced.hadConflict, false);
    const expectedMerged = `${initialBody}\n\n![image.png](attachment:1)\n\n这个一直在文档末尾，其实还是违背了设计`;
    assert.equal(synced.body, expectedMerged);
    assert.equal(h.session.currentMarkdown(), expectedMerged);
    assert.equal(readClientMarkdown(daniel.doc), expectedMerged);
    assert.equal(h.session.currentMarkdown().includes("Concurrent edit"), false);
    assert.equal(h.session.currentMarkdown().includes(uploadUuid), false);

    // 3) Now that the UUID was reconciled to `attachment:1`, the trailing prose flushes cleanly.
    assert.equal(h.session.shouldDeferIdleFlush(), false);
    await h.session.flush({ reason: "pause" });
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body, expectedMerged);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }

  // 4) Blur/close race: user pastes image and immediately closes editor while HTTP PATCH is in flight.
  //    Socket disconnect must NOT flush raw `attachment:<uuid>` to PostgreSQL.
  const h2 = createHarness({ initialBody, initialVersion: 1 });
  const danielBlur = makeYjsPeer("c-daniel-blur", { id: "u-daniel", label: "Daniel" });
  await h2.join(danielBlur);
  const blurUpdate = danielBlur.mutate((doc, frag) => {
    updateYFragment(doc, frag, markdownToPageDoc(`${initialBody}\n\n![image.png](attachment:${uploadUuid})`), {
      mapping: new Map(),
      isOMark: new Map(),
    });
  });
  await h2.session.receive(danielBlur.id, blurUpdate);
  await h2.session.disconnect(danielBlur.id);
  h2.peers.delete(danielBlur.id);
  danielBlur.destroy();
  assert.equal(h2.commits.length, 0, "disconnect must never persist unresolved client attachment UUIDs");

  // 5) Literal attachment examples inside code fences or inline code never block flushing.
  const h3 = createHarness({ initialBody: "Docs", initialVersion: 1 });
  const docsPeer = makeYjsPeer("c-docs", { id: "u-daniel", label: "Daniel" });
  await h3.join(docsPeer);
  try {
    const withCodeExample = "Docs\n\nUse `![example.png](attachment:tmp-1)` in code.";
    const codeUpdate = docsPeer.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withCodeExample), { mapping: new Map(), isOMark: new Map() });
    });
    await h3.session.receive(docsPeer.id, codeUpdate);
    assert.equal(h3.session.shouldDeferIdleFlush(), false);
    await h3.session.flush({ reason: "pause" });
    assert.equal(h3.commits.length, 1);
    assert.equal(h3.commits[0].body, withCodeExample);
  } finally {
    await h3.session.disconnect(docsPeer.id);
    h3.peers.delete(docsPeer.id);
    docsPeer.destroy();
  }
});

test("ChannelBlockSession.submitExternalEdit single-writer path serializes behind flush, merges cleanly with zero conflict markers, and handles idle/active editors", async () => {
  const h = createHarness({ initialBody: "Paragraph A original\n\nParagraph B", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // 1) Parked cursor (clean session): external Agent edit lands cleanly in Y.Doc.
    const parkedReceipt = await h.session.submitExternalEdit({
      incomingBody: "Paragraph A original\n\nParagraph B refined by Agent",
      baseBody: "Paragraph A original\n\nParagraph B",
      authorLabel: "claude:1",
      commitExternal: async (convergedBody) => ({
        entityVersion: 2,
        body: convergedBody,
        editedAt: "2026-12-07T08:30:00.000Z",
      }),
    });
    assert.equal(parkedReceipt.body, "Paragraph A original\n\nParagraph B refined by Agent");
    assert.equal(h.session.currentMarkdown(), "Paragraph A original\n\nParagraph B refined by Agent");
    assert.equal(readClientMarkdown(daniel.doc), "Paragraph A original\n\nParagraph B refined by Agent");

    // 2) Active dirty human typing in Paragraph A + overlapping Agent edit in Paragraph A & B:
    //    Non-overlapping Paragraph B change lands, human's live typing in Paragraph A stays intact,
    //    and ZERO conflict markers are ever injected!
    const typing = replacePeerMarkdown(daniel, "Paragraph A edited by Daniel\n\nParagraph B refined by Agent");
    await h.session.receive(daniel.id, typing);
    assert.equal(h.session.hasPendingEdits, true);

    const activeReceipt = await h.session.submitExternalEdit({
      incomingBody: "Paragraph A rewritten by Agent\n\nParagraph B finalized by Agent",
      baseBody: "Paragraph A original\n\nParagraph B refined by Agent",
      authorLabel: "claude:1",
      commitExternal: async (convergedBody) => ({
        entityVersion: 3,
        body: convergedBody,
        editedAt: "2026-12-07T08:31:00.000Z",
      }),
    });
    assert.equal(activeReceipt.body, "Paragraph A edited by Daniel\n\nParagraph B finalized by Agent");
    assert.equal(activeReceipt.body.includes("Concurrent edit"), false);
    assert.equal(h.session.currentMarkdown(), "Paragraph A edited by Daniel\n\nParagraph B finalized by Agent");
    assert.equal(readClientMarkdown(daniel.doc), "Paragraph A edited by Daniel\n\nParagraph B finalized by Agent");
    assert.equal(daniel.notices.at(-1)?.type, "external_sync");
    assert.equal(daniel.notices.at(-1)?.hadConflict, false);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }

  // 3) ChannelBlockDoHost /internal/channel-block/submit-edit fast-paths with { handled: false } when no live sockets exist.
  const dormantFixture = createDoHostFixture({
    channelId: "chan-fastpath",
    blockId: "blk-fastpath",
    connected: false,
  });
  const fastRes = await dormantFixture.host.onRequest(new Request("https://do.internal/internal/channel-block/submit-edit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      channelId: "chan-fastpath",
      blockId: "blk-fastpath",
      authorLabel: "claude:1",
      command: { body: "Updated externally" },
    }),
  }));
  assert.equal(fastRes.status, 200);
  const fastJson = await fastRes.json();
  assert.deepEqual(fastJson, { handled: false, reason: "no_live_editors" });
});

test("ChannelBlockSession.submitExternalEdit never lets a stale same-author REST PATCH truncate newer live Yjs typing", async () => {
  const h = createHarness({ initialBody: "Initial note", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-sole", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // Daniel types a full sentence over Yjs while an earlier REST PATCH carrying only the prefix is still in flight.
    const fullLiveSentence = "Initial note — channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3 full follow-up typed after pause";
    await h.session.receive(daniel.id, replacePeerMarkdown(daniel, fullLiveSentence));
    assert.equal(h.session.hasPendingEdits, true);

    const receipt = await h.session.submitExternalEdit({
      incomingBody: "Initial note — channel:2493668a-86ef-5d07-6422-a5ecd9cbc2b3",
      baseBody: "Initial note",
      authorLabel: "Daniel",
      authorId: "u-daniel",
      commitExternal: async (convergedBody) => ({
        entityVersion: 2,
        body: convergedBody,
        editedAt: "2026-12-07T11:32:45.000Z",
      }),
    });

    assert.equal(receipt.body, fullLiveSentence);
    assert.equal(readClientMarkdown(daniel.doc), fullLiveSentence);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession.applyExternalEdit preserves a connected human's pending empty paragraph", async () => {
  const h = createHarness({ initialBody: "Line one", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-empty-line", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    // Human hits Enter at end of block and pauses before typing/dictating.
    const enterUpdate = daniel.mutate((_doc, frag) => {
      frag.insert(frag.length, [new Y.XmlElement("paragraph")]);
    });
    await h.session.receive(daniel.id, enterUpdate);

    const outcome = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: "Line one updated by agent",
      authorLabel: "claude:1",
    });
    assert.equal(outcome.applied, true);

    const liveDoc = yXmlFragmentToProseMirrorRootNode(daniel.fragment, pageSchema);
    assert.equal(liveDoc.childCount, 2, "human's waiting blank paragraph must not be swallowed");
    assert.equal(liveDoc.child(0).textContent, "Line one updated by agent");
    assert.equal(liveDoc.child(1).content.size, 0);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockSession.ensureLoaded hydrates directly from prefetchedHead without duplicate loadBlock PG reads", async () => {
  let loadBlockCalls = 0;
  const session = new ChannelBlockSession({
    channelId: "ch-prefetch",
    blockId: "blk-prefetch",
    loadBlock: async () => {
      loadBlockCalls += 1;
      return { body: "Should not be called", entityVersion: 99 };
    },
    commitBlock: async ({ body }) => ({
      entityVersion: 5,
      editedAt: "2026-12-07T21:30:00.000Z",
      body,
    }),
    send: () => {},
    broadcast: () => {},
    close: () => {},
  });
  try {
    await session.ensureLoaded(
      { id: "u-daniel", label: "Daniel" },
      null,
      { body: "Prefetched authoritative body", entityVersion: 4 },
    );
    assert.equal(loadBlockCalls, 0, "prefetchedHead must eliminate the duplicate Postgres read");
    assert.equal(session.currentMarkdown(), "Prefetched authoritative body");
    assert.equal(session.currentEntityVersion, 4);
  } finally {
    session.hibernate();
  }
});

test("ChannelBlockSession emptying a block stays quiet on pause/idle and tombstones unidirectionally on blur/disconnect", async () => {
  const h = createHarness({
    initialBody: "这是 Stripe Payment Links 的产品介绍 @antigravity",
    initialVersion: 1,
    onTombstone: async () => {},
  });
  const daniel = makeYjsPeer("c-daniel-del", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);

  try {
    // 1. User clears the entire Agent block (including an @mention).
    const clearUpdate = daniel.mutate((_doc, frag) => {
      frag.delete(0, frag.length);
      frag.insert(0, [new Y.XmlElement("paragraph")]);
    });
    await h.session.receive(daniel.id, clearUpdate);
    assert.equal(h.session.currentMarkdown(), "");
    assert.equal(h.session.hasPendingEdits, true);

    // 2. While still editing, pause & idle defer silently without error notices or premature deletion.
    assert.equal(h.session.shouldDeferIdleFlush(), true);
    assert.equal(h.session.shouldDeferIdleFlush({ allowTombstoneEmpty: true }), false);
    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    assert.equal(h.tombstones.length, 0);
    assert.equal(h.commits.length, 0);
    assert.equal(daniel.notices.filter((n) => n.type === "error").length, 0);

    // 3. Explicit blur flushes empty Y.Doc with shared commandId + expectedEntityVersion -> single-writer DO tombstones in PG, broadcasts `closed`, clears DO storage.
    await h.session.receive(daniel.id, encodeFlushFrame({
      reason: "blur",
      commandId: "op-cursor-del-1",
      expectedEntityVersion: 1,
    }));
    assert.equal(h.commits.length, 0, "empty block must tombstone rather than commit blank body");
    assert.equal(h.tombstones.length, 1);
    assert.equal(h.tombstones[0].principal.id, "u-daniel");
    assert.equal(h.tombstones[0].reason, "recalled");
    assert.equal(h.tombstones[0].commandId, "op-cursor-del-1");
    assert.equal(h.tombstones[0].expectedEntityVersion, 1);
    assert.equal(daniel.notices.at(-1)?.type, "closed");
    assert.equal(daniel.notices.at(-1)?.reason, "recalled");
    assert.equal(daniel.closed?.code, 1000);
    assert.equal(h.session.loaded, false);
    assert.equal(h.clearCount, 1);
    assert.equal(h.persisted, null);
  } finally {
    daniel.destroy();
  }
});

test("ChannelBlockSession rejects stale expectedEntityVersion empty-block delete when a concurrent edit already advanced version", async () => {
  const h = createHarness({
    initialBody: "Cursor reply v1",
    initialVersion: 1,
    onTombstone: async () => {},
  });
  const alice = makeYjsPeer("c-alice-stale", { id: "u-alice", label: "Alice" });
  await h.join(alice);

  try {
    // Collaborator B commits v2 before Alice's stale v1 empty-delete flush arrives.
    const ext = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: "Cursor reply edited by B",
      authorLabel: "Bob",
    });
    assert.equal(ext.applied, true);
    assert.equal(h.session.currentEntityVersion, 2);

    const clearUpdate = alice.mutate((_doc, frag) => {
      frag.delete(0, frag.length);
      frag.insert(0, [new Y.XmlElement("paragraph")]);
    });
    await h.session.receive(alice.id, clearUpdate);
    await h.session.receive(alice.id, encodeFlushFrame({
      reason: "blur",
      commandId: "op-stale-v1",
      expectedEntityVersion: 1,
    }));

    assert.equal(h.tombstones.length, 0, "stale v1 delete must not tombstone v2 block");
    assert.equal(alice.notices.at(-1)?.type, "error");
    assert.equal(alice.notices.at(-1)?.code, "message_version_conflict");
    assert.equal(h.session.currentMarkdown(), "Cursor reply edited by B");
    assert.equal(readClientMarkdown(alice.doc), "Cursor reply edited by B");
    assert.equal(h.session.hasPendingEdits, false);
  } finally {
    await h.session.disconnect(alice.id);
    h.peers.delete(alice.id);
    alice.destroy();
  }
});

async function joinClearAndBlurEmptyBlock(h, peer) {
  await h.join(peer);
  const clearUpdate = peer.mutate((_doc, frag) => {
    frag.delete(0, frag.length);
    frag.insert(0, [new Y.XmlElement("paragraph")]);
  });
  await h.session.receive(peer.id, clearUpdate);
  await h.session.receive(peer.id, encodeFlushFrame({ reason: "blur" }));
}

test("ChannelBlockSession rolls back empty Y.Doc to committedBody when tombstoneBlock is rejected (zero split-brain)", async () => {
  const originalBody = "Protected block content";
  const h = createHarness({
    initialBody: originalBody,
    initialVersion: 1,
    onTombstone: async () => {
      throw Object.assign(new Error("Forbidden"), { code: "forbidden", status: 403 });
    },
  });
  const user = makeYjsPeer("c-user-reject", { id: "u-viewer", label: "Viewer" });

  try {
    await joinClearAndBlurEmptyBlock(h, user);

    assert.equal(user.notices.at(-1)?.type, "error");
    assert.equal(user.notices.at(-1)?.code, "forbidden");
    assert.equal(h.session.currentMarkdown(), originalBody, "DO memory must revert to committedBody on tombstone error");
    assert.equal(readClientMarkdown(user.doc), originalBody, "peer Y.Doc must receive rollback so memory and PG match");
    assert.equal(h.session.hasPendingEdits, false);
    assert.equal(h.persisted?.dirty, false);
  } finally {
    await h.session.disconnect(user.id);
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockSession preserves emptied Y.Doc across transient 503 tombstone failure and settles on retry after hibernation", async () => {
  const originalBody = "Draft block being deleted during outage";
  let tombstoneAttempts = 0;
  const h = createHarness({
    initialBody: originalBody,
    initialVersion: 1,
    onTombstone: async () => {
      tombstoneAttempts += 1;
      if (tombstoneAttempts === 1) {
        throw Object.assign(new Error("Database temporarily unavailable"), {
          code: "postgres_unavailable",
          status: 503,
        });
      }
    },
  });
  const user = makeYjsPeer("c-user-503-tomb", { id: "u-daniel", label: "Daniel" });

  try {
    await joinClearAndBlurEmptyBlock(h, user);

    assert.equal(tombstoneAttempts, 1);
    assert.equal(user.notices.at(-1)?.type, "error");
    assert.equal(user.notices.at(-1)?.code, "postgres_unavailable");
    assert.equal(h.session.lastFlushOutcome, "transient_error");
    assert.equal(h.session.currentMarkdown(), "", "transient 503 must NEVER roll back emptied Y.Doc to old committedBody");
    assert.equal(readClientMarkdown(user.doc), "", "peer Y.Doc must stay empty on transient 503");
    assert.equal(h.session.hasPendingEdits, true, "dirty flag must remain true so alarm/disconnect retries");
    assert.equal(h.persisted?.dirty, true, "persisted DO snapshot must preserve pending empty deletion across hibernation");

    // Simulate DO hibernation + reload + retry flush once PG recovers.
    const persistedDuringOutage = h.persisted;
    h.session.hibernate();
    await h.session.ensureLoaded(user.principal, persistedDuringOutage);
    h.session.connect({ id: user.id, principal: user.principal, canEdit: true }, { resumed: true });
    await h.session.flush({ reason: "disconnect" });

    assert.equal(tombstoneAttempts, 2, "retry after hibernation must invoke tombstoneBlock again");
    assert.equal(h.session.lastFlushOutcome, "committed");
    assert.equal(h.tombstones.length, 1, "second attempt succeeds and records the single committed tombstone");
  } finally {
    await h.session.disconnect(user.id);
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockSession recovers pre-upgrade pending diffs on resume or disconnect", async () => {
  const h = createHarness({ initialBody: "Initial spec", initialVersion: 1 });
  const daniel = makeYjsPeer("c-daniel-hib", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);

  try {
    const editFrame = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, "\n\n我想知道有没有一些例子可以验收？");
    });
    await h.session.receive(daniel.id, editFrame);
    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    assert.equal(h.commits.length, 1);
    assert.equal(h.session.hasPendingEdits, false);
    assert.equal(h.session.hasUnnotifiedCommit, false);
    assert.equal(h.persisted?.lastNotifiedBody, h.commits[0].body);
    const persistedBeforeHibernate = { ...h.persisted, unnotifiedCommit: true, lastNotifiedBody: "Initial spec" };
    h.session.hibernate();
    await h.session.ensureLoaded(daniel.principal, persistedBeforeHibernate);
    h.session.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });
    assert.equal(h.session.hasUnnotifiedCommit, true, "rehydrated DO must retain unnotifiedCommit across hibernation");

    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    assert.equal(h.commits.length, 2, "settle flush after hibernation must NOT be skipped");
    assert.equal(h.commits[1].diffPreviousBody, "Initial spec");
    assert.equal(h.session.hasUnnotifiedCommit, false);
    assert.equal(h.persisted?.unnotifiedCommit, false);

    // Older snapshots have only the baseline, without a separate pending bit.
    const edit2 = daniel.mutate((_doc, frag) => {
      const text = frag.get(0).get(0);
      text.insert(text.length, " 补充一个问题");
    });
    await h.session.receive(daniel.id, edit2);
    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    assert.equal(h.commits.length, 3);
    const { unnotifiedCommit: _legacyOmitted, ...legacyPersisted } = h.persisted;
    h.session.hibernate();
    await h.session.ensureLoaded(daniel.principal, { ...legacyPersisted, lastNotifiedBody: h.commits[1].body });
    h.session.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });
    assert.equal(h.session.hasUnnotifiedCommit, true, "lastNotifiedBody !== committedBody must recover unnotifiedCommit");

    await h.session.disconnect(daniel.id);
    assert.equal(h.commits.length, 4, "last-client disconnect after silent save must still wake Agents");
    assert.equal(h.commits[3].diffPreviousBody, "Initial spec\n\n我想知道有没有一些例子可以验收？");
    assert.equal(h.persisted?.unnotifiedCommit, false);
  } finally {
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("ChannelBlockDoHost recovers a legacy pending diff on a fixed deadline despite cursor traffic", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-unnotified-alarm",
    blockId: "blk-unnotified-alarm",
    initialBody: "Initial note 后续提问",
    lastNotifiedBody: "Initial note",
  });
  const { host, attachment, fakeSocket } = fixture;

  const commits = [];
  let version = 1;
  const readySession = await host["ready"](attachment.principal);
  assert.ok(readySession);
  readySession["ports"].commitBlock = async (input) => {
    commits.push(input);
    version += 1;
    return { entityVersion: version, editedAt: "2026-12-10T22:30:00.000Z", body: input.body };
  };

  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    const initial = peer.setAwareness({ cursor: { anchor: 1, head: 1 } });
    await host.onSocketMessage(fakeSocket, initial.buffer.slice(initial.byteOffset, initial.byteOffset + initial.byteLength));
    assert.equal(commits.length, 0);
    assert.equal(fixture.scheduledAlarm, fakeNow + CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS);

    // Cursor traffic from another viewer must not keep postponing the final wake.
    const deadline = fixture.scheduledAlarm;
    fakeNow += 2_000;
    const awareness = peer.setAwareness({ cursor: { anchor: 2, head: 2 } });
    await host.onSocketMessage(fakeSocket, awareness.buffer.slice(awareness.byteOffset, awareness.byteOffset + awareness.byteLength));
    assert.equal(fixture.scheduledAlarm, deadline);

    fakeNow = deadline;
    await host.onAlarm();
    assert.equal(commits.length, 1);
    assert.equal(commits[0].diffPreviousBody, "Initial note");
  } finally {
    peer.destroy();
  }
});

test("Phase 2 ChannelBlockSession forwards recoveryOpIds on FLUSH and broadcasts authoritative settledRecoveryOpIds on committed", async () => {
  const h = createHarness({ initialBody: "abef", initialVersion: 1 });
  const originalCommit = h.session["ports"].commitBlock;
  h.session["ports"].commitBlock = async (input) => {
    const base = await originalCommit(input);
    return {
      ...base,
      ...(input.recoveryOpIds?.length ? { settledRecoveryOpIds: [...input.recoveryOpIds] } : {}),
    };
  };
  const daniel = makeYjsPeer("c-rec", { id: "u-rec", label: "Daniel" });
  await h.join(daniel);
  try {
    await h.session.receive(daniel.id, replacePeerMarkdown(daniel, "ab字ef"));
    await h.session.receive(
      daniel.id,
      encodeFlushFrame({ reason: "blur", recoveryOpIds: ["orph-1", "orph-2"] }),
    );
    assert.equal(h.commits.length, 1);
    assert.deepEqual(h.commits[0].recoveryOpIds, ["orph-1", "orph-2"]);
    const committedNotice = [...daniel.notices].reverse().find((n) => n.type === "committed");
    assert.ok(committedNotice);
    assert.deepEqual(committedNotice.settledRecoveryOpIds, ["orph-1", "orph-2"]);
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("external edits preserve pending human diffs from older snapshots", async () => {
  const h = createHarness({ initialBody: "@antigravity 修一下", initialVersion: 1 });
  const daniel = makeYjsPeer("c-silent-ext", { id: "u-daniel", label: "Daniel" });
  await h.join(daniel);
  try {
    await h.session.receive(daniel.id, replacePeerMarkdown(daniel, "@antigravity 修一下 补充说明"));
    await h.session.receive(daniel.id, encodeFlushFrame({ reason: "pause" }));
    const legacy = { ...h.persisted, unnotifiedCommit: true, lastNotifiedBody: "@antigravity 修一下" };
    h.session.hibernate();
    await h.session.ensureLoaded(daniel.principal, legacy);
    h.session.connect({ id: daniel.id, principal: daniel.principal, canEdit: true }, { resumed: true });
    assert.equal(h.session.hasUnnotifiedCommit, true);
    await h.session.applyExternalEdit({
      entityVersion: 3,
      body: "@antigravity:2 machine:srv1 修一下 补充说明",
      authorLabel: "system",
    });
    assert.equal(h.session.hasUnnotifiedCommit, true, "silent backfill must keep human unnotifiedCommit armed");
  } finally {
    await h.session.disconnect(daniel.id);
    h.peers.delete(daniel.id);
    daniel.destroy();
  }
});

test("Phase 2 ChannelBlockDoHost self-reloads dormant dirty state on 0-socket onAlarm and retries on transient PG failure", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-alarm-retry",
    blockId: "blk-alarm-retry",
    initialBody: "Start",
    lastNotifiedBody: "Start",
  });
  const { host, attachment, fakeSocket } = fixture;
  const readySession = await host["ready"](attachment.principal);
  assert.ok(readySession);

  let attempts = 0;
  let version = 1;
  readySession["ports"].commitBlock = async (input) => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error("transient_pg_unavailable");
    }
    version += 1;
    return { entityVersion: version, editedAt: "2026-12-11T03:30:00.000Z", body: input.body };
  };

  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    const edit = replacePeerMarkdown(peer, "Start + unsaved typing");
    await host.onSocketMessage(fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    assert.equal(readySession.hasPendingEdits, true);

    // Simulate 0 sockets + in-memory hibernation while dirty snapshot sits in DO storage.
    fixture.setConnected(false);
    readySession.hibernate();
    assert.equal(readySession.loaded, false);

    // First alarm tick self-reloads persisted dirty snapshot; commitBlock fails once -> alarm MUST stay armed!
    fakeNow += 3_000;
    await host.onAlarm();
    assert.equal(attempts, 1);
    assert.equal(readySession.hasPendingEdits, true);
    assert.equal(
      fixture.scheduledAlarm,
      fakeNow + CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS,
      "transient flush failure must reschedule retry alarm instead of hibernating/dropping edits",
    );

    // Second alarm tick succeeds -> edits persisted, cleanly hibernates, alarm cleared!
    fakeNow += CHANNEL_BLOCK_UNNOTIFIED_SETTLE_MS;
    await host.onAlarm();
    assert.equal(attempts, 2);
    assert.equal(readySession.loaded, false);
    assert.equal(fixture.scheduledAlarm, null);
  } finally {
    peer.destroy();
  }
});

function createSettledOpRejectHandler(settledOps, getBody, setBody, onCall) {
  return async (input) => {
    onCall?.(input);
    const dupes = (input.recoveryOpIds ?? []).filter((id) => settledOps.has(id));
    if (dupes.length > 0) {
      throw Object.assign(new Error("Recovery operation was already settled"), {
        code: "recovery_op_already_settled",
        status: 409,
        details: { settledRecoveryOpIds: dupes, currentBody: getBody() },
      });
    }
    setBody(input.body);
    return { entityVersion: 3, editedAt: "2026-12-11T04:40:00.000Z", body: input.body };
  };
}

test("Phase 2 (#117): CRDT 409 recovery_op_already_settled + immediate disconnect never bypasses opId dedup, and transient failure preserves recoveryOpIds across alarm", async () => {
  // 1) Authoritative body is "a字bc"; client flushes "a字字bc" with settled recoveryOpId -> 409 -> immediate disconnect.
  const settledOps = new Set(["orph-1"]);
  let authoritativeBody = "a字bc";
  let commitAttempts = 0;
  const h = createHarness({
    initialBody: authoritativeBody,
    initialVersion: 2,
    onCommit: createSettledOpRejectHandler(
      settledOps,
      () => authoritativeBody,
      (next) => { authoritativeBody = next; },
      () => { commitAttempts += 1; },
    ),
  });
  const peer = makeYjsPeer("c-dup-disc", { id: "u-daniel", label: "Daniel" });
  await h.join(peer);
  await h.session.receive(peer.id, replacePeerMarkdown(peer, "a字字bc"));
  await h.session.receive(
    peer.id,
    encodeFlushFrame({ reason: "blur", recoveryOpIds: ["orph-1"] }),
  );
  // Immediately disconnect last client after 409!
  await h.session.disconnect(peer.id);
  h.peers.delete(peer.id);
  peer.destroy();

  assert.equal(commitAttempts, 1, "immediate disconnect after 409 must NOT re-submit rejected duplicate with empty recoveryOpIds");
  assert.equal(authoritativeBody, "a字bc", "authoritative body must remain a字bc, never a字字bc");
  const errNotice = [...peer.notices].reverse().find((n) => n.type === "error");
  assert.equal(errNotice?.code, "recovery_op_already_settled");
  assert.deepEqual(errNotice?.settledRecoveryOpIds, ["orph-1"]);
  assert.equal(errNotice?.rejectedIncomingBody, "a字字bc");
  assert.equal(errNotice?.currentBody, "a字bc");

  // 2) Transient 503 failure keeps pendingRecoveryOpIds in persisted DO snapshot so disconnect/alarm retry STILL carries them!
  const retryInputs = [];
  let retryAttempt = 0;
  const hRetry = createHarness({
    initialBody: "a字bc",
    initialVersion: 2,
    onCommit: async (input) => {
      retryInputs.push(input);
      retryAttempt += 1;
      if (retryAttempt === 1) {
        throw Object.assign(new Error("postgres_unavailable"), { code: "postgres_unavailable", status: 503 });
      }
      throw Object.assign(new Error("Recovery operation was already settled"), {
        code: "recovery_op_already_settled",
        status: 409,
        details: { settledRecoveryOpIds: ["orph-1"], currentBody: "a字bc" },
      });
    },
  });
  const peer2 = makeYjsPeer("c-503-disc", { id: "u-daniel", label: "Daniel" });
  await hRetry.join(peer2);
  await hRetry.session.receive(peer2.id, replacePeerMarkdown(peer2, "a字字bc"));
  await hRetry.session.receive(
    peer2.id,
    encodeFlushFrame({ reason: "pause", recoveryOpIds: ["orph-1"] }),
  );
  assert.deepEqual(hRetry.persisted?.pendingFlushRecoveryOps, {
    body: "a字字bc",
    opIds: ["orph-1"],
  });
  // Simulate DO hibernation + reload + disconnect flush: recoveryOpIds MUST survive and still be sent!
  const snap = hRetry.persisted;
  hRetry.session.hibernate();
  await hRetry.session.ensureLoaded(peer2.principal, snap);
  hRetry.session.connect({ id: peer2.id, principal: peer2.principal, canEdit: true }, { resumed: true });
  await hRetry.session.disconnect(peer2.id);
  peer2.destroy();
  assert.equal(retryInputs.length, 2);
  assert.deepEqual(retryInputs[1].recoveryOpIds, ["orph-1"], "disconnect retry after hibernation must still carry pendingFlushRecoveryOps");
});

function findCharIdAt(textNode, charIndex) {
  let cur = textNode._start;
  let offset = 0;
  while (cur) {
    if (!cur.deleted && cur.countable) {
      if (charIndex >= offset && charIndex < offset + cur.length) {
        return [cur.id.client, cur.id.clock + (charIndex - offset), 1];
      }
      offset += cur.length;
    }
    cur = cur.right;
  }
  throw new Error(`char index ${charIndex} not found`);
}

function serializeXmlTextRunsWithFormat(ytext) {
  const out = [];
  for (let cur = ytext._start; cur; cur = cur.right) {
    const orig = cur.origin ? [cur.origin.client, cur.origin.clock] : null;
    const rOrig = cur.rightOrigin ? [cur.rightOrigin.client, cur.rightOrigin.clock] : null;
    if (!cur.deleted && !cur.countable && typeof cur.content?.key === "string") {
      out.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig, [cur.content.key, cur.content.value]]);
    } else if (!cur.deleted && cur.countable && typeof cur.content?.str === "string" && cur.length > 0) {
      out.push([cur.content.str, null, cur.id.client, cur.id.clock, null, null, orig, rOrig]);
    } else if (cur.length > 0) {
      out.push(["", null, cur.id.client, cur.id.clock, null, cur.length, orig, rOrig]);
    }
  }
  return out;
}

function serializeElAttrHistory(el) {
  const out = {};
  for (const [k, head] of el._map?.entries() ?? []) {
    const chain = [];
    for (let cur = head; cur; cur = cur.left ?? null) {
      const hasVal = !cur.deleted && Array.isArray(cur.content?.arr) && cur.content.arr.length > 0;
      chain.push([
        cur.id.client, cur.id.clock, cur.deleted,
        hasVal ? cur.content.arr[cur.content.arr.length - 1] : null,
        cur.origin ? [cur.origin.client, cur.origin.clock] : null,
        cur.rightOrigin ? [cur.rightOrigin.client, cur.rightOrigin.clock] : null,
      ]);
    }
    out[k] = chain.reverse();
  }
  return out;
}

async function withTwoPeers({ initialBody = "abc", clientA, clientB, onTombstone } = {}, fn) {
  const commits = [];
  const tombstones = [];
  const h = createHarness({
    initialBody,
    initialVersion: 1,
    onCommit: echoCommitReceipt(commits, 2),
    ...(onTombstone ? { onTombstone: async (input) => { tombstones.push(input); await onTombstone(input); } } : {}),
  });
  const winA = makeYjsPeer("c-win-a", DANIEL, { clientID: clientA });
  const winB = makeYjsPeer("c-win-b", DANIEL, { clientID: clientB });
  try {
    await h.join(winA);
    await h.join(winB);
    return await fn({ h, winA, winB, commits, tombstones });
  } finally {
    winA.destroy();
    winB.destroy();
  }
}

async function runRevokedFrameCase({
  label, initialBody = "abc", opId, mutateB, verifyPeer,
  expectedBody = initialBody, expectedCommits = 0, clientA, clientB, mutateA, expectedAfterA,
  checkNoBlankOrXyz = false, withTombstoneGuard = false,
}) {
  let tombstones = 0;
  await withTwoPeers({
    initialBody, clientA, clientB,
    ...(withTombstoneGuard ? { onTombstone: async () => { tombstones += 1; } } : {}),
  }, async ({ h, winA, winB, commits }) => {
    const frameB = winB.mutateMulti((doc, frag) => mutateB(doc, frag, opId));
    if (mutateA) {
      await h.session.receive(winA.id, winA.mutate((doc, frag) => mutateA(doc, frag)));
      await h.session.flush({ reason: "blur" });
    }
    await h.session.receive(winA.id, revokeOpFrame(winA, opId));
    const winAFrames = observePeerSyncFrames(winA);
    await h.session.receive(winB.id, frameB);
    assert.equal(h.session.currentMarkdown(), expectedBody, `${label}: server markdown`);
    if (checkNoBlankOrXyz) {
      assert.ok(winAFrames.every((t) => t.trim().length > 0 && !t.includes("xyz")), `${label}: leaked frame ${JSON.stringify(winAFrames)}`);
    }
    verifyPeer?.(winA, winAFrames);
    verifyPeer?.(winB);
    if (withTombstoneGuard) await h.session.receive(winB.id, encodeFlushFrame({ reason: "blur" }));
    await h.session.disconnect(winA.id);
    await h.session.disconnect(winB.id);
    assert.equal(tombstones, 0, `${label}: must never tombstone`);
    if (expectedAfterA !== undefined) {
      assert.equal(commits.length, 2, `${label}: expected 2 commits`);
      assert.equal(commits[0].body, expectedAfterA);
      assert.equal(commits[1].body, expectedBody);
    } else {
      assert.equal(commits.length, expectedCommits, `${label}: commit count`);
      if (expectedCommits > 0) {
        assert.equal(commits[0].body, expectedBody);
        assert.equal(commits[0].recoveryOpIds, undefined);
      }
    }
  });
}

function replaceWithHeadingAndRecord(doc, frag, opId, deletedChildren) {
  doc.transact((tr) => {
    frag.delete(0, frag.length);
    const heading = new Y.XmlElement("heading");
    heading.setAttribute("level", 2);
    const ht = new Y.XmlText();
    ht.insert(0, "xyz");
    heading.insert(0, [ht]);
    frag.insert(0, [heading]);
    setRecoveryAnchor(doc, ht, opId, 0, 3, "xyz", tr, undefined, undefined, undefined, deletedChildren);
  }, "local");
}

function buildParaDeletedChild(p1, doc, maxClock, runs) {
  const p1Id = p1._item.id;
  const t1Id = p1.get(0)._item.id;
  return [[
    p1Id.client, p1Id.clock, doc.clientID, maxClock,
    { t: "el", id: [p1Id.client, p1Id.clock], name: "paragraph", attrs: null, attrMarkIds: null, children: [{ t: "text", id: [t1Id.client, t1Id.clock], runs }] },
  ]];
}

function runTx1AndReplace(doc, frag, opId, tx1Fn, buildRuns) {
  const p1 = frag.get(0);
  const t1 = p1.get(0);
  const base = t1._start.id;
  let tx1Clock = 0;
  doc.transact((tr) => { tx1Clock = tr.beforeState?.get(doc.clientID) ?? 0; tx1Fn(t1); }, "local");
  replaceWithHeadingAndRecord(doc, frag, opId, buildParaDeletedChild(p1, doc, tx1Clock, buildRuns(base, tx1Clock)));
}

test("Phase 2 recovery lifecycle: pre-FLUSH disconnect, 503+undo, partial delete, unicast 409, bold anchor, hibernation, and mid-flight undo", async () => {
  // #118-1: Disconnect before FLUSH still carries atomic recoveryOpId.
  let authBody = "a字bc";
  const commits1 = [];
  const h1 = createHarness({
    initialBody: authBody,
    initialVersion: 2,
    onCommit: createSettledOpRejectHandler(new Set(["orph-1"]), () => authBody, (n) => { authBody = n; }, (i) => commits1.push(i)),
  });
  const peer1 = makeYjsPeer("c-preflush");
  await h1.join(peer1);
  await h1.session.receive(peer1.id, peer1.mutate((doc, frag) => {
    const t = frag.get(0).get(0);
    t.insert(2, "字");
    setRecoveryAnchor(doc, t, "orph-1", 2, 3, "字");
  }));
  await h1.session.disconnect(peer1.id);
  peer1.destroy();
  assert.deepEqual(commits1[0].recoveryOpIds, ["orph-1"]);
  assert.equal(authBody, "a字bc");

  // #118-2: Transient 503 followed by undo + explicit empty recoveryOpIds drops stale opId.
  const commits2 = [];
  const h2 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: async (input) => {
      commits2.push(input);
      if (commits2.length === 1) throw Object.assign(new Error("transient_503"), { code: "postgres_unavailable", status: 503 });
      return { entityVersion: 2, editedAt: "2026-12-11T04:41:00.000Z", body: input.body };
    },
  });
  const peer2 = makeYjsPeer("c-503-undo");
  await h2.join(peer2);
  await h2.session.receive(peer2.id, replacePeerMarkdown(peer2, "a字bc"));
  await h2.session.receive(peer2.id, encodeFlushFrame({ reason: "blur", recoveryOpIds: ["orph-2"] }));
  await h2.session.receive(peer2.id, replacePeerMarkdown(peer2, "abc."));
  await h2.session.receive(peer2.id, encodeFlushFrame({ reason: "blur", recoveryOpIds: [] }));
  await h2.session.disconnect(peer2.id);
  peer2.destroy();
  assert.deepEqual(commits2.map((c) => [c.body, c.recoveryOpIds]), [["a字bc", ["orph-2"]], ["abc.", undefined]]);

  // #121-1 + #123-2: Partial deletion invalidates recovery op even on late FLUSH.
  const commits3 = [];
  const h3 = createHarness({ initialBody: "ab", initialVersion: 1, onCommit: echoCommitReceipt(commits3, 2) });
  const peer3 = makeYjsPeer("c-partial-del");
  await h3.join(peer3);
  await h3.session.receive(peer3.id, peer3.mutate((doc, frag) => {
    const t = frag.get(0).get(0);
    t.insert(1, "你好世界");
    setRecoveryAnchor(doc, t, "orph-part", 1, 5, "你好世界");
  }));
  await h3.session.receive(peer3.id, peer3.mutate((_doc, frag) => frag.get(0).get(0).delete(3, 2)));
  await h3.session.receive(peer3.id, encodeFlushFrame({ reason: "blur", recoveryOpIds: ["orph-part"] }));
  await h3.session.disconnect(peer3.id);
  peer3.destroy();
  assert.deepEqual([commits3.length, commits3[0].body, commits3[0].recoveryOpIds], [1, "a你好b", undefined]);

  // #121-2 + #123-4: 409 error notices unicast strictly to initiator on explicit & idle flush.
  const h4 = createHarness({
    initialBody: "base",
    initialVersion: 1,
    onCommit: async () => { throw Object.assign(new Error("conflict"), { code: "edit_conflict_unmerged", status: 409, details: { currentBody: "base" } }); },
  });
  const winA = makeYjsPeer("c-win-a");
  const winB = makeYjsPeer("c-win-b");
  try {
    await h4.join(winA);
    await h4.join(winB);
    await h4.session.receive(winA.id, replacePeerMarkdown(winA, "winA edit"));
    await h4.session.receive(winA.id, encodeFlushFrame({ reason: "blur" }));
    await h4.session.receive(winA.id, replacePeerMarkdown(winA, "winA edit 2"));
    await h4.session.flush({ reason: "idle" });
    assert.equal(winA.notices.filter((n) => n.type === "error").length, 2);
    assert.equal(winB.notices.filter((n) => n.type === "error").length, 0);
    await h4.session.disconnect(winA.id);
    await h4.session.disconnect(winB.id);
  } finally {
    winA.destroy();
    winB.destroy();
  }

  // #125-1 & #163a: Formatted bold anchor & textless HR structural recovery carry recoveryOpId.
  for (const [label, opId, mutate, expectedBody] of [
    ["bold", "orph-bold", (doc, frag) => { const t = frag.get(0).get(0); t.insert(1, "字", { strong: {} }); setRecoveryAnchor(doc, t, "orph-bold", 1, 2, "字"); }, "a**字**b"],
    ["hr-only", "orph-hr-only", (doc, frag, tr) => {
      frag.delete(0, frag.length);
      frag.insert(0, [new Y.XmlElement("horizontal_rule")]);
      setRecoveryAnchor(doc, null, "orph-hr-only", 0, 0, "", tr);
    }, "---"],
  ]) {
    const commits = [];
    const h = createHarness({ initialBody: "ab", initialVersion: 1, onCommit: echoCommitReceipt(commits, 2) });
    const p = makeYjsPeer(`c-${label}`);
    await h.join(p);
    await h.session.receive(p.id, p.mutate(mutate));
    await h.session.disconnect(p.id);
    p.destroy();
    assert.equal(commits[0].body, expectedBody, label);
    assert.deepEqual(commits[0].recoveryOpIds, [opId], label);
  }

  // #127-1 + #129: Y.Map.delete revokes permanently across hibernation while fresh opId settles.
  const commits6 = [];
  const h6 = createHarness({ initialBody: "ab", initialVersion: 1, onCommit: echoCommitReceipt(commits6, 2) });
  const p6 = makeYjsPeer("c-rev6");
  await h6.join(p6);
  await h6.session.receive(p6.id, p6.mutate((doc, frag) => {
    const t = frag.get(0).get(0);
    t.insert(1, "你好世界");
    setRecoveryAnchor(doc, t, "orph-rev-del", 1, 5, "你好世界");
  }));
  await h6.session.receive(p6.id, p6.mutate((doc, frag) => {
    frag.get(0).get(0).delete(3, 2);
    doc.getMap("xmatrix_recovery_ops").delete("orph-rev-del");
  }));
  await h6.session.receive(p6.id, encodeFlushFrame({ reason: "blur", recoveryOpIds: ["orph-rev-del"] }));
  await h6.session.disconnect(p6.id);
  p6.destroy();
  assert.ok(h6.persisted?.revokedRecoveryOpIds?.includes("orph-rev-del"));
  const h6b = createHarness({ initialBody: "a你好b", initialVersion: 2, onCommit: echoCommitReceipt(commits6, 3) });
  await h6b.session.ensureLoaded(DANIEL, h6.persisted);
  const p6b = makeYjsPeer("c-rev6b");
  await h6b.join(p6b);
  await h6b.session.receive(p6b.id, p6b.mutate((doc, frag) => {
    const t = frag.get(0).get(0);
    t.delete(1, 2);
    t.insert(1, "你好世界");
    setRecoveryAnchor(doc, t, "orph-rev-retry2", 1, 5, "你好世界");
  }));
  await h6b.session.receive(p6b.id, encodeFlushFrame({ reason: "blur", recoveryOpIds: ["orph-rev-del", "orph-rev-retry2"] }));
  await h6b.session.disconnect(p6b.id);
  p6b.destroy();
  assert.deepEqual(commits6.map((c) => [c.body, c.recoveryOpIds]), [["a你好b", undefined], ["a你好世界b", ["orph-rev-retry2"]]]);

  // #131-1: Undo back to committedBody + immediate hibernate/restart commits nothing.
  const commits7 = [];
  const h7 = createHarness({ initialBody: "abc", initialVersion: 1, onCommit: echoCommitReceipt(commits7, 2) });
  const p7 = makeYjsPeer("c-undo-restart");
  await h7.join(p7);
  await h7.session.receive(p7.id, p7.mutate((doc, frag) => {
    const t = frag.get(0).get(0);
    t.insert(1, "字");
    setRecoveryAnchor(doc, t, "orph-undo-restart", 1, 2, "字");
  }));
  await h7.session.receive(p7.id, p7.mutate((doc, frag) => {
    frag.get(0).get(0).delete(1, 1);
    doc.getMap("xmatrix_recovery_ops").set("orph-undo-restart", { revoked: true });
  }));
  assert.equal(h7.persisted?.dirty, false);
  h7.session.hibernate();
  p7.destroy();
  const h7r = createHarness({ initialBody: "abc", initialVersion: 1, onCommit: echoCommitReceipt(commits7, 2) });
  await h7r.session.ensureLoaded(DANIEL, h7.persisted);
  await h7r.session.flush({ reason: "idle" });
  assert.deepEqual([h7r.session.currentMarkdown(), commits7.length], ["abc", 0]);

  // #134-2: Mid-flight undo during in-flight commit stays dirty so disconnect commits undone text.
  const commits9 = [];
  let releaseFirst;
  const started = new Promise((r) => { releaseFirst = r; });
  let unblockFirst;
  const gate = new Promise((r) => { unblockFirst = r; });
  const h9 = createHarness({
    initialBody: "abc",
    initialVersion: 1,
    onCommit: async (input) => {
      commits9.push(input);
      if (commits9.length === 1) { releaseFirst(); await gate; }
      return { entityVersion: 1 + commits9.length, editedAt: "2026-12-11T05:19:00.000Z", body: input.body };
    },
  });
  const p9 = makeYjsPeer("c-inflight-undo");
  try {
    await h9.join(p9);
    await h9.session.receive(p9.id, p9.mutate((_doc, frag) => frag.get(0).get(0).insert(1, "字")));
    const flushing = h9.session.flush({ reason: "pause" });
    await started;
    await h9.session.receive(p9.id, p9.mutate((_doc, frag) => frag.get(0).get(0).delete(1, 1)));
    unblockFirst();
    await flushing;
    assert.equal(h9.session.hasPendingEdits, true);
    await h9.session.disconnect(p9.id);
    assert.deepEqual(commits9.map((c) => c.body), ["a字bc", "abc"]);
  } finally {
    unblockFirst?.();
    p9.destroy();
  }
});

test("Phase 2 revoked frame excision: inline/structural/format/attribute/deleted-child restoration contract table", async () => {
  const replaceInline = (doc, frag, opId, trailing = "") => {
    const t = frag.get(0).get(0);
    t.delete(0, t.length);
    t.insert(0, "xyz");
    setRecoveryAnchor(doc, t, opId, 0, 3, "xyz");
    if (trailing) t.insert(3, trailing);
  };
  const replacePara1 = (doc, frag, opId) => {
    doc.transact((tr) => setRecoveryAnchor(doc, replaceLeadingParagraphWith(frag, 1, "xyz"), opId, 0, 3, "xyz", tr), "local");
  };
  const replaceWholeWithDeletedChild = (doc, frag, opId, itemId, maxClock, runs) => {
    doc.transact((tr) => {
      setRecoveryAnchor(doc, replaceLeadingParagraphWith(frag, frag.length, "xyz"), opId, 0, 3, "xyz", tr, undefined, undefined, undefined, [
        [itemId.client, itemId.clock, doc.clientID, maxClock, { t: "el", name: "paragraph", attrs: null, children: [{ t: "text", runs }] }],
      ]);
    }, "local");
  };

  // #131-2 + #134-1 + #146 + #149 + #152 + #155 + #158 + #161 + #163b + #167 + #170 + #177 + #179
  const cases = [
    {
      label: "134-1-pure-revoked-and-mixed",
      opId: "orph-cross",
      mutateB: (doc, frag, opId) => doc.transact(() => {
        const t = frag.get(0).get(0);
        t.insert(1, "字");
        setRecoveryAnchor(doc, t, opId, 1, 2, "字");
        t.insert(t.length, "!");
      }, "local"),
      expectedBody: "abc!",
      expectedCommits: 1,
    },
    {
      label: "146-typing-inside-revoked-span",
      opId: "orph-inside",
      mutateB: (doc, frag, opId) => doc.transact(() => {
        const t = frag.get(0).get(0);
        t.insert(1, "复原");
        setRecoveryAnchor(doc, t, opId, 1, 3, "复原");
        t.insert(2, "!");
      }, "local"),
      expectedBody: "a!bc",
      expectedCommits: 1,
      verifyPeer: (peer, frames) => {
        assert.equal(peer.fragment.get(0).get(0).toString(), "a!bc");
        if (frames) assert.ok(frames.every((f) => !f.includes("复") && !f.includes("原")));
      },
    },
    { label: "149-inline-replace", opId: "orph-wr-in", mutateB: (d, f, o) => d.transact(() => replaceInline(d, f, o), "local"), expectedBody: "abc", checkNoBlankOrXyz: true, withTombstoneGuard: true },
    { label: "149-para-replace", opId: "orph-wr-p", mutateB: (d, f, o) => d.transact(() => setRecoveryAnchor(d, replaceLeadingParagraphWith(f, f.length, "xyz"), o, 0, 3, "xyz"), "local"), expectedBody: "abc", checkNoBlankOrXyz: true, withTombstoneGuard: true },
    { label: "149-replace-plus-legit", opId: "orph-wr-l", mutateB: (d, f, o) => d.transact(() => replaceInline(d, f, o, "!"), "local"), expectedBody: "abc!", expectedCommits: 1, checkNoBlankOrXyz: true, withTombstoneGuard: true },
    {
      label: "152-explicit-deletedIds", initialBody: "abcde", opId: "orph-152-exp",
      mutateB: (doc, frag, opId) => {
        doc.transact((tr) => { const t = frag.get(0).get(0); t.delete(1, 2); t.insert(1, "xy"); setRecoveryAnchor(doc, t, opId, 1, 3, "xy", tr); }, "local");
        doc.transact(() => frag.get(0).get(0).delete(3, 2), "local");
      },
      expectedBody: "abc", expectedCommits: 1,
    },
    {
      label: "152-legacy-no-deletedIds", initialBody: "abcde", opId: "orph-152-leg",
      mutateB: (doc, frag, opId) => {
        doc.transact(() => { const t = frag.get(0).get(0); t.delete(1, 2); t.insert(1, "xy"); setRecoveryAnchor(doc, t, opId, 1, 3, "xy"); }, "local");
        doc.transact(() => frag.get(0).get(0).delete(4, 1), "local");
      },
      expectedBody: "abcd", expectedCommits: 1,
    },
    {
      label: "155-inline-bold", initialBody: "a**bc**de", opId: "orph-155-b",
      mutateB: (doc, frag, opId) => doc.transact((tr) => { const t = frag.get(0).get(0); t.delete(1, 2); t.insert(1, "xy"); setRecoveryAnchor(doc, t, opId, 1, 3, "xy", tr); }, "local"),
      verifyPeer: (peer) => assert.ok(peer.fragment.get(0).get(0).toString().includes("<strong>bc</strong>")),
    },
    { label: "155-para1-only", initialBody: "abc\n\ndef", opId: "orph-155-p1", mutateB: replacePara1, verifyPeer: (p) => assert.equal(p.fragment.length, 2) },
    {
      label: "158-1-para1-plus-hr", initialBody: "abc\n\ndef", opId: "orph-158-hr",
      mutateB: (d, f, o) => { replacePara1(d, f, o); d.transact(() => f.insert(f.length, [new Y.XmlElement("horizontal_rule")]), "local"); },
      expectedBody: "abc\n\ndef\n\n---", expectedCommits: 1,
      verifyPeer: (p) => assert.equal(p.fragment.get(2).nodeName, "horizontal_rule"),
    },
    {
      label: "158-2-nested-list-item", initialBody: "- abc\n- def", opId: "orph-158-li",
      mutateB: (doc, frag, opId) => doc.transact((tr) => {
        const list = frag.get(0);
        list.delete(0, 1);
        const li = new Y.XmlElement("list_item");
        const nt = replaceLeadingParagraphWith(li, 0, "xyz");
        list.insert(0, [li]);
        setRecoveryAnchor(doc, nt, opId, 0, 3, "xyz", tr);
      }, "local"),
      verifyPeer: (p) => assert.equal(p.fragment.get(0).get(0).get(0).get(0).toString(), "abc"),
    },
    {
      label: "161-rec-hr-removed-user-hr-kept", initialBody: "abc\n\ndef", opId: "orph-161-hr",
      mutateB: (doc, frag, opId) => {
        doc.transact((tr) => {
          const nt = replaceLeadingParagraphWith(frag, 1, "xyz");
          frag.insert(1, [new Y.XmlElement("horizontal_rule")]);
          setRecoveryAnchor(doc, nt, opId, 0, 3, "xyz", tr);
        }, "local");
        doc.transact(() => frag.insert(frag.length, [new Y.XmlElement("horizontal_rule")]), "local");
      },
      expectedBody: "abc\n\ndef\n\n---", expectedCommits: 1,
      verifyPeer: (p) => assert.equal(p.fragment.length, 3),
    },
    {
      label: "163b-textless-hr-revoked", opId: "orph-163-rev",
      mutateB: (doc, frag, opId) => doc.transact((tr) => {
        frag.delete(0, frag.length);
        frag.insert(0, [new Y.XmlElement("horizontal_rule")]);
        setRecoveryAnchor(doc, null, opId, 0, 0, "", tr);
      }, "local"),
      verifyPeer: (p) => assert.equal(p.fragment.get(0).get(0).toString(), "abc"),
    },
    {
      label: "167-format-only-mixed", opId: "orph-167-mix",
      mutateB: (doc, frag, opId) => {
        doc.transact((tr) => { const t = frag.get(0).get(0); t.format(0, 3, { strong: {} }); setRecoveryAnchor(doc, t, opId, 0, 3, "abc", tr); }, "local");
        doc.transact(() => { const t = frag.get(0).get(0); t.format(2, 1, { em: {} }); t.insert(3, "!", { strong: null, em: null }); }, "local");
      },
      expectedBody: "ab*c*!", expectedCommits: 1,
    },
    {
      label: "170-same-attr-per-pos", initialBody: "abcde", opId: "orph-170",
      mutateB: (doc, frag, opId) => {
        doc.transact((tr) => { const t = frag.get(0).get(0); t.format(1, 1, { strong: {} }); setRecoveryAnchor(doc, t, opId, 1, 2, "b", tr); }, "local");
        doc.transact(() => frag.get(0).get(0).format(4, 1, { strong: {} }), "local");
      },
      expectedBody: "abcd**e**", expectedCommits: 1,
    },
    {
      label: "177-prior-bold-revoked-unbold", initialBody: "abcde", opId: "orph-177-b",
      mutateB: (doc, frag, opId) => {
        const t = frag.get(0).get(0);
        let ck = 0;
        doc.transact((tr) => { ck = tr.beforeState?.get(doc.clientID) ?? 0; t.format(1, 1, { strong: {} }); }, "local");
        const bId = findCharIdAt(t, 1);
        doc.transact((tr) => { t.format(1, 1, { strong: null }); setRecoveryAnchor(doc, t, opId, 0, 5, "abcde", tr, [[...bId, "strong", null, {}, [doc.clientID, ck]]]); }, "local");
      },
      expectedBody: "a**b**cde", expectedCommits: 1,
    },
    {
      label: "177-prior-bang-deleted-by-replace", opId: "orph-177-bang",
      mutateB: (doc, frag, opId) => {
        const t = frag.get(0).get(0);
        let ck = 0;
        doc.transact((tr) => { ck = tr.beforeState?.get(doc.clientID) ?? 0; t.insert(3, "!"); }, "local");
        doc.transact((tr) => { t.delete(0, 4); t.insert(0, "xyz"); setRecoveryAnchor(doc, t, opId, 0, 3, "xyz", tr, undefined, undefined, [[doc.clientID, ck, 1, "!", null]]); }, "local");
      },
      expectedBody: "abc!", expectedCommits: 1,
    },
    {
      label: "179-prior-new-para", opId: "orph-179-p2",
      mutateB: (doc, frag, opId) => {
        let p2Id, p2End = 0;
        doc.transact(() => {
          const textNode = new Y.XmlText();
          textNode.applyDelta([{ insert: "保留" }, { insert: "这一段", attributes: { strong: {} } }]);
          const paraNode = new Y.XmlElement("paragraph");
          paraNode.insert(0, [textNode]);
          frag.insert(1, [paraNode]);
          p2Id = paraNode._item.id;
          p2End = (Y.decodeStateVector(Y.encodeStateVector(doc)).get(doc.clientID) ?? 1) - 1;
        }, "local");
        replaceWholeWithDeletedChild(doc, frag, opId, p2Id, p2End, [["保留", null], ["这一段", { strong: {} }]]);
      },
      expectedBody: "abc\n\n保留**这一段**", expectedCommits: 1,
    },
    {
      label: "179-prior-p1-edit", opId: "orph-179-p1",
      mutateB: (doc, frag, opId) => {
        const p1 = frag.get(0);
        let ck = 0;
        doc.transact((tr) => { ck = tr.beforeState?.get(doc.clientID) ?? 0; p1.get(0).insert(3, "!"); }, "local");
        replaceWholeWithDeletedChild(doc, frag, opId, p1._item.id, ck, [["abc!", null]]);
      },
      expectedBody: "abc!", expectedCommits: 1,
    },
  ];
  for (const tc of cases) await runRevokedFrameCase(tc);

  // #173: Adjacent bold / unbold table (explicit & legacy, both tx orders).
  for (const [label, initial, revokedVal, userFormat, explicit, wholeSpan, expectedXml, expectedMd, commits] of [
    ["adj-bc-exp", "abcde", {}, { pos: 2, val: {}, before: false }, true, true, "ab<strong>c</strong>de", "ab**c**de", 1],
    ["adj-bc-leg", "abcde", {}, { pos: 2, val: {}, before: false }, false, false, "ab<strong>c</strong>de", "ab**c**de", 1],
    ["adj-cb", "abcde", {}, { pos: 2, val: {}, before: true }, true, true, "ab<strong>c</strong>de", "ab**c**de", 1],
    ["unbold-exp", "a**b**cde", null, null, true, false, "a<strong>b</strong>cde", "a**b**cde", 0],
    ["unbold-leg", "a**b**cde", null, null, false, false, "a<strong>b</strong>cde", "a**b**cde", 0],
    ["unbold-keep-c", "a**bc**de", null, { pos: 2, val: null, before: false }, true, true, "a<strong>b</strong>cde", "a**b**cde", 1],
  ]) {
    await runRevokedFrameCase({
      label, initialBody: initial, opId: `orph-${label}`,
      mutateB: (doc, frag, opId) => {
        const text = frag.get(0).get(0);
        if (userFormat?.before) doc.transact(() => text.format(userFormat.pos, 1, { strong: userFormat.val }), "local");
        const bId = findCharIdAt(text, 1);
        doc.transact((tr) => {
          text.format(1, 1, { strong: revokedVal });
          const empty = label === "unbold-exp";
          setRecoveryAnchor(
            doc, text, opId, empty ? 0 : wholeSpan ? 0 : 1, empty ? 0 : wholeSpan ? 5 : 2,
            empty ? "" : wholeSpan ? "abcde" : "b", tr, explicit ? [[...bId, "strong", revokedVal]] : undefined,
          );
        }, "local");
        if (userFormat && !userFormat.before) doc.transact(() => text.format(userFormat.pos, 1, { strong: userFormat.val }), "local");
      },
      verifyPeer: (p) => assert.equal(p.fragment.get(0).get(0).toString(), expectedXml, label),
      expectedBody: expectedMd, expectedCommits: commits,
    });
  }

  // #175 + #177c: Heading level attribute revocation & concurrent sibling level preservation.
  for (const [label, explicit, beforeFn, afterFn, mutateA, expectedLevel, expectedMd, commits] of [
    ["h-exp", true, null, null, null, 2, "## abc", 0],
    ["h-leg", false, null, null, null, 2, "## abc", 0],
    ["h-bang", true, null, (el) => el.get(0).insert(3, "!"), null, 2, "## abc!", 1],
    ["h-after-4", true, null, (el) => el.setAttribute("level", 4), null, 4, "#### abc", 1],
    ["h-before-4", true, (el) => el.setAttribute("level", 4), null, null, 4, "#### abc", 1],
    ["h-conc-5", true, null, null, (_d, f) => f.get(0).setAttribute("level", 5), 5, "##### abc", 1],
  ]) {
    await runRevokedFrameCase({
      label, initialBody: "## abc", opId: `orph-${label}`, mutateA,
      mutateB: (doc, frag, opId) => {
        const heading = frag.get(0);
        if (beforeFn) doc.transact(() => beforeFn(heading), "local");
        const head = heading._map.get("level");
        const beforeVal = head && !head.deleted ? head.content.arr[0] : null;
        doc.transact((tr) => {
          heading.setAttribute("level", 3);
          setRecoveryAnchor(doc, heading.get(0), opId, 0, 3, "abc", tr, undefined, explicit
            ? [[heading._item.id.client, heading._item.id.clock, "level", true, 3, beforeVal !== null, beforeVal, head ? [head.id.client, head.id.clock] : null]]
            : undefined);
        }, "local");
        if (afterFn) doc.transact(() => afterFn(heading), "local");
      },
      verifyPeer: (p) => assert.equal(p.fragment.get(0).getAttribute("level"), expectedLevel, label),
      expectedBody: expectedMd, expectedCommits: commits,
    });
  }
});

test("Phase 2 dual/multi-window YATA ordering, formatting, heading attrs, and out-of-order queue compaction", async () => {
  const dualCases = [
    {
      label: "181-rabc-bang", opId: "orph-181", expectedAfterA: "Rabc", expectedBody: "Rabc!",
      mutateA: (_d, f) => f.get(0).get(0).insert(0, "R"),
      mutateB: (d, f, o) => runTx1AndReplace(d, f, o, (t) => t.insert(3, "!"), (b, ck) => [["abc", null, b.client, b.clock, null], ["!", null, d.clientID, ck, null]]),
    },
    {
      label: "183-1-del-b-bold-c", opId: "orph-183-1", expectedAfterA: "ab**c**", expectedBody: "a**c**",
      mutateA: (_d, f) => f.get(0).get(0).format(2, 1, { strong: {} }),
      mutateB: (d, f, o) => { d.transact(() => f.get(0).get(0).delete(1, 1), "local"); replaceWithHeadingAndRecord(d, f, o, undefined); },
    },
    ...[ ["183-2-lt", 20, 30, "abXYc"], ["183-2-gt", 50, 30, "abYXc"] ].map(([label, clientA, clientB, expectedBody]) => ({
      label, opId: `orph-${label}`, clientA, clientB, expectedAfterA: "abXc", expectedBody,
      mutateA: (_d, f) => f.get(0).get(0).insert(2, "X"),
      mutateB: (d, f, o) => runTx1AndReplace(d, f, o, (t) => t.insert(2, "Y"), (b, ck) => [
        ["ab", null, b.client, b.clock, null], ["Y", null, d.clientID, ck, null], ["c", null, b.client, b.clock + 2, null],
      ]),
    })),
    {
      label: "185-tombstone-yata", opId: "orph-185", clientA: 20, clientB: 30, expectedAfterA: "abXc", expectedBody: "aYXc",
      mutateA: (_d, f) => f.get(0).get(0).insert(2, "X"),
      mutateB: (d, f, o) => runTx1AndReplace(d, f, o, (t) => { t.insert(1, "Y"); t.delete(2, 1); }, (b, ck) => [
        ["a", null, b.client, b.clock, null], ["Y", null, d.clientID, ck, null], ["", null, b.client, b.clock + 1, null, 1], ["c", null, b.client, b.clock + 2, null],
      ]),
    },
    ...[
      ["189-x-bold-bc", "orph-189-1", "abXc", (t) => t.insert(2, "X"), (t) => t.format(1, 2, { strong: {} })],
      ["189-bold-bc-x", "orph-189-2", "a**bc**", (t) => t.format(1, 2, { strong: {} }), (t) => t.insert(2, "X")],
    ].map(([label, opId, expectedAfterA, opA, opB]) => ({
      label, opId, expectedAfterA, expectedBody: "a**bXc**",
      mutateA: (_d, f) => opA(f.get(0).get(0)),
      mutateB: (d, f, o) => {
        const p = f.get(0), t = p.get(0);
        d.transact(() => opB(t), "local");
        replaceWithHeadingAndRecord(d, f, o, buildParaDeletedChild(p, d, d.store.clients.get(d.clientID)?.slice(-1)[0]?.id.clock ?? 0, serializeXmlTextRunsWithFormat(t)));
      },
    })),
    {
      label: "189-unbold-bc", initialBody: "a**bc**", opId: "orph-189-3", expectedAfterA: "a**bXc**", expectedBody: "abXc",
      mutateA: (_d, f) => f.get(0).get(0).insert(2, "X"),
      mutateB: (d, f, o) => { d.transact(() => f.get(0).get(0).format(1, 2, { strong: null }), "local"); replaceWithHeadingAndRecord(d, f, o, undefined); },
    },
    ...[ ["193-a-wins", 50, 30, "#### abc!"], ["193-b-wins", 20, 30, "### abc!"] ].map(([label, clientA, clientB, expectedBody]) => ({
      label, initialBody: "## abc", opId: `orph-${label}`, clientA, clientB, expectedAfterA: "#### abc", expectedBody,
      mutateA: (_d, f) => f.get(0).setAttribute("level", 4),
      mutateB: (d, f, o) => {
        const h1 = f.get(0), t1 = h1.get(0);
        d.transact(() => { h1.setAttribute("level", 3); t1.insert(t1.length, "!"); }, "local");
        const maxCk = d.store.clients.get(d.clientID)?.slice(-1)[0]?.id.clock ?? 0;
        replaceWithHeadingAndRecord(d, f, o, [[
          h1._item.id.client, h1._item.id.clock, d.clientID, maxCk,
          { t: "el", id: [h1._item.id.client, h1._item.id.clock], name: "heading", attrs: { level: 3 },
            attrMarkIds: { level: [d.clientID, h1._map.get("level").id.clock] }, attrHistory: serializeElAttrHistory(h1),
            children: [{ t: "text", id: [t1._item.id.client, t1._item.id.clock], runs: serializeXmlTextRunsWithFormat(t1) }] },
        ]]);
      },
    })),
  ];
  for (const tc of dualCases) await runRevokedFrameCase(tc);

  // #187: 3-client causal dependency keeps XW together across YATA orders.
  for (const [label, cA, cB, cC, expected] of [
    ["187-xw-first", 20, 30, 40, "abXWYc"],
    ["187-y-first", 50, 30, 10, "abYXWc"],
  ]) {
    const peerC = makeYjsPeer(`c-${label}-c`, { id: "u-c", label: "C" }, { clientID: cC });
    try {
      await withTwoPeers({ clientA: cA, clientB: cB }, async ({ h, winA, winB, commits }) => {
        await h.join(peerC);
        const opId = `orph-${label}`;
        const frameB = winB.mutateMulti((d, f) => runTx1AndReplace(d, f, opId, (t) => t.insert(2, "Y"), (b, ck) => [
          ["ab", null, b.client, b.clock, null, null, null, null],
          ["Y", null, d.clientID, ck, null, null, [b.client, b.clock + 1], [b.client, b.clock + 2]],
          ["c", null, b.client, b.clock + 2, null, null, [b.client, b.clock + 1], null],
        ]));
        await h.session.receive(winA.id, winA.mutate((_d, f) => f.get(0).get(0).insert(2, "X")));
        await h.session.receive(peerC.id, peerC.mutate((_d, f) => f.get(0).get(0).insert(3, "W")));
        await h.session.flush({ reason: "blur" });
        await h.session.receive(winA.id, revokeOpFrame(winA, opId));
        await h.session.receive(winB.id, frameB);
        assert.deepEqual([h.session.currentMarkdown(), winA.fragment.get(0).get(0).toString(), winB.fragment.get(0).get(0).toString(), peerC.fragment.get(0).get(0).toString()], [expected, expected, expected, expected]);
        await h.session.disconnect(winA.id);
        await h.session.disconnect(winB.id);
        await h.session.disconnect(peerC.id);
        assert.deepEqual(commits.map((c) => c.body), ["abXWc", expected]);
      });
    } finally {
      peerC.destroy();
    }
  }

  // #137 + #140 + #143 + #195: Out-of-order revoked insert & whole-replace (live and across hibernation restart).
  for (const [kind, restart] of [["insert", false], ["insert", true], ["replace", false], ["replace", true]]) {
    let tombstones = 0;
    await withTwoPeers({ clientA: 200, clientB: 100, onTombstone: async () => { tombstones += 1; } }, async ({ h, winA, winB, commits }) => {
      const opId = `orph-ooo-${kind}-${restart}`;
      const frame1 = winB.mutate((_d, f) => f.get(0).get(0).insert(3, "!"));
      const frame2 = kind === "insert"
        ? winB.mutate((d, f) => { const t = f.get(0).get(0); t.insert(1, "字"); setRecoveryAnchor(d, t, opId, 1, 2, "字"); })
        : winB.mutateMulti((d, f) => replaceWithHeadingAndRecord(d, f, opId, undefined));
      if (restart && kind === "insert") {
        await h.session.receive(winB.id, frame2);
        await h.session.receive(winA.id, revokeOpFrame(winA, opId));
        assert.equal(h.persisted?.pendingRevokedAnchorCandidates?.length, 1);
      } else {
        await h.session.receive(winA.id, revokeOpFrame(winA, opId));
        const framesA = observePeerSyncFrames(winA);
        await h.session.receive(winB.id, frame2);
        if (kind === "replace") {
          assert.equal(h.session.currentMarkdown(), "abc");
          await h.session.flush({ reason: "blur", principal: winA.principal, initiatorConnectionId: winA.id });
          assert.equal(h.persisted?.pendingOutOfOrderUpdates?.length, 1);
        }
        if (!restart) {
          await h.session.receive(winB.id, frame1);
          assert.ok(framesA.every((t) => !t.includes("字") && !t.includes("xyz") && t !== ""));
        }
      }
      if (restart) {
        const snap = h.persisted;
        h.session.hibernate();
        const hr = createHarness({ initialBody: "abc", initialVersion: 1, onCommit: echoCommitReceipt(commits, 2), onTombstone: async () => { tombstones += 1; } });
        await hr.session.ensureLoaded(DANIEL, snap);
        hr.session.connect({ id: winB.id, principal: winB.principal, canEdit: true }, { resumed: true });
        await hr.session.receive(winB.id, frame1);
        assert.equal(hr.session.currentMarkdown(), "abc!");
        await hr.session.disconnect(winB.id);
      } else {
        assert.equal(h.session.currentMarkdown(), "abc!");
        await h.session.disconnect(winA.id);
        await h.session.disconnect(winB.id);
      }
      assert.deepEqual([tombstones, commits.length, commits[0].body, commits[0].recoveryOpIds], [0, 1, "abc!", undefined]);
    });
  }

  // #199 + #210 + #214: Y.Skip merged gap + independent 3rd peer C + >64-frame out-of-order compaction.
  await withTwoPeers({ onTombstone: async () => { throw new Error("unexpected tombstone"); } }, async ({ h, winA, winB, commits }) => {
    const winC = makeYjsPeer("c-199-c");
    try {
      const updatesB = winB.captureUpdates((d, f) => {
        d.transact(() => f.get(0).get(0).insert(3, "!"), "local");
        d.transact(() => f.get(0).get(0).insert(4, "?"), "local");
        replaceWithHeadingAndRecord(d, f, "orph-199", undefined);
      });
      await h.session.receive(winA.id, revokeOpFrame(winA, "orph-199"));
      await h.session.receive(winB.id, encodeSyncUpdateFrame(Y.mergeUpdates([updatesB[0], updatesB[2]])));
      await h.join(winC);
      const updatesC = winC.captureUpdates((d, f) => {
        d.transact(() => { const p = new Y.XmlElement("paragraph"); const t = new Y.XmlText(); t.insert(0, "C"); p.insert(0, [t]); f.insert(1, [p]); }, "local");
        d.transact(() => f.get(1).get(0).insert(1, "Z"), "local");
      });
      await h.session.receive(winC.id, encodeSyncUpdateFrame(updatesC[1]));
      assert.equal(h.persisted?.pendingOutOfOrderUpdates?.length, 2);
      await h.session.receive(winB.id, encodeSyncUpdateFrame(updatesB[1]));
      assert.equal(h.session.currentMarkdown(), "abc!?");
      assert.equal(h.persisted?.pendingOutOfOrderUpdates?.length, 1);
      await h.session.flush({ reason: "blur", principal: winA.principal, initiatorConnectionId: winA.id });
      await h.session.receive(winC.id, encodeSyncUpdateFrame(updatesC[0]));
      assert.equal(h.persisted?.pendingOutOfOrderUpdates, undefined);
      assert.equal(h.session.currentMarkdown(), "abc!?\n\nCZ");
      await h.session.disconnect(winA.id);
      await h.session.disconnect(winB.id);
      await h.session.disconnect(winC.id);
      assert.deepEqual(commits.map((c) => c.body), ["abc!?", "abc!?\n\nCZ"]);
    } finally {
      winC.destroy();
    }
  });

  await withTwoPeers({}, async ({ h, winA, winB, commits }) => {
    const updates = winB.captureUpdates((d, f) => {
      d.transact(() => f.get(0).get(0).insert(3, "0"), "local");
      d.transact(() => { const t = f.get(0).get(0); t.delete(3, 1); t.insert(3, "!"); }, "local");
      for (let i = 0; i < 63; i += 1) d.transact(() => f.get(0).get(0).insert(f.get(0).get(0).length, "."), "local");
      d.transact(() => f.get(0).get(0).insert(f.get(0).get(0).length, "Z"), "local");
    });
    for (let i = 1; i < updates.length; i += 1) await h.session.receive(winB.id, encodeSyncUpdateFrame(updates[i]));
    assert.equal(h.persisted?.pendingOutOfOrderUpdates?.length, 1);
    await h.session.receive(winB.id, encodeSyncUpdateFrame(updates[0]));
    const expected = `abc!${".".repeat(63)}Z`;
    assert.deepEqual([h.session.currentMarkdown(), winA.fragment.get(0).get(0).toString(), winB.fragment.get(0).get(0).toString()], [expected, expected, expected]);
    await h.session.disconnect(winA.id);
    await h.session.disconnect(winB.id);
    assert.equal(commits.at(-1).body, expected);
  });
});

test("Property: concurrent CRDT edits, revoked recovery ops, and shuffled frame deliveries converge without revoked leaks", async () => {
  await forAll(0xc0de5eed, 12, async (rng, trial) => {
    const initial = rng.text(rng.int(3, 6), "abcdef");
    const opId = `prop-op-${trial}`;
    const revokedToken = `«R${trial}»`;
    const legitB = rng.text(rng.int(1, 3), "XYZ");
    const legitA = rng.text(rng.int(1, 3), "123");
    await withTwoPeers({ initialBody: initial, clientA: 200 + trial, clientB: 100 + trial }, async ({ h, winA, winB, commits }) => {
      const updatesB = winB.captureUpdates((doc, frag) => {
        doc.transact(() => {
          const t = frag.get(0).get(0);
          t.insert(rng.int(0, t.length), legitB);
        }, "local");
        doc.transact((tr) => {
          const t = frag.get(0).get(0);
          const pos = rng.int(0, t.length);
          t.insert(pos, revokedToken);
          setRecoveryAnchor(doc, t, opId, pos, pos + revokedToken.length, revokedToken, tr);
        }, "local");
      });
      await h.session.receive(winA.id, winA.mutate((doc, frag) => {
        const t = frag.get(0).get(0);
        t.insert(rng.int(0, t.length), legitA);
        doc.getMap("xmatrix_recovery_ops").set(opId, { revoked: true });
      }));
      const framesA = observePeerSyncFrames(winA);
      const order = rng.bool() ? [0, 1] : [1, 0];
      for (const idx of order) await h.session.receive(winB.id, encodeSyncUpdateFrame(updatesB[idx]));
      const serverMd = h.session.currentMarkdown();
      assert.ok(!serverMd.includes(revokedToken), `revoked token leaked: ${serverMd}`);
      assert.ok(framesA.every((f) => !f.includes(revokedToken)), `sibling saw revoked token: ${JSON.stringify(framesA)}`);
      assert.equal(readClientMarkdown(winA.doc), serverMd);
      assert.equal(readClientMarkdown(winB.doc), serverMd);
      await h.session.disconnect(winA.id);
      await h.session.disconnect(winB.id);
      assert.equal(commits.at(-1)?.body, serverMd);
      assert.equal(commits.at(-1)?.recoveryOpIds, undefined);
    });
  });
});

async function runAlarmHostScenario({ idSuffix, initialBody, nextBody, disconnect, commitBlock, checkBeforeAlarm }) {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: `chan-alarm-${idSuffix}`,
    blockId: `blk-alarm-${idSuffix}`,
    initialBody,
    lastNotifiedBody: initialBody,
  });
  const session = await fixture.host["ready"](fixture.attachment.principal);
  assert.ok(session);
  session["ports"].commitBlock = commitBlock;
  try {
    const edit = replacePeerMarkdown(peer, nextBody);
    await fixture.host.onSocketMessage(fixture.fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    checkBeforeAlarm?.(session);
    if (disconnect) fixture.setConnected(false);
    await fixture.host["ctx"].storage.deleteAlarm();
    await fixture.host.onAlarm();
    return { fixture, session };
  } finally {
    peer.destroy();
  }
}

test("ChannelBlockDoHost onAlarm never spins on incomplete declarations, deferred empty blocks, or permanent 4xx errors", async (t) => {
  let fakeNow = 1_700_000_100_000;
  t.mock.method(Date, "now", () => fakeNow);

  let incompleteCommits = 0;
  const incomplete = await runAlarmHostScenario({
    idSuffix: "incomplete",
    initialBody: "Draft",
    nextBody: "@antigravity machine:srv-demo model:",
    disconnect: true,
    commitBlock: async (input) => {
      incompleteCommits += 1;
      return { entityVersion: 1 + incompleteCommits, editedAt: "2026-12-13T03:00:00.000Z", body: input.body };
    },
    checkBeforeAlarm: (session) => assert.equal(session.hasIncompleteDeclaration(), true),
  });
  assert.equal(incompleteCommits, 0, "incomplete declaration must not wake Agents");
  assert.equal(incomplete.session.loaded, false, "must hibernate cleanly");
  assert.equal(incomplete.fixture.scheduledAlarm, null, "must never re-arm 6s alarm loop");

  let emptyCommits = 0;
  const deferredEmpty = await runAlarmHostScenario({
    idSuffix: "empty",
    initialBody: "Hello",
    nextBody: "",
    disconnect: false,
    commitBlock: async (input) => {
      emptyCommits += 1;
      return { entityVersion: 1 + emptyCommits, editedAt: "2026-12-13T03:00:00.000Z", body: input.body };
    },
    checkBeforeAlarm: (session) => {
      assert.equal(session.hasPendingEdits, true);
      assert.equal(session.shouldDeferIdleFlush({ allowTombstoneEmpty: false }), true);
    },
  });
  assert.equal(emptyCommits, 0);
  assert.equal(deferredEmpty.fixture.scheduledAlarm, null, "deferred empty block must not re-arm 6s spin alarm");

  let permAttempts = 0;
  const permanent = await runAlarmHostScenario({
    idSuffix: "perm",
    initialBody: "Start",
    nextBody: "Start + rejected edit",
    disconnect: true,
    commitBlock: async () => {
      permAttempts += 1;
      throw new MessageAuthorityError("forbidden", 403, "Channel write access revoked", false);
    },
  });
  assert.equal(permAttempts, 1);
  assert.equal(permanent.session.loaded, false, "0-socket permanent 4xx must hibernate");
  assert.equal(permanent.fixture.scheduledAlarm, null, "permanent 4xx must not reschedule alarm loop");
});

test("ChannelBlockDoHost onAlarm applies bounded exponential backoff on persistent transient PG failures", async (t) => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-alarm-backoff",
    blockId: "blk-alarm-backoff",
    initialBody: "Start",
    lastNotifiedBody: "Start",
  });
  const session = await fixture.host["ready"](fixture.attachment.principal);
  assert.ok(session);
  let attempts = 0;
  session["ports"].commitBlock = async () => {
    attempts += 1;
    throw new Error("transient_pg_unavailable");
  };

  let fakeNow = 1_700_000_200_000;
  t.mock.method(Date, "now", () => fakeNow);
  try {
    const edit = replacePeerMarkdown(peer, "Start + durable edit");
    await fixture.host.onSocketMessage(fixture.fakeSocket, edit.buffer.slice(edit.byteOffset, edit.byteOffset + edit.byteLength));
    fixture.setConnected(false);

    for (let i = 0; i < CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS; i += 1) {
      const expectedDelay = channelBlockAlarmRetryDelayMs(i);
      await fixture.host["ctx"].storage.deleteAlarm();
      await fixture.host.onAlarm();
      assert.equal(attempts, i + 1);
      assert.equal(
        fixture.scheduledAlarm,
        fakeNow + expectedDelay,
        `retry #${i + 1} must back off by ${expectedDelay}ms`,
      );
      fakeNow += expectedDelay;
    }

    // One more failure after max attempts stops the alarm loop and hibernates while preserving persisted state.
    await fixture.host["ctx"].storage.deleteAlarm();
    await fixture.host.onAlarm();
    assert.equal(attempts, CHANNEL_BLOCK_ALARM_RETRY_MAX_ATTEMPTS + 1);
    assert.equal(fixture.scheduledAlarm, null, "must stop spinning after exhausting retry cap");
    assert.equal(session.loaded, false, "must hibernate cleanly after exhausting retry cap");
    assert.ok(await fixture.host["ctx"].storage.get("channelBlockState"), "persisted CRDT snapshot must remain intact in DO storage");
  } finally {
    peer.destroy();
  }
});

test("ChannelBlockSession reconciles 2 simultaneously uploaded video UUIDs even when alt texts differ", async () => {
  const initialBody = "剪辑需求";
  const u1 = "11111111-1111-4111-8111-111111111111";
  const u2 = "22222222-2222-4222-8222-222222222222";
  const h = createHarness({ initialBody, initialVersion: 1 });
  const user = makeYjsPeer("c-two-videos", { id: "u-daniel", label: "Daniel" });
  await h.join(user);
  try {
    const withTwoUuids = `${initialBody}\n\n![clip_a.mp4](attachment:${u1})![clip_b.mp4](attachment:${u2})\n\n请把前十秒裁掉并加字幕`;
    const update = user.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(withTwoUuids), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(user.id, update);
    assert.equal(h.session.shouldDeferIdleFlush(), true);

    const synced = await h.session.applyExternalEdit({
      entityVersion: 2,
      body: `${initialBody}\n\n![video-1](attachment:1)![video-2](attachment:2)`,
      authorLabel: "Daniel",
      authorId: "u-daniel",
      hasAttachments: true,
    });
    assert.equal(synced.applied, true);
    assert.equal(h.session.currentMarkdown().includes(u1), false);
    assert.equal(h.session.currentMarkdown().includes(u2), false);
    assert.equal(h.session.currentMarkdown().includes("请把前十秒裁掉并加字幕"), true);
    assert.equal(h.session.shouldDeferIdleFlush(), false);

    await h.session.flush({ reason: "pause" });
    assert.equal(h.commits.length, 1);
    assert.equal(h.commits[0].body.includes("请把前十秒裁掉并加字幕"), true);
  } finally {
    await h.session.disconnect(user.id);
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockSession never tombstones an attachment-bearing block when its text body is emptied", async () => {
  const h = createHarness({
    initialBody: "视频说明文字",
    initialVersion: 1,
    loadBlock: async () => ({ body: "视频说明文字", entityVersion: 1, hasAttachments: true }),
  });
  const user = makeYjsPeer("c-att-keep", { id: "u-daniel", label: "Daniel" });
  await h.join(user);
  try {
    const clearUpdate = user.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(""), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(user.id, clearUpdate);
    assert.equal(h.session.shouldDeferIdleFlush({ allowTombstoneEmpty: true }), true);
    await h.session.receive(user.id, encodeFlushFrame({ reason: "blur" }));
    assert.equal(h.tombstones.length, 0, "attachment-bearing block must not tombstone on blur");
    await h.session.disconnect(user.id);
    assert.equal(h.tombstones.length, 0, "attachment-bearing block must not tombstone on disconnect");
  } finally {
    h.peers.delete(user.id);
    user.destroy();
  }
});

test("ChannelBlockDoHost warm post-hibernation reload reconciles against newer prefetchedHead and 0-client closeAgentStream persists", async () => {
  const { fixture, peer } = createSeededDoHostPeer({
    channelId: "chan-warm-hibernate",
    blockId: "blk-warm-hibernate",
    initialBody: "![v1.mp4](attachment:1)![v2.mp4](attachment:2)",
    lastNotifiedBody: "![v1.mp4](attachment:1)![v2.mp4](attachment:2)",
  });
  try {
    // 1. Cold load populates `this.rehydrated`, then session hibernates while DO isolate stays warm.
    const initial = await fixture.host["ready"](fixture.attachment.principal);
    assert.ok(initial);
    initial.hibernate();
    assert.equal(initial.loaded, false);

    // 2. Warm reload after hibernation with a newer prefetchedHead (v4) must advance Y.Doc instead of reviving stale v1.
    fixture.setConnected(false);
    const reloaded = await fixture.host["ready"](fixture.attachment.principal, {
      body: "![v1.mp4](attachment:1)![v2.mp4](attachment:2)\n\n补充完整的剪辑要求",
      entityVersion: 4,
      hasAttachments: true,
    });
    assert.ok(reloaded);
    assert.equal(reloaded.currentEntityVersion, 4);
    assert.equal(
      reloaded.currentMarkdown(),
      "![v1.mp4](attachment:1)![v2.mp4](attachment:2)\n\n补充完整的剪辑要求",
    );

    // 3. 0-client Agent stream close persists updated snapshot before hibernation so storage stays at v5.
    const opened = reloaded.openAgentStream({
      ownerId: "agent-1",
      authorLabel: "antigravity:1",
      mode: "append",
      initialText: "\n\n剪辑方案已生成",
      since: Date.now(),
    });
    assert.equal(opened.ok, true);
    const closed = await reloaded.closeAgentStream({
      ownerId: "agent-1",
      finalBody: "\n\n剪辑方案已生成",
      commitStream: async ({ convergedBody }) => ({ entityVersion: 5, sequence: 1, body: convergedBody }),
    });
    assert.equal(closed.ok, true);
    const storedAfterClose = await fixture.host["ctx"].storage.get("channelBlockState");
    assert.equal(storedAfterClose.entityVersion, 5);
    assert.equal(storedAfterClose.committedBody.includes("剪辑方案已生成"), true);
  } finally {
    peer.destroy();
  }
});

test("ChannelBlockSession pins Agent stream entityVersion across mid-stream Human flush, preserves retry state on transient disconnect error, and syncs external attachment metadata", async () => {
  // 1) Mid-stream Human flush advancing v2 -> v3 must NOT cause subsequent Agent deltas to emit (3, liveRev) and clobber v3.
  const h = createHarness({
    initialBody: "Initial v2 body",
    initialVersion: 2,
    onCommit: async (input) => ({
      entityVersion: 3,
      editedAt: "2026-12-15T20:00:00.000Z",
      body: input.body,
    }),
  });
  const humanPeer = makeYjsPeer("c-mid-stream", { id: "u-daniel", label: "Daniel" });
  await h.join(humanPeer);
  try {
    const opened = h.session.openAgentStream({
      ownerId: "agent-1",
      authorLabel: "antigravity:1",
      mode: "append",
      initialText: "Agent part 1",
      since: Date.now(),
    });
    assert.equal(opened.ok, true);
    assert.equal(opened.stateFrame.entityVersion, 2);

    // Human edits and flushes mid-stream -> advances session entityVersion to 3.
    const editUpdate = humanPeer.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc("Human edited v3 body"), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(humanPeer.id, editUpdate);
    await h.session.receive(humanPeer.id, encodeFlushFrame({ reason: "blur" }));
    assert.equal(h.session.currentEntityVersion, 3);

    // Next Agent stream delta must remain pinned to its opening entityVersion (2), NEVER emitting (3, liveRev).
    const delta = h.session.applyAgentStreamDelta({
      ownerId: "agent-1",
      seq: 1,
      append: " + part 2",
    });
    assert.equal(delta.ok, true);
    assert.equal(delta.stateFrame.entityVersion, 2);

    // Aborting stream after Human advanced to v3 must emit clean persisted (3, 0) frame.
    const aborted = h.session.abortAgentStream({ ownerId: "agent-1" });
    assert.equal(aborted.ok, true);
    assert.equal(aborted.stateFrame.entityVersion, 3);
    assert.equal(aborted.stateFrame.liveRev, 0);
    assert.equal(aborted.stateFrame.body, "Human edited v3 body");

    // 2) External attachment metadata sync updates hasAttachments and entityVersion without mutating Yjs prose.
    const metaResult = await h.session.applyExternalMetadata({
      entityVersion: 4,
      hasAttachments: true,
    });
    assert.equal(metaResult.applied, true);
    assert.equal(h.session.currentEntityVersion, 4);
    assert.equal(h.session.currentMarkdown(), "Human edited v3 body");
    // Emptying prose after attachment sync must NOT tombstone!
    const clearUpdate = humanPeer.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc(""), { mapping: new Map(), isOMark: new Map() });
    });
    await h.session.receive(humanPeer.id, clearUpdate);
    assert.equal(h.session.shouldDeferIdleFlush({ allowTombstoneEmpty: true }), true);
  } finally {
    h.peers.delete(humanPeer.id);
    humanPeer.destroy();
  }

  // 3) Transient PG error on last-client disconnect must NOT hibernate and wipe hasPendingEdits (keeps retry alarm alive).
  const hTransient = createHarness({
    initialBody: "Original text",
    initialVersion: 1,
    onCommit: async () => {
      throw Object.assign(new Error("transient PG timeout"), { code: "pg_timeout", status: 503, retryable: true });
    },
  });
  const peerT = makeYjsPeer("c-transient-dc", { id: "u-daniel", label: "Daniel" });
  await hTransient.join(peerT);
  try {
    const editUpdate = peerT.mutate((doc, frag) => {
      updateYFragment(doc, frag, markdownToPageDoc("Unsaved edit"), { mapping: new Map(), isOMark: new Map() });
    });
    await hTransient.session.receive(peerT.id, editUpdate);
    await hTransient.session.disconnect(peerT.id);
    assert.equal(hTransient.session.loaded, true, "transient disconnect flush error must not hibernate");
    assert.equal(hTransient.session.hasPendingEdits, true, "dirty flag must remain true so host preserves retry alarm");
  } finally {
    hTransient.peers.delete(peerT.id);
    peerT.destroy();
  }
});
