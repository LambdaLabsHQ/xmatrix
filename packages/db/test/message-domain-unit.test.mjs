import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { parse } from "libpg-query";
import { CHANNEL_DOCUMENT_COMMENT_NAMESPACE, digestCanonicalCloneCborV1 } from "@xmatrix/protocol";
import {
  ConnectivityBreaker,
  DatabaseCommitUnknownError,
  databaseFailureEvidence,
  DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES,
  PostgresMessageRepository,
  readBatchChannelHistoryTails,
} from "../dist/index.js";
import { resolveMessageAgentTargets } from "../dist/message-agent-targets.js";
import {
  listTargetInlineCommentCandidates,
  reanchorDocumentCommentAnnotationsInTx,
} from "../dist/message-comment-reanchor.js";
import { MESSAGE_MUTATION_ACCESS, MessageAuthorityError } from "../dist/message-control.js";
import { hydrateHistoryAttachmentVersions } from "../dist/message-history-attachments.js";
import { hydrateTombstoneSenders } from "../dist/message-history-tombstone-senders.js";
import {
  authorizeMessageInvocationSelections,
  readMessageInvocationSelections,
} from "../dist/message-invocation-selections.js";
import { readMessagePreview, storedMessagePreview } from "../dist/message-preview.js";
import { resolveMessageWorkTarget } from "../dist/message-work-target.js";
import { reanchorPageCommentsInTx } from "../dist/page-comments.js";
import { assertControlError } from "./unit-helpers.fixture.mjs";
import {
  activePlacementRow,
  openMessageChannel,
  recordingDatabase,
  storedMessageRow,
} from "./recording-database.fixture.mjs";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { placedCommitFenceRows, wireRecoveryDatabase } from "./wire-recovery.fixture.mjs";

const AT = "2026-09-25T00:00:00.000Z";
const DIGEST = "2".repeat(64);
const CHANNEL_ROW = { channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 1, archived_at: null };
const originLost = () => Object.assign(new Error("Connection to the origin database was lost."), { code: "08006" });
const lockTimeout = () => Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });

// ── Agent target resolution, preview bounds, attachment/tombstone hydration, batch-tail budget ──

test("resolveMessageAgentTargets preserves literal addresses, bounds size, and resolves registered instances", async () => {
  const input = { spaceId: "space", channelId: "channel", messageId: "message" };
  const emptyTargets = await resolveMessageAgentTargets({ query: async () => [] }, {
    ...input, body: "@Alpha:1 go; ＠Alpha:1 twice\n`@Alpha:2`\n\n> @Alpha:3\n\n@Alpha:1:reborn restart",
  });
  assert.deepEqual(emptyTargets.map((t) => t.sourceMention), ["@Alpha:1", "＠Alpha:1"]);
  assert.ok(emptyTargets.every((t) => t.resolution === "unavailable" && !t.runId));

  let queries = 0;
  const boundedTx = {
    query: async (q) => {
      queries += 1;
      return q.values[2].map((ordinal) => ({ ordinal, display_name: "Alpha", harness: "alpha", instance_id: "i".repeat(450), run_id: "r".repeat(450) }));
    },
  };
  const body1001 = Array.from({ length: 1001 }, (_, i) => `@Alpha:${i + 1}`).join(" ");
  assert.equal(await resolveMessageAgentTargets(boundedTx, { ...input, body: body1001 }), undefined);
  assert.equal(queries, 0);
  assert.equal(await resolveMessageAgentTargets(boundedTx, { ...input, body: body1001.slice(0, body1001.lastIndexOf(" ")) }), undefined);
  assert.equal(queries, 1);

  const row = (ordinal, displayName, harness = displayName.toLowerCase()) => ({
    ordinal: String(ordinal), instance_id: `channel:${ordinal}`, run_id: `channel:${ordinal}#1`, display_name: displayName, harness,
  });
  const calls = [];
  const [target] = await resolveMessageAgentTargets({ query: async (q) => { calls.push(q); return [row(2, "Eevee")]; } }, {
    ...input, body: "@eevee:2 please continue",
  });
  assert.deepEqual([target.resolution, target.instanceId, "agentProfileId" in target], ["resolved", "channel:2", false]);
  await assert.doesNotReject(() => parse(calls[0].text));
  assert.doesNotMatch(calls[0].text, /agent_profile/u);
  assert.match(calls[0].text, /JOIN data\.run_agent_registrations binding/u);
  assert.deepEqual(calls[0].values[2], ["2"]);

  const multiTx = { query: async () => [row(1, "antigravity"), row(2, "antigravity"), row(3, "Gemini", "antigravity")] };
  const resolve = async (body) => (await resolveMessageAgentTargets(multiTx, { ...input, body })).map((t) => [t.sourceMention, t.instanceId ?? t.resolution]);
  assert.deepEqual(await resolve("@antigravity:2 请刷新预览码"), [["@antigravity:2", "channel:2"]]);
  assert.deepEqual(await resolve("＠Antigravity:1 看一下"), [["＠Antigravity:1", "channel:1"]]);
  assert.deepEqual(await resolve("@gemini:3 and @antigravity:3"), [["@gemini:3", "channel:3"], ["@antigravity:3", "channel:3"]]);
  assert.deepEqual(await resolve("@claude:2 not this one"), [["@claude:2", "unavailable"]]);
});

