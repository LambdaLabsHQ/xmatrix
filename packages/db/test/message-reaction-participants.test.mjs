import assert from "node:assert/strict";
import test from "node:test";

import {
  MESSAGE_MUTATION_ACCESS,
  MessageAuthorityError,
  PostgresMessageRepository,
} from "../dist/message-control.js";
import { registeredRunRows } from "./registered-run.fixture.mjs";
import { openMessageChannel, recordingDatabase, storedMessageRow } from "./recording-database.fixture.mjs";

const at = "2026-09-25T00:00:00.000Z";

function database(respond = () => [], rowOverride = {}) {
  return recordingDatabase((query) => openMessageChannel(query)
    ?? (query.name?.startsWith("message_mutation_candidate_") ? [{ ...messageRow(), ...rowOverride }] : respond(query)));
}

/** A message someone else wrote: the non-author principal is never its author. */
function messageRow() {
  return storedMessageRow(at);
}

function reaction(principal) {
  return {
    requestId: "reaction-test", spaceId: "space-1", channelId: "channel-1", messageId: "message-1",
    principal, commandId: "reaction-1", requestDigest: "5".repeat(64), expectedEntityVersion: 1,
    kind: "reaction", emoji: "👍", reactorLabel: principal.kind === "agent" ? "claude" : "Member",
  };
}

async function reactionWrite(principal) {
  const db = database(query => registeredRunRows(query) ?? (query.name === "agent_channel_registered_run_access_v2"
    ? [{ owner_user_id: "owner-1", channel_id: "channel-1", instance_channel_id: "channel-1",
      status: "running", metadata_json: { executionKey: "execution-1" } }] : []));
  // Past the reaction row the finalizer may still refuse a fake row; only the
  // authorization and the relation row matter here.
  await new PostgresMessageRepository(db).mutateCollection(reaction(principal)).catch((error) => {
    if (error instanceof MessageAuthorityError && error.code === "forbidden") throw error;
  });
  return db.calls.find((query) => query.name === "message_reaction_upsert_v2");
}

test("a member who did not write the message may react to it", async () => {
  const upsert = await reactionWrite({ kind: "user", id: "member-1" });
  assert.ok(upsert, "the reaction row is written");
  assert.deepEqual(upsert.values.slice(3, 5), ["👍", "member-1"]);
  assert.equal(upsert.values[7], "user");
});

test("an Agent reacts under the identity its messages carry", async () => {
  const upsert = await reactionWrite({ kind: "agent", id: "channel-1:3",
    writeProof: { instanceId: "channel-1:3", runId: "run-1", executionKey: "execution-1" } });
  assert.ok(upsert, "the Agent reaction row is written");
  assert.equal(upsert.values[4], "channel-1:3");
  assert.equal(upsert.values[7], "agent");
});