test("storedMessagePreview, readMessagePreview, attachment/tombstone hydration, and batch-tails SQL budget", async () => {
  assert.deepEqual(
    JSON.parse(storedMessagePreview({ bodyPreview: "Short body", senderSnapshot: { kind: "agent", label: "Codex" }, extra: "dropped" })),
    { bodyPreview: "Short body", senderSnapshot: { kind: "agent", label: "Codex" } },
  );
  for (const invalid of [undefined, { bodyPreview: 1, senderSnapshot: {} }, { bodyPreview: "x".repeat(1_001), senderSnapshot: {} }, { bodyPreview: "x", senderSnapshot: [] }]) {
    assert.throws(() => storedMessagePreview(invalid), /message preview is invalid/u);
  }
  assert.throws(() => storedMessagePreview({ bodyPreview: "x", senderSnapshot: { label: "y".repeat(41_000) } }), /message preview is too large/u);
  assert.equal(readMessagePreview(null), null);
  assert.equal(readMessagePreview(undefined), null);
  assert.deepEqual(readMessagePreview({ bodyPreview: "b", senderSnapshot: { kind: "user" } }), { bodyPreview: "b", senderSnapshot: { kind: "user" } });
  assert.throws(() => readMessagePreview({ bodyPreview: "b" }), /stored message preview is invalid/u);
  const sanitized = storedMessagePreview({ bodyPreview: "ok 🚀 bad\u0000\ud83d!\udc00end", senderSnapshot: { label: "name\u0000\ud800", nested: ["\udfff", "🎉"] } });
  assert.doesNotMatch(sanitized, /\\u0000|\\u[dD][89a-fA-F][0-9a-fA-F]{2}/u);
  assert.deepEqual(JSON.parse(sanitized), { bodyPreview: "ok 🚀 bad\uFFFD!\uFFFDend", senderSnapshot: { label: "name\uFFFD", nested: ["\uFFFD", "🎉"] } });

  // Attachment version hydration & tombstone sender no-op
  const att = { id: "copy-image", contentHash: "a".repeat(64) };
  await hydrateHistoryAttachmentVersions({
    async query(q) {
      assert.deepEqual(q.values, ["space", "thread", JSON.stringify([{ messageId: "copy", attachmentId: "copy-image" }])]);
      assert.equal(q.maxRows, 1);
      return [{ message_id: "copy", attachment_id: "copy-image", version: "7", content_hash: att.contentHash }];
    },
  }, "space", "thread", [{ message_id: "copy", recalled_at: null, attachments_json: [att] }]);
  assert.equal(att.version, 7);
  for (const row of [undefined, { message_id: "other", attachment_id: "image", version: 1, content_hash: "hash" }, { message_id: "copy", attachment_id: "image", version: 1, content_hash: "other" }, { message_id: "copy", attachment_id: "image", version: 0, content_hash: "hash" }]) {
    const a = { id: "image", contentHash: "hash" };
    await hydrateHistoryAttachmentVersions({ query: async () => (row ? [row] : []) }, "space", "thread", [{ message_id: "copy", recalled_at: null, attachments_json: [a] }]);
    assert.equal(a.version, undefined);
  }
  await hydrateHistoryAttachmentVersions({ query: async () => assert.fail("unexpected query") }, "space", "thread", [
    { message_id: "complete", recalled_at: null, attachments_json: [{ id: "image", version: 3 }] },
    { message_id: "recalled", recalled_at: "2026-09-10", attachments_json: [{ id: "image" }] },
  ]);
  await hydrateTombstoneSenders({ query: async () => assert.fail("unexpected query") }, "space", [{ author_kind: "user", author_id: "human", payload_bundle_base64: "live" }]);

  // Batch tails budget SQL contract
  assert.equal(DEFAULT_BATCH_TAIL_TOTAL_MAX_BYTES, 1024 * 1024);
  const captured = [];
  await readBatchChannelHistoryTails({
    cacheMode: "disabled",
    placementHints: { get: () => ({ shardId: "shard-0", placementEpoch: 1 }), set: () => {} },
    openSession: () => { throw new Error("unexpected openSession"); },
    close: async () => {},
    health: async () => ({ ok: true }),
    transaction: async (_ctx, cb) => cb({ query: async (q) => { captured.push(q); return [{ principal_authorized: true, tails: [] }]; } }),
  }, { requestId: "req-1", spaceId: "sp-1", channelIds: ["ch-1"], principal: { kind: "user", id: "u-1" } });
  const batchQ = captured.find((q) => q.name === "message_history_batch_tails_v6");
  assert.ok(batchQ);
  for (const pat of [/annotations_json::text/, /attachments_json::text/, /reactions_json::text/, /octet_length\(serialized\.row_json::text\)/, /WHERE total_cum_bytes <= \(SELECT effective_total_max_bytes FROM budget_ceiling\)/, /WHERE s\.base_count = 0 OR COALESCE\(ks\.kept_count, 0\) > 0/]) {
    assert.match(batchQ.text, pat);
  }
  assert.equal(batchQ.values[7], 1024 * 1024);
});

// ── Reserved annotations, archived Channels, and mutation access policies ─────

test("reserved xmatrix. annotations cannot be written, replaced, or removed by principals", async () => {
  const judgment = {
    id: "xmatrix.command-result:message-1", namespace: "xmatrix.command-result",
    target: { kind: "message", messageId: "message-1" }, authorUserId: "system:xmatrix",
    authorLabel: "xMatrix", payload: { note: "message-2" }, version: 1, createdAt: AT, updatedAt: AT,
  };
  for (const fields of [
    { action: "upsert", annotationId: "mine", namespace: " XMatrix.command-result" },
    { action: "upsert", annotationId: judgment.id, namespace: "memory" },
    { action: "remove", annotationId: judgment.id },
  ]) {
    const db = recordingDatabase((q) => openMessageChannel(q) ?? (q.name?.startsWith("message_mutation_candidate_") ? [storedMessageRow(AT, { annotations_json: [judgment] })] : []));
    await assertControlError(
      new PostgresMessageRepository(db).mutateCollection({
        requestId: "ann-test", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
        principal: { kind: "user", id: "author-1" }, commandId: "annotation-1", requestDigest: "5".repeat(64),
        expectedEntityVersion: 1, kind: "annotation", ...fields,
      }),
      { ErrorClass: MessageAuthorityError, code: "forbidden", message: /reserved/u },
    );
    assert.equal(db.calls.some((q) => /^message_annotation_(upsert|remove)_/u.test(q.name ?? "")), false);
  }
});

test("archived Channels retain history, annotations, attachments, ACK, and sender snapshot repair", async () => {
  const archivedAt = "2026-09-13T00:00:00.000Z";
  const scope = { requestId: "archived-test", spaceId: "space-1", channelId: "channel-1", principal: { kind: "user", id: "user-1" } };
  const hash = "a".repeat(64);
  const db = recordingDatabase((q) => openMessageChannel(q, archivedAt) ?? (() => {
    if (q.name === "message_history_sequence_tail_v7") {
      assert.doesNotMatch(q.text, /archived_at/u);
      return [{ history_authorized: true, acknowledged_sequence: 0, content_revision: 1, history_head_sequence: 0, message_id: null }];
    }
    if (q.name === "message_ack_head_v1") return [{ sequence: 0 }];
    if (q.name === "message_annotations_list_v4") {
      assert.doesNotMatch(q.text, /archived_at/u);
      return [{ channel_authorized: true, annotation_id: null }];
    }
    if (q.name === "message_attachment_authority_v2") {
      assert.doesNotMatch(q.text, /archived_at/u);
      return [{ channel_authorized: true, channel_metadata_json: null, source_channel_id: "channel-1", source_mode: "open", object_key: `objects/${hash}`, content_hash: hash, encoded_bytes: 12, mime_type: "text/plain", name: "note.txt", presentation_residual_json: null, version: 1 }];
    }
    if (q.name === "message_sender_repair_candidate_v1" || q.name === "message_sender_repair_lock_v1") return [storedMessageRow(archivedAt, { author_kind: "agent", author_id: "agent-1" })];
    if (q.name === "message_sender_repair_update_v1") return [{ message_id: "message-1" }];
    return [];
  })());
  const repo = new PostgresMessageRepository(db);
  assert.deepEqual((await repo.history(scope)).messages, []);
  assert.deepEqual(await repo.listAnnotations(scope), { annotations: [], cursor: null });
  assert.equal((await repo.attachmentAuthority({ ...scope, messageId: "message-1", attachmentId: "attachment-1" })).object.contentHash, hash);
  assert.equal((await repo.acknowledge({ ...scope, commandId: "ack-1", requestDigest: "5".repeat(64), sequence: 0 })).ackedSequence, 0);
  assert.equal((await repo.senderRepairCandidate({ ...scope, messageId: "message-1" })).messageId, "message-1");
  const repaired = await repo.repairSenderSnapshots({
    ...scope, commandId: "repair-1", requestDigest: "6".repeat(64), agentId: "agent-1", repairedAt: "2026-09-13T01:00:00.000Z",
    repairs: [{
      messageId: "message-1", expectedEntityVersion: 1, expectedRecordDigest: "4".repeat(64),
      prepared: {
        codecId: "canonical-clone-cbor-v1", payloadSchemaVersion: 1, fieldPresenceBase64: "AA", payloadBundleBase64: "AA",
        bodyHash: "2".repeat(64), senderSnapshotDigest: "7".repeat(64), recordDigest: "8".repeat(64), recordEncodedBytes: 10,
        preview: { bodyPreview: "repaired", senderSnapshot: { kind: "agent", label: "Codex" } },
      },
    }],
  });
  assert.equal(repaired.repaired.length, 1);
  assert.equal(db.calls.some((q) => q.name === "message_sender_repair_update_v1"), true);
});

test("MESSAGE_MUTATION_ACCESS, reactions, coedit policy, onboarding guides, and runtime-failure dismissal", async () => {
  const mkDb = (respond = () => [], rowOverride = {}) => recordingDatabase((q) => openMessageChannel(q)
    ?? (q.name?.startsWith("message_mutation_candidate_") ? [{ ...storedMessageRow(AT), ...rowOverride }] : respond(q)));
  const runAuth = (q) => registeredRunRows(q) ?? (q.name === "agent_channel_registered_run_access_v2"
    ? [{ owner_user_id: "owner-1", channel_id: "channel-1", instance_channel_id: "channel-1", status: "running", metadata_json: { executionKey: "execution-1" } }] : []);
  const reactReq = (principal) => ({
    requestId: "reaction-test", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
    principal, commandId: "reaction-1", requestDigest: "5".repeat(64), expectedEntityVersion: 1,
    kind: "reaction", emoji: "👍", reactorLabel: principal.kind === "agent" ? "claude" : "Member",
  });
  const reactWrite = async (principal) => {
    const db = mkDb(runAuth);
    await new PostgresMessageRepository(db).mutateCollection(reactReq(principal)).catch((e) => {
      if (e instanceof MessageAuthorityError && e.code === "forbidden") throw e;
    });
    return db.calls.find((q) => q.name === "message_reaction_upsert_v2");
  };

  const memberReact = await reactWrite({ kind: "user", id: "member-1" });
  assert.deepEqual([memberReact.values[3], memberReact.values[4], memberReact.values[7]], ["👍", "member-1", "user"]);
  const agent = { kind: "agent", id: "channel-1:3", writeProof: { instanceId: "channel-1:3", runId: "run-1", executionKey: "execution-1" } };
  const agentReact = await reactWrite(agent);
  assert.deepEqual([agentReact.values[4], agentReact.values[7]], ["channel-1:3", "agent"]);

  const nonAuthor = { kind: "user", id: "member-1" };
  const base = { requestId: "policy-sweep", spaceId: "space-1", channelId: "channel-1", messageId: "message-1", principal: nonAuthor };
  assert.deepEqual([MESSAGE_MUTATION_ACCESS["edit-message"], MESSAGE_MUTATION_ACCESS["message-attachment"], MESSAGE_MUTATION_ACCESS["block-undo"]], ["coedit", "coedit", "coedit"]);
  for (const [family, access] of Object.entries(MESSAGE_MUTATION_ACCESS)) {
    const proseRepo = new PostgresMessageRepository(mkDb());
    const sysRepo = new PostgresMessageRepository(mkDb(() => [], { author_kind: "system", author_id: "system" }));
    if (access === "author") {
      await assertControlError(proseRepo.mutationCandidate({ ...base, family }), { ErrorClass: MessageAuthorityError, code: "forbidden" });
    } else if (access === "coedit" || access === "coedit_or_admin") {
      assert.equal((await proseRepo.mutationCandidate({ ...base, family })).messageId, "message-1");
      await assertControlError(sysRepo.mutationCandidate({ ...base, family }), { ErrorClass: MessageAuthorityError, code: "message_not_editable" });
    } else {
      assert.equal(access, "participant");
      assert.equal((await proseRepo.mutationCandidate({ ...base, family })).messageId, "message-1");
    }
  }

  // Coedit attachments, block-undo, and author-only annotations
  const attached = await new PostgresMessageRepository(mkDb((q) => (q.name === "message_attachment_collection_update_v1" ? [{ message_id: "message-1" }] : []))).mutateCollection({
    ...reactReq(nonAuthor), kind: "attachment", action: "add",
    sealedAttachments: [{ id: "attachment-1", name: "paste.png", mimeType: "image/png", size: 123, contentHash: "a".repeat(64), objectKey: "private-r2/test/attachment-1" }],
  });
  assert.equal(attached.attachments.length, 1);
  await assertControlError(new PostgresMessageRepository(mkDb(() => [], { author_kind: "system", author_id: "system" })).mutateCollection({ ...reactReq(nonAuthor), kind: "attachment", action: "remove", attachmentId: "attachment-1" }), { ErrorClass: MessageAuthorityError, code: "message_not_editable" });
  assert.equal((await new PostgresMessageRepository(mkDb()).readBlockUndoTarget({ requestId: "undo-coedit", spaceId: "space-1", channelId: "channel-1", blockId: "message-1", principal: nonAuthor })).currentVersion, 1);
  await assertControlError(new PostgresMessageRepository(mkDb(() => [], { recalled_at: AT })).readBlockUndoTarget({ requestId: "undo-recalled", spaceId: "space-1", channelId: "channel-1", blockId: "message-1", principal: nonAuthor }), { ErrorClass: MessageAuthorityError, code: "forbidden" });
  await assertControlError(new PostgresMessageRepository(mkDb()).mutateCollection({ ...reactReq(nonAuthor), kind: "annotation", action: "upsert", namespace: "notes", payload: { text: "nope" } }), { ErrorClass: MessageAuthorityError, code: "forbidden" });

  // Onboarding guide stays read-only even for owner/admin
  const owner = { kind: "user", id: "owner" };
  const guideRepo = new PostgresMessageRepository(mkDb((q) => (q.name === "message_mutation_admin_v1" ? [{ user_id: "admin" }] : []), { author_id: owner.id, author_kind: "user", message_kind: "xmatrix.onboarding.v1" }));
  const guideBase = reactReq(owner);
  for (const family of ["edit-message", "message-attachment", "block-undo", "recall-message", "delete-message"]) {
    await assertControlError(guideRepo.mutationCandidate({ ...guideBase, family }), { code: "message_not_editable", status: 409 });
  }
  for (const kind of ["recall", "delete"]) {
    await assertControlError(guideRepo.tombstone({ ...guideBase, kind, redactedContentHash: "a".repeat(64) }), { code: "message_not_editable", status: 409 });
  }
  await assertControlError(guideRepo.mutationCandidate({ ...guideBase, principal: { kind: "user", id: "admin" }, family: "delete-message" }), { code: "message_not_editable", status: 409 });
  await guideRepo.mutationCandidate({ ...guideBase, family: "message-reaction" });
  await guideRepo.mutationCandidate({ ...guideBase, family: "document-comment-annotation" });

  // Runtime-failure notices dismissible by human participants only; other system cards stay protected
  const failureRepo = new PostgresMessageRepository(mkDb(runAuth, { author_kind: "system", author_id: "system:xmatrix", message_kind: "xmatrix.system.runtime-failure" }));
  for (const family of ["recall-message", "delete-message"]) {
    assert.equal((await failureRepo.mutationCandidate({ ...base, family })).messageId, "message-1");
  }
  for (const family of ["edit-message", "message-attachment", "block-undo"]) {
    await assertControlError(failureRepo.mutationCandidate({ ...base, family }), { ErrorClass: MessageAuthorityError, code: "message_not_editable" });
  }
  await assertControlError(failureRepo.mutationCandidate({ ...base, principal: agent, family: "delete-message" }), { ErrorClass: MessageAuthorityError, code: "message_not_editable" });
  for (const kind of ["xmatrix.system.secret-request", "xmatrix.system.credits", "xmatrix.system.cross-space-read"]) {
    const protRepo = new PostgresMessageRepository(mkDb(() => [], { author_kind: "system", author_id: "system:xmatrix", message_kind: kind }));
    await assertControlError(protRepo.mutationCandidate({ ...base, family: "delete-message" }), { ErrorClass: MessageAuthorityError, code: "message_not_editable" });
  }
});