test("MESSAGE_MUTATION_ACCESS enforces every family by block-part policy with no fallback drift", async () => {
  const nonAuthor = { kind: "user", id: "member-1" };
  const baseInput = {
    requestId: "policy-sweep", spaceId: "space-1", channelId: "channel-1",
    messageId: "message-1", principal: nonAuthor,
  };

  // All block-content mutations share identical `coedit` access.
  assert.equal(MESSAGE_MUTATION_ACCESS["edit-message"], "coedit");
  assert.equal(MESSAGE_MUTATION_ACCESS["message-attachment"], "coedit");
  assert.equal(MESSAGE_MUTATION_ACCESS["block-undo"], "coedit");

  for (const [family, expectedAccess] of Object.entries(MESSAGE_MUTATION_ACCESS)) {
    const proseRepo = new PostgresMessageRepository(database());
    const systemRepo = new PostgresMessageRepository(
      database(() => [], { author_kind: "system", author_id: "system" }),
    );
    if (expectedAccess === "author") {
      await assert.rejects(
        proseRepo.mutationCandidate({ ...baseInput, family }),
        (error) => error instanceof MessageAuthorityError && error.code === "forbidden",
        `${family} must reject non-author with forbidden`,
      );
    } else if (expectedAccess === "coedit" || expectedAccess === "coedit_or_admin") {
      const candidate = await proseRepo.mutationCandidate({ ...baseInput, family });
      assert.equal(candidate.messageId ?? candidate.message_id, "message-1", `${family} allows non-author on prose`);
      await assert.rejects(
        systemRepo.mutationCandidate({ ...baseInput, family }),
        (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
        `${family} fails closed on non-prose system block`,
      );
    } else if (expectedAccess === "participant") {
      const candidate = await proseRepo.mutationCandidate({ ...baseInput, family });
      assert.equal(candidate.messageId ?? candidate.message_id, "message-1", `${family} allows participant`);
    } else {
      assert.fail(`Unhandled access class ${expectedAccess} for ${family}`);
    }
  }
});

test("block-content mutations (attachments and block-undo) match edit-message coedit policy", async () => {
  const nonAuthor = { kind: "user", id: "member-1" };

  // Non-author can attach images on a co-editable prose block.
  const attachDb = database((query) =>
    query.name === "message_attachment_collection_update_v1" ? [{ message_id: "message-1" }] : []);
  const attached = await new PostgresMessageRepository(attachDb).mutateCollection({
    ...reaction(nonAuthor), kind: "attachment", action: "add",
    sealedAttachments: [{
      id: "attachment-1", name: "paste.png", mimeType: "image/png", size: 123,
      contentHash: "a".repeat(64), objectKey: "private-r2/test/attachment-1",
    }],
  });
  assert.equal(attached.attachments.length, 1);

  // Non-author cannot attach to a non-prose system block.
  const systemAttachDb = database(() => [], { author_kind: "system", author_id: "system" });
  await assert.rejects(new PostgresMessageRepository(systemAttachDb).mutateCollection({
    ...reaction(nonAuthor), kind: "attachment", action: "remove",
    attachmentId: "attachment-1",
  }), (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable");

  // Non-author can preflight block-undo on an active co-editable prose block.
  const undoDb = database();
  const undoTarget = await new PostgresMessageRepository(undoDb).readBlockUndoTarget({
    requestId: "undo-coedit", spaceId: "space-1", channelId: "channel-1",
    blockId: "message-1", principal: nonAuthor,
  });
  assert.equal(undoTarget.currentVersion, 1);

  // Non-author still cannot un-recall someone else's recalled block.
  const recalledUndoDb = database(() => [], { recalled_at: at });
  await assert.rejects(new PostgresMessageRepository(recalledUndoDb).readBlockUndoTarget({
    requestId: "undo-recalled-denied", spaceId: "space-1", channelId: "channel-1",
    blockId: "message-1", principal: nonAuthor,
  }), (error) => error instanceof MessageAuthorityError && error.code === "forbidden");

  // Non-author still cannot edit a message's author-only annotations.
  await assert.rejects(new PostgresMessageRepository(database()).mutateCollection({
    ...reaction(nonAuthor), kind: "annotation", action: "upsert",
    namespace: "notes", payload: { text: "nope" },
  }), (error) => error instanceof MessageAuthorityError && error.code === "forbidden");
});

test("a system guide stays human read-only even under its owner's identity or admin override", async () => {
  const principal = { kind: "user", id: "owner" };
  const db = database(q => q.name === "message_mutation_admin_v1" ? [{ user_id: "admin" }] : [],
    { author_id: principal.id, author_kind: "user", message_kind: "xmatrix.onboarding.v1" });
  const repo = new PostgresMessageRepository(db);
  const base = reaction(principal);
  const readOnly = { code: "message_not_editable", status: 409 };
  for (const family of ["edit-message", "message-attachment", "block-undo", "recall-message", "delete-message"]) {
    await assert.rejects(repo.mutationCandidate({ ...base, family }), readOnly);
  }
  for (const kind of ["recall", "delete"]) {
    await assert.rejects(repo.tombstone({ ...base, kind, redactedContentHash: "a".repeat(64) }), readOnly);
  }
  await assert.rejects(repo.mutationCandidate({ ...base, principal: { kind: "user", id: "admin" },
    family: "delete-message" }), readOnly);
  await repo.mutationCandidate({ ...base, family: "message-reaction" });
  await repo.mutationCandidate({ ...base, family: "document-comment-annotation" });
});

test("any human participant may dismiss runtime-failure notices, while edits, agents, and approval cards remain blocked", async () => {
  const member = { kind: "user", id: "member-1" };
  const agent = {
    kind: "agent",
    id: "channel-1:3",
    writeProof: { instanceId: "channel-1:3", runId: "run-1", executionKey: "execution-1" },
  };
  const failureDb = database(
    (query) => registeredRunRows(query) ?? (query.name === "agent_channel_registered_run_access_v2"
      ? [{ owner_user_id: "owner-1", channel_id: "channel-1", instance_channel_id: "channel-1",
        status: "running", metadata_json: { executionKey: "execution-1" } }] : []),
    { author_kind: "system", author_id: "system:xmatrix", message_kind: "xmatrix.system.runtime-failure" },
  );
  const failureRepo = new PostgresMessageRepository(failureDb);
  const base = {
    requestId: "dismiss-problem", spaceId: "space-1", channelId: "channel-1",
    messageId: "message-1", principal: member,
  };

  // Non-admin human participant can recall or permanently delete runtime-failure notices.
  for (const family of ["recall-message", "delete-message"]) {
    const candidate = await failureRepo.mutationCandidate({ ...base, family });
    assert.equal(candidate.messageId ?? candidate.message_id, "message-1");
  }
  // Humans still cannot edit or attach to runtime-failure notices.
  for (const family of ["edit-message", "message-attachment", "block-undo"]) {
    await assert.rejects(
      failureRepo.mutationCandidate({ ...base, family }),
      (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
    );
  }
  // Agents still cannot delete runtime-failure notices.
  await assert.rejects(
    failureRepo.mutationCandidate({ ...base, principal: agent, family: "delete-message" }),
    (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
  );
  // Non-problem system blocks (e.g. secret requests / billing notices) stay admin-only.
  for (const kind of ["xmatrix.system.secret-request", "xmatrix.system.credits", "xmatrix.system.cross-space-read"]) {
    const protectedRepo = new PostgresMessageRepository(
      database(() => [], { author_kind: "system", author_id: "system:xmatrix", message_kind: kind }),
    );
    await assert.rejects(
      protectedRepo.mutationCandidate({ ...base, family: "delete-message" }),
      (error) => error instanceof MessageAuthorityError && error.code === "message_not_editable",
    );
  }
});