// ── Work target resolution & invocation selection derivation ──────────────────

test("resolveMessageWorkTarget handles bare mentions, human suppression, quoting, CJK, 16-token cap, and peers", async () => {
  const mockTx = (handlers) => {
    const queries = [];
    return { queries, async query(spec) { queries.push(spec.name); if (!handlers[spec.name]) throw new Error(`Unexpected ${spec.name}`); return handlers[spec.name](spec.values ?? []); } };
  };

  const txAgent = mockTx({ message_work_target_agent_mentions_v2: (v) => { assert.deepEqual(v[1], ["reviewer", "reviewer check"]); return [{ name: "Reviewer", handle: "claude" }]; } });
  assert.deepEqual(await resolveMessageWorkTarget(txAgent, { spaceId: "s-1", channelId: "c-1", body: "@Reviewer check this", senderKind: "user" }), { mode: "bypass" });
  assert.deepEqual(txAgent.queries, ["message_work_target_agent_mentions_v2"]);

  const txHuman = mockTx({
    message_work_target_agent_mentions_v2: () => [],
    message_work_target_human_mentions_v2: (v) => { assert.ok(v[2].includes("daniel")); return [{ name: "Daniel", handle: "daniel" }]; },
  });
  assert.deepEqual(await resolveMessageWorkTarget(txHuman, { spaceId: "s-1", channelId: "c-1", body: "@daniel please take a look", senderKind: "user", replyToMessageId: "msg-agent-1" }), { mode: "none", targetInstanceId: null });
  assert.deepEqual(txHuman.queries, ["message_work_target_agent_mentions_v2", "message_work_target_human_mentions_v2"]);

  const txQuoted = mockTx({ message_work_target_peer_v1: (v) => { assert.deepEqual(v, ["c-1", null]); return [{ instance_id: "inst-a" }]; } });
  assert.deepEqual(await resolveMessageWorkTarget(txQuoted, { spaceId: "s-1", channelId: "c-1", body: "check `@claude` and `foo@bar.com`", senderKind: "user" }), { mode: "all_live", targetInstanceId: null });
  assert.deepEqual(txQuoted.queries, ["message_work_target_peer_v1"]);

  const txCjk = mockTx({ message_work_target_agent_mentions_v2: (v) => { assert.ok(v[1].includes("codex")); return [{ name: "codex", handle: "codex" }]; } });
  assert.deepEqual(await resolveMessageWorkTarget(txCjk, { spaceId: "s-1", channelId: "c-1", body: "@codex的输出请核对", senderKind: "user" }), { mode: "bypass" });

  const txCap = mockTx({
    message_work_target_agent_mentions_v2: (v) => { assert.equal(v[1].length, 16); return []; },
    message_work_target_human_mentions_v2: () => [],
    message_work_target_peer_v1: () => [],
  });
  await resolveMessageWorkTarget(txCap, { spaceId: "s-1", channelId: "c-1", body: Array.from({ length: 30 }, (_, i) => `@u${i}`).join(" "), senderKind: "user" });

  for (const senderKind of ["user", "agent"]) {
    const input = { spaceId: "s-1", channelId: "c-1", body: "next step", senderKind, senderInstanceId: "inst-a" };
    const tx = mockTx({ message_work_target_peer_v1: ([ch, ex]) => { assert.deepEqual([ch, ex], ["c-1", senderKind === "agent" ? "inst-a" : null]); return [{ instance_id: "inst-b" }]; } });
    for (const replyToMessageId of [undefined, "peer-block"]) {
      assert.deepEqual(await resolveMessageWorkTarget(tx, { ...input, replyToMessageId }), { mode: "all_live", targetInstanceId: null });
    }
    assert.deepEqual(await resolveMessageWorkTarget(mockTx({ message_work_target_peer_v1: () => [] }), input), { mode: "none", targetInstanceId: null });
  }
});

test("readMessageInvocationSelections and authorizeMessageInvocationSelections derive, scope, and merge selections", async () => {
  const body = "@codex review this";
  const bodyHash = await digestCanonicalCloneCborV1(body);
  const mkTx = ({ author = { author_kind: "user", author_id: "owner" }, owned = false, seq = 7, hash = bodyHash, targetsJson = null, createTargets = [] } = {}) => ({
    query: async (q) => {
      if (q.name.startsWith("channel_capability")) return [{ channel_id: "channel", space_id: "space", mode: "open", metadata_json: {}, version: 1 }];
      if (q.name === "message_invocation_selections_source_v1") return [{ ...author, timeline_sequence: seq, body_hash: hash, input_version: 1, agent_invocation_targets_json: targetsJson }];
      if (q.name === "message_invocation_agent_author_v2") return owned ? [{ present: 1 }] : [];
      if (q.name === "message_invocation_create_targets_v1") return createTargets;
      if (q.name === "registration_authority_active_v1") return [{ mode: "composite" }];
      return [];
    },
  });
  const read = (tx, text = body, deriveFromText = true) => readMessageInvocationSelections(tx, { spaceId: "space", channelId: "channel", messageId: "message", actorUserId: "owner", body: text, deriveFromText });

  const composite = await read(mkTx());
  assert.deepEqual(composite.selections.map((i) => i.target), [{ kind: "capability", harness: "codex" }]);
  assert.equal(composite.sourceSequence, 7);
  assert.equal(await read(mkTx(), body, false), null);

  const agent = { author_kind: "agent", author_id: "instance" };
  assert.equal((await read(mkTx({ author: agent, owned: true }))).selections.length, 1);
  await assertControlError(() => read(mkTx({ author: agent, owned: false })), { code: "invocation_source_unavailable" });

  const autoBody = "@auto task", autoHash = await digestCanonicalCloneCborV1(autoBody);
  await assertControlError(() => authorizeMessageInvocationSelections(mkTx(), {
    spaceId: "space", channelId: "channel", principal: { kind: "user", id: "owner" }, body: autoBody, bodyHash: autoHash, revision: 1,
    selections: { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: autoHash, selections: [{ start: 0, end: 5, text: "@auto", target: { kind: "auto" } }] },
  }), { code: "invocation_selection_stale" });

  const createBody = "@eevee:new do it @codex:once check @dup:new here";
  const createSource = await read(mkTx({
    seq: 3, hash: await digestCanonicalCloneCborV1(createBody),
    createTargets: [
      { name: "eevee", owner_user_id: "owner", machine_id: "mac", harness: "codex" },
      { name: "codex", owner_user_id: "a", machine_id: "m1", harness: "codex" },
      { name: "codex", owner_user_id: "b", machine_id: "m2", harness: "codex" },
      { name: "dup", owner_user_id: "a", machine_id: "m1", harness: "codex" },
      { name: "dup", owner_user_id: "b", machine_id: "m2", harness: "claude" },
    ],
  }), createBody, true);
  assert.deepEqual(createSource.selections.map((i) => [i.text, i.target]), [
    ["@eevee:new", { kind: "registration", key: { spaceId: "space", ownerUserId: "owner", machineId: "mac", harness: "codex" } }],
    ["@codex:once", { kind: "capability", harness: "codex" }],
  ]);

  const mixedBody = '@codex review, and @machine:"My Mac" repo:owner/repo check';
  const mixedHash = await digestCanonicalCloneCborV1(mixedBody);
  const key = { spaceId: "space", ownerUserId: "owner", machineId: "machine:1", harness: "codex" };
  const envelope = { schemaVersion: 1, sourceRevision: 1, sourceBodyHash: mixedHash, selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "registration", key } }] };
  const mixedTx = mkTx({ seq: 9, hash: mixedHash, targetsJson: { selections: envelope, launch: true } });
  assert.deepEqual((await read(mixedTx, mixedBody, true)).selections.map((i) => [i.text, i.target]), [
    ["@codex", { kind: "registration", key }], ['@machine:"My Mac"', { kind: "auto" }],
  ]);
  assert.deepEqual((await read(mixedTx, mixedBody, false)).selections.map((i) => [i.text, i.target]), [
    ["@codex", { kind: "registration", key }],
  ]);
});

// ── Static container_kind & unified block storage audit ───────────────────────

test("static audit: every data.messages reader and unified block storage table is isolated", () => {
  const source = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
  const files = readdirSync(new URL("../src/", import.meta.url)).filter((n) => n.endsWith(".ts")).sort();
  const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");

  const channelScoped = [
    "agent-quota-retry.ts", "agent-registration-launch.ts", "channel-catalog.ts", "channel-stop-fence.ts",
    "document-comment-control.ts", "first-message-launch-choice.ts", "message-ask-sql.ts", "message-asks.ts", "message-attention-wait.ts",
    "message-batch-tails.ts", "message-choice-source.ts", "message-control.ts", "message-control-mutations.ts",
    "message-control-shared.ts", "message-document-patch.ts", "message-edited-since.ts", "message-history-query.ts",
    "message-invocation-selections.ts", "message-move.ts", "message-outline-candidates.ts", "message-system-annotation.ts", "norn-programs.ts", "page-bundle-batch-read.ts",
    "page-control-document.ts", "page-conversations.ts", "registration-reborn.ts", "runtime-control.ts",
    "runtime-initial-input.ts", "runtime-lifecycle-control.ts", "runtime-message-executions.ts", "runtime-reborn.ts",
  ];
  const containerKindFiltered = [
    "account-message-profile-erasure.ts", "block-placement-control.ts", "content-control.ts",
    "message-agent-targets.ts", "message-comment-reanchor.ts", "page-block-storage.ts", "space-control.ts",
    "table-lifecycle-registry.ts",
  ];
  const spaceLifecycle = ["channel-deletion.ts"];
  const readers = files.filter((n) => /\bdata\.messages\b/u.test(stripComments(source(n))));
  const classified = new Set([...channelScoped, ...containerKindFiltered, ...spaceLifecycle]);
  assert.equal(classified.size, channelScoped.length + containerKindFiltered.length + spaceLifecycle.length);
  for (const file of classified) assert.ok(readers.includes(file), `${file} does not reference data.messages`);
  for (const file of containerKindFiltered) assert.match(stripComments(source(file)), /\bcontainer_kind\b/u, file);
  assert.deepEqual(readers.filter((f) => !classified.has(f) && !/\bcontainer_kind\b/u.test(source(f))), []);

  const allowedTables = [
    ["data.block_revisions", new Set(["account-message-profile-erasure.ts", "block-placement-control.ts", "block-revision-control.ts", "channel-deletion.ts", "message-control.ts", "page-block-storage.ts", "space-control.ts"])],
    ["data.container_blocks", new Set(["block-placement-control.ts", "channel-deletion.ts", "page-block-storage.ts", "space-control.ts"])],
    ["data.container_revisions", new Set(["channel-deletion.ts", "page-block-storage.ts", "space-control.ts"])],
    ["data.container_block_events", new Set(["block-placement-control.ts", "channel-deletion.ts", "page-block-storage.ts", "page-control.ts", "space-control.ts"])],
  ];
  for (const file of files) {
    if (file === "space-deletion.ts" || file === "table-lifecycle-registry.ts" || file === "block-store.ts") continue;
    const text = source(file);
    for (const [table, allowed] of allowedTables) {
      if (!allowed.has(file)) assert.equal(text.includes(table), false, `${table} must not be queried by ${file}`);
    }
  }
});

// ── Comment reanchoring (Channel doc comments, inline candidates, Page comments) ──

test("reanchorDocumentCommentAnnotationsInTx, listTargetInlineCommentCandidates, and reanchorPageCommentsInTx", async () => {
  const prevDoc = "Line 1: 昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前\nLine 2: remove me";
  const nextDoc = "Line 1: 昨夜调 1 次 `claude-fable-5-2`，3h 前\nLine 2: ";
  const openStart = prevDoc.indexOf("夜调 1 次"), openEnd = prevDoc.indexOf("，3h 前");
  const delStart = prevDoc.indexOf("remove me"), delEnd = delStart + "remove me".length;
  const docUpdates = [];
  let syncedJson = null;
  const mkDocAnn = (id, charStart, charEnd, quote, body, status = "open") => ({
    annotation_id: id, payload_json: { charStart, charEnd, quote, body, status, authorLabel: "Daniel", authorKind: "user", createdAt: "2026-12-15T20:46:00Z", replies: [] },
  });
  const docCount = await reanchorDocumentCommentAnnotationsInTx({
    async query(q) {
      if (q.name === "message_doc_comment_annotations_lock_v1") {
        return [
          mkDocAnn("ann-open", openStart, openEnd, "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）", "哪个模型？"),
          mkDocAnn("ann-del", delStart, delEnd, "remove me", "delete test"),
          mkDocAnn("ann-resolved", openStart, openEnd, "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）", "already resolved", "resolved"),
        ];
      }
      if (q.name === "message_doc_comment_annotation_reanchor_v2") {
        docUpdates.push({ id: q.values[2], payload: JSON.parse(q.values[3]) });
        return [{ version: 2, updated_at: "2026-12-15T20:50:00Z" }];
      }
      if (q.name === "message_doc_comment_annotations_json_lock_v2") {
        assert.match(q.text, /COALESCE\(container_kind,\s*'channel'\)\s*=\s*'channel'|container_kind\s*=\s*'channel'/);
        return [{
          annotations_json: [
            { id: "ann-open", namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, version: 1, payload: { charStart: openStart, charEnd: openEnd } },
            { id: "ann-del", namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, version: 1, payload: { charStart: delStart, charEnd: delEnd } },
            { id: "ann-other", namespace: "xmatrix.other", version: 1, payload: { keep: true } },
          ],
        }];
      }
      if (q.name === "message_doc_comment_annotations_json_sync_v2") {
        assert.match(q.text, /COALESCE\(container_kind,\s*'channel'\)\s*=\s*'channel'|container_kind\s*=\s*'channel'/);
        syncedJson = JSON.parse(q.values[3]);
        return [];
      }
      if (q.name === "message_doc_comment_reanchor_revision_v1") {
        return [];
      }
      throw new Error(`Unexpected query: ${q.name}`);
    },
  }, { spaceId: "sp-1", channelId: "ch-1", messageId: "m-1", previousBody: prevDoc, nextBody: nextDoc, now: "2026-12-15T20:50:00Z" });
  assert.equal(docCount, 2);
  const openUpd = docUpdates.find((u) => u.id === "ann-open");
  assert.equal(nextDoc.slice(openUpd.payload.charStart, openUpd.payload.charEnd), "夜调 1 次 `claude-fable-5-2`");
  assert.equal(openUpd.payload.quote, "夜调 1 次 'claude-fable-5-2'");
  const delUpd = docUpdates.find((u) => u.id === "ann-del");
  assert.deepEqual([delUpd.payload.charStart, delUpd.payload.charEnd, delUpd.payload.quote], [0, 0, "remove me"]);
  assert.equal(CHANNEL_DOCUMENT_COMMENT_NAMESPACE, "xmatrix.doc_comment.v1");
  assert.equal(syncedJson.find((e) => e.id === "ann-open").version, 2);
  assert.equal(syncedJson.find((e) => e.id === "ann-open").payload.quote, "夜调 1 次 'claude-fable-5-2'");
  assert.deepEqual(syncedJson.find((e) => e.id === "ann-other").payload, { keep: true });

  // Inline comment candidates (canonical columns without metadata_json, XMATRIX-HUB-G9)
  const queries = [];
  const candRows = await listTargetInlineCommentCandidates({
    cacheMode: "disabled",
    async transaction(_ctx, fn) {
      return fn({
        async query(q) {
          queries.push(q);
          if (q.name === "space_placement_resolve_v1") return [activePlacementRow()];
          if (q.name === "message_inline_comment_candidates_v2") {
            return [{
              ...storedMessageRow("2026-12-15T21:00:00.000Z", {
                message_id: "m-comment", channel_id: "ch-1", timeline_sequence: "5", position: "00000000000000000005",
                parent_message_id: "m-target", entity_version: "1", author_id: "u-1", payload_kind: "relay_v2",
                reactions_json: [{ emoji: "👍" }], payload_bundle_base64: "YmFzZTY0", moved_at: null,
              }),
            }];
          }
          throw new Error(`Unexpected query: ${q.name}`);
        },
      });
    },
  }, { requestId: "req-g9", spaceId: "space-1", channelId: "ch-1", targetMessageId: "m-target", targetParentMessageId: null });
  const scan = queries.find((q) => q.name === "message_inline_comment_candidates_v2");
  assert.ok(scan);
  assert.doesNotMatch(scan.text, /\bmetadata_json\b/u);
  assert.match(scan.text, /container_kind\s*=\s*'channel'/u);
  assert.match(scan.text, /\bm\.reactions_json\b/u);
  assert.deepEqual([candRows.length, candRows[0].messageId, candRows[0].payloadBundleBase64], [1, "m-comment", "YmFzZTY0"]);
  assert.deepEqual(candRows[0].reactions, [{ emoji: "👍" }]);

  // Page comment reanchor + detached persistence across subsequent saves
  const prevPage = "# Plan\n\n## Routing\n\nCall claude-fable-5-2 (Key deepseek-v4.1-flash) daily.\n\n## Obsolete\n\nDelete this line.";
  const nextPage = "# Plan\n\n## Model Routing\n\nCall claude-fable-5-2 daily.\n\n## Obsolete\n\n";
  const pageUpdates = [];
  const pDelStart = prevPage.indexOf("Delete this line.");
  const pageCount = await reanchorPageCommentsInTx({
    async query(q) {
      if (q.name === "page_comments_reanchor_lock_v1") {
        return [
          { comment_id: "pc-survive", block_id: "routing", anchor_json: { quote: "claude-fable-5-2 (Key deepseek-v4.1-flash)", from: {}, to: {} } },
          { comment_id: "pc-delete", block_id: "obsolete", anchor_json: { quote: "Delete this line.", from: {}, to: {}, range: { start: pDelStart, end: pDelStart + "Delete this line.".length } } },
        ];
      }
      if (q.name === "page_comment_reanchor_update_v1") {
        pageUpdates.push({ id: q.values[2], blockId: q.values[3], anchor: JSON.parse(q.values[4]) });
        return [];
      }
      throw new Error(`Unexpected query: ${q.name}`);
    },
  }, { spaceId: "sp-1", pageId: "p-1", previousBody: prevPage, nextBody: nextPage, now: "2026-12-15T20:50:00Z" });
  assert.equal(pageCount, 2);
  const surv = pageUpdates.find((u) => u.id === "pc-survive");
  assert.deepEqual([surv.blockId, surv.anchor.quote, nextPage.slice(surv.anchor.range.start, surv.anchor.range.end)], ["model-routing", "claude-fable-5-2", "claude-fable-5-2"]);
  const del = pageUpdates.find((u) => u.id === "pc-delete");
  assert.deepEqual([del.anchor.range, del.anchor.quote], [undefined, "Delete this line."]);

  const catBefore = "# Test\n\nfirst cat here\n\nsecond cat there";
  const catAfter = catBefore.replace("first cat", "first");
  const catStart = catBefore.indexOf("cat");
  let catAnchor = { from: { item: {} }, to: { item: {} }, quote: "cat", range: { start: catStart, end: catStart + 3 } };
  const catTx = {
    async query(q) {
      if (q.name === "page_comments_reanchor_lock_v1") return [{ comment_id: "c", block_id: "test", anchor_json: catAnchor }];
      assert.equal(q.name, "page_comment_reanchor_update_v1");
      catAnchor = JSON.parse(q.values[4]);
      return [];
    },
  };
  await reanchorPageCommentsInTx(catTx, { previousBody: catBefore, nextBody: catAfter, spaceId: "s", pageId: "p", now: "2026-12-21T00:00:00Z" });
  assert.equal(catAnchor.range, undefined);
  await reanchorPageCommentsInTx(catTx, { previousBody: catAfter, nextBody: `${catAfter}!`, spaceId: "s", pageId: "p", now: "2026-12-21T00:00:00Z" });
  assert.deepEqual([catAnchor.range, catAnchor.passage.kind, catAnchor.quote], [undefined, "detached", "cat"]);
});

// ── Acknowledge / tombstone / settleQuestionnaire / mutationCandidate / recipients wire recovery ──

const recoveryCommands = {
  acknowledge: {
    matchSql: /channel_capability|data\.channels/u,
    matchWrite: /INSERT INTO data\.delivery_cursors/u,
    run: (db) => new PostgresMessageRepository(db).acknowledge({
      requestId: "ack-1", commandId: "agent-ack:instance-1:channel-1:4", requestDigest: DIGEST,
      spaceId: "space-1", channelId: "channel-1", principal: { kind: "agent", id: "instance-1" }, sequence: 4,
    }),
    assertValue: (v) => assert.deepEqual([v.ackedSequence, v.committedSequence, v.advanced], [4, 9, true]),
  },
  tombstone: {
    matchSql: /FROM data\.messages m/u,
    matchWrite: /UPDATE data\.messages SET recalled_at/u,
    run: (db) => new PostgresMessageRepository(db).tombstone({
      requestId: "recall-1", commandId: "message-recall:message-1", requestDigest: DIGEST,
      spaceId: "space-1", channelId: "channel-1", messageId: "message-1", expectedEntityVersion: 1,
      principal: { kind: "user", id: "author-1" }, kind: "recall", redactedContentHash: "f".repeat(64),
    }),
    assertValue: (v) => assert.deepEqual([v.messageId, v.entityVersion], ["message-1", 2]),
  },
  settleQuestionnaire: {
    matchSql: /FROM data\.messages m/u,
    matchWrite: /INSERT INTO data\.message_annotations/u,
    run: (db) => new PostgresMessageRepository(db).settleQuestionnaire({
      requestId: "settle-1", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
      settlement: { status: "answered", at: "2026-11-30T14:00:00.000Z", by: "user-1" }, requestDigest: DIGEST,
    }),
    assertValue: (v) => assert.deepEqual([v?.changed, v?.state?.status], [true, "answered"]),
  },
};

function messageWireFixture(spec, stage, failures) {
  const directory = recordingDatabase((q) => (q.name === "space_placement_resolve_v1" ? [activePlacementRow()] : []));
  const { database: wire, pools } = wireRecoveryDatabase(stage, failures, {
    shardId: "shard-0", breaker: new ConnectivityBreaker("shard-0"),
    phaseForQuery: (t) => (spec.matchWrite.test(t) ? "write" : spec.matchSql.test(t) ? "sql" : "other"),
    rowsForQuery: (t) => {
      if (/FROM control\.space_placement/u.test(t)) return [activePlacementRow()];
      if (/^SELECT[\s\S]*FROM data\.messages m/u.test(t)) return [{ ...storedMessageRow("2026-11-30T14:00:00.000Z"), space_id: "space-1", channel_mode: "open" }];
      if (/FROM data\.channels/u.test(t)) return [CHANNEL_ROW];
      if (/MAX\(timeline_sequence\)/u.test(t)) return [{ sequence: 9 }];
      if (/UPDATE data\.messages SET[\s\S]*RETURNING/u.test(t)) return [{ message_id: "message-1" }];
      return [];
    },
  });
  return {
    pools,
    database: {
      ...wire, cacheMode: "disabled", openSession: () => wire.openSession(),
      transaction: (ctx, cb) => (ctx.statement === "single_read" ? directory.transaction(ctx, cb) : wire.transaction(ctx, cb)),
    },
  };
}

test("HUB-EZ: message.acknowledge, tombstone, and settleQuestionnaire recover pre-COMMIT losses without replaying COMMIT", async () => {
  for (const [name, spec] of Object.entries(recoveryCommands)) {
    for (const [stage, failure] of [["sql", originLost()], ["write", new Error("Query read timeout")], ["write", lockTimeout()]]) {
      const { database, pools } = messageWireFixture(spec, stage, [failure]);
      spec.assertValue(await spec.run(database));
      assert.deepEqual(
        pools.map((p) => ({ ended: p.ended, committed: p.queries.at(-1) === "COMMIT", releases: p.releases })),
        [{ ended: true, committed: false, releases: [failure.code === "55P03" ? false : true] }, { ended: true, committed: true, releases: [false] }],
        `${name}:${stage}`,
      );
    }
    const second = originLost();
    const twice = messageWireFixture(spec, "sql", [originLost(), second]);
    await assert.rejects(spec.run(twice.database), (e) => e === second);
    assert.deepEqual(twice.pools.map((p) => p.ended), [true, true]);
    assert.equal(databaseFailureEvidence(second).length, 2);

    const commitLost = messageWireFixture(spec, "commit", [originLost()]);
    await assert.rejects(spec.run(commitLost.database), DatabaseCommitUnknownError);
    assert.deepEqual(commitLost.pools.map((p) => p.releases), [[true]]);

    const answered = Object.assign(new Error("deadlock detected"), { code: "40P01" });
    const rejected = messageWireFixture(spec, "sql", [answered]);
    await assert.rejects(spec.run(rejected.database), (e) => e === answered);
    assert.deepEqual(rejected.pools.map((p) => p.queries.at(-1)), ["ROLLBACK"]);
  }

  // Request-session acknowledge still opens fresh session on retry
  const { database, pools } = messageWireFixture(recoveryCommands.acknowledge, "sql", [originLost()]);
  recoveryCommands.acknowledge.assertValue(await recoveryCommands.acknowledge.run({
    cacheMode: "disabled", health: (c) => database.health(c), openSession: () => database.openSession(), close: async () => {},
    transaction: (ctx, cb) => {
      if (ctx.statement === "single_read") return database.transaction(ctx, cb);
      throw new Error("request session transaction must not be reused");
    },
  }));
  assert.equal(pools.length, 2);
  assert.ok(pools.every((p) => p.ended));
});

test("HUB-HX / HUB-HK: single_read recovery on mutationCandidate & liveRecipientUserIds, and exact xmin COMMIT reconciliation on acknowledge", async () => {
  const candInput = { requestId: "cand-1", spaceId: "space-1", channelId: "channel-1", messageId: "message-1", principal: { kind: "user", id: "author-1" }, family: "github-fact-update" };
  const calls = [];
  let opened = 0, closed = 0;
  const session = {
    cacheMode: "disabled", openSession() { opened += 1; return session; }, async close() { closed += 1; },
    async transaction(ctx, cb) {
      calls.push({ ctx });
      return cb({
        async query(q) {
          calls.push({ q });
          if (q.name === "space_placement_resolve_v1") return [activePlacementRow()];
          if (q.name?.startsWith("channel_capability_message_")) return [CHANNEL_ROW];
          if (q.name === "message_mutation_candidate_read_v1") return [{ ...storedMessageRow("2026-11-30T14:00:00.000Z"), space_id: "space-1", channel_mode: "open" }];
          return [];
        },
      });
    },
  };
  const cand = await new PostgresMessageRepository(session).mutationCandidate(candInput);
  assert.deepEqual([cand.messageId, cand.entityVersion, opened, closed], ["message-1", 1, 1, 1]);
  assert.ok(calls.filter((e) => e.ctx).every((e) => e.ctx.statement === "single_read"));

  const candWire = (failures) => wireRecoveryDatabase("sql", failures, {
    shardId: "shard-0",
    phaseForQuery: (t) => (/FROM data\.channels c|FROM data\.messages m/u.test(t) ? "sql" : "other"),
    rowsForQuery: (t) => {
      if (/__xmatrix_fence_shard_id/u.test(t)) {
        const f = { __xmatrix_fence_shard_id: "shard-0", __xmatrix_fence_placement_epoch: 1, __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: true };
        if (/FROM data\.messages m/u.test(t)) return [{ ...f, ...storedMessageRow("2026-11-30T14:00:00.000Z"), space_id: "space-1", channel_mode: "open" }];
        if (/FROM data\.channels c/u.test(t)) return [{ ...f, ...CHANNEL_ROW }];
        return [];
      }
      return /FROM control\.space_placement/u.test(t) ? [activePlacementRow()] : [];
    },
  });
  const cw = candWire([undefined, originLost()]);
  assert.equal((await new PostgresMessageRepository(cw.database).mutationCandidate(candInput)).messageId, "message-1");
  assert.equal(cw.pools.length, 2);
  assert.ok(cw.pools.flatMap((p) => p.queries).every((t) => !/^(BEGIN|COMMIT)/u.test(t)));
  assert.equal(cw.pools[1].releases[0], true);
  const secondCand = originLost();
  await assert.rejects(() => new PostgresMessageRepository(candWire([undefined, originLost(), secondCand]).database).mutationCandidate(candInput), (e) => e === secondCand && !(e instanceof DatabaseCommitUnknownError));

  // liveRecipientUserIds single_read retry
  const recipSql = /SELECT recipient\.user_id/u;
  const recipWire = (failures) => wireRecoveryDatabase("recipients", [undefined, ...failures], {
    shardId: "shard-0", phaseForQuery: (t) => (recipSql.test(t) ? "recipients" : "other"),
    rowsForQuery: (t) => (recipSql.test(t) ? [{ __xmatrix_fence_shard_id: "shard-0", __xmatrix_fence_placement_epoch: 1, __xmatrix_fence_state: "active", __xmatrix_fence_target_shard_id: null, __xmatrix_read_row: true, user_id: "reader", recipient_count: "1" }] : [activePlacementRow()]),
  });
  const rw = recipWire([originLost()]);
  assert.deepEqual(await new PostgresMessageRepository(rw.database).liveRecipientUserIds({ requestId: "recipients", spaceId: "space-1", channelId: "channel-1" }), ["reader"]);
  assert.ok(rw.pools.flatMap((p) => p.queries).every((t) => !/^(BEGIN|COMMIT)/u.test(t)));
  assert.equal(rw.pools.flatMap((p) => p.queries).filter((t) => recipSql.test(t)).length, 2);
  const secondRecip = originLost();
  await assert.rejects(new PostgresMessageRepository(recipWire([originLost(), secondRecip]).database).liveRecipientUserIds({ requestId: "recipients", spaceId: "space-1", channelId: "channel-1" }), (e) => e === secondRecip);

  // acknowledge exact idempotency xmin COMMIT confirmation (HUB-HK)
  const ackWire = ({ confirm = true, replay = false } = {}) => wireRecoveryDatabase("commit", [undefined, originLost()], {
    shardId: "shard-0", phaseForQuery: () => "other",
    rowsForQuery: (t) => placedCommitFenceRows(t, { confirm }) ?? (
      /FROM control\.space_placement/u.test(t) ? [activePlacementRow()]
        : /FROM data\.channels/u.test(t) ? [CHANNEL_ROW]
        : replay && /FROM data\.idempotency_keys/u.test(t) ? [{ command_kind: "message-acknowledge", request_digest: DIGEST, result_json: { subjectId: "agent:instance-1", channelId: "channel-1", ackedSequence: 4, advanced: true, committedSequence: 9, version: 1, updatedAt: "2026-11-30T14:00:00.000Z", freshInkUpdated: false, freshInkReadState: { seenAt: null, seenBlocks: {} } } }]
        : /MAX\(timeline_sequence\)/u.test(t) ? [{ sequence: 9 }]
        : /INSERT INTO data\.idempotency_keys/u.test(t) ? [{ written_version: "777" }] : []
    ),
  });

  const confirmed = ackWire({ confirm: true });
  recoveryCommands.acknowledge.assertValue(await recoveryCommands.acknowledge.run(confirmed.database));
  assert.equal(confirmed.pools.length, 3);
  assert.equal(confirmed.pools.flatMap((p) => p.queries.filter((t) => /INSERT INTO data\.delivery_cursors/u.test(t))).length, 1);
  assert.equal(confirmed.pools.flatMap((p) => p.queries.filter((t) => /INSERT INTO data\.idempotency_keys/u.test(t))).length, 1);
  assert.match(confirmed.pools[2].queries[0], /SELECT TRUE AS confirmed FROM data\.idempotency_keys[\s\S]*xmin::text = \$4/u);

  const missing = ackWire({ confirm: false });
  await assert.rejects(() => recoveryCommands.acknowledge.run(missing.database), DatabaseCommitUnknownError);
  assert.equal(missing.pools.flatMap((p) => p.queries.filter((t) => /INSERT INTO data\.delivery_cursors/u.test(t))).length, 1);

  const replayed = ackWire({ confirm: true, replay: true });
  recoveryCommands.acknowledge.assertValue(await recoveryCommands.acknowledge.run(replayed.database));
  assert.equal(replayed.pools.flatMap((p) => p.queries.filter((t) => /INSERT INTO data\.delivery_cursors/u.test(t))).length, 0);
});
